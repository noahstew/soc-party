package forgery

import (
	"fmt"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"example.com/soc-party/backend/internal/games"
)

// apply changes s, which the caller discards if it returns an error.
func (s *State) apply(event any, now time.Time) error {
	switch e := event.(type) {
	case games.Tick:
		s.tick(now)
		return nil
	case games.Presence:
		return s.presence(e, now)
	case games.AnswerIntent:
		return s.answer(e, now)
	case games.VoteIntent:
		return s.vote(e.PlayerID, e.MatchupID, e.AnswerID, true, now)
	case games.VoteDraftIntent:
		return s.vote(e.PlayerID, e.MatchupID, e.AnswerID, false, now)
	default:
		return unknownEvent
	}
}

func (s *State) enter(phase Phase, now time.Time, duration time.Duration) {
	s.Phase = phase
	s.Deadline = now.Add(duration)
}

func (s *State) tick(now time.Time) {
	if s.Phase == GameOver || now.Before(s.Deadline) {
		return
	}
	switch s.Phase {
	case RoundIntro:
		s.enter(Answering, now, s.Config.Answering)
	case Answering:
		s.closeAnswering(now)
	case Voting:
		s.reveal(now)
	case Reveal:
		// The podium shows the final scores, so the last round needs no scoreboard.
		if s.nextRound() == 0 || s.short() {
			s.advance(now)
		} else {
			s.enter(Scoreboard, now, s.Config.Scoreboard)
		}
	case RoundSkipped, Scoreboard:
		s.advance(now)
	}
}

// nextRound returns the next round whose target is still in the game, or zero.
func (s *State) nextRound() int {
	for n := s.Round + 1; n <= len(s.Rounds); n++ {
		if !s.player(s.Rounds[n-1].TargetID).Left {
			return n
		}
	}
	return 0
}

// short reports that too few players remain: with one forger, the vote has one choice.
// Disconnected players still count. The room makes them leave after its grace period.
func (s *State) short() bool {
	n := 0
	for _, p := range s.Players {
		if !p.Left {
			n++
		}
	}
	return n < s.Config.MinPlayers
}

func (s *State) advance(now time.Time) {
	next := s.nextRound()
	if next == 0 || s.short() {
		s.end(now, next == 0)
		return
	}
	s.Round = next
	for i := range s.Players {
		s.Players[i].RoundStart = s.Players[i].Score
	}
	s.enter(RoundIntro, now, s.Config.Intro)
}

func (s *State) end(now time.Time, completed bool) {
	s.Phase = GameOver
	s.Deadline = time.Time{}
	s.EndedAt = now
	s.Completed = completed
}

func (s *State) presence(e games.Presence, now time.Time) error {
	p := s.player(e.PlayerID)
	if p == nil || p.Left {
		return invalidPlayer
	}
	p.Connected = e.Connected && !e.Left
	p.Left = e.Left
	switch s.Phase {
	case RoundIntro, Answering, Voting:
	default:
		// Points are already awarded; advance checks who is left.
		return nil
	}
	if s.short() {
		s.end(now, false)
		return nil
	}
	if p.Left && s.current().TargetID == p.ID {
		s.enter(RoundSkipped, now, s.Config.Skipped)
		return nil
	}
	s.finishAnswering(now)
	s.finishVoting(now)
	return nil
}

func (s *State) answer(e games.AnswerIntent, now time.Time) error {
	if s.Phase != Answering || !now.Before(s.Deadline) {
		return games.WrongPhase
	}
	if p := s.player(e.PlayerID); p == nil || !p.Connected {
		return invalidPlayer
	}
	r := s.current()
	if e.PromptID != r.Prompt.ID {
		return OtherPrompt
	}
	text, err := games.CleanAnswer(e.Text)
	if err != nil {
		return err
	}
	if utf8.RuneCountInString(text) > s.Config.MaxAnswerLength || (e.Submit && text == "") {
		return games.InvalidAnswer
	}
	entry := r.Entries[e.PlayerID]
	if entry.Submitted {
		return AnswerLocked
	}
	entry.Draft = text
	if e.Submit {
		entry.Text = text
		entry.Submitted = true
	}
	r.Entries[e.PlayerID] = entry
	s.finishAnswering(now)
	return nil
}

// finishAnswering ends the phase early once nobody present is still writing. It always
// waits for the target, who may be reconnecting: without them there is no round.
func (s *State) finishAnswering(now time.Time) {
	if s.Phase != Answering {
		return
	}
	r := s.current()
	for _, p := range s.Players {
		if (p.Connected || p.ID == r.TargetID) && !r.Entries[p.ID].Submitted {
			return
		}
	}
	s.closeAnswering(now)
}

func (s *State) closeAnswering(now time.Time) {
	r := s.current()
	for id, entry := range r.Entries {
		if !entry.Submitted {
			entry.Text = entry.Draft
			entry.Submitted = true
			r.Entries[id] = entry
		}
	}
	if r.Entries[r.TargetID].Text == "" {
		s.enter(RoundSkipped, now, s.Config.Skipped)
		return
	}
	r.collect()
	if len(r.Answers) < 2 {
		// Nobody wrote a different answer, so there is nothing to vote on.
		s.reveal(now)
		return
	}
	s.enter(Voting, now, s.Config.Voting)
	s.finishVoting(now)
}

// collect turns entries into the choices of the vote. IDs, order and the wording kept for
// a shared answer follow the random order only, so none of them hints at who wrote what.
func (r *Round) collect() {
	index := map[string]int{}
	for _, id := range r.Order {
		text := r.Entries[id].Text
		if text == "" {
			continue
		}
		key := normalize(text)
		i, seen := index[key]
		if !seen {
			i = len(r.Answers)
			index[key] = i
			r.Answers = append(r.Answers, Answer{ID: fmt.Sprintf("%s-a%d", r.ID, i+1), Text: text})
		}
		r.Answers[i].Authors = append(r.Answers[i].Authors, Author{PlayerID: id})
		r.Answers[i].Real = r.Answers[i].Real || id == r.TargetID
	}
}

// normalize makes answers comparable: case, spacing and punctuation do not matter.
func normalize(text string) string {
	key := strings.Map(func(c rune) rune {
		if unicode.IsSpace(c) || unicode.IsPunct(c) || unicode.Is(unicode.Cf, c) {
			return -1
		}
		return unicode.ToLower(c)
	}, text)
	if key == "" { // Only punctuation, such as "???".
		return text
	}
	return key
}

func (s *State) vote(playerID, roundID, answerID string, lock bool, now time.Time) error {
	if s.Phase != Voting || !now.Before(s.Deadline) {
		return games.WrongPhase
	}
	r := s.current()
	if p := s.player(playerID); p == nil || !p.Connected || playerID == r.TargetID {
		return NotEligible
	}
	if roundID != r.ID {
		return InvalidVote
	}
	found := false
	for _, a := range r.Answers {
		if a.ID != answerID {
			continue
		}
		if a.by(playerID) {
			return OwnAnswer
		}
		found = true
	}
	if !found {
		return InvalidVote
	}
	if r.Votes[playerID].Locked {
		return VoteLocked
	}
	r.Votes[playerID] = Vote{AnswerID: answerID, Locked: lock}
	s.finishVoting(now)
	return nil
}

func (s *State) finishVoting(now time.Time) {
	if s.Phase != Voting {
		return
	}
	r := s.current()
	for _, p := range s.Players {
		if p.Connected && p.ID != r.TargetID && !r.Votes[p.ID].Locked {
			return
		}
	}
	s.reveal(now)
}

func (s *State) reveal(now time.Time) {
	r := s.current()
	truth := map[string]bool{} // everyone who wrote the real answer
	for _, a := range r.Answers {
		for _, author := range a.Authors {
			truth[author.PlayerID] = truth[author.PlayerID] || a.Real
		}
	}
	for i := range r.Answers {
		a := &r.Answers[i]
		for voter, vote := range r.Votes {
			// A player who wrote the real answer was asked to vote like everyone else, so
			// that nothing gave the answer away. Their vote does not count.
			if vote.AnswerID != a.ID || truth[voter] {
				continue
			}
			a.Votes++
			if a.Real {
				s.player(voter).Score += s.Config.SpotPoints
			}
		}
		for j := range a.Authors {
			author := &a.Authors[j]
			switch {
			case !a.Real:
				author.Points = a.Votes * s.Config.FoolPoints
			case author.PlayerID == r.TargetID:
				author.Points = a.Votes * s.Config.RecognisedPoints
			default:
				author.Points = s.Config.SpotPoints
			}
			s.player(author.PlayerID).Score += author.Points
		}
	}
	s.enter(Reveal, now, s.Config.Reveal)
}

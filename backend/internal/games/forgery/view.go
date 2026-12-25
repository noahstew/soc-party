package forgery

import (
	"slices"
	"time"
)

type PlayerView struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Connected  bool   `json:"connected"`
	Left       bool   `json:"left"`
	Score      int    `json:"score"`
	RoundDelta int    `json:"roundDelta"`
	Finished   bool   `json:"finished"`
}

type PromptView struct {
	ID        string `json:"id"`
	Text      string `json:"text"`
	Draft     string `json:"draft,omitempty"`
	Submitted bool   `json:"submitted"`
}

type AuthorView struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Points int    `json:"points"`
}

// AnswerView is one answer. Own marks the recipient's own answer. The rest is filled in
// only at the reveal.
type AnswerView struct {
	ID      string       `json:"id"`
	Text    string       `json:"text"`
	Own     bool         `json:"own,omitempty"`
	Real    bool         `json:"real,omitempty"`
	Votes   int          `json:"votes,omitempty"`
	Authors []AuthorView `json:"authors,omitempty"`
}

// GameView is what one player may see. Game tells clients which game's state it is.
type GameView struct {
	Game             string       `json:"game"`
	Phase            Phase        `json:"phase"`
	Round            int          `json:"round"`
	Rounds           int          `json:"rounds"`
	TargetID         string       `json:"targetId"`
	DeadlineMs       int64        `json:"deadlineMs,omitempty"`
	ServerNowMs      int64        `json:"serverNowMs"`
	EndedAtMs        int64        `json:"endedAtMs,omitempty"`
	Players          []PlayerView `json:"players"`
	Prompt           *PromptView  `json:"prompt,omitempty"`
	MatchupID        string       `json:"matchupId,omitempty"`
	Answers          []AnswerView `json:"answers,omitempty"`
	CanVote          bool         `json:"canVote,omitempty"`
	VoteSubmitted    bool         `json:"voteSubmitted,omitempty"`
	SelectedAnswerID string       `json:"selectedAnswerId,omitempty"`
}

func (s *State) view(playerID string, now time.Time) (GameView, error) {
	if s.player(playerID) == nil {
		return GameView{}, invalidPlayer
	}
	r := s.current()
	v := GameView{
		Game: Module{}.ID(), Phase: s.Phase, Round: s.Round, Rounds: len(s.Rounds),
		TargetID: r.TargetID, ServerNowMs: now.UnixMilli(),
		Players: make([]PlayerView, 0, len(s.Players)),
	}
	if !s.Deadline.IsZero() {
		v.DeadlineMs = s.Deadline.UnixMilli()
	}
	if s.Phase == GameOver {
		v.EndedAtMs = s.EndedAt.UnixMilli()
	}
	for _, p := range s.Players {
		v.Players = append(v.Players, PlayerView{
			ID: p.ID, Name: p.Name, Connected: p.Connected, Left: p.Left,
			Score: p.Score, RoundDelta: p.Score - p.RoundStart, Finished: s.finished(p.ID),
		})
	}
	switch s.Phase {
	case Answering:
		entry := r.Entries[playerID]
		v.Prompt = &PromptView{ID: r.Prompt.ID, Text: r.Prompt.Text, Draft: entry.Draft, Submitted: entry.Submitted}
	case RoundSkipped:
		v.Prompt = &PromptView{ID: r.Prompt.ID, Text: r.Prompt.Text}
	case Voting, Reveal:
		v.Prompt = &PromptView{ID: r.Prompt.ID, Text: r.Prompt.Text}
		v.MatchupID = r.ID
		v.CanVote = s.Phase == Voting && playerID != r.TargetID
		vote := r.Votes[playerID]
		v.SelectedAnswerID = vote.AnswerID
		v.VoteSubmitted = vote.Locked
		for _, a := range r.Answers {
			answer := AnswerView{ID: a.ID, Text: a.Text, Own: a.by(playerID)}
			if s.Phase == Reveal {
				answer.Real = a.Real
				answer.Votes = a.Votes
				answer.Authors = s.authors(a, r.TargetID)
			}
			v.Answers = append(v.Answers, answer)
		}
	}
	return v, nil
}

// authors lists who wrote an answer, the target first.
func (s *State) authors(a Answer, targetID string) []AuthorView {
	views := make([]AuthorView, 0, len(a.Authors))
	for _, author := range a.Authors {
		view := AuthorView{ID: author.PlayerID, Name: s.player(author.PlayerID).Name, Points: author.Points}
		if author.PlayerID == targetID {
			views = slices.Insert(views, 0, view)
		} else {
			views = append(views, view)
		}
	}
	return views
}

func (s *State) finished(playerID string) bool {
	r := s.current()
	switch s.Phase {
	case Answering:
		return r.Entries[playerID].Submitted
	case Voting:
		return playerID == r.TargetID || r.Votes[playerID].Locked
	default:
		return false
	}
}

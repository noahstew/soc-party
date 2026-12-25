// Package forgery implements deterministic, I/O-free rules for Forgery: one player answers
// a question about themselves, the others fake that answer, and the group votes on which
// is real. Rules: docs/games/forgery.md.
package forgery

import (
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"

	"example.com/soc-party/backend/internal/games"
)

const (
	NotEligible   games.Code = "not_eligible_to_vote"
	InvalidVote   games.Code = "invalid_vote"
	VoteLocked    games.Code = "vote_locked"
	OwnAnswer     games.Code = "cannot_pick_own_answer"
	AnswerLocked  games.Code = "answer_locked"
	OtherPrompt   games.Code = "unassigned_prompt"
	invalidConfig games.Code = "invalid_config"
	invalidStart  games.Code = "invalid_start"
	invalidState  games.Code = "invalid_state"
	invalidPlayer games.Code = "invalid_player"
	unknownEvent  games.Code = "unknown_event"
)

// namePlaceholder is replaced by the target's name in a prompt.
const namePlaceholder = "{name}"

type Config struct {
	MinPlayers, MaxPlayers int
	// MaxAnswerLength is in Unicode code points.
	MaxAnswerLength int
	// SpotPoints go to a player who finds, or happens to write, the real answer.
	// FoolPoints go to a fake's authors, and RecognisedPoints to the target, per vote.
	SpotPoints, FoolPoints, RecognisedPoints              int
	Intro, Answering, Voting, Reveal, Skipped, Scoreboard time.Duration
}

func DefaultConfig() Config {
	return Config{
		MinPlayers: 3, MaxPlayers: 8, MaxAnswerLength: 45,
		SpotPoints: 200, FoolPoints: 100, RecognisedPoints: 100,
		Intro: 4 * time.Second, Answering: 60 * time.Second, Voting: 30 * time.Second,
		Reveal: 12 * time.Second, Skipped: 5 * time.Second, Scoreboard: 8 * time.Second,
	}
}

func (c Config) validate() error {
	if c.MinPlayers < 3 || c.MaxPlayers > 8 || c.MaxPlayers < c.MinPlayers || c.MaxAnswerLength < 1 || c.MaxAnswerLength > 45 || c.SpotPoints < 0 || c.FoolPoints < 0 || c.RecognisedPoints < 0 {
		return invalidConfig
	}
	for _, d := range []time.Duration{c.Intro, c.Answering, c.Voting, c.Reveal, c.Skipped, c.Scoreboard} {
		if d <= 0 {
			return invalidConfig
		}
	}
	return nil
}

type Phase string

const (
	RoundIntro Phase = "round_intro"
	Answering  Phase = "answering"
	Voting     Phase = "voting"
	Reveal     Phase = "reveal"
	// RoundSkipped means the target gave no answer or left, so there is nothing to find.
	RoundSkipped Phase = "round_skipped"
	Scoreboard   Phase = "round_scoreboard"
	GameOver     Phase = "game_over"
)

type Player struct {
	ID, Name          string
	Connected, Left   bool
	Score, RoundStart int
}

// Entry is what one player wrote in a round.
type Entry struct {
	Draft, Text string
	Submitted   bool
}

// Author is a player who wrote an answer, with the points it earned them.
type Author struct {
	PlayerID string
	Points   int
}

// Answer is one choice in the vote. Players who wrote the same thing share it.
type Answer struct {
	ID, Text string
	Authors  []Author
	Real     bool
	Votes    int
}

func (a Answer) by(playerID string) bool {
	return slices.ContainsFunc(a.Authors, func(author Author) bool { return author.PlayerID == playerID })
}

// Vote is a player's selection. One that is not locked still counts when time runs out.
type Vote struct {
	AnswerID string
	Locked   bool
}

type Round struct {
	ID, TargetID string
	Prompt       games.Prompt
	// Order lists every player at random. Answers are shown in this order.
	Order   []string
	Entries map[string]Entry
	Answers []Answer
	Votes   map[string]Vote
}

type State struct {
	Config   Config
	Phase    Phase
	Round    int // from 1
	Deadline time.Time
	EndedAt  time.Time
	Players  []Player
	Rounds   []Round // one per player, in playing order
	// Completed means every round was played, as opposed to too many players leaving.
	Completed bool
}

// newState draws every random choice of the game, so later events need no randomness.
func newState(config Config, start games.Start, input games.Input) (*State, error) {
	if err := config.validate(); err != nil {
		return nil, err
	}
	n := len(start.Players)
	if n < config.MinPlayers || n > config.MaxPlayers || input.Random == nil {
		return nil, invalidStart
	}
	s := &State{Config: config, Phase: RoundIntro, Round: 1, Deadline: input.Now.Add(config.Intro)}
	ids := make([]string, 0, n)
	for _, p := range start.Players {
		if p.ID == "" || slices.Contains(ids, p.ID) {
			return nil, invalidStart
		}
		ids = append(ids, p.ID)
		s.Players = append(s.Players, Player{ID: p.ID, Name: p.Name, Connected: true})
	}
	prompts, err := games.SelectPrompts(start.Prompts, n, input.Random)
	if err != nil {
		return nil, err
	}
	targets := slices.Clone(ids)
	games.Shuffle(targets, input.Random)
	for i, target := range targets {
		prompt := prompts[i]
		prompt.Text = strings.ReplaceAll(prompt.Text, namePlaceholder, s.player(target).Name)
		order := slices.Clone(ids)
		games.Shuffle(order, input.Random)
		s.Rounds = append(s.Rounds, Round{ID: fmt.Sprintf("r%d", i+1), TargetID: target, Prompt: prompt, Order: order, Entries: map[string]Entry{}, Votes: map[string]Vote{}})
	}
	return s, nil
}

// clone copies everything a transition may change. Finished and future rounds are never
// changed, so they are shared.
func (s *State) clone() *State {
	next := *s
	next.Players = slices.Clone(s.Players)
	next.Rounds = slices.Clone(s.Rounds)
	r := next.current()
	r.Entries = maps.Clone(r.Entries)
	r.Votes = maps.Clone(r.Votes)
	r.Answers = slices.Clone(r.Answers)
	for i := range r.Answers {
		r.Answers[i].Authors = slices.Clone(r.Answers[i].Authors)
	}
	return &next
}

func (s *State) current() *Round { return &s.Rounds[s.Round-1] }

func (s *State) player(id string) *Player {
	for i := range s.Players {
		if s.Players[i].ID == id {
			return &s.Players[i]
		}
	}
	return nil
}

// Module adapts the rules to the room runtime.
type Module struct{ Config Config }

func (Module) ID() string { return "forgery" }

func (m Module) Transition(state, event any, input games.Input) (any, []any, error) {
	var next *State
	var err error
	if start, ok := event.(games.Start); ok {
		next, err = newState(m.Config, start, input)
	} else {
		current, ok := state.(*State)
		if !ok {
			return nil, nil, invalidState
		}
		next = current.clone()
		err = next.apply(event, input.Now)
	}
	if err != nil {
		return nil, nil, err
	}
	effects := []any{}
	if !next.Deadline.IsZero() {
		effects = append(effects, games.Schedule{At: next.Deadline})
	}
	return next, effects, nil
}

func (Module) Project(state any, playerID string, now time.Time) (any, error) {
	current, ok := state.(*State)
	if !ok {
		return nil, invalidState
	}
	return current.view(playerID, now)
}

func (Module) Over(state any) bool {
	current, ok := state.(*State)
	return ok && current.Phase == GameOver
}

// Completed implements games.Completer.
func (Module) Completed(state any) bool {
	current, ok := state.(*State)
	return ok && current.Phase == GameOver && current.Completed
}

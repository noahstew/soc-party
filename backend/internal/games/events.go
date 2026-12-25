package games

import "time"

// Code is a stable, player-safe error code. Clients branch on it; see docs/PROTOCOL.md.
type Code string

func (c Code) Error() string { return string(c) }

const (
	WrongPhase       Code = "wrong_phase"
	InvalidAnswer    Code = "invalid_answer"
	NotEnoughPrompts Code = "not_enough_prompts"
	RateLimited      Code = "rate_limited"
)

// The room runtime speaks to every module with the events below and nothing else. A
// module returns an error for an event it has no use for.

// Player is a member of the room when a game starts.
type Player struct{ ID, Name string }

// Prompt is one approved line of content from a selected pack.
type Prompt struct{ ID, Text string }

// Start creates a game; the state passed with it is nil.
type Start struct {
	Players []Player
	Prompts []Prompt
}

// Tick reports that a scheduled time was reached.
type Tick struct{}

// Presence reports a player disconnecting, returning or leaving for good.
type Presence struct {
	PlayerID        string
	Connected, Left bool
}

// AnswerIntent saves a draft, or locks an answer when Submit is set.
type AnswerIntent struct {
	PlayerID, PromptID, Text string
	Submit                   bool
}

// VoteIntent submits and locks one vote.
type VoteIntent struct{ PlayerID, MatchupID, AnswerID string }

// VoteDraftIntent changes a selection without locking it.
type VoteDraftIntent struct{ PlayerID, MatchupID, AnswerID string }

// FinalVoteIntent submits a ballot of several picks.
type FinalVoteIntent struct {
	PlayerID  string
	AnswerIDs []string
}

// Schedule is the effect that asks the runtime for a Tick at a time. Without one, the
// game has nothing to wait for.
type Schedule struct{ At time.Time }

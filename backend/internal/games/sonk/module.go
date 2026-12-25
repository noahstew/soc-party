package sonk

import (
	"time"

	"example.com/soc-party/backend/internal/games"
)

type Module struct{ Config Config }

func (Module) ID() string { return "sonk" }

// fromRoom turns the room runtime's events into the engine's own.
func fromRoom(event any) any {
	switch e := event.(type) {
	case games.Start:
		start := Start{Prompts: e.Prompts}
		for _, p := range e.Players {
			start.Players = append(start.Players, Player{ID: p.ID, Name: p.Name, Connected: true})
		}
		return start
	case games.AnswerIntent:
		return AnswerIntent(e)
	case games.VoteIntent:
		return VoteIntent(e)
	case games.VoteDraftIntent:
		return VoteDraftIntent(e)
	case games.FinalVoteIntent:
		return FinalVoteIntent(e)
	default:
		return event
	}
}

func (m Module) Transition(state, event any, input games.Input) (any, []any, error) {
	var next *State
	var err error
	event = fromRoom(event)
	if start, ok := event.(Start); ok {
		if start.Config == (Config{}) {
			start.Config = m.Config
		}
		next, err = New(start, input)
	} else {
		current, ok := state.(*State)
		if !ok {
			return nil, nil, Code("invalid_state")
		}
		next, err = Apply(current, event, input)
	}
	if err != nil {
		return nil, nil, err
	}
	effects := []any{}
	if at := next.NextTick(); !at.IsZero() {
		effects = append(effects, Schedule{At: at})
	}
	return next, effects, nil
}

// Over reports whether state is a finished game, completed or cut short.
func (Module) Over(state any) bool {
	current, ok := state.(*State)
	return ok && current.Phase == GameOver
}

// Completed reports whether state is a game that ended normally; see games.Completer.
func (Module) Completed(state any) bool {
	current, ok := state.(*State)
	return ok && current.Phase == GameOver && current.Completed
}

func (Module) Project(state any, playerID string, now time.Time) (any, error) {
	current, ok := state.(*State)
	if !ok {
		return nil, Code("invalid_state")
	}
	return current.View(playerID, now)
}

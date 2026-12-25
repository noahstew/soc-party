package platform

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/games"
	"example.com/soc-party/backend/internal/games/forgery"
	"example.com/soc-party/backend/internal/games/sonk"
	"example.com/soc-party/backend/internal/protocol"
)

// twoGames opens a room that can play sonk or Forgery, with three connected players.
func twoGames(t *testing.T, forgeryPrompts PromptSource) (*Registry, string, []protocol.Session, []<-chan []byte) {
	t.Helper()
	ctx := context.Background()
	r := NewRegistry(&memoryRepo{}, func(context.Context) ([]protocol.Game, error) {
		return []protocol.Game{
			{ID: "sonk", Title: "sonk", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}},
			{ID: "forgery", Title: "Forgery", Packs: []protocol.Pack{{Slug: forgery.PackSlug, Title: forgery.PackTitle}}},
		}, nil
	})
	t.Cleanup(r.Close)
	config := forgery.DefaultConfig()
	config.Intro, config.Reveal, config.Scoreboard = time.Millisecond, time.Millisecond, time.Millisecond
	if err := r.RegisterGame(forgery.Module{Config: config}, forgeryPrompts); err != nil {
		t.Fatal(err)
	}
	// Registered last: each game must keep its own prompts.
	if err := r.RegisterGame(sonk.Module{Config: sonk.DefaultConfig()}, func(context.Context, []string) ([]games.Prompt, error) {
		return nil, errors.New("sonk prompts were loaded")
	}); err != nil {
		t.Fatal(err)
	}
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	code := owner.Lobby.Code
	sessions := []protocol.Session{owner}
	for _, name := range []string{"A", "B"} {
		guest, err := r.Join(ctx, code, name)
		if err != nil {
			t.Fatal(err)
		}
		sessions = append(sessions, guest)
	}
	updates := []<-chan []byte{}
	for _, session := range sessions {
		_, ch, err := r.Subscribe(ctx, code, session.Token)
		if err != nil {
			t.Fatal(err)
		}
		updates = append(updates, ch)
	}
	selected := true
	if err := r.Command(ctx, code, owner.Token, "select_game", &protocol.GameSelection{GameID: "forgery"}); err != nil {
		t.Fatal(err)
	}
	if err := r.Command(ctx, code, owner.Token, "select_pack", &protocol.PackSelection{GameID: "forgery", PackSlug: forgery.PackSlug, Selected: &selected}); err != nil {
		t.Fatal(err)
	}
	return r, code, sessions, updates
}

func officialForgery(context.Context, []string) ([]games.Prompt, error) {
	return forgery.Prompts(), nil
}

// waitFor returns the first game view in the wanted phase and round.
func waitFor(t *testing.T, ch <-chan []byte, phase forgery.Phase, round int) forgery.GameView {
	t.Helper()
	deadline := time.After(3 * time.Second)
	for {
		select {
		case data := <-ch:
			var e protocol.Envelope
			var view forgery.GameView
			if err := json.Unmarshal(data, &e); err != nil {
				t.Fatal(err)
			}
			if e.Type != "game_state" {
				continue
			}
			if err := json.Unmarshal(e.Payload, &view); err != nil {
				t.Fatal(err)
			}
			if view.Game != "forgery" {
				t.Fatalf("game=%q", view.Game)
			}
			if view.Phase == phase && view.Round == round {
				return view
			}
		case <-deadline:
			t.Fatalf("no %s in round %d", phase, round)
		}
	}
}

func TestForgeryPlaysInTheSameRoomRuntime(t *testing.T) {
	r, code, sessions, updates := twoGames(t, officialForgery)
	ctx := context.Background()
	command := func(player int, kind string, payload any) {
		t.Helper()
		if err := r.Command(ctx, code, sessions[player].Token, kind, payload); err != nil {
			t.Fatalf("%s by %d: %v", kind, player, err)
		}
	}
	command(0, "start_game", &protocol.Empty{})
	for round := 1; round <= 3; round++ {
		target := -1
		prompt := waitFor(t, updates[0], forgery.Answering, round)
		for i, session := range sessions {
			if session.Lobby.YouID == prompt.TargetID {
				target = i
			}
		}
		if err := r.Command(ctx, code, sessions[0].Token, "return_to_lobby", &protocol.Empty{}); err != games.WrongPhase {
			t.Fatalf("return during a game=%v", err)
		}
		for i := range sessions {
			command(i, "submit_answer", &protocol.Draft{PromptID: prompt.Prompt.ID, Text: "answer " + sessions[i].Lobby.YouID})
		}
		// Read every view before voting: the last vote ends the phase.
		views := make([]forgery.GameView, len(sessions))
		for i := range sessions {
			views[i] = waitFor(t, updates[i], forgery.Voting, round)
		}
		for i, view := range views {
			if view.CanVote == (i == target) {
				t.Fatalf("canVote=%v for %d, target %d", view.CanVote, i, target)
			}
			for _, a := range view.Answers {
				if view.CanVote && a.Text == "answer "+prompt.TargetID {
					command(i, "update_vote", &protocol.Vote{MatchupID: view.MatchupID, AnswerID: a.ID})
					command(i, "cast_vote", &protocol.Vote{MatchupID: view.MatchupID, AnswerID: a.ID})
				}
			}
		}
	}
	over := waitFor(t, updates[0], forgery.GameOver, 3)
	for _, p := range over.Players {
		if p.Score != 2*200+2*100 {
			t.Fatalf("%s scored %d", p.Name, p.Score)
		}
	}
	command(0, "return_to_lobby", &protocol.Empty{})
	if lobby := readLobby(t, updates[0]); lobby.GameID != "forgery" || !lobby.CanStart {
		t.Fatalf("lobby after the game=%+v", lobby)
	}
	if err := r.Command(ctx, code, sessions[0].Token, "return_to_lobby", &protocol.Empty{}); err != games.WrongPhase {
		t.Fatalf("return from the lobby=%v", err)
	}
}

func TestStartRejectsPromptsLoadedForAnotherGame(t *testing.T) {
	loading, resume := make(chan struct{}), make(chan struct{})
	r, code, sessions, _ := twoGames(t, func(context.Context, []string) ([]games.Prompt, error) {
		close(loading)
		<-resume
		return forgery.Prompts(), nil
	})
	ctx := context.Background()
	started := make(chan error, 1)
	go func() { started <- r.Command(ctx, code, sessions[0].Token, "start_game", &protocol.Empty{}) }()
	<-loading
	selected := true
	if err := r.Command(ctx, code, sessions[0].Token, "select_game", &protocol.GameSelection{GameID: "sonk"}); err != nil {
		t.Fatal(err)
	}
	if err := r.Command(ctx, code, sessions[0].Token, "select_pack", &protocol.PackSelection{GameID: "sonk", PackSlug: "og", Selected: &selected}); err != nil {
		t.Fatal(err)
	}
	close(resume)
	if err := <-started; !errors.Is(err, ErrConflict) {
		t.Fatalf("sonk started with Forgery prompts: %v", err)
	}
}

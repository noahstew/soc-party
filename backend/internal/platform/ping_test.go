package platform

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/games/zinger"
	"example.com/soc-party/backend/internal/protocol"
)

type countingRepo struct {
	memoryRepo
	saves atomic.Int64
}

func (c *countingRepo) Save(ctx context.Context, s Record, create bool) error {
	c.saves.Add(1)
	return c.memoryRepo.Save(ctx, s, create)
}

func TestPingKeepsRoomAliveWithoutSaveOrBroadcast(t *testing.T) {
	ctx := context.Background()
	repo := &countingRepo{}
	r := NewRegistry(repo, testCatalog)
	t.Cleanup(r.Close)
	var offset atomic.Int64
	start := time.Now()
	r.now = func() time.Time { return start.Add(time.Duration(offset.Load())) }
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	code := owner.Lobby.Code
	_, updates, err := r.Subscribe(ctx, code, owner.Token)
	if err != nil {
		t.Fatal(err)
	}
	readLobby(t, updates)
	saves := repo.saves.Load()

	// Three steps pass the idle limit in total, but no single gap does.
	for range 3 {
		offset.Add(int64(Idle - time.Minute))
		if err := r.Command(ctx, code, owner.Token, "ping", &protocol.Empty{}); err != nil {
			t.Fatalf("ping: %v", err)
		}
	}
	if err := r.Command(ctx, code, "wrong", "ping", &protocol.Empty{}); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("unauthenticated ping: %v", err)
	}
	if got := repo.saves.Load(); got != saves {
		t.Fatalf("pings saved %d times", got-saves)
	}
	select {
	case <-updates:
		t.Fatal("ping was broadcast")
	default:
	}

	// Without another ping the room idles out.
	offset.Add(int64(Idle))
	if err := r.Command(ctx, code, owner.Token, "ping", &protocol.Empty{}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("idle room: %v", err)
	}
}

func TestDraftLimitAllowsFastTyping(t *testing.T) {
	ctx := context.Background()
	r := NewRegistry(&memoryRepo{}, testCatalog)
	t.Cleanup(r.Close)
	var offset atomic.Int64
	start := time.Now()
	r.now = func() time.Time { return start.Add(time.Duration(offset.Load())) }
	config := zinger.DefaultConfig()
	config.Intro = time.Millisecond
	if err := r.RegisterGame(zinger.Module{Config: config}, func(context.Context, []string) ([]zinger.Prompt, error) {
		prompts := make([]zinger.Prompt, 17)
		for i := range prompts {
			prompts[i] = zinger.Prompt{ID: fmt.Sprint(i), Text: fmt.Sprintf("Prompt %d", i)}
		}
		return prompts, nil
	}); err != nil {
		t.Fatal(err)
	}
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	code := owner.Lobby.Code
	_, updates, err := r.Subscribe(ctx, code, owner.Token)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"A", "B"} {
		guest, err := r.Join(ctx, code, name)
		if err != nil {
			t.Fatal(err)
		}
		if _, _, err := r.Subscribe(ctx, code, guest.Token); err != nil {
			t.Fatal(err)
		}
	}
	if err := r.Command(ctx, code, owner.Token, "start_game", &protocol.Empty{}); err != nil {
		t.Fatal(err)
	}
	offset.Add(int64(config.Intro)) // The round intro is over on the game clock.
	view := readGame(t, updates)
	for view.Phase != zinger.Answering {
		view = readGame(t, updates)
	}
	draft := func(text string) error {
		return r.Command(ctx, code, owner.Token, "update_draft", &protocol.Draft{PromptID: view.Prompts[0].ID, Text: text})
	}
	for i := range 40 { // Ten seconds of the client's 250 ms debounce, with pings between.
		offset.Add(int64(250 * time.Millisecond))
		if err := draft(fmt.Sprint("draft ", i)); err != nil {
			t.Fatalf("draft %d: %v", i, err)
		}
		if err := r.Command(ctx, code, owner.Token, "ping", &protocol.Empty{}); err != nil {
			t.Fatal(err)
		}
	}
	if err := draft("too soon"); err != zinger.Code("rate_limited") {
		t.Fatalf("draft within 100 ms: %v", err)
	}
	offset.Add(int64(100 * time.Millisecond))
	if err := draft("on time"); err != nil {
		t.Fatal(err)
	}
	if view = readGame(t, updates); view.Prompts[0].Draft != "on time" {
		t.Fatalf("draft=%q", view.Prompts[0].Draft)
	}
}

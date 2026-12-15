package platform

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"example.com/soc-party/backend/internal/protocol"
)

func assertClients(t *testing.T, r *Registry, want map[Client]int) {
	t.Helper()
	r.mu.Lock()
	defer r.mu.Unlock()
	if fmt.Sprint(r.clients) != fmt.Sprint(want) {
		t.Fatalf("client slots=%v, want %v", r.clients, want)
	}
}

// closed waits until the actor has ended, which is when its slots are free.
func closed(t *testing.T, r *Registry, code string, end func()) {
	t.Helper()
	r.mu.Lock()
	a := r.rooms[code]
	r.mu.Unlock()
	end()
	receive(t, a.done, "the room to close")
}

func TestClientRoomLimit(t *testing.T) {
	ctx := context.Background()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	defer r.Close()
	var last protocol.Session
	for range maxClientRooms {
		var err error
		if last, err = r.Create(ctx, "Owner", "a"); err != nil {
			t.Fatal(err)
		}
	}
	repo.hook = func(context.Context, Record) error { t.Error("refused creation reached the database"); return nil }
	if _, err := r.Create(ctx, "Owner", "a"); !errors.Is(err, ErrTooManyRooms) {
		t.Fatalf("over the client limit: %v", err)
	}
	repo.hook = nil
	// Other clients and unknown ones are unaffected.
	for _, client := range []Client{"b", "", ""} {
		if _, err := r.Create(ctx, "Owner", client); err != nil {
			t.Fatalf("client %q: %v", client, err)
		}
	}
	assertClients(t, r, map[Client]int{"a": maxClientRooms, "b": 1})
	closed(t, r, last.Lobby.Code, func() {
		if err := r.Command(ctx, last.Lobby.Code, last.Token, "leave_room", &protocol.Empty{}); err != nil {
			t.Fatal(err)
		}
	})
	if _, err := r.Create(ctx, "Owner", "a"); err != nil {
		t.Fatalf("slot of the closed room not released: %v", err)
	}
	r.Close()
	assertClients(t, r, map[Client]int{})
}

func TestClientSlotReleasedOnEveryFailure(t *testing.T) {
	ctx := context.Background()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	defer r.Close()
	repo.hook = func(context.Context, Record) error { return errors.New("offline") }
	if _, err := r.Create(ctx, "Owner", "a"); err == nil {
		t.Fatal("save failure ignored")
	}
	repo.hook = func(context.Context, Record) error { return ErrConflict } // Every code is taken.
	if _, err := r.Create(ctx, "Owner", "a"); err == nil {
		t.Fatal("conflicts ignored")
	}
	if _, err := r.Create(ctx, "", "a"); err == nil {
		t.Fatal("invalid name accepted")
	}
	repo.hook = func(context.Context, Record) error { panic("save") }
	func() {
		defer func() { _ = recover() }()
		_, _ = r.Create(ctx, "Owner", "a")
	}()
	assertClients(t, r, map[Client]int{})
	assertNoReservations(t, r, 0)
}

func TestClientLimitCountsUnfinishedCreations(t *testing.T) {
	ctx := context.Background()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	t.Cleanup(r.Close)
	g := newGate(t)
	repo.hook = func(context.Context, Record) error { g.wait(); return nil }
	results := make(chan error, 2*maxClientRooms)
	for range cap(results) {
		go func() { _, err := r.Create(ctx, "Owner", "a"); results <- err }()
	}
	for range maxClientRooms {
		if err := receive(t, results, "a refusal"); !errors.Is(err, ErrTooManyRooms) {
			t.Fatalf("over the limit: %v", err)
		}
	}
	// Shutdown during the saves closes those rooms and frees every slot.
	done := make(chan struct{})
	go func() { r.Close(); close(done) }()
	receive(t, r.ctx.Done(), "shutdown to start")
	g.open()
	receive(t, done, "Close")
	for range maxClientRooms { // Some may have been refused by the shutdown instead.
		_ = receive(t, results, "a creation")
	}
	assertClients(t, r, map[Client]int{})
	assertNoReservations(t, r, 0)
}

// A request that closes its room is answered just before done closes. When the caller
// finds both ready, it must still get the answer, not ErrNotFound (#75's flake).
func TestAwaitPrefersReplyOverClosedRoom(t *testing.T) {
	done := make(chan struct{})
	close(done)
	for range 200 { // select picks at random, so one pass could hide the bug
		reply := make(chan result, 1)
		reply <- result{value: "left"}
		if value, err := await(context.Background(), reply, done); err != nil || value != "left" {
			t.Fatalf("answered request reported (%v, %v)", value, err)
		}
	}
	if _, err := await(context.Background(), make(chan result, 1), done); !errors.Is(err, ErrNotFound) {
		t.Fatalf("room stopped without an answer: %v", err)
	}
}

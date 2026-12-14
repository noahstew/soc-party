package platform

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/protocol"
)

// hookRepo runs hook before each creation save; an error from hook fails the save.
type hookRepo struct {
	memoryRepo
	hook func(context.Context, Record) error
}

func (h *hookRepo) Save(ctx context.Context, s Record, create bool) error {
	if create && h.hook != nil {
		if err := h.hook(ctx, s); err != nil {
			return err
		}
	}
	return h.memoryRepo.Save(ctx, s, create)
}

func (h *hookRepo) statuses() map[string]string {
	h.mu.Lock()
	defer h.mu.Unlock()
	got := make(map[string]string)
	for code, s := range h.records {
		got[code] = s.Status
	}
	return got
}

// gate blocks callers of wait until open, reporting each arrival.
type gate struct {
	entered chan struct{}
	release chan struct{}
	open    func()
}

func newGate(t *testing.T) *gate {
	g := &gate{entered: make(chan struct{}, 1024), release: make(chan struct{})}
	g.open = sync.OnceFunc(func() { close(g.release) })
	t.Cleanup(g.open) // Runs before the registry's Close, which was registered earlier.
	return g
}
func (g *gate) wait() { g.entered <- struct{}{}; <-g.release }

// receive fails instead of hanging; the timeout only bounds a broken implementation.
func receive[T any](t *testing.T, ch <-chan T, what string) T {
	t.Helper()
	select {
	case v := <-ch:
		return v
	case <-time.After(5 * time.Second):
		t.Fatalf("timed out waiting for %s", what)
		panic("unreachable")
	}
}

type created struct {
	session protocol.Session
	err     error
}

func createAsync(ctx context.Context, r *Registry, name string) <-chan created {
	ch := make(chan created, 1)
	go func() {
		s, err := r.Create(ctx, name, "")
		ch <- created{s, err}
	}()
	return ch
}

// sequence returns the given codes in order, then keeps repeating the last one.
// The registry only calls it under its mutex.
func sequence(codes ...string) func() (string, error) {
	return func() (string, error) {
		code := codes[0]
		if len(codes) > 1 {
			codes = codes[1:]
		}
		return code, nil
	}
}

func assertNoReservations(t *testing.T, r *Registry, rooms int) {
	t.Helper()
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.creating != 0 || len(r.reserved) != 0 || len(r.rooms) != rooms {
		t.Fatalf("creating=%d reserved=%d rooms=%d, want 0, 0, %d", r.creating, len(r.reserved), len(r.rooms), rooms)
	}
}

func fill(t *testing.T, r *Registry, n int) {
	t.Helper()
	for range n {
		if _, err := r.Create(context.Background(), "Owner", ""); err != nil {
			t.Fatal(err)
		}
	}
}

func TestBlockedCreateSaveDoesNotDelayExistingRooms(t *testing.T) {
	ctx := context.Background()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	t.Cleanup(r.Close)
	r.code = sequence("AAAAAA", "BBBBBB")
	owner, err := r.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	g := newGate(t)
	repo.hook = func(context.Context, Record) error { g.wait(); return nil }
	pending := createAsync(ctx, r, "Slow")
	receive(t, g.entered, "the save to start")

	done := make(chan error, 1)
	go func() { done <- r.Command(ctx, "AAAAAA", owner.Token, "ping", &protocol.Empty{}) }()
	if err := receive(t, done, "an existing room during a blocked save"); err != nil {
		t.Fatal(err)
	}
	if _, err := r.Join(ctx, "BBBBBB", "Early"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("reserved code: err=%v, want ErrNotFound", err)
	}

	g.open()
	if got := receive(t, pending, "creation"); got.err != nil || got.session.Lobby.Code != "BBBBBB" {
		t.Fatalf("creation after release: %+v", got)
	}
	if _, err := r.Join(ctx, "BBBBBB", "Guest"); err != nil {
		t.Fatal(err)
	}
	assertNoReservations(t, r, 2)
}

func TestConcurrentCreatesRespectRoomCap(t *testing.T) {
	ctx := context.Background()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	t.Cleanup(r.Close)
	const free = 4
	fill(t, r, maxRooms-free)
	g := newGate(t)
	repo.hook = func(context.Context, Record) error { g.wait(); return nil }
	results := make(chan error, 4*free)
	for range cap(results) {
		go func() { _, err := r.Create(ctx, "Owner", ""); results <- err }()
	}
	// Every free slot is held by a blocked save, so the other calls must be rejected.
	for range cap(results) - free {
		if err := receive(t, results, "a rejection"); !errors.Is(err, ErrUnavailable) {
			t.Fatalf("over the cap: err=%v", err)
		}
	}
	g.open()
	for range free {
		if err := receive(t, results, "a creation"); err != nil {
			t.Fatalf("within the cap: %v", err)
		}
	}
	if _, err := r.Create(ctx, "Owner", ""); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("full registry: err=%v", err)
	}
	assertNoReservations(t, r, maxRooms)
}

func TestCapacityIsHeldDuringCatalogLoad(t *testing.T) {
	ctx := context.Background()
	var catalog CatalogSource = testCatalog
	r := NewRegistry(&memoryRepo{}, func(ctx context.Context) ([]protocol.Game, error) { return catalog(ctx) })
	t.Cleanup(r.Close)
	fill(t, r, maxRooms-1)
	g := newGate(t)
	catalog = func(context.Context) ([]protocol.Game, error) { g.wait(); return nil, errors.New("catalog offline") }
	pending := createAsync(ctx, r, "Slow")
	receive(t, g.entered, "the catalog load")

	if got := receive(t, createAsync(ctx, r, "Extra"), "a rejection"); !errors.Is(got.err, ErrUnavailable) {
		t.Fatalf("slot not held during the catalog load: %v", got.err)
	}
	if len(g.entered) != 0 {
		t.Fatal("full registry still loaded the catalog")
	}
	g.open()
	if got := receive(t, pending, "creation"); !errors.Is(got.err, ErrUnavailable) {
		t.Fatalf("catalog failure: err=%v", got.err)
	}
	catalog = testCatalog
	fill(t, r, 1)
	assertNoReservations(t, r, maxRooms)
}

func TestCreateRetriesCodeCollisions(t *testing.T) {
	ctx := context.Background()
	t.Run("code reserved by an in-flight save", func(t *testing.T) {
		repo := &hookRepo{}
		r := NewRegistry(repo, testCatalog)
		t.Cleanup(r.Close)
		r.code = sequence("AAAAAA", "AAAAAA", "BBBBBB")
		g := newGate(t)
		repo.hook = func(_ context.Context, s Record) error {
			if s.Code == "AAAAAA" {
				g.wait()
			}
			return nil
		}
		first := createAsync(ctx, r, "First")
		receive(t, g.entered, "the first save")
		second := receive(t, createAsync(ctx, r, "Second"), "the second creation")
		if second.err != nil || second.session.Lobby.Code != "BBBBBB" {
			t.Fatalf("second creation: %+v", second)
		}
		g.open()
		if got := receive(t, first, "the first creation"); got.err != nil || got.session.Lobby.Code != "AAAAAA" {
			t.Fatalf("first creation: %+v", got)
		}
		assertNoReservations(t, r, 2)
	})
	for _, tc := range []struct {
		conflicts, attempts int
		ok                  bool
	}{{9, 10, true}, {10, 10, false}} {
		t.Run(fmt.Sprintf("%d historical codes", tc.conflicts), func(t *testing.T) {
			attempts := 0
			repo := &hookRepo{}
			repo.hook = func(context.Context, Record) error {
				if attempts++; attempts <= tc.conflicts {
					return ErrConflict
				}
				return nil
			}
			r := NewRegistry(repo, testCatalog)
			t.Cleanup(r.Close)
			_, err := r.Create(ctx, "Owner", "")
			if attempts != tc.attempts || (err == nil) != tc.ok || (!tc.ok && !errors.Is(err, ErrUnavailable)) {
				t.Fatalf("attempts=%d err=%v", attempts, err)
			}
			rooms := 0
			if tc.ok {
				rooms = 1
			}
			assertNoReservations(t, r, rooms)
		})
	}
}

func TestFailedCreateReleasesReservation(t *testing.T) {
	canceled, cancel := context.WithCancel(context.Background())
	cancel()
	offline := errors.New("offline")
	for _, tc := range []struct {
		name  string
		ctx   context.Context
		owner string
		setup func(*Registry, *hookRepo)
		panic bool
	}{
		{name: "catalog failure", setup: func(r *Registry, _ *hookRepo) {
			r.catalog = func(context.Context) ([]protocol.Game, error) { return nil, offline }
		}},
		{name: "empty catalog", setup: func(r *Registry, _ *hookRepo) {
			r.catalog = func(context.Context) ([]protocol.Game, error) { return nil, nil }
		}},
		{name: "invalid name", owner: "line\nbreak"},
		{name: "code failure", setup: func(r *Registry, _ *hookRepo) {
			r.code = func() (string, error) { return "", offline }
		}},
		{name: "save failure", setup: func(_ *Registry, repo *hookRepo) {
			repo.hook = func(context.Context, Record) error { return offline }
		}},
		{name: "save panic", panic: true, setup: func(_ *Registry, repo *hookRepo) {
			repo.hook = func(context.Context, Record) error { panic("save") }
		}},
		{name: "canceled before save", ctx: canceled},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &hookRepo{}
			r := NewRegistry(repo, testCatalog)
			t.Cleanup(r.Close)
			r.code = sequence("AAAAAA")
			if tc.setup != nil {
				tc.setup(r, repo)
			}
			ctx, owner := tc.ctx, tc.owner
			if ctx == nil {
				ctx = context.Background()
			}
			if owner == "" {
				owner = "Owner"
			}
			func() {
				defer func() {
					if got := recover() != nil; got != tc.panic {
						t.Errorf("panicked=%v, want %v", got, tc.panic)
					}
				}()
				if _, err := r.Create(ctx, owner, ""); err == nil {
					t.Error("creation succeeded")
				}
			}()
			assertNoReservations(t, r, 0)
			if len(repo.statuses()) != 0 {
				t.Fatal("failed creation was saved")
			}
			// The same code is usable again.
			r.catalog, r.code, repo.hook = testCatalog, sequence("AAAAAA"), nil
			fill(t, r, 1)
		})
	}
}

func TestClientCancellationDoesNotInterruptSave(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	t.Cleanup(r.Close)
	g := newGate(t)
	repo.hook = func(ctx context.Context, _ Record) error {
		g.wait()
		if _, bounded := ctx.Deadline(); !bounded {
			return errors.New("save has no deadline")
		}
		return ctx.Err()
	}
	pending := createAsync(ctx, r, "Owner")
	receive(t, g.entered, "the save")
	cancel()
	g.open()
	got := receive(t, pending, "creation")
	if got.err != nil {
		t.Fatal(got.err)
	}
	// The saved room has a live actor, which will close it if nobody connects.
	if _, err := r.Join(context.Background(), got.session.Lobby.Code, "Guest"); err != nil {
		t.Fatal(err)
	}
}

func TestCloseDuringCreateSave(t *testing.T) {
	for _, tc := range []struct {
		name    string
		saveErr error
		want    int
	}{{"save succeeds", nil, 1}, {"save fails", errors.New("offline"), 0}} {
		t.Run(tc.name, func(t *testing.T) {
			ctx := context.Background()
			repo := &hookRepo{}
			r := NewRegistry(repo, testCatalog)
			g := newGate(t)
			repo.hook = func(context.Context, Record) error { g.wait(); return tc.saveErr }
			pending := createAsync(ctx, r, "Owner")
			receive(t, g.entered, "the save")
			closed := make(chan struct{})
			go func() { r.Close(); close(closed) }()
			receive(t, r.ctx.Done(), "shutdown to start")
			if _, err := r.Create(ctx, "Late", ""); !errors.Is(err, ErrUnavailable) {
				t.Fatalf("creation during shutdown: err=%v", err)
			}
			select {
			case <-closed:
				t.Fatal("Close returned before the save finished")
			default:
			}
			g.open()
			receive(t, closed, "Close")
			if got := receive(t, pending, "creation"); (got.err == nil) != (tc.saveErr == nil) {
				t.Fatalf("creation: err=%v", got.err)
			}
			statuses := repo.statuses()
			if len(statuses) != tc.want {
				t.Fatalf("saved rooms: %v", statuses)
			}
			for code, status := range statuses {
				if status != "closed" {
					t.Fatalf("room %s left %q after Close", code, status)
				}
			}
			assertNoReservations(t, r, 0)
		})
	}
}

func TestCloseDuringCatalogLoadPreventsSave(t *testing.T) {
	repo := &memoryRepo{}
	g := newGate(t)
	r := NewRegistry(repo, func(ctx context.Context) ([]protocol.Game, error) { g.wait(); return testCatalog(ctx) })
	pending := createAsync(context.Background(), r, "Owner")
	receive(t, g.entered, "the catalog load")
	closed := make(chan struct{})
	go func() { r.Close(); close(closed) }()
	receive(t, closed, "Close")
	g.open()
	if got := receive(t, pending, "creation"); !errors.Is(got.err, ErrUnavailable) {
		t.Fatalf("creation after Close: err=%v", got.err)
	}
	if len(repo.records) != 0 {
		t.Fatal("room saved after Close")
	}
	assertNoReservations(t, r, 0)
}

func TestConcurrentCreatesAndClose(t *testing.T) {
	repo := &hookRepo{}
	r := NewRegistry(repo, testCatalog)
	saving := make(chan struct{}, 64)
	repo.hook = func(context.Context, Record) error { saving <- struct{}{}; return nil }
	var wg sync.WaitGroup
	for range cap(saving) {
		wg.Go(func() { _, _ = r.Create(context.Background(), "Owner", "") })
	}
	receive(t, saving, "a save")
	r.Close()
	// Nothing may be saved or left open once Close has returned.
	statuses := repo.statuses()
	wg.Wait()
	if len(repo.statuses()) != len(statuses) {
		t.Fatal("room saved after Close returned")
	}
	for code, status := range statuses {
		if status != "closed" {
			t.Fatalf("room %s left %q after Close", code, status)
		}
	}
	assertNoReservations(t, r, 0)
}

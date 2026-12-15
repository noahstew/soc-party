package platform

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/games/zinger"
	"example.com/soc-party/backend/internal/protocol"
)

// fakeUsageStore records every save. While block is set, saves wait for it to close.
type fakeUsageStore struct {
	mu       sync.Mutex
	minutes  []UsageMinute
	starts   []UsageGameStart
	finishes []UsageGameFinish
	err      error
	block    chan struct{}
}

func (f *fakeUsageStore) wait(ctx context.Context) error {
	f.mu.Lock()
	block, err := f.block, f.err
	f.mu.Unlock()
	if block != nil {
		select {
		case <-block:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return err
}
func (f *fakeUsageStore) SaveUsageMinute(ctx context.Context, m UsageMinute) error {
	if _, ok := ctx.Deadline(); !ok {
		panic("usage save without a deadline")
	}
	if err := f.wait(ctx); err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.minutes = append(f.minutes, m)
	return nil
}
func (f *fakeUsageStore) StartUsageGame(ctx context.Context, g UsageGameStart) error {
	if err := f.wait(ctx); err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.starts = append(f.starts, g)
	return nil
}
func (f *fakeUsageStore) FinishUsageGame(ctx context.Context, g UsageGameFinish) error {
	if err := f.wait(ctx); err != nil {
		return err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	f.finishes = append(f.finishes, g)
	return nil
}
func (f *fakeUsageStore) saved() []UsageMinute {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]UsageMinute(nil), f.minutes...)
}

type fakeClock struct{ now time.Time }

func (c *fakeClock) Now() time.Time { return c.now }

func newTestWriter(store UsageStore, clock *fakeClock) (*UsageWriter, *bytes.Buffer) {
	var logs bytes.Buffer
	return &UsageWriter{Usage: NewUsage(), Store: store, Now: clock.Now, Log: slog.New(slog.NewTextHandler(&logs, nil))}, &logs
}

func setGauges(u *Usage, players, rooms, games int64) {
	u.players.Store(players)
	u.rooms.Store(rooms)
	u.games.Store(games)
}

func TestUsageWriterSamplesMinutesAndHours(t *testing.T) {
	store := &fakeUsageStore{}
	clock := &fakeClock{now: time.Date(2026, 12, 14, 12, 58, 30, 0, time.UTC)}
	w, _ := newTestWriter(store, clock)
	ctx := context.Background()
	at := func(hour, minute, second int) {
		clock.now = time.Date(2026, 12, 14, hour, minute, second, 0, time.UTC)
		w.Sample(ctx)
	}
	hour := func(h int) time.Time { return time.Date(2026, 12, 14, h, 0, 0, 0, time.UTC) }

	// No rooms open and nothing happened: nothing is written, so the database can idle.
	at(12, 58, 0)
	if got := store.saved(); len(got) != 0 {
		t.Fatalf("idle sample written: %+v", got)
	}

	setGauges(w.Usage, 5, 2, 1)
	w.Usage.created.Add(2)
	w.Usage.joined.Add(3)
	at(12, 58, 30)
	at(12, 58, 45) // a second save in the same minute adds no sample
	at(12, 59, 30)
	at(13, 0, 30) // the next UTC hour
	setGauges(w.Usage, 0, 0, 0)
	at(13, 1, 30) // the last room closed: one final zero sample
	at(13, 2, 30) // then nothing while no room is open
	at(13, 30, 0)
	w.Usage.refused.Add(1) // an event with no rooms open is still saved, once
	at(13, 31, 0)
	at(13, 32, 0)

	want := []UsageMinute{
		{Hour: hour(12), SampledAt: time.Date(2026, 12, 14, 12, 58, 30, 0, time.UTC), Sampled: true, Players: 5, Rooms: 2, Games: 1, RoomLimit: maxRooms, RoomsCreated: 2, PlayersJoined: 3},
		{Hour: hour(12), SampledAt: time.Date(2026, 12, 14, 12, 58, 45, 0, time.UTC), Sampled: false, Players: 5, Rooms: 2, Games: 1, RoomLimit: maxRooms},
		{Hour: hour(12), SampledAt: time.Date(2026, 12, 14, 12, 59, 30, 0, time.UTC), Sampled: true, Players: 5, Rooms: 2, Games: 1, RoomLimit: maxRooms},
		{Hour: hour(13), SampledAt: time.Date(2026, 12, 14, 13, 0, 30, 0, time.UTC), Sampled: true, Players: 5, Rooms: 2, Games: 1, RoomLimit: maxRooms},
		{Hour: hour(13), SampledAt: time.Date(2026, 12, 14, 13, 1, 30, 0, time.UTC), Sampled: true, RoomLimit: maxRooms},
		{Hour: hour(13), SampledAt: time.Date(2026, 12, 14, 13, 31, 0, 0, time.UTC), Sampled: true, RoomLimit: maxRooms, RoomsRefused: 1},
	}
	if got := store.saved(); !reflect.DeepEqual(got, want) {
		t.Fatalf("saves:\n got %+v\nwant %+v", got, want)
	}
}

func TestUsageWriterUsesUTCHours(t *testing.T) {
	store := &fakeUsageStore{}
	vancouver := time.FixedZone("PST", -8*60*60)
	clock := &fakeClock{now: time.Date(2026, 12, 14, 16, 59, 59, 0, vancouver)} // 00:59:59 UTC
	w, _ := newTestWriter(store, clock)
	setGauges(w.Usage, 1, 1, 0)
	w.Sample(context.Background())
	got := store.saved()
	if len(got) != 1 || !got[0].Hour.Equal(time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)) || got[0].Hour.Location() != time.UTC {
		t.Fatalf("saves %+v", got)
	}
}

func TestUsageWriterFailedSaveIsNotCountedTwice(t *testing.T) {
	store := &fakeUsageStore{err: errors.New("database down")}
	clock := &fakeClock{now: time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)}
	w, logs := newTestWriter(store, clock)
	w.Usage.created.Add(1)
	w.Usage.joined.Add(4)
	w.Sample(context.Background())
	if !strings.Contains(logs.String(), "usage totals not saved") {
		t.Fatalf("failure not logged: %s", logs.String())
	}
	store.mu.Lock()
	store.err = nil
	store.mu.Unlock()
	clock.now = clock.now.Add(time.Minute)
	w.Sample(context.Background())
	if got := store.saved(); len(got) != 0 {
		t.Fatalf("failed events saved again: %+v", got)
	}
}

func TestUsageQueueNeverBlocks(t *testing.T) {
	store := &fakeUsageStore{block: make(chan struct{})}
	clock := &fakeClock{now: time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)}
	w, logs := newTestWriter(store, clock)
	ctx, cancel := context.WithCancel(context.Background())
	ticks := make(chan time.Time)
	done := make(chan struct{})
	go func() { defer close(done); w.Run(ctx, ticks) }()

	// The store hangs; rooms keep reporting without waiting, and the overflow is dropped.
	finished := make(chan struct{})
	go func() {
		defer close(finished)
		for i := range usageQueue + 50 {
			w.Usage.enqueue(UsageGameStart{ID: fmt.Sprint(i)})
		}
	}()
	select {
	case <-finished:
	case <-time.After(3 * time.Second):
		t.Fatal("enqueue blocked on a slow store")
	}
	if w.Usage.dropped.Load() == 0 {
		t.Fatal("overflow not counted")
	}
	close(store.block)
	ticks <- clock.now
	cancel()
	<-done
	if !strings.Contains(logs.String(), "usage game records dropped") {
		t.Fatalf("drops not logged: %s", logs.String())
	}
	if w.Usage.dropped.Load() != 0 {
		t.Fatal("drop count not reset")
	}
}

func TestUsageWriterFlushesOnStop(t *testing.T) {
	store := &fakeUsageStore{}
	clock := &fakeClock{now: time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)}
	w, _ := newTestWriter(store, clock)
	setGauges(w.Usage, 3, 1, 1)
	ctx, cancel := context.WithCancel(context.Background())
	ticks := make(chan time.Time)
	done := make(chan struct{})
	go func() { defer close(done); w.Run(ctx, ticks) }()
	ticks <- clock.now
	for len(store.saved()) == 0 {
		time.Sleep(time.Millisecond)
	}

	// The registry closes its rooms first, then the writer stops.
	setGauges(w.Usage, 0, 0, 0)
	w.Usage.joined.Add(1)
	w.Usage.enqueue(UsageGameStart{ID: "a"})
	w.Usage.enqueue(UsageGameFinish{ID: "a", Length: time.Minute})
	clock.now = clock.now.Add(30 * time.Second)
	cancel()
	<-done
	got := store.saved()
	if len(got) != 2 || got[1].Rooms != 0 || got[1].PlayersJoined != 1 || got[1].Sampled {
		t.Fatalf("final save %+v", got)
	}
	if len(store.starts) != 1 || len(store.finishes) != 1 {
		t.Fatalf("queued records not saved: %+v %+v", store.starts, store.finishes)
	}
}

func drainUsage(u *Usage) []any {
	records := []any{}
	for {
		select {
		case record := <-u.queue:
			records = append(records, record)
		default:
			return records
		}
	}
}

func usageGauges(u *Usage) [3]int64 {
	return [3]int64{u.players.Load(), u.rooms.Load(), u.games.Load()}
}

func TestRoomCreationAndRefusalCounts(t *testing.T) {
	r := NewRegistry(&memoryRepo{}, testCatalog)
	t.Cleanup(r.Close)
	// The per-network limit is not the server being full.
	for range maxClientRooms {
		if _, err := r.Create(context.Background(), "Owner", "school"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := r.Create(context.Background(), "Owner", "school"); !errors.Is(err, ErrTooManyRooms) {
		t.Fatalf("err=%v", err)
	}
	fill(t, r, maxRooms-maxClientRooms)
	for range 2 {
		if _, err := r.Create(context.Background(), "Owner", ""); !errors.Is(err, ErrUnavailable) {
			t.Fatalf("err=%v", err)
		}
	}
	u := r.Usage()
	if u.created.Load() != maxRooms || u.refused.Load() != 2 || u.rooms.Load() != maxRooms || u.joined.Load() != 0 {
		t.Fatalf("created=%d refused=%d rooms=%d joined=%d", u.created.Load(), u.refused.Load(), u.rooms.Load(), u.joined.Load())
	}
	r.Close()
	if got := usageGauges(u); got != [3]int64{} {
		t.Fatalf("gauges after close %v", got)
	}
}

func TestUsageCountsJoinsAndGamesOnce(t *testing.T) {
	r, _, owner := fixture(t)
	config := zinger.DefaultConfig()
	config.Intro = time.Hour
	config.Grace = time.Millisecond
	if err := r.RegisterGame(zinger.Module{Config: config}, func(context.Context, []string) ([]zinger.Prompt, error) {
		prompts := make([]zinger.Prompt, 17)
		for i := range prompts {
			prompts[i] = zinger.Prompt{ID: fmt.Sprint(i), Text: fmt.Sprintf("Prompt %d", i)}
		}
		return prompts, nil
	}); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	code := owner.Lobby.Code
	u := r.Usage()
	sessions := []protocol.Session{owner}
	for _, name := range []string{"A", "B"} {
		session, err := r.Join(ctx, code, name)
		if err != nil {
			t.Fatal(err)
		}
		sessions = append(sessions, session)
	}
	// A repeated name is refused and not counted.
	if _, err := r.Join(ctx, code, "a"); !errors.Is(err, ErrConflict) {
		t.Fatalf("err=%v", err)
	}
	ids := make([]string, len(sessions))
	channels := make([]<-chan []byte, len(sessions))
	for i, session := range sessions {
		var err error
		if ids[i], channels[i], err = r.Subscribe(ctx, code, session.Token); err != nil {
			t.Fatal(err)
		}
	}
	// A reconnect is not a join.
	again, err := r.Reconnect(ctx, code, sessions[1].Token)
	if err != nil {
		t.Fatal(err)
	}
	sessions[1] = again
	if _, channels[1], err = r.Subscribe(ctx, code, again.Token); err != nil {
		t.Fatal(err)
	}
	if u.created.Load() != 1 || u.joined.Load() != 2 {
		t.Fatalf("created=%d joined=%d", u.created.Load(), u.joined.Load())
	}
	if got := usageGauges(u); got != [3]int64{3, 1, 0} {
		t.Fatalf("lobby gauges %v", got)
	}

	start := func() {
		t.Helper()
		if err := r.Command(ctx, code, owner.Token, "start_game", &protocol.Empty{}); err != nil {
			t.Fatal(err)
		}
		// A repeated start is refused and records nothing.
		if err := r.Command(ctx, code, owner.Token, "start_game", &protocol.Empty{}); err == nil {
			t.Fatal("second start accepted")
		}
	}
	start()
	if got := usageGauges(u); got != [3]int64{3, 1, 1} {
		t.Fatalf("playing gauges %v", got)
	}

	// Two players drop: the game is cut short and stays unfinished.
	r.Disconnect(code, ids[1], channels[1])
	r.Disconnect(code, ids[2], channels[2])
	deadline := time.Now().Add(3 * time.Second)
	for {
		value, err := r.call(ctx, code, func(s *Record, _ map[string]chan []byte) (any, error) { return s.GameState, nil })
		if err != nil {
			t.Fatal(err)
		}
		if value.(*zinger.State).Phase == zinger.GameOver {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("game was not cut short")
		}
		time.Sleep(time.Millisecond)
	}
	if err := r.Command(ctx, code, owner.Token, "return_to_lobby", &protocol.Empty{}); err != nil {
		t.Fatal(err)
	}
	if got := usageGauges(u); got != [3]int64{1, 1, 0} {
		t.Fatalf("gauges after return %v", got)
	}

	// The same players come back and play again in the same room: a replay.
	for i := 1; i <= 2; i++ {
		if _, _, err := r.Subscribe(ctx, code, sessions[i].Token); err != nil {
			t.Fatal(err)
		}
	}
	start()
	if u.joined.Load() != 2 {
		t.Fatalf("joined=%d after reconnects", u.joined.Load())
	}

	// Everyone leaves mid-game: the room closes and the game stays unfinished.
	for _, session := range sessions {
		if err := r.Command(ctx, code, session.Token, "leave_room", &protocol.Empty{}); err != nil && !errors.Is(err, ErrNotFound) {
			t.Fatal(err)
		}
	}
	r.Close()
	if got := usageGauges(u); got != [3]int64{} {
		t.Fatalf("gauges after close %v", got)
	}

	records := drainUsage(u)
	if len(records) != 2 {
		t.Fatalf("records %+v", records)
	}
	first, ok1 := records[0].(UsageGameStart)
	second, ok2 := records[1].(UsageGameStart)
	if !ok1 || !ok2 {
		t.Fatalf("records %+v", records)
	}
	if first.GameID != "zinger" || first.Players != 3 || !reflect.DeepEqual(first.PackSlugs, []string{"og"}) || first.Replay || len(first.ID) != 32 || !first.StartedHour.Equal(first.StartedHour.Truncate(time.Hour)) {
		t.Fatalf("first game %+v", first)
	}
	if !second.Replay || second.Players != 3 || second.ID == first.ID {
		t.Fatalf("second game %+v", second)
	}
	// Nothing in a record identifies the room or its players.
	text := fmt.Sprintf("%+v", records)
	for _, secret := range append([]string{code, "Owner", owner.Token}, ids...) {
		if strings.Contains(text, secret) {
			t.Fatalf("record contains %q: %s", secret, text)
		}
	}
}

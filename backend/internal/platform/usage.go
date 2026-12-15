package platform

import (
	"context"
	"log/slog"
	"sync/atomic"
	"time"

	"example.com/soc-party/backend/internal/games"
)

// Anonymous usage totals (#35); the reasons are in docs/DECISIONS.md ("Anonymous usage
// totals"). Room actors and Create report to a Usage without blocking and without the
// registry lock; one UsageWriter goroutine saves the totals. No record carries names,
// answers, room codes, room or player IDs, or client addresses.

const (
	// UsageInterval is how often the writer samples the gauges while rooms are open.
	UsageInterval = time.Minute
	// usageQueue bounds the game records waiting to be saved. When it is full, new
	// records are dropped and counted; a room never waits for the database.
	usageQueue = 256
	// usageWriteTimeout bounds each save, and the whole flush at shutdown.
	usageWriteTimeout = 5 * time.Second
)

// UsageMinute is one save of the hourly totals.
type UsageMinute struct {
	// Hour is the UTC hour the save belongs to; SampledAt is when it was taken.
	Hour, SampledAt time.Time
	// Sampled is true for the first save in a minute: only that one adds the gauges to
	// the hour's sums, so an hour holds at most one sample per minute.
	Sampled bool
	// Gauges: connected players, open rooms and rooms with a game in progress.
	Players, Rooms, Games int
	RoomLimit             int
	// Events since the previous save.
	RoomsCreated, PlayersJoined, RoomsRefused int
}

// UsageGameStart is the anonymous record of a game that started. ID is random and only
// links the start to its finish.
type UsageGameStart struct {
	ID, GameID  string
	StartedHour time.Time
	Players     int
	PackSlugs   []string
	Replay      bool // another game was started in the same room before
}

// UsageGameFinish marks a game that reached its normal end. Games cut short are never
// finished, so they stay recorded as unfinished.
type UsageGameFinish struct {
	ID     string
	Length time.Duration
}

// UsageStore saves the totals. PostgresRepository implements it.
type UsageStore interface {
	SaveUsageMinute(context.Context, UsageMinute) error
	StartUsageGame(context.Context, UsageGameStart) error
	FinishUsageGame(context.Context, UsageGameFinish) error
}

// Usage collects counts from rooms. Every method is safe for concurrent use and never
// blocks.
type Usage struct {
	players, rooms, games    atomic.Int64 // current gauges
	created, joined, refused atomic.Int64 // events not yet saved
	dropped                  atomic.Int64 // game records lost to a full queue
	queue                    chan any     // UsageGameStart and UsageGameFinish
}

func NewUsage() *Usage { return &Usage{queue: make(chan any, usageQueue)} }

func (u *Usage) enqueue(record any) {
	select {
	case u.queue <- record:
	default:
		u.dropped.Add(1)
	}
}

// roomUsage is one room's contribution to the totals. Only the room's actor uses it.
type roomUsage struct {
	players int       // connected players last reported
	playing bool      // game in progress last reported
	record  string    // usage record of the game in progress; empty once it ends
	started time.Time // when that game started
	games   int       // games started in this room
}

// observeUsage reports a committed change of a room from prev to s. It runs in the
// room's actor after the change is saved, so a rejected or repeated request counts
// nothing. A closed room reports nothing: its actor calls leaveUsage as it stops.
func (r *Registry) observeUsage(u *roomUsage, prev, s Record) {
	// Members are only ever appended by Join; the creator and reconnects add none.
	if joined := len(s.Members) - len(prev.Members); joined > 0 {
		r.usage.joined.Add(int64(joined))
	}
	if s.Status == "closed" {
		return
	}
	players := 0
	for _, m := range s.Members {
		if m.Status == "active" && m.Connected {
			players++
		}
	}
	playing := s.Status == "playing"
	r.usage.players.Add(int64(players - u.players))
	r.usage.games.Add(int64(boolInt(playing) - boolInt(u.playing)))
	u.players = players
	u.playing = playing

	if playing && prev.Status != "playing" {
		u.record = ""
		if id, err := randomHex(16); err == nil {
			u.record = id
			u.started = r.now()
			r.usage.enqueue(UsageGameStart{ID: id, GameID: s.GameID, StartedHour: u.started.UTC().Truncate(time.Hour), Players: players, PackSlugs: append([]string{}, s.SelectedPackSlugs...), Replay: u.games > 0})
		}
		u.games++
	}
	if u.record == "" {
		return
	}
	if r.completed(s) {
		r.usage.enqueue(UsageGameFinish{ID: u.record, Length: r.now().Sub(u.started)})
		u.record = ""
	} else if !playing {
		u.record = ""
	}
}

// leaveUsage removes a stopping room from the gauges. A game still in progress stays
// recorded as unfinished.
func (r *Registry) leaveUsage(u *roomUsage) {
	r.usage.players.Add(int64(-u.players))
	r.usage.games.Add(int64(-boolInt(u.playing)))
	r.usage.rooms.Add(-1)
	*u = roomUsage{}
}

func (r *Registry) completed(s Record) bool {
	module, ok := r.modules.Lookup(s.GameID)
	if !ok {
		return false
	}
	completer, ok := module.(games.Completer)
	return ok && completer.Completed(s.GameState)
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

// UsageWriter saves the totals from Usage. Run it in one goroutine. While no room is
// open it writes nothing, so an idle database can suspend.
type UsageWriter struct {
	Usage *Usage
	Store UsageStore
	Now   func() time.Time
	Log   *slog.Logger

	lastMinute time.Time // minute of the last sample
	lastRooms  int64     // open rooms at the last save
}

// Run saves game records as they arrive and samples on each tick until ctx is done.
// Then it saves what is left, within usageWriteTimeout. Stop it only after the
// registry is closed, so the last rooms' counts are included.
func (w *UsageWriter) Run(ctx context.Context, ticks <-chan time.Time) {
	for {
		select {
		case <-ctx.Done():
			final, cancel := context.WithTimeout(context.WithoutCancel(ctx), usageWriteTimeout)
			defer cancel()
			for {
				select {
				case record := <-w.Usage.queue:
					w.save(final, record)
				default:
					w.Sample(final)
					return
				}
			}
		case <-ticks:
			w.Sample(ctx)
		case record := <-w.Usage.queue:
			w.save(ctx, record)
		}
	}
}

// Sample saves the current gauges and the events since the last save, if any room is
// open, a room was open at the last save (so the latest sample shows the server
// empty), or events are waiting. A failed save is logged and not retried: its events
// are not counted twice, and an occasional missed count is acceptable.
func (w *UsageWriter) Sample(ctx context.Context) {
	u := w.Usage
	players, rooms, games := max(u.players.Load(), 0), max(u.rooms.Load(), 0), max(u.games.Load(), 0)
	if dropped := u.dropped.Swap(0); dropped > 0 {
		w.Log.Warn("usage game records dropped", "count", dropped)
	}
	if rooms == 0 && w.lastRooms == 0 && u.created.Load() == 0 && u.joined.Load() == 0 && u.refused.Load() == 0 {
		return
	}
	now := w.Now().UTC()
	m := UsageMinute{Hour: now.Truncate(time.Hour), SampledAt: now, Players: int(players), Rooms: int(rooms), Games: int(games), RoomLimit: maxRooms,
		RoomsCreated: int(u.created.Swap(0)), PlayersJoined: int(u.joined.Swap(0)), RoomsRefused: int(u.refused.Swap(0))}
	if minute := now.Truncate(time.Minute); !minute.Equal(w.lastMinute) {
		m.Sampled = true
		w.lastMinute = minute
	}
	w.lastRooms = rooms
	ctx, cancel := context.WithTimeout(ctx, usageWriteTimeout)
	defer cancel()
	if err := w.Store.SaveUsageMinute(ctx, m); err != nil {
		w.Log.Error("usage totals not saved", "error", err)
	}
}

func (w *UsageWriter) save(ctx context.Context, record any) {
	ctx, cancel := context.WithTimeout(ctx, usageWriteTimeout)
	defer cancel()
	var err error
	switch record := record.(type) {
	case UsageGameStart:
		err = w.Store.StartUsageGame(ctx, record)
	case UsageGameFinish:
		err = w.Store.FinishUsageGame(ctx, record)
	}
	if err != nil {
		w.Log.Error("usage game record not saved", "error", err)
	}
}

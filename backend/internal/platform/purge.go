package platform

import (
	"context"
	"log/slog"
	"time"
)

// Retention for room records. These numbers are quoted in docs/DEPLOYMENT.md ("Data
// retention") and must change together with it.
const (
	// PurgeAfter is how long a closed room and its players' display names are kept,
	// counted from the room's creation. Rooms close within Lifetime, so this is never
	// more than PurgeAfter after the room closed.
	PurgeAfter = 24 * time.Hour
	// PurgeInterval is how often a running backend deletes expired rooms. It also
	// purges once at startup.
	PurgeInterval = 15 * time.Minute
	// purgeBatch and purgeBatches bound the work of one run: at most
	// purgeBatch*purgeBatches rooms, one short statement per batch. Anything left
	// over is deleted by the next run.
	purgeBatch   = 500
	purgeBatches = 20
	purgeTimeout = 10 * time.Second
)

// RoomPurger deletes up to limit closed rooms created before the given time, with
// their players, and reports how many rooms it deleted.
type RoomPurger interface {
	PurgeClosedRooms(ctx context.Context, createdBefore time.Time, limit int) (int64, error)
}

// Purger deletes closed rooms once they are older than PurgeAfter. It is independent
// of the Registry and never touches its lock: live rooms are never closed in the
// database, so they are never purged.
type Purger struct {
	Store RoomPurger
	Now   func() time.Time
	Log   *slog.Logger
}

// PurgeOnce runs one bounded purge and returns the number of rooms deleted. Logs hold
// only counts, never room codes or names.
func (p Purger) PurgeOnce(ctx context.Context) (int64, error) {
	cutoff := p.Now().Add(-PurgeAfter)
	var total int64
	for range purgeBatches {
		batchCtx, cancel := context.WithTimeout(ctx, purgeTimeout)
		n, err := p.Store.PurgeClosedRooms(batchCtx, cutoff, purgeBatch)
		cancel()
		total += n
		if err != nil {
			return total, err
		}
		if n < purgeBatch {
			break
		}
	}
	return total, nil
}

// Run purges at once and then every interval until ctx is done.
func (p Purger) Run(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		n, err := p.PurgeOnce(ctx)
		switch {
		case err != nil && ctx.Err() == nil:
			p.Log.Error("closed room purge failed", "deleted_rooms", n, "error", err)
		case n > 0:
			p.Log.Info("closed rooms purged", "deleted_rooms", n)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

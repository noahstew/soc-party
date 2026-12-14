package httpapi

import (
	"context"
	"log/slog"
	"slices"
	"time"

	"example.com/soc-party/backend/internal/cache"
	"example.com/soc-party/backend/internal/gamestore"
)

// Documented in docs/ARCHITECTURE.md. Health and pack requests wait slightly longer
// than these timeouts, so they see the outcome of a refresh that times out.
const (
	healthTTL     = 5 * time.Second
	healthTimeout = 2 * time.Second
	packsTTL      = time.Minute
	packsTimeout  = 3 * time.Second
	failureRetry  = 2 * time.Second
)

// CachedHealth reuses one database check for a few seconds. It never hides a failed
// check behind an earlier success.
type CachedHealth struct{ checks *cache.Cache[struct{}] }

func NewCachedHealth(db Pinger, now func() time.Time) CachedHealth {
	return CachedHealth{cache.New(func(ctx context.Context) (struct{}, error) {
		return struct{}{}, db.Ping(ctx)
	}, cache.Options{TTL: healthTTL, Retry: failureRetry, Timeout: healthTimeout, Now: now})}
}

func (h CachedHealth) Ping(ctx context.Context) error {
	_, err := h.checks.Get(ctx)
	return err
}

// CachedPacks shares one pack query between HTTP requests and room catalogs. Packs
// change only when seeded, so the last good list is served while the database is down.
type CachedPacks struct {
	packs *cache.Cache[[]gamestore.ListOfficialPacksRow]
}

func NewCachedPacks(store PackStore, log *slog.Logger, now func() time.Time) CachedPacks {
	return CachedPacks{cache.New(func(ctx context.Context) ([]gamestore.ListOfficialPacksRow, error) {
		rows, err := store.ListOfficialPacks(ctx)
		if err != nil {
			// Callers do not see this error when an earlier list is served instead.
			log.Error("pack refresh failed", "error", err)
		}
		return rows, err
	}, cache.Options{TTL: packsTTL, Retry: failureRetry, Timeout: packsTimeout, Stale: true, Now: now})}
}

// ListOfficialPacks returns a copy, so callers cannot change the cached list.
func (p CachedPacks) ListOfficialPacks(ctx context.Context) ([]gamestore.ListOfficialPacksRow, error) {
	rows, err := p.packs.Get(ctx)
	return slices.Clone(rows), err
}

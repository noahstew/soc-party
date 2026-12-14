package httpapi

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/gamestore"
)

// outage is a database with a switch and a clock. It counts the work it receives.
type outage struct {
	mu             sync.Mutex
	now            time.Time
	err            error
	rows           []gamestore.ListOfficialPacksRow
	pings, queries int
}

func (o *outage) Now() time.Time { o.mu.Lock(); defer o.mu.Unlock(); return o.now }
func (o *outage) Ping(context.Context) error {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.pings++
	return o.err
}
func (o *outage) ListOfficialPacks(context.Context) ([]gamestore.ListOfficialPacksRow, error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.queries++
	return o.rows, o.err
}
func (o *outage) set(advance time.Duration, err error) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.now, o.err = o.now.Add(advance), err
}

func TestCachedEndpoints(t *testing.T) {
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	const healthy, down = `{"database":"ok","status":"ok"}`, `{"database":"unavailable","status":"error"}`
	const original = `[{"id":1,"slug":"original","title":"Original"}]`
	db := &outage{now: time.Unix(1000, 0), rows: []gamestore.ListOfficialPacksRow{{ID: 1, Slug: "original", Title: "Original"}}}
	packs := NewCachedPacks(db, log, db.Now)
	handler := New(NewCachedHealth(db, db.Now), packs, log)
	check := func(path string, status int, body string) {
		t.Helper()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		if w.Code != status || strings.TrimSpace(w.Body.String()) != body || w.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("%s: %d %s %v", path, w.Code, w.Body, w.Header())
		}
	}

	var wg sync.WaitGroup
	for range 20 {
		wg.Go(func() { check("/healthz", 200, healthy); check("/api/packs", 200, original) })
	}
	wg.Wait()
	if db.pings != 1 || db.queries != 1 {
		t.Fatalf("pings=%d queries=%d, want one each", db.pings, db.queries)
	}

	rows, err := packs.ListOfficialPacks(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	rows[0].Title = "changed by a caller"
	check("/api/packs", 200, original)

	// An outage is reported once the last success is healthTTL old, and not before.
	offline := errors.New("offline")
	db.set(healthTTL-1, offline)
	check("/healthz", 200, healthy)
	db.set(1, offline)
	check("/healthz", 503, down)
	db.set(packsTTL, offline)
	check("/healthz", 503, down)
	check("/api/packs", 200, original) // The last good list outlives its TTL in an outage.

	// Recovery, including newly seeded packs, appears after failureRetry.
	db.rows = []gamestore.ListOfficialPacksRow{{ID: 2, Slug: "new", Title: "New"}}
	db.set(failureRetry, nil)
	check("/healthz", 200, healthy)
	check("/api/packs", 200, `[{"id":2,"slug":"new","title":"New"}]`)
}

func TestPacksUnavailableWithoutEarlierList(t *testing.T) {
	db := &outage{now: time.Unix(1000, 0), err: errors.New("offline")}
	packs := NewCachedPacks(db, slog.New(slog.NewTextHandler(io.Discard, nil)), db.Now)
	if _, err := packs.ListOfficialPacks(context.Background()); err == nil {
		t.Fatal("outage before the first load was hidden")
	}
	db.set(failureRetry, nil)
	if _, err := packs.ListOfficialPacks(context.Background()); err != nil {
		t.Fatalf("no recovery: %v", err)
	}
}

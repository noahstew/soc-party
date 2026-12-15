package platform

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"
)

type purgeCall struct {
	before time.Time
	limit  int
}

// fakePurger returns the queued results in order, then zero.
type fakePurger struct {
	mu      sync.Mutex
	calls   []purgeCall
	results []int64
	errs    []error
	called  chan struct{}
}

func (f *fakePurger) PurgeClosedRooms(ctx context.Context, before time.Time, limit int) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := ctx.Deadline(); !ok {
		panic("purge batch without a deadline")
	}
	i := len(f.calls)
	f.calls = append(f.calls, purgeCall{before, limit})
	if f.called != nil {
		select {
		case f.called <- struct{}{}:
		default:
		}
	}
	var n int64
	var err error
	if i < len(f.results) {
		n = f.results[i]
	}
	if i < len(f.errs) {
		err = f.errs[i]
	}
	return n, err
}

func TestPurgeOnceUsesRetentionCutoffAndBoundsWork(t *testing.T) {
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	full := make([]int64, 30)
	for i := range full {
		full[i] = purgeBatch
	}
	tests := []struct {
		name      string
		results   []int64
		errs      []error
		wantCalls int
		wantTotal int64
		wantErr   bool
	}{
		{name: "nothing expired", results: nil, wantCalls: 1, wantTotal: 0},
		{name: "one partial batch", results: []int64{7}, wantCalls: 1, wantTotal: 7},
		{name: "full batches continue until a short one", results: []int64{purgeBatch, purgeBatch, 3}, wantCalls: 3, wantTotal: 2*purgeBatch + 3},
		{name: "backlog is capped per run", results: full, wantCalls: purgeBatches, wantTotal: purgeBatches * purgeBatch},
		{name: "error stops the run", results: []int64{purgeBatch, 0}, errs: []error{nil, errors.New("down")}, wantCalls: 2, wantTotal: purgeBatch, wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := &fakePurger{results: tt.results, errs: tt.errs}
			p := Purger{Store: store, Now: func() time.Time { return now }, Log: slog.New(slog.DiscardHandler)}
			total, err := p.PurgeOnce(context.Background())
			if (err != nil) != tt.wantErr || total != tt.wantTotal || len(store.calls) != tt.wantCalls {
				t.Fatalf("total=%d err=%v calls=%d", total, err, len(store.calls))
			}
			for _, c := range store.calls {
				if !c.before.Equal(now.Add(-24*time.Hour)) || c.limit != purgeBatch {
					t.Fatalf("call %+v", c)
				}
			}
		})
	}
}

func TestPurgeRetentionKeepsRoomsForADay(t *testing.T) {
	// The published retention (docs/DEPLOYMENT.md) depends on these values.
	if PurgeAfter != 24*time.Hour || PurgeInterval != 15*time.Minute {
		t.Fatalf("retention changed: update docs/DEPLOYMENT.md and docs/DECISIONS.md")
	}
	// A room cannot still be open when it becomes eligible.
	if Lifetime >= PurgeAfter {
		t.Fatal("rooms could be purged while open")
	}
}

func TestPurgeRunPurgesAtStartThenEveryIntervalAndLogsOnlyCounts(t *testing.T) {
	var logs bytes.Buffer
	var mu sync.Mutex
	log := slog.New(slog.NewJSONHandler(writerFunc(func(b []byte) (int, error) {
		mu.Lock()
		defer mu.Unlock()
		return logs.Write(b)
	}), nil))
	store := &fakePurger{results: []int64{2, 0}, errs: []error{nil, errors.New("down")}, called: make(chan struct{}, 1)}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		Purger{Store: store, Now: time.Now, Log: log}.Run(ctx, 5*time.Millisecond)
	}()
	for range 3 {
		select {
		case <-store.called:
		case <-time.After(5 * time.Second):
			t.Fatal("purge did not repeat")
		}
	}
	cancel()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("purge did not stop")
	}
	mu.Lock()
	out := logs.String()
	mu.Unlock()
	if !strings.Contains(out, `"msg":"closed rooms purged","deleted_rooms":2`) || !strings.Contains(out, "closed room purge failed") {
		t.Fatalf("logs: %s", out)
	}
}

type writerFunc func([]byte) (int, error)

func (f writerFunc) Write(b []byte) (int, error) { return f(b) }

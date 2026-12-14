package cache

import (
	"context"
	"errors"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

type clock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *clock) Now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.now }
func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

const (
	ttl   = time.Minute
	retry = 2 * time.Second
)

var errDown = errors.New("down")

// source counts loads. Its fields change only while no load is running.
type source struct {
	loads int
	err   error
	gate  chan struct{} // when set, loads block until it is closed or they time out
}

func (s *source) load(ctx context.Context) (int, error) {
	s.loads++
	n, err := s.loads, s.err
	if s.gate != nil {
		select {
		case <-s.gate:
		case <-ctx.Done():
			return 0, ctx.Err()
		}
	}
	return n, err
}

func setup(stale bool) (*Cache[int], *source, *clock) {
	s, c := &source{}, &clock{now: time.Unix(1000, 0)}
	return New(s.load, Options{TTL: ttl, Retry: retry, Timeout: 3 * time.Second, Stale: stale, Now: c.Now}), s, c
}

func want(t *testing.T, c *Cache[int], value int, err error) {
	t.Helper()
	if got, gotErr := c.Get(context.Background()); got != value || !errors.Is(gotErr, err) {
		t.Fatalf("got %d, %v; want %d, %v", got, gotErr, value, err)
	}
}

func TestValueIsReusedUntilTTL(t *testing.T) {
	c, _, clock := setup(false)
	want(t, c, 1, nil)
	clock.Advance(ttl - 1)
	want(t, c, 1, nil)
	clock.Advance(1)
	want(t, c, 2, nil)
}

func TestTTLCountsFromStartOfLoad(t *testing.T) {
	s, clock := &source{}, &clock{now: time.Unix(1000, 0)}
	c := New(func(ctx context.Context) (int, error) {
		n, err := s.load(ctx)
		clock.Advance(time.Second) // The data may already be this old when the load returns.
		return n, err
	}, Options{TTL: ttl, Retry: retry, Timeout: time.Second, Now: clock.Now})
	want(t, c, 1, nil)
	clock.Advance(ttl - time.Second)
	want(t, c, 2, nil)
}

func TestFailureAndRecovery(t *testing.T) {
	for _, tc := range []struct {
		name  string
		stale bool
		value int
		err   error
	}{{"stale value kept", true, 1, nil}, {"error reported", false, 0, errDown}} {
		t.Run(tc.name, func(t *testing.T) {
			c, s, clock := setup(tc.stale)
			want(t, c, 1, nil)
			s.err = errDown
			clock.Advance(ttl)
			want(t, c, tc.value, tc.err)
			clock.Advance(retry - 1)
			want(t, c, tc.value, tc.err)
			if s.loads != 2 {
				t.Fatalf("loads=%d: failure was not reused", s.loads)
			}
			clock.Advance(1)
			want(t, c, tc.value, tc.err) // A repeated failure behaves the same way.
			s.err = nil
			clock.Advance(retry)
			want(t, c, 4, nil)
		})
	}
	t.Run("no good value yet", func(t *testing.T) {
		c, s, clock := setup(true)
		s.err = errDown
		want(t, c, 0, errDown)
		s.err = nil
		clock.Advance(retry)
		want(t, c, 2, nil)
	})
}

func TestConcurrentCallersShareOneLoad(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		c, s, _ := setup(false)
		s.gate = make(chan struct{})
		var wg sync.WaitGroup
		for range 50 {
			wg.Go(func() {
				if got, err := c.Get(t.Context()); got != 1 || err != nil {
					t.Errorf("got %d, %v", got, err)
				}
			})
		}
		synctest.Wait() // Every caller is now waiting on the one blocked load.
		close(s.gate)
		wg.Wait()
		if s.loads != 1 {
			t.Fatalf("loads=%d", s.loads)
		}
	})
}

func TestCanceledCallerDoesNotFailTheOthers(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		c, s, _ := setup(false)
		s.gate = make(chan struct{})
		ctx, cancel := context.WithCancel(t.Context())
		canceled := make(chan error, 1)
		go func() { _, err := c.Get(ctx); canceled <- err }() // Starts the load.
		synctest.Wait()
		waiting := make(chan error, 1)
		go func() { _, err := c.Get(t.Context()); waiting <- err }()
		synctest.Wait()
		cancel()
		if err := <-canceled; !errors.Is(err, context.Canceled) {
			t.Fatalf("canceled caller: %v", err)
		}
		synctest.Wait()
		close(s.gate)
		if err := <-waiting; err != nil {
			t.Fatalf("remaining caller: %v", err)
		}
		if s.loads != 1 {
			t.Fatalf("loads=%d", s.loads)
		}
	})
}

func TestLoadIsBounded(t *testing.T) {
	synctest.Test(t, func(t *testing.T) { // The bubble's clock runs the timeout instantly.
		c, s, _ := setup(false)
		s.gate = make(chan struct{})
		want(t, c, 0, context.DeadlineExceeded)
	})
}

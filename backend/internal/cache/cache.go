// Package cache keeps one recently loaded value and merges concurrent reloads.
package cache

import (
	"context"
	"sync"
	"time"
)

// Options configures a Cache. Callers should wait longer than Timeout, so that they
// receive the outcome of a refresh rather than their own deadline.
type Options struct {
	TTL     time.Duration // age at which a value is reloaded, from the start of its load
	Retry   time.Duration // how long the outcome of a failed load is reused
	Timeout time.Duration // limit on one load
	Stale   bool          // after a failed load, keep serving the last good value
	Now     func() time.Time
}

// Cache loads on demand only, so an idle server does no work. Callers share the value
// and must not modify it.
type Cache[T any] struct {
	load    func(context.Context) (T, error)
	opts    Options
	mu      sync.Mutex // never held during a load
	last    outcome[T]
	good    bool // last.value came from a successful load
	expires time.Time
	loading *flight[T]
}
type outcome[T any] struct {
	value T
	err   error
}
type flight[T any] struct {
	done    chan struct{}
	outcome outcome[T] // set before done is closed
}

func New[T any](load func(context.Context) (T, error), opts Options) *Cache[T] {
	return &Cache[T]{load: load, opts: opts}
}

// Get returns the cached outcome, or waits for the one refresh in flight. ctx limits
// only this caller's wait; the refresh continues for the others.
func (c *Cache[T]) Get(ctx context.Context) (T, error) {
	var zero T
	if err := ctx.Err(); err != nil {
		return zero, err
	}
	c.mu.Lock()
	if c.loading == nil && c.opts.Now().Before(c.expires) {
		defer c.mu.Unlock()
		return c.last.value, c.last.err
	}
	f := c.loading
	if f == nil {
		f = &flight[T]{done: make(chan struct{})}
		c.loading = f
		go c.refresh(f)
	}
	c.mu.Unlock()
	select {
	case <-f.done:
		return f.outcome.value, f.outcome.err
	case <-ctx.Done():
		return zero, ctx.Err()
	}
}

func (c *Cache[T]) refresh(f *flight[T]) {
	ctx, cancel := context.WithTimeout(context.Background(), c.opts.Timeout)
	defer cancel()
	started := c.opts.Now()
	value, err := c.load(ctx)

	c.mu.Lock()
	defer c.mu.Unlock()
	switch {
	case err == nil:
		c.last, c.good = outcome[T]{value: value}, true
		c.expires = started.Add(c.opts.TTL)
	case c.opts.Stale && c.good:
		c.expires = c.opts.Now().Add(c.opts.Retry)
	default:
		c.last, c.good = outcome[T]{err: err}, false
		c.expires = c.opts.Now().Add(c.opts.Retry)
	}
	f.outcome = c.last
	c.loading = nil
	close(f.done)
}

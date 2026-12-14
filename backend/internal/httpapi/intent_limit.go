package httpapi

import (
	"sync"
	"time"

	"example.com/soc-party/backend/internal/platform"
)

type intentKind int

const (
	createIntent intentKind = iota
	joinIntent
	reconnectIntent
	intentKinds
)

// rate allows burst requests at once, refilled at one per interval.
type rate struct {
	interval time.Duration
	burst    int
}

// Limits for one client, which can be a home, a school or part of a mobile network.
// One party of eight needs 1 creation, 7 joins and at most 8 reconnects at once.
var intentRates = [intentKinds]rate{
	createIntent:    {10 * time.Second, 20},
	joinIntent:      {time.Second, 64},
	reconnectIntent: {500 * time.Millisecond, 128},
}

const (
	maxTrackedClients = 10_000
	sweepInterval     = time.Minute
)

// intentLimiter keeps one token bucket per client and kind of request. Each bucket is
// stored as the time at which it will be full again, so a client whose buckets are all
// full needs no entry and is removed by the next sweep.
type intentLimiter struct {
	mu      sync.Mutex
	clients map[platform.Client]*[intentKinds]time.Time
	max     int
	swept   time.Time
}

func newIntentLimiter(size int) *intentLimiter {
	return &intentLimiter{clients: make(map[platform.Client]*[intentKinds]time.Time), max: size}
}

// take uses one request and returns zero, or returns how long to wait. Refused requests
// cost nothing. The empty client is unknown and not limited.
func (l *intentLimiter) take(client platform.Client, kind intentKind, now time.Time) time.Duration {
	if client == "" {
		return 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.swept) >= sweepInterval {
		l.sweep(now)
	}
	buckets := l.clients[client]
	if buckets == nil {
		if len(l.clients) >= l.max {
			// Forget an arbitrary client. Refusing new ones would let a flood of
			// addresses lock everyone else out.
			for other := range l.clients {
				delete(l.clients, other)
				break
			}
		}
		buckets = new([intentKinds]time.Time)
		l.clients[client] = buckets
	}
	limit := intentRates[kind]
	full := buckets[kind]
	if full.Before(now) {
		full = now
	}
	full = full.Add(limit.interval)
	if wait := full.Sub(now) - time.Duration(limit.burst)*limit.interval; wait > 0 {
		return wait
	}
	buckets[kind] = full
	return 0
}

func (l *intentLimiter) sweep(now time.Time) {
	l.swept = now
	for client, buckets := range l.clients {
		idle := true
		for _, full := range buckets {
			idle = idle && !full.After(now)
		}
		if idle {
			delete(l.clients, client)
		}
	}
}

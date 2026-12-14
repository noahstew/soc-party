package httpapi

import "time"

// Limits for one authenticated socket. The client sends at most four drafts a second
// (250 ms debounce) and a ping every 20 seconds; every other message is one tap. The
// burst also covers about five seconds of drafts delivered together after a stall.
const (
	messageInterval = 200 * time.Millisecond // sustained rate of five a second
	messageBurst    = 20
	messageExcess   = 20 // rejections, net of refill, before the socket is closed
)

type verdict int

const (
	allowMessage verdict = iota
	rejectMessage
	closeSocket
)

// messageLimiter is a token bucket that can go into debt. Rejected messages also cost a
// token, so a client that slows down recovers and one that keeps flooding is closed.
// It stores the time at which the bucket will be full again.
type messageLimiter struct{ full time.Time }

func (l *messageLimiter) take(now time.Time) verdict {
	if l.full.Before(now) {
		l.full = now
	}
	l.full = l.full.Add(messageInterval)
	switch used := l.full.Sub(now); {
	case used <= messageBurst*messageInterval:
		return allowMessage
	case used <= (messageBurst+messageExcess)*messageInterval:
		return rejectMessage
	default:
		return closeSocket
	}
}

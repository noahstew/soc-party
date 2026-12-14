package httpapi

import (
	"errors"
	"sync"

	"example.com/soc-party/backend/internal/platform"
)

var (
	errClientSockets = errors.New("too many connections from your network")
	errSockets       = errors.New("too many connections; try again soon")
)

// SocketLimits caps concurrent WebSocket connections. Zero means no cap.
type SocketLimits struct {
	Total     int
	PerClient int // Applies only to clients with a known address.
	Pending   int // Not yet authenticated, across all clients.
}

// socketSlots counts open sockets, from before the upgrade until the handler returns.
type socketSlots struct {
	limits  SocketLimits
	mu      sync.Mutex
	total   int
	pending int
	clients map[platform.Client]int
}

func newSocketSlots(limits SocketLimits) *socketSlots {
	return &socketSlots{limits: limits, clients: make(map[platform.Client]int)}
}

// socketSlot belongs to one handler goroutine, which must release it.
type socketSlot struct {
	slots   *socketSlots
	client  platform.Client
	pending bool
}

func (s *socketSlots) acquire(client platform.Client) (*socketSlot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	full := func(used, limit int) bool { return limit > 0 && used >= limit }
	if client != "" && full(s.clients[client], s.limits.PerClient) {
		return nil, errClientSockets
	}
	if full(s.total, s.limits.Total) || full(s.pending, s.limits.Pending) {
		return nil, errSockets
	}
	s.total++
	s.pending++
	if client != "" {
		s.clients[client]++
	}
	return &socketSlot{slots: s, client: client, pending: true}, nil
}

// authenticated stops counting the socket as pending. It keeps its other slots.
func (s *socketSlot) authenticated() {
	s.slots.mu.Lock()
	defer s.slots.mu.Unlock()
	s.settle()
}

func (s *socketSlot) release() {
	s.slots.mu.Lock()
	defer s.slots.mu.Unlock()
	s.settle()
	s.slots.total--
	if s.slots.clients[s.client] > 1 {
		s.slots.clients[s.client]--
	} else {
		delete(s.slots.clients, s.client)
	}
}

// settle gives back the pending slot once. The caller must hold mu.
func (s *socketSlot) settle() {
	if s.pending {
		s.pending = false
		s.slots.pending--
	}
}

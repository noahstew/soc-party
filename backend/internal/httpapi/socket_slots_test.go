package httpapi

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/platform"
	"example.com/soc-party/backend/internal/protocol"
	"github.com/coder/websocket"
)

func TestSocketSlots(t *testing.T) {
	take := func(s *socketSlots, client platform.Client, want error) *socketSlot {
		t.Helper()
		slot, err := s.acquire(client)
		if !errors.Is(err, want) {
			t.Fatalf("client %q: err=%v, want %v", client, err, want)
		}
		return slot
	}
	s := newSocketSlots(SocketLimits{Total: 4, PerClient: 2, Pending: 3})
	first := take(s, "a", nil)
	second := take(s, "a", nil)
	take(s, "a", errClientSockets)
	unknown := take(s, "", nil)
	take(s, "b", errSockets) // Pending is full.
	first.authenticated()
	first.authenticated() // Counted once.
	take(s, "a", errClientSockets)
	b := take(s, "b", nil)
	second.authenticated()
	take(s, "c", errSockets) // Total is full although pending is not.
	for _, slot := range []*socketSlot{first, second, unknown, b} {
		slot.release()
	}
	if s.total != 0 || s.pending != 0 || len(s.clients) != 0 {
		t.Fatalf("after release: %+v", s)
	}
}

type socketServer struct {
	t     *testing.T
	rooms *platform.Registry
	slots *socketSlots
	url   string
	ctx   context.Context
	panic atomic.Bool // makes the next authentications panic
}

func newSocketServer(t *testing.T, limits SocketLimits) *socketServer {
	s := &socketServer{t: t}
	s.rooms = platform.NewRegistry(roomRepo{}, func(ctx context.Context) ([]protocol.Game, error) {
		if s.panic.Load() {
			panic("test panic during authentication")
		}
		return testGames(ctx)
	})
	t.Cleanup(s.rooms.Close)
	s.slots = newSocketSlots(limits)
	log := slog.New(slog.DiscardHandler)
	a := api{log: log, rooms: &RoomOptions{Registry: s.rooms, Origins: []string{testOrigin}}, clients: &clientResolver{header: testHeader, log: log}, sockets: s.slots}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/rooms/{code}/ws", a.socket)
	server := httptest.NewUnstartedServer(mux)
	server.Config.ErrorLog = slog.NewLogLogger(slog.DiscardHandler, slog.LevelError) // Hides the expected panic.
	server.Start()
	t.Cleanup(server.Close)
	s.url = server.URL
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	s.ctx = ctx
	return s
}

func (s *socketServer) create() protocol.Session {
	s.t.Helper()
	session, err := s.rooms.Create(s.ctx, "Owner", "")
	if err != nil {
		s.t.Fatal(err)
	}
	return session
}

// dial returns the socket, or the status with which the upgrade was refused.
func (s *socketServer) dial(code, address string) (*websocket.Conn, *http.Response) {
	s.t.Helper()
	conn, resp, err := websocket.Dial(s.ctx, strings.Replace(s.url, "http://", "ws://", 1)+"/api/rooms/"+code+"/ws", &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {testOrigin}, testHeader: {address}}})
	if err != nil {
		if resp == nil {
			s.t.Fatal(err)
		}
		return nil, resp
	}
	s.t.Cleanup(func() { _ = conn.CloseNow() })
	return conn, resp
}

func (s *socketServer) open(code, address string) *websocket.Conn {
	s.t.Helper()
	conn, resp := s.dial(code, address)
	if conn == nil {
		s.t.Fatalf("refused with %d", resp.StatusCode)
	}
	return conn
}

func (s *socketServer) refused(code, address string, status int) {
	s.t.Helper()
	conn, resp := s.dial(code, address)
	if conn != nil || resp.StatusCode != status || resp.Header.Get("Retry-After") == "" {
		s.t.Fatalf("status=%d Retry-After=%q, want %d", resp.StatusCode, resp.Header.Get("Retry-After"), status)
	}
}

// authenticate returns once the first update arrives, so the socket is not pending.
func (s *socketServer) authenticate(conn *websocket.Conn, token string) {
	s.t.Helper()
	s.send(conn, "session_auth", protocol.Auth{Token: token})
	if _, _, err := conn.Read(s.ctx); err != nil {
		s.t.Fatal(err)
	}
}

func (s *socketServer) send(conn *websocket.Conn, kind string, payload any) {
	s.t.Helper()
	if err := conn.Write(s.ctx, websocket.MessageText, protocol.Message(kind, "", payload)); err != nil {
		s.t.Fatal(err)
	}
}

func (s *socketServer) counts() [3]int {
	s.slots.mu.Lock()
	defer s.slots.mu.Unlock()
	return [3]int{s.slots.total, s.slots.pending, len(s.slots.clients)}
}

// expect waits for the total, pending and known-client counts; handlers end on their own.
func (s *socketServer) expect(total, pending, clients int) {
	s.t.Helper()
	want := [3]int{total, pending, clients}
	for s.counts() != want {
		select {
		case <-s.ctx.Done():
			s.t.Fatalf("counts=%v, want %v", s.counts(), want)
		case <-time.After(time.Millisecond):
		}
	}
}

func TestSocketCapsRefuseBeforeUpgrade(t *testing.T) {
	s := newSocketServer(t, SocketLimits{Total: 3, PerClient: 2, Pending: 2})
	room := s.create()
	code := room.Lobby.Code
	first := s.open(code, "2001:db8::1")
	s.open(code, "2001:db8::2")
	s.refused(code, "2001:db8::3", http.StatusTooManyRequests)
	s.refused(code, "203.0.113.7", http.StatusServiceUnavailable) // Pending
	s.authenticate(first, room.Token)
	s.expect(2, 1, 1)
	third := s.open(code, "203.0.113.7")
	guest, err := s.rooms.Join(s.ctx, code, "Guest")
	if err != nil {
		t.Fatal(err)
	}
	s.authenticate(third, guest.Token)
	s.refused(code, "203.0.113.8", http.StatusServiceUnavailable) // Total, with pending free
	_ = first.CloseNow()
	s.expect(2, 1, 2)
	s.open(code, "203.0.113.8")
}

func TestSocketSlotReleasedOnEveryExit(t *testing.T) {
	for name, exit := range map[string]func(*socketServer, protocol.Session){
		"client disconnects": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.authenticate(conn, room.Token)
			s.expect(1, 0, 1)
			_ = conn.CloseNow()
		},
		"client leaves": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.authenticate(conn, room.Token)
			s.send(conn, "leave_room", protocol.Empty{})
		},
		"disconnect before authentication": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.expect(1, 1, 1)
			_ = conn.CloseNow()
		},
		"authentication times out": func(s *socketServer, room protocol.Session) {
			s.open(room.Lobby.Code, "203.0.113.7") // The server gives up after five seconds.
		},
		"wrong token": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.send(conn, "session_auth", protocol.Auth{Token: strings.Repeat("0", 64)})
			if _, _, err := conn.Read(s.ctx); websocket.CloseStatus(err) != websocket.StatusPolicyViolation {
				s.t.Fatalf("close: %v", err)
			}
		},
		"wrong first message": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.send(conn, "ping", protocol.Empty{})
			_, _, _ = conn.Read(s.ctx)
		},
		"failed upgrade": func(s *socketServer, room protocol.Session) {
			r, err := http.NewRequestWithContext(s.ctx, http.MethodGet, s.url+"/api/rooms/"+room.Lobby.Code+"/ws", nil)
			if err != nil {
				s.t.Fatal(err)
			}
			r.Header.Set("Origin", testOrigin)
			r.Header.Set(testHeader, "203.0.113.7")
			resp, err := http.DefaultClient.Do(r)
			if err != nil {
				s.t.Fatal(err)
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			_ = resp.Body.Close()
			if resp.StatusCode != http.StatusUpgradeRequired {
				s.t.Fatalf("status=%d", resp.StatusCode)
			}
		},
		"panic": func(s *socketServer, room protocol.Session) {
			s.panic.Store(true)
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.send(conn, "session_auth", protocol.Auth{Token: room.Token})
			if _, _, err := conn.Read(s.ctx); err == nil {
				s.t.Fatal("handler did not panic")
			}
		},
		"shutdown": func(s *socketServer, room protocol.Session) {
			conn := s.open(room.Lobby.Code, "203.0.113.7")
			s.authenticate(conn, room.Token)
			s.rooms.Close()
		},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			s := newSocketServer(t, SocketLimits{Total: 1, PerClient: 1, Pending: 1})
			exit(s, s.create())
			s.expect(0, 0, 0)
		})
	}
}

// A whole party on one address loses its connections and all eight reconnect before the
// server has noticed that the old sockets are gone.
func TestFullPartyReconnectOverlap(t *testing.T) {
	s := newSocketServer(t, SocketLimits{Total: 16, PerClient: 16, Pending: 8})
	owner := s.create()
	code, tokens := owner.Lobby.Code, []string{owner.Token}
	for n := 1; n < 8; n++ {
		guest, err := s.rooms.Join(s.ctx, code, fmt.Sprintf("P%d", n))
		if err != nil {
			t.Fatal(err)
		}
		tokens = append(tokens, guest.Token)
	}
	for _, token := range tokens {
		s.authenticate(s.open(code, "203.0.113.7"), token)
	}
	s.expect(8, 0, 1)
	replacements := []*websocket.Conn{}
	for range tokens {
		replacements = append(replacements, s.open(code, "203.0.113.7"))
	}
	s.expect(16, 8, 1)
	for n, conn := range replacements {
		s.authenticate(conn, tokens[n])
	}
	s.expect(8, 0, 1) // Each new connection replaced the player's old one.
}

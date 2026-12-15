package httpapi

import (
	"context"
	"encoding/json"
	"errors"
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

type roomRepo struct{}

func (roomRepo) Save(context.Context, platform.Record, bool) error { return nil }
func TestRoomHTTPAndSockets(t *testing.T) {
	rooms := platform.NewRegistry(roomRepo{}, func(context.Context) ([]protocol.Game, error) {
		return []protocol.Game{{ID: "sonk", Title: "sonk", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}}}, nil
	})
	defer rooms.Close()
	server := httptest.NewServer(New(fakeDB{}, fakePacks{}, slog.New(slog.NewTextHandler(io.Discard, nil)), RoomOptions{Registry: rooms, Origins: []string{"http://localhost:3000"}}))
	defer server.Close()
	post := func(path, body, origin string) (int, protocol.Session) {
		t.Helper()
		req, err := http.NewRequest(http.MethodPost, server.URL+path, strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Origin", origin)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = resp.Body.Close() }()
		var session protocol.Session
		if resp.StatusCode == 201 {
			if err := json.NewDecoder(resp.Body).Decode(&session); err != nil {
				t.Fatal(err)
			}
		}
		return resp.StatusCode, session
	}
	for _, tc := range []struct {
		path, body, origin string
		status             int
	}{
		{"/api/rooms", `{"name":"Owner"}`, "https://evil.example", 403},
		{"/api/rooms", `{"name":"Owner","unexpected":true}`, "http://localhost:3000", 400},
		{"/api/rooms", strings.Repeat("x", 4097), "http://localhost:3000", 413},
		{"/api/rooms/ABC123/join", `{"name":"Guest"}`, "http://localhost:3000", 404},
	} {
		if status, _ := post(tc.path, tc.body, tc.origin); status != tc.status {
			t.Fatalf("status=%d want=%d", status, tc.status)
		}
	}
	status, owner := post("/api/rooms", `{"name":"Owner"}`, "http://localhost:3000")
	if status != 201 {
		t.Fatalf("create=%d", status)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	url := strings.Replace(server.URL, "http://", "ws://", 1) + "/api/rooms/" + owner.Lobby.Code + "/ws"
	denied, resp, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": []string{"https://evil.example"}}})
	if denied != nil {
		_ = denied.CloseNow()
	}
	if err == nil || resp.StatusCode != 403 {
		t.Fatal("cross-origin socket accepted")
	}
	connect := func(token string) *websocket.Conn {
		t.Helper()
		conn, _, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": []string{"http://localhost:3000"}}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = conn.CloseNow() })
		if err = conn.Write(ctx, websocket.MessageText, protocol.Message("session_auth", "", protocol.Auth{Token: token})); err != nil {
			t.Fatal(err)
		}
		return conn
	}
	read := func(conn *websocket.Conn) protocol.Lobby {
		t.Helper()
		_, data, err := conn.Read(ctx)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(data), "token") {
			t.Fatal("token leaked")
		}
		var env protocol.Envelope
		if err = json.Unmarshal(data, &env); err != nil {
			t.Fatal(err)
		}
		var lobby protocol.Lobby
		if err = json.Unmarshal(env.Payload, &lobby); err != nil {
			t.Fatal(err)
		}
		return lobby
	}
	ownerSocket := connect(owner.Token)
	read(ownerSocket)
	status, guest := post("/api/rooms/"+owner.Lobby.Code+"/join", `{"name":"Guest"}`, "http://localhost:3000")
	if status != 201 {
		t.Fatal("join failed")
	}
	if lobby := read(ownerSocket); len(lobby.Players) != 2 {
		t.Fatalf("players=%d", len(lobby.Players))
	}
	guestSocket := connect(guest.Token)
	if lobby := read(guestSocket); lobby.YouID != guest.Lobby.YouID || len(lobby.Players) != 2 {
		t.Fatal("wrong guest projection")
	}
	// Both devices receive an authenticated player's avatar change.
	read(ownerSocket) // Subscription presence update.
	if err = guestSocket.Write(ctx, websocket.MessageText, protocol.Message("select_avatar", "a1", protocol.AvatarSelection{AvatarID: 6})); err != nil {
		t.Fatal(err)
	}
	for _, conn := range []*websocket.Conn{ownerSocket, guestSocket} {
		lobby := read(conn)
		for _, player := range lobby.Players {
			if player.ID == guest.Lobby.YouID && player.AvatarID != 6 {
				t.Fatal("avatar not shared over WebSocket")
			}
		}
	}
	// Owner can remove a guest; its socket closes and its token cannot reconnect.
	if err = ownerSocket.Write(ctx, websocket.MessageText, protocol.Message("kick_player", "k1", protocol.Kick{PlayerID: guest.Lobby.YouID})); err != nil {
		t.Fatal(err)
	}
	for {
		lobby := read(ownerSocket)
		if len(lobby.Players) == 1 {
			break
		}
	}
	if _, _, err = guestSocket.Read(ctx); err == nil {
		t.Fatal("kicked socket still open")
	}
	status, _ = post("/api/rooms/"+owner.Lobby.Code+"/reconnect", `{"token":"`+guest.Token+`"}`, "http://localhost:3000")
	if status != 401 {
		t.Fatalf("kicked reconnect=%d", status)
	}
}

// A socket that cannot subscribe because the server is briefly unavailable must not
// look like an ended session: clients clear their saved seat on 1008 and keep it on 1013.
func TestSocketAuthCloseStatus(t *testing.T) {
	var unavailable atomic.Bool
	rooms := platform.NewRegistry(roomRepo{}, func(context.Context) ([]protocol.Game, error) {
		if unavailable.Load() {
			return nil, errors.New("database asleep")
		}
		return []protocol.Game{{ID: "sonk", Title: "sonk", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}}}, nil
	})
	defer rooms.Close()
	const origin = "http://localhost:3000"
	server := httptest.NewServer(New(fakeDB{}, fakePacks{}, slog.New(slog.NewTextHandler(io.Discard, nil)), RoomOptions{Registry: rooms, Origins: []string{origin}}))
	defer server.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	owner, err := rooms.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	base := strings.Replace(server.URL, "http://", "ws://", 1) + "/api/rooms/"
	authenticate := func(code, token string) *websocket.Conn {
		t.Helper()
		conn, _, err := websocket.Dial(ctx, base+code+"/ws", &websocket.DialOptions{HTTPHeader: http.Header{"Origin": []string{origin}}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = conn.CloseNow() })
		if err = conn.Write(ctx, websocket.MessageText, protocol.Message("session_auth", "", protocol.Auth{Token: token})); err != nil {
			t.Fatal(err)
		}
		return conn
	}
	closeStatus := func(conn *websocket.Conn) websocket.StatusCode {
		t.Helper()
		_, _, err := conn.Read(ctx)
		if err == nil {
			t.Fatal("socket stayed open")
		}
		return websocket.CloseStatus(err)
	}

	unavailable.Store(true)
	if got := closeStatus(authenticate(owner.Lobby.Code, owner.Token)); got != websocket.StatusTryAgainLater {
		t.Fatalf("unavailable close status=%d want=%d", got, websocket.StatusTryAgainLater)
	}
	unavailable.Store(false)
	for _, tc := range []struct{ name, code, token string }{
		{"wrong token", owner.Lobby.Code, strings.Repeat("f", 64)},
		{"missing room", "ZZZZZZ", owner.Token},
	} {
		if got := closeStatus(authenticate(tc.code, tc.token)); got != websocket.StatusPolicyViolation {
			t.Fatalf("%s close status=%d want=%d", tc.name, got, websocket.StatusPolicyViolation)
		}
	}
	// The seat survived the outage: the same token subscribes once the server recovers.
	if _, _, err = authenticate(owner.Lobby.Code, owner.Token).Read(ctx); err != nil {
		t.Fatalf("session lost after a transient failure: %v", err)
	}
}

// A reconnect reply that never reaches the client leaves it with the old token. Its retry
// must get the same seat back (201), not 401, which would make the client forget the seat.
func TestReconnectRetryAfterLostReply(t *testing.T) {
	rooms := platform.NewRegistry(roomRepo{}, func(context.Context) ([]protocol.Game, error) {
		return []protocol.Game{{ID: "sonk", Title: "sonk", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}}}, nil
	})
	defer rooms.Close()
	server := httptest.NewServer(New(fakeDB{}, fakePacks{}, slog.New(slog.NewTextHandler(io.Discard, nil)), RoomOptions{Registry: rooms, Origins: []string{"http://localhost:3000"}}))
	defer server.Close()
	reconnect := func(code, token string) (int, protocol.Session) {
		t.Helper()
		req, err := http.NewRequest(http.MethodPost, server.URL+"/api/rooms/"+code+"/reconnect", strings.NewReader(`{"token":"`+token+`"}`))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Origin", "http://localhost:3000")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = resp.Body.Close() }()
		var session protocol.Session
		if resp.StatusCode == 201 {
			if err := json.NewDecoder(resp.Body).Decode(&session); err != nil {
				t.Fatal(err)
			}
		}
		return resp.StatusCode, session
	}
	owner, err := rooms.Create(context.Background(), "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	code := owner.Lobby.Code
	if status, _ := reconnect(code, owner.Token); status != 201 {
		t.Fatalf("first reconnect=%d", status)
	}
	status, retried := reconnect(code, owner.Token)
	if status != 201 || retried.Lobby.YouID != owner.Lobby.YouID || retried.Token == owner.Token {
		t.Fatalf("retry with previous token=%d", status)
	}
}

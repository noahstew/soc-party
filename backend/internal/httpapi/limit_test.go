package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/platform"
	"example.com/soc-party/backend/internal/protocol"
	"github.com/coder/websocket"
)

// every returns n send times spaced by gap, starting at from.
func every(from, gap time.Duration, n int) []time.Duration {
	times := make([]time.Duration, n)
	for i := range times {
		times[i] = from + time.Duration(i)*gap
	}
	return times
}

func TestMessageLimiterAllowsNormalPlay(t *testing.T) {
	typing := every(0, 250*time.Millisecond, 320) // Nonstop debounced typing for 80 seconds.
	withPings := []time.Duration{}
	for i, at := range typing {
		withPings = append(withPings, at)
		if i%80 == 79 {
			withPings = append(withPings, at, at) // A ping and a submitted answer.
		}
	}
	for name, times := range map[string][]time.Duration{
		"fast typing, pings and submits":   withPings,
		"rapid vote changes, then submit":  every(0, 125*time.Millisecond, 41), // 8 taps a second
		"drafts delivered after a stall":   append(every(0, 0, messageBurst), every(250*time.Millisecond, 250*time.Millisecond, 40)...),
		"idle player sending only pings":   every(0, 20*time.Second, 100),
		"sustained traffic at the maximum": every(0, messageInterval, 1000),
	} {
		t.Run(name, func(t *testing.T) {
			var l messageLimiter
			start := time.Unix(1000, 0)
			for i, at := range times {
				if got := l.take(start.Add(at)); got != allowMessage {
					t.Fatalf("message %d at %s: verdict %d", i, at, got)
				}
			}
		})
	}
}

func TestMessageLimiterBurstExcessAndRecovery(t *testing.T) {
	var l messageLimiter
	now := time.Unix(1000, 0)
	expect := func(n int, want verdict) {
		t.Helper()
		for i := range n {
			if got := l.take(now); got != want {
				t.Fatalf("message %d: verdict %d, want %d", i, got, want)
			}
		}
	}
	expect(messageBurst, allowMessage)
	expect(5, rejectMessage)
	// The debt of five is repaid first, then one message is available.
	now = now.Add(5 * messageInterval)
	expect(1, rejectMessage)
	now = now.Add(2 * messageInterval)
	expect(1, allowMessage)
	expect(messageExcess, rejectMessage)
	expect(1, closeSocket)

	// Twice the allowed rate is also closed, later.
	l = messageLimiter{}
	for i := range 1000 {
		if l.take(now.Add(time.Duration(i)*messageInterval/2)) == closeSocket {
			return
		}
	}
	t.Fatal("sustained excess was never closed")
}

func TestSocketMessageLimit(t *testing.T) {
	rooms := platform.NewRegistry(roomRepo{}, func(context.Context) ([]protocol.Game, error) {
		return []protocol.Game{{ID: "zinger", Title: "Zinger", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}}}, nil
	})
	defer rooms.Close()
	const origin = "http://localhost:3000"
	server := httptest.NewServer(New(fakeDB{}, fakePacks{}, slog.New(slog.NewTextHandler(io.Discard, nil)), RoomOptions{Registry: rooms, Origins: []string{origin}}))
	defer server.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	owner, err := rooms.Create(ctx, "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	write := func(conn *websocket.Conn, kind, id string, payload any) error {
		return conn.Write(ctx, websocket.MessageText, protocol.Message(kind, id, payload))
	}
	connect := func() *websocket.Conn {
		t.Helper()
		url := strings.Replace(server.URL, "http://", "ws://", 1) + "/api/rooms/" + owner.Lobby.Code + "/ws"
		conn, _, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": []string{origin}}})
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = conn.CloseNow() })
		if err := write(conn, "session_auth", "", protocol.Auth{Token: owner.Token}); err != nil {
			t.Fatal(err)
		}
		return conn
	}
	// next returns the first error reply, skipping lobby updates, or the read error.
	next := func(conn *websocket.Conn) (protocol.Envelope, protocol.Error, error) {
		for {
			var env protocol.Envelope
			var reply protocol.Error
			_, data, err := conn.Read(ctx)
			if err != nil {
				return env, reply, err
			}
			if err := json.Unmarshal(data, &env); err != nil {
				t.Fatal(err)
			}
			if env.Type == "error" {
				if err := json.Unmarshal(env.Payload, &reply); err != nil {
					t.Fatal(err)
				}
				return env, reply, nil
			}
		}
	}

	conn := connect()
	// A full burst is accepted: the only error is for the deliberately invalid last message.
	for i := range messageBurst - 1 {
		if err := write(conn, "select_avatar", fmt.Sprint(i), protocol.AvatarSelection{AvatarID: i%protocol.AvatarCount + 1}); err != nil {
			t.Fatal(err)
		}
	}
	if err := write(conn, "kick_player", "last", protocol.Kick{PlayerID: owner.Lobby.YouID}); err != nil {
		t.Fatal(err)
	}
	if env, reply, err := next(conn); err != nil || env.ID != "last" || reply.Code != "invalid_action" {
		t.Fatalf("after the burst: id=%q reply=%+v err=%v", env.ID, reply, err)
	}

	// Waiting for each reply keeps the test independent of socket buffering.
	rejected := 0
	for {
		// This command always fails, so accepted and rejected messages both get a reply.
		id := fmt.Sprintf("flood-%d", rejected)
		if err := write(conn, "kick_player", id, protocol.Kick{PlayerID: owner.Lobby.YouID}); err != nil {
			t.Fatal(err)
		}
		env, reply, err := next(conn)
		if err != nil {
			if websocket.CloseStatus(err) != websocket.StatusTryAgainLater {
				t.Fatalf("close: %v", err)
			}
			break
		}
		if reply.Code == "rate_limited" {
			rejected++
			if env.ID != id || reply.Message == "rate_limited" {
				t.Fatalf("unhelpful reply: id=%q %+v", env.ID, reply)
			}
		}
	}
	if rejected < messageExcess {
		t.Fatalf("closed after only %d rejections", rejected)
	}

	// The same token reconnects, and leaving works even when over the limit.
	conn = connect()
	for range messageBurst + messageExcess/2 {
		if err := write(conn, "ping", "", protocol.Empty{}); err != nil {
			t.Fatal(err)
		}
	}
	if err := write(conn, "leave_room", "", protocol.Empty{}); err != nil {
		t.Fatal(err)
	}
	for {
		if _, reply, err := next(conn); err != nil {
			break
		} else if reply.Code != "rate_limited" {
			t.Fatalf("reply=%+v", reply)
		}
	}
	if _, err := rooms.Reconnect(ctx, owner.Lobby.Code, owner.Token); err == nil {
		t.Fatal("player did not leave")
	}
}

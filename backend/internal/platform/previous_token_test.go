package platform

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/protocol"
)

// clockFixture is fixture with a clock the test moves forward.
func clockFixture(t *testing.T) (*Registry, protocol.Session, func(time.Duration)) {
	t.Helper()
	r := NewRegistry(&memoryRepo{}, testCatalog)
	t.Cleanup(r.Close)
	var offset atomic.Int64
	start := time.Now()
	r.now = func() time.Time { return start.Add(time.Duration(offset.Load())) }
	owner, err := r.Create(context.Background(), "Owner", "")
	if err != nil {
		t.Fatal(err)
	}
	return r, owner, func(d time.Duration) { offset.Add(int64(d)) }
}

// connected subscribes with token and keeps the seat connected, so the seat's own
// reconnect grace does not decide the outcome.
func connected(t *testing.T, r *Registry, code, token string) string {
	t.Helper()
	id, ch, err := r.Subscribe(context.Background(), code, token)
	if err != nil {
		t.Fatal(err)
	}
	readLobby(t, ch)
	return id
}

func wantUnauthorized(t *testing.T, r *Registry, code, token, what string) {
	t.Helper()
	if _, err := r.Reconnect(context.Background(), code, token); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("%s: %v", what, err)
	}
}

// A reconnect whose reply is lost leaves the client with the old token. Retrying with
// it returns the same seat under a fresh token.
func TestReconnectAcceptsPreviousTokenAfterLostReply(t *testing.T) {
	r, owner, advance := clockFixture(t)
	ctx := context.Background()
	code := owner.Lobby.Code
	guest, err := r.Join(ctx, code, "Guest")
	if err != nil {
		t.Fatal(err)
	}
	id, ch, err := r.Subscribe(ctx, code, guest.Token)
	if err != nil {
		t.Fatal(err)
	}
	r.Disconnect(code, id, ch)

	lost, err := r.Reconnect(ctx, code, guest.Token)
	if err != nil {
		t.Fatal(err)
	}
	advance(10 * time.Second)
	retried, err := r.Reconnect(ctx, code, guest.Token)
	if err != nil {
		t.Fatalf("retry with previous token: %v", err)
	}
	if retried.Lobby.YouID != id || retried.Token == guest.Token || retried.Token == lost.Token {
		t.Fatal("retry did not rotate to a fresh token for the same seat")
	}
	wantUnauthorized(t, r, code, lost.Token, "token from the lost reply still valid")

	// Using the new token ends the previous one at once.
	if _, _, err := r.Subscribe(ctx, code, retried.Token); err != nil {
		t.Fatal(err)
	}
	wantUnauthorized(t, r, code, guest.Token, "previous token valid after the new one was used")
}

func TestPreviousTokenWindow(t *testing.T) {
	for _, tc := range []struct {
		name     string
		after    time.Duration
		accepted bool
	}{
		{"inside", PreviousTokenWindow - time.Second, true},
		{"at end", PreviousTokenWindow, false},
		{"after", PreviousTokenWindow + time.Minute, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r, owner, advance := clockFixture(t)
			code := owner.Lobby.Code
			connected(t, r, code, owner.Token)
			next, err := r.Reconnect(context.Background(), code, owner.Token)
			if err != nil {
				t.Fatal(err)
			}
			advance(tc.after)
			_, err = r.Reconnect(context.Background(), code, owner.Token)
			if tc.accepted && err != nil {
				t.Fatalf("previous token refused inside the window: %v", err)
			}
			if !tc.accepted {
				if !errors.Is(err, ErrUnauthorized) {
					t.Fatalf("previous token accepted after the window: %v", err)
				}
				// The current token is unaffected.
				if _, err := r.Reconnect(context.Background(), code, next.Token); err != nil {
					t.Fatal(err)
				}
			}
		})
	}
}

// Retrying with the previous token does not renew its window, so it cannot be kept alive.
func TestPreviousTokenWindowIsNotRenewed(t *testing.T) {
	r, owner, advance := clockFixture(t)
	code := owner.Lobby.Code
	connected(t, r, code, owner.Token)
	if _, err := r.Reconnect(context.Background(), code, owner.Token); err != nil {
		t.Fatal(err)
	}
	advance(PreviousTokenWindow - time.Second)
	latest, err := r.Reconnect(context.Background(), code, owner.Token)
	if err != nil {
		t.Fatal(err)
	}
	advance(time.Second)
	wantUnauthorized(t, r, code, owner.Token, "retry renewed the previous token's window")
	if _, err := r.Reconnect(context.Background(), code, latest.Token); err != nil {
		t.Fatal(err)
	}
}

// Only the reconnect intent accepts the previous token, and any use of the new token,
// including a command, ends it.
func TestPreviousTokenOnlyForReconnect(t *testing.T) {
	r, owner, _ := clockFixture(t)
	ctx := context.Background()
	code := owner.Lobby.Code
	connected(t, r, code, owner.Token)
	next, err := r.Reconnect(ctx, code, owner.Token)
	if err != nil {
		t.Fatal(err)
	}
	if err := r.Command(ctx, code, owner.Token, "ping", &protocol.Empty{}); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("command accepted the previous token: %v", err)
	}
	if _, _, err := r.Subscribe(ctx, code, owner.Token); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("socket accepted the previous token: %v", err)
	}
	if err := r.Command(ctx, code, next.Token, "ping", &protocol.Empty{}); err != nil {
		t.Fatal(err)
	}
	wantUnauthorized(t, r, code, owner.Token, "previous token valid after a command used the new one")
}

func TestPreviousTokenRejectedAfterKickOrLeave(t *testing.T) {
	t.Run("kicked", func(t *testing.T) {
		r, owner, _ := clockFixture(t)
		ctx := context.Background()
		code := owner.Lobby.Code
		guest, err := r.Join(ctx, code, "Guest")
		if err != nil {
			t.Fatal(err)
		}
		id := connected(t, r, code, guest.Token)
		next, err := r.Reconnect(ctx, code, guest.Token)
		if err != nil {
			t.Fatal(err)
		}
		if err := r.Command(ctx, code, owner.Token, "kick_player", &protocol.Kick{PlayerID: id}); err != nil {
			t.Fatal(err)
		}
		wantUnauthorized(t, r, code, guest.Token, "kicked player's previous token")
		wantUnauthorized(t, r, code, next.Token, "kicked player's current token")
	})
	t.Run("seat expired", func(t *testing.T) {
		r, owner, advance := clockFixture(t)
		ctx := context.Background()
		code := owner.Lobby.Code
		connected(t, r, code, owner.Token) // keeps the room open
		guest, err := r.Join(ctx, code, "Guest")
		if err != nil {
			t.Fatal(err)
		}
		id, ch, err := r.Subscribe(ctx, code, guest.Token)
		if err != nil {
			t.Fatal(err)
		}
		r.Disconnect(code, id, ch)
		if _, err := r.Reconnect(ctx, code, guest.Token); err != nil {
			t.Fatal(err)
		}
		// Still inside the previous token's window, but past the seat's grace: the
		// room's cleanup marks the seat left.
		advance(Grace + time.Second)
		deadline := time.Now().Add(3 * time.Second)
		for {
			value, err := r.call(ctx, code, func(s *Record, _ map[string]chan []byte) (any, error) {
				for _, m := range s.Members {
					if m.ID == id {
						return m.Status, nil
					}
				}
				return "", nil
			})
			if err != nil {
				t.Fatal(err)
			}
			if value == "left" {
				break
			}
			if time.Now().After(deadline) {
				t.Fatalf("seat not released: %v", value)
			}
			time.Sleep(50 * time.Millisecond)
		}
		wantUnauthorized(t, r, code, guest.Token, "left player's previous token")
	})
	t.Run("left", func(t *testing.T) {
		r, owner, _ := clockFixture(t)
		ctx := context.Background()
		code := owner.Lobby.Code
		guest, err := r.Join(ctx, code, "Guest")
		if err != nil {
			t.Fatal(err)
		}
		connected(t, r, code, guest.Token)
		next, err := r.Reconnect(ctx, code, guest.Token)
		if err != nil {
			t.Fatal(err)
		}
		if err := r.Command(ctx, code, next.Token, "leave_room", &protocol.Empty{}); err != nil {
			t.Fatal(err)
		}
		wantUnauthorized(t, r, code, guest.Token, "left player's previous token")
		wantUnauthorized(t, r, code, next.Token, "left player's current token")
	})
}

package httpapi

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"example.com/soc-party/backend/internal/games/sonk"
	"example.com/soc-party/backend/internal/platform"
	"example.com/soc-party/backend/internal/protocol"
	"github.com/coder/websocket"
)

// Browsers cannot see a refused upgrade, so this only informs other clients.
const socketRetrySeconds = 5

type RoomOptions struct {
	Registry *platform.Registry
	Origins  []string
	// ClientIPHeader names the header in which a trusted proxy puts the client address.
	// Without it, forwarded headers are ignored and per-client limits are off.
	ClientIPHeader string
	Sockets        SocketLimits
}

func (a api) origin(w http.ResponseWriter, r *http.Request) bool {
	origin := r.Header.Get("Origin")
	allowed := false
	for _, o := range a.rooms.Origins {
		if origin == o {
			allowed = true
		}
	}
	if !allowed {
		respond(w, http.StatusForbidden, map[string]string{"error": "origin not allowed"})
		return false
	}
	w.Header().Set("Access-Control-Allow-Origin", origin)
	w.Header().Set("Vary", "Origin")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
	// Browsers hide this header from other origins unless it is listed.
	w.Header().Set("Access-Control-Expose-Headers", "Retry-After")
	return true
}

// tooMany refuses a request that a client may repeat after wait.
func tooMany(w http.ResponseWriter, message string, wait time.Duration) {
	seconds := max(1, int64((wait+time.Second-1)/time.Second)) // Round up.
	refuse(w, http.StatusTooManyRequests, message, seconds)
}
func refuse(w http.ResponseWriter, status int, message string, retrySeconds int64) {
	w.Header().Set("Retry-After", strconv.FormatInt(retrySeconds, 10))
	respond(w, status, map[string]string{"error": message})
}
func (a api) roomError(w http.ResponseWriter, err error) {
	if errors.Is(err, platform.ErrTooManyRooms) {
		// An abandoned room closes after Grace, so that is when a slot is likely.
		tooMany(w, err.Error(), platform.Grace)
		return
	}
	status := http.StatusBadRequest
	switch {
	case errors.Is(err, platform.ErrNotFound):
		status = http.StatusNotFound
	case errors.Is(err, platform.ErrUnauthorized):
		status = http.StatusUnauthorized
	case errors.Is(err, platform.ErrForbidden):
		status = http.StatusForbidden
	case errors.Is(err, platform.ErrConflict):
		status = http.StatusConflict
	case transient(err):
		status = http.StatusServiceUnavailable
	}
	respond(w, status, map[string]string{"error": err.Error()})
}

// transient reports a failure that says nothing about the room or the session.
func transient(err error) bool {
	return errors.Is(err, platform.ErrUnavailable) || errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded)
}
func (a api) roomIntent(w http.ResponseWriter, r *http.Request) {
	if !a.origin(w, r) {
		return
	}
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	kind := joinIntent
	switch {
	case r.URL.Path == "/api/rooms":
		kind = createIntent
	case strings.HasSuffix(r.URL.Path, "/reconnect"):
		kind = reconnectIntent
	}
	client := a.clients.resolve(r)
	if wait := a.intents.take(client, kind, time.Now()); wait > 0 {
		tooMany(w, "too many attempts from your network", wait)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, protocol.MaxMessageBytes)
	data, err := io.ReadAll(r.Body)
	if err != nil {
		respond(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "request too large"})
		return
	}
	var input struct {
		Name  string `json:"name"`
		Token string `json:"token"`
	}
	if err = protocol.Strict(data, &input); err != nil {
		respond(w, 400, map[string]string{"error": "invalid request"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	var session protocol.Session
	code := strings.ToUpper(strings.TrimSpace(r.PathValue("code")))
	if code != "" && !platform.ValidCode(code) {
		a.roomError(w, platform.ErrNotFound)
		return
	}
	switch kind {
	case createIntent:
		session, err = a.rooms.Registry.Create(ctx, input.Name, client)
	case reconnectIntent:
		session, err = a.rooms.Registry.Reconnect(ctx, code, input.Token)
	default:
		session, err = a.rooms.Registry.Join(ctx, code, input.Name)
	}
	if err != nil {
		a.roomError(w, err)
		return
	}
	respond(w, http.StatusCreated, session)
}
func (a api) socket(w http.ResponseWriter, r *http.Request) {
	if !a.origin(w, r) {
		return
	}
	code := strings.ToUpper(r.PathValue("code"))
	if !platform.ValidCode(code) {
		a.roomError(w, platform.ErrNotFound)
		return
	}
	// Refuse before the upgrade, while it costs only a small response.
	slot, err := a.sockets.acquire(a.clients.resolve(r))
	if err != nil {
		status := http.StatusServiceUnavailable
		if errors.Is(err, errClientSockets) {
			status = http.StatusTooManyRequests
		}
		refuse(w, status, err.Error(), socketRetrySeconds)
		return
	}
	defer slot.release() // Runs last, after the connection and its writer have ended.
	// Exact origin equality is enforced above before the library's host-pattern checks.
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{OriginPatterns: a.rooms.Origins})
	if err != nil {
		return
	}
	defer func() { _ = conn.CloseNow() }()
	conn.SetReadLimit(protocol.MaxMessageBytes)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	authCtx, authCancel := context.WithTimeout(ctx, 5*time.Second)
	kind, data, err := conn.Read(authCtx)
	authCancel()
	if err != nil || kind != websocket.MessageText {
		return
	}
	envelope, payload, err := protocol.Decode(data)
	if err != nil || envelope.Type != "session_auth" {
		_ = conn.Close(websocket.StatusPolicyViolation, "authenticate first")
		return
	}
	token := payload.(*protocol.Auth).Token
	id, updates, err := a.rooms.Registry.Subscribe(ctx, code, token)
	if err != nil {
		if transient(err) {
			// The session may still be valid, so the client keeps it and tries again.
			_ = conn.Close(websocket.StatusTryAgainLater, "rooms temporarily unavailable")
			return
		}
		_ = conn.Close(websocket.StatusPolicyViolation, "session expired")
		return
	}
	defer a.rooms.Registry.Disconnect(code, id, updates)
	slot.authenticated()
	outgoing := make(chan []byte, 8)
	done := make(chan struct{})
	go func() {
		defer close(done)
		defer cancel()
		for {
			var message []byte
			select {
			case <-ctx.Done():
				return
			case next, ok := <-updates:
				if !ok {
					_ = conn.CloseNow()
					return
				}
				message = next
			case message = <-outgoing:
			}
			writeCtx, stop := context.WithTimeout(ctx, 5*time.Second)
			err := conn.Write(writeCtx, websocket.MessageText, message)
			stop()
			if err != nil {
				return
			}
		}
	}()
	defer func() { cancel(); _ = conn.CloseNow(); <-done }()
	var limiter messageLimiter
	for {
		readCtx, stop := context.WithTimeout(ctx, 45*time.Second)
		kind, data, err = conn.Read(readCtx)
		stop()
		if err != nil {
			return
		}
		if kind != websocket.MessageText {
			_ = conn.Close(websocket.StatusUnsupportedData, "text JSON required")
			return
		}
		envelope, payload, err = protocol.Decode(data)
		if err != nil || envelope.Type == "session_auth" {
			_ = conn.Close(websocket.StatusPolicyViolation, "invalid message")
			return
		}
		verdict := allowMessage
		if envelope.Type != "leave_room" { // Leaving ends the connection, so it always works.
			verdict = limiter.take(time.Now())
		}
		if verdict == closeSocket {
			// Not a policy violation: clients treat that status as a revoked session.
			_ = conn.Close(websocket.StatusTryAgainLater, "too many messages")
			return
		}
		if verdict == rejectMessage {
			err = sonk.Code("rate_limited")
		} else {
			err = a.rooms.Registry.Command(ctx, code, token, envelope.Type, payload)
		}
		if err != nil {
			code := "invalid_action"
			var gameCode sonk.Code
			if errors.As(err, &gameCode) {
				code = string(gameCode)
			}
			if errors.Is(err, platform.ErrForbidden) {
				code = "forbidden"
			}
			if errors.Is(err, platform.ErrUnavailable) {
				code = "unavailable"
			}
			message := err.Error()
			if code == "not_enough_prompts" {
				message = "The selected packs do not have enough unique prompts. Select more packs and try again."
			}
			if code == "rate_limited" {
				message = "You're doing that too quickly. Wait a moment and try again."
			}
			select {
			case outgoing <- protocol.Message("error", envelope.ID, protocol.Error{Code: code, Message: message}):
			case <-ctx.Done():
				return
			default:
				// The limiter closes a sustained flood; a short one only loses replies.
				if code != "rate_limited" {
					return
				}
			}
			if errors.Is(err, platform.ErrUnauthorized) {
				return
			}
		}
		if envelope.Type == "leave_room" {
			return
		}
	}
}

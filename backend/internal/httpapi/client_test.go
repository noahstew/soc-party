package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"example.com/soc-party/backend/internal/platform"
	"example.com/soc-party/backend/internal/protocol"
)

const (
	testOrigin = "http://localhost:3000"
	testHeader = "X-Test-Client-Ip"
)

func testGames(context.Context) ([]protocol.Game, error) {
	return []protocol.Game{{ID: "zinger", Title: "Zinger", Packs: []protocol.Pack{{Slug: "og", Title: "OG"}}}}, nil
}

func TestClientKey(t *testing.T) {
	for _, tc := range []struct{ value, want string }{
		{"203.0.113.7", "203.0.113.7/32"},
		{"::ffff:203.0.113.7", "203.0.113.7/32"},
		{"2001:db8:1:2::1", "2001:db8:1:2::/64"},
		{"2001:db8:1:2:ffff:ffff:ffff:ffff", "2001:db8:1:2::/64"},
		{"2001:db8:1:3::1", "2001:db8:1:3::/64"},
		{"2001:db8:1:2::1%eth0", "2001:db8:1:2::/64"},
		// Addresses shared by everyone behind an internal proxy, and junk.
		{"127.0.0.1", ""}, {"10.1.2.3", ""}, {"::ffff:10.1.2.3", ""}, {"100.64.0.1", ""},
		{"fd00::1", ""}, {"fe80::1%eth0", ""}, {"::1", ""}, {"0.0.0.0", ""},
		{"", ""}, {"unknown", ""}, {"203.0.113.7:443", ""}, {"203.0.113.7, 203.0.113.8", ""},
	} {
		got, ok := clientKey(tc.value)
		if string(got) != tc.want || ok != (tc.want != "") {
			t.Errorf("%q: got %q, %v; want %q", tc.value, got, ok, tc.want)
		}
	}
}

func TestIntentLimiter(t *testing.T) {
	start := time.Unix(1000, 0)
	for kind := range intentKinds {
		limit := intentRates[kind]
		l := newIntentLimiter(10)
		for i := range limit.burst {
			if wait := l.take("a", kind, start); wait != 0 {
				t.Fatalf("kind %d, request %d: wait %s", kind, i, wait)
			}
		}
		for range 3 { // Refusals do not extend the wait.
			if wait := l.take("a", kind, start); wait != limit.interval {
				t.Fatalf("kind %d: wait %s, want %s", kind, wait, limit.interval)
			}
		}
		if l.take("b", kind, start) != 0 || l.take("", kind, start) != 0 || l.take("a", (kind+1)%intentKinds, start) != 0 {
			t.Fatalf("kind %d: limit shared", kind)
		}
		next := start.Add(limit.interval)
		if l.take("a", kind, next) != 0 || l.take("a", kind, next) == 0 {
			t.Fatalf("kind %d: wrong refill", kind)
		}
	}
}

func TestIntentLimiterExpiryAndSize(t *testing.T) {
	now := time.Unix(1000, 0)
	l := newIntentLimiter(100)
	for i := range 1000 {
		if l.take(platform.Client(fmt.Sprint(i)), joinIntent, now) != 0 {
			t.Fatal("a new client was refused because the table is full")
		}
	}
	if len(l.clients) != 100 {
		t.Fatalf("clients=%d, want 100", len(l.clients))
	}
	// A client that is still over its limit survives a sweep; idle ones do not.
	now = now.Add(sweepInterval)
	for l.take("busy", createIntent, now) == 0 {
		continue
	}
	now = now.Add(sweepInterval)
	l.take("new", joinIntent, now)
	if len(l.clients) != 2 || l.clients["busy"] == nil {
		t.Fatalf("after the sweep: %d clients, busy=%v", len(l.clients), l.clients["busy"])
	}
}

// intents posts room requests straight to a handler as a given client.
type intents struct {
	t       *testing.T
	handler http.Handler
	logs    *bytes.Buffer
}

func newIntents(t *testing.T, header string) intents {
	rooms := platform.NewRegistry(roomRepo{}, testGames)
	t.Cleanup(rooms.Close)
	logs := &bytes.Buffer{}
	return intents{t, New(fakeDB{}, fakePacks{}, slog.New(slog.NewTextHandler(logs, nil)), RoomOptions{Registry: rooms, Origins: []string{testOrigin}, ClientIPHeader: header}), logs}
}

func (i intents) post(path, body string, headers http.Header) (*httptest.ResponseRecorder, protocol.Session) {
	i.t.Helper()
	r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
	for name, values := range headers {
		r.Header[name] = values
	}
	r.Header.Set("Origin", testOrigin)
	w := httptest.NewRecorder()
	i.handler.ServeHTTP(w, r)
	var session protocol.Session
	if w.Code == http.StatusCreated {
		if err := json.Unmarshal(w.Body.Bytes(), &session); err != nil {
			i.t.Fatal(err)
		}
	}
	return w, session
}

func from(addresses ...string) http.Header { return http.Header{testHeader: addresses} }

// exhaust joins a missing room until refused. Refill can add a few on a slow machine.
func (i intents) exhaust(headers func(int) http.Header) *httptest.ResponseRecorder {
	i.t.Helper()
	for n := range 3 * intentRates[joinIntent].burst {
		w, _ := i.post("/api/rooms/ABCDEF/join", `{"name":"Guest"}`, headers(n))
		if w.Code == http.StatusTooManyRequests {
			if n < intentRates[joinIntent].burst {
				i.t.Fatalf("refused after only %d requests", n)
			}
			return w
		}
	}
	return nil
}

func TestPerClientIntentLimit(t *testing.T) {
	i := newIntents(t, testHeader)
	// Addresses in one IPv6 /64 are one client.
	w := i.exhaust(func(n int) http.Header { return from(fmt.Sprintf("2001:db8::%x", n+1)) })
	if w == nil {
		t.Fatal("never limited")
	}
	if seconds, err := strconv.Atoi(w.Header().Get("Retry-After")); err != nil || seconds < 1 {
		t.Fatalf("Retry-After=%q", w.Header().Get("Retry-After"))
	}
	if w.Header().Get("Access-Control-Expose-Headers") != "Retry-After" || w.Header().Get("Access-Control-Allow-Origin") != testOrigin {
		t.Fatal("the browser cannot read the response")
	}
	for _, address := range []string{"2001:db8:0:1::1", "203.0.113.7"} {
		if w, _ := i.post("/api/rooms/ABCDEF/join", `{"name":"Guest"}`, from(address)); w.Code != http.StatusNotFound {
			t.Fatalf("other client %s: status=%d", address, w.Code)
		}
	}
	// Preflights are never limited, or browsers would report a network failure.
	r := httptest.NewRequest(http.MethodOptions, "/api/rooms/ABCDEF/join", nil)
	r.Header.Set("Origin", testOrigin)
	r.Header.Set(testHeader, "2001:db8::1")
	preflight := httptest.NewRecorder()
	i.handler.ServeHTTP(preflight, r)
	if preflight.Code != http.StatusNoContent {
		t.Fatalf("preflight=%d", preflight.Code)
	}
}

// Other forwarded headers never choose the client, with or without a trusted header.
func TestSpoofedForwardingHeaders(t *testing.T) {
	spoof := func(n int) http.Header {
		address := fmt.Sprintf("198.51.100.%d", n%250+1)
		return http.Header{"X-Forwarded-For": {address}, "Cf-Connecting-Ip": {address}, "X-Real-Ip": {address}, "True-Client-Ip": {address}, "Forwarded": {"for=" + address}}
	}
	trusted := newIntents(t, testHeader)
	if trusted.exhaust(func(n int) http.Header {
		headers := spoof(n)
		headers[testHeader] = []string{"203.0.113.7"}
		return headers
	}) == nil {
		t.Fatal("spoofed headers evaded the limit")
	}

	// Without a trusted header nobody is identified, so a claimed address is not limited.
	untrusted := newIntents(t, "")
	if untrusted.exhaust(func(int) http.Header { return spoof(0) }) != nil {
		t.Fatal("a forwarded header was used without configuration")
	}
}

// A wrong setting must not turn all players into one limited client.
func TestUnknownClientsAreNotLimited(t *testing.T) {
	for name, headers := range map[string]http.Header{
		"missing": nil, "internal proxy": from("10.0.0.1"), "two values": from("203.0.113.7", "203.0.113.8"), "junk": from("secret-value"),
	} {
		t.Run(name, func(t *testing.T) {
			i := newIntents(t, testHeader)
			if i.exhaust(func(int) http.Header { return headers }) != nil {
				t.Fatal("unknown client limited")
			}
			if logs := i.logs.String(); strings.Count(logs, "level=WARN") != 1 || strings.Contains(logs, "203.0.113") || strings.Contains(logs, "secret-value") {
				t.Fatalf("want one warning without the address, got %s", logs)
			}
		})
	}
}

// Several full parties share one address; everyone joins and then reloads at once.
func TestFullPartiesOnOneAddress(t *testing.T) {
	i := newIntents(t, testHeader)
	school := from("203.0.113.7")
	type seat struct{ code, token string }
	seats := []seat{}
	for range 8 {
		w, owner := i.post("/api/rooms", `{"name":"P0"}`, school)
		if w.Code != http.StatusCreated {
			t.Fatalf("create=%d", w.Code)
		}
		seats = append(seats, seat{owner.Lobby.Code, owner.Token})
		for n := 1; n < 8; n++ {
			w, guest := i.post("/api/rooms/"+owner.Lobby.Code+"/join", fmt.Sprintf(`{"name":"P%d"}`, n), school)
			if w.Code != http.StatusCreated {
				t.Fatalf("join=%d %s", w.Code, w.Body)
			}
			if strings.Contains(w.Body.String(), "203.0.113") {
				t.Fatal("address sent to a player")
			}
			seats = append(seats, seat{owner.Lobby.Code, guest.Token})
		}
	}
	for range 2 {
		for n := range seats {
			w, session := i.post("/api/rooms/"+seats[n].code+"/reconnect", `{"token":"`+seats[n].token+`"}`, school)
			if w.Code != http.StatusCreated {
				t.Fatalf("reconnect=%d %s", w.Code, w.Body)
			}
			seats[n].token = session.Token
		}
	}
}

func TestLiveRoomLimitResponse(t *testing.T) {
	rooms := platform.NewRegistry(roomRepo{}, testGames)
	defer rooms.Close()
	client, _ := clientKey("203.0.113.7")
	for {
		if _, err := rooms.Create(context.Background(), "Owner", client); err != nil {
			break
		}
	}
	i := intents{t, New(fakeDB{}, fakePacks{}, slog.New(slog.DiscardHandler), RoomOptions{Registry: rooms, Origins: []string{testOrigin}, ClientIPHeader: testHeader}), nil}
	w, _ := i.post("/api/rooms", `{"name":"Owner"}`, from("203.0.113.7"))
	// The frontend recognizes this exact message.
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Retry-After") != "60" || !strings.Contains(w.Body.String(), `"too many rooms are open on your network"`) {
		t.Fatalf("status=%d Retry-After=%q body=%s", w.Code, w.Header().Get("Retry-After"), w.Body)
	}
	if w, _ := i.post("/api/rooms", `{"name":"Owner"}`, from("203.0.113.8")); w.Code != http.StatusCreated {
		t.Fatalf("another client: %d", w.Code)
	}
}

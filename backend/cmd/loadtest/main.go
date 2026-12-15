// Command loadtest drives synthetic parties against a running backend to measure capacity.
//
// It ramps through a list of room counts. At each step it opens more rooms of up to eight
// players (one create and seven joins over HTTP, then one WebSocket each), holds them for a
// while and reports latency and errors. Every socket sends the client's 20-second ping and a
// probe that the server answers with an error without touching the database, so the probe
// round trip measures the room actor and the network only. With -save-probe, sockets in a
// lobby instead change their avatar, which the server saves before it broadcasts, so that
// round trip includes one save to the database. With -play, each room plays
// sonk games continuously with human-like delays. At the end every player leaves, and each
// room is checked to be gone. See docs/VERIFICATION.md ("Render capacity rehearsal").
//
// It is a measurement tool, not part of the server. Run it only against a local backend,
// or against the live host within its normal per-client limits; never forge client
// address headers.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"os"
	"os/signal"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"example.com/soc-party/backend/internal/games/sonk"
	"example.com/soc-party/backend/internal/protocol"
	"github.com/coder/websocket"
)

type options struct {
	api, origin, prefix   string
	steps                 []int
	players               int
	hold, ping, probe     time.Duration
	createEvery, joinGap  time.Duration
	play, saveProbe       bool
	maxP95                time.Duration
	maxErrorRate          float64
	thinkMin, thinkMax    time.Duration
	startDelay, overDelay time.Duration
	startJitter           time.Duration
}

func main() {
	var o options
	var steps string
	flag.StringVar(&o.api, "api", "http://localhost:8080", "backend base URL")
	flag.StringVar(&o.origin, "origin", "http://localhost:3000", "Origin header; must be in the backend's ALLOWED_ORIGINS")
	flag.StringVar(&o.prefix, "prefix", "load", "display name prefix; names are prefix plus a two-digit seat")
	flag.StringVar(&steps, "steps", "8,16,32", "comma-separated cumulative room counts to ramp through")
	flag.IntVar(&o.players, "players", 8, "players per room (1 to 8; 3 or more to play)")
	flag.DurationVar(&o.hold, "hold", time.Minute, "how long to hold each step before measuring the next")
	flag.DurationVar(&o.ping, "ping", 20*time.Second, "ping interval, as the web client")
	flag.DurationVar(&o.probe, "probe", 10*time.Second, "round-trip probe interval per socket")
	flag.DurationVar(&o.createEvery, "create-every", 250*time.Millisecond, "pause between room creations")
	flag.DurationVar(&o.joinGap, "join-gap", 50*time.Millisecond, "pause between joins in one room")
	flag.BoolVar(&o.play, "play", false, "play games continuously in every room")
	flag.BoolVar(&o.saveProbe, "save-probe", false, "in a lobby, probe with an avatar change, which is saved to the database")
	flag.DurationVar(&o.maxP95, "max-p95", 2*time.Second, "stop ramping when a step's probe p95 exceeds this")
	flag.Float64Var(&o.maxErrorRate, "max-error-rate", 0.02, "stop ramping when a step's error rate exceeds this")
	flag.DurationVar(&o.thinkMin, "think-min", 3*time.Second, "shortest delay before answering or voting")
	flag.DurationVar(&o.thinkMax, "think-max", 12*time.Second, "longest delay before answering or voting")
	flag.DurationVar(&o.startDelay, "start-delay", 5*time.Second, "owner's delay before starting a game")
	flag.DurationVar(&o.startJitter, "start-jitter", 0, "random extra delay before each start, so rooms do not play in step")
	flag.DurationVar(&o.overDelay, "over-delay", 10*time.Second, "owner's delay after game over before returning to the lobby")
	flag.Parse()
	for _, s := range strings.Split(steps, ",") {
		n, err := strconv.Atoi(strings.TrimSpace(s))
		if err != nil || n < 1 || (len(o.steps) > 0 && n <= o.steps[len(o.steps)-1]) {
			fmt.Fprintln(os.Stderr, "-steps must be increasing positive numbers")
			os.Exit(2)
		}
		o.steps = append(o.steps, n)
	}
	if o.players < 1 || o.players > 8 || o.thinkMax < o.thinkMin {
		fmt.Fprintln(os.Stderr, "invalid -players or think delays")
		os.Exit(2)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()
	os.Exit(run(ctx, o))
}

// metrics collects samples for the current window; reset starts a new one.
type metrics struct {
	mu                             sync.Mutex
	create, join, connect, probe   []time.Duration
	save                           []time.Duration
	errors                         map[string]int
	requests                       int
	sockets, rooms                 atomic.Int64
	gamesStarted, gamesOver, moves atomic.Int64
}

func (m *metrics) add(list *[]time.Duration, d time.Duration) {
	m.mu.Lock()
	*list = append(*list, d)
	m.requests++
	m.mu.Unlock()
}
func (m *metrics) fail(kind string) {
	m.mu.Lock()
	if m.errors == nil {
		m.errors = map[string]int{}
	}
	m.errors[kind]++
	m.requests++
	m.mu.Unlock()
}

type window struct {
	create, join, connect, probe []time.Duration
	save                         []time.Duration
	errors                       map[string]int
	requests                     int
}

func (m *metrics) reset() window {
	m.mu.Lock()
	defer m.mu.Unlock()
	w := window{m.create, m.join, m.connect, m.probe, m.save, m.errors, m.requests}
	m.create, m.join, m.connect, m.probe, m.save, m.errors, m.requests = nil, nil, nil, nil, nil, nil, 0
	return w
}

func pct(list []time.Duration, p float64) time.Duration {
	if len(list) == 0 {
		return 0
	}
	s := slices.Clone(list)
	slices.Sort(s)
	return s[min(len(s)-1, int(float64(len(s))*p))]
}
func ms(d time.Duration) string {
	return strconv.FormatFloat(float64(d)/float64(time.Millisecond), 'f', 1, 64)
}
func summary(name string, list []time.Duration) string {
	if len(list) == 0 {
		return name + " -"
	}
	return fmt.Sprintf("%s n=%d p50=%sms p95=%sms max=%sms", name, len(list), ms(pct(list, .5)), ms(pct(list, .95)), ms(pct(list, 1)))
}
func (w window) errorCount() int {
	n := 0
	for _, c := range w.errors {
		n += c
	}
	return n
}

type room struct {
	code     string
	sessions []string // every seat's token, connected or not
	players  []*player
}

func run(ctx context.Context, o options) int {
	m := &metrics{}
	c := &client{o: o, http: &http.Client{Timeout: 15 * time.Second, Transport: &http.Transport{MaxIdleConnsPerHost: 64}}, m: m}
	start := time.Now()
	fmt.Printf("start %s api=%s players=%d play=%v steps=%v hold=%s\n", start.UTC().Format(time.RFC3339), o.api, o.players, o.play, o.steps, o.hold)

	// Wake a sleeping host first and report how long it took.
	wake := time.Now()
	for ctx.Err() == nil {
		if err := c.health(ctx); err == nil {
			break
		}
		time.Sleep(time.Second)
	}
	fmt.Printf("healthz ok after %s\n", time.Since(wake).Round(time.Millisecond))

	runCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	var rooms []*room
	var wg sync.WaitGroup
	status := 0
	for _, target := range o.steps {
		if runCtx.Err() != nil {
			break
		}
		stepStart := time.Now()
		for len(rooms) < target && runCtx.Err() == nil {
			r, err := c.openRoom(runCtx, &wg, len(rooms))
			if err != nil {
				fmt.Printf("room %d: %v\n", len(rooms)+1, err)
				if errors.Is(err, errRefused) {
					break
				}
				continue
			}
			rooms = append(rooms, r)
			time.Sleep(o.createEvery)
		}
		ramp := time.Since(stepStart)
		ramped := m.reset() // Joins and connects of this step's ramp.
		hold := time.NewTimer(o.hold)
		tick := time.NewTicker(10 * time.Second)
		var held, saves []time.Duration
		heldErrors := map[string]int{}
		heldRequests := 0
	holding:
		for {
			select {
			case <-runCtx.Done():
				break holding
			case <-tick.C:
				w := m.reset()
				held = append(held, w.probe...)
				saves = append(saves, w.save...)
				for k, v := range w.errors {
					heldErrors[k] += v
				}
				heldRequests += w.requests
				fmt.Printf("  t=%s rooms=%d sockets=%d %s %s errors=%d games=%d/%d moves=%d\n", time.Since(start).Round(time.Second), m.rooms.Load(), m.sockets.Load(), summary("probe", w.probe), summary("save", w.save), w.errorCount(), m.gamesStarted.Load(), m.gamesOver.Load(), m.moves.Load())
			case <-hold.C:
				break holding
			}
		}
		hold.Stop()
		tick.Stop()
		w := m.reset()
		held = append(held, w.probe...)
		saves = append(saves, w.save...)
		for k, v := range w.errors {
			heldErrors[k] += v
		}
		heldRequests += w.requests + ramped.requests
		for k, v := range ramped.errors {
			heldErrors[k] += v
		}
		total := 0
		for _, v := range heldErrors {
			total += v
		}
		rate := 0.0
		if heldRequests > 0 {
			rate = float64(total) / float64(heldRequests)
		}
		fmt.Printf("STEP rooms=%d sockets=%d ramp=%s | %s | %s | %s | %s | %s | errors=%d (%.2f%%) %v | games started=%d over=%d\n",
			len(rooms), m.sockets.Load(), ramp.Round(time.Millisecond), summary("create", ramped.create), summary("join", ramped.join),
			summary("connect", ramped.connect), summary("probe", held), summary("save", saves), total, rate*100, heldErrors, m.gamesStarted.Load(), m.gamesOver.Load())
		if pct(held, .95) > o.maxP95 || rate > o.maxErrorRate || len(rooms) < target {
			fmt.Println("stopping the ramp: limit reached")
			status = 1
			break
		}
	}

	// Leave every room, then confirm each is gone.
	fmt.Println("leaving")
	for _, r := range rooms {
		for _, p := range r.players {
			p.leave()
		}
	}
	wg.Wait()
	cancel()
	gone, kept := 0, 0
	for _, r := range rooms {
		connected := map[string]bool{}
		for _, p := range r.players {
			connected[p.token] = true
		}
		for _, token := range r.sessions {
			if !connected[token] {
				c.leaveSeat(ctx, r.code, token)
			}
		}
		if c.roomGone(ctx, r.code, r.sessions[0]) {
			gone++
		} else {
			kept++
		}
	}
	fmt.Printf("done after %s: rooms=%d confirmed gone=%d not confirmed=%d games started=%d over=%d\n", time.Since(start).Round(time.Second), len(rooms), gone, kept, m.gamesStarted.Load(), m.gamesOver.Load())
	if kept > 0 {
		status = 1
	}
	return status
}

var errRefused = errors.New("refused")

type client struct {
	o    options
	http *http.Client
	m    *metrics
}

func (c *client) health(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.o.api+"/healthz", nil)
	if err != nil {
		return err
	}
	res, err := c.http.Do(req)
	if err != nil {
		return err
	}
	_ = res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return fmt.Errorf("status %d", res.StatusCode)
	}
	return nil
}

func (c *client) post(ctx context.Context, path string, body any) (int, protocol.Session, error) {
	data, _ := json.Marshal(body)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.o.api+path, bytes.NewReader(data))
	if err != nil {
		return 0, protocol.Session{}, err
	}
	req.Header.Set("Origin", c.o.origin)
	req.Header.Set("Content-Type", "application/json")
	res, err := c.http.Do(req)
	if err != nil {
		return 0, protocol.Session{}, err
	}
	defer func() { _ = res.Body.Close() }()
	data, err = io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return res.StatusCode, protocol.Session{}, err
	}
	var s protocol.Session
	if res.StatusCode == http.StatusCreated {
		err = json.Unmarshal(data, &s)
	}
	return res.StatusCode, s, err
}

// openRoom creates a room, joins the other seats and connects every player.
func (c *client) openRoom(ctx context.Context, wg *sync.WaitGroup, index int) (*room, error) {
	t := time.Now()
	status, owner, err := c.post(ctx, "/api/rooms", map[string]string{"name": c.name(1)})
	if err != nil {
		c.m.fail("create:" + errorKind(err))
		return nil, err
	}
	if status != http.StatusCreated {
		c.m.fail("create:" + strconv.Itoa(status))
		if status == http.StatusTooManyRequests || status == http.StatusServiceUnavailable {
			return nil, fmt.Errorf("%w: create returned %d", errRefused, status)
		}
		return nil, fmt.Errorf("create returned %d", status)
	}
	c.m.add(&c.m.create, time.Since(t))
	c.m.rooms.Add(1)
	r := &room{code: owner.Lobby.Code}
	sessions := []protocol.Session{owner}
	for seat := 2; seat <= c.o.players && ctx.Err() == nil; seat++ {
		time.Sleep(c.o.joinGap)
		t = time.Now()
		status, s, err := c.post(ctx, "/api/rooms/"+r.code+"/join", map[string]string{"name": c.name(seat)})
		switch {
		case err != nil:
			c.m.fail("join:" + errorKind(err))
		case status != http.StatusCreated:
			c.m.fail("join:" + strconv.Itoa(status))
		default:
			c.m.add(&c.m.join, time.Since(t))
			sessions = append(sessions, s)
		}
	}
	for i, s := range sessions {
		r.sessions = append(r.sessions, s.Token)
		p := &player{c: c, code: r.code, token: s.Token, owner: i == 0, seat: i + 1, room: index, send: make(chan []byte, 32), quit: make(chan struct{})}
		if err := p.connect(ctx); err != nil {
			c.m.fail("connect:" + errorKind(err))
			continue
		}
		r.players = append(r.players, p)
		wg.Add(1)
		go func() { defer wg.Done(); p.run(ctx) }()
	}
	return r, nil
}

func (c *client) name(seat int) string { return fmt.Sprintf("%s%02d", c.o.prefix, seat) }

// leaveSeat gives up a seat that never connected (its socket was refused), so that the
// room can close: reconnect, connect and leave.
func (c *client) leaveSeat(ctx context.Context, code, token string) {
	status, s, err := c.post(ctx, "/api/rooms/"+code+"/reconnect", map[string]string{"token": token})
	if err != nil || status != http.StatusCreated {
		return
	}
	p := &player{c: c, code: code, token: s.Token, send: make(chan []byte, 1), quit: make(chan struct{})}
	if p.connect(ctx) == nil {
		p.leave()
		p.run(ctx)
	}
}

// roomGone reports whether the server no longer has the room: once every player has left,
// reconnecting with the owner's seat returns 404. (401 means the seat is gone but the room
// is still open.)
func (c *client) roomGone(ctx context.Context, code, token string) bool {
	for range 3 {
		status, _, err := c.post(ctx, "/api/rooms/"+code+"/reconnect", map[string]string{"token": token})
		if err == nil && status == http.StatusNotFound {
			return true
		}
		fmt.Printf("room check: status %d err %v\n", status, err)
		time.Sleep(2 * time.Second)
	}
	return false
}

func errorKind(err error) string {
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		return "timeout"
	case errors.Is(err, context.Canceled):
		return "canceled"
	}
	var ce websocket.CloseError
	if errors.As(err, &ce) {
		return "close" + strconv.Itoa(int(ce.Code))
	}
	return "network"
}

type player struct {
	c           *client
	code, token string
	owner       bool
	seat, room  int
	conn        *websocket.Conn
	send        chan []byte
	quit        chan struct{}
	leaving     atomic.Bool

	mu       sync.Mutex
	probes   map[string]time.Time
	avatar   int       // this player's avatar, from the last lobby_state
	saving   int       // avatar requested by a save probe, or 0
	savedAt  time.Time // when it was requested
	seq      int
	youID    string
	done     map[string]bool // prompts answered, matchups voted, final ballots sent
	starting bool
	phase    string
}

func (p *player) connect(ctx context.Context) error {
	t := time.Now()
	url := "ws" + strings.TrimPrefix(p.c.o.api, "http") + "/api/rooms/" + p.code + "/ws"
	dctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	conn, _, err := websocket.Dial(dctx, url, &websocket.DialOptions{HTTPHeader: http.Header{"Origin": {p.c.o.origin}}})
	if err != nil {
		return err
	}
	conn.SetReadLimit(1 << 20)
	if err = conn.Write(dctx, websocket.MessageText, protocol.Message("session_auth", "", protocol.Auth{Token: p.token})); err != nil {
		_ = conn.CloseNow()
		return err
	}
	_, data, err := conn.Read(dctx)
	if err != nil {
		_ = conn.CloseNow()
		return err
	}
	p.c.m.add(&p.c.m.connect, time.Since(t))
	p.conn = conn
	p.probes = map[string]time.Time{}
	p.done = map[string]bool{}
	p.c.m.sockets.Add(1)
	p.handle(data)
	return nil
}

// leave makes run send leave_room and close the socket.
func (p *player) leave() {
	if p.leaving.CompareAndSwap(false, true) {
		close(p.quit)
	}
}

func (p *player) queue(kind string, payload any) {
	select {
	case p.send <- protocol.Message(kind, "", payload):
	case <-p.quit:
	}
}

// later runs f after a random delay in [lo, hi], unless the player has left.
func (p *player) later(lo, hi time.Duration, f func()) {
	d := lo
	if hi > lo {
		d += rand.N(hi - lo)
	}
	time.AfterFunc(d, func() {
		if !p.leaving.Load() {
			f()
		}
	})
}

func (p *player) run(ctx context.Context) {
	defer p.c.m.sockets.Add(-1)
	defer func() { _ = p.conn.CloseNow() }()
	go p.read(ctx)
	ping := time.NewTicker(p.c.o.ping)
	defer ping.Stop()
	// Spread probes so that sockets do not fire together.
	probe := time.NewTimer(rand.N(p.c.o.probe))
	defer probe.Stop()
	for {
		var message []byte
		select {
		case <-ctx.Done():
			return
		case <-p.quit:
			wctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = p.conn.Write(wctx, websocket.MessageText, protocol.Message("leave_room", "", protocol.Empty{}))
			cancel()
			_ = p.conn.Close(websocket.StatusNormalClosure, "")
			return
		case <-ping.C:
			message = protocol.Message("ping", "", protocol.Empty{})
		case <-probe.C:
			probe.Reset(p.c.o.probe)
			p.mu.Lock()
			p.seq++
			id := fmt.Sprintf("p%d", p.seq)
			you := p.youID
			save := p.c.o.saveProbe && p.phase == "lobby" && p.avatar > 0 && p.saving == 0
			if save {
				p.saving = p.avatar%protocol.AvatarCount + 1
				p.savedAt = time.Now()
				message = protocol.Message("select_avatar", "", protocol.AvatarSelection{AvatarID: p.saving})
			} else if you != "" {
				p.probes[id] = time.Now()
			}
			p.mu.Unlock()
			if you == "" {
				continue
			}
			// Kicking yourself is refused before any database work, with an error that
			// echoes the ID.
			if !save {
				message = protocol.Message("kick_player", id, protocol.Kick{PlayerID: you})
			}
		case message = <-p.send:
		}
		wctx, cancel := context.WithTimeout(ctx, 10*time.Second)
		err := p.conn.Write(wctx, websocket.MessageText, message)
		cancel()
		if err != nil {
			if ctx.Err() == nil && !p.leaving.Load() {
				p.c.m.fail("write:" + errorKind(err))
			}
			return
		}
	}
}

func (p *player) read(ctx context.Context) {
	for {
		_, data, err := p.conn.Read(ctx)
		if err != nil {
			if ctx.Err() == nil && !p.leaving.Load() {
				p.c.m.fail("read:" + errorKind(err))
				// A real client would reconnect; this one gives up its seat.
				p.leave()
			}
			return
		}
		p.handle(data)
	}
}

type serverError struct {
	Code string `json:"code"`
}

func (p *player) handle(data []byte) {
	var e protocol.Envelope
	if err := json.Unmarshal(data, &e); err != nil {
		p.c.m.fail("decode")
		return
	}
	switch e.Type {
	case "error":
		var se serverError
		_ = json.Unmarshal(e.Payload, &se)
		p.mu.Lock()
		sent, ok := p.probes[e.ID]
		delete(p.probes, e.ID)
		p.mu.Unlock()
		if ok && e.ID != "" {
			p.c.m.add(&p.c.m.probe, time.Since(sent))
			return
		}
		// Game errors from a race with a phase change are normal for real players too.
		if se.Code != "wrong_phase" && se.Code != "answer_locked" && se.Code != "vote_locked" {
			p.c.m.fail("server:" + se.Code)
		}
	case "lobby_state":
		var l protocol.Lobby
		if err := json.Unmarshal(e.Payload, &l); err != nil {
			p.c.m.fail("decode")
			return
		}
		p.mu.Lock()
		p.youID = l.YouID
		for _, member := range l.Players {
			if member.ID == l.YouID {
				p.avatar = member.AvatarID
			}
		}
		if p.saving != 0 && p.avatar == p.saving {
			p.c.m.add(&p.c.m.save, time.Since(p.savedAt))
			p.saving = 0
		}
		wasPlaying := p.phase != "" && p.phase != "lobby"
		p.phase = "lobby"
		start := p.owner && p.c.o.play && l.CanStart && len(l.Players) == p.c.o.players && !p.starting
		if start {
			p.starting = true
		}
		if wasPlaying {
			p.done = map[string]bool{}
		}
		p.mu.Unlock()
		if start {
			p.later(p.c.o.startDelay, p.c.o.startDelay+p.c.o.startJitter, func() {
				p.c.m.gamesStarted.Add(1)
				p.queue("start_game", protocol.Empty{})
			})
		}
	case "game_state":
		var g sonk.GameView
		if err := json.Unmarshal(e.Payload, &g); err != nil {
			p.c.m.fail("decode")
			return
		}
		p.play(g)
	}
}

// play answers and votes like a person: after a short think, with a few drafts.
func (p *player) play(g sonk.GameView) {
	o := p.c.o
	p.mu.Lock()
	defer p.mu.Unlock()
	first := p.phase != string(g.Phase)
	p.phase = string(g.Phase)
	p.starting = false
	switch g.Phase {
	case sonk.Answering, sonk.FinalAnswering:
		// One prompt at a time, as a person types; drafts closer than 100 ms are refused.
		var ids []string
		for _, prompt := range g.Prompts {
			if !prompt.Submitted && !p.done[prompt.ID] {
				p.done[prompt.ID] = true
				ids = append(ids, prompt.ID)
			}
		}
		if len(ids) == 0 {
			return
		}
		p.later(0, 0, func() {
			for _, id := range ids {
				think := o.thinkMin + rand.N(o.thinkMax-o.thinkMin+1)
				time.Sleep(think)
				if p.leaving.Load() {
					return
				}
				text := fmt.Sprintf("load %d-%d %s", p.room, p.seat, id[:min(8, len(id))])
				for i := 4; i < len(text); i += len(text) / 3 {
					p.queue("update_draft", protocol.Draft{PromptID: id, Text: text[:i]})
					time.Sleep(300 * time.Millisecond)
				}
				p.c.m.moves.Add(1)
				p.queue("submit_answer", protocol.Draft{PromptID: id, Text: text})
			}
		})
	case sonk.MatchupVoting:
		if !g.CanVote || g.VoteSubmitted || len(g.Answers) == 0 || p.done[g.MatchupID] {
			return
		}
		p.done[g.MatchupID] = true
		wait := time.Duration(max(0, g.VotingOpensAtMs-g.ServerNowMs)) * time.Millisecond
		vote := protocol.Vote{MatchupID: g.MatchupID, AnswerID: g.Answers[rand.N(len(g.Answers))].ID}
		p.later(wait+o.thinkMin/2, wait+o.thinkMax/2, func() {
			p.c.m.moves.Add(1)
			p.queue("cast_vote", vote)
		})
	case sonk.FinalVoting:
		if g.VoteSubmitted || p.done["final"] {
			return
		}
		p.done["final"] = true
		picks := []string{}
		for i := 0; g.MaxPicks > 0 && i < g.MaxPicks; i++ {
			picks = append(picks, g.Answers[rand.N(len(g.Answers))].ID)
		}
		p.later(o.thinkMin, o.thinkMax, func() {
			p.c.m.moves.Add(1)
			p.queue("submit_final_votes", protocol.FinalVotes{AnswerIDs: picks})
		})
	case sonk.GameOver:
		if first && p.owner {
			p.c.m.gamesOver.Add(1)
			p.later(o.overDelay, o.overDelay, func() { p.queue("return_to_lobby", protocol.Empty{}) })
		}
	}
}

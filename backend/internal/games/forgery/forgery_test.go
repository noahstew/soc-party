package forgery

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"example.com/soc-party/backend/internal/games"
)

var epoch = time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC)

// table drives one game through the module, as the room runtime does.
type table struct {
	t     *testing.T
	state any
	now   time.Time
}

func start(t *testing.T, players int, seed uint64) *table {
	t.Helper()
	event := games.Start{Prompts: Prompts()}
	for i := range players {
		event.Players = append(event.Players, games.Player{ID: fmt.Sprintf("p%d", i), Name: fmt.Sprintf("Name%d", i)})
	}
	module := Module{Config: DefaultConfig()}
	state, effects, err := module.Transition(nil, event, games.Input{Now: epoch, Random: rand.New(rand.NewPCG(seed, 1))})
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(effects, []any{games.Schedule{At: epoch.Add(module.Config.Intro)}}) {
		t.Fatalf("effects=%v", effects)
	}
	return &table{t: t, state: state, now: epoch}
}

func (g *table) s() *State { return g.state.(*State) }

// try applies an event without randomness, which the runtime supplies only at the start.
func (g *table) try(event any) error {
	next, _, err := Module{Config: DefaultConfig()}.Transition(g.state, event, games.Input{Now: g.now})
	if err == nil {
		g.state = next
	}
	return err
}

func (g *table) do(events ...any) {
	g.t.Helper()
	for _, event := range events {
		if err := g.try(event); err != nil {
			g.t.Fatalf("%#v: %v", event, err)
		}
	}
}

func (g *table) timeout() {
	g.t.Helper()
	g.now = g.s().Deadline
	g.do(games.Tick{})
}

func (g *table) in(phase Phase) {
	g.t.Helper()
	if g.s().Phase != phase {
		g.t.Fatalf("phase=%s, want %s", g.s().Phase, phase)
	}
}

func (g *table) target() string { return g.s().current().TargetID }

// forgers are the players other than the target, in a fixed order.
func (g *table) forgers() []string {
	ids := []string{}
	for _, p := range g.s().Players {
		if p.ID != g.target() {
			ids = append(ids, p.ID)
		}
	}
	return ids
}

func (g *table) write(playerID, text string, submit bool) games.AnswerIntent {
	return games.AnswerIntent{PlayerID: playerID, PromptID: g.s().current().Prompt.ID, Text: text, Submit: submit}
}

// answerBy finds the answer a player wrote, for a vote.
func (g *table) answerBy(playerID string) string {
	g.t.Helper()
	for _, a := range g.s().current().Answers {
		if a.by(playerID) {
			return a.ID
		}
	}
	g.t.Fatalf("no answer by %s", playerID)
	return ""
}

func (g *table) pick(voter, author string) games.VoteIntent {
	return games.VoteIntent{PlayerID: voter, MatchupID: g.s().current().ID, AnswerID: g.answerBy(author)}
}

func (g *table) scores() map[string]int {
	scores := map[string]int{}
	for _, p := range g.s().Players {
		scores[p.ID] = p.Score
	}
	return scores
}

func (g *table) view(playerID string) GameView {
	g.t.Helper()
	view, err := Module{}.Project(g.state, playerID, g.now)
	if err != nil {
		g.t.Fatal(err)
	}
	return view.(GameView)
}

// voting starts a four-player round and submits texts: the target's, then each forger's.
func voting(t *testing.T, texts ...string) (g *table, target string, f []string) {
	t.Helper()
	g = start(t, 4, 7)
	g.timeout()
	target, f = g.target(), g.forgers()
	for i, id := range append([]string{target}, f...) {
		if texts[i] != "" {
			g.do(g.write(id, texts[i], true))
		}
	}
	if g.s().Phase == Answering {
		g.timeout()
	}
	return g, target, f
}

func TestFullGameForEveryRoomSize(t *testing.T) {
	for players := 3; players <= 8; players++ {
		t.Run(fmt.Sprint(players), func(t *testing.T) {
			g := start(t, players, uint64(players))
			targets, prompts := map[string]bool{}, map[string]bool{}
			for round := 1; round <= players; round++ {
				g.in(RoundIntro)
				if g.s().Round != round || targets[g.target()] {
					t.Fatalf("round=%d target=%s repeated=%v", g.s().Round, g.target(), targets[g.target()])
				}
				targets[g.target()] = true
				g.timeout()
				g.in(Answering)
				prompt := g.view(g.target()).Prompt
				if !strings.Contains(prompt.Text, g.s().player(g.target()).Name) || strings.Contains(prompt.Text, "{") || prompts[prompt.ID] {
					t.Fatalf("prompt=%+v", prompt)
				}
				prompts[prompt.ID] = true
				for _, p := range g.s().Players {
					g.do(g.write(p.ID, "answer from "+p.Name, true))
				}
				g.in(Voting)
				if len(g.s().current().Answers) != players {
					t.Fatal("answers missing")
				}
				for _, voter := range g.forgers() {
					g.do(g.pick(voter, g.target()))
				}
				g.in(Reveal)
				g.timeout()
				if round < players {
					g.in(Scoreboard)
					g.timeout()
				}
			}
			g.in(GameOver)
			// Each round everyone spots the answer: 200 a forger, 100 a vote for the target.
			for id, score := range g.scores() {
				if want := (players-1)*200 + (players-1)*100; score != want {
					t.Fatalf("%s scored %d, want %d", id, score, want)
				}
			}
			if !(Module{}).Over(g.state) || !(Module{}).Completed(g.state) || !g.s().Deadline.IsZero() {
				t.Fatal("game did not complete")
			}
			if len(targets) != players {
				t.Fatal("a player was never the target")
			}
		})
	}
}

func TestScoring(t *testing.T) {
	g, target, f := voting(t, "truth", "fake one", "fake two", "fake three")
	g.in(Voting)
	g.do(g.pick(f[0], target), g.pick(f[1], f[2]), g.pick(f[2], target))
	g.in(Reveal)
	// Two found it: 200 each and 100 a vote for the target. f[2] also fooled f[1].
	want := map[string]int{target: 200, f[0]: 200, f[1]: 0, f[2]: 300}
	if got := g.scores(); !reflect.DeepEqual(got, want) {
		t.Fatalf("scores=%v want %v", got, want)
	}
}

func TestMatchingTheRealAnswer(t *testing.T) {
	g, target, f := voting(t, "Tax fraud!", "  tax FRAUD", "arson", "jaywalking")
	g.in(Voting)
	if n := len(g.s().current().Answers); n != 3 {
		t.Fatalf("answers=%d", n)
	}
	// Nothing tells the matching player, or anyone else, that they found the answer.
	matched, other := g.view(f[0]), g.view(f[1])
	if !matched.CanVote || matched.VoteSubmitted || !reflect.DeepEqual(matched.Players, other.Players) {
		t.Fatalf("matching player sees %+v", matched)
	}
	g.do(g.pick(f[0], f[1])) // Accepted, but earns arson nothing.
	g.do(g.pick(f[1], target), g.pick(f[2], f[1]))
	g.in(Reveal)
	want := map[string]int{target: 100, f[0]: 200, f[1]: 300, f[2]: 0}
	if got := g.scores(); !reflect.DeepEqual(got, want) {
		t.Fatalf("scores=%v want %v", got, want)
	}
	for _, a := range g.view(f[2]).Answers {
		if a.Real && (len(a.Authors) != 2 || a.Authors[0].ID != target || a.Authors[1] != (AuthorView{ID: f[0], Name: g.s().player(f[0]).Name, Points: 200})) {
			t.Fatalf("real answer=%+v", a)
		}
	}
}

func TestMatchingFakesShareVotes(t *testing.T) {
	g, target, f := voting(t, "truth", "ice cream", "Ice-Cream.", "soup")
	if n := len(g.s().current().Answers); n != 3 {
		t.Fatalf("answers=%d", n)
	}
	for i := range 2 {
		if err := g.try(g.pick(f[i], f[1-i])); err != OwnAnswer {
			t.Fatalf("shared answer vote=%v", err)
		}
	}
	g.do(g.pick(f[0], target), g.pick(f[1], f[2]), g.pick(f[2], f[0]))
	want := map[string]int{target: 100, f[0]: 300, f[1]: 100, f[2]: 100}
	if got := g.scores(); !reflect.DeepEqual(got, want) {
		t.Fatalf("scores=%v want %v", got, want)
	}
}

func TestNormalize(t *testing.T) {
	for _, tc := range []struct {
		a, b string
		same bool
	}{
		{"Tax Fraud", "tax  fraud!", true},
		{"it's me", "Its me", true},
		{"zero\u200bwidth", "zerowidth", true},
		{"???", "???", true},
		{"???", "!!!", false},
		{"horse", "house", false},
		{"🍕", "🍔", false},
	} {
		if (normalize(tc.a) == normalize(tc.b)) != tc.same {
			t.Errorf("%q and %q: same=%v", tc.a, tc.b, !tc.same)
		}
	}
}

func TestRoundWithoutARealAnswerIsSkipped(t *testing.T) {
	g, target, f := voting(t, "", "one", "two", "three")
	g.in(RoundSkipped)
	if v := g.view(f[0]); len(v.Answers) != 0 || v.TargetID != target {
		t.Fatalf("skipped view=%+v", v)
	}
	g.timeout()
	g.in(RoundIntro)
	for id, score := range g.scores() {
		if score != 0 {
			t.Fatalf("%s scored %d", id, score)
		}
	}
}

func TestTargetLeavingSkipsTheRound(t *testing.T) {
	for _, phase := range []Phase{RoundIntro, Answering, Voting} {
		t.Run(string(phase), func(t *testing.T) {
			g := start(t, 4, 3)
			target := g.target()
			if phase != RoundIntro {
				g.timeout()
			}
			if phase == Voting {
				for _, p := range g.s().Players {
					g.do(g.write(p.ID, p.Name, true))
				}
			}
			g.in(phase)
			g.do(games.Presence{PlayerID: target, Left: true})
			g.in(RoundSkipped)
			g.timeout()
			g.in(RoundIntro)
			for id, score := range g.scores() {
				if score != 0 {
					t.Fatalf("%s scored %d", id, score)
				}
			}
		})
	}
}

func TestRoundsOfPlayersWhoLeftAreNotPlayed(t *testing.T) {
	g := start(t, 4, 3)
	g.do(games.Presence{PlayerID: g.s().Rounds[1].TargetID, Left: true})
	g.in(RoundIntro)
	g.timeout()
	for _, p := range g.s().Players {
		if !p.Left {
			g.do(g.write(p.ID, p.Name, true))
		}
	}
	g.in(Voting)
	g.timeout()
	g.timeout()
	g.in(Scoreboard)
	g.timeout()
	if g.in(RoundIntro); g.s().Round != 3 {
		t.Fatalf("round=%d", g.s().Round)
	}
}

func TestTooFewPlayersEndsTheGame(t *testing.T) {
	for _, phase := range []Phase{RoundIntro, Answering, Voting, Reveal, Scoreboard} {
		t.Run(string(phase), func(t *testing.T) {
			g := start(t, 3, 5)
			for g.s().Phase != phase {
				if g.s().Phase == Answering {
					for _, p := range g.s().Players {
						g.do(g.write(p.ID, p.Name, true))
					}
				} else {
					g.timeout()
				}
			}
			g.do(games.Presence{PlayerID: g.forgers()[0], Left: true})
			if phase == Reveal || phase == Scoreboard {
				g.in(phase) // The results stay up for the rest of their time.
				g.timeout()
			}
			g.in(GameOver)
			if !(Module{}).Over(g.state) || (Module{}).Completed(g.state) {
				t.Fatal("a game cut short counts as completed")
			}
		})
	}
}

func TestReconnectingInEveryPhase(t *testing.T) {
	g := start(t, 4, 9)
	away := func(id string) {
		t.Helper()
		phase := g.s().Phase
		g.do(games.Presence{PlayerID: id})
		if g.s().Phase != phase {
			t.Fatalf("%s: disconnecting moved to %s", phase, g.s().Phase)
		}
		g.do(games.Presence{PlayerID: id, Connected: true})
	}
	target, f := g.target(), g.forgers()
	away(target)
	g.timeout()
	g.do(g.write(f[0], "unfinished", false))
	away(f[0])
	if v := g.view(f[0]); v.Prompt.Draft != "unfinished" || v.Prompt.Submitted {
		t.Fatalf("draft lost: %+v", v.Prompt)
	}
	// Everyone else is done, but the round needs its target back.
	for _, id := range f {
		g.do(g.write(id, "fake "+id, true))
	}
	away(target)
	g.in(Answering)
	g.do(g.write(target, "truth", true))
	g.in(Voting)
	g.do(games.VoteDraftIntent(g.pick(f[0], target)))
	away(f[0])
	if v := g.view(f[0]); v.SelectedAnswerID != g.answerBy(target) || v.VoteSubmitted {
		t.Fatalf("selection lost: %+v", v)
	}
	g.do(g.pick(f[1], f[0]))
	away(f[1])
	// The last voters go offline: the phase waits for f[0], then closes without f[2].
	g.do(games.Presence{PlayerID: f[2]})
	g.in(Voting)
	g.do(g.pick(f[0], target))
	g.in(Reveal)
	away(f[0])
	g.timeout()
	g.in(Scoreboard)
	away(target)
}

func TestTimeoutsUseDraftsAndSelections(t *testing.T) {
	g := start(t, 4, 11)
	g.timeout()
	target, f := g.target(), g.forgers()
	g.do(g.write(target, "truth", false), g.write(f[0], "fake", false), g.write(f[1], "", false))
	g.timeout()
	g.in(Voting)
	if n := len(g.s().current().Answers); n != 2 {
		t.Fatalf("answers=%d", n)
	}
	// f[2] wrote nothing and may still vote.
	g.do(games.VoteDraftIntent(g.pick(f[2], target)))
	g.timeout()
	want := map[string]int{target: 100, f[0]: 0, f[1]: 0, f[2]: 200}
	if got := g.scores(); !reflect.DeepEqual(got, want) {
		t.Fatalf("scores=%v want %v", got, want)
	}
}

func TestNoVoteWithoutADifferentAnswer(t *testing.T) {
	g, target, f := voting(t, "truth", "", "Truth", "")
	g.in(Reveal)
	want := map[string]int{target: 0, f[0]: 0, f[1]: 200, f[2]: 0}
	if got := g.scores(); !reflect.DeepEqual(got, want) {
		t.Fatalf("scores=%v want %v", got, want)
	}
}

// While voting, no message may hint at which answer is real or who wrote one.
func TestVotingKeepsSecrets(t *testing.T) {
	positions := map[int]bool{}
	for seed := range uint64(40) {
		g := start(t, 4, seed)
		g.timeout()
		texts := map[string]string{}
		for _, p := range g.s().Players {
			texts[p.ID] = "written by " + p.ID
			g.do(g.write(p.ID, texts[p.ID], false))
			for _, other := range g.s().Players {
				data, _ := json.Marshal(g.view(other.ID))
				if other.ID != p.ID && strings.Contains(string(data), texts[p.ID]) {
					t.Fatalf("%s sees the draft of %s", other.ID, p.ID)
				}
			}
		}
		g.timeout()
		g.in(Voting)
		for i, a := range g.s().current().Answers {
			if a.Real {
				positions[i] = true
			}
		}
		for _, p := range g.s().Players {
			view := g.view(p.ID)
			data, err := json.Marshal(view)
			if err != nil {
				t.Fatal(err)
			}
			for _, key := range []string{`"real"`, `"authors"`, `"votes"`, `"points"`} {
				if strings.Contains(string(data), key) {
					t.Fatalf("%s sees %s: %s", p.ID, key, data)
				}
			}
			for i, a := range view.Answers {
				if a.ID != fmt.Sprintf("r1-a%d", i+1) || a.Own != (a.Text == texts[p.ID]) {
					t.Fatalf("%s sees %+v", p.ID, a)
				}
			}
		}
		// Other players' selections stay private too.
		voter := g.forgers()[0]
		before := g.view(g.target())
		g.do(games.VoteDraftIntent(g.pick(voter, g.target())))
		if after := g.view(g.target()); !reflect.DeepEqual(before, after) {
			t.Fatal("a selection is visible to others")
		}
	}
	if len(positions) != 4 {
		t.Fatalf("the real answer only appears at %v", positions)
	}
}

func TestRejectedIntentsChangeNothing(t *testing.T) {
	g, target, f := voting(t, "truth", "one", "two", "three")
	vote := g.pick(f[0], target)
	g.do(vote)
	before, _ := json.Marshal(g.state)
	for _, tc := range []struct {
		name  string
		event any
		want  error
	}{
		{"target votes", games.VoteIntent{PlayerID: target, MatchupID: vote.MatchupID, AnswerID: g.answerBy(f[0])}, NotEligible},
		{"own fake", g.pick(f[1], f[1]), OwnAnswer},
		{"second vote", g.pick(f[0], f[1]), VoteLocked},
		{"change after locking", games.VoteDraftIntent(g.pick(f[0], f[1])), VoteLocked},
		{"unknown answer", games.VoteIntent{PlayerID: f[1], MatchupID: vote.MatchupID, AnswerID: "r1-a9"}, InvalidVote},
		{"another round", games.VoteIntent{PlayerID: f[1], MatchupID: "r2", AnswerID: vote.AnswerID}, InvalidVote},
		{"stranger", games.VoteIntent{PlayerID: "nobody", MatchupID: vote.MatchupID, AnswerID: vote.AnswerID}, NotEligible},
		{"late answer", g.write(f[1], "late", true), games.WrongPhase},
		{"sonk ballot", games.FinalVoteIntent{PlayerID: f[1]}, unknownEvent},
	} {
		if err := g.try(tc.event); err != tc.want {
			t.Errorf("%s: %v, want %v", tc.name, err, tc.want)
		}
	}
	if after, _ := json.Marshal(g.state); string(after) != string(before) {
		t.Fatal("a rejected intent changed the game")
	}
	g.now = g.s().Deadline
	if err := g.try(g.pick(f[1], target)); err != games.WrongPhase {
		t.Fatalf("vote at the deadline=%v", err)
	}
}

func TestAnswerLimits(t *testing.T) {
	g := start(t, 3, 2)
	if err := g.try(g.write(g.target(), "early", true)); err != games.WrongPhase {
		t.Fatalf("answer during the intro=%v", err)
	}
	g.timeout()
	id := g.target()
	for _, tc := range []struct {
		text   string
		submit bool
		want   error
	}{
		{"", true, games.InvalidAnswer},
		{" \n\t ", true, games.InvalidAnswer},
		{strings.Repeat("é", 46), true, games.InvalidAnswer},
		{strings.Repeat("é", 46), false, games.InvalidAnswer},
		{"\xff", true, games.InvalidAnswer},
		{"", false, nil},
		{strings.Repeat("é", 45), true, nil},
		{"again", true, AnswerLocked},
	} {
		if err := g.try(g.write(id, tc.text, tc.submit)); err != tc.want {
			t.Errorf("%q submit=%v: %v, want %v", tc.text, tc.submit, err, tc.want)
		}
	}
	if err := g.try(games.AnswerIntent{PlayerID: g.forgers()[0], PromptID: g.s().Rounds[1].Prompt.ID, Text: "x", Submit: true}); err != OtherPrompt {
		t.Fatalf("other round's prompt=%v", err)
	}
}

func TestTransitionsDoNotChangeTheirInput(t *testing.T) {
	g := start(t, 4, 13)
	step := func(event any) {
		t.Helper()
		old := g.state
		before, _ := json.Marshal(old)
		g.do(event)
		if after, _ := json.Marshal(old); string(after) != string(before) {
			t.Fatalf("%#v changed the previous state", event)
		}
	}
	g.now = g.s().Deadline
	step(games.Tick{})
	for _, p := range g.s().Players {
		step(g.write(p.ID, p.Name, true))
	}
	for _, id := range g.forgers() {
		step(games.VoteDraftIntent(g.pick(id, g.target())))
		step(g.pick(id, g.target()))
	}
	g.in(Reveal)
}

func TestSameSeedSameGame(t *testing.T) {
	if !reflect.DeepEqual(start(t, 6, 21).state, start(t, 6, 21).state) {
		t.Fatal("start is not deterministic")
	}
	if reflect.DeepEqual(start(t, 6, 21).state, start(t, 6, 22).state) {
		t.Fatal("the seed has no effect")
	}
}

func TestInvalidStarts(t *testing.T) {
	players := []games.Player{{ID: "a", Name: "A"}, {ID: "b", Name: "B"}, {ID: "c", Name: "C"}}
	rng := rand.New(rand.NewPCG(1, 1))
	for _, tc := range []struct {
		name  string
		start games.Start
		want  error
	}{
		{"two players", games.Start{Players: players[:2], Prompts: Prompts()}, invalidStart},
		{"nine players", games.Start{Players: slices.Repeat(players, 3), Prompts: Prompts()}, invalidStart},
		{"same player twice", games.Start{Players: append(slices.Clone(players), players[0]), Prompts: Prompts()}, invalidStart},
		{"too few prompts", games.Start{Players: players, Prompts: Prompts()[:2]}, games.NotEnoughPrompts},
	} {
		if _, _, err := (Module{Config: DefaultConfig()}).Transition(nil, tc.start, games.Input{Now: epoch, Random: rng}); err != tc.want {
			t.Errorf("%s: %v", tc.name, err)
		}
	}
	if _, _, err := (Module{}).Transition(nil, games.Start{Players: players, Prompts: Prompts()}, games.Input{Now: epoch, Random: rng}); err != invalidConfig {
		t.Errorf("empty config: %v", err)
	}
	if _, _, err := (Module{}).Transition(nil, games.Tick{}, games.Input{Now: epoch}); err != invalidState {
		t.Errorf("no state: %v", err)
	}
}

func TestPack(t *testing.T) {
	unique, err := games.SelectPrompts(Prompts(), len(pack), rand.New(rand.NewPCG(1, 1)))
	if err != nil || len(unique) < 8 {
		t.Fatalf("%d different prompts: %v", len(unique), err)
	}
	for _, text := range pack {
		if strings.Count(text, namePlaceholder) != 1 || utf8.RuneCountInString(text) > 80 {
			t.Errorf("prompt %q", text)
		}
	}
}

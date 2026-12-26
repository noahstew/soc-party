package sonk

import (
	"encoding/json"
	"strings"
	"testing"
)

// overWith returns a finished four-player game whose head-to-head matchups all forfeited.
func overWith(t *testing.T) *State {
	t.Helper()
	s := mustNew(t, 4)
	for r := range s.Rounds {
		for i := range s.Rounds[r] {
			s.Rounds[r][i].Decided = true
		}
	}
	s.Round = 3
	s.end(input().Now)
	return s
}

func played(m *Matchup, first, second string, votes, against int) {
	m.Answers[0].Text, m.Answers[1].Text = first, second
	m.Answers[0].Votes, m.Answers[1].Votes = votes, against
}

func TestTopAnswerRule(t *testing.T) {
	for _, tc := range []struct {
		name  string
		setup func(s *State)
		want  string
	}{
		{"nobody answered", func(*State) {}, ""},
		{"answers without votes", func(s *State) {
			played(&s.Rounds[0][0], "a", "b", 0, 0)
			s.FinalAnswers[0].Text = "final"
		}, ""},
		{"most votes", func(s *State) {
			played(&s.Rounds[0][0], "one", "b", 1, 1)
			played(&s.Rounds[1][2], "two", "d", 2, 0)
		}, "two"},
		{"second slot can win", func(s *State) {
			played(&s.Rounds[0][0], "a", "winner", 0, 2)
		}, "winner"},
		{"forfeit wins are ignored", func(s *State) {
			played(&s.Rounds[0][0], "walkover", "", 2, 0)
			played(&s.Rounds[0][1], "earned", "b", 1, 1)
		}, "earned"},
		{"undecided matchups are ignored", func(s *State) {
			played(&s.Rounds[0][0], "hidden", "b", 2, 0)
			s.Rounds[0][0].Decided = false
		}, ""},
		{"tie: fewer votes against", func(s *State) {
			played(&s.Rounds[0][0], "split", "b", 1, 1)
			played(&s.Rounds[0][1], "clean", "d", 1, 0)
		}, "clean"},
		{"tie: higher author score", func(s *State) {
			played(&s.Rounds[0][0], "low", "b", 2, 0)
			played(&s.Rounds[0][1], "high", "d", 2, 0)
			// The two matchups may share an author, so score the pair explicitly.
			s.Rounds[0][0].Answers[0].PlayerID = "p0"
			s.Rounds[0][1].Answers[0].PlayerID = "p1"
			s.player("p1").Score = 500
		}, "high"},
		{"tie: played first", func(s *State) {
			played(&s.Rounds[0][1], "first", "b", 2, 0)
			played(&s.Rounds[1][0], "later", "d", 2, 0)
		}, "first"},
		{"falls back to the final round", func(s *State) {
			s.FinalAnswers[1].Text, s.FinalAnswers[1].Votes = "runner-up", 3
			s.FinalAnswers[2].Text, s.FinalAnswers[2].Votes = "finalist", 5
		}, "finalist"},
		{"final tie: higher author score", func(s *State) {
			s.FinalAnswers[1].Text, s.FinalAnswers[1].Votes = "low", 3
			s.FinalAnswers[2].Text, s.FinalAnswers[2].Votes = "high", 3
			s.player(s.FinalAnswers[2].PlayerID).Score = 600
		}, "high"},
		{"head-to-head beats the final round", func(s *State) {
			played(&s.Rounds[0][0], "duel", "b", 1, 1)
			s.FinalAnswers[0].Text, s.FinalAnswers[0].Votes = "final", 9
		}, "duel"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := overWith(t)
			tc.setup(s)
			got := s.topAnswer()
			if tc.want == "" {
				if got != nil {
					t.Fatalf("got %+v, want none", got)
				}
				return
			}
			if got == nil || got.Text != tc.want {
				t.Fatalf("got %+v, want %q", got, tc.want)
			}
		})
	}
}

func TestNoTopAnswerWithMaturePack(t *testing.T) {
	// A duplicate text is never drawn, but its pack was still picked.
	start := fixture(4)
	start.Prompts = append(start.Prompts, Prompt{ID: "mature", Text: start.Prompts[0].Text, Mature: true})
	s, err := New(start, input())
	if err != nil {
		t.Fatal(err)
	}
	m := &s.Rounds[0][0]
	played(m, "best", "b", 2, 0)
	m.Decided = true
	s.end(input().Now)
	v, err := s.Clone().View("p0", input().Now)
	if err != nil {
		t.Fatal(err)
	}
	if v.TopAnswer != nil {
		t.Fatalf("got %+v, want none", v.TopAnswer)
	}
}

func TestTopAnswerOnlyInGameOverView(t *testing.T) {
	s := overWith(t)
	m := &s.Rounds[0][0]
	played(m, "best", "b", 2, 0)
	for _, p := range s.Players {
		// Every player gets it, and so does a later snapshot after a reload.
		v, err := s.View(p.ID, input().Now)
		if err != nil {
			t.Fatal(err)
		}
		want := TopAnswerView{Prompt: m.Prompt.Text, Text: "best", Author: s.player(m.Answers[0].PlayerID).Name}
		if v.TopAnswer == nil || *v.TopAnswer != want {
			t.Fatalf("got %+v, want %+v", v.TopAnswer, want)
		}
	}
	s.Phase = FinalReveal
	v, _ := s.View("p0", input().Now)
	data, _ := json.Marshal(v)
	if strings.Contains(string(data), "topAnswer") {
		t.Fatalf("top answer before game over: %s", data)
	}
}

package sonk

import "cmp"

// TopAnswerView is the one answer players may share after the game.
type TopAnswerView struct {
	Prompt string `json:"prompt"`
	Text   string `json:"text"`
	Author string `json:"author"`
}

// topAnswer picks the game's best answer, or nil when no answer earned a vote or a
// Mature pack was in play.
//
// The head-to-head answer with the most votes wins. Every matchup starts with the same N-2
// voters, but players who leave or miss a vote lower the count for later ones; raw votes
// are still compared, as in scoring. Ties go to the answer with fewer votes against it,
// then the author with the higher score, then the one played first. Forfeit wins do not
// count: nobody chose them. If no head-to-head answer earned a vote, the
// final-round answer with the most picks is used, with the same author tie-break.
func (s *State) topAnswer() *TopAnswerView {
	if s.Mature {
		return nil
	}
	var best, against *Answer
	var prompt Prompt
	for r := range s.Rounds {
		for i := range s.Rounds[r] {
			m := &s.Rounds[r][i]
			if !m.Decided || m.Answers[0].Text == "" || m.Answers[1].Text == "" {
				continue
			}
			for slot := range m.Answers {
				a, other := &m.Answers[slot], &m.Answers[1-slot]
				if a.Votes == 0 {
					continue
				}
				if best == nil || cmp.Or(
					cmp.Compare(a.Votes, best.Votes),
					cmp.Compare(against.Votes, other.Votes),
					cmp.Compare(s.player(a.PlayerID).Score, s.player(best.PlayerID).Score),
				) > 0 {
					best, against, prompt = a, other, m.Prompt
				}
			}
		}
	}
	if best == nil {
		prompt = s.FinalPrompt
		for i := range s.FinalAnswers {
			a := &s.FinalAnswers[i]
			if a.Votes == 0 {
				continue
			}
			if best == nil || cmp.Or(
				cmp.Compare(a.Votes, best.Votes),
				cmp.Compare(s.player(a.PlayerID).Score, s.player(best.PlayerID).Score),
			) > 0 {
				best = a
			}
		}
	}
	if best == nil {
		return nil
	}
	return &TopAnswerView{Prompt: prompt.Text, Text: best.Text, Author: s.player(best.PlayerID).Name}
}

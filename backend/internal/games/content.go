package games

import (
	"strings"
	"unicode"
	"unicode/utf8"
)

// Shuffle reorders values in place using the supplied randomness.
func Shuffle[T any](values []T, rng Random) {
	for i := len(values) - 1; i > 0; i-- {
		j := rng.IntN(i + 1)
		values[i], values[j] = values[j], values[i]
	}
}

// SelectPrompts draws n different prompts, ignoring repeated IDs and texts.
func SelectPrompts(prompts []Prompt, n int, rng Random) ([]Prompt, error) {
	if n < 1 || rng == nil {
		return nil, Code("invalid_start")
	}
	ids, texts := map[string]bool{}, map[string]bool{}
	unique := []Prompt{}
	for _, p := range prompts {
		norm := strings.ToLower(strings.Join(strings.Fields(p.Text), " "))
		if p.ID == "" || norm == "" || ids[p.ID] || texts[norm] {
			continue
		}
		ids[p.ID], texts[norm] = true, true
		unique = append(unique, p)
	}
	if len(unique) < n {
		return nil, NotEnoughPrompts
	}
	Shuffle(unique, rng)
	return unique[:n], nil
}

// CleanAnswer makes a player's text a single trimmed line without control characters.
func CleanAnswer(text string) (string, error) {
	if !utf8.ValidString(text) {
		return "", InvalidAnswer
	}
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == '\u2028' || r == '\u2029' {
			return -1
		}
		return r
	}, text)), nil
}

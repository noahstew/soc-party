package forgery

import (
	"fmt"

	"example.com/soc-party/backend/internal/games"
)

// The official pack ships in the binary, not in the prompt database: that database does
// not record which game a pack is for, so its packs would also be offered in sonk. See
// docs/DECISIONS.md, "Forgery prototype".
const (
	PackSlug  = "forgery"
	PackTitle = "About You"
)

// Every prompt must be original, suit players aged 13 and over, work with any name and
// need no pronoun. None may ask for contact details, a location or a secret about someone
// else. Reviewed in docs/SAFETY.md; update that review with any change here.
var pack = []string{
	"What would {name} get arrested for?",
	"What is {name}'s most useless talent?",
	"What would {name} rescue first from a burning house?",
	"What snack could {name} eat every day forever?",
	"What is {name} secretly proud of?",
	"What would {name}'s life story be called?",
	"What is {name}'s go-to excuse for being late?",
	"What would {name} do first with a million dollars?",
	"What is the strangest thing {name} believed as a little kid?",
	"What job would {name} be fired from on day one?",
	"What is {name}'s biggest pet peeve?",
	"What would {name} name a pet goat?",
	"What would {name} bring to a desert island?",
	"What does {name} always forget?",
	"What is {name} weirdly competitive about?",
	"What song could {name} play on repeat?",
	"What would {name}'s wrestling name be?",
	"What law would {name} pass as ruler of the world?",
	"What harmless thing is {name} afraid of?",
	"What food does {name} refuse to eat?",
	"What world record could {name} break?",
	"What would {name} do first after turning invisible?",
	"What was {name}'s worst purchase ever?",
	"What would {name}'s warning label say?",
	"What is {name}'s signature dish?",
	"What could {name} give a two-hour speech about?",
	"What hobby would {name} quit after one day?",
	"What is {name}'s idea of a perfect Sunday?",
	"What would {name} waste a superpower on?",
	"What will {name} be famous for?",
	"What would {name} put on a giant billboard?",
	"What motto does {name} live by?",
	"What would {name}'s theme park ride be called?",
	"What always makes {name} laugh?",
	"What would {name} do in a zombie apocalypse?",
	"What app could {name} not live without?",
	"What would {name} buy at two in the morning?",
	"What should nobody ever trust {name} with?",
	"What would {name} do with a time machine?",
	"What would {name} win a trophy for?",
}

// Prompts returns the official pack.
func Prompts() []games.Prompt {
	prompts := make([]games.Prompt, len(pack))
	for i, text := range pack {
		prompts[i] = games.Prompt{ID: fmt.Sprintf("forgery-%d", i+1), Text: text}
	}
	return prompts
}

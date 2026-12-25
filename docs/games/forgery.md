# Forgery rules (prototype)

A player answers a question about themselves, everyone else fakes that answer, and the group
votes on which one is real. Built 2026-12-25 from the proposal in #94. It has **not been
playtested**: the rules, points and times below are starting values.

"Forgery" is a working title. It needs a trademark check before it is promoted.

## Rounds

3 to 8 connected players. Each is the **target** of one round, in random order, so a game has
as many rounds as players. A round has one prompt with the target's name in it, for example
"What would Sam get arrested for?". Prompts never repeat within a game.

1. **Intro:** names the target.
2. **Answering:** the target writes the truth. Everyone else writes a fake in the target's
   voice. Answers are cleaned and limited as in sonk (1 to 45 code points, one line). Drafts are
   saved, and a draft counts if time runs out.
3. **Voting:** all answers appear without names in random order. Everyone except the target
   picks the one they think is real. Nobody can pick their own. A selection that was not
   submitted counts if time runs out.
4. **Reveal:** votes, then who wrote each fake, then the real answer and the points. Voters'
   names are never shown.
5. **Scoreboard**, except after the last round, which goes to the podium.

Answering and voting end early once every connected player is done. Answering always waits for
the target, even one who is disconnected, because there is no round without them.

## Points

| Event | Points |
| --- | --- |
| You pick the real answer | 200 |
| Another player picks your fake | 100 per vote |
| You are the target and a player picks your real answer | 100 per vote |
| Your fake matches the real answer | 200, and your own vote does not count |

## Edge cases

| Case | Result |
| --- | --- |
| The target writes nothing | Round skipped, no points |
| The target leaves before the reveal | Round skipped, no points |
| The target of a later round has left | That round is not played |
| A player writes no fake | They can still vote |
| Two fakes match | They become one answer; each author gets the points |
| A fake matches the real answer | They become one answer; see Points |
| Nobody wrote an answer that differs from the real one | No vote; straight to the reveal |
| Fewer than 3 players remain (disconnected players still count) | Game over with the current scores, after any results on screen |

Answers match when they are equal ignoring case, spaces and punctuation. Accents, typos and
symbols such as emoji are different answers.

## Secrecy

Before the reveal, no message says which answer is real or who wrote one. That includes less
obvious hints:

- Answer IDs, their order and the wording kept for a merged answer come from a random order
  drawn when the game starts.
- A player whose fake matched the real answer is **not** told, and votes like everyone else.
  Their vote is ignored at the reveal. Skipping their vote openly would tell them, and anyone
  watching who has finished, that the real answer had been found.
- Each player's own answer is marked only in their own view.

## Tunables

Defaults live in `forgery.Config`.

| Setting | Default |
| --- | --- |
| Intro | 4 seconds |
| Answering | 60 seconds |
| Voting | 30 seconds |
| Reveal | 12 seconds |
| Skipped round | 5 seconds |
| Scoreboard | 8 seconds |

At these limits a round takes at most 1 minute 54 seconds: under 6 minutes for 3 players and
about 15 for 8.

## State machine

```mermaid
stateDiagram-v2
    [*] --> round_intro
    round_intro --> answering
    answering --> voting: two or more different answers
    answering --> reveal: only the real answer
    answering --> round_skipped: no real answer
    voting --> reveal
    reveal --> round_scoreboard: rounds left
    round_scoreboard --> round_intro
    round_skipped --> round_intro: rounds left
    reveal --> game_over: last round
    round_skipped --> game_over: last round
    game_over --> [*]: owner returns to lobby
```

The target leaving moves `round_intro`, `answering` or `voting` to `round_skipped`. Too few
players ends any phase as described above.

## Open questions for playtesting

- Is a full game too long with 8 players?
- Should the target be able to swap a prompt they do not want to answer? Today they can leave
  it empty, which skips the round.
- Does the target need points at all, and is 200 for finding the answer too much next to 100
  for fooling someone?

## Not built

Own music, sounds and logo (it uses sonk's audio and a text title), a public `/games/forgery`
page, share image and sitemap entry, and a second pack.

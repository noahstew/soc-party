# Safety and children's privacy

Self-assessments for the guest-only playtest, written 2026-12-14 (issues #17 and #18). They
describe the service as it runs today. They are not legal advice; a lawyer should review them
with the Terms and Privacy Policy before a public, non-playtest launch.

**Revisit this document before any of these ship:** accounts (M5), user-submitted or
community content (M6), ads (M7, #28), third-party analytics, any identifier added to the
anonymous usage totals (#35), images, chat or direct
messages, public room lists or matchmaking, or a change to the minimum age.

## The service in brief

| Fact | Detail |
| --- | --- |
| Who can play | 13 and over (owner decision, 2026-12-14). Stated in `/terms`; there is no age gate or age check |
| Accounts | None. A player picks a display name (1 to 12 characters) per room |
| Rooms | Private. Reached only with a random six-character code or invite link; 3 to 8 players; no public list, search or matchmaking. Closed within 2 hours |
| User content | Display names and text answers (1 to 45 characters, one line) shown only to players in the same room. Votes. No images, audio, links, chat or direct messages |
| Storage of content | Answers and votes stay in backend memory and are gone when the room closes. Names are deleted from the database 24 hours after the room was created (see [DEPLOYMENT.md](DEPLOYMENT.md#data-retention)). The `game_players`/`answers` tables exist in the schema but production never writes them |
| Moderation tools | The room owner can kick players. Reports go to support@sonk.party. Server-side length, character and rate limits |
| Prompts | Written by the operator in official packs; players cannot add prompts |

## Illegal-content risk assessment (UK Online Safety Act)

sonk.party is a small user-to-user service: names and answers typed by one player are shown
to others. The assessment below follows the kinds of priority illegal harm Ofcom lists and
rates the risk for this design. **Overall risk: low.**

| Harm | Risk | Why | Controls |
| --- | --- | --- | --- |
| Child sexual exploitation and abuse: grooming | Low | No direct messages, profiles, images or contact details; a stranger needs the room code; everything is visible to the whole room; rooms end within 2 hours and names cannot be searched | Terms ban sharing personal information and sexual content involving minors; kick; report by email. The Mature (18+) pack (below) is the main aggravating factor for a mixed-age room |
| Child sexual abuse material | Negligible | Text only, 45 characters, no uploads, and text is never turned into clickable links | Terms; report by email |
| Terrorism, hate, harassment, threats | Low | Short text seen by a small private group that chose to play together; nothing is broadcast or kept | Terms; kick; report |
| Fraud, scams, illegal goods | Negligible | No payments, links, profiles or reach beyond the room | Terms |
| Encouraging suicide or self-harm | Low | As for harassment; no persistent content | Terms; kick; report |
| Intimate image abuse, extreme pornography | Negligible | No images | None needed |

**Reporting and handling.** Anyone can email support@sonk.party, linked from the footer and
`/terms`. Because answers are not stored, the operator usually cannot see reported content.
The operator can reply and give advice. There is no admin tool to close one room or block a player: the only lever today is restarting the backend, which ends every room. This is logged in the plan's Backlog.
There is no in-game "report this answer" button (optional in #17; not built).

**Residual risks to track.** A room code posted publicly lets strangers into a game with
younger players. Display names cannot be filtered today (see the blocklist decision below).
The Mature (18+) pack can be picked by any room owner; its title carries the age label.

## Children's privacy: Children's Code self-assessment and light DPIA

A party game is likely to be used by under-18s, so the UK Age Appropriate Design Code applies.
COPPA does not apply while the service is not directed at under-13s and does not knowingly
collect their data; the Terms set the minimum at 13.

**Data processed.** Display name, avatar choice, answers and votes for one game; a random
reconnect token (hashed in the database); the client IP address in hosting logs and, briefly,
in memory for rate limits. Browser storage: remembered name, the room session (tab only) and
volume settings. Anonymous hourly usage and game totals (#35): counts of players, rooms and
games, packs picked and game length, with no names, answers, room codes, room or player IDs, IP
addresses or browser storage. No cookies, no analytics, no ads, no third-party scripts, no email, no
precise or coarse location, no device fingerprinting.

| Standard | Assessment |
| --- | --- |
| Best interests of the child | Short, private, turn-based games with friends; no feeds, streaks or rewards for staying |
| DPIA | This section. Repeat it before ads, analytics, accounts or community content |
| Age-appropriate application | One experience for everyone, built to the high-privacy standard, so no age check is needed |
| Transparency | Plain-language Terms (and Privacy Policy, #14) written for a 13+ reader, linked from every page and the join form |
| Detrimental use of data | Data is used only to run the game. Nothing is sold, shared for marketing or used to keep players engaged |
| Policies and community standards | Terms set the rules; the room owner can kick; reports go to support@ |
| Default settings | High privacy by default, with nothing to switch off: rooms are private, nothing is public or searchable |
| Data minimisation | Only a name of up to 12 characters is needed to play; no real name, email or age is asked |
| Data sharing | Only with hosting processors (Vercel, Render, Neon, Cloudflare) to run the service |
| Geolocation | None. IP addresses are not mapped to locations |
| Parental controls | None; none are needed for the current features |
| Profiling | None. No accounts, histories or recommendations |
| Nudge techniques | None. No prompts to share data, buy anything or keep playing; the countdowns are game rules |
| Connected toys and devices | Not applicable |
| Online tools | The support email lets anyone ask questions, report a problem or exercise privacy rights |

**Risks and mitigations.** (1) Players may type real names or personal details: the Terms
forbid it, names are deleted within 24 hours of room creation and answers are never stored.
(2) Adult prompts in a mixed-age room: see the prompt review. (3) Strangers in a room: rooms are
private, small and owner-kickable.

**Must be revisited before ads or analytics.** Ads (#28) would add Google as a processor,
cookies, a consent message and the `sonk-party.last-ad` storage key; the owner has decided ads
will be requested as non-personalized for everyone. The usage totals (#35, built 2026-12-14)
are anonymous counts and need no consent; adding any identifier to them, or any analytics
script, would. Each change needs this assessment, the Privacy Policy and a consent decision
updated first.

## Prompt pack review for 13+

Reviewed 2026-12-14: every prompt in `backend/data/`. No prompts were changed.

**Original (50 prompts): suitable for 13+.** Prompts are general comedy (airlines, aliens,
job interviews). A few invite mild romantic or cheeky answers but are fine for teens:
"Something you should never say on a first date", "The worst possible name for a dating app",
"Something you could say about your car but not your partner", "The most inappropriate thing
to put on a company business card".

**Mature (18+) (50 prompts, slug `nsfw`): not suitable for 13+.** It is an adult pack by
design. It contains strong profanity, sexual themes, and death and crime jokes. Examples:

- "The most fucked-up thing to find in your dead husband's will." (also prompts 13, 25, 31, 46)
- "The worst possible thing to yell during sex."
- "The real reason Grandma's OnlyFans account got suspended."
- "A rejected slogan for a sperm bank."
- "A deeply inappropriate new flavor of edible underwear."
- "A name for a company selling used sex toys."

**Owner decision, 2026-12-14:** keep the pack, renamed from "NSFW" to **"Mature (18+)"** so its
title is the age label wherever it is listed. A prompt that named a real person in a child
sexual abuse context was replaced with "The real reason you got uninvited from a billionaire's
yacht party." for this free pack. The owner plans a separate paid dark-humour pack
where such prompts may return; it needs its own review here before it ships. The slug stays `nsfw`, so
existing selections keep working and re-running the seed updates the title and prompt in
place. There is no age check: the label is a self-declared warning. Original is selected by
default and stays the default.

Not done, possible follow-ups: a short warning when the room owner picks the pack, and a line
in the Terms that 18+ packs are for adults only.

### Forgery: "About You" (40 prompts, prototype)

Reviewed 2026-12-25 by the AI agent that wrote it; **the owner has not reviewed it yet**. Every
prompt is original and light (snacks, talents, pet names for a goat). None asks for contact
details, a location, romance or a secret about someone else, and none needs a pronoun. The
prompts are in `backend/internal/games/forgery/prompts.go`.

Forgery changes one risk: its questions are **about a player in the room**, and the others write
in that player's voice, so an answer can tease its target more directly than in sonk. The
controls are the existing ones (private rooms, kick, reports, nothing stored), plus: the target
can leave a question empty, which skips the round, and every fake is labelled with its author at
the reveal. Harassment stays **low** for rooms of friends. Reconsider it if rooms ever become
public. Real personal details are a little more likely in an honest answer; like all answers,
they are never saved.

## Display-name blocklist (#17): decided, no filter

Names appear in the lobby, during the game and on the podium for everyone in the room. They do
not appear in invite links or share previews, which carry only the room code.

| Option | Pros | Cons |
| --- | --- | --- |
| A. No filter (today) | Nothing to build; no false positives | Slurs or sexual names show on every screen in the room until the owner kicks |
| B. Small server-side blocklist for names only | Stops the obvious slurs and explicit words; no third party; tiny; testable | Needs a curated list and normalisation (case, spacing, look-alike characters, leetspeak); easy to evade with creativity; false positives on innocent names |
| C. Third-party word list package | Larger list maintained by others | New dependency and licence; lists are noisy and English-centric; still evadable |
| D. Moderation API | Better accuracy | Sends player text to a third party (privacy and Children's Code cost), latency, cost and a new processor |

**Owner decision, 2026-12-14: A, no filter**, for names and answers. There are no public rooms
or room browser: players can only join a room whose code or link someone shared with them, so
everyone in a room was invited by someone they know. The room owner's kick and email reports to
support@sonk.party are the controls. Revisit this if public rooms, matchmaking, accounts or
community content are added.

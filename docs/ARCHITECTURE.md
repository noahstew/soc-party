# Architecture

Design notes for contributors. For a short overview, see "System architecture" in the
[README](../README.md#system-architecture).

**Implemented:** rooms and lobby, sonk gameplay (live state in memory), platform and
game databases, seeded prompt packs, and a deployed test environment
([DEPLOYMENT.md](DEPLOYMENT.md)).
**Prototype:** a second game, Forgery ([games/forgery.md](games/forgery.md)).
**Planned:** accounts (M5), user-submitted prompts (M6) and ads (M7).
See [PLAN.md](PLAN.md).

## System context

```mermaid
flowchart LR
  Browser[Player browser] -->|loads pages| Next[Next.js server]
  Next -->|"/health page: HTTP"| Go[Go API]
  Browser -->|HTTP room admission + WebSocket| Go
  Go -->|pgx / sqlc| DB[(PostgreSQL<br/>party + sonk)]
```

There is no host screen: every participant's browser shows the shared game state and
that player's own controls.

- The browser calls the Go API directly at `API_PUBLIC_URL`.
- The Next.js server uses `API_INTERNAL_URL` for the `/health` page, which fetches
  `/healthz` and `/api/packs`. In local Docker this is a service name that browsers
  cannot resolve.
- Room endpoints and WebSockets accept only the exact origins in `ALLOWED_ORIGINS`.

## Room actor

```mermaid
flowchart LR
  HTTP[Create / join / reconnect] --> Registry[Shared registry]
  Socket[Socket reader] -->|validated intent| Registry
  Registry -->|room channel| Actor[One goroutine owns the room]
  Ticker[1s cleanup ticker] --> Actor
  Timer[Game deadline timer] --> Actor
  Actor --> Game[Pure game transition]
  Game -->|new state + next deadline| Actor
  Actor -->|per-player view| Writer[Bounded socket writers]
  Actor -->|room and membership records| DB[(party database)]
  Actor -->|counts, never blocks| Usage[Usage counters + bounded queue]
  Usage -->|"one writer goroutine: each minute while rooms are open"| DB
```

- The registry is the only mutable state shared between rooms. Its lock is never held
  during I/O: creating a room reserves a capacity slot and a code, saves without the lock,
  then publishes the room. A reserved code is "not found" until then.
- The registry also owns the anonymous usage counters (`platform.Usage`): atomic numbers
  and a bounded queue that drops records when full. Rooms report to them after a change is
  saved, and one `platform.UsageWriter` goroutine writes them to the database. See
  [Usage totals](#usage-totals).
- The actor applies each request to a copy of the room and commits it only if the change
  is saved to the database.
- Each player's update channel holds only the newest view, so a slow connection cannot
  stall the room.
- Anything that needs I/O (loading the catalog or prompts) happens outside the actor,
  and permissions and settings are checked again when the result is applied.

### Room lifecycle

| Rule | Value |
| --- | --- |
| Room code | 6 characters from a CSPRNG |
| Players | 3 to 8; no new players once a game starts |
| Reconnect grace | 60 seconds; the token rotates on HTTP reconnect, and the reconnect intent accepts the previous token for 2 minutes until the new one is used |
| Idle room | Closed after 30 minutes without activity |
| Maximum lifetime | 2 hours |

If the owner leaves, ownership passes to another member. Players who leave mid-game stay
on the game roster with the points they earned.

### Limits per client

A client is one public IPv4 address or one IPv6 /64, read from the header named by
`CLIENT_IP_HEADER`. It can be a home, a school or part of a mobile network.

| Limit | Burst | Refill |
| --- | --- | --- |
| Create a room | 20 | One every 10 seconds |
| Join a room | 64 | One a second |
| Reconnect over HTTP | 128 | Two a second |
| Live rooms | 32 | When a room closes |

Open WebSockets are capped too, per client and for the whole server. Those caps are
configurable: see [DEPLOYMENT.md](DEPLOYMENT.md#connection-limits). A socket holds its slot
from before the upgrade until its handler ends, however it ends.

- A refused request gets 429 with `Retry-After`, which CORS exposes to the browser.
  Preflights are not limited.
- If the header is not configured, missing, or not one public address, the client is
  unknown and these limits do not apply. The 256-room cap always does.
- Request counters cover at most 10,000 clients. Idle ones are removed every minute; when
  the table is full, a new client replaces an arbitrary one.
- The registry counts live rooms under its own lock, with the capacity slots, using an
  opaque key. Client keys stay in memory and are never saved, logged or sent to players.

## Game module

```mermaid
flowchart LR
  Input[State + event + injected time/RNG] --> Transition[Module.Transition]
  Transition --> Output[New state + effects]
  State[State + player ID] --> Project[Module.Project]
  Project --> View[Authorized player view]
  Registry[Modules keyed by ID] --> Transition
```

[backend/internal/games](../backend/internal/games/) defines the module interface and
registry; `sonk/` and `forgery/` each hold a rules engine, per-player projections and the
adapter. An engine never reads a clock, database or network. Rules are specified in
[games/sonk.md](games/sonk.md) and [games/forgery.md](games/forgery.md).

Starting a game:

1. The owner sends `start_game`; the room checks that it is eligible.
2. Outside the actor, approved prompts are loaded from the selected packs.
3. The actor passes players, prompts, time and a seeded RNG to the module, which
   deduplicates and samples the prompts.
4. If loading fails or there are too few prompts, the room stays in the lobby.

During play the room routes player intents and presence changes to the module, keeps one
reschedulable timer for the next deadline, and sends each player their own `game_state`.
Clients count down from server-supplied times and keep only unsent input locally.

The room runtime knows no game's types. It sends every module the events in
[events.go](../backend/internal/games/events.go), acts on the `Schedule` effect and asks the
module whether the game is `Over`. Randomness is supplied only with `Start`, so a game draws
everything random then.

To add a game: write its module and view, register it with its prompt source and add it to the
catalog in `backend/cmd/server/main.go`, mirror its view in `frontend/src/lib/protocol.ts`, and
add its screen, tab title and audio to `frontend/src/games/live-game.tsx`.

## Protocol

JSON envelopes `{type, id?, payload}` with snake_case types and camelCase fields. The Go
package `backend/internal/protocol` is authoritative and `frontend/src/lib/protocol.ts`
mirrors it. Message reference: [PROTOCOL.md](PROTOCOL.md).

## Game selection

Each room stores a `gameId` and its selected pack slugs, and includes the available
games and packs in every lobby view. Only the owner can send `select_game` or
`select_pack`, and the server rejects anything not in the catalog. sonk is the default and
Forgery the second game; the UI shows a disabled "Coming soon" tile after them. The catalog is
registered in `backend/cmd/server/main.go`.

### Cached packs and health

Each result below is cached in the backend process. Requests that arrive during a refresh
share it, and a caller that gives up does not cancel it for the others. HTTP responses
stay `no-store`.

| Result | Used by | Reused for | Refresh limit | When a refresh fails |
| --- | --- | --- | --- | --- |
| Official packs | `/api/packs`, room catalogs | 1 minute | 3 seconds | Last good list, or an error if there is none; retried after 2 seconds |
| Database check | `/healthz` | 5 seconds | 2 seconds | 503; checked again after 2 seconds |

- `make seed` against a running backend can take up to one minute to appear.
- `/healthz` reports a database outage within 7 seconds (5 seconds of reuse plus a
  2-second check). `/api/packs` does not report one once it has a list.
- The deploy workflow seeds before it starts the new backend, whose cache begins empty, so
  its pack check sees the seeded packs.

## Data

One PostgreSQL instance holds two databases, each with its own goose migrations and sqlc
output package. The game database URL is derived from `DATABASE_URL` by replacing the
database name with `zinger` (a legacy name kept when the game was renamed to sonk; see
DECISIONS, "Rename Zinger to sonk"); the migrator creates it if needed.

| Database | Tables in use | Present but unused |
| --- | --- | --- |
| `party` (platform) | `rooms`, `room_players`, `usage_hours`, `usage_games`, `usage_now` | Early `prompt_packs`, `prompts` |
| `zinger` (game, sonk content) | `prompt_packs`, `prompts` | `game_sessions`, `game_players`, `rounds`, `matchups`, `answers`, `votes` |

```mermaid
erDiagram
  rooms ||--o{ room_players : has
  prompt_packs ||--o{ prompts : contains
```

- The seed loads two official packs, **Original** and **Mature (18+)** (slug `nsfw`), with 50 prompts each.
- Only published official packs and their approved prompts are served.
- This database holds sonk packs only: a pack does not record its game. Forgery's one pack is
  part of the backend binary (`backend/internal/games/forgery/prompts.go`).
- Game state, answers, votes and results are **not** persisted. Room and membership rows
  are audit records, not recovery data: a restart closes all rooms. Run exactly one
  backend process.
- Closed rooms and their players' names are deleted 24 hours after the room was created
  (`platform.Purger`, at startup and every 15 minutes). Retention numbers:
  [DEPLOYMENT.md](DEPLOYMENT.md#data-retention).
- IDs that cross the two databases have no foreign keys, so Go code must validate them.

### Usage totals

Anonymous totals for the owner (#35), read with the SQL in
[usage.sql](../backend/queries/platform/usage.sql) (how: [DEPLOYMENT.md](DEPLOYMENT.md#usage-totals)).
No table holds names, answers, room codes, room or player IDs or IP addresses, and none
has a foreign key to `rooms`, so the purge never touches them. There is no HTTP endpoint.

| Table | One row per | Written |
| --- | --- | --- |
| `usage_hours` | UTC hour with a room open: peak and summed per-minute samples of connected players, open rooms and active games; rooms created, players joined (not the creator, not reconnects) and rooms refused because the server was full | Once a minute while rooms are open, adding to the hour's row |
| `usage_games` | Game started: its hour, players, packs, whether it was a replay in the same room, and its length once finished | At start, and again when it finishes normally |
| `usage_now` | The latest sample and the room limit (a single row) | With each minute's save |

- Counting happens in the room actor after a change is saved, so rejected or repeated
  requests count nothing. A game is finished only when the module reports it completed
  (`games.Completer`); one cut short, or ended by a restart, stays unfinished.
- An hour's average is its sum divided by 60: minutes with no open rooms write nothing
  and count as zero. A save in a minute already sampled updates peaks and counts only.
- When the last room closes, one zero sample is written; then nothing until a room opens,
  so Neon can suspend. A sample older than three minutes means "no current data".
- Rooms never wait for the database: counts are atomic, and game records wait in a queue
  of 256 that drops (and logs the number of) records when full. One writer goroutine does
  every save with a 5-second limit; a failed save is logged and not retried, so nothing is
  counted twice. Shutdown closes the rooms first, then the writer flushes within 5 seconds.

## Page metadata and search

Metadata is owned by the Next.js frontend and needs no backend call, so crawlers and
link previews work even while the API is asleep.

```mermaid
flowchart LR
  Site["lib/site.ts<br/>origin, defaults, pageMetadata()"] --> Pages[Page metadata]
  Catalog["games/catalog.ts<br/>one entry per game"] --> GamePage["/games/ID + JSON-LD"]
  Catalog --> Images["/og/ID share image"]
  Catalog --> Sitemap["/sitemap.xml"]
  Site --> GamePage
  State[Live lobby and game state] --> Tab[Browser tab title]
```

Paths above are relative to [frontend/src](../frontend/src/).

| Route | Title | Indexed | Share image |
| --- | --- | --- | --- |
| `/` | Site title | Yes | `/og` |
| `/games/<id>` | Game title and tagline | Yes | `/og/<id>` |
| `/terms` | "Terms of Use" | Yes | `/og` |
| `/privacy` | "Privacy Policy" | Yes | `/og` |
| `/lobby?room=CODE` | "Join room CODE on sonk.party" | No, rooms are temporary | `/og` |
| `/health` | "System health" | No | None |
| Anything else | "Page not found" (404, `app/not-found.tsx`) | No | None |

- **Page metadata** is rendered on the server. `pageMetadata()` builds the title,
  description, canonical URL, robots rule, Open Graph and Twitter tags together, because
  Next replaces a layout's `openGraph` and `twitter` objects instead of merging them.
- **Live tab titles** are set in the browser by `useDocumentTitle`, called from
  `platform/room-lobby.tsx`. The lobby shows the selected game and player count;
  `games/sonk-title.ts` maps each sonk phase to a title. Leaving a room restores the
  page's own title. Crawlers never see these.
- **Share images** are rendered to PNG at build time from the logos in `public/`.
- **`robots.txt`** allows everything: a crawler must be able to fetch a page to see its
  `noindex`.

To add a game, add its entry to `games/catalog.ts` (`id` must match the backend module ID)
and its logo to `public/`. The page, share image, sitemap URL and structured data follow.
Live phase titles need their own mapping beside the game's UI. The reasons behind these
choices are in [DECISIONS.md](DECISIONS.md) (2026-12-11).

## Planned: accounts and content reports

None of this exists yet. Account sessions will be separate from room reconnect tokens.

```mermaid
erDiagram
  users ||--o{ sessions : owns
  users ||--o{ prompt_packs : authors
  users ||--o{ prompt_reports : submits
  prompts ||--o{ prompt_reports : receives
```

## Planned: ad admission (M7)

Players currently join directly. An AdGate step would sit between validation and joining,
and would never interrupt a round. The server decides admission; a client's claim of
success is not trusted.

```mermaid
sequenceDiagram
  participant P as Player
  participant A as Platform API
  participant G as AdGate provider
  participant R as Room actor
  P->>A: Join with room code
  A->>A: Validate origin, code, limits and capacity
  A->>G: Check consent and admission policy
  G-->>P: Show ad if eligible
  P->>A: Admission completion
  A->>R: Join intent
  R-->>P: Session token + authorized view
```

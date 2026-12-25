# Soc Party  - aka sonk.party

## [Click to Play @ sonk.party](https://sonk.party)

Multiplayer party-game website where every player uses their own browser; there is
no host screen. **sonk**, sonk.party's original game, is playable end to end through two
head-to-head rounds and a shared-prompt final. Rooms support links/codes, reconnect,
owner controls and selected official prompt packs. The current game defines the
ad-free playtest MVP; deployment preparation is the current milestone. A second game,
**Forgery**, is a prototype. Accounts and ads are deferred.

## How it works

1. **Create a room.** A player enters a name; the server returns a six-character room
   code and a private session token.
2. **Join.** Others enter the code or open the shared link on their own devices. Each
   browser opens one WebSocket to the server.
3. **Set up.** The room owner picks prompt packs and starts the game once 3 to 8 players
   are connected.
4. **Play.** Players send *intents* (a draft, an answer, a vote). The server applies the
   rules, runs the timers, keeps score and sends each player their own view of the game.
   Two head-to-head rounds are followed by a final where everyone answers the same prompt.
5. **Finish.** The podium shows the winners and the owner can return everyone to the lobby.

A player who refreshes or drops has 60 seconds to reconnect. Rooms last at most two hours.
Full rules are in [docs/games/sonk.md](docs/games/sonk.md), and Forgery's in
[docs/games/forgery.md](docs/games/forgery.md).

## System architecture

```mermaid
flowchart LR
  Browser["Player's browser<br/>(one per player)"]
  subgraph Frontend
    Next["Next.js + React<br/>pages and game UI"]
  end
  subgraph Backend["Go backend (single process)"]
    API["HTTP API + WebSocket"]
    Registry["Room registry"]
    Room["Room actor<br/>one goroutine per room"]
    Game["sonk engine<br/>pure game rules"]
  end
  subgraph Postgres
    Platform[("party<br/>rooms, players")]
    Content[("sonk<br/>prompt packs")]
  end

  Browser -->|loads pages| Next
  Browser <-->|HTTP to create or join,<br/>WebSocket to play| API
  API --> Registry --> Room
  Room <--> Game
  Room -->|room records| Platform
  Room -->|loads prompts at game start| Content
```

| Layer | Technology | Responsibility | Code |
| --- | --- | --- | --- |
| Frontend | Next.js, React, TypeScript, Tailwind, GSAP | Renders the server's state and sends player intents | [frontend/src/](frontend/src/) |
| API | Go `net/http`, WebSocket | Origin checks, input validation, session authentication | [backend/internal/httpapi/](backend/internal/httpapi/) |
| Rooms | Go | Membership, owner controls, reconnects, timers, broadcasting | [backend/internal/platform/](backend/internal/platform/) |
| Game | Go, no I/O | Phases, scoring and what each player may see | [backend/internal/games/](backend/internal/games/) |
| Data | PostgreSQL, goose, sqlc | Prompt content and room records | [backend/queries/](backend/queries/) |

### A turn, end to end

```mermaid
sequenceDiagram
  participant P as Player
  participant S as WebSocket handler
  participant R as Room actor
  participant G as sonk engine
  participant O as Everyone in the room

  P->>S: submit_answer
  S->>S: Validate message
  S->>R: Command over the room's channel
  R->>G: State + event + time and randomness
  G-->>R: New state + next deadline
  R->>O: game_state, filtered per player
```

### Design choices

- **The server is the authority.** Clients never compute scores or decide phases, and
  they are never sent information they should not see, such as who wrote an answer
  during voting.
- **One goroutine owns each room.** All changes arrive through its channel, so room state
  needs no locks.
- **Game rules are pure.** Time and randomness are passed in, which makes games
  deterministic and easy to test. A game plugs in through the module interface, and the
  room runtime knows nothing about any particular game.
- **Live games are held in memory.** A backend restart or deploy ends active rooms, and
  only one backend process can run. PostgreSQL does not restore them.
- **One typed protocol.** Messages are defined in Go and mirrored in TypeScript; see
  [docs/PROTOCOL.md](docs/PROTOCOL.md).

In production the frontend runs on Vercel, the backend on Render and the database on Neon
(see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). Deeper design notes are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quickstart — Docker only

Install Docker Desktop (or Docker Engine + Compose **2.24.4+**). Clone your copy of this
repository, then from its root:

```sh
cp .env.example .env
docker compose up --build
```

Open http://localhost:3000. The home page lets you create/join a room and shows live players.
API/DB status and **Original** and **NSFW** pack diagnostics are at http://localhost:3000/health.
Backend: http://localhost:8080/healthz and http://localhost:8080/api/packs.
First build downloads pinned tools/dependencies and can take several minutes.
Postgres becomes healthy, one-shot migrate and seed succeed, then the backend and frontend start.
The seed is idempotent; a running backend shows reseeded packs within a minute. Source bind mounts + Air/Next dev provide hot reload.
Air polls Go sources every second so Windows bind-mount edits rebuild the backend.
After changing `backend/.air.toml`, run `docker compose restart backend` once;
restarts and rebuilds close active development rooms.
The Docker frontend uses Webpack with one-second file polling so Windows bind-mount
edits trigger Fast Refresh even when filesystem notifications are missing. Save a
frontend file and allow a moment for compilation; no restart is needed for normal
TSX/CSS edits. After changing Compose settings, apply them once with
`docker compose up -d --no-deps --force-recreate frontend`. Polling adds some CPU
overhead. Direct `pnpm dev` outside Docker retains the default Next.js bundler.

```sh
docker compose down               # preserve database
docker compose down -v            # delete ALL local stack volumes/data
docker compose up --build         # verify a fresh database again
```

`.env.example` credentials are disposable local examples. Never commit `.env`.
Postgres is reachable by services at `db:5432`; it has no published host port.
`API_INTERNAL_URL=http://backend:8080` is used by the Next server. Browsers cannot resolve
`backend` or `db`; browser API URLs use `http://localhost:8080` and WebSockets
use `ws://localhost:8080`. `ALLOWED_ORIGINS` lists exact browser origins.
`CLIENT_IP_HEADER` is only for hosting behind a proxy; see [DEPLOYMENT.md](docs/DEPLOYMENT.md#client-addresses).

## Commands

GNU/POSIX make is optional convenience; all targets run tools inside Docker. Run `make build`
first after a clean checkout if using checks before `up`.

| Command | Purpose |
| --- | --- |
| `make up`, `make down`, `make logs` | Start detached, stop, follow logs |
| `make test` | Go race tests and frontend unit tests |
| `make integration` | Apply migrations in development/CI Postgres and exercise queries/seed |
| `make lint`, `make typecheck` | Go vet/golangci/gofmt, ESLint/Prettier, TypeScript |
| `make fmt` | Format source |
| `make sqlc`, `make sqlc-check` | Regenerate committed store; reject drift/untracked output |
| `make migrate`, `make seed` | Apply migrations and idempotent starter data |
| `make psql` | Open database shell |
| `make reset-db` | Destroy development volumes and recreate stack |
| `make check` | Formatting/lint + typecheck + unit tests + sqlc drift |

Run the production frontend compile with `docker compose run --rm --no-deps frontend pnpm build`.
CI also runs integration tests, frontend build, and Docker smoke. See
[verification evidence](docs/VERIFICATION.md) for actual bootstrap results.
Every push (including to `master`) and pull request runs these checks. Both smoke modes
start disposable stacks on the GitHub runner; `prod` means production images, not a
deployment. No cloud infrastructure or deployment secrets are required.

## Prod-like local rehearsal

Set `POSTGRES_PASSWORD` in `.env` (change it on an existing DB via SQL or recreate the dev volume).
Stop the dev stack before reusing its ports. This configuration has no hot reload/source mounts;
it runs the Go binaries and Next standalone as non-root users:

```sh
docker compose down
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
```

This is a local rehearsal, not a public deployment.

**Releases:** feature PRs merge into `dev`, which does not deploy. One versioned PR from
`dev` to `master` releases them together and deploys through GitHub Actions (branching, manual redeploy and rollback are in the [deployment doc](docs/DEPLOYMENT.md)).

**Deployed test environment:** a free Vercel + Render + Neon setup with sonk.party on
Cloudflare DNS serves demos and feedback sessions; see the
[deployment doc](docs/DEPLOYMENT.md) for details and limits (sleeping backend, no
backups). The production plan targets one AWS Lightsail Linux host running Caddy, the
production frontend/backend and PostgreSQL through Docker Compose, with GitHub Actions
releases. It is deferred until after the feedback phase; its configuration, automation
and provisioning remain pending. No IaC exists.

## Contributing

Start with [AGENTS.md](AGENTS.md): it covers the repository layout, workflow, rules
and which doc to read for what. Current tasks are in the [plan](docs/PLAN.md).

## Databases and lobby API

`DATABASE_URL` identifies the platform database (default `party`). Startup migration
creates `zinger` on the same PostgreSQL instance and migrates it separately.
This legacy database name (kept when the game was renamed, see DECISIONS) stores sonk content; the game ID is `sonk`.
The migration role needs CREATEDB to provision it. Existing platform content is
preserved for data retention; new content and `/api/packs` use the game database.
`make seed` idempotently loads **Original** with all 50 original comedy prompts.
It also loads **NSFW** with 50 questions. Each pack is saved transactionally.

With an allowed `Origin` header, POST `/api/rooms` with `{ "name": "Alex" }`,
POST `/api/rooms/{code}/join` with a name, or POST `/api/rooms/{code}/reconnect`
with `{ "token": "…" }`. Replies contain a private token and public lobby projection.
Connect `/api/rooms/{code}/ws`, send a `session_auth` envelope with that token as
its first payload, then receive `lobby_state` projections. Tokens never enter URLs.
Go protocol is authoritative; TypeScript mirrors it. Owner intents include room
settings, pack/game selection, starting and returning after game over. Players submit
drafts, answers and votes over the same socket.

Guest tokens rotate on reconnect. Grace: 60 seconds; hard room lifetime: two hours.
Owner transfers on departure; rooms need three connected players and at least one
selected available pack to be eligible. Lobby projections include the registered
game/pack catalog and shared selected pack slugs. Pack choices are loaded from
published game content; the lobby grids scroll and retain a Coming Soon tile.
All live rooms close on backend restart. Database records are audit records, not
restart recovery. Run exactly one backend process. Live game state is actor-owned and
intentionally not persisted; there is no public answer/vote/history CRUD API.

## Try the lobby

Open http://localhost:3000, enter a name and choose **Create a room**. Join from two
other browsers/tabs with different names using the code or shared link. All players
appear live. The owner picks **sonk** or **Forgery**, selects packs and starts once three
players are connected. **Coming soon** is a disabled placeholder. Anyone can leave. Refreshing within the reconnect grace restores identity.
The page shows readiness at three connected players; a game includes all three rounds.

For phones on your LAN, set `API_PUBLIC_URL=http://YOUR_LAN_IP:8080` and
`ALLOWED_ORIGINS=http://YOUR_LAN_IP:3000`, then rerun `make up`. Open
`http://YOUR_LAN_IP:3000` on each phone. Match these URLs to your configured ports;
use HTTPS/WSS for any shared deployment. `API_INTERNAL_URL` remains Docker-only.
Room credentials live in sessionStorage per tab. Joining a fresh tab creates a new
player; duplicating a tab may copy its credential and replace the original socket.

## Licence

All rights reserved; see [LICENSE](LICENSE). The code is public to read, not to reuse.
Third-party notices are in [docs/licenses/](docs/licenses/).

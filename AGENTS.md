# Agent and contributor guide

Conventions for anyone changing this repository, human or AI agent. For setup and a tour
of how the system works, start with [README.md](README.md).

## The project

Browser multiplayer party games. Each player uses their own device, joins a room by code
or link, and there is no host screen. The first game is **sonk**, sonk.party's original
game (written in lowercase, like the brand; it was called Zinger until #71). **Forgery** is a
prototype of a second game. All game content must be original.

The product is branded **sonk.party** in the frontend; the repository, backend and Go
module are named `soc-party`. See [frontend/AGENTS.md](frontend/AGENTS.md) for naming and
browser-storage rules.

## Current status and scope

| Area | Status |
| --- | --- |
| M0 bootstrap, M1 rooms and lobby, M2 sonk gameplay | Done and verified (M2 includes M3's content retrieval) |
| M4 ad-free playtest deployment preparation | **Current milestone** (authorized 2026-11-14) |
| Anonymous hourly usage and game totals (#35), private dashboard (#29) | Authorized 2026-12-14; totals recorded. No third-party analytics or tracking of people |
| Forgery, second game (#94) | Prototype built 2026-12-25; playtest and owner decisions pending (M8) |
| Accounts, ads, community content, other games | Deferred; do not start |
| Hosting | Free Vercel + Render + Neon test environment, DNS on Cloudflare |
| AWS Lightsail production host | Deferred until after demo/feedback sessions; size and budget undecided |

- Follow the ordered M4 tasks in [docs/PLAN.md](docs/PLAN.md). The current game is the
  whole MVP scope.
- Prepare and verify deployment artifacts locally before provisioning or publishing
  anything. Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Repository map

| Path | Contents |
| --- | --- |
| `backend/cmd/` | Entry points: `server`, `migrate`, `seed` |
| `backend/internal/httpapi/` | HTTP routes and WebSocket handling |
| `backend/internal/platform/` | Rooms, sessions and presence (game-independent services) |
| `backend/internal/games/` | Game module interface; `sonk/` and `forgery/` hold the rules engines |
| `backend/internal/protocol/` | Wire message types (authoritative) |
| `backend/internal/{store,gamestore}/` | Generated sqlc code; never edit by hand |
| `backend/{migrations,game_migrations}/` | Goose schema for the platform and game databases |
| `backend/queries/{platform,game}/` | All SQL queries |
| `backend/data/` | Seed prompt packs |
| `frontend/src/app/` | Next.js routes and layout |
| `frontend/src/platform/` | Room entry and lobby UI |
| `frontend/src/games/` | Game UI, animation and audio mapping |
| `frontend/src/components/`, `frontend/src/lib/` | Shared UI; utilities and protocol mirror |
| `docs/` | Plan, architecture, decisions, protocol, deployment, verification, game rules |

## Which doc to read

| When you need | Read |
| --- | --- |
| Your next task | [docs/PLAN.md](docs/PLAN.md) |
| Go or TypeScript conventions | [backend/AGENTS.md](backend/AGENTS.md), [frontend/AGENTS.md](frontend/AGENTS.md) |
| System boundaries | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| WebSocket messages | [docs/PROTOCOL.md](docs/PROTOCOL.md) |
| Page metadata, search and share previews | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#page-metadata-and-search) |
| Game rules | [docs/games/sonk.md](docs/games/sonk.md), [docs/games/forgery.md](docs/games/forgery.md) |
| Why something is the way it is, or why a dependency exists | [docs/DECISIONS.md](docs/DECISIONS.md) |
| Deploying and rolling back | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Online safety, children's privacy, prompt suitability | [docs/SAFETY.md](docs/SAFETY.md) |
| Where media and dependencies come from, and their licences | [docs/licenses/ASSETS.md](docs/licenses/ASSETS.md) |
| Acceptance evidence | [docs/VERIFICATION.md](docs/VERIFICATION.md) |

## Commands

Everything runs in Docker. Copy `.env.example` to `.env` if it is absent.

| Command | Purpose |
| --- | --- |
| `make up` / `make down` | Start or stop the stack |
| `make fmt` | Format source |
| `make check` | Format/lint, type check, race and unit tests, sqlc drift |
| `make integration` | Migrations and queries against real Postgres |
| `make sqlc` | Regenerate the store after changing SQL |
| `make reset-db` | **Destroys** local dev data |

The full list is in the [Makefile](Makefile).

## Workflow

1. **Pick a task.** Unless told otherwise, take the first unchecked task in the current
   milestone. Stop if none remain in the authorized scope. Never skip milestones.
2. **Branch** from `dev` as `type/short-description` (`feat/`, `fix/`, `docs/`,
   `chore/`, `refactor/`).
3. **Change one thing.** One focused task per diff; no unrelated refactoring.
4. **Test.** Add meaningful tests with behavior changes, and a regression test with every
   fix. Never weaken or delete a test to make it pass.
5. **Verify.** Run `make check`, plus `make integration` for schema or store changes.
   Report any check you could not run.
6. **Update docs.** Tick verified tasks, log discoveries in the plan's Backlog, and record
   non-trivial decisions and new dependencies in Decisions.
7. **Commit** using [Conventional Commits](https://www.conventionalcommits.org/):
   `type(scope): summary`, for example `feat(frontend): ...` or `fix(seed): ...`.
8. **Open a PR into `dev`** (`gh pr create --base dev`), wait for CI to pass, then
   squash-merge. This does not deploy.
9. **Release only when the owner asks.** Batch the work on `dev` into one versioned
   `dev` -> `master` PR and merge it with a merge commit. Steps:
   [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#releasing-a-version).

**Merging to `master` deploys to production.** Only release PRs from `dev` target
`master`. Never push to `master` directly, never delete `dev`, and keep
migrations backward compatible with the backend that is still running.

## Rules that must not break

**Authority and privacy**

- The server owns state, scores, timers and phases. Clients send intents and render what
  they are sent.
- Each player receives only what they are authorized to see. Never send secrets to a
  client and rely on the UI to hide them.

**Architecture**

- Keep platform services separate from game modules.
- One goroutine per room owns that room's state, reached through a channel. Only the room
  registry is shared.
- Game modules implement the Go module interface and register by ID. They are
  deterministic (state + event -> state + effects), take the clock and RNG as inputs, and
  do no I/O.

**Data and protocol**

- Goose migrations define the schema. SQL lives only in
  `backend/queries/{platform,game}/*.sql` and runs through committed sqlc output.
- `backend/internal/protocol` is the protocol authority; mirror every message type in
  `frontend/src/lib/protocol.ts`. Envelopes are `{type, id?, payload}`, with snake_case
  types and camelCase payload fields.

**Security**

- Validate input and enforce size limits. WebSockets require origin checks. Room codes
  come from a CSPRNG.
- Never inject user content with `dangerouslySetInnerHTML`.

**Hygiene**

- No secrets, generated junk, unrelated changes or unlogged TODOs in a commit.
- Do not add dependencies without recording why.

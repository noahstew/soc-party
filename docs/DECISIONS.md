# Decisions

ADR-lite: date, decision, reason, alternatives. All dates use the project timezone (America/Vancouver).

## 2026-11-07 — Portable production Compose resets
GitHub's Compose 2.38.2 loses the volumes reset inherited through x-prod; the retained
source mount hides /app/migrate in the production image. Compose 5.3.1 locally does
not reproduce this. Put !reset directly on migrate/seed/backend services, matching
frontend, and regression-check merged production targets/mounts before CI builds.
Keep both smoke modes on pushes and PRs; disable matrix fail-fast so one failure does
not cancel the other. Both stacks are runner-local and require no cloud deployment.
Alternative: skipping smoke until deployment would hide broken container packaging;
requiring everyone to upgrade Compose would leave the override fragile.
Related upstream issue: https://github.com/docker/compose/issues/11706

## 2026-11-07 — Focused agent context
Keep shared invariants and verification requirements once in root AGENTS.md; directory
files contain stack-specific guidance. Read supporting docs and large/generated files
only when relevant, while checking the active plan and applicable instructions each task.
This reduces repeated context without dropping security, tests or milestone constraints.
M1 in the plan identifies the next milestone; it does not override Phase 0 authorization.
Alternative: aggressive abbreviation or deleting safeguards saves text but risks ambiguity.
The three instruction files shrink from 5,778 to 4,278 bytes (26%); this is a context-size
proxy, not a measured token or latency reduction. No runtime/dependency/model changes.
Reference: https://learn.chatgpt.com/docs/agent-configuration/agents-md

## 2026-11-07 — Neobrutalism UI foundation
At the user's request, adopt neobrutalism.dev's Tailwind v4 blue theme and copy its
Button, Card, Badge, and Alert registry sources into frontend/src/components/ui.
Apply them to the existing foundation page and retain its health/pack failure states.
Keep this a frontend foundation task; no room or gameplay features are introduced.
Configure components.json for future selective shadcn imports rather than installing
the entire catalog. Preserve upstream MIT attribution in docs/licenses.

Add exact runtime dependencies @base-ui/react (accessible Button/Badge primitives),
class-variance-authority (variants), clsx (conditional class names), and tailwind-merge
(Tailwind class overrides). Retain the system font; omit unused animation/icon
dependencies from the full style preset. Alternative: a custom imitation would lose
compatibility with the requested upstream components. Source and extension instructions
live in frontend/src/components/README.md.

## 2026-11-07 — Scope and working title
Phase 0 is a walking skeleton only. “Wit Parade” is an original placeholder title, not a
trademark clearance. Empty platform/protocol packages document later work. Alternative:
one-shot implementation rejected by scope. No accounts, WebSockets, ads, AWS code, or game rules.

## 2026-11-07 — Stack and dependencies
Use Go latest stable (verify against go.dev at bootstrap), net/http, slog, PostgreSQL 17,
pgx/v5, goose SQL migrations, sqlc; Next.js App Router, React, strict TypeScript, Tailwind,
pnpm; Vitest, React Testing Library and jsdom. Keep exact JS versions and lockfile.
Air is a dev-only hot reloader; golangci-lint is a pinned tool. Goose is also a Go dependency
for real migration integration tests. No ORM, web framework, websocket library, or Playwright
until needed. Alternatives: ORM and additional web frameworks add no Phase 0 value.

## 2026-11-07 — Generated SQL is committed
Goose SQL is the schema authority. sqlc reads migrations/ and queries/, emits pgx/v5 code
into internal/store. Commit output so reviewers see query/API changes and builds need no
code generator. Pinned sqlc runs in Docker. `make sqlc-check` regenerates, checks tracked
changes with git diff --exit-code, and rejects untracked generated files; CI repeats it.
Alternative: generating only at build time obscures drift and increases build dependencies.

## 2026-11-07 — Docker lifecycle and seed
One-shot migrate precedes one-shot seed, then backend and frontend. Automatic seeding makes
the initial page useful with Docker alone. Seed is transactional and idempotent using stable
pack slug and prompt position, including repeated runs; unrelated prompts remain intact.
Default credentials are local development examples only. No host database port is published.
Prod-like override clears source mounts/dev commands, uses non-root standalone images,
and requires an explicit database password. It is a local rehearsal, not AWS deployment.

## 2026-11-07 — Networking and page
Next server fetches backend using API_INTERNAL_URL=http://backend:8080; browser-visible
API/WS examples use localhost:8080 (WS planned). Server rendering avoids CORS and exposes
no internal hostname to browser fetch. Render health and pack failures visibly; never fail
the build because the DB is unavailable. No remote fonts/assets or speculative UI.

## 2026-11-07 — Module boundary
Only an interface and registration stub exist. State/events/effects are opaque Go values
until M2; transition inputs include supplied time and RNG. Project separately per player.
No global live registry, actor implementation, room allocation, protocol types, or rules yet.

## 2026-11-07 — Repository and completion
The provided directory was empty and not a Git repository; initialize locally and create
six focused commits as requested. M0 stays pending until real acceptance results permit
a done status; never mark unverifiable Docker checks passed. No remote repository is assumed.

## 2026-11-07 — Exact verified versions
Pin Go 1.27.3, sqlc 1.31.1, goose 3.29.0, pgx 5.12.0, Air 1.67.4,
golangci-lint 2.15.0, Node 24.22.1 and pnpm 10.34.9. Frontend resolves Next
16.4.5/React 19.3.1; exact transitive JS dependencies are in pnpm-lock.yaml.
TypeScript 6.0.3 and ESLint 9.39.5 match Next plugin peer ranges; the current
TypeScript 7/ESLint 10 releases do not. ESLint 9 is upstream-deprecated; track
plugin support and upgrade before extending frontend tooling. Goose runs via a
small application command using its library, avoiding an unused multi-driver CLI.
Sources checked: https://go.dev/dl/, https://nextjs.org/blog/, official package
registries and upstream GitHub release APIs.

## 2026-11-07 — Verification boundaries
Integration tests intentionally use the development/CI database, apply goose migrations
without dropping data, seed twice, and roll back test-only queries. They must receive a
disposable DATABASE_URL. Docker smoke runs a dev/prod matrix in CI and checks configured
non-root runtime users for prod. CI itself can only be exercised on GitHub after pushing;
validate the workflow locally with actionlint and execute its underlying checks here.

## 2026-11-07 — Noninteractive container dependency installation
Set frontend CI=true so pnpm never waits for a TTY. Explicitly keep pnpm's store at
/pnpm/store in the image and runtime: CI otherwise changes its default to a directory
under the source mount and forces a dependency reinstall. Ignore any local package store
in Git, Docker context and formatting. Named node_modules and .next volumes keep Linux
dependencies/build output separate from host tools.

## 2026-11-07 — Local module identity and environment repair
Use example.com/soc-party/backend until an actual repository/module hostname is chosen.
PostgreSQL 17.7 is a pinned development baseline, not a claim to be the newest major.
During verification Docker storage filled and PostgreSQL could not write; with explicit
approval, pruned build cache unused for over 30 days (9.372 GB reclaimed), then recreated
only this project's disposable volumes. Subsequent migration/integration checks passed.
No images or database volumes from other projects were removed.

## 2026-11-07 — Authorized MVP persistence and lobby
User explicitly advances Phase 0 to M1 and requests four commits: schema, OG seed,
generated SQL/API/WebSocket, frontend. Game records are designed now; M2 rules and
M3 playable pack selection remain unchecked until implemented and verified.
Use a second database `zinger` in the same instance as requested. Platform rooms
and guest membership stay in `party`; content and game history live in `zinger`.
Separate databases cannot have cross-database foreign keys or atomic transactions:
Go validates platform IDs when future games start. Per-game schemas in one database
would be simpler for joins/transactions, but separate databases preserve the requested
isolation. A fixed CREATE DATABASE in migration bootstrap needs CREATEDB on first run;
goose owns all tables and each database has its own migration history.
Preserve M0 packs in the platform database for rollback/data retention; the API and
seed switch to the game database. The legacy tables are unused after that switch.
Sessions, participants, rounds, prompt snapshots, two answer slots and votes cover
MVP persistence. Composite keys prevent cross-game/cross-matchup writes; voter
eligibility and phase/scoring rules will be enforced by M2, not exposed as CRUD.
Live rooms use one actor per room. DB membership is a durable audit, not restart
recovery; restart closes old rooms and invalidates their tokens. No accounts yet.

## 2026-11-07 — Guest lobby policy and WebSocket dependency
Add exact github.com/coder/websocket v1.8.15 for maintained RFC6455 framing, context
cancellation and read limits; net/http remains the HTTP server. Source/release checked:
https://github.com/coder/websocket/releases/tag/v1.8.15 .
Allow exact configured HTTP(S) origins for both admission and sockets. Authenticate
within five seconds using the first session_auth message, never a URL token. Bound
messages to 4 KiB, reads to 45 seconds, writes to five seconds, actor queues to 32,
rooms to 256, players to eight and total memberships per room to 128. Slow readers
receive only the latest bounded projection. Clients send ping every 20 seconds.
Guest tokens contain 256 CSPRNG bits; only SHA-256 hashes enter PostgreSQL. Each
browser tab stores its credential in sessionStorage, reconnect rotates it atomically
and revokes the old token; kicks/leave revoke membership. A second socket replaces
the previous socket for the same credential. Disconnect grace is 60 seconds, owner
transfers to the earliest remaining member, idle expiry 30 minutes, hard expiry two
hours. No identity recovery after grace/restart/expiry. All state writes precede
publication; failures preserve actor state. Three connected players make a room
eligible, but starting gameplay remains M2. One process only; no multi-replica claims.

## 2026-11-07 — Zinger game identity
Rename the game to Zinger and its public/persisted game ID to `zinger`. A new goose
migration updates existing rooms and their default/check constraint; historical
migrations remain unchanged. The database name is not exposed as the game name in
the UI/protocol. (The physical database rename is recorded in the next entry.)

## 2026-12-07 — Rename game database to zinger
The physical game database is now `zinger`. `database.Migrate` renames an existing
`wit_parade` database to `zinger` when `zinger` does not yet exist, preserving content
and history; otherwise it creates `zinger`. The rename needs no other open connections
to `wit_parade`, so stop the backend before first migrating an existing install.

## 2026-11-08 — Fixed dark coral theme
Customize the existing neobrutalism components with charcoal backgrounds, coral primary
accents, warm-white text, muted lavender copy, chunky outlines and solid offset shadows.
Root CSS tokens and constant dark viewport metadata define one palette: no theme toggle,
light-mode media palette or browser-storage theme state. Keep local font fallbacks and
CSS-only dots/sticker styling; no dependencies, remote fonts or generated art needed.
Semantic tokens cover input, error and focus states. Reduced motion suppresses button
translation/transition. Components retain upstream attribution and existing behavior.

## 2026-11-08 — Global feedback notifications

Use one root ToastProvider and the custom `useToast` hook with `notify(message, event)`
for all action feedback. The latest notification replaces old feedback rather than
accumulating stale errors. All four events auto-dismiss after three seconds, with
hover/focus pausing. Bottom-right toasts slide in over 300ms and fade over 250ms;
reduced motion disables animation. Error/warning announcements are assertive and
info/success polite, without moving focus. Complement the coral theme with distinct
blue/yellow/pink/mint event accents and the existing outlined surfaces/offset shadow.
No dependencies added. Health diagnostics remain persistent page content. Frontend
agent guidance makes this hook the default for future feature work.

## 2026-11-08 — Lobby URLs and invitation admission

Use `/lobby?room=CODE` for active rooms and invitations, accepting legacy home
links too. A shared code skips the manual code step. Remember only the accepted
player name in localStorage so invitations in a new tab can join automatically;
first-time/storage-disabled visitors provide a name and Continue joins directly.
Credentials remain tab-local in sessionStorage. Reconnect a matching credential
instead of creating duplicate membership; a different invitation takes priority.
Share failures allow manual admission. Native history replacement updates the
canonical URL without remounting the controller or starting a second socket;
`/` and `/lobby` both serve that controller for direct visits and reloads.

## 2026-11-09 — Responsive lobby presentation

Keep admission/socket/recovery in `room-lobby.tsx` and render the active room in
`lobby-view.tsx`. Share the admission badge rather than duplicating branding.
At 768px, switch from Lobby/Room/Game tabs to persistent players beside Room/Game
settings. Subscribe to the matching media query so tab semantics and keyboard
navigation reflect the visible layout, retaining the current settings on resize.
Display the current server owner with a crown; ownership can transfer after leave.
Only the connected owner can change room settings or remove another player.
Use the authoritative connected count rather than total membership for presence.

The current protocol exposes one fixed `packSlug` and no pack-setting intent.
Show OG as included and other pack tiles disabled with explicit availability copy.
Do not invent local pack selections that would disagree across players or advance
M3 persistence/settings behavior as part of this presentation change. No new
dependencies, game rules, accounts or hosting changes are needed.

## 2026-11-09 — Lobby simplification and join notifications

Use the existing Base UI Select primitives for room size instead of adding a
second component dependency. Keep room code/invitation copying only in the player
panel. Each settings tab has one Coming Soon tile; the footer keeps right-aligned
actions only. Keep offline/reconnect information when actionable, while removing
routine Live/Connected labels and redundant player/promotional copy.

Derive arrival info toasts on each client from new player IDs in authoritative
lobby snapshots, seeding the comparison from HTTP admission. Preserve that
baseline across socket retries so initial rosters and reconnect/status updates
are not announced as joins. Aggregate simultaneous arrivals into one toast to
match the shared single-notification behavior; the joining client receives an
info admission toast. No protocol or backend changes are needed.

## 2026-11-09 — Soft-white, coral and pastel-blue theme

Replace the fixed dark theme with a fixed light palette at the user's request.
Use warm off-white for the page, soft-white cards, coral primary actions and
pastel-blue secondary actions/dropdown highlights. Retain charcoal outlines and
offset shadows. Match viewport metadata and native controls to the light palette,
independent of OS preference. Separate coral fill from darker coral text ink and
pastel toast fills from darker event ink so labels remain readable on light
surfaces. No dependencies or behavior changes are required.

## 2026-11-09 — Owner pack selection and readiness

The user now authorizes toggling the available OG pack. Keep `packSlug` as the
existing pack identity and add a `packSelected` boolean, true for new/existing
rooms by migration default. The owner sends `select_pack` with an OG slug and an
explicit boolean; reject unavailable packs, absent/null selection and guest writes.
Persist through goose/sqlc before publishing room projections, preserving the
actor's rollback behavior. Reconnect and owner transfer retain selection.

Green circle checks mark selected game/pack tiles for everyone. Clients wait for
authoritative updates rather than locally toggling. The server's `canStart` now
requires the lobby phase, Zinger, at least three connected players and selected OG.
No actual start intent exists yet; M2 gameplay and M3 DB prompt sampling remain
out of scope. The existing single pack needs no speculative multiple-pack model.

## 2026-11-09 — Catalog-driven scrolling lobby choices

Inject a registered game catalog source into the room registry. The current server
registration loads Zinger's published official packs using existing game sqlc
queries, so Extended and future published packs appear without frontend edits.
Catalog I/O runs outside room actors with a deadline; validated immutable snapshots
are applied by the actor at creation, subscribe/reconnect and selection. Reject
invalid/duplicate IDs or titles and unavailable/cross-game selections.

Replace the OG-only flag with persisted `selected_pack_slugs`, backfilling the
previous checked/unchecked state and preserving audit records. Relax the database's
Zinger-only ID check to valid registered-ID syntax; application catalog validation
still decides which games are available. New rooms choose the first registered
game/pack; switching games clears selections while choosing the same game preserves
them. Empty/unavailable selection is ineligible. Clone selection slices before
actor operations so failed persistence cannot mutate existing state.

Mirror catalog arrays and selected slugs in the protocol. Pack intents also carry
the game ID to reject delayed clicks after a game switch. Frontend choice grids
have no fixed item count, use bounded vertical scrolling and wrapping labels,
and keep one disabled Coming Soon button as the final tile inside each grid,
matching the size/style of its peers as requested in the layout feedback. No new dependencies, game
rules or prompt sampling are added. The down migration restores the former
single-pack schema using the first selected pack, so multi-pack choices are only
fully represented by the new schema.

## 2026-11-10 — Authorized three-round Zinger specification

The external M2 prompt now authorizes gameplay and selected-pack DB retrieval,
previously planned for M3. Preserve the existing zinger ID/package and write the
specification at docs/games/zinger.md (now docs/games/sonk.md) rather than introducing a second game identity.
Keep the existing games.Module transition/project contract with supplied time/RNG;
resolve content through a room-side provider using existing sqlc queries. No live
game/result persistence. Keep room audit persistence and its failure semantics.

User clarification: disconnect keeps drafts editable until answering ends, replacing
the external prompt's immediate promotion/locking rule. Final voting remains open
for revisions, then closes after five seconds without valid vote activity once all
connected voters are finished; the absolute deadline caps it. No-eligible voters
finish automatically with zero picks. Only accepted final vote submission/revision
counts as activity, avoiding heartbeat-driven extension. Shared ranks use competition
ranking (1, 1, 3). Preserve the existing 60-second identity recovery grace.

OG has 29 seed prompts, enough for 2*8+1 draws. Keep exact content from the user's
seed; no content/dependency additions are needed for the specification task.

## 2026-11-10 — Seed test prerequisite

The user’s committed fixture merge removed official_pack.json and expanded OG to 29,
but three seed tests still expected the removed file/five prompts. Point fixture
coverage at the surviving OG and strengthen duplicate checks with normalized text;
assert the committed count and sufficient prompts for eight-player games. No seed
content is changed. Verify this prerequisite separately before the M2 spec commit.

## 2026-11-10 — Zinger runtime integration

Keep game state live inside the existing room actor and register Zinger through the
generic games.Module registry. The room loads approved prompts from every selected
pack through sqlc before entering the actor, then revalidates owner/lobby eligibility
when applying the result. Engine state/results are not written to the prepared history
schema. This preserves the requested M2 persistence boundary and keeps I/O outside
pure transitions.

Interpret exactly one engine deadline timer per room, separate from the existing
platform cleanup ticker. Presence, answer and vote intents become deterministic engine
events; each socket receives a module-produced player projection. Draft updates have
a 100ms server limit while the client debounces at 250ms. The final all-done idle timer
is emitted by the engine and resets only on accepted final-vote submissions.

Persist the active runtime phase using the schema's existing `playing` room status.
The first implementation used the internal label `game`, which violated the database
check constraint after an otherwise successful engine start and surfaced as the generic
availability error. Keep runtime phase detail inside the module state rather than adding
another platform status or migration.

Use the existing single socket and authoritative snapshots in the frontend. Local
state is limited to typing and unsubmitted final choices. Countdown captures server
clock offset when mounted and advances locally; it never transitions game phases.


## 2026-11-12 — Voting selection and stacked final ballots

Head-to-head selection uses `update_vote` for a private server-owned draft and
`cast_vote` for explicit submission. Submission locks the vote; the phase deadline
promotes the latest unsubmitted selection, so client timers do not decide votes.
The per-player projection restores selection and lock status after reconnect.

The requested final voting clarification replaces unique favorites with exactly
three votes that may stack on one answer or split across answers. Repeated IDs in
`submit_final_votes` represent individual votes and score individually. Self votes
remain excluded, and zero eligible answers still finish automatically. Final
submission locks the ballot; the existing five-second all-finished reveal delay
remains. This supersedes the earlier revision/unique-pick rules.

## 2026-11-13 - Shared player avatars

Store the bounded avatar ID on platform room membership (`room_players.avatar_id`),
rather than Zinger game state, so future views and games can reuse it. The current
eight assets live at `/zinger/players/1.png` through `8.png`; clients map IDs to these
bundled paths. Create/join assigns a random ID; duplicate choices are allowed.
Authenticated members may select only their own avatar while in the lobby. The room
actor persists changes before broadcasting snapshots, preserving the choice across
reconnects and rejecting invalid IDs or failed saves. Existing audit rows default
to ID 1; the existing process-reset policy remains unchanged.

## 2026-11-13 - Zinger voting scenes

Reserve the four-second head-to-head presentation on the server using optional
`Config.VotingIntro` (default four seconds, zero allowed for short simulations).
Expose `votingOpensAtMs` and reject early vote intents instead of consuming players'
20-second voting window with client animation. Snapshots retain the same opening
time; client scenes do not replay cues on private vote updates. Final voting keeps
its existing multi-answer ballot; both reveal types share staged results. Keep
avatar ownership in platform membership and use the roster at game entry for
attribution even if an author later leaves.

## 2026-11-14 � Consolidate Zinger packs

Original (slug original) replaces OG and Extended with all 32 seed questions.
Forward migrations preserve question IDs, move historical session references and
map saved Zinger selections to Original (including deduplication and empty selections).
The consolidation cannot reconstruct prior ownership; rollback requires a backup.
Catalog rendering stays data-driven and supports future packs.

## 2026-11-14 - Ad-free playtest release order

The user selected the current game as MVP and authorized deployment preparation.
Insert an ad-free playtest milestone before accounts, community prompts, ads and
another game; renumber future milestones rather than bypassing their dependencies.
Prepare a single Docker-host topology with a TLS proxy and one backend process.
This fits actor-owned live state and avoids introducing room routing or recovery
before demand is measured. Backend restarts end games; maintenance is scheduled
outside playtests. Backups protect both durable databases, not live room state.
The existing prod-like Compose override publishes development application ports
and lacks TLS; it remains a rehearsal, not the public deployment artifact.
Hosting cost/provider and DNS access remain unresolved until provisioning.

## 2026-11-14 - Lightsail hosting and GitHub Actions releases

The user selected AWS Lightsail after comparing DigitalOcean and Render. Use one
Linux Docker Compose host with Caddy, Next, one Go backend and PostgreSQL for both
databases. This preserves the existing actor ownership boundary and keeps beta
cost/setup below a separate EC2/RDS or managed container stack. The operator retains
responsibility for patching, monitoring and database backup/restore.

This supersedes the earlier unresolved provider decision. Start with local sizing
against a candidate 2 GB bundle; final size, region, total budget and DNS access
remain unconfirmed. USD prices may be shown as indicative CAD conversions; CAD
billing is not a requirement. Stopping Lightsail does not reduce instance charges.

Include GitHub Actions image publication to GHCR and manual, serialized beta
releases in M4 task 4, after deployment configuration and admission hardening.
Build on runners and deploy immutable images through restricted SSH. OIDC applies
if AWS APIs are used. Retain maintenance/room-loss and migration-compatible rollback
policies. Broader IaC and EC2/RDS/ECS adoption remain M9 candidates; selecting a
provider does not complete launch gates or authorize immediate provisioning.

## 2026-11-14 - Namecheap domain registration plan

The user plans to buy the domain through Namecheap. Keep registration and BasicDNS
there, pointing the planned sonk.party apex to the attached Lightsail static IP.
Caddy provides HTTPS and an optional www-to-apex redirect; no paid SSL, Namecheap
hosting or Route 53 is needed. Standard certificate challenges avoid storing
Namecheap DNS API credentials in release automation. Domain availability, purchase,
renewal cost and DNS access still need verification; no external changes were made.

## 2026-12-07 - Server wake-up toast

Free hosts such as Render sleep idle backends for 30-60 s, which looks like a broken
site. A root-layout client component probes `${API_PUBLIC_URL}/healthz` once per page
load with `mode: "no-cors"` (any HTTP reply counts as awake, so no CORS or backend
change). Replies within 1.5 s are silent; slower ones show a persistent info toast,
retried every 2 s, then a success toast; after 2 minutes an error toast. `notify`
gained an optional `{ persistent }` flag rather than a second toast system, keeping
the single global provider. The layout became `force-dynamic` so the public API URL
is read at request time. Alternative: probing from the Next server would not wake the
backend from the user's perspective or report its state to the browser.

## 2026-12-07 - Free test deployment now, Lightsail deferred

Host demos and feedback sessions on free plans first: Vercel Hobby (suits Next.js),
a Render free Docker web service (runs the Go image with WebSockets) and Neon free
Postgres (permits the second database and CREATE DATABASE). The domain sonk.party is
registered and served through Cloudflare DNS (DNS-only records), replacing the planned
Namecheap path. Reason: no hosting spend while feedback decides whether the game is
worth operating.

Accepted trade-offs: Render sleeps after about 15 minutes idle (30 to 60 s wake-up) and
any restart or deploy ends live rooms; Neon scales to zero; no backups beyond Neon's
free history; migrations are manual because the free Render plan has no pre-deploy
step; browser and API use separate origins (CORS and exact-origin WebSocket checks via
ALLOWED_ORIGINS) unlike the planned single-origin Caddy topology.

AWS Lightsail stays the intended production target and its plan is retained in
docs/DEPLOYMENT.md, to be revisited after feedback. Alternative: provisioning
Lightsail immediately would add cost and operational work before demand is known.

## 2026-12-07 - Deploy only from master via GitHub Actions

Platform auto-deploys ignored CI and could not order migrations before the backend.
`deploy.yml` is now the only production path: it runs on `workflow_run` of CI succeeding
for a push to `master` (rather than duplicating CI jobs with `needs`, so `ci.yml` is
unchanged and the exact tested SHA is deployed) plus `workflow_dispatch`. Order is
migrate, Render (deploy hook pinned to the SHA), Vercel (prebuilt CLI deploy), smoke.
Render Auto-Deploy is turned off and `frontend/vercel.json` disables Git deployments,
which also removes branch previews (the API accepts only the production origin).
Known limit: without an optional `RENDER_API_KEY` the workflow cannot see when Render
swaps instances, so it waits a fixed time then polls `/healthz`. Migrations cannot roll
back, so they must stay backward compatible. The default branch stays `master`; branch
protection (PR, required `backend`/`frontend`/`docker-smoke`, up to date, no force
push, no admin bypass) accompany this.

## 2026-12-08 - Zinger animation stack

Dependencies, exact-pinned (approved in the request): `gsap` 3.15.1 and `@gsap/react` 2.1.2
for timelines and `useGSAP`, whose context kills tweens and timelines on unmount, which a
hand-rolled CSS approach could not do for sequenced, reconnect-aware scenes; and
`canvas-confetti` 1.9.4 with `@types/canvas-confetti` 1.9.0 (dev) for square confetti on
a scene-owned canvas that `reset()` clears on leaving. GSAP's standard licence permits this
free use; revisit if the project is ever sold as a commercial product.

Design choices:
- Hard shadows cannot animate `box-shadow` under the transform/opacity-only rule, so each
  item is a `Slab`: a solid plate behind a child, moved with `transform` to grow on lift and
  collapse on landing. Buttons keep their own shadow, and their plate hides after landing.
  GSAP only ever moves wrappers, never `Button` (it has `transition-all`).
- Scenes derive their position from `deadline - serverNow` and the known phase length
  (`motion.ts` mirrors zinger.Config), so a mount mid-phase marks earlier cues done without
  motion or sound. The podium has no deadline; it is placed from the server's `endedAtMs`
  (added 2026-12-14, #37), falling back to a module-level memory that resumes it across
  remounts within one page load and is cleared when any non-`game_over` phase renders.
- Reduced motion creates no timelines and no confetti; cues still reveal content in order.
- The old `scene-*` and `podium-*` keyframes and transitions were deleted so CSS and GSAP never
  drive one element. Lobby and toast motion are untouched; `[data-scene] .player-avatar`
  disables the lobby avatar entrance inside scenes only.
- The round-start sound is skipped when the intro is already past (a reconnect).
- The prompt still switches from large to normal size by a class swap (instantly, replacing the
  old CSS size transition, which animated layout) with a transform bump.


## 2026-12-11 - Search and share metadata

- Each game has one indexable page, `/games/<id>`, generated from `frontend/src/games/catalog.ts`.
  The copy is static in the frontend, not fetched from the API, so crawlers never wait for a
  sleeping Render backend. A new game needs an entry there as well as its backend module.
- `/lobby` and `/health` are `noindex` but not disallowed in `robots.txt`, because a crawler
  must fetch a page to see `noindex`. Invite previews name only the room code already in the link.
- Share images use `next/og` (part of Next, no new dependency) and are rendered at build time.
- The canonical origin is the constant `siteURL` in `frontend/src/lib/site.ts`, so another host
  serving the app still points search engines at sonk.party.
- JSON-LD uses `dangerouslySetInnerHTML` because React would escape the JSON. It accepts
  first-party constants only, and `<` is escaped.

## 2026-12-14 - Room creation saves outside the registry lock

- A creation counts toward the 256-room cap from before its catalog load until it fails or
  its room closes, so a full server does no database work.
- The creation save ignores client cancellation and has its own three-second limit across
  all code retries. Canceling a commit leaves its outcome unknown and could leave an open
  row with no live room. An abandoned room instead closes after the reconnect grace.
- Shutdown waits for a creation save already in progress, then starts the room's actor,
  which saves it as closed. If that save times out, its outcome is unknown; the reset at
  the next startup closes any row it left open.

## 2026-12-14 - Cache packs and health checks

- `/healthz`, `/api/packs` and room catalogs each did database work per request. Packs are
  now reused for one minute and health for five seconds; values are in
  [ARCHITECTURE.md](ARCHITECTURE.md#cached-packs-and-health). Loading is on demand, with no
  background timer, so an idle server still lets Neon suspend.
- A failed pack refresh keeps serving the last good list, without an age limit. Packs change
  only when seeded, and seeding needs the same database, so the list cannot go out of date
  during an outage. Reconnects and socket authentication need the catalog, so an error would
  lock players out of live rooms. Starting a game still reads prompts from the database.
  Every failed refresh is logged, and `/healthz` never serves an earlier success instead.
- `internal/cache` is about 60 lines of standard library. `golang.org/x/sync/singleflight`
  was not added: it merges calls but has no expiry, detached context or stale value.

## 2026-12-14 - WebSocket message limits and in-memory pings

- A ping updates activity in the room actor only. The database does not store activity, so
  saving it was only an audit timestamp refresh. `room_players.last_seen_at` now moves on
  real room changes, not every 20 seconds.
- Each connection may send five messages a second with a burst of 20. The client's fastest
  steady traffic is four drafts a second plus pings; taps on votes, avatars and packs are
  short bursts. Five a second also limits the transactions one flooding socket can cause.
- Excess closes with 1013, not 1008, because the client ends the session on 1008. On 1013
  it keeps the session and reconnects after a second, and sends nothing by itself except
  authentication and pings, so it cannot loop without more input.
- The limit is per connection and resets on reconnect. Limits per client address are
  separate work.

## 2026-12-14 - Limits per client address

- One setting, `CLIENT_IP_HEADER`, names the header that the proxy sets. Render does not
  publish its proxies' address ranges, so a list of trusted proxy addresses was not possible.
  `X-Forwarded-For` is refused because callers can write its first entries.
- An unknown client is not limited. The alternative, the connection's address, belongs to
  the proxy on Render, so one busy player would lock out the whole site. The cost is that
  abuse is limited only by the room cap until the setting is added. Private addresses also
  count as unknown, since they can only be an internal proxy.
- The numbers suit shared addresses: eight full parties can join at once and sixteen can
  reload at once. A client may hold 32 rooms, an eighth of the server. They are estimates,
  not measurements, and are constants until a playtest shows a need to tune them.
- Refused requests cost nothing, so retrying early never extends the wait.
- The frontend keeps the saved session after a 429 and does not retry by itself. It asks the
  player to reload after the wait. (Superseded for reconnects: see "Reconnects keep the seat
  until the server says it is gone" below; it now waits for `Retry-After` and retries.)
- The limiter is about 60 lines of standard library; `golang.org/x/time/rate` has no
  per-client expiry or size limit, so it was not added.

## 2026-12-14 - Caps on open WebSockets

- Three caps: total, per client and not yet authenticated. Defaults and reasons are in
  [DEPLOYMENT.md](DEPLOYMENT.md#connection-limits). They are configurable, unlike the request
  limits, because the right total depends on the host's memory and CPU.
- Over a cap, the server refuses before the upgrade instead of closing an accepted socket,
  which would cost the memory the cap protects. The browser then sees only close code 1006;
  the client already backs off and stops after three retries, so it was not changed. (The
  retry budget is now 90 seconds; see "Reconnects keep the seat until the server says it is
  gone".)
- The existing socket of a player who reconnects is not evicted early. The room actor
  closes it when the new one authenticates, and the caps leave room for the overlap.

## 2026-12-15 - Socket caps measured for Render's free plan (#24)

- Defaults are now `MAX_SOCKETS=320`, `MAX_SOCKETS_PER_CLIENT=80`, `MAX_SOCKETS_PENDING=128`
  (were 2560, 320 and 512, calculated). Evidence: "Render capacity rehearsal" in
  VERIFICATION.md.
- CPU is the limit, not memory: about 0.0015 CPU per playing room of 8, against 60 KB per
  socket. On the documented 0.1 CPU, 32 full rooms playing at once stayed under 100 ms p95, 64
  used the whole CPU (games that started together waited seconds) and 128 collapsed. The old
  2560 would have let the server reach that collapse long before the cap.
- 320 is the old formula applied to the measured 32 rooms: 32 × 8 players plus a quarter for
  reconnect overlap. It is sized for the worst case: the documented 0.1 CPU, although Render's
  metrics show a 0.15 limit, and every room playing with games starting together. Lobbies and
  smaller rooms cost much less, so in practice there is more headroom.
- The cap counts sockets, not rooms, because a playing room's cost grows with its players
  (each move is projected and sent to every player). The 256-room cap stays as it is; it
  can no longer be reached with full rooms (#32 makes it configurable).
- Per client: a quarter of the total, 8 parties of 8 with overlap, instead of half or the
  old 1/8. One address (a school, or a mobile network behind shared IPv4) still fits a big
  event, and one abuser cannot take more than a quarter. Pending stays above the per-client
  cap, so one address cannot fill it, and leaves the rest for others reconnecting at once.
- Defaults rather than Render settings: an unset variable then gives a safe value on the
  smallest host, and Render needs no change. A larger host raises them by environment after
  its own rehearsal.
- The load tool is `backend/cmd/loadtest`, not a separate module under `scripts/`: inside the
  backend module it reuses the authoritative protocol and game view types and the existing
  WebSocket library, so it needs no new dependency and is linted and vetted by `make check`.
  It is not built into any image.

## 2026-12-14 - Home help modal

- The home "?" icon opens a modal rather than a `/help` page. It covers only what the site is
  and how to join friends; game rules and links stay out of it.
- The page fades to near-black behind the modal instead of showing a translucent grey tint.
- It uses the native `<dialog>` with `showModal()` instead of the installed Base UI dialog, because
  the browser already provides inertness, Escape and the backdrop. A small key handler holds Tab,
  because a native modal lets focus leave for the browser's own controls. No dependency was added.

## 2026-12-14 - Batch changes on dev and release versions to master

- Feature PRs now merge into a long-lived `dev` branch, and one versioned PR moves them to
  `master`. Before, every PR had to be updated to the latest `master`, checked again and
  deployed separately, and each deploy ended live rooms.
- Release PRs use a merge commit, not a squash, so `dev` can fast-forward to `master`
  afterwards. Branch protection and the deploy workflow are unchanged; checks still gate
  every release. Steps are in [DEPLOYMENT.md](DEPLOYMENT.md#releasing-a-version).

## 2026-12-14 - Purge closed rooms and player names (#16)

- Closed rooms and their `room_players` rows (display names, avatars, token hashes) are
  deleted **24 hours after the room was created**. Rooms close within the 2-hour lifetime,
  so this is never more than 24 hours after close and leaves most of a day for debugging.
  The published numbers are in [DEPLOYMENT.md](DEPLOYMENT.md#data-retention).
- The age comes from the existing `rooms.created_at`, so no migration was needed. A new
  `closed_at` column would measure from close exactly, but it needs a migration and a
  fallback for rows closed by a backend that does not set it, for at most two hours'
  difference. Only `status = 'closed'` rows are deleted, so a live room never is; the
  existing `ON DELETE CASCADE` removes the players.
- The backend purges at startup and every 15 minutes, in its own goroutine
  (`platform.Purger`) that never takes the registry lock. One run deletes at most 20
  batches of 500 rooms, each a short statement with a 10-second timeout; the next run
  takes any remainder. Logs carry only the count.
- Alternatives: deleting when the room closes leaves nothing to debug and would add a
  database write to the room actor's close path; a Neon `pg_cron` job would also run while
  Render sleeps, but adds an extension and a second place for the policy. With Render's
  free plan asleep nothing is purged until the next start, which the retention table states.
- Purged room codes can be issued again. The 32^6 code space makes a collision with an old
  invitation link unlikely, and such a link would only reach a different lobby.
- Neon's free plan keeps deleted rows in its restore history for 6 hours. Anonymous usage
  totals (#35) must live outside `rooms` and `room_players` and carry no names or room IDs,
  so this purge does not touch them.

## 2026-12-14 - Podium placed from the server's end time (#37)

- `game_over` now carries optional `endedAtMs`, set by the rules engine from the clock input
  when the game ends. The client computes `serverNowMs - endedAtMs`, so a page reload continues
  the ceremony or shows final scores. Both values are server clock, like `deadlineMs - serverNowMs`
  elsewhere, so client clock skew does not matter.
- A `game_over` deadline was not used instead: a deadline means a countdown and a phase change,
  and the ceremony length is presentation that belongs to the frontend.
- The field is optional both ways. An older frontend ignores it; with an older backend the client
  keeps the in-page memory, which survives reconnects but not reloads. Remove that fallback once
  every deployed backend sends the field.

## 2026-12-14 - Terms of Use

- `/terms` is plain text in short sections, written for a 13+ audience. The operator is described
  as "an independent project based in Canada" without a personal name or address; the governing
  law is Saskatchewan (owner decision, 2026-12-14); no personal name or entity is published.
- Agreement is a line under Continue and Create Room ("By playing you agree to the Terms"), not a
  checkbox: the form collects no email or account details. The link sits on each face of the
  entry card, so the hidden, inert face never adds a second tab stop.
- The terms allow for ads later but say none are shown today, and promise to update the terms
  and privacy information before any start.
- Policy pages share `components/legal-page.tsx` (frame, visible "Last updated" date and the
  support link). A lawyer should review them before a public, non-playtest launch.

## 2026-12-14 - Anonymous usage totals (#35)

The owner authorized anonymous hourly usage and game totals on 2026-12-14, replacing the
earlier daily-only idea; this is not approval for third-party analytics or tracking people.

- **Platform database.** The totals describe rooms, players and capacity, which the
  platform owns, and are counted in `internal/platform`. The game database holds one
  game's content; putting the totals there would tie them to Zinger and make the counting
  code reach across. Pack slugs are stored as text, like `rooms.selected_pack_slugs`.
  The migration only adds tables, so the running backend is unaffected.
- **Separate tables, no foreign keys.** `usage_hours`, `usage_games` and `usage_now` have
  no link to `rooms`, so the purge (#16) cannot cascade into them. They hold counts, UTC
  hours, pack slugs and a random game-record ID; an integration test pins the column list.
- **Counting in the room actor after a save.** Joins are new members (the creator is part
  of the created room, and a reconnect adds no member). A game starts when the room
  changes to playing and finishes only when the module reports it completed, through the
  optional `games.Completer`. Zinger sets `State.Completed` only after the final reveal,
  so a game ended by too few players, or still running at a restart, stays unfinished.
  Rejected and repeated requests are never saved, so they never count.
- **Saved each minute, not when the hour closes.** Writing the hour's row only at the end
  of the hour would write after the last room closed, and lose the hour in a crash. Each
  minute with a room open adds that minute's sample to the hour's sums and keeps the
  largest peak (`ON CONFLICT` upsert); averages are sums divided by 60, so minutes with no
  room count as zero. The "right now" row needs a save each minute anyway. A second save
  in the same minute (shutdown) updates peaks and counts only, and samples are capped at
  60 for a restart within a minute.
- **Idle database.** Nothing is written while no room is open, except one zero sample
  when the last room closes so "right now" shows an empty server. Neon can then suspend.
  Writes while rooms are open keep Neon awake for at most as long as the rooms, which
  close after 30 idle minutes.
- **Never blocking rooms.** Rooms update atomic counters and put game records on a queue
  of 256 that drops when full. One writer goroutine saves with a 5-second limit. A failed
  save is logged and not retried, because a retry after a timeout that did commit would
  count twice; the issue accepts an occasional missed count over a double one.
- **SQL instead of an endpoint.** The reports are parameterless sqlc queries in
  `backend/queries/platform/usage.sql`, so they are integration-tested and can be pasted
  into the Neon SQL editor. The dashboard (#29) will read the same tables with a
  read-only login.
- Alternatives: an in-memory hour flushed at the hour or on shutdown (writes while idle,
  loses data in a crash); one row per minute (60 times the rows for no extra question
  answered); third-party analytics (not authorized, and would see players' addresses).
  No dependency was added.

## 2026-12-14 - Minimum age 13+ and the safety approach

- The minimum age is **13+** (owner decision in #18). It is stated in the Terms (and will be in
  the Privacy Policy) and there is no age gate or age check: the service collects nothing that
  would make one useful, and everyone gets the same high-privacy experience.
- Safety relies on the design rather than moderation: private rooms reached by code, small
  groups, short text only, no images, chat, DMs or profiles, answers never stored and names
  deleted 24 hours after room creation. Kick, the Terms and reports to support@sonk.party
  are the controls. The illegal-content risk assessment and the Children's Code
  self-assessment are in [SAFETY.md](SAFETY.md); overall risk is low.
- Owner decisions, same day: the NSFW pack is renamed **"Mature (18+)"** (slug `nsfw`
  unchanged) and its prompt naming a real person in a child-abuse context is replaced. There is
  **no filter** on display names or answers: rooms are invite-only by code or link, so kick and
  email reports suffice. Details in SAFETY.md. Ads, third-party analytics, identifiers in the
  usage totals, public rooms, accounts and community content each require SAFETY.md to be
  revisited first.

## 2026-12-14 - Privacy Policy and no consent banner

- `/privacy` quotes the retention numbers in [DEPLOYMENT.md](DEPLOYMENT.md#data-retention), names
  the current processors (Vercel, Render, Neon, Cloudflare) and their US regions, covers the
  anonymous usage totals (#35) and gives support@sonk.party as the privacy contact required by
  Quebec Law 25. It says no ads are shown and does not name an ad provider.
- **No consent banner is needed today.** The site sets no cookies and loads no analytics, ads or
  third-party scripts. Its four browser storage keys are strictly necessary (room reconnect) or
  remember the player's own choices (name, volumes), and the usage totals are anonymous and
  server-side. **Adding analytics, ads, cookies or any third-party script requires a consent
  mechanism** (and updates to `/privacy` and [SAFETY.md](SAFETY.md)) before it ships.
- The storage keys are listed once, in `browserStorageKeys` in `frontend/src/lib/site.ts`. A test
  scans the frontend source and fails if a `sonk-party.*` key is missing from that list, so the
  policy cannot silently fall behind the code.
- Search: the policy is indexable like `/terms`. A lawyer should review both before a public,
  non-playtest launch.

## 2026-12-14 - Game hangs from the top, with fixed slots for controls (#38)

- Cause of most layout shift: the page centres its content vertically, so every scene of a
  different height moved the whole game card, its buttons and inputs included.
- The game now fills the page from the top. On phones the card fills the screen, and the
  waiting line and Return to lobby sit at its bottom, so they stay put while scenes swap above
  them. Desktop keeps a top-aligned card of its content's height. The lobby and room entry
  stay centred.
- The head-to-head clock moved from above the answers into the header's clock slot, like
  answering and final voting, so voting opening no longer pushes the answers down by about
  90 px. The author's notice, Submit vote and Vote locked in share one reserved slot under the
  answers.
- Not done: crossfading scenes in an absolute overlay. The shift left after the changes above
  is far below the target, and an overlay complicates focus, live regions and scrolling when
  a scene is taller than the screen.
- Measurement: `scripts/measure-cls` plays a real local game with three Playwright browsers.
  Playwright (Apache-2.0) lives in that folder's own `package.json`, so the frontend's
  dependencies, image and CI are unchanged; it is a development tool and does not ship.

## 2026-12-14 - Repository licence: all rights reserved (#19)

- The owner chose all rights reserved. `LICENSE` says so explicitly instead of relying on
  the absence of a licence file, and covers the code, prompts and the owner's media.
- The repository stays public to read. GitHub's terms still let users view and fork it on
  GitHub, but grant no other right to reuse it.
- Third-party code keeps its own licences; its notices stay in `docs/licenses/`.
- Revisit before accepting outside contributions, which would need a contributor agreement.

## 2026-12-14 - Accessibility scan and keyboard fixes (#21)

- `scripts/a11y-scan` runs axe (WCAG 2.1 A and AA tags) on every page and every Zinger phase of a
  real three-player game, plus scripted keyboard, focus, live-region and reduced-motion checks.
  Like `scripts/measure-cls`, it has its own development-only `package.json`:
  `@axe-core/playwright` 4.14.1 (MPL-2.0, bundles `axe-core`, MPL-2.0) and `playwright` 1.66.0
  (Apache-2.0). The frontend's dependencies, image and CI are unchanged and nothing ships.
  Re-run it before releases that change UI; it exits 1 on any axe violation or failed check.
- Answer boxes are a `noValidate` form, so Enter submits like any single-field form. When the
  submitted answer's editor goes away with focus in it, focus moves to the next answer box; it
  never moves when focus is elsewhere, and the first box does not take focus when the phase
  starts (on phones that would pop the keyboard over the prompt).
- After a kick, focus moves to the players panel instead of falling to the page.
- Phase changes are announced once in a visually hidden `aria-live="polite"` line in the game
  header ("Write your answers", "Vote for your favourite answer", "Matchup results", ...).
  Round changes keep their own line, the podium keeps its status line, and snapshots within a
  phase change nothing. Before this, only round changes were announced.
- The countdown is `role="timer"`. Its label changes every second, and a timer is implicitly
  `aria-live="off"`, so it is read when a player reaches it and never announced on its own.

## 2026-12-14 - Rename Zinger to sonk (#71)

- A trademark check found a similar Steam game called "Zingers", so the owner renamed the
  game to **sonk**, presented as sonk.party's original game. The site brand stays
  sonk.party. Display text writes the name in lowercase, "sonk", to match the lowercase
  brand and logo, including at the start of a sentence. Entries above this one keep the old
  name as they were written.
- The game ID, Go package (`internal/games/sonk`), protocol values, frontend catalog,
  component and file names, and asset paths (`public/sonk/`, `audio/songs/sonk/`,
  `audio/sound-effects/sonk/`) all change to `sonk`. The artwork itself is unchanged under
  the new paths: `sonk/logo.png` still reads "ZINGER" until the owner's logo redesign.
- `/games/zinger` was already submitted to Google Search Console, so `next.config.ts`
  redirects it permanently (308) to `/games/sonk`, and `/og/zinger` to `/og/sonk` for
  share previews that cached the old image URL. The sitemap lists only `/games/sonk`.
- Platform migration `00009_sonk_game_id.sql` sets the `rooms.game_id` default to `sonk`
  and rewrites `zinger` to `sonk` in `rooms` and `usage_games`. Prompt packs and prompts
  are not keyed by game, so the seed data and the game database need no change, and the
  release does not need to re-run the seed. The migration is backward compatible with the
  backend still serving during a Render deploy: `rooms_game_id_check` has accepted any
  registered-ID syntax since `00005`, so that backend can keep saving `zinger`. It never
  reads rooms back (startup closes them), and live rooms end on deploy anyway. Rows it
  writes during the overlap may keep `zinger`; the usage reports do not group by game, and
  re-running the migration's two `UPDATE`s tidies them. Down reverses all three steps.
- The physical game database keeps the name `zinger` (`database.GameDatabase`). It is
  infrastructure, not shown to players. Renaming a PostgreSQL database needs every other
  connection to it closed, which the old backend's pool prevents during a deploy, and it
  would also mean changing the Neon setup. Revisit only with a planned maintenance window.

## 2026-12-14 - Reconnects keep the seat until the server says it is gone

- Only the server's answer that the room or seat is gone clears the saved session: 404 (room
  not found or expired) or 401 (seat revoked, expired or unknown token) from
  `POST /api/rooms/{code}/reconnect`, and close status 1008 on the socket. These are the only
  statuses the backend uses for that (`roomError` and `socket` in `internal/httpapi/rooms.go`).
- Everything else keeps it: 5xx, 408, 429, a network error, a timeout, a response that is not
  JSON, and any other socket close. Players on phones switch between Wi-Fi and mobile data, and
  the free Render host sleeps and restarts on deploys, answering 503 or nothing for 30 to 60
  seconds. Before, those failures on a reload looked like an expired room, so the player
  rejoined as someone new and lost their score.
- Other 4xx (400, 403 for a wrong origin, 409) stop retrying at once, because retrying cannot
  fix them, but keep the session: they do not say it is gone.
- Retries wait 1, 2 and 3 seconds, then every 5 seconds (the existing first steps, capped), and
  stop once the next try would start more than **90 seconds** after the connection was lost; a
  429's `Retry-After` is honoured within that budget. 90 seconds outlasts a Render cold start
  (about 60 seconds) plus one 8-second request timeout, so a waking server answers within it.
  It is also past the server's 60-second `Grace`, after which a dropped seat is revoked anyway:
  a live server will have answered 401 or 1008 by then, so retrying longer could not save the
  seat. The 24-hour purge only deletes closed rooms' records and does not extend a seat, so it
  is no reason to retry for longer. A restart ends every live room; the first answer from the
  restarted server is then 404 or 1008, and clearing is correct.
- After the budget the session stays saved and the player gets Try again and Return home (or
  Reconnect beside Leave room in the lobby, and Reconnect and Return home in a game). Return home
  clears it on purpose.
- The backend closed a socket with 1008 whenever subscribing failed, including when the catalog
  could not be loaded (`ErrUnavailable`, such as a sleeping database) or the request timed out.
  Those now close with 1013, which the protocol already documents as "session still valid", so
  no message or field changed.

## 2026-12-15 - Launch checks the owner closed (#20, #21, #15, #34)

- **Brand name (#20):** the owner's trademark check found no conflict for "sonk.party", so the
  site keeps the name. Only the game needed a new name (see "Rename Zinger to sonk").
- **Accessibility (#21):** the automated axe scan and keyboard pass in `scripts/a11y-scan` are
  the launch check. Manual screen-reader passes (VoiceOver, NVDA), Windows high-contrast mode
  and Safari and Firefox keyboard checks are not planned. Revisit if a player reports a barrier.
- **Legal review (#15):** the owner reviewed `/terms` and `/privacy` and accepts them without a
  lawyer's review. This replaces the "a lawyer should review" notes in the Terms of Use and
  Privacy Policy entries above.
- **Support address (#34):** the owner set up Cloudflare Email Routing for support@sonk.party
  on 2026-12-15. The owner replies from their regular address, so replies show it; Email
  Routing only forwards. The private inbox it forwards to stays out of this repository.

## 2026-12-15 - Reconnect accepts the previous token after a lost reply

- `POST /api/rooms/{code}/reconnect` rotates the seat's token. If the reply was lost (the
  connection dropped after the room applied the rotation), the client still held only the old
  token, its retry got 401, and it forgot the seat as if the room had expired.
- The room now keeps the hash of the token each reconnect rotated away (`Member.PrevHash`) and
  accepts it, **in the reconnect intent only**, for `PreviousTokenWindow` (2 minutes) from that
  rotation. The retry gets the same seat and a fresh token; the token from the lost reply stops
  working. 2 minutes outlasts the client's 90-second retry budget; the seat's own 60-second
  `Grace` still applies on top of it.
- Limits that keep the window small:
  - Only one previous token per seat. A retry with it does not move or extend the window, so
    holding an old token cannot keep it alive.
  - The first use of the current token anywhere (`session_auth`, a command or a reconnect)
    ends the previous one, so a client that received its new token closes the window at once.
    A normal reconnect is followed immediately by `session_auth`.
  - Sockets and commands never accept it, and kicked, left or expired seats accept no token.
  - It is compared like the current token: SHA-256 hashes with `subtle.ConstantTimeCompare`,
    both compared for every member. Raw tokens are never stored or logged.
- No schema change. The previous hash lives only in the room actor's memory: live rooms are
  never read back from the database and end on restart, so the stored `token_hash` (written
  for audit) does not need a second column.
- Considered: returning the same new token to a repeated request (idempotent rotation). The
  server keeps only hashes, so it cannot resend the token without storing it raw; and an
  idempotency key would have to be saved beside the token to survive a reload, giving no
  extra protection. Also considered: not rotating until the new token is used. That keeps the
  old token valid indefinitely if the new one is never used, which is worse.
- Trade-off: someone who has stolen a token that a reconnect just rotated away can use it
  for up to 2 minutes while the real client has not yet used the new one. Before, a stolen
  current token was just as usable, and a stolen token never outlives the seat.
- `TestLobbyAuthorizationReconnectAndRevocation` checked that the old token failed straight
  after the rotation, which is the lost-reply case itself. It now checks that it fails once the
  new token has been used.

## 2026-12-15 - 18+ packs in the Terms, and an accessibility statement (#18, #21)

- Owner decision: 18+ prompt packs are handled by a line in `/terms` (under Rooms): packs such
  as "Mature (18+)" are for adults only, the room owner chooses the packs and is responsible
  for picking ones that suit everyone, and players under 18 must not play with them. There is
  still **no warning or confirmation in the pack picker**; the owner declined it. This revises
  the 2026-12-14 "no extra Terms line" decision.
- The accessibility statement lives in `/terms` as an "Accessibility" section rather than on its
  own page. It states only what was verified (axe scans and a keyboard pass, reduced motion),
  that timed phases cannot be extended, the untested areas (screen readers, Windows
  high-contrast) and the barrier contact, which comes from `supportEmail`.

## 2026-12-25 - Forgery prototype (#94)

- **Scope.** A contributor asked for Forgery to be prototyped in one PR, after the repository
  owner's go-ahead on the issue. That PR therefore also holds the room-runtime
  change that #94 suggested as a separate diff. The hand playtest #94 wants before any code has
  not happened. Still open for the owner: whether Forgery replaces the Imposter-style game in M8.
- **Room runtime.** The event types moved from sonk to the `games` package, and the runtime uses
  only those. `Module` gained `Over(state)`, which replaces a check of sonk's phase before
  `return_to_lobby`. Each game registers its own prompt source; before, the last one registered
  won. Starting now fails if the owner switched games while prompts were loading. sonk keeps its
  own intent types and converts them in its adapter, so its rules did not change.
- **A forger who matches the real answer still votes, and the vote is ignored.** #94 says to
  skip their vote and also that no client may learn the real answer early. Skipping it would
  tell them, so the vote is taken and dropped.
- **Three players must remain**, not two as in sonk. With one forger left, the only answer they
  can vote for is the real one.
- **The pack ships in the binary.** `prompt_packs` has no game column, and every official pack is
  offered in sonk. Seeding a Forgery pack would show `{name}` prompts in sonk on the old backend,
  which keeps running after the deploy seeds, and again after a rollback. Considered: adding the
  column now. It would need two releases (column and filter first, pack second), which is not
  worth it for a prototype.
- **No public page yet.** An entry in `games/catalog.ts` creates an indexed page, a share image
  and footer links. That waits for a logo and the trademark check.
- **`game_state` is a union.** Forgery's has `game: "forgery"` and its own fields instead of
  stretching sonk's. sonk's message is unchanged.
- No new dependency, environment variable or migration.

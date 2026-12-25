# Phase 0 verification

Bootstrap snapshot from 2026-11-07 on macOS/Apple Silicon with Docker Desktop.
At this snapshot M0 was complete and M1 had not started; later sections record M1.
Six focused local commits
record documentation, scaffold, database, skeleton/tests, CI and final verification.

## Acceptance results

- [x] Docker-only startup with `.env.example` copied to `.env`: database healthy,
  migrations and seed exit 0, backend and frontend healthy.
- [x] Fresh-volume restart: `docker compose down -v` followed by
  `docker compose up --build -d` and
  `docker compose up --wait --wait-timeout 300 backend frontend` succeeds.
  Repeated a fresh-database dev startup after the production rehearsal; it also succeeds.
- [x] HTTP smoke: `/healthz` returns 200 with `{"database":"ok","status":"ok"}`;
  `/api/packs` returns the published original pack; the rendered frontend contains
  “Reachable”, “Healthy”, and “Small Talk, Big Nonsense”.
- [x] `make check` passes: gofmt, go vet, golangci-lint (0 issues), ESLint,
  Prettier, strict TypeScript, Go race tests, five frontend tests and sqlc drift check.
- [x] `make sqlc` runs the pinned real generator (also invoked by `make check`);
  `git diff --exit-code -- backend/internal/store` is clean and no untracked output exists.
- [x] `make integration` passes against PostgreSQL 17.7: goose applies migrations,
  second migration run does nothing, seed twice keeps pack/prompt counts stable,
  generated create/list/count queries work, drafts stay hidden and invalid text is rejected.
  Test-only query data rolls back. The starter pack contains 24 original prompts.
- [x] Prod-like `docker compose -f docker-compose.yml -f docker-compose.prod.yml
  up --build -d` builds and runs successfully. Next production compilation and
  TypeScript finish successfully; page/API smoke passes. Backend process UID 65532,
  frontend process UID 1000, confirmed with `docker compose ... top backend frontend`.
  Image configuration users: `65532:65532` and `node`; sizes approximately 32.5 MB
  and 286.1 MB. Application/migration/seed source mounts are absent in merged config.
- [x] Both Compose configurations validate with `docker compose ... config`.
- [x] `.github/workflows/ci.yml` passes actionlint 1.7.12 (YAML, workflow expressions,
  action inputs and shell syntax). CI mirrors local lint/typecheck/race/unit/drift checks,
  adds a real Postgres integration job and frontend build, and smoke-tests dev/prod images.
- [x] Plan structure reviewed: M0–M9 each include goal, in/out of scope, session-sized
  tasks, required tests and observable completion; M1/M2 are concrete and unchecked.
- [x] README quickstart uses only Docker/Compose, explains automatic migration/seed,
  URL boundaries, reset, verification commands and production rehearsal.

## Limits and repairs

Initial bootstrap evidence predates the first hosted GitHub Actions run. The workflow
was validated with actionlint and its underlying builds/checks ran locally at that point.
No AWS deployment, browser E2E suite, load test, sockets or gameplay is claimed.

## GitHub Docker smoke repair — 2026-11-07

First hosted run: https://github.com/noahstew/soc-party/actions/runs/42404917013.
Backend/frontend jobs passed; production smoke failed starting /app/migrate, and the
development matrix entry was cancelled by fail-fast. No external infrastructure was involved.

- Reproduced retained production source mounts using the runner's Compose 2.38.2;
  the same original files resolve without mounts on local Compose 5.3.1.
- Added scripts/check-prod-compose.py to reject development volumes/build targets;
  it fails on the original 2.38.2 merged configuration and passes after the service-level
  resets on both versions. CI runs it before production builds.
- Production smoke with Compose 2.38.2 in an isolated project passes migrations,
  seed, service health, health/packs HTTP responses and rendered pack title.
  Actual runtime users are 65532:65532/node and both application containers have no mounts.
- Development smoke with Compose 2.38.2 in a separate fresh project also passes
  migrations, seed, service health, health/packs responses and rendered pack title.
- `make check` and actionlint 1.7.12 pass. Both matrix modes remain enabled for
  pushes/PRs; fail-fast is disabled to preserve independent results.
- Hosted validation of this repair remains pending the next push.

The first startup failed because Docker storage was full. With explicit approval,
pruned build cache unused for over 30 days (9.372 GB reclaimed); repeated checks passed.
A noninteractive pnpm install initially failed: set CI=true and pin the container store
path to /pnpm/store. The final configuration passes clean-volume startup and checks.

The development stack is left running at http://localhost:3000, with backend at
http://localhost:8080. `.env` is local and ignored. Assumptions, dependency choices and
remaining tooling compatibility concern are recorded in DECISIONS.md and PLAN.md.

## Decisions before M1

1. Guest identity/reconnect policy: token storage, expiry/rotation, recovery and kick revocation.
2. Room policy: player cap, owner departure/transfer, disconnect grace and idle expiry.
3. Single-process durability: accept lost live rooms on restart, and define drain/restart behavior.

## 2026-11-07 — Requested neobrutalism frontend integration

- [x] `make fmt` and `make check` pass: lint, formatting, TypeScript, Go race tests,
  seven frontend tests (page success/failure/empty data and Button activation/disabled
  behavior), and sqlc drift checks.
- [x] `docker build --target build -t soc-party-frontend-ui-check ./frontend` passes
  with a frozen lockfile and optimized Next.js production compilation.
- [x] HTTP smoke against the running frontend returns 200 and renders the status
  section, imported cards/badges and Refresh status submit control.
- [x] Upstream MIT notice, exact dependency reasons, source attribution and commands
  for importing additional components are documented.

No schema/store changes; database integration checks were not required for this task.
No browser visual or end-to-end verification was performed.

## 2026-11-07 — Requested MVP database and backend

- Migration bootstrap created `zinger` without resetting existing dev data and
  applied platform rooms/membership and all game persistence tables.
- `make seed` loaded OG with five original prompts. `make integration` passed repeat
  migration/seed, generated query and DB constraint scenarios. Invalid duplicate votes,
  cross-matchup votes, duplicate answer slots, foreign participants and duplicate live
  games are rejected; test-only records roll back.
- Go race tests and golangci-lint pass for typed protocol validation, bounded actors,
  concurrent capacity, collisions, DB failure rollback, authorization, token rotation,
  kick revocation, grace/owner transfer and expiry policies.
- An httptest server with real WebSocket clients verifies create/join, distinct player
  projections, live roster broadcast, origin denial and kicked-socket closure/revocation.
- Gameplay rules and browser lobby acceptance are not claimed by the backend stage.

Backend stage: full `make check` and `make integration` passed after generation;
Go API compiled successfully. Frontend at this stage still shows the status page.

## 2026-11-07 — MVP frontend and M1 acceptance

- [x] Final `make check` passes: formatting, vet, golangci-lint (zero issues), ESLint,
  strict TypeScript, Go race tests, 14 frontend tests and both sqlc output drift checks.
- [x] `make integration` passes platform membership persistence/reset and game
  content/record query and constraint coverage against real PostgreSQL.
- [x] Production frontend compilation passes. All four updated production images
  build, including separate game migrations in the non-root backend image.
- [x] Development stack rebuild/start passes. `/healthz`, `/api/packs`, and rendered
  home page pass smoke checks, with OG and create/join controls visible.
- [x] Two real socket clients against the running development API/Postgres verify
  distinct identities, live rosters, reconnect rotation, old-token rejection, kick
  revocation and owner departure.
- [x] Fresh production-image startup in isolated `soc-party-mvp-prod` creates both
  databases, migrates/seeds, and serves healthy API/homepage with runtime public URL.
  The same socket smoke succeeds against that production API. No dev data was reset.
- [x] Installed headless Chrome 157, driven through CDP from the Docker toolchain,
  verifies two isolated browser contexts at 390px mobile width: create/join, both
  live rosters, guest permissions, refresh identity recovery with token rotation,
  owner capacity broadcast, kick returning the guest to admission, and leave.
  No page exceptions. Captured and visually inspected mobile lobby screenshot.
  This was an ad hoc acceptance harness in /private/tmp, not a committed E2E suite.
- [x] Isolated production rehearsal and browser process are stopped after checks;
  the development stack remains available at http://localhost:3000.

M1 acceptance is complete; current milestone is M2. The game schema includes sessions,
participants/scores, rounds, prompt snapshots/matchups, answer slots and votes. No
playable phases, answer/vote API, game start or scoring engine is claimed. No cloud
infrastructure or deployment. Updated hosted CI is pending a push; local checks passed.

## Zinger rename

`make check` and `make integration` pass. The new migration updates room game IDs
and defaults to `zinger`; integration verifies newly persisted room identity.
Physical game storage retains its legacy name and existing seed data.

## Dedicated health page

`make check` passes with all status/pack success, unavailable, empty and malformed
payload coverage moved to /health. Home tests verify diagnostic fetches/card are absent.
Live HTTP smoke passes for / and /health; CI smoke now checks both routes.

## General Soc Party home

`make check` passes. The home test verifies platform branding, game-neutral welcome
copy and admission controls; diagnostics remain on /health. No gameplay changes.

## Room game selection and final presentation acceptance

- `make check` passes: Go vet/lint/race tests, ESLint/format, TypeScript, 15 frontend
  tests and generated sqlc drift checks. `make integration` passes with selected
  game persistence. Frontend production build includes both / and /health.
- Protocol and actor tests cover typed selection, owner authorization, rejection of
  empty/unknown/legacy/unavailable IDs, persisted state and guest broadcasts.
- UI tests cover the owner's selection intent, the disabled Coming soon option,
  and the guest's disabled selector showing the same selected game.
- Two isolated mobile Chrome sessions verify general home create/join, Zinger game
  selector and guest permissions, disabled placeholder, live roster, refresh/token
  rotation, room size changes, kick/leave, and the dedicated /health route. No page
  exceptions. Mobile screenshot inspected; temporary browser closed after acceptance.
- Development stack remains running. Existing game data is preserved under the
  legacy physical database name. Gameplay remains unimplemented and unauthorized.

## 2026-11-08 — Custom dark/coral theme

- `make check` passes: lint/format/types, Go race tests, 15 frontend tests and sqlc drift.
- Browser acceptance passes in two isolated Chrome contexts: fixed dark root/native
  controls under emulated light and dark OS preferences, reduced-motion transitions,
  no mobile horizontal overflow, and existing create/join/reconnect/owner/health flows.
- Captured and visually inspected desktop home plus mobile home, lobby and health.
  Ad hoc browser harness/screenshots remain in /private/tmp; no new runtime dependencies.
- Calculated WCAG contrast for the chosen palette: body 16.24:1, muted text on surface
  7.72:1, primary button text 7.39:1, control border against surface 3.72:1, error text
  11:1. This is targeted color verification, not a full accessibility audit.
- No backend/schema behavior changes; database integration is not required for this theme.

Production frontend compilation passed for both / and /health. The temporary browser
was closed and the development frontend restarted after the production build check.

## 2026-11-08 — Global animated notifications

- `make check` passes: lint/format, TypeScript, Go race/unit tests, sqlc drift and
  26 frontend tests. Toast regressions cover all four events, three-second timeout,
  250ms exit cleanup, manual dismissal, hover/focus pause, repeated feedback and
  superseding a toast during its exit. Lobby coverage proves validation errors
  render in the global notification region outside the form/card.
- Temporary Chrome acceptance passes at 390px and 1280px: bottom-right placement,
  entry/exit animations, auto/manual dismissal, four distinct non-coral pastel
  accents, readable icon foreground, reduced-motion behavior, no horizontal overflow
  and no runtime exceptions. Screenshots/harness remain in /private/tmp;
  the temporary browser was closed after acceptance.
- No backend/schema changes or new dependencies; database integration is not required.

## 2026-11-08 — Two-step home admission

- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and
  28 frontend tests. Coverage includes initial card visibility, validation, focus
  movement, preserving fields while editing, shared codes, admission failures,
  successful create/join toasts and existing reconnect/owner controls.
- Temporary Chrome acceptance passes at 390px and 1280px: no horizontal overflow,
  both card faces, name/code focus, reduced-motion switching, real two-client
  create/join with success toasts, live roster, reload/token rotation, owner
  settings, kick/leave and /health. No runtime exceptions. Mobile screenshots
  inspected; harness/screenshots remain in /private/tmp and Chrome was closed.
- No schema/backend changes or new dependencies; database integration not required.

### Admission card feedback

- `make check` passes with 29 frontend tests, including active-face height changes
  in both directions, Back placement and preserving fields/focus on return.
- Chrome verifies compact initial height, expansion to the room face's measured
  height, collapse on Back, height transition configuration, reduced motion and
  existing two-client room behavior at mobile/desktop sizes. No runtime exceptions.
  Updated mobile screenshots inspected; the temporary browser was closed.

Back now uses the shared small Button with soft-white fill and charcoal text.
The name placeholder reads "What other players will see you as". `make check`
passes, including 29 frontend tests and existing Back navigation coverage.

Back presentation was revised to a muted chevron-and-label control above the
badge, with a transparent resting surface, subtle hover background and visible
keyboard focus. `make check` passes, including 29 frontend tests covering Back,
field preservation and card resizing.

## 2026-11-08 — Lobby route and automatic shared links

- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and 34
  frontend tests. Coverage includes automatic joins with remembered names,
  first-time Continue joining directly, matching-credential recovery, a different
  invitation overriding the saved room, malformed codes, expired invitations,
  canonical links/URLs, leaving home and preserving freshly typed names.
- Isolated production frontend build passes and lists `/`, `/lobby` and `/health`.
  Build output stayed in a temporary Docker volume; generated next-env references
  were restored to the running development configuration.
- Temporary Chrome acceptance passes: real owner creation at `/lobby`, legacy
  shared-link canonicalization, first-time name-only admission, another isolated
  browser joining automatically with a remembered name, live roster, reload/token
  rotation, owner settings, kick/leave and /health. Mobile/desktop layout checks and
  reduced motion pass; no runtime exceptions. Temporary Chrome was closed.
- No backend/schema changes or new dependencies; database integration not required.

## 2026-11-09 — Lobby copy URL

- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and 37
  frontend tests. Added coverage for the disabled URL, copying the canonical link,
  success feedback, clipboard denial and unavailable clipboard APIs.
- The first check encountered transient missing Next dev types during container
  startup; the subsequent full check passes after startup and an async test fix.
- No schema changes or new dependencies.

## 2026-11-09 — PartiSocial branding

- Frontend badge, page title, health-page navigation and package name use PartiSocial.
  Root/frontend agent guidance records the planned `parti.social` domain and preserves
  legacy browser storage keys for existing names and room recovery.
- `make check` passes, including 37 frontend tests with home branding and health
  navigation assertions, Go race/unit tests, lint/format/types and sqlc drift.
- Backend/repository naming and domain/hosting configuration are unchanged.

## 2026-11-09 — Responsive lobby rebuild

- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and 41
  frontend tests. Regression coverage includes clipboard success/failure, game
  tiles/settings intents, owner removal, guest permissions/crown, connected count,
  mobile default/keyboard tabs, desktop media-query changes, reconnect and leave.
- Isolated headless Chrome acceptance passes against the running local Docker app:
  real UI admission, eight authenticated connected players, scrollable roster,
  desktop players alongside both settings tabs, mobile Lobby/Room/Game visibility,
  OG included state, owner removal and no horizontal overflow at 320/375/390/768/
  1024/1280px. No runtime exceptions. Desktop/mobile screenshots were inspected;
  the temporary browser was closed and artifacts remain in `/private/tmp`.
- OG stays fixed; other game/pack tiles are disabled. Shared pack toggling needs
  later server support. No schema/backend changes or added dependencies; database
  integration is not required.

## 2026-11-09 — Lobby simplification and join notifications

- Final `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and
  45 frontend tests. Coverage includes owner/guest arrival info toasts, duplicate
  suppression on repeated snapshots and reconnect, grouped arrivals, concise UI,
  one Coming Soon tile per tab, custom-select settings intents, disabled sizes,
  guest permissions, Escape/focus restoration and existing admission regressions.
- Chrome verified info notifications across three real clients and room-size
  selection propagating to all clients. The automated browser run did not finish:
  its popup DOM-removal assertion timed out despite the trigger reporting closed
  and the new size reaching all clients. No source changes followed the passing
  checks. The user independently verified the frontend and accepted it for commit.
- No backend/schema changes or new dependencies; database integration not required.

## 2026-11-09 — Soft-white, coral and pastel-blue theme

- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift and all
  45 frontend tests. No behavior, schema or dependency changes.
- Palette contrast calculations pass: main/muted/coral text is at least 4.62:1
  across page/card/input/secondary surfaces, primary-button text is 5.64:1,
  toast labels exceed 6.8:1, and focus rings exceed 3:1 on all tested surfaces
  including coral. These checks cover enabled palette pairings, not disabled opacity.
- Isolated Chrome verifies the light palette even with a dark OS preference,
  matching viewport metadata, soft-white cards, coral primary and pastel-blue
  secondary actions, error-label ink, desktop/mobile admission and lobby, and
  no horizontal overflow. Mobile home and desktop lobby screenshots inspected;
  temporary browser closed. Screenshots remain in `/private/tmp`.
- Components documentation describes the light palette and accent-ink tokens.
  No database changes; integration testing is not required.

## 2026-11-09 — Lobby card entrance

- The lobby card animates from above the viewport on mount over 550ms; the badge
  stays stationary, regular room updates retain the same card, and reduced-motion
  preferences disable the animation.
- `make check` passes with 45 frontend tests, lint/format/types, Go race/unit tests
  and sqlc drift. No behavior, dependency or schema changes.

## 2026-11-09 — Shared OG pack toggles and start eligibility

- `make check` passes with 47 frontend tests, lint/format/types, Go race/unit tests
  and sqlc drift against the intentionally regenerated store. `make integration`
  passes after applying additive migration 00004; selection defaults and both toggle
  states persist through the generated queries.
- Regression coverage verifies guest/malformed/unavailable-pack rejection,
  persistence failure rollback, selected/empty broadcasts, reconnect retention,
  reselecting Zinger preserving an empty pack choice, and three-player eligibility
  being removed/restored by pack toggles. Fewer than three connected players remain
  ineligible even with OG selected. Frontend tests cover authoritative toggle
  intents/updates, green indicators, guest restrictions and disconnected controls.
- Three-client Chrome acceptance verifies shared OG checks, owner-only toggles,
  server `canStart` true with three players/OG and false without OG, selection
  surviving reload, and mobile layout without overflow. Selected desktop/mobile
  screenshots inspected. The same run verifies the card starts above the viewport,
  retains its animation across tab/state updates, and disables it for reduced
  motion. Temporary browser closed; artifacts remain in `/private/tmp`.
- Gameplay start remains unimplemented (M2); this change guards server-owned start
  eligibility and does not implement DB prompt retrieval/sampling (M3).

## 2026-11-09 — Extended Zinger seed pack

- Added the official published Extended pack (`extended`) with three original
  approved prompts. The standard seed command now loads OG (five prompts) and
  Extended (three prompts), each in its existing per-pack transaction.
- `make seed` successfully applied both packs to the development game database.
  `make check` passes, including 47 frontend tests and the Extended metadata/
  originality regression. `make integration` passes: repeated seeding preserves
  pack counts, prompt IDs, exact text/order, approval visibility and OG contents.
- No schema/query/dependency changes. This request seeds content only; the current
  lobby selection remains OG and does not add Extended selection/gameplay logic.

## 2026-11-09 — Catalog-driven scrolling lobby choices

- Extended seed committed separately as `8e35820`. Lobby catalogs now load published
  Zinger packs from game sqlc queries, including OG and Extended. Selected pack
  arrays replace the prior flag, with migration 00005 preserving checked/unchecked
  state. Registered game IDs no longer require a schema/frontend edit.
- `make check` passes: lint/format/types, Go race/unit tests, sqlc drift against
  intentionally regenerated output and 60 frontend tests. `make integration`
  passes with persisted multiple packs, empty selection and registered game IDs.
- Actor tests cover multi-pack idempotency, rollback of slice mutations on failed
  persistence, source errors, refresh/removal of unavailable packs, game-switch
  selection clearing and stale/cross-game intent rejection. Catalog validation
  handles 100 games with 100 packs each; frontend tests exercise 60 games/90 packs
  and reject malformed catalog/selection projections.
- Three real Chrome clients verify Extended appears, OG/Extended toggle
  independently, multiple selections are shared, guests cannot change them,
  Extended-only selection remains eligible with three players, empty selection
  becomes ineligible and selections survive reload.
- Browser-local synthetic catalogs verify 100-game/90-pack grids scroll by
  keyboard, reach the final choices and emit the right intents. Coming Soon is
  exactly one disabled final button inside each grid, matching peer dimensions.
  Desktop/mobile screenshots inspected and no horizontal overflow at 320/390/
  768/1280px. Synthetic entries were never added to application data; temporary
  browser closed and screenshots remain in `/private/tmp`.
- No new dependencies or gameplay rules; prompt sampling/start phases remain
  later milestones. Lobby catalog changes are left uncommitted for review.

## 2026-11-10 — Toast message titles

- Notifications show the actual message as their title without generic severity
  labels or icons. Existing event colours, live-region urgency, replacement,
  timeout, hover/focus pause and dismiss controls remain intact.
- `make fmt` and `make check` pass, including lint/format/types, Go race/unit
  tests, sqlc drift and 60 frontend tests. Toast regressions cover message titles,
  absence of generic labels/icons and preserved event styling for all four types.

## 2026-11-10 — M2 specification and seed prerequisite

`make check` passed (Go lint/vet/race tests, frontend lint/format/types, 60 frontend
tests and sqlc drift). First run exposed stale fixture tests after the user's
official-to-OG merge; repaired fixture paths/count expectations and normalized
uniqueness checks without changing seed content. OG contains 29 prompts.
M2 task 1 specifies the authorized rules; engine/protocol/UI remain pending.

M2 task 2: make check passed, including seeded initialization, normalized prompt
deduplication, clone isolation and assignment invariants for N=3..8.

M2 task 3: make check passed. Regression tests cover draft edit after reconnect,
deadline promotion, connected-only early completion, Unicode validation, sanitation,
answer locking, foreign prompts and rejection without mutating prior state.

M2 task 4: make check passed. Tests verify 100/150-point votes, scaled unanimous
bonuses, ties/missing-voter bonus exclusion, author rejection, vote locking, and
one/both-empty forfeits preserving both answer slots.

M2 task 5: make check passed. A two-round test verifies all matchups, intro/reveal/
scoreboard deadlines, cumulative scores, round deltas and transition to final intro.

M2 task 6: `make check` passed. Tests cover final vote validation/resubmission,
the five-second all-done inactivity window and reconnect cancellation, zero-eligible
automatic completion, the absolute deadline, 200-point picks without a bonus,
insufficient-player grace, and deterministic full-game simulations for N=3..8.

M2 task 7: `make check` passed. Per-player projection tests assert that answering
shows only the requesting player's drafts, head-to-head and final voting omit author
and vote metadata, authors are ineligible, and reveal views include attributed scores.

M2 task 8: `make check` passed with 66 frontend tests. Strict Go decoding now covers
all game intents, rejects oversized/duplicate/malformed payloads, mirrors game-state
types and validation in TypeScript, and documents envelopes, privacy and stable codes.

M2 task 9: `make check` passed. Zinger is registered through the module registry;
the server loads every selected pack through sqlc before actor start. Room tests cover
owner authorization, prompt selection, per-player game broadcasts, locked admission/
settings, and three authenticated clients completing all phases on one deadline timer
before the owner returns to the retained lobby. Existing socket tests cover authenticated
wire routing/origin enforcement; the game bot exercises the same actor command boundary.

M2 task 10: `make check` passed with 68 frontend tests. The owner can start from
the lobby; the existing single socket consumes validated game snapshots. Mobile game
views render intros, a server-skew-corrected countdown, both assigned prompts,
character counts, locked submissions, debounced drafts and connected waiting status.

M2 task 11: `make check` passed with 71 frontend tests. Eligible voters get two
anonymous answer cards and a locked confirmation; authors get a waiting view. Reveal
shows empty placeholders, authors, votes, points and the original “Clean sweep” bonus,
followed by a total/round-delta scoreboard ordered by score.

M2 task 12: `make check` passed with 74 frontend tests. Final voting enforces the
visible pick limit and sends complete resubmissions, zero-choice voters get a ready
state, ranked reveal shows authors/votes/points, and game over uses shared competition
ranks with an owner-only return-to-lobby action.

## 2026-11-10 — M2 final verification

- `make integration` passed, including migrations/seed, DB constraints and race-tested
  packages. The authenticated three-client actor test completes all three rounds and
  owner return; existing HTTP/WebSocket tests cover the wire boundary and origin/auth.
- Production `pnpm build` passed (Next.js 16.4.5), and backend/frontend Docker images
  rebuilt successfully.
- `make seed` loaded the current 29-prompt OG idempotently. An isolated
  `soc-party-m2-smoke` Compose project started from fresh volumes with `up --build
  -d --wait`; migration, seed, database, backend and frontend all succeeded and both
  health endpoints responded. Only the isolated smoke volumes were then removed, and
  the original development stack was restored healthy with its database preserved.
- Engine tests verify 100/150/200 scoring, unanimous bonuses, final pick limits,
  forfeits, prompt uniqueness, privacy, disconnect/reconnect and deterministic N=3..8
  complete games. UI tests cover every phase, countdown, debounce, limits and placeholders.

Start-status regression: `make integration` passes with a real PostgreSQL assertion
that an eligible three-player start persists room status `playing`. This covers the
constraint failure that previously surfaced as “rooms temporarily unavailable.”

## 2026-11-12 — Countdown clock

The game countdown now shows seconds inside an 80-pixel clock icon, with its
accessible remaining-time label retained. `make fmt` and `make check` passed
(77 frontend tests). Added regression coverage for the numeric display, decorative
icon, server clock offset, expiration at zero and absent deadlines.

## 2026-11-12 — Matchup author answer visibility

Matchup authors now see the prompt and both anonymous answers during voting,
with both answer buttons disabled and the waiting message retained. Regression
coverage verifies visibility, disabled controls and no vote intent on clicks.
`make fmt` and `make check` passed (78 frontend tests).

## 2026-11-12 — Sequential answering

Answering now displays only the first unanswered question, with a question counter.
Server-confirmed submissions advance to the next prompt or an all-answers-submitted
waiting state. The shared round deadline stays in place. Regression tests cover
one-question visibility, confirmation-driven advancement, retained next-question drafts,
reconnect recovery and final-round waiting. `make fmt` and `make check` passed
(81 frontend tests).


## 2026-11-12 — Voting selection, submission and stacked final votes

Head-to-head voters can change selections before explicit submission, which locks
the vote. Server-owned drafts survive reconnect and the latest unsubmitted choice
counts at the deadline. Private projection, immutable state, lock enforcement,
deadline rejection and deadline scoring have regression coverage.

Final ballots require exactly three votes, allowing 3, 2–1 or 1–1–1 distributions.
Repeated IDs score individually. UI coverage verifies per-answer counts, the
three-vote limit, clearing, conditional Submit and server-confirmed locked ballots.
The Clear/Submit row is fixed to the bottom with safe-area spacing. The full-game
room test exercises draft selection followed by submission and stacked final votes.

`make fmt` and `make check` passed: backend lint/vet, TypeScript, Go race/unit
tests, 83 frontend tests and sqlc drift verification. No schema/store changes.

## 2026-11-13 - Shared player avatars

Create/join assigns one of the eight bundled avatars; each lobby member renders
its server-owned avatar. Local previous/next arrows wrap 1-8 and send intents;
confirmed snapshots animate images for all viewers with reduced motion respected.
The shared component and platform membership ID support reuse in later views.

Regression coverage verifies bounded random assignment, invalid IDs/extra fields,
self-only changes, reconnect retention, save rollback, actual two-WebSocket
broadcasts, UI wrapping/remote updates/disconnected controls, and PostgreSQL
persistence. Migration 00006 was applied to the development DB by `make integration`.

`make fmt`, `make integration`, and `make check` passed (90 frontend tests plus Go
race/unit tests, lint/vet, formatting and types). For the sqlc comparison, the final
check used a temporary Git index containing this task's regenerated store files;
regeneration produced no drift and the real staging area was unchanged. A normal
unstaged `make check` flags the intentional generated store diff against HEAD.
Visual browser acceptance was not performed.

## 2026-11-13 — Windows backend reload repair

The live backend served players without avatarId because filesystem events did
not reach Air through the Windows bind mount. Enabled one-second source polling
using the installed Air configuration, restarted the backend, and confirmed a
source timestamp change triggered a rebuild and server restart. Live create/join
responses contain valid avatar IDs; the live creation response passes the actual
frontend isLobby validator. make check passed with 90 frontend tests and the
temporary generated-store index described above. Removed the lobby avatar border
per the follow-up request; the player card retains its existing styling.

## 2026-11-13 Lobby waiting music

Moved the supplied `waiting.mp3.mp3` to
`frontend/public/audio/songs/waiting.mp3` and added the ignored sibling
`sound-effects/` directory. Lobby-only Web Audio buffer playback loops without
media-element restart gaps and tears down on gameplay/leave. A music button
controls mute and allows browser-required user activation.

`make fmt` and `make check` passed: lint, formatting, TypeScript, Go race/unit
tests, 95 frontend tests and sqlc drift. Regression coverage checks decoded buffer
looping, mute/unmute, blocked autoplay recovery, late downloads, audio failures,
cleanup and lobby/game/return/leave transitions. No schema/store changes.
Real-browser audible seam quality was not verified; silence or mismatched endpoints
within the supplied recording are preserved.

## 2026-11-13 Zinger audio and gear controls

Replaced the lobby-only music component with reusable `AudioController` UI and
`useAudio` playback. One context/cache spans lobby and gameplay; game-specific
track selection lives in `games/zinger-audio.ts`. Answering/final answering loop
the supplied gameplay track; each voting/final voting phase plays the supplied
voting track once. Other gameplay phases are silent. Snapshot updates do not
restart a track; transitions stop the previous source and suppress stale downloads.
Gear controls expose a volume slider and speaker/mute toggle, preserve preferences
through phase changes, and close with Escape while restoring focus.

`make fmt` and `make check` passed (97 frontend tests, Go race/unit tests, lint,
formatting, TypeScript and sqlc drift). Coverage includes phase/track mapping,
one-shot voting, buffer caching, volume/mute retention, keyboard dismissal,
autoplay retries, cleanup, failed/late downloads and lobby/game/leave controls.
No schema changes; real-browser listening/visual acceptance was not performed.

### Zinger interaction sound effects (2026-11-13)

`make fmt` and `make check` passed: lint/format, TypeScript, backend race tests,
98 frontend tests and sqlc drift. Regression coverage verifies answer submission
triggers a sound, cached one-shot playback, independent saved effects volume,
shared mute and source cleanup. No schema changes; integration was not required.
Browser listening acceptance was not performed.

### Zinger voting and reveal scenes (2026-11-13)

`make fmt` and `make check` passed: lint/format, TypeScript, backend race/unit
tests, 101 frontend tests and sqlc drift. New coverage checks the three-second
question hold, half-second answer staggering and sound cues, full 20-second vote
countdown, snapshot deduplication, reconnect skipping, unmount cleanup, staged
vote counts/avatars/points and their effects. Engine regression verifies early
votes are rejected and presentation time is added before the full voting window.
No schema/store changes; integration was not required. Real-browser visual and
listening acceptance has not been performed.

### Zinger final podium (2026-11-13)

make fmt and make check passed: lint/format, TypeScript, backend race/unit tests,
103 frontend tests and sqlc drift. Regression coverage verifies third/second/first
reveal timing, drumroll and placement sound order, complete rankings after 7.5
seconds, tied competition ranks, snapshot stability and cleanup on leaving.
Reduced motion removes podium animations; existing effects volume/mute applies.
No schema changes. Real-browser visual/listening acceptance was not performed.

Podium avatar follow-up: pass the retained room roster into final results and
render shared player avatars at each reveal and in all ranking rows. Regression
coverage checks correct image IDs, hidden winner before reveal and all four
ranked avatars afterward. make fmt and make check passed (103 frontend tests).

## 2026-11-14 — Original Zinger pack

- Consolidated all 29 OG and three Extended questions into Original (original).
- Forward migrations preserve question IDs and historical session references,
  merge saved Zinger selections and update the default selection.
- Integration regression builds the previous game schema in an isolated transaction,
  loads both legacy packs and verifies migration preserves all 32 IDs, texts and order.
  Repeated seeding preserves the resulting IDs/content and removes legacy catalog entries.
- make fmt, make check (105 frontend tests), make integration and make seed passed.
  The live /api/packs endpoint returns only Original.

## 2026-11-14 — NSFW Zinger pack

- Added the user-provided nsfw_pack.json to the standard seed alongside Original.
  Existing database-backed lobby catalogs and selected-pack prompt retrieval expose
  NSFW without changes to the game engine or frontend.
- Unit coverage validates its slug/title, 50 questions, full-game capacity and
  normalized uniqueness across both official packs. Integration coverage verifies
  published visibility, exact text/order and IDs/content after repeated seeding.
- make fmt, make check (105 frontend tests), make integration and make seed passed.
  The live /api/packs endpoint returns Original and NSFW.


## 2026-11-14 - Ad-free MVP roadmap and deployment baseline

Documentation-only change: release order, single-host topology, maintenance policy
and launch gates; no infrastructure provisioned or application behavior changed.
Reviewed current Compose, configuration and operational documentation. git diff
--check passed. make check passed backend/frontend lint, formatting and TypeScript,
then failed in backend seed TestOriginalPack (fixture has 50 prompts). Frontend
unit tests and sqlc drift did not run in that invocation. Track reconciliation in
the plan Backlog. Integration was not run; no schema/store change. Deployment,
restore, capacity and real-device acceptance remain pending.

## 2026-11-14 - CI Original pack expectations

Updated both Docker smoke assertions to expect Original instead of OG (API pack
title and rendered health page). git diff --check passed. make check passed
lint, formatting and TypeScript, then failed at the existing TestOriginalPack
fixture-count mismatch (50 prompts). Frontend tests and sqlc drift did not run;
the full Docker smoke was not run. No schema/store changes.

## 2026-11-14 - Lightsail deployment selection

Updated deployment guidance, M4 release tasks, README and agent instructions for
the selected Lightsail host and planned GitHub Actions releases. Documented
candidate sizing, indicative CAD costs, stopped-instance billing, host operations
and pending provisioning gates. No infrastructure or automation was created.
git diff --check passed. make check passed lint, formatting and TypeScript, then
failed at the existing TestOriginalPack fixture-count mismatch (50 prompts).
Frontend unit tests and sqlc drift did not run. Integration was not run because
this change only updates documentation; deployment acceptance remains pending.

## 2026-11-14 - Namecheap domain planning

Documented planned Namecheap registration/BasicDNS, apex/static-IP mapping,
optional www redirect, Caddy TLS and pending purchase/DNS acceptance. Consulted
Namecheap's official DNS instructions. git diff --check passed. No domain was
purchased, DNS changed or infrastructure provisioned. This documentation follow-up
does not alter executable code; the preceding make check result remains the
existing TestOriginalPack fixture-count failure. No repeat runtime checks run.

## Seed CI repair (2026-11-15)

Updated TestOriginalPack's stale 32-prompt expectation to the current 50-prompt
fixture, separated metadata/count diagnostics and added an explicit eight-player
full-game capacity assertion. Normalized within-pack and cross-pack duplicate
checks remain intact; no content changed. Corrected the README seed count.
`make check` passed through Docker: Go formatting/vet/lint, frontend lint/format,
TypeScript, all Go race/unit tests, 107 frontend tests and sqlc drift checks.
No schema/store changes; integration was not required for this test/docs repair.

## 2026-12-07 - Free test environment (test environment evidence, not production)

Checked the live Vercel + Render + Neon deployment (see docs/DEPLOYMENT.md):
- https://api.sonk.party/healthz returned {"status":"ok","database":"ok"}; /api/packs
  lists Original and NSFW.
- https://sonk.party loads over HTTPS; www redirects with 308.
- CORS preflight from https://sonk.party returned 204 with the matching allow-origin;
  from another origin it returned 403.
- Created a room in one browser tab and joined from a second: the host's lobby
  updated live to 2/8 players, so WSS via api.sonk.party works. A duplicate player
  name was rejected with 409.

Not verified: a full game round, mobile devices, behaviour after Render sleeps
(including the wake-up toast against a real cold start), backups/restore. No
Lightsail gate is satisfied by this evidence beyond HTTPS/WSS and exact-origin checks.

## 2026-12-07 - Deploy workflow (test environment)

`.github/workflows/deploy.yml` ran after CI passed on `master`. The first run
migrated and deployed the backend, then failed at the Vercel build (`spawn pnpm
ENOENT`); PR #2 added pnpm and the second run passed all jobs (gate, migrate,
backend, frontend, smoke). Render tracked the commit through the deploy hook's `ref`.
Afterwards `/healthz` returned ok, the site returned 200, www returned 308, `/api/packs`
listed Original and NSFW, and `POST /api/rooms` from the production origin created a
room. A push to a test branch started only CI: neither Vercel nor Render created a
deployment. Branch protection on `master` requires a PR, `backend`, `frontend`,
`docker-smoke (dev)` and `docker-smoke (prod)`, an up-to-date branch, and blocks force
pushes and deletion, with no admin bypass. Not verified: a browser two-tab game, the
optional `RENDER_API_KEY` path, and a rollback.

## 2026-12-08 - Zinger animations (local Docker stack, not the deployed test environment)

- `make check` exit 0: format, lint, types, 126 frontend tests (was 110; 16 new in
  `zinger-motion.test.tsx` covering reduced motion, no replay on snapshots, reconnect
  skipping, unmount cleanup of timelines/timers/confetti, tie, winner/loser, bonus, final
  scoreboard values and ranks), Go race tests, sqlc drift. `pnpm build` compiled.
- Played a complete three-player game (create, join, answer, vote in both rounds, final
  round, podium, final scores) with a scripted Chromium at 390x844 (touch), 1280x800 and
  390x844 with `prefers-reduced-motion: reduce`. All three finished; the page never
  scrolled horizontally (max overflow 0 px). Screenshots and screen recordings were taken
  and sampled by eye (stickers with hard plates, podium step landing, desktop reveal).
- Layout shift: cumulative layout shift was about 3.0 to 3.3 on phone with this branch and
  2.5 to 2.8 on master with the same script; reduced motion measured about the same, so it comes
  from scene content swapping, not from motion. Not reduced by this change (see Backlog).
- Not verified: winner/loser/bonus/confetti and the drumroll rumble were covered by tests but
  not captured in sampled frames; the real feel of timing, sound sync on real phones or
  Safari/Firefox; screen-reader output; the deployed environment; a page reload on the
  podium (replays by design). One unrelated lobby test failed once under load and passed in
  nine reruns.
- Follow-up (2026-12-08): waiting line and vote status pop in (`pop.tsx`), 128 frontend tests, `make check`
  re-run below. Not re-played in a browser.
- Follow-up (2026-12-08), local Docker, 130 frontend tests, `make check` exit 0 including Go tests:
  final voting now reveals about one second after the last ballot (measured: the clock used to
  jump to 5 and count down); every one of the nine sound effects fired in a real 8-player game
  (round-start 3, select, reveal-answer, reveal-votes, add-points, third, second, drumroll, first)
  and a test guards the full set. Overflow at 390x844: 3 and 6 players have zero vertical scroll in
  every scene; 8 players only the final reveal overflows (144 px before the last padding squeeze,
  not re-measured). 375x667 still scrolls in voting, scoreboard, final voting and final scores
  (up to about 180 px). Desktop at 1280x800 with 8 players scrolls vertically in several scenes
  (not a goal here). Not verified: real devices.

## Search and share metadata (2026-12-11)

- Ran the production build locally and fetched `/`, `/games/zinger`, `/lobby?room=abcdef`, `/health`,
  `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/og` and `/og/zinger` as Googlebot: titles,
  canonicals, robots rules and images were correct. Unknown games and images returned 404.
- Viewed the game page in desktop Chrome and both share images. Live tab titles are covered by tests.
- Custom 404 page: unknown routes and unknown games return status 404 with its content, its
  title and `noindex`; viewed in Chrome at desktop and narrow widths.
- Not verified: the deployed site, Google indexing, and previews in real chat apps.

## Audio settings menu stays open (2026-12-14, #10)

- `make check` exit 0 with 145 frontend tests. The new tests move focus the way browsers do on
  press; the press-inside and outside-touch cases fail on the previous component.
- Scripted the lobby menu in Chromium at 1280x800, Chromium with emulated touch at 320x640 and
  desktop Chrome, before and after. Before, pressing the label, icon or padding closed it; after,
  it stays open. Slider presses (and mouse drags) change the value and keep it open. Outside
  press, the gear and Escape close it, and so does tabbing out on desktop.
- Not verified: Safari (its slider behavior is simulated in a unit test only), Firefox and real
  touch devices.

## Matching music and sound effects rows (2026-12-14, #13)

- `make check` exit 0 with 151 frontend tests, covering separate muting, the saved music volume,
  invalid saved values and unavailable storage.
- Scripted the lobby menu in Chromium at 1280x800, Chromium with emulated touch at 320x640 and
  desktop Chrome: icons, labels and sliders share columns, the menu stays within a 320 px
  viewport, and the music volume survives a reload. The #10 open/close checks still pass.
- Not verified: Safari, Firefox, real touch devices, screen-reader output and listening.

## Home help modal (2026-12-14)

- Local Docker stack with scripted Chromium (reduced motion) at 390x844, 375x667, 320x568, 667x375
  and 1280x800: the "?" icon opened the modal by keyboard, Tab and Shift+Tab stayed inside, arrow
  keys scrolled it, Escape and the close button returned focus to the icon, and the typed name and
  room code survived on both entry steps. No horizontal overflow.
- The icon was absent on `/lobby?room=CODE`, after `/?room=CODE` redirected, and inside a room; it
  returned after leaving the room.
- On the room-code step at 375x667 and smaller, the icon overlaps the card's empty top-right corner
  by about 10 to 30 px and covers no control.
- Not verified: Safari, Firefox, real phones and screen-reader output.
- Later the same day the Zinger section and link were removed and the backdrop changed to a
  near-black fade. Rechecked in Chromium at 320x568, 390x844 and 1280x800 with motion on: the
  backdrop fades in and out, the modal fits without scrolling, Tab stays on Close, and Escape
  returns focus to the icon. Reduced motion was not rechecked.

## Slim in-game header (2026-12-14, #36)

- Rendered the real lobby and game UI in headless Chromium with a mocked socket and fixtures (8
  players, 12-character names, 45-character answers, a 77-character prompt); no real game was played.
- Header space above the content on phones: 136 px before, 44 px after. The final reveal at 390x844
  overflowed by 280 px before and 0 after. If every row has a four-line answer it still overflows
  by 48 px.
- At 375x667 final voting (109 px), the final reveal (172 px) and final scores (133 px) still
  scroll; Submit votes and Return to lobby were reachable. All other phases fit.
- The round text changed once per round change, entrances still moved, and nothing moved with
  reduced motion. Not verified: real devices, mobile browser toolbars, screen-reader speech.

## Purge closed rooms and player names (2026-12-14, #16)

- `make integration` exit 0. `TestPostgresPurgeDeletesClosedRoomsAndPlayerNames` saves a closed
  room with two players and an open room against real Postgres, then purges with a fake clock:
  at 23 hours both are kept; at 25 hours the closed room and both names are gone, the open room
  and its player remain, and the purged code can be saved again.
- Unit tests with a fake clock and store cover the 24-hour cutoff, batches of 500 that stop at
  a short batch, the 20-batch cap per run, stopping on an error, the purge at start and on each
  interval, and count-only log lines.
- `make check`: Go lint, tests and sqlc drift passed. The frontend suite failed twice on an
  unrelated podium animation test under load from parallel stacks; that file passed alone.
- Neon settings read through its API on 2026-12-14: `history_retention_seconds` 21600 (6 hours),
  one branch, no snapshots.
- Reviewed every backend log call: none logs names, answers, votes, codes or tokens.
- Not verified: the purge on the deployed Render backend (it runs after the next release).

## Podium after a page reload (2026-12-14, #37)

- Local Docker stack, headless Chromium. Three scripted players played a full game over the
  real API; the browser took over one player's session during the final reveal.
- Before the fix: after the ceremony ended, a reload showed "The podium" again (replayed).
- After the fix: the first load played from "Here come your champions…"; a reload about 2.6 s
  in resumed at "And your winner is…" with third and second already standing; a reload after
  the ceremony showed "Final scores" directly.
- Regression tests: Go `TestGameOverViewCarriesEndTime` (both ways a game ends), protocol
  mirror tests, and frontend reload tests (mid-ceremony, after it, server clock far from the
  local clock, and a later game playing in full). The two reload tests fail without the fix.
- Not verified: sound and confetti by ear and eye (covered by tests), real phones, Safari and
  Firefox.

## Layout shift on phase changes (2026-12-14, #38)

- Method: `scripts/measure-cls/measure.mjs` plays a real local game (Docker stack, dev frontend)
  with three Playwright Chromium players: 390x844, 375x667, and 390x844 with reduced motion.
  Each page records `layout-shift` entries (excluding `hadRecentInput`, reported separately)
  and the scene shown, and the script sums shift per phase change and lists the moved elements.
- Cause: the page centres its content vertically, so every scene of another height moved the
  whole game card, its buttons and inputs included; the voting clock also pushed the answers
  down about 90 px when voting opened.
- One game before (total CLS per player, excluding input): 390x844 1.69, 375x667 2.75.
  Worst transitions before: reveal -> voting 0.41, answering -> voting 0.35,
  reveal -> podium 0.15, reveal -> scoreboard 0.11, all moving controls except the last.
- Final measurement after rebasing on `dev`, including the podium column and keyed
  final-scores fix: `node measure.mjs --runs 2 --sources`, two full games. Worst CLS of each
  phase change per player, run 1 / run 2 (target at most 0.1):

  | Phase change | 390x844 | 375x667 | 390x844 reduced motion |
  | --- | --- | --- | --- |
  | lobby -> intro | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |
  | intro -> answering | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |
  | answering -> voting | 0.000 / 0.000 | 0.000 / 0.000 | 0.006 / 0.006 |
  | voting -> reveal | 0.001 / 0.001 | 0.001 / 0.001 | 0.001 / 0.001 |
  | reveal -> voting | 0.000 / 0.000 | 0.000 / 0.000 | 0.006 / 0.012 |
  | reveal -> scoreboard | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |
  | scoreboard -> intro | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |
  | answering -> final-voting | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |
  | final-voting -> reveal | 0.001 / 0.001 | 0.002 / 0.002 | 0.001 / 0.001 |
  | reveal -> podium | 0.001 / 0.001 | 0.002 / 0.002 | 0.001 / 0.001 |
  | podium -> lobby | 0.000 / 0.000 | 0.000 / 0.000 | 0.000 / 0.000 |

  Every phase change met the target (worst 0.012), and no control moved in any phase change.
- Whole-session totals, run 1 / run 2: 390x844 0.107 / 0.177, 375x667 0.100 / 0.100, reduced
  motion 0.115 / 0.123. Nearly all of it is room entry and lobby, which are not phase changes:
  the entry form appearing (up to 0.086) and entry -> lobby (up to 0.109, 390x844 run 2), both
  moving controls. Logged in the plan's Backlog.
- `make check` passed after the rebase (gofmt, go vet, golangci-lint, race tests; ESLint,
  Prettier, tsc, 186 frontend tests; sqlc drift).
- Not verified: real phones, Safari, Firefox, 8 players, and the production build (measured
  against the dev server).

## Accessibility scan and keyboard pass (2026-12-14, #21)

- Method: `scripts/a11y-scan/scan.mjs` against the local Docker stack (dev frontend), Chromium
  via Playwright. axe 4.14.1 with the `wcag2a`, `wcag2aa`, `wcag21a` and `wcag21aa` tags (the
  Next.js dev indicator excluded). `node scan.mjs --frontend <url>`; exits 1 on any violation or
  failed check.
- Scanned, at 390x844 and 1280x800: `/`, the help modal, the room-code card, `/games/zinger`,
  `/privacy`, `/terms`, the 404 page and the footer on each. In a real game with three players
  (desktop keyboard-only owner, 390x844 phone, 390x844 phone with reduced motion) and a fourth
  who is kicked: the owner's lobby, the guest's Lobby, Room and Game tabs, the audio menu open
  on both sizes, and every Zinger phase once per player: answering, answers submitted, voting,
  reveal, round scores, final voting, podium and final scores. 46 or 47 axe scans per run
  ("answers submitted" is only seen when a player finishes before the others).
- axe: **no violations** in any scan, before or after the fixes.
- Keyboard (scripted): Tab order walked on home, room-code card, owner lobby and final scores,
  each stop checked for a visible focus change and for not being hidden or inside
  `aria-hidden`/`inert`, and the order cycles (no trap). The help modal opens with Enter, keeps
  Tab and Shift+Tab inside, closes with Escape and returns focus to "?". Enter on the name moves
  focus to the room code; Back returns it. Mobile lobby tabs move with the arrow keys. Avatar
  change, kick and Start game by keyboard. Audio menu: Enter opens, Tab reaches the sliders,
  arrows change the volume, clicks on the "Sound effects" label and a slider keep it open (#10,
  Chromium), Escape closes and returns focus to the gear, tabbing out closes. The owner played
  the whole game by keyboard only: answers, head-to-head votes (Space), final votes, Return to
  lobby.
- Found and fixed (each with a unit test that fails without the fix):
  - Enter in an answer box did nothing (it was not in a form); it now submits.
  - Submitting an answer removed the focused control with it and dropped focus to the page; focus
    now moves to the next answer box.
  - Kicking a player dropped focus to the page with the removed Remove button; focus now moves to
    the players panel.
  - Phase changes were silent to screen readers apart from round changes; a hidden live line now
    announces each phase once.
  - The countdown's per-second `aria-label` was on a role-less `<span>` (a name on a generic
    element); it is now `role="timer"`, which is never announced on its own.
- Live regions over a full game, after the fixes: 44 to 47 text changes per player, at most 9 in
  any 10 seconds, when the scripted players all answer within a second of each other; the podium
  reveal makes 6 in 5 seconds. The clock never appears in a live region.
- Final run after rebasing on `dev` (with #65): 46 scans, no violations, 68 of 68 checks passed.
- Reduced motion: no element moves (transform) once each scene settles for the reduced-motion
  player; the same check sees motion for the other phone, so it does detect it.
- `make check` passed after the rebase (gofmt, go vet, golangci-lint, race tests; ESLint,
  Prettier, tsc, 192 frontend tests; sqlc drift).
- Not verified: real screen readers (VoiceOver on iOS, NVDA), Safari and Firefox, Windows
  forced colors (headless Chromium only emulates the media query), the production build. At
  200% zoom on a 1280 px window the audio gear overlaps the lobby's "Game" tab (still usable).
  These are in the plan's Backlog.

## Rename Zinger to sonk (2026-12-14, #71)

- `make check` passed (gofmt, go vet, golangci-lint, race tests; ESLint, Prettier, tsc, 194
  frontend tests; sqlc drift, no query changes). `make integration` passed, including the new
  `TestSonkGameIDMigration`: in a private schema it applies platform migrations 1 to 8, writes
  rooms and usage records as `zinger`, applies `00009_sonk_game_id.sql`, checks that rooms and
  usage records now say `sonk`, that the old backend's `SaveRoom`/`StartUsageGame` with `zinger`
  is still accepted after the migration and new rooms default to `sonk`, that re-running it
  tidies those rows, and that Down then Up round-trips the rows and the column default.
- Local Docker stack (isolated project, ports 8484/3484) after `make seed`: `/games/sonk` 200
  with title "sonk — The funny-answer party game | sonk.party"; `/games/zinger` and
  `/og/zinger` answer 308 to `/games/sonk` and `/og/sonk`; `/og/sonk` is a PNG; the sitemap
  lists `/games/sonk` and no `zinger` URL; `/sonk/logo.png`, `/sonk/players/1.png`,
  `/audio/songs/sonk/gameplay.mp3` and `/audio/sound-effects/sonk/select.mp3` load.
- `scripts/a11y-scan` played one full three-player game on that stack (including
  `/games/sonk`): 44 axe scans with no violations, 68 of 68 checks passed. Afterwards the
  platform database held `rooms.game_id = 'sonk'` and one finished `usage_games` row for `sonk`.
- `git grep -i zinger` afterwards finds only the redirect and its test, the new migration and
  its test, the legacy game database name (`database.GameDatabase`), applied migrations,
  historical DECISIONS/VERIFICATION/PLAN text and the rename notes.
- Not verified: the production build and the deployed environment (the release runs the
  migration on Render).

## 2026-12-14 - Reconnects keep the seat through outages

- Root cause: on a reload, `room-lobby.tsx` cleared the saved session after any failed HTTP
  reconnect except 429, so a 503, network error, timeout or non-JSON proxy page looked like an
  expired room. The socket also gave up after three retries (6 seconds), and the backend closed
  with 1008 ("session ended") when it could not load the catalog.
- Now only 404/401 and close 1008 clear the session; everything else keeps it and retries
  (1, 2, 3 s, then every 5 s, up to 90 s) behind a "Reconnecting…" state, then offers
  Try again / Return home. Decision and the 90-second reasoning in DECISIONS.md.
- Tests that fail without the fix: Go `TestSocketAuthCloseStatus` (1013 when the catalog is
  unavailable, 1008 for a wrong token or missing room, and the seat still subscribes
  afterwards); frontend reload tests for 503 (HTML body), `TypeError`, `TimeoutError` and 502
  retrying with the same token, 429 honouring `Retry-After`, a waking server that then answers
  404, the 90-second give-up with Try again, and a 403 that stops at once and Return home; a
  socket test that keeps retrying through a minute of 1006 and clears on a later 1008. The
  two socket give-up tests and the 429 reload test now assert the new schedule. 404 and 401
  clearing tests (which also pass on the old code) and `reconnect.test.ts` guard the policy.
- `make fmt` and `make check` passed (gofmt, go vet, golangci-lint 0 issues; ESLint, Prettier,
  tsc; Go race tests; 213 frontend tests; sqlc drift).
- Browser (Playwright Chromium, isolated stack `socparty-reconnect` on ports 3383/8383):
  - Lobby, `docker compose stop backend` for 24 s: the footer showed "Reconnecting…", no
    Reconnect button or error toast, and the session stayed saved for the whole outage. After
    `start`, the restarted backend had no room; the next try got 1008 and the client returned
    home with "Your room session ended", session cleared.
  - Lobby, `docker compose pause backend`, then reload: the recovery card showed "Reconnecting
    to room YQS3SZ…" while requests hung and timed out, session kept. After `unpause` (35 s),
    the client rejoined the same room as the same player within 3 s with a rotated token.
- Not verified: a real phone switching networks, the Render free host's actual cold start,
  and the 90-second give-up in a browser (covered by unit tests with fake timers).

## Render capacity rehearsal (2026-12-15, #24)

Question: how many players can the Render free instance serve, and what should the socket
caps be? Answer: CPU runs out first. The socket defaults are now 320 total, 80 per client and
128 pending (were 2560, 320 and 512). Decision in DECISIONS.md; settings in
[DEPLOYMENT.md](DEPLOYMENT.md#connection-limits).

**Render free resources.** Render's [free docs](https://render.com/docs/free) give
"0.1 CPU / 512 MB RAM", sleep after 15 minutes without inbound traffic, and about a minute to
spin up; [pricing](https://render.com/pricing) lists 512 MB. Render's own metrics for
`soc-party-api` report a memory limit of 512 MiB and a **CPU limit of 0.15** (read
2026-12-15). The defaults assume the documented 0.1.

**Tool.** `backend/cmd/loadtest` (Go, no new dependency; it reuses the backend's protocol types
and `github.com/coder/websocket`). It ramps through cumulative room counts. Each room is one
`POST /api/rooms` and seven `/join`s, then one WebSocket per player that authenticates, pings
every 20 seconds like the web client, and every 10 seconds sends a probe the server refuses
with an error before any database work (`kick_player` on yourself), so the probe's round trip
measures the room actor and the network. `-save-probe` instead changes the avatar in a lobby,
which includes one database save. With `-play`, every room plays sonk continuously: the owner
starts when all 8 are connected (`-start-jitter` spreads starts), players think 3 to 12
seconds, send three drafts 300 ms apart and submit, vote after voting opens and submit final
picks, and the owner returns to the lobby after game over. Names are `load01` to `load08`. At
the end every player sends `leave_room`, seats whose socket was refused are reconnected and
left, and each room must then answer 404 to a reconnect. It stops the ramp when a step's probe
p95 or error rate passes `-max-p95` / `-max-error-rate`.

**Local setup.** The `prod` image built from this branch ran as its own container
(`sonk-loadtest-backend`) on the Compose network with `--cpus` and `--memory 512m
--memory-swap 512m`, against a separate `loadtest` platform database on the shared Postgres
(dropped afterwards). `CLIENT_IP_HEADER` was unset, so the per-client limits were off and one
driver could act as every player; no setting was raised. The driver ran unthrottled in a
container on the same network. CPU and memory come from `docker stats` every 4 seconds
(Docker's CPU % is of one core; ×0.01 gives CPU). Two models:

- **A, worst case:** `--cpus 0.1`, games in all new rooms start together, local database
  (about 0.1 ms away).
- **C, Render-like:** `--cpus 0.15 --cpuset-cpus 0,1` (two visible cores, so the pgx pool has
  its minimum of 4 connections), 1 ms added to every packet to the database with `tc netem`
  (a save then took 24 ms locally against 17 ms extra on Render, see below), and game starts
  spread over 60 seconds.

Each step was held 60 to 90 seconds. Probe latency is over the hold; join and connect cover
that step's new rooms.

A, 0.1 CPU, every room playing, starts together:

| Rooms | Sockets | CPU avg | Memory | Probe p50 / p95 / max | Join p95 | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| 8 | 64 | 0.031 | 14 MiB | 0.8 / 2.0 / 67 ms | 6 ms | 0 |
| 16 | 128 | 0.036 | 19 MiB | 0.7 / 1.7 / 228 ms | 9 ms | 1 |
| 32 | 256 | 0.073 | 28 MiB | 0.6 / 72 / 1023 ms | 18 ms | 1 |
| 64 | 512 | 0.090 (at the limit) | 49 MiB | 4.5 / 1136 / 7266 ms | 54 ms | 2 |
| 128 | 1024 | 0.100 (at the limit) | 86 MiB | 89 / 19310 / 37290 ms | 852 ms | 5 |

At 64 rooms the 32 games that started together pushed p95 to 3.9 seconds for about 20
seconds before it settled near 60 ms. At 128 the ramp itself took 3 minutes and latency kept
growing: **this is where it breaks**. The few errors are all `rate_limited` answers to a bot
draft sent within 100 ms of another, not server failures.

A, 0.1 CPU, lobbies only (ping and probe, no games):

| Rooms | Sockets | CPU avg | Memory | Probe p50 / p95 / max | Errors |
| --- | --- | --- | --- | --- | --- |
| 32 | 256 | 0.023 | 27 MiB | 0.7 / 1.3 / 5 ms | 0 |
| 64 | 512 | 0.042 | 44 MiB | 0.7 / 1.4 / 129 ms | 0 |
| 128 | 1024 | 0.062 | 79 MiB | 0.5 / 1.2 / 144 ms | 0 |
| 192 | 1536 | 0.078 | 104 MiB | 0.4 / 109 / 879 ms | 0 |
| 256 | 2048 | 0.092 | 136 MiB | 0.5 / 315 / 1255 ms | 0 |

About 60 KB of memory per socket. The probe sends twice the web client's idle traffic, so real
lobbies cost less. Memory never mattered.

C, Render-like, every room playing, starts spread:

| Rooms | Sockets | CPU avg | Memory | Probe p50 / p95 / max | Join p95 | Errors |
| --- | --- | --- | --- | --- | --- | --- |
| 16 | 128 | 0.048 | 16 MiB | 0.6 / 1.3 / 62 ms | 25 ms | 0 |
| 32 | 256 | 0.068 | 27 MiB | 0.5 / 1.7 / 97 ms | 48 ms | 0 |
| 40 | 320 | 0.081 | 32 MiB | 0.5 / 1.3 / 100 ms | 30 ms | 0 |
| 48 | 384 | 0.090 | 36 MiB | 0.5 / 3.9 / 175 ms | 26 ms | 0 |
| 64 | 512 | 0.104 | 44 MiB | 0.4 / 3.5 / 145 ms | 39 ms | 1 |
| 96 | 768 | 0.102 | 62 MiB | 0.3 / 25 / 298 ms | 146 ms | 0 |
| 128 | 1024 | 0.142 (at the limit) | 80 MiB | 0.4 / 67 / 1121 ms | 69 ms | 11 |

(Selected steps: 16 to 64 from one run, 96 and 128 from a second that started at 64 rooms;
the 24- and 80-room steps were in line.) Model C holds
twice as many rooms as A, because it has half again as much CPU and games do not start
together; 128 rooms reached its limit.

**New defaults, model A.** The rebuilt image with no socket settings, 0.1 CPU, 40 rooms
whose games all started together: 320 sockets, CPU 0.078 on average, probe p95 25 ms (one
10-second window reached 109 ms, max 583 ms), no errors besides one bot `rate_limited`. A 41st
room was created and joined over HTTP, but all 8 of its sockets were refused before the
upgrade, as designed.

**Live check on Render** (`https://api.sonk.party`, origin `https://sonk.party`, from one home
connection within the normal per-client limits; no forwarded headers were sent):

- Wake-up: the service was asleep (no metrics in the previous hour). The first `/healthz`
  answered 200 after **12.4 seconds**; Render's log shows the server starting 5 seconds
  after the request. The next request took 0.13 seconds.
- Run 1, 1, 3 and then 6 rooms of 8 playing (48 sockets), 2 minutes each: probe p50 39 to
  41 ms throughout (the network round trip from the test machine); p95 47 ms with 1 and 3
  rooms and 131 ms with 6 (max 264 ms). Create p50 66 to 111 ms, join 62 to 65 ms, socket
  connect and first state 228 to 233 ms (TLS and upgrade). No errors, no restart, no app log
  lines. Render metrics: CPU 0.001 to 0.019 against the 0.15 limit, memory 3 to 11 MB.
- Run 2, 4 lobbies of 8 (32 sockets) with `-save-probe`, 2 minutes: a save's round trip p50
  57 ms and p95 72 ms (max 312 ms), so a save on Render and Neon adds about 17 ms to the
  40 ms network round trip. No errors.
- The 6 rooms with games in run 1 show the same CPU per room as model C (about 0.002 to
  0.003 at that size, mostly fixed cost), so the local model is realistic and, against the
  documented 0.1 CPU, conservative. The higher tail with 6 rooms comes from saves queueing in
  each room's actor, not from CPU (logged in the plan's Backlog).
- Clean-up: all 10 live rooms were left; the `party` database on Neon shows all 10 rooms
  created 17:13 to 17:22 UTC as `closed` (read-only query). Their rows go with the 24-hour
  purge. The 6 games started in run 1 are in the anonymous
  `usage_games` and `usage_hours` totals for 2026-12-15 17:00 UTC; ignore that hour when
  reading usage.

Not verified: the Render instance under its CPU limit (the live check stayed under 15% of it
by design), behaviour when Render throttles a burst, and Neon's free compute under many
rooms. Repeat the live part only within the per-client limits, never with forged
client-address headers.

### Repeat the rehearsal

From `backend/`, with the Compose `db` running and migrated:

```sh
docker build --target prod -t sonk-loadtest-backend:local .
docker run -d --name sonk-loadtest-backend --network sonk-party_default \
  --cpus 0.1 --memory 512m --memory-swap 512m \
  -e DATABASE_URL='postgres://USER:PASSWORD@db:5432/loadtest?sslmode=disable' \
  -e ALLOWED_ORIGINS=http://loadtest.local sonk-loadtest-backend:local
docker run --rm --network sonk-party_default -v "$PWD":/src -w /src golang:1.27.3-bookworm \
  go run ./cmd/loadtest -api http://sonk-loadtest-backend:8080 -origin http://loadtest.local \
  -steps 8,16,32,64 -hold 60s -play
docker stats sonk-loadtest-backend   # in another terminal
```

Create the `loadtest` database first and run `/app/migrate` from the image against it, so
test rooms stay out of the development data. `go run ./cmd/loadtest -h` lists every flag.
Remove the container and database afterwards.

## 2026-12-25 - Forgery prototype (#94)

Run on a development machine, not in the Compose stack: Go 1.27.5, Node 22, a local PostgreSQL
and the backend and `next dev` as plain processes.

- Backend: `gofmt`, `go vet`, `golangci-lint` 2.14.0 and `go test -race ./...` pass, and so do the
  integration tests against real PostgreSQL. sonk's tests pass unchanged except for one
  prompt literal that now names its fields.
- Frontend: lint, format, types, all tests and a production build pass.
- Engine tests cover full games with 3 to 8 players, every scoring row and edge case in
  [games/forgery.md](games/forgery.md), leaving and reconnecting in each phase, and that a view
  before the reveal holds no `real`, `authors`, `votes` or `points`.
- A full four-player game in Chromium (three at 390x844, one at 1280x800): lobby selection, a
  reload while answering, a fake that matched the real answer, a target who left, the podium and
  the return to the lobby. No console errors. None of the 172 `game_state` messages held reveal
  data before a reveal.
- One round with eight players, 12-character names and 45-character answers at 390 px wide: no
  horizontal scrolling. Voting fits without scrolling; with the longest question the reveal was
  12 px taller than the screen.
- `cmd/loadtest -play` with two eight-player sonk rooms on the new runtime for 25 seconds: no
  errors.

Not verified: a playtest with real people, real phones, screen readers, and a target who runs
out the 60-second clock in a browser (covered by engine tests).

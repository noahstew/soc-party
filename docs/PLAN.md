# Plan

## How to use this file
One focused task per diff; the requested MVP foundation spans four ordered commits. Follow milestone order; tick only verified work. Put discoveries in
Backlog, ideas in Parking lot. Refine later milestones when reached. Never begin M1 as part
of the bootstrap. Completion evidence lives in docs/VERIFICATION.md.

## Current milestone: M4, Ad-free playtest MVP

M0 and M1 are verified. User authorized M1 and MVP persistence design on 2026-11-07.
The requested four-stage foundation is implemented and verified. M2 gameplay and selected-pack retrieval are authorized on 2026-11-10.
M2 is complete. The 2026-11-14 request authorizes deployment preparation for the existing ad-free game. Follow the ordered M4 tasks; accounts, ads and additional games are deferred. Keep one focused task per diff.

A free Vercel + Render + Neon test deployment (domain and DNS on Cloudflare) has been
live since 2026-12-07 for demos and feedback; see docs/DEPLOYMENT.md. AWS Lightsail
remains the intended production host (one Compose host, GitHub Actions releases) but
is deferred until after the demo and feedback sessions. Final size/region and total
budget remain pending. No Lightsail provisioning is authorized by documentation alone.

On 2026-12-14 the owner also authorized anonymous hourly usage and game totals (#35), to
be live before any marketing, and the private dashboard that shows them (#29). This does
not authorize third-party analytics, campaign tracking or recognizing returning people.

## Milestones

### M0, Bootstrap [status: done]

**Goal:** Prove the development and verification wiring.

**In scope:** Docs, container scaffold, schema/sqlc/seed, health/packs page, tests and CI.

**Out of scope:** All game/platform features and infrastructure.

**Tasks:**

- [x] Write agent instructions and planning docs
- [x] Scaffold containers, Make commands, CI and PR template
- [x] Generate store from goose schema and add idempotent original seed
- [x] Build health/packs API and status page
- [x] Add unit/integration tests and static checks
- [x] Run all acceptance checks and record real results

**Tests required:** Go config/handler table tests, database migrations/queries/seed integration, page success/error tests, Docker smoke and prod-like non-root checks.

**Done when:** All acceptance checks in docs/VERIFICATION.md pass, docs match files, then set current milestone to M1.

### M1, Rooms and lobby [status: done]

**Goal:** Create, join and manage a room from individual browsers.

**In scope:** Room lifecycle, WebSocket envelope, lobby, owner controls, reconnect and expiry.

**Out of scope:** Game phases, scoring, accounts, ads.

**Tasks:**

- [x] Define typed Go protocol envelope and mirrored TS types; validate size/type/origin limits
- [x] Implement CSPRNG codes and room registry with one actor/channel per room
- [x] Add create/join HTTP intents and minimal mobile lobby with one socket per tab
- [x] Add owner settings, start eligibility and kick with explicit authorization
- [x] Add reconnect token issuance, rotation/expiry and identity recovery policy
- [x] Add disconnect grace, room expiry and bounded connection cleanup

**Tests required:** Protocol decoding/invalid input; room-code collision; race-tested actors; unauthorized controls/kick; per-player lobby projections; reconnect abuse/expiry; fake-clock cleanup; browser lobby integration.

**Done when:** Two independent browsers create/join, owner can kick, valid reconnect restores identity, expired rooms disappear, race and check suites pass.

### M2, sonk engine and UI [status: done]

**Goal:** Play the three-round original answer-and-vote game specified in docs/games/sonk.md.

**In scope:** Pure engine, selected-pack retrieval through sqlc, protocol, room lifecycle,
mobile player views, privacy and full-game verification. No game/result persistence.

**Out of scope:** Accounts, ads, sound, user content, spectators and infrastructure.

**Ordered tasks (one focused commit each):**

- [x] 1. Specify rules, tunables, state machine, architecture and ordered plan
- [x] 2. Engine config/types, initialization, prompt selection and matchup assignment
- [x] 3. Answer submission/drafts, deadlines, early completion and promotion
- [x] 4. Head-to-head votes, reveals, scoring and forfeits
- [x] 5. Two-round loop, multipliers and round scoreboards
- [x] 6. Final round, idle close, zero-eligible voters and game over
- [x] 7. Per-player projections and explicit privacy tests
- [x] 8. Validated Go protocol, TS mirror and docs/PROTOCOL.md
- [x] 9. Room/module registration, provider, single game timer, reconnect/leave,
  owner return to lobby and full-game WebSocket bot test
- [x] 10. Frontend snapshot handling, countdown, container and answering views
- [x] 11. Frontend head-to-head voting/reveal and round scoreboard
- [x] 12. Frontend final voting/reveal, podium and return to lobby
- [x] 13. Hardening, final checks/integration, clean-stack smoke and accurate docs

Tests ship with each behavior task: deterministic seeded/fake-time rules, N=3..8
assignment/simulation, scoring, forfeits, invalid intents, disconnects, privacy,
protocol, fixture-based accessible UI and a short-timer multi-client full game.

**Done when:** make check and integration pass, disposable clean-stack build works,
full three-round gameplay and forfeits are verified, no repeats/leaks, docs match code.
Record actual verification in docs/VERIFICATION.md; then advance the milestone.

### M3, Official pack in the DB [status: incorporated into M2]

The 2026-11-10 request moves selected-pack prompt loading and deterministic sampling
into M2. Catalog, selections and seed already exist. M2 tasks 2 and 9 deliver the
remaining runtime retrieval/sampling with sqlc and integration coverage; do not mark
M3 complete before those checks pass. No separate in-memory prompt implementation.

### M4, Ad-free playtest MVP [status: in progress]

**Goal:** Invited groups complete the existing sonk on individual devices over
HTTPS. Current gameplay, official packs, guest identities and room controls define
MVP feature scope. No new game features are required before test plays.

**In scope:** Single-host deployment preparation, TLS, secrets, release/rollback,
backups, basic monitoring, resource-limit review and real-device acceptance.

**Out of scope:** Accounts, ads, payments, community prompts, another game,
horizontal scaling, seamless room recovery and a full managed AWS stack.

**Ordered tasks (one focused diff each):**

- [x] 1. Revise release order; document topology, restart/recovery policy,
  deployment gaps and acceptance gates (2026-11-14).
- [x] 1a. Interim: free test deployment for demos and feedback (Vercel frontend,
  Render backend, Neon Postgres, Cloudflare domain/DNS) is live (2026-12-07).
  Migrations run by hand; evidence in docs/VERIFICATION.md. Tasks 2 to 7 below
  describe the deferred Lightsail production plan.
- [ ] 2. Add deployment-specific Compose and HTTPS proxy configuration: production
  images, one backend, private application/database ports, persistent database/TLS
  storage, explicit production secrets and exact allowed origin. Preserve dev setup.
- [ ] 3. Review public admission/resource limits and sensitive-data logging; fix
  demonstrated launch blockers with regression tests. Define initial concurrent
  room/player targets and bound excess work.
- [ ] 4. Add GitHub Actions image publication and manual, serialized Lightsail
  releases plus migration/seed, rollback and backup/restore procedures;
  rehearse both databases on disposable data. Document maintenance and room loss.
- [ ] 5. Establish health/log monitoring, disk/backup checks and a tester feedback
  workflow; record a short multi-room capacity rehearsal.
- [ ] 6. Run make check, make integration, production build and clean-stack smoke;
  verify full games, invitations, reconnect, disconnect/forfeit, pack choices and
  audio controls across independent mobile/desktop browsers.
- [ ] 7. Confirm Lightsail size/region, total budget and Cloudflare DNS
  access; provision the reviewed
  configuration, verify HTTPS/WSS and operational procedures, then invite testers.

**Done when:** Deployment gates in docs/DEPLOYMENT.md have recorded evidence;
players complete games on the deployed site; the operator can observe failures,
restore content and release with a documented maintenance policy. Local checks
alone do not constitute a deployment or a completed playtest.

### M5, Accounts [status: not started]

**Goal:** Optional registered identities with guest play intact.

**In scope:** Registration/login, secure account sessions, guest upgrade.

**Out of scope:** Social login, payments.

**Tasks:**

- [ ] Decide password/session security policy and threat model
- [ ] Add users/sessions migrations and generated queries
- [ ] Implement account endpoints and UI with guest regression coverage

**Tests required:** Password/session expiry, CSRF/origin defenses, rate limits, guest compatibility.

**Done when:** Users register/login/logout securely; guests can still play without an account.

### M6, User-submitted prompts [status: not started]

**Goal:** Support moderated original community content.

**In scope:** Submission, moderation status, reports and restricted moderation queue.

**Out of scope:** Unmoderated public publishing.

**Tasks:**

- [ ] Refine ownership/moderation schema and policies
- [ ] Build submission/report API and UI
- [ ] Build authorized moderation queue and audit coverage

**Tests required:** Authorization, publication filtering, abuse limits and status transitions.

**Done when:** Approved content is playable; unapproved content stays private; reports reach moderators.

### M7, AdGate [status: not started]

**Goal:** Gate eligible admission behind an interchangeable provider.

**In scope:** Mock then real provider, consent, failure policy.

**Out of scope:** Ads during rounds.

**Tasks:**

- [ ] Define provider/consent and regional behavior
- [ ] Integrate mock admission with join and reconnect
- [ ] Select real provider and add verified completion integration

**Tests required:** Consent declined, provider failure, forged completion, reconnect and no mid-round interruption.

**Done when:** Admission honors consent/provider policy without interrupting active rounds.

### M8, Second game [status: prototype built]

**Goal:** Validate reusable platform boundaries.

**In scope:** Original Imposter-style module; targeted platform fixes.

A prototype of Forgery (#94) was built 2026-12-25, ahead of M4's remaining tasks, at a
contributor's request and after the repository owner's go-ahead on the issue. Whether it
replaces the Imposter-style game here is still the owner's decision.

**Out of scope:** Large unrelated refactors.

**Tasks:**

- [x] Refine original rules and privacy model ([games/forgery.md](games/forgery.md))
- [x] Implement deterministic module and per-player UI
- [x] Remove demonstrated platform leaks with regression tests
- [ ] Playtest Forgery with a real group and adjust its rules, points and times
- [ ] Owner: decide whether Forgery replaces the Imposter-style game, and whether it may be
  released. A `dev` -> `master` release shows it in every lobby
- [ ] Owner: trademark check for the name, and review the "About You" prompts (SAFETY)
- [ ] Before promoting it: logo, `games/catalog.ts` entry (page, share image, sitemap), audio
- [ ] Record each pack's game in the game database, then move Forgery's pack there

**Tests required:** Role secrecy, deterministic rounds, disconnects and both-game platform regressions.

**Done when:** Both games use the same room/connection machinery without game-specific platform branches.

### M9, AWS scaling and managed infrastructure [status: not started]

**Goal:** Evolve the M4 single-host deployment when measured demand justifies managed AWS services or multiple backend processes.

**In scope:** IaC, CI/CD, observability, load testing and multi-process design.

**Out of scope:** Blocking M4 playtests on managed services or horizontal scaling.

**Tasks:**

- [ ] Choose topology, room routing and recovery policy
- [ ] Add reviewed AWS IaC and staged CI/CD
- [ ] Add dashboards, alerts, backups and restore drills
- [ ] Load test and implement measured scaling needs

**Tests required:** Deploy/rollback, migration compatibility, drain/reconnect, load, backup restore and routing failure.

**Done when:** Staging/production deploy repeatably with measured capacity, monitoring and documented recovery.

### M10, Polish [status: not started]

**Goal:** Improve player experience and accessibility.

**In scope:** Sound, animation, accessibility and Playwright E2E.

**Out of scope:** New game scope.

**Tasks:**

- [ ] Audit mobile/keyboard/screen-reader experience
- [ ] Add optional sound/motion with preference controls
- [ ] Add critical multi-browser E2E flows

**Tests required:** Accessibility, reduced motion, audio controls, responsive layout and multi-client E2E.

**Done when:** Core flows are accessible and E2E-tested with documented browser support.

## Backlog

- [x] Add CI/CD on `master` (2026-12-07; workflow in `.github/workflows/deploy.yml`) that runs migrations and seeds against the test
  environment (Render's free plan has no pre-deploy step; currently manual).
- [ ] Run a full-game playtest on phones against the test environment, including
  behaviour after Render sleeps (not yet verified).
- [x] Verify the podium ceremony after a full page reload: `game_over` has no server
  deadline, so a reload (unlike a socket reconnect) replays it from the start (found 2026-12-08).
  Confirmed in a browser and fixed 2026-12-14 (#37): `game_over` now carries `endedAtMs`.
- [x] Investigate layout shift during phase changes: a three-player phone run measured
  cumulative layout shift of about 2.5 to 3.3 on both master and this branch, from scenes
  swapping content, not from the new transform-only motion (found 2026-12-08).
  Fixed 2026-12-14 (#38): the game hangs from the top with fixed slots for its controls.
  Two measured games: every phase change at most 0.012, and no control moved.
- [x] Owner: screen-reader pass with real VoiceOver (iOS Safari) and NVDA (Windows, Chrome or
  Firefox) over a full game (#21). Listen for: phase lines announced once, the countdown never
  announced unprompted, the room-entry card flip keeping focus, and whether names on plain
  elements are read (room code `<p>`, "N people connected", "Players (n/8)", podium "Place N").
  `scripts/a11y-scan` cannot hear a screen reader (found 2026-12-14).
  Owner decision (2026-12-15), not planned: the automated scan and keyboard pass are enough
  for launch; revisit if players report a barrier (#21).
- [x] Owner decision (2026-12-14): no longer-timer option (WCAG 2.2.1 Timing Adjustable).
  Real-time competitive games fall under its exception (#21).
- [x] Owner decision (2026-12-14), left as is: at 200% zoom on a 1280 px window (640 CSS px), the fixed audio gear overlaps the right edge
  of the lobby's "Game" tab; the tab is still usable (found 2026-12-14).
- [x] Windows high-contrast (forced colors) is unverified: headless Chromium only emulates the
  media query. Check the dotted background, `opacity` disabled states and focus rings on a real
  Windows machine (#21).
  Owner decision (2026-12-15), not planned, along with Safari and Firefox keyboard checks (#21).
- [x] Optional: an accessibility statement with a contact for barriers, beside the privacy and
  terms contact (#21). Done 2026-12-15: an Accessibility section in `/terms`.
- [ ] Room entry and lobby shift on first load: up to 0.109 for entry -> lobby (390x844) and
  0.086 when the entry form appears, with controls moving. Not a phase change, so outside
  #38 (found 2026-12-14 with `scripts/measure-cls`).
- [x] `room-lobby.test.tsx` "automatically joins a lobby URL with a remembered name"
  failed once under load (found 2026-12-08). Fixed 2026-12-14: the test checked for the socket
  before the effect that opens it had run. Under CPU load, three of three batches of 1,500
  repeats failed before the fix and none after.
- [x] Slim the in-game header to one line with a small logo and the round number (#36, decided
  2026-12-14). With phone gutters and final-reveal spacing also tightened, the 8-player final
  reveal fits 390x844 with typical 45-character answers.
- [x] Owner decision (2026-12-14): the remaining phone scrolling with 8 players is expected and
  acceptable. It covers final voting, the final reveal and final scores at 375x667, and the
  final reveal at 390x844 (about 48 px) when every row has a four-line answer (measured
  2026-12-14).
- [ ] After the metadata deploys, verify sonk.party in Google Search Console and submit
  `/sitemap.xml` (2026-12-11). The verification TXT record is live (checked 2026-12-14) and
  listed in [DEPLOYMENT.md](DEPLOYMENT.md#dns-records-to-keep); confirming verification, the
  sitemap submission and indexing requests remain owner steps (#40).
- [x] Add a "?" help modal to `/` covering the site and joining friends (2026-12-14).
- [x] The home page deliberately has no links, so `/games/sonk` is reachable only through the
  sitemap. A visible link would help search ranking; needs a design choice (2026-12-11). Done
  2026-12-14: the site-wide footer links "How to play sonk" and "Feedback and support" (#40, #34).
- [x] Owner: enable Cloudflare Email Routing for support@sonk.party, send a test email and decide
  how to reply without exposing a personal address; then confirm the MX/TXT values in
  [DEPLOYMENT.md](DEPLOYMENT.md#dns-records-to-keep). Do this before the next release to `master`, which publishes the footer link (#34).
  Done 2026-12-15: the owner set up Email Routing; the MX, SPF and DKIM records are live and
  listed in DEPLOYMENT.md.
- [ ] The `prod` stage of `frontend/Dockerfile` does not copy `public/`, so logos and audio are
  missing from that image. Vercel is unaffected; fix before Lightsail (found 2026-12-11).
- [x] Set `CLIENT_IP_HEADER` on Render and run the live check in
  [DEPLOYMENT.md](DEPLOYMENT.md#client-addresses). Set to `CF-Connecting-IP`; all five steps passed 2026-12-14, including a phone on mobile data (#22).
- [x] An automatic reconnect that fails with 503 or a network error still clears the saved
  session, as if the room had expired. Only 429 keeps it (found 2026-12-14).
  Fixed 2026-12-14: only 404, 401 and socket close 1008 clear it; other failures keep it and
  retry for up to 90 seconds behind a "Reconnecting…" state. The backend no longer closes
  with 1008 when it cannot check a session. Verified in a browser against a stopped and a
  paused backend; evidence in [VERIFICATION.md](VERIFICATION.md).
- [x] A reconnect whose success response is lost (the connection drops after the server
  rotated the token) leaves the client with the old token, which the next try reports as 401,
  so the seat is cleared. Rare; consider accepting the previous token for a short time
  (found 2026-12-14). Fixed 2026-12-15: the reconnect intent also accepts the seat's previous
  token for 2 minutes, until the new token is first used, and rotates again; see
  [DECISIONS.md](DECISIONS.md).
- [x] `TestClientRoomLimit` (`internal/platform/client_test.go:57`) failed once in CI's
  integration step with "room not found or expired" on `leave_room`, then passed on rerun
  of the same commit (#75). Find the race and fix it (found 2026-12-14).
  Fixed 2026-12-15: a command that closes its room (the last player leaving) is answered just
  before the actor closes `done`, and a caller that found both ready let `select` pick at
  random, so a successful leave was sometimes reported as not found. The caller now takes the
  answer when there is one (5 of 192,000 stressed leaves failed before, 0 of 832,000 after).
- [x] Rehearse capacity on the Render free plan and adjust `MAX_SOCKETS`; its default is
  calculated, not measured (2026-12-14). Done 2026-12-15: CPU runs out first (64 full rooms
  playing degrade 0.1 CPU); defaults are now 320/80/128 sockets; evidence in VERIFICATION.md.
- [ ] Every game command, drafts included, saves the room and all its players to the database
  inside the room actor (about 12 statements; 17 ms on Render with Neon), although game state
  is never stored. Other messages in that room wait behind it (live p95 up to 250 ms with 6
  rooms). Skip the save when only game state changed (found 2026-12-15).
- [ ] The room cap (256) is fixed and no longer the binding limit, and the usage totals report
  it as `room_limit`. Make it configurable and derive it from the socket cap (#32, 2026-12-15).
- [x] During a game, `game_state` did not reset the client's reconnect count, so a fourth
  dropped connection was not retried, and the game screen had no Reconnect button
  (found and fixed 2026-12-14).
- [ ] After feedback sessions, decide whether to proceed with Lightsail (M4 tasks 2 to 7).
- [x] Owner: governing law is Saskatchewan. No personal name is published; the operator is
  "sonk.party" and support@sonk.party is the privacy contact (#15, 2026-12-14).
- [x] Owner decision: rename the NSFW pack "Mature (18+)" and replace its prompt that named a
  real person; see [SAFETY.md](SAFETY.md#prompt-pack-review-for-13) (#18, 2026-12-14).
  Production shows the new title and prompt only after the seed is re-run on release.
- [x] Owner decision (2026-12-14): no warning when picking the Mature (18+) pack and no extra
  Terms line; the pack name already says 18+ (#18). Revised 2026-12-15: still no picker
  warning (owner declined it), but `/terms` now says 18+ packs are for adults and the room
  owner picks the packs.
- [x] Owner decision: no display-name or answer filter, because rooms are invite-only; see
  [SAFETY.md](SAFETY.md#display-name-blocklist-17-decided-no-filter) (#17, 2026-12-14).
- [x] Owner decision (2026-12-14), not now: there is no operator tool to close one room or block a player after a report; restarting
  the backend ends every room. Rooms are invite-only and owners can kick; revisit with public rooms, accounts or community content (found 2026-12-14).
- [ ] Revisit [SAFETY.md](SAFETY.md) before accounts, community content, ads, third-party
  analytics or any identifier in the usage totals ship (#17, #18).
- [x] Have a lawyer review `/terms` (and `/privacy` once added) before a public, non-playtest
  launch (#15, 2026-12-14).
  Owner decision (2026-12-15), not planned: the owner reviewed both and accepts them without a
  lawyer (#15).
- [ ] Decide the repository licence (#19). Every shipped sound effect, image and music file
  now has a recorded source; see [ASSETS.md](licenses/ASSETS.md).
- [x] Purge closed rooms and player names 24 hours after creation, at startup and every 15
  minutes; extend the no-logging rule to display names; record retention in
  [DEPLOYMENT.md](DEPLOYMENT.md#data-retention) (#16, 2026-12-14). No backend log call
  included names.
- [x] Quote the retention numbers in the privacy policy (#14; last task of #16). Done 2026-12-14
  in `/privacy`.
- [ ] Record Render's and Vercel's log retention on the free plans in the retention table;
  not yet checked (found 2026-12-14).
- [ ] Nothing is purged while Render's free backend sleeps. If a strict deadline is needed,
  consider a database-side job such as Neon `pg_cron` (found 2026-12-14).
- [x] Record anonymous hourly usage and game totals in the `party` database, with documented
  SQL reports and no public endpoint (#35, authorized 2026-12-14). See
  [DEPLOYMENT.md](DEPLOYMENT.md#usage-totals).
- [x] The privacy policy (#14) must say that the service keeps anonymous hourly usage and
  game totals with no names, answers, room codes or IP addresses. No `/privacy` page existed
  on `dev` when #35 merged (2026-12-14). Done 2026-12-14: `/privacy` "Anonymous usage totals".
- [ ] Update `/privacy` before any change to what is collected or who processes it: the
  Lightsail move (processors), ads (Google, cookies, `sonk-party.last-ad`, consent message) or
  analytics (#14, 2026-12-14).
- [ ] The dashboard (#29) needs a read-only database login limited to `usage_hours`,
  `usage_games` and `usage_now` (2026-12-14).
- [x] `sonk-podium.test.tsx` "reveals third, second, drumroll, first..." failed twice in a
  full `make check` on a loaded machine (`clearRect` of null inside canvas-confetti's frame
  callback) and passed alone and in CI (found 2026-12-14).
  Fixed 2026-12-14 (#37): jsdom has no 2D canvas, so the test now mocks canvas-confetti
  like `sonk-motion.test.tsx`; confetti behaviour stays covered there.

- [x] Resolve the TestOriginalPack fixture-count blocker (2026-11-15): expect
  the current 50 prompts, retain normalized uniqueness coverage, explicitly verify
  full-game capacity and correct the README count. `make check` passed.


- [x] Limit player names to 12 Unicode characters with an in-field counter;
  use single-line answers capped at 45 characters, enforce server limits and
  update remembered-name validation. Verify boundary/sanitation regression tests
  and `make check` (107 frontend tests; requested 2026-11-14).

- [x] Add the user-provided NSFW pack to the official seed/catalog with all 50
  questions. Verify metadata, normalized cross-pack uniqueness, repeated-seed
  IDs/content, make check, make integration and live catalog (2026-11-14).

- [x] Consolidate OG and Extended into the single Original sonk pack, preserving
  all 32 seed questions, question IDs and saved room selections. Verify migration
  regression coverage, repeated seed, make check and make integration (2026-11-14).

- [x] Play `round-start.mp3` once at the start of rounds 1, 2 and 3, without
  snapshot replays; remove the voting question entrance sound as requested.
  Verify regression coverage and `make check`
  (105 frontend tests; requested 2026-11-13).

- [x] Play leaderboard music once on each round 1/2 scoreboard, preserving
  snapshot stability, volume/mute and phase cleanup; verify regression coverage
  and `make check` (104 frontend tests; requested 2026-11-13).

- [x] Play the show-question effect on the voting question entrance, without
  snapshot replays or late reconnect cues; verify regression coverage and
  `make check` (requested 2026-11-13).

- [x] Show retained player avatars in the final podium reveal and full rankings;
  verify reveal timing and image IDs with regression coverage and `make check`
  (requested 2026-11-13).

- [x] Add a 7.5-second final podium reveal in third-to-first order with placement
  sounds and a drumroll before first; then show the full rankings with pastel
  medal cards. Verify ties, snapshot stability, cleanup and `make check`
  (requested 2026-11-13; authorized presentation work ahead of M9).

- [x] Stage head-to-head question/answer entrances, voting-only scene countdown,
  vote/author/avatar/points reveals and sound cues; preserve the full server voting
  window, respect reduced motion and verify regression coverage plus `make check`
  (requested 2026-11-13; authorized presentation work ahead of M9).

- [x] Add modular sonk selection/submission sound effects and an independent,
  saved effects volume with an icon in audio settings; verify regression coverage
  and `make check` (requested 2026-11-13).

- [x] Share a modular audio controller across lobby/gameplay, loop sonk answering
  music and play voting once per voting phase; replace the music button with a
  gear menu containing volume and mute controls, with regression coverage and
  `make check` (requested 2026-11-13).

- [x] Add gapless lobby waiting music, stop on game start/leave, provide a mute
  control and organize bundled audio; verify regression coverage and `make check`
  (requested 2026-11-13; explicitly authorized sound work ahead of M9).

- [x] Refactor head-to-head selection/submission with deadline promotion and final
  three-vote stacked ballots, Clear/Submit controls, regression coverage and
  `make check` (requested 2026-11-12).

- [x] Show answering questions one at a time, advance on confirmed submission,
  and wait after the last answer; verify regression coverage and `make check`
  (requested 2026-11-12).

- [x] Show the prompt and both locked answers to matchup authors during voting;
  verify regression coverage and `make check` (requested 2026-11-12).

- [x] Repair seed regressions after the official-to-OG fixture merge: validate
  the current 29-prompt OG, full-game capacity and normalized cross-pack uniqueness.

- Multi-browser E2E for the full three-round game (M10; no Playwright dependency in M2).

- Room audit last_seen_at currently reflects the latest persisted room snapshot;
  pass each member's injected Seen timestamp through SQL before using it for analytics.

- Upgrade ESLint/TypeScript when Next lint plugin peer ranges support current majors.

- [x] Rename the game Zinger to sonk (#71, owner decision 2026-12-14, after a trademark check
  found a similar Steam game called "Zingers"): game ID, package, routes, assets and docs, a
  platform migration for stored game IDs and a permanent `/games/zinger` -> `/games/sonk`
  redirect. See DECISIONS, "Rename Zinger to sonk".
- [x] Owner: redesign the sonk logo. `frontend/public/sonk/logo.png` (game header, game page
  and share images) now reads "classic sonk" (2026-12-14, #71).
  Replaced 2026-12-15 with the owner's plain "sonk" logo, same size.
- [ ] Owner: after the release, submit `/games/sonk` (or the sitemap again) in Google Search
  Console and check that `/games/zinger` reports a redirect (#71).

## Requested frontend foundation work

- [x] Import neobrutalism.dev theme and starter components, apply to the status page,
  document dependencies/extension, and verify with `make check` and frontend build.

## Requested agent instruction maintenance

- [x] Reduce repeated agent context, preserve engineering safeguards, clarify the M1
  authorization boundary, and verify with `make check`.

## Requested CI repair

- [x] Replace stale OG expectations with Original in API and health-page Docker
  smoke assertions (2026-11-14). Diff checks passed; make check remains blocked
  by the existing TestOriginalPack fixture-count failure. Smoke execution pending.

- [x] Fix production mount resets on the GitHub runner's Compose version; verify
  configuration regression, dev/prod smoke and `make check` without deployment.

## Requested search and share metadata

- [x] Add canonical, Open Graph, Twitter and robots metadata, a sitemap, manifest and
  JSON-LD; a public page and share image per game from `frontend/src/games/catalog.ts`;
  invite-link previews; and live tab titles for the lobby and game phases (2026-12-11).
- [x] Document the metadata design in docs/ARCHITECTURE.md and add a branded 404 page
  (2026-12-11).

## Parking lot (ideas explicitly not scheduled)

- Spectators, localization, tournament modes, custom art, social login.

## Requested MVP foundation

- [x] Add platform rooms/membership and a second `zinger` database (originally `wit_parade`) with MVP game models.
- [x] Seed OG with five original prompts, verifying idempotency.
- [x] Generate both sqlc stores and build/test the Go API and authenticated room sockets.
- [x] Build/test a home page for creating/joining rooms and seeing live members.

Four ordered local commits; no gameplay rules, accounts, ads or deployment added.
Schema preparation does not complete or skip M2/M3 behavior and acceptance.

## Requested platform presentation updates

- [x] Rename the first game to Zinger, preserving existing content (renamed again to sonk in #71).
- [x] Move home status card to /health.
- [x] Make the home page a general Soc Party entry point.
- [x] Add room game selection with sonk and a disabled coming-soon option.

One commit per task; gameplay remains outside this request.

## Requested custom theme

- [x] Apply and verify a fixed dark neobrutalist theme with coral primary accents
  across home, lobby, health, form controls and error/focus/disabled states.

## Requested global notifications

- [x] Replace lobby action/validation alerts with a shared bottom-right animated toast for error,
  info, warning and success; auto-dismiss with distinct pastel accents, document the agent default,
  and verify with regression coverage and `make check`.

- [x] Use the notification message as the toast title, remove generic severity
  labels/icons and indicate event type visually through colour only; preserve
  announcements, timing and dismissal, and verify with `make check`.

## Requested home admission card

- [x] Replace the home introduction with a modular branded player-name card,
  animated Continue arrow and flip to room connection/creation; preserve shared
  links/recovery, add admission success toasts and verify with regression tests,
  `make check` and mobile/desktop browser acceptance. Gameplay remains out of scope.

- [x] Refine the admission card with a tilted badge, Back above Room Code and
  animated natural-height sizing; verify both directions with regression tests,
  `make check` and mobile/desktop Chrome acceptance.

- [x] Style Back as a small soft-white button with charcoal text and clarify the
  player-name placeholder; verify with `make check` (29 frontend tests).

- [x] Replace the filled Back button with subtle chevron navigation at the top
  of the room face; verify with `make check` and existing navigation regressions.

## Requested lobby route and shared links

- [x] Serve active rooms at `/lobby`, generate canonical room links and bypass
  room-code admission for invitations. Remember a valid player name for automatic
  joins; ask first-time players for their name, then join directly. Preserve
  matching-room recovery and honor new invitations over a different saved room.
  Verify errors, malformed links, identity/socket behavior, production routes,
  `make check` and real multi-browser admission; commit work in focused groups.

## Requested lobby link controls

- [x] Disable the invitation URL input and add a trailing Copy URL button with
  global success/error feedback; verify clipboard regression tests and `make check`.

## Requested frontend branding

- [x] Keep Game tab pack checks absolutely positioned at the top right and remove
  asymmetric padding so content stays centered; verify `make check` (2026-11-13).

- [x] Remove the green selection indicator from Room tab game cards and center
  their content; verify regression coverage and `make check` (2026-11-13).

- [x] Replace sonk text branding in the lobby game tile and gameplay heading
  with `/sonk/logo.png`, preserve accessible names, and verify `make check`
  (83 frontend tests; requested 2026-11-13).

- [x] Rename frontend branding and package to sonk.party, document planned domain
  `sonk.party` and compatibility guidance for future agents, and verify `make check`.

## Requested lobby rebuild

- [x] Move the shared badge above a desktop lobby card with players on the left
  and Room/Game settings on the right; use Lobby/Room/Game tabs on mobile.
  Pin the local player above a scrollable roster, show the owner crown and
  connected count, add circular removal controls, code/link copying, room size,
  game/pack tiles and persistent leave/reconnect controls. Verify regression
  coverage, `make check` and responsive Chrome acceptance.

OG is the only available pack; coming-soon tiles are disabled. The later pack-control
request authorizes toggling OG and gating readiness, without prompt retrieval,
sampling, gameplay, accounts or infrastructure.

## Requested lobby simplification

- [x] Remove the lobby header, Live/Connected and redundant text, the repeated
  room code and extra Coming Soon tiles. Keep the footer controls on the right,
  use an SVG copy icon and the shared Base UI Select, and announce joins with
  info toasts for existing members and new arrivals. Verify all checks/tests
  together after implementation, including notification deduplication and
  custom-select interactions/permissions. User verified and accepted the frontend.

## Requested soft-white theme

- [x] Replace the dark palette with soft-white surfaces, coral primary and pastel
  blue secondary actions. Update viewport/native control colors, readable accent
  text and toast styling; verify contrast and run `make check`.

## Requested lobby entrance and pack controls

- [x] Slide the lobby card in from the top on mount, respecting reduced motion;
  verify and commit separately before implementing pack controls.
- [x] Allow owner pack toggles, mark selected pack tiles with a green circle check,
  and require at least one selected pack for server-owned start eligibility.
  Gameplay remains outside this request.

The 2026-11-09 pack-control request authorizes a persisted OG selection flag and
owner intent, mirrored projections, selected indicators and eligibility guard.
This does not complete M3 content sampling or authorize M2 gameplay/start phases.

## Requested Extended seed pack

- [x] Add the official sonk Extended pack with three original prompts, include it
  alongside OG in `make seed`, verify contents and repeated-seed idempotency, and
  apply the seed to the development database. Room selection/gameplay stays outside
  this seed-only request.

## Requested scalable lobby catalog

- [x] Commit the Extended seed, load published sonk packs into lobby projections,
  support registered game catalogs and persistent multiple-pack selections, and
  render game/pack buttons in bounded scroll grids with one disabled Coming Soon
  button as the final grid tile in each. Verify authorization, validation, catalog refresh, readiness,
  persistence, large catalogs and responsive/keyboard scrolling.

This request authorizes catalog/selection plumbing only; actual game engines,
DB prompt sampling and gameplay phases remain outside scope. Catalog entries are
included in room projections; pagination/virtualized rendering can be introduced
if production catalogs exceed practical snapshot/rendering sizes.

## Requested shared player avatars

- [x] Assign a random bundled avatar on create/join, replace lobby profile icons,
  add previous/next controls to the local player card with reduced-motion-aware
  entrance animation, and share validated changes over WebSockets. Persist the
  reusable platform membership avatar ID with a migration and generated queries;
  verify reconnect, save rollback, two-socket broadcasts, UI and DB coverage,
  `make check` and `make integration` (requested 2026-11-13). Avatar borders were removed per the follow-up request.

- [x] Fix stale Windows backend hot reload causing invalid-room responses after
  avatar updates; enable Air polling, restart and verify live create/join and
  source-triggered rebuilds (2026-11-13).

## Requested server wake-up notice

- [x] Show a persistent info toast on load when the backend is slow to answer
  `/healthz` (sleeping free-tier host) and replace it with a success toast once
  connected; error toast after two minutes. Add a `persistent` option to `notify`,
  regression tests for quick, slow and unreachable servers, and documentation
  (2026-12-07). Real cold-start behaviour on Render is not yet verified.

## Requested sonk animations

- [x] Replace the CSS scene keyframes with GSAP game-show motion in the neobrutalist
  style (slam, drop, tilt, squash, small overshoot, then still): round intro stamp and
  multiplier badge, matchup voting entrances, reveal stickers/authors/points with
  winner pop, loser sag and a "Clean sweep!" stamp with square confetti, a round
  scoreboard that counts up and reorders, and the podium ceremony. Frontend only; cue
  times, sounds and server phases are unchanged. Honors reduced motion, never replays on
  snapshots, skips entrances already past on reconnect and cleans up on leaving
  (2026-12-08). Evidence in docs/VERIFICATION.md. Follow-ups (2026-12-08): status text pops
  in, final voting reveals after a one-second beat once all ballots are in (was five seconds),
  and phone layouts were compacted so answers need no scrolling.

# Deployment

## Current test environment (demo and feedback phase)

A free-tier test environment has been live since 2026-12-07 for demos and feedback
sessions. It is a playtest environment, not production. The AWS Lightsail plan below is
the intended production target but is **deferred until after the demo and feedback
sessions**; nothing in it is provisioned.

| Part | Where | Details |
| --- | --- | --- |
| Domain + DNS | Cloudflare (registrar and DNS) | sonk.party. All records are DNS-only (grey cloud, not proxied): `@` and `www` CNAME to Vercel (`20e5cf98f148ac41.vercel-dns-017.com`); `api` CNAME to `soc-party-api.onrender.com` |
| Frontend | Vercel Hobby, project `soc-party` (`prj_VPilN8UEHYSUwEHohkdohM1C5B7A`) | Root dir `frontend`, Next.js, Node 24.x, functions in `pdx1`. `sonk.party` is primary; `www.sonk.party` redirects with 308. Env: `API_PUBLIC_URL` and `API_INTERNAL_URL` are both `https://api.sonk.party`. `*.vercel.app` URLs require a Vercel login; the custom domain is public |
| Backend | Render free web service `soc-party-api` (`srv-dcbilf67bikc73cpi99g`), Oregon | Docker, context `backend`, `backend/Dockerfile` (final `prod` stage). Custom domain `api.sonk.party`. Env: `DATABASE_URL`, `ALLOWED_ORIGINS=https://sonk.party`, `HTTP_ADDR=:10000`, `PORT=10000` (`PORT` is Render's own; the backend reads `HTTP_ADDR`). `CLIENT_IP_HEADER` must be added: see "Client addresses" |
| Database | Neon free, project `soc-party` (`cool-wind-89214505`), `aws-us-west-2` | Postgres 17, role `party`, databases `party` and `zinger` (game content for sonk; the legacy name is kept, see DECISIONS. The migrator creates `zinger` or renames the older `wit_parade`). Uses the direct (non-pooler) host with `sslmode=require` |

### How it works now

- Only `.github/workflows/deploy.yml` deploys to production, and only for `master`
  (see "Branching and releases" below). Render Auto-Deploy is off and
  `frontend/vercel.json` disables Vercel's Git deployments (previews included; the API
  only accepts the production origin, so previews could not work anyway).
- The deploy workflow runs `go run ./cmd/migrate` and `./cmd/seed` against Neon first
  (secret `DATABASE_URL`, direct non-pooler host), then the Render backend, then the
  Vercel frontend, then smoke checks.
- One origin per service: the browser loads sonk.party and calls api.sonk.party
  directly (CORS and the WebSocket origin check use `ALLOWED_ORIGINS`). This differs
  from the single-origin Caddy topology planned for Lightsail.
- Secrets: the database URL lives only in Render's environment and the Neon console.
  Never write it, or any token, into the repo.
- The frontend shows a persistent "waking up" toast while the backend answers
  `/healthz` slowly, then a success toast (`ServerWakeup`).

### Branching and releases

| Branch | Purpose | How changes arrive |
| --- | --- | --- |
| `type/short-description` | One focused change, branched from `dev` | Conventional Commits |
| `dev` | Finished work waiting for a release; never deploys | Squash-merged PRs, after CI passes |
| `master` | What is in production | One release PR from `dev`, merged with a merge commit |

**Merging to `master` is the release.** Batching work on `dev` means one production deploy
and one round of `master` checks per version, not per change. Nobody, agents included,
pushes directly to `master`. Do not delete `dev`.

#### Releasing a version

1. Choose the next version: `v0.MINOR.0` for features, `v0.MINOR.PATCH` for fixes only.
   The version is recorded in the release PR title and its merge commit.
2. Open the PR with `gh pr create --base master --head dev --title "release: vX.Y.Z"`.
   List the included PRs. Repeat `Closes #N` for each finished issue, because GitHub
   ignores closing keywords in PRs that merge into `dev`.
3. Wait for the required checks, then run
   `gh pr merge <number> --merge --subject "release: vX.Y.Z (#<number>)"`. Do not squash:
   that gives `dev` and `master` different histories and causes conflicts next time.
4. Watch the "Deploy production" run until its smoke job passes.
5. Bring `dev` up to date, since `master` requires release branches to contain its latest
   commit: `git fetch origin && git push origin origin/master:dev`. If `dev` has moved on
   and the push is rejected, merge `master` into `dev` with a merge commit instead.

#### What a release runs

Flow: push to `master` -> CI -> `deploy.yml` (triggered by `workflow_run` so it deploys
exactly the commit that passed CI and `ci.yml` stays untouched) -> `migrate` ->
`backend` (Render deploy hook pinned to the commit, waits until live, checks
`/healthz`) -> `frontend` (`vercel pull/build/deploy --prebuilt --prod`) -> `smoke`
(site 200, www 308, `/api/packs` lists Original, CORS preflight 204). Jobs share the
`deploy-production` concurrency group without cancelling, and use the GitHub
Environment `production` (restricted to `master`) for secrets.

Secrets (Environment `production`): `DATABASE_URL`, `RENDER_DEPLOY_HOOK`,
`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`; optional `RENDER_API_KEY` and
`RENDER_SERVICE_ID` let the workflow track the exact Render deploy instead of waiting
a fixed time. Never print or commit them.

- **Manual redeploy:** Actions > "Deploy production" > Run workflow on `master`.
- **Rollback:** Vercel, promote the previous deployment; Render, roll back to the
  previous deploy. Migrations do not roll back, so keep each migration backward
  compatible with the backend that is still running (expand, deploy, then contract).
- Deploys restart the backend and end live rooms; avoid releasing during playtests.
- If a run fails midway, fix forward through a PR. Earlier jobs are not undone: migrate
  and the Render deploy may already have completed. Re-running is safe because
  migrations and seeds are idempotent. The first run failed at the Vercel build
  because the runner lacked pnpm; `pnpm/action-setup` now installs it.

#### One-time setup (already done 2026-12-07)

- GitHub Environment `production`, limited to the `master` branch, holding the secrets
  above (set with `gh secret set NAME --env production`, or in the repo settings).
- Render `soc-party-api`: Auto-Deploy set to Off; a Deploy Hook created and stored as
  `RENDER_DEPLOY_HOOK`. The workflow appends `&ref=<sha>` so Render builds the exact
  commit that passed CI.
- Vercel: an expiring access token stored as `VERCEL_TOKEN`; `frontend/vercel.json`
  disables Git deployments. `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` come from the project.
- Branch protection on `master`: PR required (0 approvals), required checks `backend`,
  `frontend`, `docker-smoke (dev)` and `docker-smoke (prod)`, branch must be up to
  date, force pushes and deletion blocked, no admin bypass (so even the owner cannot
  push directly). Rotate the Vercel token before it expires.

### Client addresses

The [limits per client](ARCHITECTURE.md#limits-per-client) need each player's address, and
behind Render the connection itself comes from a proxy. Set on the Render service:

```
CLIENT_IP_HEADER=CF-Connecting-IP
```

| Setting | Result |
| --- | --- |
| Not set | Forwarded headers are ignored and per-client limits are off. The server logs a warning at startup |
| Header missing, or not one public address | That request is not limited; a warning is logged at most once a minute |
| Invalid name, `X-Forwarded-For` or `Forwarded` | The server refuses to start |
| A header that clients can write | Limits can be evaded by inventing addresses |
| A header with the same public address for everyone | All players share one limit. **This locks people out**: remove the setting |

Use only a header that the proxy sets itself on every request. The last two mistakes cannot
be detected by the server, so run the check below after any change of host or proxy.

What Render documents (read 2026-12-14):

- All inbound traffic to web services passes through Cloudflare
  ([DDoS article](https://render.com/articles/how-render-handles-ddos-attacks)).
- Cloudflare adds `CF-Connecting-IP`, and rejects a public request that brings its own with
  403. Callers on Render's private network could forge it
  ([PocketBase article](https://render.com/articles/host-pocketbase-on-render)), but free web
  services cannot receive private traffic ([free plan](https://render.com/docs/free)).
  Review this before moving to a paid plan.
- The first `X-Forwarded-For` entry can be written by the caller (same PocketBase article),
  although the DDoS article uses it in an example.

These are articles on Render's site, not a guarantee in its reference documentation.

**Check on the live host**, outside a playtest. From a computer on Wi-Fi:

```sh
for i in $(seq 1 150); do curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  -H 'Origin: https://sonk.party' -d '{"name":"Test"}' \
  https://api.sonk.party/api/rooms/ABCDEF/join; done | sort | uniq -c
```

1. Expect about 64 or more `404`, then `429`. No `429` means the limits are off: look for a
   `per-client limits` line in the Render logs.
2. While the loop still runs, try to join room `ABCDEF` at sonk.party from a phone on mobile
   data. Expect "room not found". "Too many attempts" means that all players look like one
   client: **remove `CLIENT_IP_HEADER` and redeploy at once**.
3. Repeat the loop with `-H "CF-Connecting-IP: 198.51.100.$i"` added. Expect `403` from
   Cloudflare. Only `404` means the header can be forged: remove the setting.
4. Repeat the loop with `-H "X-Forwarded-For: 198.51.100.$i"` instead. Expect `429` as in
   step 1.
5. Repeat steps 1 and 3 against `https://soc-party-api.onrender.com`.

### Connection limits

Optional settings on the backend, read at startup. A value that is not a whole number from 1
to 100,000, or a cap above `MAX_SOCKETS`, stops the server from starting.

| Setting | Default | Reason |
| --- | --- | --- |
| `MAX_SOCKETS` | 320 | 32 rooms of 8 players playing at once (256), plus a quarter for old connections that overlap while players reconnect. Measured on a copy of Render's free instance (below) |
| `MAX_SOCKETS_PER_CLIENT` | 80 | A quarter of the total: 8 parties of 8 on one network, with the same overlap. A school or a mobile network sharing one address can hold 8 parties at once |
| `MAX_SOCKETS_PENDING` | 128 | Sockets that have not authenticated, for at most about five seconds. Above the per-client cap, so one address cannot block everyone |

**Measured 2026-12-15** (method and full results in
[VERIFICATION.md](VERIFICATION.md#render-capacity-rehearsal-2026-12-15-24)). CPU runs out
first; memory does not matter on this plan. Every playing room of 8 costs about 0.0015 CPU,
and 2048 sockets waiting in lobbies used 136 MB of the 512 MB. On 0.1 CPU (Render's documented
free size), 32 rooms of 8 playing at once kept the round trip p95 under 100 ms; 64 rooms
used the whole CPU and games that started together waited up to 7 seconds; 128 rooms
collapsed (p95 over 19 seconds). Render reports a 0.15 CPU limit for the instance, which
moves each point up by about half, but the defaults do not rely on that.

**Recommended Render values: leave the three settings unset**, so the defaults above apply.
The release that contains this change lowers the effective cap from 2560 to 320 sockets
(40 full rooms, or 32 with every player reconnecting). Nothing else needs to change.

To raise the caps on a larger host (Lightsail), re-run the rehearsal there first: see
"Repeat the rehearsal" in VERIFICATION.md. Keep `MAX_SOCKETS_PER_CLIENT` and
`MAX_SOCKETS_PENDING` at or below `MAX_SOCKETS`; for example, setting only `MAX_SOCKETS=100`
stops the server from starting, because the default pending cap (128) is above it. The
room cap (256, not configurable yet; #32) is no longer the binding limit: 320 sockets
fill at most 40 full rooms.

The per-client cap needs `CLIENT_IP_HEADER` (above). Without it, one computer can use up the
other two.

### Free-tier limits

- Render free sleeps after about 15 minutes without traffic; the next request takes
  roughly 30 to 60 seconds (Render's figure; measured 12 seconds to the first `/healthz`
  answer on 2026-12-15). Any restart, sleep or deploy ends live rooms (rooms are
  in memory in one process).
- Neon scales to zero when idle; the first query after idle is slightly slower.
- No backups beyond Neon's free history window (6 hours; see "Data retention").

### Data retention

These are the numbers the privacy policy quotes. Change them only together with the
code and docs/DECISIONS.md ("Purge closed rooms and player names").

| Data | Where | Kept for |
| --- | --- | --- |
| Room record (code, status, times) and each player's display name, avatar and hashed reconnect token | `party` database: `rooms`, `room_players` | Deleted **24 hours after the room was created** (`platform.PurgeAfter`). Rooms close within 2 hours, so this is at most 24 hours after close. The backend purges at startup and every 15 minutes while running (`platform.PurgeInterval`), so a deletion can come up to 15 minutes late. Render's free plan sleeps when idle; nothing is deleted while it sleeps, and the overdue rows go at the next start |
| Answers, votes, scores and game state | Backend memory only | Until the room closes (at most 2 hours); never written to a database |
| Deleted rows in database history | Neon point-in-time restore history | **6 hours** after deletion (`history_retention_seconds` = 21600 on the free plan, checked 2026-12-14). There is one branch (`main`) and no snapshots; any new branch or snapshot would keep a copy until it is deleted |
| Backend logs | Render logs | The backend never logs display names, answers, votes or tokens. Request paths seen by hosting platforms can contain room codes, never names. Render's and Vercel's log retention on the free plans is not recorded here yet (see the plan's Backlog) |
| Remembered name, room session and audio settings | The player's own browser (`localStorage`, `sessionStorage`) | Until the player clears them; the session token stops working when its room closes |
| Anonymous hourly usage: peak and average connected players, open rooms and active games; rooms created, players joined and rooms refused | `party` database: `usage_hours` (one row per UTC hour with a room open) | **Kept indefinitely**; not purged. About 100 bytes an hour, under 1 MB a year. If the database plan nears its storage limit, delete the oldest rows by hand. No names, answers, room codes, room or player IDs or IP addresses |
| Anonymous game totals: hour started, number of players, packs picked, replay or not, finished or not, length | `party` database: `usage_games` (one row per game started) | **Kept indefinitely**, as above; about 150 bytes a game. Its ID is random and only links a game's start to its finish |
| Latest usage sample (players, rooms, active games, room limit) | `party` database: `usage_now` (one row) | Replaced each minute while rooms are open |

Not purged: published prompt packs and the anonymous usage totals above. The totals have
no foreign key to `rooms`, so the purge cannot reach them. Nothing about usage is stored
in the browser.

Logging rule: never log display names, answers, votes, guest tokens, room codes or
database credentials. Log counts and error values only.

### DNS records to keep

Besides the web records in the table above, these records in Cloudflare DNS must survive any
future DNS change (for example the Lightsail switch). Checked with `dig` on 2026-12-15.

| Type | Host | Value | Purpose | Status |
| --- | --- | --- | --- | --- |
| MX | @ | `route1.mx.cloudflare.net`, `route2.mx.cloudflare.net`, `route3.mx.cloudflare.net` (priorities set by Cloudflare) | Cloudflare Email Routing for support@sonk.party (#34) | Present; Email Routing set up by the owner 2026-12-15 |
| TXT | @ | `v=spf1 include:_spf.mx.cloudflare.net ~all` | SPF for Email Routing | Present |
| TXT | `cf2024-1._domainkey` | DKIM key created by Cloudflare | DKIM for Email Routing | Present |
| TXT | @ | `google-site-verification=HMGvmerEYLlg3Nv5HR8YeEhXWcBBiif4wP2Ti3_zdeI` | Google Search Console domain verification (#40) | Present; the site is verified and the sitemap was submitted (2026-12-14) |

Email Routing only forwards mail. The private inbox it forwards to is configured in the
Cloudflare dashboard and must never be written into this repository. Only one SPF TXT
record may exist on `@`: if a sending service is added later, merge its `include:` into it.

### Usage totals

The backend records anonymous hourly usage and game totals in the `party` database (#35;
design in [ARCHITECTURE.md](ARCHITECTURE.md#usage-totals)). There is no public endpoint
or page; until the dashboard (#29) exists, read them with SQL. The reports are the
parameterless queries in
[backend/queries/platform/usage.sql](../backend/queries/platform/usage.sql), and each one
runs as it is:

| Query | Shows |
| --- | --- |
| `UsageNow` | The latest sample, the room limit and `stale` (older than 3 minutes: no current data) |
| `UsageLast30Days` | One row per day: peak and average players and rooms, peak games, rooms created, players joined, rooms refused, games started, finished and replayed, players per game and average finished length |
| `UsagePlayersByHourOfWeek` | Average and peak players for each weekday and hour over the last 28 days |
| `UsageTopPacks` | Games that picked each pack in the last 30 days, most picked first |

Reports use the owner's time zone, America/Vancouver; replace it in the query to change
it. Averages divide by every minute of the period, so time with no open rooms counts as zero.

- **Neon:** open the `soc-party` project in the Neon console, choose SQL Editor, pick the
  `party` database, paste a query and run it. Reading wakes the database; it suspends again
  after it is idle.
- **psql:** `psql "$DATABASE_URL" -f query.sql` with the URL from the Neon console (direct
  host, `sslmode=require`). Never commit or paste the URL anywhere else.
- **Local:** `make psql`, then paste a query.

The backend writes only while a room is open: one save a minute (and when the last room
closes), plus one row when a game starts and an update when it finishes normally. Games
cut short, by players leaving or by a restart, stay unfinished.

### Lightsail launch gates already covered, and not

Covered by the test environment: HTTPS/WSS (Vercel, Render and Cloudflare DNS) and
exact-origin enforcement (`ALLOWED_ORIGINS`). Not covered: backups and a restore
drill, the single-origin topology, and always-on hosting (no sleep). Evidence is in
docs/VERIFICATION.md.

---

# Production deployment plan, deferred (preparation; not deployed)

Everything below describes the intended Lightsail production deployment. Revisit it
after the demo and feedback sessions.

AWS Lightsail is the selected M4 hosting provider (2026-11-14). Prepare one Linux
instance running Docker Engine and Compose, with Caddy for HTTPS, the production
Next frontend, exactly one Go backend and PostgreSQL containing both party and
the game database. Deployment configuration and automation are still pending; no cloud
resources have been provisioned as part of this decision.

EC2 plus RDS and the earlier ECR/ECS Fargate/ALB/CloudFront managed topology remain
M9 candidates when measured demand or operational needs justify their cost.

Use separate development, staging, production databases/secrets; apply migrations as a
one-shot release task before rolling out compatible code. Backups and restore drills,
TLS, restricted security groups and health checks are required for M4; managed infrastructure is deferred to M9.

The HTTPS proxy must support WebSockets. Choose idle timeout longer than heartbeat interval; graceful
shutdown must drain connections before task termination. Never cache personalized state.
For v1, rooms live in one Go process. Losing that process loses live rooms; deployments
need draining/maintenance behavior. Multiple replicas require room-to-process routing,
connection affinity, registry coordination, and a policy for failover/recovery. Redis alone
does not preserve actor state. Resolve routing and lifecycle before horizontal scaling.

The prod-like Compose override tests non-root runtime images locally; it is not a production
security or deployment configuration. Database credentials and TLS need environment-specific
configuration. See README for exact rehearsal commands.

## Ad-free playtest release (2026-11-14)

M4 is now the first deployment milestone. The existing game is the MVP feature
scope; accounts, ads, community prompts and a second game are deferred. This
section supersedes the original requirement to wait for the later AWS milestone for deployment.

### Initial topology and lifecycle

Prepare one Docker host running a TLS reverse proxy, the production Next frontend,
exactly one production Go backend and PostgreSQL on a private container network.
Only the proxy publishes public application ports (80/443); neither PostgreSQL nor
the frontend/backend ports should be publicly reachable. Use one browser origin
for the frontend and proxied API/WebSocket paths, with an exact ALLOWED_ORIGINS
value and HTTPS API_PUBLIC_URL. API_INTERNAL_URL remains Docker-internal.
Verify the frontend routes and WebSocket upgrade through the actual proxy.

Keep persistent database and TLS certificate volumes. Production credentials must
be supplied separately from the disposable development .env, never committed.
Use an explicit deployment configuration rather than treating the existing
prod-like override as safe for public exposure. Lightsail is selected; final instance
size, region, total budget and domain/DNS access still need confirmation before
provisioning. The planned domain is sonk.party.
The domain is registered and managed in Cloudflare (not Namecheap). For production,
keep Cloudflare DNS rather than adding Route 53.

Live rooms remain in one Go process. Restarts, host failure and deployments end
active games; audit rows cannot recover them. Schedule releases outside test
sessions, notify testers before maintenance and ask them to create new rooms
afterward. Do not claim seamless reconnect across backend restarts. Horizontal
scaling and actor recovery are later work driven by measured need.

### Lightsail sizing, costs and access

Rehearse against a 2 GB memory budget before selecting the initial instance.
The candidate is the Linux public-IPv4 US$12/month bundle (about C$17.11);
the 4 GB US$24/month bundle (about C$34.22) is the fallback if measurements require
more memory. These are base prices, not an approved total spending limit. CAD
estimates use the 2026-11-13 rate of C$1.4257 per US dollar; exchange rates, taxes
and payment conversion fees affect the actual bill. Backups, snapshots, domain
registration and transfer overages are additional. Recheck pricing before purchase:
[Lightsail bundles](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html),
[Bank of Canada rates](https://www.bankofcanada.ca/rates/daily-digest/).

Stopping Lightsail or its containers does not stop instance billing. Deleting the
instance stops its charge, but retained snapshots and other resources can still
cost money. Do not use deletion as a routine beta shutdown procedure. Budget alerts
are notifications, not a guaranteed bill cap. See
[Lightsail billing](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html).

At provisioning, attach a static IP and point the confirmed domain to it. Permit
public TCP 80/443, restrict SSH to approved administrative/deployment access and
review IPv4 and IPv6 firewall rules. Database and application ports stay private.
Keep production secrets on the host with restricted permissions, separate from
development .env files and image contents. The operator owns OS/container updates,
database maintenance, disk capacity and restore drills. Host snapshots supplement
off-host backups of both databases; they do not replace verified logical restores.

### Domain and DNS (planned; Cloudflare)

Use Cloudflare for registration and DNS, Lightsail for hosting and Caddy for
automatic HTTPS certificate issuance/renewal. No paid SSL certificate or AWS DNS
service is required for this topology. Keep records DNS-only (grey cloud) so Caddy's
certificate challenges reach the host. Confirm renewal price and account/DNS access
before changes. Domain fees remain separate from the Lightsail budget.

Once the reviewed host has its attached static IPv4 and provisioning is approved,
replace the test-environment records in the Cloudflare DNS dashboard with this
intended record set:

| Type | Host | Value | Purpose |
| --- | --- | --- | --- |
| A | @ | Attached Lightsail static IPv4 | Canonical sonk.party origin |
| CNAME | www | sonk.party | Optional alias; Caddy must serve TLS and redirect it to the canonical origin |

Replace the Vercel/Render CNAMEs for these hosts, preserving any unrelated
mail/TXT records (listed in "DNS records to keep" above). Do not publish an AAAA record until IPv6 routing,
firewall rules and HTTPS have been verified. Redirect rules are not the application
reverse proxy. No wildcard or separate API domain is required.

Verify public DNS resolution before requesting certificates. Caddy's certificate
challenges need reachable public ports 80/443 and persistent certificate storage.
Review any existing CAA records for compatibility with the configured issuer.
Use https://sonk.party for API_PUBLIC_URL and the exact ALLOWED_ORIGINS value;
redirect www before users create rooms. Verify HTTPS, canonical redirects,
invitations and WSS externally after DNS propagation. Standard HTTP/TLS challenges
do not require a DNS API token in GitHub Actions or on the host. Record domain
renewal ownership and reminders alongside the operating procedures.

### GitHub Actions release automation (planned)

Build production frontend/backend images on GitHub runners, not the small Lightsail
host. Use GHCR for images, record immutable digests and retain the previous release.
CI must pass checks, integration, production builds and deployment smoke before a
release is eligible. Initial beta releases use a manual workflow for a selected
tested commit, serialized so two deployments cannot overlap.

The release workflow will use restricted SSH access with a verified host key to
run the reviewed host release procedure: validate configuration, take verified
backups of both databases, pull the selected images, enter scheduled maintenance,
run one-shot migrations and idempotent seeds, update services and check HTTPS/WSS
health. Define failure handling and compatible-image rollback before enabling it;
an image rollback does not undo database migrations. Keep deployment credentials
in GitHub secrets and never expose them to pull-request workflows. If AWS API
access is needed, use narrowly scoped OIDC roles rather than long-lived AWS keys.
Private GHCR pulls also require a host credential with read-only package access.

GitHub Actions release automation is part of M4's release task; broader AWS IaC
and managed scaling remain M9 work. No deployment workflow or release command is
implemented by this document.

### Remaining launch gates

- Reviewed deployment Compose/proxy configuration, production images, HTTPS/WSS,
  exact-origin enforcement, private service ports and durable volume storage.
- Reviewed public admission/resource limits and logs that exclude guest tokens,
  database credentials, display names and private answers/votes.
- Repeatable migration and idempotent seed steps for party and sonk;
  release and compatible-image rollback instructions. A code rollback does not
  automatically undo migrations; destructive rollback needs a verified backup.
- Off-host backups of both databases with an actual disposable restore rehearsal;
  documented retention, backup frequency and acceptable data loss before launch.
- Health/log monitoring, disk/backup checks, a feedback channel and a measured
  initial concurrency target. Do not infer capacity from unit tests alone.
- make check, make integration, production build, disposable production-stack
  smoke, and full games on independent mobile/desktop browsers. Test invitations,
  reconnect within grace, forfeits, selected packs and audio controls.
- Final Lightsail size/region, total budget and domain/DNS access confirmed before provisioning; external
  HTTPS/WSS verification and a small invited playtest before wider sharing.

Record actual results in docs/VERIFICATION.md. All gates remain pending except
this topology/scope decision; this document is not deployment evidence.

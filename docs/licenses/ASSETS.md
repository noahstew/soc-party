# Asset and dependency licences

Where every shipped media file came from, the licences of third-party code, and what the
owner still has to decide. Tracking issue: #19. Recorded 2026-12-14.

Sources come from the owner's statement of 2026-12-14 (below), git history, commit
messages, PR descriptions, [DECISIONS.md](../DECISIONS.md) and metadata embedded in the
files. Do not fill a cell from memory or guesswork; replace it only with a source you can
point to (the owner's word, a receipt, a licence page, a project file).

**Owner statement, 2026-12-14:** the owner made the music, the logos and the player
avatars. The sound effects came from a meme soundboard.
Later that day the owner added that they made `round-start.mp3` themselves.

## Shipped media

All shipped media is in `frontend/public/`; there is none elsewhere in the repository. The
site uses system fonts, so no font files ship. Every file was committed by the repository
owner (Noah Stewart) as a binary with no source or licence note.

### Music

Background music chosen by phase (`room-lobby.tsx`, `sonk-audio.ts`). None has ID3
tags; the files hold only LAME encoder headers.

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `audio/songs/waiting.mp3` | Lobby waiting music | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Added in `e3f4978` (2026-11-13) |
| `audio/songs/sonk/gameplay.mp3` | sonk answering-phase music | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Added in `e3f4978` (2026-11-13) |
| `audio/songs/sonk/voting.mp3` | sonk voting-phase music | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Added in `e3f4978` (2026-11-13) |
| `audio/songs/sonk/leaderboards.mp3` | sonk leaderboard music after rounds one and two | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Added in `4df7cd7` (2026-11-13) |

### Sound effects

Played once by `frontend/src/lib/sound-effects.ts`. The Pixabay rows rest on a SHA-256
match, checked 2026-12-14, between the shipped file (or, for an edited one, its original) and a download that kept Pixabay's
file name (uploader, title and id). The licence is Pixabay's
[Content License](https://pixabay.com/service/license-summary/): free for commercial use
without credit, but the files may not be sold or distributed on their own. This repository
is public and holds the raw files; the [terms](https://pixabay.com/service/terms/) do not
say whether that counts.

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `audio/sound-effects/sonk/reveal-answer.mp3` | Answer reveal | Pixabay, uploader `universfield` | Pixabay Content License | Yes | None needed | Identical to the owner's download `universfield-swoosh-015-383769.mp3` |
| `audio/sound-effects/sonk/reveal-votes.mp3` | Vote reveal | Pixabay, uploader `freesound_community` | Pixabay Content License | Yes | None needed | Identical to the owner's download `freesound_community-firework-cluster-90480.mp3` |
| `audio/sound-effects/sonk/add-points.mp3` | Points added after a vote reveal | Pixabay, uploader `freesound_gamestudio` | Pixabay Content License | Yes | None needed | Identical to the owner's download `freesound_gamestudio-drop-coin-384921.mp3` |
| `audio/sound-effects/sonk/select.mp3` | Tap when voting or submitting an answer | Pixabay, uploader `lightningbulb` | Pixabay Content License | Yes | None needed | Identical to the owner's download `lightningbulb-spacebar-click-keyboard-199448.mp3` |
| `audio/sound-effects/sonk/third.mp3` | Podium: third place | Pixabay, uploader `dragon-studio` | Pixabay Content License | Yes | None needed | Identical to the owner's download `dragon-studio-quick-swipe-405450.mp3` |
| `audio/sound-effects/sonk/second.mp3` | Podium: second place | Pixabay, uploader `freesound_community` | Pixabay Content License | Yes | None needed | Identical to the owner's download `freesound_community-hee-squeak-103100.mp3` |
| `audio/sound-effects/sonk/drumroll.mp3` | Podium drumroll before first place | Pixabay, uploader `freesound_community` | Pixabay Content License | Yes | None needed | Edited from the owner's download `freesound_community-tadaa-47995.mp3`: sped up 1.4x, faded and cut to 3 s |
| `audio/sound-effects/sonk/first.mp3` | Podium: first place | Pixabay, uploader `freesound_community` | Pixabay Content License | Yes | None needed | Identical to the owner's download `freesound_community-fireworkblast-106275.mp3` |
| `audio/sound-effects/sonk/round-start.mp3` | Round intro | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Owner statement, 2026-12-14. No tags. Added in `efe6abc` |

The earlier meme soundboard clips, including the unused `show-question.mp3`, are no longer
deployed but remain in git history.

### Images

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `logo.png` | sonk.party logo, 1024x512 (home, lobby, share images) | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | No metadata. Added in `ac85502`, adopted as "uploaded logo" in `b0fdd4c` (2026-11-13), replaced in `73d3cbe` and `366acf4` (2026-12-07) |
| `favicon.png` | Site icon and web-app manifest icon, 512x512 | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | No metadata. Added in `ac85502`, replaced in `73d3cbe` and `366acf4` |
| `sonk/logo.png` | sonk game logo, 1024x512 (game header, game page, share images). Reads "classic sonk"; the owner's redesign replaced the "ZINGER" artwork on 2026-12-14 (#71) | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | No metadata. Added in `fbe87ae` (2026-11-13) as `zinger/logo.png`; moved to `sonk/` in #71 |
| `sonk/packs/original.png` | Original prompt pack logo, "sonk" with "original" below, 654x348 (lobby pack picker, `/health`) | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Owner statement, 2026-12-15 (#83). Supplied as 1024x512; transparent margin trimmed to 16 px |
| `sonk/packs/nsfw.png` | Mature (18+) prompt pack logo, "sonk" with "mature 18+" below, 644x335 (lobby pack picker, `/health`) | Owner, original work | Owner's own work; all rights reserved | Yes | None needed | Owner statement, 2026-12-15 (#83). Supplied as 1024x512; transparent margin trimmed to 16 px |
| `sonk/players/1.png` to `8.png` | Eight player avatars, 512x512 each (one row covers all eight) | Owner, original work (XMP title `Untitled Artwork`) | Owner's own work; all rights reserved | Yes | None needed | Display P3 colour profile, 132 dpi, XMP Core 6.0.0; no author, software or rights fields. Added in `3b59af2` as `zinger_1.png` to `zinger_8.png`, moved in `fbe87ae` to `zinger/players/`, then to `sonk/players/` in #71 |

The 2026-12-07 logo and favicon commits carry a `Co-Authored-By: Claude` trailer. That
records the tool that made the commit, not who made the images.

### Highest risk

No shipped media is now without a recorded source. The music, images and `round-start.mp3`
are the owner's own work; the other sound effects are from Pixabay.

## Third-party code

### Frontend (npm)

`pnpm licenses list --prod` in the frontend container (2026-12-14) lists 76 production
packages: 58 MIT, 6 Apache-2.0, 6 ISC, 1 BSD-3-Clause, 1 0BSD and the four below. The full
list including development tools (420 packages) adds only permissive licences plus MPL-2.0
(`axe-core`, `lightningcss`), which are build and test tools and do not ship.

| Package | Licence | Where it runs | Note |
| --- | --- | --- | --- |
| `gsap` 3.15.1, `@gsap/react` 2.1.2 | GSAP Standard "no charge" licence (proprietary, not open source) | Browser bundle | Free use is permitted ([DECISIONS 2026-12-08](../DECISIONS.md)). Re-read <https://gsap.com/standard-license> before any sale or change of business model |
| `@img/sharp-libvips-linux-x64` 1.3.4 | LGPL-3.0-or-later | Server only: `sharp` optimises `next/image` images under `next start` | Unmodified, dynamically loaded library; nothing reaches the browser. Vercel uses its own image service. If a server image is ever given to others, include the LGPL notice |
| `caniuse-lite` | CC-BY-4.0 | Build only (browser targets) | Browser support data; attribution is in the package |

`scripts/measure-cls` has its own development-only package: `playwright` 1.66.0
(Apache-2.0), which drives browsers to measure layout shift. It does not ship.
`scripts/a11y-scan` likewise has `playwright` 1.66.0 and `@axe-core/playwright` 4.14.1
(MPL-2.0, with `axe-core` 4.14.1, MPL-2.0), which run accessibility checks. It does not ship.

The copied neobrutalism.dev components are MIT; their notice is in
[neobrutalism-components.txt](neobrutalism-components.txt).

### Backend (Go)

`go list -deps ./cmd/...` in the backend container shows 11 modules compiled into the
binaries; each licence file was read from the module cache. The rest of `go.mod`'s module
graph (mostly goose's optional database drivers) is never compiled.

| Module | Licence |
| --- | --- |
| `github.com/coder/websocket` v1.8.15 | ISC |
| `github.com/jackc/pgx/v5` v5.12.0, `pgpassfile` v1.0.0, `pgservicefile`, `puddle/v2` v2.2.3 | MIT |
| `github.com/pressly/goose/v3` v3.29.0 | MIT |
| `github.com/mfridman/interpolate` v0.0.2 | MIT |
| `go.uber.org/multierr` v1.11.0 | MIT |
| `github.com/sethvargo/go-retry` v0.5.0 | Apache-2.0 |
| `golang.org/x/sync` v0.24.0, `golang.org/x/text` v0.43.0 | BSD-3-Clause |

The Go standard library is BSD-3-Clause.

**Result:** no GPL, AGPL, SSPL, non-commercial or unknown licence in runtime code. The only
copyleft is LGPL `libvips` on the server, and GSAP is free but proprietary.

## Owner decisions

1. **Sound effects: done** (2026-12-14). Each is from Pixabay or the owner's own work.
2. **Keep the project files** for the music, logos and avatars. They show that these are
   your own work if anyone ever asks.
3. **Repository licence: decided 2026-12-14.** All rights reserved, stated in the root
   [`LICENSE`](../../LICENSE) and recorded in [DECISIONS.md](../DECISIONS.md).
4. **Decide whether the site needs a credits line** (the footer is planned in #14).
   Nothing confirmed so far requires in-app credit: the MIT, ISC, BSD and Apache notices are
   satisfied by keeping licence files with the code (check the GSAP terms for any credit
   rule).
   Your own music and art need no credit. A credit is needed only if a replacement sound
   uses a licence that asks for one, for example CC-BY.

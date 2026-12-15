# Asset and dependency licences

Where every shipped media file came from, the licences of third-party code, and what the
owner still has to decide. Tracking issue: #19. Recorded 2026-12-14.

This page records only what the repository shows: git history, commit messages, PR
descriptions, [DECISIONS.md](../DECISIONS.md) and metadata embedded in the files. No
commit, PR or doc names a creator, source or licence for any media file. Anything not
shown is marked **Unknown — owner to confirm**. Do not fill a cell from memory or
guesswork; replace it only with a source you can point to (a receipt, a licence page, your
own project file).

## Shipped media

All shipped media is in `frontend/public/`; there is none elsewhere in the repository. The
site uses system fonts, so no font files ship. Every file was committed by the repository
owner (Noah Stewart) as a binary with no source or licence note.

"Unknown" below means **Unknown — owner to confirm**.

### Music

Background music chosen by phase (`room-lobby.tsx`, `zinger-audio.ts`). None has ID3
tags; the files hold only LAME encoder headers.

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `audio/songs/waiting.mp3` | Lobby waiting music | Unknown | Unknown | Unknown | Unknown | Added in `e3f4978` (2026-11-13) |
| `audio/songs/zinger/gameplay.mp3` | Zinger answering-phase music | Unknown | Unknown | Unknown | Unknown | Added in `e3f4978` (2026-11-13) |
| `audio/songs/zinger/voting.mp3` | Zinger voting-phase music | Unknown | Unknown | Unknown | Unknown | Added in `e3f4978` (2026-11-13) |
| `audio/songs/zinger/leaderboards.mp3` | Zinger leaderboard music after rounds one and two | Unknown | Unknown | Unknown | Unknown | Added in `4df7cd7` (2026-11-13) |

### Sound effects

Played once by `frontend/src/lib/sound-effects.ts`. Tag values are quoted exactly.

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `audio/sound-effects/zinger/reveal-answer.mp3` | Answer reveal | **Tags name a commercial sound library:** artist `Hollywood Edge`, album `Cartoon Trax`, title `539 Various Swishes (8)` | Unknown | Unknown | Unknown | ID3 tags; converted with FFmpeg (`Lavf58.76.100`). Added in `e51a879` |
| `audio/sound-effects/zinger/first.mp3` | Podium: first place | Unknown; exported from FL Studio | Unknown | Unknown | Unknown | ID3 `TENC` `LAME in FL Studio 2024`, `TYER` `2024`. Added in `e51a879` |
| `audio/sound-effects/zinger/second.mp3` | Podium: second place | Unknown; converted from an MP4 container | Unknown | Unknown | Unknown | ID3 `TXXX` `iso6mp41`; LAME 3.100. Added in `e51a879` |
| `audio/sound-effects/zinger/third.mp3` | Podium: third place | Unknown; converted with FFmpeg from an MP4 whose major brand is `dash` (the MPEG-DASH streaming format), so possibly taken from a streamed video | Unknown | Unknown | Unknown | ID3 `TXXX` `major_brand` `dash`; `Lavf60.16.100`. Added in `e51a879` |
| `audio/sound-effects/zinger/select.mp3` | Tap when voting or submitting an answer | Unknown; converted with FFmpeg from an MP4 recorded or edited on an Android 10 device | Unknown | Unknown | Unknown | ID3 `TXXX` `com.android.version` `10`; `Lavf57.83.100`. Added in `e51a879` |
| `audio/sound-effects/zinger/add-points.mp3` | Points added after a vote reveal | Unknown | Unknown | Unknown | Unknown | No tags. Added in `e51a879` |
| `audio/sound-effects/zinger/drumroll.mp3` | Podium drumroll before first place | Unknown | Unknown | Unknown | Unknown | ID3 `TSSE` `LAME 64bits version 3.98.2`. Added in `e51a879` |
| `audio/sound-effects/zinger/reveal-votes.mp3` | Vote reveal | Unknown | Unknown | Unknown | Unknown | ID3 `TSSE` `Lavf60.16.100` only. Added in `e51a879` |
| `audio/sound-effects/zinger/round-start.mp3` | Round intro | Unknown | Unknown | Unknown | Unknown | No tags. Added in `efe6abc` |
| `audio/sound-effects/zinger/show-question.mp3` | Question entrance. **Unused** since `efe6abc` removed it from `sound-effects.ts`, but still deployed | Unknown | Unknown | Unknown | Unknown | No tags. Added in `dc81607` |

### Images

| Path | What it is | Creator / source | Licence | Commercial use | Attribution | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `logo.png` | sonk.party logo, 1024x512 (home, lobby, share images) | Unknown | Unknown | Unknown | Unknown | No metadata. Added in `ac85502`, adopted as "uploaded logo" in `b0fdd4c` (2026-11-13), replaced in `73d3cbe` and `366acf4` (2026-12-07) |
| `favicon.png` | Site icon and web-app manifest icon, 512x512 | Unknown | Unknown | Unknown | Unknown | No metadata. Added in `ac85502`, replaced in `73d3cbe` and `366acf4` |
| `zinger/logo.png` | Zinger game logo, 1024x512 (game header, game page, share images) | Unknown | Unknown | Unknown | Unknown | No metadata. Added in `fbe87ae` (2026-11-13) |
| `zinger/players/1.png` to `8.png` | Eight player avatars, 512x512 each (one row covers all eight) | Unknown. XMP title `Untitled Artwork`, the default document name of some drawing apps, which suggests drawn artwork but names no artist | Unknown | Unknown | Unknown | Display P3 colour profile, 132 dpi, XMP Core 6.0.0; no author, software or rights fields. Added in `3b59af2` as `zinger_1.png` to `zinger_8.png`, moved in `fbe87ae` |

The 2026-12-07 logo and favicon commits carry a `Co-Authored-By: Claude` trailer. That
records the tool that made the commit, not who made the images.

### Highest risk

1. **`reveal-answer.mp3`** names a commercial sound-effects library in its own tags. Unless
   the owner holds a licence that covers distribution in a website, replace it.
2. **`third.mp3`**, **`select.mp3`** and **`second.mp3`** were converted from video or
   phone containers, and `third.mp3` from a streaming format. Confirm where each came from.
3. **The four music tracks** play for most of a session and have no trace of origin.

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

1. **Fill in every Unknown above**, starting with the highest-risk files. For each, record
   the creator or site, the licence (with a link or receipt), whether commercial use is
   allowed and the required credit text.
2. **Replace any asset whose licence you cannot establish.** Replacing with your own work,
   or with assets under a licence such as CC0 that needs no credit, keeps the footer simple.
   Deleting the unused `show-question.mp3` removes one unknown.
3. **Decide the repository's own licence.** The repository is public with no `LICENSE`
   file, which means all rights reserved: others may read the code but not reuse it. That
   may be what you want. Record the choice in [DECISIONS.md](../DECISIONS.md) either way.
4. **Decide whether the site needs a credits line** (the footer is planned in #14).
   Nothing confirmed so far requires in-app credit: the MIT, ISC, BSD and Apache notices are
   satisfied by keeping licence files with the code (check the GSAP terms for any credit
   rule).
   A credit is needed only if a confirmed asset licence asks for one, for example CC-BY:
   "Music: <title> by <creator>, <licence> (<link>)". Fill this in once the table is complete.

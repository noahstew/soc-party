# Frontend conventions

Root AGENTS.md applies. App Router routes/layout: src/app; reusable UI: src/components;
utilities/protocol mirror: src/lib; platform/game UI: src/platform and src/games.
Use strict TypeScript, Tailwind, semantic accessible HTML and mobile-first layouts.
Keep server-only API URLs on the server; browsers cannot resolve Docker service names.
Use one socket per tab; future countdowns derive from server deadlines.

Frontend branding is **sonk.party** (planned frontend domain: `sonk.party`).
Use it in UI copy, metadata and frontend package naming. Backend/module/repository
names remain `soc-party`. Browser storage keys use the `sonk-party.` prefix
(`guest`, `name`, `music-volume`, `effects-volume`); renaming them again drops saved names,
volumes and room recovery, so add a migration if one is ever needed after launch.
Every key must be listed in `browserStorageKeys` (`src/lib/site.ts`), which `/privacy` renders;
a test fails on unlisted keys. Adding cookies, analytics, ads or any third-party script needs a
consent mechanism and a privacy policy update first.

Page metadata comes from `pageMetadata` in `src/lib/site.ts`. Public game copy lives in
`src/games/catalog.ts`, which drives `/games/<id>`, share images, the sitemap and JSON-LD; keep it
in step with the game rules. Rooms and diagnostics stay `noindex`.

Colocate meaningful `.test.tsx` tests; use Vitest + React Testing Library, mock fetch
at the boundary and assert visible outcomes including failure states.
Host commands: `pnpm --dir frontend <test|lint|typecheck|build>`; Docker checks use Make.
Component source/extension guidance: `src/components/README.md` (read for UI changes).

Default user feedback: use `useToast().notify(message, event)` from
`src/lib/use-toast.ts` for error, info, warning and success notifications.
The root layout mounts the single global ToastProvider; do not add local providers,
inline action alerts or native validation popups. Forms using custom validation must
set `noValidate`. Preserve the bottom-right placement, distinct pastel event accents, neobrutalist
outline/shadow, three-second timeout, smooth entry/fade and reduced-motion support. See `src/components/README.md` for behavior. `ServerWakeup` (root layout) shows a persistent
waking-up toast then success when the backend is slow to answer `/healthz`.

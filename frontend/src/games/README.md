# Game UI

`live-game.tsx` picks the screen, tab title and audio for whichever game the room is playing.

Forgery: `forgery-game.tsx` (all phases) and `forgery-meta.ts` (titles, audio). It shares
`answer-editor.tsx`, the scoreboard and the podium with sonk.

sonk's player interface: `sonk-game.tsx` (phases), `sonk-scene.tsx` (voting and
reveal), `sonk-rounds.tsx` (intro and scoreboard), `sonk-podium.tsx`.

Motion is GSAP (`motion.ts`): wrap items in `Slab` (the shadow plate), animate wrappers with
`slam`, and always cover reduced motion, reconnects (skip entrances already past) and unmount.
See docs/games/sonk.md, Motion. Animate transform and opacity only, and never let motion gate input.

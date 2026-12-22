# Game UI

sonk's player interface: `sonk-game.tsx` (phases), `sonk-scene.tsx` (voting and
reveal), `sonk-rounds.tsx` (intro and scoreboard), `sonk-podium.tsx`, `share-result.tsx`
(share button) and `result-card.ts` (the shared image, drawn on a canvas).

Motion is GSAP (`motion.ts`): wrap items in `Slab` (the shadow plate), animate wrappers with
`slam`, and always cover reduced motion, reconnects (skip entrances already past) and unmount.
See docs/games/sonk.md, Motion. Animate transform and opacity only, and never let motion gate input.

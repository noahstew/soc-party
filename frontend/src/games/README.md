# Game UI

Zinger's player interface: `zinger-game.tsx` (phases), `zinger-scene.tsx` (voting and
reveal), `zinger-rounds.tsx` (intro and scoreboard), `zinger-podium.tsx`.

Motion is GSAP (`motion.ts`): wrap items in `Slab` (the shadow plate), animate wrappers with
`slam`, and always cover reduced motion, reconnects (skip entrances already past) and unmount.
See docs/games/zinger.md, Motion. Animate transform and opacity only, and never let motion gate input.

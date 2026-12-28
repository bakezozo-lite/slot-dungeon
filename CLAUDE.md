# Slot Dungeon

Browser pixel-art dungeon crawler with a slot machine core. TypeScript, Vite, Phaser 3. No backend.

Start with `docs/STATUS.md` (current state) and `docs/PLAN.md` (design).

## Commands
- `npm run dev`: dev server
- `npm test`: unit tests (vitest)
- `npm run build`: typecheck + `dist/` + single-file `play/slot-dungeon.html`
- `npm run sim`: balance simulation over many seeded runs
- `npm run playtest`: headless browser playthrough with screenshots

## Rules
- `src/core` and `src/data` must never import Phaser or touch the DOM.
- All randomness in game logic goes through the seeded `Rng`. `Math.random` only for cosmetic effects.
- Numbers (odds, prices, stats) live in `src/data`, not in logic or UI code.
- Every colour comes from `src/art/palette.ts`. Scale by whole pixels only.
- UI must work in landscape (400x225 min) and portrait (225x390 min).
- Coins are earned in play only. No real money, ads or purchases.
- Work on a branch, never `main`. Update STATUS.md with every milestone.

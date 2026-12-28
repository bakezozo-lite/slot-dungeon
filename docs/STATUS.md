# Status

_Read this first when continuing the work._

## Done
- M0: plan, status, CLAUDE.md, draft PR

## In progress
- M1: ugly but playable loop

## Next
- M2 slot machine depth

## Decisions
- Phaser 3.90 rather than the newer 4.x: mature, well-known API, and nothing here needs v4.
- One shared strip for all three reels (not three separate strips): edits matter more and the odds are easy to read.
- One free spin after each fight; coins pay for extra spins, re-spins, edits and shops.
- Logic is pure TypeScript in `src/core`, without Phaser, so it can be tested and simulated.

## Known bugs
- none yet

## Not tested here
- nothing yet

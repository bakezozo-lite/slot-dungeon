# Status

_Read this first when continuing the work._

## Done
All milestones M0-M6: a complete run from title screen to win or loss, 3 areas, 14 enemy types (3 bosses),
8 abilities, 25 items, 14 relics, 8 events, shops, 3 loadouts, 7 permanent unlocks, saving, tutorial tips,
pause, mute, generated art, sound effects and music, single-file offline build.

## In progress: second polish round (branch, not yet merged)
- Volume sliders (0-10) for sound and music, on the title screen and in the pause menu. Mute keeps the level.
- Swapping characters on the title screen no longer resets the background; the hero stands clear of the buttons.
- The "Your reels" list could grow over the TAKE button. It now adds columns instead of height; checked with 16 kinds.

## Done: first polish round after the first human playtest (merged, PR 2)
First human run: a win on the first try as Knight, 48 enemies, 35 spins, 6 jackpots. Feedback: fun, rough edges.
- Every event and the shop now has an animated sprite (`src/art/encounters.ts`) that the hero walks up to before the panel opens. A test fails if an event has none.
- Event panels sit beside the encounter. The shop panel shows the trader.
- End screen: no longer under the HUD, lists all unlocks with what they do, shows real run time, honest progress bar.
- Gold piles in the Gilded Vault redrawn. Cooldown numbers no longer overlap a bright icon. Floating numbers stack upwards instead of overlapping.

## Next (best ideas)
1. Play it by hand and tune feel: sound levels, spin length, fight length.
2. Give armor builds a stronger way to deal damage. Their last boss takes about 2 minutes in simulation.
3. More variety per area (a second boss, more events), once the feel is right.

## Balance (npm run sim 400)
Raised after the first human run was a win: normal enemies hit harder, areas 2 and 3 more so, and less healing between fights. Health was mostly left alone to keep fights short.
Win rate of simulated players: ignores reel shaping 7%, random choices 4%, focused builds 36-68% (was 19%, 9%, 52-78%). From 200 runs each.
Estimated run length 16-20 minutes at 1x: fight time plus assumed thinking time. A test bot that clicks instantly won a full run in about 7 minutes, so the 15-20 minute target is unproven until a person plays.

## Decisions
- Phaser 3.90 rather than the newer 4.x: mature, well-known API, nothing here needs v4.
- One shared strip for all three reels: edits matter more and odds are easy to read.
- One free spin after each fight (2 after a boss); coins pay for extra spins, re-spins and shops.
- Adding a symbol is free, once per stop. Simulation showed that paid edits were not worth their price, which killed the core idea.
- Triples are taken automatically after the celebration, since re-spinning one never makes sense.
- Logic is pure TypeScript in `src/core`, without Phaser. A reload during a fight restarts that fight from the same seed.
- `play/slot-dungeon.html` is committed on purpose, so the game can be opened without building.
- Milestones 1-6 landed in fewer, larger commits than planned, because logic, art and UI were built as separate layers.

## Known issues
- Windows smaller than about 800x450 device pixels use fractional scaling, so pixels look slightly uneven there.
- The rest of a long item list in the Build window's Details page is cut off with "...".

## Tested
- Unit tests: odds, payouts, locks, meter, edits, combat, every ability, item and event, unlocks, save determinism, difficulty band.
- Headless Chromium with real clicks and taps: 1280x720, 390x844, 844x340, 375x560. Later areas were reached with a boosted hero.
- Two full runs by the test bot with a normal hero, on a build from just before the last boss tuning: a win at 1x on desktop (about 7 minutes, instant clicks) and a death in area 2 on portrait at 2x. No console errors.
- `npm run checks`: resume, rotation, keyboard-only play, walking up to every event and the shop, volume sliders, reel list overlap, mute, damaged saves, win and death screens, ability replacement.

## Not tested here
- Real phones, Safari and Firefox. Only headless Chromium was available.
- How the sound and music actually sound. Checked by signal only: every effect is audible and unclipped, music plays, mute is fully silent.
- Whether it is fun, and real run length with a human playing.

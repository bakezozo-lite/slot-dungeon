# Slot Dungeon: Plan

A side-scrolling dungeon crawler where the slot machine is the build engine.
You do not pick a class; you **shape the reels** and the reels shape you.

## 1. Game loop

```
walk right -> fight -> coins -> slot machine stop -> reward -> (edit reels) -> walk on
      event / shop between fights, boss ends each area, 3 areas = 1 run (15-20 min)
```

Route per area: `fight, fight, event, fight, fight, shop, elite fight, boss`.
Every fight is followed by a slot stop. Death ends the run. Runs pay out *chips*
that advance a small permanent unlock track.

Time budget: 18 fights x ~20s + 24 walks x ~3s + 18 slot stops x ~25s + 6 events/shops x ~20s = ~17 min.

## 2. Slot machine

**One shared strip.** All three reels use the same strip of symbols (start: 10).
Each reel stops on a uniformly random strip entry, so the odds are honest and visible:
a symbol that fills `p` of the strip lands on each reel with chance `p`.
Editing one symbol therefore changes all three reels at once, which makes edits matter.

| Symbol | Class | Single (consolation) | Pair | Triple |
|---|---|---|---|---|
| Sword (raw attack) / Dagger (speed, crit, poison) | weapon | small ATK | pick 1 of 2 weapon items | pick 1 of 3, x2.5 power |
| Shield | armor | small shield for next fight | pick 1 of 2 armor items | pick 1 of 3, x2.5 power |
| Tome | ability | small ability power | learn / level an ability | pick 1 of 3, more levels |
| Heart | healing | small heal | pick 1 of 2 heal options | pick 1 of 3, x2.5 power |
| Coin | coins | few coins | bag of coins | coin jackpot |
| Relic | relic | relic shard (4 shards = relic) | pick 1 of 2 relics | pick 2 of 3 relics |
| Wild | special | coins | matches anything | matches anything |
| Skull | curse | nothing | small coins | cursed jackpot: coins + relic |

- **Every symbol pays.** Symbols outside the match still pay their single value.
- **Base odds** (starter strip 2/2/2/2/1/1): triple 3.4%, pair 43.8%, none 52.8%, before
  player influence. Unit tests check these analytically and by sampling.
- **Jackpot meter.** Taking a miss charges it by 2, a pair by 1. At 10 the next spin is a
  guaranteed triple of a random strip symbol. So bad luck is always banked.
- **Luck** (stat): % chance that the odd reel *nudges* into a match.

Player influence:
- **Spin**: one free spin per stop; extra spins cost rising coins.
- **Lock + re-spin**: after a spin, lock reels and pay to re-spin the rest. Locks cost more
  the more you hold; the price rises with each re-spin at the same stop.
- **Edit** (one per stop; adding is free, removing and gilding cost a few coins; also in shops/events): add 1 of 3 offered symbols,
  remove a symbol, or gild one (gold: +25% potency per gold symbol in the match, double single value).
- Strip size limits: 6 to 16.

Spins take ~1.3s, slow down the last reel when two match, and can be skipped by tapping.

## 3. Combat

Fixed-step simulation (50 ms) in pure TypeScript, no Phaser. The view only plays back events.

- Hero attacks the nearest enemy automatically. Up to 3 abilities with cooldowns, triggered by the player.
- Auto-ability toggle, 1x/2x speed.
- Damage taken = `dmg * 45 / (45 + armor)`, then shield absorbs, then HP. Dodge can negate it.
- Crits x2. Poison, burn, stun, lifesteal, thorns, regen as simple effects.
- Some enemies **wind up heavy attacks** (telegraphed): stun or shield at the right time
  beats auto-casting. That is where manual play earns its keep.
- Each fight gives coins per kill.

## 4. Content

- **Areas**: 1 Forgotten Crypt, 2 Fungal Hollow, 3 Gilded Vault.
- **Enemies**: slime, bat, skeleton, bone archer / shroom, spider, goblin thief / imp, cursed knight, mimic, card cultist.
- **Bosses**: Bone King (summons), Broodmother (poison, spiderlings), One-Armed Bandit (a living slot machine that spins its own attacks).
- **Abilities (8)**: Power Strike, Fireball, Frost Nova, Whirlwind, Chain Bolt, Holy Light, Shield Wall, Venom Flask.
- **Items (20+)**: weapon, armor and healing pools; plus 14 relics with rule-changing effects.
- **Events (8)**, one shop per area.
- **Unlock track**: starting coins, extra relics, wild symbol, two alternate loadouts (Rogue, Mage).

## 5. Art and sound

- Internal resolution is ~400x225 landscape / ~225x390 portrait. The largest **integer** number of device
  pixels per game pixel is used and the view grows to fill the screen, so no letterbox and no blur.
  Only when a window is too small for 2x is a fractional factor used.
- One 32-colour palette (`src/art/palette.ts`). Every pixel comes from it.
- Heroes/enemies on 48x48 frames, bosses on 80x80, reel symbols 24x24, icons 16x16. Drawn by code on an indexed pixel grid with automatic outlines.
- Animations: idle, walk, attack, hit, death for every character.
- Parallax: 3 layers + ground per area, generated.
- Own pixel font, drawn in code.
- WebAudio synth for sound effects and simple chiptune loops. No audio files.

## 6. Code structure

```
src/data/    symbols, items, abilities, relics, enemies, areas, events, unlocks, balance   (data only)
src/core/    rng, reels, combat, run, rewards, meta, bot                                    (pure logic, tested)
src/art/     palette, pixel grid, font, characters, icons, backgrounds                      (texture generation)
src/audio/   synth, music
src/game/    Phaser scenes and UI
tests/       vitest
scripts/     simulate (balance), single-file build, browser playtest, art sheets
play/        committed single-file build, opens offline
```

## 7. Milestones

- [x] **M0 Plan**: PLAN, STATUS, CLAUDE.md, draft PR
- [x] **M1 Ugly but playable**: walk, auto-fight, coins, spin, reward, next fight, death, restart
- [x] **M2 Slot machine**: match tiers, locks, re-spins, editing reels, odds tests
- [x] **M3 Content**: abilities, 6+ enemies, 20+ items, area 1 and boss
- [x] **M4 Look and sound**: pixel art, animation, sound, jackpot effects
- [x] **M5 Full run**: areas 2-3, shop, events, unlocks, saving
- [x] **M6 Finish**: title, tutorial, pause, mute, balance, bug fixing, README

Each milestone: unit tests, build, browser playtest on desktop + phone, screenshots reviewed.

## 8. Risks

| Risk | Answer |
|---|---|
| Session is cut off | Small commits, push after each step, STATUS.md always current |
| Code-drawn art looks bad | Shared rig + outline pass, contact sheets reviewed as images |
| Snowball builds or hopeless runs | Bot simulates hundreds of seeded runs with several strategies |
| Portrait UI cramped | Layouts computed from the view size; both orientations tested each milestone |
| Audio cannot be heard here | Verify rendered signal numerically, note it in STATUS.md |
| Logic and view drift apart | Logic is headless and serialisable; the view reads state and plays events |

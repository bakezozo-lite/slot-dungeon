# Slot Dungeon

A pixel-art dungeon crawler where a slot machine builds your hero. Runs in the browser, plays offline, 15-20 minutes a run.

## Play

Open **[`play/slot-dungeon.html`](play/slot-dungeon.html)** in any modern browser. It is one file and needs no internet.
On a phone, both portrait and landscape work.

Your progress is saved in the browser. A run can be continued after closing the page.

## How it works

1. **Fight.** You walk and attack by yourself. Trigger up to 3 abilities. When an enemy flashes with a **!**, stun it to break the heavy attack, or raise a shield.
2. **Spin.** Every win brings the slot machine and one free spin.
   - Three alike: a powerful reward. Two alike: a normal one. Every other symbol still pays a little.
   - **Lock** up to two reels and pay coins to **re-spin** the rest.
   - The bulbs are the **jackpot meter**. Bad luck fills it; when full, the next spin is a sure three of a kind.
3. **Shape the reels.** Once per stop you can add, remove or gild a symbol. All three reels share one strip, so more swords means more sword matches.
4. **Go deeper.** Three areas, each with fights, an event, a shop and a boss. Death ends the run, but chips carry over and unlock new things.

Coins only come from playing. There is nothing to buy.

| Key | Action |
|---|---|
| 1 2 3 | Abilities, lock reels, pick cards |
| Space | Main button (spin, take, go) |
| R / E | Re-spin / edit reels |
| A / F | Auto abilities / 1x-2x speed |
| B / P | Build / pause |
| M / N | Mute sound / music (in the pause menu). M on the title opens sound settings with volume sliders |

Add `?seed=anything` to the address to replay the same dungeon and spins.

## Develop

```bash
npm install
npm run dev        # dev server
npm test           # unit tests
npm run build      # typecheck, dist/ and play/slot-dungeon.html
npm run sim        # balance report over many simulated runs
npm run playtest   # headless browser playthrough with screenshots in shots/
npm run checks     # save, rotation, keyboard and end-screen checks
```

The browser scripts expect Playwright with Chromium to be available. Design is in `docs/PLAN.md`, current state in `docs/STATUS.md`.

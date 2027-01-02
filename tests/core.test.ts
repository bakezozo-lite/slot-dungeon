import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../src/data/balance';
import { AREAS, ENEMIES } from '../src/data/enemies';
import { EVENTS } from '../src/data/events';
import { ABILITY_IDS, ITEMS, RELICS } from '../src/data/items';
import { LOADOUTS } from '../src/data/symbols';
import { playRun } from '../src/core/bot';
import { Combat } from '../src/core/combat';
import { bankRun, chipsFor, newMeta, unlockedIds } from '../src/core/meta';
import { evaluate, odds } from '../src/core/reels';
import { ENC_ORDER, encFrame, ENCOUNTERS } from '../src/art/encounters';
import { Rng } from '../src/core/rng';
import * as R from '../src/core/run';
import type { Run, StripSym, SymbolId } from '../src/core/types';

const S = (...ids: SymbolId[]): StripSym[] => ids.map((id) => ({ id, gold: false }));
const atSlot = (seed = 1): Run => { const r = R.newRun(seed); r.coins = 500; R.enterSlot(r, 1); return r; };
/** Force the reels to show given symbols (adds them to the strip). */
const show = (r: Run, ...ids: SymbolId[]) => { r.strip = S(...ids, 'sword', 'heart', 'coin'); r.slot!.stops = [0, 1, 2]; r.slot!.result = 'open'; };

describe('rng', () => {
  it('is deterministic and uniform', () => {
    const a = new Rng(5), b = new Rng(5);
    expect(Array.from({ length: 50 }, () => a.next())).toEqual(Array.from({ length: 50 }, () => b.next()));
    const c = new Rng(9), n = Array(10).fill(0);
    for (let i = 0; i < 100000; i++) n[c.int(10)]++;
    n.forEach((x) => expect(Math.abs(x - 10000)).toBeLessThan(500));
  });
});

describe('match evaluation', () => {
  it('ranks none, pair and triple', () => {
    expect(evaluate(S('sword', 'shield', 'heart')).tier).toBe('none');
    expect(evaluate(S('sword', 'shield', 'sword'))).toMatchObject({ tier: 'pair', symbol: 'sword', reels: [0, 2] });
    expect(evaluate(S('coin', 'coin', 'coin'))).toMatchObject({ tier: 'triple', symbol: 'coin' });
  });
  it('wilds match the most valuable option, but never skulls', () => {
    expect(evaluate(S('wild', 'coin', 'tome'))).toMatchObject({ tier: 'pair', symbol: 'tome' });
    expect(evaluate(S('wild', 'coin', 'coin'))).toMatchObject({ tier: 'triple', symbol: 'coin' });
    expect(evaluate(S('wild', 'wild', 'coin'))).toMatchObject({ tier: 'triple', symbol: 'coin' });
    expect(evaluate(S('wild', 'wild', 'wild'))).toMatchObject({ tier: 'triple', symbol: 'wild' });
    expect(evaluate(S('wild', 'skull', 'skull'))).toMatchObject({ tier: 'pair', symbol: 'skull' });
    expect(evaluate(S('wild', 'wild', 'skull')).tier).toBe('none');
  });
  it('counts gold only inside the match', () => {
    const s = S('sword', 'sword', 'heart'); s[0].gold = true; s[2].gold = true;
    expect(evaluate(s).golds).toBe(1);
  });
});

describe('odds', () => {
  it('starter strip matches the documented numbers', () => {
    const o = odds(LOADOUTS[0].strip());
    expect(o.triple).toBeCloseTo(0.034, 6); expect(o.pair).toBeCloseTo(0.438, 6); expect(o.none).toBeCloseTo(0.528, 6);
  });
  it('sampled spins agree with the exact odds', () => {
    const run = atSlot(3), n = 40000, seen = { none: 0, pair: 0, triple: 0 };
    for (let i = 0; i < n; i++) { run.meter = 0; run.slot!.free = 1; run.slot!.result = 'none'; R.spin(run); seen[R.currentMatch(run).tier]++; }
    const o = odds(run.strip);
    for (const k of ['none', 'pair', 'triple'] as const) expect(Math.abs(seen[k] / n - o[k])).toBeLessThan(0.01);
  });
  it('holding a pair gives the plain symbol chance of a triple', () => {
    const [a] = S('sword');
    expect(odds(LOADOUTS[0].strip(), [a, a, null]).triple).toBeCloseTo(0.2, 6);
  });
  it('focusing the strip raises the odds', () => {
    expect(odds(S('sword', 'sword', 'sword', 'sword', 'shield', 'heart')).triple).toBeGreaterThan(0.29);
  });
});

describe('slot stop', () => {
  it('first spin is free, later spins cost rising coins', () => {
    const r = atSlot(); expect(R.spinCost(r)).toBe(0);
    expect(R.spin(r)).toBe(true); expect(r.coins).toBe(500);
    expect(R.spin(r)).toBe(false); // must take first
    show(r, 'sword', 'shield', 'skull'); R.take(r);
    expect(R.spinCost(r)).toBe(B.slot.extraSpin);
    R.spin(r); expect(r.coins).toBe(500 - B.slot.extraSpin);
    show(r, 'sword', 'shield', 'skull'); R.take(r);
    expect(R.spinCost(r)).toBe(B.slot.extraSpin + B.slot.extraSpinStep);
  });
  it('locked reels keep their symbol, cost more, and at most two hold', () => {
    const r = atSlot(); R.spin(r); const base = R.respinCost(r);
    expect(R.toggleLock(r, 0)).toBe(true); expect(R.toggleLock(r, 1)).toBe(true); expect(R.toggleLock(r, 2)).toBe(false);
    expect(R.respinCost(r)).toBeGreaterThan(base);
    const held = r.slot!.stops!.slice(0, 2);
    for (let i = 0; i < 10; i++) { R.respin(r); expect(r.slot!.stops!.slice(0, 2)).toEqual(held); }
  });
  it('cannot re-spin or spin without coins', () => {
    const r = atSlot(); R.spin(r); r.coins = 0;
    expect(R.respin(r)).toBe(false); R.take(r); r.rewards = []; expect(R.canSpin(r)).toBe(false);
  });
  it('every non-skull symbol pays something on a miss', () => {
    const r = atSlot(); r.hp = 50; R.spin(r); show(r, 'sword', 'heart', 'coin'); const before = { ...r.stats }, coins = r.coins;
    const t = R.take(r)!;
    expect(t.payouts).toHaveLength(3); expect(r.stats.atk).toBeGreaterThan(before.atk); expect(r.hp).toBeGreaterThan(50); expect(r.coins).toBeGreaterThan(coins);
  });
  it('triples are stronger than pairs', () => {
    const power = (ids: SymbolId[]) => { const r = atSlot(); R.spin(r); show(r, ...ids); R.take(r); return (r.rewards[0].options[0] as { potency: number }).potency; };
    expect(power(['sword', 'sword', 'sword'])).toBeGreaterThan(power(['sword', 'sword', 'heart']) * 2);
  });
  it('a full jackpot meter guarantees a triple and empties', () => {
    for (let i = 0; i < 100; i++) { const r = atSlot(i); r.meter = B.slot.meterMax; R.spin(r); expect(R.currentMatch(r).tier).toBe('triple'); expect(r.meter).toBe(0); }
  });
  it('100% luck always nudges into at least a pair', () => {
    for (let i = 0; i < 200; i++) { const r = atSlot(i); r.stats.luck = 100; R.spin(r); expect(R.currentMatch(r).tier).not.toBe('none'); }
  });
  it('four shards become a relic reward', () => {
    const r = atSlot(); r.shards = B.slot.shardsPerRelic - 1; R.spin(r); show(r, 'relic', 'sword', 'heart'); R.take(r);
    expect(r.shards).toBe(0); expect(r.rewards[0].options[0].kind).toBe('relic');
  });
});

describe('reel editing', () => {
  it('adds, removes and gilds once per stop', () => {
    const r = atSlot(), n = r.strip.length;
    expect(R.editStrip(r, 'add', 0)).toBe(true); expect(r.strip).toHaveLength(n + 1);
    expect(R.editStrip(r, 'remove', 0)).toBe(false);
    R.enterSlot(r, 1); const c = r.coins; expect(R.editStrip(r, 'remove', 0)).toBe(true); expect(r.strip).toHaveLength(n); expect(r.coins).toBeLessThan(c);
    R.enterSlot(r, 1); expect(R.editStrip(r, 'gild', 1)).toBe(true); expect(r.strip[1].gold).toBe(true);
  });
  it('respects strip limits', () => {
    const r = atSlot(); r.strip = r.strip.slice(0, B.strip.min); expect(R.editStrip(r, 'remove', 0)).toBe(false);
    r.strip = Array.from({ length: B.strip.max }, () => ({ id: 'coin', gold: false })); expect(R.editStrip(r, 'add', 0)).toBe(false);
  });
});

describe('upgrades', () => {
  it('every item changes the run', () => {
    for (const i of ITEMS) { const r = R.newRun(1); r.hp = 40; const s = JSON.stringify([r.stats, r.hp]); R.gain(r, { kind: 'item', id: i.id, potency: 1 }); expect(JSON.stringify([r.stats, r.hp]), i.id).not.toBe(s); }
  });
  it('a fourth ability replaces the chosen slot', () => {
    const r = R.newRun(1); for (const id of ABILITY_IDS.slice(1, 3)) R.gain(r, { kind: 'ability', id, levels: 1 });
    const o = { kind: 'ability' as const, id: 'venom' as const, levels: 1 }; expect(R.needsReplace(r, o)).toBe(true);
    R.gain(r, o, 1); expect(r.abilities.map((a) => a.id)).toEqual(['strike', 'venom', 'frost']);
  });
  it('has the promised amount of content', () => {
    expect(ITEMS.length).toBeGreaterThanOrEqual(20); expect(RELICS.length).toBeGreaterThanOrEqual(12);
    expect(Object.values(ENEMIES).filter((e) => !e.boss).length).toBeGreaterThanOrEqual(6); expect(AREAS).toHaveLength(3);
  });
});

describe('combat', () => {
  const run = (over: (r: Run) => void = () => {}) => { const r = R.newRun(7); r.phase = 'fight'; over(r); const c = new Combat(r); return { r, c }; };
  const finish = (c: Combat) => { const ev = []; while (!c.done && c.time < 300) { c.step(); ev.push(...c.drain()); } return ev; };
  it('is deterministic', () => {
    const a = run(), b = run(); expect(finish(a.c)).toEqual(finish(b.c));
  });
  it('a fresh hero wins the first fight and earns coins', () => {
    const { r, c } = run(); finish(c); expect(c.done).toBe('win'); expect(r.coins).toBeGreaterThan(B.startCoins);
  });
  it('a hopeless hero dies', () => { const { r, c } = run((x) => { x.hp = 1; }); finish(c); expect(c.done).toBe('lose'); expect(r.hp).toBe(0); });
  it('phoenix revives exactly once', () => { const { r, c } = run((x) => { x.hp = 1; x.relics = ['phoenix']; }); const ev = finish(c); expect(ev.filter((e) => e.t === 'revive')).toHaveLength(1); expect(r.phoenixUsed).toBe(true); });
  it('armor lowers damage and shield absorbs first', () => {
    const plain = run(), armored = run((x) => { x.stats.armor = 60; }), shielded = run((x) => { x.stats.startShield = 1000; });
    [plain, armored, shielded].forEach((x) => finish(x.c));
    expect(armored.r.hp).toBeGreaterThan(plain.r.hp); expect(shielded.r.hp).toBe(100);
  });
  it('stun interrupts a boss wind-up', () => {
    const { r, c } = run((x) => { x.node = 7; x.stats.maxHp = x.hp = 9999; x.abilities = [{ id: 'frost', lvl: 1 }]; });
    let cut = false;
    while (!c.done && c.time < 60 && !cut) { c.step(); if (c.enemies[0].impact?.heavy && c.ready(0)) c.cast(0); cut = c.drain().some((e) => e.t === 'interrupt'); }
    expect(cut).toBe(true); expect(r.hp).toBeGreaterThan(0);
  });
  it('killing a boss also clears its minions without faking a best hit', () => {
    const { r, c } = run((x) => { x.node = 7; x.stats.maxHp = x.hp = 99999; x.stats.atk = 40; }); const ev = finish(c);
    expect(c.done).toBe('win'); expect(c.enemies.length).toBeGreaterThan(1); expect(ev.filter((e) => e.t === 'die')).toHaveLength(c.enemies.length); expect(r.tally.bestHit).toBeLessThan(1000);
  });
  it('every ability does something', () => {
    for (const id of ABILITY_IDS) {
      const { r, c } = run((x) => { x.abilities = [{ id, lvl: 2 }]; x.hp = 50; });
      while (!c.ready(0)) c.step();
      c.drain(); const hp = r.hp, sh = c.hero.shield, foe = JSON.stringify(c.enemies);
      expect(c.cast(0)).toBe(true); expect(r.hp !== hp || c.hero.shield !== sh || JSON.stringify(c.enemies) !== foe, id).toBe(true);
    }
  });
});

describe('events, shop, unlocks', () => {
  it('every event option resolves without breaking the run', () => {
    for (const e of EVENTS) e.options.forEach((_, i) => {
      const r = R.newRun(4); r.coins = 100; r.phase = 'event'; r.event = { id: e.id, done: null };
      expect(R.chooseEvent(r, i), e.id).toBeTruthy(); while (r.picks.length) expect(R.resolvePick(r, 0)).toBe(true); while (r.rewards.length) R.chooseReward(r, 0);
      expect(r.hp).toBeGreaterThan(0); expect(R.busy(r)).toBe(false);
    });
  });
  it('shop sells each slot once and never on credit', () => {
    const r = R.newRun(4); r.node = 5; R.arrive(r); expect(r.phase).toBe('shop'); r.coins = 0; expect(R.buy(r, 0)).toBe(false);
    r.coins = 999; expect(R.buy(r, 0)).toBe(true); expect(R.buy(r, 0)).toBe(false);
  });
  it('banks chips and unlocks in order', () => {
    const m = newMeta(), r = R.newRun(1); r.tally.nodes = 7; r.phase = 'dead'; expect(bankRun(m, r)).toEqual({ chips: chipsFor(r), unlocks: ['pocket'] }); expect(unlockedIds(m)).toEqual(['pocket']);
  });
});

describe('whole runs', () => {
  it('a saved run continues identically', () => {
    const a = R.newRun(42); for (let i = 0; i < 2; i++) { R.arrive(a); a.phase = 'fight'; R.fightWon(a); R.spin(a); R.take(a); a.rewards = []; R.advance(a); }
    const b = JSON.parse(JSON.stringify(a)) as Run; expect(playRun(a, 'builder').run).toEqual(playRun(b, 'builder').run);
  });
  it('difficulty stays in a sane band, and shaping the reels pays', { timeout: 60000 }, () => {
    const n = 150, win = (k: 'passive' | 'random' | 'builder') => Array.from({ length: n }, (_, i) => playRun(R.newRun(i * 31 + 5), k).run).filter((r) => r.phase === 'won').length / n;
    const builder = win('builder'), passive = win('passive'), random = win('random');
    expect(builder).toBeGreaterThan(0.35); expect(builder).toBeLessThan(0.85); expect(random).toBeLessThan(0.3); expect(builder).toBeGreaterThan(passive + 0.15);
  });
});

describe('encounters', () => {
  it('every event and the shop has a sprite in the world, in every pose', () => {
    for (const id of ['shop', ...EVENTS.map((e) => e.id)]) {
      expect(ENCOUNTERS[id], id).toBeTruthy();
      for (const [a, f] of ENC_ORDER) expect(encFrame(id, a, f).d.filter(Boolean).length, `${id} ${a} ${f}`).toBeGreaterThan(400);
    }
  });
});

import { BALANCE as B } from '../data/balance';
import { EVENT } from '../data/events';
import { SYMBOLS } from '../data/symbols';
import { Combat } from './combat';
import * as R from './run';
import { Rng } from './rng';
import type { Reward, Run, SymbolId } from './types';

/**
 * Players for balance simulation.
 * - passive: takes every first result, never edits or re-spins, picks the first card
 * - random:  random choices everywhere, auto abilities
 * - builder: focuses the reels on a few symbols, locks pairs, spends sensibly, saves stuns for wind-ups
 */
export type BotKind = 'passive' | 'random' | 'builder';
export interface BotResult { run: Run; fights: { area: number; node: number; time: number; hpLeft: number }[] }

export function fight(run: Run, kind: BotKind): number {
  const c = new Combat(run);
  c.auto = kind !== 'builder';
  while (!c.done && c.time < 240) {
    if (kind === 'builder') playAbilities(c);
    c.step();
    c.drain();
  }
  if (!c.done) { run.hp = 0; c.done = 'lose'; }
  if (c.done === 'win') R.fightWon(run); else run.phase = 'dead';
  return c.time;
}
function playAbilities(c: Combat): void {
  const windup = c.alive.some((e) => e.impact?.heavy && e.impact.at < 0.9);
  const heavies = c.alive.some((e) => e.def.specials?.some((s) => s.kind === 'heavy' || s.kind === 'spin'));
  c.run.abilities.forEach((a, i) => {
    if (!c.ready(i)) return;
    const hold = (a.id === 'frost' || a.id === 'wall' || (a.id === 'strike' && c.boss)) && heavies && !windup;
    if (hold) return;
    if (a.id === 'holy' && c.run.hp > c.run.stats.maxHp * 0.75) return;
    c.cast(i);
  });
}

function settle(run: Run, kind: BotKind, r: Rng, focus: SymbolId[]): void {
  while (run.rewards.length) {
    const rw = run.rewards[0];
    if (!rw.options.length) { R.skipReward(run); continue; }
    R.chooseReward(run, kind === 'passive' ? 0 : kind === 'random' ? r.int(rw.options.length) : bestOption(run, rw), r.int(3));
  }
  while (run.picks.length) {
    const k = run.picks[0];
    const idx = kind === 'builder' ? editTarget(run, k === 'remove', focus) : r.int(run.strip.length);
    if (!R.resolvePick(run, idx)) R.skipPick(run);
  }
}
function bestOption(run: Run, rw: Reward): number {
  const hurt = run.hp / run.stats.maxHp;
  const rate = (o: Reward['options'][number]): number => {
    if (o.kind === 'relic') return { spare: 9, padlock: 6, phoenix: 9, battery: 8, clover: 7, contract: 6, orb: 7, mask: 6 }[o.id] ?? 5;
    if (o.kind === 'ability') return run.abilities.some((a) => a.id === o.id) ? 7 : run.abilities.length < 3 ? 9 : 1;
    if (o.id === 'stew') return hurt < 0.6 ? 10 : 1;
    return { waraxe: 7, ironsword: 7, hilt: 7, quickdagger: 7, twinblades: 6, chainmail: 7, stoneheart: 6, fang: 6 }[o.id] ?? 5;
  };
  return rw.options.reduce((b, o, i) => (rate(o) > rate(rw.options[b]) ? i : b), 0);
}
const editTarget = (run: Run, worst: boolean, focus: SymbolId[]): number => {
  const score = (i: number) => {
    const s = run.strip[i];
    return (focus.includes(s.id) ? 10 : s.id === 'skull' ? -5 : SYMBOLS[s.id].value / 10) + (s.gold ? (worst ? 5 : -20) : 0);
  };
  return run.strip.reduce((b, _, i) => ((worst ? score(i) < score(b) : score(i) > score(b)) ? i : b), 0);
};

export function slotStop(run: Run, kind: BotKind, r: Rng, focus: SymbolId[]): void {
  settle(run, kind, r, focus);
  const again = () => (kind === 'passive' ? R.spinCost(run) === 0 : kind === 'random' ? R.spinCost(run) === 0 || r.chance(25) : R.spinCost(run) === 0 || run.coins > 70 + R.spinCost(run));
  while (R.canSpin(run) && again()) {
    R.spin(run);
    for (let guard = 0; guard < 6 && kind !== 'passive'; guard++) {
      const m = R.currentMatch(run), cost = R.respinCost(run);
      if (m.tier === 'triple' || !R.canRespin(run)) break;
      if (kind === 'random') { if (!r.chance(30)) break; if (r.chance(50)) R.toggleLock(run, r.int(3)); R.respin(run); continue; }
      const want = m.symbol && (focus.includes(m.symbol) || m.symbol === 'relic');
      const reserve = m.tier === 'pair' ? (want ? 12 : 60) : 30;
      if (run.coins - cost < reserve && cost > 0) break;
      run.slot!.locks = [0, 1, 2].map((i) => m.reels.includes(i));
      if (m.tier === 'none') { const f = R.shown(run).findIndex((s) => focus.includes(s.id)); if (f >= 0) run.slot!.locks[f] = true; }
      R.respin(run);
    }
    R.take(run);
    settle(run, kind, r, focus);
  }
  if (kind === 'passive' || !R.canEdit(run)) return;
  if (kind === 'random') { if (r.chance(50)) R.editStrip(run, r.pick(['add', 'remove', 'gild'] as const), r.int(3)); return; }
  const add = run.slot!.offers.findIndex((o) => focus.includes(o));
  if (run.coins >= 10) {
    if (add >= 0 && run.strip.length < 13) R.editStrip(run, 'add', add);
    else if (run.strip.length > B.strip.min && run.strip.some((s) => !focus.includes(s.id))) R.editStrip(run, 'remove', editTarget(run, true, focus));
    else R.editStrip(run, 'gild', editTarget(run, false, focus));
  }
}

export function playRun(run: Run, kind: BotKind, focus: SymbolId[] = ['sword', 'shield']): BotResult {
  const r = new Rng(run.seed ^ 0x5bd1e995), fights: BotResult['fights'] = [];
  for (let guard = 0; guard < 200 && run.phase !== 'dead' && run.phase !== 'won'; guard++) {
    if (run.phase === 'walk') R.arrive(run);
    else if (run.phase === 'fight') {
      const at = { area: run.area, node: run.node };
      const time = fight(run, kind);
      fights.push({ ...at, time, hpLeft: run.hp / run.stats.maxHp });
    } else if (run.phase === 'slot') { slotStop(run, kind, r, focus); R.advance(run); }
    else if (run.phase === 'event') {
      const n = EVENT[run.event!.id].options.length;
      if (R.chooseEvent(run, kind === 'random' ? r.int(n) : 0) === null) R.chooseEvent(run, 1);
      settle(run, kind, r, focus); R.advance(run);
    } else if (run.phase === 'shop') {
      run.shop!.slots.forEach((s, i) => {
        const wants = s.heal ? run.hp < run.stats.maxHp * 0.65 : s.symbol ? focus.includes(s.symbol) || s.symbol === 'wild' : true;
        if (kind === 'random' ? r.chance(40) : wants) R.buy(run, i, r.int(3));
      });
      settle(run, kind, r, focus); R.advance(run);
    }
  }
  return { run, fights };
}

import { BALANCE as B } from '../data/balance';
import { AREAS } from '../data/enemies';
import { EVENT, EVENTS } from '../data/events';
import { ABILITIES, ABILITY_IDS, ITEM, ITEMS, RELIC, RELICS } from '../data/items';
import { LOADOUTS, SYMBOLS, SYMBOL_IDS } from '../data/symbols';
import { evaluate, type Match } from './reels';
import { Rng, withRng } from './rng';
import { applyMods, baseStats, has, heal, modsText, scaleMods } from './stats';
import type { AbilityId, Effect, NodeKind, PickKind, Pool, Reward, RewardOption, Run, StripSym, SymbolId, Tier } from './types';

export const SAVE_VERSION = 1;

export function newRun(seed: number, loadoutId = 'knight', unlocked: string[] = []): Run {
  const lo = LOADOUTS.find((l) => l.id === loadoutId) ?? LOADOUTS[0];
  return {
    v: SAVE_VERSION, seed, rng: seed >>> 0, loadout: lo.id, unlocked: [...unlocked],
    area: 0, node: 0, phase: 'walk',
    hp: B.hero.maxHp, coins: B.startCoins + (unlocked.includes('pocket') ? 15 : 0), shards: 0, stats: baseStats(), nextShield: 0,
    items: [], abilities: [{ id: lo.ability, lvl: 1 }], relics: [], phoenixUsed: false,
    strip: lo.strip(), meter: unlocked.includes('headstart') ? B.slot.meterMax / 2 : 0, edits: 0, bonusSpins: 0,
    slot: null, rewards: [], picks: [], event: null, seenEvents: [], shop: null, lastFights: [],
    tally: { kills: 0, spins: 0, triples: 0, coins: 0, bestHit: 0, seconds: 0, nodes: 0, bosses: 0 },
  };
}

export const area = (run: Run) => AREAS[run.area];
export const nodeKind = (run: Run): NodeKind => area(run).route[run.node];
const potency = (run: Run) => B.areaPotency[run.area];
const discount = (run: Run) => (has(run, 'ring') ? 0.75 : 1);

export function gainCoins(run: Run, n: number): number {
  const got = Math.round(n * (1 + run.stats.coin / 100));
  run.coins += got; run.tally.coins += got;
  return got;
}
function pay(run: Run, n: number): boolean {
  if (run.coins < n) return false;
  run.coins -= n;
  return true;
}

// ---------------------------------------------------------------- travel

/** Called when the hero reaches the next node. */
export function arrive(run: Run): void {
  if (run.phase !== 'walk') return;
  const k = nodeKind(run);
  if (k === 'event') {
    run.phase = 'event';
    const fresh = EVENTS.filter((e) => !run.seenEvents.includes(e.id));
    const e = withRng(run, (r) => r.pick(fresh.length ? fresh : EVENTS));
    run.seenEvents.push(e.id);
    run.event = { id: e.id, done: null };
  } else if (k === 'shop') {
    run.phase = 'shop';
    openShop(run);
  } else run.phase = 'fight';
}

export function fightGroup(run: Run): string[] {
  const a = area(run), k = nodeKind(run);
  if (k === 'boss') return [a.boss];
  const pool = k === 'elite' ? a.elites : a.fights;
  // The very first fight is always the gentle one.
  if (run.area === 0 && run.node === 0) return a.fights[0];
  return withRng(run, (r) => {
    const options = pool.filter((g) => !run.lastFights.includes(g.join()));
    const g = r.pick(options.length ? options : pool);
    run.lastFights = [...run.lastFights, g.join()].slice(-3);
    return g;
  });
}
export function enemyScale(run: Run): { hp: number; atk: number; coins: number } {
  const a = area(run), elite = nodeKind(run) === 'elite', boss = nodeKind(run) === 'boss';
  const n = boss ? 0 : run.node;
  return {
    hp: a.hp * (1 + n * B.nodeHp) * (elite ? B.eliteHp : 1) * (boss ? B.bossHp : B.enemyHp),
    atk: a.atk * (1 + n * B.nodeAtk) * (elite ? B.eliteAtk : 1) * (boss ? B.bossAtk : B.enemyAtk),
    coins: a.coins * B.coinDrop * (elite ? B.eliteCoins : 1),
  };
}

/** After a won fight: heal effects, then the slot machine. */
export function fightWon(run: Run): void {
  const boss = nodeKind(run) === 'boss';
  heal(run, run.stats.healAfter + run.stats.maxHp * B.restHeal);
  run.nextShield = 0;
  if (boss) { heal(run, run.stats.maxHp * B.healOnBoss); run.tally.bosses++; }
  if (boss && run.area === AREAS.length - 1) { run.tally.nodes++; run.phase = 'won'; return; }
  if (boss) run.rewards.push(makeReward(run, 'relic', 'pair', 0, 'BOSS SPOILS'));
  enterSlot(run, boss ? 2 : 1);
}

export function advance(run: Run): void {
  run.slot = null; run.event = null; run.shop = null; run.rewards = []; run.picks = [];
  run.tally.nodes++;
  run.node++;
  if (run.node >= area(run).route.length) { run.node = 0; run.area++; run.lastFights = []; }
  run.phase = 'walk';
}

// ---------------------------------------------------------------- slot machine

export function enterSlot(run: Run, free: number): void {
  run.phase = 'slot';
  run.slot = {
    free: free + run.bonusSpins, extra: 0, respins: 0, freeRespins: has(run, 'spare') ? 1 : 0,
    stops: null, locks: [false, false, false], result: 'none', edited: false, guaranteed: false, nudged: -1,
    offers: withRng(run, (r) => offerSymbols(r, 3)),
  };
  run.bonusSpins = 0;
}
function offerSymbols(r: Rng, n: number): SymbolId[] {
  const out: SymbolId[] = [];
  while (out.length < n) {
    const s = r.weighted(SYMBOL_IDS.filter((x) => !out.includes(x)), (x) => SYMBOLS[x].offer);
    out.push(s);
  }
  return out;
}

export const shown = (run: Run): StripSym[] => run.slot!.stops!.map((i) => run.strip[i]);
export const currentMatch = (run: Run): Match => evaluate(shown(run));

export function spinCost(run: Run): number {
  const s = run.slot!;
  return s.free > 0 ? 0 : Math.round((B.slot.extraSpin + B.slot.extraSpinStep * s.extra) * B.areaCoins[run.area]);
}
export const busy = (run: Run): boolean => run.rewards.length > 0 || run.picks.length > 0;
export function canSpin(run: Run): boolean {
  return !!run.slot && run.slot.result !== 'open' && !busy(run) && run.coins >= spinCost(run);
}

/** Natural spin of all three reels. Uses the jackpot meter when it is full. */
export function spin(run: Run): boolean {
  if (!canSpin(run)) return false;
  const s = run.slot!;
  const cost = spinCost(run);
  if (s.free > 0) s.free--; else { pay(run, cost); s.extra++; }
  s.locks = [false, false, false];
  s.guaranteed = run.meter >= B.slot.meterMax;
  withRng(run, (r) => {
    if (s.guaranteed) {
      const i = r.pick(run.strip.flatMap((x, j) => (x.id === 'skull' ? [] : [j])));
      const same = run.strip.flatMap((x, j) => (x.id === run.strip[i].id ? [j] : []));
      s.stops = [i, r.pick(same), r.pick(same)];
      run.meter = 0;
    } else s.stops = [0, 1, 2].map(() => r.int(run.strip.length));
    nudge(run, r);
  });
  s.result = 'open';
  run.tally.spins++;
  return true;
}

/** Luck: one losing, unlocked reel may slip onto a matching symbol. */
function nudge(run: Run, r: Rng): void {
  const s = run.slot!;
  s.nudged = -1;
  if (!r.chance(run.stats.luck)) return;
  const m = currentMatch(run);
  if (m.tier === 'triple') return;
  const target = m.tier === 'pair' ? m.symbol! : shown(run)[0].id;
  if (target === 'skull') return;
  const reel = [2, 1, 0].find((i) => !m.reels.includes(i) && !s.locks[i]);
  if (reel === undefined) return;
  s.stops![reel] = r.pick(run.strip.flatMap((x, j) => (x.id === target ? [j] : [])));
  s.nudged = reel;
}

export const lockCount = (run: Run): number => run.slot!.locks.filter(Boolean).length;
export function toggleLock(run: Run, reel: number): boolean {
  const s = run.slot!;
  if (s.result !== 'open') return false;
  if (!s.locks[reel] && lockCount(run) >= 2) return false;
  s.locks[reel] = !s.locks[reel];
  return true;
}
export function respinCost(run: Run): number {
  const s = run.slot!;
  if (s.freeRespins > 0) return 0;
  const lock = has(run, 'padlock') ? 0 : B.slot.lockCost[lockCount(run)];
  return Math.round((B.slot.respin + B.slot.respinStep * s.respins + lock) * B.areaCoins[run.area]);
}
export const canRespin = (run: Run): boolean => run.slot?.result === 'open' && run.coins >= respinCost(run);
export function respin(run: Run): boolean {
  if (!canRespin(run)) return false;
  const s = run.slot!;
  pay(run, respinCost(run));
  if (s.freeRespins > 0) s.freeRespins--; else s.respins++;
  withRng(run, (r) => {
    s.stops = s.stops!.map((old, i) => (s.locks[i] ? old : r.int(run.strip.length)));
    nudge(run, r);
  });
  s.guaranteed = false;
  run.tally.spins++;
  return true;
}

export interface Payout { reel: number; text: string }
/** Accept the result: singles pay out at once, a match queues a reward. */
export function take(run: Run): { match: Match; payouts: Payout[]; coins: number } | null {
  const s = run.slot;
  if (!s || s.result !== 'open') return null;
  const syms = shown(run), match = evaluate(syms), payouts: Payout[] = [];
  let coins = 0;
  syms.forEach((x, reel) => {
    if (!match.reels.includes(reel)) payouts.push({ reel, text: paySingle(run, x) });
  });
  const ac = B.areaCoins[run.area], gold = 1 + goldBonus(run) * match.golds;
  if (match.tier === 'none') run.meter += B.slot.meterMiss;
  else {
    const triple = match.tier === 'triple', id = match.symbol!;
    if (triple) run.tally.triples++;
    else run.meter += has(run, 'loadeddie') ? B.slot.meterMiss : B.slot.meterPair;
    if (id === 'coin') coins = gainCoins(run, (triple ? B.slot.coinTriple : B.slot.coinPair) * ac * gold);
    else if (id === 'skull') {
      coins = gainCoins(run, (triple ? B.slot.skullTriple : B.slot.skullPair) * ac);
      if (triple) run.rewards.push(makeReward(run, 'relic', 'pair', 0, 'CURSED JACKPOT'));
    } else run.rewards.push(makeReward(run, id === 'wild' ? 'relic' : (id as Pool | 'relic'), match.tier, match.golds));
  }
  if (match.tier !== 'triple' && has(run, 'battery')) run.meter++;
  run.meter = Math.min(B.slot.meterMax, run.meter);
  if (run.shards >= B.slot.shardsPerRelic) {
    run.shards -= B.slot.shardsPerRelic;
    run.rewards.push(makeReward(run, 'relic', 'pair', 0, 'RELIC RESTORED'));
  }
  s.result = 'taken';
  return { match, payouts, coins };
}
const goldBonus = (run: Run) => B.slot.goldPotency * (has(run, 'anvil') ? 2 : 1);

function paySingle(run: Run, x: StripSym): string {
  const d = SYMBOLS[x.id].single;
  const k = (x.gold ? 2 : 1) * (has(run, 'change') ? 2 : 1), p = potency(run) * k;
  if (d.mods) { const m = scaleMods(d.mods, p); applyMods(run, m); return modsText(m)[0]; }
  if (d.heal) return `+${heal(run, d.heal * p)} HP`;
  if (d.shield) { const n = Math.round(d.shield * p); run.nextShield += n; return `+${n} shield`; }
  if (d.coins) return `+${gainCoins(run, d.coins * p)} coins`;
  if (d.shards) { run.shards += d.shards * k; return `+${d.shards * k} shard`; }
  return '...';
}

// ---------------------------------------------------------------- rewards

export function makeReward(run: Run, pool: Pool | 'relic', tier: Tier, golds = 0, title?: string): Reward {
  return withRng(run, (r) => {
    const triple = tier === 'triple', n = triple ? 3 : 2;
    const pow = (triple ? B.slot.triplePotency : 1) * potency(run) * (1 + goldBonus(run) * golds);
    let options: RewardOption[];
    let picks = 1;
    if (pool === 'relic') {
      const left = RELICS.filter((x) => !has(run, x.id) && (!x.unlock || run.unlocked.includes(x.unlock)));
      options = r.sample(left, n).map((x) => ({ kind: 'relic', id: x.id }));
      picks = triple ? 2 : 1;
    } else if (pool === 'tome') {
      const levels = (triple ? 2 : 1) + (golds >= 2 ? 1 : 0);
      const owned = run.abilities.map((a) => a.id);
      const fresh = ABILITY_IDS.filter((a) => !owned.includes(a));
      const abil = (id: AbilityId): RewardOption => ({ kind: 'ability', id, levels });
      const passive = (): RewardOption => ({ kind: 'item', id: r.pick(['focus', 'ember']), potency: round2(pow) });
      // One new ability while there is room, one level-up, and a passive on triples.
      const first = owned.length < 3 || r.chance(35) ? abil(r.pick(fresh)) : passive();
      options = [first, abil(r.pick(owned))];
      if (triple) options.push(first.kind === 'item' ? abil(r.pick(owned.filter((o) => o !== (options[1] as { id: string }).id))) : passive());
    } else {
      options = r.sample(ITEMS.filter((i) => i.pool === pool), n).map((i) => ({ kind: 'item', id: i.id, potency: round2(pow) }));
    }
    return { title: title ?? (triple ? 'JACKPOT!' : 'PAIR!'), tier, picks: Math.min(picks, options.length || 1), options };
  });
}
const round2 = (n: number) => Math.round(n * 100) / 100;

export function gain(run: Run, o: RewardOption, replaceSlot = -1): void {
  if (o.kind === 'relic') {
    if (has(run, o.id)) return;
    run.relics.push(o.id);
    if (RELIC[o.id].mods) applyMods(run, RELIC[o.id].mods!);
  } else if (o.kind === 'ability') {
    const own = run.abilities.find((a) => a.id === o.id);
    if (own) own.lvl += o.levels;
    else if (run.abilities.length < 3) run.abilities.push({ id: o.id, lvl: o.levels });
    else run.abilities[Math.max(0, replaceSlot)] = { id: o.id, lvl: o.levels };
  } else {
    const d = ITEM[o.id];
    if (d.healPct) heal(run, run.stats.maxHp * d.healPct * o.potency);
    else {
      applyMods(run, scaleMods(d.mods!, o.potency));
      const own = run.items.find((i) => i.id === o.id);
      if (own) { own.n++; own.power += o.potency; } else run.items.push({ id: o.id, n: 1, power: o.potency });
    }
  }
}
/** A new ability with three already equipped needs a slot to replace. */
export const needsReplace = (run: Run, o: RewardOption): boolean =>
  o.kind === 'ability' && run.abilities.length >= 3 && !run.abilities.some((a) => a.id === o.id);

export function chooseReward(run: Run, index: number, replaceSlot = -1): void {
  const rw = run.rewards[0], o = rw?.options[index];
  if (!o) return;
  gain(run, o, replaceSlot);
  rw.options.splice(index, 1);
  if (--rw.picks <= 0 || !rw.options.length) run.rewards.shift();
}
export const skipValue = (run: Run): number =>
  Math.round((run.rewards[0]?.options.length ? B.slot.skipCoins : B.slot.relicFallback) * B.areaCoins[run.area]);
export function skipReward(run: Run): number {
  const n = gainCoins(run, skipValue(run));
  run.rewards.shift();
  return n;
}

// ---------------------------------------------------------------- reel editing

export type EditKind = 'add' | PickKind;
export function editCost(run: Run, kind: 'add' | 'remove' | 'gild'): number {
  if (B.edit[kind] === 0) return 0;
  return Math.round((B.edit[kind] + B.edit.step * run.edits) * discount(run));
}
export function canEditStrip(run: Run, kind: EditKind, index = -1): boolean {
  if (kind === 'add' || kind === 'copy') return run.strip.length < B.strip.max;
  if (kind === 'remove') return run.strip.length > B.strip.min;
  return index < 0 ? run.strip.some((s) => !s.gold && s.id !== 'skull') : !run.strip[index].gold && run.strip[index].id !== 'skull';
}
function applyEdit(run: Run, kind: PickKind, index: number): boolean {
  if (!run.strip[index] || !canEditStrip(run, kind, index)) return false;
  // Shown stops point into the strip, so a taken result must be cleared first.
  if (run.slot) run.slot.stops = null;
  if (kind === 'remove') run.strip.splice(index, 1);
  else if (kind === 'gild') run.strip[index].gold = true;
  else run.strip.splice(index, 0, { ...run.strip[index] });
  return true;
}
export const canEdit = (run: Run): boolean => !!run.slot && !run.slot.edited && run.slot.result !== 'open' && !busy(run);
/** The paid edit at a slot stop, once per stop. For 'add' the index is into the offers. */
export function editStrip(run: Run, kind: 'add' | 'remove' | 'gild', index: number): boolean {
  if (!canEdit(run) || run.coins < editCost(run, kind) || !canEditStrip(run, kind, kind === 'gild' ? index : -1)) return false;
  const cost = editCost(run, kind);
  if (kind === 'add') { run.slot!.stops = null; run.strip.push({ id: run.slot!.offers[index], gold: false }); }
  else if (!applyEdit(run, kind, index)) return false;
  pay(run, cost);
  run.edits++;
  run.slot!.edited = true;
  return true;
}
/** Free edits granted by events and the shop. */
export function resolvePick(run: Run, index: number): boolean {
  const kind = run.picks[0];
  if (!kind || !applyEdit(run, kind, index)) return false;
  run.picks.shift();
  return true;
}
export const skipPick = (run: Run): void => { run.picks.shift(); };

// ---------------------------------------------------------------- events

export function applyEffect(run: Run, e: Effect): void {
  switch (e.op) {
    case 'heal': heal(run, run.stats.maxHp * e.pct); break;
    case 'hurt': run.hp = Math.max(1, Math.round(run.hp - run.stats.maxHp * e.pct)); break;
    case 'coins': gainCoins(run, e.n * B.areaCoins[run.area]); break;
    case 'mod': applyMods(run, scaleMods(e.mods, potency(run))); break;
    case 'addSymbol': if (run.strip.length < B.strip.max) run.strip.push({ id: e.id, gold: !!e.gold }); break;
    case 'pick': if (canEditStrip(run, e.kind)) run.picks.push(e.kind); break;
    case 'reward': run.rewards.push(makeReward(run, e.pool, e.tier, 0, 'CHOOSE ONE')); break;
    case 'meter': run.meter = Math.min(B.slot.meterMax, run.meter + e.n); break;
    case 'spins': run.bonusSpins += e.n; break;
  }
}
export function chooseEvent(run: Run, index: number): string | null {
  if (!run.event || run.event.done) return null;
  const o = EVENT[run.event.id].options[index];
  if (!o || !pay(run, o.coins ?? 0)) return null;
  (o.effects ?? []).forEach((e) => applyEffect(run, e));
  let text = o.result ?? '';
  if (o.gamble) {
    const win = withRng(run, (r) => r.next() < o.gamble!.p);
    (win ? o.gamble.win : o.gamble.lose).forEach((e) => applyEffect(run, e));
    text = win ? o.gamble.winText : o.gamble.loseText;
  }
  run.event.done = text || 'Done.';
  return run.event.done;
}

// ---------------------------------------------------------------- shop

function openShop(run: Run): void {
  const P = B.shop, ac = B.areaCoins[run.area], price = (n: number) => Math.round(n * ac * discount(run));
  const slots = withRng(run, (r) => {
    const items = r.sample(ITEMS.filter((i) => i.pool !== 'heart' && i.pool !== 'tome'), 2);
    const symbols = SYMBOL_IDS.filter((s) => SYMBOLS[s].offer > 0);
    const wild = run.unlocked.includes('wildshop') && r.chance(60);
    const sym: SymbolId = wild ? 'wild' : r.pick(symbols);
    return [
      ...items.map((i) => ({ option: { kind: 'item' as const, id: i.id, potency: round2(potency(run) * 1.3) }, price: price(P.item), sold: false })),
      { symbol: sym, price: price(wild ? P.symbol * 2.5 : P.symbol), sold: false },
      { heal: P.healPct, price: price(P.heal), sold: false },
    ];
  });
  const relic = makeReward(run, 'relic', 'pair').options[0];
  if (relic) slots.splice(2, 0, { option: relic as never, price: price(P.relic), sold: false });
  const abil = makeReward(run, 'tome', 'pair').options.find((o) => o.kind === 'ability');
  if (abil) slots.splice(3, 0, { option: abil as never, price: price(P.ability), sold: false });
  run.shop = { slots, removed: 0 };
}
export function buy(run: Run, index: number, replaceSlot = -1): boolean {
  const s = run.shop?.slots[index];
  if (!s || s.sold || (s.symbol && run.strip.length >= B.strip.max) || !pay(run, s.price)) return false;
  s.sold = true;
  if (s.option) gain(run, s.option, replaceSlot);
  if (s.symbol) run.strip.push({ id: s.symbol, gold: false });
  if (s.heal) heal(run, run.stats.maxHp * s.heal);
  return true;
}
export const servicePrice = (run: Run, k: 'remove' | 'gild'): number =>
  Math.round((B.shop[k] + 8 * (run.shop?.removed ?? 0)) * B.areaCoins[run.area] * discount(run));
export function buyService(run: Run, k: 'remove' | 'gild'): boolean {
  if (!run.shop || !canEditStrip(run, k) || !pay(run, servicePrice(run, k))) return false;
  run.shop.removed++;
  run.picks.push(k);
  return true;
}
export const abilityName = (id: AbilityId): string => ABILITIES[id].name;

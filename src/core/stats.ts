import { BALANCE as B } from '../data/balance';
import { ABILITIES, ITEM, RELIC, STAT_LABEL } from '../data/items';
import type { AbilityId, Mods, RewardOption, Run, Stats } from './types';

export const baseStats = (): Stats => ({
  maxHp: B.hero.maxHp, atk: B.hero.atk, atkPct: 0, spd: 0, crit: B.hero.crit, critDmg: B.hero.critDmg, armor: 0,
  startShield: 0, regen: 0, lifesteal: 0, thorns: 0, dodge: 0, coin: 0, ap: 0, cdr: 0, luck: 0, multi: 0,
  poison: 0, bossDmg: 0, healAfter: 0, stunHit: 0,
});

const FINE: (keyof Stats)[] = ['regen', 'poison', 'atk', 'lifesteal'];
export function scaleMod(k: keyof Stats, v: number, potency: number): number {
  const x = v < 0 ? v : v * potency; // drawbacks do not grow
  return FINE.includes(k) ? Math.round(x * 10) / 10 : Math.round(x);
}
export function scaleMods(m: Mods, potency: number): Mods {
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, scaleMod(k as keyof Stats, v, potency)]));
}
export function applyMods(run: Run, m: Mods): void {
  for (const [k, v] of Object.entries(m) as [keyof Stats, number][]) {
    run.stats[k] = Math.round((run.stats[k] + v) * 100) / 100;
    if (k === 'maxHp') run.hp += v;
  }
  run.stats.maxHp = Math.max(20, run.stats.maxHp);
  run.hp = Math.max(1, Math.min(run.stats.maxHp, run.hp));
}
export const heal = (run: Run, n: number): number => {
  const before = run.hp;
  run.hp = Math.min(run.stats.maxHp, run.hp + Math.round(n));
  return run.hp - before;
};
export const has = (run: Run, relic: string): boolean => run.relics.includes(relic);

export const totalAtk = (s: Stats): number => s.atk * (1 + s.atkPct / 100);
export const attackInterval = (s: Stats): number => B.hero.interval / (1 + Math.max(B.spdMin, s.spd) / 100);
export const abilityPower = (id: AbilityId, lvl: number, s: Stats): number =>
  (1 + ABILITIES[id].perLvl * (lvl - 1)) * (1 + s.ap / 100);
export const cooldown = (id: AbilityId, s: Stats): number => ABILITIES[id].cd * (1 - Math.min(B.cdrCap, s.cdr) / 100);

/** Human text, shared by cards, shop and tooltips. */
export function modsText(m: Mods): string[] {
  return (Object.entries(m) as [keyof Stats, number][]).map(([k, v]) => `${v > 0 ? '+' : ''}${v}${STAT_LABEL[k][1]} ${STAT_LABEL[k][0]}`);
}
export function abilityText(id: AbilityId, lvl: number, s: Stats): string[] {
  const a = ABILITIES[id], p = abilityPower(id, lvl, s), atk = totalAtk(s);
  const out: string[] = [];
  if (a.dmg) out.push(`${Math.round(a.dmg * p * atk)}${a.hits ? ` x${a.hits}` : ''} damage`);
  if (a.poison) out.push(`${Math.round(a.poison * p * atk)} poison to all`);
  if (a.healPct) out.push(`Heal ${Math.round(a.healPct * p * s.maxHp)} HP`);
  if (a.shieldPct) out.push(`Shield ${Math.round(a.shieldPct * p * s.maxHp)}`);
  return out;
}
export function describe(o: RewardOption, run: Run): { name: string; lines: string[]; tag: string } {
  if (o.kind === 'relic') return { name: RELIC[o.id].name, lines: [RELIC[o.id].desc], tag: 'RELIC' };
  if (o.kind === 'ability') {
    const own = run.abilities.find((a) => a.id === o.id);
    const lvl = (own?.lvl ?? 0) + o.levels;
    return { name: ABILITIES[o.id].name, lines: [ABILITIES[o.id].desc, ...abilityText(o.id, lvl, run.stats)], tag: own ? `LV ${own.lvl} > ${lvl}` : `NEW LV ${lvl}` };
  }
  const d = ITEM[o.id];
  const lines = d.healPct ? [`Heal ${Math.round(Math.min(1, d.healPct * o.potency) * 100)}% HP now`] : modsText(scaleMods(d.mods!, o.potency));
  return { name: d.name, lines, tag: o.potency >= 2.4 ? 'POWERFUL' : '' };
}

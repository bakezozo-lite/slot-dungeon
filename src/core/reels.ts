import { SYMBOLS } from '../data/symbols';
import type { StripSym, SymbolId, Tier } from './types';

export interface Match {
  tier: Tier | 'none';
  symbol: SymbolId | null;
  /** Reel indices that are part of the match. */
  reels: number[];
  golds: number;
}

/** Decide what three stopped symbols are worth. Wilds match anything except skulls. */
export function evaluate(s: StripSym[]): Match {
  const wilds = s.flatMap((x, i) => (x.id === 'wild' ? [i] : []));
  let best: Match = { tier: 'none', symbol: null, reels: [], golds: 0 };
  let bestScore = 1;
  for (const id of new Set(s.map((x) => x.id))) {
    if (id === 'wild' && wilds.length < 3) continue;
    const own = s.flatMap((x, i) => (x.id === id ? [i] : []));
    const reels = id === 'skull' || id === 'wild' ? own : [...own, ...wilds].sort();
    // Count decides first; the symbol's value only breaks ties for wilds.
    const score = reels.length + SYMBOLS[id].value / 100;
    if (reels.length >= 2 && score > bestScore) {
      bestScore = score;
      best = { tier: reels.length === 3 ? 'triple' : 'pair', symbol: id, reels, golds: reels.filter((i) => s[i].gold).length };
    }
  }
  return best;
}

export interface Odds { triple: number; pair: number; none: number }
/** Exact odds for one natural spin, by enumeration over symbol kinds. */
export function odds(strip: StripSym[], held: (StripSym | null)[] = [null, null, null]): Odds {
  const kinds = new Map<SymbolId, number>();
  for (const x of strip) kinds.set(x.id, (kinds.get(x.id) ?? 0) + 1 / strip.length);
  const o: Odds = { triple: 0, pair: 0, none: 0 };
  const opts = held.map((h) => (h ? [[h.id, 1] as const] : [...kinds]));
  for (const [a, pa] of opts[0]) for (const [b, pb] of opts[1]) for (const [c, pc] of opts[2]) {
    o[evaluate([a, b, c].map((id) => ({ id, gold: false }))).tier] += pa * pb * pc;
  }
  return o;
}

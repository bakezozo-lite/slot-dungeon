import { newMeta, type Meta } from '../core/meta';
import { AREAS } from '../data/enemies';
import { SAVE_VERSION } from '../core/run';
import type { Run } from '../core/types';

const META = 'slotdungeon.meta', RUN = 'slotdungeon.run';
const read = <T>(k: string): T | null => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown): void => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } };

export function loadMeta(): Meta {
  const base = newMeta(), m = read<Partial<Meta>>(META);
  if (!m || m.v !== 1) return base;
  const settings = { ...base.settings, ...m.settings };
  for (const k of ['sfxVol', 'musicVol'] as const) { const v = Number(settings[k]); settings[k] = Number.isFinite(v) ? Math.min(10, Math.max(0, Math.round(v))) : base.settings[k]; }
  return { ...base, ...m, settings };
}
export const saveMeta = (m: Meta): void => write(META, m);
/** Cheap shape check, so a damaged or hand-edited save can never block the title screen. */
function usable(r: Run | null): r is Run {
  if (!r || typeof r !== 'object' || r.v !== SAVE_VERSION || r.phase === 'dead' || r.phase === 'won') return false;
  const area = AREAS[r.area];
  return !!area && !!area.route[r.node] && r.hp > 0 && Number.isFinite(r.coins) && Number.isFinite(r.rng) && !!r.stats && Number.isFinite(r.stats.maxHp) && !!r.tally
    && [r.strip, r.items, r.abilities, r.relics, r.rewards, r.picks, r.seenEvents].every(Array.isArray) && r.strip.length > 0
    && (r.phase !== 'slot' || !!r.slot) && (r.phase !== 'event' || !!r.event) && (r.phase !== 'shop' || !!r.shop);
}
export function loadRun(): Run | null { const r = read<Run>(RUN); return usable(r) ? r : null; }
export const saveRun = (r: Run | null): void => write(RUN, r);

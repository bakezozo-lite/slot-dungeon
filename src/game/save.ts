import { newMeta, type Meta } from '../core/meta';
import { SAVE_VERSION } from '../core/run';
import type { Run } from '../core/types';

const META = 'slotdungeon.meta', RUN = 'slotdungeon.run';
const read = <T>(k: string): T | null => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown): void => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } };

export function loadMeta(): Meta {
  const base = newMeta(), m = read<Partial<Meta>>(META);
  return m && m.v === 1 ? { ...base, ...m, settings: { ...base.settings, ...m.settings } } : base;
}
export const saveMeta = (m: Meta): void => write(META, m);
export function loadRun(): Run | null { const r = read<Run>(RUN); return r && r.v === SAVE_VERSION && r.phase !== 'dead' && r.phase !== 'won' ? r : null; }
export const saveRun = (r: Run | null): void => write(RUN, r);

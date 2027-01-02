import { BALANCE as B } from '../data/balance';
import { UNLOCKS } from '../data/unlocks';
import type { Run } from './types';

export interface Meta {
  v: 1; chips: number; runs: number; wins: number; bestArea: number; bestNode: number;
  hints: string[]; loadout: string;
  settings: { sfx: boolean; music: boolean; /** 0-10. */ sfxVol: number; musicVol: number; auto: boolean; speed: 1 | 2 };
}
export const newMeta = (): Meta => ({
  v: 1, chips: 0, runs: 0, wins: 0, bestArea: 0, bestNode: 0, hints: [], loadout: 'knight',
  settings: { sfx: true, music: true, sfxVol: 8, musicVol: 8, auto: false, speed: 1 },
});
export const unlockedIds = (m: Meta): string[] => UNLOCKS.filter((u) => m.chips >= u.chips).map((u) => u.id);
export const chipsFor = (run: Run): number =>
  run.tally.nodes * B.chips.perNode + run.tally.bosses * B.chips.perBoss + (run.phase === 'won' ? B.chips.win : 0);

/** Bank a finished run. Returns chips gained and anything newly unlocked. */
export function bankRun(m: Meta, run: Run): { chips: number; unlocks: string[] } {
  const before = unlockedIds(m), chips = chipsFor(run);
  m.chips += chips; m.runs++;
  if (run.phase === 'won') m.wins++;
  if (run.area > m.bestArea || (run.area === m.bestArea && run.node > m.bestNode)) { m.bestArea = run.area; m.bestNode = run.node; }
  return { chips, unlocks: unlockedIds(m).filter((u) => !before.includes(u)) };
}

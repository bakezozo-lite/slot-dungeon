/** Balance report. Usage: npm run sim [runsPerStrategy] [--deaths]. Strategies run in parallel processes. */
import { execFile } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { playRun, type BotKind } from '../src/core/bot';
import { newRun } from '../src/core/run';
import { AREAS } from '../src/data/enemies';
import type { SymbolId } from '../src/core/types';

const N = Number(process.argv[2] ?? 300);
const cases: [string, BotKind, string, SymbolId[], string[]][] = [
  ['passive', 'passive', 'knight', [], []],
  ['random', 'random', 'knight', [], []],
  ['swords', 'builder', 'knight', ['sword', 'shield'], []],
  ['daggers', 'builder', 'rogue', ['dagger', 'heart'], ['rogue']],
  ['tomes', 'builder', 'mage', ['tome', 'shield'], ['mage']],
  ['tank', 'builder', 'knight', ['shield', 'heart'], []],
  ['relics', 'builder', 'knight', ['relic', 'sword'], []],
];
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
if (!only) {
  console.log('strategy  win%  area1%  area2%  fight-s(a1/a2/a3)  boss-s        spins triples coins  mins(est)');
  const sh = promisify(execFile), queue = cases.map((c) => c[0]), out: Record<string, string> = {};
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), queue.length) }, async () => {
    for (let n = queue.shift(); n; n = queue.shift()) out[n] = (await sh('npx', ['vite-node', 'scripts/simulate.ts', String(N), `--only=${n}`, ...(process.argv.includes('--deaths') ? ['--deaths'] : [])])).stdout;
  }));
  cases.forEach((c) => process.stdout.write(out[c[0]]));
}
for (const [name, kind, lo, focus, unl] of cases.filter((c) => c[0] === only)) {
  const rs = Array.from({ length: N }, (_, i) => playRun(newRun(i * 7919 + 13, lo, unl), kind, focus));
  const won = rs.filter((r) => r.run.phase === 'won');
  const f = (a: number, boss: boolean) => avg(rs.flatMap((r) => r.fights.filter((x) => x.area === a && (x.node === 7) === boss).map((x) => x.time))).toFixed(0);
  const pct = (n: number) => ((100 * n) / N).toFixed(0).padStart(5);
  // Fight time + walking + thinking time per slot stop, event and shop.
  const mins = avg(won.map((r) => (r.run.tally.seconds + 24 * 3.5 + r.run.tally.spins * 7 + 17 * 8 + 6 * 15) / 60));
  console.log(name.padEnd(8), pct(won.length), pct(rs.filter((r) => r.run.tally.bosses >= 1).length), ' ', pct(rs.filter((r) => r.run.tally.bosses >= 2).length),
    '  ', [0, 1, 2].map((a) => f(a, false)).join('/').padEnd(16), [0, 1, 2].map((a) => f(a, true)).join('/').padEnd(12),
    avg(rs.map((r) => r.run.tally.spins)).toFixed(0).padStart(5), avg(rs.map((r) => r.run.tally.triples)).toFixed(1).padStart(6),
    avg(rs.map((r) => r.run.tally.coins)).toFixed(0).padStart(6), mins.toFixed(1).padStart(7));
  if (process.argv.includes('--deaths')) {
    const d: Record<string, number> = {};
    rs.filter((r) => r.run.phase === 'dead').forEach((r) => { const k = `${r.run.area + 1}.${r.run.node + 1}${AREAS[r.run.area].route[r.run.node][0]}`; d[k] = (d[k] ?? 0) + 1; });
    console.log('   deaths:', Object.entries(d).sort().map(([k, v]) => `${k}:${v}`).join(' '));
  }
}

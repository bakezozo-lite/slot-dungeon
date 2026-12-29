/** Mulberry32. The state is one number, so it can live inside the saved run. */
export class Rng {
  constructor(public state: number) { this.state = state >>> 0; }
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Integer in [0, n). */
  int(n: number): number { return Math.floor(this.next() * n); }
  chance(pct: number): boolean { return this.next() * 100 < pct; }
  pick<T>(a: readonly T[]): T { return a[this.int(a.length)]; }
  weighted<T>(a: readonly T[], w: (t: T) => number): T {
    let r = this.next() * a.reduce((s, x) => s + w(x), 0);
    for (const x of a) { r -= w(x); if (r < 0) return x; }
    return a[a.length - 1];
  }
  sample<T>(a: readonly T[], n: number): T[] {
    const pool = [...a], out: T[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(this.int(pool.length), 1)[0]);
    return out;
  }
}

/** Run a function with the run's own generator and store the new state. */
export function withRng<T>(run: { rng: number }, fn: (r: Rng) => T): T {
  const r = new Rng(run.rng);
  const out = fn(r);
  run.rng = r.state;
  return out;
}

export function seedFromText(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

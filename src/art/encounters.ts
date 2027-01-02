import { Grid } from './grid';

/** People and things met between fights. They stand to the right of the hero, so characters face left. */
export const ENC_ANIMS = { idle: 4, greet: 4, used: 4 } as const;
export type EncAnim = keyof typeof ENC_ANIMS;
interface Pose { a: EncAnim; f: number; bob: number; ph: number; /** Greeting strength, 0..1. */ hi: number; used: boolean }
/** `spark`: colours of the particles that drift off it. */
interface EncDef { size: 48 | 80; paint: (g: Grid, p: Pose) => void; spark?: string }

const cos = Math.cos, sin = Math.sin;
const candle = (g: Grid, x: number, y: number, h: number, f: number): void => { g.rect(x, y - h, 3, h, '6').rect(x + 2, y - h, 1, h, '5').rect(x + 1, y - h - 3, 1, 3, 'o').px(x + (f % 2 ? 1 : 0), y - h - 4, 'Y').px(x + 1, y - h - 2, 'Y'); };
const coin = (g: Grid, x: number, y: number): void => { g.blob(x, y, 3, 1.6, 'oyY'); };

/** Hooded trader in front of a striped market cart. */
const shop = (g: Grid, p: Pose): void => {
  const sway = sin(p.ph) * 0.8;
  // Cart.
  g.rect(36, 30, 3, 42, 'b').rect(72, 30, 3, 42, 'b').rect(39, 34, 33, 22, '1');
  for (const [x, y, c] of [[44, 38, 'd'], [53, 36, '5'], [62, 38, 'V']] as const) g.rect(x + 1, 33, 1, y - 33, '4').box(x - 2, y, 7, 9, c === 'd' ? 'bcd' : c === '5' ? '345' : 'Uvv', 2);
  for (let i = 0; i < 9; i++) { const c = i % 2 ? '6' : 'R'; g.rect(33 + i * 5, 22, 5, 10, c).rect(34 + i * 5, 32, 3, 2, i % 2 ? '5' : 'r').rect(33 + i * 5, 30, 5, 2, i % 2 ? '5' : 'r'); }
  g.box(34, 18, 43, 5, 'bcd', 1);
  g.box(32, 54, 46, 14, 'bcd', 1).rect(33, 60, 43, 1, 'b').rect(32, 54, 46, 2, 'e');
  // Wares: potion, gem, idol.
  g.blob(44, 51, 3.5, 3.5, 'rRs').rect(43, 45, 3, 3, '6').tri(54, 48, 62, 48, 58, 54, 'v').rect(55, 46, 6, 2, 'V').box(67, 46, 6, 8, 'oyY', 2);
  for (const x of [43, 66]) { g.disc(x, 71, 6, 'b').disc(x, 71, 4, '1').rect(x - 5, 71, 11, 1, 'c').rect(x, 66, 1, 11, 'c').disc(x, 71, 1, 'y'); }
  // Lantern.
  const lx = 35 + sway; g.line(37, 24, lx, 34, '4').box(lx - 3, 34, 7, 9, 'coy', 1).rect(lx - 1, 36, 3, 5, p.f % 2 ? 'Y' : 'y');
  // Trader.
  const x = 17, y = p.bob + (p.used ? -Math.abs(sin(p.ph)) : 0);
  g.box(x + 3, 46 + y, 13, 22, 'bcd', 4).rect(x + 6, 50 + y, 9, 2, 'b').rect(x + 2, 43 + y, 13, 5, '5').rect(x + 2, 46 + y, 13, 2, '4');
  g.tri(x - 11, 77, x + 11, 77, x, 42 + y, 'P').tri(x + 2, 77, x + 11, 77, x + 2, 46 + y, 'p').rect(x - 11, 75, 22, 2, 'y').rect(x - 7, 60 + y, 14, 2, 'y');
  g.box(x - 9, 35 + y, 17, 16, 'pPq', 5).tri(x + 1, 38 + y, x + 8, 42 + y, x + 11, 32 + y, 'p').box(x - 9, 40 + y, 11, 9, '000', 2);
  g.rect(x - 7, 42 + y, 2, 3 - (p.a === 'idle' && p.f === 3 ? 2 : 0), 'Y').rect(x - 2, 42 + y, 2, 3 - (p.a === 'idle' && p.f === 3 ? 2 : 0), 'Y').rect(x - 7, 47 + y, 7, 1, p.hi || p.used ? '7' : '3');
  const up = p.hi * 13;
  g.limb(x - 4, 55 + y, x - 11 - (p.hi ? (p.f % 2) * 2 : 0), 62 + y - up, 4, 'Pq').rect(x - 13 - (p.hi ? (p.f % 2) * 2 : 0), 60 + y - up, 4, 4, 'e');
};

const fountain = (g: Grid, p: Pose): void => {
  const glow = p.used || p.hi > 0;
  g.box(6, 38, 37, 7, '234', 2).box(9, 33, 31, 7, '345', 3).box(20, 16, 8, 18, '345', 1).box(13, 20, 22, 5, '345', 2).rect(15, 20, 18, 1, glow ? '7' : 'V');
  g.line(30, 26, 33, 33, '2').line(12, 40, 16, 44, '2').rect(11, 33, 27, 2, glow ? 'V' : 'v');
  // Moon ornament.
  g.disc(24, 9, 6, glow ? 'Y' : '6').disc(27, 7, 5, ''); g.rect(23, 14, 3, 3, '4');
  for (let i = 0; i < 4; i++) { const t = ((p.f + i) % 4) / 4; for (const s of [-1, 1]) { const x = 24 + s * (11 + t * 2); g.rect(x, 24 + t * 9, 2, 3, i % 2 ? 'V' : '7'); g.px(24 + s * (3 + t * 9), 19 - sin(t * 3.14) * 4, 'V'); } }
  g.rect(14 + p.f * 6, 34, 4, 1, '7'); if (glow) for (let i = 0; i < 6; i++) g.px(8 + i * 6, 29 - ((p.f * 3 + i * 5) % 16), i % 2 ? '7' : 'V');
};

const chest = (g: Grid, p: Pose): void => {
  const open = p.used, jolt = p.hi ? (p.f % 2 ? 1 : -1) : 0, x = 24 + jolt, lid = 27;
  if (open) {
    // Lid thrown back: we see its dark lining, then the glow inside.
    g.box(x - 17, 9, 35, 12, '1pP', 4).box(x - 14, 12, 29, 9, '000', 2).rect(x - 17, 20, 35, 2, 'y').rect(x - 16, 22, 33, 8, '1').rect(x - 14, 23, 29, 7, 'p').rect(x - 11, 25, 23, 5, 'P').rect(x - 7, 27, 15, 3, 'q'); for (let i = 0; i < 5; i++) g.rect(x - 11 + i * 6, 14 - ((p.f * 3 + i * 4) % 11), 2, 2, i % 2 ? 'q' : 'P');
  } else g.box(x - 17, lid - 11, 35, 13, '1pP', 5).rect(x - 17, lid, 35, 2, 'y').rect(x - 12, lid - 10, 3, 12, 'o').rect(x + 10, lid - 10, 3, 12, 'o');
  g.box(x - 17, 30, 35, 15, '1pP', 1).rect(x - 17, 30, 35, 2, 'y').rect(x - 12, 30, 3, 15, 'o').rect(x + 10, 30, 3, 15, 'o').rect(x - 17, 43, 35, 2, 'o');
  // Skull lock with glowing eyes.
  if (!open) {
    g.line(x - 16, 21, x - 5, 30, '5', 2).line(x + 16, 21, x + 5, 30, '5', 2).line(x - 16, 42, x - 5, 33, '4', 2).line(x + 16, 42, x + 5, 33, '4', 2);
    const e = p.hi ? 's' : p.f === 3 ? '0' : 'q'; g.box(x - 5, 25, 11, 9, '567', 3).rect(x - 3, 33, 7, 3, '6').rect(x - 3, 28, 3, 3, '0').rect(x + 1, 28, 3, 3, '0').px(x - 2, 29, e).px(x + 2, 29, e).px(x - 2, 35, '0').px(x, 35, '0').px(x + 2, 35, '0');
  }
};

/** Floating smith: solid above, a wisp below. */
const smith = (g: Grid, p: Pose): void => {
  const x = 31, y = sin(p.ph) * 1.2, hit = p.a !== 'idle', k = hit ? [-2.6, -3.1, -2.4, 3.1][p.f] : -2.3 + sin(p.ph) * 0.1;
  for (let i = 0; i < 12; i++) g.rect(x - 6 + i * 0.5 + sin(p.ph + i * 0.6) * 1.5, 32 + y + i, 13 - i, 1, i > 7 ? 'U' : i > 3 ? 'v' : 'V');
  g.box(x - 8, 20 + y, 17, 14, 'UvV', 4).box(x - 5, 23 + y, 10, 12, 'bcd', 1);
  g.box(x - 6, 8 + y, 13, 13, 'vV7', 4).rect(x - 4, 12 + y, 2, 3, '0').rect(x + 1, 12 + y, 2, 3, '0').box(x - 6, 16 + y, 11, 8, '567', 3).rect(x - 2, 17 + y, 4, 1, '3').box(x - 7, 7 + y, 14, 4, 'bcd', 1);
  // Anvil with hot iron.
  g.box(4, 33, 18, 5, '234', 1).tri(0, 33, 5, 33, 5, 37, '4').rect(9, 38, 8, 4, '2').box(6, 41, 14, 4, '234', 1).rect(8, 31, 11, 2, p.used ? 'Y' : 'o').rect(10, 31, 4, 1, p.used ? '7' : 'Y');
  const sx = x - 5, sy = 25 + y, hx = sx + cos(k) * 7, hy = sy + sin(k) * 6 + (p.f === 3 && hit ? 2 : 0);
  g.line(hx, hy, hx + cos(k) * 7, hy + sin(k) * 7, 'c', 2); g.box(hx + cos(k) * 8 - 4, hy + sin(k) * 8 - 3, 8, 6, '456', 1); g.limb(sx, sy, hx, hy, 4, 'vV');
  if (hit && p.f === 3) for (let i = 0; i < 7; i++) g.rect(12 + cos(i * 0.9) * (5 + i), 27 - Math.abs(sin(i * 0.9)) * 8, 2, 1, i % 2 ? 'Y' : 'o');
};

const gambler = (g: Grid, p: Pose): void => {
  const x = 33, y = p.bob, sh = p.a === 'idle' ? sin(p.ph) * 2 : p.hi * 4;
  g.box(x + 3, 28, 4, 17, 'abc', 1).box(x - 7, 25 + y, 14, 15, '123', 2).tri(x - 5, 26 + y, x + 2, 26 + y, x - 2, 33 + y, '7').rect(x - 2, 28 + y, 1, 4, 'R');
  g.box(x - 7, 13 + y, 13, 9, '567', 3).rect(x - 6, 21 + y, 9, 3 + (p.used ? p.f % 2 : 0), '6').rect(x - 6, 22 + y, 9, 1, '4').rect(x - 5, 16 + y, 3, 3, '0').rect(x, 16 + y, 3, 3, '0').px(x - 4, 17 + y, 'Y').px(x + 1, 17 + y, 'Y');
  const hat = 12 + y - p.hi * 3; g.rect(x - 9, hat, 18, 2, '1').box(x - 6, hat - 9, 12, 9, '123', 1).rect(x - 6, hat - 3, 12, 2, 'R');
  // Table, cards and chips.
  g.box(2, 35, 30, 4, 'Ghh', 1).rect(2, 38, 30, 2, 'b').rect(6, 40, 3, 5, 'b').rect(25, 40, 3, 5, 'b');
  for (let i = 0; i < 3; i++) g.box(8 + i * 5, 33 - (i === 1 ? 1 : 0), 4, 3, '677', 0); coin(g, 27, 34); coin(g, 27, 32); if (p.used) { coin(g, 23, 34); coin(g, 27, 30); }
  for (let i = 0; i < 3; i++) { const a = -2.3 + i * 0.45; g.line(18 + sh, 31 + y, 18 + sh + cos(a) * 9, 31 + y + sin(a) * 9, i === 1 ? '7' : '6', 4).rect(18 + sh + cos(a) * 6, 31 + y + sin(a) * 6, 2, 2, i === 1 ? 'R' : '0'); }
  g.limb(x - 5, 29 + y, 20 + sh, 32 + y, 3, '23').rect(18 + sh, 30 + y, 3, 3, '7');
};

const altar = (g: Grid, p: Pose): void => {
  g.box(5, 39, 39, 6, '123', 1).box(9, 28, 31, 12, '234', 1).box(5, 23, 39, 6, '345', 1);
  g.tri(18, 30, 30, 30, 24, 38, 'r').rect(23, 31, 3, 5, p.hi || p.used ? 's' : 'R');
  for (const [x, l] of [[13, 7], [34, 5], [37, 10]] as const) g.rect(x, 26, 2, l, 'r').px(x, 26 + l + (p.f === 3 ? 1 : 0), 'R');
  // Bowl: empty until used.
  g.box(16, 15, 17, 7, 'boy', 3).rect(21, 21, 7, 2, 'o').rect(17, 15, 15, 2, p.used ? 's' : '0');
  if (p.used || p.hi) for (let i = 0; i < 5; i++) g.rect(18 + i * 3, 12 - ((p.f * 2 + i * 3) % 9), 2, 2, i % 2 ? 's' : p.used ? 'Y' : 'R');
  candle(g, 8, 23, 7, p.f); candle(g, 38, 23, 9, p.f + 1); candle(g, 2, 45, 6, p.f + 1); candle(g, 44, 45, 5, p.f);
};

/** Small tinker with a pack of parts and a loose reel. */
const tinker = (g: Grid, p: Pose): void => {
  const x = 29, y = p.bob, w = p.hi ? -0.9 - (p.f % 2) * 0.5 : p.used ? [0, 0.4, 0, -0.4][p.f] : 0.1;
  g.box(x + 1, 17 + y, 15, 22, 'bcd', 3).rect(x + 2, 25 + y, 13, 2, 'b').line(x + 12, 17 + y, x + 15, 7 + y, '5', 2).line(x + 7, 17 + y, x + 6, 9 + y, 'd', 2).blob(x + 6, 8 + y, 3, 3, '345').disc(x + 15, 6 + y, 2, 'y');
  g.rect(x - 5, 39, 4, 5, '2').rect(x + 2, 39, 4, 5, '2').rect(x - 7, 43, 6, 2, 'b').rect(x, 43, 6, 2, 'b').box(x - 7, 29 + y, 14, 12, 'Uvv', 2).rect(x - 5, 29 + y, 2, 9, 'c').rect(x + 2, 29 + y, 2, 9, 'c');
  g.box(x - 9, 15 + y, 16, 14, 'def', 4).blob(x - 9, 24 + y, 3, 2, 'dee').tri(x - 9, 26 + y, x + 5, 26 + y, x - 4, 35 + y, 'o').rect(x - 9, 25 + y, 14, 2, 'y');
  g.box(x - 8, 12 + y, 15, 6, 'abc', 2).rect(x - 9, 18 + y, 15, 2, 'b').blob(x - 6, 20 + y, 3, 3, 'oyY').blob(x + 1, 20 + y, 3, 3, 'oyY').disc(x - 6, 20 + y, 1.4, 'V').disc(x + 1, 20 + y, 1.4, 'V');
  // Loose reel and wrench.
  const r = p.used ? p.f : 0; g.blob(9, 37, 8, 8, '456').disc(9, 37, 5, '7').rect(6 + (r % 2), 34, 6, 6, r === 1 ? 'y' : r === 2 ? 'v' : 'R').rect(8 + (r % 2), 36, 2, 2, '7');
  const sx = x - 5, sy = 31 + y, hx = sx - cos(w) * 6, hy = sy + sin(w) * 6; g.line(hx, hy, hx - cos(w) * 8, hy + sin(w) * 8, '5', 2).blob(hx - cos(w) * 9, hy + sin(w) * 9, 2.5, 2.5, '456').px(hx - cos(w) * 11, hy + sin(w) * 11, ''); g.limb(sx, sy, hx, hy, 3, 'Uv').rect(hx - 1, hy - 1, 3, 3, 'e');
};

/** Leaning shelf in a puddle, with one book that still has opinions. */
const library = (g: Grid, p: Pose): void => {
  g.blob(25, 43, 21, 2.5, 'Uvv').rect(10 + p.f * 4, 43, 6, 1, 'V');
  g.box(20, 4, 25, 39, 'abc', 1);
  const books = ['R', 'v', 'h', 'y', 'P', 'd', 'U', 's', 'G'];
  for (let r = 0; r < 3; r++) { const y = 7 + r * 12; g.rect(22, y, 20, 10, '0').rect(21, y + 10, 23, 2, 'c'); for (let i = 0; i < 6; i++) { const h = 6 + ((i * 5 + r * 3) % 4); if ((i + r * 2) % 7 === 3 || (p.used && (i + r) % 3 === 0)) continue; g.rect(22 + i * 3, y + 10 - h, 3, h, books[(i * 2 + r * 4) % 9]).rect(22 + i * 3, y + 12 - h, 2, 1, 'e'); } }
  g.line(26, 31, 24, 42, 'G').rect(23, 36, 2, 2, 'h').line(41, 28, 42, 42, 'G');
  // The floating book.
  const y = 19 + sin(p.ph) * 2 - p.hi * 3, o = p.a === 'idle' ? 3 : [1, 4, 2, 5][p.f];
  // Two slanted pages in a purple cover, seen from the front, with eyes.
  for (let i = 0; i < 9; i++) { const d = (i * o) / 9; for (const s of [-1, 1]) g.rect(10 + s * (i + 1) - (s > 0 ? 1 : 0), y - d, 1, 11, s < 0 ? 'P' : 'p').rect(10 + s * (i + 1) - (s > 0 ? 1 : 0), y + 1 - d, 1, 8, i > 7 ? (s < 0 ? 'P' : 'p') : s < 0 ? '7' : '6'); }
  g.rect(9, y, 2, 12, 'y').rect(5, y + 3 - o / 2, 2, 3, '0').rect(13, y + 3 - o / 2, 2, 3, '0'); if (p.used || p.hi) for (let i = 0; i < 4; i++) g.rect(4 + i * 4, y - 6 - ((p.f * 2 + i * 3) % 7), 2, 2, i % 2 ? 'Y' : 'V');
};

/** Broken slot machine, leaking warm tokens. */
const token = (g: Grid, p: Pose): void => {
  g.box(19, 7, 25, 38, 'rRs', 4).box(22, 12, 19, 13, 'oyY', 1); for (let i = 0; i < 3; i++) g.rect(24 + i * 5, 14, 5, 9, i === 1 ? '6' : '7').rect(25 + i * 5, 17, 3, 3, ['R', 'v', 'h'][(i + (p.hi || p.used ? p.f : 0)) % 3]);
  g.line(25, 13, 30, 18, '3').line(30, 18, 28, 23, '3').box(23, 30, 17, 8, '000', 1).rect(21, 41, 21, 2, 'y').line(44, 20, 46, 28, '5', 2).blob(46, 30, 2, 2, 'rRs').rect(30, 9, 4, 2, p.f % 2 ? 'Y' : 'o');
  const n = p.used ? 5 : 22; for (let i = 0; i < n; i++) { const r = Math.floor(i / 6), k = i % 6; coin(g, 4 + r * 2.5 + k * 5.2, 44 - r * 3 - (k % 2)); }
  if (!p.used) { coin(g, 28, 35); coin(g, 33, 35); g.px(8 + p.f * 5, 38, '7').px(20 - p.f * 3, 42, '7'); if (p.hi) coin(g, 24 - p.f * 3, 31 + p.f * 2); for (let i = 0; i < 3; i++) g.px(6 + i * 6 + sin(p.ph + i) * 1.5, 29 - ((p.f * 2 + i * 3) % 8), '5'); }
};

/** Keys match event ids in the data, plus `shop`. */
export const ENCOUNTERS: Record<string, EncDef> = {
  shop: { size: 80, paint: shop }, fountain: { size: 48, paint: fountain, spark: 'V7' }, chest: { size: 48, paint: chest, spark: 'Pq' }, smith: { size: 48, paint: smith, spark: 'oY' },
  gambler: { size: 48, paint: gambler }, altar: { size: 48, paint: altar, spark: 'sR' }, tinker: { size: 48, paint: tinker }, library: { size: 48, paint: library, spark: 'VY' }, token: { size: 48, paint: token, spark: '5y' },
};
export const ENC_ORDER = (Object.keys(ENC_ANIMS) as EncAnim[]).flatMap((a) => Array.from({ length: ENC_ANIMS[a] }, (_, f) => [a, f] as const));

export function encFrame(id: string, a: EncAnim, f: number): Grid {
  const d = ENCOUNTERS[id], g = new Grid(d.size, d.size);
  d.paint(g, { a, f, bob: a === 'greet' ? [0, -1, -1, 0][f] : [0, 0, 1, 1][f], ph: (f / 4) * Math.PI * 2, hi: a === 'greet' ? 1 : 0, used: a === 'used' });
  return g.outline();
}
export function encSheet(id: string): Grid {
  const n = ENCOUNTERS[id].size, g = new Grid(n * ENC_ORDER.length, n);
  ENC_ORDER.forEach(([a, f], i) => g.stamp(encFrame(id, a, f), i * n, 0));
  return g;
}

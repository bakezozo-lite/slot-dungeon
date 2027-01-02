import { Grid, hash } from './grid';

export interface Backdrop { sky: string; far: Grid; mid: Grid; ground: Grid; dust: string; glow: string }
const W = 320, H = 220;

/** Uneven brick wall. Seamless across W. */
function bricks(g: Grid, base: string, dark: string, light: string, seed: number, bw = 20, bh = 10, sparse = 0.4): void {
  for (let r = 0; r * bh < H; r++) for (let c = 0; c < W / bw; c++) {
    const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, h = hash(c, r, seed);
    if (h < sparse) continue;
    for (let i = 0; i < bw - 1; i++) { g.px((x + i) % W, y, h > 0.8 ? light : base); g.px((x + i) % W, y + bh - 2, dark); }
    for (let j = 1; j < bh - 2; j++) for (let i = 0; i < bw - 1; i++) if (h > 0.72) g.px((x + i) % W, y + j, base);
  }
}
/** Wraps drawing so shapes near the seam appear on both sides. */
function wrap(g: Grid, fn: (g: Grid) => void): void {
  const big = new Grid(W * 2, H); fn(big);
  for (let y = 0; y < H; y++) for (let x = 0; x < W * 2; x++) { const c = big.get(x, y); if (c) g.px(x % W, y, c); }
}
function ground(top: string, topLight: string, body: string, dark: string, speck: string, seed: number, slab: boolean): Grid {
  const g = new Grid(160, 80);
  for (let y = 0; y < 80; y++) for (let x = 0; x < 160; x++) g.px(x, y, y < 2 ? topLight : y < 7 ? top : y > 30 && hash(x >> 2, y >> 2, seed) < (y - 30) / 60 ? dark : body);
  if (slab) for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) { const x = c * 32 + (r % 2 ? 16 : 0), y = 7 + r * 12; for (let j = 0; j < 12; j++) g.px(x % 160, y + j, dark); for (let i = 0; i < 160; i++) g.px(i, y, dark); }
  for (let i = 0; i < 34; i++) { const x = Math.floor(hash(i, 1, seed) * 156), y = 10 + Math.floor(hash(i, 2, seed) * 60); g.rect(x, y, 2 + Math.floor(hash(i, 3, seed) * 3), 1, speck); }
  for (let x = 0; x < 160; x++) if (hash(x >> 1, 5, seed) < 0.3) g.px(x, 7, top);
  return g;
}

function crypt(): Backdrop {
  const far = new Grid(W, H), mid = new Grid(W, H);
  bricks(far, '2', '1', '2', 3);
  wrap(far, (g) => { for (let i = 0; i < 3; i++) { const x = 30 + i * 107; g.blob(x + 22, 92, 22, 26, '000').rect(x, 92, 45, 128, '0'); for (let b = 0; b < 4; b++) g.rect(x + 7 + b * 10, 68, 2, 152, '2'); g.rect(x, 130, 45, 2, '2'); } });
  wrap(mid, (g) => {
    for (let i = 0; i < 2; i++) {
      const x = 20 + i * 160;
      g.box(x, 0, 24, H, '123', 0).box(x - 5, 28, 34, 8, '234', 1).box(x - 5, H - 16, 34, 16, '234', 1);
      for (let y = 44; y < H - 20; y += 22) g.rect(x + 1, y, 21, 1, '1');
      g.rect(x + 6, 36, 2, H - 52, '3');
      // Coffin and candles between the pillars.
      const cx = x + 66; g.tri(cx, H - 48, cx + 20, H - 48, cx + 10, H - 58, 'b').box(cx - 3, H - 48, 26, 48, 'abc', 1).box(cx + 1, H - 43, 18, 39, 'aab', 1).rect(cx + 9, H - 38, 3, 20, 'c').rect(cx + 4, H - 32, 13, 3, 'c');
      for (let k = 0; k < 3; k++) { g.rect(cx + 40 + k * 7, H - 12 - k * 4, 4, 12 + k * 4, '6').rect(cx + 41 + k * 7, H - 16 - k * 4, 2, 3, 'y').px(cx + 41 + k * 7, H - 17 - k * 4, 'Y'); }
      // Hanging chain.
      for (let y = 0; y < 60 + i * 24; y += 5) g.rect(cx + 60, y, 2, 3, '3').px(cx + 62, y + 3, '3');
    }
  });
  return { sky: '1', far, mid, ground: ground('3', '4', '2', '1', '3', 11, true), dust: '5', glow: 'o' };
}
function hollow(): Backdrop {
  const far = new Grid(W, H), mid = new Grid(W, H);
  for (let x = 0; x < W; x++) {
    const t = Math.sin((x / W) * Math.PI * 4) * 16 + Math.sin((x / W) * Math.PI * 10) * 8, top = 30 + t + hash(x >> 2, 1) * 6, bot = 150 + Math.sin((x / W) * Math.PI * 6 + 1) * 14;
    for (let y = 0; y < top; y++) far.px(x, y, y > top - 3 ? 'G' : 'g');
    for (let y = Math.floor(bot); y < H; y++) far.px(x, y, y < bot + 2 ? 'G' : 'g');
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (far.get(x, y) === 'g' && hash(x >> 1, y >> 1, 4) < 0.06) far.px(x, y, '1');
  wrap(far, (g) => { for (let i = 0; i < 5; i++) { const x = 20 + i * 64, h = 30 + hash(i, 9) * 40; g.rect(x, 170 - h, 5, h + 50, 'G').blob(x + 2, 170 - h, 15, 8, 'uUU').rect(x - 14, 172 - h, 34, 8, '').rect(x, 172 - h, 5, 10, 'G'); } });
  wrap(mid, (g) => {
    for (let i = 0; i < 3; i++) {
      const x = 26 + i * 107, h = 74 + (i % 2) * 34;
      g.box(x, H - h, 13, h, 'cde', 0).blob(x + 6, H - h, 34, 19, i % 2 ? 'pPq' : 'uUv').rect(x - 30, H - h + 3, 74, 18, '').box(x, H - h + 3, 13, h - 3, 'bcd', 0).rect(x - 26, H - h + 2, 65, 3, 'd').rect(x - 22, H - h + 5, 57, 1, 'c').rect(x, H - h + 5, 13, 3, 'b');
      for (const [a, b, r] of [[-14, -6, 4], [4, -12, 5], [22, -5, 4]]) g.blob(x + a, H - h + b, r, r * 0.6, i % 2 ? 'QQ7' : 'VV7');
      for (let k = 0; k < 5; k++) { const vx = x + 48 + k * 9, l = 24 + hash(k, i, 2) * 50; g.line(vx, 0, vx + Math.sin(k) * 3, l, 'G').rect(vx - 1 + Math.sin(k) * 3, l, 3, 3, 'h'); }
      for (let k = 0; k < 3; k++) { const sx = x + 44 + k * 13, sh = 7 + k * 4; g.rect(sx, H - sh, 3, sh, 'e').blob(sx + 1, H - sh, 5, 3, 'GhH'); }
    }
  });
  return { sky: '0', far, mid, ground: ground('G', 'h', 'a', '0', 'b', 5, false), dust: 'H', glow: 'V' };
}
function vault(): Backdrop {
  const far = new Grid(W, H), mid = new Grid(W, H);
  bricks(far, 'b', '0', 'c', 8, 32, 16, 0.55);
  wrap(far, (g) => { for (let i = 0; i < 4; i++) { const x = 40 + i * 80; g.blob(x, 96, 20, 20, 'baa').blob(x, 96, 15, 15, '000'); for (const [a, b, c] of [[0, -11, 'y'], [-8, 5, 'o'], [8, 5, 'o']] as const) g.disc(x + a, 96 + b, 2, c); g.line(x, 96, x + 8, 88, 'y'); } });
  wrap(mid, (g) => {
    for (let i = 0; i < 2; i++) {
      const x = 14 + i * 160;
      g.box(x, 0, 28, H, 'rRR', 0).rect(x + 6, 40, 3, H - 60, 'r').rect(x + 14, 40, 3, H - 60, 'r').box(x - 5, 26, 38, 10, 'oyY', 1).box(x - 5, H - 16, 38, 16, 'coy', 1).rect(x, 38, 28, 2, 'o');
      // Curtain.
      for (let k = 0; k < 60; k++) { const d = 20 + Math.sin((k / 60) * Math.PI) * 26; g.rect(x + 40 + k, 0, 1, d, k % 8 < 3 ? 'r' : 'R').rect(x + 40 + k, d, 1, 2, 'y'); }
      // Coin heap: a solid mound, coins laid over it row by row, and a goblet resting on top.
      const hx = x + 96, rows = 9;
      for (let yy = 0; yy < 27; yy++) { const half = 32 * Math.sqrt(1 - yy / 29); g.rect(hx - half, H - 1 - yy, half * 2, 1, yy < 9 ? 'b' : 'c'); }
      for (let r = 0; r < rows; r++) { const half = 32 * Math.sqrt(1 - (r * 3) / 29); for (let cx = -half; cx <= half; cx += 5) { const u = hash(Math.round(cx) + 99, r, i + 3); g.blob(hx + cx + (r % 2) * 2 + u, H - 2 - r * 3 - u, 3, 1.6, u < 0.72 ? 'bco' : 'coy'); } }
      for (const [dx, c] of [[-40, 'coy'], [37, 'bco'], [43, 'coy']] as const) g.blob(hx + dx, H - 2, 3, 1.6, c);
      g.rect(hx - 20, H - 25, 4, 4, 'v').px(hx - 19, H - 25, 'V').rect(hx + 15, H - 21, 4, 4, 'R').px(hx + 16, H - 21, 's');
      g.box(hx - 5, H - 30, 11, 3, 'bco', 1).rect(hx - 1, H - 36, 3, 6, 'c').rect(hx - 1, H - 36, 1, 6, 'o').rect(hx - 2, H - 34, 5, 1, 'o');
      g.box(hx - 7, H - 49, 15, 13, 'bco', 3).rect(hx - 7, H - 49, 15, 4, 'c').rect(hx - 7, H - 50, 15, 2, 'y').rect(hx - 6, H - 48, 13, 1, 'r').rect(hx - 5, H - 45, 2, 6, 'y').rect(hx, H - 43, 3, 3, 's');
      g.rect(hx - 10, H - 47, 3, 1, 'o').rect(hx - 11, H - 46, 1, 5, 'o').rect(hx - 10, H - 41, 3, 1, 'o').rect(hx + 8, H - 47, 3, 1, 'c').rect(hx + 11, H - 46, 1, 5, 'c').rect(hx + 8, H - 41, 3, 1, 'c');
    }
  });
  return { sky: 'a', far, mid, ground: ground('R', 's', 'r', 'a', 'o', 21, true), dust: 'Y', glow: 'y' };
}
export const BACKDROPS: Record<string, () => Backdrop> = { crypt, hollow, vault };

import { PALETTE } from './palette';

/** Three-tone ramp: dark, mid, light. */
export type Ramp = string;

/** A small indexed-colour canvas. '' means transparent. No DOM, so scripts can use it too. */
export class Grid {
  d: string[];
  constructor(readonly w: number, readonly h: number) { this.d = new Array(w * h).fill(''); }
  get(x: number, y: number): string { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '' : this.d[y * this.w + x]; }
  px(x: number, y: number, c: string): this {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: string): this {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  /** Rounded box lit from the top left. */
  box(x: number, y: number, w: number, h: number, [d, m, l]: string, round = 1): this {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const cx = Math.min(i, w - 1 - i), cy = Math.min(j, h - 1 - j);
      if (cx + cy < round) continue;
      this.px(x + i, y + j, j >= h - 2 || i >= w - 2 ? d : j === 0 || i === 0 ? l : m);
    }
    return this;
  }
  /** Ellipse lit from the top left. */
  blob(cx: number, cy: number, rx: number, ry: number, [d, m, l]: string): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x - cx) / (rx + 0.2), v = (y - cy) / (ry + 0.2);
      if (u * u + v * v > 1) continue;
      const lu = u + 0.35, lv = v + 0.4;
      this.px(x, y, lu * lu + lv * lv < 0.22 ? l : (u - 0.0) * 0.55 + v * 0.85 > 0.42 ? d : m);
    }
    return this;
  }
  disc(cx: number, cy: number, r: number, c: string): this { return this.blob(cx, cy, r, r, c + c + c); }
  line(x0: number, y0: number, x1: number, y1: number, c: string, t = 1): this {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), o = Math.floor((t - 1) / 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n) - o, y = Math.round(y0 + ((y1 - y0) * i) / n) - o;
      for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.px(x + a, y + b, c);
    }
    return this;
  }
  /** Limb with a lit edge. */
  limb(x0: number, y0: number, x1: number, y1: number, t: number, [d, m]: string): this {
    this.line(x0, y0, x1, y1, d, t);
    return t > 1 ? this.line(x0, y0, x1, y1, m, t - 1) : this;
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: string): this {
    const s = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++) for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
      const a = s(x, y, ax, ay, bx, by), b = s(x, y, bx, by, cx, cy), k = s(x, y, cx, cy, ax, ay);
      if (!((a < 0 || b < 0 || k < 0) && (a > 0 || b > 0 || k > 0))) this.px(x, y, c);
    }
    return this;
  }
  /** Rows of palette letters; '.' is transparent. */
  ascii(x: number, y: number, rows: string[], map: Record<string, string> = {}): this {
    rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && ch !== ' ') this.px(x + i, y + j, map[ch] ?? ch); }));
    return this;
  }
  stamp(g: Grid, x: number, y: number): this {
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) { const c = g.d[j * g.w + i]; if (c) this.px(x + i, y + j, c); }
    return this;
  }
  /** One-pixel outline around everything solid. */
  outline(c = '0'): this {
    const src = [...this.d], at = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && src[y * this.w + x] !== '';
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!at(x, y) && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.d[y * this.w + x] = c;
    }
    return this;
  }
  recolor(map: Record<string, string>): this { this.d = this.d.map((c) => map[c] ?? c); return this; }
  fillSolid(c: string): this { this.d = this.d.map((x) => (x ? c : x)); return this; }
  mirror(): Grid { return this.map((x, y) => this.get(this.w - 1 - x, y)); }
  map(fn: (x: number, y: number) => string): Grid {
    const g = new Grid(this.w, this.h);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) g.d[y * g.w + x] = fn(x, y);
    return g;
  }
  /** Rotate (radians) and scale around a pivot, nearest neighbour. */
  transform(px: number, py: number, rot: number, sx = 1, sy = 1, dx = 0, dy = 0): Grid {
    const c = Math.cos(-rot), s = Math.sin(-rot);
    return this.map((x, y) => {
      const u = x - px - dx, v = y - py - dy;
      return this.get(Math.round((u * c - v * s) / sx + px), Math.round((u * s + v * c) / sy + py));
    });
  }
  rgba(): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    this.d.forEach((c, i) => { if (!c) return; const v = PALETTE[c]; out[i * 4] = v >> 16; out[i * 4 + 1] = (v >> 8) & 255; out[i * 4 + 2] = v & 255; out[i * 4 + 3] = 255; });
    return out;
  }
}

/** Small deterministic noise for textures. */
export function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

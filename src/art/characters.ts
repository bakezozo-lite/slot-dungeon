import { Grid, hash } from './grid';

export const ANIMS = { idle: 4, walk: 6, attack: 6, hit: 2, death: 6 } as const;
export type Anim = keyof typeof ANIMS;
export const FRAME = 48;
export const BOSS_FRAME = 80;

/** Everything a character painter needs to know about the current frame. All characters face right. */
interface Pose {
  a: Anim; f: number;
  /** Vertical bob in pixels, downwards positive. */ bob: number;
  /** Forward lean / lunge. */ lx: number;
  /** Leg swing, -1..1. */ leg: number;
  /** Weapon angle in radians, 0 = pointing right, negative = up. */ arm: number;
  /** 0..1 around the strike frame. */ strike: number;
  /** Phase 0..2pi for flapping and flicker. */ ph: number;
}
const ARM = [-1.9, -2.5, -2.2, 0.35, 0.6, -0.4];
function pose(a: Anim, f: number): Pose {
  const n = ANIMS[a], ph = (f / n) * Math.PI * 2;
  const p: Pose = { a, f, bob: 0, lx: 0, leg: 0, arm: -0.9, strike: 0, ph };
  if (a === 'idle' || a === 'death') { p.bob = a === 'idle' ? [0, 0, 1, 1][f] : 0; p.arm = -0.9 + (a === 'idle' ? [0, 0, 0.1, 0.1][f] : 0); }
  if (a === 'walk') { p.leg = Math.sin(ph); p.bob = Math.abs(Math.cos(ph)) > 0.7 ? 0 : -1; p.arm = -0.9 + Math.sin(ph) * 0.2; }
  if (a === 'attack') { p.arm = ARM[f]; p.lx = [-1, -2, 1, 4, 4, 1][f]; p.leg = [0, -0.4, 0.2, 0.9, 0.9, 0.3][f]; p.strike = [0, 0, 0.4, 1, 0.7, 0][f]; p.bob = [0, 0, -1, 1, 1, 0][f]; }
  if (a === 'hit') { p.lx = [-3, -2][f]; p.arm = -0.3; p.leg = -0.4; p.bob = 1; }
  return p;
}

type Painter = (g: Grid, p: Pose) => void;
interface CharDef { size: number; paint: Painter; death: 'fall' | 'squash' | 'drop' | 'burst' }

const cos = Math.cos, sin = Math.sin;
/** Two legs with boots. */
function legs(g: Grid, x: number, hip: number, floor: number, swing: number, ramp: string, boot: string, gap = 3, t = 3): void {
  const back = -swing * 4, front = swing * 4;
  g.limb(x - gap + 1, hip, x - gap + back, floor - 2 - Math.max(0, swing) * 2, t, ramp[0] + ramp[0]);
  g.rect(x - gap + back - 1, floor - 1 - Math.max(0, swing) * 2, t + 2, 2, boot[0]);
  g.limb(x + gap - 1, hip, x + gap + front, floor - 2 - Math.max(0, -swing) * 2, t, ramp);
  g.rect(x + gap + front - 1, floor - 1 - Math.max(0, -swing) * 2, t + 2, 2, boot[1]);
}
/** Arc left behind a swing. */
function swoosh(g: Grid, x: number, y: number, r: number, s: number, c1: string, c2: string): void {
  if (s <= 0.5) return;
  for (let a = -1.5; a < 0.7; a += 0.03) for (let k = 0; k < 4; k++) {
    if (k > (a + 1.7) * 2.2) continue;
    g.px(x + cos(a) * (r - k), y + sin(a) * (r - k), k < 1 ? c2 : c1);
  }
}

// ---------------------------------------------------------------- hero

interface HeroLook { cloth: string; metal: string; scarf: string; hat: 'helm' | 'hood' | 'wizard'; weapon: 'sword' | 'dagger' | 'staff' }
const LOOKS: Record<string, HeroLook> = {
  hero_knight: { cloth: 'uUv', metal: '456', scarf: 'rRs', hat: 'helm', weapon: 'sword' },
  hero_rogue: { cloth: 'gGh', metal: '123', scarf: 'yoY', hat: 'hood', weapon: 'dagger' },
  hero_mage: { cloth: 'pPq', metal: 'pPq', scarf: 'yyY', hat: 'wizard', weapon: 'staff' },
};
const hero = (L: HeroLook): Painter => (g, p) => {
  const x = 21 + p.lx, y = p.bob, floor = 45;
  // Scarf tail streams behind.
  const w = p.a === 'walk' || p.a === 'attack' ? 1 : 0;
  for (let i = 0; i < 11; i++) {
    const yy = 28 + y + i * (w ? 0.35 : 0.9) + sin(p.ph + i * 0.7) * 1.3;
    g.rect(x - 5 - i * (w ? 1.1 : 0.55), yy, 2, i > 8 ? 2 : 3, i % 5 > 2 ? L.scarf[0] : L.scarf[1]);
  }
  legs(g, x, 37 + y, floor, p.leg, L.hat === 'wizard' ? L.cloth : '34', 'ac');
  // Shield arm behind the body.
  if (L.weapon === 'sword') { g.blob(x + 7, 33 + y, 4, 5, '345'); }
  // Torso.
  g.box(x - 6, 26 + y, 12, 13, L.cloth, 2);
  if (L.hat === 'helm') { g.box(x - 6, 26 + y, 12, 7, L.metal, 2); }
  if (L.hat === 'wizard') g.tri(x - 7, 42 + y, x + 7, 42 + y, x, 28 + y, L.cloth[1]);
  g.rect(x - 6, 35 + y, 12, 2, 'b').rect(x, 35 + y, 2, 2, 'y');
  g.box(x - 6, 25 + y, 12, 3, L.scarf, 1);
  // Head.
  g.box(x - 6, 14 + y, 13, 12, 'def', 3);
  g.rect(x + 2, 20 + y, 1, 3, '0').rect(x + 5, 20 + y, 1, 3, '0');
  if (L.hat === 'helm') {
    g.box(x - 7, 12 + y, 14, 8, L.metal, 3).rect(x - 7, 18 + y, 5, 6, L.metal[1]).rect(x - 7, 23 + y, 4, 1, L.metal[0]);
    g.rect(x - 1, 18 + y, 9, 1, L.metal[0]);
    g.blob(x - 4, 9 + y + (w ? 0 : 0), 4, 3, 'rRs').rect(x - 2, 11 + y, 3, 2, 'R');
  } else if (L.hat === 'hood') {
    g.box(x - 8, 11 + y, 15, 8, L.cloth, 3).rect(x - 8, 17 + y, 5, 9, L.cloth[1]).tri(x - 8, 18 + y, x - 12, 15 + y, x - 6, 13 + y, L.cloth[0]);
    g.rect(x - 2, 23 + y, 9, 3, L.scarf[1]).rect(x - 2, 18 + y, 8, 1, L.cloth[0]);
  } else {
    g.tri(x - 8, 15 + y, x + 7, 15 + y, x - 5, 1 + y, L.cloth[1]).tri(x, 15 + y, x + 7, 15 + y, x - 4, 3 + y, L.cloth[0]);
    g.rect(x - 10, 15 + y, 19, 2, L.cloth[2]).rect(x - 6, 13 + y, 11, 2, 'y').rect(x - 1, 24 + y, 7, 3, '6').rect(x + 1, 27 + y, 4, 2, '5');
  }
  // Weapon arm.
  const sx = x + 1, sy = 30 + y, hx = sx + cos(p.arm * 0.6 + 0.4) * 6, hy = sy + sin(p.arm * 0.6 + 0.4) * 5;
  swoosh(g, sx + 1, sy, L.weapon === 'dagger' ? 17 : 21, p.strike, '6', '7');
  const len = L.weapon === 'sword' ? 15 : L.weapon === 'dagger' ? 9 : 13, c = cos(p.arm), s = sin(p.arm);
  if (L.weapon === 'staff') {
    g.line(hx - c * 7, hy - s * 7, hx + c * len, hy + s * len, 'c', 2).blob(hx + c * (len + 2), hy + s * (len + 2), 3, 3, p.strike ? 'oYY' : 'PqQ');
  } else {
    g.line(hx, hy, hx + c * len, hy + s * len, '5', 3).line(hx, hy, hx + c * (len + 1), hy + s * (len + 1), '7', 1);
    g.line(hx + s * 3 + c * 2, hy - c * 3 + s * 2, hx - s * 3 + c * 2, hy + c * 3 + s * 2, 'y', 2).line(hx - c * 2, hy - s * 2, hx, hy, 'c', 2);
  }
  g.limb(sx, sy, hx, hy, 4, L.metal).rect(hx - 1, hy - 1, 3, 3, 'e');
};

// ---------------------------------------------------------------- area 1

const slime: Painter = (g, p) => {
  const sq = p.a === 'walk' ? sin(p.ph) * 2.5 : p.a === 'attack' ? [2, 3, -3, -2, 1, 0][p.f] : p.a === 'hit' ? 2 : [0, 0.5, 1, 0.5][p.f];
  const hop = p.a === 'walk' ? Math.max(0, -sin(p.ph)) * 4 : p.a === 'attack' ? [0, 0, 5, 3, 0, 0][p.f] : 0;
  const x = 24 + p.lx * 1.5, ry = 9 - sq, rx = 12 + sq * 0.8, cy = 45 - ry - hop;
  g.blob(x, cy, rx, ry, 'GhH').rect(x - rx + 2, 44 - hop, rx * 2 - 3, 2, 'G');
  g.blob(x - 5, cy - ry * 0.5, 2, 1.5, 'HYY').blob(x - 3, cy + 3, 2, 2, 'GGh').px(x + 7, cy + 5, 'H').px(x + 5, cy + 6, 'H');
  g.rect(x + 1, cy - 2, 3, 4, '7').rect(x + 7, cy - 2, 3, 4, '7').rect(x + 2, cy - 1, 2, 3, '0').rect(x + 8, cy - 1, 2, 3, '0');
  if (p.strike) g.rect(x + 3, cy + 3, 6, 3, '0').rect(x + 4, cy + 3, 1, 1, '7').rect(x + 7, cy + 3, 1, 1, '7'); else g.rect(x + 4, cy + 4, 3, 1, 'g');
};
const bat: Painter = (g, p) => {
  const flap = p.a === 'attack' ? [-1, -1, 0, 1, 0.6, 0][p.f] : p.a === 'death' ? 0.8 : sin(p.ph), x = 24 + p.lx * 2, y = 25 + flap * 1.5 + (p.strike ? 6 : 0);
  for (const s of [-1, 1]) {
    const tipY = y - flap * 11, r = s < 0 ? 'p' : 'P';
    g.tri(x, y - 2, x + s * 9, y - 4 - flap * 5, x + s * 5, y + 5, r).tri(x + s * 8, y - 4 - flap * 5, x + s * 18, tipY, x + s * 5, y + 5, r).tri(x + s * 11, y - 3 - flap * 6, x + s * 18, tipY, x + s * 13, y + 6 - flap * 5, r);
    g.line(x, y - 1, x + s * 9, y - 5 - flap * 5, 'q').line(x + s * 9, y - 5 - flap * 5, x + s * 18, tipY, 'q');
  }
  g.blob(x, y, 6, 6, '123').tri(x - 5, y - 3, x - 1, y - 5, x - 5, y - 10, '2').tri(x + 1, y - 5, x + 5, y - 3, x + 5, y - 10, '3');
  g.rect(x, y - 2, 2, 2, 'Y').rect(x + 4, y - 2, 2, 2, 'Y').rect(x + 1, y + 2, 4, 1, '0').px(x + 1, y + 3, '7').px(x + 4, y + 3, '7').line(x - 2, y + 6, x - 2, y + 8, '3').line(x + 2, y + 6, x + 2, y + 8, '3');
};
function skull(g: Grid, x: number, y: number, r = '567', eye = 's', jaw = 0): void {
  g.box(x - 6, y, 13, 9, r, 3).rect(x - 3, y + 8, 9, 3 + jaw, r[1]).rect(x - 3, y + 9, 9, 1, r[0]);
  g.rect(x, y + 4, 3, 3, '0').rect(x + 4, y + 4, 2, 3, '0').px(x + 1, y + 5, eye).px(x + 5, y + 5, eye).px(x + 3, y + 7, '0');
  for (let i = 0; i < 4; i++) g.px(x - 2 + i * 2, y + 10 + jaw, '0');
}
function ribs(g: Grid, x: number, y: number, n = 3): void {
  g.rect(x - 1, y, 2, n * 3 + 3, '5');
  for (let i = 0; i < n; i++) g.rect(x - 5 + i * 0.7, y + i * 3, 10 - i, 2, i % 2 ? '6' : '7').px(x + 4 - i, y + i * 3 + 1, '4');
  g.rect(x - 3, y + n * 3 + 2, 7, 2, '5');
}
const skeleton: Painter = (g, p) => {
  const x = 22 + p.lx, y = p.bob;
  legs(g, x, 37 + y, 45, p.leg, '56', '45', 3, 2);
  g.limb(x - 4, 27 + y, x - 8, 34 + y, 2, '45'); ribs(g, x, 26 + y); skull(g, x, 14 + y, '567', 's', p.strike ? 1 : 0);
  const sx = x + 3, sy = 28 + y, hx = sx + cos(p.arm * 0.6 + 0.4) * 6, hy = sy + sin(p.arm * 0.6 + 0.4) * 5, c = cos(p.arm), s = sin(p.arm);
  swoosh(g, sx + 1, sy, 20, p.strike, 'd', 'e');
  g.line(hx, hy, hx + c * 14, hy + s * 14, 'c', 3).line(hx, hy, hx + c * 14, hy + s * 14, 'd').line(hx + s * 3 + c * 2, hy - c * 3 + s * 2, hx - s * 3 + c * 2, hy + c * 3 + s * 2, 'b', 2);
  g.limb(sx, sy, hx, hy, 2, '56');
};
const archer: Painter = (g, p) => {
  const x = 21 + p.lx * 0.4, y = p.bob, draw = p.a === 'attack' ? [2, 4, 6, 0, 0, 1][p.f] : 0;
  legs(g, x, 37 + y, 45, p.leg, '56', '45', 3, 2);
  g.box(x - 9, 25 + y, 4, 12, 'bcd', 1).line(x - 9, 24 + y, x - 11, 20 + y, '7').line(x - 7, 24 + y, x - 7, 20 + y, 's');
  ribs(g, x, 26 + y); skull(g, x, 14 + y, '567', 'v');
  g.box(x - 7, 11 + y, 14, 7, 'gGh', 3).rect(x - 7, 17 + y, 4, 7, 'G').tri(x - 7, 13 + y, x - 11, 18 + y, x - 6, 19 + y, 'g');
  const bx = x + 12, by = 29 + y;
  for (let a = -1.25; a <= 1.25; a += 0.05) g.rect(bx - 5 + cos(a) * 7, by + sin(a) * 11, 2, 1, a < 0 ? 'd' : 'c');
  g.line(bx - 3, by - 10, bx - 3 - draw, by, '6').line(bx - 3 - draw, by, bx - 3, by + 10, '6');
  if (draw > 1 || p.a === 'idle') g.line(bx - 3 - draw, by, bx + 8 - draw, by, 'e').rect(bx + 8 - draw, by - 1, 2, 3, '7');
  g.limb(x + 3, 28 + y, bx, by, 2, '56').limb(x - 2, 28 + y, bx - 4 - draw, by, 2, '45');
};
const boneking: Painter = (g, p) => {
  const x = 34 + p.lx * 1.2, y = p.bob;
  g.tri(x - 14, 38 + y, x - 22 - sin(p.ph) * 2, 74, x + 8, 74, 'r').tri(x - 12, 38 + y, x - 15 - sin(p.ph) * 2, 74, x + 6, 74, 'R');
  legs(g, x, 60 + y, 76, p.leg, '567', '34', 6, 5);
  g.rect(x - 2, 38 + y, 4, 24, '5');
  for (let i = 0; i < 5; i++) g.box(x - 11 + i, 40 + y + i * 4, 22 - i * 2, 3, '567', 1);
  g.box(x - 8, 60 + y, 17, 5, 'oyY', 1).rect(x, 61 + y, 2, 3, 'R');
  g.blob(x - 13, 40 + y, 6, 5, 'oyY').blob(x + 13, 40 + y, 6, 5, 'oyY').tri(x - 18, 38 + y, x - 14, 36 + y, x - 19, 29 + y, 'Y').tri(x + 14, 36 + y, x + 18, 38 + y, x + 19, 29 + y, 'Y');
  // Big skull.
  g.box(x - 11, 14 + y, 24, 17, '567', 5).rect(x - 6, 30 + y, 17, 6 + p.strike * 2, '6').rect(x - 6, 31 + y, 17, 1, '4');
  for (let i = 0; i < 6; i++) g.rect(x - 4 + i * 3, 32 + y, 1, 4, '0');
  const gl = p.a === 'hit' ? '7' : 's';
  g.blob(x + 1, 23 + y, 3, 3.5, '000').blob(x + 9, 23 + y, 2.6, 3.5, '000').rect(x + 1, 23 + y, 2, 2, gl).rect(x + 9, 23 + y, 2, 2, gl).tri(x + 5, 27 + y, x + 4, 30 + y, x + 7, 30 + y, '0');
  g.box(x - 11, 10 + y, 24, 6, 'oyY', 1);
  for (const i of [-10, -3, 4, 11]) g.tri(x + i - 2, 11 + y, x + i + 3, 11 + y, x + i, 2 + y, 'y').px(x + i, 3 + y, 'Y');
  g.rect(x - 1, 12 + y, 3, 3, 'R').rect(x + 7, 12 + y, 2, 3, 'v');
  const sx = x + 13, sy = 42 + y, hx = sx + cos(p.arm * 0.6 + 0.4) * 11, hy = sy + sin(p.arm * 0.6 + 0.4) * 10, c = cos(p.arm), s = sin(p.arm);
  swoosh(g, sx - 4, sy, 28, p.strike, 'R', 's');
  g.line(hx - c * 5, hy - s * 5, hx + c * 15, hy + s * 15, 'b', 3);
  g.blob(hx + c * 14, hy + s * 14, 7, 7, '234'); for (let a = 0; a < 6.2; a += 0.785) g.rect(hx + c * 14 + cos(a) * 8, hy + s * 14 + sin(a) * 8, 2, 2, '6');
  g.limb(sx, sy, hx, hy, 4, '56').rect(hx - 2, hy - 2, 5, 5, '7');
};

// ---------------------------------------------------------------- area 2

const shroom: Painter = (g, p) => {
  const x = 23 + p.lx, y = p.bob, sq = p.a === 'attack' ? [2, 3, -2, -2, 0, 0][p.f] : 0;
  legs(g, x, 41, 45, p.leg, 'de', 'cd', 4, 3);
  g.box(x - 6, 27 + y + sq, 13, 15 - sq, 'def', 2);
  g.rect(x + 1, 32 + y + sq, 2, 3, '0').rect(x + 5, 32 + y + sq, 2, 3, '0'); if (p.strike) g.rect(x + 2, 37 + y, 4, 3, 'r'); else g.rect(x + 2, 37 + y, 4, 1, 'b');
  g.blob(x, 23 + y + sq, 15, 9, 'rRs').rect(x - 14, 26 + y + sq, 29, 8, '').rect(x - 14, 26 + y + sq, 29, 2, 'r');
  g.box(x - 6, 28 + y + sq, 13, 3, 'cde', 1).rect(x + 1, 32 + y + sq, 2, 3, '0').rect(x + 5, 32 + y + sq, 2, 3, '0').box(x - 6, 31 + y + sq, 7, 9, 'def', 0).rect(x + 1, 31 + y + sq, 6, 1, 'e').rect(x + 3, 32 + y + sq, 2, 5, 'e').rect(x + 1, 35 + y + sq, 6, 2, 'e');
  g.blob(x - 7, 20 + y + sq, 2.4, 1.8, '677').blob(x + 1, 17 + y + sq, 2.6, 1.6, '677').blob(x + 8, 21 + y + sq, 2.4, 1.8, '677');
  if (p.strike) for (let i = 0; i < 9; i++) g.rect(x + 9 + hash(i, 1) * 13, 20 + hash(i, 2) * 20, 2, 2, i % 2 ? 'H' : 'h');
};
const spider: Painter = (g, p) => {
  const x = 22 + p.lx * 1.4, y = 35 + p.bob - (p.strike ? 3 : 0);
  for (let i = 0; i < 4; i++) {
    const k = p.a === 'walk' ? sin(p.ph + i * 1.6) * 3 : p.a === 'death' ? 0 : sin(p.ph + i) * 0.6, lift = p.a === 'attack' && i > 1 && p.f > 0 && p.f < 4 ? 8 : 0;
    const ex = x - 11 + i * 9 + k + (i > 1 ? 4 : 0), kx = x - 7 + i * 6 + (i > 1 ? 3 : -2);
    g.line(x + 1, y, kx, y - 8 - (i % 2), '2', 2).line(kx, y - 8 - (i % 2), ex, 45 - lift, i % 2 ? '3' : '2', 2);
  }
  g.blob(x - 6, y - 2, 9, 7, '123').blob(x + 6, y, 5, 5, '234').tri(x - 9, y - 5, x - 3, y - 5, x - 6, y - 1, 's').tri(x - 9, y + 2, x - 3, y + 2, x - 6, y - 1, 's');
  g.rect(x + 6, y - 2, 2, 2, 's').rect(x + 9, y - 2, 2, 2, 's').px(x + 5, y - 4, 'o').px(x + 9, y - 4, 'o').line(x + 7, y + 4, x + 6, y + 7, '7').line(x + 10, y + 4, x + 11, y + 7, '7');
};
const goblin: Painter = (g, p) => {
  const x = 21 + p.lx * 1.4, y = p.bob + 3;
  g.blob(x - 8, 30 + y, 8, 8, 'bcd').rect(x - 10, 21 + y, 5, 3, 'c').rect(x - 10, 29 + y, 4, 4, 'y').rect(x - 9, 30 + y, 2, 2, 'o');
  legs(g, x, 37 + y, 45, p.leg, 'Gh', 'ab', 3, 3);
  g.box(x - 5, 27 + y, 11, 11, 'bcd', 2).rect(x - 5, 34 + y, 11, 1, 'a');
  g.box(x - 6, 14 + y, 14, 12, 'GhH', 3).tri(x - 5, 17 + y, x - 5, 22 + y, x - 15, 15 + y, 'h').tri(x + 7, 18 + y, x + 7, 21 + y, x + 13, 21 + y, 'H');
  g.rect(x, 18 + y, 3, 3, 'Y').rect(x + 5, 18 + y, 2, 3, 'Y').px(x + 2, 19 + y, '0').px(x + 6, 19 + y, '0').rect(x, 23 + y, 7, 1, '0').px(x + 1, 24 + y, '7').px(x + 5, 24 + y, '7');
  g.box(x - 7, 12 + y, 14, 4, 'rRs', 1);
  const sx = x + 2, sy = 30 + y, hx = sx + cos(p.arm * 0.5 + 0.4) * 7, hy = sy + sin(p.arm * 0.5 + 0.4) * 5, c = cos(p.arm), s = sin(p.arm);
  swoosh(g, sx + 1, sy, 17, p.strike, '5', '7');
  g.line(hx, hy, hx + c * 9, hy + s * 9, '5', 3).line(hx, hy, hx + c * 10, hy + s * 10, '7').limb(sx, sy, hx, hy, 3, 'Gh');
};
const brood: Painter = (g, p) => {
  const x = 34 + p.lx * 1.6, y = 54 + p.bob - (p.strike ? 4 : 0);
  for (let i = 0; i < 4; i++) {
    const k = p.a === 'walk' ? sin(p.ph + i * 1.6) * 4 : sin(p.ph + i) * 1, lift = p.a === 'attack' && i > 1 && p.f > 0 && p.f < 4 ? 16 : 0;
    const ex = x - 26 + i * 18 + k + (i > 1 ? 6 : 0), kx = x - 20 + i * 14;
    g.line(x + 4, y, kx, y - 22 - (i % 2) * 4, 'p', 4).line(x + 4, y - 1, kx, y - 23 - (i % 2) * 4, 'P', 2).line(kx, y - 22 - (i % 2) * 4, ex, 76 - lift, i % 2 ? 'P' : 'p', 3).rect(kx - 1, y - 24 - (i % 2) * 4, 4, 4, 'q');
  }
  g.blob(x - 10, y - 6, 20, 16, '12p').blob(x - 16, y - 12, 4, 3, 'hHY').blob(x - 5, y - 16, 4, 3, 'hHY').blob(x - 18, y - 1, 3, 3, 'GhH').blob(x - 6, y - 4, 5, 4, 'hHY').blob(x + 3, y - 9, 3, 2, 'GhH');
  g.blob(x + 14, y + 2, 11, 10, '2pP');
  for (const [i, j, r] of [[14, -3, 2], [20, -2, 2], [11, 1, 1], [17, 2, 1], [23, 2, 1], [17, -6, 1]] as const) g.disc(x + i, y + j, r, 's').px(x + i, y + j - r + 1, 'Y');
  const o = p.strike ? 3 : 0;
  g.tri(x + 12, y + 9, x + 16, y + 9, x + 12 - o, y + 18, '7').tri(x + 20, y + 9, x + 24, y + 9, x + 23 + o, y + 18, '7').px(x + 12 - o, y + 18, 'H').px(x + 23 + o, y + 18, 'H');
  g.tri(x + 7, y - 7, x + 11, y - 8, x + 6, y - 16, 'y').tri(x + 12, y - 9, x + 17, y - 9, x + 14, y - 19, 'Y').tri(x + 18, y - 8, x + 22, y - 6, x + 23, y - 16, 'y');
};

// ---------------------------------------------------------------- area 3

const imp: Painter = (g, p) => {
  const x = 23 + p.lx * 0.5, y = p.bob + sin(p.ph) * 1.5 - 3, fl = sin(p.ph * (p.a === 'idle' ? 2 : 1));
  g.tri(x - 3, 28 + y, x - 15, 18 + y - fl * 4, x - 13, 32 + y, 'r').tri(x - 3, 28 + y, x - 12, 14 + y - fl * 4, x - 15, 20 + y - fl * 4, 'R');
  g.line(x - 4, 37 + y, x - 11, 40 + y, 'R', 2).line(x - 11, 40 + y, x - 13, 35 + y, 'R', 2).tri(x - 16, 35 + y, x - 11, 35 + y, x - 13, 30 + y, 'o');
  g.limb(x - 2, 38 + y, x - 3, 43 + y, 3, 'rR').limb(x + 3, 38 + y, x + 5, 43 + y, 3, 'Rs');
  g.blob(x, 34 + y, 6, 7, 'rRs').blob(x + 2, 36 + y, 3, 4, 'oye').box(x - 6, 17 + y, 14, 12, 'rRs', 3);
  g.tri(x - 6, 19 + y, x - 2, 17 + y, x - 8, 9 + y, '6').tri(x + 4, 17 + y, x + 8, 19 + y, x + 10, 9 + y, '7');
  g.rect(x + 1, 21 + y, 2, 3, 'Y').rect(x + 5, 21 + y, 2, 3, 'Y').rect(x, 26 + y, 7, 2, '0').px(x + 1, 26 + y, '7').px(x + 5, 26 + y, '7');
  const up = p.a === 'attack' ? [0, -7, -8, 1, 1, 0][p.f] : 0;
  g.limb(x + 3, 32 + y, x + 10, 32 + y + up, 3, 'Rs').limb(x - 3, 32 + y, x - 6, 36 + y, 3, 'rR');
  if (p.a === 'attack' && p.f < 3) g.blob(x + 12, 28 + y + up, 2 + p.f * 1.3, 2 + p.f * 1.3, 'oyY');
};
const cknight: Painter = (g, p) => {
  const x = 21 + p.lx, y = p.bob;
  g.tri(x - 6, 25 + y, x - 13 - sin(p.ph) * 1.5, 43, x + 2, 43, 'p');
  legs(g, x, 36 + y, 45, p.leg, '234', '12', 4, 4);
  g.box(x - 8, 24 + y, 16, 14, '234', 3).rect(x - 3, 28 + y, 6, 5, 'p').rect(x - 1, 29 + y, 2, 3, 'q').rect(x - 8, 35 + y, 16, 2, 'y');
  g.box(x - 7, 11 + y, 15, 14, '345', 4).rect(x, 17 + y, 8, 3, '0').rect(x + 2, 18 + y, 2, 1, 'q').rect(x + 6, 18 + y, 1, 1, 'q').rect(x + 3, 20 + y, 1, 4, '2');
  g.tri(x - 6, 14 + y, x - 2, 12 + y, x - 9, 4 + y, 'y').tri(x + 3, 12 + y, x + 7, 14 + y, x + 9, 4 + y, 'Y');
  g.blob(x - 8, 27 + y, 4, 4, '345');
  const sx = x + 5, sy = 28 + y, hx = sx + cos(p.arm * 0.6 + 0.4) * 6, hy = sy + sin(p.arm * 0.6 + 0.4) * 6, c = cos(p.arm), s = sin(p.arm);
  swoosh(g, sx - 2, sy, 21, p.strike, 'P', 'q');
  g.line(hx - c * 3, hy - s * 3, hx + c * 17, hy + s * 17, '1', 4).line(hx, hy, hx + c * 16, hy + s * 16, 'P', 2).line(hx, hy, hx + c * 16, hy + s * 16, 'q').line(hx + s * 4, hy - c * 4, hx - s * 4, hy + c * 4, 'y', 2);
  g.limb(sx, sy, hx, hy, 4, '34').blob(sx, sy - 1, 4, 4, '345');
};
const mimic: Painter = (g, p) => {
  const open = p.a === 'attack' ? [2, 9, 13, 3, 1, 4][p.f] : p.a === 'walk' ? 3 + Math.abs(sin(p.ph)) * 3 : p.a === 'death' ? 1 : 3 + p.bob, hop = p.a === 'walk' ? Math.abs(sin(p.ph)) * 3 : 0;
  const x = 23 + p.lx * 1.6, b = 44 - hop;
  g.rect(x - 11, b - 13 - open, 23, open + 4, 'r').rect(x - 9, b - 11 - open / 2, 19, 3, '0');
  if (open > 2) { g.box(x + 1, b - 12, 13 + p.strike * 5, 4, 'RqQ', 1); g.disc(x - 5, b - 13 - open / 3, 2, 'Y').disc(x + 3, b - 13 - open / 3, 2, 'Y').px(x - 4, b - 13 - open / 3, '0').px(x + 4, b - 13 - open / 3, '0'); }
  g.box(x - 13, b - 11, 27, 13, 'bcd', 1).rect(x - 13, b - 11, 27, 2, 'y').rect(x - 10, b - 9, 3, 11, 'o').rect(x + 8, b - 9, 3, 11, 'o').rect(x - 2, b - 8, 5, 5, 'y').rect(x, b - 6, 1, 2, '0');
  const t = b - 13 - open;
  g.box(x - 13, t - 9, 27, 10, 'bcd', 4).rect(x - 13, t, 27, 2, 'y').rect(x - 10, t - 8, 3, 9, 'o').rect(x + 8, t - 8, 3, 9, 'o');
  for (let i = 0; i < 6; i++) { g.tri(x - 11 + i * 4, t + 2, x - 8 + i * 4, t + 2, x - 10 + i * 4, t + 5, '7'); g.tri(x - 11 + i * 4, b - 12, x - 8 + i * 4, b - 12, x - 9 + i * 4, b - 15, '7'); }
};
const cultist: Painter = (g, p) => {
  const x = 22 + p.lx * 0.4, y = p.bob, up = p.a === 'attack' ? [-2, -6, -9, -3, -1, 0][p.f] : 0;
  g.tri(x - 11 + p.leg, 46, x + 11 + p.leg, 46, x, 18 + y, 'u').tri(x - 8 + p.leg, 46, x + 5 + p.leg, 46, x - 1, 20 + y, 'U').rect(x - 10, 44, 20, 2, 'y');
  g.box(x - 7, 13 + y, 15, 14, 'uUv', 4).tri(x - 6, 16 + y, x + 3, 13 + y, x - 7, 6 + y, 'U').box(x - 1, 17 + y, 9, 9, '000', 2);
  g.rect(x + 1, 20 + y, 2, 2, 'Y').rect(x + 5, 20 + y, 2, 2, 'Y').rect(x - 1, 32 + y, 2, 9, 'y');
  g.limb(x - 3, 30 + y, x + 10, 32 + y + up, 4, 'Uv').limb(x + 2, 31 + y, x + 13, 34 + y + up, 4, 'Uv');
  for (let i = 0; i < 3; i++) { const a = -1.1 + i * 0.5; g.line(x + 13, 32 + y + up, x + 13 + cos(a) * 9, 32 + y + up + sin(a) * 9, i === 1 ? '7' : '6', 4); g.rect(x + 13 + cos(a) * 6, 32 + y + up + sin(a) * 6, 2, 2, i === 1 ? 'R' : '0'); }
  if (p.strike) g.box(x + 21, 24, 6, 8, '677', 1).rect(x + 23, 27, 2, 2, 'R');
};
const bandit: Painter = (g, p) => {
  const x = 38 + p.lx * 1.4, y = p.bob, lever = p.a === 'attack' ? [0, 6, 14, 20, 12, 4][p.f] : 0;
  legs(g, x, 66 + y, 77, p.leg, '345', 'oy', 11, 6);
  // Lever arm.
  g.box(x + 21, 42 + y, 5, 9, '345', 1).line(x + 24, 44 + y, x + 29, 24 + y + lever, '5', 3).line(x + 24, 44 + y, x + 29, 24 + y + lever, '7').blob(x + 29, 22 + y + lever, 4, 4, 'rRs');
  // Cabinet.
  g.box(x - 22, 22 + y, 44, 47, 'rRs', 4).box(x - 19, 25 + y, 38, 41, 'aba', 2);
  g.blob(x, 18 + y, 19, 13, 'oyY').blob(x, 19 + y, 16, 10, 'rRs').rect(x - 22, 22 + y, 44, 4, 'y').rect(x - 22, 25 + y, 44, 1, 'o');
  // Angry brow and eyes in the crown.
  g.rect(x - 9, 13 + y, 7, 6, '7').rect(x + 4, 13 + y, 7, 6, '7').rect(x - 5, 15 + y, 3, 4, '0').rect(x + 8, 15 + y, 3, 4, '0').line(x - 10, 11 + y, x - 2, 14 + y, '0', 2).line(x + 11, 11 + y, x + 3, 14 + y, '0', 2);
  // Reels.
  for (let i = 0; i < 3; i++) {
    const rx = x - 17 + i * 12; g.box(rx, 29 + y, 11, 17, '677', 1);
    const m = p.a === 'attack' ? (p.f + i) % 3 : i;
    if (m === 0) g.blob(rx + 5, 37 + y, 3, 3, 'rRs').line(rx + 5, 34 + y, rx + 7, 31 + y, 'G'); else if (m === 1) g.rect(rx + 2, 33 + y, 7, 2, 'R').line(rx + 8, 34 + y, rx + 4, 42 + y, 'R', 2); else g.blob(rx + 5, 37 + y, 4, 4, '345').rect(rx + 3, 36 + y, 2, 2, '0').rect(rx + 6, 36 + y, 2, 2, '0');
  }
  g.rect(x - 19, 37 + y, 38, 1, 's');
  // Mouth tray full of coins.
  const o = 6 + p.strike * 4;
  g.box(x - 16, 49 + y, 32, o + 4, '000', 2); for (let i = 0; i < 7; i++) g.tri(x - 14 + i * 4, 49 + y, x - 11 + i * 4, 49 + y, x - 13 + i * 4, 53 + y, '7');
  for (let i = 0; i < 6; i++) g.blob(x - 12 + i * 5, 51 + y + o - (i % 2), 2.5, 1.5, 'oyY');
  g.rect(x - 22, 64 + y, 44, 3, 'y').rect(x - 22, 66 + y, 44, 1, 'o');
  for (let i = 0; i < 6; i++) g.rect(x - 20 + i * 8, 28 + y + 0, 1, 1, (p.f + i) % 2 ? 'Y' : 'o');
};

export const CHARACTERS: Record<string, CharDef> = {
  ...Object.fromEntries(Object.entries(LOOKS).map(([k, l]) => [k, { size: FRAME, paint: hero(l), death: 'fall' as const }])),
  slime: { size: FRAME, paint: slime, death: 'squash' }, bat: { size: FRAME, paint: bat, death: 'drop' },
  skeleton: { size: FRAME, paint: skeleton, death: 'fall' }, archer: { size: FRAME, paint: archer, death: 'fall' },
  boneking: { size: BOSS_FRAME, paint: boneking, death: 'burst' },
  shroom: { size: FRAME, paint: shroom, death: 'squash' }, spider: { size: FRAME, paint: spider, death: 'squash' }, goblin: { size: FRAME, paint: goblin, death: 'fall' },
  brood: { size: BOSS_FRAME, paint: brood, death: 'burst' },
  imp: { size: FRAME, paint: imp, death: 'drop' }, knight: { size: FRAME, paint: cknight, death: 'fall' }, mimic: { size: FRAME, paint: mimic, death: 'squash' }, cultist: { size: FRAME, paint: cultist, death: 'squash' },
  bandit: { size: BOSS_FRAME, paint: bandit, death: 'burst' },
};

/** Remove a growing share of pixels in 2x2 clumps. */
const dissolve = (g: Grid, k: number) => g.map((x, y) => (hash(x >> 1, y >> 1, 7) < k ? '' : g.get(x, y)));

export function frame(id: string, anim: Anim, f: number): Grid {
  const def = CHARACTERS[id], n = def.size, floor = n === FRAME ? 46 : 78;
  let g = new Grid(n, n);
  def.paint(g, pose(anim, f));
  if (anim === 'death') {
    const t = f / (ANIMS.death - 1), c = n / 2;
    if (def.death === 'fall') g = g.transform(c - 2, floor, -Math.min(1, t * 1.5) * 1.45, 1, 1, 4 * t, 0);
    else if (def.death === 'squash') g = g.transform(c, floor, 0, 1 + t * 0.3, Math.max(0.15, 1 - t * 0.85));
    else if (def.death === 'drop') g = g.transform(c, 28, t * 2.4, 1, 1, 0, t * t * 14);
    else g = g.transform(c, floor, (f % 2 ? 1 : -1) * 0.07, 1, 1 - t * 0.12, f % 2 ? 2 : -2, 0);
    g = dissolve(g, Math.max(0, t - 0.45) * (def.death === 'burst' ? 1.5 : 1.25));
  }
  g.outline();
  if (anim === 'hit' && f === 0) g.map((x, y) => g.get(x, y)), g.recolor(Object.fromEntries([...'123456abcdefrRsoygGhHuUvVpPqQYy'].map((k) => [k, '7'])));
  return g;
}
export const FRAME_ORDER = (Object.keys(ANIMS) as Anim[]).flatMap((a) => Array.from({ length: ANIMS[a] }, (_, f) => [a, f] as const));

/** All frames of one character in a single row. */
export function sheet(id: string): Grid {
  const n = CHARACTERS[id].size, g = new Grid(n * FRAME_ORDER.length, n);
  FRAME_ORDER.forEach(([a, f], i) => g.stamp(frame(id, a, f), i * n, 0));
  return g;
}

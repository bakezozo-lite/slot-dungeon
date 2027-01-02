import Phaser from 'phaser';
import { BACKDROPS, type Backdrop } from '../art/backdrops';
import { ANIMS, CHARACTERS, FRAME_ORDER, sheet, type Anim } from '../art/characters';
import { ENC_ANIMS, ENC_ORDER, ENCOUNTERS, encSheet, type EncAnim } from '../art/encounters';
import { buildFont } from '../art/font';
import { Grid } from '../art/grid';
import { ICONS, SYMBOL_ART } from '../art/icons';

function canvasOf(g: Grid): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = g.w; c.height = g.h;
  c.getContext('2d')!.putImageData(new ImageData(g.rgba(), g.w, g.h), 0, 0);
  return c;
}
export function addGrid(s: Phaser.Scene, key: string, g: Grid): Phaser.Textures.CanvasTexture | null {
  return s.textures.exists(key) ? null : s.textures.addCanvas(key, canvasOf(g));
}
export const backdropInfo: Record<string, Backdrop> = {};

/** One entry per step so the boot scene can show progress. */
export function buildSteps(s: Phaser.Scene): (() => void)[] {
  return [
    () => {
      for (const [k, o] of [['f', false], ['fo', true]] as const) {
        const { grid, xml } = buildFont(o); addGrid(s, `font_${k}`, grid);
        const data = Phaser.GameObjects.BitmapText.ParseXMLBitmapFont(new DOMParser().parseFromString(xml, 'text/xml'), s.textures.getFrame(`font_${k}`));
        s.cache.bitmapFont.add(k, { data, texture: `font_${k}`, frame: null });
      }
      addGrid(s, 'px', new Grid(1, 1).rect(0, 0, 1, 1, '7'));
      const sh = new Grid(28, 6); sh.blob(14, 3, 12, 2, '000'); addGrid(s, 'shadow', sh);
      const spark = new Grid(7, 7); spark.line(3, 0, 3, 6, '7').line(0, 3, 6, 3, '7'); addGrid(s, 'spark', spark);
      const ring = new Grid(48, 48); for (let a = 0; a < 6.3; a += 0.02) ring.rect(23 + Math.cos(a) * 21, 23 + Math.sin(a) * 21, 2, 2, '7'); addGrid(s, 'ring', ring);
      const ray = new Grid(200, 200); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; ray.tri(100, 100, 100 + Math.cos(a) * 99, 100 + Math.sin(a) * 99, 100 + Math.cos(a + 0.3) * 99, 100 + Math.sin(a + 0.3) * 99, '7'); } addGrid(s, 'rays', ray);
      const orb = new Grid(9, 9); orb.disc(4, 4, 4, '7'); addGrid(s, 'orb', orb);
      const arrow = new Grid(14, 5); arrow.rect(2, 2, 10, 1, 'e').tri(9, 0, 9, 4, 13, 2, '7').rect(0, 1, 3, 3, 's'); addGrid(s, 'arrow', arrow);
      const card = new Grid(8, 10); card.box(0, 0, 8, 10, '677', 1).rect(3, 4, 2, 2, 'R'); addGrid(s, 'card', card);
      const coin = new Grid(6, 6); coin.blob(3, 3, 2.4, 2.4, 'oyY'); addGrid(s, 'coin', coin);
    },
    () => { for (const [k, g] of Object.entries(ICONS)) addGrid(s, `i_${k}`, g); for (const [k, g] of Object.entries(SYMBOL_ART)) { addGrid(s, `s_${k}`, g); addGrid(s, `g_${k}`, gilded(g)); } },
    ...Object.keys(BACKDROPS).map((k) => () => { const b = BACKDROPS[k](); backdropInfo[k] = b; addGrid(s, `b_${k}_far`, b.far); addGrid(s, `b_${k}_mid`, b.mid); addGrid(s, `b_${k}_ground`, b.ground); }),
    ...Object.keys(CHARACTERS).map((id) => () => {
      const n = CHARACTERS[id].size, t = addGrid(s, `c_${id}`, sheet(id));
      if (!t) return;
      FRAME_ORDER.forEach((_, i) => t.add(i, 0, i * n, 0, n, n));
      const fps: Record<Anim, number> = { idle: 5, walk: 11, attack: 20, hit: 9, death: 10 };
      let from = 0;
      for (const a of Object.keys(ANIMS) as Anim[]) {
        const f0 = from; from += ANIMS[a];
        s.anims.create({ key: `${id}_${a}`, frames: Array.from({ length: ANIMS[a] }, (_, i) => ({ key: `c_${id}`, frame: f0 + i })), frameRate: fps[a], repeat: a === 'idle' || a === 'walk' ? -1 : 0 });
      }
    }),
    ...Object.keys(ENCOUNTERS).map((id) => () => {
      const n = ENCOUNTERS[id].size, t = addGrid(s, `e_${id}`, encSheet(id)); if (!t) return;
      ENC_ORDER.forEach((_, i) => t.add(i, 0, i * n, 0, n, n)); if (id === 'shop') t.add('awning', 0, 32, 16, 46, 20);
      let from = 0;
      for (const a of Object.keys(ENC_ANIMS) as EncAnim[]) { const f0 = from; from += ENC_ANIMS[a]; s.anims.create({ key: `e_${id}_${a}`, frames: Array.from({ length: ENC_ANIMS[a] }, (_, i) => ({ key: `e_${id}`, frame: f0 + i })), frameRate: a === 'greet' ? 9 : 5, repeat: a === 'greet' ? 1 : -1 }); }
    }),
  ];
}
/** Gold plate behind a symbol, so gilded entries read at a glance. */
function gilded(g: Grid): Grid {
  const o = new Grid(24, 24); o.box(0, 0, 24, 24, 'oyY', 3).box(2, 2, 20, 20, 'cdd', 2).stamp(g, 0, 0);
  for (const [x, y] of [[3, 3], [20, 4], [4, 20]]) o.px(x, y, '7');
  return o;
}

export type PanelStyle = 'stone' | 'gold' | 'dark' | 'card' | 'cardGold' | 'machine' | 'reel' | 'green' | 'red' | 'blue' | 'grey' | 'yellow' | 'purple';
const BTN: Partial<Record<PanelStyle, string>> = { green: 'gGhH', red: 'aRsQ', blue: 'uUvV', grey: '1234', yellow: 'boyY', purple: '1pPq' };
/** Panels are drawn at their exact size, then cached. Nothing is stretched. */
export function panelTex(s: Phaser.Scene, w: number, h: number, style: PanelStyle, down = false): string {
  w = Math.round(w); h = Math.round(h);
  const key = `p_${style}_${w}x${h}${down ? 'd' : ''}`;
  if (s.textures.exists(key)) return key;
  const g = new Grid(w, h), b = BTN[style];
  if (b) {
    const off = down ? 2 : 0;
    g.box(0, off, w, h - off, '000', 2);
    if (!down) g.box(1, 3, w - 2, h - 4, b[0] + b[0] + b[0], 1);
    g.box(1, 1 + off, w - 2, h - 4, b[1] + b[1] + b[1], 1).rect(2, 1 + off, w - 4, 1, b[3]).rect(1, 2 + off, 1, h - 7, b[2]).rect(2, 2 + off, w - 4, Math.floor((h - 4) / 2), b[2]);
  } else if (style === 'machine') {
    g.box(0, 0, w, h, '000', 5).box(1, 1, w - 2, h - 2, 'rRs', 4).box(4, 4, w - 8, h - 8, 'oyY', 3).box(6, 6, w - 12, h - 12, 'arr', 2).box(7, 7, w - 14, h - 14, 'arr', 2);
    for (let y = 9; y < h - 9; y += 4) g.rect(8, y, w - 16, 1, 'a');
  } else if (style === 'reel') {
    g.box(0, 0, w, h, '000', 1).rect(1, 1, w - 2, h - 2, '6').rect(1, 1, w - 2, 5, '4').rect(1, 6, w - 2, 4, '5').rect(1, h - 6, w - 2, 5, '4').rect(1, h - 10, w - 2, 4, '5').rect(1, 1, 1, h - 2, '5').rect(w - 2, 1, 1, h - 2, '5');
  } else {
    const [bd, bl, fill, fl] = style === 'gold' ? ['o', 'y', '1', '2'] : style === 'cardGold' ? ['y', 'Y', 'b', 'c'] : style === 'card' ? ['4', '6', '2', '3'] : style === 'dark' ? ['2', '2', '0', '0'] : ['3', '4', '1', '2'];
    g.box(0, 0, w, h, '000', 3).box(1, 1, w - 2, h - 2, bd + bd + bl, 2).box(3, 3, w - 6, h - 6, '000', 1).rect(4, 4, w - 8, h - 8, fill).rect(4, 4, w - 8, 1, fl);
    if (style !== 'dark') for (const [x, y] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) g.px(x, y, bl);
  }
  addGrid(s, key, g);
  return key;
}

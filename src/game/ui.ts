import Phaser from 'phaser';
import { sfx, type Sfx } from '../audio/sound';
import { col } from '../art/palette';
import { panelTex, type PanelStyle } from './textures';

export type Box = Phaser.GameObjects.Container;
export interface TextOpts { color?: string; size?: number; align?: 0 | 1 | 2; width?: number; outline?: boolean; ox?: number; oy?: number }
export interface ButtonOpts {
  id: string; x: number; y: number; w: number; h: number; label?: string; sub?: string; icon?: string; style?: PanelStyle;
  key?: string | string[]; enabled?: boolean; onClick: () => void; sound?: Sfx | null; cost?: number; instant?: boolean; color?: string;
}
export interface Button { id: string; box: Box; o: ButtonOpts; layer: number; enabled: boolean; trigger: () => void }

/** Small immediate-style toolkit: panels rebuild themselves instead of patching widgets. */
export class UI {
  buttons: Button[] = [];
  constructor(readonly s: Phaser.Scene) {
    s.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      const k = e.code === 'Space' ? 'SPACE' : e.key.toUpperCase(), top = this.topLayer();
      const b = [...this.live()].reverse().find((x) => x.layer === top && x.enabled && [x.o.key ?? []].flat().includes(k));
      if (b) { e.preventDefault(); b.trigger(); } else if (k === 'SPACE') e.preventDefault();
    });
  }
  /** Input layer: set on a root box, inherited by everything inside it, even if drawn later. */
  layerOf(b: Box | null): number { let l = 0; for (let x: Box | null = b; x; x = x.parentContainer) l = Math.max(l, (x.getData('layer') as number | undefined) ?? 0); return l; }
  live(): Button[] { return (this.buttons = this.buttons.filter((b) => b.box.active)); }
  topLayer(): number { return this.live().reduce((m, b) => Math.max(m, b.layer), 0); }

  box(parent?: Box, x = 0, y = 0): Box { const c = this.s.add.container(x, y); parent?.add(c); return c; }
  text(p: Box, x: number, y: number, str: string, o: TextOpts = {}): Phaser.GameObjects.BitmapText {
    const t = this.s.add.bitmapText(Math.round(x), Math.round(y), o.outline ? 'fo' : 'f', str, 8 * (o.size ?? 1), o.align ?? 0);
    if (o.width) t.setMaxWidth(o.width);
    t.setTint(col(o.color ?? '7'));
    // Whole-pixel origins keep the glyphs sharp.
    if (o.ox || o.oy) { t.x = Math.round(x - t.width * (o.ox ?? 0)); t.y = Math.round(y - t.height * (o.oy ?? 0)); }
    p.add(t);
    return t;
  }
  img(p: Box, x: number, y: number, key: string, ox = 0, oy = 0): Phaser.GameObjects.Image {
    const i = this.s.add.image(Math.round(x), Math.round(y), key); i.setOrigin(ox, oy);
    if (ox === 0.5) i.setDisplayOrigin(Math.floor(i.width / 2), Math.floor(i.height * oy)); p.add(i); return i;
  }
  rect(p: Box, x: number, y: number, w: number, h: number, c: string, alpha = 1): Phaser.GameObjects.Image {
    const i = this.s.add.image(x, y, 'px').setOrigin(0).setDisplaySize(Math.max(0, w), h).setTint(col(c)).setAlpha(alpha); p.add(i); return i;
  }
  panel(p: Box, x: number, y: number, w: number, h: number, style: PanelStyle = 'stone'): Phaser.GameObjects.Image {
    return this.img(p, x, y, panelTex(this.s, w, h, style));
  }
  /** Swallows clicks so nothing underneath reacts. */
  blocker(p: Box, w: number, h: number, alpha = 0.55, onTap?: () => void): Phaser.GameObjects.Image {
    const r = this.rect(p, 0, 0, w, h, '0', Math.max(alpha, 0.001)).setInteractive(); if (onTap) r.on('pointerup', onTap); return r;
  }

  /** Ten-step slider. Tap or drag anywhere on it. */
  slider(p: Box, o: { id: string; x: number; y: number; w: number; h: number; value: number; max: number; color?: string; onChange: (v: number) => void }): (v: number, dim: boolean) => void {
    const box = this.box(p, o.x, o.y), cell = Math.floor((o.w - 6) / o.max), pad = Math.floor((o.w - cell * o.max) / 2); this.panel(box, 0, 0, o.w, o.h, 'dark');
    const bars = Array.from({ length: o.max }, (_, i) => { const h = 4 + Math.round(((o.h - 12) * (i + 1)) / o.max); return this.rect(box, pad + i * cell, o.h - 4 - h, cell - 2, h, '2'); });
    let cur = o.value; const draw = (v: number, dim: boolean) => { cur = v; bars.forEach((b, i) => b.setTint(col(i >= v ? '2' : dim ? '4' : o.color ?? 'V'))); };
    const zone = this.s.add.zone(0, 0, o.w, o.h).setOrigin(0).setInteractive({ useHandCursor: true, draggable: true }); box.add(zone);
    // The outer edge of the track counts as zero and as full, so both ends are easy to hit.
    const at = (q: Phaser.Input.Pointer) => { const v = Phaser.Math.Clamp(Math.ceil((q.worldX - zone.getWorldTransformMatrix().tx - pad) / cell), 0, o.max); if (v !== cur) { cur = v; o.onChange(v); } };
    zone.on('pointerdown', at); zone.on('drag', at);
    this.buttons.push({ id: o.id, box, o: { id: o.id, x: o.x, y: o.y, w: o.w, h: o.h, onClick: () => {} }, layer: this.layerOf(box), enabled: true, trigger: () => {} });
    return draw;
  }

  button(p: Box, o: ButtonOpts): Button {
    const enabled = o.enabled !== false, style = enabled ? o.style ?? 'blue' : 'grey', box = this.box(p, Math.round(o.x), Math.round(o.y));
    const w = Math.round(o.w), h = Math.round(o.h), bg = this.img(box, 0, 0, panelTex(this.s, w, h, style)), face = this.box(box);
    const c = enabled ? o.color ?? (style === 'yellow' ? '0' : '7') : '4';
    const parts: { w: number; add: (x: number) => void }[] = [];
    const gap = o.sub && !o.icon && h >= 36 ? 2 : 0; // Roomier two-line buttons when there is space.
    const stack = o.sub && o.icon ? 8 : 0, mid = Math.floor((h - 3) / 2) + (o.sub ? -4 : 0) - (stack ? 4 : 0) - gap;
    if (o.icon) parts.push({ w: 17, add: (x) => { this.img(face, x, mid - 7, o.icon!).setAlpha(enabled ? 1 : 0.5); } });
    if (o.label) { const t = this.text(face, 0, 0, o.label, { color: c }); parts.push({ w: t.width, add: (x) => t.setPosition(x, mid - 3) }); }
    if (o.cost) { const t = this.text(face, 0, 0, String(o.cost), { color: enabled ? (style === 'yellow' ? '0' : 'Y') : '4' }), i = this.img(face, 0, 0, 'coin'); parts.push({ w: t.width + 11, add: (x) => { i.setPosition(x + 3, mid - 3); t.setPosition(x + 10, mid - 3); } }); }
    const total = parts.reduce((a, q) => a + q.w, 0) + Math.max(0, parts.length - 1) * 2;
    let x = Math.floor((w - total) / 2); for (const q of parts) { q.add(x); x += q.w + 2; }
    if (o.sub) this.text(face, w / 2, mid + 6 + stack + gap * 2, o.sub, { color: enabled ? '6' : '4', ox: 0.5 });
    const press = (d: boolean) => { if (!enabled || !bg.active) return; bg.setTexture(panelTex(this.s, w, h, style, d)); face.y = d ? 2 : 0; };
    const btn: Button = {
      id: o.id, box, o, layer: this.layerOf(box), enabled,
      trigger: () => { if (!btn.enabled) { sfx('deny'); return; } if (o.sound !== null) sfx(o.sound ?? 'click'); o.onClick(); },
    };
    bg.setInteractive({ useHandCursor: true });
    let down = false;
    bg.on('pointerdown', () => { down = true; press(true); if (o.instant) btn.trigger(); });
    bg.on('pointerup', () => { const go = down && !o.instant; down = false; press(false); if (go) btn.trigger(); });
    bg.on('pointerout', () => { down = false; press(false); });
    this.buttons.push(btn);
    return btn;
  }
}

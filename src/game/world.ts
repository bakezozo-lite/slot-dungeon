import Phaser from 'phaser';
import { BALANCE as B } from '../data/balance';
import { AREAS, BANDIT_SPINS } from '../data/enemies';
import { CHARACTERS } from '../art/characters';
import { ENCOUNTERS, type EncAnim } from '../art/encounters';
import { col } from '../art/palette';
import { sfx } from '../audio/sound';
import type { Combat, CombatEvent, Enemy } from '../core/combat';
import type { Run } from '../core/types';
import { backdropInfo } from './textures';
import { UI, type Box } from './ui';

interface P { i: Phaser.GameObjects.Image; vx: number; vy: number; g: number; life: number; max: number; fade: boolean; floor: number }
interface Actor { sp: Phaser.GameObjects.Sprite; sh: Phaser.GameObjects.Image; id: string; busy: number; y: number; kx: number; size: number }
interface Foe extends Actor { bar: Phaser.GameObjects.Image; back: Phaser.GameObjects.Image; enter: number; warn: Phaser.GameObjects.BitmapText | null; windup: number; windupMax: number; dead: boolean }

/** The dungeon view: parallax, characters, particles. It only reads state and plays combat events. */
export class World {
  root: Box; private back: Box; private actors: Box; private fx: Box; private top: Box;
  private layers: { imgs: Phaser.GameObjects.Image[]; w: number; f: number }[] = [];
  private motes: { i: Phaser.GameObjects.Image; x: number; y: number; s: number }[] = [];
  private parts: P[] = [];
  private hero!: Actor;
  private foes = new Map<number, Foe>();
  private enc: { sp: Phaser.GameObjects.Sprite; sh: Phaser.GameObjects.Image; id: string; /** Camera position at which the hero stands next to it. */ at: number; stop: number } | null = null;
  private floats: { x: number; y: number; t: number }[] = []; private stride = 1;
  cam = 0; heroX: number; groundY: number;
  private t = 0; private camBase = 0; private shakeT = 0; private shakeA = 0;
  moving = false; speed = 1; freeze = 0;
  onCoin: (n: number, x: number, y: number) => void = () => {};

  constructor(private ui: UI, readonly w: number, readonly h: number, portrait: boolean, private run: Run) {
    const s = ui.s;
    this.root = ui.box(); this.back = ui.box(this.root); this.actors = ui.box(this.root); this.fx = ui.box(this.root); this.top = ui.box(this.root);
    this.groundY = portrait ? h - 26 : h - 60;
    this.heroX = Math.round(portrait ? 54 : Math.max(80, w * 0.26));
    this.setArea();
    const id = `hero_${run.loadout}`;
    this.hero = this.actor(id, this.heroX, this.groundY + 6);
    this.hero.sp.setDepth(1);
    // Soft vignette from stacked translucent bars, all palette ink.
    for (let i = 0; i < 4; i++) { ui.rect(this.top, 0, 0, w, 14 - i * 3, '0', 0.22); }
    void s;
  }
  destroy(): void { this.root.destroy(); }
  placeHero(x: number): void { this.heroX = Math.round(x); this.hero.sp.x = this.hero.sh.x = this.heroX; }
  /** Swap the hero in place, mid-stride, without touching the scenery. */
  setHero(loadout: string): void {
    const id = `hero_${loadout}`; if (id === this.hero.id) return;
    const at = this.hero.sp.anims.getProgress(); this.hero.sp.destroy(); this.hero.sh.destroy();
    this.hero = this.actor(id, this.heroX, this.groundY + 6); this.loop(this.hero, this.moving ? 'walk' : 'idle'); this.hero.sp.anims.setProgress(at);
  }

  setArea(): void {
    const a = AREAS[this.run.area].id, b = backdropInfo[a], { ui, w, h, groundY } = this;
    this.back.removeAll(true); this.layers = []; this.motes = [];
    ui.rect(this.back, 0, 0, w, h, b.sky);
    if (a === 'hollow') ui.rect(this.back, 0, 0, w, Math.max(0, groundY - 200), 'g');
    for (const [k, f] of [['far', 0.25], ['mid', 0.55], ['ground', 1]] as const) {
      const key = `b_${a}_${k}`, src = ui.s.textures.get(key).getSourceImage(), imgs: Phaser.GameObjects.Image[] = [];
      for (let i = 0; i <= Math.ceil(w / src.width); i++) { const im = ui.img(this.back, 0, k === 'ground' ? groundY : groundY - src.height, key); imgs.push(im); }
      this.layers.push({ imgs, w: src.width, f });
      if (k === 'far') for (let i = 0; i < 14; i++) { const m = ui.rect(this.back, 0, 0, 1 + (i % 2), 1 + (i % 2), b.dust, 0.35); this.motes.push({ i: m, x: Math.random() * w, y: Math.random() * groundY, s: 3 + Math.random() * 7 }); }
    }
  }

  private actor(id: string, x: number, y: number): Actor {
    const n = CHARACTERS[id].size, sh = this.ui.img(this.actors, x, y - 3, 'shadow', 0.5).setAlpha(0.45), sp = this.ui.s.add.sprite(x, y, `c_${id}`, 0);
    if (n > 48) sh.setScale(2, 1);
    sp.setDisplayOrigin(n / 2, n === 48 ? 46 : 78); this.actors.add(sp); sp.play(`${id}_idle`);
    return { sp, sh, id, busy: 0, y, kx: 0, size: n };
  }
  private loop(a: Actor, anim: 'idle' | 'walk'): void {
    if (a.busy > 0) return;
    const k = `${a.id}_${anim}`; if (a.sp.anims.currentAnim?.key !== k || !a.sp.anims.isPlaying) a.sp.play(k);
  }
  private once(a: Actor, anim: 'attack' | 'hit' | 'death', secs: number, from = 0): void {
    a.busy = secs; const an = this.ui.s.anims.get(`${a.id}_${anim}`);
    a.sp.play({ key: an.key, startFrame: from, frameRate: (an.frames.length - from) / secs });
  }

  // -------------------------------------------------------------- encounters

  /** How far right of the hero an encounter stands. */
  encounterGap(id: string): number { return ENCOUNTERS[id].size > 48 ? 64 : 46; }
  /** Put a person or thing on the road. With `far` it starts off-screen and the hero walks up to it. */
  setEncounter(id: string, far: boolean, used: boolean): void {
    this.clearEncounter(); const n = ENCOUNTERS[id].size, stop = this.encounterGap(id), dist = far ? this.w - this.heroX + n / 2 + 4 - stop : 0;
    const sp = this.ui.s.add.sprite(0, this.groundY + 3, `e_${id}`, 0).setDisplayOrigin(n / 2, n === 48 ? 45 : 78), sh = this.ui.img(this.actors, 0, this.groundY, 'shadow', 0.5).setAlpha(0.45).setScale(n === 48 ? 1.5 : 2.5, 1);
    this.actors.addAt(sp, 0); this.actors.sendToBack(sh); this.enc = { sp, sh, id, at: this.cam + dist, stop };
    // Hurry on wide screens so the walk always takes about the same time.
    this.stride = far ? Phaser.Math.Clamp(dist / (B.hero.speed * 2.2), 1, 3) : 1; sp.play(`e_${id}_${used ? 'used' : 'idle'}`); this.placeEncounter();
  }
  get reached(): boolean { return !!this.enc && this.cam >= this.enc.at; }
  stopAtEncounter(): void { if (this.enc) this.cam = this.enc.at; this.stride = 1; this.moving = false; }
  encounterPlay(a: EncAnim, then: EncAnim): void { const e = this.enc; if (!e) return; e.sp.play(`e_${e.id}_${a}`); if (a === 'greet') e.sp.chain(`e_${e.id}_${then}`); }
  /** The choice has been made: show what it did. */
  encounterUsed(still = false): void { const e = this.enc; if (!e) return; if (still) { this.encounterPlay('greet', 'idle'); return; } this.encounterPlay('used', 'used'); this.burst(e.sp.x, this.groundY - 22, 24, ENCOUNTERS[e.id].spark ?? 'yY7', { v: 80, up: 60, g: 120, life: 0.8 }); this.ring(e.sp.x, this.groundY - 20, (ENCOUNTERS[e.id].spark ?? 'Y')[0], 1.5); }
  say(str: string): void { const e = this.enc; if (e) this.float(e.sp.x - (ENCOUNTERS[e.id].size > 48 ? 22 : 0), this.groundY - (ENCOUNTERS[e.id].size > 48 ? 52 : 48), str, '7', 1, 1250); }
  private clearEncounter(): void { this.enc?.sp.destroy(); this.enc?.sh.destroy(); this.enc = null; }
  private placeEncounter(): void { const e = this.enc; if (!e) return; const x = Math.round(this.heroX + e.stop + e.at - this.cam); e.sp.x = e.sh.x = x; if (x < -60) this.clearEncounter(); }

  // -------------------------------------------------------------- effects

  burst(x: number, y: number, n: number, colors: string, o: { v?: number; up?: number; g?: number; life?: number; size?: number; tex?: string; floor?: boolean } = {}): void {
    for (let i = 0; i < n && this.parts.length < 260; i++) {
      const a = Math.random() * Math.PI * 2, v = (o.v ?? 70) * (0.4 + Math.random() * 0.8), im = this.ui.img(this.fx, x, y, o.tex ?? 'px', 0.5, 0.5), z = o.tex ? 1 : 1 + Math.floor(Math.random() * (o.size ?? 3));
      if (!o.tex) im.setDisplaySize(z, z).setTint(col(colors[Math.floor(Math.random() * colors.length)]));
      const life = (o.life ?? 0.5) * (0.6 + Math.random() * 0.8);
      this.parts.push({ i: im, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up ?? 30), g: o.g ?? 260, life, max: life, fade: !o.tex, floor: o.floor ? this.groundY + 4 + Math.random() * 8 : 1e9 });
    }
  }
  float(x: number, y: number, str: string, color: string, size = 1, dur = 700): void {
    const t = this.ui.text(this.top, x, y, str, { color, size, outline: true, ox: 0.5, oy: 1 });
    t.x = Phaser.Math.Clamp(t.x, 2, Math.max(2, this.w - t.width - 2));
    // Step above anything that was just written in the same place.
    this.floats = this.floats.filter((q) => this.t - q.t < 0.45); for (const q of this.floats) if (Math.abs(q.x - x) < 22 && Math.abs(q.y - t.y) < 9) t.y = q.y - 9;
    t.y = Math.max(30, t.y); this.floats.push({ x, y: t.y, t: this.t });
    this.ui.s.tweens.add({ targets: t, y: t.y - 20 - size * 3, duration: dur, ease: 'Cubic.out' });
    this.ui.s.tweens.add({ targets: t, alpha: 0, delay: dur * 0.65, duration: dur * 0.35, onComplete: () => t.destroy() });
  }
  shake(a: number, t = 0.18): void { if (a >= this.shakeA || this.shakeT <= 0) { this.shakeA = a; this.shakeT = t; } }
  flash(c: string, a: number, ms = 160): void { const r = this.ui.rect(this.top, 0, 0, this.w, this.h, c, a); this.ui.s.tweens.add({ targets: r, alpha: 0, duration: ms, onComplete: () => r.destroy() }); }
  private ring(x: number, y: number, c: string, to = 2.2, ms = 320): void {
    const r = this.ui.img(this.fx, x, y, 'ring', 0.5, 0.5).setTint(col(c)).setScale(0.3);
    this.ui.s.tweens.add({ targets: r, scale: to, alpha: 0, duration: ms, ease: 'Cubic.out', onComplete: () => r.destroy() });
  }
  private shoot(tex: string, x0: number, y0: number, x1: number, y1: number, ms: number, done?: () => void, tint?: string, spin = false): void {
    const i = this.ui.img(this.fx, x0, y0, tex, 0.5, 0.5); if (tint) i.setTint(col(tint)); i.setFlipX(x1 < x0);
    this.ui.s.tweens.add({ targets: i, x: x1, y: y1, angle: spin ? 720 : 0, duration: ms / this.speed, onComplete: () => { i.destroy(); done?.(); } });
  }
  get heroPos(): { x: number; y: number } { return { x: this.heroX, y: this.groundY - 14 }; }

  // -------------------------------------------------------------- combat

  startFight(): void {
    this.foes.forEach((f) => this.removeFoe(f)); this.foes.clear(); this.camBase = this.cam;
  }
  private removeFoe(f: Foe): void { f.sp.destroy(); f.sh.destroy(); f.bar.destroy(); f.back.destroy(); f.warn?.destroy(); }
  private addFoe(e: Enemy, enter: number): void {
    const a = this.actor(e.def.id, this.w + 40, this.groundY + 4 + ((e.uid * 5) % 9)); a.sp.setFlipX(true);
    const w = e.def.boss ? 0 : 24, back = this.ui.rect(this.top, 0, 0, w + 2, 4, '0').setVisible(!!w), bar = this.ui.rect(this.top, 0, 0, w, 2, 's').setVisible(!!w);
    this.foes.set(e.uid, { ...a, back, bar, enter, warn: null, windup: 0, windupMax: 0, dead: false });
  }
  private headY(f: Foe): number { const top = { slime: 26, bat: 34, spider: 24, mimic: 34 }[f.id] ?? (f.size > 48 ? 76 : 40); return f.y - top; }

  play(ev: CombatEvent, c: Combat): void {
    const s = this.ui.s, e = 'uid' in ev ? c.enemies.find((x) => x.uid === ev.uid) : undefined, f = 'uid' in ev ? this.foes.get(ev.uid) : undefined, H = this.heroPos;
    switch (ev.t) {
      case 'spawn': {
        const late = c.time > 0; this.addFoe(e!, late ? 0 : Math.max(0, this.w - this.heroX - 180));
        if (late) { const n = this.foes.get(ev.uid)!; const x = this.heroX + e!.x - c.hero.x; n.sp.x = x; this.burst(x, this.groundY - 10, 14, '345', { v: 60 }); }
        break;
      }
      case 'swing': this.once(this.hero, 'attack', 0.3); sfx('swing'); break;
      case 'hit': {
        if (!f || !e) break;
        const x = f.sp.x, y = f.y - (f.size > 48 ? 34 : 18), dot = ev.kind === 'poison' || ev.kind === 'burn';
        const color = ev.crit ? 'Y' : ev.kind === 'poison' ? 'H' : ev.kind === 'burn' ? 'o' : ev.kind === 'ability' ? 'V' : ev.kind === 'shock' ? 'V' : '7';
        if (ev.dmg < 1e5) this.float(x + (Math.random() - 0.5) * 16, this.headY(f) - (dot ? -8 : 0), `${ev.dmg}${ev.crit ? '!' : ''}`, color, ev.crit ? 2 : 1, dot ? 450 : 700);
        if (dot) { this.burst(x, y, 2, ev.kind === 'poison' ? 'hH' : 'oy', { v: 20, g: -40 }); break; }
        this.burst(x - 6, y, ev.crit ? 14 : 6, ev.crit ? 'Yy7' : '76s', { v: ev.crit ? 130 : 80 });
        f.kx = Math.min(10, f.kx + (e.def.boss ? 1.5 : ev.crit ? 6 : 3));
        if (f.windup <= 0 && !e.def.boss) this.once(f, 'hit', 0.16); else { f.sp.setTintFill(col('7')); s.time.delayedCall(50, () => f.sp.active && f.sp.clearTint()); }
        sfx(ev.crit ? 'crit' : 'hit'); this.shake(ev.crit ? 3 : 1, 0.1); if (ev.crit) this.freeze = 0.05;
        break;
      }
      case 'die': {
        if (!f || !e) break;
        f.dead = true; f.warn?.destroy(); f.warn = null; f.back.setVisible(false); f.bar.setVisible(false); f.sp.clearTint();
        const boss = !!e.def.boss; this.once(f, 'death', boss ? 1.1 : 0.6);
        sfx(boss ? 'bossDie' : 'die'); this.burst(f.sp.x, f.y - 14, boss ? 60 : 12, '7655', { v: boss ? 160 : 70 });
        if (boss) { this.shake(6, 0.9); this.flash('7', 0.8, 400); for (let i = 1; i < 6; i++) s.time.delayedCall(i * 170, () => { this.burst(f.sp.x + (Math.random() - 0.5) * 50, f.y - Math.random() * 60, 16, 'yo7s', { v: 130 }); this.ring(f.sp.x, f.y - 30, 'Y'); }); }
        s.tweens.add({ targets: [f.sp, f.sh], alpha: 0, delay: (boss ? 1100 : 550) / this.speed, duration: 200, onComplete: () => { this.removeFoe(f); this.foes.delete(ev.uid); } });
        this.onCoin(ev.coins, f.sp.x, f.y - 14); this.burst(f.sp.x, f.y - 12, Math.min(16, 3 + ev.coins / 3), '', { tex: 'coin', v: 60, up: 110, g: 420, life: 0.9, floor: true }); sfx('coin');
        break;
      }
      case 'enemySwing':
        if (!f || !e) break;
        this.once(f, 'attack', 0.42);
        if (e.def.range > 60) this.shoot(e.def.id === 'archer' ? 'arrow' : e.def.id === 'cultist' ? 'card' : 'orb', f.sp.x - 14, f.y - 18, H.x + 6, H.y, 420, undefined, e.def.id === 'imp' ? 'o' : undefined, e.def.id === 'cultist');
        break;
      case 'windup':
        if (!f || !e) break;
        f.windup = f.windupMax = ev.dur; f.busy = ev.dur + 0.1; f.sp.anims.stop(); f.sp.setFrame(11); sfx('warn');
        f.warn?.destroy(); f.warn = this.ui.text(this.top, f.sp.x, this.headY(f) - 14, ev.label ?? '!', { color: 's', size: ev.label ? 1 : 2, outline: true, ox: 0.5 });
        break;
      case 'interrupt': if (f) { this.endWindup(f); f.busy = 0; this.float(f.sp.x, this.headY(f) - 6, 'BROKEN!', 'V', 2); sfx('interrupt'); this.ring(f.sp.x, f.y - 24, 'V'); } break;
      case 'stun': if (f) { f.sp.setTint(col('V')); s.time.delayedCall((ev.dur * 1000) / this.speed, () => f.sp.active && f.sp.clearTint()); this.burst(f.sp.x, this.headY(f), 5, 'V7', { v: 40, g: 0 }); } break;
      case 'heroHit': {
        if (f && ev.heavy) { this.endWindup(f); this.once(f, 'attack', 0.25, 3); }
        if (ev.dodged) { this.float(H.x, H.y - 28, 'DODGE', 'V'); sfx('dodge'); break; }
        if (ev.blocked) { this.float(H.x + 10, H.y - 34, `${ev.blocked}`, 'v'); this.burst(H.x + 10, H.y, 5, 'vV7', { v: 60 }); if (!ev.dmg) sfx('block'); }
        if (ev.dmg) {
          this.float(H.x - 4, H.y - 26, `-${ev.dmg}`, ev.kind === 'poison' ? 'H' : 's', ev.heavy ? 2 : 1);
          if (ev.kind === 'poison') { this.burst(H.x, H.y, 3, 'hH', { v: 20, g: -40 }); break; }
          sfx('hurt'); this.burst(H.x, H.y, ev.heavy ? 14 : 5, 'sRr', { v: 80 }); this.hero.kx = Math.max(this.hero.kx, ev.heavy ? 8 : 3); if (this.hero.busy <= 0) this.once(this.hero, 'hit', 0.16);
        }
        if (ev.heavy) { this.shake(5, 0.25); this.flash('s', 0.25); } else this.shake(1, 0.08);
        break;
      }
      case 'cast': this.castFx(ev, c); break;
      case 'heal': if (ev.n >= 2) { this.float(H.x - 8, H.y - 34, `+${ev.n}`, 'H'); this.burst(H.x, H.y, 4, 'HhY', { v: 25, g: -80 }); } break;
      case 'shield': this.float(H.x, H.y - 34, `+${ev.n} shield`, 'V'); break;
      case 'enemyHeal': if (f) { this.float(f.sp.x, this.headY(f) - 4, `+${ev.n}`, 'H'); this.burst(f.sp.x, f.y - 16, 6, 'hH', { v: 30, g: -80 }); } break;
      case 'steal': this.float(H.x, H.y - 40, `-${ev.n} coins`, 'y'); if (f) for (let i = 0; i < 3; i++) s.time.delayedCall(i * 60, () => this.shoot('coin', H.x, H.y, f.sp.x, f.y - 18, 260)); break;
      case 'shock': sfx('chain'); this.foes.forEach((x) => { if (!x.dead) this.bolt(H.x + 8, H.y, x.sp.x, x.y - 18); }); break;
      case 'bossSpin': if (f) { this.float(f.sp.x, this.headY(f) - 8, BANDIT_SPINS[ev.result].name, 'Y', 1, 1200); sfx('lever'); this.once(f, 'attack', 0.5); } break;
      case 'revive': this.flash('Y', 0.9, 500); this.shake(5, 0.4); this.float(H.x + 10, H.y - 40, 'REBORN!', 'o', 2, 1200); this.burst(H.x, H.y, 40, 'oyYs', { v: 130, g: -60, life: 0.9 }); sfx('revive'); break;
      case 'lose': this.once(this.hero, 'death', 0.9); this.hero.busy = 1e9; sfx('lose'); this.shake(6, 0.4); break;
      case 'win': break;
    }
  }
  private endWindup(f: Foe): void { f.windup = 0; f.warn?.destroy(); f.warn = null; if (f.sp.active) f.sp.clearTint(); }
  private bolt(x0: number, y0: number, x1: number, y1: number): void {
    let px = x0, py = y0; const n = 6;
    for (let i = 1; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n + (i < n ? (Math.random() - 0.5) * 22 : 0), len = Math.hypot(x - px, y - py);
      const r = this.ui.s.add.image(px, py, 'px').setOrigin(0, 0.5).setDisplaySize(len + 1, 2).setRotation(Math.atan2(y - py, x - px)).setTint(col(i % 2 ? 'V' : '7')); this.fx.add(r);
      this.ui.s.tweens.add({ targets: r, alpha: 0, duration: 200, delay: 40, onComplete: () => r.destroy() }); px = x; py = y;
    }
  }
  private castFx(ev: Extract<CombatEvent, { t: 'cast' }>, c: Combat): void {
    const H = this.heroPos, s = this.ui.s, targets = ev.targets.map((u) => this.foes.get(u)).filter((f): f is Foe => !!f);
    void c; sfx(ev.id); this.once(this.hero, 'attack', 0.32);
    const t0 = targets[0];
    switch (ev.id) {
      case 'strike': if (t0) { this.burst(t0.sp.x, t0.y - 18, 26, 'yYs7', { v: 170 }); this.ring(t0.sp.x, t0.y - 18, 'y', 1.6); this.shake(5, 0.2); this.freeze = 0.06; } break;
      case 'fireball': if (t0) { this.shoot('orb', H.x + 8, H.y, t0.sp.x, t0.y - 16, 90, () => { this.burst(t0.sp.x, t0.y - 14, 44, 'soyY', { v: 150, size: 4 }); this.ring(t0.sp.x, t0.y - 16, 'o'); }, 'o'); this.shake(4, 0.25); } break;
      case 'frost': this.flash('V', 0.35); this.ring(H.x, H.y, 'V', 6, 420); targets.forEach((f) => this.burst(f.sp.x, f.y - 14, 12, 'V7v', { v: 60, g: 120 })); break;
      case 'whirl': for (let i = 0; i < 3; i++) s.time.delayedCall((i * 100) / this.speed, () => { this.ring(H.x + 20 + i * 20, H.y, '7', 1.8, 240); targets.forEach((f) => f.sp.active && this.burst(f.sp.x, f.y - 16, 5, '76', { v: 110 })); }); this.shake(3, 0.3); break;
      case 'chain': { let x = H.x + 8, y = H.y; for (let i = 0; i < 3 && targets.length; i++) { const f = targets[i % targets.length]; this.bolt(x, y, f.sp.x, f.y - 18); x = f.sp.x; y = f.y - 18; } this.flash('V', 0.2, 100); break; }
      case 'holy': this.flash('Y', 0.3); this.ring(H.x, H.y, 'Y', 1.6); this.burst(H.x, H.y, 20, 'Yy7', { v: 40, g: -120, life: 0.8 }); break;
      case 'wall': this.ring(H.x, H.y, 'v', 1.3); this.burst(H.x + 14, H.y, 14, 'vVU', { v: 40, g: 0 }); break;
      case 'venom': targets.forEach((f) => { this.shoot('orb', H.x + 8, H.y, f.sp.x, f.y - 16, 120, () => this.burst(f.sp.x, f.y - 14, 16, 'GhH', { v: 70, size: 4 }), 'h'); }); break;
    }
  }

  // -------------------------------------------------------------- frame

  update(dt: number, c: Combat | null): void {
    this.t += dt; const g = dt * this.speed;
    if (this.freeze > 0) { this.freeze -= dt; this.hero.sp.anims.timeScale = 0; } else this.hero.sp.anims.timeScale = this.speed * (this.moving ? Math.min(this.stride, 1.8) : 1);
    if (c) this.cam = this.camBase + c.hero.x; else if (this.moving) this.cam += B.hero.speed * this.stride * g;
    this.hero.busy -= g; this.loop(this.hero, this.moving || c?.hero.moving ? 'walk' : 'idle');
    this.hero.kx = Math.max(0, this.hero.kx - dt * 40); this.hero.sp.x = Math.round(this.heroX - this.hero.kx);
    if (this.moving && Math.random() < dt * 6) this.burst(this.heroX - 6, this.groundY + 3, 1, '45', { v: 14, up: 10, g: 30 });
    for (const l of this.layers) { const off = Math.floor(this.cam * l.f) % l.w; l.imgs.forEach((im, i) => { im.x = i * l.w - off; }); }
    for (const m of this.motes) { m.x -= dt * m.s * 0.6 + (this.moving || c?.hero.moving ? dt * 14 * this.speed : 0); m.y -= dt * m.s * 0.5; if (m.x < 0) m.x += this.w; if (m.y < 0) m.y += this.groundY; m.i.setPosition(Math.round(m.x), Math.round(m.y)); }
    this.placeEncounter(); if (this.enc) { this.enc.sp.anims.timeScale = this.speed; const k = ENCOUNTERS[this.enc.id].spark; if (k && Math.random() < dt * 5) this.burst(this.enc.sp.x + (Math.random() - 0.5) * 26, this.groundY - 22 - Math.random() * 12, 1, k, { v: 8, up: 14, g: -12, life: 1, size: 2 }); }
    if (c) for (const e of c.enemies) {
      const f = this.foes.get(e.uid); if (!f) continue;
      f.sp.anims.timeScale = this.freeze > 0 ? 0 : this.speed; if (f.dead) continue;
      f.enter = Math.max(0, f.enter - g * 260); f.kx = Math.max(0, f.kx - dt * 45);
      const x = this.heroX + e.x - c.hero.x + f.enter + f.kx, walking = f.enter > 0 || Math.abs(x - f.sp.x) > 0.2 && f.kx <= 0;
      f.busy -= g; this.loop(f, walking ? 'walk' : 'idle');
      f.sp.x = Math.round(x); f.sp.y = f.id === 'bat' ? f.y - 6 : f.y; f.sh.x = f.sp.x;
      if (f.windup > 0) { f.windup -= g; const on = Math.floor(this.t * 12) % 2 === 0; if (on) f.sp.setTintFill(col('s')); else f.sp.clearTint(); f.sp.x += on ? 1 : 0; if (f.warn) f.warn.setTint(col(on ? 'Y' : 's')); if (f.warn) f.warn.y = Math.round(this.headY(f) - 14 + (on ? 0 : 1)); }
      const hy = this.headY(f); f.back.setPosition(f.sp.x - 13, hy); f.bar.setPosition(f.sp.x - 12, hy + 1).setDisplaySize(Math.max(0, Math.ceil((24 * e.hp) / e.maxHp)), 2);
    }
    for (const p of this.parts) {
      p.life -= g; p.vy += p.g * g; p.i.x += p.vx * g; p.i.y += p.vy * g;
      if (p.i.y > p.floor) { p.i.y = p.floor; p.vy *= -0.4; p.vx *= 0.6; }
      if (p.fade && p.life < p.max * 0.3) p.i.setAlpha(0.5);
      if (p.life <= 0) p.i.destroy();
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    if (this.shakeT > 0) { this.shakeT -= dt; const a = this.shakeT > 0 ? this.shakeA : 0; this.root.setPosition(Math.round((Math.random() - 0.5) * a), Math.round((Math.random() - 0.5) * a)); }
  }
  fightReady(): boolean { return [...this.foes.values()].every((f) => f.enter <= 0); }
  heroCheer(): void { this.once(this.hero, 'attack', 0.4); }
}

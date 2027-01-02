import { BALANCE as B } from '../data/balance';
import { SYMBOLS } from '../data/symbols';
import { odds } from '../core/reels';
import { Rng } from '../core/rng';
import * as R from '../core/run';
import { has } from '../core/stats';
import type { SymbolId } from '../core/types';
import { hash } from '../art/grid';
import { col } from '../art/palette';
import { sfx } from '../audio/sound';
import type { GameScene } from './GameScene';
import type { Box } from './ui';
import type { Panel, Rect } from './panels';

const CELL = 27, WIN_H = 66, REEL_W = 44, MW = 172;
interface Reel { order: number[]; pos: number; from: number; to: number; t: number; dur: number; done: boolean; cells: Phaser.GameObjects.Image[]; x: number; y: number; nudge: boolean; glow: Phaser.GameObjects.Image; bump: number }

/** The slot machine. Game logic decides the result first; this only stages it. */
export class SlotPanel implements Panel {
  private reels: Reel[] = [];
  private machine: Box; private ctl: Box; private msg: Box; private bulbs: Phaser.GameObjects.Image[] = [];
  private spinning = false; private celebrating = 0; private t = 0; private lastTick = 0;
  private rays: Phaser.GameObjects.Image | null = null; private rx: number; private ry: number;
  private after: (() => void) | null = null;

  constructor(private g: GameScene, private root: Box, private r: Rect, drop: boolean) {
    const { ui, run } = g, wide = r.w > r.h * 1.15;
    const mh = 24 + WIN_H + 26, total = mh + 4 + 14 + 28;
    const mx = Math.floor(r.x + (r.w - MW) / 2), my = Math.floor(r.y + Math.max(2, Math.min(wide ? 99 : 10, (r.h - total) / 2)));
    if (g.portrait) ui.panel(root, r.x, r.y, r.w, r.h, 'stone'); else ui.blocker(root, g.W, g.H, 0.5);
    this.rx = mx + MW / 2; this.ry = my + 24 + WIN_H / 2;
    this.rays = ui.img(root, this.rx, this.ry, 'rays', 0.5, 0.5).setTint(col('y')).setAlpha(0);
    const m = (this.machine = ui.box(root)); this.msg = ui.box(root, 0, my + mh + 3); this.ctl = ui.box(root, 0, my + mh + 16);
    ui.panel(m, mx, my, MW, mh, 'machine');
    // Marquee: ten bulbs show the jackpot meter.
    ui.text(m, mx + 12, my + 10, 'JACKPOT', { color: run.meter >= B.slot.meterMax ? 'Y' : 'e' });
    for (let i = 0; i < B.slot.meterMax; i++) this.bulbs.push(ui.img(m, mx + 58 + i * 10, my + 9, 'orb'));
    const s = run.slot!;
    for (let i = 0; i < 3; i++) {
      const x = mx + 12 + i * (REEL_W + 8), y = my + 23;
      ui.panel(m, x, y, REEL_W, WIN_H, 'reel');
      const glow = ui.rect(m, x + 2, y + WIN_H / 2 - 14, REEL_W - 4, 28, 'Y', 0);
      // Same strip, but shuffled per reel so neighbours differ.
      const order = new Rng(run.seed + i * 77 + run.strip.length).sample(run.strip.map((_, k) => k), run.strip.length);
      const stop = s.stops ? order.indexOf(s.stops[i]) : i * 2, cells = Array.from({ length: 5 }, () => ui.img(m, x + 10, y, 's_sword'));
      this.reels.push({ order, pos: stop, from: stop, to: stop, t: 1, dur: 1, done: true, cells, x, y, nudge: false, glow, bump: 0 });
    }
    // Payline arrows.
    for (const [x, f] of [[mx + 7, false], [mx + MW - 11, true]] as const) ui.img(m, x, my + 23 + WIN_H / 2 - 3, 'coin').setFlipX(f);
    if (wide || r.h - total > 34) this.sideInfo(wide, mx, my, mh, r.y + r.h);
    ui.rect(m, mx, my, MW, mh, '0', 0.001).setInteractive().on('pointerup', () => this.skip());
    this.draw(0);
    if (drop) {
      const all = [m, this.ctl, this.msg]; all.forEach((b) => (b.y -= 200));
      ui.s.tweens.add({ targets: all, y: '+=200', duration: 380, ease: 'Bounce.out' }); ui.s.time.delayedCall(140, () => { sfx('machine'); g.world.shake(4, 0.2); });
    }
    this.controls();
    if (s.result === 'open') this.showResult(true);
  }

  /** Strip summary and live odds, so shaping the reels is a readable decision. */
  private sideInfo(wide: boolean, mx: number, my: number, mh: number, bottom: number): void {
    const { ui, run } = this.g, count = new Map<string, number>();
    run.strip.forEach((x) => { const k = (x.gold ? 'g_' : 's_') + x.id; count.set(k, (count.get(k) ?? 0) + 1); });
    const list = [...count].sort((a, b) => b[1] - a[1]), o = odds(run.strip), pct = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;
    if (wide) {
      // Never taller than the machine, so the buttons below it always stay clear: more kinds means more columns.
      const x = mx + MW + 6, w = Math.min(108, this.r.x + this.r.w - x - 4), room = mh + 8, rowsFor = (c: number) => Math.ceil(list.length / c);
      const cols = [2, 3].find((c) => 23 + rowsFor(c) * 25 <= room) ?? 4, cell = Math.floor((w - 8) / cols);
      ui.panel(this.root, x, my, w, 23 + rowsFor(cols) * 25, 'stone'); ui.text(this.root, x + 7, my + 7, 'YOUR REELS', { color: 'e' });
      list.forEach(([k, n], i) => this.tally(k, n, x + 4 + (i % cols) * cell, my + 17 + Math.floor(i / cols) * 25, cell));
      const lw = Math.min(104, mx - this.r.x - 10), lx = mx - lw - 6;
      ui.panel(this.root, lx, my, lw, 82, 'stone');
      const info: [string, string][] = [['Two alike', pct(o.pair)], ['Three alike', pct(o.triple)], ['Nudge luck', `${Math.round(run.stats.luck)}%`], ['Relic shards', `${run.shards}/${B.slot.shardsPerRelic}`], ['Jackpot', `${run.meter}/${B.slot.meterMax}`]];
      info.forEach(([a, b], i) => { ui.text(this.root, lx + 7, my + 8 + i * 14, a, { color: '5' }); ui.text(this.root, lx + lw - 7, my + 8 + i * 14, b, { color: i === 1 ? 'Y' : '7', ox: 1 }); });
    } else {
      const y = my + mh + 50, room = bottom - y, fit = Math.max(0, Math.floor((room - 14) / 25)), per = (c: number) => Math.floor((this.r.w - 12) / c);
      const cell = Math.ceil(list.length / per(42)) <= fit ? 42 : 27, cols = per(cell), rows = Math.min(Math.ceil(list.length / cols), fit);
      ui.text(this.root, this.r.x + this.r.w / 2, y, `Pair ${pct(o.pair)}   Three ${pct(o.triple)}   Shards ${run.shards}/${B.slot.shardsPerRelic}`, { color: '5', ox: 0.5 });
      const shownList = list.slice(0, rows * cols), x0 = this.r.x + Math.floor((this.r.w - Math.min(cols, shownList.length) * cell) / 2);
      shownList.forEach(([k, n], i) => this.tally(k, n, x0 + (i % cols) * cell, y + 12 + Math.floor(i / cols) * 25, cell));
    }
  }

  /** One symbol with its count: beside the icon when there is room, on its corner when there is not. */
  private tally(k: string, n: number, x: number, y: number, cell: number): void {
    const { ui } = this.g, tight = cell < 38; ui.img(this.root, x + (tight ? Math.floor((cell - 24) / 2) : 0), y, k);
    if (!tight) ui.text(this.root, x + 25, y + 9, `x${n}`); else if (n > 1) ui.text(this.root, x + Math.floor((cell + 24) / 2), y + 15, String(n), { outline: true, ox: 1 });
  }

  private controls(): void {
    const { g } = this, { ui, run } = g, s = run.slot!, c = this.ctl; c.removeAll(true);
    const W = Math.min(this.r.w - 12, 212), x = Math.floor(this.r.x + (this.r.w - W) / 2), h = 27;
    if (this.spinning || this.celebrating > 0) { ui.button(c, { id: 'skip', x: x + W / 2 - 40, y: 0, w: 80, h, label: 'SKIP', icon: 'i_ui_skip', style: 'grey', key: ['SPACE', 'ENTER'], sound: null, onClick: () => this.skip() }); return; }
    if (s.result === 'open') {
      const held = R.lockCount(run);
      this.reels.forEach((q, i) => ui.button(c, { id: `lock${i}`, x: q.x, y: 2 - 16 - 25, w: REEL_W, h: 20, label: s.locks[i] ? 'HELD' : 'LOCK', style: s.locks[i] ? 'yellow' : 'purple', key: String(i + 1), enabled: s.locks[i] || held < 2, sound: null, onClick: () => { R.toggleLock(run, i); sfx('lock'); q.bump = 2; this.controls(); } }));
      const cost = R.respinCost(run), half = Math.floor((W - 6) / 2);
      ui.button(c, { id: 'respin', x, y: 0, w: half, h, label: cost ? 'RE-SPIN' : 'FREE RE-SPIN', cost, style: 'blue', key: 'R', enabled: R.canRespin(run), sound: 'lever', onClick: () => { const locks = [...s.locks]; if (R.respin(run)) { g.changed(); this.start(locks); } } });
      ui.button(c, { id: 'take', x: x + half + 6, y: 0, w: half, h, label: 'TAKE', style: 'green', key: ['SPACE', 'ENTER', 'T'], onClick: () => this.take() });
      return;
    }
    const cost = R.spinCost(run), first = s.stops === null && s.extra === 0 && s.free > 0 && !s.edited, w1 = first ? Math.floor((W - 4) / 2) : Math.floor((W - 8) / 3);
    const spin = { id: 'spin', y: 0, h, label: 'SPIN', cost, sub: cost ? undefined : s.free > 1 ? `${s.free} FREE` : 'FREE', style: 'red' as const, key: s.free > 0 ? ['SPACE', 'S'] : 'S', enabled: R.canSpin(run), sound: 'lever' as const, onClick: () => { if (R.spin(run)) { g.changed(); this.start([false, false, false]); } } };
    const reels = { id: 'reels', y: 0, h, label: 'REELS', sub: s.edited ? 'EDITED' : 'EDIT 1', style: 'purple' as const, key: 'E', enabled: R.canEdit(run), onClick: () => g.openEdit() };
    ui.button(c, { ...spin, x, w: w1 }); ui.button(c, { ...reels, x: x + w1 + 4, w: w1 });
    if (!first) ui.button(c, { id: 'go', x: x + (w1 + 4) * 2, y: 0, w: w1, h, label: 'GO', style: 'green', key: s.free > 0 ? 'G' : ['SPACE', 'ENTER', 'G'], enabled: s.free === 0, onClick: () => g.leave() });
  }

  private say(str: string, color: string, size = 1): void {
    if (!this.root.active) return;
    this.msg.removeAll(true); if (str) this.g.ui.text(this.msg, this.r.x + this.r.w / 2, size > 1 ? -2 : 0, str, { color, size, outline: true, ox: 0.5 });
  }

  private start(locks: boolean[]): void {
    const { run } = this.g, s = run.slot!, stops = s.stops!;
    this.spinning = true; this.say('', '7'); this.reels.forEach((q) => { q.glow.setAlpha(0); q.cells.forEach((c) => c.setAlpha(1)); });
    // Anticipation: when the settled reels already match, the last one takes its time.
    const last = [2, 1, 0].find((i) => !locks[i])!, others = [0, 1, 2].filter((i) => i !== last), a = run.strip[stops[others[0]]].id, b = run.strip[stops[others[1]]].id;
    const tense = s.nudged === -1 && (a === b || a === 'wild' || b === 'wild') && !(a === 'skull' && b === 'wild') && !(b === 'skull' && a === 'wild');
    let n = 0;
    this.reels.forEach((q, i) => {
      if (locks[i]) return;
      const N = q.order.length, idx = q.order.indexOf(stops[i]), k = n++, slow = i === last && tense;
      q.nudge = s.nudged === i; q.from = q.pos; q.t = 0; q.done = false; q.dur = 0.5 + k * 0.24 + (slow ? 0.85 : 0);
      const laps = Math.ceil((12 + k * 7 + (slow ? 8 : 0)) / N) * N, base = Math.floor(q.pos / N) * N;
      q.to = base + laps + idx - (q.nudge ? 1 : 0); while (q.to < q.pos + 8) q.to += N;
    });
    if (s.guaranteed) this.say('JACKPOT SPIN!', 'Y');
    if (tense) this.g.time.delayedCall(700, () => this.spinning && sfx('tension'));
    this.controls();
  }

  get party(): boolean { return this.celebrating > 0; }
  skip(): void {
    if (this.spinning) { this.reels.forEach((q) => { if (!q.done) { q.pos = q.to + (q.nudge ? 1 : 0); q.done = true; q.nudge = false; } }); sfx('stop2'); this.finish(); } else if (this.celebrating > 0) this.celebrating = 0.001;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.spinning) {
      let all = true, crossed = false;
      this.reels.forEach((q, i) => {
        if (q.done) return; all = false; q.t += dt;
        const k = Math.min(1, q.t / q.dur), before = Math.floor(q.pos), e = 1 - (1 - k) ** 2.6;
        q.pos = q.from + (q.to - q.from) * e; crossed ||= Math.floor(q.pos) !== before;
        if (k >= 1) {
          sfx(`stop${i}` as 'stop0'); q.bump = 3; this.g.world.shake(2, 0.08);
          if (q.nudge) { q.nudge = false; q.from = q.to; q.to++; q.t = -0.22; q.dur = 0.16; this.g.time.delayedCall(230, () => { sfx('nudge'); this.say('NUDGE!', 'V'); }); } else { q.pos = q.to; q.done = true; }
        }
      });
      if (crossed && this.t - this.lastTick > 0.045) { this.lastTick = this.t; sfx('tick'); }
      if (all) this.finish();
    }
    if (this.celebrating > 0 && (this.celebrating -= dt) <= 0) { this.celebrating = 0; const f = this.after; this.after = null; f?.(); return; }
    this.draw(dt);
  }

  private draw(dt: number): void {
    const { run } = this.g;
    for (const [i, q] of this.reels.entries()) {
      q.bump = Math.max(0, q.bump - dt * 18); const N = q.order.length, base = Math.floor(q.pos), frac = q.pos - base, held = run.slot!.locks[i];
      q.cells.forEach((c, k) => {
        const idx = q.order[(((base + k - 2) % N) + N) % N], y = Math.round(WIN_H / 2 - 12 - (k - 2 - frac) * CELL + (q.done ? q.bump : 0)), sym = run.strip[idx];
        const vis0 = Math.max(0, 3 - y), vis1 = Math.min(24, WIN_H - 3 - y);
        c.setVisible(vis1 > vis0); if (vis1 <= vis0) return;
        c.setTexture((sym.gold ? 'g_' : 's_') + sym.id).setCrop(0, vis0, 24, vis1 - vis0).setPosition(q.x + 10, q.y + y);
        if (!q.done) c.setTint(0xffffff); else c.setTint(held ? col('Y') : k === 2 ? 0xffffff : col('5'));
      });
    }
    const lit = run.meter, party = this.celebrating > 0 || lit >= B.slot.meterMax;
    // Matched symbols keep pulsing so the eye finds the win.
    if (run.slot!.result === 'open' && !this.spinning) this.reels.forEach((q) => { if (q.glow.alpha > 0) q.glow.setAlpha(0.6 + Math.sin(this.t * 9) * 0.3); });
    this.bulbs.forEach((b, i) => { const on = party ? Math.floor(this.t * 10 + i) % 2 === 0 : i < lit; b.setTint(col(on ? 'Y' : 'c')); });
    if (this.rays) { this.rays.rotation += dt * 0.6; if (this.celebrating <= 0) this.rays.setAlpha(Math.max(0, this.rays.alpha - dt * 2)); }
  }

  private finish(): void {
    this.spinning = false; this.draw(0);
    this.g.changed(); this.showResult(false);
  }

  private showResult(quiet: boolean): void {
    const { g } = this, m = R.currentMatch(g.run);
    m.reels.forEach((i) => { this.reels[i].glow.setAlpha(0.85); });
    this.reels.forEach((q, i) => { if (m.tier !== 'none' && !m.reels.includes(i)) q.cells.forEach((c) => c.setAlpha(0.6)); });
    const name = m.symbol ? SYMBOLS[m.symbol].name.toUpperCase() : '';
    if (m.tier === 'triple') { this.jackpot(m.symbol!, quiet); return; }
    if (m.tier === 'pair') {
      if (!quiet) { sfx('pair'); m.reels.forEach((i) => { this.reels[i].bump = 4; g.ui.s.time.delayedCall(0, () => this.sparkle(this.reels[i].x + REEL_W / 2, this.reels[i].y + WIN_H / 2, 10, 'yY7')); }); }
      this.say(m.symbol === 'skull' ? 'TWO SKULLS...' : `TWO ${name}S`, m.symbol === 'skull' ? '5' : 'Y');
    } else { if (!quiet) sfx('miss'); this.say('No match, but every symbol pays', '6'); }
    this.controls();
    if (!quiet) g.hint('lock', m.tier === 'pair' ? 'LOCK the two that match, then RE-SPIN the last reel. Or just TAKE it.' : 'LOCK a reel to keep it and RE-SPIN the rest. Or TAKE the small payout.');
  }

  private sparkle(x: number, y: number, n: number, colors: string): void {
    if (!this.root.active) return;
    const { ui } = this.g;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = 14 + Math.random() * 26, p = ui.img(this.root, x, y, 'spark', 0.5, 0.5).setTint(col(colors[i % colors.length]));
      ui.s.tweens.add({ targets: p, x: Math.round(x + Math.cos(a) * d), y: Math.round(y + Math.sin(a) * d), alpha: 0, duration: 350 + Math.random() * 250, ease: 'Cubic.out', onComplete: () => p.destroy() });
    }
  }

  private jackpot(id: SymbolId, quiet: boolean): void {
    const { g } = this, { ui } = g, cursed = id === 'skull', color = cursed ? 'q' : 'Y';
    if (quiet) { this.take(); return; }
    this.celebrating = 1.9; this.after = () => this.take(); this.controls();
    sfx('jackpot'); if (cursed) sfx('curse');
    g.world.flash('7', 0.9, 350); g.world.shake(7, 0.6); g.world.heroCheer(); this.shakeMachine(); this.say('', '7');
    this.rays!.setTint(col(cursed ? 'P' : 'y')).setAlpha(0.55).setScale(1.4);
    const big = ui.text(this.root, this.rx, this.ry + 32, cursed ? 'CURSED!' : 'JACKPOT!', { size: 4, color, outline: true, ox: 0.5 }), cx = big.x, w = big.width; big.setScale(0.2); big.x = this.rx - w * 0.1;
    if (w > this.r.w - 4) { big.setFontSize(24); }
    const w2 = big.width / big.scaleX;
    void cx; ui.s.tweens.add({ targets: big, scale: 1, x: Math.round(this.rx - w2 / 2), duration: 260, ease: 'Back.out' });
    ui.s.time.addEvent({ delay: 90, repeat: 16, callback: () => big.active && big.setTint(col(['Y', '7', 'y', 'o'][Math.floor(Math.random() * 4)])) });
    ui.s.tweens.add({ targets: big, alpha: 0, delay: 1550, duration: 250, onComplete: () => big.destroy() });
    // Coin rain across the whole screen.
    for (let i = 0; i < 70; i++) {
      const p = ui.img(this.root, Math.floor(hash(i, 3) * g.W), -10 - hash(i, 5) * 120, cursed ? 'spark' : 'coin'); if (cursed) p.setTint(col(i % 2 ? 'P' : 'q'));
      ui.s.tweens.add({ targets: p, y: g.H + 10, duration: 700 + hash(i, 7) * 900, delay: hash(i, 9) * 500, ease: 'Quad.in', onComplete: () => p.destroy() });
    }
    for (let k = 0; k < 4; k++) ui.s.time.delayedCall(k * 260, () => this.root.active && this.sparkle(this.rx + (k - 1.5) * 40, this.ry, 14, cursed ? 'qPQ' : 'yY7o'));
  }
  private shakeMachine(): void { const m = this.machine; this.g.ui.s.tweens.add({ targets: m, x: 2, duration: 40, yoyo: true, repeat: 10, onComplete: () => { m.x = 0; } }); }

  private take(): void {
    const { g } = this, { run, ui } = g, res = R.take(run); if (!res) return;
    res.payouts.forEach((p, i) => ui.s.time.delayedCall(i * 90, () => {
      if (!this.root.active) return;
      const q = this.reels[p.reel], t = ui.text(this.root, q.x + REEL_W / 2, q.y + 16, p.text, { color: p.text === '...' ? '5' : 'H', outline: true, ox: 0.5 });
      ui.s.tweens.add({ targets: t, y: t.y - 26, duration: 620, ease: 'Cubic.out', onComplete: () => t.destroy() }); if (p.text !== '...') sfx('reward');
    }));
    if (res.coins) { sfx('coin'); const t = ui.text(g.over, this.rx, this.ry, `+${res.coins} COINS`, { size: 2, color: 'Y', outline: true, ox: 0.5 }); ui.s.tweens.add({ targets: t, y: t.y - 30, duration: 1100, ease: 'Cubic.out', onComplete: () => t.destroy() }); this.sparkle(this.rx, this.ry, 24, 'yYo'); }
    g.changed(); this.reels.forEach((q) => q.glow.setAlpha(0));
    this.say('', '7');
    ui.s.time.delayedCall(run.rewards.length ? (res.payouts.length ? 620 : 150) : 0, () => { if (!this.root.active) return; if (R.busy(run)) g.refresh(); else { this.controls(); if (has(run, 'spare') || run.coins > 0) g.hint('edit', 'REELS lets you add, remove or gild one symbol at every stop. More of one symbol means more matches.'); } });
    this.ctl.removeAll(true);
  }
}

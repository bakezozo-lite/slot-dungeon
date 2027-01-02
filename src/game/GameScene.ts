import Phaser from 'phaser';
import { AREAS, BANDIT_SPINS } from '../data/enemies';
import { EVENT, SHOP_HAILS } from '../data/events';
import { ABILITIES } from '../data/items';
import { Combat, STEP } from '../core/combat';
import { bankRun, unlockedIds, type Meta } from '../core/meta';
import * as R from '../core/run';
import { cooldown } from '../core/stats';
import type { Run } from '../core/types';
import { initAudio, music, setAudio, sfx } from '../audio/sound';
import { col } from '../art/palette';
import * as P from './panels';
import { loadMeta, saveMeta, saveRun } from './save';
import { SlotPanel } from './slotPanel';
import { UI, type Box, type Button } from './ui';
import { World } from './world';

const WALK_TIME = 1.7;
interface AbilityView { btn: Button; icon: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Image; num: Phaser.GameObjects.BitmapText; frame: Phaser.GameObjects.Image; w: number; h: number; was: boolean }

export class GameScene extends Phaser.Scene {
  ui!: UI; run!: Run; meta!: Meta; world!: World;
  W = 0; H = 0; portrait = false;
  /** Always-on-top layer for floating numbers. */ over!: Box;
  private hud!: Box; private ctl!: Box; private panelBox: Box | null = null; private panel: P.Panel | null = null; private modal: Box | null = null; private toast: Box | null = null;
  private combat: Combat | null = null; private acc = 0; private walkT = 0; private endT = 0; paused = false;
  private editing = false; private bank: { chips: number; unlocks: string[] } | null = null;
  private hp!: { bar: Phaser.GameObjects.Image; lag: Phaser.GameObjects.Image; sh: Phaser.GameObjects.Image; txt: Phaser.GameObjects.BitmapText; w: number; shown: number };
  private coinTxt!: Phaser.GameObjects.BitmapText; private coinShown = 0;
  private boss: { bar: Phaser.GameObjects.Image; w: number; box: Box } | null = null;
  private abil: AbilityView[] = [];
  /** Walking up to an event or shop: 0 = no, otherwise on the way or greeting. */ private meet: 'off' | 'walk' | 'greet' = 'off';

  constructor() { super('game'); }
  init(d: { run: Run }): void { this.run = d.run; this.meta = loadMeta(); this.combat = null; this.editing = false; this.bank = null; this.paused = false; this.modal = null; this.panel = null; this.panelBox = null; this.toast = null; this.boss = null; this.acc = this.walkT = this.endT = 0; this.meet = 'off'; }
  create(): void {
    this.ui = new UI(this); this.input.on('pointerdown', initAudio); this.input.keyboard?.on('keydown', initAudio);
    setAudio(this.meta.settings); this.coinShown = this.run.coins;
    this.layout();
    this.scale.on('resize', this.relayout, this);
    const hide = () => { if (document.hidden && this.run.phase === 'fight' && !this.paused) this.pause(); };
    document.addEventListener('visibilitychange', hide);
    this.events.once('shutdown', () => { this.scale.off('resize', this.relayout, this); document.removeEventListener('visibilitychange', hide); this.tweens.killAll(); });
    this.enter(true);
    if (this.run.area === 0 && this.run.node === 0 && this.run.phase === 'walk') this.banner(AREAS[0].name);
  }

  // -------------------------------------------------------------- layout

  /** Where panels go: the whole screen below the HUD, or the lower part in portrait. */
  get region(): P.Rect { const y = this.portrait ? this.world.h : 26; return { x: 0, y, w: this.W, h: this.H - y }; }

  private layout(): void {
    this.W = Math.ceil(this.scale.width); this.H = Math.ceil(this.scale.height); this.portrait = this.H > this.W;
    const wh = this.portrait ? Math.round(Phaser.Math.Clamp(this.H * 0.4, 150, 280)) : this.H, cam = this.world?.cam ?? 0;
    this.world = new World(this.ui, this.W, wh, this.portrait, this.run); this.world.cam = cam; this.world.speed = this.meta.settings.speed;
    if (this.portrait) { const lower = this.ui.box(); this.ui.rect(lower, 0, wh, this.W, this.H - wh, '1'); this.ui.rect(lower, 0, wh, this.W, 2, '0'); this.ui.rect(lower, 0, wh + 2, this.W, 1, '3'); }
    this.ctl = this.ui.box(); this.hud = this.ui.box(); this.over = this.ui.box(); this.over.setDepth(50); this.hud.setDepth(20);
    this.drawHud(); this.world.onCoin = (n, x, y) => { const t = this.ui.text(this.over, x, y - 14, `+${n}`, { color: 'Y', outline: true, ox: 0.5 }); this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() }); };
  }
  private relayout(): void {
    if (Math.ceil(this.scale.width) === this.W && Math.ceil(this.scale.height) === this.H) return;
    this.tweens.killAll(); [...this.children.list].forEach((o) => o.destroy()); this.panelBox = this.modal = this.toast = null; this.panel = null; this.boss = null;
    this.layout();
    if (this.combat) { this.world.startFight(); const c = this.combat; c.alive.forEach((e) => this.world.play({ t: 'spawn', uid: e.uid }, c)); this.bossBar(); }
    this.meet = 'off'; const enc = this.encounterId(); if (enc) this.world.setEncounter(enc, false, !!this.run.event?.done);
    this.world.moving = this.run.phase === 'walk'; this.controls(); if (this.run.phase !== 'walk' && this.run.phase !== 'fight') this.refresh();
    if (this.paused) { this.paused = false; this.pause(); }
  }

  private drawHud(): void {
    const { ui, hud, W, run } = this; hud.removeAll(true);
    ui.rect(hud, 0, 0, W, 24, '0', 0.6);
    const w = Math.min(120, Math.floor(W * 0.36)); ui.img(hud, 3, 2, 'i_vitality');
    ui.rect(hud, 21, 4, w + 2, 11, '0'); ui.rect(hud, 21, 4, w + 2, 1, '3');
    const lag = ui.rect(hud, 22, 5, w, 9, 'Y'), bar = ui.rect(hud, 22, 5, w, 9, 'R'); ui.rect(hud, 22, 5, w, 2, '7', 0.25); const sh = ui.rect(hud, 22, 15, 0, 3, 'v');
    const txt = ui.text(hud, 22 + w / 2, 6, '', { outline: true }); this.hp = { bar, lag, sh, txt, w, shown: run.hp };
    ui.button(hud, { id: 'pause', x: W - 26, y: 1, w: 24, h: 23, icon: 'i_ui_pause', style: 'grey', key: ['P', 'ESCAPE'], onClick: () => this.pause() });
    ui.img(hud, W - 42, W < 330 ? -1 : 1, 'i_ui_coin'); this.coinTxt = ui.text(hud, W - 44, W < 330 ? 4 : 6, '', { color: 'Y' });
    // Route dots.
    const rt = AREAS[run.area].route, low = W < 330, dx = low ? 24 + w + 6 : 24 + w + 10, room = W - (low ? 28 : 74) - dx, gap = Math.min(12, Math.floor(room / rt.length)), dy = low ? 10 : 0;
    rt.forEach((k, i) => { const c = i < run.node ? '3' : i === run.node ? 'Y' : k === 'boss' ? 's' : k === 'elite' ? 'o' : k === 'shop' ? 'y' : k === 'event' ? 'V' : '5', z = k === 'boss' ? 6 : k === 'fight' ? 3 : 4; ui.rect(hud, dx + i * gap + 3 - (z >> 1), 9 + dy - (z >> 1), z, z, c); if (i === run.node && !low) ui.rect(hud, dx + i * gap + 1, 15, 5, 1, 'Y'); });
    if (W > 380) ui.text(hud, dx + rt.length * gap + 6, 6, `${run.area + 1} ${AREAS[run.area].name}`, { color: '5' });
    this.updateHud(0);
  }
  private updateHud(dt: number): void {
    const { run, hp } = this, max = run.stats.maxHp, k = Math.max(0, run.hp / max); hp.shown = hp.shown > run.hp ? Math.max(run.hp, hp.shown - dt * max * 0.45) : run.hp;
    hp.bar.setDisplaySize(Math.ceil(hp.w * Math.min(1, k)), 9).setTint(col(k < 0.3 && Math.floor(this.time.now / 180) % 2 ? 's' : 'R')); hp.lag.setDisplaySize(Math.ceil((hp.w * Math.min(max, hp.shown)) / max), 9);
    const sh = this.combat ? this.combat.hero.shield : run.stats.startShield + run.nextShield; hp.sh.setDisplaySize(Math.min(hp.w, Math.ceil((hp.w * sh) / max)), 3);
    hp.txt.setText(`${Math.max(0, Math.ceil(run.hp))}/${Math.round(max)}${sh >= 1 ? ` +${Math.round(sh)}` : ''}`); hp.txt.x = Math.round(22 + hp.w / 2 - hp.txt.width / 2);
    const d = run.coins - this.coinShown; this.coinShown = Math.abs(d) < 1 ? run.coins : this.coinShown + d * Math.min(1, dt * 10); this.coinTxt.setText(String(Math.round(this.coinShown))); this.coinTxt.x = this.W - 44 - this.coinTxt.width;
    if (this.boss && this.combat) { const b = this.combat.enemies.find((e) => e.def.boss); if (b) this.boss.bar.setDisplaySize(Math.max(0, Math.ceil((this.boss.w * b.hp) / b.maxHp)), 5); }
  }
  /** Ability bar, auto and speed. Rebuilt whenever abilities may have changed. */
  private controls(): void {
    const { ui, ctl, W, H, run, meta, portrait } = this; ctl.removeAll(true); this.abil = [];
    if (run.phase !== 'walk' && run.phase !== 'fight' && this.meet === 'off') return;
    const n = 3, bw = portrait ? Math.floor((W - 24) / 3) : 54, bh = portrait ? 54 : 48, y0 = portrait ? this.world.h + 8 : H - bh - 5, x0 = portrait ? 6 : W - n * (bw + 5) - 2;
    for (let i = 0; i < n; i++) {
      const a = run.abilities[i], x = x0 + i * (bw + (portrait ? 6 : 5));
      if (!a) { ui.panel(ctl, x, y0, bw, bh, 'dark').setAlpha(0.6); ui.text(ctl, x + bw / 2, y0 + bh / 2 - 4, 'EMPTY', { color: '2', ox: 0.5 }); continue; }
      const btn = ui.button(ctl, { id: `ability${i}`, x, y: y0, w: bw, h: bh, style: 'purple', key: String(i + 1), instant: true, sound: null, onClick: () => this.cast(i) });
      const icon = ui.img(btn.box, bw / 2, 6, `i_${a.id}`, 0.5); ui.text(btn.box, bw / 2, bh - 24, ABILITIES[a.id].name.split(' ')[portrait && bw > 70 ? 0 : 0], { ox: 0.5 }); ui.text(btn.box, bw / 2, bh - 14, `LV ${a.lvl}`, { color: 'q', ox: 0.5 });
      const shade = ui.rect(btn.box, 1, 1, bw - 2, 0, '0', 0.68), num = ui.text(btn.box, bw / 2, 9, '', { outline: true, size: 2 }), frame = ui.panel(btn.box, -1, -1, bw + 2, bh + 2, 'card').setVisible(false); frame.destroy();
      this.abil.push({ btn, icon, shade, num, frame, w: bw, h: bh, was: false });
    }
    const set = meta.settings, y1 = portrait ? y0 + bh + 5 : H - 30, ow = portrait ? Math.floor((W - 24) / 3) : 46, ox = portrait ? 6 : 4, st = ow + (portrait ? 6 : 4);
    ui.button(ctl, { id: 'auto', x: ox, y: y1, w: ow, h: 25, label: 'AUTO', style: set.auto ? 'yellow' : 'grey', key: 'A', onClick: () => { set.auto = !set.auto; if (this.combat) this.combat.auto = set.auto; saveMeta(meta); this.controls(); } });
    ui.button(ctl, { id: 'speed', x: ox + st, y: y1, w: ow, h: 25, label: `${set.speed}x`, icon: 'i_ui_skip', style: set.speed === 2 ? 'yellow' : 'grey', key: 'F', onClick: () => { set.speed = set.speed === 1 ? 2 : 1; this.world.speed = set.speed; saveMeta(meta); this.controls(); } });
    ui.button(ctl, { id: 'openBuild', x: ox + st * 2, y: y1, w: ow, h: 25, label: 'BUILD', style: 'grey', key: 'B', onClick: () => this.openBuild() });
    if (portrait) P.drawBuild(this, ctl, { x: 10, y: y1 + 32, w: W - 20, h: H - y1 - 36 });
  }
  private cast(i: number): void {
    if (this.paused || !this.combat || !this.combat.ready(i)) { sfx('deny'); return; }
    this.combat.cast(i); this.flush();
  }
  private bossBar(): void {
    const b = this.combat?.enemies.find((e) => e.def.boss); this.boss?.box.destroy(); this.boss = null; if (!b) return;
    const { ui, W } = this, w = Math.min(W - 40, 220), x = Math.floor((W - w) / 2), box = ui.box(this.hud); ui.text(box, W / 2, 27, b.def.name.toUpperCase(), { color: 's', outline: true, ox: 0.5 }); ui.rect(box, x - 1, 37, w + 2, 7, '0'); this.boss = { bar: ui.rect(box, x, 38, w, 5, 's'), w, box };
  }

  // -------------------------------------------------------------- flow

  /** Call after any change to the run: saves and refreshes the HUD. */
  changed(): void { if (this.run.phase !== 'fight') saveRun(this.run); this.updateHud(0); }

  private encounterId(): string | null { const { run } = this; return run.phase === 'shop' ? 'shop' : run.phase === 'event' ? run.event!.id : null; }
  private enter(first = false): void {
    const { run } = this; this.closePanel(); this.endT = 0; this.meet = 'off';
    if (run.phase !== 'fight' || first || !this.combat) saveRun(run);
    this.drawHud();
    const boss = run.phase === 'fight' && R.nodeKind(run) === 'boss'; music(boss ? 'boss' : run.phase === 'dead' || run.phase === 'won' ? 'title' : AREAS[run.area].id);
    this.world.moving = run.phase === 'walk';
    // Events and shops are met on the road: pick them at once, then walk up to them.
    if (run.phase === 'walk') this.walkT = ['event', 'shop'].includes(R.nodeKind(run)) ? 0.1 : WALK_TIME;
    const enc = this.encounterId(); if (enc) { this.world.setEncounter(enc, !first, !!run.event?.done); if (!first) { this.meet = 'walk'; this.world.moving = true; } }
    if (run.phase === 'fight') {
      this.world.startFight(); this.combat = new Combat(run); this.combat.auto = this.meta.settings.auto; this.acc = 0; this.flush(); this.bossBar();
      if (boss) { this.banner(this.combat.enemies[0].def.name, true); sfx('warn'); } else this.hint('fight', 'You attack on your own. Tap your ability when it is ready.');
    } else this.combat = null;
    this.controls();
    if (run.phase === 'dead' || run.phase === 'won') this.finishRun(); else if (run.phase !== 'walk' && run.phase !== 'fight' && this.meet === 'off') this.refresh(true);
  }
  private closePanel(): void { this.panelBox?.destroy(); this.panelBox = null; this.panel = null; this.editing = false; }

  /** Show whichever panel the run state asks for. */
  refresh(fresh = false): void {
    const { run } = this, r = this.region; this.panelBox?.destroy(); const box = (this.panelBox = this.ui.box()); box.setDepth(10).setData('layer', 1); this.panel = null; this.toast?.destroy(); this.toast = null;
    if (run.rewards.length) this.panel = P.rewardPanel(this, box, r);
    else if (run.picks.length) this.panel = P.stripPanel(this, box, run.picks[0]);
    else if (run.phase === 'slot') { if (this.editing) this.panel = P.stripPanel(this, box, null); else { this.panel = new SlotPanel(this, box, r, fresh); if (fresh) this.hint('slot', 'Winning brings the slot machine. Your first spin is free!'); } }
    else if (run.phase === 'event') this.panel = P.eventPanel(this, box, r);
    else if (run.phase === 'shop') this.panel = P.shopPanel(this, box);
    this.changed();
  }
  openEdit(): void { this.editing = true; this.refresh(); }
  closeEdit(): void { this.editing = false; this.refresh(); }
  leave(): void {
    if (R.busy(this.run)) return;
    const a = this.run.area; R.advance(this.run);
    if (this.run.area !== a) { this.cameras.main.fadeIn(500, 20, 15, 28); this.world.setArea(); this.banner(AREAS[this.run.area].name); sfx('area'); }
    this.enter();
  }
  private finishRun(): void {
    if (!this.bank) { this.bank = bankRun(this.meta, this.run); saveMeta(this.meta); saveRun(null); if (this.run.phase === 'won') { sfx('win'); } }
    this.hud.setVisible(false); this.panelBox = this.ui.box(); this.panelBox.setDepth(10).setData('layer', 1); P.endPanel(this, this.panelBox, this.bank);
    if (this.run.phase === 'won') this.world.burst(this.world.heroPos.x, 40, 60, 'yYosVHq', { v: 200, life: 1.6, g: 120 });
  }
  newRun(): void { this.scene.restart({ run: R.newRun((Math.random() * 2 ** 32) >>> 0, this.meta.loadout, unlockedIds(this.meta)) }); }
  toTitle(): void { this.scene.start('title'); }

  // -------------------------------------------------------------- overlays

  private openModal(fn: (b: Box) => void): void { this.modal?.destroy(); this.paused = true; const b = (this.modal = this.ui.box()); b.setDepth(100).setData('layer', 5); fn(b); }
  private closeModal(): void { this.modal?.destroy(); this.modal = null; this.paused = false; }
  pause(): void {
    if (this.run.phase === 'dead' || this.run.phase === 'won') return;
    this.openModal((b) => P.pausePanel(this, b, {
      resume: () => this.closeModal(), build: () => this.openBuild(() => this.pause()), help: () => this.openModal((m) => P.helpPanel(this.ui, m, this.W, this.H, () => this.pause())),
      title: () => { this.closeModal(); this.toTitle(); }, abandon: () => { this.closeModal(); this.run.hp = 0; this.run.phase = 'dead'; this.combat = null; this.enter(); },
    }));
  }
  private openBuild(then?: () => void): void { this.openModal((b) => P.buildPanel(this, b, () => { if (then) then(); else this.closeModal(); })); }
  audioChanged(): void { setAudio(this.meta.settings); saveMeta(this.meta); }

  private banner(str: string, danger = false): void {
    const { ui, W } = this, b = ui.box(this.over, 0, 0), y = Math.round((this.portrait ? this.world.h : this.H) * 0.36); ui.rect(b, 0, y - 6, W, 28, '0', 0.75); ui.rect(b, 0, y - 6, W, 1, danger ? 's' : 'y'); ui.rect(b, 0, y + 21, W, 1, danger ? 's' : 'y');
    const long = str.length * 11 > W; ui.text(b, W / 2, y + (long ? 4 : 0), str, { size: long ? 1 : 2, color: danger ? 's' : 'Y', outline: true, ox: 0.5 }); b.x = W; this.tweens.add({ targets: b, x: 0, duration: 260, ease: 'Cubic.out' }); this.tweens.add({ targets: b, x: -W, delay: 1500, duration: 260, ease: 'Cubic.in', onComplete: () => b.destroy() });
  }
  /** One-time tutorial tips. Never blocks play. */
  hint(id: string, str: string): void {
    if (this.meta.hints.includes(id)) return; this.meta.hints.push(id); saveMeta(this.meta);
    this.toast?.destroy(); // At the slot machine in landscape the tip gets one long line, to stay below the buttons.
    const { ui, W } = this, low = !this.portrait && this.run.phase === 'slot', max = Math.min(W - 12, low ? 380 : 250), b = (this.toast = ui.box(this.over)); const t = ui.text(b, 0, 0, str, { width: max - 18 }), w = low ? Math.ceil(t.width) + 18 : max, pad = low ? 5 : 7, h = t.height + pad * 2, x = Math.floor((W - w) / 2), y = this.portrait ? 27 : this.run.phase === 'fight' ? 48 : this.H - h - 1;
    ui.panel(b, x, y, w, h, 'gold'); b.bringToTop(t); t.setPosition(x + 9, y + pad); b.alpha = 0; this.tweens.add({ targets: b, alpha: 1, duration: 200 }); this.tweens.add({ targets: b, alpha: 0, delay: 6500, duration: 300, onComplete: () => b.destroy() });
  }

  // -------------------------------------------------------------- frame

  private flush(): void {
    const c = this.combat; if (!c) return;
    for (const e of c.drain()) {
      this.world.play(e, c);
      if (e.t === 'windup' && e.label !== BANDIT_SPINS.heart.name) this.hint('windup', 'Heavy attack coming! Stun to break it, or raise a shield.');
      if (e.t === 'win') this.endT = 0.75; if (e.t === 'lose') this.endT = 1.6;
    }
  }
  update(_: number, ms: number): void {
    const dt = Math.min(0.1, ms / 1000); if (this.paused) return;
    const { run, meta, combat: c } = this, sp = meta.settings.speed;
    if (run.phase === 'walk' && (this.walkT -= dt * sp) <= 0) { R.arrive(run); this.enter(); return; }
    if (c && !c.done && this.world.fightReady() && this.world.freeze <= 0) { this.acc += dt * sp; while (this.acc >= STEP && !c.done) { this.acc -= STEP; c.step(); this.flush(); if (this.world.freeze > 0) { this.acc = 0; break; } } }
    this.world.update(dt, c); run.tally.real = (run.tally.real ?? 0) + dt;
    if (this.meet === 'walk' && this.world.reached) {
      this.meet = 'greet'; this.endT = 0.7; this.world.stopAtEncounter(); this.world.encounterPlay('greet', 'idle'); sfx(run.phase === 'shop' ? 'coin' : 'nudge');
      const line = run.phase === 'shop' ? SHOP_HAILS[run.area % SHOP_HAILS.length] : EVENT[run.event!.id].hail; if (line) { this.world.say(line); this.endT = 1.2; }
    } else if (this.meet === 'greet' && (this.endT -= dt * sp) <= 0) { this.meet = 'off'; this.controls(); this.refresh(true); }
    if (c?.done && (this.endT -= dt * sp) <= 0) {
      if (c.done === 'win') R.fightWon(run); else run.phase = 'dead';
      const hold = run.phase; this.combat = null; void hold; this.enter(); return;
    }
    this.abil.forEach((v, i) => {
      const a = run.abilities[i]; if (!a) return; const cd = c ? c.cds[i] ?? 0 : 0, tot = cooldown(a.id, run.stats), ready = !!c && c.ready(i);
      v.shade.setDisplaySize(v.w - 2, Math.ceil(((v.h - 4) * Math.min(cd, tot)) / tot)); v.icon.setAlpha(cd > 0 ? 0.25 : 1); v.num.setText(cd > 0 ? String(Math.ceil(cd)) : ''); v.num.x = Math.round(v.w / 2 - v.num.width / 2);
      v.btn.box.y = v.btn.o.y + (ready ? -Math.round(Math.abs(Math.sin(this.time.now / 220)) * 2) : 0); v.btn.box.setAlpha(c && !ready && cd <= 0 ? 0.75 : 1); v.was = ready;
    });
    this.panel?.update?.(dt); this.updateHud(dt);
  }

  /** Read-only snapshot for the browser test. */
  snapshot(): object { const { run, combat: c } = this; return { meet: this.meet, encounter: this.encounterId(), phase: run.phase, area: run.area, node: run.node, hp: run.hp, coins: run.coins, rewards: run.rewards.length, picks: run.picks.length, slot: run.slot?.result, paused: this.paused, enemies: c?.alive.length ?? 0, time: c?.time ?? 0, party: this.panel instanceof SlotPanel && this.panel.party, windup: c?.alive.some((e) => e.impact?.heavy) ?? false }; }
}

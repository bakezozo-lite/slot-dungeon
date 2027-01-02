import Phaser from 'phaser';
import { AREAS } from '../data/enemies';
import { LOADOUTS } from '../data/symbols';
import { UNLOCKS } from '../data/unlocks';
import { unlockedIds, type Meta } from '../core/meta';
import * as R from '../core/run';
import { seedFromText } from '../core/rng';
import { initAudio, music, setAudio, sfx } from '../audio/sound';
import { col } from '../art/palette';
import { helpPanel, soundPanel } from './panels';
import { loadMeta, loadRun, saveMeta, saveRun } from './save';
import { buildSteps } from './textures';
import { UI, type Box } from './ui';
import { World } from './world';

export class BootScene extends Phaser.Scene {
  private steps: (() => void)[] = []; private total = 1; private bar!: Phaser.GameObjects.Rectangle;
  constructor() { super('boot'); }
  create(): void { this.steps = buildSteps(this); this.total = this.steps.length; const { width: w, height: h } = this.scale; this.add.rectangle(w / 2 - 41, h / 2, 82, 6, col('3')).setOrigin(0, 0.5); this.bar = this.add.rectangle(w / 2 - 40, h / 2, 1, 4, col('y')).setOrigin(0, 0.5); }
  update(): void { const t = performance.now(); while (this.steps.length && performance.now() - t < 14) this.steps.shift()!(); this.bar.width = 80 * (1 - this.steps.length / this.total); if (!this.steps.length) this.scene.start('title'); }
}

export class TitleScene extends Phaser.Scene {
  ui!: UI; meta!: Meta; private world!: World; private root!: Box; private help: 'help' | 'sound' | null = null; private cycle = 0; private scenery = 0; private syms: Phaser.GameObjects.Image[] = [];
  constructor() { super('title'); }
  create(): void {
    this.ui = new UI(this); this.meta = loadMeta(); this.help = null; this.input.on('pointerdown', initAudio); this.input.keyboard?.on('keydown', initAudio);
    setAudio(this.meta.settings); music('title'); this.rebuild(); this.scale.on('resize', this.rebuild, this); this.events.once('shutdown', () => { this.scale.off('resize', this.rebuild, this); this.tweens.killAll(); });
  }
  /** New window size: build the scenery again, carrying on from where it had scrolled to. */
  private rebuild(): void {
    this.tweens.killAll(); [...this.children.list].forEach((o) => o.destroy()); const W = Math.ceil(this.scale.width), H = Math.ceil(this.scale.height), cam = this.scenery;
    const demo = R.newRun(1, this.meta.loadout); demo.area = Math.min(this.meta.bestArea, AREAS.length - 1); this.world = new World(this.ui, W, H, H > W, demo); this.world.cam = cam; this.world.moving = true;
    if (W > H) this.world.placeHero(Math.max(30, W / 2 - 138)); // Clear of the menu buttons.
    this.draw();
  }
  /** Menu only. The scenery behind it keeps moving, so nothing jumps when a menu choice redraws this. */
  private draw(): void {
    this.children.list.filter((o) => o !== this.world.root).forEach((o) => o.destroy()); const { ui, meta } = this, W = Math.ceil(this.scale.width), H = Math.ceil(this.scale.height), portrait = H > W, open = unlockedIds(meta), lo = LOADOUTS.find((l) => l.id === meta.loadout) ?? LOADOUTS[0];
    this.world.setHero(lo.id);
    this.root = ui.box(); const cx = W / 2; let y = portrait ? Math.floor(H * 0.1) : 14;
    // Logo with three live reels.
    const big = portrait ? 4 : 4; this.logo('SLOT', cx, y, big, 'Y', 'o'); y += big * 9 + 2; this.logo('DUNGEON', cx, y, portrait ? 4 : 4, 's', 'r'); y += big * 9 + 6;
    this.syms = []; const roomy = portrait || H > 262; if (roomy) { for (let i = 0; i < 3; i++) { const x = Math.floor(cx - 63 + i * 44); ui.panel(this.root, x, y, 38, 34, 'reel'); this.syms.push(ui.img(this.root, x + 7, y + 5, 's_sword')); } y += portrait ? 50 : 40; }
    const saved = loadRun(), bw = 150, x = Math.floor(cx - bw / 2);
    if (saved) { ui.button(this.root, { id: 'continue', x, y, w: bw, h: 30, label: 'CONTINUE', sub: `${AREAS[saved.area].name}, stop ${saved.node + 1}`, style: 'green', key: ['SPACE', 'ENTER'], onClick: () => this.scene.start('game', { run: saved }) }); y += 33; }
    ui.button(this.root, { id: 'newrun', x, y, w: bw, h: saved ? 26 : 32, label: 'NEW RUN', style: saved ? 'blue' : 'green', key: saved ? 'N' : ['SPACE', 'ENTER', 'N'], onClick: () => this.start() }); y += saved ? 29 : 35;
    // Loadout picker.
    const locked = (l: (typeof LOADOUTS)[number]) => !!l.unlock && !open.includes(l.unlock), idx = LOADOUTS.indexOf(lo);
    const step = (d: number) => { for (let k = 1; k <= LOADOUTS.length; k++) { const l = LOADOUTS[(idx + d * k + LOADOUTS.length * 3) % LOADOUTS.length]; if (!locked(l)) { meta.loadout = l.id; break; } } saveMeta(meta); this.draw(); };
    const many = LOADOUTS.filter((l) => !locked(l)).length > 1;
    ui.panel(this.root, x, y, bw, 30, 'stone'); ui.text(this.root, cx, y + 6, lo.name, { color: 'Y', ox: 0.5 }); ui.text(this.root, cx, y + 17, many ? lo.desc.split('.')[0] : 'Rogue unlocks at 18 chips', { color: '5', ox: 0.5 });
    if (many) { ui.button(this.root, { id: 'prev', x: x - 27, y: y + 1, w: 24, h: 28, label: '<', style: 'purple', key: 'ARROWLEFT', onClick: () => step(-1) }); ui.button(this.root, { id: 'next', x: x + bw + 3, y: y + 1, w: 24, h: 28, label: '>', style: 'purple', key: 'ARROWRIGHT', onClick: () => step(1) }); }
    y += 34; const s = meta.settings;
    ui.button(this.root, { id: 'help', x, y, w: 73, h: 25, label: 'HOW TO', style: 'purple', key: 'H', onClick: () => { this.help = 'help'; this.draw(); } });
    const loud = (s.sfx && s.sfxVol > 0) || (s.music && s.musicVol > 0); ui.button(this.root, { id: 'sound', x: x + 77, y, w: 73, h: 25, icon: loud ? 'i_ui_sound' : 'i_ui_mute', label: 'SOUND', style: loud ? 'blue' : 'grey', key: 'M', onClick: () => { this.help = 'sound'; this.draw(); } });
    const next = UNLOCKS.find((u) => meta.chips < u.chips); ui.rect(this.root, 0, H - 14, W, 14, '0', 0.7);
    ui.text(this.root, 5, H - 10, `Chips ${meta.chips}`, { color: 'Y' }); ui.text(this.root, W - 5, H - 10, next ? `Next unlock ${next.chips}: ${next.name}` : `Wins ${meta.wins}`, { color: '5', ox: 1 });
    if (this.help) { const b = ui.box(), shut = () => { this.help = null; this.draw(); }; b.setData('layer', 5); if (this.help === 'help') helpPanel(ui, b, W, H, shut); else soundPanel(ui, b, W, H, s, () => { setAudio(s); saveMeta(meta); }, shut); }
  }
  private logo(str: string, cx: number, y: number, size: number, c: string, shade: string): void {
    [...[2, 1].map((d) => [d, shade] as const), [0, c] as const].forEach(([d, k]) => this.ui.text(this.root, cx, y + d * 2 - 2, str, { size, color: k, outline: true, ox: 0.5 }));
  }
  private start(): void {
    const q = new URLSearchParams(location.search).get('seed'), seed = q ? (/^\d+$/.test(q) ? Number(q) >>> 0 : seedFromText(q)) : (Math.random() * 2 ** 32) >>> 0;
    saveRun(null); sfx('lever'); this.scene.start('game', { run: R.newRun(seed, this.meta.loadout, unlockedIds(this.meta)) });
  }
  update(_: number, ms: number): void {
    this.world.update(Math.min(0.1, ms / 1000), null); this.scenery = this.world.cam; this.cycle += ms;
    const all = ['sword', 'heart', 'tome', 'coin', 'relic', 'shield', 'dagger', 'wild'], t = this.cycle / 1000;
    this.syms.forEach((im, i) => { const p = t % 5, spin = p < 0.9 + i * 0.4, k = spin ? Math.floor(t * 16 + i * 3) : Math.floor(t / 5) + (Math.floor(t / 5) % 2 ? 0 : i); im.setTexture(`s_${all[k % all.length]}`); });
  }
}

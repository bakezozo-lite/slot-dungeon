import Phaser from 'phaser';
import { audioVisible, renderSfx, SFX_NAMES } from './audio/sound';
import { GameScene } from './game/GameScene';
import { BootScene, TitleScene } from './game/TitleScene';
import type { UI } from './game/ui';
import { computeView } from './game/view';

const holder = document.getElementById('game')!;
const measure = () => computeView(holder.clientWidth || innerWidth, holder.clientHeight || innerHeight, devicePixelRatio || 1);
let v = measure();
const game = new Phaser.Game({
  type: Phaser.AUTO, parent: holder, width: v.w, height: v.h, backgroundColor: '#140f1c',
  pixelArt: true, roundPixels: true, banner: false, disableContextMenu: true, audio: { noAudio: true },
  scale: { mode: Phaser.Scale.NONE, zoom: v.zoom / (devicePixelRatio || 1) },
  input: { activePointers: 3 }, scene: [BootScene, TitleScene, GameScene],
});
let pending = 0;
const fit = () => { clearTimeout(pending); pending = window.setTimeout(() => { v = measure(); game.scale.setZoom(v.zoom / (devicePixelRatio || 1)); game.scale.resize(v.w, v.h); }, 80); };
addEventListener('resize', fit); addEventListener('orientationchange', fit); visualViewport?.addEventListener('resize', fit);

document.addEventListener('visibilitychange', () => audioVisible(!document.hidden));

/** Test hooks: where the buttons are (CSS pixels) and what state the run is in. Real clicks do the rest. */
Object.assign(window, { __sd: {
  game, view: () => v, renderSfx, SFX_NAMES,
  scene: () => game.scene.getScenes(true)[0]?.scene.key,
  state: () => { const s = game.scene.getScene('game') as GameScene; return game.scene.isActive('game') && s.run ? s.snapshot() : null; },
  buttons: () => {
    const s = game.scene.getScenes(true)[0] as Phaser.Scene & { ui?: UI }, ui = s?.ui; if (!ui) return [];
    const top = ui.topLayer(), z = v.zoom / (devicePixelRatio || 1);
    return ui.live().filter((b) => b.layer === top || b.id === 'pause').map((b) => { const m = b.box.getWorldTransformMatrix(); return { id: b.id, enabled: b.enabled, x: (m.tx + b.o.w / 2) * z, y: (m.ty + b.o.h / 2) * z, w: b.o.w * z, h: b.o.h * z }; });
  },
} });

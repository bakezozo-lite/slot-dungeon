import { BALANCE as B } from '../data/balance';
import { AREAS } from '../data/enemies';
import { EVENT } from '../data/events';
import { ABILITIES, ITEM, RELIC } from '../data/items';
import { SYMBOLS } from '../data/symbols';
import { UNLOCKS } from '../data/unlocks';
import { odds } from '../core/reels';
import * as R from '../core/run';
import { attackInterval, cooldown, describe, modsText, scaleMods, totalAtk } from '../core/stats';
import type { PickKind, RewardOption } from '../core/types';
import { col } from '../art/palette';
import { sfx, VOL_MAX } from '../audio/sound';
import type { GameScene } from './GameScene';
import type { Box } from './ui';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Panel { update?(dt: number): void; skip?(): void }

const iconOf = (o: RewardOption) => `i_${o.id}`;
const backdrop = (g: GameScene, root: Box, r: Rect, full = false) => { if (g.portrait && !full) { g.ui.blocker(root, g.W, g.H, 0.001); g.ui.panel(root, r.x, r.y, r.w, r.h, 'stone'); } else g.ui.blocker(root, g.W, g.H, 0.66); };

/** One reward card. Tall in landscape, a wide row in portrait. */
function card(g: GameScene, root: Box, b: Rect, o: RewardOption, i: number, onPick: () => void): void {
  const { ui, run } = g, d = describe(o, run), gold = d.tag === 'POWERFUL' || (o.kind === 'ability' && o.levels > 1) || o.kind === 'relic', c = ui.box(root, b.x, b.y), tall = b.h > b.w * 0.7;
  const bg = ui.panel(c, 0, 0, b.w, b.h, gold ? 'cardGold' : 'card');
  if (tall) {
    ui.img(c, b.w / 2, 11, iconOf(o), 0.5).setScale(2);
    ui.text(c, b.w / 2, 48, d.name, { color: 'Y', ox: 0.5, align: 1, width: b.w - 12 });
    if (d.tag) ui.text(c, b.w / 2, 59, d.tag, { color: 'e', ox: 0.5 });
    ui.text(c, b.w / 2, 72, d.lines.join('\n'), { ox: 0.5, align: 1, width: b.w - 14 });
    ui.text(c, 6, 6, String(i + 1), { color: '4' });
  } else {
    ui.img(c, 8, Math.floor((b.h - 32) / 2), iconOf(o)).setScale(2);
    ui.text(c, 46, 7, d.name, { color: 'Y' }); if (d.tag) ui.text(c, b.w - 8, 7, d.tag, { color: 'e', ox: 1 });
    ui.text(c, 46, 19, d.lines.join('\n'), { width: b.w - 54 });
  }
  ui.buttons.push({ id: `card${i}`, box: c, o: { id: `card${i}`, x: b.x, y: b.y, w: b.w, h: b.h, key: String(i + 1), onClick: onPick }, layer: ui.layerOf(c), enabled: true, trigger: onPick });
  bg.setInteractive({ useHandCursor: true }).on('pointerover', () => { c.y = b.y - 2; }).on('pointerout', () => { c.y = b.y; }).on('pointerup', onPick);
  c.alpha = 0; c.y = b.y + 14; ui.s.tweens.add({ targets: c, alpha: 1, y: b.y, duration: 170, delay: i * 60, ease: 'Cubic.out' });
}

export function rewardPanel(g: GameScene, root: Box, r: Rect): Panel {
  const { ui, run } = g, rw = run.rewards[0], n = rw.options.length;
  backdrop(g, root, r); sfx('reward');
  let replacing: number | null = null;
  const body = ui.box(root);
  const pick = (i: number, slot = -1) => {
    const o = rw.options[i];
    if (slot < 0 && R.needsReplace(run, o)) { replacing = i; draw(); return; }
    R.chooseReward(run, i, slot); sfx(o.kind === 'relic' ? 'unlock' : o.id === 'stew' ? 'heal' : 'gild'); g.changed(); g.refresh();
  };
  function draw(): void {
    body.removeAll(true);
    const cx = r.x + r.w / 2, title = replacing === null ? rw.title : 'REPLACE WHICH?', big = rw.tier === 'triple' && replacing === null;
    if (g.portrait) {
      const top = r.y + 8; ui.text(body, cx, top, title, { color: 'Y', size: big && r.h > 240 ? 2 : 1, ox: 0.5, outline: true });
      const y0 = top + (big && r.h > 240 ? 20 : 12), ch = Math.min(58, Math.floor((r.h - (y0 - r.y) - 32) / Math.max(n, 2)) - 3);
      if (replacing !== null) replaceRow(body, { x: r.x + 8, y: y0 + 4, w: r.w - 16, h: 56 });
      else rw.options.forEach((o, i) => card(g, body, { x: r.x + 8, y: y0 + i * (ch + 3), w: r.w - 16, h: ch }, o, i, () => pick(i)));
      foot(cx, r.y + r.h - 29);
    } else {
      const cw = Math.min(122, Math.floor((r.w - 24) / 3) - 6), ch = Math.min(130, r.h - 62), y0 = Math.floor(r.y + (r.h - ch - 50) / 2) + 20, tw = n * (cw + 6) - 6;
      ui.text(body, cx, y0 - (big ? 20 : 13), title + (rw.picks > 1 ? `  PICK ${rw.picks}` : ''), { color: 'Y', size: big ? 2 : 1, ox: 0.5, outline: true });
      if (replacing !== null) replaceRow(body, { x: cx - 150, y: y0 + 10, w: 300, h: 60 });
      else rw.options.forEach((o, i) => card(g, body, { x: Math.floor(cx - tw / 2) + i * (cw + 6), y: y0, w: cw, h: ch }, o, i, () => pick(i)));
      foot(cx, y0 + ch + 5);
    }
  }
  function foot(cx: number, y: number): void {
    if (replacing !== null) { ui.button(body, { id: 'back', x: cx - 45, y, w: 90, h: 24, label: 'BACK', style: 'grey', key: 'ESCAPE', onClick: () => { replacing = null; draw(); } }); return; }
    ui.button(body, { id: 'skipReward', x: cx - 55, y, w: 110, h: 24, label: n ? 'SKIP' : 'TAKE', cost: R.skipValue(run), style: 'grey', key: 'X', onClick: () => { R.skipReward(run); sfx('coin'); g.changed(); g.refresh(); } });
  }
  function replaceRow(p: Box, b: Rect): void {
    const w = Math.floor(b.w / 3) - 4;
    run.abilities.forEach((a, i) => ui.button(p, { id: `replace${i}`, x: b.x + i * (w + 6), y: b.y, w, h: b.h, icon: `i_${a.id}`, sub: `LV ${a.lvl}`, style: 'red', key: String(i + 1), onClick: () => pick(replacing!, i) }));
  }
  draw();
  return {};
}

/** The reel editor: paid once per stop, or free when an event grants an edit. */
export function stripPanel(g: GameScene, root: Box, free: PickKind | null): Panel {
  const { ui, run } = g, W = Math.min(g.W - 8, g.portrait ? 330 : 404), H = Math.min(g.H - 30, g.portrait ? 270 : 200), x = Math.floor((g.W - W) / 2), y = Math.floor(28 + (g.H - 30 - H) / 2);
  ui.blocker(root, g.W, g.H, 0.7); ui.panel(root, x, y, W, H, 'gold');
  let mode: 'add' | PickKind = free ?? 'add';
  const body = ui.box(root);
  const text = { add: 'Pick a symbol to add to all three reels', remove: 'Pick a symbol to remove', gild: 'Pick a symbol to turn gold', copy: 'Pick a symbol to duplicate' };
  const act = (i: number) => {
    const ok = free ? R.resolvePick(run, i) : R.editStrip(run, mode as 'add', i);
    if (!ok) { sfx('deny'); return; }
    sfx(mode === 'remove' ? 'remove' : 'gild'); g.changed(); g.closeEdit();
  };
  function draw(): void {
    body.removeAll(true);
    const cx = x + W / 2; ui.text(body, cx, y + 9, free ? `FREE EDIT: ${mode.toUpperCase()}` : 'SHAPE YOUR REELS', { color: 'Y', ox: 0.5 });
    let ty = y + 22;
    if (!free) {
      const bw = Math.floor((W - 20) / 3) - 3;
      (['add', 'remove', 'gild'] as const).forEach((k, i) => { const c = R.editCost(run, k); ui.button(body, { id: `mode_${k}`, x: x + 10 + i * (bw + 4), y: ty, w: bw, h: 26, label: k.toUpperCase(), cost: c || undefined, sub: undefined, style: mode === k ? 'yellow' : 'purple', key: k[0].toUpperCase(), enabled: R.canEditStrip(run, k) && run.coins >= c, onClick: () => { mode = k; draw(); } }); });
      ty += 32;
    }
    ui.text(body, cx, ty, text[mode], { color: '6', ox: 0.5, align: 1, width: W - 20 }); ty += 13;
    if (mode === 'add') {
      const bw = Math.min(96, Math.floor((W - 20) / 3) - 3), x0 = Math.floor(cx - (bw * 3 + 8) / 2);
      run.slot!.offers.forEach((s, i) => {
        const c = ui.box(body, x0 + i * (bw + 4), ty), bg = ui.panel(c, 0, 0, bw, 56, 'card'), after = odds([...run.strip, { id: s, gold: false }]).triple;
        ui.img(c, bw / 2, 6, `s_${s}`, 0.5); ui.text(c, bw / 2, 32, SYMBOLS[s].name, { color: 'Y', ox: 0.5 }); ui.text(c, bw / 2, 43, `3x ${(after * 100).toFixed(1)}%`, { color: '5', ox: 0.5 });
        bg.setInteractive({ useHandCursor: true }).on('pointerup', () => act(i));
        ui.buttons.push({ id: `offer${i}`, box: c, o: { id: `offer${i}`, x: c.x, y: c.y, w: bw, h: 56, key: String(i + 1), onClick: () => act(i) }, layer: ui.layerOf(c), enabled: true, trigger: () => act(i) });
      });
      ty += 60;
    }
    const pickable = mode !== 'add', cell = pickable || g.portrait ? 28 : 24, cols = Math.floor((W - 16) / cell), sorted = run.strip.map((s, i) => ({ s, i })).sort((a, b) => a.s.id.localeCompare(b.s.id) || Number(b.s.gold) - Number(a.s.gold)), n = Math.min(cols, sorted.length), x0 = Math.floor(cx - (n * cell) / 2);
    if (mode === 'add') { ui.text(body, cx, ty, `Current reels (${run.strip.length}/${B.strip.max})`, { color: '5', ox: 0.5 }); ty += 11; }
    sorted.forEach(({ s, i }, k) => {
      const c = ui.box(body, x0 + (k % cols) * cell, ty + Math.floor(k / cols) * 28), ok = pickable && R.canEditStrip(run, mode, i);
      if (ty + Math.floor(k / cols) * 28 + 26 > y + H - 28) return;
      const bg = ui.panel(c, 0, 0, cell, 28, ok ? 'card' : 'dark'); ui.img(c, (cell - 24) / 2, 2, (s.gold ? 'g_' : 's_') + s.id).setAlpha(pickable && !ok ? 0.35 : 1);
      if (!ok) return;
      bg.setInteractive({ useHandCursor: true }).on('pointerup', () => act(i));
      ui.buttons.push({ id: `sym${i}`, box: c, o: { id: `sym${i}`, x: c.x, y: c.y, w: 28, h: 28, onClick: () => act(i) }, layer: ui.layerOf(c), enabled: true, trigger: () => act(i) });
    });
    ui.button(body, { id: 'closeEdit', x: cx - 40, y: y + H - 28, w: 80, h: 22, label: free ? 'SKIP' : 'BACK', style: 'grey', key: 'ESCAPE', onClick: () => { if (free) R.skipPick(run); g.changed(); g.closeEdit(); } });
  }
  draw();
  return {};
}

export function eventPanel(g: GameScene, root: Box, r: Rect): Panel {
  const { ui, run } = g, e = EVENT[run.event!.id], done = run.event!.done;
  // In landscape the panel sits beside the encounter, never on top of it.
  const left = g.portrait ? r.x : g.world.heroX + g.world.encounterGap(e.id) + 28, W = Math.min(r.x + r.w - left - 6, 300), H = Math.min(r.h - 6, done ? 96 : 156), x = Math.floor(left + (r.x + r.w - left - W) / 2), y = Math.floor(r.y + (r.h - H) / 2), cx = x + W / 2;
  if (g.portrait) backdrop(g, root, r); else ui.blocker(root, g.W, g.H, 0.2);
  ui.panel(root, x, y, W, H, 'gold');
  ui.text(root, cx, y + 11, e.name.toUpperCase(), { color: 'Y', ox: 0.5 });
  ui.text(root, cx, y + 30, done ?? e.text, { ox: 0.5, align: 1, width: W - 24, color: done ? 'H' : '6' });
  if (done) { ui.button(root, { id: 'leave', x: cx - 55, y: y + H - 38, w: 110, h: 28, label: 'ONWARD', style: 'green', key: ['SPACE', 'ENTER'], onClick: () => g.leave() }); return {}; }
  const h = 40, y0 = y + H - 10 - e.options.length * (h + 4);
  e.options.forEach((o, i) => {
    const ok = run.coins >= (o.coins ?? 0);
    ui.button(root, { id: `option${i}`, x: x + 8, y: y0 + i * (h + 4), w: W - 16, h, label: o.label, sub: o.desc, style: i ? 'purple' : 'blue', key: String(i + 1), enabled: ok, onClick: () => { const before = run.coins; R.chooseEvent(run, i); sfx(run.coins > before ? 'coin' : 'reward'); g.world.encounterUsed(e.options[i].still); g.changed(); g.refresh(); } });
  });
  return {};
}

export function shopPanel(g: GameScene, root: Box): Panel {
  const { ui, run } = g; ui.blocker(root, g.W, g.H, g.portrait ? 0.2 : 0.6);
  const slots = run.shop!.slots, cols = g.portrait ? 2 : 4, stall = g.portrait ? 0 : 50, W = Math.min(g.W - 6, g.portrait ? 300 : 510), cells = slots.length + 2, rows = Math.ceil(cells / cols), H = Math.min(g.H - 30, 30 + rows * (g.portrait ? 65 : 72) + 30);
  const x = Math.floor((g.W - W) / 2), y = g.portrait ? g.H - H - 3 : Math.floor(27 + (g.H - 29 - H) / 2), cw = Math.floor((W - 12 - stall) / cols) - 3, ch = Math.floor((H - 22 - 30) / rows) - 3;
  ui.panel(root, x, y, W, H, 'gold'); ui.text(root, x + W / 2, y + 9, 'WANDERING SHOP', { color: 'Y', ox: 0.5 });
  // The trader minds the stall inside the panel, because in landscape the panel covers the road.
  let keeper: Phaser.GameObjects.Sprite | null = null;
  if (stall) {
    const sh = H - 52; ui.panel(root, x + 7, y + 20, stall - 3, sh - 3, 'dark'); ui.img(root, x + 8, y + 21, 'e_shop').setFrame('awning').setDisplayOrigin(0, 0); ui.rect(root, x + 10, y + 20 + sh - 9, stall - 9, 3, 'c');
    keeper = ui.s.add.sprite(x + 14, y + 20 + sh - 7, 'e_shop', 0).setDisplayOrigin(0, 78).setCrop(0, 0, 32, 80); root.add(keeper); keeper.play('e_shop_greet').chain('e_shop_idle');
  }
  let replacing = -1; const body = ui.box(root);
  function buy(i: number, slot = -1): void {
    const s = slots[i]; if (slot < 0 && s.option && !s.sold && run.coins >= s.price && R.needsReplace(run, s.option)) { replacing = i; draw(); return; }
    if (!R.buy(run, i, slot)) { sfx('deny'); return; } sfx('coin'); sfx('gild'); keeper?.play('e_shop_greet').chain('e_shop_idle'); g.world.encounterPlay('greet', 'idle'); g.changed(); replacing = -1; draw();
  }
  function cell(k: number, id: string, icon: string, name: string, desc: string, price: number, ok: boolean, sold: boolean, fn: () => void): void {
    const cx = x + 7 + stall + (k % cols) * (cw + 3), cy = y + 20 + Math.floor(k / cols) * (ch + 3), c = ui.box(body, cx, cy), bg = ui.panel(c, 0, 0, cw, ch, sold ? 'dark' : 'card');
    const big = icon.startsWith('s_');
    ui.img(c, 5, big ? 3 : 6, icon).setAlpha(sold ? 0.3 : 1); ui.text(c, big ? 31 : 24, 6, name, { color: sold ? '3' : 'Y', width: cw - 34 });
    if (sold) { ui.text(c, cw / 2, ch / 2 + 4, 'SOLD', { color: '3', ox: 0.5 }); return; }
    ui.text(c, 6, 27, desc, { width: cw - 10, color: '6' });
    const pt = ui.text(c, cw - 6, ch - 13, String(price), { color: ok ? 'Y' : 's', ox: 1 }); ui.img(c, pt.x - 9, ch - 13, 'coin');
    bg.setInteractive({ useHandCursor: true }).on('pointerup', fn);
    ui.buttons.push({ id, box: c, o: { id, x: cx, y: cy, w: cw, h: ch, key: String(k + 1), onClick: fn }, layer: ui.layerOf(c), enabled: ok, trigger: fn });
  }
  function draw(): void {
    body.removeAll(true);
    if (replacing >= 0) {
      ui.text(body, x + W / 2, y + 40, 'REPLACE WHICH ABILITY?', { color: '7', ox: 0.5 }); const w = Math.floor((W - 24) / 3) - 4;
      run.abilities.forEach((a, i) => ui.button(body, { id: `replace${i}`, x: x + 12 + i * (w + 6), y: y + 56, w, h: 54, icon: `i_${a.id}`, sub: ABILITIES[a.id].name.split(' ')[0], style: 'red', key: String(i + 1), onClick: () => buy(replacing, i) }));
      ui.button(body, { id: 'back', x: x + W / 2 - 40, y: y + H - 30, w: 80, h: 24, label: 'BACK', style: 'grey', key: 'ESCAPE', onClick: () => { replacing = -1; draw(); } }); return;
    }
    slots.forEach((s, i) => {
      const d = s.option ? describe(s.option, run) : null, ok = !s.sold && run.coins >= s.price && !(s.symbol && run.strip.length >= B.strip.max);
      const desc = d ? (s.option!.kind === 'ability' ? `${d.tag}  ${d.lines[1] ?? ''}` : d.lines.join('\n')) : s.symbol ? 'Add to reels' : `Heal ${Math.round(s.heal! * 100)}% HP`;
      cell(i, `buy${i}`, s.option ? iconOf(s.option) : s.symbol ? `s_${s.symbol}` : 'i_stew', d?.name ?? (s.symbol ? SYMBOLS[s.symbol].name : 'Hot Meal'), desc, s.price, ok, s.sold, () => buy(i));
    });
    (['remove', 'gild'] as const).forEach((k, j) => { const p = R.servicePrice(run, k), ok = run.coins >= p && R.canEditStrip(run, k); cell(slots.length + j, `svc_${k}`, k === 'gild' ? 'i_anvil' : 'i_ui_remove', k === 'gild' ? 'Gild' : 'Remove', k === 'gild' ? 'Turn a symbol gold' : 'Take a symbol off', p, ok, false, () => { if (R.buyService(run, k)) { g.changed(); g.refresh(); } else sfx('deny'); }); });
    ui.button(body, { id: 'leave', x: x + W / 2 - 50, y: y + H - 29, w: 100, h: 25, label: 'LEAVE', style: 'green', key: ['SPACE', 'ENTER'], onClick: () => g.leave() });
  }
  draw();
  return {};
}

/** Stats, items, relics and reels. Used in portrait below the fight and in the build window. */
export function drawBuild(g: GameScene, p: Box, r: Rect, showReels = true): void {
  const { ui, run } = g, s = run.stats;
  const stat: [string, string][] = [['Attack', totalAtk(s).toFixed(1).replace('.0', '')], ['Speed', `${(1 / attackInterval(s)).toFixed(2)}/s`], ['Crit', `${Math.round(s.crit)}%`], ['Armor', `${Math.round(s.armor)}`], ['Ability', `+${Math.round(s.ap)}%`], ['Dodge', `${Math.round(s.dodge)}%`]];
  const cw = Math.floor(r.w / 3); let y = r.y;
  stat.forEach(([a, b], i) => { const x = r.x + (i % 3) * cw, yy = y + Math.floor(i / 3) * 11; ui.text(p, x, yy, a, { color: '4' }); ui.text(p, x + cw - 6, yy, b, { ox: 1 }); });
  y += 25;
  const extra = ([['lifesteal', '% lifesteal'], ['poison', ' poison'], ['regen', ' HP/s'], ['thorns', ' thorns'], ['multi', '% double strike'], ['startShield', ' shield'], ['stunHit', '% stun'], ['luck', '% luck'], ['cdr', '% cooldown']] as const).filter(([k]) => s[k] > 0).map(([k, l]) => `${Math.round(s[k] * 10) / 10}${l}`);
  if (extra.length && r.h > 90) { const t = ui.text(p, r.x, y, extra.join('  '), { color: 'V', width: r.w }); y += t.height + 4; }
  const icons = [...run.relics.map((k) => [k, 0] as const), ...run.items.map((i) => [i.id, i.n] as const)], per = Math.floor(r.w / 20);
  icons.forEach(([k, n], i) => { const x = r.x + (i % per) * 20, yy = y + Math.floor(i / per) * 19; if (yy + 17 > r.y + r.h) return; ui.img(p, x, yy, `i_${k}`); if (n > 1) ui.text(p, x + 11, yy + 8, String(n), { outline: true }); });
  y += Math.ceil(icons.length / per) * 19 + 5;
  if (showReels) { const pc = Math.floor(r.w / 25); [...run.strip].sort((a, b) => a.id.localeCompare(b.id)).forEach((x, i) => { const yy = y + Math.floor(i / pc) * 25; if (yy + 24 <= r.y + r.h) ui.img(p, r.x + (i % pc) * 25, yy, (x.gold ? 'g_' : 's_') + x.id); }); }
}

export function buildPanel(g: GameScene, root: Box, close: () => void): Panel {
  const { ui, run } = g, W = Math.min(g.W - 8, 320), H = Math.min(g.H - 10, g.portrait ? 360 : 212), x = Math.floor((g.W - W) / 2), y = Math.floor((g.H - H) / 2);
  ui.blocker(root, g.W, g.H, 0.7); ui.panel(root, x, y, W, H, 'gold'); ui.text(root, x + W / 2, y + 9, 'YOUR BUILD', { color: 'Y', ox: 0.5 });
  const body = ui.box(root); let detail = false;
  const draw = () => {
    body.removeAll(true);
    if (!detail) drawBuild(g, body, { x: x + 11, y: y + 23, w: W - 22, h: H - 58 });
    else {
      const lines = [...run.abilities.map((a) => `${ABILITIES[a.id].name} LV${a.lvl}: ${cooldown(a.id, run.stats).toFixed(1)}s`), ...run.relics.map((k) => `${RELIC[k].name}: ${RELIC[k].desc}`), ...run.items.map((i) => `${ITEM[i.id].name} x${i.n}: ${modsText(scaleMods(ITEM[i.id].mods!, i.power)).join(', ')}`)];
      let yy = y + 23; for (const l of lines) { const t = ui.text(body, x + 11, yy, l, { width: W - 22, color: '6' }); yy += t.height + 2; if (yy > y + H - 36) { t.setText('...'); break; } }
    }
    ui.button(body, { id: 'detail', x: x + 10, y: y + H - 30, w: 84, h: 24, label: detail ? 'OVERVIEW' : 'DETAILS', style: 'purple', key: 'D', onClick: () => { detail = !detail; draw(); } });
    ui.button(body, { id: 'closeBuild', x: x + W - 94, y: y + H - 30, w: 84, h: 24, label: 'CLOSE', style: 'green', key: ['ESCAPE', 'B', 'SPACE'], onClick: close });
  };
  draw(); return {};
}

type Settings = GameScene['meta']['settings'];
const VOL_ROW = 24;
/** Sound and music, each with a mute button and a volume slider. */
export function volumeRows(ui: GameScene['ui'], root: Box, x: number, y: number, w: number, set: Settings, changed: () => void): void {
  ([['sfx', 'sfxVol', 'i_ui_sound', 'M', 'V'], ['music', 'musicVol', 'i_ui_music', 'N', 'q']] as const).forEach(([on, vol, icon, key, color], i) => {
    const yy = y + i * VOL_ROW, holder = ui.box(root), num = ui.text(root, x + w, yy + 8, '', { color: '6' });
    const paint = () => {
      const live = set[on] && set[vol] > 0; holder.removeAll(true);
      ui.button(holder, { id: on, x, y: yy, w: 30, h: 22, icon: live ? icon : on === 'sfx' ? 'i_ui_mute' : 'i_ui_nomusic', style: live ? 'blue' : 'grey', key, onClick: () => { if (live) set[on] = false; else { set[on] = true; set[vol] ||= 5; } changed(); paint(); } });
      bar(set[vol], !live); num.setText(live ? String(set[vol]) : 'OFF').setTint(col(live ? '7' : '4')); num.x = x + w - num.width;
    };
    const bar = ui.slider(root, { id: vol, x: x + 33, y: yy, w: w - 33 - 22, h: 21, value: set[vol], max: VOL_MAX, color, onChange: (v) => { set[vol] = v; set[on] = v > 0; changed(); paint(); if (on === 'sfx') sfx('coin'); } });
    paint();
  });
}
/** Title screen sound settings. */
export function soundPanel(ui: GameScene['ui'], root: Box, W0: number, H0: number, set: Settings, changed: () => void, close: () => void): void {
  const W = 190, H = 112, x = Math.floor((W0 - W) / 2), y = Math.floor((H0 - H) / 2); ui.blocker(root, W0, H0, 0.7); ui.panel(root, x, y, W, H, 'gold'); ui.text(root, x + W / 2, y + 10, 'SOUND', { color: 'Y', ox: 0.5 });
  volumeRows(ui, root, x + 12, y + 25, W - 24, set, changed);
  ui.button(root, { id: 'closeSound', x: x + W / 2 - 45, y: y + H - 34, w: 90, h: 25, label: 'DONE', style: 'green', key: ['ESCAPE', 'SPACE', 'ENTER'], onClick: close });
}

export function pausePanel(g: GameScene, root: Box, o: { resume: () => void; build: () => void; help: () => void; title: () => void; abandon: () => void }): Panel {
  const { ui, meta, run } = g, W = 176, H = 206, x = Math.floor((g.W - W) / 2), y = Math.floor((g.H - H) / 2), set = meta.settings;
  ui.blocker(root, g.W, g.H, 0.75); ui.panel(root, x, y, W, H, 'gold'); ui.text(root, x + W / 2, y + 9, 'PAUSED', { color: 'Y', ox: 0.5 });
  ui.text(root, x + W / 2, y + 20, `Seed ${run.seed}`, { color: '4', ox: 0.5 });
  const body = ui.box(root); let sure = false;
  const draw = () => {
    body.removeAll(true); const bx = x + 12, w = W - 24, hw = w / 2 - 2; let yy = y + 32;
    ui.button(body, { id: 'resume', x: bx, y: yy, w, h: 28, label: 'RESUME', style: 'green', key: ['ESCAPE', 'P', 'SPACE'], onClick: o.resume }); yy += 31;
    volumeRows(ui, body, bx, yy, w, set, () => g.audioChanged()); yy += 2 * VOL_ROW + 1;
    ui.button(body, { id: 'build', x: bx, y: yy, w: hw, h: 26, label: 'BUILD', style: 'purple', key: 'B', onClick: o.build }); ui.button(body, { id: 'help', x: bx + hw + 4, y: yy, w: hw, h: 26, label: 'HELP', style: 'purple', key: 'H', onClick: o.help }); yy += 29;
    ui.button(body, { id: 'title', x: bx, y: yy, w, h: 26, label: 'SAVE AND QUIT', style: 'blue', onClick: o.title }); yy += 29;
    ui.button(body, { id: 'abandon', x: bx, y: yy, w, h: 24, label: sure ? 'TAP AGAIN TO END RUN' : 'ABANDON RUN', style: sure ? 'red' : 'grey', color: '6', onClick: () => { if (sure) o.abandon(); else { sure = true; draw(); } } });
  };
  draw(); return {};
}

export const HELP = [
  ['FIGHT', 'You attack by yourself. Tap abilities when they glow. When an enemy flashes with a "!", a stun breaks its heavy attack and a shield soaks it.'],
  ['SPIN', 'Every win brings the slot machine. Two alike: pick an item. Three alike: a much stronger one. Every other symbol still pays a little.'],
  ['LOCK', 'Hold up to two reels and pay to re-spin the rest. The bulbs on top fill with bad luck. When all are lit, three of a kind is certain.'],
  ['SHAPE', 'All three reels share one strip. Add, remove or gild one symbol per stop. More of one symbol means more matches.'],
];
export function helpPanel(ui: GameScene['ui'], root: Box, W0: number, H0: number, close: () => void): Panel {
  const W = Math.min(W0 - 8, 340), portrait = H0 > W0, x = Math.floor((W0 - W) / 2); ui.blocker(root, W0, H0, 0.8);
  const c = ui.box(root, x, 0); let y = 26; const icons = ['i_ironsword', 's_coin', 'i_padlock', 's_tome'];
  const bg = ui.box(c); ui.text(c, W / 2, 10, 'HOW TO PLAY', { color: 'Y', ox: 0.5 });
  HELP.forEach(([t, d], i) => { ui.img(c, icons[i][0] === 's' ? 9 : 13, y, icons[i]); ui.text(c, 40, y, t, { color: 'y' }); const b = ui.text(c, 40, y + 11, d, { width: W - 52, color: '6' }); y += Math.max(30, b.height + 17); });
  if (!portrait) { ui.text(c, 40, y, 'Keys: 1-3 ability or lock, SPACE main button, R re-spin, E reels, P pause', { color: '4', width: W - 52 }); y += 22; }
  ui.button(c, { id: 'closeHelp', x: W / 2 - 50, y, w: 100, h: 26, label: 'GOT IT', style: 'green', key: ['SPACE', 'ENTER', 'ESCAPE'], onClick: close });
  ui.panel(bg, 0, 0, W, y + 34, 'gold'); c.y = Math.max(0, Math.floor((H0 - y - 34) / 2)); return {};
}

export function endPanel(g: GameScene, root: Box, bank: { chips: number; unlocks: string[] }): Panel {
  const { ui, run, meta } = g, won = run.phase === 'won', W = Math.min(g.W - 8, 300), H = Math.min(g.H - 6, g.portrait ? 270 : 214), x = Math.floor((g.W - W) / 2), y = Math.floor((g.H - H) / 2), cx = x + W / 2, t = run.tally;
  ui.blocker(root, g.W, g.H, 0.6); ui.panel(root, x, y, W, H, 'gold');
  ui.text(root, cx, y + 11, won ? 'VICTORY!' : 'YOU DIED', { size: 2, color: won ? 'Y' : 's', outline: true, ox: 0.5 });
  ui.text(root, cx, y + 32, won ? 'The house loses. The vault is yours.' : `Fell in the ${AREAS[run.area].name}, stop ${run.node + 1}`, { color: '6', ox: 0.5 });
  const rows: [string, string][] = [['Enemies', `${t.kills}`], ['Spins', `${t.spins}`], ['Jackpots', `${t.triples}`], ['Coins', `${t.coins}`], ['Best hit', `${t.bestHit}`], ['Time', `${Math.floor((t.real ?? t.seconds) / 60)}:${String(Math.floor((t.real ?? t.seconds) % 60)).padStart(2, '0')}`]];
  rows.forEach(([a, b], i) => { const cw = (W - 24 - 24) / 2, xx = x + 12 + (i % 2) * (cw + 24), yy = y + 48 + Math.floor(i / 2) * 13; ui.text(root, xx, yy, a, { color: '4' }); ui.text(root, xx + cw, yy, b, { ox: 1 }); });
  // Unlock track.
  const next = UNLOCKS.find((u) => meta.chips < u.chips), yb = y + 94;
  ui.text(root, x + 12, yb, `+${bank.chips} chips`, { color: 'Y' }); ui.text(root, x + W - 12, yb, next ? `${meta.chips}/${next.chips}` : 'All unlocked', { ox: 1, color: '6' });
  ui.rect(root, x + 12, yb + 12, W - 24, 6, '0'); const k = next ? meta.chips / next.chips : 1, bar = ui.rect(root, x + 13, yb + 13, 1, 4, 'y'); ui.s.tweens.add({ targets: bar, displayWidth: Math.max(1, (W - 26) * Math.max(0, k)), duration: 900, delay: 300, ease: 'Cubic.out' });
  const got = UNLOCKS.filter((u) => bank.unlocks.includes(u.id));
  if (got.length) { got.slice(0, 4).forEach((u, i) => { const a = ui.text(root, x + 12, yb + 23 + i * 12, u.name, { color: 'H' }); ui.text(root, Math.max(a.x + a.width + 6, x + 88), a.y, u.desc, { color: '5' }); }); ui.s.time.delayedCall(900, () => sfx('unlock')); } else if (next) ui.text(root, cx, yb + 25, `Next: ${next.name}. ${next.desc}`, { color: '5', ox: 0.5, width: W - 16, align: 1 });
  const bw = Math.floor((W - 30) / 2);
  ui.button(root, { id: 'again', x: x + 12, y: y + H - 40, w: bw, h: 30, label: 'NEW RUN', style: 'green', key: ['SPACE', 'ENTER'], onClick: () => g.newRun() });
  ui.button(root, { id: 'toTitle', x: x + 18 + bw, y: y + H - 40, w: bw, h: 30, label: 'TITLE', style: 'purple', key: 'ESCAPE', onClick: () => g.toTitle() });
  return {};
}

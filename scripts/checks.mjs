// Focused browser checks: save and resume, rotation, keyboard play, mute, damaged saves, end screens.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire('/opt/')('playwright');
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const url = `file://${resolve('play/slot-dungeon.html')}?seed=11`, results = [];
// A few windows at a time: too many at once slows the game itself and causes false timeouts.
let free = 7; const queue = [];
async function check(name, opts, fn) {
  if (free > 0) free--; else await new Promise((r) => queue.push(r));
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const t = {
    page, state: () => page.evaluate(() => window.__sd.state()), ids: async () => (await page.evaluate(() => window.__sd.buttons())).filter((b) => b.enabled).map((b) => b.id),
    open: async () => { await page.goto(url); await page.waitForFunction(() => window.__sd?.scene() === 'title'); await page.waitForTimeout(250); },
    click: async (id) => { const b = (await page.evaluate(() => window.__sd.buttons())).find((x) => x.id === id && x.enabled); if (!b) throw new Error(`no button ${id}`); await page.mouse.click(b.x, b.y); await page.waitForTimeout(200); },
    until: (f, ms = 25000) => page.waitForFunction(f, null, { timeout: ms }), ok: (c, m) => { if (!c) throw new Error(m); },
    run: (o) => page.evaluate((o) => { const g = window.__sd.game.scene.getScene('game'), { stats, ...r } = o; Object.assign(g.run, r); Object.assign(g.run.stats, stats ?? {}); g.scene.restart({ run: g.run }); }, o),
    shot: (k) => page.screenshot({ path: `shots/check-${k}.png` }),
  };
  try { await t.open(); await fn(t); if (errors.length) throw new Error(errors[0]); results.push(`ok    ${name}`); } catch (e) { results.push(`FAIL  ${name}: ${String(e.message).split('\n')[0]}`); await t.shot('fail').catch(() => {}); }
  await ctx.close(); const next = queue.shift(); if (next) next(); else free++;
}
const desk = { viewport: { width: 1280, height: 720 } }, phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 };
const wide = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, tiny = { viewport: { width: 800, height: 450 } };
const ENC = ['fountain', 'chest', 'smith', 'gambler', 'altar', 'tinker', 'library', 'token'];
const meetAll = (label, size, ids, area) => check(`encounters are walked up to (${label})`, size, async (t) => {
  await t.click('newrun');
  for (const id of ids) {
    const shop = id === 'shop'; await t.run({ area, node: shop ? 5 : 2, phase: 'walk', hp: 50, coins: 90, event: null, shop: null, rewards: [], picks: [], seenEvents: ENC.filter((x) => x !== id) });
    await t.until(() => window.__sd.state()?.meet === 'walk', 8000); await t.page.waitForTimeout(150); const a = await t.state(), b = await t.ids(); t.ok(a.phase === (shop ? 'shop' : 'event') && a.encounter === id && !b.includes('leave') && !b.includes('option1'), `${id}: panel opened before the meeting`);
    await t.until(() => window.__sd.state().meet === 'greet', 6000); await t.page.waitForTimeout(350); await t.shot(`enc-${label}-${id}-1`);
    await t.until(() => window.__sd.state().meet === 'off', 4000); await t.page.waitForTimeout(250); await t.shot(`enc-${label}-${id}-2`);
    if (!shop) { await t.click('option1'); await t.page.waitForTimeout(150); await t.shot(`enc-${label}-${id}-3`); }
  }
});
const strong = { stats: { atk: 400, maxHp: 900 }, hp: 900 };
await Promise.all([
  meetAll('desk', desk, ['shop', 'fountain', 'chest', 'smith', 'gambler'], 0), meetAll('phone', phone, ['shop', 'altar', 'tinker', 'library', 'token'], 1), meetAll('wide', wide, ['shop', 'altar', 'library'], 2), meetAll('tiny', tiny, ['shop', 'chest', 'token', 'altar'], 0),
  check('reload in a slot stop resumes the same result', desk, async (t) => {
    await t.click('newrun'); await t.run(strong); await t.until(() => window.__sd.state()?.phase === 'slot'); await t.page.waitForTimeout(500);
    await t.click('spin'); const stops = () => t.page.evaluate(() => JSON.parse(localStorage['slotdungeon.run']).slot.stops.join()); const a = await stops(), s = await t.state();
    await t.page.reload(); await t.until(() => window.__sd?.scene() === 'title'); await t.page.waitForTimeout(250); await t.click('continue'); await t.page.waitForTimeout(400);
    const b = await t.state(); t.ok((await stops()) === a && b.phase === 'slot' && b.slot === 'open' && b.coins === s.coins, 'state changed over reload'); await t.click('take');
  }),
  check('reload in a fight restarts that fight', desk, async (t) => {
    await t.click('newrun'); await t.until(() => window.__sd.state()?.time > 3); await t.page.reload(); await t.until(() => window.__sd?.scene() === 'title'); await t.page.waitForTimeout(250); await t.click('continue'); await t.page.waitForTimeout(600);
    const s = await t.state(); t.ok(s.phase === 'fight' && s.hp === 100 && s.node === 0, JSON.stringify(s));
  }),
  check('rotation during fight, spin and pause', phone, async (t) => {
    const turn = async (land) => { await t.page.setViewportSize(land ? { width: 844, height: 390 } : { width: 390, height: 844 }); await t.page.waitForTimeout(350); };
    await t.click('newrun'); await t.until(() => window.__sd.state()?.time > 4); await turn(true); await t.shot('rotated-fight'); t.ok((await t.ids()).includes('auto'), 'fight controls missing'); await turn(false);
    await t.click('pause'); await turn(true); t.ok((await t.ids()).includes('resume'), 'pause menu lost'); await t.click('resume');
    await t.run({ ...strong, phase: 'walk' }); await t.until(() => window.__sd.state()?.phase === 'slot'); await t.page.waitForTimeout(500); await t.click('spin'); await turn(false); await t.shot('rotated-spin'); t.ok((await t.ids()).some((i) => ['take', 'skip'].includes(i)), 'slot controls missing');
  }),
  check('keyboard only: start, fight, spin, take, leave', desk, async (t) => {
    const k = async (x, ms = 250) => { await t.page.keyboard.press(x); await t.page.waitForTimeout(ms); };
    await k('Space', 600); await t.run(strong); await t.until(() => window.__sd.state()?.phase === 'fight'); await k('f'); await k('1'); await t.until(() => window.__sd.state()?.phase === 'slot'); await t.page.waitForTimeout(500);
    await k('Space'); await k('Space', 400); t.ok((await t.state()).slot === 'open', 'space did not spin'); await k('1'); await k('r', 150); await k('Space', 300);
    for (let i = 0; i < 14 && (await t.state()).phase === 'slot'; i++) { const s = await t.state(); await k(s.rewards ? '1' : 'Space', 500); }
    t.ok((await t.state()).phase !== 'slot', 'could not leave by keyboard');
  }),
  ...[['desk', desk], ['phone', phone], ['tiny', tiny]].map(([n, size]) => check(`volume sliders: tap, drag, mute, persist (${n})`, size, async (t) => {
    const set = () => t.page.evaluate(() => JSON.parse(localStorage['slotdungeon.meta']).settings), box = async (id) => (await t.page.evaluate(() => window.__sd.buttons())).find((b) => b.id === id);
    const unit = t.page.viewportSize().width / (await t.page.evaluate(() => window.__sd.game.scale.width));
    await t.click('sound'); let b = await box('sfxVol'); const half = 48 * unit; await t.page.mouse.click(b.x - half * 0.5, b.y); let s = await set(); t.ok(s.sfx && s.sfxVol >= 1 && s.sfxVol <= 4, `tap gave ${s.sfxVol}`);
    b = await box('musicVol'); await t.page.mouse.move(b.x, b.y); await t.page.mouse.down(); await t.page.mouse.move(b.x + half * 0.5, b.y, { steps: 4 }); const mid = (await set()).musicVol; await t.page.mouse.move(b.x + half * 3, b.y + 40, { steps: 5 }); t.ok(mid > 5 && (await set()).musicVol === 10, 'drag up'); await t.page.mouse.move(b.x - half * 3, b.y, { steps: 8 }); await t.page.mouse.up(); s = await set(); t.ok(s.musicVol === 0 && !s.music, 'drag to zero should mute'); await t.shot(`sound-${n}`);
    await t.click('closeSound'); await t.page.reload(); await t.until(() => window.__sd?.scene() === 'title'); await t.page.waitForTimeout(250); t.ok((await set()).sfxVol === s.sfxVol, 'not saved');
    await t.click('newrun'); await t.click('pause'); await t.click('music'); s = await set(); t.ok(s.music && s.musicVol === 5, 'unmute from zero'); await t.click('sfx'); s = await set(); t.ok(!s.sfx && s.sfxVol > 0, 'mute keeps the level'); await t.shot(`pause-${n}`); await t.click('resume');
  })),
  ...[['desk', desk], ['phone', phone], ['tiny', tiny], ['wide', wide]].map(([n, size]) => check(`reel list never covers the buttons (${n})`, size, async (t) => {
    await t.click('newrun'); const ids = ['sword', 'shield', 'tome', 'heart', 'relic', 'coin', 'wild', 'dagger', 'skull'], at = (k) => ({ id: ids[k % 9], gold: k >= 9 });
    for (const kinds of [9, 16]) {
      await t.run({ strip: Array.from({ length: 16 }, (_, i) => at(i % kinds)), phase: 'slot', coins: 200, slot: { free: 0, extra: 1, respins: 0, freeRespins: 0, stops: [0, 0, 1], locks: [false, false, false], result: 'open', nudged: -1, guaranteed: false, edited: false, offers: ['sword', 'tome', 'heart'] } });
      await t.page.waitForTimeout(900); await t.shot(`reels-${n}-${kinds}`);
      const o = await t.page.evaluate(() => { const g = window.__sd.game.scene.getScene('game'), B = g.ui.live().filter((b) => ['respin', 'take', 'lock0', 'lock2'].includes(b.id)).map((b) => { const m = b.box.getWorldTransformMatrix(); return { id: b.id, x: m.tx, y: m.ty, w: b.o.w, h: b.o.h }; }); const P = g.panelBox.list.filter((x) => /^(p_stone|s_|g_)/.test(x.texture?.key ?? '') && x.height < g.H * 0.5 - 1).map((x) => ({ k: x.texture.key, x: x.x - x.displayOriginX, y: x.y - x.displayOriginY, w: x.width, h: x.height })); return { n: P.filter((q) => !q.k.startsWith('p_')).length, B: B.length, hit: P.flatMap((q) => B.filter((b) => q.x < b.x + b.w && b.x < q.x + q.w && q.y < b.y + b.h && b.y < q.y + q.h).map((b) => `${q.k} over ${b.id}`)), off: P.filter((q) => q.x < 0 || q.y < 0 || q.x + q.w > g.W || q.y + q.h > g.H).map((q) => q.k) }; });
      const tip = await t.page.evaluate(() => { const g = window.__sd.game.scene.getScene('game'), b = g.toast?.list?.[0]; return b && !g.portrait ? b.y - b.displayOriginY : 999; }), end = await t.page.evaluate(() => { const g = window.__sd.game.scene.getScene('game'), b = g.ui.live().find((x) => x.id === 'take'); return b.box.getWorldTransformMatrix().ty + b.o.h; }); t.ok(tip >= end, `tip at ${tip} covers buttons ending at ${end}`);
      t.ok(o.B === 4 && o.n === kinds && !o.hit.length && !o.off.length, `${kinds} kinds: ${JSON.stringify(o)}`);
    }
  })),
  check('damaged save data is ignored', desk, async (t) => { await t.page.evaluate(() => { localStorage['slotdungeon.meta'] = '{bad'; localStorage['slotdungeon.run'] = '{"v":1}'; }); await t.page.reload(); await t.until(() => window.__sd?.scene() === 'title'); await t.page.waitForTimeout(250); t.ok((await t.ids()).includes('newrun') && !(await t.ids()).includes('continue'), 'broken save offered'); }),
  check('final boss, win screen, chips and unlocks', phone, async (t) => {
    await t.click('newrun'); await t.run({ ...strong, area: 2, node: 7, tally: { kills: 40, spins: 30, triples: 5, coins: 800, bestHit: 0, seconds: 0, nodes: 23, bosses: 2 } }); await t.until(() => window.__sd.state()?.phase === 'won', 40000); await t.page.waitForTimeout(1500); await t.shot('won');
    const m = await t.page.evaluate(() => JSON.parse(localStorage['slotdungeon.meta'])); t.ok(m.wins === 1 && m.chips === 24 + 18 + 15, `chips ${m.chips}`); await t.click('toTitle'); await t.page.waitForTimeout(400); await t.shot('unlocked-title'); t.ok((await t.ids()).includes('next'), 'loadout picker missing'); await t.click('next'); await t.click('newrun'); await t.until(() => window.__sd.state()?.time > 4); await t.shot('rogue');
  }),
  check('death ends the run and clears the save', desk, async (t) => { await t.click('newrun'); await t.run({ hp: 1 }); await t.until(() => window.__sd.state()?.phase === 'dead', 40000); await t.page.waitForTimeout(1500); await t.shot('dead'); t.ok(await t.page.evaluate(() => !localStorage['slotdungeon.run']), 'save kept'); await t.click('again'); await t.page.waitForTimeout(500); t.ok((await t.state()).phase === 'walk', 'no new run'); }),
  check('impatient clicking through 12 spins', desk, async (t) => {
    await t.click('newrun'); await t.run(strong); await t.until(() => window.__sd.state()?.phase === 'slot'); await t.page.waitForTimeout(500);
    for (let i = 0; i < 12; i++) { await t.page.evaluate(() => { const r = window.__sd.game.scene.getScene('game').run; r.slot.free = 1; r.stats.luck = 60; r.coins = 500; }); for (let k = 0; k < 40; k++) { const ids = await t.ids(), id = ['skip', 'respin', 'take', 'card0', 'skipReward'].find((x) => ids.includes(x) && (x !== 'respin' || k < 3)); if (!id) { if (ids.includes('spin')) break; await t.page.waitForTimeout(60); continue; } const b = (await t.page.evaluate(() => window.__sd.buttons())).find((x) => x.id === id); if (b) await t.page.mouse.click(b.x, b.y); await t.page.waitForTimeout(25); } if ((await t.ids()).includes('spin')) { const b = (await t.page.evaluate(() => window.__sd.buttons())).find((x) => x.id === 'spin'); await t.page.mouse.click(b.x, b.y); await t.page.waitForTimeout(40); } }
    t.ok((await t.page.evaluate(() => window.__sd.game.scene.getScene('game').run.tally.spins)) >= 12, 'spins did not happen');
  }),
  check('swapping characters leaves the background alone', desk, async (t) => {
    await t.page.evaluate(() => { const m = JSON.parse(localStorage['slotdungeon.meta'] ?? '{"v":1}'); m.v = 1; m.chips = 200; localStorage['slotdungeon.meta'] = JSON.stringify(m); }); await t.page.reload(); await t.until(() => window.__sd?.scene() === 'title'); await t.page.waitForTimeout(1500);
    const look = () => t.page.evaluate(() => { const w = window.__sd.game.scene.getScene('title').world; window.__w ??= w; return { same: window.__w === w, cam: w.cam, hero: w.hero.id, motes: w.motes.length }; });
    let a = await look(); const seen = new Set([a.hero]); await t.shot('swap-0');
    for (let i = 0; i < 9; i++) { await t.click('next'); const b = await look(); t.ok(b.same && b.cam >= a.cam && b.cam - a.cam < 60, `background jumped ${a.cam} to ${b.cam}`); seen.add(b.hero); a = b; }
    t.ok(seen.size === 3, 'heroes did not change'); await t.click('next'); await t.shot('swap-1'); await t.click('help'); await t.click('closeHelp'); await t.click('sound'); await t.click('closeSound'); const c = await look(); t.ok(c.same && c.cam >= a.cam, 'opening a window reset the background');
    await t.page.setViewportSize({ width: 1000, height: 640 }); await t.page.waitForTimeout(400); const d = await t.page.evaluate(() => window.__sd.game.scene.getScene('title').world.cam); t.ok(d >= c.cam, 'resize reset the scroll');
  }),
  check('abandon run', desk, async (t) => { await t.click('newrun'); await t.click('pause'); await t.click('abandon'); await t.click('abandon'); await t.page.waitForTimeout(500); t.ok((await t.state()).phase === 'dead', 'still alive'); }),
  check('full ability bar asks what to replace; free edit works', phone, async (t) => {
    await t.click('newrun'); const ab = [{ id: 'strike', lvl: 1 }, { id: 'frost', lvl: 1 }, { id: 'holy', lvl: 2 }];
    await t.run({ phase: 'event', event: { id: 'library', done: null }, abilities: ab, rewards: [{ title: 'CHOOSE ONE', tier: 'pair', picks: 1, options: [{ kind: 'ability', id: 'venom', levels: 1 }, { kind: 'ability', id: 'frost', levels: 1 }] }], picks: ['gild'] });
    await t.page.waitForTimeout(500); await t.shot('ability-reward'); await t.click('card0'); await t.shot('replace'); await t.click('replace2'); await t.page.waitForTimeout(200); await t.shot('free-gild'); await t.click('sym0');
    const r = await t.page.evaluate(() => JSON.parse(localStorage['slotdungeon.run'])); t.ok(r.abilities[2].id === 'venom' && r.strip[0].gold && !r.picks.length, 'not applied');
  }),
]);
await browser.close(); console.log(results.sort().join('\n')); process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);

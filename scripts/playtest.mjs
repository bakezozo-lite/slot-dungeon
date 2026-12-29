// Plays the built single-file game in headless Chromium with real clicks, at several screen sizes.
// Usage: node scripts/playtest.mjs [--runs desktop,portrait,...] [--secs 100] [--seed 7] [--boost]
// --boost makes the hero strong through the test hook, only to reach late areas quickly. Reported in the output.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const SIZES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  big: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  portrait: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  small: { viewport: { width: 375, height: 560 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  landscape: { viewport: { width: 844, height: 340 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
};
const names = arg('runs', 'desktop,portrait,landscape').split(','), secs = Number(arg('secs', 60)), seed = arg('seed', '7'), boost = process.argv.includes('--boost');
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
async function play(name) {
  const ctx = await browser.newContext(SIZES[name]), page = await ctx.newPage(), errors = [], seen = new Set(), log = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`file://${resolve('play/slot-dungeon.html')}?seed=${seed}`);
  await page.waitForFunction(() => window.__sd?.scene() === 'title', null, { timeout: 30000 }); await page.waitForTimeout(500);
  const shot = async (k, once = true) => { if (once && seen.has(k)) return; seen.add(k); await page.screenshot({ path: `shots/${name}-${k}.png` }); };
  const buttons = () => page.evaluate(() => window.__sd.buttons()), state = () => page.evaluate(() => window.__sd.state());
  const press = async (id) => { const b = (await buttons()).find((x) => x.id === id && x.enabled); if (!b) return false; if (SIZES[name].hasTouch) await page.touchscreen.tap(b.x, b.y); else await page.mouse.click(b.x, b.y); return true; };
  await shot('title'); await press('help'); await page.waitForTimeout(200); await shot('help'); await press('closeHelp'); await page.waitForTimeout(100);
  await press('newrun'); await page.waitForTimeout(600);
  // --from desktop:2-1,portrait:3-5 starts that window at area 2 stop 1, and so on.
  const from = (arg('from', '').split(',').find((x) => x.startsWith(`${name}:`)) ?? '').split(':')[1];
  if (from) { const [a, n] = from.split('-').map(Number); await page.evaluate(([a, n]) => { const g = window.__sd.game.scene.getScene('game'); Object.assign(g.run, { area: a - 1, node: n - 1, phase: 'walk' }); g.scene.restart({ run: g.run }); }, [a, n]); await page.waitForTimeout(400); log.push(`started at ${from}`); }
  if (boost) await page.evaluate(() => { const r = window.__sd.game.scene.getScene('game').run; Object.assign(r.stats, { atk: 60, maxHp: 900, armor: 40, luck: 20 }); r.hp = 900; r.coins = 300; });
  await press('speed');
  const t0 = Date.now(); let last = '', stuck = Date.now(), edits = 0, spins = 0, paused = false, n = 0;
  while (Date.now() - t0 < secs * 1000) {
    const s = await state(); if (!s) break; n++;
    const key = JSON.stringify([s.phase, s.area, s.node, s.rewards, s.picks, s.slot, s.coins, Math.round(s.hp), s.enemies, Math.round(s.time)]); if (key !== last) { last = key; stuck = Date.now(); } if (Date.now() - stuck > 25000) { errors.push(`STUCK in ${key}`); await shot('stuck'); break; }
    const bs = await buttons(), has = (id) => bs.some((b) => b.id === id && b.enabled), tag = `${s.area + 1}-${s.phase}`;
    if (s.phase === 'fight') { if (s.enemies && !paused && s.node === 1) { paused = true; await press('pause'); await page.waitForTimeout(150); await shot('pause'); await press('build'); await page.waitForTimeout(150); await shot('build'); await press('closeBuild'); await page.waitForTimeout(100); await press('resume'); } if (s.windup) await shot(`${tag}-windup`); if (s.enemies && s.time > 5) await shot(`${tag}${s.node === 7 ? '-boss' : ''}`); if (s.enemies && s.time > 9) await shot(`${tag}-late`); for (const a of ['ability0', 'ability1', 'ability2']) await press(a); }
    else if (s.phase === 'dead' || s.phase === 'won') { await page.waitForTimeout(1300); await shot(s.phase); log.push(`${s.phase} at area ${s.area + 1} stop ${s.node + 1}`); break; }
    else if (has('replace0')) { await shot('replace'); await press('replace0'); }
    else if (s.rewards) { await page.waitForTimeout(350); await shot(`${tag}-reward`); if (!(await press('card0'))) await press('skipReward'); }
    else if (s.picks) { await shot(`${tag}-pick`); const b = bs.find((x) => x.id.startsWith('sym')); if (b) await press(b.id); else await press('closeEdit'); }
    else if (s.phase === 'slot') {
      if (has('skip')) { if (s.party) { await page.waitForTimeout(350); await shot(`${tag}-jackpot`); } await shot(`${tag}-spinning`); if (++spins % 3 === 0) await press('skip'); }
      else if (has('take')) { await shot(`${tag}-result`); if (n % 2 && has('lock0') && has('respin')) { await press('lock0'); await page.waitForTimeout(80); await shot(`${tag}-locked`); await press('respin'); await page.waitForTimeout(100); } else await press('take'); }
      else if (has('offer0')) { await shot(`${tag}-edit`); if (edits % 3 === 1 && has('mode_remove')) { await press('mode_remove'); await page.waitForTimeout(100); await shot(`${tag}-remove`); const b = (await buttons()).find((x) => x.id.startsWith('sym')); await press(b.id); } else await press('offer0'); edits++; }
      else if (has('spin') && !has('go')) { await page.waitForTimeout(500); await shot(`${tag}-ready`); await press('spin'); }
      else if (has('reels')) { await shot(`${tag}-taken`); await press('reels'); }
      else await press('go');
    }
    else if (s.phase === 'event') { await shot(`${tag}`); if (!(await press('leave')) && !(await press('option0'))) await press('option1'); }
    else if (s.phase === 'shop') { await shot(`${tag}`); if (!(await press('buy0')) || n % 3 === 0) await press('leave'); }
    await page.waitForTimeout(110);
  }
  const s = await state(); await shot('end');
  if (name === names[0]) { const snd = await page.evaluate(async () => { const o = []; for (const n of window.__sd.SFX_NAMES) o.push([n, await window.__sd.renderSfx(n)]); return o; }); const bad = snd.filter(([, x]) => x.peak < 0.01 || x.peak > 1); log.push(`${snd.length} sounds rendered, silent or clipped: ${bad.map(([k, x]) => `${k} ${x.peak.toFixed(2)}`).join(', ') || 'none'}`); }
  const fps = await page.evaluate(() => Math.round(window.__sd.game.loop.actualFps));
  await ctx.close(); return { name, view: undefined, log, state: s, fps, errors: [...new Set(errors)] };
}
const out = await Promise.all(names.map(play)); await browser.close();
if (boost) console.log('NOTE: hero boosted for coverage');
for (const o of out) console.log(o.name, `fps~${o.fps}`, JSON.stringify(o.state), o.log.join('; '), o.errors.length ? `\n  ERRORS: ${o.errors.slice(0, 5).join('\n  ')}` : 'no console errors');
process.exit(out.some((o) => o.errors.length) ? 1 : 0);

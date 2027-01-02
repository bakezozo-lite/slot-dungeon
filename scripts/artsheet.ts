/** Writes contact sheets of the generated art to shots/ so it can be reviewed. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { Grid } from '../src/art/grid';

export function png(g: Grid, scale = 1, bg = [58, 49, 80]): Buffer {
  const W = g.w * scale, H = g.h * scale, src = g.rgba(), raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (Math.floor(y / scale) * g.w + Math.floor(x / scale)) * 4, o = y * (W * 3 + 1) + 1 + x * 3;
    for (let k = 0; k < 3; k++) raw[o + k] = src[i + 3] ? src[i + k] : bg[k];
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]); let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); const l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE((c ^ 0xffffffff) >>> 0); return Buffer.concat([l, b, e]); };
  const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync('shots', { recursive: true });
const what = process.argv.slice(2);
const want = (k: string) => !what.length || what.includes(k);
if (want('chars')) {
  const { CHARACTERS, frame, FRAME } = await import('../src/art/characters');
  const pick = [['idle', 0], ['walk', 1], ['walk', 4], ['attack', 1], ['attack', 3], ['hit', 1], ['death', 2], ['death', 4]] as const;
  for (const [name, size] of [['chars', FRAME], ['bosses', 80]] as const) {
    const ids = Object.keys(CHARACTERS).filter((c) => CHARACTERS[c].size === size), half = Math.ceil(ids.length / 2), two = size === FRAME;
    const g = new Grid(size * pick.length * (two ? 2 : 1), size * (two ? half : ids.length));
    ids.forEach((id, r) => pick.forEach(([a, f], c) => g.stamp(frame(id, a, f), (c + (two && r >= half ? pick.length : 0)) * size, (two ? r % half : r) * size)));
    writeFileSync(`shots/${name}.png`, png(g, 2));
  }
}
if (want('icons')) {
  const { ICONS, SYMBOL_ART } = await import('../src/art/icons');
  const names = Object.keys(ICONS), g = new Grid(12 * 20, Math.ceil(names.length / 12) * 20 + 30);
  Object.values(SYMBOL_ART).forEach((s, i) => g.stamp(s, i * 26, 2)); names.forEach((n, i) => g.stamp(ICONS[n], (i % 12) * 20 + 2, 30 + Math.floor(i / 12) * 20 + 2));
  writeFileSync('shots/icons.png', png(g, 4));
}
if (want('bg')) {
  const { BACKDROPS } = await import('../src/art/backdrops');
  const { hash } = await import('../src/art/grid'); void hash;
  const g = new Grid(320 * 3, 280);
  Object.keys(BACKDROPS).forEach((k, i) => { const b = BACKDROPS[k](); g.rect(i * 320, 0, 320, 280, b.sky).stamp(b.far, i * 320, 0).stamp(b.mid, i * 320, 0); for (let x = 0; x < 320; x += b.ground.w) g.stamp(b.ground, i * 320 + x, 220); });
  writeFileSync('shots/bg.png', png(g, 2));
}
if (want('encounters')) {
  const { ENCOUNTERS, encFrame } = await import('../src/art/encounters');
  const pick = [['idle', 0], ['idle', 3], ['greet', 1], ['greet', 3], ['used', 1]] as const, ids = Object.keys(ENCOUNTERS).filter((k) => k !== 'shop');
  const g = new Grid(48 * 10, 48 * 4 + 80);
  ids.forEach((id, i) => pick.forEach(([a, f], c) => g.stamp(encFrame(id, a, f), (c + (i % 2) * 5) * 48, Math.floor(i / 2) * 48)));
  pick.forEach(([a, f], c) => g.stamp(encFrame('shop', a, f), c * 80, 192)); writeFileSync('shots/encounters.png', png(g, 4));
}

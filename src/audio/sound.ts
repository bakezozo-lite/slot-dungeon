/** All sound is synthesised here with WebAudio. No files. */
type Wave = OscillatorType;
let ctx: AudioContext | null = null, master: GainNode, sfxBus: GainNode, musicBus: GainNode, noiseBuf: AudioBuffer;
/** Volumes run 0-10. The top of each scale is the bus gain at 10; 8 is the default mix. */
export interface AudioSettings { sfx: boolean; music: boolean; sfxVol: number; musicVol: number }
export const VOL_MAX = 10;
const TOP = { sfx: 1.4, music: 0.45 };
let on: AudioSettings = { sfx: true, music: true, sfxVol: 8, musicVol: 8 };
/** Loudness is heard logarithmically, so the steps are curved to sound even. */
const gain = (v: number, top: number): number => top * (Math.min(VOL_MAX, Math.max(0, v)) / VOL_MAX) ** 1.5;

export function initAudio(): void {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
  try { ctx = new AudioContext(); } catch { return; }
  wire(ctx);
}
function wire(c: BaseAudioContext): void {
  const comp = c.createDynamicsCompressor(); comp.connect(c.destination);
  master = c.createGain(); master.gain.value = 0.85; master.connect(comp);
  sfxBus = c.createGain(); sfxBus.connect(master); musicBus = c.createGain(); musicBus.connect(master);
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0); let seed = 1;
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
  setAudio(on);
}
/** Silence everything while the page is in the background. */
export function audioVisible(v: boolean): void { if (ctx) void (v ? ctx.resume() : ctx.suspend()); }
export function setAudio(s: AudioSettings): void {
  on = { sfx: s.sfx, music: s.music, sfxVol: s.sfxVol, musicVol: s.musicVol };
  if (sfxBus) { sfxBus.gain.value = on.sfx ? gain(on.sfxVol, TOP.sfx) : 0; musicBus.gain.value = on.music ? gain(on.musicVol, TOP.music) : 0; }
}

function tone(f: number, dur: number, o: { type?: Wave; to?: number; vol?: number; at?: number; attack?: number; bus?: GainNode } = {}): void {
  if (!ctx) return;
  const t = (o.at ?? 0) + ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain(), v = o.vol ?? 0.2;
  osc.type = o.type ?? 'square'; osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.attack ?? 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(o.bus ?? sfxBus); osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(dur: number, o: { f?: number; to?: number; q?: number; vol?: number; at?: number; type?: BiquadFilterType; bus?: GainNode } = {}): void {
  if (!ctx) return;
  const t = (o.at ?? 0) + ctx.currentTime, src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; src.loop = true; fl.type = o.type ?? 'bandpass'; fl.Q.value = o.q ?? 1; fl.frequency.setValueAtTime(o.f ?? 1000, t);
  if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(o.vol ?? 0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(o.bus ?? sfxBus); src.start(t, (t * 7.3) % 0.9); src.stop(t + dur + 0.02);
}
const note = (n: number) => 440 * 2 ** ((n - 69) / 12);
const arp = (ns: number[], gap: number, dur: number, type: Wave = 'square', vol = 0.16, at = 0) => ns.forEach((n, i) => tone(note(n), dur, { type, vol, at: at + i * gap }));

const FX = {
  click: () => tone(520, 0.05, { to: 700, vol: 0.12 }),
  deny: () => { tone(160, 0.12, { vol: 0.14 }); tone(120, 0.14, { vol: 0.14, at: 0.07 }); },
  swing: () => noise(0.09, { f: 2400, to: 700, vol: 0.3 }),
  hit: () => { noise(0.08, { f: 900, to: 200, vol: 0.32, type: 'lowpass' }); tone(190, 0.08, { to: 70, type: 'triangle', vol: 0.3 }); },
  crit: () => { noise(0.14, { f: 2200, to: 250, vol: 0.38, type: 'lowpass' }); tone(300, 0.13, { to: 60, vol: 0.2 }); tone(1500, 0.09, { to: 900, vol: 0.09 }); },
  hurt: () => { tone(210, 0.16, { to: 80, type: 'sawtooth', vol: 0.2 }); noise(0.1, { f: 500, vol: 0.22 }); },
  block: () => { tone(900, 0.07, { type: 'triangle', vol: 0.2 }); tone(1340, 0.1, { type: 'triangle', vol: 0.12 }); },
  dodge: () => noise(0.12, { f: 700, to: 3200, vol: 0.32 }),
  die: () => { tone(260, 0.25, { to: 50, vol: 0.16 }); noise(0.22, { f: 1200, to: 120, vol: 0.2, type: 'lowpass' }); },
  bossDie: () => { for (let i = 0; i < 6; i++) { noise(0.3, { f: 900, to: 90, vol: 0.4, type: 'lowpass', at: i * 0.13 }); tone(180 - i * 18, 0.2, { to: 40, at: i * 0.13 }); } arp([60, 64, 67, 72, 76, 79], 0.09, 0.4, 'square', 0.16, 0.9); },
  coin: () => { tone(note(83), 0.06, { vol: 0.09 }); tone(note(88), 0.16, { vol: 0.09, at: 0.05 }); },
  warn: () => { tone(740, 0.08, { vol: 0.14 }); tone(740, 0.12, { vol: 0.14, at: 0.12 }); },
  interrupt: () => { tone(1200, 0.18, { to: 200, vol: 0.16 }); noise(0.1, { f: 3000, vol: 0.15 }); },
  heal: () => arp([72, 76, 79], 0.05, 0.16, 'triangle', 0.22),
  shield: () => arp([55, 62], 0.05, 0.2, 'triangle', 0.3),
  strike: () => { noise(0.22, { f: 3000, to: 150, vol: 0.4, type: 'lowpass' }); tone(130, 0.22, { to: 40, type: 'sawtooth', vol: 0.3 }); },
  fireball: () => { noise(0.5, { f: 1500, to: 80, vol: 0.45, type: 'lowpass' }); tone(90, 0.4, { to: 30, type: 'triangle', vol: 0.4 }); },
  frost: () => { arp([96, 91, 88, 84, 100], 0.035, 0.22, 'triangle', 0.14); noise(0.35, { f: 6000, to: 2500, vol: 0.12 }); },
  whirl: () => { for (let i = 0; i < 3; i++) noise(0.14, { f: 600, to: 2600, vol: 0.2, at: i * 0.1 }); },
  chain: () => { for (let i = 0; i < 4; i++) { tone(1800 - i * 200, 0.05, { to: 300, type: 'sawtooth', vol: 0.12, at: i * 0.05 }); noise(0.05, { f: 5000, vol: 0.15, at: i * 0.05 }); } },
  holy: () => arp([72, 76, 79, 84, 88], 0.06, 0.4, 'triangle', 0.18),
  wall: () => { tone(98, 0.3, { type: 'triangle', vol: 0.4 }); tone(147, 0.3, { type: 'triangle', vol: 0.3, at: 0.05 }); noise(0.08, { f: 400, vol: 0.3 }); },
  venom: () => { for (let i = 0; i < 5; i++) tone(200 + i * 70, 0.08, { to: 120, type: 'sine', vol: 0.25, at: i * 0.06 }); },
  revive: () => arp([60, 67, 72, 76, 79, 84, 91], 0.07, 0.5, 'triangle', 0.2),
  // Slot machine
  lever: () => { noise(0.05, { f: 1800, vol: 0.3 }); tone(140, 0.12, { to: 70, type: 'square', vol: 0.2 }); noise(0.06, { f: 900, vol: 0.3, at: 0.1 }); },
  tick: () => tone(1100, 0.018, { vol: 0.045 }),
  stop0: () => thunk(110), stop1: () => thunk(130), stop2: () => thunk(155),
  tension: () => { for (let i = 0; i < 9; i++) tone(note(62 + i), 0.09, { vol: 0.07 + i * 0.008, at: i * 0.1 }); },
  lock: () => { tone(400, 0.04, { vol: 0.16 }); noise(0.05, { f: 2500, vol: 0.2, at: 0.03 }); },
  nudge: () => { noise(0.08, { f: 700, vol: 0.35 }); tone(note(76), 0.1, { at: 0.06 }); tone(note(83), 0.16, { at: 0.12 }); },
  miss: () => arp([64, 62, 59], 0.07, 0.1, 'triangle', 0.16),
  pair: () => arp([67, 72, 76, 79], 0.07, 0.18),
  jackpot: () => {
    noise(0.5, { f: 3000, to: 200, vol: 0.4, type: 'lowpass' });
    const m = [72, 76, 79, 84, 79, 84, 88, 91, 88, 91, 96, 100];
    arp(m, 0.085, 0.28); arp(m.map((n) => n - 12), 0.085, 0.28, 'triangle', 0.22);
    [48, 55, 52, 60].forEach((n, i) => tone(note(n), 0.3, { type: 'sawtooth', vol: 0.14, at: i * 0.255 }));
    for (let i = 0; i < 16; i++) tone(note(84 + ((i * 7) % 17)), 0.07, { vol: 0.06, at: 0.5 + i * 0.07 });
  },
  curse: () => { arp([60, 59, 56, 53, 48], 0.1, 0.35, 'sawtooth', 0.12); },
  reward: () => arp([72, 79, 84], 0.05, 0.2, 'square', 0.12),
  gild: () => arp([84, 88, 91, 96], 0.04, 0.24, 'triangle', 0.18),
  remove: () => { tone(300, 0.2, { to: 60, vol: 0.18 }); noise(0.12, { f: 800, vol: 0.2 }); },
  machine: () => { noise(0.14, { f: 160, vol: 0.6, type: 'lowpass' }); tone(70, 0.22, { to: 35, type: 'triangle', vol: 0.5 }); arp([79, 83], 0.05, 0.1, 'square', 0.07, 0.16); },
  area: () => arp([48, 55, 60, 63, 67], 0.12, 0.6, 'triangle', 0.24),
  win: () => { arp([72, 72, 72, 77, 81, 79, 77, 79, 81, 84], 0.13, 0.35); arp([48, 53, 57, 60, 65], 0.26, 0.5, 'triangle', 0.25); },
  lose: () => arp([60, 58, 55, 51, 48, 43], 0.18, 0.4, 'triangle', 0.26),
  unlock: () => arp([67, 71, 74, 79, 83, 86], 0.08, 0.35, 'square', 0.12),
};
function thunk(f: number): void { tone(f, 0.1, { to: f / 2.4, type: 'square', vol: 0.26 }); noise(0.05, { f: 1400, to: 300, vol: 0.35, type: 'lowpass' }); }

export type Sfx = keyof typeof FX;
export const SFX_NAMES = Object.keys(FX) as Sfx[];
const last: Partial<Record<Sfx, number>> = {};
export function sfx(name: Sfx): void {
  if (!ctx || !on.sfx || ctx.state !== 'running') return;
  // The same sound twice within a few ms only adds clipping.
  if (ctx.currentTime - (last[name] ?? -1) < 0.03) return;
  last[name] = ctx.currentTime;
  FX[name]();
}

// ---------------------------------------------------------------- music
interface Song { bpm: number; bass: number[]; lead: number[]; hat: number; type: Wave }
const _ = 0;
const SONGS: Record<string, Song> = {
  title: { bpm: 96, type: 'triangle', hat: 0, bass: [45, _, _, 52, _, _, 57, _, 41, _, _, 48, _, _, 53, _, 43, _, _, 50, _, _, 55, _, 40, _, _, 47, _, _, 52, _], lead: [69, _, 72, _, 76, _, _, 74, 72, _, 69, _, 65, _, _, _, 67, _, 71, _, 74, _, _, 72, 71, _, 68, _, 64, _, _, _] },
  crypt: { bpm: 104, type: 'square', hat: 4, bass: [38, _, 38, _, 45, _, 38, _, 36, _, 36, _, 43, _, 36, _, 34, _, 34, _, 41, _, 34, _, 33, _, 33, _, 40, _, 45, _], lead: [62, _, _, 65, _, _, 69, _, 67, _, 64, _, 60, _, _, _, 58, _, _, 62, _, _, 65, _, 64, _, 61, _, 57, _, _, _] },
  hollow: { bpm: 112, type: 'triangle', hat: 2, bass: [40, _, _, 47, _, _, 40, _, 43, _, _, 50, _, _, 43, _, 38, _, _, 45, _, _, 38, _, 35, _, _, 42, _, _, 47, _], lead: [76, _, 71, _, 67, _, 71, _, 74, _, 71, _, 67, _, _, _, 69, _, 66, _, 62, _, 66, _, 63, _, 66, _, 71, _, _, _] },
  vault: { bpm: 126, type: 'square', hat: 2, bass: [36, _, 48, _, 36, _, 48, 47, 44, _, 56, _, 44, _, 56, _, 41, _, 53, _, 41, _, 53, _, 43, _, 55, _, 43, 47, 50, 53], lead: [72, _, _, 75, _, 79, _, _, 80, _, 79, _, 75, _, _, _, 77, _, _, 80, _, 84, _, _, 83, _, 79, _, 74, _, 71, _] },
  boss: { bpm: 144, type: 'sawtooth', hat: 2, bass: [36, 36, 48, 36, 36, 48, 36, 47, 36, 36, 48, 36, 39, 39, 41, 42, 32, 32, 44, 32, 32, 44, 32, 43, 35, 35, 47, 35, 38, 38, 41, 43], lead: [72, _, 75, _, 78, _, 77, 75, 72, _, _, _, 75, _, 77, _, 80, _, 79, _, 75, _, 72, _, 74, _, 77, _, 83, _, 80, _] },
};
export type SongId = keyof typeof SONGS;
let song: Song | null = null, songId = '', step = 0, nextAt = 0, timer: ReturnType<typeof setInterval> | null = null;
export function music(id: string | null): void {
  if (id === songId) return;
  songId = id ?? ''; song = id ? SONGS[id] ?? null : null; step = 0; nextAt = 0;
  timer ??= setInterval(schedule, 60);
}
function schedule(): void {
  if (!ctx || !song || !on.music || ctx.state !== 'running') { nextAt = 0; return; }
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
  const len = 60 / song.bpm / 2;
  while (nextAt < ctx.currentTime + 0.2) {
    const at = nextAt - ctx.currentTime, i = step % 32, bar = Math.floor(step / 32) % 4, b = song.bass[i], l = song.lead[i];
    if (b) tone(note(b), len * 1.7, { type: 'triangle', vol: 0.5, at, bus: musicBus });
    // The lead rests every fourth pass and moves up an octave on the third, so loops wear less.
    if (l && bar !== 3) tone(note(l + (bar === 2 ? 12 : 0)), len * 1.5, { type: song.type, vol: song.type === 'triangle' ? 0.26 : 0.11, at, attack: 0.01, bus: musicBus });
    if (song.hat && i % song.hat === 0) noise(0.03, { f: 7000, vol: 0.12, at, bus: musicBus });
    if (song.hat && i % 8 === 4) noise(0.09, { f: 1500, vol: 0.2, at, bus: musicBus });
    nextAt += len; step++;
  }
}

/** Render one effect offline. Used by the browser test to prove each sound has a real, unclipped signal. */
export async function renderSfx(name: Sfx): Promise<{ peak: number; rms: number }> {
  const real = ctx, keep = [master, sfxBus, musicBus, noiseBuf] as const, off = new OfflineAudioContext(1, 44100 * 2, 44100);
  ctx = off as unknown as AudioContext; wire(off); sfxBus.gain.value = TOP.sfx; FX[name](); // Worst case: full volume.
  ctx = real; [master, sfxBus, musicBus, noiseBuf] = keep;
  const d = (await off.startRendering()).getChannelData(0); let peak = 0, sum = 0;
  for (const x of d) { peak = Math.max(peak, Math.abs(x)); sum += x * x; }
  return { peak, rms: Math.sqrt(sum / d.length) };
}

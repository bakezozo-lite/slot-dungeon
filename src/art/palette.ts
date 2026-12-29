/** The one palette. Art code refers to colours by a single letter. */
export const PALETTE: Record<string, number> = {
  '0': 0x140f1c, '1': 0x241d33, '2': 0x3a3150, '3': 0x574d70, '4': 0x7f7896, '5': 0xaaa6b8, '6': 0xd6d4dc, '7': 0xf7f4ec,
  a: 0x3b2027, b: 0x5f3230, c: 0x8f4f35, d: 0xc07a48, e: 0xe3ac72, f: 0xf6d9a6,
  r: 0x7a1f3a, R: 0xb9303f, s: 0xe8553f,
  o: 0xf08a35, y: 0xf8c23f, Y: 0xfdf08a,
  g: 0x1e4038, G: 0x2d6b45, h: 0x57a04a, H: 0xa3d15a,
  u: 0x1f2f5f, U: 0x2c5aa0, v: 0x3f95d0, V: 0x7fd6ec,
  p: 0x5a2a78, P: 0x9440a8, q: 0xd873c5, Q: 0xf8b6d8,
};
export const KEYS = Object.keys(PALETTE);
export const col = (k: string): number => PALETTE[k];
export const css = (k: string): string => `#${PALETTE[k].toString(16).padStart(6, '0')}`;

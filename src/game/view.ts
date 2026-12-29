/** Picks an integer pixel scale and the internal resolution that fills the screen with it. */
export interface View { w: number; h: number; zoom: number; portrait: boolean }
export const MIN_LANDSCAPE = [400, 225], MIN_PORTRAIT = [225, 390];
export function computeView(cssW: number, cssH: number, dpr: number): View {
  const pw = Math.max(1, cssW * dpr), ph = Math.max(1, cssH * dpr), portrait = cssH > cssW;
  const [bw, bh] = portrait ? MIN_PORTRAIT : MIN_LANDSCAPE, ratio = Math.min(pw / bw, ph / bh);
  // Whole device pixels whenever at least 2x fits; tiny windows fall back to a fraction so nothing is cut off.
  const zoom = ratio >= 2 ? Math.floor(ratio) : ratio;
  return { w: Math.ceil(pw / zoom - 0.001), h: Math.ceil(ph / zoom - 0.001), zoom, portrait };
}

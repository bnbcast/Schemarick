/* Pure camera viewport bounds and clamping math for Studio canvas. */

export const VIEW_W = 980;
export const VIEW_H = 620;
export const K_MIN = 0.25;
export const K_MAX = 4;
export const WORLD_MIN_X = -1400;
export const WORLD_MAX_X = 2400;
export const WORLD_MIN_Y = -1000;
export const WORLD_MAX_Y = 1800;

export interface CameraState {
  x: number;
  y: number;
  k: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Clamp camera zoom & pan in place and return visible world viewport dimensions. */
export function clampCamera(c: CameraState): { vw: number; vh: number } {
  c.k = clamp(c.k, K_MIN, K_MAX);
  const vw = VIEW_W / c.k;
  const vh = VIEW_H / c.k;
  c.x = clamp(c.x, WORLD_MIN_X - vw * 0.5, WORLD_MAX_X);
  c.y = clamp(c.y, WORLD_MIN_Y - vh * 0.5, WORLD_MAX_Y);
  return { vw, vh };
}

/** Screen-to-world coordinate conversion for SVG/pointer math. */
export function screenToWorld(sx: number, sy: number, cam: CameraState): [number, number] {
  const k = cam.k || 1;
  return [cam.x + sx / k, cam.y + sy / k];
}

/** World-to-screen coordinate conversion for overlays & minimap math. */
export function worldToScreen(wx: number, wy: number, cam: CameraState): [number, number] {
  const k = cam.k || 1;
  return [(wx - cam.x) * k, (wy - cam.y) * k];
}

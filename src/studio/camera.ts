/* Pure camera viewport bounds and clamping math for Studio canvas. */

import { clampFinite } from './numeric.ts';

export const VIEW_W = 980;
export const VIEW_H = 620;
export const K_MIN = 0.25;
export const K_MAX = 4;
export const WORLD_MIN_X = -1400;
export const WORLD_MAX_X = 2400;
export const WORLD_MIN_Y = -1000;
export const WORLD_MAX_Y = 1800;

interface CameraState {
  x: number;
  y: number;
  k: number;
}

export interface ZoomLimits {
  minK?: number;
  maxK?: number;
}

function resolveLimits(limits?: ZoomLimits): { minK: number; maxK: number } {
  const lo = limits && Number.isFinite(limits.minK) && (limits.minK as number) > 0 ? (limits.minK as number) : K_MIN;
  const hi = limits && Number.isFinite(limits.maxK) && (limits.maxK as number) >= lo ? (limits.maxK as number) : Math.max(lo, K_MAX);
  return { minK: lo, maxK: hi };
}


/** Clamp camera zoom & pan in place and return visible world viewport dimensions. */
export function clampCamera(c: CameraState, limits?: ZoomLimits): { vw: number; vh: number } {
  const { minK, maxK } = resolveLimits(limits);
  c.k = clampFinite(Number.isFinite(c.k) ? c.k : 1, minK, maxK);
  const vw = VIEW_W / c.k;
  const vh = VIEW_H / c.k;
  c.x = clampFinite(Number.isFinite(c.x) ? c.x : 0, WORLD_MIN_X - vw * 0.5, WORLD_MAX_X);
  c.y = clampFinite(Number.isFinite(c.y) ? c.y : 0, WORLD_MIN_Y - vh * 0.5, WORLD_MAX_Y);
  return { vw, vh };
}

/** Screen-to-world coordinate conversion for SVG/pointer math. */
export function screenToWorld(sx: number, sy: number, cam: CameraState): [number, number] {
  const k = Number.isFinite(cam.k) && cam.k > 0 ? cam.k : 1;
  const cx = Number.isFinite(cam.x) ? cam.x : 0;
  const cy = Number.isFinite(cam.y) ? cam.y : 0;
  return [cx + (Number.isFinite(sx) ? sx : 0) / k, cy + (Number.isFinite(sy) ? sy : 0) / k];
}

/** World-to-screen coordinate conversion for overlays & minimap math. */
export function worldToScreen(wx: number, wy: number, cam: CameraState): [number, number] {
  const k = Number.isFinite(cam.k) && cam.k > 0 ? cam.k : 1;
  const cx = Number.isFinite(cam.x) ? cam.x : 0;
  const cy = Number.isFinite(cam.y) ? cam.y : 0;
  return [((Number.isFinite(wx) ? wx : 0) - cx) * k, ((Number.isFinite(wy) ? wy : 0) - cy) * k];
}

export const DEFAULT_CAMERA: Readonly<CameraState> = Object.freeze({ x: 0, y: 0, k: 1 });

/** Clone a camera so an export/screenshot pass can never mutate the live viewport. */
export function cloneCamera(c: CameraState): CameraState {
  return {
    x: Number.isFinite(c.x) ? c.x : 0,
    y: Number.isFinite(c.y) ? c.y : 0,
    k: Number.isFinite(c.k) && c.k > 0 ? c.k : 1
  };
}

/** Run `fn` against a throwaway camera copy; the live camera is never written to. */
export function withIsolatedCamera<T>(c: CameraState, fn: (copy: CameraState) => T): T {
  return fn(cloneCamera(c));
}

/** One-click "Reset View": centered camera at 100% zoom. */
export function resetCamera(): CameraState {
  return { ...DEFAULT_CAMERA };
}

/**
 * One-click "Zoom to Fit": frame a world-space bounding box inside the viewport
 * with optional screen padding, clamped by the same min/max zoom as interactive use.
 * Pass `limits` when a canvas uses a wider zoom range than the default schematic view.
 */
export function zoomToFit(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  viewW = VIEW_W,
  viewH = VIEW_H,
  paddingPx = 24,
  limits?: ZoomLimits
): CameraState {
  const minX = Number.isFinite(bounds.minX) ? bounds.minX : 0;
  const minY = Number.isFinite(bounds.minY) ? bounds.minY : 0;
  const maxX = Number.isFinite(bounds.maxX) ? bounds.maxX : minX + 1;
  const maxY = Number.isFinite(bounds.maxY) ? bounds.maxY : minY + 1;
  const w = Math.max(1e-6, Math.abs(maxX - minX));
  const h = Math.max(1e-6, Math.abs(maxY - minY));
  const pad = Number.isFinite(paddingPx) ? Math.max(0, paddingPx) : 0;
  const availW = Math.max(1, (Number.isFinite(viewW) ? viewW : VIEW_W) - pad * 2);
  const availH = Math.max(1, (Number.isFinite(viewH) ? viewH : VIEW_H) - pad * 2);
  const { minK, maxK } = resolveLimits(limits);
  const k = clampFinite(Math.min(availW / w, availH / h), minK, maxK);
  const cam: CameraState = { x: (minX + maxX) / 2 - (viewW / k) / 2, y: (minY + maxY) / 2 - (viewH / k) / 2, k };
  clampCamera(cam, limits);
  return cam;
}

export interface ViewportExportPlan {
  /** Throwaway camera clone used for the export pass; never the live object. */
  camera: CameraState;
  viewBox: { x: number; y: number; w: number; h: number };
  backing: { width: number; height: number; dpr: number };
}

/**
 * Plan a high-DPI screenshot/export render without touching the live viewport
 * camera: the camera is cloned, clamped on the copy, and only the copy is used
 * to derive the SVG viewBox and the backing-store pixel size.
 */
export function planViewportExport(
  camera: CameraState,
  viewport: { w: number; h: number },
  opts: { dpr?: number; maxDim?: number; zoomLimits?: ZoomLimits } = {}
): ViewportExportPlan {
  const vw = Number.isFinite(viewport.w) ? Math.max(1, viewport.w) : 1;
  const vh = Number.isFinite(viewport.h) ? Math.max(1, viewport.h) : 1;
  const dpr = clampFinite(Number.isFinite(opts.dpr) ? (opts.dpr as number) : 1, 1, 3);
  const maxDim = Number.isFinite(opts.maxDim) && (opts.maxDim as number) > 0 ? Math.floor(opts.maxDim as number) : 8192;
  return withIsolatedCamera(camera, (copy) => {
    clampCamera(copy, opts.zoomLimits);
    return {
      camera: { ...copy },
      viewBox: { x: copy.x, y: copy.y, w: vw / copy.k, h: vh / copy.k },
      backing: {
        width: Math.min(maxDim, Math.max(1, Math.round(vw * dpr))),
        height: Math.min(maxDim, Math.max(1, Math.round(vh * dpr))),
        dpr
      }
    };
  });
}

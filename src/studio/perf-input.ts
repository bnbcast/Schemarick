/* Pointer/wheel gesture normalization shared by the 2D and 3D canvases.
 * Keeps trackpad pinch, high-resolution wheels, middle-mouse and space-drag
 * behaving the same everywhere. Pure helpers, unit-tested in Node. */

export const WHEEL_DELTA_MODE_PIXEL = 0;
export const WHEEL_DELTA_MODE_LINE = 1;
export const WHEEL_DELTA_MODE_PAGE = 2;

export interface WheelLike {
  deltaY: number;
  deltaMode?: number;
  ctrlKey?: boolean;
}

export interface WheelNormalizeOptions {
  /** CSS px per wheel "line" (Firefox reports deltaMode 1). */
  lineHeightPx?: number;
  /** CSS px per wheel "page" (deltaMode 2). */
  pageHeightPx?: number;
}

/** Convert any wheel delta mode into CSS pixels so zoom feels identical across browsers/devices. */
export function normalizeWheelDeltaY(event: WheelLike, opts: WheelNormalizeOptions = {}): number {
  const raw = Number.isFinite(event.deltaY) ? event.deltaY : 0;
  const mode = event.deltaMode;
  if (mode === WHEEL_DELTA_MODE_LINE) {
    const line = Number.isFinite(opts.lineHeightPx) && (opts.lineHeightPx as number) > 0 ? (opts.lineHeightPx as number) : 16;
    return raw * line;
  }
  if (mode === WHEEL_DELTA_MODE_PAGE) {
    const page = Number.isFinite(opts.pageHeightPx) && (opts.pageHeightPx as number) > 0 ? (opts.pageHeightPx as number) : 800;
    return raw * page;
  }
  return raw;
}

/** Trackpad pinch gestures arrive as ctrl+wheel; they should zoom, never scroll the page. */
export function isPinchGesture(event: WheelLike): boolean {
  return event.ctrlKey === true;
}

export type DragIntent = 'pan' | 'orbit' | 'select' | 'ignore';

export interface DragIntentInput {
  /** PointerEvent.button: 0 left, 1 middle, 2 right. */
  button: number;
  shiftKey?: boolean;
  /** Spacebar held (temporary hand tool). */
  spaceHeld?: boolean;
  /** Canvas cursor mode from the toolbar. */
  cursorMode?: 'select' | 'pan' | 'crosshair';
  /** 'pan' canvases only pan; 'orbit' canvases rotate on left-drag. */
  surface?: 'pan' | 'orbit';
}

/** Decide what a pointer-down should do on a canvas, consistently across 2D/3D views. */
export function resolveDragIntent(input: DragIntentInput): DragIntent {
  const button = Number.isFinite(input.button) ? input.button : 0;
  const surface = input.surface ?? 'pan';
  if (button === 1) return 'pan'; // middle mouse always pans
  if (button === 2) return surface === 'orbit' ? 'pan' : 'ignore'; // right-drag pans 3D, context menu elsewhere
  if (button !== 0) return 'ignore';
  if (input.spaceHeld || input.shiftKey || input.cursorMode === 'pan') return 'pan';
  return surface === 'orbit' ? 'orbit' : 'select';
}

/** 0-based column/row math for marquee selection on a uniform grid. */
export function gridCellAt(
  px: number,
  py: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number
): { col: number; row: number } {
  const w = Number.isFinite(cellW) && cellW > 0 ? cellW : 1;
  const h = Number.isFinite(cellH) && cellH > 0 ? cellH : 1;
  const x = Number.isFinite(px) ? px : 0;
  const y = Number.isFinite(py) ? py : 0;
  return { col: Math.floor((x - originX) / w), row: Math.floor((y - originY) / h) };
}

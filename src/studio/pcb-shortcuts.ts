/* Pure selection, multi-transform, and Board-Studio-aligned keyboard shortcut logic for PCB & Schematic views. */
import { SelectionStore } from './selection-state.ts';

export type CanvasShortcutAction =
  | 'select-all'
  | 'escape'
  | 'undo'
  | 'redo'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'duplicate'
  | 'delete'
  | 'rotate-cw'
  | 'rotate-ccw'
  | 'flip'
  | 'zoom-in'
  | 'zoom-out'
  | 'fit-view'
  | 'cycle-grid'
  | 'tool-select'
  | 'tool-pan'
  | 'tool-track'
  | 'tool-measure'
  | 'find-similar'
  | 'open-library'
  | 'shortcuts-help'
  | 'nudge-left'
  | 'nudge-right'
  | 'nudge-up'
  | 'nudge-down'
  | 'pan-left'
  | 'pan-right'
  | 'pan-up'
  | 'pan-down';

export interface ShortcutKeyLike {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export interface ResolvedShortcut {
  action: CanvasShortcutAction;
  fast?: boolean;
}

export function resolveCanvasShortcut(
  e: ShortcutKeyLike,
  hasSelection: boolean
): ResolvedShortcut | null {
  const mod = Boolean(e.ctrlKey || e.metaKey);
  const shift = Boolean(e.shiftKey);
  const alt = Boolean(e.altKey);
  const k = e.key || '';
  const low = k.toLowerCase();

  if (k === 'Escape') return { action: 'escape' };
  if (k === '?') return { action: 'shortcuts-help' };

  if (mod && !alt) {
    if (low === 'a') return { action: 'select-all' };
    if (low === 'z') return { action: shift ? 'redo' : 'undo' };
    if (low === 'y') return { action: 'redo' };
    if (low === 'c') return { action: 'copy' };
    if (low === 'x') return { action: 'cut' };
    if (low === 'v') return { action: 'paste' };
    if (low === 'd') return { action: 'duplicate' };
    if (low === 'f') return { action: 'find-similar' };
    return null;
  }

  if (alt && low === 'm') return { action: 'tool-measure' };
  if (alt) return null;

  if (shift && low === 'f') return { action: 'open-library' };
  if (k === 'Delete' || k === 'Backspace') return { action: 'delete' };
  if (k === ' ' || e.code === 'Space' || low === 'r') {
    return { action: shift ? 'rotate-ccw' : 'rotate-cw' };
  }
  if (low === 'x' || low === 'y') return { action: 'flip' };
  if (k === '+' || k === '=') return { action: 'zoom-in' };
  if (k === '-' || k === '_') return { action: 'zoom-out' };
  if (k === '0' || low === 'k' || low === 'f' || k === 'Home') return { action: 'fit-view' };
  if (low === 'g') return { action: 'cycle-grid' };
  if (low === 'v') return { action: 'tool-select' };
  if (low === 'h') return { action: 'tool-pan' };
  if (low === 'm') return { action: 'tool-measure' };

  if (k === 'ArrowLeft') return { action: hasSelection ? 'nudge-left' : 'pan-left', fast: shift };
  if (k === 'ArrowRight') return { action: hasSelection ? 'nudge-right' : 'pan-right', fast: shift };
  if (k === 'ArrowUp') return { action: hasSelection ? 'nudge-up' : 'pan-up', fast: shift };
  if (k === 'ArrowDown') return { action: hasSelection ? 'nudge-down' : 'pan-down', fast: shift };

  // Board-Studio WASD camera pan (W routes track only if user clicks tool; keep WASD pan consistent with Board Studio, plus T for Track)
  if (low === 't') return { action: 'tool-track' };
  if (low === 'w') return { action: 'pan-up', fast: shift };
  if (low === 's') return { action: 'pan-down', fast: shift };
  if (low === 'a') return { action: 'pan-left', fast: shift };
  if (low === 'd') return { action: 'pan-right', fast: shift };

  return null;
}

/** Selection shortcut backed by the shared SelectionStore (single source of truth). */
export function toggleSelectionId(
  current: ReadonlyArray<string>,
  id: string,
  additive: boolean
): string[] {
  const store = new SelectionStore({ selected: new Set(current) });
  store.select(id, additive ? { toggle: true } : {});
  return [...store.get().selected];
}

export function nudgeComponents<T extends { id: string; xMm: number; yMm: number; locked?: boolean }>(
  items: ReadonlyArray<T>,
  selectedIds: ReadonlySet<string>,
  dxMm: number,
  dyMm: number
): T[] {
  if (!selectedIds.size) return items.slice();
  return items.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    return {
      ...c,
      xMm: Number((c.xMm + dxMm).toFixed(3)),
      yMm: Number((c.yMm + dyMm).toFixed(3))
    };
  });
}

export function rotateComponents<T extends { id: string; rotationDeg: number; locked?: boolean }>(
  items: ReadonlyArray<T>,
  selectedIds: ReadonlySet<string>,
  deltaDeg: number
): T[] {
  if (!selectedIds.size) return items.slice();
  return items.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    return { ...c, rotationDeg: (c.rotationDeg + deltaDeg + 360) % 360 };
  });
}

export function flipComponents<T extends { id: string; layer: string; locked?: boolean }>(
  items: ReadonlyArray<T>,
  selectedIds: ReadonlySet<string>
): T[] {
  if (!selectedIds.size) return items.slice();
  return items.map((c) => {
    if (!selectedIds.has(c.id) || c.locked) return c;
    return { ...c, layer: (c.layer === 'BottomLayer' ? 'TopLayer' : 'BottomLayer') as T['layer'] };
  });
}

export function duplicateComponents<T extends { id: string; prefix: string; xMm: number; yMm: number }>(
  items: ReadonlyArray<T>,
  selectedIds: ReadonlySet<string>,
  offsetMm = 4
): { next: T[]; addedIds: string[] } {
  const chosen = items.filter((c) => selectedIds.has(c.id));
  if (!chosen.length) return { next: items.slice(), addedIds: [] };
  const existingIds = new Set(items.map((c) => c.id));
  const added: T[] = [];
  const addedIds: string[] = [];
  let seq = items.length + 1;
  for (const c of chosen) {
    const base = c.prefix.replace(/\d+$/, '') || 'U';
    let id = `${base}${seq}`;
    while (existingIds.has(id)) {
      seq += 1;
      id = `${base}${seq}`;
    }
    existingIds.add(id);
    addedIds.push(id);
    added.push({
      ...c,
      id,
      prefix: id,
      xMm: Number((c.xMm + offsetMm).toFixed(3)),
      yMm: Number((c.yMm + offsetMm).toFixed(3))
    });
    seq += 1;
  }
  return { next: [...items, ...added], addedIds };
}

export const CANVAS_SHORTCUT_LIST: ReadonlyArray<{ keys: string; desc: string }> = [
  { keys: 'Ctrl+A', desc: 'Select all objects (white highlight)' },
  { keys: 'Esc', desc: 'Clear selection / cancel active tool' },
  { keys: 'Ctrl+Z / Ctrl+Y', desc: 'Undo / Redo edit' },
  { keys: 'Ctrl+C / X / V / D', desc: 'Copy / Cut / Paste / Duplicate' },
  { keys: 'Del / Backspace', desc: 'Delete selected to Recycle Bin' },
  { keys: 'R / Space', desc: 'Rotate selected 90° CW (Shift: CCW)' },
  { keys: 'X / Y', desc: 'Flip selected Top ↔ Bottom layer' },
  { keys: 'Arrow Keys', desc: 'Nudge selected (Shift: 5×) or pan' },
  { keys: 'W A S D', desc: 'Pan canvas (Shift: fast pan)' },
  { keys: '+ / − / 0 / F / K', desc: 'Zoom In / Out / Fit in Window' },
  { keys: 'G / V / H / T / M', desc: 'Grid / Select / Pan / Track / Measure' },
  { keys: 'Ctrl+F / Shift+F / ?', desc: 'Find Similar / Library / Shortcuts' }
];

export function computePinchZoom(
  startZoom: number,
  startDist: number,
  currentDist: number,
  minZoom: number,
  maxZoom: number
): number {
  if (!Number.isFinite(startDist) || startDist <= 4 || !Number.isFinite(currentDist) || currentDist <= 0) {
    return Math.max(minZoom, Math.min(maxZoom, startZoom));
  }
  const raw = startZoom * (currentDist / startDist);
  return Math.max(minZoom, Math.min(maxZoom, Number(raw.toFixed(4))));
}

export const PCB_MIN_ZOOM = 0.08;
export const PCB_MAX_ZOOM = 120.0;
export const PCB_3D_MIN_SCALE = 0.12;
export const PCB_3D_MAX_SCALE = 18.0;

export function computeWheelZoomFactor(deltaY: number, ctrlKey: boolean): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 1;
  if (ctrlKey) {
    // Trackpad pinch gesture: smooth proportional zoom factor clamped per event
    const clamped = Math.max(-60, Math.min(60, deltaY));
    return Math.exp(-clamped * 0.0085);
  }
  // Smooth wheel zoom (handles both discrete mouse wheel ticks and fine trackpad scroll)
  const clamped = Math.max(-120, Math.min(120, deltaY));
  return Math.exp(-clamped * 0.0014);
}

export interface PcbGridPathsResult {
  minorStep: number;
  majorStep: number;
  subStep: number;
  subPath: string;
  minorPath: string;
  majorPath: string;
  subAlpha: number;
  minorAlpha: number;
  majorAlpha: number;
}

/** Generate explicit world-space SVG path commands for crisp, glitch-free CAD grid rendering
 *  across ultra-far zoom-out (0.08 px/mm) through microscope zoom-in (120 px/mm)
 *  without nested SVG <pattern> tile cache tearing during continuous zoom. */
export function buildPcbGridPaths(
  vbX: number,
  vbY: number,
  vbW: number,
  vbH: number,
  k: number,
  sizeMm: number,
  majorMult: number,
  brightness: number
): PcbGridPathsResult {
  const safeK = Math.max(0.05, k);
  const safeW = Math.max(0.1, vbW);
  const safeH = Math.max(0.1, vbH);
  const baseMinor = Math.max(0.25, sizeMm);
  let minorStep = baseMinor;
  while (minorStep * safeK < 6.5 && minorStep < 500) minorStep *= 2;
  // Subdivide dynamically when zoomed deep in (microscope mode) so grid stays crisp and readable
  while (minorStep * safeK > 34 && minorStep > 0.05) minorStep /= 2;
  minorStep = Number(minorStep.toFixed(4));
  const mult = Math.max(2, Math.round(majorMult));
  const majorStep = Number((minorStep * mult).toFixed(4));
  const subStep = Number((minorStep / 2).toFixed(4));

  const minorPx = minorStep * safeK;
  // Smoothly fade sub-grid in between 10px and 18px minor spacing (zero jarring pop)
  const subFade = minorPx <= 10 ? 0 : Math.min(1, (minorPx - 10) / 8);
  const subAlpha = brightness <= 0.01 ? 0 : Number((subFade * Math.min(0.22, Math.max(0.08, 0.14 * brightness))).toFixed(3));
  const minorAlpha = brightness <= 0.01 ? 0 : Number(Math.min(0.52, Math.max(0.2, 0.3 * brightness)).toFixed(3));
  const majorAlpha = brightness <= 0.01 ? 0 : Number(Math.min(0.8, Math.max(0.36, 0.52 * brightness)).toFixed(3));

  const xEnd = vbX + safeW;
  const yEnd = vbY + safeH;
  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const isMult = (idx: number, step: number) => ((idx % step) + step) % step === 0;

  const buildTier = (step: number, skipEvery: number): string => {
    const startIx = Math.floor(vbX / step);
    const endIx = Math.ceil(xEnd / step);
    const startIy = Math.floor(vbY / step);
    const endIy = Math.ceil(yEnd / step);
    // Guard against absurd line counts on extreme zoom
    if (endIx - startIx > 360 || endIy - startIy > 360) return '';
    const parts: string[] = [];
    const y0 = r3(vbY);
    const y1 = r3(yEnd);
    const x0 = r3(vbX);
    const x1 = r3(xEnd);
    for (let ix = startIx; ix <= endIx; ix++) {
      if (skipEvery > 0 && isMult(ix, skipEvery)) continue;
      parts.push(`M${r3(ix * step)} ${y0}V${y1}`);
    }
    for (let iy = startIy; iy <= endIy; iy++) {
      if (skipEvery > 0 && isMult(iy, skipEvery)) continue;
      parts.push(`M${x0} ${r3(iy * step)}H${x1}`);
    }
    return parts.join('');
  };

  return {
    minorStep,
    majorStep,
    subStep: subAlpha > 0.01 ? subStep : 0,
    subPath: subAlpha > 0.01 ? buildTier(subStep, 2) : '',
    minorPath: minorAlpha > 0.01 ? buildTier(minorStep, mult) : '',
    majorPath: majorAlpha > 0.01 ? buildTier(majorStep, 0) : '',
    subAlpha,
    minorAlpha,
    majorAlpha
  };
}




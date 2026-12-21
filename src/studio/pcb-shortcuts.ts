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

/* ------------------------------------------------------------------ */
/* 0087: typed shortcut descriptors + conflict detection                */
/* ------------------------------------------------------------------ */

/** One documented key binding. The table is the machine-readable source of
 *  the help overlay and is verified against `resolveCanvasShortcut`. */
export interface CanvasShortcutBinding {
  action: CanvasShortcutAction;
  /** `KeyboardEvent.key` value. */
  key: string;
  /** Optional physical key (`KeyboardEvent.code`), e.g. Space. */
  code?: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  /** True when the binding only resolves while something is selected. */
  requiresSelection?: boolean;
  fast?: boolean;
}

/**
 * Compile-time completeness check (0085): the mapped type requires a key for
 * every CanvasShortcutAction, so adding a union member without registering it
 * here (and in the table below) fails `tsc`.
 */
const ACTION_REGISTRY: { readonly [A in CanvasShortcutAction]: true } = Object.freeze({
  'select-all': true, 'escape': true, 'undo': true, 'redo': true, 'copy': true, 'cut': true,
  'paste': true, 'duplicate': true, 'delete': true, 'rotate-cw': true, 'rotate-ccw': true,
  'flip': true, 'zoom-in': true, 'zoom-out': true, 'fit-view': true, 'cycle-grid': true,
  'tool-select': true, 'tool-pan': true, 'tool-track': true, 'tool-measure': true,
  'find-similar': true, 'open-library': true, 'shortcuts-help': true,
  'nudge-left': true, 'nudge-right': true, 'nudge-up': true, 'nudge-down': true,
  'pan-left': true, 'pan-right': true, 'pan-up': true, 'pan-down': true
});

export const CANVAS_SHORTCUT_ACTIONS: ReadonlyArray<CanvasShortcutAction> =
  Object.freeze(Object.keys(ACTION_REGISTRY) as CanvasShortcutAction[]);

export const CANVAS_SHORTCUT_BINDINGS: ReadonlyArray<CanvasShortcutBinding> = Object.freeze([
  { action: 'shortcuts-help', key: '?' },
  { action: 'escape', key: 'Escape' },
  { action: 'select-all', key: 'a', ctrl: true },
  { action: 'undo', key: 'z', ctrl: true },
  { action: 'redo', key: 'z', ctrl: true, shift: true },
  { action: 'redo', key: 'y', ctrl: true },
  { action: 'copy', key: 'c', ctrl: true },
  { action: 'cut', key: 'x', ctrl: true },
  { action: 'paste', key: 'v', ctrl: true },
  { action: 'duplicate', key: 'd', ctrl: true },
  { action: 'find-similar', key: 'f', ctrl: true },
  { action: 'open-library', key: 'f', shift: true },
  { action: 'delete', key: 'Delete' },
  { action: 'delete', key: 'Backspace' },
  { action: 'rotate-cw', key: 'r' },
  { action: 'rotate-cw', key: ' ' },
  { action: 'rotate-ccw', key: 'r', shift: true },
  { action: 'rotate-ccw', key: ' ', shift: true },
  { action: 'flip', key: 'x' },
  { action: 'flip', key: 'y' },
  { action: 'zoom-in', key: '+' },
  { action: 'zoom-in', key: '=' },
  { action: 'zoom-out', key: '-' },
  { action: 'zoom-out', key: '_' },
  { action: 'fit-view', key: '0' },
  { action: 'fit-view', key: 'f' },
  { action: 'fit-view', key: 'k' },
  { action: 'fit-view', key: 'Home' },
  { action: 'cycle-grid', key: 'g' },
  { action: 'tool-select', key: 'v' },
  { action: 'tool-pan', key: 'h' },
  { action: 'tool-track', key: 't' },
  { action: 'tool-measure', key: 'm' },
  { action: 'tool-measure', key: 'm', alt: true },
  { action: 'nudge-left', key: 'ArrowLeft', requiresSelection: true },
  { action: 'nudge-right', key: 'ArrowRight', requiresSelection: true },
  { action: 'nudge-up', key: 'ArrowUp', requiresSelection: true },
  { action: 'nudge-down', key: 'ArrowDown', requiresSelection: true },
  { action: 'nudge-left', key: 'ArrowLeft', shift: true, requiresSelection: true, fast: true },
  { action: 'pan-left', key: 'ArrowLeft' },
  { action: 'pan-right', key: 'ArrowRight' },
  { action: 'pan-up', key: 'ArrowUp' },
  { action: 'pan-down', key: 'ArrowDown' },
  { action: 'pan-left', key: 'a' },
  { action: 'pan-right', key: 'd' },
  { action: 'pan-up', key: 'w' },
  { action: 'pan-down', key: 's' },
  { action: 'pan-left', key: 'ArrowLeft', shift: true, fast: true },
  { action: 'pan-right', key: 'ArrowRight', shift: true, fast: true },
  { action: 'pan-up', key: 'ArrowUp', shift: true, fast: true },
  { action: 'pan-down', key: 'ArrowDown', shift: true, fast: true }
]);

/** Normalized chord id (modifiers + key/code + selection precondition). */
export function shortcutChord(binding: CanvasShortcutBinding): string {
  return [
    binding.ctrl ? 'ctrl' : '',
    binding.shift ? 'shift' : '',
    binding.alt ? 'alt' : '',
    (binding.code ?? binding.key).toLowerCase(),
    binding.requiresSelection ? 'sel' : ''
  ].filter(Boolean).join('+');
}

export interface ShortcutConflict {
  chord: string;
  actions: CanvasShortcutAction[];
}

/** Two bindings conflict when the same chord resolves to different actions. */
export function detectShortcutConflicts(
  bindings: ReadonlyArray<CanvasShortcutBinding>
): ShortcutConflict[] {
  const byChord = new Map<string, CanvasShortcutAction[]>();
  for (const binding of bindings) {
    const chord = shortcutChord(binding);
    const actions = byChord.get(chord) ?? [];
    if (!actions.includes(binding.action)) actions.push(binding.action);
    byChord.set(chord, actions);
  }
  return [...byChord.entries()]
    .filter(([, actions]) => actions.length > 1)
    .map(([chord, actions]) => ({ chord, actions }));
}

/** Convert a descriptor into the event-like shape the resolver accepts. */
export function shortcutEvent(binding: CanvasShortcutBinding): ShortcutKeyLike {
  return {
    key: binding.key,
    ...(binding.code !== undefined ? { code: binding.code } : {}),
    ...(binding.ctrl ? { ctrlKey: true } : {}),
    ...(binding.shift ? { shiftKey: true } : {}),
    ...(binding.alt ? { altKey: true } : {})
  };
}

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




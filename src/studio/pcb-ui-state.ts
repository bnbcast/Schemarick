/* Pure state helpers for PCB rulers and Design Manager (zero JSX/React deps for Node test runner). */

export interface RulerTick {
  mm: number;
  px: number;
  major: boolean;
}

export function buildRulerTicks(lengthPx: number, mmPerPx: number, zoom = 1): RulerTick[] {
  const safeZoom = Math.max(0.25, zoom);
  const pxPerMm = (1 / Math.max(1e-6, mmPerPx)) * safeZoom;
  const maxMm = Math.ceil(lengthPx / pxPerMm);
  const ticks: RulerTick[] = [];
  const stepMm = pxPerMm < 2 ? 25 : 5;
  for (let mm = 0; mm <= maxMm; mm += stepMm) {
    ticks.push({
      mm,
      px: Number((mm * pxPerMm).toFixed(1)),
      major: mm % (pxPerMm < 2 ? 50 : 25) === 0
    });
  }
  return ticks;
}

export function summarizeDesignManager(
  instances: ReadonlyArray<{ id: string; slug: string }>,
  nets: { list?: ReadonlyArray<{ name?: string; pins: ReadonlyArray<unknown> }> } | null | undefined,
  findings: ReadonlyArray<{ kind: string; source?: string; message: string }>
): { componentCount: number; netCount: number; drcErrorCount: number } {
  return {
    componentCount: instances.length,
    netCount: nets?.list?.length ?? 0,
    drcErrorCount: findings.filter((f) => f.kind === 'error').length
  };
}

/* ------------------------------------------------------------------ */
/* 0290: exact ruler / measurement math in mm and mil                  */
/* ------------------------------------------------------------------ */

export type MeasureUnit = 'mm' | 'mil';

export interface MeasurePoint {
  x: number;
  y: number;
  /** Optional feature radius so edge-to-edge distance can be reported. */
  radiusMm?: number;
}

export interface RulerMeasurement {
  centerToCenterMm: number;
  edgeToEdgeMm: number;
  unit: MeasureUnit;
  centerToCenter: number;
  edgeToEdge: number;
  display: string;
}

export function convertMm(valueMm: number, unit: MeasureUnit): number {
  return unit === 'mil' ? valueMm / 0.0254 : valueMm;
}

export function formatMeasurement(valueMm: number, unit: MeasureUnit = 'mm', digits = 3): string {
  const v = convertMm(valueMm, unit);
  return `${Number(v.toFixed(digits))} ${unit}`;
}

/** Exact center-to-center and edge-to-edge distance between two features. */
export function measureDistance(a: MeasurePoint, b: MeasurePoint, unit: MeasureUnit = 'mm'): RulerMeasurement {
  const centerToCenterMm = Math.hypot(b.x - a.x, b.y - a.y);
  const edgeToEdgeMm = Math.max(0, centerToCenterMm - Math.max(0, a.radiusMm ?? 0) - Math.max(0, b.radiusMm ?? 0));
  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const cc = round(convertMm(centerToCenterMm, unit));
  const ee = round(convertMm(edgeToEdgeMm, unit));
  return {
    centerToCenterMm: round(centerToCenterMm),
    edgeToEdgeMm: round(edgeToEdgeMm),
    unit,
    centerToCenter: cc,
    edgeToEdge: ee,
    display: `${cc} ${unit} c-c / ${ee} ${unit} edge`
  };
}

/* ------------------------------------------------------------------ */
/* 0291: snap priorities + visual indicators                           */
/* ------------------------------------------------------------------ */

export type SnapKind = 'grid' | 'pad-center' | 'track-endpoint' | 'midpoint' | 'intersection';

export interface SnapCandidate {
  kind: SnapKind;
  point: { x: number; y: number };
  id?: string | undefined;
}

export interface SnapResult {
  kind: SnapKind;
  point: { x: number; y: number };
  id?: string | undefined;
  distanceMm: number;
  priority: number;
  color: string;
}

/** Highest priority first. */
export const SNAP_PRIORITY: readonly SnapKind[] = ['intersection', 'pad-center', 'track-endpoint', 'midpoint', 'grid'];

export const SNAP_COLORS: Readonly<Record<SnapKind, string>> = Object.freeze({
  intersection: '#f59e0b',
  'pad-center': '#38bdf8',
  'track-endpoint': '#22c55e',
  midpoint: '#a855f7',
  grid: '#94a3b8'
});

export function snapPriority(kind: SnapKind): number {
  const i = SNAP_PRIORITY.indexOf(kind);
  return i < 0 ? SNAP_PRIORITY.length : i;
}

/** Build snap candidates from pads, track endpoints, track midpoints and intersections. */
export function buildSnapCandidates(input: {
  pads?: Array<{ id: string; center: { x: number; y: number } }>;
  tracks?: Array<{ id?: string; a: { x: number; y: number }; b: { x: number; y: number } }>;
}): SnapCandidate[] {
  const out: SnapCandidate[] = [];
  for (const pad of input.pads ?? []) out.push({ kind: 'pad-center', point: pad.center, id: pad.id });
  for (const t of input.tracks ?? []) {
    out.push({ kind: 'track-endpoint', point: t.a, id: t.id });
    out.push({ kind: 'track-endpoint', point: t.b, id: t.id });
    out.push({ kind: 'midpoint', point: { x: (t.a.x + t.b.x) / 2, y: (t.a.y + t.b.y) / 2 }, id: t.id });
  }
  const tracks = input.tracks ?? [];
  for (let i = 0; i < tracks.length; i++) {
    const ti = tracks[i];
    if (!ti) continue;
    for (let j = i + 1; j < tracks.length; j++) {
      const tj = tracks[j];
      if (!tj) continue;
      const hit = segmentIntersectionPoint(ti.a, ti.b, tj.a, tj.b);
      if (hit) out.push({ kind: 'intersection', point: hit });
    }
  }
  return out;
}

/** Local segment-intersection helper (kept here so the UI state module stays dependency-free). */
function segmentIntersectionPoint(
  a: { x: number; y: number }, b: { x: number; y: number },
  c: { x: number; y: number }, d: { x: number; y: number }
): { x: number; y: number } | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/**
 * Resolve the snap under the cursor. Within `radiusMm`, the highest-priority candidate
 * wins (ties broken by distance); the grid candidate always applies when enabled.
 */
export function resolveSnap(
  cursor: { x: number; y: number },
  candidates: SnapCandidate[],
  opts?: { radiusMm?: number; gridMm?: number; enabled?: SnapKind[] }
): SnapResult | null {
  const radius = Math.max(0, opts?.radiusMm ?? 0.5);
  const enabled = opts?.enabled ? new Set(opts.enabled) : null;
  const usable = candidates.filter((c) => (!enabled || enabled.has(c.kind)) && Number.isFinite(c.point.x) && Number.isFinite(c.point.y));
  const within = usable
    .map((c) => ({ c, d: Math.hypot(c.point.x - cursor.x, c.point.y - cursor.y) }))
    .filter((x) => x.d <= radius);
  const gridMm = opts?.gridMm;
  const gridAllowed = !enabled || enabled.has('grid');
  if (gridMm !== undefined && gridMm > 0 && gridAllowed) {
    const p = { x: Math.round(cursor.x / gridMm) * gridMm, y: Math.round(cursor.y / gridMm) * gridMm };
    within.push({ c: { kind: 'grid', point: p }, d: Math.hypot(p.x - cursor.x, p.y - cursor.y) });
  }
  if (within.length === 0) return null;
  within.sort((a, b) => snapPriority(a.c.kind) - snapPriority(b.c.kind) || a.d - b.d);
  const best = within[0];
  if (!best) return null;
  return {
    kind: best.c.kind,
    point: { x: best.c.point.x, y: best.c.point.y },
    id: best.c.id,
    distanceMm: Math.round(best.d * 1e6) / 1e6,
    priority: snapPriority(best.c.kind),
    color: SNAP_COLORS[best.c.kind]
  };
}

/** Render data for the snap indicator overlay. */
export function snapIndicator(result: SnapResult | null): { x: number; y: number; kind: SnapKind; color: string; label: string } | null {
  if (!result) return null;
  return { x: result.point.x, y: result.point.y, kind: result.kind, color: result.color, label: result.kind.replace('-', ' ') };
}

/* ------------------------------------------------------------------ */
/* 0292: multi-layer selection + active-layer dimming                  */
/* ------------------------------------------------------------------ */

export interface LayerViewState {
  activeLayer: string;
  visible: Record<string, boolean>;
  selected: Record<string, boolean>;
}

/** 1 for the active layer, dimmed for visible layers, 0 for hidden layers. */
export function layerOpacity(layer: string, state: LayerViewState): number {
  if (!(state.visible[layer] ?? true)) return 0;
  if (layer === state.activeLayer) return 1;
  return 0.25;
}

export function visibleSelectedLayers(state: LayerViewState): string[] {
  return Object.keys(state.selected).filter((l) => state.selected[l] && (state.visible[l] ?? true)).sort();
}

/** Items on hidden layers are never deletable, even when their ids are selected. */
export function filterDeletableItems<T extends { id: string; layer: string; locked?: boolean }>(
  items: T[],
  selectedIds: ReadonlySet<string>,
  state: LayerViewState
): { deletable: T[]; skipped: T[]; locked: T[] } {
  const deletable: T[] = [];
  const skipped: T[] = [];
  const locked: T[] = [];
  for (const item of items) {
    if (!selectedIds.has(item.id)) continue;
    if (item.locked) locked.push(item);
    else if (state.visible[item.layer] ?? true) deletable.push(item);
    else skipped.push(item);
  }
  return { deletable, skipped, locked };
}

/* ------------------------------------------------------------------ */
/* 0274: locked footprints/traces/vias reject every mutation           */
/* ------------------------------------------------------------------ */

export type PcbLockableKind = 'footprint' | 'trace' | 'via';
export type PcbEditOperation = 'move' | 'delete' | 'rotate' | 'flip' | 'shove' | 'autoroute';

export interface PcbLockableItem {
  id: string;
  kind?: PcbLockableKind;
  locked?: boolean;
}

export interface LockedEditGuard<T extends PcbLockableItem> {
  operation: PcbEditOperation;
  editable: T[];
  blocked: T[];
  messages: string[];
}

/** Human-readable explanation shown when an edit is refused. */
export function lockedEditMessage(item: PcbLockableItem, operation: PcbEditOperation): string {
  return `${item.kind ?? 'object'} ${item.id} is locked: ${operation} refused.`;
}

/**
 * Split the selected items into editable and lock-blocked sets. A locked
 * footprint, trace or via may not be moved, deleted, rotated, flipped, shoved
 * or modified by the autorouter until it is explicitly unlocked.
 */
export function guardLockedEdits<T extends PcbLockableItem>(
  items: ReadonlyArray<T>,
  operation: PcbEditOperation,
  selectedIds?: ReadonlySet<string>
): LockedEditGuard<T> {
  const editable: T[] = [];
  const blocked: T[] = [];
  for (const item of items) {
    if (selectedIds && !selectedIds.has(item.id)) continue;
    if (item.locked) blocked.push(item);
    else editable.push(item);
  }
  return { operation, editable, blocked, messages: blocked.map((item) => lockedEditMessage(item, operation)) };
}

/* ------------------------------------------------------------------ */
/* 0293: zoom-safe hit testing in screen space                         */
/* ------------------------------------------------------------------ */

export interface HitPad {
  id: string;
  center: { x: number; y: number };
  /** Circular pad radius, or half-extents for rectangular pads. */
  radiusMm?: number;
  sizeMm?: { w: number; h: number };
}

export interface HitTestResult {
  id: string;
  distanceMm: number;
  toleranceMm: number;
  edgeDistanceMm: number;
}

/**
 * Hit test pads with a screen-space tolerance converted to world units by the zoom,
 * so fine-pitch pads stay individually selectable at any zoom level.
 */
export function hitTestPads(
  cursorWorld: { x: number; y: number },
  pads: HitPad[],
  opts?: { screenTolerancePx?: number; zoomPxPerMm?: number; minWorldToleranceMm?: number }
): HitTestResult | null {
  const pxTol = Math.max(0, opts?.screenTolerancePx ?? 8);
  const zoom = Math.max(1e-6, opts?.zoomPxPerMm ?? 10);
  const toleranceMm = Math.max(opts?.minWorldToleranceMm ?? 0, pxTol / zoom);
  let best: HitTestResult | null = null;
  for (const pad of pads) {
    const size = pad.sizeMm ? Math.max(pad.sizeMm.w, pad.sizeMm.h) / 2 : Math.max(0, pad.radiusMm ?? 0);
    const dist = Math.hypot(cursorWorld.x - pad.center.x, cursorWorld.y - pad.center.y);
    const edge = Math.max(0, dist - size);
    if (edge > toleranceMm) continue;
    if (!best || edge < best.edgeDistanceMm) {
      best = { id: pad.id, distanceMm: Math.round(dist * 1e6) / 1e6, toleranceMm: Math.round(toleranceMm * 1e6) / 1e6, edgeDistanceMm: Math.round(edge * 1e6) / 1e6 };
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* 0294: board origin configuration reflected in exports              */
/* ------------------------------------------------------------------ */

export type BoardOriginMode = 'board' | 'grid' | 'drill' | 'gerber-aux';

export interface BoardOriginConfig {
  mode: BoardOriginMode;
  xMm: number;
  yMm: number;
}

export const DEFAULT_BOARD_ORIGIN: Readonly<BoardOriginConfig> = Object.freeze({ mode: 'board', xMm: 0, yMm: 0 });

/** Board coordinates → export coordinates (origin is subtracted). */
export function toExportPoint(p: { x: number; y: number }, origin: BoardOriginConfig): { x: number; y: number } {
  return { x: p.x - origin.xMm, y: p.y - origin.yMm };
}

/** Export coordinates → board coordinates. */
export function fromExportPoint(p: { x: number; y: number }, origin: BoardOriginConfig): { x: number; y: number } {
  return { x: p.x + origin.xMm, y: p.y + origin.yMm };
}

/** Gerber 4.6 coordinate in integer nanometers (1 unit = 1e-6 mm = 1 nm). */
export function formatGerberCoord(mm: number): string {
  return String(Math.round(mm * 1e6));
}

/** Excellon metric coordinate with 3 decimals. */
export function formatExcellonCoord(mm: number): string {
  return (Math.round(mm * 1000) / 1000).toFixed(3);
}

/** Origin offsets formatted for each export consumer. */
export function exportOriginSummary(origin: BoardOriginConfig): {
  offsetMm: { x: number; y: number };
  gerber: { x: string; y: string };
  excellon: { x: string; y: string };
  mode: BoardOriginMode;
} {
  return {
    offsetMm: { x: origin.xMm, y: origin.yMm },
    gerber: { x: formatGerberCoord(origin.xMm), y: formatGerberCoord(origin.yMm) },
    excellon: { x: formatExcellonCoord(origin.xMm), y: formatExcellonCoord(origin.yMm) },
    mode: origin.mode
  };
}

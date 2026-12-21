/* 3D AABB collision, standoffs, HDRI presets, drill alignment, X-ray mask & drop-in animation (strict TS, zero deps). */

interface Box3D {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}

/** Check whether two 3D axis-aligned bounding boxes collide or violate a uniform clearance (mm). */
export function checkAabbCollision(a: Box3D, b: Box3D, clearanceMm = 0): boolean {
  const c = Math.max(0, clearanceMm);
  return (
    a.maxX + c > b.minX && a.minX - c < b.maxX &&
    a.maxY + c > b.minY && a.minY - c < b.maxY &&
    a.maxZ + c > b.minZ && a.minZ - c < b.maxZ
  );
}

/** Compute four corner standoff mounting-hole coordinates inset from board edges (mm). */
export function computeStandoffPositions(
  boardW: number,
  boardH: number,
  insetMm = 3.5,
  standoffHeightMm = 6.0
): Array<{ xMm: number; yMm: number; heightMm: number }> {
  return [
    { xMm: insetMm, yMm: insetMm, heightMm: standoffHeightMm },
    { xMm: boardW - insetMm, yMm: insetMm, heightMm: standoffHeightMm },
    { xMm: insetMm, yMm: boardH - insetMm, heightMm: standoffHeightMm },
    { xMm: boardW - insetMm, yMm: boardH - insetMm, heightMm: standoffHeightMm }
  ];
}

export const HDRI_LIGHTING_PRESETS: ReadonlyArray<{ id: 'studio' | 'daylight' | 'workbench'; exposure: number; aoStrength: number }> = [
  { id: 'studio', exposure: 1.0, aoStrength: 0.45 },
  { id: 'daylight', exposure: 1.15, aoStrength: 0.30 },
  { id: 'workbench', exposure: 0.92, aoStrength: 0.60 }
];

/** Measure radial misalignment (mm) between PCB mounting holes and enclosure boss centers. */
export function verifyDrillHoleAlignment(
  pcbHoles: Array<{ x: number; y: number }>,
  enclosureBosses: Array<{ x: number; y: number }>,
  toleranceMm = 0.25
): { ok: boolean; maxErrorMm: number } {
  let maxErrorMm = 0;
  for (const h of pcbHoles) {
    if (enclosureBosses.length === 0) continue;
    const best = Math.min(...enclosureBosses.map((b) => Math.hypot(h.x - b.x, h.y - b.y)));
    if (best > maxErrorMm) maxErrorMm = best;
  }
  const rounded = Math.round(maxErrorMm * 1000) / 1000;
  return { ok: rounded <= toleranceMm, maxErrorMm: rounded };
}

/** Filter 3D component list for bare-PCB inspection mode. */
export function filterVisibleParts3d<T>(parts: T[], showParts: boolean): T[] {
  return showParts ? parts.slice() : [];
}

/** Return soldermask opacity supporting X-ray copper trace inspection mode. */
export function getSoldermaskOpacity(xrayMode: boolean): number {
  return xrayMode ? 0.32 : 0.95;
}

/** Compute eased staggered drop-in animation progress (`0..1`) for component assembly playback. */
export function getDropInProgress(globalTimeSec: number, index: number, staggerSec = 0.08, durationSec = 0.35): number {
  const local = (globalTimeSec - index * staggerSec) / Math.max(0.01, durationSec);
  const t = Math.max(0, Math.min(1, local));
  return Math.round((1 - (1 - t) * (1 - t)) * 1000) / 1000;
}

/** Return IDs of 3D mesh objects attached to the active highlighted electrical net. */
export function getHighlightedNetMeshes<T extends { id: string; net?: string }>(meshes: T[], activeNet: string | null): string[] {
  if (!activeNet) return [];
  return meshes.filter((m) => m.net === activeNet).map((m) => m.id);
}

/** Construct a translucent red keep-out 3D bounding volume descriptor. */
export function buildKeepoutVolumeBox(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  heightMm = 8
): { id: string; box: Box3D; colorHex: string; opacity: number } {
  return {
    id,
    box: { minX: x, minY: y, minZ: 0, maxX: x + w, maxY: y + h, maxZ: heightMm },
    colorHex: '#ef4444',
    opacity: 0.25
  };
}

/** Return canonical north-up top-down 3D camera pose. */
export function getNorthUpCameraPose(distanceMm = 140): {
  azimuthDeg: number;
  elevationDeg: number;
  distanceMm: number;
  target: [number, number, number];
} {
  return { azimuthDeg: 0, elevationDeg: 90, distanceMm, target: [0, 0, 0] };
}

/** Dimensioned bounding-box stand-in shown when a 3D component model is missing or broken. */
export function buildMissingModelStandIn(
  ref: string,
  sizeMm: { w: number; h: number; d: number },
  opts: { colorHex?: string; opacity?: number } = {}
): {
  ref: string;
  kind: 'standin';
  box: Box3D;
  sizeMm: { w: number; h: number; d: number };
  colorHex: string;
  opacity: number;
  label: string;
} {
  const safe = (v: number) => (Number.isFinite(v) ? Math.max(0.05, Math.abs(v)) : 0.05);
  const w = safe(sizeMm.w);
  const h = safe(sizeMm.h);
  const d = safe(sizeMm.d);
  const opacity = Number.isFinite(opts.opacity) ? Math.max(0.05, Math.min(1, opts.opacity as number)) : 0.35;
  return {
    ref,
    kind: 'standin',
    box: { minX: -w / 2, minY: -h / 2, minZ: 0, maxX: w / 2, maxY: h / 2, maxZ: d },
    sizeMm: { w, h, d },
    colorHex: opts.colorHex ?? '#f59e0b',
    opacity,
    label: `${ref} · ${w.toFixed(2)}×${h.toFixed(2)}×${d.toFixed(2)} mm (model missing)`
  };
}

type StackLayer = { id: string; zMm: number; transparent?: boolean };

/**
 * Order 3D stack layers for transparency: opaque layers front-to-back, transparent
 * layers back-to-front, with per-layer polygon offsets so coplanar masks never z-fight.
 */
export function resolveTransparentLayerOrder(layers: StackLayer[]): Array<{ id: string; order: number; polygonOffset: { factor: number; units: number } }> {
  const sorted = layers
    .map((l, i) => ({ ...l, i }))
    .sort((a, b) => {
      const at = a.transparent ? 1 : 0;
      const bt = b.transparent ? 1 : 0;
      if (at !== bt) return at - bt;
      return a.transparent ? a.zMm - b.zMm : b.zMm - a.zMm;
    });
  return sorted.map((l, order) => ({
    id: l.id,
    order,
    polygonOffset: l.transparent ? { factor: -1, units: -order } : { factor: 1, units: order }
  }));
}

/** Clamp a cross-section cut plane to the physical board span (mm) so cutaways never invert. */
export function clampCutawayPlane(cutZMm: number, boardThicknessMm: number): number {
  const t = Number.isFinite(boardThicknessMm) ? Math.max(0, boardThicknessMm) : 0;
  const z = Number.isFinite(cutZMm) ? cutZMm : 0;
  return Math.max(-t / 2, Math.min(t / 2, z));
}

export type Viewer3dLayerKind = 'mask' | 'copper' | 'silk' | 'substrate' | 'body';

export interface Viewer3dLayer {
  id: string;
  zMm: number;
  kind?: Viewer3dLayerKind;
  transparent?: boolean;
}

export interface Viewer3dRenderStep {
  id: string;
  order: number;
  opacity: number;
  /** Applied to the material so coplanar layers never z-fight. */
  polygonOffset: { factor: number; units: number };
  /** Layer is above the cut plane and must be section-clipped. */
  clipped: boolean;
  /** Thermal false-color overlay step (drawn last, slightly in front). */
  thermal: boolean;
}

export interface Viewer3dRenderPlanOptions {
  /** Cross-section plane in mm; when set, layers above it are clipped. */
  cutawayZMm?: number;
  boardThicknessMm?: number;
  /** Draw the ironbow thermal overlay on top of the stack. */
  thermalOverlay?: boolean;
  /** X-ray mode lowers mask opacity so copper is visible. */
  xray?: boolean;
}

/**
 * Compose the full 3D viewer render plan: transparent solder mask, cutaway inner
 * layers and an optional thermal overlay, each with a unique polygon offset so
 * coplanar surfaces never z-fight.
 */
export function buildViewer3dRenderPlan(
  layers: readonly Viewer3dLayer[],
  opts: Viewer3dRenderPlanOptions = {}
): Viewer3dRenderStep[] {
  const thickness = Number.isFinite(opts.boardThicknessMm) ? Math.max(0, opts.boardThicknessMm as number) : 1.6;
  const hasCut = opts.cutawayZMm !== undefined && Number.isFinite(opts.cutawayZMm);
  const cutZ = hasCut ? clampCutawayPlane(opts.cutawayZMm as number, thickness) : 0;
  const xray = opts.xray === true;
  const ordered = resolveTransparentLayerOrder(
    layers.map((l) => ({ id: l.id, zMm: Number.isFinite(l.zMm) ? l.zMm : 0, transparent: l.transparent || l.kind === 'mask' }))
  );
  const byId = new Map(layers.map((l) => [l.id, l]));
  const steps: Viewer3dRenderStep[] = ordered.map((entry, order) => {
    const layer = byId.get(entry.id);
    const kind = layer?.kind ?? 'substrate';
    const opacity = kind === 'mask' ? getSoldermaskOpacity(xray) : layer?.transparent ? 0.5 : 1;
    return {
      id: entry.id,
      order,
      opacity,
      polygonOffset: entry.polygonOffset,
      clipped: hasCut && (layer?.zMm ?? 0) > cutZ,
      thermal: false
    };
  });
  if (opts.thermalOverlay) {
    // Thermal overlay sits in front of every other layer with its own offset slot.
    const order = steps.length;
    steps.push({
      id: '__thermal__',
      order,
      opacity: 0.72,
      polygonOffset: { factor: -2, units: -order },
      clipped: false,
      thermal: true
    });
  }
  return steps;
}

/* 3D AABB collision, standoffs, HDRI presets, drill alignment, X-ray mask & drop-in animation (strict TS, zero deps). */

export interface Box3D {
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

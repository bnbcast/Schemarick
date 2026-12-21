/* 3D PCB viewer camera presets, materials, exploded view, height check & thermal mapping (strict TS, zero deps). */

interface CameraPose {
  name: string;
  azimuthDeg: number;
  elevationDeg: number;
  distanceMm: number;
  target: [number, number, number];
}

/** Standard 3D PCB inspection camera angle presets. */
export const CAMERA_PRESETS: Record<'top' | 'bottom' | 'front' | 'iso', CameraPose> = {
  top: { name: 'Top', azimuthDeg: 0, elevationDeg: 90, distanceMm: 140, target: [0, 0, 0] },
  bottom: { name: 'Bottom', azimuthDeg: 0, elevationDeg: -90, distanceMm: 140, target: [0, 0, 0] },
  front: { name: 'Front', azimuthDeg: 0, elevationDeg: 0, distanceMm: 140, target: [0, 0, 0] },
  iso: { name: 'Isometric', azimuthDeg: 45, elevationDeg: 35.264, distanceMm: 165, target: [0, 0, 0] }
};

/** Resolve keyboard shortcut (`1`=top, `2`=bottom, `3`=front, `4`=iso) to a camera pose. */
export function cameraPresetForKey(key: string): CameraPose | null {
  if (key === '1') return CAMERA_PRESETS.top;
  if (key === '2') return CAMERA_PRESETS.bottom;
  if (key === '3') return CAMERA_PRESETS.front;
  if (key === '4') return CAMERA_PRESETS.iso;
  return null;
}

interface BoardMaterialSwatch {
  id: 'fr4-matte' | 'fr4-glossy' | 'aluminum-core';
  baseHex: string;
  roughness: number;
  metalness: number;
}

/** Physical material presets for 3D PCB substrate and finish rendering. */
export const PCB_MATERIAL_PRESETS: Record<BoardMaterialSwatch['id'], BoardMaterialSwatch> = {
  'fr4-matte': { id: 'fr4-matte', baseHex: '#1a4731', roughness: 0.78, metalness: 0.05 },
  'fr4-glossy': { id: 'fr4-glossy', baseHex: '#155e3c', roughness: 0.30, metalness: 0.08 },
  'aluminum-core': { id: 'aluminum-core', baseHex: '#cbd5e1', roughness: 0.35, metalness: 0.85 }
};

export function getBoardMaterialSwatch(id: BoardMaterialSwatch['id']): BoardMaterialSwatch {
  return PCB_MATERIAL_PRESETS[id] ?? PCB_MATERIAL_PRESETS['fr4-matte'];
}

/** Compute Z-axis offsets (mm) for an exploded 3D layer stackup view. */
export function computeExplodedLayerOffsets(spread01: number): Record<'B.Silk' | 'B.Mask' | 'B.Cu' | 'Core' | 'F.Cu' | 'F.Mask' | 'F.Silk' | 'Parts', number> {
  const safe = Number.isFinite(spread01) ? spread01 : 0;
  const s = Math.max(0, Math.min(1, safe)) * 12;
  return {
    'B.Silk': -s * 1.5,
    'B.Mask': -s * 1.0,
    'B.Cu': -s * 0.5,
    Core: 0,
    'F.Cu': s * 0.5,
    'F.Mask': s * 1.0,
    'F.Silk': s * 1.5,
    Parts: s * 2.2
  };
}

/** Check component Z heights against a maximum enclosure clearance envelope (mm). */
export function checkMaxComponentHeight(
  parts: Array<{ ref: string; heightMm: number }>,
  maxEnclosureMm: number
): { ok: boolean; violations: Array<{ ref: string; heightMm: number; overMm: number }> } {
  const maxH = Number.isFinite(maxEnclosureMm) ? Math.max(0, maxEnclosureMm) : Infinity;
  const violations = parts
    .filter((p) => Number.isFinite(p.heightMm) && p.heightMm > maxH)
    .map((p) => ({ ref: p.ref, heightMm: p.heightMm, overMm: Math.round((p.heightMm - maxH) * 100) / 100 }));
  return { ok: violations.length === 0, violations };
}

/** Filter 3D points/components visible below a horizontal cross-section cut plane `cutZ`. */
export function clipItemsByPlaneZ<T extends { z: number }>(items: T[], cutZ: number): T[] {
  if (!Number.isFinite(cutZ)) return items.slice();
  return items.filter((item) => Number.isFinite(item.z) && item.z <= cutZ);
}

/** Map normalized temperature `0..1` to an ironbow false-color thermal camera hex string. */
export function thermalFalseColor(norm01: number): string {
  const safe = Number.isFinite(norm01) ? norm01 : 0;
  const t = Math.max(0, Math.min(1, safe));
  if (t < 0.25) return '#1e1b4b';
  if (t < 0.5) return '#9333ea';
  if (t < 0.75) return '#f97316';
  return '#fef08a';
}

/** Compute 3D caliper Euclidean distance between two coordinates in millimeters. */
export function measure3dDistanceMm(
  a: [number, number, number],
  b: [number, number, number]
): number {
  return Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1000) / 1000;
}

/** Store and recall custom named 3D camera viewpoints per project. */
export class CameraViewpointStore {
  private poses = new Map<string, CameraPose>();

  save(pose: CameraPose): void {
    this.poses.set(pose.name, { ...pose, target: [...pose.target] as [number, number, number] });
  }

  get(name: string): CameraPose | null {
    const p = this.poses.get(name);
    return p ? { ...p, target: [...p.target] as [number, number, number] } : null;
  }

  list(): string[] {
    return Array.from(this.poses.keys());
  }
}

/**
 * Tune near/far camera clip planes from the scene bounding box. Keeping `near`
 * proportional to the viewing distance preserves Z-buffer precision on both
 * huge and wafer-thin boards (the classic thin-PCB z-fighting case).
 */
export function computeDynamicClipPlanes(
  bounds: { min: [number, number, number]; max: [number, number, number] },
  opts: { distanceMm?: number; minNearMm?: number; farPaddingRatio?: number } = {}
): { near: number; far: number; depthRange: number; nearFarRatio: number; sceneRadiusMm: number } {
  const finite = (v: number) => (Number.isFinite(v) ? v : 0);
  const sx = Math.abs(finite(bounds.max[0]) - finite(bounds.min[0]));
  const sy = Math.abs(finite(bounds.max[1]) - finite(bounds.min[1]));
  const sz = Math.abs(finite(bounds.max[2]) - finite(bounds.min[2]));
  const diagonal = Math.hypot(sx, sy, sz);
  const radius = Math.max(0.5, diagonal / 2);
  const distance = Number.isFinite(opts.distanceMm) && (opts.distanceMm as number) > radius
    ? (opts.distanceMm as number)
    : radius * 3;
  const minNear = Number.isFinite(opts.minNearMm) ? Math.max(1e-3, opts.minNearMm as number) : 0.05;
  const pad = Number.isFinite(opts.farPaddingRatio) ? Math.max(0, opts.farPaddingRatio as number) : 0.25;
  const near = Math.max(minNear, distance - radius);
  const far = Math.max(near + 1e-3, distance + radius + diagonal * pad);
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    near: round(near),
    far: round(far),
    depthRange: round(far - near),
    nearFarRatio: round(far / near),
    sceneRadiusMm: round(radius)
  };
}

/** Signed alignment error (mm) between a measured feature and its nominal board position. */
export function featureAlignmentErrorMm(measuredMm: number, nominalMm: number): number {
  const m = Number.isFinite(measuredMm) ? measuredMm : 0;
  const n = Number.isFinite(nominalMm) ? nominalMm : 0;
  return Math.round((m - n) * 1000) / 1000;
}

/** Scale that fits a fixed-size 3D board into the viewport, leaving a margin. */
export function compute3dFitScale(
  viewW: number,
  viewH: number,
  boardW: number,
  boardH: number,
  marginRatio = 0.08,
  minScale = 0.12,
  maxScale = 8
): number {
  const vw = Number.isFinite(viewW) ? Math.max(1, viewW) : 1;
  const vh = Number.isFinite(viewH) ? Math.max(1, viewH) : 1;
  const bw = Number.isFinite(boardW) && boardW > 0 ? boardW : 1;
  const bh = Number.isFinite(boardH) && boardH > 0 ? boardH : 1;
  const margin = Number.isFinite(marginRatio) ? Math.max(0, Math.min(0.5, marginRatio)) : 0.08;
  const lo = Number.isFinite(minScale) && minScale > 0 ? minScale : 0.12;
  const hi = Number.isFinite(maxScale) && maxScale >= lo ? maxScale : Math.max(lo, 8);
  const raw = Math.min(vw / bw, vh / bh) * (1 - margin);
  return Math.max(lo, Math.min(hi, Number(raw.toFixed(4))));
}

export type AlignmentFeatureKind = 'pad' | 'hole' | 'silkscreen' | 'body3d';

export interface AlignmentFeature {
  id: string;
  kind: AlignmentFeatureKind;
  /** Nominal design position in board millimetres. */
  nominal: { x: number; y: number; z?: number };
  /** Position actually emitted by the 3D viewer. */
  rendered: { x: number; y: number; z?: number };
}

export interface AlignmentKindReport {
  count: number;
  maxErrorMm: number;
  worstId: string | null;
}

export interface AlignmentAudit {
  ok: boolean;
  toleranceMm: number;
  maxErrorMm: number;
  byKind: Record<AlignmentFeatureKind, AlignmentKindReport>;
  offenders: Array<{ id: string; kind: AlignmentFeatureKind; errorMm: number }>;
}

const ALIGNMENT_KINDS: readonly AlignmentFeatureKind[] = ['pad', 'hole', 'silkscreen', 'body3d'];

/**
 * Audit pads, drill holes, silkscreen and 3D bodies against their nominal board
 * positions. A feature passes when its 2D (or full 3D when both sides carry a
 * `z`) error is within tolerance.
 */
export function audit3dFeatureAlignment(features: readonly AlignmentFeature[], toleranceMm = 0.05): AlignmentAudit {
  const tol = Number.isFinite(toleranceMm) ? Math.max(0, toleranceMm) : 0.05;
  const byKind = {} as Record<AlignmentFeatureKind, AlignmentKindReport>;
  for (const kind of ALIGNMENT_KINDS) byKind[kind] = { count: 0, maxErrorMm: 0, worstId: null };
  const offenders: AlignmentAudit['offenders'] = [];
  let maxErrorMm = 0;
  for (const f of features) {
    if (!f || !ALIGNMENT_KINDS.includes(f.kind)) continue;
    const dx = (Number.isFinite(f.rendered.x) ? f.rendered.x : 0) - (Number.isFinite(f.nominal.x) ? f.nominal.x : 0);
    const dy = (Number.isFinite(f.rendered.y) ? f.rendered.y : 0) - (Number.isFinite(f.nominal.y) ? f.nominal.y : 0);
    const hasZ = f.rendered.z !== undefined && f.nominal.z !== undefined;
    const dz = hasZ
      ? (Number.isFinite(f.rendered.z as number) ? (f.rendered.z as number) : 0) -
        (Number.isFinite(f.nominal.z as number) ? (f.nominal.z as number) : 0)
      : 0;
    const errorMm = Math.round(Math.hypot(dx, dy, dz) * 1000) / 1000;
    const report = byKind[f.kind];
    report.count++;
    if (errorMm > report.maxErrorMm) {
      report.maxErrorMm = errorMm;
      report.worstId = f.id;
    }
    if (errorMm > maxErrorMm) maxErrorMm = errorMm;
    if (errorMm > tol) offenders.push({ id: f.id, kind: f.kind, errorMm });
  }
  offenders.sort((a, b) => b.errorMm - a.errorMm);
  return { ok: offenders.length === 0, toleranceMm: tol, maxErrorMm, byKind, offenders };
}


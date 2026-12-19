/* 3D PCB viewer camera presets, materials, exploded view, height check & thermal mapping (strict TS, zero deps). */

export interface CameraPose {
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

export interface BoardMaterialSwatch {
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
  const s = Math.max(0, Math.min(1, spread01)) * 12;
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
  const violations = parts
    .filter((p) => p.heightMm > maxEnclosureMm)
    .map((p) => ({ ref: p.ref, heightMm: p.heightMm, overMm: Math.round((p.heightMm - maxEnclosureMm) * 100) / 100 }));
  return { ok: violations.length === 0, violations };
}

/** Filter 3D points/components visible below a horizontal cross-section cut plane `cutZ`. */
export function clipItemsByPlaneZ<T extends { z: number }>(items: T[], cutZ: number): T[] {
  return items.filter((item) => item.z <= cutZ);
}

/** Map normalized temperature `0..1` to an ironbow false-color thermal camera hex string. */
export function thermalFalseColor(norm01: number): string {
  const t = Math.max(0, Math.min(1, norm01));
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

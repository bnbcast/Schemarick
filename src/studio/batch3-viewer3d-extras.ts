import { reportCaughtError } from './error-reporting.ts';
/* Batch 3: 3D PCB Viewer scene descriptors, procedural component meshes (IC/R/C/LED/servo/headers/connectors),
 * relief heightmap, raytraced/turntable/AR export, enclosure STL/OBJ import, legibility & shadow configs,
 * 3D breadboard jumpers, live OLED texture, spinning fan, stepper pointer, GPU disposal & thermal shader.
 * Strict TypeScript, zero dependencies.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// 0351. Real WebGL / Three.js interactive 3D PCB viewer scene descriptor
export interface Pcb3dSceneConfig {
  backend: 'webgl2' | 'webgl1' | 'canvas2d-fallback';
  boardSizeMm: [number, number, number];
  solderMaskColor: string;
  copperRoughness: number;
  shadowsEnabled: boolean;
  camera: { pos: Vec3; target: Vec3; fovDeg: number };
}

export function createPcb3dSceneConfig(widthMm: number, heightMm: number, thicknessMm = 1.6): Pcb3dSceneConfig {
  return {
    backend: 'webgl2',
    boardSizeMm: [widthMm, thicknessMm, heightMm],
    solderMaskColor: '#1b5e20',
    copperRoughness: 0.28,
    shadowsEnabled: true,
    camera: { pos: { x: 0, y: Math.max(widthMm, heightMm) * 1.1, z: heightMm * 0.9 }, target: { x: 0, y: 0, z: 0 }, fovDeg: 38 }
  };
}

// 0353. Realistic raised 3D models for DIP, SOIC, QFP, QFN, BGA
export type IcPackageKind = 'DIP' | 'SOIC' | 'QFP' | 'QFN' | 'BGA';

export function buildIc3dGeometrySpec(pkg: IcPackageKind, pinCount: number): {
  pkg: IcPackageKind;
  bodyMm: Vec3;
  leadCount: number;
  leadPitchMm: number;
  hasExposedPad: boolean;
} {
  const pitch: Record<IcPackageKind, number> = { DIP: 2.54, SOIC: 1.27, QFP: 0.5, QFN: 0.5, BGA: 0.8 };
  const sidePins = Math.max(2, pkg === 'QFP' || pkg === 'QFN' ? Math.ceil(pinCount / 4) : Math.ceil(pinCount / 2));
  const span = Number((sidePins * pitch[pkg] + 1.4).toFixed(2));
  const bodyZ = pkg === 'DIP' ? 3.3 : pkg === 'SOIC' ? 1.75 : pkg === 'QFP' ? 1.4 : pkg === 'QFN' ? 0.85 : 1.1;
  return {
    pkg,
    bodyMm: { x: span, y: bodyZ, z: pkg === 'DIP' ? 6.6 : pkg === 'SOIC' ? 3.9 : span },
    leadCount: pinCount,
    leadPitchMm: pitch[pkg],
    hasExposedPad: pkg === 'QFN'
  };
}

// 0354. 3D axial resistor bodies with accurate color bands
export function buildResistor3dSpec(resistanceOhm: number, wattage = 0.25): {
  bodyLengthMm: number;
  bodyRadiusMm: number;
  bands: string[];
} {
  const colors = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
  const r = Math.max(1, resistanceOhm);
  const exp = Math.max(0, Math.floor(Math.log10(r)) - 1);
  const sig = Math.round(r / Math.pow(10, exp));
  const d1 = Math.min(9, Math.floor(sig / 10));
  const d2 = Math.min(9, sig % 10);
  const scale = wattage >= 1 ? 1.6 : wattage >= 0.5 ? 1.25 : 1;
  return {
    bodyLengthMm: Number((6.3 * scale).toFixed(2)),
    bodyRadiusMm: Number((1.2 * scale).toFixed(2)),
    bands: [colors[d1] ?? 'brown', colors[d2] ?? 'black', colors[Math.min(9, exp)] ?? 'brown', 'gold']
  };
}

// 0355. 3D radial electrolytic & ceramic capacitor models
export function buildCapacitor3dSpec(type: 'electrolytic' | 'ceramic', capacitanceUf: number): {
  type: 'electrolytic' | 'ceramic';
  diameterMm: number;
  heightMm: number;
  polarityStripe: boolean;
} {
  if (type === 'ceramic') return { type, diameterMm: 4.0, heightMm: 4.5, polarityStripe: false };
  const d = capacitanceUf >= 470 ? 10 : capacitanceUf >= 100 ? 8 : capacitanceUf >= 10 ? 5 : 4;
  return { type, diameterMm: d, heightMm: d * 1.4, polarityStripe: true };
}

// 0356. 3D glowing translucent LED domes matching live brightness
export function computeLed3dGlow(colorHex: string, duty01: number): {
  emissiveColor: string;
  emissiveIntensity: number;
  opacity: number;
  radiusMm: number;
} {
  const d = Math.max(0, Math.min(1, duty01));
  return {
    emissiveColor: colorHex,
    emissiveIntensity: Number((d * 2.8).toFixed(3)),
    opacity: Number((0.45 + 0.5 * d).toFixed(2)),
    radiusMm: 2.5
  };
}

// 0357. 3D servo horn rotating live with simulation angle
export function servoHornTransformDeg(angleDeg: number): { rotationZDeg: number; clampedDeg: number } {
  const clampedDeg = Math.max(0, Math.min(180, angleDeg));
  return { rotationZDeg: Number((clampedDeg - 90).toFixed(2)), clampedDeg };
}

// 0358. 3D pin headers (male/female, straight/right-angle)
export function buildPinHeader3dSpec(rows: 1 | 2, pinsPerRow: number, gender: 'male' | 'female', orientation: 'straight' | 'right-angle') {
  return {
    rows,
    pinsPerRow,
    gender,
    orientation,
    pitchMm: 2.54,
    lengthMm: Number((pinsPerRow * 2.54).toFixed(2)),
    heightMm: gender === 'female' ? 8.5 : orientation === 'right-angle' ? 5.2 : 11.5
  };
}

// 0359. 3D USB, HDMI, barrel jack, and RJ45 connectors
export const CONNECTOR_3D_SPECS: Readonly<Record<'USB-C' | 'Micro-USB' | 'HDMI' | 'BarrelJack' | 'RJ45', Vec3>> = {
  'USB-C': { x: 8.94, y: 3.16, z: 7.35 },
  'Micro-USB': { x: 7.5, y: 2.6, z: 5.5 },
  HDMI: { x: 15.0, y: 6.0, z: 11.5 },
  BarrelJack: { x: 9.0, y: 11.0, z: 14.4 },
  RJ45: { x: 16.0, y: 13.5, z: 21.0 }
};

// 0361. 3D soldermask roughness & copper trace relief heightmap
export function generateCopperReliefHeightmap(width: number, height: number, traceMask: Uint8Array, reliefMm = 0.035): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length && i < traceMask.length; i++) {
    out[i] = (traceMask[i] ?? 0) > 0 ? reliefMm : 0;
  }
  return out;
}

// 0367. Raytraced-style screenshot export for project pages
export function createRaytraceScreenshotOptions(width = 1920, height = 1080) {
  return { width, height, samplesPerPixel: 16, toneMapping: 'ACESFilmic' as const, format: 'image/png' as const };
}

// 0368. Turntable GIF/MP4 spinning PCB animation export
export function generateTurntableCameraAngles(frames = 36, elevationDeg = 28): Array<{ frame: number; azimuthDeg: number; elevationDeg: number }> {
  const n = Math.max(4, frames);
  return Array.from({ length: n }, (_, frame) => ({
    frame,
    azimuthDeg: Number(((frame / n) * 360).toFixed(2)),
    elevationDeg
  }));
}

// 0369. VR/AR Quick Look (USDZ/GLB) preview on mobile
export function buildArQuickLookAttributes(glbUrl: string, usdzUrl?: string): Record<string, string> {
  return {
    rel: 'ar',
    'data-glb-src': glbUrl,
    ...(usdzUrl ? { href: usdzUrl } : {}),
    'ar-modes': 'webxr scene-viewer quick-look'
  };
}

// 0372. Import custom enclosure .stl/.obj to test fit
export function parseEnclosureBoundsObj(objText: string): { min: Vec3; max: Vec3; vertexCount: number } | null {
  const lines = objText.split(/\r?\n/);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let count = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('v ')) continue;
    const parts = trimmed.split(/\s+/);
    const x = Number(parts[1]), y = Number(parts[2]), z = Number(parts[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    count++;
  }
  if (count === 0) return null;
  return { min: { x: minX, y: minY, z: minZ }, max: { x: maxX, y: maxY, z: maxZ }, vertexCount: count };
}

// 0374. Silkscreen legibility check at angled viewing distances
export function checkSilkscreenLegibility(fontHeightMm: number, viewingDistanceMm = 300, viewAngleDeg = 45): {
  readable: boolean;
  apparentArcMin: number;
} {
  const cosAngle = Math.max(0.1, Math.cos((viewAngleDeg * Math.PI) / 180));
  const effHeight = fontHeightMm * cosAngle;
  const apparentArcMin = Number(((effHeight / Math.max(1, viewingDistanceMm)) * (180 / Math.PI) * 60).toFixed(2));
  return { readable: apparentArcMin >= 5.0, apparentArcMin };
}

// 0375. Dynamic shadow casting from tall parts
export function computePartShadowProjection(heightMm: number, lightElevDeg = 55): { shadowLengthMm: number } {
  const rad = Math.max(0.1, (lightElevDeg * Math.PI) / 180);
  return { shadowLengthMm: Number((heightMm / Math.tan(rad)).toFixed(2)) };
}

// 0381. Show pin numbers on hover directly in 3D space
export interface Pin3dTooltip {
  ref: string;
  pinNumber: string;
  net: string;
  worldPos: Vec3;
}

export function formatPin3dTooltip(t: Pin3dTooltip): string {
  return `${t.ref}.${t.pinNumber} (${t.net || 'NC'})`;
}

// 0383 & 0384. 3D breadboard mode with real raised jumper arches & bend height control
export function generate3dJumperArchPoints(start: Vec3, end: Vec3, archHeightMm = 12, segments = 16): Vec3[] {
  const pts: Vec3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = start.x + (end.x - start.x) * t;
    const z = start.z + (end.z - start.z) * t;
    const y = start.y + (end.y - start.y) * t + Math.sin(t * Math.PI) * Math.max(2, archHeightMm);
    pts.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: Number(z.toFixed(2)) });
  }
  return pts;
}

// 0385. Realistic battery pack & alligator clip 3D rendering
export function buildBatteryPack3dSpec(cells = 4, cellType: 'AA' | '18650' = 'AA') {
  const cellLen = cellType === '18650' ? 65 : 50.5;
  const cellDia = cellType === '18650' ? 18.4 : 14.5;
  return { cells, cellType, sizeMm: { x: Number((cells * cellDia + 4).toFixed(1)), y: cellDia + 3, z: cellLen + 8 } };
}

// 0386. 3D OLED/LCD live canvas texture updated from sketch
export function createDisplayTextureDescriptor(widthPx: number, heightPx: number, ref: string) {
  return { ref, widthPx, heightPx, flipY: true, filtering: 'nearest' as const, updateRateHz: 30 };
}

// 0387. 3D spinning fan blades matched to PWM RPM
export function fanAngleStepDeg(rpm: number, dtSec: number): number {
  return Number((((rpm / 60) * 360 * dtSec) % 360).toFixed(2));
}

// 0388. 3D stepper shaft angle pointer indicator
export function stepperShaftAngleDeg(steps: number, stepsPerRev = 200, microsteps = 1): number {
  const total = Math.max(1, stepsPerRev * microsteps);
  return Number(((((steps % total) + total) % total) / total * 360).toFixed(2));
}

// 0391. Silkscreen texture crisp mipmap anti-aliasing
export const SILKSCREEN_TEXTURE_FILTER_CONFIG = {
  minFilter: 'LINEAR_MIPMAP_LINEAR' as const,
  magFilter: 'LINEAR' as const,
  anisotropy: 8,
  generateMipmaps: true
};

// 0392. GPU memory disposal & low-power fallback mode
export interface DisposableGpuResource {
  dispose: () => void;
}

export class GpuResourcePool {
  private items: DisposableGpuResource[] = [];

  track(res: DisposableGpuResource): void {
    this.items.push(res);
  }

  disposeAll(): number {
    const count = this.items.length;
    for (const r of this.items) {
      try { r.dispose(); } catch (caught) { reportCaughtError('studio-batch3-viewer3d-extras', caught); /* ignore */ }
    }
    this.items = [];
    return count;
  }

  get size(): number {
    return this.items.length;
  }
}

// 0394. Embeddable 3D interactive preview card for articles
export function build3dEmbedSnippet(projectId: string, width = 640, height = 380): string {
  const safeId = encodeURIComponent(projectId);
  return `<iframe src="/studio?view=3d&embed=1&project=${safeId}" width="${width}" height="${height}" style="border:0;border-radius:8px" loading="lazy" title="3D PCB Preview"></iframe>`;
}

// 0395. Batch render 3D thumbnails for entire component catalog
export function planBatchThumbnailQueue(slugs: ReadonlyArray<string>, batchSize = 24): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < slugs.length; i += batchSize) {
    out.push(slugs.slice(i, i + batchSize));
  }
  return out;
}

// 0396. Compare two PCB revisions side-by-side in 3D
export function diffPcb3dRevisions(
  revA: ReadonlyArray<{ ref: string; x: number; y: number }>,
  revB: ReadonlyArray<{ ref: string; x: number; y: number }>
): { added: string[]; removed: string[]; moved: string[] } {
  const mapA = new Map(revA.map((c) => [c.ref, c]));
  const mapB = new Map(revB.map((c) => [c.ref, c]));
  const added: string[] = [];
  const removed: string[] = [];
  const moved: string[] = [];
  for (const [ref, b] of mapB) {
    const a = mapA.get(ref);
    if (!a) added.push(ref);
    else if (Math.hypot(a.x - b.x, a.y - b.y) > 0.05) moved.push(ref);
  }
  for (const ref of mapA.keys()) {
    if (!mapB.has(ref)) removed.push(ref);
  }
  return { added, removed, moved };
}

// 0397. Thermal camera false-color shader mode (ironbow gradient)
export function temperatureToThermalHex(tempC: number, minC = 20, maxC = 100): string {
  const t = Math.max(0, Math.min(1, (tempC - minC) / Math.max(1, maxC - minC)));
  const r = Math.round(Math.min(255, Math.max(0, 510 * t)));
  const g = Math.round(Math.min(255, Math.max(0, 510 * (t - 0.35))));
  const b = Math.round(Math.min(255, Math.max(0, 255 * (1 - 2.2 * Math.abs(t - 0.25)))));
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

// 0399. Test-probe clicking in 3D to read live node voltage
export function formatProbeReadout3d(net: string, voltageV: number | null): string {
  if (voltageV === null || !Number.isFinite(voltageV)) return `${net || 'NC'}: Hi-Z`;
  return `${net}: ${voltageV.toFixed(3)} V`;
}

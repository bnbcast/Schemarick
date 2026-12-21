/* Fabrication-set import (0460): Gerber + Excellon back into PCB-canvas
 * primitives with automatic layer classification and alignment checks.
 *
 * The heavy lifting is shared with the existing engines:
 * - interop-pcb.ts classifies each file and cross-checks the set (units,
 *   coordinate formats, duplicates, missing drill/outline).
 * - export-gerber.ts parses Gerber layers into primitives.
 * - export-excellon.ts parses drill files into holes and slots.
 * This module stitches them together, adds geometric alignment checks and
 * converts the result into the canvas trace/via model.
 * Strict TS, zero deps.
 */

import {
  checkFabricationSetAlignment,
  classifyFabricationFile,
  type ClassifiedFabricationFile,
  type FabricationSetReport,
  type PcbLayerRole
} from './interop-pcb.ts';
import { parseGerberPreview, type GerberApertureShape, type GerberPreviewPrimitive } from './export-gerber.ts';
import { parseExcellonFile, type ExcellonHole, type ExcellonSlot } from './export-excellon.ts';
import type { GamepadTraceSpec, GamepadViaSpec } from './pcb-gamepad-data.ts';

export interface FabricationImportFile {
  name: string;
  content: string | Uint8Array;
}

export interface FabricationImportOptions {
  /** Restrict imported entities to these roles (defaults to every classified role). */
  includeRoles?: readonly PcbLayerRole[];
  /** Drill hits farther than this from the outline bounding box are flagged. */
  outlineToleranceMm?: number;
  /** Files larger than this are rejected before parsing (default 64 MB). */
  maxFileChars?: number;
}

export interface ImportedTrack {
  id: string;
  role: PcbLayerRole;
  layer: 'TopLayer' | 'BottomLayer' | 'Multi-Layer';
  points: Array<[number, number]>;
  widthMm: number;
  polarity: 'dark' | 'clear';
  aperture: number | null;
}

export interface ImportedPad {
  id: string;
  role: PcbLayerRole;
  layer: 'TopLayer' | 'BottomLayer' | 'Multi-Layer';
  xMm: number;
  yMm: number;
  aperture: number | null;
  shape: GerberApertureShape | null;
}

export interface ImportedRegion {
  id: string;
  role: PcbLayerRole;
  points: Array<[number, number]>;
  polarity: 'dark' | 'clear';
}

export interface ImportedDrill {
  id: string;
  xMm: number;
  yMm: number;
  diameterMm: number;
  plated: boolean | null;
  source: string;
}

export interface ImportedSlot {
  id: string;
  start: { xMm: number; yMm: number };
  end: { xMm: number; yMm: number };
  diameterMm: number;
  source: string;
}

export interface FabricationLayerBounds {
  name: string;
  role: PcbLayerRole;
  minXMm: number;
  minYMm: number;
  maxXMm: number;
  maxYMm: number;
}

export interface FabricationImportResult {
  ok: boolean;
  files: ClassifiedFabricationFile[];
  alignment: FabricationSetReport;
  bounds: FabricationLayerBounds[];
  tracks: ImportedTrack[];
  pads: ImportedPad[];
  regions: ImportedRegion[];
  drills: ImportedDrill[];
  slots: ImportedSlot[];
  warnings: string[];
  errors: string[];
  stats: {
    files: number;
    gerberLayers: number;
    drillFiles: number;
    tracks: number;
    pads: number;
    regions: number;
    drills: number;
    slots: number;
  };
}

const ROLE_LAYER: Readonly<Record<string, ImportedTrack['layer']>> = Object.freeze({
  'top-copper': 'TopLayer',
  'bottom-copper': 'BottomLayer',
  'inner-copper': 'Multi-Layer',
  'top-mask': 'TopLayer',
  'bottom-mask': 'BottomLayer',
  'top-silkscreen': 'TopLayer',
  'bottom-silkscreen': 'BottomLayer',
  'top-paste': 'TopLayer',
  'bottom-paste': 'BottomLayer',
  'board-outline': 'Multi-Layer',
  drill: 'Multi-Layer',
  unknown: 'Multi-Layer'
});

function layerForRole(role: PcbLayerRole): ImportedTrack['layer'] {
  return ROLE_LAYER[role] ?? 'Multi-Layer';
}

function apertureWidthMm(shape: GerberApertureShape | undefined): number {
  if (!shape) return 0.25;
  switch (shape.kind) {
    case 'circle': return shape.diameterMm;
    case 'rect': return Math.min(shape.widthMm, shape.heightMm);
    case 'obround': return Math.min(shape.widthMm, shape.heightMm);
    case 'polygon': return shape.outerDiameterMm;
    default: return 0.25;
  }
}

/** Sample a Gerber arc into a polyline, never throwing on degenerate geometry. */
function sampleGerberArc(from: { xMm: number; yMm: number }, to: { xMm: number; yMm: number }, center: { xMm: number; yMm: number } | undefined, clockwise: boolean): Array<[number, number]> {
  if (!center) return [[from.xMm, from.yMm], [to.xMm, to.yMm]];
  const radius = Math.hypot(from.xMm - center.xMm, from.yMm - center.yMm);
  if (!(radius > 1e-9)) return [[from.xMm, from.yMm], [to.xMm, to.yMm]];
  const start = Math.atan2(from.yMm - center.yMm, from.xMm - center.xMm);
  const end = Math.atan2(to.yMm - center.yMm, to.xMm - center.xMm);
  const tau = Math.PI * 2;
  let sweep = clockwise ? ((start - end) % tau + tau) % tau : ((end - start) % tau + tau) % tau;
  if (sweep < 1e-9) sweep = tau;
  const steps = Math.max(2, Math.min(256, Math.ceil((sweep / Math.PI) * 16)));
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const angle = clockwise ? start - (sweep * i) / steps : start + (sweep * i) / steps;
    points.push([center.xMm + radius * Math.cos(angle), center.yMm + radius * Math.sin(angle)]);
  }
  return points;
}

function primitiveBounds(primitive: GerberPreviewPrimitive): Array<[number, number]> {
  if (primitive.kind === 'region') return (primitive.points ?? []).map((p) => [p.xMm, p.yMm]);
  if (primitive.kind === 'flash') return primitive.from ? [[primitive.from.xMm, primitive.from.yMm]] : [];
  if (!primitive.from || !primitive.to) return [];
  if (primitive.kind === 'arc') return sampleGerberArc(primitive.from, primitive.to, primitive.center, primitive.clockwise === true);
  return [[primitive.from.xMm, primitive.from.yMm], [primitive.to.xMm, primitive.to.yMm]];
}

/**
 * Import a dropped fabrication set (Gerber layers + Excellon drill) back into
 * PCB-canvas primitives. Layers are classified automatically, the set is
 * checked for unit/format/origin misalignment, and every entity carries the
 * role it came from. Malformed files produce structured errors, never throws.
 */
export function importFabricationSet(files: readonly FabricationImportFile[], opts: FabricationImportOptions = {}): FabricationImportResult {
  const maxChars = opts.maxFileChars ?? 64 * 1024 * 1024;
  const tolerance = Number.isFinite(opts.outlineToleranceMm) ? Math.max(0, opts.outlineToleranceMm as number) : 0.01;
  const include = opts.includeRoles && opts.includeRoles.length ? new Set(opts.includeRoles) : null;
  const warnings: string[] = [];
  const errors: string[] = [];
  const classified: ClassifiedFabricationFile[] = [];
  const tracks: ImportedTrack[] = [];
  const pads: ImportedPad[] = [];
  const regions: ImportedRegion[] = [];
  const drills: ImportedDrill[] = [];
  const slots: ImportedSlot[] = [];
  const bounds: FabricationLayerBounds[] = [];
  let gerberLayers = 0;
  let drillFiles = 0;

  for (const file of files) {
    const name = String(file?.name ?? 'unnamed');
    const rawContent = file?.content ?? '';
    const content = typeof rawContent === 'string' ? rawContent : new TextDecoder().decode(rawContent);
    if (content.length > maxChars) {
      errors.push(`${name}: file is ${content.length} characters, exceeding the ${maxChars}-character import limit.`);
      continue;
    }
    const info = classifyFabricationFile(name, content);
    classified.push(info);
    if (include && !include.has(info.role)) continue;
    if (info.format === 'gerber') {
      gerberLayers++;
      const preview = parseGerberPreview(content);
      errors.push(...preview.errors.map((e) => `${name}: ${e}`));
      const layer = layerForRole(info.role);
      const box: FabricationLayerBounds = { name, role: info.role, minXMm: Number.POSITIVE_INFINITY, minYMm: Number.POSITIVE_INFINITY, maxXMm: Number.NEGATIVE_INFINITY, maxYMm: Number.NEGATIVE_INFINITY };
      for (const primitive of preview.primitives) {
        const aperture = primitive.aperture !== undefined ? preview.apertures.get(primitive.aperture) ?? null : null;
        const widthMm = apertureWidthMm(aperture ?? undefined);
        if (primitive.kind === 'flash' && primitive.from) {
          pads.push({
            id: `pad-${pads.length + 1}`,
            role: info.role,
            layer,
            xMm: primitive.from.xMm,
            yMm: primitive.from.yMm,
            aperture: primitive.aperture ?? null,
            shape: aperture
          });
        } else if (primitive.kind === 'region') {
          const points = (primitive.points ?? []).map((p) => [p.xMm, p.yMm] as [number, number]);
          if (points.length >= 3) regions.push({ id: `region-${regions.length + 1}`, role: info.role, points, polarity: primitive.polarity });
        } else if (primitive.from && primitive.to) {
          const points = primitive.kind === 'arc'
            ? sampleGerberArc(primitive.from, primitive.to, primitive.center, primitive.clockwise === true)
            : [[primitive.from.xMm, primitive.from.yMm], [primitive.to.xMm, primitive.to.yMm]] as Array<[number, number]>;
          tracks.push({
            id: `track-${tracks.length + 1}`,
            role: info.role,
            layer,
            points,
            widthMm,
            polarity: primitive.polarity,
            aperture: primitive.aperture ?? null
          });
        }
        for (const [x, y] of primitiveBounds(primitive)) {
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          box.minXMm = Math.min(box.minXMm, x);
          box.minYMm = Math.min(box.minYMm, y);
          box.maxXMm = Math.max(box.maxXMm, x);
          box.maxYMm = Math.max(box.maxYMm, y);
        }
      }
      if (Number.isFinite(box.minXMm) && Number.isFinite(box.minYMm)) bounds.push(box);
    } else if (info.format === 'excellon') {
      drillFiles++;
      const parsed = parseExcellonFile(content);
      errors.push(...parsed.errors.map((e) => `${name}: ${e}`));
      for (const hole of parsed.holes) {
        drills.push({ id: `drill-${drills.length + 1}`, xMm: hole.xMm, yMm: hole.yMm, diameterMm: hole.diameterMm, plated: parsed.plated, source: name });
      }
      for (const slot of parsed.slots) {
        slots.push({ id: `slot-${slots.length + 1}`, start: { ...slot.start }, end: { ...slot.end }, diameterMm: slot.diameterMm, source: name });
      }
      const box = excellonBounds(parsed.holes, parsed.slots);
      if (box) bounds.push({ name, role: info.role, ...box });
    } else {
      warnings.push(`${name}: unrecognized fabrication file (expected Gerber or Excellon).`);
    }
  }

  const alignment = checkFabricationSetAlignment(classified);
  errors.push(...alignment.errors);
  warnings.push(...alignment.warnings);

  // Origin alignment: drill hits must land inside the board outline.
  const outline = bounds.filter((b) => b.role === 'board-outline');
  if (outline.length && drills.length) {
    const minX = Math.min(...outline.map((b) => b.minXMm)) - tolerance;
    const minY = Math.min(...outline.map((b) => b.minYMm)) - tolerance;
    const maxX = Math.max(...outline.map((b) => b.maxXMm)) + tolerance;
    const maxY = Math.max(...outline.map((b) => b.maxYMm)) + tolerance;
    const outside = drills.filter((d) => d.xMm < minX || d.xMm > maxX || d.yMm < minY || d.yMm > maxY);
    if (outside.length) {
      errors.push(`${outside.length} drill hit(s) fall outside the board outline; check origin/alignment (first: ${outside[0]?.source} at ${outside[0]?.xMm}, ${outside[0]?.yMm}).`);
    }
  }
  if (!files.length) errors.push('No fabrication files were provided.');

  return {
    ok: errors.length === 0,
    files: classified,
    alignment,
    bounds,
    tracks,
    pads,
    regions,
    drills,
    slots,
    warnings: [...new Set(warnings)],
    errors: [...new Set(errors)],
    stats: {
      files: files.length,
      gerberLayers,
      drillFiles,
      tracks: tracks.length,
      pads: pads.length,
      regions: regions.length,
      drills: drills.length,
      slots: slots.length
    }
  };
}

function excellonBounds(holes: readonly ExcellonHole[], slots: readonly ExcellonSlot[]): Omit<FabricationLayerBounds, 'name' | 'role'> | null {
  const points: Array<{ xMm: number; yMm: number }> = [...holes, ...slots.flatMap((s) => [s.start, s.end])];
  if (!points.length) return null;
  let minXMm = Number.POSITIVE_INFINITY;
  let minYMm = Number.POSITIVE_INFINITY;
  let maxXMm = Number.NEGATIVE_INFINITY;
  let maxYMm = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    minXMm = Math.min(minXMm, p.xMm);
    minYMm = Math.min(minYMm, p.yMm);
    maxXMm = Math.max(maxXMm, p.xMm);
    maxYMm = Math.max(maxYMm, p.yMm);
  }
  return { minXMm, minYMm, maxXMm, maxYMm };
}

export interface CanvasImportModel {
  traces: GamepadTraceSpec[];
  vias: GamepadViaSpec[];
}

/**
 * Adapt an imported fabrication set to the PCB-canvas data model. Copper
 * tracks become canvas traces on the matching side; plated drill hits become
 * vias. Entities on unsupported roles are dropped (they stay in the full
 * import result for inspection).
 */
export function fabricationToCanvas(result: Pick<FabricationImportResult, 'tracks' | 'drills'>): CanvasImportModel {
  const traces: GamepadTraceSpec[] = [];
  for (const track of result.tracks) {
    if (track.layer !== 'TopLayer' && track.layer !== 'BottomLayer') continue;
    if (track.points.length < 2) continue;
    traces.push({
      id: track.id,
      layer: track.layer,
      net: '',
      widthMm: Number.isFinite(track.widthMm) && track.widthMm > 0 ? track.widthMm : 0.25,
      points: track.points.map(([x, y]) => [x, y] as const)
    });
  }
  const vias: GamepadViaSpec[] = [];
  for (const drill of result.drills) {
    if (drill.plated === false) continue;
    if (!(drill.diameterMm > 0)) continue;
    vias.push({
      id: drill.id,
      xMm: drill.xMm,
      yMm: drill.yMm,
      outerMm: Math.round((drill.diameterMm + 0.4) * 1000) / 1000,
      drillMm: drill.diameterMm,
      net: ''
    });
  }
  return { traces, vias };
}

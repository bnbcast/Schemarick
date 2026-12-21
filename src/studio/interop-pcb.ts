/* Third-party PCB interop: Eagle XML import with unit scaling & polygon
 * polarity, Gerber/Excellon classification + fabrication-set alignment,
 * explicit rotation conventions and arc precision helpers.
 * Strict TS, zero deps.
 */

import { parseXmlHardened, xmlAttr, xmlChildElements, xmlFind, xmlFindAll, type XmlElement } from './interop-xml.ts';
import { normalizeAngleDeg } from './coordinate-conventions.ts';

export { normalizeAngleDeg } from './coordinate-conventions.ts';

/* ------------------------------------------------------------------------- *
 * Eagle import                                                              *
 * ------------------------------------------------------------------------- */

export interface EagleVertex { x: number; y: number; curve: number }
export interface EaglePolygon { layer: number; width: number; fill: boolean; vertices: EagleVertex[] }
export interface EagleWire { x1: number; y1: number; x2: number; y2: number; width: number; layer: number; curve: number }
export interface EagleSignal { name: string; wires: EagleWire[] }
export interface EagleElement { name: string; library: string; package: string; x: number; y: number; rotationDeg: number; layer: number }
export interface EagleSchematicPart { name: string; library: string; deviceset: string; device: string }

export interface EagleDocument {
  version: string | null;
  futureVersion: boolean;
  schematicParts: EagleSchematicPart[];
  boardElements: EagleElement[];
  signals: EagleSignal[];
  polygons: EaglePolygon[];
  layers: number[];
  warnings: string[];
  errors: string[];
}

export type EagleUnit = 'mm' | 'mil' | 'inch' | 'mic';
const EAGLE_UNIT_TO_MM: Readonly<Record<EagleUnit, number>> = { mm: 1, mil: 0.0254, inch: 25.4, mic: 0.001 };

export function eagleLengthToMm(value: number, unit: EagleUnit): number {
  return (Number.isFinite(value) ? value : 0) * (EAGLE_UNIT_TO_MM[unit] ?? 1);
}

export interface EagleUnitDetection { unit: EagleUnit; confidence: number; reasons: string[]; warnings: string[] }

/**
 * Detect whether Eagle/legacy geometry is in mm, mil or inch. Eagle XML is
 * specified in mm, but exported/hand-edited files frequently carry mil values;
 * this validates the magnitude instead of trusting the extension.
 */
export function detectEagleUnits(values: readonly number[], declaredUnit?: string): EagleUnitDetection {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const declared = String(declaredUnit ?? '').toLowerCase();
  const declaredNormalized: EagleUnit | null = declared === 'mm' || declared === 'millimeter' ? 'mm'
    : declared === 'mil' || declared === 'mils' || declared === 'thou' ? 'mil'
      : declared === 'inch' || declared === 'in' ? 'inch'
        : declared === 'mic' || declared === 'um' || declared === 'micron' ? 'mic' : null;
  const magnitudes = values.map((v) => Math.abs(v)).filter((v) => Number.isFinite(v) && v > 1e-9);
  if (!magnitudes.length) {
    return { unit: declaredNormalized ?? 'mm', confidence: declaredNormalized ? 0.5 : 0.1, reasons: ['No non-zero coordinates to analyze.'], warnings: ['Cannot infer units from empty geometry.'] };
  }
  const sorted = magnitudes.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const bands: Array<{ max: number; unit: EagleUnit }> = [
    { max: 0.5, unit: 'inch' },
    { max: 10, unit: 'mm' },
    { max: 500, unit: 'mil' },
    { max: Number.POSITIVE_INFINITY, unit: 'mic' }
  ];
  const band = bands.find((b) => median < b.max) ?? { max: Number.POSITIVE_INFINITY, unit: 'mic' };
  const boundaries = bands.slice(0, -1).map((b) => b.max);
  const nearestBoundary = Math.min(...boundaries.map((b) => Math.abs(Math.log10(Math.max(1e-9, median)) - Math.log10(b))));
  let confidence = nearestBoundary < 0.1 ? 0.4 : nearestBoundary < 0.25 ? 0.6 : 0.85;
  let unit = band.unit;
  if (declaredNormalized) {
    unit = declaredNormalized;
    confidence = Math.max(confidence, 0.6);
    reasons.push(`Declared unit "${declaredUnit}" honored.`);
    if (band.unit !== declaredNormalized && nearestBoundary > 0.25) {
      warnings.push(`Declared unit ${declaredNormalized} but coordinate magnitudes look like ${band.unit}; verify scaling.`);
    }
  } else {
    reasons.push(`Median coordinate magnitude ${median.toPrecision(4)} falls in the ${band.unit} band.`);
    if (confidence < 0.6) {
      warnings.push(`Unit detection is ambiguous near a band boundary; pass an explicit unit.`);
    }
  }
  if (max > 1e6) warnings.push('Coordinate magnitude exceeds one million; likely corrupted geometry.');
  return { unit, confidence, reasons, warnings };
}

function parseNumberAttr(el: XmlElement, name: string, fallback = 0): number {
  const raw = el.attributes[name];
  if (raw === undefined) return fallback;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

function parseEagleRotation(raw: string | undefined): number {
  if (!raw) return 0;
  const m = /R(-?\d+(?:\.\d+)?)/.exec(raw);
  const group = m?.[1];
  return group !== undefined ? Number.parseFloat(group) : 0;
}

/** Parse an Eagle `.sch` / `.brd` / `.lbr` XML document with DTD hardening. */
export function parseEagleDocument(xml: string): EagleDocument {
  const parsed = parseXmlHardened(xml);
  const warnings = [...parsed.warnings];
  const errors = [...parsed.errors];
  const doc: EagleDocument = {
    version: null, futureVersion: false, schematicParts: [], boardElements: [], signals: [], polygons: [], layers: [], warnings, errors
  };
  if (!parsed.root || parsed.root.name !== 'eagle') {
    errors.push('Eagle document must have an <eagle> root element.');
    return doc;
  }
  doc.version = parsed.root.attributes.version ?? null;
  if (doc.version) {
    const major = Number.parseInt(doc.version, 10);
    if (Number.isFinite(major) && major > 9) {
      doc.futureVersion = true;
      warnings.push(`Eagle version ${doc.version} is newer than the known 9.x format; parsing best-effort.`);
    }
  }
  for (const part of xmlFindAll(parsed.root, 'part')) {
    const name = part.attributes.name;
    if (!name) continue;
    doc.schematicParts.push({
      name,
      library: part.attributes.library ?? '',
      deviceset: part.attributes.deviceset ?? '',
      device: part.attributes.device ?? ''
    });
  }
  for (const element of xmlFindAll(parsed.root, 'element')) {
    const name = element.attributes.name;
    if (!name) continue;
    doc.boardElements.push({
      name,
      library: element.attributes.library ?? '',
      package: element.attributes.package ?? '',
      x: parseNumberAttr(element, 'x'),
      y: parseNumberAttr(element, 'y'),
      rotationDeg: parseEagleRotation(element.attributes.rot),
      layer: parseNumberAttr(element, 'layer', 1)
    });
  }
  for (const signal of xmlFindAll(parsed.root, 'signal')) {
    const name = signal.attributes.name ?? '';
    const wires: EagleWire[] = [];
    for (const wire of xmlFindAll(signal, 'wire')) {
      wires.push({
        x1: parseNumberAttr(wire, 'x1'), y1: parseNumberAttr(wire, 'y1'),
        x2: parseNumberAttr(wire, 'x2'), y2: parseNumberAttr(wire, 'y2'),
        width: parseNumberAttr(wire, 'width'), layer: parseNumberAttr(wire, 'layer', 1),
        curve: parseNumberAttr(wire, 'curve')
      });
    }
    doc.signals.push({ name, wires });
  }
  for (const polygon of xmlFindAll(parsed.root, 'polygon')) {
    const vertices: EagleVertex[] = [];
    for (const vertex of xmlFindAll(polygon, 'vertex')) {
      vertices.push({ x: parseNumberAttr(vertex, 'x'), y: parseNumberAttr(vertex, 'y'), curve: parseNumberAttr(vertex, 'curve') });
    }
    if (vertices.length < 2) continue;
    doc.polygons.push({
      layer: parseNumberAttr(polygon, 'layer', 1),
      width: parseNumberAttr(polygon, 'width'),
      fill: (polygon.attributes.fill ?? '1') !== '0',
      vertices
    });
  }
  const layerRefs = new Set<number>();
  for (const el of xmlFindAll(parsed.root, 'layer')) {
    const n = Number.parseInt(el.attributes.number ?? '', 10);
    if (Number.isFinite(n)) layerRefs.add(n);
  }
  for (const poly of doc.polygons) layerRefs.add(poly.layer);
  doc.layers = [...layerRefs].sort((a, b) => a - b);
  return doc;
}

export interface EaglePolygonAnalysis {
  areaMm2: number;
  signedAreaMm2: number;
  winding: 'ccw' | 'cw' | 'degenerate';
  polarity: 'positive' | 'negative';
  fillMode: 'solid' | 'outline';
  warnings: string[];
}

/** Layers that remove material in Eagle: keepout/restrict/milling/holes. */
const EAGLE_NEGATIVE_LAYERS = new Set([39, 40, 41, 42, 43, 44, 45, 46]);

/**
 * Analyze an Eagle polygon: signed area (with vertex `curve` approximated by
 * its chord), winding direction and resulting fill polarity. Negative layers
 * and clockwise copper polygons are cutouts.
 */
export function analyzeEaglePolygon(polygon: EaglePolygon, unit: EagleUnit = 'mm'): EaglePolygonAnalysis {
  const warnings: string[] = [];
  const points = polygon.vertices.map((v) => ({ x: eagleLengthToMm(v.x, unit), y: eagleLengthToMm(v.y, unit) }));
  if (polygon.vertices.some((v) => Math.abs(v.curve) > 1e-9)) {
    warnings.push('Curved polygon edges are approximated by chords when computing area.');
  }
  let signedArea = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (!a || !b) continue;
    signedArea += a.x * b.y - b.x * a.y;
  }
  signedArea /= 2;
  const area = Math.abs(signedArea);
  const winding: EaglePolygonAnalysis['winding'] = area < 1e-9 ? 'degenerate' : signedArea > 0 ? 'ccw' : 'cw';
  if (winding === 'degenerate') warnings.push('Polygon has zero area.');
  const fillMode: EaglePolygonAnalysis['fillMode'] = polygon.fill ? 'solid' : 'outline';
  const polarity: EaglePolygonAnalysis['polarity'] = EAGLE_NEGATIVE_LAYERS.has(polygon.layer) || winding === 'cw' ? 'negative' : 'positive';
  return { areaMm2: area, signedAreaMm2: signedArea, winding, polarity, fillMode, warnings };
}

/* ------------------------------------------------------------------------- *
 * Gerber / Excellon import classification                                    *
 * ------------------------------------------------------------------------- */

export type FabricationFormat = 'gerber' | 'excellon' | 'unknown';
export type PcbLayerRole =
  | 'top-copper' | 'bottom-copper' | 'inner-copper'
  | 'top-mask' | 'bottom-mask' | 'top-silkscreen' | 'bottom-silkscreen'
  | 'top-paste' | 'bottom-paste' | 'board-outline' | 'drill' | 'unknown';

export interface ClassifiedFabricationFile {
  name: string;
  format: FabricationFormat;
  role: PcbLayerRole;
  units: 'mm' | 'inch' | null;
  coordinateFormat: string | null;
  confidence: number;
  reasons: string[];
}

const GERBER_EXTENSIONS: Readonly<Record<string, PcbLayerRole>> = {
  gtl: 'top-copper', gbl: 'bottom-copper', gts: 'top-mask', gbs: 'bottom-mask',
  gto: 'top-silkscreen', gbo: 'bottom-silkscreen', gtp: 'top-paste', gbp: 'bottom-paste',
  gko: 'board-outline', gm1: 'board-outline', g1: 'inner-copper', g2: 'inner-copper', g3: 'inner-copper',
  drl: 'drill', xln: 'drill', exc: 'drill', tap: 'drill', nc: 'drill'
};

function roleFromNameTokens(lower: string): PcbLayerRole | null {
  if (/(^|[^a-z])(drill|npth|pth)([^a-z]|$)/.test(lower) || lower.includes('drill')) return 'drill';
  if (lower.includes('outline') || lower.includes('edge') || lower.includes('profile') || lower.includes('board')) return 'board-outline';
  const side: 'top' | 'bottom' | null = /(top|front|f[._-]?cu)/.test(lower) ? 'top' : /(bottom|back|b[._-]?cu)/.test(lower) ? 'bottom' : null;
  if (lower.includes('silk') || lower.includes('legend') || lower.includes('sst') || lower.includes('sst')) return side === 'bottom' ? 'bottom-silkscreen' : 'top-silkscreen';
  if (lower.includes('mask') || lower.includes('solder')) return side === 'bottom' ? 'bottom-mask' : 'top-mask';
  if (lower.includes('paste') || lower.includes('cream')) return side === 'bottom' ? 'bottom-paste' : 'top-paste';
  if (lower.includes('copper') || lower.includes('cu')) return side === 'bottom' ? 'bottom-copper' : side === 'top' ? 'top-copper' : 'inner-copper';
  if (side === 'top') return 'top-copper';
  if (side === 'bottom') return 'bottom-copper';
  return null;
}

function roleFromGerberX2(content: string): PcbLayerRole | null {
  const m = /%TF\.FileFunction,([^*%]+)\*%/.exec(content);
  if (!m) return null;
  const value = (m[1] ?? '').toLowerCase();
  if (value.includes('profile')) return 'board-outline';
  if (value.includes('copper')) {
    if (value.includes(',top')) return 'top-copper';
    if (value.includes(',bot')) return 'bottom-copper';
    return 'inner-copper';
  }
  if (value.includes('soldermask')) return value.includes('top') ? 'top-mask' : 'bottom-mask';
  if (value.includes('legend')) return value.includes('top') ? 'top-silkscreen' : 'bottom-silkscreen';
  if (value.includes('paste')) return value.includes('top') ? 'top-paste' : 'bottom-paste';
  if (value.includes('plated') || value.includes('nonplated')) return 'drill';
  return null;
}

function gerberCoordinateFormat(content: string): string | null {
  const m = /%FSLAX(\d)(\d)Y(\d)(\d)\*%/.exec(content);
  return m ? `${m[1]}.${m[2]}` : null;
}

/**
 * Classify a fabrication file as Gerber or Excellon, infer its PCB layer role,
 * units and coordinate format from extension, X2 attributes and content.
 */
export function classifyFabricationFile(name: string, content: string): ClassifiedFabricationFile {
  const text = String(content ?? '');
  const lower = String(name ?? '').toLowerCase();
  const base = lower.split(/[\\/]/).pop() ?? lower;
  const ext = /\.([a-z0-9]+)$/.exec(base)?.[1] ?? '';
  const reasons: string[] = [];
  let confidence = 0.3;
  let format: FabricationFormat = 'unknown';
  let role: PcbLayerRole = 'unknown';
  let units: 'mm' | 'inch' | null = null;
  let coordinateFormat: string | null = null;

  if (/^\s*M48\b/m.test(text) || (/^\s*(METRIC|INCH)/m.test(text) && /T\d+C[\d.]+/.test(text))) {
    format = 'excellon';
    reasons.push('Excellon header (M48 / tool table).');
    confidence = 0.95;
    if (/^\s*METRIC/m.test(text)) units = 'mm';
    else if (/^\s*INCH/m.test(text)) units = 'inch';
    const ff = /;FILE_FORMAT=(\d):(\d)/.exec(text);
    coordinateFormat = ff ? `${ff[1]}.${ff[2]}` : null;
    role = 'drill';
  } else if (/%FS[A-Z]*X\d\dY\d\d\*%/.test(text) || /%MO(MM|IN)\*%/.test(text) || (/G04/.test(text) && /D\d+\*/.test(text) && /%ADD\d+/.test(text))) {
    format = 'gerber';
    reasons.push('Gerber header (%FS/%MO/%ADD).');
    confidence = 0.95;
    if (/%MOMM\*%/.test(text)) units = 'mm';
    else if (/%MOIN\*%/.test(text)) units = 'inch';
    coordinateFormat = gerberCoordinateFormat(text);
  }

  const extRole = GERBER_EXTENSIONS[ext];
  if (extRole) {
    if (extRole === 'drill' && format !== 'excellon') {
      reasons.push(`Extension .${ext} suggests drill data but content is not Excellon.`);
    } else {
      role = extRole;
      confidence = Math.max(confidence, 0.9);
      reasons.push(`Extension .${ext} maps to ${extRole}.`);
    }
  }
  if (format === 'gerber') {
    const x2 = roleFromGerberX2(text);
    if (x2) {
      if (role !== 'unknown' && role !== x2) reasons.push(`X2 FileFunction ${x2} overrides extension guess ${role}.`);
      role = x2;
      confidence = 0.99;
      reasons.push('Gerber X2 FileFunction attribute.');
    }
  }
  if (role === 'unknown') {
    const tokenRole = roleFromNameTokens(base);
    if (tokenRole) {
      role = tokenRole;
      confidence = Math.max(confidence, 0.7);
      reasons.push(`Filename tokens suggest ${tokenRole}.`);
    }
  }
  if (format === 'unknown' && /\.(gtl|gbl|gts|gbs|gto|gbo|gtp|gbp|gko|gm\d|g\d)$/.test(base)) {
    format = 'gerber';
    reasons.push('Gerber-style extension without recognizable content.');
    confidence = 0.45;
  }
  if (format === 'unknown') reasons.push('Unrecognized fabrication file content.');
  return { name, format, role, units, coordinateFormat, confidence, reasons };
}

export interface FabricationSetReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  units: { mm: number; inch: number; unknown: number };
  coordinateFormats: string[];
  roles: Partial<Record<PcbLayerRole, string[]>>;
  duplicates: PcbLayerRole[];
  missing: PcbLayerRole[];
  drillPresent: boolean;
  outlinePresent: boolean;
}

/**
 * Cross-check a dropped fabrication set for unit mixing, coordinate-format
 * mismatches, duplicate layers and missing drill/outline files.
 */
export function checkFabricationSetAlignment(files: readonly ClassifiedFabricationFile[]): FabricationSetReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const units = { mm: 0, inch: 0, unknown: 0 };
  const roles: Partial<Record<PcbLayerRole, string[]>> = {};
  const formats = new Set<string>();
  // Gerber (4.6) and Excellon (3.3) coordinate formats describe different
  // grids, so they are only compared within the same file format.
  const formatsByKind = new Map<string, Set<string>>();
  for (const file of files) {
    if (file.units === 'mm') units.mm++;
    else if (file.units === 'inch') units.inch++;
    else units.unknown++;
    if (file.coordinateFormat) {
      formats.add(file.coordinateFormat);
      const kindFormats = formatsByKind.get(file.format) ?? new Set<string>();
      kindFormats.add(file.coordinateFormat);
      formatsByKind.set(file.format, kindFormats);
    }
    if (file.role !== 'unknown') (roles[file.role] ??= []).push(file.name);
  }
  if (!files.length) errors.push('No fabrication files were provided.');
  if (units.mm > 0 && units.inch > 0) errors.push('Fabrication set mixes millimeter and inch files; units must match.');
  if (units.unknown > 0) warnings.push(`${units.unknown} file(s) have unknown units.`);
  for (const [kind, kindFormats] of formatsByKind) {
    if (kindFormats.size > 1) errors.push(`${kind === 'unknown' ? 'Fabrication' : kind} files mix coordinate formats: ${[...kindFormats].sort().join(', ')}.`);
  }
  const duplicates = (Object.keys(roles) as PcbLayerRole[]).filter((role) => (roles[role]?.length ?? 0) > 1).sort();
  for (const role of duplicates) errors.push(`Duplicate ${role} files: ${roles[role]?.join(', ')}.`);
  const missing: PcbLayerRole[] = [];
  if (!roles['top-copper']) missing.push('top-copper');
  if (!roles['bottom-copper']) missing.push('bottom-copper');
  if (!roles.drill) missing.push('drill');
  if (!roles['board-outline']) missing.push('board-outline');
  if (!roles['top-silkscreen']) missing.push('top-silkscreen');
  for (const role of missing) {
    if (role === 'bottom-copper' || role === 'top-silkscreen') warnings.push(`No ${role} file in the set; verify this is intentional.`);
    else warnings.push(`Missing ${role} file.`);
  }
  const unknownFiles = files.filter((f) => f.format === 'unknown');
  if (unknownFiles.length) warnings.push(`Unrecognized files: ${unknownFiles.map((f) => f.name).join(', ')}.`);
  const drillPresent = Boolean(roles.drill);
  const outlinePresent = Boolean(roles['board-outline']);
  if (drillPresent && outlinePresent) {
    const drillUnits = files.filter((f) => f.role === 'drill' && f.units).map((f) => f.units);
    const outlineUnits = files.filter((f) => f.role === 'board-outline' && f.units).map((f) => f.units);
    if (drillUnits.length && outlineUnits.length && drillUnits[0] !== outlineUnits[0]) {
      errors.push(`Drill units (${drillUnits[0]}) differ from outline units (${outlineUnits[0]}).`);
    }
  }
  return { ok: errors.length === 0, errors, warnings: [...new Set(warnings)], units, coordinateFormats: [...formats].sort(), roles, duplicates, missing, drillPresent, outlinePresent };
}

/* ------------------------------------------------------------------------- *
 * Rotation conventions                                                      *
 * ------------------------------------------------------------------------- */

export type RotationFormat = 'kicad' | 'eagle' | 'gerber' | 'cpl' | 'dxf';

export interface RotationConvention {
  positive: 'ccw' | 'cw';
  yAxis: 'up' | 'down';
  notes: string;
}

/** Explicit, documented rotation conventions per exchange format. */
export const ROTATION_CONVENTIONS: Readonly<Record<RotationFormat, RotationConvention>> = Object.freeze({
  kicad: { positive: 'ccw', yAxis: 'down', notes: 'KiCad angles are counter-clockwise in a Y-down canvas, so they look clockwise on screen.' },
  eagle: { positive: 'ccw', yAxis: 'up', notes: 'Eagle `rot="R90"` is counter-clockwise in a Y-up drawing.' },
  gerber: { positive: 'ccw', yAxis: 'up', notes: 'G03 is counter-clockwise, G02 is clockwise, in Y-up coordinates.' },
  cpl: { positive: 'ccw', yAxis: 'up', notes: 'Most CPL/centroid files are counter-clockwise; some vendors emit clockwise - check the header.' },
  dxf: { positive: 'ccw', yAxis: 'up', notes: 'DXF ARC angles are degrees counter-clockwise from +X in Y-up space.' }
});

/** Convert an angle between formats with explicit axis and direction conventions. */
export function convertRotation(angleDeg: number, from: RotationFormat, to: RotationFormat): number {
  const a = ROTATION_CONVENTIONS[from];
  const b = ROTATION_CONVENTIONS[to];
  if (!a || !b) return normalizeAngleDeg(angleDeg);
  const axisSign = a.yAxis === b.yAxis ? 1 : -1;
  const directionSign = a.positive === b.positive ? 1 : -1;
  return normalizeAngleDeg(angleDeg * axisSign * directionSign);
}

/* ------------------------------------------------------------------------- *
 * Arc precision (DXF bulge <-> center/radius, Gerber I/J)                    *
 * ------------------------------------------------------------------------- */

export interface Pt2 { x: number; y: number }

export interface ArcGeometry {
  center: Pt2;
  radius: number;
  startAngleDeg: number;
  endAngleDeg: number;
  sweepDeg: number;
  ccw: boolean;
}

function angleDeg(from: Pt2, to: Pt2): number {
  return (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
}

/** Convert a DXF bulge segment (start, end, tan(theta/4)) into center/radius/angles. */
export function arcFromBulge(p1: Pt2, p2: Pt2, bulge: number): ArcGeometry | null {
  const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (chord < 1e-12 || !Number.isFinite(bulge) || Math.abs(bulge) < 1e-12) return null;
  const theta = 4 * Math.atan(bulge);
  const radius = chord / (2 * Math.abs(Math.sin(theta / 2)));
  const ux = (p2.x - p1.x) / chord;
  const uy = (p2.y - p1.y) / chord;
  const h = (chord / 2) * ((1 - bulge * bulge) / (2 * bulge));
  const center = { x: (p1.x + p2.x) / 2 - uy * h, y: (p1.y + p2.y) / 2 + ux * h };
  const startAngleDeg = angleDeg(center, p1);
  const endAngleDeg = angleDeg(center, p2);
  const sweepDeg = (theta * 180) / Math.PI;
  return { center, radius, startAngleDeg, endAngleDeg, sweepDeg, ccw: sweepDeg >= 0 };
}

/** Convert a center/radius arc back to a DXF bulge for the given endpoints. */
export function bulgeFromArc(p1: Pt2, p2: Pt2, arc: ArcGeometry): number {
  const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (chord < 1e-12) return 0;
  const theta = (arc.sweepDeg * Math.PI) / 180;
  const clamped = Math.max(-2 * Math.PI + 1e-12, Math.min(2 * Math.PI - 1e-12, theta));
  return Math.tan(clamped / 4);
}

/** Point on the arc at parameter t in [0, 1]. */
export function arcPointAt(arc: ArcGeometry, t: number): Pt2 {
  const angle = ((arc.startAngleDeg + arc.sweepDeg * t) * Math.PI) / 180;
  return { x: arc.center.x + arc.radius * Math.cos(angle), y: arc.center.y + arc.radius * Math.sin(angle) };
}

export function arcMidpoint(arc: ArcGeometry): Pt2 {
  return arcPointAt(arc, 0.5);
}

function circumcenter(a: Pt2, b: Pt2, c: Pt2): Pt2 | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  return {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d
  };
}

/** Build an arc from three points (KiCad `start`/`mid`/`end` convention). */
export function arcFromThreePoints(start: Pt2, mid: Pt2, end: Pt2): ArcGeometry | null {
  const center = circumcenter(start, mid, end);
  if (!center) return null;
  const radius = Math.hypot(start.x - center.x, start.y - center.y);
  if (radius < 1e-12) return null;
  const startAngleDeg = angleDeg(center, start);
  const midAngle = angleDeg(center, mid);
  const endAngleDeg = angleDeg(center, end);
  const ccwToMid = normalizeAngleDeg(midAngle - startAngleDeg) <= normalizeAngleDeg(endAngleDeg - startAngleDeg) + 1e-9;
  const sweep = ccwToMid
    ? normalizeAngleDeg(endAngleDeg - startAngleDeg)
    : -normalizeAngleDeg(startAngleDeg - endAngleDeg);
  return { center, radius, startAngleDeg, endAngleDeg, sweepDeg: sweep, ccw: sweep >= 0 };
}

/** Compare two representations of the same arc and report geometric error. */
export function compareArcPrecision(a: ArcGeometry, b: ArcGeometry, toleranceMm = 1e-6): { maxRadiusDeltaMm: number; centerDeltaMm: number; maxAngleDeltaDeg: number; ok: boolean } {
  const centerDeltaMm = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y);
  const maxRadiusDeltaMm = Math.abs(a.radius - b.radius);
  const sweepDelta = Math.abs(Math.abs(a.sweepDeg) - Math.abs(b.sweepDeg));
  const rawStartDelta = normalizeAngleDeg(a.startAngleDeg - b.startAngleDeg);
  const startDelta = Math.min(rawStartDelta, 360 - rawStartDelta);
  const maxAngleDeltaDeg = Math.max(sweepDelta, startDelta);
  const angleToleranceDeg = (toleranceMm / Math.max(1e-9, Math.min(a.radius, b.radius))) * (180 / Math.PI);
  return { maxRadiusDeltaMm, centerDeltaMm, maxAngleDeltaDeg, ok: maxRadiusDeltaMm <= toleranceMm && centerDeltaMm <= toleranceMm && maxAngleDeltaDeg <= Math.max(angleToleranceDeg, 1e-6) };
}

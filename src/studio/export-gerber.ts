/* Gerber RS-274X / Gerber X2 layer builder, validator and preview parser (0401–0403,
 * 0427–0429, 0430, 0435–0437, 0440). Strict TS, zero deps.
 *
 * - Explicit `%FSLAX..Y..*%` / `%MOMM*%` / `%LPD*%` headers and `M02*` EOF.
 * - X2 file-function, part and aperture attributes.
 * - Deduplicated aperture registry (one D-code per unique shape, never redefined).
 * - Finite-coordinate guards: NaN/Infinity never reaches the output.
 * - Multi-quadrant arcs with full-circle handling, validated regions and aperture macros.
 */

import { assertNever } from './invariants.ts';

import type { ExportPoint, ExportTransform } from './export-transform.ts';
import { applyExportTransform } from './export-transform.ts';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type GerberUnit = 'mm' | 'in';
export type GerberPolarity = 'dark' | 'clear';

export interface GerberCoordinateFormat {
  integerDigits: number;
  decimalDigits: number;
}

/** 4.6 metric format used by modern fab houses. */
export const GERBER_FORMAT_MM: GerberCoordinateFormat = Object.freeze({ integerDigits: 4, decimalDigits: 6 });
/** 2.5 legacy inch format. */
export const GERBER_FORMAT_IN_LEGACY: GerberCoordinateFormat = Object.freeze({ integerDigits: 2, decimalDigits: 5 });

export type GerberApertureShape =
  | { kind: 'circle'; diameterMm: number }
  | { kind: 'rect'; widthMm: number; heightMm: number }
  | { kind: 'obround'; widthMm: number; heightMm: number }
  | { kind: 'polygon'; outerDiameterMm: number; vertices: number; rotationDeg?: number; holeMm?: number }
  | { kind: 'macro'; name: string };

export interface GerberArcSpec {
  from: ExportPoint;
  to: ExportPoint;
  center: ExportPoint;
  clockwise?: boolean;
  /** Multi-quadrant (G75, default) or single-quadrant (G74) mode. */
  multiQuadrant?: boolean;
}

export interface GerberLayerOptions {
  title: string;
  /** X2 file function, e.g. `Copper,L1,Top` or `Soldermask,Top`. */
  fileFunction: string;
  filePolarity?: 'Positive' | 'Negative';
  part?: 'Single' | 'Array';
  units?: GerberUnit;
  format?: GerberCoordinateFormat;
  /** ISO timestamp; omit for fully deterministic output. */
  creationDate?: string;
  generator?: string;
  generatorVersion?: string;
  /** Project/revision attributes written as comments (never affect geometry). */
  projectId?: string;
  revision?: string;
}

export interface GerberValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  apertureCodes: number[];
  hasEof: boolean;
  unit: GerberUnit | null;
  format: GerberCoordinateFormat | null;
}

export interface GerberPreviewPrimitive {
  kind: 'flash' | 'line' | 'arc' | 'region';
  polarity: GerberPolarity;
  aperture?: number;
  from?: ExportPoint;
  to?: ExportPoint;
  center?: ExportPoint;
  clockwise?: boolean;
  points?: ExportPoint[];
  attributes: string[];
}

export interface GerberPreview {
  unit: GerberUnit | null;
  format: GerberCoordinateFormat | null;
  apertures: Map<number, GerberApertureShape>;
  primitives: GerberPreviewPrimitive[];
  errors: string[];
}

export interface ApertureMacroValidation {
  ok: boolean;
  errors: string[];
  primitives: number[];
}

/* ------------------------------------------------------------------ */
/* Small numeric helpers                                               */
/* ------------------------------------------------------------------ */

const MM_PER_INCH = 25.4;
const APERTURE_EPS = 1e-6;

function roundTo(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Trim trailing zeros from a fixed-decimal aperture dimension (`1.500000` → `1.5`). */
export function formatApertureNumber(valueMm: number): string {
  if (!Number.isFinite(valueMm) || valueMm <= 0) throw new Error(`Invalid aperture dimension: ${String(valueMm)}`);
  const fixed = roundTo(valueMm, 6).toFixed(6);
  const trimmed = fixed.replace(/0+$/, '').replace(/\.$/, '.0');
  return trimmed;
}

function apertureKey(shape: GerberApertureShape): string {
  switch (shape.kind) {
    case 'circle':
      return `circle:${roundTo(shape.diameterMm, 6)}`;
    case 'rect':
      return `rect:${roundTo(shape.widthMm, 6)}x${roundTo(shape.heightMm, 6)}`;
    case 'obround':
      return `obround:${roundTo(shape.widthMm, 6)}x${roundTo(shape.heightMm, 6)}`;
    case 'polygon':
      return `polygon:${roundTo(shape.outerDiameterMm, 6)}x${shape.vertices}x${roundTo(shape.rotationDeg ?? 0, 6)}x${roundTo(shape.holeMm ?? 0, 6)}`;
    case 'macro':
      return `macro:${shape.name}`;
    default:
      return assertNever(shape);
  }
}

function apertureDefinition(shape: GerberApertureShape): string {
  switch (shape.kind) {
    case 'circle':
      return `C,${formatApertureNumber(shape.diameterMm)}`;
    case 'rect':
      return `R,${formatApertureNumber(shape.widthMm)}X${formatApertureNumber(shape.heightMm)}`;
    case 'obround':
      return `O,${formatApertureNumber(shape.widthMm)}X${formatApertureNumber(shape.heightMm)}`;
    case 'polygon': {
      const hole = shape.holeMm && shape.holeMm > 0 ? formatApertureNumber(shape.holeMm) : '0';
      return `P,${formatApertureNumber(shape.outerDiameterMm)}X${Math.max(3, Math.floor(shape.vertices))}X${roundTo(shape.rotationDeg ?? 0, 3)}X${hole}`;
    }
    case 'macro':
      return shape.name;
    default:
      return assertNever(shape);
  }
}

function samePoint(a: ExportPoint, b: ExportPoint, tol = 1e-9): boolean {
  return Math.abs(a.xMm - b.xMm) <= tol && Math.abs(a.yMm - b.yMm) <= tol;
}

/* ------------------------------------------------------------------ */
/* Coordinate formatting / rounding checks (0401, 0403, 0437)         */
/* ------------------------------------------------------------------ */

export interface GerberRoundingCheck {
  ok: boolean;
  quantizedMm: number;
  errorMm: number;
  maxErrorMm: number;
  error?: string;
}

/** Format a millimeter coordinate as an integer Gerber coordinate with explicit rounding. */
export function formatGerberCoordinate(
  valueMm: number,
  unit: GerberUnit = 'mm',
  format: GerberCoordinateFormat = unit === 'in' ? GERBER_FORMAT_IN_LEGACY : GERBER_FORMAT_MM
): string {
  if (!Number.isFinite(valueMm)) throw new Error(`Gerber coordinate is not finite: ${String(valueMm)}`);
  if (!Number.isInteger(format.integerDigits) || format.integerDigits < 1) throw new Error('integerDigits must be a positive integer.');
  if (!Number.isInteger(format.decimalDigits) || format.decimalDigits < 1) throw new Error('decimalDigits must be a positive integer.');
  const scaledValue = unit === 'in' ? valueMm / MM_PER_INCH : valueMm;
  const scale = 10 ** format.decimalDigits;
  const quantized = Math.round(scaledValue * scale);
  const limit = 10 ** (format.integerDigits + format.decimalDigits) - 1;
  if (Math.abs(quantized) > limit) {
    throw new Error(`Gerber coordinate ${valueMm.toFixed(6)} mm exceeds the X${format.integerDigits}.${format.decimalDigits} ${unit} field.`);
  }
  return String(quantized === 0 ? 0 : quantized);
}

/** Parse an integer Gerber coordinate token back to millimeters. */
export function parseGerberCoordinate(token: string, unit: GerberUnit, format: GerberCoordinateFormat): number {
  const n = Number(token);
  if (!Number.isFinite(n) || !/^-?\d+$/.test(token)) throw new Error(`Invalid Gerber coordinate token: "${token}"`);
  const mm = n / 10 ** format.decimalDigits * (unit === 'in' ? MM_PER_INCH : 1);
  return mm;
}

/** Explicit rounding check used before emitting a coordinate (0437). */
export function checkGerberRounding(
  valueMm: number,
  unit: GerberUnit = 'mm',
  format: GerberCoordinateFormat = unit === 'in' ? GERBER_FORMAT_IN_LEGACY : GERBER_FORMAT_MM
): GerberRoundingCheck {
  const stepMm = (unit === 'in' ? MM_PER_INCH : 1) / 10 ** format.decimalDigits;
  const maxErrorMm = stepMm / 2;
  try {
    const token = formatGerberCoordinate(valueMm, unit, format);
    const quantizedMm = parseGerberCoordinate(token, unit, format);
    const errorMm = Math.abs(quantizedMm - valueMm);
    return {
      ok: errorMm <= maxErrorMm + 1e-12,
      quantizedMm,
      errorMm,
      maxErrorMm,
      ...(errorMm > maxErrorMm + 1e-12 ? { error: `Rounding error ${errorMm} mm exceeds half a resolution step (${maxErrorMm} mm).` } : {})
    };
  } catch (err) {
    return { ok: false, quantizedMm: 0, errorMm: Number.POSITIVE_INFINITY, maxErrorMm, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ------------------------------------------------------------------ */
/* Region validation (0428)                                            */
/* ------------------------------------------------------------------ */

function orient(a: ExportPoint, b: ExportPoint, c: ExportPoint): number {
  return (b.xMm - a.xMm) * (c.yMm - a.yMm) - (b.yMm - a.yMm) * (c.xMm - a.xMm);
}

function onSegment(a: ExportPoint, b: ExportPoint, p: ExportPoint): boolean {
  return Math.min(a.xMm, b.xMm) - 1e-12 <= p.xMm && p.xMm <= Math.max(a.xMm, b.xMm) + 1e-12 &&
    Math.min(a.yMm, b.yMm) - 1e-12 <= p.yMm && p.yMm <= Math.max(a.yMm, b.yMm) + 1e-12;
}

function segmentsIntersect(a: ExportPoint, b: ExportPoint, c: ExportPoint, d: ExportPoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  if (Math.abs(o1) <= 1e-12 && onSegment(a, b, c)) return true;
  if (Math.abs(o2) <= 1e-12 && onSegment(a, b, d)) return true;
  if (Math.abs(o3) <= 1e-12 && onSegment(c, d, a)) return true;
  if (Math.abs(o4) <= 1e-12 && onSegment(c, d, b)) return true;
  return false;
}

/** Validate a polygon region contour before emitting `G36*`/`G37*`. */
export function validateRegionContour(points: readonly ExportPoint[]): { ok: boolean; errors: string[]; signedAreaMm2: number } {
  const errors: string[] = [];
  if (points.length < 3) errors.push('A region needs at least 3 points.');
  let area2 = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p === undefined) continue;
    if (!Number.isFinite(p.xMm) || !Number.isFinite(p.yMm)) errors.push(`Region point ${i} is not finite.`);
    const q = points[(i + 1) % points.length];
    if (q === undefined) continue;
    if (samePoint(p, q)) errors.push(`Region points ${i} and ${(i + 1) % points.length} are duplicates.`);
    area2 += p.xMm * q.yMm - q.xMm * p.yMm;
  }
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      const c = points[j];
      const d = points[(j + 1) % n];
      if (c === undefined || d === undefined) continue;
      if (segmentsIntersect(a, b, c, d)) {
        errors.push(`Region edges ${i} and ${j} intersect.`);
      }
    }
  }
  if (Math.abs(area2) < 1e-9) errors.push('Region has zero enclosed area.');
  return { ok: errors.length === 0, errors, signedAreaMm2: area2 / 2 };
}

/* ------------------------------------------------------------------ */
/* Aperture macro validation (0429)                                    */
/* ------------------------------------------------------------------ */

const SUPPORTED_MACRO_PRIMITIVES: ReadonlySet<number> = new Set([1, 2, 4, 5, 6, 7, 20, 21, 22]);

/** Validate an `%AM` aperture macro against the RS-274X primitives every parser supports. */
export function validateApertureMacro(macro: string): ApertureMacroValidation {
  const errors: string[] = [];
  const primitives: number[] = [];
  let body = String(macro ?? '').trim();
  if (body.startsWith('%AM')) body = body.slice(3);
  if (body.endsWith('%')) body = body.slice(0, -1);
  const blocks = body.split('*').map((b) => b.trim()).filter((b) => b.length > 0);
  if (blocks.length === 0) return { ok: false, errors: ['Aperture macro is empty.'], primitives };
  const name = blocks[0] ?? '';
  if (!/^[A-Za-z_.$][\w.$]*$/.test(name)) errors.push(`Invalid aperture macro name "${name}".`);
  for (const block of blocks.slice(1)) {
    if (block.startsWith('0')) continue; // primitive comment
    if (!/^\$?\d+/.test(block) && !/^\$?\w+/.test(block)) {
      errors.push(`Unrecognized aperture macro primitive "${block.slice(0, 24)}".`);
      continue;
    }
    const head = block.match(/^(\d+)/);
    if (!head) {
      // Variable-only primitive line, e.g. "$3=$1+$2" is an assignment and allowed.
      if (/^\$\d+\s*=/.test(block)) {
        if (!/^[\w$+\-xX/().\s]+$/.test(block.slice(block.indexOf('=') + 1))) errors.push(`Unsupported arithmetic in "${block}".`);
      } else {
        errors.push(`Aperture macro line "${block.slice(0, 24)}" has no primitive code.`);
      }
      continue;
    }
    const code = Number(head[1]);
    primitives.push(code);
    if (!SUPPORTED_MACRO_PRIMITIVES.has(code)) errors.push(`Aperture macro primitive ${code} is not portable.`);
    if (block.includes('=') && code > 7) {
      errors.push(`Primitive ${code} must not contain an expression assignment.`);
    }
    for (const mod of block.matchAll(/x/g)) {
      const idx = mod.index ?? 0;
      const prev = block[idx - 1] ?? '';
      const next = block[idx + 1] ?? '';
      if (!/[\d.)$]/.test(prev) || !/[\d.($]/.test(next)) errors.push(`Malformed multiplication in "${block}".`);
    }
  }
  return { ok: errors.length === 0, errors, primitives };
}

/* ------------------------------------------------------------------ */
/* Gerber layer builder (0401, 0402, 0427, 0429, 0436, 0437)          */
/* ------------------------------------------------------------------ */

export class GerberLayerBuilder {
  private readonly lines: string[] = [];
  private readonly apertures = new Map<number, { shape: GerberApertureShape; key: string }>();
  private readonly apertureByKey = new Map<string, number>();
  private readonly macros = new Map<string, string>();
  private nextDCode = 10;
  private currentAperture: number | null = null;
  private currentPolarity: GerberPolarity = 'dark';
  private regionOpen = false;
  private finished = false;
  private graphicsEmitted = false;
  private multiQuadrantEmitted = false;
  private readonly unit: GerberUnit;
  private readonly format: GerberCoordinateFormat;
  private readonly transform: ExportTransform;

  constructor(opts: GerberLayerOptions, transform: ExportTransform = {}) {
    this.unit = opts.units ?? 'mm';
    this.format = opts.format ?? (this.unit === 'in' ? GERBER_FORMAT_IN_LEGACY : GERBER_FORMAT_MM);
    this.transform = transform;
    const gen = opts.generator ?? 'Schemarick';
    const ver = opts.generatorVersion;
    this.lines.push(`%TF.GenerationSoftware,${gen},Studio${ver ? `,${ver}` : ''}*%`);
    if (opts.creationDate) this.lines.push(`%TF.CreationDate,${sanitizeAttribute(opts.creationDate)}*%`);
    if (opts.projectId) this.lines.push(`%TF.ProjectId,${sanitizeAttribute(opts.projectId)}*%`);
    this.lines.push(`%TF.FileFunction,${sanitizeAttribute(opts.fileFunction)}*%`);
    this.lines.push(`%TF.FilePolarity,${opts.filePolarity ?? 'Positive'}*%`);
    this.lines.push(`%TF.Part,${opts.part ?? 'Single'}*%`);
    this.lines.push(`%FSLAX${this.format.integerDigits}${this.format.decimalDigits}Y${this.format.integerDigits}${this.format.decimalDigits}*%`);
    this.lines.push(this.unit === 'in' ? '%MOIN*%' : '%MOMM*%');
    this.lines.push('%LPD*%');
    this.lines.push(`G04 ${sanitizeComment(opts.title)}*`);
    if (opts.revision) this.lines.push(`G04 Revision ${sanitizeComment(opts.revision)}*`);
    this.lines.push('G01*');
  }

  get coordinateFormat(): GerberCoordinateFormat {
    return { ...this.format };
  }

  get units(): GerberUnit {
    return this.unit;
  }

  /** List of defined apertures, ordered by D-code (used by duplicate checks). */
  listApertures(): Array<{ code: number; shape: GerberApertureShape }> {
    return [...this.apertures.entries()].sort((a, b) => a[0] - b[0]).map(([code, v]) => ({ code, shape: v.shape }));
  }

  private assertOpen(): void {
    if (this.finished) throw new Error('Gerber layer is already finished.');
  }

  private coord(p: ExportPoint): { x: string; y: string } {
    const t = applyExportTransform(p, this.transform);
    return {
      x: formatGerberCoordinate(t.xMm, this.unit, this.format),
      y: formatGerberCoordinate(t.yMm, this.unit, this.format)
    };
  }

  /** Define (or reuse) an aperture and select it. Returns the D-code. */
  selectAperture(shape: GerberApertureShape, apertureAttributes: readonly string[] = []): number {
    this.assertOpen();
    if (shape.kind === 'macro' && !this.macros.has(shape.name)) {
      throw new Error(`Aperture macro "${shape.name}" is not defined.`);
    }
    const key = apertureKey(shape);
    let code = this.apertureByKey.get(key);
    if (code === undefined) {
      code = this.nextDCode++;
      this.apertureByKey.set(key, code);
      this.apertures.set(code, { shape, key });
      this.lines.push(`%ADD${code}${apertureDefinition(shape)}*%`);
    }
    for (const attr of apertureAttributes) this.lines.push(`%TA.${sanitizeAttribute(attr)}*%`);
    if (this.currentAperture !== code) {
      this.lines.push(`D${code}*`);
      this.currentAperture = code;
    }
    return code;
  }

  /** Add and validate an aperture macro definition. */
  addApertureMacro(name: string, macroBody: string): void {
    this.assertOpen();
    const validation = validateApertureMacro(`%AM${macroBody}*%`);
    if (!validation.ok) throw new Error(`Invalid aperture macro "${name}": ${validation.errors.join(' ')}`);
    const key = `macro:${name}`;
    if (this.macros.has(key)) throw new Error(`Aperture macro "${name}" is already defined.`);
    this.macros.set(name, macroBody);
    this.lines.push(`%AM${macroBody}*%`);
  }

  setPolarity(polarity: GerberPolarity): void {
    this.assertOpen();
    if (this.regionOpen) throw new Error('Cannot switch polarity inside an open region.');
    if (polarity === this.currentPolarity) return;
    this.currentPolarity = polarity;
    this.lines.push(polarity === 'clear' ? '%LPC*%' : '%LPD*%');
  }

  get polarity(): GerberPolarity {
    return this.currentPolarity;
  }

  objectAttribute(name: string, value: string): void {
    this.assertOpen();
    this.lines.push(`%TO.${sanitizeAttribute(name)},${sanitizeAttribute(value)}*%`);
  }

  private coordCommand(p: ExportPoint, d: 'D01' | 'D02' | 'D03', suffix = ''): string {
    const c = this.coord(p);
    return `X${c.x}Y${c.y}${suffix}${d}*`;
  }

  flash(at: ExportPoint, shape: GerberApertureShape, attrs: { object?: readonly string[]; aperture?: readonly string[] } = {}): void {
    this.assertOpen();
    if (this.regionOpen) throw new Error('Cannot flash inside an open region.');
    for (const a of attrs.object ?? []) this.lines.push(`%TO.${sanitizeAttribute(a)}*%`);
    this.selectAperture(shape, attrs.aperture);
    this.lines.push(this.coordCommand(at, 'D03'));
    this.graphicsEmitted = true;
  }

  drawLine(from: ExportPoint, to: ExportPoint, shape: GerberApertureShape, attrs: { object?: readonly string[]; aperture?: readonly string[] } = {}): void {
    this.assertOpen();
    if (this.regionOpen) throw new Error('Cannot draw a stroke inside an open region.');
    if (samePoint(from, to)) throw new Error('Zero-length Gerber draw ignored.');
    for (const a of attrs.object ?? []) this.lines.push(`%TO.${sanitizeAttribute(a)}*%`);
    this.selectAperture(shape, attrs.aperture);
    this.lines.push(this.coordCommand(from, 'D02'));
    this.lines.push(this.coordCommand(to, 'D01'));
    this.graphicsEmitted = true;
  }

  drawArc(arc: GerberArcSpec, shape: GerberApertureShape, attrs: { object?: readonly string[]; aperture?: readonly string[] } = {}): void {
    this.assertOpen();
    if (this.regionOpen) throw new Error('Cannot draw an arc inside an open region.');
    const { from, to, center } = arc;
    for (const p of [from, to, center]) {
      if (!Number.isFinite(p.xMm) || !Number.isFinite(p.yMm)) throw new Error('Arc points must be finite.');
    }
    const r0 = Math.hypot(from.xMm - center.xMm, from.yMm - center.yMm);
    const r1 = Math.hypot(to.xMm - center.xMm, to.yMm - center.yMm);
    if (r0 <= 1e-9) throw new Error('Arc radius is zero.');
    if (Math.abs(r0 - r1) > 1e-3) throw new Error(`Arc start/end radii differ (${r0.toFixed(6)} vs ${r1.toFixed(6)} mm).`);
    const fullCircle = samePoint(from, to, 1e-9);
    const multi = arc.multiQuadrant !== false;
    if (!multi && !fullCircle) {
      const a0 = Math.atan2(from.yMm - center.yMm, from.xMm - center.xMm);
      const a1 = Math.atan2(to.yMm - center.yMm, to.xMm - center.xMm);
      const tau = Math.PI * 2;
      const sweep = arc.clockwise ? ((a0 - a1) % tau + tau) % tau : ((a1 - a0) % tau + tau) % tau;
      if (sweep > Math.PI / 2 + 1e-9) throw new Error('Single-quadrant (G74) arcs must sweep at most 90°.');
    }
    for (const a of attrs.object ?? []) this.lines.push(`%TO.${sanitizeAttribute(a)}*%`);
    this.selectAperture(shape, attrs.aperture);
    if (multi && !this.multiQuadrantEmitted) {
      this.lines.push('G75*');
      this.multiQuadrantEmitted = true;
    } else if (!multi) {
      this.lines.push('G74*');
    }
    const startT = applyExportTransform(from, this.transform);
    const centerT = applyExportTransform(center, this.transform);
    const i = centerT.xMm - startT.xMm;
    const j = centerT.yMm - startT.yMm;
    const iStr = formatGerberCoordinate(i, this.unit, this.format);
    const jStr = formatGerberCoordinate(j, this.unit, this.format);
    this.lines.push(this.coordCommand(from, 'D02'));
    const end = this.coord(to);
    this.lines.push(`G${arc.clockwise ? '02' : '03'}X${end.x}Y${end.y}I${iStr}J${jStr}D01*`);
    this.graphicsEmitted = true;
  }

  region(points: readonly ExportPoint[]): void {
    this.assertOpen();
    if (this.regionOpen) throw new Error('A region is already open.');
    const validation = validateRegionContour(points);
    if (!validation.ok) throw new Error(`Invalid Gerber region: ${validation.errors.join(' ')}`);
    this.regionOpen = true;
    this.lines.push('G36*');
    points.forEach((p, i) => {
      this.lines.push(this.coordCommand(p, i === 0 ? 'D02' : 'D01'));
    });
    this.lines.push(this.coordCommand(points[0] ?? { xMm: 0, yMm: 0 }, 'D01'));
    this.lines.push('G37*');
    this.regionOpen = false;
    this.graphicsEmitted = true;
  }

  /** Close the layer with `M02*` and return the final text (idempotent). */
  finish(): string {
    if (this.finished) return this.lines.join('\n') + '\n';
    if (this.regionOpen) throw new Error('Cannot finish a Gerber layer with an open region.');
    this.lines.push('M02*');
    this.finished = true;
    return this.lines.join('\n') + '\n';
  }

  toString(): string {
    return this.finish();
  }

  get hasGraphics(): boolean {
    return this.graphicsEmitted;
  }
}

function sanitizeAttribute(value: string): string {
  return String(value ?? '').replace(/[\r\n*%]/g, '_').trim();
}

function sanitizeComment(value: string): string {
  return String(value ?? '').replace(/[\r\n*%]/g, ' ').trim();
}

/* ------------------------------------------------------------------ */
/* Layer validation (0403)                                             */
/* ------------------------------------------------------------------ */

/** Validate a finished Gerber layer: apertures, EOF, finite coordinates, macros, regions. */
export function validateGerberLayer(text: string): GerberValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { ok: false, errors: ['Gerber layer is empty.'], warnings, apertureCodes: [], hasEof: false, unit: null, format: null };
  const formatMatch = text.match(/%FSLAX(\d)(\d)Y(\d)(\d)\*%/);
  const format: GerberCoordinateFormat | null = formatMatch
    ? { integerDigits: Number(formatMatch[1]), decimalDigits: Number(formatMatch[2]) }
    : null;
  if (!formatMatch) errors.push('Missing `%FSLAX..Y..*%` coordinate format.');
  else if (formatMatch[1] !== formatMatch[3] || formatMatch[2] !== formatMatch[4]) errors.push('X and Y coordinate formats must match.');
  const unit: GerberUnit | null = text.includes('%MOMM*%') ? 'mm' : text.includes('%MOIN*%') ? 'in' : null;
  if (!unit) errors.push('Missing `%MOMM*%` or `%MOIN*%` unit declaration.');
  const defined = new Set<number>();
  const used = new Set<number>();
  for (const m of text.matchAll(/%ADD(\d+)([A-Za-z$][^%*]*)?\*%/g)) defined.add(Number(m[1]));
  for (const m of text.matchAll(/(?:^|[\s*])D(\d+)\*/g)) {
    const code = Number(m[1]);
    if (code >= 10) used.add(code);
  }
  for (const code of used) {
    if (!defined.has(code)) errors.push(`D-code D${code} is used but never defined with %ADD.`);
  }
  for (const code of defined) {
    if (code < 10) errors.push(`Aperture D${code} is below the D10 minimum.`);
  }
  if (/\b(?:NaN|Infinity|-Infinity|undefined)\b/i.test(text) || /[XY][+-]?(?:NaN|Infinity|undefined)/i.test(text)) {
    errors.push('Layer contains a non-finite coordinate token.');
  }
  for (const m of text.matchAll(/X(-?\d+)Y(-?\d+)/g)) {
    if (!/^-?\d+$/.test(m[1] ?? '') || !/^-?\d+$/.test(m[2] ?? '')) errors.push(`Malformed coordinate \`${m[0]}\`.`);
  }
  if (!/\bM02\*/.test(lines[lines.length - 1] ?? '')) errors.push('Layer does not end with `M02*`.');
  const g36 = (text.match(/G36\*/g) ?? []).length;
  const g37 = (text.match(/G37\*/g) ?? []).length;
  if (g36 !== g37) errors.push(`Unbalanced region commands: ${g36} G36 vs ${g37} G37.`);
  for (const m of text.matchAll(/%AM([^%]*)%/g)) {
    const v = validateApertureMacro(`%AM${m[1]}%`);
    if (!v.ok) errors.push(...v.errors.map((e) => `Aperture macro: ${e}`));
  }
  if (!text.includes('%LPD*%') && !text.includes('%LPC*%')) warnings.push('No explicit polarity command (`%LPD*%`).');
  if (!text.includes('%TF.FileFunction')) warnings.push('Missing X2 file-function attribute.');
  if (!/G0?1\*/.test(text)) warnings.push('No `G01*` linear-mode command.');
  return { ok: errors.length === 0, errors, warnings, apertureCodes: [...defined].sort((a, b) => a - b), hasEof: /\bM02\*/.test(text), unit, format };
}

/* ------------------------------------------------------------------ */
/* Preview / re-import model (0435)                                     */
/* ------------------------------------------------------------------ */

/** Parse a Gerber layer into renderable primitives for the in-app preview. */
export function parseGerberPreview(text: string): GerberPreview {
  const apertures = new Map<number, GerberApertureShape>();
  const primitives: GerberPreviewPrimitive[] = [];
  const errors: string[] = [];
  const validation = validateGerberLayer(text);
  errors.push(...validation.errors);
  const unit = validation.unit;
  const format = validation.format;
  if (!unit || !format) return { unit, format, apertures, primitives, errors };
  let polarity: GerberPolarity = 'dark';
  let currentAperture: number | undefined;
  let last: ExportPoint | undefined;
  let regionPoints: ExportPoint[] | null = null;
  let attributes: string[] = [];
  const toMm = (x: string, y: string): ExportPoint => ({
    xMm: parseGerberCoordinate(x, unit, format),
    yMm: parseGerberCoordinate(y, unit, format)
  });
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('%LPD')) { polarity = 'dark'; continue; }
    if (line.startsWith('%LPC')) { polarity = 'clear'; continue; }
    if (line.startsWith('%TA.') || line.startsWith('%TO.')) { attributes.push(line); continue; }
    const add = line.match(/^%ADD(\d+)(.+)\*%$/);
    if (add) {
      const code = Number(add[1]);
      const body = add[2] ?? '';
      const shape = parseApertureDefinition(body);
      if (shape) apertures.set(code, shape);
      else errors.push(`Unsupported aperture D${code}: ${body}`);
      continue;
    }
    if (line === 'G36*') { regionPoints = []; continue; }
    if (line === 'G37*') {
      if (regionPoints && regionPoints.length >= 3) {
        primitives.push({ kind: 'region', polarity, points: regionPoints, attributes: [...attributes] });
      }
      regionPoints = null;
      attributes = [];
      continue;
    }
    const dsel = line.match(/^D(\d+)\*$/);
    if (dsel) { currentAperture = Number(dsel[1]); continue; }
    const op = line.match(/^(?:G0?([123]))?X(-?\d+)Y(-?\d+)(?:I(-?\d+)J(-?\d+))?D0([123])\*$/);
    if (!op) continue;
    const p = toMm(op[2] ?? '', op[3] ?? '');
    const code = op[6] ?? '';
    if (regionPoints) {
      if (code === '2') regionPoints = [p];
      else if (code === '1') regionPoints.push(p);
      continue;
    }
    if (code === '3') {
      primitives.push({ kind: 'flash', polarity, ...(currentAperture !== undefined ? { aperture: currentAperture } : {}), from: p, to: p, attributes: [...attributes] });
      attributes = [];
    } else if (code === '1' && last) {
      if (op[1] === '2' || op[1] === '3') {
        const center = op[4] !== undefined && op[5] !== undefined
          ? { xMm: last.xMm + parseGerberCoordinate(op[4], unit, format), yMm: last.yMm + parseGerberCoordinate(op[5], unit, format) }
          : undefined;
        primitives.push({ kind: 'arc', polarity, ...(currentAperture !== undefined ? { aperture: currentAperture } : {}), from: last, to: p, ...(center ? { center } : {}), clockwise: op[1] === '2', attributes: [...attributes] });
      } else {
        primitives.push({ kind: 'line', polarity, ...(currentAperture !== undefined ? { aperture: currentAperture } : {}), from: last, to: p, attributes: [...attributes] });
      }
      attributes = [];
      last = p;
    } else if (code === '2') {
      last = p;
    }
  }
  return { unit, format, apertures, primitives, errors };
}

function parseApertureDefinition(body: string): GerberApertureShape | null {
  const parts = body.split(',');
  const kind = parts[0] ?? '';
  const dims = (parts[1] ?? '').split('X').map(Number);
  const d0 = dims[0] ?? 0;
  const d1 = dims[1] ?? 0;
  if (kind === 'C' && dims.length >= 1 && Number.isFinite(d0)) return { kind: 'circle', diameterMm: d0 };
  if (kind === 'R' && dims.length >= 2 && dims.every(Number.isFinite)) return { kind: 'rect', widthMm: d0, heightMm: d1 };
  if (kind === 'O' && dims.length >= 2 && dims.every(Number.isFinite)) return { kind: 'obround', widthMm: d0, heightMm: d1 };
  if (kind === 'P' && dims.length >= 2 && Number.isFinite(d0)) {
    return { kind: 'polygon', outerDiameterMm: d0, vertices: Math.max(3, Math.floor(d1)), rotationDeg: dims[2] ?? 0, holeMm: dims[3] ?? 0 };
  }
  if (/^[A-Za-z_.][\w.$]*$/.test(kind)) return { kind: 'macro', name: kind };
  return null;
}

/* ------------------------------------------------------------------ */
/* Paste stencil with edge-frame markers (0430)                        */
/* ------------------------------------------------------------------ */

export interface StencilPad {
  shape: GerberApertureShape;
  at: ExportPoint;
}

export interface PasteStencilOptions {
  side: 'top' | 'bottom';
  pads: readonly StencilPad[];
  boardWidthMm: number;
  boardHeightMm: number;
  /** Draw corner registration crosses and a board-edge frame. Default: true. */
  frame?: boolean;
  transform?: ExportTransform;
  creationDate?: string;
}

/** Build a separate top/bottom solder-paste stencil layer (`GTP`/`GBP`) with optional frame. */
export function buildPasteStencil(opts: PasteStencilOptions): string {
  if (!Number.isFinite(opts.boardWidthMm) || !Number.isFinite(opts.boardHeightMm) || opts.boardWidthMm <= 0 || opts.boardHeightMm <= 0) {
    throw new Error('Paste stencil needs a positive board width and height.');
  }
  const b = new GerberLayerBuilder({
    title: `Solder Paste ${opts.side === 'top' ? 'Top' : 'Bottom'}`,
    fileFunction: `SolderPaste,${opts.side === 'top' ? 'Top' : 'Bot'}`,
    ...(opts.creationDate !== undefined ? { creationDate: opts.creationDate } : {})
  }, opts.transform);
  for (const pad of opts.pads) b.flash(pad.at, pad.shape);
  if (opts.frame !== false) {
    const edge = { kind: 'circle' as const, diameterMm: 0.15 };
    const inset = 2;
    const x0 = inset;
    const y0 = inset;
    const x1 = opts.boardWidthMm - inset;
    const y1 = opts.boardHeightMm - inset;
    b.drawLine({ xMm: x0, yMm: y0 }, { xMm: x1, yMm: y0 }, edge);
    b.drawLine({ xMm: x1, yMm: y0 }, { xMm: x1, yMm: y1 }, edge);
    b.drawLine({ xMm: x1, yMm: y1 }, { xMm: x0, yMm: y1 }, edge);
    b.drawLine({ xMm: x0, yMm: y1 }, { xMm: x0, yMm: y0 }, edge);
    const marker = { kind: 'circle' as const, diameterMm: 0.5 };
    const arm = 1.2;
    for (const [cx, cy] of [[inset, inset], [x1, inset], [x1, y1], [inset, y1]] as Array<[number, number]>) {
      b.drawLine({ xMm: cx - arm, yMm: cy }, { xMm: cx + arm, yMm: cy }, marker);
      b.drawLine({ xMm: cx, yMm: cy - arm }, { xMm: cx, yMm: cy + arm }, marker);
    }
  }
  return b.finish();
}

/* ------------------------------------------------------------------ */
/* Layer-set assembly with empty-layer policy (0440)                   */
/* ------------------------------------------------------------------ */

export interface GerberLayerSpec {
  /** File name, e.g. `board-F_Cu.gbr`. */
  name: string;
  fileFunction: string;
  title?: string;
  content?: string | null;
}

export type FabProfile = 'jlcpcb' | 'pcbway' | 'generic';

export interface GerberLayerSetResult {
  files: Array<{ name: string; content: string }>;
  omitted: string[];
  notes: string[];
}

/** Assemble a Gerber set, handling empty optional layers per fab profile. */
export function assembleGerberLayerSet(layers: readonly GerberLayerSpec[], profile: FabProfile = 'generic'): GerberLayerSetResult {
  const files: Array<{ name: string; content: string }> = [];
  const omitted: string[] = [];
  const notes: string[] = [];
  for (const layer of layers) {
    const content = layer.content ?? '';
    const empty = content.trim().length === 0;
    if (!empty) {
      files.push({ name: layer.name, content });
      continue;
    }
    if (profile === 'pcbway') {
      files.push({
        name: layer.name,
        content: new GerberLayerBuilder({ title: `${layer.title ?? layer.name} (empty layer)`, fileFunction: layer.fileFunction }).finish()
      });
      notes.push(`${layer.name}: empty layer kept (PCBWay profile).`);
    } else {
      omitted.push(layer.name);
      notes.push(`${layer.name}: empty layer omitted (${profile} profile).`);
    }
  }
  return { files, omitted, notes };
}

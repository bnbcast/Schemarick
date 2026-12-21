/* Global power/ground symbols, off-page refs, De Morgan gates, test points, holes & bus ERC (strict TS, zero deps). */
import type { ErcIssue } from './schematic-tools.ts';

interface PowerSymbolSpec {
  net: string;
  voltageV: number | null;
  label: string;
}

export const GLOBAL_VCC_SYMBOL: PowerSymbolSpec = { net: 'VCC', voltageV: 5.0, label: 'VCC' };

export const POWER_RAIL_SYMBOLS: ReadonlyArray<PowerSymbolSpec> = [
  { net: '3V3', voltageV: 3.3, label: '+3V3' },
  { net: '5V', voltageV: 5.0, label: '+5V' },
  { net: '12V', voltageV: 12.0, label: '+12V' },
  { net: 'VBAT', voltageV: 3.7, label: 'VBAT' }
];

export const GROUND_SYMBOLS: ReadonlyArray<PowerSymbolSpec> = [
  { net: 'GND', voltageV: 0, label: 'GND' },
  { net: 'AGND', voltageV: 0, label: 'AGND' },
  { net: 'DGND', voltageV: 0, label: 'DGND' },
  { net: 'PGND', voltageV: 0, label: 'PGND' }
];

/** Format an off-page schematic connector reference label pointing to a destination sheet/page. */
export function formatOffPageRef(netName: string, targetSheet: string, pageNum: number): string {
  return `${netName.trim()} → ${targetSheet.trim()} [p.${Math.max(1, Math.floor(pageNum))}]`;
}

/** De Morgan equivalent gate mapping for alternate schematic drafting styles. */
export const DE_MORGAN_GATE_EQUIV: Readonly<Record<'NAND' | 'NOR' | 'AND' | 'OR', string>> = {
  NAND: 'Inverted-input OR',
  NOR: 'Inverted-input AND',
  AND: 'Inverted-input NOR',
  OR: 'Inverted-input NAND'
};

/** Render a compact freeform text note box SVG `<g>` snippet for schematics. */
export function renderNoteBoxSvg(text: string, x: number, y: number, w = 160, h = 44): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<g class="sch-note" transform="translate(${x},${y})">` +
    `<rect width="${w}" height="${h}" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1"/>` +
    `<text x="8" y="25" font-size="10" fill="#e2e8f0">${esc(text)}</text>` +
    `</g>`
  );
}

/** Create a schematic test-point symbol descriptor attached to a net. */
export function createTestPoint(id: string, net: string, label?: string): { id: string; net: string; label: string } {
  return { id, net: net.trim(), label: label?.trim() || id };
}

/** Standard mechanical mounting hole drill/pad diameters (mm) for M2–M4 hardware. */
export function createMountingHole(size: 'M2' | 'M2.5' | 'M3' | 'M4', xMm: number, yMm: number): {
  size: string;
  drillMm: number;
  padMm: number;
  xMm: number;
  yMm: number;
} {
  const dims: Record<typeof size, [number, number]> = {
    M2: [2.2, 4.4],
    'M2.5': [2.7, 5.2],
    M3: [3.2, 6.2],
    M4: [4.3, 8.2]
  };
  const [drillMm, padMm] = dims[size];
  return { size, drillMm, padMm, xMm, yMm };
}

/** Store manual junction-dot placement overrides (`x,y` keys). */
export class ManualJunctionRegistry {
  private dots = new Set<string>();

  add(x: number, y: number): void { this.dots.add(`${x},${y}`); }
  remove(x: number, y: number): void { this.dots.delete(`${x},${y}`); }
  has(x: number, y: number): boolean { return this.dots.has(`${x},${y}`); }
  list(): Array<{ x: number; y: number }> {
    return Array.from(this.dots).map((k) => {
      const [x, y] = k.split(',').map(Number);
      return { x: x ?? 0, y: y ?? 0 };
    });
  }
}

/** ERC: Verify two connected bus expressions (e.g. `D[0..7]` vs `D[0..3]`) have matching widths. */
export function checkBusWidthMatch(busA: string, busB: string): { ok: boolean; widthA: number; widthB: number } {
  const widthOf = (expr: string) => {
    const m = /\[(\d+)(?:\.\.|:)(\d+)\]/.exec(expr);
    if (!m) return 1;
    return Math.abs(parseInt(m[2] ?? '', 10) - parseInt(m[1] ?? '', 10)) + 1;
  };
  const widthA = widthOf(busA);
  const widthB = widthOf(busB);
  return { ok: widthA === widthB, widthA, widthB };
}

/* ------------------------------------------------------------------------- *
 * Domain 5 hardening: power-rail domains, ground isolation, junction dots,  *
 * wire cleanup, and grid checks.                                            *
 * ------------------------------------------------------------------------- */

export type PowerDomain =
  | 'vcc'
  | 'rail3v3'
  | 'rail5v'
  | 'rail12v'
  | 'vbat'
  | 'gnd'
  | 'agnd'
  | 'dgnd'
  | 'pgnd'
  | 'unknown';

export interface PowerRailRule {
  net: string;
  domain: PowerDomain;
  voltageV: number | null;
  ground: boolean;
}

const POWER_DOMAIN_TABLE: Readonly<Record<string, { domain: PowerDomain; voltageV: number | null; ground: boolean }>> = {
  VCC: { domain: 'vcc', voltageV: 5, ground: false },
  VDD: { domain: 'vcc', voltageV: 5, ground: false },
  '3V3': { domain: 'rail3v3', voltageV: 3.3, ground: false },
  '3.3V': { domain: 'rail3v3', voltageV: 3.3, ground: false },
  '5V': { domain: 'rail5v', voltageV: 5, ground: false },
  '12V': { domain: 'rail12v', voltageV: 12, ground: false },
  VBAT: { domain: 'vbat', voltageV: 3.7, ground: false },
  'V+': { domain: 'vbat', voltageV: 3.7, ground: false },
  GND: { domain: 'gnd', voltageV: 0, ground: true },
  VSS: { domain: 'gnd', voltageV: 0, ground: true },
  AGND: { domain: 'agnd', voltageV: 0, ground: true },
  DGND: { domain: 'dgnd', voltageV: 0, ground: true },
  PGND: { domain: 'pgnd', voltageV: 0, ground: true }
};

/** Explicit domain rule for a global power/ground rail name. */
export function powerRailRule(net: string): PowerRailRule {
  const raw = String(net ?? '').trim();
  const key = raw.toUpperCase().replace(/^\+/, '').replace(/\s+/g, '');
  const rule = POWER_DOMAIN_TABLE[key];
  if (!rule) return { net: raw, domain: 'unknown', voltageV: null, ground: false };
  return { net: raw, domain: rule.domain, voltageV: rule.voltageV, ground: rule.ground };
}

export function isGroundDomain(domain: PowerDomain): boolean {
  return domain === 'gnd' || domain === 'agnd' || domain === 'dgnd' || domain === 'pgnd';
}

export function samePowerDomain(a: string, b: string): boolean {
  const ra = powerRailRule(a);
  const rb = powerRailRule(b);
  return ra.domain !== 'unknown' && ra.domain === rb.domain;
}

export interface NetDomainAssignment {
  netId: number | string;
  labels: readonly string[];
}

export interface GroundTie {
  netA: string;
  netB: string;
  kind?: string;
}

/**
 * ERC: distinct ground domains (AGND/DGND/PGND/GND) may only share a net when
 * a net-tie/solder-jumper bridges those domains.
 */
export function checkGroundDomainShorts(
  assignments: readonly NetDomainAssignment[],
  ties: readonly GroundTie[] = []
): ErcIssue[] {
  const tiedPairs = new Set<string>();
  for (const tie of ties) {
    const a = powerRailRule(tie.netA).domain;
    const b = powerRailRule(tie.netB).domain;
    if (a !== 'unknown' && b !== 'unknown' && a !== b) {
      tiedPairs.add(`${a}|${b}`);
      tiedPairs.add(`${b}|${a}`);
    }
  }
  const issues: ErcIssue[] = [];
  for (const assignment of assignments) {
    const domains = [...new Set(assignment.labels.map((label) => powerRailRule(label).domain).filter(isGroundDomain))].sort();
    if (domains.length < 2) continue;
    const untied: string[] = [];
    for (let i = 0; i < domains.length; i++) {
      for (let j = i + 1; j < domains.length; j++) {
        if (!tiedPairs.has(`${domains[i]}|${domains[j]}`)) untied.push(`${domains[i]}/${domains[j]}`);
      }
    }
    if (untied.length) {
      issues.push({
        rule: 'GROUND_DOMAIN_SHORT',
        severity: 'error',
        message: `Net ${assignment.netId} shorts ground domains ${domains.join(' and ')} without a net tie (missing ${untied.join(', ')}).`,
        location: { net: String(assignment.netId) }
      });
    }
  }
  return issues;
}

export interface JunctionDot {
  x: number;
  y: number;
  count: number;
}

/**
 * A junction dot is required if and only if 3+ wire/pin endpoints coincide.
 * Two wires meeting end-to-end (or one wire ending on a pin) are not junctions;
 * crossing wires with no shared endpoint never produce a dot.
 */
export function computeJunctionDots(
  wireEndpoints: ReadonlyArray<{ x: number; y: number }>,
  pinEndpoints: ReadonlyArray<{ x: number; y: number }> = [],
  decimals = 3
): JunctionDot[] {
  const counts = new Map<string, JunctionDot>();
  const add = (point: { x: number; y: number }) => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
    const x = Number(point.x.toFixed(decimals));
    const y = Number(point.y.toFixed(decimals));
    const key = `${x},${y}`;
    const current = counts.get(key) ?? { x, y, count: 0 };
    current.count++;
    counts.set(key, current);
  };
  for (const point of wireEndpoints) add(point);
  for (const point of pinEndpoints) add(point);
  return [...counts.values()].filter((dot) => dot.count >= 3).sort((a, b) => a.y - b.y || a.x - b.x);
}

export interface Point2 { x: number; y: number }

/** Remove zero-length segments and redundant collinear vertices from a wire polyline. */
export function cleanWirePolyline(
  points: readonly Point2[],
  tolerance = 1e-6
): { points: Point2[]; removedZeroLength: number; removedCollinear: number } {
  const tol = Math.abs(tolerance) || 1e-6;
  const deduped: Point2[] = [];
  let removedZeroLength = 0;
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const last = deduped[deduped.length - 1];
    if (last && Math.abs(last.x - point.x) <= tol && Math.abs(last.y - point.y) <= tol) {
      removedZeroLength++;
      continue;
    }
    deduped.push({ x: point.x, y: point.y });
  }
  const out: Point2[] = [];
  let removedCollinear = 0;
  for (const point of deduped) {
    while (out.length >= 2) {
      const a = out[out.length - 2];
      const b = out[out.length - 1];
      if (a === undefined || b === undefined) break;
      const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
      if (Math.abs(cross) > tol) break;
      const dot = (b.x - a.x) * (point.x - b.x) + (b.y - a.y) * (point.y - b.y);
      if (dot < -tol) break; // direction reverses: keep the corner
      out.pop();
      removedCollinear++;
    }
    out.push(point);
  }
  if (out.length < 2) return { points: [], removedZeroLength: removedZeroLength + out.length, removedCollinear };
  return { points: out, removedZeroLength, removedCollinear };
}

export interface WireSegment {
  wire: number;
  a: Point2;
  b: Point2;
}

function segmentOverlapLength(s1: WireSegment, s2: WireSegment, tol: number): number {
  const dx = s1.b.x - s1.a.x;
  const dy = s1.b.y - s1.a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 <= tol * tol) return 0;
  const cross1 = dx * (s2.a.y - s1.a.y) - dy * (s2.a.x - s1.a.x);
  const cross2 = dx * (s2.b.y - s1.a.y) - dy * (s2.b.x - s1.a.x);
  if (Math.abs(cross1) > tol || Math.abs(cross2) > tol) return 0;
  const t1 = ((s2.a.x - s1.a.x) * dx + (s2.a.y - s1.a.y) * dy) / len2;
  const t2 = ((s2.b.x - s1.a.x) * dx + (s2.b.y - s1.a.y) * dy) / len2;
  const lo = Math.max(0, Math.min(t1, t2));
  const hi = Math.min(1, Math.max(t1, t2));
  return hi - lo > tol ? (hi - lo) * Math.sqrt(len2) : 0;
}

/** Find duplicate or partially overlapping collinear wire segments. */
export function findOverlappingWireSegments(
  segments: readonly WireSegment[],
  tolerance = 1e-6
): Array<{ a: number; b: number; kind: 'duplicate' | 'overlap' }> {
  const tol = Math.abs(tolerance) || 1e-6;
  const out: Array<{ a: number; b: number; kind: 'duplicate' | 'overlap' }> = [];
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s1 = segments[i];
      const s2 = segments[j];
      if (s1 === undefined || s2 === undefined) continue;
      if (segmentOverlapLength(s1, s2, tol) <= tol) continue;
      const same =
        (Math.abs(s1.a.x - s2.a.x) <= tol && Math.abs(s1.a.y - s2.a.y) <= tol &&
          Math.abs(s1.b.x - s2.b.x) <= tol && Math.abs(s1.b.y - s2.b.y) <= tol) ||
        (Math.abs(s1.a.x - s2.b.x) <= tol && Math.abs(s1.a.y - s2.b.y) <= tol &&
          Math.abs(s1.b.x - s2.a.x) <= tol && Math.abs(s1.b.y - s2.a.y) <= tol);
      out.push({ a: s1.wire, b: s2.wire, kind: same ? 'duplicate' : 'overlap' });
    }
  }
  return out;
}

/** True when a coordinate lies on the schematic grid within tolerance. */
export function isOnSchematicGrid(value: number, gridMil = 100, tolerance = 1e-6): boolean {
  if (!Number.isFinite(value) || !Number.isFinite(gridMil) || gridMil <= 0) return false;
  const q = value / gridMil;
  return Math.abs(q - Math.round(q)) <= tolerance;
}

export interface OffGridPin {
  ref: string;
  pin: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** ERC: list pins whose coordinates are off the schematic grid. */
export function findOffGridPins(
  pins: ReadonlyArray<{ ref: string; pin: string; x: number; y: number }>,
  gridMil = 100,
  tolerance = 1e-6
): OffGridPin[] {
  if (!Number.isFinite(gridMil) || gridMil <= 0) return [];
  const out: OffGridPin[] = [];
  for (const pin of pins) {
    if (!Number.isFinite(pin.x) || !Number.isFinite(pin.y)) continue;
    const dx = pin.x - Math.round(pin.x / gridMil) * gridMil;
    const dy = pin.y - Math.round(pin.y / gridMil) * gridMil;
    if (Math.abs(dx) > tolerance || Math.abs(dy) > tolerance) out.push({ ...pin, dx, dy });
  }
  return out;
}

/** ERC issues for off-grid pins (strict grid discipline). */
export function checkOffGridPins(
  pins: ReadonlyArray<{ ref: string; pin: string; x: number; y: number }>,
  gridMil = 100,
  tolerance = 1e-6
): ErcIssue[] {
  return findOffGridPins(pins, gridMil, tolerance).map((pin) => ({
    rule: 'OFF_GRID_PIN',
    severity: 'warning',
    message: `Pin ${pin.ref}.${pin.pin} is off-grid at (${pin.x}, ${pin.y}) (Δ ${pin.dx}, ${pin.dy} mil).`,
    location: { instanceId: pin.ref, pin: pin.pin }
  }));
}

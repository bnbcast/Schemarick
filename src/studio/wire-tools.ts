/* Breadboard geometry, curved jumper wire, alignment & sizing helpers (strict TypeScript, zero deps). */

import { assertNever } from './invariants.ts';

interface WirePoint {
  x: number;
  y: number;
}

/** Generate a cubic Bezier SVG path for a bendable jumper wire with optional control points. */
export function curvedWireBezierPath(
  a: WirePoint,
  b: WirePoint,
  cp1?: WirePoint,
  cp2?: WirePoint
): string {
  const dx = b.x - a.x;
  const c1 = cp1 ?? { x: a.x + dx * 0.35, y: a.y };
  const c2 = cp2 ?? { x: b.x - dx * 0.35, y: b.y };
  return `M ${a.x} ${a.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${b.x} ${b.y}`;
}

function escAttr(v: string | number): string {
  return String(v).replace(/[&<>"']/g, (c) => (
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'
  ));
}

/** Snap a point to the standard 0.1" (2.54 mm) breadboard pitch grid. */
export function snapToBreadboardGrid(p: WirePoint, pitchPx = 10): WirePoint {
  const pitch = Number.isFinite(pitchPx) && pitchPx > 0 ? pitchPx : 10;
  const x = Number.isFinite(p.x) ? p.x : 0;
  const y = Number.isFinite(p.y) ? p.y : 0;
  return {
    x: Math.round(x / pitch) * pitch,
    y: Math.round(y / pitch) * pitch
  };
}

/** Generate a quadratic Bezier SVG path simulating natural gravity sag on a jumper wire. */
export function curvedWireSagPath(a: WirePoint, b: WirePoint, sag = 0.25): string {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + dist * Math.max(0, Math.min(1, sag));
  return `M ${a.x} ${a.y} Q ${mx} ${my}, ${b.x} ${b.y}`;
}

/** Render a striped two-color jumper wire as a layered SVG `<g>` snippet. */
export function stripedWireSvg(
  pathD: string,
  baseColor: string,
  stripeColor: string,
  strokeWidth = 3,
  dashArray = '6 6'
): string {
  const safeD = escAttr(pathD);
  const safeBase = escAttr(baseColor);
  const safeStripe = escAttr(stripeColor);
  const safeWidth = Number.isFinite(strokeWidth) ? Math.max(0.5, Math.min(20, strokeWidth)) : 3;
  const safeDash = escAttr(dashArray);
  return (
    `<g class="striped-wire">` +
    `<path d="${safeD}" fill="none" stroke="${safeBase}" stroke-width="${safeWidth}" stroke-linecap="round"/>` +
    `<path d="${safeD}" fill="none" stroke="${safeStripe}" stroke-width="${safeWidth}" stroke-dasharray="${safeDash}" stroke-linecap="round"/>` +
    `</g>`
  );
}

type WireNetClass = 'signal' | 'power' | 'ground' | 'bus' | 'hv';

/** Standard breadboard wire stroke width (px) per net class. */
export const WIRE_THICKNESS_BY_CLASS: Readonly<Record<WireNetClass, number>> = Object.freeze({
  signal: 2.2,
  bus: 2.0,
  power: 3.4,
  ground: 3.4,
  hv: 4.0
});

export function wireThicknessForClass(cls: WireNetClass): number {
  return WIRE_THICKNESS_BY_CLASS[cls] ?? WIRE_THICKNESS_BY_CLASS.signal;
}

interface BreadboardGridSpec {
  rows: number;
  colsPerSide: number;
  pitchMm: number;
  trenchWidthMm: number;
  totalWidthMm: number;
  totalHeightMm: number;
  holes: Array<{ row: number; col: number; side: 'left' | 'right'; xMm: number; yMm: number }>;
}

/** Generate a custom breadboard hole coordinate grid with configurable rows and columns per side. */
export function generateBreadboardLayout(
  rows = 30,
  colsPerSide = 5,
  pitchMm = 2.54,
  trenchWidthMm = 7.62
): BreadboardGridSpec {
  const r = Number.isFinite(rows) ? Math.min(200, Math.max(1, Math.floor(rows))) : 30;
  const c = Number.isFinite(colsPerSide) ? Math.min(50, Math.max(1, Math.floor(colsPerSide))) : 5;
  const holes: BreadboardGridSpec['holes'] = [];
  for (let row = 0; row < r; row++) {
    const yMm = Math.round(row * pitchMm * 100) / 100;
    for (let col = 0; col < c; col++) {
      holes.push({ row, col, side: 'left', xMm: Math.round(col * pitchMm * 100) / 100, yMm });
      holes.push({
        row,
        col,
        side: 'right',
        xMm: Math.round(((c - 1) * pitchMm + trenchWidthMm + col * pitchMm) * 100) / 100,
        yMm
      });
    }
  }
  const totalWidthMm = Math.round(((c - 1) * 2 * pitchMm + trenchWidthMm) * 100) / 100;
  const totalHeightMm = Math.round((r - 1) * pitchMm * 100) / 100;
  return { rows: r, colsPerSide: c, pitchMm, trenchWidthMm, totalWidthMm, totalHeightMm, holes };
}

/** Detect whether a DIP/module component cleanly straddles the breadboard center trench. */
export function detectTrenchStraddle(
  pinSides: Array<'left' | 'right'>,
  trenchX: number,
  pinXs: number[]
): { straddles: boolean; leftCount: number; rightCount: number } {
  const leftCount = pinSides.length > 0
    ? pinSides.filter((s) => s === 'left').length
    : pinXs.filter((x) => x < trenchX).length;
  const rightCount = pinSides.length > 0
    ? pinSides.filter((s) => s === 'right').length
    : pinXs.filter((x) => x > trenchX).length;
  return { straddles: leftCount > 0 && rightCount > 0, leftCount, rightCount };
}

/** Compute Euclidean ruler distance in pixels, millimeters, and mils. */
export function measureDistanceMmAndMils(
  a: WirePoint,
  b: WirePoint,
  pxPerMm = 3.937
): { px: number; mm: number; mils: number } {
  const px = Math.hypot(b.x - a.x, b.y - a.y);
  const mm = px / Math.max(0.001, pxPerMm);
  const mils = mm / 0.0254;
  return {
    px: Math.round(px * 100) / 100,
    mm: Math.round(mm * 100) / 100,
    mils: Math.round(mils * 10) / 10
  };
}

type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Align a set of 2D coordinates along an edge or center axis. */
export function alignPoints(points: WirePoint[], mode: AlignMode): WirePoint[] {
  if (points.length <= 1) return points.map((p) => ({ ...p }));
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  return points.map((p) => {
    switch (mode) {
      case 'left': return { x: minX, y: p.y };
      case 'center': return { x: midX, y: p.y };
      case 'right': return { x: maxX, y: p.y };
      case 'top': return { x: p.x, y: minY };
      case 'middle': return { x: p.x, y: midY };
      case 'bottom': return { x: p.x, y: maxY };
      default: return assertNever(mode);
    }
  });
}

/** Evenly distribute points horizontally or vertically between the outer two positions. */
export function distributePoints(points: WirePoint[], axis: 'x' | 'y'): WirePoint[] {
  if (points.length <= 2) return points.map((p) => ({ ...p }));
  const sorted = points.map((p, i) => ({ p: { ...p }, i })).sort((a, b) => a.p[axis] - b.p[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return points.map((p) => ({ ...p }));
  const start = first.p[axis];
  const end = last.p[axis];
  const step = (end - start) / (sorted.length - 1);
  const out = points.map((p) => ({ ...p }));
  sorted.forEach((item, idx) => {
    const target = out[item.i];
    if (!target) return;
    target[axis] = Math.round((start + idx * step) * 100) / 100;
  });
  return out;
}

/** Visual body scale factors and approximate dimensions (mm) for through-hole resistors from 1/8W to 5W. */
export const RESISTOR_WATTAGE_SCALE: Record<
  '0.125W' | '0.25W' | '0.5W' | '1W' | '2W' | '5W',
  { scale: number; bodyLengthMm: number; bodyDiamMm: number }
> = {
  '0.125W': { scale: 0.72, bodyLengthMm: 3.2, bodyDiamMm: 1.8 },
  '0.25W': { scale: 1.00, bodyLengthMm: 6.3, bodyDiamMm: 2.3 },
  '0.5W': { scale: 1.25, bodyLengthMm: 9.0, bodyDiamMm: 3.2 },
  '1W': { scale: 1.55, bodyLengthMm: 11.5, bodyDiamMm: 4.5 },
  '2W': { scale: 1.85, bodyLengthMm: 15.0, bodyDiamMm: 5.5 },
  '5W': { scale: 2.40, bodyLengthMm: 22.0, bodyDiamMm: 9.0 }
};

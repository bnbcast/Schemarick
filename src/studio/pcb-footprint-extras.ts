/* Snap-to-pin, rubber-band wire, bridge hop arc, floating ERC, connector cutouts & Uno R3 shield header (strict TS, zero deps). */

export interface NamedPinPt {
  id: string;
  x: number;
  y: number;
}

/** Find the nearest pin within magnetic snap radius `radiusPx`. */
export function findNearestSnapPin(cursor: { x: number; y: number }, pins: NamedPinPt[], radiusPx = 16): NamedPinPt | null {
  let best: NamedPinPt | null = null;
  let bestDist = radiusPx;
  for (const p of pins) {
    const d = Math.hypot(cursor.x - p.x, cursor.y - p.y);
    if (d <= bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** Shift connected endpoint of a rubber-band wire polyline when a part moves. */
export function stretchRubberBandWire(
  points: Array<{ x: number; y: number }>,
  end: 'start' | 'end',
  newPos: { x: number; y: number }
): Array<{ x: number; y: number }> {
  if (points.length === 0) return [newPos];
  const next = points.map((p) => ({ ...p }));
  if (end === 'start') next[0] = { ...newPos };
  else next[next.length - 1] = { ...newPos };
  return next;
}

/** Build a clean orthogonal (90°) or chamfered 45° wire polyline between two points. */
export function routeOrthogonalOr45(
  a: { x: number; y: number },
  b: { x: number; y: number },
  mode: 'ortho' | '45' = 'ortho'
): Array<{ x: number; y: number }> {
  if (mode === 'ortho') return [a, { x: b.x, y: a.y }, b];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.min(Math.abs(dx), Math.abs(dy));
  return [a, { x: a.x + Math.sign(dx) * d, y: a.y + Math.sign(dy) * d }, b];
}

/** Generate a horizontal SVG semicircular bridge/hop arc path centered at `(cx, cy)`. */
export function wireBridgeHopArcPath(cx: number, cy: number, radius = 5): string {
  return `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
}

/** ERC: Detect digital input pins lacking an explicit pull-up or pull-down connection. */
export function checkFloatingDigitalInputs(
  pins: Array<{ id: string; mode: 'input' | 'input_pullup' | 'input_pulldown' | 'output'; driven: boolean }>
): string[] {
  return pins
    .filter((p) => p.mode === 'input' && !p.driven)
    .map((p) => `Floating digital input "${p.id}" has no driver or pull-up/pull-down resistor.`);
}

export interface CutoutSpec {
  name: string;
  widthMm: number;
  heightMm: number;
  depthMm: number;
}

/** Mechanical board-edge cutout dimensions (mm) for standard connectors. */
export const CONNECTOR_CUTOUT_SPECS: Readonly<Record<'usb-c' | 'micro-usb' | 'usb-b' | 'rj45' | 'hdmi' | 'barrel-jack', CutoutSpec>> = {
  'usb-c': { name: 'USB-C', widthMm: 8.94, heightMm: 3.26, depthMm: 7.35 },
  'micro-usb': { name: 'Micro-USB', widthMm: 7.80, heightMm: 2.65, depthMm: 5.50 },
  'usb-b': { name: 'USB-B', widthMm: 12.0, heightMm: 11.0, depthMm: 16.4 },
  rj45: { name: 'RJ45', widthMm: 16.0, heightMm: 13.5, depthMm: 21.3 },
  hdmi: { name: 'HDMI', widthMm: 15.0, heightMm: 5.5, depthMm: 11.5 },
  'barrel-jack': { name: 'DC Barrel Jack 2.1mm', widthMm: 9.0, heightMm: 11.0, depthMm: 14.4 }
};

/** Exact Arduino Uno R3 shield header pin X coordinates (mm) preserving the non-standard 0.16" gap between D7 and D8. */
export const UNO_R3_SHIELD_HEADERS = {
  pitchMm: 2.54,
  nonStandardGapMm: 4.064,
  digitalLowPinsX: [0, 2.54, 5.08, 7.62, 10.16, 12.70, 15.24, 17.78],
  digitalHighPinsX: [21.844, 24.384, 26.924, 29.464, 32.004, 34.544, 37.084, 39.624, 42.164, 44.704]
} as const;

/** Flip a component placement between top (`F`) and bottom (`B`) layers around `boardWidthMm`. */
export function flipFootprintToBottom<T extends { xMm: number; side?: 'top' | 'bottom' }>(
  part: T,
  boardWidthMm: number
): T & { side: 'top' | 'bottom' } {
  const nextSide = part.side === 'bottom' ? 'top' : 'bottom';
  return { ...part, xMm: Math.round((boardWidthMm - part.xMm) * 1000) / 1000, side: nextSide };
}

/** Return visual clearance ring radius (mm) around a pad given copper clearance rule. */
export function computePadClearanceRing(padDiameterMm: number, clearanceMm = 0.2): number {
  return Math.round((padDiameterMm / 2 + clearanceMm) * 1000) / 1000;
}

/** Build a simple rectangular walk-around detour path avoiding an axis-aligned obstacle box. */
export function walkAroundObstaclePath(
  start: { x: number; y: number },
  end: { x: number; y: number },
  obs: { minX: number; minY: number; maxX: number; maxY: number },
  margin = 1.0
): Array<{ x: number; y: number }> {
  const hitY = Math.min(start.y, end.y) <= obs.maxY && Math.max(start.y, end.y) >= obs.minY;
  const hitX = Math.min(start.x, end.x) <= obs.maxX && Math.max(start.x, end.x) >= obs.minX;
  if (!hitX || !hitY) return [start, end];
  const detourY = obs.minY - margin;
  return [
    start,
    { x: start.x, y: detourY },
    { x: end.x, y: detourY },
    end
  ];
}

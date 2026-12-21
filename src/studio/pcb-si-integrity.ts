/* Signal-integrity & electrical-safety analysis for Schemarick Studio.
 *
 * Reference-plane discontinuity detection, stitching-via recommendations,
 * crosstalk estimation, trace tapering, stub-length warnings, DC IR drop,
 * IPC-2221 current-density hotspots, loop-inductance estimation, guard-ring /
 * via-fence planning, acid-trap detection, high-voltage creepage (coated vs
 * uncoated, pollution degree) and board-edge EMI warnings.
 *
 * These are engineering estimators: deterministic, NaN-guarded, and honestly
 * documented where they are heuristic rather than closed-form. Strict TS.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Shortest distance from point `(px,py)` to segment `s` (mm). */
export function pointToSegmentDistance(px: number, py: number, s: Segment): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq <= 1e-12 ? 0 : clamp(((px - s.x1) * dx + (py - s.y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
}

/** Shortest distance between two segments (0 when they intersect). */
export function segmentToSegmentDistance(a: Segment, b: Segment): number {
  if (segmentsIntersect(a, b)) return 0;
  return Math.min(
    pointToSegmentDistance(a.x1, a.y1, b),
    pointToSegmentDistance(a.x2, a.y2, b),
    pointToSegmentDistance(b.x1, b.y1, a),
    pointToSegmentDistance(b.x2, b.y2, a)
  );
}

/** True when two closed segments intersect (including collinear overlap). */
export function segmentsIntersect(a: Segment, b: Segment): boolean {
  const d1 = cross(a, b.x1, b.y1);
  const d2 = cross(a, b.x2, b.y2);
  const d3 = cross(b, a.x1, a.y1);
  const d4 = cross(b, a.x2, a.y2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const on = (s: Segment, x: number, y: number) => {
    const d = cross(s, x, y);
    return Math.abs(d) < 1e-9 && x >= Math.min(s.x1, s.x2) - 1e-9 && x <= Math.max(s.x1, s.x2) + 1e-9 && y >= Math.min(s.y1, s.y2) - 1e-9 && y <= Math.max(s.y1, s.y2) + 1e-9;
  };
  return on(a, b.x1, b.y1) || on(a, b.x2, b.y2) || on(b, a.x1, a.y1) || on(b, a.x2, a.y2);
}

function cross(s: Segment, px: number, py: number): number {
  return (s.x2 - s.x1) * (py - s.y1) - (s.y2 - s.y1) * (px - s.x1);
}

function polylineSegments(points: readonly Pt[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    out.push({ x1: prev.x, y1: prev.y, x2: cur.x, y2: cur.y });
  }
  return out;
}

function polylineLength(points: readonly Pt[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    len += Math.hypot(cur.x - prev.x, cur.y - prev.y);
  }
  return len;
}

// ---------------------------------------------------------------------------
// 1. Acid-trap / acute-angle detection
// ---------------------------------------------------------------------------

export interface AcidTrap {
  index: number;
  at: Pt;
  interiorAngleDeg: number;
  severity: 'warn' | 'high' | 'critical';
  message: string;
}

/**
 * Flag polyline vertices whose interior angle is below 90° (acute copper
 * corners that trap etchant). `minAngleDeg` defaults to 90.
 */
export function findAcidTraps(points: readonly Pt[], minAngleDeg = 90): AcidTrap[] {
  const traps: AcidTrap[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    if (prev === undefined || cur === undefined || next === undefined) continue;
    const ax = prev.x - cur.x;
    const ay = prev.y - cur.y;
    const bx = next.x - cur.x;
    const by = next.y - cur.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-9 || lb < 1e-9) continue;
    const cos = clamp((ax * bx + ay * by) / (la * lb), -1, 1);
    const angle = (Math.acos(cos) * 180) / Math.PI;
    if (angle < minAngleDeg - 1e-6) {
      const severity: AcidTrap['severity'] = angle < 30 ? 'critical' : angle < 60 ? 'high' : 'warn';
      traps.push({
        index: i,
        at: { x: cur.x, y: cur.y },
        interiorAngleDeg: round(angle, 2),
        severity,
        message: `Acute ${round(angle, 1)}° copper corner can trap etchant; add a miter or teardrop.`
      });
    }
  }
  return traps;
}

// ---------------------------------------------------------------------------
// 2. Reference-plane discontinuity detection
// ---------------------------------------------------------------------------

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SignalTrace {
  id: string;
  netId: string;
  layer: string;
  points: Pt[];
}

export interface ReferencePlane {
  layer: string;
  netId: string;
  rects: Rect[];
}

export interface LayerVia {
  x: number;
  y: number;
  netId: string;
  fromLayer: string;
  toLayer: string;
}

export interface PlaneDiscontinuityWarning {
  traceId: string;
  netId: string;
  kind: 'split-crossing' | 'reference-change' | 'return-path-loop';
  at: Pt;
  lengthMm: number;
  fromPlaneNet?: string;
  toPlaneNet?: string;
  message: string;
}

function pointInRects(x: number, y: number, rects: readonly Rect[]): boolean {
  return rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
}

/**
 * Detect signal traces that cross a reference-plane split (void in the
 * reference copper) or change reference plane at a layer transition without a
 * stitching via, producing a return-path loop warning.
 * @param layerPlane Which plane layer references each signal layer.
 */
export function detectReferencePlaneDiscontinuities(
  traces: readonly SignalTrace[],
  planes: readonly ReferencePlane[],
  vias: readonly LayerVia[],
  layerPlane: Readonly<Record<string, string>>,
  opts?: { sampleStepMm?: number }
): PlaneDiscontinuityWarning[] {
  const step = Math.max(0.1, finiteOr(opts?.sampleStepMm ?? 0.5, 0.5));
  const warnings: PlaneDiscontinuityWarning[] = [];
  const planeByLayer = new Map(planes.map((p) => [p.layer, p]));

  for (const trace of traces) {
    const planeLayer = layerPlane[trace.layer];
    const plane = planeLayer ? planeByLayer.get(planeLayer) : undefined;
    if (!plane) continue;
    let outsideStart: Pt | null = null;
    let outsideLen = 0;
    const flush = () => {
      if (outsideStart && outsideLen > 0) {
        warnings.push({
          traceId: trace.id,
          netId: trace.netId,
          kind: 'split-crossing',
          at: outsideStart,
          lengthMm: round(outsideLen, 3),
          fromPlaneNet: plane.netId,
          message: `Trace ${trace.id} runs ${round(outsideLen, 2)} mm over a void in reference plane ${plane.netId}; return current must detour (loop).`
        });
      }
      outsideStart = null;
      outsideLen = 0;
    };
    for (const seg of polylineSegments(trace.points)) {
      const segLen = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
      const samples = Math.max(1, Math.ceil(segLen / step));
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const x = seg.x1 + (seg.x2 - seg.x1) * t;
        const y = seg.y1 + (seg.y2 - seg.y1) * t;
        if (pointInRects(x, y, plane.rects)) {
          flush();
        } else {
          if (!outsideStart) outsideStart = { x: round(x, 3), y: round(y, 3) };
          outsideLen += segLen / samples;
        }
      }
    }
    flush();
  }

  // Reference changes at via transitions (segment endpoints on different layers).
  for (const trace of traces) {
    for (const via of vias) {
      if (via.netId !== trace.netId) continue;
      const fromPlane = layerPlane[via.fromLayer] ?? '—';
      const toPlane = layerPlane[via.toLayer] ?? '—';
      if (fromPlane === toPlane) continue;
      const touches = trace.points.some((p) => Math.hypot(p.x - via.x, p.y - via.y) < 0.75);
      if (!touches) continue;
      const stitched = vias.some(
        (v) =>
          v.netId !== trace.netId &&
          Math.hypot(v.x - via.x, v.y - via.y) <= 2.5 &&
          layerPlane[v.fromLayer] !== undefined
      );
      if (!stitched) {
        warnings.push({
          traceId: trace.id,
          netId: trace.netId,
          kind: 'reference-change',
          at: { x: via.x, y: via.y },
          lengthMm: 0,
          fromPlaneNet: fromPlane,
          toPlaneNet: toPlane,
          message: `Layer transition changes reference from ${fromPlane} to ${toPlane} with no nearby stitching via; return path is broken.`
        });
      }
    }
  }
  return warnings;
}

// ---------------------------------------------------------------------------
// 3. Stitching-via recommendations
// ---------------------------------------------------------------------------

export interface StitchingVia {
  x: number;
  y: number;
  angleDeg: number;
  reason: string;
}

/**
 * Recommend ground stitching vias around a high-speed signal layer transition.
 * Spacing defaults to λ/20 at `frequencyGhz` (capped at 3 mm), and existing
 * ground vias inside the ring are skipped.
 */
export function recommendStitchingVias(
  transition: { x: number; y: number; fromLayer: string; toLayer: string },
  opts?: {
    frequencyGhz?: number;
    er?: number;
    existingGroundVias?: readonly Pt[];
    ringRadiusMm?: number;
    minCount?: number;
  }
): { vias: StitchingVia[]; requiredSpacingMm: number; ringRadiusMm: number } {
  const f = Math.max(0.001, finiteOr(opts?.frequencyGhz ?? 1, 1));
  const er = Math.max(1, finiteOr(opts?.er ?? 4.4, 4.4));
  const lambdaMm = (299.792458 / f) / Math.sqrt(er);
  const spacing = Math.min(3, lambdaMm / 20);
  const radius = Math.max(0.8, finiteOr(opts?.ringRadiusMm ?? 1.2, 1.2));
  const minCount = Math.max(2, Math.round(finiteOr(opts?.minCount ?? 4, 4)));
  const count = Math.max(minCount, Math.ceil((2 * Math.PI * radius) / Math.max(0.2, spacing)));
  const existing = opts?.existingGroundVias ?? [];
  const vias: StitchingVia[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 360;
    const rad = (angle * Math.PI) / 180;
    const x = transition.x + radius * Math.cos(rad);
    const y = transition.y + radius * Math.sin(rad);
    if (existing.some((p) => Math.hypot(p.x - x, p.y - y) < spacing * 0.5)) continue;
    vias.push({
      x: round(x, 3),
      y: round(y, 3),
      angleDeg: round(angle, 1),
      reason: `Return-path stitch for ${transition.fromLayer}→${transition.toLayer} transition (spacing ≤ ${round(spacing, 2)} mm ≈ λ/20 @ ${f} GHz).`
    });
  }
  return { vias, requiredSpacingMm: round(spacing, 3), ringRadiusMm: radius };
}

// ---------------------------------------------------------------------------
// 4. Crosstalk estimation
// ---------------------------------------------------------------------------

export interface CrosstalkParams {
  spacingMm: number;
  dielectricHeightMm: number;
  er: number;
  coupledLengthMm: number;
  riseTimePs: number;
  termination?: 'matched' | 'unterminated';
}

export interface CrosstalkResult {
  nextPct: number;
  fextPct: number;
  coupledLengthMm: number;
  thresholdMm: number;
  exceedsThreshold: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  saturationLengthMm: number;
}

/**
 * Heuristic near/far-end crosstalk estimate for parallel microstrip traces.
 * Coupling falls off with spacing/height and saturates once the coupled run is
 * electrically long relative to the edge. Clearly an estimator, not a solver.
 */
export function estimateCrosstalk(params: CrosstalkParams, opts?: { couplingThresholdMm?: number }): CrosstalkResult {
  const s = Math.max(0.01, finiteOr(params.spacingMm, 0.2));
  const h = Math.max(0.01, finiteOr(params.dielectricHeightMm, 0.2));
  const er = Math.max(1, finiteOr(params.er, 4.4));
  const len = Math.max(0, finiteOr(params.coupledLengthMm, 0));
  const tr = Math.max(1, finiteOr(params.riseTimePs, 500));
  const threshold = Math.max(0, finiteOr(opts?.couplingThresholdMm ?? 10, 10));
  const psPerMm = Math.sqrt((er + 1) / 2) / 0.299792458;
  const saturation = Math.max(1, (tr * psPerMm) / 2);
  const coupling = 0.35 * Math.exp(-1.4 * (s / h));
  const next = 100 * 0.5 * coupling * (1 - Math.exp(-len / saturation));
  const fextRaw = 100 * 0.25 * coupling * (len / saturation);
  const fext = params.termination === 'matched' ? Math.min(fextRaw, 25) : Math.min(fextRaw * 1.3, 30);
  const riskLevel: CrosstalkResult['riskLevel'] = next >= 5 || fext >= 8 ? 'high' : next >= 2 || fext >= 3 ? 'medium' : 'low';
  return {
    nextPct: round(next, 2),
    fextPct: round(fext, 2),
    coupledLengthMm: round(len, 2),
    thresholdMm: threshold,
    exceedsThreshold: len > threshold,
    riskLevel,
    saturationLengthMm: round(saturation, 2)
  };
}

// ---------------------------------------------------------------------------
// 5. Trace-width tapering (BGA / QFN neck-down)
// ---------------------------------------------------------------------------

export interface TaperPlan {
  ok: boolean;
  segments: Array<{ widthMm: number; lengthMm: number }>;
  recommendedLengthMm: number;
  warnings: string[];
}

/**
 * Plan a width taper entering a fine-pitch escape. The taper length should be
 * at least 3× the width step to avoid an impedance discontinuity; the narrow
 * section is checked against IPC-2221 current capacity.
 */
export function planTraceTaper(params: {
  fromWidthMm: number;
  toWidthMm: number;
  availableLengthMm: number;
  currentA?: number;
  copperOz?: number;
  layer?: 'outer' | 'inner';
  maxTempRiseC?: number;
}): TaperPlan {
  const w1 = Math.max(0.02, finiteOr(params.fromWidthMm, 0.25));
  const w2 = Math.max(0.02, finiteOr(params.toWidthMm, 0.1));
  const avail = Math.max(0, finiteOr(params.availableLengthMm, 5));
  const warnings: string[] = [];
  const recommended = Math.max(0.5, 3 * Math.abs(w1 - w2));
  if (avail < recommended) {
    warnings.push(`Available taper length ${round(avail, 2)} mm < recommended ${round(recommended, 2)} mm (3× width step): impedance discontinuity.`);
  }
  if (w2 < 0.1) warnings.push(`Neck width ${w2} mm is below the 0.1 mm typical manufacturing minimum.`);
  if (params.currentA !== undefined && params.currentA > 0) {
    const copperMm = 0.0348 * Math.max(0.25, finiteOr(params.copperOz ?? 1, 1));
    const widthMil = w2 * 39.3700787;
    const areaMil2 = widthMil * (copperMm * 39.3700787);
    const k = (params.layer ?? 'outer') === 'outer' ? 0.048 : 0.024;
    const allowed = k * Math.pow(Math.max(1, params.maxTempRiseC ?? 10), 0.44) * Math.pow(areaMil2, 0.725);
    if (params.currentA > allowed) {
      warnings.push(`Narrow width ${w2} mm carries ${round(allowed, 2)} A max at ΔT=${params.maxTempRiseC ?? 10} °C but net current is ${params.currentA} A.`);
    }
  }
  const usable = Math.max(0, avail);
  const mid = (w1 + w2) / 2;
  const segments =
    usable <= 0
      ? [{ widthMm: w2, lengthMm: 0 }]
      : [
          { widthMm: w1, lengthMm: round(usable * 0.2, 3) },
          { widthMm: mid, lengthMm: round(usable * 0.5, 3) },
          { widthMm: w2, lengthMm: round(usable * 0.3, 3) }
        ];
  return { ok: warnings.length === 0, segments, recommendedLengthMm: round(recommended, 3), warnings };
}

// ---------------------------------------------------------------------------
// 6. Stub-length warnings
// ---------------------------------------------------------------------------

export interface StubInput {
  netId: string;
  stubLengthMm: number;
  psPerMm: number;
  frequencyMhz?: number;
  riseTimePs?: number;
  kind?: 'clock' | 'diff' | 'data';
}

export interface StubWarning {
  netId: string;
  stubLengthMm: number;
  maxMm: number;
  lambdaFraction: number;
  severity: 'ok' | 'warn' | 'error';
  message: string;
}

/**
 * Enforce maximum stub lengths for high-speed nets: min(λ/20, rise-time/6
 * electrical length) with clock/differential nets held to λ/40.
 */
export function checkStubLengths(stubs: readonly StubInput[]): StubWarning[] {
  return stubs.map((stub) => {
    const len = Math.max(0, finiteOr(stub.stubLengthMm, 0));
    const psPerMm = Math.max(0.1, finiteOr(stub.psPerMm, 6));
    const kind = stub.kind ?? 'data';
    const fMhz = stub.frequencyMhz && stub.frequencyMhz > 0 ? stub.frequencyMhz : undefined;
    const tr = stub.riseTimePs && stub.riseTimePs > 0 ? stub.riseTimePs : undefined;
    const lambdaMm = fMhz ? ((299.792458 / (fMhz / 1000)) * 1) / Math.sqrt(4.4) : Number.POSITIVE_INFINITY;
    const lambdaDivisor = kind === 'clock' || kind === 'diff' ? 40 : 20;
    const byRise = tr ? (tr * psPerMm) / 6 : Number.POSITIVE_INFINITY;
    const maxMm = Math.min(lambdaMm / lambdaDivisor, byRise);
    const lambdaFraction = Number.isFinite(maxMm) && maxMm > 0 ? round(len / maxMm, 3) : 0;
    const severity: StubWarning['severity'] = !Number.isFinite(maxMm) ? 'ok' : len > maxMm * 1.5 ? 'error' : len > maxMm ? 'warn' : 'ok';
    return {
      netId: stub.netId,
      stubLengthMm: round(len, 3),
      maxMm: Number.isFinite(maxMm) ? round(maxMm, 3) : 0,
      lambdaFraction,
      severity,
      message:
        severity === 'ok'
          ? `Stub ${round(len, 2)} mm within ${Number.isFinite(maxMm) ? round(maxMm, 2) : '∞'} mm budget.`
          : `Stub ${round(len, 2)} mm exceeds ${round(maxMm, 2)} mm (${kind} net): remove or back-drill the stub.`
    };
  });
}

// ---------------------------------------------------------------------------
// 7. DC IR drop
// ---------------------------------------------------------------------------

/** Copper resistivity at 20 °C in Ω·m. */
export const COPPER_RESISTIVITY_OHM_M = 1.72e-8;
/** Copper temperature coefficient in 1/°C. */
export const COPPER_TEMP_COEFF = 0.00393;

export interface IrDropResult {
  resistanceOhm: number;
  dropMv: number;
  powerMw: number;
  currentDensityAmm2: number;
}

/** DC resistance and IR drop of a rectangular copper trace at temperature. */
export function dcIrDrop(
  trace: { lengthMm: number; widthMm: number; copperOz: number; currentA: number },
  opts?: { temperatureC?: number }
): IrDropResult {
  const len = Math.max(0, finiteOr(trace.lengthMm, 0));
  const w = Math.max(1e-3, finiteOr(trace.widthMm, 0.25));
  const t = Math.max(1e-3, 0.0348 * Math.max(0.01, finiteOr(trace.copperOz, 1)));
  const i = Math.max(0, finiteOr(trace.currentA, 0));
  const temp = finiteOr(opts?.temperatureC ?? 20, 20);
  const rho = COPPER_RESISTIVITY_OHM_M * (1 + COPPER_TEMP_COEFF * (temp - 20));
  const resistance = (rho * len * 1e-3) / (w * 1e-3 * t * 1e-3);
  const dropV = i * resistance;
  return {
    resistanceOhm: round(resistance, 6),
    dropMv: round(dropV * 1000, 3),
    powerMw: round(dropV * i * 1000, 3),
    currentDensityAmm2: round(i / (w * t), 3)
  };
}

/** IR drop across a copper plane region (sheet resistance × length/width). */
export function planeIrDrop(params: {
  sheetResistanceOhmPerSquare: number;
  currentA: number;
  distanceMm: number;
  widthMm: number;
}): { resistanceOhm: number; dropMv: number; squares: number } {
  const rs = Math.max(1e-6, finiteOr(params.sheetResistanceOhmPerSquare, 5e-4));
  const d = Math.max(0, finiteOr(params.distanceMm, 0));
  const w = Math.max(1e-3, finiteOr(params.widthMm, 1));
  const squares = d / w;
  const resistance = rs * squares;
  return {
    resistanceOhm: round(resistance, 6),
    dropMv: round(resistance * Math.max(0, finiteOr(params.currentA, 0)) * 1000, 3),
    squares: round(squares, 3)
  };
}

// ---------------------------------------------------------------------------
// 8. IPC-2221 current-density hotspots
// ---------------------------------------------------------------------------

export interface CurrentSegment {
  id: string;
  widthMm: number;
  currentA: number;
  copperOz?: number;
  layer?: 'outer' | 'inner';
}

export interface CurrentDensityResult {
  id: string;
  tempRiseC: number;
  allowedCurrentA: number;
  utilizationPct: number;
  status: 'ok' | 'warn' | 'hotspot';
  message: string;
}

/**
 * IPC-2221 conductor temperature rise: `I = k·ΔT^0.44·A^0.725` (A in mil²,
 * k = 0.048 external / 0.024 internal). Flags segments above the ΔT limit.
 */
export function currentDensityHotspots(
  segments: readonly CurrentSegment[],
  opts?: { maxTempRiseC?: number; ambientC?: number }
): { results: CurrentDensityResult[]; hotspots: string[] } {
  const maxDT = Math.max(1, finiteOr(opts?.maxTempRiseC ?? 10, 10));
  const results = segments.map((seg) => {
    const w = Math.max(1e-3, finiteOr(seg.widthMm, 0.25));
    const t = 0.0348 * Math.max(0.01, finiteOr(seg.copperOz ?? 1, 1));
    const areaMil2 = w * 39.3700787 * t * 39.3700787;
    const k = (seg.layer ?? 'outer') === 'outer' ? 0.048 : 0.024;
    const allowed = k * Math.pow(maxDT, 0.44) * Math.pow(Math.max(1, areaMil2), 0.725);
    const i = Math.max(0, finiteOr(seg.currentA, 0));
    const tempRise = i <= 0 ? 0 : Math.pow(i / (k * Math.pow(Math.max(1, areaMil2), 0.725)), 1 / 0.44);
    const utilization = allowed > 0 ? (i / allowed) * 100 : 0;
    const status: CurrentDensityResult['status'] = tempRise > maxDT ? 'hotspot' : utilization >= 80 ? 'warn' : 'ok';
    return {
      id: seg.id,
      tempRiseC: round(tempRise, 2),
      allowedCurrentA: round(allowed, 3),
      utilizationPct: round(utilization, 1),
      status,
      message:
        status === 'hotspot'
          ? `Segment ${seg.id}: ΔT ${round(tempRise, 1)} °C exceeds ${maxDT} °C at ${i} A; widen or parallel the trace.`
          : `Segment ${seg.id}: ΔT ${round(tempRise, 1)} °C (${round(utilization, 0)}% of ${maxDT} °C budget).`
    };
  });
  return { results, hotspots: results.filter((r) => r.status === 'hotspot').map((r) => r.id) };
}

// ---------------------------------------------------------------------------
// 9. Loop inductance
// ---------------------------------------------------------------------------

/** Trace loop inductance (nH) from characteristic impedance and delay. */
export function traceLoopInductanceNh(params: { lengthMm: number; z0Ohm: number; psPerMm: number }): number {
  const len = Math.max(0, finiteOr(params.lengthMm, 0));
  const z0 = Math.max(1, finiteOr(params.z0Ohm, 50));
  const psPerMm = Math.max(0.1, finiteOr(params.psPerMm, 6));
  const delayNs = (len * psPerMm) / 1000;
  return round(z0 * delayNs, 4);
}

/** Via loop inductance (nH): `0.2·h·(ln(4h/d)+1)` with h, d in mm. */
export function viaLoopInductanceNh(lengthMm: number, diameterMm: number): number {
  const h = Math.max(0.01, finiteOr(lengthMm, 1.6));
  const d = Math.max(0.01, finiteOr(diameterMm, 0.3));
  return round(0.2 * h * (Math.log((4 * h) / d) + 1), 4);
}

export interface DecouplingLoopInductance {
  totalNh: number;
  viaNh: number;
  traceNh: number;
  planeSpreadNh: number;
}

/**
 * Estimate the decoupling loop inductance for a capacitor-to-IC connection:
 * two vias, the connecting trace, and plane spreading.
 */
export function decouplingLoopInductanceNh(params: {
  viaLengthMm: number;
  viaDiameterMm: number;
  traceLengthMm: number;
  traceWidthMm: number;
  planeHeightMm: number;
}): DecouplingLoopInductance {
  const via = viaLoopInductanceNh(params.viaLengthMm, params.viaDiameterMm) * 2;
  const traceLen = Math.max(0, finiteOr(params.traceLengthMm, 0));
  const traceW = Math.max(0.05, finiteOr(params.traceWidthMm, 0.2));
  const planeH = Math.max(0.02, finiteOr(params.planeHeightMm, 0.2));
  // Microstrip-like trace over the plane pair (~0.35 nH/mm at 0.2 mm height).
  const traceNh = 0.35 * traceLen * Math.sqrt(0.2 / planeH);
  const planeSpreadNh = 0.15 * Math.sqrt(planeH / 0.2);
  return {
    totalNh: round(via + traceNh + planeSpreadNh, 4),
    viaNh: round(via, 4),
    traceNh: round(traceNh, 4),
    planeSpreadNh: round(planeSpreadNh, 4)
  };
}

// ---------------------------------------------------------------------------
// 10. Guard-ring / via-fence planning
// ---------------------------------------------------------------------------

export interface GuardRingVia {
  x: number;
  y: number;
  side: 'left' | 'right';
}

export interface GuardRingPlan {
  vias: GuardRingVia[];
  pitchMm: number;
  violations: string[];
}

/**
 * Plan a via fence either side of an RF/analog trace. Vias are kept at least
 * `clearanceMm + viaPadMm/2` from the trace centerline and skipped when they
 * would collide with an existing pad.
 */
export function planGuardRing(
  path: readonly Pt[],
  specs: { frequencyGhz: number; er: number; clearanceMm: number; viaPadMm?: number; viaDrillMm?: number; maxPitchMm?: number },
  existingPads: readonly { x: number; y: number; r: number }[] = []
): GuardRingPlan {
  const f = Math.max(0.001, finiteOr(specs.frequencyGhz, 1));
  const er = Math.max(1, finiteOr(specs.er, 4.4));
  const clearance = Math.max(0.05, finiteOr(specs.clearanceMm, 0.25));
  const pad = Math.max(0.1, finiteOr(specs.viaPadMm ?? 0.5, 0.5));
  const lambda = (299.792458 / f) / Math.sqrt(er);
  const pitch = Math.min(finiteOr(specs.maxPitchMm ?? 2, 2), lambda / 20);
  const offset = clearance + pad / 2;
  const vias: GuardRingVia[] = [];
  const violations: string[] = [];

  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a === undefined || b === undefined) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9) continue;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    const count = Math.max(1, Math.ceil(len / Math.max(0.2, pitch)));
    for (let k = 0; k <= count; k++) {
      const t = k / count;
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      for (const sign of [-1, 1] as const) {
        const x = cx + nx * offset * sign;
        const y = cy + ny * offset * sign;
        const collides = existingPads.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + pad / 2 + clearance * 0.5);
        if (collides) {
          violations.push(`Guard via at (${round(x, 2)}, ${round(y, 2)}) collides with an existing pad; skipped.`);
          continue;
        }
        const dup = vias.some((v) => Math.hypot(v.x - x, v.y - y) < pitch * 0.5);
        if (dup) continue;
        vias.push({ x: round(x, 3), y: round(y, 3), side: sign < 0 ? 'left' : 'right' });
      }
    }
  }
  return { vias, pitchMm: round(pitch, 3), violations };
}

// ---------------------------------------------------------------------------
// 11. High-voltage creepage (coated / uncoated, pollution degree)
// ---------------------------------------------------------------------------

/* Base creepage (mm) for a bare, uncoated PCB at pollution degree 2, indexed by
 * the upper voltage of each band. Values follow the IPC-2221 Table 6-1 style
 * B2 column for external conductors (engineering reference, not certification). */
const CREEPAGE_BANDS_PD2: ReadonlyArray<{ maxV: number; mm: number }> = [
  { maxV: 15, mm: 0.1 },
  { maxV: 30, mm: 0.1 },
  { maxV: 50, mm: 0.6 },
  { maxV: 100, mm: 0.6 },
  { maxV: 150, mm: 0.6 },
  { maxV: 170, mm: 1.25 },
  { maxV: 250, mm: 1.25 },
  { maxV: 300, mm: 1.25 },
  { maxV: 500, mm: 2.5 }
];

const POLLUTION_MULTIPLIER: Readonly<Record<1 | 2 | 3 | 4, number>> = { 1: 0.5, 2: 1, 3: 1.6, 4: 2.56 };

export interface CreepageResult {
  requiredMm: number;
  bandMm: number;
  coated: boolean;
  pollutionDegree: 1 | 2 | 3 | 4;
  voltageV: number;
  basis: string;
}

/**
 * High-voltage creepage estimate distinguishing coated vs uncoated surfaces
 * and pollution degree. Coated (conformal mask) surfaces use half the bare
 * creepage with a 0.05 mm floor; pollution degree scales the reference table.
 * This is a design-aid estimator inspired by IPC-2221 / IEC 60664, not a
 * safety certification.
 */
export function creepageRequirementMm(
  voltageV: number,
  opts: { coated: boolean; pollutionDegree?: 1 | 2 | 3 | 4; altitudeM?: number }
): CreepageResult {
  const v = Math.max(0, finiteOr(voltageV, 0));
  const pd = (opts.pollutionDegree ?? 2) as 1 | 2 | 3 | 4;
  const coated = Boolean(opts.coated);
  const band = CREEPAGE_BANDS_PD2.find((b) => v <= b.maxV);
  const bandMm = band ? band.mm : 2.5 + (v - 500) * 0.005;
  let required = bandMm * (POLLUTION_MULTIPLIER[pd] ?? 1);
  if (coated) required *= 0.5;
  const altitude = Math.max(0, finiteOr(opts.altitudeM ?? 0, 0));
  if (altitude > 2000) required *= 1 + Math.min(1, (altitude - 2000) / 5000);
  const floor = coated ? 0.05 : 0.1;
  return {
    requiredMm: round(Math.max(floor, required), 3),
    bandMm: round(bandMm, 3),
    coated,
    pollutionDegree: pd,
    voltageV: round(v, 1),
    basis: `IPC-2221-style band ${v <= 500 ? `≤${band?.maxV ?? 500} V` : `${v} V (extrapolated)`}, PD${pd}${coated ? ', coated ×0.5' : ', uncoated'}${altitude > 2000 ? ', altitude-corrected' : ''}`
  };
}

// ---------------------------------------------------------------------------
// 12. Board-edge EMI warnings
// ---------------------------------------------------------------------------

export interface EdgeTraceInput {
  id: string;
  netId: string;
  kind: 'clock' | 'diff' | 'high-speed' | 'signal';
  points: Pt[];
  dielectricHeightMm?: number;
}

export interface EdgeEmiWarning {
  traceId: string;
  netId: string;
  minEdgeDistanceMm: number;
  recommendedMm: number;
  severity: 'ok' | 'warn' | 'error';
  message: string;
}

/**
 * Warn when high-speed traces run too close to the board edge (fringing /
 * EMI risk). Recommended clearance is 3× the dielectric height for ordinary
 * high-speed nets and 20× for clocks/differential pairs, with a 0.3 mm floor.
 */
export function boardEdgeEmiWarnings(
  traces: readonly EdgeTraceInput[],
  board: { width: number; height: number }
): EdgeEmiWarning[] {
  return traces.map((trace) => {
    let minDist = Number.POSITIVE_INFINITY;
    for (const seg of polylineSegments(trace.points)) {
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const x = seg.x1 + (seg.x2 - seg.x1) * t;
        const y = seg.y1 + (seg.y2 - seg.y1) * t;
        const d = Math.min(x, board.width - x, y, board.height - y);
        if (d < minDist) minDist = d;
      }
    }
    if (!Number.isFinite(minDist)) minDist = Math.min(board.width, board.height) / 2;
    const h = Math.max(0.05, finiteOr(trace.dielectricHeightMm ?? 0.2, 0.2));
    const factor = trace.kind === 'clock' || trace.kind === 'diff' ? 20 : 3;
    const recommended = Math.max(0.3, factor * h);
    const severity: EdgeEmiWarning['severity'] = minDist < 0.3 ? 'error' : minDist < recommended ? 'warn' : 'ok';
    return {
      traceId: trace.id,
      netId: trace.netId,
      minEdgeDistanceMm: round(minDist, 3),
      recommendedMm: round(recommended, 3),
      severity,
      message:
        severity === 'ok'
          ? `${trace.kind} trace ${trace.id} is ${round(minDist, 2)} mm from the edge (≥ ${round(recommended, 2)} mm).`
          : `${trace.kind} trace ${trace.id} is only ${round(minDist, 2)} mm from the board edge; EMI fringing risk (keep ≥ ${round(recommended, 2)} mm).`
    };
  });
}

/** Total electrical length of a polyline in millimetres. */
export function pathLengthMm(points: readonly Pt[]): number {
  return round(polylineLength(points), 4);
}

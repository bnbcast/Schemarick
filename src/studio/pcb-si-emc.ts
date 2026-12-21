// SPDX-License-Identifier: MIT
/* Loop inductance, guard-ring/via-fence planning, high-voltage creepage,
 * and board-edge EMI warnings extracted from pcb-si-integrity.ts (0091).
 */

export interface SiPt {
  x: number;
  y: number;
}

export interface SiSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

export function polylineSegments(points: readonly SiPt[]): SiSegment[] {
  const out: SiSegment[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (prev === undefined || cur === undefined) continue;
    out.push({ x1: prev.x, y1: prev.y, x2: cur.x, y2: cur.y });
  }
  return out;
}

export function polylineLength(points: readonly SiPt[]): number {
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
// Loop inductance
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
  void traceW;
  return {
    totalNh: round(via + traceNh + planeSpreadNh, 4),
    viaNh: round(via, 4),
    traceNh: round(traceNh, 4),
    planeSpreadNh: round(planeSpreadNh, 4)
  };
}

// ---------------------------------------------------------------------------
// Guard-ring / via-fence planning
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
  path: readonly SiPt[],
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
// High-voltage creepage (coated / uncoated, pollution degree)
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
// Board-edge EMI warnings
// ---------------------------------------------------------------------------

export interface EdgeTraceInput {
  id: string;
  netId: string;
  kind: 'clock' | 'diff' | 'high-speed' | 'signal';
  points: SiPt[];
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
export function pathLengthMm(points: readonly SiPt[]): number {
  return round(polylineLength(points), 4);
}

/* Differential-pair routing & length-matching for Schemarick Studio.
 *
 * Miter-joined paired routing with constant gap, uncoupled-length / phase-skew
 * / asymmetric-via analysis, via-barrel electrical length, byte-lane delay
 * matching with HUD deltas, and meander self-clearance validation (the TS
 * mirror of the Rust meander tuning rules).
 *
 * Strict TypeScript, zero dependencies, deterministic.
 */

export interface Pt {
  x: number;
  y: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function polylineLength(points: readonly Pt[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const cur = points[i];
    const prev = points[i - 1];
    if (cur === undefined || prev === undefined) continue;
    len += Math.hypot(cur.x - prev.x, cur.y - prev.y);
  }
  return len;
}

function pointToSegment(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq <= 1e-12 ? 0 : Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / lenSq));
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function pointToPolyline(px: number, py: number, poly: readonly Pt[]): number {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 1; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[i - 1];
    if (cur === undefined || prev === undefined) continue;
    min = Math.min(min, pointToSegment(px, py, prev, cur));
  }
  return min;
}

interface OffsetLine {
  p: Pt;
  d: Pt;
}

function intersectLines(a: OffsetLine, b: OffsetLine): Pt | null {
  const denom = a.d.x * b.d.y - a.d.y * b.d.x;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((b.p.x - a.p.x) * b.d.y - (b.p.y - a.p.y) * b.d.x) / denom;
  return { x: a.p.x + a.d.x * t, y: a.p.y + a.d.y * t };
}

function offsetPolyline(centerline: readonly Pt[], offsetMm: number, miterLimit = 4): { points: Pt[]; errors: string[] } {
  const errors: string[] = [];
  if (centerline.length < 2) return { points: centerline.map((p) => ({ ...p })), errors: ['Centerline needs at least two points.'] };
  const lines: OffsetLine[] = [];
  for (let i = 1; i < centerline.length; i++) {
    const a = centerline[i - 1];
    const b = centerline[i];
    if (a === undefined || b === undefined) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-9) continue;
    const nx = -(b.y - a.y) / len;
    const ny = (b.x - a.x) / len;
    lines.push({ p: { x: a.x + nx * offsetMm, y: a.y + ny * offsetMm }, d: { x: (b.x - a.x) / len, y: (b.y - a.y) / len } });
  }
  if (lines.length === 0) return { points: centerline.map((p) => ({ ...p })), errors: ['Degenerate centerline.'] };
  const firstLine = lines[0];
  if (firstLine === undefined) return { points: centerline.map((p) => ({ ...p })), errors: ['Degenerate centerline.'] };
  const points: Pt[] = [{ ...firstLine.p }];
  for (let i = 1; i < lines.length; i++) {
    const prevLine = lines[i - 1];
    const line = lines[i];
    if (prevLine === undefined || line === undefined) continue;
    const hit = intersectLines(prevLine, line);
    if (!hit || Math.hypot(hit.x - line.p.x, hit.y - line.p.y) > miterLimit * Math.abs(offsetMm)) {
      errors.push(`Miter at vertex ${i} exceeds the ${miterLimit}× offset limit; bevelled.`);
      points.push({ ...prevLine.p }, { ...line.p });
    } else {
      points.push({ x: round(hit.x, 4), y: round(hit.y, 4) });
    }
  }
  const a = centerline[centerline.length - 2];
  const b = centerline[centerline.length - 1];
  if (a === undefined || b === undefined) return { points, errors };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  points.push({ x: round(b.x + (-(b.y - a.y) / len) * offsetMm, 4), y: round(b.y + ((b.x - a.x) / len) * offsetMm, 4) });
  return { points, errors };
}

export interface DiffPairSpec {
  gapMm: number;
  widthMm: number;
  maxGapDeviationMm?: number;
}

export interface DiffPairRoute {
  pos: Pt[];
  neg: Pt[];
  minGapMm: number;
  maxGapMm: number;
  nominalGapMm: number;
  coupledBends: number;
  entriesSymmetric: boolean;
  exitsSymmetric: boolean;
  ok: boolean;
  errors: string[];
}

/**
 * Route a differential pair from a centerline: both traces are miter-joined
 * offsets of the same path, so the gap stays constant through coupled bends and
 * entries/exits are symmetric. Gap deviation beyond `maxGapDeviationMm` is
 * reported as an error.
 */
export function routeDifferentialPair(centerline: readonly Pt[], spec: DiffPairSpec): DiffPairRoute {
  const gap = Math.max(0.02, finiteOr(spec.gapMm, 0.2));
  const width = Math.max(0.02, finiteOr(spec.widthMm, 0.2));
  const tol = Math.max(0.005, finiteOr(spec.maxGapDeviationMm ?? 0.02, 0.02));
  const half = (gap + width) / 2;
  const posOff = offsetPolyline(centerline, half);
  const negOff = offsetPolyline(centerline, -half);
  const errors = [...posOff.errors, ...negOff.errors];
  // Gap measured edge-to-edge between the two trace centerlines minus width.
  // Interior samples avoid miter-tip vertices, where a vertex-to-polyline
  // distance is naturally longer than the perpendicular gap.
  const gaps: number[] = [];
  const sampleGaps = (poly: Pt[], other: Pt[]) => {
    for (let i = 1; i < poly.length; i++) {
      const cur = poly[i];
      const prev = poly[i - 1];
      if (cur === undefined || prev === undefined) continue;
      for (const t of [0.25, 0.5, 0.75]) {
        const x = prev.x + (cur.x - prev.x) * t;
        const y = prev.y + (cur.y - prev.y) * t;
        gaps.push(pointToPolyline(x, y, other) - width);
      }
    }
  };
  sampleGaps(posOff.points, negOff.points);
  sampleGaps(negOff.points, posOff.points);
  const minGap = gaps.length > 0 ? Math.min(...gaps) : gap;
  const maxGap = gaps.length > 0 ? Math.max(...gaps) : gap;
  if (maxGap - gap > tol || gap - minGap > tol) errors.push(`Gap deviates beyond ±${tol} mm (${round(minGap, 3)}..${round(maxGap, 3)} mm).`);
  const posFirst = posOff.points[0];
  const negFirst = negOff.points[0];
  const centerFirst = centerline[0];
  const entriesSymmetric =
    posFirst !== undefined && negFirst !== undefined && centerFirst !== undefined &&
    Math.abs(Math.hypot(posFirst.x - centerFirst.x, posFirst.y - centerFirst.y) - Math.hypot(negFirst.x - centerFirst.x, negFirst.y - centerFirst.y)) < 1e-3;
  const lastIdx = centerline.length - 1;
  const centerLast = centerline[lastIdx];
  const posLast = posOff.points[posOff.points.length - 1];
  const negLast = negOff.points[negOff.points.length - 1];
  const exitsSymmetric =
    centerLast !== undefined && posLast !== undefined && negLast !== undefined &&
    Math.abs(Math.hypot(posLast.x - centerLast.x, posLast.y - centerLast.y) -
      Math.hypot(negLast.x - centerLast.x, negLast.y - centerLast.y)) < 1e-3;
  let coupledBends = 0;
  for (let i = 1; i < centerline.length - 1; i++) {
    const cur = centerline[i];
    const prev = centerline[i - 1];
    const next = centerline[i + 1];
    if (cur === undefined || prev === undefined || next === undefined) continue;
    const ax = cur.x - prev.x;
    const ay = cur.y - prev.y;
    const bx = next.x - cur.x;
    const by = next.y - cur.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-9 || lb < 1e-9) continue;
    const turn = Math.acos(Math.min(1, Math.max(-1, (ax * bx + ay * by) / (la * lb))));
    if (turn > (1 * Math.PI) / 180) coupledBends++;
  }
  return {
    pos: posOff.points,
    neg: negOff.points,
    minGapMm: round(minGap, 4),
    maxGapMm: round(maxGap, 4),
    nominalGapMm: gap,
    coupledBends,
    entriesSymmetric,
    exitsSymmetric,
    ok: errors.length === 0,
    errors
  };
}

// ---------------------------------------------------------------------------
// 1. Uncoupled length, phase skew & asymmetric via transitions
// ---------------------------------------------------------------------------

export interface ViaSite {
  x: number;
  y: number;
  fromLayer: string;
  toLayer: string;
}

export interface DiffPairAnalysisOptions {
  gapMm: number;
  traceWidthMm?: number;
  toleranceMm?: number;
  psPerMm: number;
  maxSkewPs?: number;
  maxUncoupledMm?: number;
  posVias?: ViaSite[];
  negVias?: ViaSite[];
  sampleStepMm?: number;
}

export interface DiffPairAnalysis {
  posLengthMm: number;
  negLengthMm: number;
  uncoupledLengthMm: number;
  coupledPct: number;
  skewPs: number;
  asymmetricViaCount: number;
  asymmetricViaSites: ViaSite[];
  flags: string[];
}

/**
 * Flag differential-pair uncoupled length, phase skew and asymmetric via
 * transitions. A trace point is uncoupled when its distance to the other
 * trace exceeds gap + tolerance.
 */
export function analyzeDifferentialPair(pos: readonly Pt[], neg: readonly Pt[], opts: DiffPairAnalysisOptions): DiffPairAnalysis {
  const gap = Math.max(0.01, finiteOr(opts.gapMm, 0.2));
  const width = Math.max(0, finiteOr(opts.traceWidthMm ?? 0, 0));
  const expectedSeparation = gap + width;
  const tol = Math.max(0.005, finiteOr(opts.toleranceMm ?? 0.05, 0.05));
  const psPerMm = Math.max(0.1, finiteOr(opts.psPerMm, 6));
  const step = Math.max(0.02, finiteOr(opts.sampleStepMm ?? 0.1, 0.1));
  const posLen = polylineLength(pos);
  const negLen = polylineLength(neg);
  let uncoupled = 0;
  for (let i = 1; i < pos.length; i++) {
    const a = pos[i - 1];
    const b = pos[i];
    if (a === undefined || b === undefined) continue;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    const samples = Math.max(1, Math.ceil(segLen / step));
    for (let k = 0; k <= samples; k++) {
      const t = k / samples;
      const d = pointToPolyline(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, neg);
      if (d - expectedSeparation > tol) uncoupled += segLen / samples;
    }
  }
  const skew = Math.abs(posLen - negLen) * psPerMm;
  const posVias = opts.posVias ?? [];
  const negVias = opts.negVias ?? [];
  const asymmetric: ViaSite[] = [];
  for (const v of posVias) {
    const match = negVias.find((n) => Math.hypot(n.x - v.x, n.y - v.y) <= 3 && n.fromLayer === v.fromLayer && n.toLayer === v.toLayer);
    if (!match) asymmetric.push(v);
  }
  for (const v of negVias) {
    const match = posVias.find((n) => Math.hypot(n.x - v.x, n.y - v.y) <= 3 && n.fromLayer === v.fromLayer && n.toLayer === v.toLayer);
    if (!match) asymmetric.push(v);
  }
  const flags: string[] = [];
  if (uncoupled > (opts.maxUncoupledMm ?? 5)) flags.push(`Uncoupled length ${round(uncoupled, 2)} mm exceeds ${opts.maxUncoupledMm ?? 5} mm.`);
  if (skew > (opts.maxSkewPs ?? 50)) flags.push(`Phase skew ${round(skew, 1)} ps exceeds ${opts.maxSkewPs ?? 50} ps.`);
  if (asymmetric.length > 0) flags.push(`${asymmetric.length} asymmetric via transition(s) on the pair.`);
  return {
    posLengthMm: round(posLen, 4),
    negLengthMm: round(negLen, 4),
    uncoupledLengthMm: round(uncoupled, 4),
    coupledPct: posLen > 0 ? round(((posLen - uncoupled) / posLen) * 100, 2) : 0,
    skewPs: round(skew, 2),
    asymmetricViaCount: asymmetric.length,
    asymmetricViaSites: asymmetric,
    flags
  };
}

// ---------------------------------------------------------------------------
// 2. Via barrel electrical length
// ---------------------------------------------------------------------------

export interface StackupLayer {
  layer: string;
  copperMm: number;
  dielectricToNextMm: number;
}

/**
 * Plated-barrel length through the stackup between two layers, including each
 * copper layer and the dielectric between them.
 */
export function viaBarrelLengthMm(stackup: readonly StackupLayer[], fromLayer: string, toLayer: string): number {
  const from = stackup.findIndex((s) => s.layer === fromLayer);
  const to = stackup.findIndex((s) => s.layer === toLayer);
  if (from < 0 || to < 0 || from === to) return 0;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  let len = 0;
  for (let i = lo; i <= hi; i++) len += Math.max(0, finiteOr(stackup[i]?.copperMm ?? 0.035, 0.035));
  for (let i = lo; i < hi; i++) len += Math.max(0, finiteOr(stackup[i]?.dielectricToNextMm ?? 0, 0));
  return round(len, 4);
}

export interface ElectricalLengthResult {
  planarMm: number;
  viaMm: number;
  totalMm: number;
  delayPs: number;
}

/** Total electrical net length = planar copper + via barrels, converted to delay. */
export function electricalNetLength(input: {
  segments: ReadonlyArray<readonly Pt[]>;
  vias: ReadonlyArray<{ fromLayer: string; toLayer: string; count?: number }>;
  stackup: readonly StackupLayer[];
  psPerMm: number;
}): ElectricalLengthResult {
  const planar = input.segments.reduce((sum, pts) => sum + polylineLength(pts), 0);
  let via = 0;
  for (const v of input.vias) via += viaBarrelLengthMm(input.stackup, v.fromLayer, v.toLayer) * Math.max(1, v.count ?? 1);
  const total = planar + via;
  return {
    planarMm: round(planar, 4),
    viaMm: round(via, 4),
    totalMm: round(total, 4),
    delayPs: round(total * Math.max(0.1, finiteOr(input.psPerMm, 6)), 3)
  };
}

// ---------------------------------------------------------------------------
// 3. Byte-lane delay matching (DDR / QSPI / RMII groups)
// ---------------------------------------------------------------------------

export interface ByteLaneMember {
  net: string;
  lengthMm: number;
}

export interface ByteLaneGroup {
  id: string;
  psPerMm: number;
  members: ByteLaneMember[];
  maxSkewPs?: number;
}

export interface ByteLaneMatchGroupResult {
  id: string;
  targetMm: number;
  skewPs: number;
  withinBudget: boolean;
  members: Array<{ net: string; lengthMm: number; deltaPs: number; suggestedMeanderMm: number }>;
}

export interface ByteLaneMatchResult {
  groups: ByteLaneMatchGroupResult[];
  allWithinBudget: boolean;
}

/**
 * Pin-to-pin delay matching across byte lanes: all members of a group are
 * matched to the slowest member (longest trace), with per-member HUD delta in
 * picoseconds and the meander length needed to reach the target.
 */
export function matchByteLaneDelays(groups: readonly ByteLaneGroup[]): ByteLaneMatchResult {
  const results = groups.map((g): ByteLaneMatchGroupResult => {
    const psPerMm = Math.max(0.1, finiteOr(g.psPerMm, 6));
    const maxLen = g.members.reduce((m, x) => Math.max(m, finiteOr(x.lengthMm, 0)), 0);
    const members = g.members.map((m) => {
      const length = Math.max(0, finiteOr(m.lengthMm, 0));
      return {
        net: m.net,
        lengthMm: round(length, 4),
        deltaPs: round((maxLen - length) * psPerMm, 2),
        suggestedMeanderMm: round(Math.max(0, maxLen - length), 4)
      };
    });
    const minLen = members.reduce((m, x) => Math.min(m, x.lengthMm), members.length > 0 ? Number.POSITIVE_INFINITY : 0);
    const skewPs = round((maxLen - (Number.isFinite(minLen) ? minLen : maxLen)) * psPerMm, 2);
    const budget = Math.max(0, finiteOr(g.maxSkewPs ?? 50, 50));
    return { id: g.id, targetMm: round(maxLen, 4), skewPs, withinBudget: skewPs <= budget, members };
  });
  return { groups: results, allWithinBudget: results.every((r) => r.withinBudget) };
}

/** One-line HUD strings for byte-lane deltas (e.g. `DDR_DQ0 +12.4 ps`). */
export function byteLaneHudLines(result: ByteLaneMatchResult): string[] {
  const lines: string[] = [];
  for (const g of result.groups) {
    lines.push(`[${g.id}] target ${g.targetMm} mm · skew ${g.skewPs} ps ${g.withinBudget ? 'OK' : 'OVER BUDGET'}`);
    for (const m of g.members) lines.push(`  ${m.net}: ${m.deltaPs >= 0 ? '+' : ''}${m.deltaPs} ps${m.suggestedMeanderMm > 0 ? ` · meander ${m.suggestedMeanderMm} mm` : ''}`);
  }
  return lines;
}

// ---------------------------------------------------------------------------
// 4. Meander tuning validation (TS mirror of the Rust meander rules)
// ---------------------------------------------------------------------------

export interface MeanderSpec {
  amplitudeMm: number;
  spacingMm: number;
  bendRadiusMm: number;
  traceWidthMm: number;
  clearanceMm: number;
}

export interface MeanderValidation {
  ok: boolean;
  errors: string[];
  requiredSpacingMm: number;
  minBendRadiusMm: number;
}

/**
 * Validate a meander tuning spec: spacing must clear the neighbouring trace,
 * amplitude must leave room for two bend radii, and bend radius must be at
 * least half the trace width (rounded bends).
 */
export function validateMeanderSpec(spec: MeanderSpec): MeanderValidation {
  const errors: string[] = [];
  const w = Math.max(0.01, finiteOr(spec.traceWidthMm, 0.2));
  const clearance = Math.max(0, finiteOr(spec.clearanceMm, 0.2));
  const spacing = finiteOr(spec.spacingMm, 0);
  const amplitude = finiteOr(spec.amplitudeMm, 0);
  const bend = finiteOr(spec.bendRadiusMm, 0);
  const requiredSpacing = round(w + clearance, 4);
  const minBend = round(w / 2, 4);
  if (!(amplitude > 0)) errors.push('Meander amplitude must be positive.');
  if (spacing < requiredSpacing - 1e-9) errors.push(`Meander spacing ${spacing} mm < trace + clearance ${requiredSpacing} mm (self-clearance violation).`);
  if (bend < minBend - 1e-9) errors.push(`Bend radius ${bend} mm < half trace width ${minBend} mm.`);
  if (amplitude > 0 && amplitude < 2 * bend) errors.push(`Amplitude ${amplitude} mm cannot host two ${bend} mm rounded bends.`);
  return { ok: errors.length === 0, errors, requiredSpacingMm: requiredSpacing, minBendRadiusMm: minBend };
}

/** Build a chamfered serpentine path along `dir` with `legs` excursions. */
export function buildMeanderPath(start: Pt, dir: Pt, legs: number, spec: MeanderSpec): Pt[] {
  const n = Math.max(1, Math.floor(finiteOr(legs, 1)));
  const amp = Math.max(0.05, finiteOr(spec.amplitudeMm, 0.5));
  const spacing = Math.max(0.05, finiteOr(spec.spacingMm, 0.4));
  const len = Math.hypot(dir.x, dir.y) || 1;
  const ux = dir.x / len;
  const uy = dir.y / len;
  const nx = -uy;
  const ny = ux;
  const pts: Pt[] = [{ x: start.x, y: start.y }];
  let cx = start.x;
  let cy = start.y;
  for (let i = 0; i < n; i++) {
    pts.push({ x: round(cx + nx * amp, 4), y: round(cy + ny * amp, 4) });
    pts.push({ x: round(cx + nx * amp + ux * spacing, 4), y: round(cy + ny * amp + uy * spacing, 4) });
    pts.push({ x: round(cx + ux * spacing, 4), y: round(cy + uy * spacing, 4) });
    cx += ux * spacing;
    cy += uy * spacing;
    if (i < n - 1) {
      pts.push({ x: round(cx + ux * spacing, 4), y: round(cy + uy * spacing, 4) });
      cx += ux * spacing;
      cy += uy * spacing;
    }
  }
  pts.push({ x: round(cx + ux * spacing, 4), y: round(cy + uy * spacing, 4) });
  return pts;
}

/** Minimum distance between non-adjacent meander segments (mm). */
export function meanderMinSelfClearance(points: readonly Pt[]): number {
  const segs: Array<{ a: Pt; b: Pt }> = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a === undefined || b === undefined) continue;
    segs.push({ a, b });
  }
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 2; j < segs.length; j++) {
      const s = segs[i];
      const t = segs[j];
      if (s === undefined || t === undefined) continue;
      const d = Math.min(
        pointToSegment(s.a.x, s.a.y, t.a, t.b),
        pointToSegment(s.b.x, s.b.y, t.a, t.b),
        pointToSegment(t.a.x, t.a.y, s.a, s.b),
        pointToSegment(t.b.x, t.b.y, s.a, s.b)
      );
      if (d < min) min = d;
    }
  }
  return Number.isFinite(min) ? round(min, 4) : Number.POSITIVE_INFINITY;
}

/* Signal-integrity impedance & propagation-delay models for Schemarick Studio.
 *
 * Contains IPC-2141 and Waddell/IPC-2251 closed-form microstrip & stripline
 * impedance equations, an independent 2-D finite-difference field solver used
 * to cross-check edge-coupled differential impedance, frequency-dispersion /
 * solder-mask / copper-thickness corrections, and per-layer propagation delay.
 *
 * All models are engineering approximations: they are deterministic, guarded
 * against non-finite input, and documented with the accuracy they claim.
 * Strict TypeScript, zero dependencies.
 */

export const VACUUM_IMPEDANCE_OHM = 376.730313668;
export const VACUUM_PERMITTIVITY_F_PER_M = 8.8541878128e-12;
export const SPEED_OF_LIGHT_MM_PER_PS = 0.299792458;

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

// ---------------------------------------------------------------------------
// 1. Geometry helpers (copper thickness, effective width, effective epsilon)
// ---------------------------------------------------------------------------

/** Copper thickness in millimetres for a weight in ounces (1 oz ≈ 34.8 µm). */
export function copperThicknessFromOz(oz: number): number {
  return round(clamp(finiteOr(oz, 1), 0.01, 40) * 0.0348, 4);
}

/** Copper weight in ounces for a thickness in millimetres. */
export function copperOzFromThickness(thicknessMm: number): number {
  return round(clamp(finiteOr(thicknessMm, 0.035), 0.001, 2) / 0.0348, 2);
}

/**
 * Hammerstad thickness-corrected effective trace width.
 * @param widthMm Drawn trace width (mm).
 * @param copperThicknessMm Copper thickness (mm).
 * @param heightMm Dielectric height beneath the trace (mm).
 */
export function effectiveWidthMm(widthMm: number, copperThicknessMm: number, heightMm: number): number {
  const w = Math.max(0.01, finiteOr(widthMm, 0.25));
  const t = Math.max(0.001, finiteOr(copperThicknessMm, 0.035));
  const h = Math.max(0.01, finiteOr(heightMm, 0.2));
  const th = t / h;
  const wt = w / t;
  const delta = (t / Math.PI) * (1 + Math.log((4 * Math.E) / (th * th + (1 / Math.PI) / ((wt + 1.1) * (wt + 1.1)))));
  return Math.max(0.005, w + delta);
}

/** Effective relative permittivity of a microstrip (Hammerstad). */
export function effectiveErMicrostrip(widthMm: number, heightMm: number, er: number): number {
  const w = Math.max(0.005, finiteOr(widthMm, 0.25));
  const h = Math.max(0.005, finiteOr(heightMm, 0.2));
  const e = Math.max(1, finiteOr(er, 4.4));
  const u = w / h;
  return (e + 1) / 2 + ((e - 1) / 2) * (1 / Math.sqrt(1 + 12 / u));
}

/**
 * First-order frequency dispersion of εr (FR-4-like wideband Debye behaviour):
 * εr falls by `perDecade` for every decade above the anchor frequency and is
 * clamped at `minEr`. Defaults: anchor 1 GHz, −0.15 per decade, floor 1.
 */
export function erAtFrequency(
  erNominal: number,
  freqGHz: number,
  opts?: { anchorGHz?: number; perDecade?: number; minEr?: number }
): number {
  const er0 = Math.max(1, finiteOr(erNominal, 4.4));
  const f = Math.max(0, finiteOr(freqGHz, 0));
  const anchor = Math.max(1e-6, finiteOr(opts?.anchorGHz ?? 1, 1));
  const perDecade = Math.max(0, finiteOr(opts?.perDecade ?? 0.15, 0.15));
  const minEr = Math.max(1, finiteOr(opts?.minEr ?? 1, 1));
  if (f <= anchor) return round(er0, 3);
  return round(Math.max(minEr, er0 - perDecade * Math.log10(f / anchor)), 3);
}

/**
 * First-order effective εr increase caused by a solder-mask coating over a
 * microstrip. The mask is modelled as a parallel thin dielectric layer; the
 * result is clamped so a coating can never dominate the substrate.
 */
export function effectiveErWithSolderMask(
  erSubstrate: number,
  maskThicknessMm: number,
  dielectricHeightMm: number,
  maskEr = 3.8
): number {
  const er = Math.max(1, finiteOr(erSubstrate, 4.4));
  const tm = Math.max(0, finiteOr(maskThicknessMm, 0.02));
  const h = Math.max(0.01, finiteOr(dielectricHeightMm, 0.2));
  if (tm <= 0) return round(er, 3);
  const weight = clamp(tm / (h + tm), 0, 0.5);
  return round(er + Math.max(0, finiteOr(maskEr, 3.8) - 1) * weight, 3);
}

// ---------------------------------------------------------------------------
// 2. Closed-form microstrip & stripline impedance (IPC-2141 / Waddell)
// ---------------------------------------------------------------------------

/**
 * IPC-2141 microstrip impedance (Ω).
 * `Z0 = 87/√(εr+1.41) · ln(5.98h / (0.8w + t))`.
 */
export function microstripImpedanceIpc2141Ohm(
  widthMm: number,
  heightMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const w = Math.max(0.01, finiteOr(widthMm, 0.25));
  const h = Math.max(0.01, finiteOr(heightMm, 0.2));
  const t = Math.max(0.001, finiteOr(copperThicknessMm, 0.035));
  const e = Math.max(1, finiteOr(er, 4.4));
  const z = (87 / Math.sqrt(e + 1.41)) * Math.log((5.98 * h) / (0.8 * w + t));
  return round(clamp(z, 1, 250), 2);
}

/**
 * Waddell (IPC-2251 handbook) microstrip impedance (Ω) using the
 * thickness-corrected effective width and Hammerstad effective εr.
 */
export function microstripImpedanceWaddellOhm(
  widthMm: number,
  heightMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const h = Math.max(0.01, finiteOr(heightMm, 0.2));
  const t = Math.max(0.001, finiteOr(copperThicknessMm, 0.035));
  const weff = effectiveWidthMm(widthMm, t, h);
  const eeff = effectiveErMicrostrip(weff, h, er);
  const u = weff / h;
  const z =
    u <= 1
      ? (60 / Math.sqrt(eeff)) * Math.log(8 / u + u / 4)
      : (120 * Math.PI) / (Math.sqrt(eeff) * (u + 1.393 + 0.667 * Math.log(u + 1.444)));
  return round(clamp(z, 1, 250), 2);
}

/**
 * IPC-2141 symmetric stripline impedance (Ω).
 * @param widthMm Trace width (mm).
 * @param planeSpacingMm Distance between the two reference planes (mm).
 */
export function striplineImpedanceIpc2141Ohm(
  widthMm: number,
  planeSpacingMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const w = Math.max(0.01, finiteOr(widthMm, 0.2));
  const b = Math.max(0.02, finiteOr(planeSpacingMm, 0.4));
  const t = Math.max(0.001, finiteOr(copperThicknessMm, 0.035));
  const e = Math.max(1, finiteOr(er, 4.4));
  const z = (60 / Math.sqrt(e)) * Math.log((4 * b) / (0.67 * Math.PI * (0.8 * w + t)));
  return round(clamp(z, 1, 250), 2);
}

/**
 * Waddell/IPC-2251 stripline impedance (Ω). Uses the thickness-corrected
 * effective width and the half plane spacing `h = b/2`.
 */
export function striplineImpedanceWaddellOhm(
  widthMm: number,
  planeSpacingMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const b = Math.max(0.02, finiteOr(planeSpacingMm, 0.4));
  const t = Math.max(0.001, finiteOr(copperThicknessMm, 0.035));
  const e = Math.max(1, finiteOr(er, 4.4));
  const weff = effectiveWidthMm(widthMm, t, b);
  const h = b / 2;
  const z = (VACUUM_IMPEDANCE_OHM / (4 * Math.sqrt(e))) * Math.log(1 + (4 * h) / (Math.PI * weff) * ((14 + 8 / e) / 11));
  return round(clamp(z, 1, 250), 2);
}

export interface ImpedanceCrossCheck {
  kind: 'microstrip' | 'stripline';
  ipc2141Ohm: number;
  waddellOhm: number;
  deltaPct: number;
  tolerancePct: number;
  withinTolerance: boolean;
  referenceOhm: number;
  referenceModel: 'ipc-2141' | 'waddell';
  note: string;
}

function crossCheck(
  kind: ImpedanceCrossCheck['kind'],
  ipc: number,
  waddell: number,
  tolerancePct: number
): ImpedanceCrossCheck {
  const referenceModel: ImpedanceCrossCheck['referenceModel'] = kind === 'microstrip' ? 'waddell' : 'ipc-2141';
  const referenceOhm = referenceModel === 'waddell' ? waddell : ipc;
  const deltaPct = referenceOhm > 0 ? round((Math.abs(ipc - waddell) / referenceOhm) * 100, 2) : 0;
  return {
    kind,
    ipc2141Ohm: ipc,
    waddellOhm: waddell,
    deltaPct,
    tolerancePct,
    withinTolerance: deltaPct <= tolerancePct,
    referenceOhm,
    referenceModel,
    note:
      kind === 'microstrip'
        ? 'IPC-2141 closed form vs Waddell/Hammerstad effective-width model (documented ±20% accuracy).'
        : 'IPC-2141 closed form vs Waddell/IPC-2251 stripline model (documented ±20% accuracy).'
  };
}

/** Cross-check the two microstrip models against each other (default tolerance 20%). */
export function crossCheckMicrostripImpedance(
  widthMm: number,
  heightMm: number,
  copperThicknessMm = 0.035,
  er = 4.4,
  tolerancePct = 20
): ImpedanceCrossCheck {
  return crossCheck(
    'microstrip',
    microstripImpedanceIpc2141Ohm(widthMm, heightMm, copperThicknessMm, er),
    microstripImpedanceWaddellOhm(widthMm, heightMm, copperThicknessMm, er),
    tolerancePct
  );
}

/** Cross-check the two stripline models against each other (default tolerance 20%). */
export function crossCheckStriplineImpedance(
  widthMm: number,
  planeSpacingMm: number,
  copperThicknessMm = 0.035,
  er = 4.4,
  tolerancePct = 20
): ImpedanceCrossCheck {
  return crossCheck(
    'stripline',
    striplineImpedanceIpc2141Ohm(widthMm, planeSpacingMm, copperThicknessMm, er),
    striplineImpedanceWaddellOhm(widthMm, planeSpacingMm, copperThicknessMm, er),
    tolerancePct
  );
}

/**
 * Closed-form edge-coupled differential microstrip impedance (Ω).
 * `Zdiff = 2·Z0·(1 − 0.48·e^(−0.96·s/h))` with a microstrip Z0.
 */
export function edgeCoupledMicrostripDiffOhm(
  widthMm: number,
  gapMm: number,
  heightMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const h = Math.max(0.01, finiteOr(heightMm, 0.2));
  const s = Math.max(0.01, finiteOr(gapMm, 0.2));
  const z0 = microstripImpedanceWaddellOhm(widthMm, h, copperThicknessMm, er);
  const zdiff = 2 * z0 * (1 - 0.48 * Math.exp(-0.96 * (s / h)));
  return round(clamp(zdiff, 10, 400), 2);
}

/** Closed-form edge-coupled differential stripline impedance (Ω). */
export function edgeCoupledStriplineDiffOhm(
  widthMm: number,
  gapMm: number,
  planeSpacingMm: number,
  copperThicknessMm = 0.035,
  er = 4.4
): number {
  const b = Math.max(0.02, finiteOr(planeSpacingMm, 0.4));
  const s = Math.max(0.01, finiteOr(gapMm, 0.2));
  const z0 = striplineImpedanceIpc2141Ohm(widthMm, b, copperThicknessMm, er);
  const zdiff = 2 * z0 * (1 - 0.347 * Math.exp(-2.9 * (s / b)));
  return round(clamp(zdiff, 10, 400), 2);
}

// ---------------------------------------------------------------------------
// 3. Independent 2-D finite-difference field solver (differential cross-check)
// ---------------------------------------------------------------------------

export interface CoupledMicrostripFieldParams {
  widthMm: number;
  gapMm: number;
  heightMm: number;
  copperThicknessMm?: number | undefined;
  er?: number;
  gridX?: number | undefined;
  gridY?: number | undefined;
  maxIterations?: number | undefined;
}

export interface FieldSolverResult {
  zDiffOhm: number;
  zOddOhm: number;
  cOddPfPerM: number;
  cOddAirPfPerM: number;
  iterations: number;
  converged: boolean;
  grid: { nx: number; ny: number; dxMm: number; dyMm: number };
}

interface FdSolveOutput {
  energy: number;
  iterations: number;
  converged: boolean;
}

function solveLaplaceEnergy(
  nx: number,
  ny: number,
  dxMm: number,
  dyMm: number,
  erGrid: Float64Array,
  fixed: Int8Array, // 0 = free, 1 = +1 V, -1 = -1 V, 2 = ground 0 V
  maxIterations: number
): FdSolveOutput {
  const phi = new Float64Array(nx * ny);
  for (let i = 0; i < phi.length; i++) {
    const f = fixed[i];
    if (f === 1) phi[i] = 1;
    else if (f === -1) phi[i] = -1;
    else phi[i] = 0;
  }
  const omega = 1.9;
  let iterations = 0;
  let converged = false;
  let maxDelta = 0;
  for (; iterations < maxIterations; iterations++) {
    maxDelta = 0;
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const idx = y * nx + x;
        if (fixed[idx] !== 0) continue;
        const next = ((phi[idx - 1] ?? 0) + (phi[idx + 1] ?? 0) + (phi[idx - nx] ?? 0) + (phi[idx + nx] ?? 0)) / 4;
        const delta = omega * (next - (phi[idx] ?? 0));
        phi[idx] = (phi[idx] ?? 0) + delta;
        const ad = delta < 0 ? -delta : delta;
        if (ad > maxDelta) maxDelta = ad;
      }
    }
    if (maxDelta < 1e-6) {
      converged = true;
      iterations++;
      break;
    }
  }
  // Electrostatic energy W = 1/2 Σ ε (Ex² + Ey²) dA over interior cells.
  let energy = 0;
  const cellArea = dxMm * dyMm;
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const idx = y * nx + x;
      const ex = ((phi[idx + 1] ?? 0) - (phi[idx - 1] ?? 0)) / (2 * dxMm);
      const ey = ((phi[idx + nx] ?? 0) - (phi[idx - nx] ?? 0)) / (2 * dyMm);
      energy += (erGrid[idx] ?? 0) * (ex * ex + ey * ey) * cellArea;
    }
  }
  energy *= 0.5;
  return { energy, iterations, converged };
}

/**
 * Independent 2-D finite-difference Laplace solver for an edge-coupled
 * microstrip cross-section. The differential (odd) mode drives the two traces
 * to +1 V / −1 V; capacitance follows from the stored field energy, and
 * `Zdiff = 2 / (c·√(C_odd·C_odd_air))`. Accuracy is limited by the grid
 * (documented ±20% vs closed form) but the solver is fully independent of the
 * analytic equations, so agreement is a meaningful cross-check.
 */
export function solveCoupledMicrostripDiffImpedance(params: CoupledMicrostripFieldParams): FieldSolverResult {
  const w = Math.max(0.02, finiteOr(params.widthMm, 0.25));
  const s = Math.max(0.02, finiteOr(params.gapMm, 0.2));
  const h = Math.max(0.02, finiteOr(params.heightMm, 0.2));
  const t = Math.max(0.005, finiteOr(params.copperThicknessMm ?? 0.035, 0.035));
  const er = Math.max(1, finiteOr(params.er ?? 4.4, 4.4));
  const nx = Math.max(41, Math.round(finiteOr(params.gridX ?? 101, 101)));
  const ny = Math.max(25, Math.round(finiteOr(params.gridY ?? 51, 51)));
  const maxIterations = Math.max(200, Math.round(finiteOr(params.maxIterations ?? 3500, 3500)));

  const halfSpan = Math.max(h * 6, w * 3 + s + h * 4);
  const dx = (2 * halfSpan) / (nx - 1);
  const dy = (5 * h) / (ny - 1);

  const erGrid = new Float64Array(nx * ny);
  const fixed = new Int8Array(nx * ny);
  const traceCells: number[][] = [[], []];
  for (let y = 0; y < ny; y++) {
    const ym = y * dy;
    for (let x = 0; x < nx; x++) {
      const xm = -halfSpan + x * dx;
      const idx = y * nx + x;
      erGrid[idx] = ym <= h ? er : 1;
      if (y === 0) fixed[idx] = 2;
    }
  }
  // Draw the two traces as 1-cell-thick rectangles clamped to the substrate.
  const tCells = Math.max(1, Math.round(t / dy));
  const traceHeightCells = Math.max(1, Math.min(3, tCells));
  const baseY = Math.max(1, Math.round(h / dy));
  const halfGapCells = Math.max(1, Math.round(s / 2 / dx));
  const widthCells = Math.max(1, Math.round(w / dx));
  for (let side = 0; side < 2; side++) {
    const sign = side === 0 ? -1 : 1;
    const xStart = sign < 0 ? -halfGapCells - widthCells : halfGapCells;
    for (let k = 0; k < widthCells; k++) {
      const x = Math.round((nx - 1) / 2) + xStart + k;
      if (x <= 0 || x >= nx - 1) continue;
      for (let ty = 0; ty < traceHeightCells; ty++) {
        const y = baseY + ty;
        if (y >= ny - 1) continue;
        const idx = y * nx + x;
        fixed[idx] = side === 0 ? 1 : -1;
        const cells = traceCells[side];
        if (cells) cells.push(idx);
      }
    }
  }

  const solve = (erForSolve: number): FdSolveOutput => {
    const grid = new Float64Array(erGrid.length);
    for (let i = 0; i < erGrid.length; i++) grid[i] = (erGrid[i] ?? 0) > 1 ? erForSolve : 1;
    return solveLaplaceEnergy(nx, ny, dx, dy, grid, fixed, maxIterations);
  };

  const withDielectric = solve(er);
  const air = solve(1);

  // V = 2 V for the odd mode; the odd-mode capacitance per line is C = W
  // (W = 1/2 Σ Q·V over both conductors). ε0 converts the relative-ε energy.
  const cOdd = withDielectric.energy * VACUUM_PERMITTIVITY_F_PER_M; // F/m
  const cOddAir = air.energy * VACUUM_PERMITTIVITY_F_PER_M; // F/m
  const cLightMmPerPs = SPEED_OF_LIGHT_MM_PER_PS;
  const cLightMPerS = cLightMmPerPs * 1e9; // 0.299792458 mm/ps = 2.9979e8 m/s
  const zOdd = cOdd > 0 && cOddAir > 0 ? 1 / (cLightMPerS * Math.sqrt(cOdd * cOddAir)) : 0;

  return {
    zDiffOhm: round(zOdd * 2, 2),
    zOddOhm: round(zOdd, 2),
    cOddPfPerM: round(cOdd * 1e12, 2),
    cOddAirPfPerM: round(cOddAir * 1e12, 2),
    iterations: withDielectric.iterations,
    converged: withDielectric.converged && air.converged,
    grid: { nx, ny, dxMm: round(dx, 5), dyMm: round(dy, 5) }
  };
}

export interface DiffImpedanceValidation {
  analyticOhm: number;
  fieldSolverOhm: number;
  deltaPct: number;
  tolerancePct: number;
  withinDocumentedAccuracy: boolean;
  solverConverged: boolean;
}

/**
 * Validate the edge-coupled microstrip closed form against the independent
 * field solver within a documented accuracy band (default ±25%).
 */
export function validateEdgeCoupledDiffImpedance(
  widthMm: number,
  gapMm: number,
  heightMm: number,
  opts?: { er?: number; copperThicknessMm?: number; tolerancePct?: number; gridX?: number; gridY?: number; maxIterations?: number }
): DiffImpedanceValidation {
  const er = finiteOr(opts?.er ?? 4.4, 4.4);
  const analytic = edgeCoupledMicrostripDiffOhm(widthMm, gapMm, heightMm, opts?.copperThicknessMm ?? 0.035, er);
  const solver = solveCoupledMicrostripDiffImpedance({
    widthMm,
    gapMm,
    heightMm,
    er,
    copperThicknessMm: opts?.copperThicknessMm,
    gridX: opts?.gridX,
    gridY: opts?.gridY,
    maxIterations: opts?.maxIterations
  });
  const tolerancePct = finiteOr(opts?.tolerancePct ?? 25, 25);
  const deltaPct = analytic > 0 ? round((Math.abs(analytic - solver.zDiffOhm) / analytic) * 100, 2) : 0;
  return {
    analyticOhm: analytic,
    fieldSolverOhm: solver.zDiffOhm,
    deltaPct,
    tolerancePct,
    withinDocumentedAccuracy: deltaPct <= tolerancePct,
    solverConverged: solver.converged
  };
}

// ---------------------------------------------------------------------------
// 4. Per-layer propagation delay (ps/mm) from effective epsilon
// ---------------------------------------------------------------------------

export interface PropagationDelay {
  layer: 'outer' | 'inner';
  effectiveEr: number;
  delayPsPerMm: number;
}

/**
 * Propagation delay in ps/mm for an outer (microstrip) or inner (stripline)
 * layer. `delay = √εeff / c` with c = 0.299792458 mm/ps.
 */
export function propagationDelayPsPerMm(
  layer: 'outer' | 'inner',
  er: number,
  opts?: { widthMm?: number; heightMm?: number; copperThicknessMm?: number }
): PropagationDelay {
  const e = Math.max(1, finiteOr(er, 4.4));
  const effectiveEr =
    layer === 'outer'
      ? effectiveErMicrostrip(
          effectiveWidthMm(opts?.widthMm ?? 0.25, opts?.copperThicknessMm ?? 0.035, opts?.heightMm ?? 0.2),
          opts?.heightMm ?? 0.2,
          e
        )
      : e;
  return {
    layer,
    effectiveEr: round(effectiveEr, 3),
    delayPsPerMm: round(Math.sqrt(effectiveEr) / SPEED_OF_LIGHT_MM_PER_PS, 4)
  };
}

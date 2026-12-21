/* Circuit simulation & electrical analysis solvers (strict TypeScript, zero deps). */

import { assertNever } from './invariants.ts';

/** Shockley diode current (Amps) given forward voltage Vd, saturation current Is, ideality n, and temperature (K). */
export function diodeShockleyCurrent(vd: number, is = 1e-12, n = 1.7, tempK = 300.15): number {
  const vt = (1.380649e-23 * Math.max(1, tempK)) / 1.602176634e-19;
  const expArg = Math.max(-40, Math.min(40, vd / (n * vt)));
  return is * (Math.exp(expArg) - 1);
}

/** Simple Ebers-Moll BJT collector current Ic (Amps) for NPN/PNP given Vbe, Is, and beta. */
export function bjtEbersMollIc(vbe: number, is = 1e-14, tempK = 300.15, polarity: 'NPN' | 'PNP' = 'NPN'): number {
  const v = polarity === 'NPN' ? vbe : -vbe;
  const vt = (1.380649e-23 * Math.max(1, tempK)) / 1.602176634e-19;
  const expArg = Math.max(-40, Math.min(40, v / vt));
  const ic = is * (Math.exp(expArg) - 1);
  return polarity === 'NPN' ? ic : -ic;
}

/** Level-1 Shichman-Hodges MOSFET drain current Id (Amps) in cutoff, triode, or saturation. */
export function mosfetLevel1Id(
  vgs: number,
  vds: number,
  vth = 1.8,
  kp = 0.05,
  lambda = 0.01
): { id: number; region: 'cutoff' | 'triode' | 'saturation' } {
  const vov = vgs - vth;
  if (vov <= 0) return { id: 0, region: 'cutoff' };
  if (vds < vov) {
    return { id: kp * (vov * vds - 0.5 * vds * vds) * (1 + lambda * vds), region: 'triode' };
  }
  return { id: 0.5 * kp * vov * vov * (1 + lambda * vds), region: 'saturation' };
}

export interface BodePoint {
  freqHz: number;
  magDb: number;
  phaseDeg: number;
}

/** Compute an AC frequency sweep (Bode magnitude in dB and phase in degrees) for a 1st-order RC low-pass or high-pass filter. */
export function rcBodeSweep(
  rOhm: number,
  cFarad: number,
  freqsHz: number[],
  type: 'lowpass' | 'highpass' = 'lowpass'
): BodePoint[] {
  const rc = Math.max(1e-18, rOhm * cFarad);
  return freqsHz.map((freqHz) => {
    const wrc = 2 * Math.PI * freqHz * rc;
    if (type === 'lowpass') {
      const mag = 1 / Math.sqrt(1 + wrc * wrc);
      const phaseDeg = (-Math.atan(wrc) * 180) / Math.PI;
      return { freqHz, magDb: Math.round(20 * Math.log10(mag) * 100) / 100, phaseDeg: Math.round(phaseDeg * 100) / 100 };
    }
    const mag = wrc / Math.sqrt(1 + wrc * wrc);
    const phaseDeg = ((Math.PI / 2 - Math.atan(wrc)) * 180) / Math.PI;
    return { freqHz, magDb: Math.round(20 * Math.log10(Math.max(1e-12, mag)) * 100) / 100, phaseDeg: Math.round(phaseDeg * 100) / 100 };
  });
}

/** Evaluate a DC sweep function from `start` to `stop` across `steps` evenly spaced points. */
export function dcSweep(start: number, stop: number, steps: number, fn: (vin: number) => number): Array<{ vin: number; vout: number }> {
  const n = Math.max(2, Math.floor(steps));
  const out: Array<{ vin: number; vout: number }> = [];
  for (let i = 0; i < n; i++) {
    const vin = start + ((stop - start) * i) / (n - 1);
    out.push({ vin: Math.round(vin * 10000) / 10000, vout: Math.round(fn(vin) * 10000) / 10000 });
  }
  return out;
}

/** Evaluate a parametric sweep across an explicit list of component values. */
export function parametricSweep<T>(values: T[], fn: (val: T) => number): Array<{ param: T; result: number }> {
  return values.map((param) => ({ param, result: fn(param) }));
}

/** Deterministic Monte Carlo tolerance spread summary using a mulberry32 PRNG. */
export function monteCarloTolerance(
  nominal: number,
  tolerancePct: number,
  samples: number,
  evalFn: (perturbed: number) => number,
  seed = 42
): { min: number; max: number; mean: number; stdDev: number; values: number[] } {
  let s = seed >>> 0;
  const rand = () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const n = Math.max(1, Math.floor(samples));
  const values: number[] = [];
  for (let i = 0; i < n; i++) {
    const delta = (rand() * 2 - 1) * (tolerancePct / 100);
    values.push(evalFn(nominal * (1 + delta)));
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
  return { min, max, mean, stdDev: Math.sqrt(variance), values };
}

/** Sweep a temperature-dependent evaluation from `minC` to `maxC` (default -40°C to +125°C). */
export function temperatureSweep(
  minC = -40,
  maxC = 125,
  stepC = 15,
  fn: (tempC: number) => number = (t) => t
): Array<{ tempC: number; value: number }> {
  const out: Array<{ tempC: number; value: number }> = [];
  const step = Math.max(0.1, Math.abs(stepC));
  for (let t = minC; t <= maxC + 1e-9; t += step) {
    const tempC = Math.round(t * 100) / 100;
    out.push({ tempC, value: fn(tempC) });
  }
  return out;
}

/** Compute oscilloscope math channel traces (`sub`, `add`, `mul`). */
export function scopeMathChannel(ch1: number[], ch2: number[], op: 'sub' | 'add' | 'mul'): number[] {
  const len = Math.min(ch1.length, ch2.length);
  const out: number[] = [];
  for (let i = 0; i < len; i++) {
    const a = ch1[i] ?? 0;
    const b = ch2[i] ?? 0;
    out.push(op === 'sub' ? a - b : op === 'add' ? a + b : a * b);
  }
  return out;
}

/** Compute PWM frequency (Hz) and duty cycle (%) from a sampled digital waveform. */
export function measurePwmSignal(samples: number[], sampleRateHz: number, threshold = 0.5): { freqHz: number; dutyPct: number } {
  if (samples.length < 2 || sampleRateHz <= 0) return { freqHz: 0, dutyPct: 0 };
  let highCount = 0;
  const risingEdges: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i] ?? 0;
    const prev = samples[i - 1] ?? 0;
    if (cur >= threshold) highCount++;
    if (i > 0 && prev < threshold && cur >= threshold) risingEdges.push(i);
  }
  const dutyPct = Math.round((highCount / samples.length) * 1000) / 10;
  if (risingEdges.length < 2) return { freqHz: 0, dutyPct };
  const span = (risingEdges[risingEdges.length - 1] ?? 0) - (risingEdges[0] ?? 0);
  const avgPeriodSamples = span / (risingEdges.length - 1);
  const freqHz = avgPeriodSamples > 0 ? Math.round((sampleRateHz / avgPeriodSamples) * 100) / 100 : 0;
  return { freqHz, dutyPct };
}

/* --------------------------------------------------- AC sweep / Bode plot */

export interface Complex {
  re: number;
  im: number;
}

export interface AcPoint {
  freqHz: number;
  mag: number;
  magDb: number;
  phaseDeg: number;
  /** True when the value was clamped/guarded (0 Hz or a non-finite response). */
  guard: boolean;
}

/** Unwrap a wrapped phase sequence (degrees) into a continuous curve. */
export function unwrapPhaseDeg(phases: number[]): number[] {
  const out = phases.slice();
  for (let i = 1; i < out.length; i++) {
    let cur = out[i] ?? 0;
    let prev = out[i - 1] ?? 0;
    let d = cur - prev;
    while (d > 180) { cur -= 360; out[i] = cur; d = cur - prev; }
    while (d < -180) { cur += 360; out[i] = cur; d = cur - prev; }
  }
  return out;
}

/**
 * Evaluate an AC response over a frequency grid. DC (0 Hz) is guarded: phase is
 * reported as 0 and a zero/non-finite magnitude is floored to `floorDb` with `guard`
 * set, so the plotter never receives NaN/Infinity.
 */
export function acSweep(
  freqsHz: number[],
  response: (freqHz: number) => Complex,
  opts: { phaseUnwrap?: boolean; floorDb?: number } = {}
): AcPoint[] {
  const floorDb = opts.floorDb ?? -400;
  const points: AcPoint[] = freqsHz.map((freqHz) => {
    let z: Complex;
    try {
      z = response(freqHz);
    } catch {
      z = { re: 0, im: 0 };
    }
    let guard = false;
    if (!z || !Number.isFinite(z.re) || !Number.isFinite(z.im)) {
      z = { re: 0, im: 0 };
      guard = true;
    }
    const mag = Math.hypot(z.re, z.im);
    if (!Number.isFinite(mag)) { guard = true; }
    if (freqHz === 0 && mag === 0) guard = true; // no phase information at DC
    const magDb = mag > 0 && Number.isFinite(mag) ? Math.max(floorDb, 20 * Math.log10(mag)) : floorDb;
    const phaseDeg = freqHz > 0 && mag > 0 ? (Math.atan2(z.im, z.re) * 180) / Math.PI : 0;
    return { freqHz, mag: Number.isFinite(mag) ? mag : 0, magDb, phaseDeg, guard };
  });
  if (opts.phaseUnwrap !== false) {
    const phases = unwrapPhaseDeg(points.map((p) => p.phaseDeg));
    return points.map((p, i) => {
      const ph = phases[i];
      return ph !== undefined && ph !== p.phaseDeg ? { ...p, phaseDeg: ph } : p;
    });
  }
  return points;
}

export interface BodeMargins {
  gainCrossoverHz: number | null;
  phaseMarginDeg: number | null;
  phaseCrossoverHz: number | null;
  gainMarginDb: number | null;
  stable: boolean | null;
}

function interpolateLogFreq(f1: number, f2: number, y1: number, y2: number, target: number): number {
  if (f1 <= 0 || f2 <= 0) return f2;
  const t = y2 === y1 ? 0 : (target - y1) / (y2 - y1);
  return Math.pow(10, Math.log10(f1) + t * (Math.log10(f2) - Math.log10(f1)));
}

/** Gain/phase margins from a Bode sweep; null when a crossover does not occur. */
export function bodeMargins(points: AcPoint[]): BodeMargins {
  const pts = points.filter((p) => p.freqHz > 0 && Number.isFinite(p.magDb) && Number.isFinite(p.phaseDeg)).sort((a, b) => a.freqHz - b.freqHz);
  let gainCrossoverHz: number | null = null;
  let phaseMarginDeg: number | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a === undefined || b === undefined) continue;
    if ((a.magDb <= 0 && b.magDb >= 0) || (a.magDb >= 0 && b.magDb <= 0)) {
      const f = interpolateLogFreq(a.freqHz, b.freqHz, a.magDb, b.magDb, 0);
      const phase = a.phaseDeg + (b.phaseDeg - a.phaseDeg) * (Math.log10(f) - Math.log10(a.freqHz)) / Math.max(1e-12, Math.log10(b.freqHz) - Math.log10(a.freqHz));
      gainCrossoverHz = f;
      phaseMarginDeg = 180 + phase;
      break;
    }
  }
  let phaseCrossoverHz: number | null = null;
  let gainMarginDb: number | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (a === undefined || b === undefined) continue;
    const da = a.phaseDeg + 180, db = b.phaseDeg + 180;
    if ((da <= 0 && db >= 0) || (da >= 0 && db <= 0)) {
      const f = interpolateLogFreq(a.freqHz, b.freqHz, da, db, 0);
      const magDb = a.magDb + (b.magDb - a.magDb) * (Math.log10(f) - Math.log10(a.freqHz)) / Math.max(1e-12, Math.log10(b.freqHz) - Math.log10(a.freqHz));
      phaseCrossoverHz = f;
      gainMarginDb = -magDb;
      break;
    }
  }
  let stable: boolean | null = null;
  if (phaseMarginDeg != null && gainMarginDb != null) stable = phaseMarginDeg > 0 && gainMarginDb > 0;
  else if (phaseMarginDeg != null) stable = phaseMarginDeg > 0;
  else if (gainMarginDb != null) stable = gainMarginDb > 0;
  return {
    gainCrossoverHz: gainCrossoverHz != null ? Math.round(gainCrossoverHz * 1000) / 1000 : null,
    phaseMarginDeg: phaseMarginDeg != null ? Math.round(phaseMarginDeg * 100) / 100 : null,
    phaseCrossoverHz: phaseCrossoverHz != null ? Math.round(phaseCrossoverHz * 1000) / 1000 : null,
    gainMarginDb: gainMarginDb != null ? Math.round(gainMarginDb * 100) / 100 : null,
    stable
  };
}

/* ------------------------------------------------------------------- FFT */

export type FftWindow = 'rect' | 'hann' | 'hamming' | 'blackman';

export interface FftResult {
  bins: number;
  re: number[];
  im: number[];
  /** One-sided amplitude spectrum (peak amplitude of a bin-centred sine). */
  magnitude: number[];
  window: FftWindow;
  coherentGain: number;
  dcRemoved: boolean;
}

function windowCoefficient(kind: FftWindow, n: number, N: number): number {
  const x = N > 1 ? (2 * Math.PI * n) / (N - 1) : 0;
  switch (kind) {
    case 'rect': return 1;
    case 'hann': return 0.5 - 0.5 * Math.cos(x);
    case 'hamming': return 0.54 - 0.46 * Math.cos(x);
    case 'blackman': return 0.42 - 0.5 * Math.cos(x) + 0.08 * Math.cos(2 * x);
    default: return assertNever(kind);
  }
}

/** Radix-2 FFT returning new arrays: the inputs are never mutated. */
function fft(reIn: readonly number[], imIn: readonly number[]): { re: number[]; im: number[] } {
  const re = reIn.slice();
  const im = imIn.slice();
  const n = re.length;
  const getRe = (i: number): number => re[i] ?? 0;
  const getIm = (i: number): number => im[i] ?? 0;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = getRe(i); re[i] = getRe(j); re[j] = t;
      t = getIm(i); im[i] = getIm(j); im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang), wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      for (let j = 0; j < len / 2; j++) {
        const uRe = getRe(i + j), uIm = getIm(i + j);
        const vRe = getRe(i + j + len / 2) * curRe - getIm(i + j + len / 2) * curIm;
        const vIm = getRe(i + j + len / 2) * curIm + getIm(i + j + len / 2) * curRe;
        re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
        re[i + j + len / 2] = uRe - vRe; im[i + j + len / 2] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
  return { re, im };
}

/**
 * Radix-2 FFT with optional DC removal and a Hann/Hamming/Blackman window.
 * Requires a power-of-two sample count. Magnitudes are amplitude-normalised.
 */
export function fftSpectrum(samples: number[], opts: { window?: FftWindow; removeDc?: boolean } = {}): FftResult {
  const N = samples.length;
  if (N < 2 || (N & (N - 1)) !== 0) throw new Error(`fftSpectrum: sample count must be a power of two (got ${N})`);
  const window = opts.window ?? 'rect';
  const removeDc = Boolean(opts.removeDc);
  const mean = removeDc ? samples.reduce((a, b) => a + b, 0) / N : 0;
  const re = new Array<number>(N);
  const im = new Array<number>(N).fill(0);
  let windowSum = 0;
  for (let n = 0; n < N; n++) {
    const w = windowCoefficient(window, n, N);
    windowSum += w;
    re[n] = ((samples[n] ?? 0) - mean) * w;
  }
  const coherentGain = windowSum / N;
  const { re: spectrumRe, im: spectrumIm } = fft(re, im);
  const magnitude = new Array<number>(N).fill(0);
  for (let k = 0; k <= N / 2; k++) {
    const amp = (k === 0 || k === N / 2 ? 1 : 2) * Math.hypot(spectrumRe[k] ?? 0, spectrumIm[k] ?? 0) / (N * Math.max(1e-12, coherentGain));
    magnitude[k] = amp;
  }
  return { bins: N, re: spectrumRe, im: spectrumIm, magnitude, window, coherentGain, dcRemoved: removeDc };
}

/** Coherent-sampling check: warns when the analysed signal does not fit a whole number of cycles. */
export function coherentSamplingWarning(sampleCount: number, signalHz: number, sampleRateHz: number): {
  cycles: number;
  nearestBin: number;
  coherent: boolean;
  warning: string | null;
} {
  const fs = Math.max(1e-9, sampleRateHz);
  const cycles = (signalHz * sampleCount) / fs;
  const nearestBin = Math.round(cycles);
  const coherent = Math.abs(cycles - nearestBin) <= 0.01;
  return {
    cycles: Math.round(cycles * 1e6) / 1e6,
    nearestBin,
    coherent,
    warning: coherent ? null : `non-coherent sampling: ${cycles.toFixed(3)} cycles in the window (nearest bin ${nearestBin}) causes spectral leakage - use a window function`
  };
}

/* --------------------------------------------------------- power analysis */

export interface PowerSample {
  t: number;
  v: number;
  i: number;
}

export interface PowerSummary {
  averageW: number;
  peakW: number;
  rmsV: number;
  rmsI: number;
  energyJ: number;
  powerFactor: number;
  durationS: number;
  periodic: boolean;
}

/** Integrate instantaneous power over a waveform window (trapezoidal), with RMS and energy. */
export function integratePower(samples: PowerSample[]): PowerSummary {
  const pts = samples.filter((s) => Number.isFinite(s.t) && Number.isFinite(s.v) && Number.isFinite(s.i)).sort((a, b) => a.t - b.t);
  if (pts.length < 2) {
    return { averageW: 0, peakW: 0, rmsV: 0, rmsI: 0, energyJ: 0, powerFactor: 0, durationS: 0, periodic: false };
  }
  let energy = 0;
  let v2 = 0;
  let i2 = 0;
  const firstPt = pts[0];
  if (firstPt === undefined) {
    return { averageW: 0, peakW: 0, rmsV: 0, rmsI: 0, energyJ: 0, powerFactor: 0, durationS: 0, periodic: false };
  }
  let peak = Math.abs(firstPt.v * firstPt.i);
  for (let k = 1; k < pts.length; k++) {
    const cur = pts[k];
    const prev = pts[k - 1];
    if (cur === undefined || prev === undefined) continue;
    const dt = cur.t - prev.t;
    if (dt <= 0) continue;
    energy += ((cur.v * cur.i + prev.v * prev.i) / 2) * dt;
    v2 += ((cur.v * cur.v + prev.v * prev.v) / 2) * dt;
    i2 += ((cur.i * cur.i + prev.i * prev.i) / 2) * dt;
    peak = Math.max(peak, Math.abs(cur.v * cur.i));
  }
  const lastPt = pts[pts.length - 1];
  const duration = lastPt !== undefined ? lastPt.t - firstPt.t : 0;
  const averageW = duration > 0 ? energy / duration : 0;
  const rmsV = duration > 0 ? Math.sqrt(v2 / duration) : 0;
  const rmsI = duration > 0 ? Math.sqrt(i2 / duration) : 0;
  const apparent = rmsV * rmsI;
  const eps = 1e-9;
  const lastSample = pts[pts.length - 1] ?? firstPt;
  const periodic = Math.abs(firstPt.v - lastSample.v) < eps * Math.max(1, Math.abs(firstPt.v))
    && Math.abs(firstPt.i - lastSample.i) < eps * Math.max(1, Math.abs(firstPt.i));
  return {
    averageW,
    peakW: peak,
    rmsV,
    rmsI,
    energyJ: energy,
    powerFactor: apparent > 0 ? averageW / apparent : 0,
    durationS: duration,
    periodic
  };
}

/* ------------------------------------------------------------ Monte Carlo */

export type MonteCarloDistribution = 'uniform' | 'gaussian';

export interface MonteCarloSweepResult {
  values: number[];
  perturbations: number[];
  min: number;
  max: number;
  mean: number;
  stdDev: number;
  seed: number;
  distribution: MonteCarloDistribution;
  tolerancePct: number;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic Monte Carlo tolerance sweep. The same seed always yields the
 * same perturbations; Gaussian samples are truncated at ±tolerance.
 */
export function monteCarloSweep(
  nominal: number,
  evaluate: (value: number) => number,
  opts: { samples?: number; tolerancePct?: number; distribution?: MonteCarloDistribution; seed?: number } = {}
): MonteCarloSweepResult {
  const samples = Math.max(1, Math.floor(opts.samples ?? 100));
  const tolerancePct = opts.tolerancePct != null && opts.tolerancePct >= 0 ? opts.tolerancePct : 5;
  const distribution = opts.distribution ?? 'uniform';
  const seed = (opts.seed ?? 42) >>> 0;
  const rand = mulberry32(seed);
  const tol = tolerancePct / 100;
  const values: number[] = [];
  const perturbations: number[] = [];
  let spare: number | null = null;
  for (let i = 0; i < samples; i++) {
    let z: number;
    if (distribution === 'gaussian') {
      if (spare != null) { z = spare; spare = null; }
      else {
        const u1 = Math.max(1e-12, rand());
        const u2 = rand();
        const r = Math.sqrt(-2 * Math.log(u1));
        z = r * Math.cos(2 * Math.PI * u2);
        spare = r * Math.sin(2 * Math.PI * u2);
      }
      z = Math.max(-3, Math.min(3, z)); // ±3σ == ±tolerance
    } else {
      z = rand() * 2 - 1;
    }
    const delta = (distribution === 'gaussian' ? z / 3 : z) * tol;
    perturbations.push(delta);
    values.push(evaluate(nominal * (1 + delta)));
  }
  const mean = values.reduce((a, b) => a + b, 0) / samples;
  const variance = values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / samples;
  return {
    values,
    perturbations,
    min: Math.min(...values),
    max: Math.max(...values),
    mean,
    stdDev: Math.sqrt(variance),
    seed,
    distribution,
    tolerancePct
  };
}

/* --------------------------------------------------------- corner analysis */

export interface Corner {
  name: string;
  temperatureC: number;
  supplyV: number;
  tolerancePct: number;
}

/** Typical/fast/slow corners across temperature, supply and component tolerance. */
export function defaultCorners(opts: { supplyV?: number; tolerancePct?: number; temperatureC?: number } = {}): Corner[] {
  const supply = opts.supplyV ?? 5;
  const tol = opts.tolerancePct ?? 5;
  const temp = opts.temperatureC ?? 25;
  return [
    { name: 'typical', temperatureC: temp, supplyV: supply, tolerancePct: 0 },
    { name: 'fast', temperatureC: -40, supplyV: supply * 1.05, tolerancePct: -tol },
    { name: 'slow', temperatureC: 125, supplyV: supply * 0.95, tolerancePct: tol },
    { name: 'hot-low', temperatureC: 125, supplyV: supply * 0.9, tolerancePct: tol },
    { name: 'cold-high', temperatureC: -40, supplyV: supply * 1.1, tolerancePct: -tol }
  ];
}

export interface CornerResult {
  corner: Corner;
  result: number;
  isMin: boolean;
  isMax: boolean;
}

/** Evaluate a metric at every corner and mark the worst-case bounds. */
export function cornerAnalysis(corners: Corner[], evaluate: (corner: Corner) => number): { results: CornerResult[]; min: CornerResult; max: CornerResult; spreadPct: number } {
  if (!corners.length) throw new Error('cornerAnalysis: at least one corner required');
  const raw = corners.map((corner) => ({ corner, result: evaluate(corner), isMin: false, isMax: false }));
  const firstCorner = raw[0];
  if (firstCorner === undefined) throw new Error('cornerAnalysis: at least one corner required');
  let min = firstCorner, max = firstCorner;
  for (const r of raw) {
    if (r.result < min.result) min = r;
    if (r.result > max.result) max = r;
  }
  min.isMin = true;
  max.isMax = true;
  const base = Math.abs(min.result) > 1e-12 ? Math.abs(min.result) : 1;
  return { results: raw, min, max, spreadPct: ((max.result - min.result) / base) * 100 };
}


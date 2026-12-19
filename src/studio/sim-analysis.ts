/* Circuit simulation & electrical analysis solvers (strict TypeScript, zero deps). */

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
    out.push(op === 'sub' ? ch1[i] - ch2[i] : op === 'add' ? ch1[i] + ch2[i] : ch1[i] * ch2[i]);
  }
  return out;
}

/** Compute PWM frequency (Hz) and duty cycle (%) from a sampled digital waveform. */
export function measurePwmSignal(samples: number[], sampleRateHz: number, threshold = 0.5): { freqHz: number; dutyPct: number } {
  if (samples.length < 2 || sampleRateHz <= 0) return { freqHz: 0, dutyPct: 0 };
  let highCount = 0;
  const risingEdges: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i] >= threshold) highCount++;
    if (i > 0 && samples[i - 1] < threshold && samples[i] >= threshold) risingEdges.push(i);
  }
  const dutyPct = Math.round((highCount / samples.length) * 1000) / 10;
  if (risingEdges.length < 2) return { freqHz: 0, dutyPct };
  const span = risingEdges[risingEdges.length - 1] - risingEdges[0];
  const avgPeriodSamples = span / (risingEdges.length - 1);
  const freqHz = avgPeriodSamples > 0 ? Math.round((sampleRateHz / avgPeriodSamples) * 100) / 100 : 0;
  return { freqHz, dutyPct };
}

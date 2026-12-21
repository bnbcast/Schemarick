/* Bench instrument models, thermal/battery/solar physics & deterministic replay RNG (strict TS, zero deps). */

import { assertNever } from './invariants.ts';

/** Map component power ratio (watts / ratedWatts) to a thermal heatmap hex color (blue -> amber -> red). */
export function componentPowerColor(watts: number, ratedWatts: number): { ratio: number; color: string; overLimit: boolean } {
  const safeW = Number.isFinite(watts) ? Math.max(0, watts) : 0;
  const safeRated = Number.isFinite(ratedWatts) ? Math.max(1e-6, ratedWatts) : 1;
  const ratio = Math.max(0, safeW / safeRated);
  const overLimit = ratio > 1;
  const color =
    ratio < 0.25 ? '#22c55e' :
    ratio < 0.6 ? '#eab308' :
    ratio <= 1.0 ? '#f97316' :
    '#ef4444';
  return { ratio: Math.round(ratio * 1000) / 1000, color, overLimit };
}

/** Estimate loaded terminal voltage of a battery given state-of-charge (0..1), load current (A), and internal resistance (Ohm). */
export function batteryLoadedVoltage(
  soc01: number,
  loadCurrentA: number,
  internalROhm = 0.25,
  nominalFullV = 4.2,
  nominalEmptyV = 3.0
): number {
  const s = Math.max(0, Math.min(1, soc01));
  // Smooth S-curve approximation of open-circuit voltage
  const ocv = nominalEmptyV + (nominalFullV - nominalEmptyV) * (0.15 * s + 0.85 * Math.sqrt(s));
  return Math.max(0, Math.round((ocv - loadCurrentA * internalROhm) * 1000) / 1000);
}

/** Approximate solar cell output current (A) on an I-V curve for a given irradiance (0..1000 W/m²). */
export function solarCellCurrentA(
  voltageV: number,
  irradianceWm2: number,
  iscAt1000 = 0.5,
  vocV = 6.0
): number {
  const irr = Math.max(0, irradianceWm2) / 1000;
  const il = iscAt1000 * irr;
  if (voltageV >= vocV || il <= 0) return 0;
  const ratio = Math.max(0, voltageV / Math.max(0.01, vocV));
  return Math.max(0, Math.round(il * (1 - Math.pow(ratio, 6)) * 10000) / 10000);
}

/** Compute RC capacitor voltage at time `tSec` charging from `v0` toward `vTarget`. */
export function rcChargeVoltage(v0: number, vTarget: number, rOhm: number, cFarad: number, tSec: number): number {
  const tau = Math.max(1e-18, rOhm * cFarad);
  const v = vTarget + (v0 - vTarget) * Math.exp(-Math.max(0, tSec) / tau);
  return Math.round(v * 10000) / 10000;
}

/** Compute LC tank resonant frequency (Hz) and unloaded Q-factor given series resistance. */
export function lcTankResonance(inductanceH: number, capacitanceF: number, seriesROhm = 1): {
  f0Hz: number;
  reactanceOhm: number;
  qFactor: number;
} {
  const l = Math.max(1e-15, inductanceH);
  const c = Math.max(1e-15, capacitanceF);
  const f0Hz = 1 / (2 * Math.PI * Math.sqrt(l * c));
  const reactanceOhm = Math.sqrt(l / c);
  const qFactor = reactanceOhm / Math.max(1e-6, seriesROhm);
  return {
    f0Hz: Math.round(f0Hz * 100) / 100,
    reactanceOhm: Math.round(reactanceOhm * 100) / 100,
    qFactor: Math.round(qFactor * 100) / 100
  };
}

/** Detect dangerous H-bridge shoot-through (both high-side and low-side switches on the same leg conducting). */
export function detectHBridgeShootThrough(legs: { leftHigh: boolean; leftLow: boolean; rightHigh: boolean; rightLow: boolean }): {
  fault: boolean;
  legs: Array<'left' | 'right'>;
} {
  const bad: Array<'left' | 'right'> = [];
  if (legs.leftHigh && legs.leftLow) bad.push('left');
  if (legs.rightHigh && legs.rightLow) bad.push('right');
  return { fault: bad.length > 0, legs: bad };
}

/** Quantize an analog voltage into an N-bit ADC code and return the quantization error (V). */
export function quantizeAdcSample(voltageV: number, vRefV = 5.0, bits = 10): { code: number; quantizedV: number; errorV: number } {
  const safeBits = Number.isFinite(bits) ? Math.max(1, Math.min(24, Math.floor(bits))) : 10;
  const safeRef = Number.isFinite(vRefV) ? Math.max(1e-6, vRefV) : 5.0;
  const safeV = Number.isFinite(voltageV) ? voltageV : 0;
  const maxCode = (1 << safeBits) - 1;
  const clamped = Math.max(0, Math.min(safeRef, safeV));
  const code = Math.round((clamped / safeRef) * maxCode);
  const quantizedV = (code / maxCode) * safeRef;
  return {
    code,
    quantizedV: Math.round(quantizedV * 10000) / 10000,
    errorV: Math.round((safeV - quantizedV) * 10000) / 10000
  };
}

type WaveformType = 'sine' | 'square' | 'tri' | 'saw';

/** Sample a bench function generator waveform at time `tSec`. */
export function sampleFunctionGenerator(
  type: WaveformType,
  tSec: number,
  freqHz: number,
  amplitude = 1,
  offset = 0
): number {
  const phase = (tSec * freqHz) % 1;
  const p = phase < 0 ? phase + 1 : phase;
  let raw = 0;
  switch (type) {
    case 'sine': raw = Math.sin(p * 2 * Math.PI); break;
    case 'square': raw = p < 0.5 ? 1 : -1; break;
    case 'tri': raw = p < 0.5 ? -1 + 4 * p : 3 - 4 * p; break;
    case 'saw': raw = -1 + 2 * p; break;
    default: assertNever(type);
  }
  return offset + amplitude * raw;
}

/** Solve bench power supply output under constant-voltage (CV) vs constant-current (CC) limit. */
export function solveBenchPowerSupply(setVoltageV: number, currentLimitA: number, loadROhm: number): {
  mode: 'CV' | 'CC';
  outVoltageV: number;
  outCurrentA: number;
  powerW: number;
} {
  const r = Math.max(1e-6, loadROhm);
  const idealI = setVoltageV / r;
  if (idealI <= currentLimitA) {
    return {
      mode: 'CV',
      outVoltageV: Math.round(setVoltageV * 1000) / 1000,
      outCurrentA: Math.round(idealI * 1000) / 1000,
      powerW: Math.round(setVoltageV * idealI * 1000) / 1000
    };
  }
  const outV = currentLimitA * r;
  return {
    mode: 'CC',
    outVoltageV: Math.round(outV * 1000) / 1000,
    outCurrentA: Math.round(currentLimitA * 1000) / 1000,
    powerW: Math.round(outV * currentLimitA * 1000) / 1000
  };
}

/** Deterministic seeded PRNG for reproducible simulation replay. */
export class SeededReplayRng {
  private state: number;
  private readonly initialSeed: number;

  constructor(seed = 1) {
    this.initialSeed = seed >>> 0;
    this.state = this.initialSeed;
  }

  reset(): void {
    this.state = this.initialSeed;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

/* ------------------------------------------------- scope ring buffer */

export interface ScopeSample {
  value: number;
  trigger: boolean;
}

export interface RingBufferStats {
  length: number;
  capacity: number;
  dropped: number;
  triggerMarkers: number;
  forcedTriggerDrops: number;
}

/**
 * Fixed-capacity oscilloscope/logic-analyzer buffer. Overflow drops the oldest
 * non-trigger sample first, so trigger markers survive any amount of incoming data.
 * Memory is bounded by `capacity` regardless of run length.
 */
export class ScopeRingBuffer {
  readonly capacity: number;
  private items: ScopeSample[] = [];
  private dropped = 0;
  private forcedTriggerDrops = 0;

  constructor(capacity: number) {
    this.capacity = Math.max(1, Math.floor(Number.isFinite(capacity) ? capacity : 1));
  }

  push(value: number, trigger = false): void {
    this.items.push({ value: Number.isFinite(value) ? value : 0, trigger: Boolean(trigger) });
    while (this.items.length > this.capacity) {
      let idx = -1;
      for (let i = 0; i < this.items.length; i++) {
        const item = this.items[i];
        if (item && !item.trigger) { idx = i; break; }
      }
      if (idx < 0) {
        idx = 0;
        this.forcedTriggerDrops++;
      }
      this.items.splice(idx, 1);
      this.dropped++;
    }
  }

  pushMany(values: number[], triggerAt: number[] = []): void {
    const trig = new Set(triggerAt);
    values.forEach((v, i) => this.push(v, trig.has(i)));
  }

  toArray(): number[] { return this.items.map((s) => s.value); }

  latest(n = 1): number[] {
    return this.items.slice(Math.max(0, this.items.length - Math.max(0, Math.floor(n)))).map((s) => s.value);
  }

  triggerIndices(): number[] {
    const out: number[] = [];
    this.items.forEach((s, i) => { if (s.trigger) out.push(i); });
    return out;
  }

  triggerCount(): number { return this.items.reduce((n, s) => n + (s.trigger ? 1 : 0), 0); }

  stats(): RingBufferStats {
    return { length: this.items.length, capacity: this.capacity, dropped: this.dropped, triggerMarkers: this.triggerCount(), forcedTriggerDrops: this.forcedTriggerDrops };
  }

  clear(): void {
    this.items = [];
    this.dropped = 0;
    this.forcedTriggerDrops = 0;
  }
}

/* ----------------------------------------------------- ADC / DAC models */

export interface AdcConversion {
  code: number;
  quantizedV: number;
  errorV: number;
  lsbV: number;
  clipped: 'none' | 'low' | 'high';
}

/** Full ADC transfer function: reference validation, clipping flags and quantization error. */
export function adcConvert(voltageV: number, bits = 10, vRefV = 5): AdcConversion {
  const b = Math.max(1, Math.min(24, Math.floor(Number.isFinite(bits) ? bits : 10)));
  const vRef = Number.isFinite(vRefV) && vRefV > 0 ? vRefV : 5;
  const maxCode = Math.pow(2, b) - 1;
  const lsbV = vRef / maxCode;
  const raw = Number.isFinite(voltageV) ? voltageV : 0;
  const clipped: 'none' | 'low' | 'high' = raw < 0 ? 'low' : raw > vRef ? 'high' : 'none';
  const clamped = Math.max(0, Math.min(vRef, raw));
  const code = Math.round((clamped / vRef) * maxCode);
  const quantizedV = (code / maxCode) * vRef;
  return { code, quantizedV, errorV: raw - quantizedV, lsbV, clipped };
}

/** DAC transfer function: code → output voltage with code clamping. */
export function dacConvert(code: number, bits = 10, vRefV = 5): { code: number; voltageV: number; lsbV: number } {
  const b = Math.max(1, Math.min(24, Math.floor(Number.isFinite(bits) ? bits : 10)));
  const vRef = Number.isFinite(vRefV) && vRefV > 0 ? vRefV : 5;
  const maxCode = Math.pow(2, b) - 1;
  const c = Math.max(0, Math.min(maxCode, Math.round(Number.isFinite(code) ? code : 0)));
  return { code: c, voltageV: (c / maxCode) * vRef, lsbV: vRef / maxCode };
}

/** Sample an analog signal at a fixed rate (returns raw held samples before quantization). */
export function sampleAnalogSequence(signal: (tSec: number) => number, sampleRateHz: number, count: number, opts: { t0Sec?: number } = {}): number[] {
  const fs = Number.isFinite(sampleRateHz) && sampleRateHz > 0 ? sampleRateHz : 1;
  const n = Math.max(0, Math.floor(count));
  const t0 = opts.t0Sec ?? 0;
  return Array.from({ length: n }, (_, i) => signal(t0 + i / fs));
}

/* ------------------------------------------------------ SI readouts */

const SI_PREFIXES: Array<{ exp: number; prefix: string }> = [
  { exp: 9, prefix: 'G' }, { exp: 6, prefix: 'M' }, { exp: 3, prefix: 'k' },
  { exp: 0, prefix: '' }, { exp: -3, prefix: 'm' }, { exp: -6, prefix: 'µ' },
  { exp: -9, prefix: 'n' }, { exp: -12, prefix: 'p' }, { exp: -15, prefix: 'f' }
];

/** Format a value with an SI prefix and unit, e.g. 0.00047 V → "470 µV". */
export function formatSiValue(value: number, unit = '', opts: { sigFigs?: number; space?: boolean } = {}): string {
  const sig = Math.max(1, Math.min(9, Math.floor(opts.sigFigs ?? 3)));
  const sep = opts.space === false ? '' : ' ';
  const suffix = unit ? sep + unit : '';
  if (Number.isNaN(value)) return 'NaN' + suffix;
  if (!Number.isFinite(value)) return (value > 0 ? '∞' : '−∞') + suffix;
  if (value === 0) return '0' + suffix;
  const abs = Math.abs(value);
  let chosen: { exp: number; prefix: string } = SI_PREFIXES[SI_PREFIXES.length - 1] ?? { exp: 0, prefix: '' };
  for (const p of SI_PREFIXES) {
    if (abs >= Math.pow(10, p.exp)) { chosen = p; break; }
  }
  const scaled = value / Math.pow(10, chosen.exp);
  const rounded = Number(scaled.toPrecision(sig));
  if (!unit) return `${rounded}${chosen.prefix}`;
  return opts.space === false ? `${rounded}${chosen.prefix}${unit}` : `${rounded} ${chosen.prefix}${unit}`;
}

export interface ScopeScaleInput {
  sampleRateHz: number;
  samplesPerDiv: number;
  voltsPerDiv: number;
  zoom?: number;
  paused?: boolean;
}

export interface ScopeScaleReadout {
  timePerDivSec: number;
  voltsPerDivV: number;
  timeLabel: string;
  voltsLabel: string;
  paused: boolean;
}

/** Timebase / vertical scale readout in SI units; zoom scales time only, pause freezes the label. */
export function scopeScaleReadout(input: ScopeScaleInput): ScopeScaleReadout {
  const fs = Number.isFinite(input.sampleRateHz) && input.sampleRateHz > 0 ? input.sampleRateHz : 1;
  const spd = Number.isFinite(input.samplesPerDiv) && input.samplesPerDiv > 0 ? input.samplesPerDiv : 1;
  const zoom = Number.isFinite(input.zoom) && (input.zoom as number) > 0 ? (input.zoom as number) : 1;
  const vpd = Number.isFinite(input.voltsPerDiv) && input.voltsPerDiv > 0 ? input.voltsPerDiv : 1;
  const timePerDivSec = spd / fs / zoom;
  return {
    timePerDivSec,
    voltsPerDivV: vpd,
    timeLabel: formatSiValue(timePerDivSec, 's') + '/div',
    voltsLabel: formatSiValue(vpd, 'V') + '/div',
    paused: Boolean(input.paused)
  };
}

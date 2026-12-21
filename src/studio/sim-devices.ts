/* Semiconductor & instrument device models: diode/BJT/MOSFET with SPICE limiters and
   region classification, op-amp macromodel (GBW/slew/offset/clipping), capacitor ESR/ESL,
   thermal & shot noise densities, safe-operating-area flags and SPICE .model/.subckt
   parameter bounds. Pure TypeScript, zero dependencies. */

const BOLTZMANN = 1.380649e-23;
const ELECTRON_CHARGE = 1.602176634e-19;

/** Thermal voltage kT/q at a given temperature. */
export function thermalVoltage(tempK = 300.15): number {
  const t = Number.isFinite(tempK) && tempK > 0 ? tempK : 300.15;
  return (BOLTZMANN * t) / ELECTRON_CHARGE;
}

/* ------------------------------------------------------------------ diode */

export interface DiodeParams {
  /** Saturation current (A). */
  is: number;
  /** Ideality factor. */
  n: number;
  /** Temperature (K). */
  temperatureK: number;
  /** Series resistance (Ω), informational for region checks. */
  rs?: number;
}

export const DEFAULT_DIODE: DiodeParams = { is: 1e-12, n: 1.7, temperatureK: 300.15 };

const EXP_MAX = 40; // exp() argument cap keeps the model finite while limiting kicks in

/** Shockley diode current with a numerically safe exponential. */
export function diodeCurrent(vd: number, p: DiodeParams = DEFAULT_DIODE): number {
  const vt = thermalVoltage(p.temperatureK);
  const n = p.n > 0 ? p.n : 1;
  const is = p.is > 0 ? p.is : 1e-12;
  const arg = Math.max(-EXP_MAX, Math.min(EXP_MAX, vd / (n * vt)));
  return is * (Math.exp(arg) - 1);
}

/** Small-signal conductance dI/dV at the operating point. */
export function diodeConductance(vd: number, p: DiodeParams = DEFAULT_DIODE): number {
  const vt = thermalVoltage(p.temperatureK);
  const n = p.n > 0 ? p.n : 1;
  const is = p.is > 0 ? p.is : 1e-12;
  const arg = Math.max(-EXP_MAX, Math.min(EXP_MAX, vd / (n * vt)));
  return (is / (n * vt)) * Math.exp(arg);
}

/** Critical voltage where the Newton step would jump the exponential knee. */
export function diodeVcrit(p: DiodeParams = DEFAULT_DIODE): number {
  const vt = thermalVoltage(p.temperatureK);
  const is = p.is > 0 ? p.is : 1e-12;
  return vt * Math.log(vt / (Math.SQRT2 * is));
}

/**
 * SPICE pn-junction voltage limiter: never let a Newton step jump more than ~2·Vt
 * across the exponential knee. Returns the limited voltage.
 */
export function pnjlim(vnew: number, vold: number, vt: number, vcrit: number): number {
  if (!(vnew > vcrit) || Math.abs(vnew - vold) <= 2 * vt) return vnew;
  if (vold > 0) {
    const arg = 1 + (vnew - vold) / vt;
    return arg > 0 ? vold + vt * Math.log(arg) : vcrit;
  }
  return vt * Math.log(Math.max(vnew, 1e-30) / vt);
}

/** Diode evaluation with pnjlim applied; `limited` reports whether the step was clamped. */
export function diodeNewton(vnew: number, vold: number, p: DiodeParams = DEFAULT_DIODE): {
  v: number;
  i: number;
  g: number;
  limited: boolean;
} {
  const vt = thermalVoltage(p.temperatureK);
  const v = pnjlim(vnew, vold, vt, diodeVcrit(p));
  return { v, i: diodeCurrent(v, p), g: diodeConductance(v, p), limited: v !== vnew };
}

/* -------------------------------------------------------------------- BJT */

export interface BjtParams {
  npn: boolean;
  /** Saturation current (A). */
  is: number;
  /** Forward beta. */
  betaF: number;
  /** Reverse beta. */
  betaR?: number;
  temperatureK: number;
  /** Early voltage (V), 0 disables output conductance. */
  vaf?: number;
  /** Collector-emitter breakdown voltage (V). */
  breakdownVce?: number;
  /** Base-emitter voltage treated as "junction on" for region labels. */
  onVoltageV?: number;
}

export const DEFAULT_BJT: BjtParams = { npn: true, is: 1e-14, betaF: 100, betaR: 1, temperatureK: 300.15, vaf: 0, breakdownVce: 40, onVoltageV: 0.5 };

/** Ebers-Moll terminal currents for a BJT at (vbe, vbc). */
export function bjtCurrents(vbe: number, vbc: number, p: BjtParams = DEFAULT_BJT): { ic: number; ib: number; ie: number; iF: number; iR: number } {
  const vt = thermalVoltage(p.temperatureK);
  const is = p.is > 0 ? p.is : 1e-14;
  const bf = p.betaF > 0 ? p.betaF : 100;
  const br = p.betaR && p.betaR > 0 ? p.betaR : 1;
  const argF = Math.max(-EXP_MAX, Math.min(EXP_MAX, vbe / vt));
  const argR = Math.max(-EXP_MAX, Math.min(EXP_MAX, vbc / vt));
  const iF = is * (Math.exp(argF) - 1);
  const iR = is * (Math.exp(argR) - 1);
  const ic = iF - iR - iR / br;
  const ib = iF / bf + iR / br;
  const ie = -(ic + ib);
  return { ic, ib, ie, iF, iR };
}

export type BjtRegion = 'cutoff' | 'forward-active' | 'reverse-active' | 'saturation' | 'breakdown';

/** Classify the BJT operating region from terminal voltages. */
export function classifyBjtRegion(vbeRaw: number, vbcRaw: number, p: BjtParams = DEFAULT_BJT): BjtRegion {
  const vbe = p.npn ? vbeRaw : -vbeRaw;
  const vbc = p.npn ? vbcRaw : -vbcRaw;
  const vce = vbe - vbc;
  if (p.breakdownVce != null && p.breakdownVce > 0 && vce > p.breakdownVce) return 'breakdown';
  const von = p.onVoltageV ?? 0.5;
  const beOn = vbe > von;
  const bcOn = vbc > von;
  if (beOn && bcOn) return 'saturation';
  if (beOn) return 'forward-active';
  if (bcOn) return 'reverse-active';
  return 'cutoff';
}

/* ---------------------------------------------------------------- MOSFET */

export interface MosfetParams {
  pmos: boolean;
  vth: number;
  kp: number;
  lambda: number;
  /** Drain-source breakdown voltage (V). */
  breakdownVds?: number;
  /** Maximum gate-source voltage (V). */
  maxVgs?: number;
}

export const DEFAULT_MOSFET: MosfetParams = { pmos: false, vth: 1.8, kp: 0.05, lambda: 0.01, breakdownVds: 20, maxVgs: 20 };

export type MosfetRegion = 'cutoff' | 'triode' | 'saturation' | 'breakdown';

/** Classify the MOSFET operating region (Level-1 Shichman-Hodges). */
export function classifyMosfetRegion(vgsRaw: number, vdsRaw: number, p: MosfetParams = DEFAULT_MOSFET): MosfetRegion {
  const s = p.pmos ? -1 : 1;
  const vgs = s * vgsRaw;
  const vds = s * vdsRaw;
  if ((p.breakdownVds != null && vds > p.breakdownVds) || (p.maxVgs != null && Math.abs(vgs) > p.maxVgs)) return 'breakdown';
  const vov = vgs - p.vth;
  if (vov <= 0) return 'cutoff';
  return vds < vov ? 'triode' : 'saturation';
}

/**
 * SPICE FET limiter: clamps gate-source voltage steps around the threshold so
 * Newton cannot jump across the square-law knee. Simplified from SPICE3 fetlim.
 */
export function fetlim(vnew: number, vold: number, vto: number): number {
  const vtsthi = Math.abs(2 * (vold - vto)) + 2;
  const vtstlo = Math.abs(vold - vto) + 1;
  const vtox = vto + 3.5;
  const delv = vnew - vold;
  if (vold >= vto) {
    if (vold >= vtox) {
      if (delv <= 0) {
        if (vnew >= vtox) {
          if (-delv > vtstlo) return vold - vtstlo;
        } else {
          return Math.max(vnew, vto + 2);
        }
      } else if (delv >= vtsthi) {
        return vold + vtsthi;
      }
    } else if (delv <= 0) {
      if (-delv > vtsthi) return vold - vtsthi;
    } else {
      return Math.min(vnew, vto + 4);
    }
  } else if (delv <= 0) {
    if (-delv > vtsthi) return vold - vtsthi;
  } else if (vnew <= vto) {
    if (delv > vtstlo) return vold + vtstlo;
  } else {
    return Math.max(vnew, vto - 2);
  }
  return vnew;
}

/* ----------------------------------------------------------------- op-amp */

export interface OpAmpParams {
  /** Open-loop DC gain. */
  gain: number;
  /** Gain-bandwidth product (Hz). */
  gbwHz: number;
  /** Slew rate (V/µs). */
  slewVPerUs: number;
  /** Input offset voltage (V). */
  offsetV: number;
  /** Positive rail (V). */
  vPosRail: number;
  /** Negative rail (V). */
  vNegRail: number;
  /** Output headroom below each rail (V). */
  headroomV: number;
}

export const DEFAULT_OPAMP: OpAmpParams = { gain: 1e5, gbwHz: 1e6, slewVPerUs: 0.5, offsetV: 0, vPosRail: 5, vNegRail: 0, headroomV: 0.05 };

/** Op-amp macromodel with a single dominant pole, slew limiting, offset and rail clipping. */
export class OpAmpModel {
  readonly params: OpAmpParams;
  out = 0;
  clipped = false;
  slewing = false;
  saturated = false;

  constructor(partial: Partial<OpAmpParams> = {}) {
    const d = DEFAULT_OPAMP;
    this.params = {
      gain: partial.gain != null && partial.gain > 0 ? partial.gain : d.gain,
      gbwHz: partial.gbwHz != null && partial.gbwHz > 0 ? partial.gbwHz : d.gbwHz,
      slewVPerUs: partial.slewVPerUs != null && partial.slewVPerUs >= 0 ? partial.slewVPerUs : d.slewVPerUs,
      offsetV: Number.isFinite(partial.offsetV) ? (partial.offsetV as number) : d.offsetV,
      vPosRail: Number.isFinite(partial.vPosRail) ? (partial.vPosRail as number) : d.vPosRail,
      vNegRail: Number.isFinite(partial.vNegRail) ? (partial.vNegRail as number) : d.vNegRail,
      headroomV: partial.headroomV != null && partial.headroomV >= 0 ? partial.headroomV : d.headroomV
    };
  }

  reset(): void {
    this.out = 0;
    this.clipped = false;
    this.slewing = false;
    this.saturated = false;
  }

  /** Advance one timestep; returns the new output and the active limit flags. */
  step(vp: number, vn: number, dtSec: number): { out: number; clipped: boolean; slewing: boolean; saturated: boolean } {
    const p = this.params;
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const hi = p.vPosRail - p.headroomV;
    const lo = p.vNegRail + p.headroomV;
    const ideal = p.gain * (vp - vn + p.offsetV);
    const target = Math.max(lo, Math.min(hi, ideal));
    this.saturated = ideal > hi || ideal < lo;
    const poleHz = p.gbwHz / p.gain;
    const tau = 1 / (2 * Math.PI * Math.max(1e-12, poleHz));
    const alpha = dt > 0 ? 1 - Math.exp(-dt / tau) : 0;
    let next = this.out + (target - this.out) * alpha;
    const maxDelta = p.slewVPerUs * 1e6 * dt;
    this.slewing = false;
    if (maxDelta > 0 && Math.abs(next - this.out) > maxDelta) {
      next = this.out + Math.sign(next - this.out) * maxDelta;
      this.slewing = true;
    }
    this.out = Math.max(lo, Math.min(hi, next));
    this.clipped = this.saturated || this.out >= hi - 1e-12 || this.out <= lo + 1e-12;
    return { out: this.out, clipped: this.clipped, slewing: this.slewing, saturated: this.saturated };
  }

  /** Open-loop magnitude at a frequency (single-pole roll-off). */
  acGain(freqHz: number): number {
    const p = this.params;
    const poleHz = p.gbwHz / p.gain;
    const f = Math.max(0, Number.isFinite(freqHz) ? freqHz : 0);
    return p.gain / Math.sqrt(1 + (f / poleHz) * (f / poleHz));
  }
}

/** Closed-loop −3 dB bandwidth of a feedback amplifier with a given noise gain. */
export function opAmpClosedLoopBandwidth(gbwHz: number, noiseGain: number): number {
  return Math.max(0, gbwHz) / Math.max(1e-12, Math.abs(noiseGain));
}

/** Maximum full-power output frequency before the slew rate distorts a sine (Hz). */
export function opAmpFullPowerBandwidth(vPeakV: number, slewVPerUs: number): number {
  if (!(vPeakV > 0) || !(slewVPerUs > 0)) return 0;
  return (slewVPerUs * 1e6) / (2 * Math.PI * vPeakV);
}

/* ----------------------------------------------------------- ESR / ESL */

export interface CapacitorParasitics {
  esrOhm: number;
  eslHenry: number;
}

export interface CapacitorImpedance {
  real: number;
  imag: number;
  magnitude: number;
  selfResonantHz: number;
}

/** Complex impedance of a real capacitor: ESR + jωESL + 1/(jωC). */
export function capacitorImpedance(freqHz: number, cFarad: number, p: Partial<CapacitorParasitics> = {}): CapacitorImpedance {
  const c = Math.max(1e-18, Number.isFinite(cFarad) ? cFarad : 1e-18);
  const esr = Math.max(0, Number.isFinite(p.esrOhm) ? (p.esrOhm as number) : 0);
  const esl = Math.max(0, Number.isFinite(p.eslHenry) ? (p.eslHenry as number) : 0);
  const selfResonantHz = esl > 0 ? 1 / (2 * Math.PI * Math.sqrt(esl * c)) : Infinity;
  const w = 2 * Math.PI * freqHz;
  if (!(w > 0)) return { real: esr, imag: 0, magnitude: Number.POSITIVE_INFINITY, selfResonantHz };
  const imag = w * esl - 1 / (w * c);
  return { real: esr, imag, magnitude: Math.hypot(esr, imag), selfResonantHz };
}

/** Effective capacitance seen at a frequency (from the imaginary part of Z). */
export function capacitorEffectiveFarad(freqHz: number, cFarad: number, p: Partial<CapacitorParasitics> = {}): number {
  const z = capacitorImpedance(freqHz, cFarad, p);
  const w = 2 * Math.PI * freqHz;
  if (!(w > 0) || z.imag === 0) return cFarad;
  return -1 / (w * z.imag);
}

/* ----------------------------------------------------------------- noise */

/** Resistor thermal voltage noise density √(4kTR) in V/√Hz. */
export function thermalNoiseDensityVPerSqrtHz(rOhm: number, tempK = 300.15): number {
  const r = Math.max(0, Number.isFinite(rOhm) ? rOhm : 0);
  const t = Number.isFinite(tempK) && tempK > 0 ? tempK : 300.15;
  return Math.sqrt(4 * BOLTZMANN * t * r);
}

/** Resistor thermal current noise density √(4kT/R) in A/√Hz. */
export function thermalNoiseDensityAPerSqrtHz(rOhm: number, tempK = 300.15): number {
  const r = Math.max(1e-18, Number.isFinite(rOhm) ? rOhm : 1e-18);
  return thermalNoiseDensityVPerSqrtHz(r, tempK) / r;
}

/** Shot noise current density √(2qI) in A/√Hz. */
export function shotNoiseDensityAPerSqrtHz(currentA: number): number {
  const i = Math.abs(Number.isFinite(currentA) ? currentA : 0);
  return Math.sqrt(2 * ELECTRON_CHARGE * i);
}

/** Integrated RMS noise over a bandwidth: density · √BW. */
export function integratedNoiseRms(density: number, bandwidthHz: number): number {
  return (Number.isFinite(density) ? density : 0) * Math.sqrt(Math.max(0, bandwidthHz));
}

/* ------------------------------------------------------------------- SOA */

export interface SoaRatings {
  maxVoltageV: number;
  maxCurrentA: number;
  maxPowerW: number;
  maxJunctionC: number;
  /** Junction-to-ambient thermal resistance, °C/W. */
  thetaJaCPerW?: number;
}

export interface SoaFlags {
  voltage: boolean;
  current: boolean;
  power: boolean;
  temperature: boolean;
  any: boolean;
  messages: string[];
  junctionC: number;
  powerW: number;
}

/** Live safe-operating-area check for a component at one simulation step. */
export function checkSoa(
  op: { voltageV: number; currentA: number; ambientC?: number; thetaJaCPerW?: number; powerW?: number },
  ratings: SoaRatings
): SoaFlags {
  const v = Math.abs(Number.isFinite(op.voltageV) ? op.voltageV : 0);
  const i = Math.abs(Number.isFinite(op.currentA) ? op.currentA : 0);
  const power = Math.abs(Number.isFinite(op.powerW) ? (op.powerW as number) : v * i);
  const theta = Math.max(0, Number.isFinite(op.thetaJaCPerW) ? (op.thetaJaCPerW as number) : (ratings.thetaJaCPerW ?? 0));
  const ambient = Number.isFinite(op.ambientC) ? (op.ambientC as number) : 25;
  const junctionC = ambient + power * theta;
  const voltage = v > ratings.maxVoltageV;
  const current = i > ratings.maxCurrentA;
  const powerOver = power > ratings.maxPowerW;
  const temperature = junctionC > ratings.maxJunctionC;
  const messages: string[] = [];
  if (voltage) messages.push(`voltage ${v.toFixed(3)} V exceeds ${ratings.maxVoltageV} V`);
  if (current) messages.push(`current ${i.toFixed(3)} A exceeds ${ratings.maxCurrentA} A`);
  if (powerOver) messages.push(`power ${power.toFixed(3)} W exceeds ${ratings.maxPowerW} W`);
  if (temperature) messages.push(`junction ${junctionC.toFixed(1)} °C exceeds ${ratings.maxJunctionC} °C`);
  return { voltage, current, power: powerOver, temperature, any: voltage || current || powerOver || temperature, messages, junctionC, powerW: power };
}

/** Accumulates worst-case SOA stress over a simulation run and flags violations live. */
export class SoaMonitor {
  readonly ratings: SoaRatings;
  worst: SoaFlags | null = null;
  violations = 0;

  constructor(ratings: SoaRatings) {
    this.ratings = ratings;
  }

  update(op: Parameters<typeof checkSoa>[0]): SoaFlags {
    const flags = checkSoa(op, this.ratings);
    if (flags.any) this.violations++;
    if (!this.worst || flags.powerW > this.worst.powerW || flags.junctionC > this.worst.junctionC) this.worst = flags;
    return flags;
  }

  reset(): void {
    this.worst = null;
    this.violations = 0;
  }
}

/* ---------------------------------------------------- SPICE model bounds */

export const SPICE_MODEL_LIMITS: Record<string, { min: number; max: number }> = {
  is: { min: 1e-30, max: 1 },
  n: { min: 0.1, max: 10 },
  rs: { min: 0, max: 1e12 },
  rb: { min: 0, max: 1e12 },
  rc: { min: 0, max: 1e12 },
  cjo: { min: 0, max: 10 },
  cj: { min: 0, max: 10 },
  tt: { min: 0, max: 1e6 },
  vj: { min: 0.1, max: 10 },
  m: { min: 0, max: 1 },
  eg: { min: 0.1, max: 5 },
  xti: { min: -10, max: 10 },
  bf: { min: 1e-3, max: 1e6 },
  br: { min: 1e-3, max: 1e6 },
  vaf: { min: 0, max: 1e6 },
  vto: { min: -100, max: 100 },
  vth: { min: -100, max: 100 },
  kp: { min: 1e-12, max: 1e3 },
  lambda: { min: 0, max: 1 },
  tox: { min: 0, max: 1e-4 },
  cbd: { min: 0, max: 10 },
  cbs: { min: 0, max: 10 },
  pb: { min: 0, max: 10 },
  rsh: { min: 0, max: 1e12 }
};

export interface SpiceModelParse {
  name: string;
  type: string;
  params: Record<string, number | string>;
}

/** Parse a SPICE numeric literal with engineering suffixes (1k, 2.5n, 10meg, 4u7). */
export function parseSpiceNumber(raw: string): number | null {
  const s = String(raw).trim().toLowerCase();
  if (!s) return null;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(.*)$/.exec(s);
  if (!m) return null;
  const base = Number(m[1]);
  if (!Number.isFinite(base)) return null;
  const suffix = m[2];
  if (suffix && !/^[a-z][a-z0-9]*$/.test(suffix)) return null;
  const scales: Record<string, number> = { t: 1e12, g: 1e9, meg: 1e6, k: 1e3, m: 1e-3, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
  if (!suffix) return base;
  if (suffix.startsWith('meg')) return base * 1e6;
  const first = suffix[0];
  if (first === undefined) return base;
  const scale = scales[first];
  if (scale == null) return base;
  // SPICE allows the suffix as an infix decimal point: 4u7 = 4.7 µ.
  const mantissa = m[1] ?? '';
  if (suffix.length > 1 && /\d/.test(suffix.slice(1)) && !mantissa.includes('.')) {
    const combined = Number(`${mantissa}.${suffix.slice(1)}`);
    if (Number.isFinite(combined)) return combined * scale;
  }
  return base * scale;
}

/** Parse a `.model NAME TYPE(param=value ...)` line. */
export function parseSpiceModelLine(line: string): SpiceModelParse | null {
  const m = /^\s*\.model\s+(\S+)\s+(\S+)\s*(?:\((.*)\))?\s*$/i.exec(line);
  if (!m) return null;
  const params: Record<string, number | string> = {};
  (m[3] ?? '').split(/\s+/).filter(Boolean).forEach((tok) => {
    const kv = /^([A-Za-z][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(tok);
    if (!kv) return;
    const key = kv[1];
    const rawValue = kv[2];
    if (key === undefined || rawValue === undefined) return;
    const raw = rawValue.trim();
    const num = parseSpiceNumber(raw);
    params[key.toLowerCase()] = num != null ? num : raw.toLowerCase();
  });
  const name = m[1];
  const type = m[2];
  if (name === undefined || type === undefined) return null;
  return { name, type: type.toUpperCase(), params };
}

export interface SpiceValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Validate model parameter bounds before the solver stamps the device. */
export function validateSpiceModel(parsed: SpiceModelParse): SpiceValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!parsed.name) errors.push('model name is empty');
  if (!parsed.type) errors.push('model type is missing');
  for (const [key, value] of Object.entries(parsed.params)) {
    const limits = SPICE_MODEL_LIMITS[key];
    if (!limits) {
      warnings.push(`unknown model parameter "${key}" - bounds not checked`);
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      errors.push(`model parameter "${key}" is not numeric (${String(value)})`);
      continue;
    }
    if (value < limits.min || value > limits.max) {
      errors.push(`model parameter "${key}" = ${value} outside [${limits.min}, ${limits.max}]`);
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

export interface SubcktHeader {
  name: string;
  pins: string[];
  params: Record<string, string>;
}

/** Parse a `.subckt name pin1 pin2 ... [param=value]` header. */
export function parseSubcktHeader(line: string): SubcktHeader | null {
  const m = /^\s*\.subckt\s+(\S+)(.*)$/i.exec(line);
  if (!m) return null;
  const pins: string[] = [];
  const params: Record<string, string> = {};
  const rest = m[2];
  if (rest === undefined) return null;
  rest.trim().split(/\s+/).filter(Boolean).forEach((tok) => {
    const kv = /^([A-Za-z][A-Za-z0-9_]*)=(.+)$/.exec(tok);
    if (kv) {
      const key = kv[1];
      const value = kv[2];
      if (key !== undefined && value !== undefined) params[key.toLowerCase()] = value;
    } else pins.push(tok);
  });
  const name = m[1];
  if (name === undefined) return null;
  return { name, pins, params };
}

/**
 * Validate a `.subckt` definition: identifier, unique pins, matching `.ends`,
 * no recursive self-instantiation, bounded pin/line counts.
 */
export function validateSubcktDefinition(name: string, pins: string[], bodyLines: string[]): SpiceValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) errors.push(`invalid subckt name "${name}"`);
  if (!pins.length) errors.push('subckt has no pins');
  if (pins.length > 100) errors.push(`subckt has ${pins.length} pins (max 100)`);
  const seen = new Set<string>();
  for (const p of pins) {
    if (seen.has(p)) errors.push(`duplicate subckt pin "${p}"`);
    seen.add(p);
    if (!/^[A-Za-z0-9_+.-]+$/.test(p)) errors.push(`invalid pin name "${p}"`);
  }
  if (bodyLines.length > 100000) errors.push('subckt body exceeds 100000 lines');
  const ends = bodyLines.filter((l) => /^\s*\.ends\b/i.test(l));
  if (ends.length === 0) errors.push('.subckt is missing a matching .ends');
  if (ends.length > 1) warnings.push('.subckt contains multiple .ends lines');
  bodyLines.forEach((l, idx) => {
    const x = /^\s*X\S*\s+/i.exec(l);
    if (x && new RegExp(`\\b${name}\\b`, 'i').test(l)) errors.push(`line ${idx + 1}: subckt "${name}" instantiates itself (recursive)`);
  });
  return { ok: errors.length === 0, errors, warnings };
}

/* Power electronics, fuse/PTC, flyback, 555, contact bounce & rectifier models (strict TS, zero deps). */

/** Flag thermal overload warning when dissipated power approaches or exceeds rated wattage. */
export function checkThermalWattageExceeded(watts: number, ratedWatts: number): {
  status: 'ok' | 'warm' | 'scorch';
  utilizationPct: number;
} {
  const safeW = Number.isFinite(watts) ? Math.max(0, watts) : 0;
  const safeRated = Number.isFinite(ratedWatts) ? Math.max(1e-6, ratedWatts) : 1;
  const pct = (safeW / safeRated) * 100;
  const status = pct >= 100 ? 'scorch' : pct >= 70 ? 'warm' : 'ok';
  return { status, utilizationPct: Math.round(pct * 10) / 10 };
}

/** Simulation model for a one-shot glass fuse or resettable PTC polyfuse. */
export class FuseModel {
  public tripped = false;
  public readonly tripCurrentA: number;
  public readonly resettable: boolean;

  constructor(tripCurrentA: number, resettable = false) {
    this.tripCurrentA = Number.isFinite(tripCurrentA) && tripCurrentA > 0 ? tripCurrentA : 1;
    this.resettable = Boolean(resettable);
  }

  step(currentA: number): boolean {
    if (!Number.isFinite(currentA)) return this.tripped;
    if (Math.abs(currentA) >= this.tripCurrentA) {
      this.tripped = true;
    } else if (this.resettable && Math.abs(currentA) < this.tripCurrentA * 0.25) {
      this.tripped = false;
    }
    return this.tripped;
  }

  replace(): void {
    this.tripped = false;
  }
}

/** Estimate inductive flyback kickback spike voltage (`V = -L * dI/dt`, clamped optionally by a diode). */
export function inductorFlybackVoltage(inductanceH: number, currentA: number, turnOffSec: number, clampV?: number): number {
  const raw = -(inductanceH * currentA) / Math.max(1e-9, turnOffSec);
  if (clampV !== undefined) return Math.round(Math.max(-Math.abs(clampV), raw) * 100) / 100;
  return Math.round(raw * 100) / 100;
}

/** Compute 555 astable oscillator frequency (Hz), duty cycle (%), and sample level at `tSec`. */
export function astable555Waveform(raOhm: number, rbOhm: number, cFarad: number, tSec: number): {
  freqHz: number;
  dutyPct: number;
  high: boolean;
} {
  const tHigh = 0.693 * (raOhm + rbOhm) * cFarad;
  const tLow = 0.693 * rbOhm * cFarad;
  const period = Math.max(1e-12, tHigh + tLow);
  const phase = ((tSec % period) + period) % period;
  return {
    freqHz: Math.round((1 / period) * 100) / 100,
    dutyPct: Math.round((tHigh / period) * 1000) / 10,
    high: phase < tHigh
  };
}

/** Approximate peak-to-peak voltage ripple of a PWM signal smoothed by a 1st-order RC low-pass filter. */
export function pwmRipplePeakToPeakV(vHigh: number, duty01: number, pwmFreqHz: number, rOhm: number, cFarad: number): number {
  const d = Math.max(0, Math.min(1, duty01));
  const rc = Math.max(1e-12, rOhm * cFarad);
  const period = 1 / Math.max(1, pwmFreqHz);
  const ripple = (vHigh * d * (1 - d) * period) / rc;
  return Math.round(Math.min(vHigh, ripple) * 10000) / 10000;
}

/** Generate a deterministic mechanical bounce sequence of boolean levels for a switch/relay transition. */
export function simulateContactBounce(target: boolean, bounceCount = 4): boolean[] {
  const n = Math.max(1, Math.min(12, Math.floor(bounceCount)));
  const seq: boolean[] = [];
  for (let i = 0; i < n; i++) seq.push(i % 2 === 0 ? target : !target);
  seq.push(target);
  return seq;
}

/** Multimeter continuity mode check (beep triggers below threshold resistance, default 30 Ω). */
export function checkContinuityBeep(resistanceOhm: number | null, thresholdOhm = 30): boolean {
  if (resistanceOhm === null || !Number.isFinite(resistanceOhm) || resistanceOhm < 0) return false;
  return resistanceOhm <= thresholdOhm;
}

/** Compute full-wave bridge rectifier DC peak voltage and capacitor-filtered ripple (Vpp). */
export function bridgeRectifierOutputV(acRmsV: number, diodeDropV = 0.7, loadCurrentA = 0, filterCapF = 0, mainsHz = 60): {
  dcPeakV: number;
  rippleVpp: number;
} {
  const safeAc = Number.isFinite(acRmsV) ? Math.max(0, acRmsV) : 0;
  const safeDrop = Number.isFinite(diodeDropV) ? Math.max(0, diodeDropV) : 0.7;
  const safeLoad = Number.isFinite(loadCurrentA) ? Math.max(0, loadCurrentA) : 0;
  const safeCap = Number.isFinite(filterCapF) ? Math.max(0, filterCapF) : 0;
  const safeHz = Number.isFinite(mainsHz) && mainsHz > 0 ? mainsHz : 60;
  const dcPeakV = Math.max(0, safeAc * Math.SQRT2 - 2 * safeDrop);
  const rippleVpp = safeCap > 0 && safeLoad > 0
    ? safeLoad / (2 * safeHz * safeCap)
    : 0;
  return {
    dcPeakV: Math.round(dcPeakV * 100) / 100,
    rippleVpp: Math.round(rippleVpp * 1000) / 1000
  };
}

/** Calculate buck converter inductor ripple current (A) and peak inductor current (A). */
export function buckInductorRippleA(
  vinV: number,
  voutV: number,
  inductanceH: number,
  switchFreqHz: number,
  loadCurrentA = 1
): { rippleA: number; peakA: number; duty01: number } {
  const duty01 = Math.max(0, Math.min(1, voutV / Math.max(1e-6, vinV)));
  const rippleA = (voutV * (1 - duty01)) / Math.max(1e-12, inductanceH * switchFreqHz);
  return {
    rippleA: Math.round(rippleA * 10000) / 10000,
    peakA: Math.round((loadCurrentA + rippleA / 2) * 10000) / 10000,
    duty01: Math.round(duty01 * 1000) / 1000
  };
}

/** Detect op-amp rail clipping/saturation against positive and negative supply rails. */
export function checkOpAmpClipping(idealVout: number, vPosRail: number, vNegRail = 0, headroomV = 0.1): {
  clipped: boolean;
  actualVout: number;
  rail: 'none' | 'high' | 'low';
} {
  const maxV = vPosRail - headroomV;
  const minV = vNegRail + headroomV;
  if (idealVout >= maxV) return { clipped: true, actualVout: maxV, rail: 'high' };
  if (idealVout <= minV) return { clipped: true, actualVout: minV, rail: 'low' };
  return { clipped: false, actualVout: idealVout, rail: 'none' };
}


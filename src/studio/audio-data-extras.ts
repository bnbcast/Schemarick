/* Scope FFT, edge trigger, Lissajous, OneWire, diode test, ground loop & fault injection (strict TS, zero deps). */

/** Compute simple DFT magnitude spectrum for oscilloscope FFT preview on short frames. */
export function computeMagnitudeSpectrum(samples: number[]): number[] {
  const n = samples.length;
  const half = Math.floor(n / 2);
  const mags: number[] = [];
  for (let k = 0; k < half; k++) {
    let re = 0; let im = 0;
    for (let t = 0; t < n; t++) {
      const ang = (2 * Math.PI * k * t) / n;
      const sample = samples[t] ?? 0;
      re += sample * Math.cos(ang);
      im -= sample * Math.sin(ang);
    }
    mags.push(Math.round((Math.hypot(re, im) / Math.max(1, n)) * 10000) / 10000);
  }
  return mags;
}

/** Find first rising or falling edge crossing `level` in a sampled oscilloscope trace. */
export function findScopeTriggerIndex(samples: number[], level: number, edge: 'rising' | 'falling' = 'rising'): number {
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1] ?? 0;
    const cur = samples[i] ?? 0;
    if (edge === 'rising' && prev < level && cur >= level) return i;
    if (edge === 'falling' && prev > level && cur <= level) return i;
  }
  return -1;
}

/** Build XY Lissajous coordinate pairs from two synchronized scope channels. */
export function buildLissajousPairs(chX: number[], chY: number[]): Array<{ x: number; y: number }> {
  const n = Math.min(chX.length, chY.length);
  return Array.from({ length: n }, (_, i) => ({ x: chX[i] ?? 0, y: chY[i] ?? 0 }));
}

/** Decode a DHT/OneWire high-pulse duration (µs) into a logical bit (`0` vs `1`). */
export function decodeOneWirePulseUs(highPulseUs: number, thresholdUs = 45): 0 | 1 {
  return highPulseUs >= thresholdUs ? 1 : 0;
}

/** Generate optional mechanical button bounce samples for a press transition. */
export function simulateButtonBounce(pressed: boolean, enabled: boolean): boolean[] {
  if (!enabled) return [pressed];
  return [pressed, !pressed, pressed, !pressed, pressed];
}

/** Inject deterministic EMI/noise of amplitude `noiseAmp` onto a signal array. */
export function injectSignalNoise(samples: number[], noiseAmp: number, seed = 11): number[] {
  let s = seed >>> 0;
  return samples.map((v) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const r = (s / 4294967296) * 2 - 1;
    return Math.round((v + r * noiseAmp) * 10000) / 10000;
  });
}

/** Classify a multimeter diode-drop voltage reading (V). */
export function classifyDiodeDropTest(vfVolts: number | null): 'open' | 'short' | 'schottky' | 'silicon' | 'led' {
  if (vfVolts === null || vfVolts >= 3.5) return 'open';
  if (vfVolts <= 0.05) return 'short';
  if (vfVolts <= 0.40) return 'schottky';
  if (vfVolts <= 0.90) return 'silicon';
  return 'led';
}

/** Warn if multiple distinct ground domains are tied together more than once (ground loop risk). */
export function detectGroundLoopRisk(groundTieCount: number): { risk: boolean; message: string } {
  const risk = groundTieCount > 1;
  return {
    risk,
    message: risk
      ? `Ground loop detected: ${groundTieCount} tie points between analog/digital grounds (use 1 star point).`
      : 'Single-point ground OK.'
  };
}

/** Check whether a DC power input lacks reverse-polarity protection. */
export function checkReversePolarityRisk(hasSeriesDiode: boolean, hasPmosProtection: boolean): boolean {
  return !hasSeriesDiode && !hasPmosProtection;
}

type FaultKind = 'open' | 'short' | 'stuck-high' | 'stuck-low';

/** Manage injected troubleshooting faults keyed by component or net ID. */
export class FaultInjector {
  private faults = new Map<string, FaultKind>();

  inject(targetId: string, kind: FaultKind): void {
    this.faults.set(targetId, kind);
  }

  clear(targetId: string): void {
    this.faults.delete(targetId);
  }

  get(targetId: string): FaultKind | null {
    return this.faults.get(targetId) ?? null;
  }

  list(): Array<{ targetId: string; kind: FaultKind }> {
    return Array.from(this.faults.entries()).map(([targetId, kind]) => ({ targetId, kind }));
  }
}

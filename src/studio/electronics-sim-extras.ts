/* IMU rotation matrix, level shifter, ATmega328 check, 2x2 nodal solver & glossary (strict TS, zero deps). */

/** Compute a 3x3 rotation matrix (row-major) from Euler angles (degrees) for IMU 3D cube visualization. */
export function eulerToRotationMatrix3(rollDeg: number, pitchDeg: number, yawDeg = 0): number[] {
  const r = (rollDeg * Math.PI) / 180;
  const p = (pitchDeg * Math.PI) / 180;
  const y = (yawDeg * Math.PI) / 180;
  const cr = Math.cos(r); const sr = Math.sin(r);
  const cp = Math.cos(p); const sp = Math.sin(p);
  const cy = Math.cos(y); const sy = Math.sin(y);
  return [
    cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr,
    sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr,
    -sp, cp * sr, cp * cr
  ].map((n) => Math.round(n * 10000) / 10000);
}

/** Estimate bidirectional MOSFET level-shifter 10%->90% rise time (ns) from pull-up R (Ohm) and bus C (pF). */
export function estimateLevelShifterRiseNs(pullupOhm: number, busCapPf: number): number {
  return Math.round(2.2 * Math.max(100, pullupOhm) * Math.max(1, busCapPf) * 1e-3 * 100) / 100;
}

/** Check bare ATmega328P minimum requirements: 16 MHz crystal, 10 kΩ reset pull-up, and 100 nF decoupling. */
export function checkAtmega328MinimalCircuit(flags: {
  hasCrystal: boolean;
  hasResetPullup: boolean;
  hasDecouplingCap: boolean;
}): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!flags.hasCrystal) missing.push('16 MHz crystal + 22 pF load caps');
  if (!flags.hasResetPullup) missing.push('10 kΩ pull-up resistor on RESET');
  if (!flags.hasDecouplingCap) missing.push('100 nF decoupling capacitor between VCC and GND');
  return { ok: missing.length === 0, missing };
}

/** Exact 2x2 linear nodal system solver (`a11*v1 + a12*v2 = b1`, `a21*v1 + a22*v2 = b2`) via Cramer's rule. */
export function solve2x2NodalSystem(
  a11: number, a12: number, b1: number,
  a21: number, a22: number, b2: number
): { v1: number; v2: number } | null {
  const det = a11 * a22 - a12 * a21;
  if (Math.abs(det) < 1e-12) return null;
  return {
    v1: Math.round(((b1 * a22 - b2 * a12) / det) * 10000) / 10000,
    v2: Math.round(((a11 * b2 - a21 * b1) / det) * 10000) / 10000
  };
}

/** Format a bench multimeter reading with automatic SI unit scaling. */
export function formatMultimeterReading(value: number, mode: 'voltage' | 'current' | 'resistance'): string {
  if (mode === 'voltage') return `${value.toFixed(2)} V`;
  if (mode === 'current') return Math.abs(value) < 1 ? `${(value * 1000).toFixed(1)} mA` : `${value.toFixed(3)} A`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)} MΩ`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(2)} kΩ`;
  return `${value.toFixed(1)} Ω`;
}

/** Determine oscilloscope trigger indicator state. */
export function classifyScopeTriggerState(mode: 'auto' | 'normal' | 'single', edgeFound: boolean): 'triggered' | 'waiting' | 'auto' {
  if (edgeFound) return 'triggered';
  return mode === 'auto' ? 'auto' : 'waiting';
}

/** Compare learner circuit edges against target solution edges for debugging puzzles. */
export function checkWiringBugPuzzle(targetEdges: string[], learnerEdges: string[]): {
  missing: string[];
  extra: string[];
  solved: boolean;
} {
  const tSet = new Set(targetEdges);
  const lSet = new Set(learnerEdges);
  const missing = targetEdges.filter((e) => !lSet.has(e));
  const extra = learnerEdges.filter((e) => !tSet.has(e));
  return { missing, extra, solved: missing.length === 0 && extra.length === 0 };
}

export const GLOSSARY_TERMS: Readonly<Record<string, string>> = {
  pullup: 'A resistor tying a signal line to VCC so it defaults HIGH when undriven.',
  decoupling: 'A small ceramic capacitor placed close to an IC power pin to suppress voltage spikes.',
  flyback: 'A diode placed across an inductive load to safely dissipate turn-off current spikes.',
  hysteresis: 'Separate rising/falling input thresholds preventing chatter from noisy signals.'
};

export const DATASHEET_SECTION_GUIDE: ReadonlyArray<{ section: string; meaning: string }> = [
  { section: 'Absolute Maximum Ratings', meaning: 'Stress limits beyond which permanent damage may occur.' },
  { section: 'Recommended Operating Conditions', meaning: 'Supply voltage and temperature ranges for guaranteed behavior.' },
  { section: 'DC Electrical Characteristics', meaning: 'Input thresholds (VIH/VIL), leakage, and output drive currents.' },
  { section: 'AC / Timing Characteristics', meaning: 'Setup/hold times, max clock speeds, and propagation delays.' }
];

/** Verify whether two power domains share a common reference GND connection. */
export function checkCommonGroundConnected(domainAGnds: string[], domainBGnds: string[]): boolean {
  const setB = new Set(domainBGnds);
  return domainAGnds.some((g) => setB.has(g));
}

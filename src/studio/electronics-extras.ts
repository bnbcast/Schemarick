/* Soldering guide, ESD checklist, badges, eye diagram, reflection, flyback, gate charge & BJT region (strict TS, zero deps). */

export const SOLDER_DEFECT_GUIDE: ReadonlyArray<{ id: string; title: string; fix: string }> = [
  { id: 'cold', title: 'Cold Joint', fix: 'Reheat pad and lead together until solder wets into a shiny concave fillet.' },
  { id: 'bridge', title: 'Solder Bridge', fix: 'Apply flux and wick excess solder with copper braid.' },
  { id: 'tombstone', title: 'Tombstoning', fix: 'Balance pad thermal relief and slow reflow ramp rate.' },
  { id: 'insufficient', title: 'Insufficient Wetting', fix: 'Add a small amount of solder and verify clean oxide-free pads.' },
  { id: 'excess', title: 'Excess Solder Blob', fix: 'Remove surplus solder so the pin outline remains visible.' }
];

export const ESD_SAFETY_CHECKLIST: ReadonlyArray<{ id: string; item: string }> = [
  { id: 'wrist', item: 'Wear a grounded ESD wrist strap (1 MΩ series resistor).' },
  { id: 'mat', item: 'Work on a dissipative anti-static mat tied to earth ground.' },
  { id: 'bag', item: 'Store bare CMOS ICs in metallized shielding bags.' },
  { id: 'humidity', item: 'Avoid synthetic clothing and low-humidity static buildup.' }
];

/** Sort daily challenge submissions by completion status, shortest time, and highest score. */
export function rankLeaderboard<T extends { name: string; score: number; timeSec: number }>(entries: T[]): T[] {
  return entries.slice().sort((a, b) => (b.score - a.score) || (a.timeSec - b.timeSec));
}

export const ACHIEVEMENT_BADGES: ReadonlyArray<{ id: string; title: string; minCompleted: number }> = [
  { id: 'first-blink', title: 'First Blink', minCompleted: 1 },
  { id: 'circuit-builder', title: 'Circuit Builder', minCompleted: 5 },
  { id: 'lab-master', title: 'Lab Master', minCompleted: 12 }
];

export function unlockedBadges(completedCount: number): string[] {
  return ACHIEVEMENT_BADGES.filter((b) => completedCount >= b.minCompleted).map((b) => b.id);
}

/** Estimate normalized eye-diagram opening (`0..1`) from UI period, rise time, and jitter. */
export function estimateEyeOpening01(uiPeriodNs: number, riseTimeNs: number, jitterNs: number): number {
  const ui = Math.max(0.01, uiPeriodNs);
  const closed = Math.max(0, riseTimeNs * 0.6 + jitterNs);
  return Math.round(Math.max(0, 1 - closed / ui) * 1000) / 1000;
}

/** Transmission-line reflection coefficient Γ = (ZL - Z0) / (ZL + Z0). */
export function reflectionCoefficientGamma(zLoadOhm: number, z0Ohm = 50): number {
  const denom = Math.max(1e-6, zLoadOhm + z0Ohm);
  return Math.round(((zLoadOhm - z0Ohm) / denom) * 10000) / 10000;
}

/** Compare inductive turn-off voltage spike with and without a flyback diode clamp. */
export function flybackSpikeComparison(vSupply: number, unclampedPeakV: number, diodeVf = 0.7): {
  withoutDiodeV: number;
  withDiodeV: number;
} {
  return {
    withoutDiodeV: Math.round(Math.max(vSupply, unclampedPeakV) * 100) / 100,
    withDiodeV: Math.round((vSupply + diodeVf) * 100) / 100
  };
}

/** Deterministically simulate floating vs pulled-up digital input samples. */
export function simulateInputNoise(pullupEnabled: boolean, count = 8, seed = 7): boolean[] {
  if (pullupEnabled) return new Array<boolean>(count).fill(true);
  let s = seed >>> 0;
  return Array.from({ length: count }, () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s & 1) === 1;
  });
}

/** Estimate MOSFET gate RC rise time (ns, ~2.2 × Rg × Qg/Vgs). */
export function estimateMosfetGateRiseNs(gateROhm: number, gateChargeNc: number, vgsV = 5): number {
  const cIssNf = Math.max(0.01, gateChargeNc / Math.max(0.5, vgsV));
  return Math.round(2.2 * gateROhm * cIssNf * 100) / 100;
}

/** Classify NPN BJT operating region from base-emitter and collector-emitter voltages. */
export function classifyBjtRegion(vbeV: number, vceV: number, vbeOn = 0.65, vceSat = 0.25): 'cutoff' | 'active' | 'saturation' {
  if (vbeV < vbeOn) return 'cutoff';
  if (vceV <= vceSat) return 'saturation';
  return 'active';
}

/* Electrical engineering design calculators (strict TypeScript, zero deps). */

/** Compute Thevenin & Norton equivalent of a loaded resistor voltage divider. */
export function theveninFromDivider(vinV: number, rTopOhm: number, rBotOhm: number): {
  vTh: number;
  rTh: number;
  iNortonA: number;
} {
  const denom = Math.max(1e-9, rTopOhm + rBotOhm);
  const vTh = vinV * (rBotOhm / denom);
  const rTh = (rTopOhm * rBotOhm) / denom;
  const iNortonA = rTh > 0 ? vTh / rTh : 0;
  return {
    vTh: Math.round(vTh * 10000) / 10000,
    rTh: Math.round(rTh * 100) / 100,
    iNortonA: Math.round(iNortonA * 1e6) / 1e6
  };
}

/** Calculate RC filter cutoff frequency (Hz) or required resistor (Ohm) for a target cutoff. */
export function designFilterCutoff(opts: { rOhm?: number; cFarad: number; targetHz?: number }): {
  fcHz: number;
  rOhm: number;
} {
  const c = Math.max(1e-18, opts.cFarad);
  if (opts.targetHz && opts.targetHz > 0) {
    const rOhm = 1 / (2 * Math.PI * opts.targetHz * c);
    return { fcHz: opts.targetHz, rOhm: Math.round(rOhm * 100) / 100 };
  }
  const rOhm = Math.max(1e-6, opts.rOhm ?? 1000);
  const fcHz = 1 / (2 * Math.PI * rOhm * c);
  return { fcHz: Math.round(fcHz * 100) / 100, rOhm };
}

/** Calculate ideal op-amp output voltage and closed-loop gain for common topologies. */
export function opAmpGain(
  topology: 'inverting' | 'non-inverting' | 'diff',
  rInOhm: number,
  rFbOhm: number,
  vin1: number,
  vin2 = 0
): { gain: number; vout: number } {
  const ri = Math.max(1e-6, rInOhm);
  if (topology === 'inverting') {
    const gain = -rFbOhm / ri;
    return { gain: Math.round(gain * 1000) / 1000, vout: Math.round(gain * vin1 * 1000) / 1000 };
  }
  if (topology === 'non-inverting') {
    const gain = 1 + rFbOhm / ri;
    return { gain: Math.round(gain * 1000) / 1000, vout: Math.round(gain * vin1 * 1000) / 1000 };
  }
  const gain = rFbOhm / ri;
  return { gain: Math.round(gain * 1000) / 1000, vout: Math.round(gain * (vin2 - vin1) * 1000) / 1000 };
}

/** Maximum allowable heatsink thermal resistance (°C/W) for a linear regulator. */
export function heatsinkThermalCPerW(
  powerW: number,
  maxTjC = 125,
  ambientC = 25,
  thetaJcCPerW = 5,
  thetaCsCPerW = 0.5
): { maxThetaSaCPerW: number; needsHeatsink: boolean } {
  const p = Math.max(1e-6, powerW);
  const totalBudget = (maxTjC - ambientC) / p;
  const maxThetaSa = totalBudget - thetaJcCPerW - thetaCsCPerW;
  return {
    maxThetaSaCPerW: Math.round(maxThetaSa * 100) / 100,
    needsHeatsink: maxThetaSa < 50
  };
}

/** IPC-2141 approximate single-ended microstrip characteristic impedance (Ohm). */
export function microstripImpedanceOhm(widthMm: number, heightMm: number, copperThicknessMm = 0.035, er = 4.4): number {
  const h = Math.max(0.01, heightMm);
  const w = Math.max(0.01, widthMm);
  const t = Math.max(0.001, copperThicknessMm);
  const z0 = (87 / Math.sqrt(er + 1.41)) * Math.log((5.98 * h) / (0.8 * w + t));
  return Math.round(Math.max(1, z0) * 10) / 10;
}

/** Estimate battery runtime (hours) factoring in active/sleep duty cycle. */
export function estimateBatteryRuntimeHours(
  capacityMah: number,
  activeMa: number,
  sleepMa: number,
  activeDuty01: number,
  efficiencyFactor = 0.85
): { avgMa: number; hours: number; days: number } {
  const d = Math.max(0, Math.min(1, activeDuty01));
  const avgMa = activeMa * d + sleepMa * (1 - d);
  const hours = (Math.max(0, capacityMah) * efficiencyFactor) / Math.max(1e-6, avgMa);
  return {
    avgMa: Math.round(avgMa * 1000) / 1000,
    hours: Math.round(hours * 10) / 10,
    days: Math.round((hours / 24) * 10) / 10
  };
}

const AWG_OHM_PER_KM: Record<number, number> = {
  10: 3.277, 12: 5.211, 14: 8.286, 16: 13.17, 18: 20.95,
  20: 33.31, 22: 52.96, 24: 84.22, 26: 133.9, 28: 212.9, 30: 338.6
};

/** Calculate round-trip DC voltage drop and power loss across copper AWG wire. */
export function awgVoltageDrop(awg: number, lengthMetersOneWay: number, currentA: number): {
  roundTripOhm: number;
  dropV: number;
  lossW: number;
} {
  const rPerKm = AWG_OHM_PER_KM[awg] ?? AWG_OHM_PER_KM[22];
  const roundTripOhm = (rPerKm / 1000) * Math.max(0, lengthMetersOneWay) * 2;
  const dropV = currentA * roundTripOhm;
  return {
    roundTripOhm: Math.round(roundTripOhm * 10000) / 10000,
    dropV: Math.round(dropV * 1000) / 1000,
    lossW: Math.round(dropV * currentA * 1000) / 1000
  };
}

/** Decode standard 3-digit, 4-digit, and R-notation SMD resistor markings to Ohms. */
export function decodeSmdResistorCode(code: string): number | null {
  const c = code.trim().toUpperCase();
  if (/^\d*R\d+$/.test(c)) {
    const val = parseFloat(c.replace('R', '.'));
    return Number.isFinite(val) ? val : null;
  }
  if (/^\d{3}$/.test(c)) {
    const sig = parseInt(c.slice(0, 2), 10);
    const mult = parseInt(c[2], 10);
    return sig * Math.pow(10, mult);
  }
  if (/^\d{4}$/.test(c)) {
    const sig = parseInt(c.slice(0, 3), 10);
    const mult = parseInt(c[3], 10);
    return sig * Math.pow(10, mult);
  }
  return null;
}

/** Calculate matched external crystal load capacitors (`C1 = C2 = 2 * (Cl - Cstray)`). */
export function crystalLoadCapsPf(targetLoadPf: number, strayPf = 3): number {
  return Math.round(Math.max(0, 2 * (targetLoadPf - strayPf)) * 10) / 10;
}

/** Compute recommended min/max I2C pull-up resistor values (Ohms) per NXP UM10204. */
export function i2cPullupResistorRange(vccV: number, busCapPf: number, mode: 'standard' | 'fast' | 'fast-plus' = 'fast'): {
  minOhm: number;
  maxOhm: number;
} {
  const iOl = mode === 'fast-plus' ? 0.02 : 0.003;
  const maxRiseNs = mode === 'standard' ? 1000 : mode === 'fast' ? 300 : 120;
  const minOhm = (vccV - 0.4) / iOl;
  const maxOhm = (maxRiseNs * 1e-9) / (0.8473 * Math.max(1, busCapPf) * 1e-12);
  return { minOhm: Math.round(minOhm), maxOhm: Math.round(maxOhm) };
}

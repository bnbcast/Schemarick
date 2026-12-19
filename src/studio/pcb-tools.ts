/* PCB footprint dimensions, net-class trace presets, IPC-2221 calculator & annular-ring DRC (strict TS, zero deps). */

export interface SmdFootprint {
  name: string;
  padW: number;
  padH: number;
  pitchMm: number;
}

/** Exact IPC-7351 nominal 2-pad SMD passive footprints in millimeters. */
export const SMD_FOOTPRINTS: Record<'0201' | '0402' | '0603' | '0805' | '1206', SmdFootprint> = {
  '0201': { name: '0201', padW: 0.35, padH: 0.40, pitchMm: 0.55 },
  '0402': { name: '0402', padW: 0.55, padH: 0.60, pitchMm: 0.95 },
  '0603': { name: '0603', padW: 0.80, padH: 0.95, pitchMm: 1.50 },
  '0805': { name: '0805', padW: 1.00, padH: 1.35, pitchMm: 1.90 },
  '1206': { name: '1206', padW: 1.15, padH: 1.80, pitchMm: 2.95 }
};

export interface PackageFootprint {
  name: string;
  pins: number;
  pitchMm: number;
  bodyW: number;
  bodyH: number;
  mount: 'THT' | 'SMD';
}

/** Standard discrete/power semiconductor package outlines in millimeters. */
export const POWER_FOOTPRINTS: Record<'TO-92' | 'TO-220' | 'TO-252' | 'TO-263' | 'SOT-23' | 'SOT-223', PackageFootprint> = {
  'TO-92': { name: 'TO-92', pins: 3, pitchMm: 1.27, bodyW: 4.5, bodyH: 3.5, mount: 'THT' },
  'TO-220': { name: 'TO-220', pins: 3, pitchMm: 2.54, bodyW: 10.0, bodyH: 4.5, mount: 'THT' },
  'TO-252': { name: 'TO-252 (DPAK)', pins: 3, pitchMm: 2.28, bodyW: 6.6, bodyH: 6.1, mount: 'SMD' },
  'TO-263': { name: 'TO-263 (D2PAK)', pins: 3, pitchMm: 2.54, bodyW: 10.2, bodyH: 8.7, mount: 'SMD' },
  'SOT-23': { name: 'SOT-23', pins: 3, pitchMm: 0.95, bodyW: 2.9, bodyH: 1.3, mount: 'SMD' },
  'SOT-223': { name: 'SOT-223', pins: 4, pitchMm: 2.30, bodyW: 6.5, bodyH: 3.5, mount: 'SMD' }
};

export interface NetClassSpec {
  id: 'signal' | 'power' | 'usb' | 'hv';
  traceMm: number;
  clearanceMm: number;
  viaDrillMm: number;
}

/** Standard PCB trace width & clearance presets per net class. */
export const NET_CLASS_PRESETS: Record<NetClassSpec['id'], NetClassSpec> = {
  signal: { id: 'signal', traceMm: 0.20, clearanceMm: 0.15, viaDrillMm: 0.30 },
  power: { id: 'power', traceMm: 0.60, clearanceMm: 0.25, viaDrillMm: 0.40 },
  usb: { id: 'usb', traceMm: 0.25, clearanceMm: 0.15, viaDrillMm: 0.30 },
  hv: { id: 'hv', traceMm: 0.50, clearanceMm: 1.50, viaDrillMm: 0.45 }
};

/** IPC-2221 external-layer trace current capacity (Amps). */
export function ipc2221CurrentCapacityA(widthMm: number, copperOz = 1, tempRiseC = 10): number {
  const areaMil2 = (widthMm / 0.0254) * (copperOz * 1.378);
  const k = 0.048;
  return k * Math.pow(Math.max(0.1, tempRiseC), 0.44) * Math.pow(Math.max(0.1, areaMil2), 0.725);
}

/** IPC-2221 minimum external-layer trace width (mm) for a given current (Amps). */
export function ipc2221MinTraceWidthMm(currentA: number, copperOz = 1, tempRiseC = 10): number {
  const k = 0.048;
  const areaMil2 = Math.pow(Math.max(0.01, currentA) / (k * Math.pow(Math.max(0.1, tempRiseC), 0.44)), 1 / 0.725);
  const thicknessMil = copperOz * 1.378;
  return (areaMil2 / Math.max(0.1, thicknessMil)) * 0.0254;
}

/** Check whether a plated pad satisfies the minimum annular ring width (mm). */
export function checkAnnularRing(padDiameterMm: number, drillDiameterMm: number, minRingMm = 0.15): {
  ok: boolean;
  ringMm: number;
} {
  const ringMm = Math.max(0, (padDiameterMm - drillDiameterMm) / 2);
  return { ok: ringMm >= minRingMm, ringMm: Math.round(ringMm * 1000) / 1000 };
}

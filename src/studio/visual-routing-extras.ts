/* Photo overlay, wire bendpoints, symbol standard, cross-probe, silkscreen clip & scope scales (strict TS, zero deps). */

export interface PhotoOverlayTransform {
  opacity: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function createPhotoOverlayTransform(input?: Partial<PhotoOverlayTransform>): PhotoOverlayTransform {
  return {
    opacity: Math.max(0, Math.min(1, input?.opacity ?? 0.4)),
    scale: Math.max(0.1, input?.scale ?? 1),
    offsetX: input?.offsetX ?? 0,
    offsetY: input?.offsetY ?? 0
  };
}

/** Insert or move an intermediate bendpoint along a schematic wire polyline. */
export function updateWireBendpoint(
  pts: Array<{ x: number; y: number }>,
  index: number,
  pos: { x: number; y: number }
): Array<{ x: number; y: number }> {
  const next = pts.map((p) => ({ ...p }));
  if (index >= 0 && index < next.length) next[index] = { ...pos };
  else next.splice(Math.max(1, next.length - 1), 0, { ...pos });
  return next;
}

/** Return drafting label and resistor shape style for IEEE/ANSI vs IEC standards. */
export function getSymbolStandardStyle(std: 'ieee' | 'iec'): { resistorShape: 'zigzag' | 'box'; standard: string } {
  return std === 'iec'
    ? { resistorShape: 'box', standard: 'IEC 60617' }
    : { resistorShape: 'zigzag', standard: 'IEEE / ANSI' };
}

/** Shared cross-probe selection state syncing highlights across Board, Schematic, and PCB views. */
export class CrossProbeSelection {
  public componentId: string | null = null;
  public netName: string | null = null;

  selectComponent(id: string | null): void {
    this.componentId = id;
    this.netName = null;
  }

  selectNet(net: string | null): void {
    this.netName = net;
    this.componentId = null;
  }
}

/** Build a rectangular copper ground-pour polygon definition on top or bottom copper. */
export function buildGroundPourRect(layer: 'F.Cu' | 'B.Cu', wMm: number, hMm: number, insetMm = 0.5) {
  return {
    layer,
    net: 'GND',
    vertices: [
      { x: insetMm, y: insetMm },
      { x: wMm - insetMm, y: insetMm },
      { x: wMm - insetMm, y: hMm - insetMm },
      { x: insetMm, y: hMm - insetMm }
    ]
  };
}

/** Filter out silkscreen point labels overlapping any solder pad within `clearanceMm`. */
export function clipSilkscreenFromPads<T extends { x: number; y: number }>(
  silkItems: T[],
  pads: Array<{ x: number; y: number; radiusMm: number }>,
  clearanceMm = 0.2
): T[] {
  return silkItems.filter((item) =>
    pads.every((p) => Math.hypot(item.x - p.x, item.y - p.y) > p.radiusMm + clearanceMm)
  );
}

export interface SilkscreenTextStyle {
  fontSizeMm: number;
  strokeWeightMm: number;
  rotationDeg: 0 | 90 | 180 | 270;
}

export function createSilkscreenTextStyle(input?: Partial<SilkscreenTextStyle>): SilkscreenTextStyle {
  return {
    fontSizeMm: Math.max(0.6, input?.fontSizeMm ?? 1.0),
    strokeWeightMm: Math.max(0.1, input?.strokeWeightMm ?? 0.15),
    rotationDeg: input?.rotationDeg ?? 0
  };
}

/** Apply op-amp gain-bandwidth product, slew rate (V/µs), and input offset voltage limits. */
export function solveOpAmpDynamicLimits(
  idealGain: number,
  gbwHz: number,
  freqHz: number,
  slewVPerUs: number,
  inputOffsetMv = 0
): { maxClosedLoopGain: number; effectiveGain: number; maxSineAmpV: number; offsetOutV: number } {
  const f = Math.max(1, freqHz);
  const maxClosedLoopGain = Math.round((gbwHz / f) * 100) / 100;
  const effectiveGain = Math.min(Math.abs(idealGain), maxClosedLoopGain) * Math.sign(idealGain);
  const maxSineAmpV = Math.round(((slewVPerUs * 1e6) / (2 * Math.PI * f)) * 1000) / 1000;
  const offsetOutV = Math.round((inputOffsetMv / 1000) * Math.abs(effectiveGain) * 10000) / 10000;
  return { maxClosedLoopGain, effectiveGain: Math.round(effectiveGain * 100) / 100, maxSineAmpV, offsetOutV };
}

/** Standard 1-2-5 oscilloscope Time/div (ms) and Volts/div (V) knob steps. */
export const SCOPE_SCALE_PRESETS = {
  timeMsPerDiv: [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500],
  voltsPerDiv: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]
} as const;

/** Map wire current (mA) to animated dot speed (px/s), respecting flow sign (conventional vs electron). */
export function currentDotVelocityPxPerSec(currentMa: number, electronFlow = false): number {
  const capped = Math.max(-500, Math.min(500, currentMa));
  const v = (capped / 500) * 160;
  return Math.round((electronFlow ? -v : v) * 10) / 10;
}

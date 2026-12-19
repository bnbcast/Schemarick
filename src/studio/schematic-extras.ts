/* Global power/ground symbols, off-page refs, De Morgan gates, test points, holes & bus ERC (strict TS, zero deps). */

export interface PowerSymbolSpec {
  net: string;
  voltageV: number | null;
  label: string;
}

export const GLOBAL_VCC_SYMBOL: PowerSymbolSpec = { net: 'VCC', voltageV: 5.0, label: 'VCC' };

export const POWER_RAIL_SYMBOLS: ReadonlyArray<PowerSymbolSpec> = [
  { net: '3V3', voltageV: 3.3, label: '+3V3' },
  { net: '5V', voltageV: 5.0, label: '+5V' },
  { net: '12V', voltageV: 12.0, label: '+12V' },
  { net: 'VBAT', voltageV: 3.7, label: 'VBAT' }
];

export const GROUND_SYMBOLS: ReadonlyArray<PowerSymbolSpec> = [
  { net: 'GND', voltageV: 0, label: 'GND' },
  { net: 'AGND', voltageV: 0, label: 'AGND' },
  { net: 'DGND', voltageV: 0, label: 'DGND' },
  { net: 'PGND', voltageV: 0, label: 'PGND' }
];

/** Format an off-page schematic connector reference label pointing to a destination sheet/page. */
export function formatOffPageRef(netName: string, targetSheet: string, pageNum: number): string {
  return `${netName.trim()} → ${targetSheet.trim()} [p.${Math.max(1, Math.floor(pageNum))}]`;
}

/** De Morgan equivalent gate mapping for alternate schematic drafting styles. */
export const DE_MORGAN_GATE_EQUIV: Readonly<Record<'NAND' | 'NOR' | 'AND' | 'OR', string>> = {
  NAND: 'Inverted-input OR',
  NOR: 'Inverted-input AND',
  AND: 'Inverted-input NOR',
  OR: 'Inverted-input NAND'
};

/** Render a compact freeform text note box SVG `<g>` snippet for schematics. */
export function renderNoteBoxSvg(text: string, x: number, y: number, w = 160, h = 44): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<g class="sch-note" transform="translate(${x},${y})">` +
    `<rect width="${w}" height="${h}" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1"/>` +
    `<text x="8" y="25" font-size="10" fill="#e2e8f0">${esc(text)}</text>` +
    `</g>`
  );
}

/** Create a schematic test-point symbol descriptor attached to a net. */
export function createTestPoint(id: string, net: string, label?: string): { id: string; net: string; label: string } {
  return { id, net: net.trim(), label: label?.trim() || id };
}

/** Standard mechanical mounting hole drill/pad diameters (mm) for M2–M4 hardware. */
export function createMountingHole(size: 'M2' | 'M2.5' | 'M3' | 'M4', xMm: number, yMm: number): {
  size: string;
  drillMm: number;
  padMm: number;
  xMm: number;
  yMm: number;
} {
  const dims: Record<typeof size, [number, number]> = {
    M2: [2.2, 4.4],
    'M2.5': [2.7, 5.2],
    M3: [3.2, 6.2],
    M4: [4.3, 8.2]
  };
  const [drillMm, padMm] = dims[size];
  return { size, drillMm, padMm, xMm, yMm };
}

/** Store manual junction-dot placement overrides (`x,y` keys). */
export class ManualJunctionRegistry {
  private dots = new Set<string>();

  add(x: number, y: number): void { this.dots.add(`${x},${y}`); }
  remove(x: number, y: number): void { this.dots.delete(`${x},${y}`); }
  has(x: number, y: number): boolean { return this.dots.has(`${x},${y}`); }
  list(): Array<{ x: number; y: number }> {
    return Array.from(this.dots).map((k) => {
      const [x, y] = k.split(',').map(Number);
      return { x, y };
    });
  }
}

/** ERC: Verify two connected bus expressions (e.g. `D[0..7]` vs `D[0..3]`) have matching widths. */
export function checkBusWidthMatch(busA: string, busB: string): { ok: boolean; widthA: number; widthB: number } {
  const widthOf = (expr: string) => {
    const m = /\[(\d+)\.\.(\d+)\]/.exec(expr);
    if (!m) return 1;
    return Math.abs(parseInt(m[2], 10) - parseInt(m[1], 10)) + 1;
  };
  const widthA = widthOf(busA);
  const widthB = widthOf(busB);
  return { ok: widthA === widthB, widthA, widthB };
}

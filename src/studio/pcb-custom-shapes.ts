/* Custom PCB outline generator supporting arbitrary polygons, rounded rectangles, circles,
 * Arduino shields, and an ergonomic 150x85mm gamepad controller silhouette with mounting holes
 * and millimeter dimension callout SVG overlays.
 * Strict TypeScript, zero dependencies.
 */

export type PcbOutlinePresetId = 'rect' | 'rounded' | 'circle' | 'gamepad' | 'uno-shield';

export interface PcbMountingHoleSpec {
  xMm: number;
  yMm: number;
  drillMm: number;
  padMm: number;
  label?: string;
}

export interface PcbOutlineGeometry {
  id: PcbOutlinePresetId;
  label: string;
  widthMm: number;
  heightMm: number;
  /** SVG path `d` attribute in millimeters (`0..widthMm`, `0..heightMm`). */
  pathMm: string;
  mountingHoles: PcbMountingHoleSpec[];
}

export const PCB_OUTLINE_PRESETS: ReadonlyArray<{ id: PcbOutlinePresetId; label: string; widthMm: number; heightMm: number }> = [
  { id: 'rect', label: 'Standard Rect', widthMm: 80, heightMm: 50 },
  { id: 'rounded', label: 'Rounded Enclosure', widthMm: 90, heightMm: 60 },
  { id: 'circle', label: 'Circular Badge', widthMm: 65, heightMm: 65 },
  { id: 'gamepad', label: 'Gamepad 150×85 mm', widthMm: 150, heightMm: 85 },
  { id: 'uno-shield', label: 'Uno Shield', widthMm: 68.6, heightMm: 53.4 }
];

export function buildPcbOutline(preset: PcbOutlinePresetId, customW?: number, customH?: number): PcbOutlineGeometry {
  if (preset === 'gamepad') {
    // Ergonomic 150x85mm controller silhouette inspired by handheld gamepad PCBs
    const pathMm = [
      'M 34 6',
      'Q 75 0 116 6',
      'Q 129 9 135 22',
      'L 148 64',
      'Q 152 80 137 84',
      'Q 124 87 115 74',
      'L 104 56',
      'Q 75 49 46 56',
      'L 35 74',
      'Q 26 87 13 84',
      'Q -2 80 2 64',
      'L 15 22',
      'Q 21 9 34 6 Z'
    ].join(' ');
    return {
      id: 'gamepad',
      label: 'Gamepad 150×85 mm',
      widthMm: 150,
      heightMm: 85,
      pathMm,
      mountingHoles: [
        { xMm: 27, yMm: 15, drillMm: 3.2, padMm: 6.2, label: 'M3-TL' },
        { xMm: 123, yMm: 15, drillMm: 3.2, padMm: 6.2, label: 'M3-TR' },
        { xMm: 19, yMm: 38, drillMm: 3.2, padMm: 6.2, label: 'M3-ML' },
        { xMm: 131, yMm: 38, drillMm: 3.2, padMm: 6.2, label: 'M3-MR' }
      ]
    };
  }

  if (preset === 'circle') {
    const d = Math.max(20, customW ?? 65);
    const r = d / 2;
    return {
      id: 'circle',
      label: 'Circular Badge',
      widthMm: d,
      heightMm: d,
      pathMm: `M ${r} 0 A ${r} ${r} 0 1 0 ${r} ${d} A ${r} ${r} 0 1 0 ${r} 0 Z`,
      mountingHoles: [
        { xMm: r, yMm: 5, drillMm: 2.5, padMm: 5.0 },
        { xMm: r, yMm: d - 5, drillMm: 2.5, padMm: 5.0 }
      ]
    };
  }

  if (preset === 'uno-shield') {
    const w = 68.6, h = 53.4;
    return {
      id: 'uno-shield',
      label: 'Uno Shield',
      widthMm: w,
      heightMm: h,
      pathMm: `M 0 0 L ${w - 2.5} 0 L ${w} 2.5 L ${w} ${h - 14} L ${w - 2.5} ${h - 11.5} L ${w - 2.5} ${h} L 0 ${h} Z`,
      mountingHoles: [
        { xMm: 14, yMm: 2.5, drillMm: 3.2, padMm: 6.0 },
        { xMm: 15.2, yMm: 50.8, drillMm: 3.2, padMm: 6.0 },
        { xMm: 66, yMm: 7.6, drillMm: 3.2, padMm: 6.0 },
        { xMm: 66, yMm: 35.6, drillMm: 3.2, padMm: 6.0 }
      ]
    };
  }

  if (preset === 'rounded') {
    const w = Math.max(20, customW ?? 90);
    const h = Math.max(20, customH ?? 60);
    const r = Math.min(8, w * 0.15, h * 0.15);
    return {
      id: 'rounded',
      label: 'Rounded Enclosure',
      widthMm: w,
      heightMm: h,
      pathMm: `M ${r} 0 L ${w - r} 0 Q ${w} 0 ${w} ${r} L ${w} ${h - r} Q ${w} ${h} ${w - r} ${h} L ${r} ${h} Q 0 ${h} 0 ${h - r} L 0 ${r} Q 0 0 ${r} 0 Z`,
      mountingHoles: [
        { xMm: 5, yMm: 5, drillMm: 3.2, padMm: 6.2 },
        { xMm: w - 5, yMm: 5, drillMm: 3.2, padMm: 6.2 },
        { xMm: 5, yMm: h - 5, drillMm: 3.2, padMm: 6.2 },
        { xMm: w - 5, yMm: h - 5, drillMm: 3.2, padMm: 6.2 }
      ]
    };
  }

  const w = Math.max(20, customW ?? 80);
  const h = Math.max(20, customH ?? 50);
  return {
    id: 'rect',
    label: 'Standard Rect',
    widthMm: w,
    heightMm: h,
    pathMm: `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`,
    mountingHoles: [
      { xMm: 4, yMm: 4, drillMm: 3.0, padMm: 5.8 },
      { xMm: w - 4, yMm: 4, drillMm: 3.0, padMm: 5.8 },
      { xMm: 4, yMm: h - 4, drillMm: 3.0, padMm: 5.8 },
      { xMm: w - 4, yMm: h - 4, drillMm: 3.0, padMm: 5.8 }
    ]
  };
}

/** Render an interactive SVG preview of a custom PCB outline with copper fill, mounting holes & mm dimensions. */
export function renderCustomPcbOutlineSvg(
  geom: PcbOutlineGeometry,
  options?: { maskColor?: string; silkColor?: string; showDimensions?: boolean; lightMode?: boolean }
): string {
  const mask = options?.maskColor ?? '#b91c1c';
  const silk = options?.silkColor ?? '#facc15';
  const showDims = options?.showDimensions ?? true;
  const dimInk = options?.lightMode ? '#334155' : '#94a3b8';
  const pad = 16;
  const vw = geom.widthMm + pad * 2;
  const vh = geom.heightMm + pad * 2;
  const holes = geom.mountingHoles
    .map(
      (h) =>
        `<circle cx="${h.xMm}" cy="${h.yMm}" r="${h.padMm / 2}" fill="#52525b" stroke="#27272a" stroke-width="0.6"/>` +
        `<circle cx="${h.xMm}" cy="${h.yMm}" r="${h.drillMm / 2}" fill="${options?.lightMode ? '#e2e8f0' : '#090d14'}"/>`
    )
    .join('');

  const dims = showDims
    ? `<g stroke="${dimInk}" stroke-width="0.45" fill="${dimInk}" font-size="4.5" font-family="monospace">` +
      `<line x1="0" y1="${geom.heightMm + 8}" x2="${geom.widthMm}" y2="${geom.heightMm + 8}"/>` +
      `<line x1="0" y1="${geom.heightMm + 1}" x2="0" y2="${geom.heightMm + 10}"/>` +
      `<line x1="${geom.widthMm}" y1="${geom.heightMm + 1}" x2="${geom.widthMm}" y2="${geom.heightMm + 10}"/>` +
      `<text x="${geom.widthMm / 2}" y="${geom.heightMm + 12}" text-anchor="middle" stroke="none">${geom.widthMm}mm</text>` +
      `<line x1="-8" y1="0" x2="-8" y2="${geom.heightMm}"/>` +
      `<line x1="-10" y1="0" x2="-1" y2="0"/>` +
      `<line x1="-10" y1="${geom.heightMm}" x2="-1" y2="${geom.heightMm}"/>` +
      `<text x="-10" y="${geom.heightMm / 2}" text-anchor="middle" stroke="none" transform="rotate(-90 -10 ${geom.heightMm / 2})">${geom.heightMm}mm</text>` +
      `</g>`
    : '';

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${vw} ${vh}" width="100%" height="100%" style="max-height:420px">` +
    `<path d="${geom.pathMm}" fill="${mask}" stroke="${silk}" stroke-width="0.7"/>` +
    holes +
    dims +
    `</svg>`
  );
}

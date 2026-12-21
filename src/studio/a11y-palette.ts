/* Colorblind-safe palettes and contrast math for Studio (WCAG 2.1 AA evidence).
 *
 * PCB layer, trace and plot colors are drawn from the Okabe-Ito palette, which is
 * designed to stay distinguishable for deuteranopia, protanopia and tritanopia.
 * Status is never encoded by color alone: each tone carries a label, icon and shape.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function normalizeHex(hex: string): string | null {
  const text = String(hex || '').trim();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(text);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
  return null;
}

export function hexToRgb(hex: string): Rgb | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16)
  };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [r, g, b].map((n) => clamp(n).toString(16).padStart(2, '0')).join('');
}

export function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return a;
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex({ r: ca.r + (cb.r - ca.r) * k, g: ca.g + (cb.g - ca.g) * k, b: ca.b + (cb.b - ca.b) * k });
}

/** WCAG 2.1 relative luminance. Invalid colors count as black. */
export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex) || { r: 0, g: 0, b: 0 };
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return Number(((hi + 0.05) / (lo + 0.05)).toFixed(3));
}

export type WcagLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail';

export function wcagLevel(ratio: number, largeText = false): WcagLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (largeText && ratio >= 3) return 'AA Large';
  return 'Fail';
}

/** Pick the text color with the best contrast against a background. */
export function pickAccessibleText(background: string, candidates: ReadonlyArray<string> = ['#0b0d10', '#f7f8fa']): string {
  let best = candidates[0] || '#000000';
  let bestRatio = -1;
  for (const candidate of candidates) {
    const ratio = contrastRatio(background, candidate);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = candidate;
    }
  }
  return best;
}

/* Okabe & Ito (2008), the canonical colorblind-safe qualitative palette. */
export const OKABE_ITO = {
  black: '#000000',
  orange: '#E69F00',
  skyBlue: '#56B4E9',
  bluishGreen: '#009E73',
  yellow: '#F0E442',
  blue: '#0072B2',
  vermillion: '#D55E00',
  reddishPurple: '#CC79A7'
} as const;

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia';

/* Machado et al. (2009) full-severity simulation matrices. */
const CVD_MATRIX: Readonly<Record<CvdType, ReadonlyArray<number>>> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039]
};

/** Approximate how a color appears with a given color-vision deficiency. */
export function simulateCvd(hex: string, type: CvdType): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const m = CVD_MATRIX[type];
  const [m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0] = m;
  return rgbToHex({
    r: rgb.r * m0 + rgb.g * m1 + rgb.b * m2,
    g: rgb.r * m3 + rgb.g * m4 + rgb.b * m5,
    b: rgb.r * m6 + rgb.g * m7 + rgb.b * m8
  });
}

/** Perceptually weighted RGB distance (0..~765). */
export function colorDistance(a: string, b: string, weighted = true): number {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  if (!ca || !cb) return 0;
  const dr = ca.r - cb.r;
  const dg = ca.g - cb.g;
  const db = ca.b - cb.b;
  if (!weighted) return Number(Math.sqrt(dr * dr + dg * dg + db * db).toFixed(2));
  return Number(Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db).toFixed(2));
}

/** Minimum pairwise distance of a palette, optionally after CVD simulation. */
export function minPaletteDistance(colors: ReadonlyArray<string>, cvd?: CvdType): number {
  const sim = cvd ? colors.map((c) => simulateCvd(c, cvd)) : colors.slice();
  let min = Infinity;
  for (let i = 0; i < sim.length; i++) {
    const a = sim[i];
    if (a === undefined) continue;
    for (let j = i + 1; j < sim.length; j++) {
      const b = sim[j];
      if (b === undefined) continue;
      min = Math.min(min, colorDistance(a, b));
    }
  }
  return min === Infinity ? 0 : min;
}

export interface PcbLayerColors {
  topCopper: string;
  bottomCopper: string;
  topSilk: string;
  bottomSilk: string;
  solderMask: string;
  paste: string;
  courtyard: string;
  edgeCuts: string;
  drill: string;
  selection: string;
  ratsnest: string;
}

/**
 * Layer palette for dark and light canvases. Every color is kept at >= 3:1 against
 * its canvas so thin traces and 1px outlines remain visible (WCAG 1.4.11).
 */
export const PCB_LAYER_PALETTE: Readonly<{ dark: PcbLayerColors; light: PcbLayerColors }> = {
  dark: {
    topCopper: OKABE_ITO.orange,
    bottomCopper: OKABE_ITO.skyBlue,
    topSilk: OKABE_ITO.yellow,
    bottomSilk: OKABE_ITO.bluishGreen,
    solderMask: OKABE_ITO.reddishPurple,
    paste: '#A7ADB8',
    courtyard: OKABE_ITO.vermillion,
    edgeCuts: '#F5F6F8',
    drill: '#8A8F98',
    selection: '#FFFFFF',
    ratsnest: OKABE_ITO.blue
  },
  light: {
    topCopper: '#A35200',
    bottomCopper: '#005E8F',
    topSilk: '#6B5A00',
    bottomSilk: '#006B4F',
    solderMask: '#8E3A68',
    paste: '#4B5563',
    courtyard: '#A23B00',
    edgeCuts: '#1F2329',
    drill: '#374151',
    selection: '#0B57D0',
    ratsnest: '#005A8E'
  }
};

/** Qualitative series for plots (Bode, thermal, scope) on dark or light backgrounds. */
export function plotSeries(mode: 'dark' | 'light' = 'dark'): ReadonlyArray<string> {
  if (mode === 'dark') {
    return [OKABE_ITO.orange, OKABE_ITO.skyBlue, OKABE_ITO.yellow, OKABE_ITO.bluishGreen, OKABE_ITO.vermillion, OKABE_ITO.reddishPurple, OKABE_ITO.blue];
  }
  return ['#7A3F00', '#1F6F99', '#8F7800', '#005A42', '#C2410C', '#9E4A78', '#00304D'];
}

/** PCB canvas backgrounds for each theme (the CAD canvas is near-black in dark mode). */
export const PCB_CANVAS_BACKGROUND: Readonly<{ dark: string; light: string }> = { dark: '#000000', light: '#F8FAFC' };

/**
 * Deliberate visual hierarchy on the canvas (0793): selection must be the most
 * prominent, copper and silk above fabrication-only layers, mask/courtyard subtle
 * but still readable. Order is strongest to weakest.
 */
export const PCB_LAYER_HIERARCHY: ReadonlyArray<keyof PcbLayerColors> = [
  'selection', 'topSilk', 'topCopper', 'bottomCopper', 'bottomSilk',
  'paste', 'solderMask', 'courtyard', 'edgeCuts', 'drill', 'ratsnest'
];

export interface LayerContrast {
  layer: keyof PcbLayerColors;
  color: string;
  ratio: number;
  /** WCAG 1.4.11 non-text contrast (3:1) for thin graphics. */
  ok: boolean;
}

/** Contrast of every PCB layer color against its canvas background. */
export function pcbLayerContrast(mode: 'dark' | 'light' = 'dark', minRatio = 3): LayerContrast[] {
  const palette = PCB_LAYER_PALETTE[mode];
  const background = PCB_CANVAS_BACKGROUND[mode];
  return (Object.keys(palette) as Array<keyof PcbLayerColors>).map((layer) => {
    const ratio = contrastRatio(palette[layer], background);
    return { layer, color: palette[layer], ratio, ok: ratio >= minRatio };
  });
}

/** True when the two colors remain distinguishable for a given color-vision deficiency. */
export function distinguishableUnderCvd(a: string, b: string, type: CvdType, minDistance = 40): boolean {
  return colorDistance(simulateCvd(a, type), simulateCvd(b, type)) >= minDistance;
}

export type StatusTone = 'error' | 'warning' | 'pass' | 'info' | 'pending';

export interface StatusStyle {
  tone: StatusTone;
  label: string;
  /** Icon name from src/icons.tsx. */
  icon: string;
  shape: 'octagon' | 'triangle' | 'circle' | 'square' | 'diamond';
  color: string;
  lightColor: string;
}

/** Status is always icon + label + shape, never color alone (WCAG 1.4.1). */
export const STATUS_STYLES: Readonly<Record<StatusTone, StatusStyle>> = {
  error: { tone: 'error', label: 'Error', icon: 'alert', shape: 'octagon', color: '#FF6B6B', lightColor: '#B00020' },
  warning: { tone: 'warning', label: 'Warning', icon: 'alert', shape: 'triangle', color: '#FFD60A', lightColor: '#8A5A00' },
  pass: { tone: 'pass', label: 'Pass', icon: 'check', shape: 'circle', color: '#30D158', lightColor: '#0B6B33' },
  info: { tone: 'info', label: 'Info', icon: 'help', shape: 'square', color: '#64D2FF', lightColor: '#005E8F' },
  pending: { tone: 'pending', label: 'Pending', icon: 'clock', shape: 'diamond', color: '#A7ADB8', lightColor: '#4B5563' }
};

export function statusStyle(tone: StatusTone, mode: 'dark' | 'light' = 'dark'): StatusStyle & { resolvedColor: string } {
  const style = STATUS_STYLES[tone] || STATUS_STYLES.info;
  return { ...style, resolvedColor: mode === 'light' ? style.lightColor : style.color };
}

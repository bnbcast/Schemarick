/* Solder-paste stencil robustness: segmented/windowed apertures for large thermal pads,
 * solder-mask bridge checks for fine-pitch packages, and thermal via arrays with
 * consistent mask/paste tenting rules (strict TS, zero deps).
 */

import type { Pt } from './pcb-geometry-polygon.ts';

export interface PadRect { x: number; y: number; w: number; h: number }

export interface PasteAperture extends PadRect { id: string }

export interface SegmentedPasteResult {
  ok: boolean;
  apertures: PasteAperture[];
  cols: number;
  rows: number;
  coverage: number;
  errors: string[];
}

/**
 * Split a large exposed thermal pad into a windowed paste grid so the stencil does not
 * collapse or tombstone the part. Aperture size is capped, minimum web width is kept,
 * and coverage is scaled toward the requested target (typically 50–70 %).
 */
export function computeSegmentedPasteAperture(
  pad: PadRect,
  opts?: { webWidthMm?: number; maxApertureMm?: number; targetCoverage?: number; minApertureMm?: number }
): SegmentedPasteResult {
  const errors: string[] = [];
  const web = Math.max(0, opts?.webWidthMm ?? 0.2);
  const maxAperture = Math.max(0.1, opts?.maxApertureMm ?? 2.0);
  const target = Math.min(0.95, Math.max(0.05, opts?.targetCoverage ?? 0.6));
  const minAperture = Math.max(0.05, opts?.minApertureMm ?? 0.15);
  if (!(pad.w > 0) || !(pad.h > 0)) errors.push('Pad must have positive width and height.');
  if (errors.length > 0) return { ok: false, apertures: [], cols: 0, rows: 0, coverage: 0, errors };

  const choose = (size: number): number => {
    let n = Math.max(1, Math.ceil((size + web) / (maxAperture + web)));
    while (n > 1 && (size - (n - 1) * web) / n < minAperture) n--;
    return n;
  };
  const cols = choose(pad.w);
  const rows = choose(pad.h);
  const cellW = pad.w / cols;
  const cellH = pad.h / rows;
  let apW = Math.max(0, cellW - web);
  let apH = Math.max(0, cellH - web);
  let coverage = (apW * apH * cols * rows) / (pad.w * pad.h);
  if (coverage > target && coverage > 0) {
    const factor = Math.sqrt(target / coverage);
    apW *= factor;
    apH *= factor;
    coverage = (apW * apH * cols * rows) / (pad.w * pad.h);
  }
  if (apW < minAperture || apH < minAperture) {
    errors.push('Segmented apertures fall below the minimum printable size.');
  }
  const apertures: PasteAperture[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellX = pad.x + c * cellW;
      const cellY = pad.y + r * cellH;
      apertures.push({
        id: `paste-${r}-${c}`,
        x: cellX + (cellW - apW) / 2,
        y: cellY + (cellH - apH) / 2,
        w: apW,
        h: apH
      });
    }
  }
  return {
    ok: errors.length === 0,
    apertures,
    cols,
    rows,
    coverage: Math.round(coverage * 1e4) / 1e4,
    errors
  };
}

/* ------------------------------------------------------------------ */
/* 0289: solder-mask bridge check between fine-pitch pads              */
/* ------------------------------------------------------------------ */

export interface MaskBridge {
  a: string;
  b: string;
  gapMm: number;
  bridgeRisk: boolean;
}

export interface MaskBridgeReport {
  ok: boolean;
  minGapMm: number;
  bridges: MaskBridge[];
}

function rectDistance(a: PadRect, b: PadRect): number {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2);
  const dy = Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) / 2);
  return Math.hypot(dx, dy);
}

/**
 * Check solder-mask webs between neighbouring pads (QFN/BGA/TSSOP). Each aperture grows
 * by `maskExpansionMm`; when the remaining web is thinner than `minBridgeMm` the mask
 * can slump and bridge the pads.
 */
export function checkSolderMaskBridge(
  pads: Array<PadRect & { id: string }>,
  opts?: { maskExpansionMm?: number; minBridgeMm?: number; neighborhoodMm?: number }
): MaskBridgeReport {
  const expansion = Math.max(0, opts?.maskExpansionMm ?? 0.05);
  const minBridge = Math.max(0, opts?.minBridgeMm ?? 0.075);
  const neighborhood = Math.max(0.1, opts?.neighborhoodMm ?? 3);
  const bridges: MaskBridge[] = [];
  let minGap = Number.POSITIVE_INFINITY;
  for (let i = 0; i < pads.length; i++) {
    for (let j = i + 1; j < pads.length; j++) {
      const pi = pads[i];
      const pj = pads[j];
      if (!pi || !pj) continue;
      const raw = rectDistance(pi, pj);
      if (raw > neighborhood) continue;
      // Round to nanometers so floating-point noise does not flip an exact-threshold web.
      const gap = Math.round(Math.max(0, raw - 2 * expansion) * 1e6) / 1e6;
      minGap = Math.min(minGap, gap);
      if (gap < minBridge) bridges.push({ a: pi.id, b: pj.id, gapMm: Math.round(gap * 1e6) / 1e6, bridgeRisk: true });
    }
  }
  return {
    ok: bridges.length === 0,
    minGapMm: Number.isFinite(minGap) ? Math.round(minGap * 1e6) / 1e6 : 0,
    bridges
  };
}

/* ------------------------------------------------------------------ */
/* 0295: thermal via arrays under QFN/DPAK with tenting consistency   */
/* ------------------------------------------------------------------ */

export type StencilAperture =
  | { kind: 'circle'; center: Pt; radiusMm: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number };

export interface ThermalVia {
  id: string;
  center: Pt;
  diameterMm: number;
  drillMm: number;
  tented: boolean;
}

export interface ThermalViaArray {
  ok: boolean;
  vias: ThermalVia[];
  maskApertures: StencilAperture[];
  pasteApertures: StencilAperture[];
  errors: string[];
}

function apertureContains(ap: StencilAperture, p: Pt): boolean {
  if (ap.kind === 'circle') return Math.hypot(p.x - ap.center.x, p.y - ap.center.y) <= ap.radiusMm + 1e-9;
  return p.x >= ap.x - 1e-9 && p.x <= ap.x + ap.w + 1e-9 && p.y >= ap.y - 1e-9 && p.y <= ap.y + ap.h + 1e-9;
}

/**
 * Generate a thermal via array inside an exposed pad. Untented vias receive a mask
 * opening; paste is windowed so it never prints into an open via barrel. Tented vias
 * have no mask opening and may be covered by paste.
 */
export function generateThermalViaArray(
  pad: PadRect & { id?: string },
  opts?: { rows?: number; cols?: number; viaDiameterMm?: number; drillMm?: number; tented?: boolean; marginMm?: number; pasteCellMm?: number }
): ThermalViaArray {
  const errors: string[] = [];
  const rows = Math.max(1, Math.min(8, Math.floor(opts?.rows ?? 3)));
  const cols = Math.max(1, Math.min(8, Math.floor(opts?.cols ?? 3)));
  const diameter = Math.max(0.2, opts?.viaDiameterMm ?? 0.3);
  const drill = Math.max(0.1, Math.min(diameter, opts?.drillMm ?? 0.15));
  const tented = opts?.tented ?? true;
  const margin = Math.max(0, opts?.marginMm ?? 0.5);
  const cell = Math.max(0.2, opts?.pasteCellMm ?? 1.0);
  if (!(pad.w > 2 * margin) || !(pad.h > 2 * margin)) errors.push('Pad is too small for the requested via margin.');
  if (errors.length > 0) return { ok: false, vias: [], maskApertures: [], pasteApertures: [], errors };

  const vias: ThermalVia[] = [];
  const innerW = pad.w - 2 * margin;
  const innerH = pad.h - 2 * margin;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad.x + margin + (cols === 1 ? innerW / 2 : (innerW * c) / (cols - 1));
      const y = pad.y + margin + (rows === 1 ? innerH / 2 : (innerH * r) / (rows - 1));
      vias.push({ id: `thv-${r}-${c}`, center: { x, y }, diameterMm: diameter, drillMm: drill, tented });
    }
  }
  const maskApertures: StencilAperture[] = vias
    .filter((v) => !v.tented)
    .map((v) => ({ kind: 'circle', center: v.center, radiusMm: v.diameterMm / 2 + 0.05 }));

  // Windowed paste: drop cells that would print into an untented via barrel.
  const pasteApertures: StencilAperture[] = [];
  const nCols = Math.max(1, Math.ceil(pad.w / cell));
  const nRows = Math.max(1, Math.ceil(pad.h / cell));
  const cw = pad.w / nCols;
  const ch = pad.h / nRows;
  const keepout = diameter / 2 + 0.1;
  for (let r = 0; r < nRows; r++) {
    for (let c = 0; c < nCols; c++) {
      const rect: StencilAperture = { kind: 'rect', x: pad.x + c * cw, y: pad.y + r * ch, w: cw, h: ch };
      const cx = pad.x + (c + 0.5) * cw;
      const cy = pad.y + (r + 0.5) * ch;
      const hitsOpenVia = vias.some((v) => !v.tented && Math.hypot(v.center.x - cx, v.center.y - cy) < keepout + Math.hypot(cw, ch) / 2);
      if (!hitsOpenVia) pasteApertures.push(rect);
    }
  }
  return { ok: true, vias, maskApertures, pasteApertures, errors };
}

/** Verify mask/paste apertures agree with each via's tenting flag. */
export function validateThermalViaTenting(
  vias: ThermalVia[],
  maskApertures: StencilAperture[],
  pasteApertures: StencilAperture[]
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const v of vias) {
    const maskOpen = maskApertures.some((ap) => apertureContains(ap, v.center));
    if (v.tented && maskOpen) errors.push(`${v.id} is tented but has a mask opening.`);
    if (!v.tented && !maskOpen) errors.push(`${v.id} is untented but has no mask opening.`);
    if (!v.tented && pasteApertures.some((ap) => apertureContains(ap, v.center))) {
      errors.push(`${v.id} is untented but paste is printed over the via.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

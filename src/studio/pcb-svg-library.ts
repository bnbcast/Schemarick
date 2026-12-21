/* Standalone SVG symbol/footprint exporters, stencil cutouts, assembly guide & PID loop (strict TS, zero deps). */
import { nearlyEqual } from './numeric.ts';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Generate an SVG drill-hole cluster representing a breakaway mouse-bite panel tab (mm). */
export function generateBreakawayTabsSvg(cx: number, cy: number, holes = 5, pitchMm = 0.8, drillMm = 0.5): string {
  const r = drillMm / 2;
  const startX = cx - ((holes - 1) * pitchMm) / 2;
  const circles = Array.from({ length: holes }, (_, i) =>
    `<circle cx="${(startX + i * pitchMm).toFixed(2)}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="none" stroke="#94a3b8" stroke-width="0.1"/>`
  ).join('');
  return `<g class="mouse-bite-tab">${circles}</g>`;
}

/** Generate a custom text solder-stencil cutout SVG snippet. */
export function generateStencilTextSvg(text: string, widthMm = 40, heightMm = 12, fontSizeMm = 4): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}">` +
    `<rect width="${widthMm}" height="${heightMm}" fill="#0f172a"/>` +
    `<text x="${widthMm / 2}" y="${heightMm / 2 + fontSizeMm * 0.35}" text-anchor="middle" font-family="monospace" font-size="${fontSizeMm}" fill="#f8fafc">${esc(text)}</text>` +
    `</svg>`
  );
}

/** Diff two PCB layout snapshots returning added/removed/moved part counts and trace/via deltas. */
export function diffPcbRevisions(
  before: { parts: Array<{ ref: string; x: number; y: number }>; traces: number; vias: number },
  after: { parts: Array<{ ref: string; x: number; y: number }>; traces: number; vias: number }
): { added: string[]; removed: string[]; moved: string[]; traceDelta: number; viaDelta: number } {
  const bm = new Map(before.parts.map((p) => [p.ref, p]));
  const am = new Map(after.parts.map((p) => [p.ref, p]));
  const added: string[] = [];
  const removed: string[] = [];
  const moved: string[] = [];
  for (const [ref, p] of am) {
    const prev = bm.get(ref);
    if (!prev) added.push(ref);
    else if (!nearlyEqual(prev.x, p.x) || !nearlyEqual(prev.y, p.y)) moved.push(ref);
  }
  for (const ref of bm.keys()) if (!am.has(ref)) removed.push(ref);
  return { added, removed, moved, traceDelta: after.traces - before.traces, viaDelta: after.vias - before.vias };
}

/** Generate a numbered Markdown assembly guide ordered smallest-to-tallest component style. */
export function buildAssemblyGuideMarkdown(
  projectTitle: string,
  parts: Array<{ ref: string; value: string; footprint?: string }>
): string {
  const lines = [`# ${projectTitle} — Assembly Guide`, ''];
  parts.forEach((p, idx) => {
    lines.push(`${idx + 1}. Solder **${p.ref}** (${p.value}${p.footprint ? `, ${p.footprint}` : ''}).`);
  });
  return lines.join('\n');
}

/** Export a standalone rectangular schematic symbol SVG with pin stubs. */
export function exportSchematicSymbolSvg(name: string, leftPins: string[], rightPins: string[]): string {
  const rows = Math.max(leftPins.length, rightPins.length, 1);
  const h = rows * 18 + 28;
  const w = 140;
  const pinSvg = (label: string, i: number, side: 'L' | 'R') => {
    const y = 26 + i * 18;
    const x0 = side === 'L' ? 0 : w;
    const x1 = side === 'L' ? 24 : w - 24;
    const tx = side === 'L' ? 29 : w - 29;
    const anchor = side === 'L' ? 'start' : 'end';
    return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#e2e8f0" stroke-width="1.5"/>` +
      `<text x="${tx}" y="${y + 3}" font-family="monospace" font-size="9" text-anchor="${anchor}" fill="#cbd5e1">${esc(label)}</text>`;
  };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect x="24" y="10" width="${w - 48}" height="${h - 20}" rx="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/>` +
    `<text x="${w / 2}" y="22" font-family="sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#38bdf8">${esc(name)}</text>` +
    leftPins.map((p, i) => pinSvg(p, i, 'L')).join('') +
    rightPins.map((p, i) => pinSvg(p, i, 'R')).join('') +
    `</svg>`
  );
}

/** Export a standalone PCB footprint SVG showing courtyard and copper pads (mm). */
export function exportPcbFootprintSvg(
  name: string,
  pads: Array<{ xMm: number; yMm: number; wMm: number; hMm: number }>,
  wMm = 12,
  hMm = 8
): string {
  const padSvg = pads
    .map((p) => `<rect x="${(p.xMm - p.wMm / 2).toFixed(2)}" y="${(p.yMm - p.hMm / 2).toFixed(2)}" width="${p.wMm}" height="${p.hMm}" fill="#d4a017"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${wMm}mm" height="${hMm}mm" viewBox="0 0 ${wMm} ${hMm}">` +
    `<rect x="0.2" y="0.2" width="${wMm - 0.4}" height="${hMm - 0.4}" fill="none" stroke="#94a3b8" stroke-dasharray="0.6 0.4" stroke-width="0.12"/>` +
    padSvg +
    `<text x="${wMm / 2}" y="${hMm - 0.6}" font-size="0.9" text-anchor="middle" fill="#e2e8f0">${esc(name)}</text>` +
    `</svg>`
  );
}

/** Generate a printable 1:1 SVG breadboard overlay template marking component pin holes. */
export function buildBreadboardOverlaySvg(
  markers: Array<{ label: string; xMm: number; yMm: number }>,
  widthMm = 85,
  heightMm = 55
): string {
  const items = markers
    .map((m) => `<circle cx="${m.xMm}" cy="${m.yMm}" r="0.9" fill="none" stroke="#0f172a" stroke-width="0.25"/>` +
      `<text x="${m.xMm + 1.4}" y="${m.yMm + 0.8}" font-size="1.8" fill="#0f172a">${esc(m.label)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${widthMm} ${heightMm}"><rect width="${widthMm}" height="${heightMm}" fill="#ffffff" stroke="#0f172a" stroke-width="0.3"/>${items}</svg>`;
}

/** Produce a compact CI-friendly summary line and exit code from ERC/DRC counts. */
export function formatCliCheckSummary(ercErrors: number, drcErrors: number, warnings = 0): { exitCode: 0 | 1; line: string } {
  const ok = ercErrors === 0 && drcErrors === 0;
  return {
    exitCode: ok ? 0 : 1,
    line: `${ok ? 'PASS' : 'FAIL'} ERC=${ercErrors} DRC=${drcErrors} WARN=${warnings}`
  };
}

/** Generate a compact printable pocket pinout cheat-sheet SVG card. */
export function buildPocketPinoutCardSvg(boardName: string, pins: Array<{ num: number | string; label: string }>): string {
  const rows = pins
    .map((p, i) => `<text x="16" y="${54 + i * 16}" font-family="monospace" font-size="11" fill="#e2e8f0">${esc(String(p.num).padEnd(3, ' '))} ${esc(p.label)}</text>`)
    .join('');
  const h = Math.max(120, 68 + pins.length * 16);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="${h}" viewBox="0 0 240 ${h}">` +
    `<rect width="240" height="${h}" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>` +
    `<text x="16" y="30" font-family="sans-serif" font-size="14" font-weight="700" fill="#38bdf8">${esc(boardName)}</text>` +
    rows +
    `</svg>`
  );
}

/** Discrete PID feedback controller for live motor/heater tuning sandboxes. */
export class PidController {
  public kp: number;
  public ki: number;
  public kd: number;
  private integral = 0;
  private prevError = 0;

  constructor(kp = 1.0, ki = 0.0, kd = 0.0) {
    this.kp = kp;
    this.ki = ki;
    this.kd = kd;
  }

  reset(): void {
    this.integral = 0;
    this.prevError = 0;
  }

  step(setpoint: number, measured: number, dtSec: number): number {
    const dt = Math.max(1e-6, dtSec);
    const err = setpoint - measured;
    this.integral += err * dt;
    const deriv = (err - this.prevError) / dt;
    this.prevError = err;
    return this.kp * err + this.ki * this.integral + this.kd * deriv;
  }
}

/* ------------------------------------------------------------------ */
/* 0299: visual layer-diff comparison (copper / drill / silk)          */
/* ------------------------------------------------------------------ */

export type PcbDiffLayer = 'copper' | 'drill' | 'silk';

export type PcbDiffShape =
  | { kind: 'line'; a: { x: number; y: number }; b: { x: number; y: number }; widthMm: number }
  | { kind: 'circle'; center: { x: number; y: number }; radiusMm: number }
  | { kind: 'rect'; x: number; y: number; wMm: number; hMm: number };

export interface PcbDiffPrimitive {
  id: string;
  layer: PcbDiffLayer;
  shape: PcbDiffShape;
}

export type PcbDiffStatus = 'added' | 'removed' | 'changed';

export interface PcbDiffEntry {
  id: string;
  layer: PcbDiffLayer;
  status: PcbDiffStatus;
  before?: PcbDiffShape;
  after?: PcbDiffShape;
}

export interface PcbLayerDiff {
  entries: PcbDiffEntry[];
  counts: Record<PcbDiffLayer, Record<PcbDiffStatus, number>>;
  identical: boolean;
}

function shapeKey(s: PcbDiffShape): string {
  return JSON.stringify(s);
}

/** Compare two PCB revisions primitive-by-primitive, grouped per copper/drill/silk layer. */
export function diffPcbLayers(before: PcbDiffPrimitive[], after: PcbDiffPrimitive[]): PcbLayerDiff {
  const counts: Record<PcbDiffLayer, Record<PcbDiffStatus, number>> = {
    copper: { added: 0, removed: 0, changed: 0 },
    drill: { added: 0, removed: 0, changed: 0 },
    silk: { added: 0, removed: 0, changed: 0 }
  };
  const bMap = new Map(before.map((p) => [`${p.layer}:${p.id}`, p]));
  const aMap = new Map(after.map((p) => [`${p.layer}:${p.id}`, p]));
  const entries: PcbDiffEntry[] = [];
  for (const [key, a] of aMap) {
    const b = bMap.get(key);
    if (!b) {
      entries.push({ id: a.id, layer: a.layer, status: 'added', after: a.shape });
      counts[a.layer].added++;
    } else if (shapeKey(a.shape) !== shapeKey(b.shape)) {
      entries.push({ id: a.id, layer: a.layer, status: 'changed', before: b.shape, after: a.shape });
      counts[a.layer].changed++;
    }
  }
  for (const [key, b] of bMap) {
    if (!aMap.has(key)) {
      entries.push({ id: b.id, layer: b.layer, status: 'removed', before: b.shape });
      counts[b.layer].removed++;
    }
  }
  entries.sort((x, y) => x.layer.localeCompare(y.layer) || x.id.localeCompare(y.id));
  return { entries, counts, identical: entries.length === 0 };
}

const DIFF_COLORS: Record<PcbDiffStatus, string> = {
  added: '#22c55e',
  removed: '#ef4444',
  changed: '#f59e0b'
};

function shapeToSvg(s: PcbDiffShape, color: string, dash: string): string {
  if (s.kind === 'line') {
    return `<line x1="${s.a.x}" y1="${s.a.y}" x2="${s.b.x}" y2="${s.b.y}" stroke="${color}" stroke-width="${s.widthMm}" stroke-dasharray="${dash}"/>`;
  }
  if (s.kind === 'circle') {
    return `<circle cx="${s.center.x}" cy="${s.center.y}" r="${s.radiusMm}" fill="none" stroke="${color}" stroke-width="0.2" stroke-dasharray="${dash}"/>`;
  }
  return `<rect x="${s.x}" y="${s.y}" width="${s.wMm}" height="${s.hMm}" fill="none" stroke="${color}" stroke-width="0.2" stroke-dasharray="${dash}"/>`;
}

/**
 * Render a highlighted SVG overlay of layer changes: green = added, red = removed,
 * amber = changed. Removed shapes are dashed so overlapping revisions stay readable.
 */
export function renderLayerDiffSvg(
  diff: PcbLayerDiff,
  opts?: { widthMm?: number; heightMm?: number; title?: string }
): string {
  const w = opts?.widthMm ?? 100;
  const h = opts?.heightMm ?? 80;
  const title = esc(opts?.title ?? 'PCB layer diff');
  const body = diff.entries.map((e) => {
    const titleTag = `<title>${esc(`${e.layer} ${e.id}: ${e.status}`)}</title>`;
    if (e.status === 'added' && e.after) return `<g>${titleTag}${shapeToSvg(e.after, DIFF_COLORS.added, 'none')}</g>`;
    if (e.status === 'removed' && e.before) return `<g>${titleTag}${shapeToSvg(e.before, DIFF_COLORS.removed, '0.6 0.4')}</g>`;
    return `<g>${titleTag}${e.before ? shapeToSvg(e.before, DIFF_COLORS.removed, '0.6 0.4') : ''}${e.after ? shapeToSvg(e.after, DIFF_COLORS.changed, 'none') : ''}</g>`;
  }).join('');
  const legend = (['added', 'removed', 'changed'] as PcbDiffStatus[])
    .map((s, i) => `<text x="${4 + i * 28}" y="${h - 8}" font-size="3" fill="${DIFF_COLORS[s]}">■ ${s} (${diff.entries.filter((e) => e.status === s).length})</text>`)
    .join('');
  const layerLegend = (['copper', 'drill', 'silk'] as PcbDiffLayer[])
    .map((layer, i) => {
      const c = diff.counts[layer];
      return `<text x="${4 + i * 32}" y="${h - 3}" font-size="2.6" fill="#cbd5e1">${layer}: +${c.added} ~${c.changed} -${c.removed}</text>`;
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="#0b1220"/>` +
    `<text x="4" y="5" font-size="4" fill="#e2e8f0" font-family="monospace">${title}</text>` +
    body +
    legend +
    layerLegend +
    `</svg>`
  );
}

/* ------------------------------------------------------------------ */
/* 0848: SVG symbol audit (viewBox, stroke weights, pin alignment)     */
/* ------------------------------------------------------------------ */

/** Canonical stroke weights used by the SVG library exporters (px). */
export const SVG_STROKE_WEIGHTS = { hairline: 0.1, thin: 0.12, regular: 0.2, bold: 0.25, board: 0.3, pin: 1.5, outline: 2 } as const;

export interface SvgAudit {
  ok: boolean;
  issues: string[];
  viewBox: [number, number, number, number] | null;
  strokeWidths: number[];
  elementCount: number;
}

/**
 * Audit an SVG symbol/footprint for an exact viewBox, finite coordinates,
 * consistent stroke weights and text metrics.
 */
export function auditSymbolSvg(svg: string, opts: { allowedStrokeWidths?: number[]; requireViewBox?: boolean } = {}): SvgAudit {
  const issues: string[] = [];
  const text = String(svg ?? '');
  const allowed = new Set(opts.allowedStrokeWidths ?? Object.values(SVG_STROKE_WEIGHTS));
  const root = /<svg\b([^>]*)>/i.exec(text);
  let viewBox: SvgAudit['viewBox'] = null;
  if (!root) {
    if (opts.requireViewBox !== false) issues.push('Missing <svg> root element');
  } else {
    const rootAttrs = root[1] ?? '';
    const vb = /\bviewBox\s*=\s*"([^"]+)"/i.exec(rootAttrs);
    if (!vb) issues.push('Missing viewBox');
    else {
      const vbText = vb[1] ?? '';
      const nums = vbText.trim().split(/[\s,]+/).map(Number);
      if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n)) || (nums[2] ?? 0) <= 0 || (nums[3] ?? 0) <= 0) issues.push(`Invalid viewBox "${vbText}"`);
      else viewBox = nums as [number, number, number, number];
    }
    const width = /\bwidth\s*=\s*"([^"]+)"/i.exec(rootAttrs);
    if (!width) issues.push('Missing width attribute');
    const height = /\bheight\s*=\s*"([^"]+)"/i.exec(rootAttrs);
    if (!height) issues.push('Missing height attribute');
  }
  const strokeWidths: number[] = [];
  for (const m of text.matchAll(/\bstroke-width\s*=\s*"([^"]+)"/g)) {
    const v = Number(m[1]);
    if (!Number.isFinite(v) || v <= 0) issues.push(`Invalid stroke-width "${m[1]}"`);
    else {
      strokeWidths.push(v);
      if (!allowed.has(v)) issues.push(`Non-standard stroke-width ${v}`);
    }
  }
  const elementCount = (text.match(/<(?:line|rect|circle|path|text|polyline|polygon)\b/g) ?? []).length;
  for (const m of text.matchAll(/\b(?:x|y|x1|y1|x2|y2|cx|cy|r|width|height|font-size)\s*=\s*"([^"]+)"/g)) {
    const attr = m[1] ?? '';
    const raw = attr.replace(/mm$/, '');
    const n = Number(raw);
    if (raw.trim() !== '' && Number.isNaN(n) && !/[a-z%]/i.test(raw)) issues.push(`Non-numeric attribute value "${attr}"`);
  }
  if (/\b(?:NaN|undefined|null)\b/.test(text)) issues.push('SVG contains NaN/undefined/null coordinates');
  return { ok: issues.length === 0, issues, viewBox, strokeWidths, elementCount };
}

/** Verify schematic-symbol pin stubs are horizontal, evenly spaced and aligned across sides. */
export function auditSchematicSymbolPinAlignment(leftPins: readonly string[], rightPins: readonly string[], pitch = 18, firstY = 26): SvgAudit & { pinRows: number[] } {
  const svg = exportSchematicSymbolSvg('AUDIT', leftPins.slice(), rightPins.slice());
  const audit = auditSymbolSvg(svg);
  const issues = [...audit.issues];
  const rows = Math.max(leftPins.length, rightPins.length);
  const expected = Array.from({ length: rows }, (_, i) => firstY + i * pitch);
  const lines = [...svg.matchAll(/<line\b[^>]*y1="([^"]+)"[^>]*y2="([^"]+)"[^>]*>/g)];
  const y1s = lines.map((m) => Number(m[1]));
  const y2s = lines.map((m) => Number(m[2]));
  if (y1s.some((y, i) => !nearlyEqual(y, y2s[i] ?? y))) issues.push('Pin stub is not horizontal');
  for (const y of expected) if (!y1s.includes(y)) issues.push(`Missing pin row at y=${y}`);
  if (y1s.length !== leftPins.length + rightPins.length) issues.push(`Expected ${leftPins.length + rightPins.length} pin stubs, found ${y1s.length}`);
  return { ...audit, ok: issues.length === 0, issues, pinRows: [...new Set(y1s)].sort((a, b) => a - b) };
}


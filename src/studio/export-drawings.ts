/* Export drawings and print helpers (0419, 0420, 0421-hygiene, 0431, 0438, 0439).
 * Vector PDF with standard fonts and selectable text, 1:1 print calibration,
 * fabrication drawings (dimensions + hole chart), top/bottom assembly drawings
 * with pin-1 markers, and test-point CSV.
 */

import { escapeCsvCell } from './industrial-engine.ts';

export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;

/** Convert millimetres to PDF points. */
export function mmToPt(mm: number): number {
  if (!Number.isFinite(mm)) throw new Error(`Non-finite millimeter value: ${String(mm)}`);
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

/* ------------------------------------------------------------------ */
/* 0419: vector PDF with standard fonts and selectable text            */
/* ------------------------------------------------------------------ */

export interface PdfText {
  xPt: number;
  yPt: number;
  text: string;
  sizePt?: number;
  font?: 'Helvetica' | 'Helvetica-Bold' | 'Courier';
}

export interface PdfLine {
  x1Pt: number;
  y1Pt: number;
  x2Pt: number;
  y2Pt: number;
  widthPt?: number;
  dashPt?: readonly number[];
}

export interface PdfCircle {
  cxPt: number;
  cyPt: number;
  rPt: number;
  widthPt?: number;
  fill?: boolean;
}

export interface PdfPage {
  widthPt: number;
  heightPt: number;
  texts?: readonly PdfText[];
  lines?: readonly PdfLine[];
  circles?: readonly PdfCircle[];
}

export interface PdfMeta {
  title?: string;
  author?: string;
  subject?: string;
  createdIso?: string;
}

function pdfEscape(text: string): string {
  // Standard fonts use WinAnsi; keep printable ASCII and escape PDF string delimiters.
  const ascii = String(text ?? '').replace(/[^\x20-\x7e]/g, '?');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function num(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`PDF value is not finite: ${String(value)}`);
  return (Math.round(value * 1000) / 1000).toString();
}

function contentStream(page: PdfPage): string {
  const ops: string[] = ['q'];
  for (const line of page.lines ?? []) {
    ops.push(`${num(line.widthPt ?? 0.5)} w`);
    if (line.dashPt && line.dashPt.length) ops.push(`[${line.dashPt.map(num).join(' ')}] 0 d`);
    else ops.push('[] 0 d');
    ops.push(`${num(line.x1Pt)} ${num(line.y1Pt)} m ${num(line.x2Pt)} ${num(line.y2Pt)} l S`);
  }
  for (const circle of page.circles ?? []) {
    const k = 0.5522847498307936;
    const r = circle.rPt;
    const cx = circle.cxPt;
    const cy = circle.cyPt;
    ops.push(`${num(circle.widthPt ?? 0.5)} w`);
    ops.push(
      `${num(cx + r)} ${num(cy)} m ` +
      `${num(cx + r)} ${num(cy + k * r)} ${num(cx + k * r)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c ` +
      `${num(cx - k * r)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k * r)} ${num(cx - r)} ${num(cy)} c ` +
      `${num(cx - r)} ${num(cy - k * r)} ${num(cx - k * r)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c ` +
      `${num(cx + k * r)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k * r)} ${num(cx + r)} ${num(cy)} c ` +
      (circle.fill ? 'f' : 'S')
    );
  }
  for (const text of page.texts ?? []) {
    const font = text.font ?? 'Helvetica';
    const fontRes = font === 'Helvetica-Bold' ? '/F2' : font === 'Courier' ? '/F3' : '/F1';
    ops.push('BT', `${fontRes} ${num(text.sizePt ?? 10)} Tf`, `1 0 0 1 ${num(text.xPt)} ${num(text.yPt)} Tm`, `(${pdfEscape(text.text)}) Tj`, 'ET');
  }
  ops.push('Q');
  return ops.join('\n');
}

function pdfDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid PDF creation date "${iso}".`);
  const p = (n: number) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/**
 * Build a valid multi-page vector PDF (PDF 1.4) with base-14 Helvetica/Courier
 * font resources and real text operators, so text stays selectable and searchable.
 */
export function buildVectorPdf(pages: readonly PdfPage[], meta: PdfMeta = {}): string {
  if (pages.length === 0) throw new Error('A PDF needs at least one page.');
  const objects: string[] = [];
  const addObject = (body: string): number => {
    objects.push(body);
    return objects.length;
  };
  const pageIds: number[] = [];
  const pageObjectIds: number[] = [];
  for (const page of pages) {
    if (!(page.widthPt > 0) || !(page.heightPt > 0)) throw new Error('PDF page dimensions must be positive.');
    const content = contentStream(page);
    const contentId = addObject(`<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`);
    pageIds.push(contentId);
  }
  const fontIds = {
    'Helvetica': addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    'Helvetica-Bold': addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    'Courier': addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>')
  };
  const pagesId = objects.length + pages.length + 1;
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    if (!page) continue;
    pageObjectIds.push(addObject(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(page.widthPt)} ${num(page.heightPt)}] ` +
      `/Resources << /Font << /F1 ${fontIds['Helvetica']} 0 R /F2 ${fontIds['Helvetica-Bold']} 0 R /F3 ${fontIds['Courier']} 0 R >> >> ` +
      `/Contents ${pageIds[i]} 0 R >>`
    ));
  }
  const actualPagesId = addObject(`<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`);
  if (actualPagesId !== pagesId) throw new Error(`Internal PDF page-tree id mismatch (${actualPagesId} != ${pagesId}).`);
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const infoParts = [`/Producer (Schemarick Studio)`];
  if (meta.title) infoParts.push(`/Title (${pdfEscape(meta.title)})`);
  if (meta.author) infoParts.push(`/Author (${pdfEscape(meta.author)})`);
  if (meta.subject) infoParts.push(`/Subject (${pdfEscape(meta.subject)})`);
  if (meta.createdIso) infoParts.push(`/CreationDate (${pdfDate(meta.createdIso)})`);
  const infoId = addObject(`<< ${infoParts.join(' ')} >>`);

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(new TextEncoder().encode(out).length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = new TextEncoder().encode(out).length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return out;
}

/** Bounding box of assembly parts in millimetres. */
export interface AssemblyPart {
  ref: string;
  xMm: number;
  yMm: number;
  side: 'top' | 'bottom';
  rotationDeg?: number;
  footprintWMm?: number;
  footprintHMm?: number;
  /** Pin-1 pad centre (mm). */
  pin1?: { xMm: number; yMm: number };
}

export interface AssemblyDrawingOptions {
  side: 'top' | 'bottom';
  parts: readonly AssemblyPart[];
  boardWidthMm: number;
  boardHeightMm: number;
  title?: string;
  revision?: string | undefined;
  /** Refdes label offset in mm. */
  labelOffsetMm?: number;
}

function assertBoard(widthMm: number, heightMm: number): void {
  if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) {
    throw new Error('Board dimensions must be positive finite millimetres.');
  }
}

/* ------------------------------------------------------------------ */
/* 0420: 1:1 print calibration                                        */
/* ------------------------------------------------------------------ */

export interface PrintCalibrationOptions {
  /** Mirror horizontally for toner transfer / transparency. */
  mirror?: boolean;
  /** Page width in mm (default 100). */
  widthMm?: number;
  /** Page height in mm (default 60). */
  heightMm?: number;
  /** Ruler length in mm (default 100). */
  rulerMm?: number;
  title?: string;
}

/** 1:1 physical calibration SVG: exact mm page, 1-inch and 100 mm rulers, mirror toggle. */
export function buildPrintCalibrationSvg(opts: PrintCalibrationOptions = {}): string {
  const widthMm = opts.widthMm ?? 100;
  const heightMm = opts.heightMm ?? 60;
  const rulerMm = Math.min(opts.rulerMm ?? 100, widthMm - 10);
  if (!(widthMm > 10) || !(heightMm > 10) || !(rulerMm > 0)) throw new Error('Calibration page needs positive dimensions.');
  const x0 = 5;
  const y0 = 20;
  const ticks: string[] = [];
  for (let mm = 0; mm <= rulerMm; mm++) {
    const long = mm % 10 === 0;
    const inch = mm % 25.4 === 0 && mm > 0;
    const len = inch ? 6 : long ? 4.5 : 2;
    ticks.push(`<line x1="${(x0 + mm).toFixed(3)}" y1="${y0}" x2="${(x0 + mm).toFixed(3)}" y2="${(y0 - len).toFixed(3)}" stroke="#000" stroke-width="0.15"/>`);
    if (long) ticks.push(`<text x="${(x0 + mm).toFixed(3)}" y="${y0 + 4}" font-size="2.2" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${mm}</text>`);
  }
  ticks.push(`<text x="${(x0 + 25.4).toFixed(3)}" y="${y0 - 8}" font-size="2.4" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">1 inch</text>`);
  const content = `<g id="calibration">${ticks.join('')}</g>`;
  const mirrored = opts.mirror ? `<g transform="translate(${widthMm} 0) scale(-1 1)">${content}</g>` : content;
  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${heightMm}" width="${widthMm}mm" height="${heightMm}mm">` +
    `<rect width="${widthMm}" height="${heightMm}" fill="#fff"/>` +
    `<text x="${x0}" y="8" font-size="3" font-family="Helvetica, Arial, sans-serif">${escapeXml(opts.title ?? 'Schemarick 1:1 print calibration')}${opts.mirror ? ' (mirrored)' : ''}</text>` +
    mirrored +
    `<text x="${x0}" y="${y0 + 14}" font-size="2.2" font-family="Helvetica, Arial, sans-serif">Measure the 100 mm ruler: it must read exactly 100 mm at 100% print scale.</text>` +
    `</svg>`;
}

/* ------------------------------------------------------------------ */
/* SVG hygiene helpers (0421)                                         */
/* ------------------------------------------------------------------ */

/** Escape XML text/attribute content. */
export function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Sanitize an SVG element id to `[A-Za-z_][A-Za-z0-9_.-]*`. */
export function sanitizeSvgId(raw: string, fallback = 'id'): string {
  const cleaned = String(raw ?? '').replace(/[^A-Za-z0-9_.-]/g, '_').replace(/^[^A-Za-z_]+/, '');
  return cleaned || fallback;
}

export interface SvgHygieneReport {
  ok: boolean;
  errors: string[];
  ids: string[];
}

/** Validate exported SVG: unique sanitized ids, viewBox, physical dimensions, escaped text. */
export function validateSvgExportHygiene(svg: string): SvgHygieneReport {
  const errors: string[] = [];
  const text = String(svg ?? '');
  if (!/^<\?xml|^<svg/.test(text.trim())) errors.push('SVG must start with an XML declaration or <svg>.');
  if (!/<svg[^>]*\bviewBox="[^"]+"/.test(text)) errors.push('SVG is missing an explicit viewBox.');
  if (!/<svg[^>]*\bwidth="[\d.]+mm"/.test(text) || !/<svg[^>]*\bheight="[\d.]+mm"/.test(text)) {
    errors.push('SVG must declare physical width/height in mm.');
  }
  const ids: string[] = [];
  for (const m of text.matchAll(/\bid="([^"]*)"/g)) {
    const id = m[1];
    if (id === undefined) continue;
    ids.push(id);
    if (!/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id)) errors.push(`Invalid SVG id "${id}".`);
  }
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const dupe of new Set(dupes)) errors.push(`Duplicate SVG id "${dupe}".`);
  if (/<script\b/i.test(text)) errors.push('SVG must not contain <script>.');
  if (/\son\w+\s*=/i.test(text)) errors.push('SVG must not contain inline event handlers.');
  if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(text)) errors.push('SVG contains an unescaped ampersand.');
  return { ok: errors.length === 0, errors, ids };
}

function svgDoc(widthMm: number, heightMm: number, body: string, title: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${heightMm}" width="${widthMm}mm" height="${heightMm}mm">` +
    `<title>${escapeXml(title)}</title>${body}</svg>`;
}

/* ------------------------------------------------------------------ */
/* 0431: fabrication drawing                                          */
/* ------------------------------------------------------------------ */

export interface FabDrawingHole {
  xMm: number;
  yMm: number;
  diameterMm: number;
  plated: boolean;
}

export interface FabDrawingInput {
  boardWidthMm: number;
  boardHeightMm: number;
  thicknessMm?: number;
  title?: string;
  revision?: string;
  holes: readonly FabDrawingHole[];
}

const DRILL_SYMBOLS = ['\u25cf', '\u25a0', '\u25b2', '\u25c6', '\u2715', '+', '\u25cb', '\u25a1', '\u25b3', '\u25c7'] as const;

export interface DrillSymbolRow {
  tool: string;
  symbol: string;
  diameterMm: number;
  plated: boolean;
  count: number;
}

/** Group holes into a drill-symbol table (unique diameter + plating). */
export function buildDrillSymbolTable(holes: readonly FabDrawingHole[]): DrillSymbolRow[] {
  const map = new Map<string, DrillSymbolRow>();
  for (const hole of holes) {
    if (!Number.isFinite(hole.diameterMm) || hole.diameterMm <= 0) throw new Error(`Invalid hole diameter ${String(hole.diameterMm)}.`);
    const key = `${hole.plated ? 'P' : 'N'}:${hole.diameterMm.toFixed(3)}`;
    const existing = map.get(key);
    if (existing) { existing.count++; continue; }
    const index = map.size;
    map.set(key, {
      tool: `T${index + 1}`,
      symbol: DRILL_SYMBOLS[index % DRILL_SYMBOLS.length] ?? '',
      diameterMm: hole.diameterMm,
      plated: hole.plated,
      count: 1
    });
  }
  return [...map.values()].sort((a, b) => Number(a.plated) - Number(b.plated) || b.diameterMm - a.diameterMm);
}

/** Fabrication drawing layer: board dimensions, drill symbols and hole chart. */
export function buildFabDrawingSvg(input: FabDrawingInput): string {
  assertBoard(input.boardWidthMm, input.boardHeightMm);
  const margin = 24;
  const width = input.boardWidthMm + margin * 2;
  const chartH = 8 + Math.max(1, buildDrillSymbolTable(input.holes).length) * 5.5;
  const height = input.boardHeightMm + margin * 2 + chartH;
  const bx = margin;
  const by = margin;
  const table = buildDrillSymbolTable(input.holes);
  const dim = (x1: number, y1: number, x2: number, y2: number, label: string) => {
    const arrow = (x: number, y: number, dir: number) =>
      `<path d="M${x} ${y} l${dir * 2} 1 l0 -2 z" fill="#000"/>`;
    return `<g class="dimension"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="0.2"/>` +
      arrow(x1, y1, 1) + arrow(x2, y2, -1) +
      `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 1.5}" font-size="2.5" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${escapeXml(label)}</text></g>`;
  };
  const holeMarks = input.holes.map((hole) => {
    const key = `${hole.plated ? 'P' : 'N'}:${hole.diameterMm.toFixed(3)}`;
    const row = table.find((r) => `${r.plated ? 'P' : 'N'}:${r.diameterMm.toFixed(3)}` === key);
    return `<text x="${bx + hole.xMm}" y="${by + input.boardHeightMm - hole.yMm}" font-size="3.4" text-anchor="middle" dominant-baseline="middle" font-family="monospace">${escapeXml(row?.symbol ?? '?')}</text>`;
  }).join('');
  const rows = table.map((row, i) =>
    `<text x="${bx}" y="${by + input.boardHeightMm + 12 + i * 5.5}" font-size="2.8" font-family="monospace">${escapeXml(`${row.symbol}  ${row.tool.padEnd(4)} ${row.diameterMm.toFixed(3)} mm  ${row.plated ? 'PTH ' : 'NPTH'}  x${row.count}`)}</text>`
  ).join('');
  const title = input.title ?? 'Fabrication Drawing';
  const body =
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#fff"/>` +
    `<text x="${bx}" y="${by - 12}" font-size="4" font-weight="700" font-family="Helvetica, Arial, sans-serif">${escapeXml(title)}${input.revision ? ` Rev ${escapeXml(input.revision)}` : ''}</text>` +
    `<rect x="${bx}" y="${by}" width="${input.boardWidthMm}" height="${input.boardHeightMm}" fill="none" stroke="#000" stroke-width="0.35"/>` +
    holeMarks +
    dim(bx, by + input.boardHeightMm + 8, bx + input.boardWidthMm, by + input.boardHeightMm + 8, `${input.boardWidthMm.toFixed(2)} mm`) +
    dim(bx + input.boardWidthMm + 8, by, bx + input.boardWidthMm + 8, by + input.boardHeightMm, `${input.boardHeightMm.toFixed(2)} mm`) +
    `<text x="${bx}" y="${by + input.boardHeightMm + 5.5}" font-size="2.2" font-family="Helvetica, Arial, sans-serif">Thickness ${(input.thicknessMm ?? 1.6).toFixed(2)} mm · ${input.holes.length} holes</text>` +
    rows;
  return svgDoc(width, height, body, title);
}

/* ------------------------------------------------------------------ */
/* 0438: assembly drawings                                           */
/* ------------------------------------------------------------------ */

/** Assembly drawing SVG for one side, with refdes labels and pin-1 markers. */
export function buildAssemblyDrawingSvg(opts: AssemblyDrawingOptions): string {
  assertBoard(opts.boardWidthMm, opts.boardHeightMm);
  const margin = 12;
  const width = opts.boardWidthMm + margin * 2;
  const height = opts.boardHeightMm + margin * 2 + 8;
  const bx = margin;
  const by = margin;
  const parts = opts.parts.filter((p) => p.side === opts.side);
  const labelOffset = opts.labelOffsetMm ?? 1.6;
  const items = parts.map((part, i) => {
    const w = part.footprintWMm ?? 4;
    const h = part.footprintHMm ?? 2;
    const cx = bx + part.xMm;
    const cy = by + (opts.side === 'bottom' ? opts.boardHeightMm - part.yMm : part.yMm);
    const pin1 = part.pin1
      ? { x: bx + part.pin1.xMm, y: by + (opts.side === 'bottom' ? opts.boardHeightMm - part.pin1.yMm : part.pin1.yMm) }
      : null;
    const id = sanitizeSvgId(`part-${part.ref}`, `part-${i}`);
    return `<g id="${id}" class="component">` +
      `<rect x="${(cx - w / 2).toFixed(3)}" y="${(cy - h / 2).toFixed(3)}" width="${w}" height="${h}" rx="0.5" fill="none" stroke="#000" stroke-width="0.25"/>` +
      (pin1 ? `<circle cx="${pin1.x.toFixed(3)}" cy="${pin1.y.toFixed(3)}" r="0.8" fill="#000"/>` : '') +
      `<text x="${(cx).toFixed(3)}" y="${(cy - h / 2 - labelOffset).toFixed(3)}" font-size="2.2" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${escapeXml(part.ref)}</text>` +
      (part.rotationDeg ? `<text x="${cx.toFixed(3)}" y="${(cy + 0.8).toFixed(3)}" font-size="1.6" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${escapeXml(`${Math.round(part.rotationDeg)}°`)}</text>` : '') +
      `</g>`;
  }).join('');
  const outline = `<rect x="${bx}" y="${by}" width="${opts.boardWidthMm}" height="${opts.boardHeightMm}" fill="none" stroke="#000" stroke-width="0.4"/>`;
  const title = opts.title ?? `Assembly Drawing — ${opts.side === 'top' ? 'Top' : 'Bottom'} Side`;
  const mirrored = opts.side === 'bottom'
    ? `<g transform="translate(${width} 0) scale(-1 1)">${outline}${items}</g>`
    : `${outline}${items}`;
  const body =
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#fff"/>` +
    `<text x="${bx}" y="${by - 5}" font-size="3.6" font-weight="700" font-family="Helvetica, Arial, sans-serif">${escapeXml(title)}${opts.revision ? ` Rev ${escapeXml(opts.revision)}` : ''}</text>` +
    mirrored +
    `<text x="${bx}" y="${height - 4}" font-size="2.2" font-family="Helvetica, Arial, sans-serif">${opts.side === 'bottom' ? 'Bottom view (mirrored X) · ' : 'Top view · '}${parts.length} components · pin-1 marker = filled circle</text>`;
  return svgDoc(width, height, body, title);
}

/** Convert an assembly drawing into a vector PDF page. */
export function assemblyDrawingToPdfPage(opts: AssemblyDrawingOptions): PdfPage {
  assertBoard(opts.boardWidthMm, opts.boardHeightMm);
  const parts = opts.parts.filter((p) => p.side === opts.side);
  const lines: PdfLine[] = [];
  const texts: PdfText[] = [];
  const circles: PdfCircle[] = [];
  const border = 10;
  const flip = (yMm: number) => mmToPt(opts.boardHeightMm - yMm);
  const x = (xMm: number) => mmToPt(xMm) + border;
  const y = (yMm: number) => flip(yMm) + border;
  lines.push({ x1Pt: border, y1Pt: border, x2Pt: border + mmToPt(opts.boardWidthMm), y2Pt: border, widthPt: 1 });
  lines.push({ x1Pt: border + mmToPt(opts.boardWidthMm), y1Pt: border, x2Pt: border + mmToPt(opts.boardWidthMm), y2Pt: border + mmToPt(opts.boardHeightMm), widthPt: 1 });
  lines.push({ x1Pt: border + mmToPt(opts.boardWidthMm), y1Pt: border + mmToPt(opts.boardHeightMm), x2Pt: border, y2Pt: border + mmToPt(opts.boardHeightMm), widthPt: 1 });
  lines.push({ x1Pt: border, y1Pt: border + mmToPt(opts.boardHeightMm), x2Pt: border, y2Pt: border, widthPt: 1 });
  texts.push({ xPt: border, yPt: border + mmToPt(opts.boardHeightMm) + 14, text: opts.title ?? `Assembly ${opts.side}`, sizePt: 12, font: 'Helvetica-Bold' });
  for (const part of parts) {
    const w = mmToPt(part.footprintWMm ?? 4);
    const h = mmToPt(part.footprintHMm ?? 2);
    const cx = x(part.xMm);
    const cy = y(part.yMm);
    lines.push({ x1Pt: cx - w / 2, y1Pt: cy - h / 2, x2Pt: cx + w / 2, y2Pt: cy - h / 2, widthPt: 0.7 });
    lines.push({ x1Pt: cx + w / 2, y1Pt: cy - h / 2, x2Pt: cx + w / 2, y2Pt: cy + h / 2, widthPt: 0.7 });
    lines.push({ x1Pt: cx + w / 2, y1Pt: cy + h / 2, x2Pt: cx - w / 2, y2Pt: cy + h / 2, widthPt: 0.7 });
    lines.push({ x1Pt: cx - w / 2, y1Pt: cy + h / 2, x2Pt: cx - w / 2, y2Pt: cy - h / 2, widthPt: 0.7 });
    texts.push({ xPt: cx - w / 2, yPt: cy + h / 2 + 4, text: part.ref, sizePt: 7 });
    if (part.pin1) circles.push({ cxPt: x(part.pin1.xMm), cyPt: y(part.pin1.yMm), rPt: mmToPt(0.4), fill: true });
  }
  return { widthPt: mmToPt(opts.boardWidthMm) + border * 2, heightPt: mmToPt(opts.boardHeightMm) + border * 2 + 20, lines, texts, circles };
}

/** Assembly drawing PDF with one page per requested side. */
export function buildAssemblyDrawingPdf(opts: Omit<AssemblyDrawingOptions, 'side'> & { sides?: readonly ('top' | 'bottom')[] }, meta: PdfMeta = {}): string {
  const sides = opts.sides ?? ['top', 'bottom'];
  const pages = sides.map((side) => assemblyDrawingToPdfPage({ ...opts, side }));
  return buildVectorPdf(pages, { title: opts.title ?? 'Assembly Drawing', ...meta });
}

/* ------------------------------------------------------------------ */
/* 0419: schematic drawing PDF                                        */
/* ------------------------------------------------------------------ */

export interface SchematicDrawingBlock {
  ref: string;
  value?: string;
  xMm: number;
  yMm: number;
  wMm?: number;
  hMm?: number;
}

export interface SchematicDrawingNet {
  name: string;
  from: { xMm: number; yMm: number };
  to: { xMm: number; yMm: number };
}

export interface SchematicDrawingInput {
  widthMm: number;
  heightMm: number;
  blocks: readonly SchematicDrawingBlock[];
  nets?: readonly SchematicDrawingNet[];
  title?: string;
}

/** Vector schematic drawing page (blocks + labelled nets) as PDF. */
export function buildSchematicDrawingPdf(input: SchematicDrawingInput, meta: PdfMeta = {}): string {
  assertBoard(input.widthMm, input.heightMm);
  const border = 10;
  const page: PdfPage = {
    widthPt: mmToPt(input.widthMm) + border * 2,
    heightPt: mmToPt(input.heightMm) + border * 2 + 14,
    lines: [],
    texts: [{ xPt: border, yPt: mmToPt(input.heightMm) + border + 8, text: input.title ?? 'Schematic Drawing', sizePt: 12, font: 'Helvetica-Bold' }],
    circles: []
  };
  const lines = page.lines as PdfLine[];
  const texts = page.texts as PdfText[];
  for (const net of input.nets ?? []) {
    lines.push({
      x1Pt: border + mmToPt(net.from.xMm),
      y1Pt: border + mmToPt(input.heightMm - net.from.yMm),
      x2Pt: border + mmToPt(net.to.xMm),
      y2Pt: border + mmToPt(input.heightMm - net.to.yMm),
      widthPt: 0.6
    });
    texts.push({
      xPt: border + mmToPt((net.from.xMm + net.to.xMm) / 2),
      yPt: border + mmToPt(input.heightMm - (net.from.yMm + net.to.yMm) / 2) + 3,
      text: net.name,
      sizePt: 6
    });
  }
  for (const block of input.blocks) {
    const w = mmToPt(block.wMm ?? 10);
    const h = mmToPt(block.hMm ?? 6);
    const x = border + mmToPt(block.xMm);
    const y = border + mmToPt(input.heightMm - block.yMm) - h / 2;
    lines.push({ x1Pt: x, y1Pt: y, x2Pt: x + w, y2Pt: y, widthPt: 0.8 });
    lines.push({ x1Pt: x + w, y1Pt: y, x2Pt: x + w, y2Pt: y + h, widthPt: 0.8 });
    lines.push({ x1Pt: x + w, y1Pt: y + h, x2Pt: x, y2Pt: y + h, widthPt: 0.8 });
    lines.push({ x1Pt: x, y1Pt: y + h, x2Pt: x, y2Pt: y, widthPt: 0.8 });
    texts.push({ xPt: x + 2, yPt: y + h / 2, text: `${block.ref}${block.value ? ` ${block.value}` : ''}`, sizePt: 7 });
  }
  return buildVectorPdf([page], { title: input.title ?? 'Schematic Drawing', ...meta });
}

/* ------------------------------------------------------------------ */
/* 0439: test-point CSV                                              */
/* ------------------------------------------------------------------ */

export interface TestPoint {
  ref: string;
  net: string;
  xMm: number;
  yMm: number;
  side: 'Top' | 'Bottom';
  diameterMm: number;
  type: 'pad' | 'via' | 'testpad' | 'hole';
}

export const TEST_POINT_COLUMNS = ['Ref', 'Net', 'X_mm', 'Y_mm', 'Side', 'Diameter_mm', 'Type'] as const;

/** ICT / flying-probe test-point coordinate CSV. */
export function buildTestPointCsv(points: readonly TestPoint[]): string {
  const rows: string[] = [TEST_POINT_COLUMNS.map((c) => escapeCsvCell(c)).join(',')];
  for (const p of points) {
    if (!Number.isFinite(p.xMm) || !Number.isFinite(p.yMm)) throw new Error(`Test point ${p.ref} has a non-finite coordinate.`);
    if (!Number.isFinite(p.diameterMm) || p.diameterMm <= 0) throw new Error(`Test point ${p.ref} has an invalid diameter.`);
    rows.push([p.ref, p.net, p.xMm.toFixed(3), p.yMm.toFixed(3), p.side, p.diameterMm.toFixed(3), p.type].map((c) => escapeCsvCell(c)).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

/* Pure helpers wiring existing DRC, ERC, IPC-2221, Bode & Oscilloscope modules into Studio UI. */
import { ipc2221CurrentCapacityA, ipc2221MinTraceWidthMm } from './pcb-tools.ts';
import { rcBodeSweep } from './sim-analysis.ts';
import { sanitizeZipEntryName } from './zip.ts';
import { safeImageSrc } from './part-generators.ts';
import type { BodePoint } from './sim-analysis.ts';
import type { RectBox } from './schematic.ts';
import type { CircuitInstance, ErcFinding, Netlist } from '../types/schemarick.d.ts';

export interface AnnotatedFinding extends ErcFinding {
  source: 'erc' | 'drc';
  rule?: string;
  instId?: string;
  ref?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

/** JS-side PCB DRC check for overlapping component footprints and tight clearances (works with or without WASM). */
export function checkPcbRectDrc(
  rects: RectBox[],
  minClearancePx = 6,
  mmPerPx = 2.54 / 18
): AnnotatedFinding[] {
  const out: AnnotatedFinding[] = [];
  if (!rects || rects.length < 2) return out;
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    if (a === undefined) continue;
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j];
      if (b === undefined) continue;
      const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
      const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      const gapPx = Math.max(gapX, gapY);
      if (gapPx < 0) {
        const ix = Math.max(a.x, b.x);
        const iy = Math.max(a.y, b.y);
        const iw = Math.max(6, Math.min(a.x + a.w, b.x + b.w) - ix);
        const ih = Math.max(6, Math.min(a.y + a.h, b.y + b.h) - iy);
        out.push({
          kind: 'error',
          source: 'drc',
          rule: 'overlap',
          instId: a.id,
          x: ix,
          y: iy,
          w: iw,
          h: ih,
          message: `Footprint overlap between two parts (${Math.round(Math.abs(Math.min(gapX, gapY)) * mmPerPx * 10) / 10} mm intrusion).`
        });
      } else if (gapPx < minClearancePx) {
        const mm = Math.round(gapPx * mmPerPx * 100) / 100;
        out.push({
          kind: 'warn',
          source: 'drc',
          rule: 'clearance',
          instId: a.id,
          x: Math.min(a.x, b.x) + Math.min(a.w, b.w) / 2,
          y: Math.min(a.y, b.y) + Math.min(a.h, b.h) / 2,
          message: `Tight PCB courtyard spacing: ${mm.toFixed(2)} mm (< ${(minClearancePx * mmPerPx).toFixed(2)} mm recommended).`
        });
      }
    }
  }
  return out;
}

/** Attach schematic/PCB viewBox coordinates and component IDs to ERC findings for overlay markers. */
export function annotateFindings(
  ercFindings: ErcFinding[],
  instances: CircuitInstance[],
  nets: Netlist | null | undefined,
  rects: RectBox[]
): AnnotatedFinding[] {
  const rectById = new Map<string, RectBox>();
  for (const r of rects || []) rectById.set(r.id, r);
  const instByRef = new Map<string, CircuitInstance>();
  for (const inst of instances || []) {
    const key = String(inst.k || '').toUpperCase();
    if (key && !instByRef.has(key)) instByRef.set(key, inst);
  }

  return ercFindings.map((f) => {
    const base: AnnotatedFinding = { ...f, source: 'erc' };
    const netEntry = f.net != null && nets && nets.list ? nets.list[f.net] : undefined;
    if (netEntry && netEntry.pins.length) {
      const firstPin = netEntry.pins[0];
      const r = firstPin ? rectById.get(firstPin.inst) : undefined;
      if (r) {
        base.instId = r.id;
        base.x = r.x;
        base.y = r.y;
        base.w = r.w;
        base.h = r.h;
      }
      return base;
    }

    const msg = String(f.message || '');
    const dupMatch = msg.match(/Duplicate reference designator:\s*([A-Za-z0-9_]+)/i);
    if (dupMatch) {
      const ref = (dupMatch[1] ?? '').toUpperCase();
      base.ref = ref;
      base.rule = 'dup-ref';
      const matches = (instances || []).filter((i) => String(i.k || '').toUpperCase() === ref);
      const target = matches[matches.length - 1] || matches[0];
      const r = target ? rectById.get(target.id) : undefined;
      if (r) {
        base.instId = r.id;
        base.x = r.x;
        base.y = r.y;
        base.w = r.w;
        base.h = r.h;
      }
      return base;
    }

    const ledMatch = msg.match(/^([A-Za-z0-9_]+)\s+is connected straight across power/i);
    if (ledMatch) {
      const ref = (ledMatch[1] ?? '').toUpperCase();
      base.ref = ref;
      base.rule = 'led-resistor';
      const inst = instByRef.get(ref);
      const r = inst ? rectById.get(inst.id) : undefined;
      if (r) {
        base.instId = r.id;
        base.x = r.x;
        base.y = r.y;
        base.w = r.w;
        base.h = r.h;
      }
      return base;
    }

    const shortMatch = msg.match(/net\s+N(\d+)/i);
    if (shortMatch) {
      const ni = parseInt(shortMatch[1] ?? '', 10);
      if (!Number.isNaN(ni)) base.net = ni;
      base.rule = 'short';
      const shortNet = nets && nets.list ? nets.list[ni] : undefined;
      if (shortNet && shortNet.pins.length) {
        const firstPin = shortNet.pins[0];
        const r = firstPin ? rectById.get(firstPin.inst) : undefined;
        if (r) {
          base.instId = r.id;
          base.x = r.x;
          base.y = r.y;
          base.w = r.w;
          base.h = r.h;
        }
      }
      return base;
    }

    if (/single-pin net/i.test(msg)) {
      base.rule = 'floating';
    }
    return base;
  });
}

function escapeXml(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Build an SVG overlay group for ERC/DRC findings to inject cleanly inside the Schematic/PCB SVG viewBox. */
export function buildMarkerOverlaySvg(findings: AnnotatedFinding[]): string {
  const located = findings.filter((f) => typeof f.x === 'number' && typeof f.y === 'number');
  if (!located.length) return '';
  const items = located.map((f, idx) => {
    const color = f.kind === 'error' ? '#ff5f56' : f.kind === 'warn' ? '#ff9f0a' : '#64d2ff';
    const x = f.x as number;
    const y = f.y as number;
    const w = f.w ?? 0;
    const h = f.h ?? 0;
    const bx = w > 0 ? x + w - 4 : x;
    const by = h > 0 ? y - 4 : y;
    const tag = f.source === 'drc' ? 'D' : '!';
    const box = w > 0 && h > 0
      ? `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="5" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 3"/>`
      : `<circle cx="${x}" cy="${y}" r="10" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="1.5" stroke-dasharray="3 2"/>`;
    return `<g data-marker="${idx}" pointer-events="all" style="cursor:help">` +
      `<title>${escapeXml(`[${f.source.toUpperCase()} ${f.kind.toUpperCase()}] ${f.message}`)}</title>` +
      box +
      `<circle cx="${bx}" cy="${by}" r="7.5" fill="${color}" stroke="#0b0f14" stroke-width="1.4"/>` +
      `<text x="${bx}" y="${by + 3}" text-anchor="middle" font-size="9" font-weight="700" font-family="ui-monospace,monospace" fill="#0b0f14">${tag}</text>` +
      `</g>`;
  });
  return `<g data-layer="drc-erc-markers" pointer-events="none">${items.join('')}</g>`;
}

interface Ipc2221Summary {
  currentA: number;
  minWidthMm: number;
  recommendedWidthMm: number;
  traceCapacityA: number;
  copperOz: number;
  tempRiseC: number;
  traceWidthMm: number;
  status: 'ok' | 'tight' | 'under';
}

/** Summarize IPC-2221 min trace width and selected trace current capacity for the PCB readout. */
export function computeIpc2221Summary(
  powerMa: number,
  copperOz = 1,
  tempRiseC = 10,
  traceWidthMm = 0.25
): Ipc2221Summary {
  const safeOz = Math.max(0.5, copperOz);
  const safeRise = Math.max(5, tempRiseC);
  const safeWidth = Math.max(0.1, traceWidthMm);
  const currentA = Math.max(0.01, powerMa / 1000);
  const rawMin = ipc2221MinTraceWidthMm(currentA, safeOz, safeRise);
  const minWidthMm = Math.round(rawMin * 1000) / 1000;
  // Standard fab floor is 0.15 mm; recommend at least 20% headroom above IPC min or 0.20 mm.
  const recommendedWidthMm = Math.round(Math.max(0.2, rawMin * 1.2) * 100) / 100;
  const traceCapacityA = Math.round(ipc2221CurrentCapacityA(safeWidth, safeOz, safeRise) * 100) / 100;
  const ratio = traceCapacityA / currentA;
  const status: 'ok' | 'tight' | 'under' = ratio < 1 ? 'under' : ratio < 1.25 ? 'tight' : 'ok';
  return {
    currentA: Math.round(currentA * 1000) / 1000,
    minWidthMm,
    recommendedWidthMm,
    traceCapacityA,
    copperOz: safeOz,
    tempRiseC: safeRise,
    traceWidthMm: safeWidth,
    status
  };
}

interface LogBodeResult {
  fcHz: number;
  points: BodePoint[];
  minFreqHz: number;
  maxFreqHz: number;
}

/** Compute log-spaced 1st-order RC Bode sweep centered around the filter cutoff frequency. */
export function computeLogBodeSweep(
  rOhm: number,
  cMicroF: number,
  type: 'lowpass' | 'highpass' = 'lowpass',
  decades = 4,
  pointsTotal = 81
): LogBodeResult {
  const r = Math.max(1, rOhm);
  const c = Math.max(1e-6, cMicroF) * 1e-6;
  const fcHz = 1 / (2 * Math.PI * r * c);
  const halfDec = Math.max(1, decades / 2);
  const logCenter = Math.log10(fcHz);
  const logMin = Math.floor(logCenter - halfDec);
  const logMax = logMin + decades;
  const n = Math.max(11, pointsTotal);
  const freqs: number[] = [];
  for (let i = 0; i < n; i++) {
    freqs.push(Math.pow(10, logMin + (decades * i) / (n - 1)));
  }
  const points = rcBodeSweep(r, c, freqs, type);
  return {
    fcHz: Math.round(fcHz * 100) / 100,
    points,
    minFreqHz: Math.pow(10, logMin),
    maxFreqHz: Math.pow(10, logMax)
  };
}

export type ScopeYScale = '3.3' | '5' | '12' | 'auto';

interface ScopeWindow {
  slice: number[];
  yMin: number;
  yMax: number;
  ticks: number[];
}

/** Compute visible sample slice and Y-axis voltage range/ticks for the Studio oscilloscope. */
export function computeScopeWindow(
  pts: number[],
  windowLen: number,
  yScale: ScopeYScale
): ScopeWindow {
  const len = Math.max(10, Math.round(windowLen));
  const slice = pts.length > len ? pts.slice(pts.length - len) : pts.slice();
  if (yScale === '3.3') {
    return { slice, yMin: 0, yMax: 3.3, ticks: [0, 0.825, 1.65, 2.475, 3.3] };
  }
  if (yScale === '12') {
    return { slice, yMin: 0, yMax: 12, ticks: [0, 3, 6, 9, 12] };
  }
  if (yScale === 'auto' && slice.length > 0) {
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < slice.length; i++) {
      const v = slice[i] ?? 0;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    const span = Math.max(0.4, mx - mn);
    const pad = span * 0.15;
    const yMin = Math.max(0, Math.floor((mn - pad) * 10) / 10);
    const yMax = Math.max(yMin + 0.5, Math.ceil((mx + pad) * 10) / 10);
    const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((yMin + ((yMax - yMin) * i) / 4) * 100) / 100);
    return { slice, yMin, yMax, ticks };
  }
  return { slice, yMin: 0, yMax: 5.2, ticks: [0, 1, 2, 3, 4, 5] };
}

/** Format Hz values concisely for Bode plot labels (Hz, kHz, MHz). */
export function formatFreq(hz: number): string {
  if (!Number.isFinite(hz) || hz <= 0) return '—';
  if (hz >= 1e6) return `${(hz / 1e6).toFixed(hz >= 1e7 ? 1 : 2)} MHz`;
  if (hz >= 1e3) return `${(hz / 1e3).toFixed(hz >= 1e4 ? 1 : 2)} kHz`;
  return `${hz.toFixed(hz >= 100 ? 0 : 1)} Hz`;
}

export interface ManualTrace {
  id: string;
  layer: 'top' | 'bottom';
  widthMm: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Build SVG group for user-drawn manual F.Cu (top) and B.Cu (bottom) PCB traces. */
export function buildManualTraceSvg(
  traces: ManualTrace[],
  showTop: boolean,
  showBottom: boolean
): string {
  if (!traces.length) return '';
  const pxPerMm = 18 / 2.54;
  const parts: string[] = [];
  for (const t of traces) {
    if (t.layer === 'top' && !showTop) continue;
    if (t.layer === 'bottom' && !showBottom) continue;
    const col = t.layer === 'top' ? '#f97316' : '#38bdf8';
    const sw = Math.max(1.5, Math.min(10, t.widthMm * pxPerMm));
    parts.push(
      `<line data-manual-trace="${escapeXml(t.id)}" x1="${t.x1.toFixed(1)}" y1="${t.y1.toFixed(1)}" x2="${t.x2.toFixed(1)}" y2="${t.y2.toFixed(1)}" stroke="${col}" stroke-width="${sw.toFixed(2)}" stroke-linecap="round" opacity="0.92"/>` +
      `<circle cx="${t.x1.toFixed(1)}" cy="${t.y1.toFixed(1)}" r="${Math.max(2, sw * 0.65).toFixed(1)}" fill="${col}"/>` +
      `<circle cx="${t.x2.toFixed(1)}" cy="${t.y2.toFixed(1)}" r="${Math.max(2, sw * 0.65).toFixed(1)}" fill="${col}"/>`
    );
  }
  return parts.length ? `<g data-layer="manual-traces">${parts.join('')}</g>` : '';
}

export interface SilkLogo {
  dataUrl: string;
  x: number;
  y: number;
  size: number;
}

/** Build SVG image element for an imported PNG/SVG logo on the PCB silkscreen layer. */
export function buildSilkLogoSvg(logo: SilkLogo | null, showSilk: boolean): string {
  if (!logo || !showSilk || !logo.dataUrl) return '';
  const safeSrc = safeImageSrc(logo.dataUrl);
  if (!safeSrc) return '';
  const safeHref = escapeXml(safeSrc);
  const x = Number.isFinite(logo.x) ? logo.x : 0;
  const y = Number.isFinite(logo.y) ? logo.y : 0;
  const size = Number.isFinite(logo.size) ? Math.max(1, Math.min(4096, logo.size)) : 64;
  return `<g data-layer="silk-logo" pointer-events="none">` +
    `<image href="${safeHref}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet" opacity="0.9"/>` +
    `</g>`;
}

/** Build thermal false-color heatmap overlay group for PCB footprints. */
export function buildThermalOverlaySvg(
  rects: RectBox[],
  instances: CircuitInstance[],
  componentPowerFn: (watts: number, ratedWatts: number) => { ratio: number; color: string; overLimit: boolean }
): string {
  if (!rects.length) return '';
  const instMap = new Map<string, CircuitInstance>();
  instances.forEach((i) => instMap.set(i.id, i));
  const shapes = rects.map((r) => {
    const inst = instMap.get(r.id);
    const slug = (inst && inst.slug) || '';
    const isMcu = /uno|esp32|nano|mega|pico|stm32/.test(slug);
    const isLed = /led/.test(slug);
    const watts = isMcu ? 0.42 : isLed ? 0.06 : 0.08;
    const rated = isMcu ? 0.55 : isLed ? 0.1 : 0.25;
    const heat = componentPowerFn(watts, rated);
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const tempC = Math.round(25 + heat.ratio * 42);
    const pad = 4;
    const badgeW = 34;
    const badgeH = 14;
    return `<g data-thermal="${escapeXml(r.id)}">` +
      `<rect x="${(r.x - pad).toFixed(1)}" y="${(r.y - pad).toFixed(1)}" width="${(r.w + pad * 2).toFixed(1)}" height="${(r.h + pad * 2).toFixed(1)}" rx="8" fill="${heat.color}" fill-opacity="0.22" stroke="${heat.color}" stroke-opacity="0.5" stroke-width="1"/>` +
      `<rect x="${(r.x + 2).toFixed(1)}" y="${(r.y + 2).toFixed(1)}" width="${Math.max(8, r.w - 4).toFixed(1)}" height="${Math.max(8, r.h - 4).toFixed(1)}" rx="5" fill="${heat.color}" fill-opacity="0.34"/>` +
      `<rect x="${(cx - badgeW / 2).toFixed(1)}" y="${(cy - badgeH / 2).toFixed(1)}" width="${badgeW}" height="${badgeH}" rx="4" fill="rgba(11,15,20,0.82)" stroke="${heat.color}" stroke-width="0.9"/>` +
      `<text x="${cx.toFixed(1)}" y="${(cy + 3.4).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" font-family="ui-monospace,monospace" fill="#fff">${tempC}°C</text>` +
      `</g>`;
  });
  return `<g data-layer="thermal-overlay" pointer-events="none">${shapes.join('')}</g>`;
}

/** Format captured oscilloscope multi-channel samples into RFC-4180 CSV. */
export function formatScopeCsv(channels: Record<string, number[]>): string {
  const names = Object.keys(channels);
  if (!names.length) return 'sample\n';
  const maxLen = names.reduce((m, n) => Math.max(m, (channels[n] || []).length), 0);
  const lines = [['sample', ...names].join(',')];
  for (let i = 0; i < maxLen; i++) {
    const row = [String(i)];
    for (const n of names) {
      const v = channels[n]?.[i];
      row.push(typeof v === 'number' && Number.isFinite(v) ? v.toFixed(3) : '');
    }
    lines.push(row.join(','));
  }
  return lines.join('\n') + '\n';
}

interface LogicSummary {
  edges: number[];
  protocolHint: string;
}

/** Count digital transitions across 8 logic analyzer channels and infer simple protocol activity. */
export function summarizeLogicChannels(lanes: number[][]): LogicSummary {
  const edges = lanes.map((samples) => {
    let count = 0;
    for (let i = 1; i < samples.length; i++) {
      const cur = samples[i] ?? 0;
      const prev = samples[i - 1] ?? 0;
      if ((cur > 0.5) !== (prev > 0.5)) count++;
    }
    return count;
  });
  const total = edges.reduce((a, b) => a + b, 0);
  const edge = (i: number): number => edges[i] ?? 0;
  const protocolHint =
    total === 0 ? 'IDLE' :
    (edge(0) > 4 && edge(1) > 4) ? 'UART/CLK' :
    (edge(7) > 0) ? 'PWM/LED' :
    'DIGITAL';
  return { edges, protocolHint };
}

/** Parse STORE-method (uncompressed) `.zip` entries created by Schemarick's buildZip(). */
export function parseZipStoredEntries(
  bytes: Uint8Array,
  options: { maxEntries?: number; maxTotalBytes?: number } = {}
): Array<{ name: string; content: string }> {
  const maxEntries = Math.max(1, options.maxEntries ?? 10_000);
  const maxTotalBytes = Math.max(1, options.maxTotalBytes ?? 256 * 1024 * 1024);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const out: Array<{ name: string; content: string }> = [];
  let offset = 0;
  let totalBytes = 0;
  while (offset + 30 <= bytes.byteLength) {
    if (out.length >= maxEntries) throw new Error(`ZIP archive has more than ${maxEntries} entries.`);
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.byteLength) break;
    totalBytes += compSize;
    if (totalBytes > maxTotalBytes) throw new Error(`ZIP archive expands beyond the ${maxTotalBytes}-byte limit.`);
    if (method === 0) {
      const name = sanitizeZipEntryName(dec.decode(bytes.subarray(nameStart, nameStart + nameLen)));
      const content = dec.decode(bytes.subarray(dataStart, dataEnd));
      out.push({ name, content });
    }
    offset = dataEnd;
  }
  return out;
}

/** Format a deterministic, sorted, git-diff-friendly plain-text project snapshot. */
export function formatGitProjectText(
  name: string,
  instances: CircuitInstance[],
  wires: CircuitWireLike[],
  files: Record<string, string>
): string {
  const lines: string[] = [
    `# Schemarick Project`,
    `name = ${name}`,
    `parts_count = ${instances.length}`,
    `wires_count = ${wires.length}`,
    '',
    '[parts]'
  ];
  [...instances]
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
    .forEach((p) => {
      lines.push(`${p.id} | slug=${p.slug} | ref=${p.k || p.id} | x=${Math.round(p.x)} | y=${Math.round(p.y)}`);
    });
  lines.push('', '[wires]');
  [...wires]
    .map((w) => `${w.a.inst}:${w.a.pin} -> ${w.b.inst}:${w.b.pin} | color=${w.color || '#30D158'}`)
    .sort()
    .forEach((l) => lines.push(l));
  const fNames = Object.keys(files || {}).sort();
  for (const fn of fNames) {
    lines.push('', `[file:${fn}]`, String(files[fn] || '').replace(/\r\n/g, '\n').trimEnd());
  }
  return lines.join('\n') + '\n';
}

interface CircuitWireLike {
  a: { inst: string; pin: string };
  b: { inst: string; pin: string };
  color?: string;
}

/** Inject animated directional flow overlays on routed schematic `<g data-net="...">` wire paths. */
export function buildCurrentFlowOverlaySvg(svgMarkup: string, electronFlow: boolean): string {
  const wireRe = /<g\b[^>]*data-net="[^"]*"[^>]*><title>[^<]*<\/title><path\s+d="([^"]+)"/g;
  const ds: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = wireRe.exec(svgMarkup)) !== null) {
    if (m[1]) ds.push(m[1]);
  }
  if (!ds.length) return '';
  const color = electronFlow ? '#bf5af2' : '#ff9f0a';
  const markerId = electronFlow ? 'sch-arrow-e' : 'sch-arrow-i';
  const animClass = electronFlow ? 'sch-flow-rev' : 'sch-flow-fwd';
  const marker = electronFlow
    ? `<marker id="${markerId}" viewBox="0 0 10 10" refX="3" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M9 1.5 1.5 5 9 8.5Z" fill="${color}"/></marker>`
    : `<marker id="${markerId}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5 8.5 5 1 8.5Z" fill="${color}"/></marker>`;
  const overlays = ds.map((d) =>
    `<path d="${escapeXml(d)}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 9" stroke-linecap="round" opacity="0.88" class="${animClass}" ${electronFlow ? `marker-start="url(#${markerId})"` : `marker-end="url(#${markerId})"`}/>`
  ).join('');
  return `<g data-layer="current-flow" data-mode="${electronFlow ? 'electron' : 'conventional'}" pointer-events="none"><defs>${marker}</defs>${overlays}</g>`;
}

interface CursorReadout {
  idxA: number;
  idxB: number;
  vA: number;
  vB: number;
  deltaV: number;
  deltaSamples: number;
}

/** Compute live voltage & time-sample delta between two interactive oscilloscope cursors. */
export function computeCursorReadout(
  slice: number[],
  fracA: number,
  fracB: number
): CursorReadout | null {
  if (!slice.length) return null;
  const maxIdx = slice.length - 1;
  const idxA = Math.max(0, Math.min(maxIdx, Math.round(Math.max(0, Math.min(1, fracA)) * maxIdx)));
  const idxB = Math.max(0, Math.min(maxIdx, Math.round(Math.max(0, Math.min(1, fracB)) * maxIdx)));
  const vA = Number(slice[idxA] ?? 0);
  const vB = Number(slice[idxB] ?? 0);
  return {
    idxA,
    idxB,
    vA,
    vB,
    deltaV: Math.abs(vB - vA),
    deltaSamples: Math.abs(idxB - idxA)
  };
}

interface DecodedLogicReport {
  edges: number[];
  protocolHint: string;
  decodedBytes: string[];
  activeChannels: number;
}

/** Decode 8- or 16-channel digital logic lanes: transition counts, protocol classification, and synchronous/LSB byte decode. */
export function decodeLogicFrames(lanes: number[][]): DecodedLogicReport {
  const edges = lanes.map((lane) => {
    let c = 0;
    for (let i = 1; i < lane.length; i++) {
      const cur = lane[i] ?? 0;
      const prev = lane[i - 1] ?? 0;
      if ((cur > 0.5) !== (prev > 0.5)) c++;
    }
    return c;
  });
  const activeIndices = edges.map((e, i) => (e > 0 ? i : -1)).filter((i) => i >= 0);
  let protocolHint = 'IDLE';
  if (activeIndices.length >= 4) protocolHint = 'SPI/BUS';
  else if (activeIndices.length === 3) protocolHint = 'SPI/3-WIRE';
  else if (activeIndices.length === 2) protocolHint = 'I2C/UART';
  else if (activeIndices.length === 1) protocolHint = 'PWM/CLK';

  // Decode bytes latched on rising edges of the fastest toggling channel (clock line) or LSB-first UART-style bursts
  const decodedBytes: string[] = [];
  if (activeIndices.length >= 1) {
    const firstActive = activeIndices[0] ?? 0;
    const clkIdx = activeIndices.reduce((best, i) => ((edges[i] ?? 0) > (edges[best] ?? 0) ? i : best), firstActive);
    const dataIdx = activeIndices.find((i) => i !== clkIdx) ?? clkIdx;
    const clk = lanes[clkIdx] ?? [];
    const data = lanes[dataIdx] ?? [];
    const bits: number[] = [];
    for (let i = 1; i < clk.length && i < data.length; i++) {
      if ((clk[i - 1] ?? 0) <= 0.5 && (clk[i] ?? 0) > 0.5) {
        bits.push((data[i] ?? 0) > 0.5 ? 1 : 0);
      }
    }
    for (let b = 0; b + 8 <= bits.length && decodedBytes.length < 6; b += 8) {
      let val = 0;
      for (let k = 0; k < 8; k++) val = (val << 1) | (bits[b + k] ?? 0);
      decodedBytes.push('0x' + val.toString(16).toUpperCase().padStart(2, '0'));
    }
  }
  return { edges, protocolHint, decodedBytes, activeChannels: activeIndices.length };
}

export * from './roadmap-integration.ts';
export * from './industrial-engine.ts';




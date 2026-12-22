/* Fritzing-style Schematic View, 2-layer PCB View, SPICE/KiCad/BOM/Gerber export, and ERC checks.
   Reuses the live circuit state (`instances`, `wires`, `nets`, `bySlug`) and accelerates
   ERC, orthogonal routing, and BOM CSV via the Rust/WASM `sim-core` module when loaded. */
import { reportCaughtError } from './error-reporting.ts';
import { esc } from '../shared.ts';
import { getSimCoreWasm, runErcWasm } from '../wasm/sim-core-loader.ts';
import { computeJunctionDots } from './schematic-extras.ts';
import { sanitizeNetNameAscii } from './eda-format-tools.ts';
import type {
  CircuitInstance,
  CircuitWire,
  ComponentDef,
  ErcFinding,
  Netlist,
  PinDef
} from '../types/schemarick.d.ts';

export interface PosEntry {
  x: number;
  y: number;
  rot?: number;
  flip?: boolean;
}

export interface RectBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PcbMaskColor = 'green' | 'black' | 'matte' | 'white' | 'red' | 'blue' | 'purple';
export type PcbSurfaceFinish = 'hasl' | 'enig' | 'osp';

interface PcbLayerOptions {
  showTop?: boolean;
  showBottom?: boolean;
  showSilk?: boolean;
  showRatsnest?: boolean;
  showGrid?: boolean;
  maskColor?: PcbMaskColor;
  finish?: PcbSurfaceFinish;
  thicknessMm?: number;
  copperOz?: number;
}

const PCB_MASK_THEMES: Record<PcbMaskColor, { start: string; end: string; border: string; ink: string; inkDim: string; grid: string }> = {
  green:  { start: '#1d653a', end: '#144929', border: '#319157', ink: '#f8fafc', inkDim: 'rgba(241,245,249,.78)', grid: 'rgba(110,231,150,.065)' },
  black:  { start: '#1a1e24', end: '#0e1116', border: '#3a4250', ink: '#f8fafc', inkDim: 'rgba(226,232,240,.75)', grid: 'rgba(255,255,255,.04)' },
  matte:  { start: '#252930', end: '#191c22', border: '#434a57', ink: '#e2e8f0', inkDim: 'rgba(203,213,225,.72)', grid: 'rgba(255,255,255,.03)' },
  white:  { start: '#f1f5f9', end: '#e2e8f0', border: '#94a3b8', ink: '#0f172a', inkDim: 'rgba(15,23,42,.74)',   grid: 'rgba(15,23,42,.06)' },
  red:    { start: '#8b1e24', end: '#5c1216', border: '#c43a42', ink: '#fff5f5', inkDim: 'rgba(254,226,226,.78)', grid: 'rgba(255,180,180,.06)' },
  blue:   { start: '#164b8a', end: '#0e3260', border: '#2e74c4', ink: '#f0f9ff', inkDim: 'rgba(224,242,254,.78)', grid: 'rgba(125,211,252,.065)' },
  purple: { start: '#4c2675', end: '#32184f', border: '#7b49b0', ink: '#faf5ff', inkDim: 'rgba(243,232,255,.78)', grid: 'rgba(216,180,254,.065)' }
};

const PCB_FINISH_PAD: Record<PcbSurfaceFinish, string> = {
  hasl: '#c7ced9',
  enig: '#d8ab4c',
  osp:  '#c87c4b'
};

export interface LogicFmtLike {
  fmtOhms: (ohms: number) => string;
  fmtFarad: (f: number) => string;
  fmtHenry: (h: number) => string;
}

interface GerberBundle {
  gerber: string;
  bottom: string;
  topMask: string;
  bottomMask: string;
  topPaste: string;
  bottomPaste: string;
  silk: string;
  bottomSilk: string;
  outline: string;
  drill: string;
  drillNpth: string;
  drillCount: number;
  npthCount: number;
}

interface BomRow {
  part: string;
  slug: string;
  value: string;
  qty: number;
  refs: string[];
  footprint: string;
  dnp: boolean;
}

function fmtVal(L: LogicFmtLike, params?: Record<string, unknown> | null): string {
  if (!params) return '';
  if (typeof params.ohms === 'number') return L.fmtOhms(Math.round(params.ohms));
  if (typeof params.totalOhms === 'number') return L.fmtOhms(Math.round(params.totalOhms));
  if (typeof params.cFarad === 'number') return L.fmtFarad(params.cFarad);
  if (typeof params.henry === 'number') return L.fmtHenry(params.henry);
  return '';
}

function pinSideXY(pins: PinDef[], w: number, h: number): Record<string, { x: number; y: number; side: 'L' | 'R' }> {
  const n = pins.length;
  const out: Record<string, { x: number; y: number; side: 'L' | 'R' }> = {};
  if (!n) return out;
  const leftN = Math.ceil(n / 2);
  const rightN = n - leftN;
  pins.forEach((p, i) => {
    if (i < leftN) {
      const y = (h / (leftN + 1)) * (i + 1);
      out[p.id] = { x: 0, y, side: 'L' };
    } else {
      const ri = i - leftN;
      const y = (h / (rightN + 1)) * (ri + 1);
      out[p.id] = { x: w, y, side: 'R' };
    }
  });
  return out;
}

function symbolSize(c: ComponentDef | undefined, beh: string): { w: number; h: number } {
  if (beh === 'resistor' || beh === 'capacitor' || beh === 'inductor' || beh === 'led' || beh === 'diode' || beh === 'button' || beh === 'switch') {
    return { w: 72, h: 36 };
  }
  if (beh === 'potentiometer' || beh === 'battery') {
    return { w: 76, h: 48 };
  }
  const n = (c && c.pins && c.pins.length) || 2;
  const rows = Math.max(2, Math.ceil(n / 2));
  return { w: 128, h: Math.max(64, rows * 18 + 20) };
}

function drawSymbolBody(beh: string, w: number, h: number, label: string, val: string): string {
  const cy = h / 2;
  const cx = w / 2;
  const lbl = String(label || '').toUpperCase();
  if (beh === 'resistor') {
    return `<path d="M0 ${cy} H14 L19 ${cy - 8} L27 ${cy + 8} L35 ${cy - 8} L43 ${cy + 8} L51 ${cy - 8} L57 ${cy + 8} L60 ${cy} H${w}" fill="none" stroke="#e2e8f0" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<circle cx="0" cy="${cy}" r="2" fill="#94a3b8"/><circle cx="${w}" cy="${cy}" r="2" fill="#94a3b8"/>` +
      `<text x="${cx}" y="${cy - 14}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 21}" text-anchor="middle" font-size="9" font-family="monospace" fill="#94a3b8">${esc(val)}</text>` : '');
  }
  if (beh === 'capacitor') {
    return `<path d="M0 ${cy} H${cx - 4} M${cx + 4} ${cy} H${w} M${cx - 4} ${cy - 12} V${cy + 12} M${cx + 4} ${cy - 12} V${cy + 12}" fill="none" stroke="#e2e8f0" stroke-width="1.8"/>` +
      `<circle cx="0" cy="${cy}" r="2" fill="#94a3b8"/><circle cx="${w}" cy="${cy}" r="2" fill="#94a3b8"/>` +
      `<text x="${cx}" y="${cy - 16}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="9" font-family="monospace" fill="#94a3b8">${esc(val)}</text>` : '');
  }
  if (beh === 'inductor') {
    return `<path d="M0 ${cy} H14 A6 6 0 0 1 26 ${cy} A6 6 0 0 1 38 ${cy} A6 6 0 0 1 50 ${cy} A6 6 0 0 1 62 ${cy} H${w}" fill="none" stroke="#e2e8f0" stroke-width="1.8"/>` +
      `<circle cx="0" cy="${cy}" r="2" fill="#94a3b8"/><circle cx="${w}" cy="${cy}" r="2" fill="#94a3b8"/>` +
      `<text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>` +
      (val ? `<text x="${cx}" y="${cy + 19}" text-anchor="middle" font-size="9" font-family="monospace" fill="#94a3b8">${esc(val)}</text>` : '');
  }
  if (beh === 'led' || beh === 'diode') {
    const arrows = beh === 'led'
      ? `<path d="M${cx + 2} ${cy - 12} l6 -6 m-3 0 h3 v3 M${cx + 9} ${cy - 10} l6 -6 m-3 0 h3 v3" fill="none" stroke="#cbd5e1" stroke-width="1.3" stroke-linecap="round"/>`
      : '';
    return `<path d="M0 ${cy} H${cx - 9} M${cx + 9} ${cy} H${w}" fill="none" stroke="#e2e8f0" stroke-width="1.8"/>` +
      `<polygon points="${cx - 9},${cy - 9} ${cx - 9},${cy + 9} ${cx + 9},${cy}" fill="none" stroke="#e2e8f0" stroke-width="1.8"/>` +
      `<line x1="${cx + 9}" y1="${cy - 9}" x2="${cx + 9}" y2="${cy + 9}" stroke="#e2e8f0" stroke-width="2"/>` +
      `<circle cx="0" cy="${cy}" r="2" fill="#94a3b8"/><circle cx="${w}" cy="${cy}" r="2" fill="#94a3b8"/>` +
      `<text x="${cx - 14}" y="${cy - 8}" font-size="8" font-family="monospace" fill="#94a3b8">+</text>` +
      arrows +
      `<text x="${cx}" y="${cy + 21}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>`;
  }
  if (beh === 'button' || beh === 'switch') {
    return `<path d="M0 ${cy} H22 M50 ${cy} H${w} M22 ${cy} L48 ${cy - 10}" fill="none" stroke="#e2e8f0" stroke-width="1.8"/>` +
      `<circle cx="22" cy="${cy}" r="2.2" fill="#e2e8f0"/><circle cx="50" cy="${cy}" r="2.2" fill="#e2e8f0"/>` +
      `<text x="${cx}" y="${cy + 19}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>`;
  }
  if (beh === 'battery') {
    return `<path d="M0 ${cy} H${cx - 6} M${cx + 6} ${cy} H${w} M${cx - 6} ${cy - 13} V${cy + 13} M${cx + 6} ${cy - 7} V${cy + 7}" fill="none" stroke="#e2e8f0" stroke-width="2"/>` +
      `<text x="${cx - 14}" y="${cy - 11}" font-size="10" font-weight="700" fill="#cbd5e1">+</text>` +
      `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="10" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>`;
  }
  return `<rect x="10" y="2" width="${w - 20}" height="${h - 4}" rx="4" fill="#11161f" stroke="#cbd5e1" stroke-width="1.5"/>` +
    `<line x1="10" y1="24" x2="${w - 10}" y2="24" stroke="rgba(148,163,184,.24)" stroke-width="1"/>` +
    `<text x="${cx}" y="17" text-anchor="middle" font-size="10.5" font-weight="700" font-family="monospace" fill="#f1f5f9">${esc(lbl)}</text>`;
}

export type SchematicTheme = 'dark' | 'paper' | 'blueprint' | 'kicad';

const SCHEM_THEMES: Record<SchematicTheme, { bg: string; gridMin: string; gridMaj: string; border: string; titleBg: string; titleInk: string; ink: string; inkSoft: string; boxBg: string; wire: string; junc: string }> = {
  dark:      { bg: '#0c111a', gridMin: 'rgba(148,163,184,.08)', gridMaj: 'rgba(148,163,184,.16)', border: 'rgba(203,213,225,.58)', titleBg: 'rgba(15,23,42,.88)', titleInk: 'rgba(203,213,225,.88)', ink: '#e2e8f0', inkSoft: '#94a3b8', boxBg: '#11161f', wire: '#cbd5e1', junc: '#f8fafc' },
  kicad:     { bg: '#f7f6f2', gridMin: 'rgba(130,126,115,.22)', gridMaj: 'rgba(130,126,115,.36)', border: '#840000',               titleBg: '#f7f6f2',             titleInk: '#840000',               ink: '#006464', inkSoft: '#840000', boxBg: '#ffffc2', wire: '#008400', junc: '#008400' },
  paper:     { bg: '#ffffff', gridMin: 'rgba(15,23,42,.06)',    gridMaj: 'rgba(15,23,42,.13)',    border: '#334155',               titleBg: '#f8fafc',             titleInk: '#0f172a',               ink: '#0f172a', inkSoft: '#475569', boxBg: '#f8fafc', wire: '#1e293b', junc: '#0f172a' },
  blueprint: { bg: '#0b3d6e', gridMin: 'rgba(255,255,255,.10)', gridMaj: 'rgba(255,255,255,.22)', border: 'rgba(255,255,255,.68)', titleBg: 'rgba(8,42,78,.92)',   titleInk: '#f0f9ff',               ink: '#f0f9ff', inkSoft: 'rgba(224,242,254,.82)', boxBg: '#0e4880', wire: '#e0f2fe', junc: '#ffffff' }
};

/** Rotate/mirror a symbol-local point into sheet coordinates (SVG order: scale, rotate, translate). */
export function transformSchematicPoint(
  point: { x: number; y: number },
  origin: { x: number; y: number },
  rot = 0,
  flip = false
): { x: number; y: number } {
  const px = flip ? -point.x : point.x;
  const py = point.y;
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const round = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1e6) / 1e6);
  return { x: round(origin.x + px * cos - py * sin), y: round(origin.y + px * sin + py * cos) };
}

/**
 * Counter-transform SVG text inside a rotated/mirrored symbol so labels stay
 * upright and readable (the anchor point itself never moves).
 */
export function keepSvgTextReadable(svg: string, rot = 0, flip = false): string {
  const normalized = ((Math.round(rot) % 360) + 360) % 360;
  if (!normalized && !flip) return svg;
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, (full, attrs: string) => {
    const x = Number(/x="([-\d.]+)"/.exec(attrs)?.[1] ?? 0);
    const y = Number(/y="([-\d.]+)"/.exec(attrs)?.[1] ?? 0);
    const parts = [`translate(${x} ${y})`];
    if (normalized) parts.push(`rotate(${-normalized})`);
    if (flip) parts.push('scale(-1 1)');
    parts.push(`translate(${-x} ${-y})`);
    return `<g transform="${parts.join(' ')}">${full}</g>`;
  });
}

/** Raster scale factor for exporting at a target print DPI (CSS reference is 96 DPI). */
export function dpiRasterScale(dpi: number, cssDpi = 96): number {
  if (!Number.isFinite(dpi) || dpi <= 0) return 1;
  const base = Number.isFinite(cssDpi) && cssDpi > 0 ? cssDpi : 96;
  return Math.round((dpi / base) * 1000) / 1000;
}

/** Build an IEEE/IEC-style schematic SVG from the current Studio circuit. */
export function renderSchematicSvg(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  posMap?: Record<string, PosEntry> | null,
  withMeta?: boolean,
  activeNet?: number | null,
  theme: SchematicTheme = 'dark',
  showFrame = false
): string | { svgMarkup: string; rects: RectBox[] } {
  if (!instances.length) {
    const empty = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 240" width="100%" height="100%"><text x="300" y="120" text-anchor="middle" fill="#8a93a6" font-family="system-ui,sans-serif" font-size="14">Add components in Breadboard view to generate a schematic.</text></svg>';
    return withMeta ? { svgMarkup: empty, rects: [] } : empty;
  }

  const th = SCHEM_THEMES[theme] || SCHEM_THEMES.dark;
  const wasm = getSimCoreWasm();
  const placed: Array<{ id: string; x: number; y: number; w: number; h: number; svg: string }> = [];
  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.4)));
  let col = 0;
  let curX = 60;
  let curY = 60;
  let rowH = 0;
  const pinAbs = new Map<string, { x: number; y: number; side: 'L' | 'R' }>();

  const rowHeights: number[] = [];
  const rawPlaced: Array<{ inst: CircuitInstance; c: ComponentDef | undefined; beh: string; w: number; h: number; rIdx: number }> = [];
  for (let i = 0; i < instances.length; i++) {
    const inst = instances[i];
    if (inst === undefined) continue;
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const { w, h } = symbolSize(c, beh);
    const rIdx = Math.floor(i / cols);
    rowHeights[rIdx] = Math.max(rowHeights[rIdx] ?? 0, h);
    rawPlaced.push({ inst, c, beh, w, h, rIdx });
  }

  for (let i = 0; i < rawPlaced.length; i++) {
    const rawItem = rawPlaced[i];
    if (rawItem === undefined) continue;
    const { inst, c, beh, w, h, rIdx } = rawItem;
    const ov = posMap && posMap[inst.id];
    const targetRowH = rowHeights[rIdx] || h;
    const x = ov ? ov.x : curX;
    const y = ov ? ov.y : Math.round(curY + (targetRowH - h) / 2);
    const rot = ov && typeof ov.rot === 'number' && Number.isFinite(ov.rot) ? Math.round(ov.rot) : 0;
    const flip = !!ov?.flip;
    const pins = (c && c.pins) || [];
    const local = pinSideXY(pins, w, h);
    const isBox = !(beh === 'resistor' || beh === 'capacitor' || beh === 'inductor' || beh === 'led' || beh === 'diode' || beh === 'button' || beh === 'switch' || beh === 'battery');

    const pSvg = pins.map((p: { id: string }) => {
      const lp = local[p.id];
      if (!lp) return '';
      const abs = transformSchematicPoint(lp, { x, y }, rot, flip);
      pinAbs.set(`${inst.id}:${p.id}`, { x: abs.x, y: abs.y, side: lp.side });
      const netIdx = nets ? nets.netOf(inst.id, p.id) : -1;
      const tip = `${esc(inst.k)} · ${esc(p.id)}${netIdx >= 0 ? ' (Net N' + netIdx + ')' : ''}`;
      const hitPad = `<circle data-sch-inst="${esc(inst.id)}" data-sch-pin="${esc(p.id)}" data-abs-x="${abs.x}" data-abs-y="${abs.y}" cx="${lp.x}" cy="${lp.y}" r="5.5" fill="transparent" style="cursor:crosshair"><title>${tip}</title></circle>`;
      if (!isBox) {
        return `<g>${hitPad}<circle cx="${lp.x}" cy="${lp.y}" r="2.1" fill="${th.inkSoft}" pointer-events="none"/></g>`;
      }
      const stubX = lp.side === 'L' ? 10 : w - 10;
      const lblX = lp.side === 'L' ? 15 : w - 15;
      const anchor = lp.side === 'L' ? 'start' : 'end';
      const pCol = th.inkSoft;
      const netAttr = netIdx >= 0 ? ` data-net="${netIdx}" style="cursor:pointer"` : '';
      const isHi = activeNet != null && netIdx === activeNet;
      const pinOp = activeNet != null && !isHi ? ' opacity="0.35"' : '';
      const pinStubStroke = isHi ? '#38bdf8' : (theme === 'kicad' ? '#840000' : th.wire);
      return `<g${netAttr}${pinOp}><title>${tip}</title><line x1="${lp.x}" y1="${lp.y}" x2="${stubX}" y2="${lp.y}" stroke="${pinStubStroke}" stroke-width="${isHi ? 2.2 : 1.4}"/>` +
        `<circle cx="${lp.x}" cy="${lp.y}" r="${isHi ? 3.2 : 2.2}" fill="${isHi ? '#38bdf8' : pCol}"/>` +
        `<text x="${lblX}" y="${lp.y + 3}" text-anchor="${anchor}" font-size="8.5" font-family="monospace" fill="${isHi ? '#38bdf8' : th.ink}" font-weight="${isHi ? '700' : '400'}">${esc(p.id)}</text>${hitPad}</g>`;
    }).join('');

    const val = fmtVal(L, inst.params);
    const rawBody = drawSymbolBody(beh, w, h, inst.k, val);
    const themedBody = theme === 'dark'
      ? rawBody
      : theme === 'kicad'
        ? rawBody
            .replace(/#e2e8f0|#f1f5f9|#cbd5e1/g, '#840000')
            .replace(/#94a3b8/g, '#006464')
            .replace(/rgba\(148,163,184,\.24\)/g, 'rgba(132,0,0,.45)')
            .replace(/#11161f/g, th.boxBg)
        : rawBody
            .replace(/#e2e8f0|#f1f5f9|#cbd5e1/g, th.ink)
            .replace(/#94a3b8/g, th.inkSoft)
            .replace(/#11161f/g, th.boxBg);
    placed.push({
      id: inst.id,
      x,
      y,
      w,
      h,
      svg:
        `<g transform="translate(${x} ${y})${rot ? ` rotate(${rot})` : ''}${flip ? ' scale(-1 1)' : ''}" data-inst="${esc(inst.id)}" style="cursor:move">` +
        `${keepSvgTextReadable(themedBody + pSvg, rot, flip)}</g>`
    });

    rowH = Math.max(rowH, targetRowH);
    curX += w + 88;
    col++;
    if (col >= cols) {
      col = 0;
      curX = 60;
      curY += rowH + 72;
      rowH = 0;
    }
  }

  let maxX = 520;
  let maxY = 320;
  for (const p of placed) {
    maxX = Math.max(maxX, p.x + p.w + 80);
    maxY = Math.max(maxY, p.y + p.h + 76);
  }

  const wireEndpoints: Array<{ x: number; y: number }> = [];
  const wireSvg = wires.map((w, wi) => {
    const a = w.a && w.a.inst && w.a.pin ? pinAbs.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst && w.b.pin ? pinAbs.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return '';
    wireEndpoints.push({ x: a.x, y: a.y }, { x: b.x, y: b.y });
    const offset = ((wi % 3) - 1) * 10;
    const midX = Math.round((a.x + b.x) / 2 + offset);
    let d: string;
    if (wasm && typeof wasm.route_manhattan_wasm === 'function') {
      const pts = wasm.route_manhattan_wasm(Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y), offset);
      d = `M${pts[0]} ${pts[1]} L${pts[2]} ${pts[3]} L${pts[4]} ${pts[5]} L${pts[6]} ${pts[7]}`;
    } else {
      d = `M${a.x} ${a.y} H${midX} V${b.y} H${b.x}`;
    }
    const ni = (nets && w.a && w.a.inst && w.a.pin) ? nets.netOf(w.a.inst, w.a.pin) : -1;
    const volts = (ni >= 0 && nets && nets.list && nets.list[ni]) ? nets.list[ni].volts : null;
    const colHex = th.wire;
    const isHi = activeNet != null && ni === activeNet;
    const wOp = activeNet != null ? (isHi ? '1' : '0.18') : '0.9';
    const wStroke = isHi ? '#38bdf8' : colHex;
    const wWidth = isHi ? 3.2 : 1.7;
    const netAttr = ni >= 0 ? ` data-net="${ni}" style="cursor:pointer"` : '';
    const vMidY = Math.round((a.y + b.y) / 2);
    const vBadgeY = Math.abs(a.y - b.y) < 10 ? vMidY - 11 : vMidY;
    const vBadge = volts != null
      ? `<g pointer-events="none"><rect x="${midX - 15}" y="${vBadgeY - 6}" width="30" height="12" rx="3" fill="${th.bg}" stroke="${isHi ? '#38bdf8' : th.border}" stroke-width="0.7" opacity="${wOp}"/><text x="${midX}" y="${vBadgeY + 2.5}" text-anchor="middle" font-size="7.2" font-family="monospace" font-weight="600" fill="${isHi ? '#38bdf8' : th.ink}" opacity="${wOp}">${volts.toFixed(1)}V</text></g>`
      : '';
    const tip = `${esc(w.a.pin)} → ${esc(w.b.pin)}${volts != null ? ` (${volts.toFixed(2)} V)` : ''}${ni >= 0 ? ` · Net N${ni}` : ''}`;
    return `<g data-wire-idx="${wi}"${netAttr}><title>${tip}</title><path d="${d}" fill="none" stroke="transparent" stroke-width="10"/><path d="${d}" fill="none" stroke="${esc(wStroke)}" stroke-width="${wWidth}" stroke-linejoin="round" stroke-linecap="round" opacity="${wOp}"/>${vBadge}</g>`;
  }).join('');

  const pinEndpoints = Array.from(pinAbs.values(), (p) => ({ x: p.x, y: p.y }));
  const juncSvg = computeJunctionDots(wireEndpoints, pinEndpoints)
    .map((dot) => `<circle cx="${dot.x}" cy="${dot.y}" r="3.4" fill="${th.junc}" stroke="${th.bg}" stroke-width="1"/>`)
    .join('');

  const grid = theme === 'kicad'
    ? '<defs>' +
      `<pattern id="sch-grid" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="0.65" fill="${th.gridMin}"/></pattern>` +
      `<pattern id="sch-grid-maj" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="url(#sch-grid)"/><circle cx="6" cy="6" r="1.05" fill="${th.gridMaj}"/></pattern>` +
      '</defs>'
    : '<defs>' +
      `<pattern id="sch-grid" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0 H0 V12" fill="none" stroke="${th.gridMin}" stroke-width="0.55"/></pattern>` +
      `<pattern id="sch-grid-maj" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="url(#sch-grid)"/><path d="M60 0 H0 V60" fill="none" stroke="${th.gridMaj}" stroke-width="0.85"/></pattern>` +
      '</defs>';
  const frameSvg = showFrame
    ? `<rect x="8" y="8" width="${maxX - 16}" height="${maxY - 16}" fill="none" stroke="${th.border}" stroke-width="1.6"/>` +
      `<rect x="13" y="13" width="${maxX - 26}" height="${maxY - 26}" fill="none" stroke="${th.border}" stroke-width="0.8"/>` +
      (theme === 'kicad'
        ? `<g font-family="monospace" font-size="7.5" fill="#840000" text-anchor="middle"><text x="${maxX - 10.5}" y="${Math.round(maxY * 0.25)}">A</text><text x="${maxX - 10.5}" y="${Math.round(maxY * 0.55)}">B</text><text x="${maxX - 10.5}" y="${Math.round(maxY * 0.85)}">C</text></g>`
        : '')
    : '';
  const today = new Date().toISOString().slice(0, 10);
  const titleBlock = `<g font-family="monospace" font-size="8.2" fill="${th.titleInk}">` +
    `<rect x="${maxX - 280}" y="${maxY - 46}" width="266" height="34" rx="2" fill="${th.titleBg}" stroke="${th.border}" stroke-width="1"/>` +
    `<line x1="${maxX - 280}" y1="${maxY - 29}" x2="${maxX - 14}" y2="${maxY - 29}" stroke="${th.border}" stroke-width="0.7"/>` +
    `<text x="${maxX - 271}" y="${maxY - 34}" font-weight="700">SCHEMARICK · REV 1.0 · SHEET 1/1</text>` +
    `<text x="${maxX - 271}" y="${maxY - 18}">${instances.length} PARTS · ${wires.length} WIRES · ${today}</text></g>`;
  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="100%" height="100%" style="color:${th.ink};font-family:system-ui,sans-serif;user-select:none;-webkit-user-select:none">${grid}<rect width="${maxX}" height="${maxY}" fill="${th.bg}"/><rect width="${maxX}" height="${maxY}" fill="url(#sch-grid-maj)"/>${frameSvg}${wireSvg}${juncSvg}${placed.map((p) => p.svg).join('')}${titleBlock}</svg>`;
  return withMeta ? { svgMarkup, rects: placed.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })) } : svgMarkup;
}

function pcbBodyArt(slug: string, beh: string, x: number, y: number, w: number, h: number): string {
  const court = `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="5" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="0.6" stroke-dasharray="2.5 2.5" pointer-events="none"/>`;
  if (beh === 'led') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    return court +
      `<circle cx="${cx}" cy="${cy}" r="12.5" fill="rgba(0,0,0,.22)" stroke="rgba(248,250,252,.88)" stroke-width="1.2"/>` +
      `<path d="M${cx + 10.5} ${cy - 7} L${cx + 10.5} ${cy + 7}" stroke="rgba(248,250,252,.94)" stroke-width="1.8" stroke-linecap="round"/>` +
      `<circle cx="${cx}" cy="${cy}" r="6" fill="rgba(255,255,255,.06)" stroke="rgba(248,250,252,.22)" stroke-width="0.7"/>`;
  }
  if (beh === 'resistor') {
    return court +
      `<rect x="${x + 13}" y="${y + 11.5}" width="${w - 26}" height="${h - 23}" rx="3.5" fill="rgba(0,0,0,.24)" stroke="rgba(248,250,252,.86)" stroke-width="1.2"/>` +
      `<line x1="${x + 19}" y1="${y + 12}" x2="${x + 19}" y2="${y + h - 12}" stroke="rgba(248,250,252,.28)" stroke-width="1"/>` +
      `<line x1="${x + w - 19}" y1="${y + 12}" x2="${x + w - 19}" y2="${y + h - 12}" stroke="rgba(248,250,252,.28)" stroke-width="1"/>`;
  }
  if (/^arduino-uno/.test(slug)) {
    const icsp = [0, 1, 2].map((r) => [0, 1].map((c) => `<circle cx="${x + w - 18 + c * 5}" cy="${y + h / 2 - 5 + r * 5}" r="1.2" fill="rgba(248,250,252,.35)"/>`).join('')).join('');
    return court +
      `<path d="M${x} ${y} H${x + w - 14} L${x + w} ${y + 14} V${y + h} H${x} Z" fill="rgba(5,18,11,.38)" stroke="rgba(248,250,252,.88)" stroke-width="1.35"/>` +
      `<rect x="${x - 7}" y="${y + 13}" width="17" height="17" rx="1.8" fill="rgba(0,0,0,.26)" stroke="rgba(248,250,252,.78)" stroke-width="1.1"/>` +
      `<rect x="${x - 6}" y="${y + h - 27}" width="15" height="14" rx="1.8" fill="rgba(0,0,0,.26)" stroke="rgba(248,250,252,.78)" stroke-width="1.1"/>` +
      `<rect x="${x + w / 2 - 22}" y="${y + h / 2 - 7}" width="44" height="14" rx="2" fill="rgba(248,250,252,.04)" stroke="rgba(248,250,252,.18)" stroke-width="0.7"/>` +
      `<text x="${x + w / 2}" y="${y + h / 2 + 2.8}" text-anchor="middle" font-size="6.8" letter-spacing="1.2" font-family="monospace" font-weight="600" fill="rgba(248,250,252,.52)">UNO R3</text>` +
      icsp;
  }
  if (/esp32|nodemcu|esp8266/.test(slug)) {
    return court +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="rgba(5,18,11,.38)" stroke="rgba(248,250,252,.86)" stroke-width="1.3"/>` +
      `<rect x="${x + w - 28}" y="${y + 8}" width="24" height="${h - 16}" rx="2" fill="rgba(255,214,10,.05)" stroke="rgba(255,214,10,.55)" stroke-width="0.9" stroke-dasharray="3 2"/>` +
      `<text x="${x + w - 16}" y="${y + h / 2 + 2.5}" text-anchor="middle" font-size="6" font-family="monospace" fill="rgba(255,214,10,.78)">ANT</text>`;
  }
  if (/pi-pico|rp2040/.test(slug)) {
    return court +
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="rgba(5,18,11,.38)" stroke="rgba(248,250,252,.86)" stroke-width="1.3"/>` +
      `<rect x="${x - 4}" y="${y + h / 2 - 7}" width="10" height="14" rx="1" fill="rgba(0,0,0,.22)" stroke="rgba(248,250,252,.78)" stroke-width="1"/>`;
  }
  return court +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="rgba(5,18,11,.36)" stroke="rgba(248,250,252,.82)" stroke-width="1.25"/>` +
    `<path d="M${x + 4} ${y + 9} L${x + 9} ${y + 4} L${x + 4} ${y + 4} Z" fill="rgba(248,250,252,.9)"/>`;
}

/** Build a polished Fritzing-style 2-layer PCB preview SVG with layer toggles. */
export function renderPcbSvg(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  posMap?: Record<string, PosEntry> | null,
  withMeta?: boolean,
  activeNet?: number | null,
  layers?: PcbLayerOptions
): string | { svgMarkup: string; rects: RectBox[] } {
  if (!instances.length) {
    const empty = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 240" width="100%" height="100%"><text x="300" y="120" text-anchor="middle" fill="#8a93a6" font-family="system-ui,sans-serif" font-size="14">Add components in Breadboard view to generate a PCB preview.</text></svg>';
    return withMeta ? { svgMarkup: empty, rects: [] } : empty;
  }

  const showTop = layers?.showTop !== false;
  const showBottom = layers?.showBottom !== false;
  const showSilk = layers?.showSilk !== false;
  const showRatsnest = layers?.showRatsnest === true;
  const maskTheme = PCB_MASK_THEMES[layers?.maskColor || 'green'] || PCB_MASK_THEMES.green;
  const padMetal = PCB_FINISH_PAD[layers?.finish || 'enig'] || PCB_FINISH_PAD.enig;

  const PITCH = 18;
  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.6)));
  let col = 0;
  let curX = 68;
  let curY = 84;
  let rowH = 0;
  let maxX = 460;
  let maxY = 270;
  const padMap = new Map<string, { x: number; y: number; side: 'M' | 'T' | 'B'; fpTop: number; fpBot: number; netIdx: number }>();
  const fps: string[] = [];
  const rects: RectBox[] = [];

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const pins = (c && c.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const perSide = Math.max(2, topN);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, perSide * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    const ov = posMap && posMap[inst.id];
    const x = ov ? ov.x : curX;
    const y = ov ? ov.y : curY;

    const val = fmtVal(L, inst.params);
    const title = val ? `${inst.k.toUpperCase()} · ${val}` : inst.k.toUpperCase();
    const bodyArt = showSilk ? pcbBodyArt(inst.slug, beh, x, y, w, h) : '';

    const pads = pins.map((p, i) => {
      const isTop = isTwoPin ? true : (i < topN);
      const idx = isTop ? i : i - topN;
      const px = isTwoPin ? (x + 14 + i * (w - 28)) : (x + (isUno ? 24 : 18) + idx * PITCH);
      const py = isTwoPin ? (y + h / 2) : (isTop ? y + 12 : y + h - 12);
      const netIdx = nets ? nets.netOf(inst.id, p.id) : -1;
      const tip = `${esc(inst.k)} · ${esc(p.id)}${netIdx >= 0 ? ' (Net N' + netIdx + ')' : ''}`;
      padMap.set(`${inst.id}:${p.id}`, { x: px, y: py, side: isTwoPin ? 'M' : (isTop ? 'T' : 'B'), fpTop: y, fpBot: y + h, netIdx });

      const isHi = activeNet != null && netIdx === activeNet;
      const padOp = activeNet != null && !isHi ? ' opacity="0.35"' : '';
      const netAttr = netIdx >= 0 ? ` data-net="${netIdx}" style="cursor:pointer"` : '';
      const padCol = isHi ? '#38bdf8' : 'url(#pcb-metal)';
      const padStroke = isHi ? '#e0f2fe' : 'rgba(6,12,8,.85)';
      const padShape = i === 0
        ? `<rect x="${px - 5.0}" y="${py - 5.0}" width="10" height="10" rx="1.6" fill="${padCol}" stroke="${padStroke}" stroke-width="${isHi ? 1.5 : 0.9}"/>`
        : `<circle cx="${px}" cy="${py}" r="${isHi ? 5.8 : 5.0}" fill="${padCol}" stroke="${padStroke}" stroke-width="${isHi ? 1.5 : 0.9}"/>`;
      const lblY = isTwoPin ? (y + h + 4.5) : (isTop ? y + 23.5 : y + h - 19.5);
      const shortPin = String(p.id || '').slice(0, 5);
      const pinTxt = showSilk
        ? `<text x="${px}" y="${lblY}" text-anchor="middle" font-size="${isTwoPin ? '6.6' : '5.3'}" font-family="monospace" letter-spacing="-0.15" fill="${isHi ? '#7dd3fc' : maskTheme.inkDim}" font-weight="${isHi ? '700' : '500'}">${esc(shortPin)}</text>`
        : '';
      return `<g${netAttr}${padOp}><title>${tip}</title>${padShape}<circle cx="${px}" cy="${py}" r="2.1" fill="#05080d" stroke="rgba(255,255,255,.14)" stroke-width="0.35"/>${pinTxt}</g>`;
    }).join('');

    rects.push({ id: inst.id, x, y, w, h });
    const titleSvg = showSilk
      ? `<text x="${x + w / 2}" y="${y - 8}" text-anchor="middle" font-size="9.5" font-family="monospace" font-weight="700" fill="${maskTheme.ink}">${esc(title)}</text>`
      : '';
    fps.push(`<g data-inst="${esc(inst.id)}" style="cursor:move">${titleSvg}${bodyArt}${pads}</g>`);

    rowH = Math.max(rowH, h);
    maxX = Math.max(maxX, x + w + 76);
    maxY = Math.max(maxY, y + h + 92);
    curX += w + 58;
    col++;
    if (col >= cols) {
      col = 0;
      curX = 68;
      curY += rowH + 74;
      rowH = 0;
    }
  }

  const traceCount = wires.filter((w) => w.a && w.a.inst && w.a.pin && w.b && w.b.inst && w.b.pin && padMap.has(`${w.a.inst}:${w.a.pin}`) && padMap.has(`${w.b.inst}:${w.b.pin}`)).length;
  const traces: string[] = [];
  const ratsnestLines: string[] = [];
  let topUsed = 0;
  let botUsed = 0;
  wires.forEach((w, wi) => {
    const a = w.a && w.a.inst && w.a.pin ? padMap.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst && w.b.pin ? padMap.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return;
    if (showRatsnest) {
      ratsnestLines.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(255,214,10,.55)" stroke-width="1" stroke-dasharray="3 3" pointer-events="none"/>`);
    }
    const isBottom = wi % 2 === 1;
    if (isBottom && !showBottom) return;
    if (!isBottom && !showTop) return;
    const lane = isBottom ? botUsed++ : topUsed++;
    const color = isBottom ? '#4aa8ff' : '#e07b42';
    const routeY = isBottom
      ? Math.max(a.fpBot, b.fpBot) + 22 + (lane % 5) * 9
      : Math.min(a.fpTop, b.fpTop) - 24 - (lane % 5) * 9;
    const ch = 6;
    const dirX = b.x >= a.x ? 1 : -1;
    const dirYa = routeY >= a.y ? 1 : -1;
    const dirYb = b.y >= routeY ? 1 : -1;
    const d = Math.abs(b.x - a.x) < ch * 3
      ? `M${a.x} ${a.y} V${routeY} H${b.x} V${b.y}`
      : `M${a.x} ${a.y} V${routeY - dirYa * ch} L${a.x + dirX * ch} ${routeY} H${b.x - dirX * ch} L${b.x} ${routeY + dirYb * ch} V${b.y}`;
    const netLabel = a.netIdx >= 0 ? `Net N${a.netIdx}: ` : '';
    const tip = `${netLabel}${esc(w.a.pin)} → ${esc(w.b.pin)} (${isBottom ? 'Bottom' : 'Top'} copper)`;
    const isHi = activeNet != null && a.netIdx === activeNet;
    const tColor = isHi ? '#38bdf8' : color;
    const tOp = activeNet != null ? (isHi ? 1 : 0.16) : (isBottom ? 0.85 : 0.96);
    const tWidth = isHi ? 4.0 : 2.8;
    const tSpec = isBottom ? 'rgba(186,230,253,.62)' : 'rgba(255,237,213,.58)';
    const netAttr = a.netIdx >= 0 ? ` data-net="${a.netIdx}" style="cursor:pointer"` : '';
    const viaA = isBottom ? `<circle cx="${a.x}" cy="${a.y}" r="3.1" fill="none" stroke="${isHi ? '#e0f2fe' : '#93c5fd'}" stroke-width="1"/>` : '';
    traces.push(`<g${netAttr}><title>${tip}</title><path d="${d}" fill="none" stroke="transparent" stroke-width="10"/><path d="${d}" fill="none" stroke="rgba(0,0,0,.44)" stroke-width="${tWidth + 2.0}" stroke-linejoin="round" stroke-linecap="round" opacity="${tOp}"/><path d="${d}" fill="none" stroke="${tColor}" stroke-width="${tWidth}" stroke-linejoin="round" stroke-linecap="round" opacity="${tOp}"/><path d="${d}" fill="none" stroke="${tSpec}" stroke-width="${Math.max(0.55, tWidth * 0.24)}" stroke-linejoin="round" stroke-linecap="round" opacity="${tOp * 0.85}"/>${viaA}</g>`);
    maxY = Math.max(maxY, routeY + 46);
  });

  const holes = [[24, 24], [maxX - 24, 24], [24, maxY - 24], [maxX - 24, maxY - 24]]
    .map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="9.2" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="0.6"/><circle cx="${hx}" cy="${hy}" r="7.6" fill="url(#pcb-metal)" stroke="rgba(6,12,8,.85)" stroke-width="1.1"/><circle cx="${hx}" cy="${hy}" r="4.3" fill="#05080d" stroke="rgba(255,255,255,.18)" stroke-width="0.5"/>`).join('');

  const boardWmm = Math.round(((maxX - 20) / PITCH) * 2.54);
  const boardHmm = Math.round(((maxY - 20) / PITCH) * 2.54);
  const estPrice = boardWmm <= 100 && boardHmm <= 100 ? 2 : Math.max(4, Math.round((boardWmm * boardHmm) / 1800));
  const finishLabel = (layers?.finish || 'enig').toUpperCase();
  const thickLabel = `${(layers?.thicknessMm ?? 1.6).toFixed(1)}mm`;
  const cuLabel = `${layers?.copperOz ?? 1}oz`;
  const metalHi = layers?.finish === 'hasl' ? '#f8fafc' : layers?.finish === 'osp' ? '#fdba74' : '#fef08a';
  const metalLo = layers?.finish === 'hasl' ? '#64748b' : layers?.finish === 'osp' ? '#9a3412' : '#92691e';
  const defs = `<defs>` +
    `<pattern id="pcb-mat" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.65" fill="rgba(148,163,184,.12)"/></pattern>` +
    `<pattern id="pcb-pour" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 10 L10 0 M-2 2 L2 -2 M8 12 L12 8" stroke="${maskTheme.grid}" stroke-width="0.55" opacity="0.7"/></pattern>` +
    `<linearGradient id="pcb-mask" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${maskTheme.start}"/><stop offset="100%" stop-color="${maskTheme.end}"/></linearGradient>` +
    `<radialGradient id="pcb-sheen" cx="28%" cy="18%" r="72%"><stop offset="0%" stop-color="rgba(255,255,255,.11)"/><stop offset="48%" stop-color="rgba(255,255,255,.02)"/><stop offset="100%" stop-color="rgba(0,0,0,.22)"/></radialGradient>` +
    `<linearGradient id="pcb-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${metalHi}"/><stop offset="52%" stop-color="${padMetal}"/><stop offset="100%" stop-color="${metalLo}"/></linearGradient>` +
    `<filter id="pcb-shadow" x="-8%" y="-8%" width="116%" height="122%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#000" flood-opacity="0.65"/></filter>` +
    `</defs>`;

  const revStamp = `REV 1.0 · ${new Date().toISOString().slice(0, 7)}`;
  const legend = `<g font-family="monospace" font-size="7.8" fill="${maskTheme.inkDim}">` +
    `<line x1="42" y1="${maxY - 31}" x2="${maxX - 42}" y2="${maxY - 31}" stroke="rgba(255,255,255,.1)" stroke-width="0.6"/>` +
    `<circle cx="48" cy="${maxY - 21}" r="2.9" fill="${showTop ? '#e07b42' : '#475569'}"/><text x="55" y="${maxY - 18.4}">Top Cu</text>` +
    `<circle cx="102" cy="${maxY - 21}" r="2.9" fill="${showBottom ? '#4aa8ff' : '#475569'}"/><text x="109" y="${maxY - 18.4}">Bottom Cu</text>` +
    `<text x="${maxX / 2}" y="${maxY - 18.4}" text-anchor="middle" letter-spacing="0.2">${boardWmm}×${boardHmm}mm · ${thickLabel} · ${cuLabel} · ${finishLabel} · ~$${estPrice}/5pcs · ${instances.length}p · ${traceCount}t</text>` +
    (showSilk ? `<text x="${maxX - 42}" y="${maxY - 18.4}" text-anchor="end">${revStamp}</text>` : '') +
    `</g>`;

  const fiducials: Array<[number, number]> = [
    [48, 28],
    [maxX - 48, 28],
    [48, maxY - 28]
  ];
  const fidSvg = fiducials
    .map(([fx, fy]) => `<circle cx="${fx}" cy="${fy}" r="5.6" fill="rgba(0,0,0,.32)" stroke="rgba(255,255,255,.18)" stroke-width="0.7"/><circle cx="${fx}" cy="${fy}" r="2.7" fill="url(#pcb-metal)"/>`)
    .join('');

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="100%" height="100%">` +
    defs +
    `<g filter="url(#pcb-shadow)"><rect x="10" y="10" width="${maxX - 20}" height="${maxY - 20}" rx="15" fill="url(#pcb-mask)" stroke="${maskTheme.border}" stroke-width="1.8"/></g>` +
    `<rect x="11" y="11" width="${maxX - 22}" height="${maxY - 22}" rx="14" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="0.7" pointer-events="none"/>` +
    `<rect x="14" y="14" width="${maxX - 28}" height="${maxY - 28}" rx="11" fill="url(#pcb-pour)"/>` +
    `<rect x="10" y="10" width="${maxX - 20}" height="${maxY - 20}" rx="15" fill="url(#pcb-sheen)" pointer-events="none"/>` +
    holes + fidSvg + ratsnestLines.join('') + traces.join('') + fps.join('') + legend +
    `</svg>`;
  return withMeta ? { svgMarkup, rects } : svgMarkup;
}

/** Optional netlist export inputs shared by SPICE/KiCad/IPC-D-356 emitters. */
export interface NetlistExportOptions {
  /** Human-readable net names keyed by net index; duplicate aliases are deterministically suffixed. */
  netNames?: Map<number, string> | Record<number, string>;
  /** Instance ids excluded from the export (for example DNP parts in the active variant). */
  dnpIds?: ReadonlySet<string>;
  /** Keep excluded parts as comments instead of dropping them silently. */
  markDnp?: boolean;
}

function lookupNetAlias(aliases: NetlistExportOptions['netNames'], index: number): string | undefined {
  if (!aliases) return undefined;
  return aliases instanceof Map ? aliases.get(index) : aliases[index];
}

/** Resolve aliases to unique, ASCII-safe export names (duplicates get `_2`, `_3`, ...). */
export function resolveExportNetNames(
  netCount: number,
  aliases?: NetlistExportOptions['netNames']
): Map<number, string> {
  const out = new Map<number, string>();
  const used = new Map<string, number>();
  const count = Number.isFinite(netCount) ? Math.max(0, Math.floor(netCount)) : 0;
  for (let i = 0; i < count; i++) {
    const raw = String(lookupNetAlias(aliases, i) ?? `N${i}`).trim() || `N${i}`;
    const base = sanitizeNetNameAscii(raw, 'N');
    const key = base.toUpperCase();
    const seen = (used.get(key) ?? 0) + 1;
    used.set(key, seen);
    out.set(i, seen === 1 ? base : `${base}_${seen}`);
  }
  return out;
}

/**
 * Derive net-index → label names from a label registry (`label -> ["inst.pin", ...]`).
 * Deterministic (labels sorted) and first label wins per net, preserving names such
 * as `USB_D+` / `USB_D-` through netlist export.
 */
export function netNameMapFromLabels(
  nets: Netlist | null | undefined,
  labels: Record<string, readonly string[]>
): Map<number, string> {
  const out = new Map<number, string>();
  if (!nets) return out;
  const taken = new Set<number>();
  for (const label of Object.keys(labels).sort()) {
    for (const pinKey of labels[label] ?? []) {
      const dot = pinKey.indexOf('.');
      if (dot <= 0) continue;
      const instId = pinKey.slice(0, dot);
      const pinId = pinKey.slice(dot + 1);
      const ni = nets.netOf(instId, pinId);
      if (ni < 0 || taken.has(ni)) continue;
      out.set(ni, label);
      taken.add(ni);
    }
  }
  return out;
}

/** Export a SPICE-like netlist (`.cir`) for use in LTspice / KiCad / ngspice. */
export function exportSpiceNetlist(
  instances: CircuitInstance[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>,
  opts: NetlistExportOptions = {}
): string {
  const lines = ['* Schemarick SPICE netlist', '* Generated from live Studio circuit', ''];
  const names = resolveExportNetNames(nets?.list?.length ?? 0, opts.netNames);
  for (const inst of instances) {
    if (opts.dnpIds?.has(inst.id)) {
      if (opts.markDnp) lines.push(`* DNP ${inst.k}`);
      continue;
    }
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const pins = (c && c.pins) || [];
    const nodes = pins.map((p) => {
      const ni = nets ? nets.netOf(inst.id, p.id) : -1;
      return ni >= 0
        ? names.get(ni) ?? `N${ni}`
        : `NC_${sanitizeNetNameAscii(`${inst.k}_${p.id}`, 'NC')}`;
    });
    if (beh === 'resistor') {
      const ohms = Math.round(typeof inst.params?.ohms === 'number' ? inst.params.ohms : 1000);
      lines.push(`R_${inst.k} ${nodes.slice(0, 2).join(' ')} ${ohms}`);
    } else if (beh === 'capacitor') {
      const cf = typeof inst.params?.cFarad === 'number' ? inst.params.cFarad : 1e-6;
      lines.push(`C_${inst.k} ${nodes.slice(0, 2).join(' ')} ${cf}`);
    } else if (beh === 'inductor') {
      const h = typeof inst.params?.henry === 'number' ? inst.params.henry : 1e-3;
      lines.push(`L_${inst.k} ${nodes.slice(0, 2).join(' ')} ${h}`);
    } else if (beh === 'battery') {
      const v = typeof inst.params?.voltage === 'number' ? inst.params.voltage : 5;
      lines.push(`V_${inst.k} ${nodes.slice(0, 2).join(' ')} DC ${v}`);
    } else {
      lines.push(`X_${inst.k} ${nodes.join(' ')} ${inst.slug}`);
    }
  }
  lines.push('', '.end', '');
  return lines.join('\n');
}

/** Export a KiCad S-expression netlist (`.net`). */
export function exportKicadNetlist(
  instances: CircuitInstance[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  opts: NetlistExportOptions = {}
): string {
  const escSex = (s: string) => String(s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const lines = [
    '(export (version "E")',
    '  (design (tool "Schemarick Studio"))',
    '  (components'
  ];
  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const val = fmtVal(L, inst.params) || (c?.name || inst.slug);
    const dnp = opts.dnpIds?.has(inst.id) ? ' (property (name "dnp") (value "yes"))' : '';
    lines.push(`    (comp (ref "${escSex(inst.k.toUpperCase())}") (value "${escSex(val)}") (footprint "${escSex(inst.slug)}")${dnp})`);
  }
  lines.push('  )', '  (nets');
  if (nets && Array.isArray(nets.list)) {
    const names = resolveExportNetNames(nets.list.length, opts.netNames);
    nets.list.forEach((n, idx) => {
      if (!n || !n.pins || !n.pins.length) return;
      lines.push(`    (net (code "${idx + 1}") (name "${escSex(names.get(idx) ?? `N${idx}`)}")`);
      for (const p of n.pins) {
        const inst = instances.find((i) => i.id === p.inst);
        const ref = inst ? inst.k.toUpperCase() : p.inst;
        lines.push(`      (node (ref "${escSex(ref)}") (pin "${escSex(p.pin)}"))`);
      }
      lines.push('    )');
    });
  }
  lines.push('  )', ')', '');
  return lines.join('\n');
}

/** Variant-aware assembly options (DNP = do not populate). */
export interface AssemblyVariantOptions {
  dnpIds?: ReadonlySet<string>;
  variant?: string;
}

/** Build grouped Bill of Materials rows. */
export function buildBomRows(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  opts: AssemblyVariantOptions = {}
): BomRow[] {
  const map = new Map<string, BomRow>();
  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const val = fmtVal(L, inst.params);
    const dnp = opts.dnpIds?.has(inst.id) ?? false;
    const key = `${inst.slug}|${val}|${dnp ? 'dnp' : 'pop'}`;
    const existing = map.get(key);
    if (existing) {
      existing.qty += 1;
      existing.refs.push(inst.k.toUpperCase());
    } else {
      map.set(key, {
        part: c?.name || inst.slug,
        slug: inst.slug,
        value: val || '—',
        qty: 1,
        refs: [inst.k.toUpperCase()],
        footprint: (c?.pins?.length || 0) <= 2 ? 'THT-2P' : `MOD-${c?.pins?.length || 0}P`,
        dnp
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => Number(a.dnp) - Number(b.dnp) || b.qty - a.qty || a.part.localeCompare(b.part));
}

/** Export grouped BOM as RFC 4180 CSV (uses Rust/WASM accelerator when loaded). */
export function exportBomCsv(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  opts: AssemblyVariantOptions = {}
): string {
  const rows = buildBomRows(instances, bySlug, L, opts);
  const wasm = getSimCoreWasm();
  if (!opts.dnpIds && wasm && typeof wasm.export_bom_csv_wasm === 'function') {
    try {
      return wasm.export_bom_csv_wasm(JSON.stringify(rows));
    } catch (caught) { reportCaughtError('studio-schematic', caught); /* fall through to TS formatter */ }
  }
  const q = (s: unknown) => {
    const str = String(s ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const withDnp = !!opts.dnpIds;
  const withVariant = !!opts.variant;
  const lines = [`Qty,Reference,Part,Value,Slug,Footprint${withDnp ? ',DNP' : ''}${withVariant ? ',Variant' : ''}`];
  for (const r of rows) {
    const cells = [r.qty, r.refs.join(' '), r.part, r.value, r.slug, r.footprint];
    if (withDnp) cells.push(r.dnp ? 'yes' : 'no');
    if (withVariant) cells.push(opts.variant as string);
    lines.push(cells.map(q).join(','));
  }
  return lines.join('\n') + '\n';
}

/** Export a physical jumper-wire cut-list CSV (color, endpoints, estimated length in mm). */
export function exportWireCutListCsv(
  instances: CircuitInstance[],
  wires: CircuitWire[]
): string {
  const MM_PER_PX = 2.54 / 18;
  const byId = new Map<string, CircuitInstance>();
  for (const inst of instances) byId.set(inst.id, inst);
  const q = (s: unknown) => {
    const str = String(s ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const label = (ep: CircuitWire['a']) => {
    if (ep.inst) {
      const inst = byId.get(ep.inst);
      return `${inst ? inst.k.toUpperCase() : ep.inst}:${ep.pin || ''}`;
    }
    return `(${Math.round(ep.x || 0)},${Math.round(ep.y || 0)})`;
  };
  const coord = (ep: CircuitWire['a']): [number, number] | null => {
    if (ep.inst) {
      const inst = byId.get(ep.inst);
      return inst ? [inst.x, inst.y] : null;
    }
    return ep.x != null && ep.y != null ? [ep.x, ep.y] : null;
  };
  const lines = ['Wire,From,To,Color,EstLength_mm'];
  wires.forEach((w, idx) => {
    const pts: Array<[number, number]> = [];
    const ca = coord(w.a);
    const cb = coord(w.b);
    if (ca) pts.push(ca);
    if (w.waypoints && w.waypoints.length) pts.push(...w.waypoints);
    if (cb) pts.push(cb);
    let px = 0;
    for (let i = 1; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[i - 1];
      if (cur === undefined || prev === undefined) continue;
      px += Math.hypot((cur[0] ?? 0) - (prev[0] ?? 0), (cur[1] ?? 0) - (prev[1] ?? 0));
    }
    const mm = Math.max(10, Math.round(px * MM_PER_PX));
    lines.push([`W${idx + 1}`, label(w.a), label(w.b), w.color || '#30D158', mm].map(q).join(','));
  });
  return lines.join('\n') + '\n';
}

/** Lightweight Electrical Rules Check (ERC) — delegates to Rust/WASM `run_erc_wasm` when loaded. */
export function runErc(
  instances: CircuitInstance[],
  _wires: CircuitWire[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>
): ErcFinding[] {
  const findings: ErcFinding[] = [];
  if (!instances.length) return findings;

  const pinNet = (instId: string, pinId: string) => (nets ? nets.netOf(instId, pinId) : -1);
  const railNets = new Set<number>();
  const gndNets = new Set<number>();
  const seenRefs = new Set<string>();
  for (const inst of instances) {
    const ref = String(inst.k || '').toUpperCase();
    if (ref && seenRefs.has(ref)) {
      findings.push({ kind: 'error', message: `Duplicate reference designator: ${ref}.` });
    } else if (ref) {
      seenRefs.add(ref);
    }
  }

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const pins = (c && c.pins) || [];
    for (const p of pins) {
      const ni = pinNet(inst.id, p.id);
      if (ni < 0) continue;
      if (/^GND$/i.test(p.id) || /^NEG$/i.test(p.id)) gndNets.add(ni);
      else if (/^(5V|3V3|VCC|VIN|VDD|\+)$/i.test(p.id)) railNets.add(ni);
    }
  }

  const counts = (nets && Array.isArray(nets.list))
    ? new Uint32Array(nets.list.map((n) => (n && n.pins ? n.pins.length : 0)))
    : new Uint32Array(0);
  const ercJson = runErcWasm(new Uint32Array(railNets), new Uint32Array(gndNets), counts);
  if (ercJson !== null) {
    try {
      const parsed = JSON.parse(ercJson);
      if (Array.isArray(parsed)) findings.push(...(parsed as ErcFinding[]));
    } catch (caught) { reportCaughtError('studio-schematic', caught); /* fall back to JS checks below */ }
  } else {
    for (const ni of railNets) {
      if (gndNets.has(ni)) {
        findings.push({ kind: 'error', message: `Short circuit: power rail and GND share net N${ni}.` });
      }
    }
    if (nets && Array.isArray(nets.list)) {
      let floating = 0;
      nets.list.forEach((n) => {
        if (n && n.pins && n.pins.length === 1) floating++;
      });
      if (floating > 0) {
        findings.push({ kind: 'info', message: `${floating} pin${floating === 1 ? ' is' : 's are'} on single-pin nets (unconnected).` });
      }
    }
  }

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    if (beh === 'led') {
      const pins = (c && c.pins) || [];
      const anode = pins[0];
      const cathode = pins[1];
      if (anode && cathode) {
        const na = pinNet(inst.id, anode.id);
        const nc = pinNet(inst.id, cathode.id);
        if (na >= 0 && railNets.has(na) && nc >= 0 && gndNets.has(nc)) {
          findings.push({ kind: 'warn', message: `${inst.k} is connected straight across power and GND with no series resistor.` });
        }
      }
    }
  }

  return findings;
}

/** Generate full RS-274X Gerber layer set (Top Cu, Bottom Cu, Silkscreen, Outline) + Excellon drill. */
export function exportGerber(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null
): GerberBundle {
  const PITCH = 18;
  const MM_PER_PX = 2.54 / PITCH;
  const GERBER_MAX_MM = 9999.9999; // X4.4 / Y4.4 integer field limit
  const toGerberCoord = (px: number) => {
    const mm = px * MM_PER_PX;
    if (!Number.isFinite(mm) || Math.abs(mm) > GERBER_MAX_MM) {
      throw new Error(`Gerber coordinate ${Number.isFinite(mm) ? mm.toFixed(4) : String(mm)} mm is outside the ±${GERBER_MAX_MM} mm X4.4 range.`);
    }
    return Math.round(mm * 10000);
  };
  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.6)));
  let col = 0;
  let curX = 68;
  let curY = 84;
  let rowH = 0;
  let maxX = 460;
  let maxY = 270;
  const padMap = new Map<string, { x: number; y: number }>();
  const padList: Array<{ x: number; y: number; pin1: boolean }> = [];
  const fpBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const pins = (c && c.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    const ov = posMap && posMap[inst.id];
    const x = ov ? ov.x : curX;
    const y = ov ? ov.y : curY;
    fpBoxes.push({ x, y, w, h });
    maxX = Math.max(maxX, x + w + 76);
    maxY = Math.max(maxY, y + h + 92);

    pins.forEach((p, i) => {
      const isTop = isTwoPin ? true : (i < topN);
      const idx = isTop ? i : i - topN;
      const px = isTwoPin ? (x + 14 + i * (w - 28)) : (x + (isUno ? 24 : 18) + idx * PITCH);
      const py = isTwoPin ? (y + h / 2) : (isTop ? y + 12 : y + h - 12);
      padMap.set(`${inst.id}:${p.id}`, { x: px, y: py });
      padList.push({ x: px, y: py, pin1: i === 0 });
    });

    rowH = Math.max(rowH, h);
    curX += w + 58;
    col++;
    if (col >= cols) {
      col = 0;
      curX = 68;
      curY += rowH + 74;
      rowH = 0;
    }
  }

  const header = (title: string) => ['%FSLAX44Y44*%', '%MOMM*%', `G04 Schemarick ${title}*`, '%ADD10C,1.5000*%', '%ADD11R,1.5000X1.5000*%', '%ADD12C,0.4000*%', 'G01*'];
  const gtl = header('RS-274X Top Copper (GTL)');
  const gbl = header('RS-274X Bottom Copper (GBL)');
  for (const p of padList) {
    const ap = p.pin1 ? 'D11*' : 'D10*';
    const flash = `X${toGerberCoord(p.x)}Y${toGerberCoord(p.y)}D03*`;
    gtl.push(ap, flash);
    gbl.push(ap, flash);
  }
  gtl.push('D12*');
  gbl.push('D12*');
  const fiducials: Array<[number, number]> = [[48, 28], [maxX - 48, 28], [48, maxY - 28]];
  gtl.push('%ADD13C,1.0000*%', 'D13*');
  for (const [fx, fy] of fiducials) {
    gtl.push(`X${toGerberCoord(fx)}Y${toGerberCoord(fy)}D03*`);
  }
  gtl.push('D12*');
  wires.forEach((w, wi) => {
    const a = w.a && w.a.inst && w.a.pin ? padMap.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst && w.b.pin ? padMap.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return;
    const target = wi % 2 === 1 ? gbl : gtl;
    target.push(`X${toGerberCoord(a.x)}Y${toGerberCoord(a.y)}D02*`, `X${toGerberCoord(b.x)}Y${toGerberCoord(b.y)}D01*`);
  });
  gtl.push('M02*', '');
  gbl.push('M02*', '');

  const gto = ['%FSLAX44Y44*%', '%MOMM*%', 'G04 Schemarick Top Silkscreen (GTO)*', '%ADD12C,0.1800*%', 'G01*', 'D12*'];
  for (const f of fpBoxes) {
    gto.push(
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y)}D02*`,
      `X${toGerberCoord(f.x + f.w)}Y${toGerberCoord(f.y)}D01*`,
      `X${toGerberCoord(f.x + f.w)}Y${toGerberCoord(f.y + f.h)}D01*`,
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y + f.h)}D01*`,
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y)}D01*`
    );
  }
  gto.push('M02*', '');

  const gko = [
    '%FSLAX44Y44*%', '%MOMM*%', 'G04 Schemarick Board Outline (GKO)*', '%ADD12C,0.1500*%', 'G01*', 'D12*',
    `X${toGerberCoord(10)}Y${toGerberCoord(10)}D02*`,
    `X${toGerberCoord(maxX - 10)}Y${toGerberCoord(10)}D01*`,
    `X${toGerberCoord(maxX - 10)}Y${toGerberCoord(maxY - 10)}D01*`,
    `X${toGerberCoord(10)}Y${toGerberCoord(maxY - 10)}D01*`,
    `X${toGerberCoord(10)}Y${toGerberCoord(10)}D01*`,
    'M02*', ''
  ];

  const maskHeader = (title: string) => ['%FSLAX44Y44*%', '%MOMM*%', `G04 Schemarick ${title}*`, '%ADD10C,1.6500*%', '%ADD11R,1.6500X1.6500*%', 'G01*'];
  const gts = maskHeader('RS-274X Top Solder Mask (GTS)');
  const gbs = maskHeader('RS-274X Bottom Solder Mask (GBS)');
  for (const p of padList) {
    const ap = p.pin1 ? 'D11*' : 'D10*';
    const flash = `X${toGerberCoord(p.x)}Y${toGerberCoord(p.y)}D03*`;
    gts.push(ap, flash);
    gbs.push(ap, flash);
  }
  gts.push('M02*', '');
  gbs.push('M02*', '');

  const pasteHeader = (title: string) => ['%FSLAX44Y44*%', '%MOMM*%', `G04 Schemarick ${title}*`, '%ADD10C,1.3500*%', '%ADD11R,1.3500X1.3500*%', 'G01*'];
  const gtp = pasteHeader('RS-274X Top Solder Paste (GTP)');
  const gbp = pasteHeader('RS-274X Bottom Solder Paste (GBP)');
  for (const p of padList) {
    const ap = p.pin1 ? 'D11*' : 'D10*';
    const flash = `X${toGerberCoord(p.x)}Y${toGerberCoord(p.y)}D03*`;
    gtp.push(ap, flash);
    gbp.push(ap, flash);
  }
  gtp.push('M02*', '');
  gbp.push('M02*', '');

  const gbo = ['%FSLAX44Y44*%', '%MOMM*%', 'G04 Schemarick Bottom Silkscreen (GBO)*', '%ADD12C,0.1800*%', 'G01*', 'D12*'];
  for (const f of fpBoxes) {
    gbo.push(
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y)}D02*`,
      `X${toGerberCoord(f.x + f.w)}Y${toGerberCoord(f.y)}D01*`,
      `X${toGerberCoord(f.x + f.w)}Y${toGerberCoord(f.y + f.h)}D01*`,
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y + f.h)}D01*`,
      `X${toGerberCoord(f.x)}Y${toGerberCoord(f.y)}D01*`
    );
  }
  gbo.push('M02*', '');

  const drl = ['M48', 'METRIC,TZ', `; PTH Plated holes: ${padList.length}`, 'T1C0.800', '%', 'G90', 'G05', 'T1'];
  for (const p of padList) {
    drl.push(`X${(p.x * MM_PER_PX).toFixed(3)}Y${(p.y * MM_PER_PX).toFixed(3)}`);
  }
  drl.push('M30', '');

  const mountHoles: Array<[number, number]> = [
    [28, 28],
    [maxX - 28, 28],
    [28, maxY - 28],
    [maxX - 28, maxY - 28]
  ];
  const npth = ['M48', 'METRIC,TZ', `; NPTH Non-plated mounting holes: ${mountHoles.length}`, 'T1C3.200', '%', 'G90', 'G05', 'T1'];
  for (const [hx, hy] of mountHoles) {
    npth.push(`X${(hx * MM_PER_PX).toFixed(3)}Y${(hy * MM_PER_PX).toFixed(3)}`);
  }
  npth.push('M30', '');

  return {
    gerber: gtl.join('\n'),
    bottom: gbl.join('\n'),
    topMask: gts.join('\n'),
    bottomMask: gbs.join('\n'),
    topPaste: gtp.join('\n'),
    bottomPaste: gbp.join('\n'),
    silk: gto.join('\n'),
    bottomSilk: gbo.join('\n'),
    outline: gko.join('\n'),
    drill: drl.join('\n'),
    drillNpth: npth.join('\n'),
    drillCount: padList.length,
    npthCount: mountHoles.length
  };
}

function layoutFootprintCenters(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null
): Array<{ inst: CircuitInstance; cx: number; cy: number; rot: number; footprint: string; def: ComponentDef | undefined }> {
  const PITCH = 18;
  const cols = Math.max(2, Math.ceil(Math.sqrt(instances.length * 1.6)));
  let col = 0;
  let curX = 68;
  let curY = 84;
  let rowH = 0;
  const out: Array<{ inst: CircuitInstance; cx: number; cy: number; rot: number; footprint: string; def: ComponentDef | undefined }> = [];

  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const pins = (c && c.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    const ov = posMap && posMap[inst.id];
    const x = ov ? ov.x : curX;
    const y = ov ? ov.y : curY;
    const fp = isTwoPin ? 'AXIAL-0.3' : (isUno ? 'MODULE-UNO-R3' : `DIP-${Math.max(2, pins.length)}`);
    out.push({ inst, cx: x + w / 2, cy: y + h / 2, rot: (ov && typeof ov.rot === 'number' ? ov.rot : (inst.rot || 0)), footprint: fp, def: c });
    rowH = Math.max(rowH, h);
    curX += w + 58;
    col++;
    if (col >= cols) {
      col = 0;
      curX = 68;
      curY += rowH + 74;
      rowH = 0;
    }
  }
  return out;
}

/** Export SMT Pick-and-Place (CPL / Centroid) CSV in mm. */
export function exportCplCsv(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  posMap?: Record<string, PosEntry> | null,
  opts: AssemblyVariantOptions = {}
): string {
  const MM_PER_PX = 2.54 / 18;
  const q = (s: unknown) => {
    const str = String(s ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const withDnp = !!opts.dnpIds;
  const withVariant = !!opts.variant;
  const lines = [`Designator,Val,Package,Mid X,Mid Y,Rotation,Layer${withDnp ? ',DNP' : ''}${withVariant ? ',Variant' : ''}`];
  for (const item of layoutFootprintCenters(instances, bySlug, posMap)) {
    const val = fmtVal(L, item.inst.params) || (item.def && item.def.name) || item.inst.slug;
    const mx = `${(item.cx * MM_PER_PX).toFixed(3)}mm`;
    const my = `${(item.cy * MM_PER_PX).toFixed(3)}mm`;
    const cells: Array<string | number> = [
      item.inst.k.toUpperCase(),
      val,
      item.footprint,
      mx,
      my,
      Math.round(item.rot) % 360,
      'Top'
    ];
    if (withDnp) cells.push(opts.dnpIds?.has(item.inst.id) ? 'yes' : 'no');
    if (withVariant) cells.push(opts.variant as string);
    lines.push(cells.map(q).join(','));
  }
  return lines.join('\n') + '\n';
}

/** Export JLCPCB-formatted BOM CSV (`Comment,Designator,Footprint,LCSC Part #`). */
export function exportJlcpcbBomCsv(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike
): string {
  const q = (s: unknown) => {
    const str = String(s ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const groups = new Map<string, { comment: string; refs: string[]; footprint: string }>();
  for (const item of layoutFootprintCenters(instances, bySlug, null)) {
    const val = fmtVal(L, item.inst.params);
    const comment = val || (item.def && item.def.name) || item.inst.slug;
    const key = `${item.inst.slug}|${comment}`;
    const existing = groups.get(key);
    if (existing) existing.refs.push(item.inst.k.toUpperCase());
    else groups.set(key, { comment, refs: [item.inst.k.toUpperCase()], footprint: item.footprint });
  }
  const lines = ['Comment,Designator,Footprint,LCSC Part #'];
  for (const g of groups.values()) {
    lines.push([g.comment, g.refs.join(','), g.footprint, ''].map(q).join(','));
  }
  return lines.join('\n') + '\n';
}

/** Export IPC-D-356 bare-board electrical test netlist. */
export function exportIpcD356(
  instances: CircuitInstance[],
  nets: Netlist | null | undefined,
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null,
  opts: NetlistExportOptions = {}
): string {
  const PITCH = 18;
  const MM_PER_PX = 2.54 / PITCH;
  const MIL_PER_MM = 1000 / 25.4;
  const fmtCoord = (px: number) => {
    const mm = px * MM_PER_PX;
    const tenthsMil = Math.round(mm * MIL_PER_MM * 10);
    if (!Number.isFinite(tenthsMil) || Math.abs(tenthsMil) > 999_999) {
      throw new Error(`IPC-D-356 coordinate ${Number.isFinite(mm) ? mm.toFixed(2) : String(mm)} mm exceeds the 6-digit tenths-of-mil field (±2539.99 mm).`);
    }
    return (tenthsMil >= 0 ? '+' : '-') + String(Math.abs(tenthsMil)).padStart(6, '0');
  };
  const netNames = resolveExportNetNames(nets?.list?.length ?? 0, opts.netNames);
  const lines = [
    'C  IPC-D-356 Bare-Board Test Netlist generated by Schemarick',
    'P  UNITS CUST 0',
    'P  JOB   Schemarick-PCB'
  ];
  const centers = layoutFootprintCenters(instances, bySlug, posMap);
  for (const item of centers) {
    const pins = (item.def && item.def.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(item.inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    const x = item.cx - w / 2;
    const y = item.cy - h / 2;
    const ref = item.inst.k.toUpperCase().padEnd(6, ' ').slice(0, 6);
    pins.forEach((p, i) => {
      const isTop = isTwoPin ? true : (i < topN);
      const idx = isTop ? i : i - topN;
      const px = isTwoPin ? (x + 14 + i * (w - 28)) : (x + (isUno ? 24 : 18) + idx * PITCH);
      const py = isTwoPin ? (y + h / 2) : (isTop ? y + 12 : y + h - 12);
      const ni = nets ? nets.netOf(item.inst.id, p.id) : -1;
      const netName = (ni >= 0 ? netNames.get(ni) ?? `N${ni}` : 'NC').padEnd(14, ' ').slice(0, 14);
      const pinId = String(p.id || i + 1).padEnd(4, ' ').slice(0, 4);
      lines.push(`317${netName}${ref}-${pinId}D0315PA00X${fmtCoord(px)}Y${fmtCoord(py)}X0000Y0000R000 S3`);
    });
  }
  lines.push('999', '');
  return lines.join('\n');
}

/** Export a mechanical DXF (AutoCAD R12) board outline with 4 corner mounting holes in mm. */
export function exportDxfOutline(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null
): string {
  const PITCH = 18;
  const MM_PER_PX = 2.54 / PITCH;
  const centers = layoutFootprintCenters(instances, bySlug, posMap);
  let maxX = 460;
  let maxY = 270;
  for (const item of centers) {
    const pins = (item.def && item.def.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(item.inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    maxX = Math.max(maxX, item.cx + w / 2 + 76);
    maxY = Math.max(maxY, item.cy + h / 2 + 92);
  }
  const x0 = 10 * MM_PER_PX;
  const y0 = 10 * MM_PER_PX;
  const x1 = (maxX - 10) * MM_PER_PX;
  const y1 = (maxY - 10) * MM_PER_PX;
  const line = (ax: number, ay: number, bx: number, by: number) =>
    ['0', 'LINE', '8', 'OUTLINE', '10', ax.toFixed(3), '20', ay.toFixed(3), '30', '0.0', '11', bx.toFixed(3), '21', by.toFixed(3), '31', '0.0'].join('\n');
  const circle = (cx: number, cy: number, r: number) =>
    ['0', 'CIRCLE', '8', 'HOLES', '10', cx.toFixed(3), '20', cy.toFixed(3), '30', '0.0', '40', r.toFixed(3)].join('\n');
  const holes = [[28, 28], [maxX - 28, 28], [28, maxY - 28], [maxX - 28, maxY - 28]];
  return [
    '0', 'SECTION', '2', 'HEADER', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    line(x0, y0, x1, y0),
    line(x1, y0, x1, y1),
    line(x1, y1, x0, y1),
    line(x0, y1, x0, y0),
    ...holes.map((hpair) => circle((hpair[0] ?? 0) * MM_PER_PX, (hpair[1] ?? 0) * MM_PER_PX, 1.6)),
    '0', 'ENDSEC', '0', 'EOF', ''
  ].join('\n');
}

/** Export a self-contained interactive HTML Bill of Materials (iBOM) checklist for assembly. */
export function exportInteractiveHtmlBom(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  opts: AssemblyVariantOptions = {}
): string {
  const rows = buildBomRows(instances, bySlug, L, opts);
  const estUnitUsd = (slug: string): number => {
    if (/esp32|pico|stm32/.test(slug)) return 4.5;
    if (/arduino-uno|mega|nano/.test(slug)) return 8.0;
    if (/oled|lcd|tft|display/.test(slug)) return 3.2;
    if (/servo|motor|relay/.test(slug)) return 2.5;
    if (/sensor|mpu|bme|dht|hc-sr|ina219|ads1115/.test(slug)) return 2.0;
    if (/led|diode|button|switch|pot/.test(slug)) return 0.15;
    return 0.05;
  };
  let totalUsd = 0;
  const tr = rows.map((r, i) => {
    const lineUsd = estUnitUsd(r.slug) * r.qty;
    totalUsd += lineUsd;
    return `<tr class="${r.dnp ? 'dnp' : ''}"><td><input type="checkbox" id="c${i}"${r.dnp ? ' disabled' : ''}></td><td class="m">${r.qty}</td><td class="m">${esc(r.refs.join(', '))}</td><td>${esc(r.part)}</td><td class="m">${esc(r.value)}${r.dnp ? ' <b class="tag">DNP</b>' : ''}</td><td class="m">${esc(r.footprint)}</td><td class="m">$${lineUsd.toFixed(2)}</td><td><a href="https://www.lcsc.com/search?q=${encodeURIComponent(r.value || r.part)}" target="_blank" rel="noopener noreferrer" style="color:#60a5fa">LCSC</a></td></tr>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Schemarick Interactive BOM</title><style>body{margin:0;font:13px/1.45 system-ui,sans-serif;background:#0b0f14;color:#e2e8f0;padding:20px}h1{font-size:18px;margin:0 0 6px}p{color:#94a3b8;margin:0 0 14px}table{width:100%;border-collapse:collapse;background:#111827;border-radius:10px;overflow:hidden}th,td{padding:8px 10px;border-bottom:1px solid #1f2937;text-align:left}th{background:#0f172a;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8}.m{font-family:monospace}tr.done td{opacity:.42;text-decoration:line-through}tr.dnp td{opacity:.55}.tag{color:#f87171;font-size:10px}</style></head><body><h1>Schemarick Interactive BOM${opts.variant ? ` — ${esc(opts.variant)}` : ''}</h1><p>${instances.length} parts · <span id="prog">0</span>/${rows.length} groups soldered · Est. BOM: <b>$${totalUsd.toFixed(2)}</b></p><table><thead><tr><th>✓</th><th>Qty</th><th>Refs</th><th>Part</th><th>Value</th><th>Footprint</th><th>Est.</th><th>Buy</th></tr></thead><tbody>${tr}</tbody></table><script>const cs=[...document.querySelectorAll('input[type=checkbox]')],p=document.getElementById('prog');function u(){let n=0;cs.forEach(c=>{c.closest('tr').classList.toggle('done',c.checked);if(c.checked)n++;});p.textContent=n;}cs.forEach(c=>c.addEventListener('change',u));</script></body></html>`;
}

/** Export a watertight ASCII STL 3D PCB slab sized in mm for CAD enclosures. */
export function exportBoardStl(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null,
  thicknessMm = 1.6
): string {
  const PITCH = 18;
  const MM_PER_PX = 2.54 / PITCH;
  const centers = layoutFootprintCenters(instances, bySlug, posMap);
  let maxX = 460;
  let maxY = 270;
  for (const item of centers) {
    const pins = (item.def && item.def.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(item.inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    maxX = Math.max(maxX, item.cx + w / 2 + 76);
    maxY = Math.max(maxY, item.cy + h / 2 + 92);
  }
  const wMm = Math.max(10, (maxX - 20) * MM_PER_PX);
  const hMm = Math.max(10, (maxY - 20) * MM_PER_PX);
  const t = thicknessMm;
  const tri = (nx: number, ny: number, nz: number, a: number[], b: number[], c: number[]) => {
    const vtx = (v: number[]) => `${(v[0] ?? 0).toFixed(3)} ${(v[1] ?? 0).toFixed(3)} ${(v[2] ?? 0).toFixed(3)}`;
    return `facet normal ${nx} ${ny} ${nz}\n  outer loop\n    vertex ${vtx(a)}\n    vertex ${vtx(b)}\n    vertex ${vtx(c)}\n  endloop\nendfacet`;
  };
  const p = [
    [0, 0, 0], [wMm, 0, 0], [wMm, hMm, 0], [0, hMm, 0],
    [0, 0, t], [wMm, 0, t], [wMm, hMm, t], [0, hMm, t]
  ];
  const faces = [
    tri(0, 0, -1, p[0] ?? [], p[2] ?? [], p[1] ?? []), tri(0, 0, -1, p[0] ?? [], p[3] ?? [], p[2] ?? []),
    tri(0, 0, 1, p[4] ?? [], p[5] ?? [], p[6] ?? []), tri(0, 0, 1, p[4] ?? [], p[6] ?? [], p[7] ?? []),
    tri(0, -1, 0, p[0] ?? [], p[1] ?? [], p[5] ?? []), tri(0, -1, 0, p[0] ?? [], p[5] ?? [], p[4] ?? []),
    tri(1, 0, 0, p[1] ?? [], p[2] ?? [], p[6] ?? []), tri(1, 0, 0, p[1] ?? [], p[6] ?? [], p[5] ?? []),
    tri(0, 1, 0, p[2] ?? [], p[3] ?? [], p[7] ?? []), tri(0, 1, 0, p[2] ?? [], p[7] ?? [], p[6] ?? []),
    tri(-1, 0, 0, p[3] ?? [], p[0] ?? [], p[4] ?? []), tri(-1, 0, 0, p[3] ?? [], p[4] ?? [], p[7] ?? [])
  ];
  return `solid schemarick_pcb\n${faces.join('\n')}\nendsolid schemarick_pcb\n`;
}

/** Export a printable SVG Drill Legend map showing PTH (0.8 mm) and NPTH (3.2 mm) holes. */
export function exportDrillLegendSvg(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null
): string {
  const g = exportGerber(instances, wires, bySlug, posMap);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 180" width="560" height="180" font-family="monospace" font-size="12">` +
    `<rect width="560" height="180" fill="#ffffff"/>` +
    `<text x="20" y="30" font-size="16" font-weight="700" fill="#0f172a">Schemarick Excellon Drill Legend</text>` +
    `<line x1="20" y1="42" x2="540" y2="42" stroke="#cbd5e1" stroke-width="1"/>` +
    `<text x="24" y="66" fill="#475569" font-weight="700">SYM   TOOL   DIA (mm)   TYPE    COUNT</text>` +
    `<circle cx="34" cy="92" r="5" fill="none" stroke="#0f172a" stroke-width="1.4"/><line x1="27" y1="92" x2="41" y2="92" stroke="#0f172a"/>` +
    `<text x="64" y="96" fill="#0f172a">T1     0.800      PTH     ${g.drillCount}</text>` +
    `<circle cx="34" cy="124" r="7" fill="none" stroke="#dc2626" stroke-width="1.6"/><line x1="29" y1="119" x2="39" y2="129" stroke="#dc2626"/><line x1="39" y1="119" x2="29" y2="129" stroke="#dc2626"/>` +
    `<text x="64" y="128" fill="#0f172a">T2     3.200      NPTH    ${g.npthCount}</text>` +
    `<text x="24" y="160" fill="#64748b" font-size="10">Total holes: ${g.drillCount + g.npthCount} · Metric mm (Excellon METRIC,TZ)</text>` +
    `</svg>`;
}

/** Export a 1:1 physical-millimeter high-contrast black/white toner-transfer etch mask SVG. */
export function exportEtchMaskSvg(
  instances: CircuitInstance[],
  wires: CircuitWire[],
  bySlug: Map<string, ComponentDef>,
  posMap?: Record<string, PosEntry> | null,
  layer: 'top' | 'bottom' = 'top'
): string {
  const PITCH = 18;
  const MM_PER_PX = 2.54 / PITCH;
  const centers = layoutFootprintCenters(instances, bySlug, posMap);
  const padMap = new Map<string, { x: number; y: number }>();
  const pads: string[] = [];
  let maxX = 460;
  let maxY = 270;
  for (const item of centers) {
    const pins = (item.def && item.def.pins) || [];
    const topN = Math.ceil(pins.length / 2);
    const isTwoPin = pins.length <= 2;
    const isUno = /^arduino-uno/.test(item.inst.slug);
    const w = isTwoPin ? 54 : Math.max(isUno ? 120 : 60, Math.max(2, topN) * PITCH + (isUno ? 36 : 20));
    const h = isTwoPin ? 38 : (isUno ? 76 : 66);
    const x = item.cx - w / 2;
    const y = item.cy - h / 2;
    maxX = Math.max(maxX, x + w + 76);
    maxY = Math.max(maxY, y + h + 92);
    pins.forEach((p, i) => {
      const isTop = isTwoPin ? true : (i < topN);
      const idx = isTop ? i : i - topN;
      const px = isTwoPin ? (x + 14 + i * (w - 28)) : (x + (isUno ? 24 : 18) + idx * PITCH);
      const py = isTwoPin ? (y + h / 2) : (isTop ? y + 12 : y + h - 12);
      padMap.set(`${item.inst.id}:${p.id}`, { x: px, y: py });
      pads.push(`<circle cx="${px}" cy="${py}" r="5" fill="#000"/><circle cx="${px}" cy="${py}" r="1.8" fill="#fff"/>`);
    });
  }
  const traces: string[] = [];
  wires.forEach((w, wi) => {
    const isBottom = wi % 2 === 1;
    if ((layer === 'bottom') !== isBottom) return;
    const a = w.a && w.a.inst && w.a.pin ? padMap.get(`${w.a.inst}:${w.a.pin}`) : null;
    const b = w.b && w.b.inst && w.b.pin ? padMap.get(`${w.b.inst}:${w.b.pin}`) : null;
    if (!a || !b) return;
    traces.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#000" stroke-width="3" stroke-linecap="round"/>`);
  });
  const wMm = (maxX * MM_PER_PX).toFixed(2);
  const hMm = (maxY * MM_PER_PX).toFixed(2);
  const inner = `${traces.join('')}${pads.join('')}`;
  const group = layer === 'bottom'
    ? `<g transform="translate(${maxX} 0) scale(-1 1)">${inner}</g>`
    : inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxX} ${maxY}" width="${wMm}mm" height="${hMm}mm">` +
    `<rect width="${maxX}" height="${maxY}" fill="#fff"/>` +
    `<rect x="10" y="10" width="${maxX - 20}" height="${maxY - 20}" fill="none" stroke="#000" stroke-width="1"/>` +
    group + `</svg>`;
}

export type FabPresetId = 'jlcpcb' | 'oshpark' | 'pcbway' | 'aisler';

interface FabPreset {
  id: FabPresetId;
  label: string;
  mask: PcbMaskColor;
  finish: PcbSurfaceFinish;
  minTraceMm: number;
  minSpaceMm: number;
  minDrillMm: number;
  minAnnularMm: number;
}

export const FAB_PRESETS: Record<FabPresetId, FabPreset> = {
  jlcpcb:  { id: 'jlcpcb',  label: 'JLCPCB',   mask: 'green',  finish: 'hasl', minTraceMm: 0.127, minSpaceMm: 0.127, minDrillMm: 0.30, minAnnularMm: 0.13 },
  oshpark: { id: 'oshpark', label: 'OSH Park', mask: 'purple', finish: 'enig', minTraceMm: 0.152, minSpaceMm: 0.152, minDrillMm: 0.25, minAnnularMm: 0.127 },
  pcbway:  { id: 'pcbway',  label: 'PCBWay',   mask: 'blue',   finish: 'hasl', minTraceMm: 0.150, minSpaceMm: 0.150, minDrillMm: 0.20, minAnnularMm: 0.15 },
  aisler:  { id: 'aisler',  label: 'AISLER',   mask: 'green',  finish: 'hasl', minTraceMm: 0.125, minSpaceMm: 0.125, minDrillMm: 0.20, minAnnularMm: 0.125 }
};

/** Format a human-readable design-rules summary text for a fab house preset. */
export function formatFabRules(id: FabPresetId, thicknessMm = 1.6, copperOz = 1): string {
  const f = FAB_PRESETS[id];
  return [
    `Schemarick PCB Design Rules — ${f.label}`,
    `Default mask: ${f.mask} | Finish: ${f.finish.toUpperCase()}`,
    `Thickness: ${thicknessMm.toFixed(1)} mm | Copper weight: ${copperOz} oz`,
    `Min trace width: ${f.minTraceMm} mm`,
    `Min clearance:   ${f.minSpaceMm} mm`,
    `Min drill hole:  ${f.minDrillMm} mm`,
    `Min annular ring:${f.minAnnularMm} mm`,
    ''
  ].join('\n');
}

/** Export an LTspice Version 4 `.asc` schematic file from placed instances. */
export function exportLtspiceAsc(
  instances: CircuitInstance[],
  bySlug: Map<string, ComponentDef>,
  L: LogicFmtLike,
  posMap?: Record<string, PosEntry> | null
): string {
  const lines = ['Version 4', 'SHEET 1 880 680'];
  const centers = layoutFootprintCenters(instances, bySlug, posMap);
  for (const item of centers) {
    const beh = (item.def && item.def.sim && item.def.sim.behavior) || '';
    const sym = beh === 'resistor' ? 'res' : beh === 'led' ? 'LED' : beh === 'battery' ? 'voltage' : 'res';
    const x = Math.round(item.cx / 16) * 16;
    const y = Math.round(item.cy / 16) * 16;
    const val = fmtVal(L, item.inst.params) || '1k';
    lines.push(
      `SYMBOL ${sym} ${x} ${y} R0`,
      `SYMATTR InstName ${item.inst.k.toUpperCase()}`,
      `SYMATTR Value ${val}`
    );
  }
  return lines.join('\n') + '\n';
}

/** Rough live power budget estimate (mA) for USB 500 mA safety check in Studio. */
export function estimatePowerMa(instances: CircuitInstance[], bySlug: Map<string, ComponentDef>): number {
  let total = 0;
  for (const inst of instances) {
    const c = bySlug.get(inst.slug);
    const beh = (c && c.sim && c.sim.behavior) || '';
    const slug = String(inst.slug || '');
    if (/esp32|esp8266|nodemcu|wemos/.test(slug)) total += 160;
    else if (/arduino|pico|stm32|teensy/.test(slug)) total += 45;
    else if (beh === 'servo') total += 120;
    else if (beh === 'motor') total += 180;
    else if (beh === 'led') total += 15;
    else if (beh === 'ws2812') total += 60;
    else if (beh === 'relay') total += 70;
    else if (beh === 'buzzer') total += 25;
    else if (/oled|lcd|tft|display/.test(slug)) total += 20;
    else if (beh.startsWith('sensor-')) total += 5;
  }
  return Math.round(total);
}

/* Pure formatting, export, fingerprinting, and layout helpers for Studio. */
import { reportCaughtError } from './error-reporting.ts';
import { esc } from '../shared.ts';
import { sanitizeZipEntryName } from './zip.ts';
import { escapeCsvCell } from './industrial-engine.ts';

interface ControlLike {
  id?: string;
}

/* Free numeric entry for component values: accepts plain numbers and engineering notation
   (4700, 4k7, 10k, 1M, 100u, 100µF, 2m2) typed into the inspector number boxes. */
export function parseEngValue(str: unknown, ctl?: ControlLike | null): number | null {
  let s = String(str == null ? '' : str).trim().replace(/\s+/g, '').replace(/[ΩΩ]/g, '').replace(/ohm/i, '').replace(/µ/g, 'u');
  if (!s) return null;
  const m = s.match(/^([+-]?[\d.]+)([a-zA-Z]*)([\d.]*)$/);
  if (!m) {
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  }
  const mant = parseFloat(m[1] ?? '');
  if (!isFinite(mant)) return null;
  let suf = (m[2] || '').toLowerCase();
  const suf0 = suf[0];
  if (suf.length > 1 && suf0 !== undefined && 'kmunp'.includes(suf0)) suf = suf0;
  const upperMega = (m[2] || '')[0] === 'M'; // SI is case-sensitive: M = mega, m = milli
  let scale = 1;
  if (suf === 'k') scale = 1e3;
  else if (suf === 'm') scale = upperMega ? 1e6 : (ctl && ctl.id === 'ohms') ? 1e6 : 1e-3;
  else if (suf === 'u') scale = 1e-6;
  else if (suf === 'n') scale = 1e-9;
  else if (suf === 'p') scale = 1e-12;
  else if (suf === 'g') scale = 1e9;
  const frac = m[3] && suf ? parseFloat('0.' + m[3]) * scale : 0;
  return mant * scale + frac;
}

export function download(name: string, text: string, type: string): void {
  const safeName = sanitizeZipEntryName(name).split('/').pop() || 'download.txt';
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = safeName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function csvCell(v: unknown): string {
  return escapeCsvCell(v as string | number | boolean | null | undefined);
}

/** Deterministic JSON serialization: object keys sorted recursively, arrays keep order.
 *  Structurally equal values produce byte-identical output regardless of key insertion
 *  order, so persisted records, diffs and checksums stay stable. Mirrors JSON.stringify
 *  semantics for undefined/NaN/Infinity and throws on circular structures or BigInt. */
export function stableStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  const norm = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'number' && !Number.isFinite(v)) return null;
      if (typeof v === 'function' || typeof v === 'symbol' || v === undefined) return undefined;
      if (typeof v === 'bigint') throw new TypeError('stableStringify does not support BigInt');
      return v;
    }
    if (seen.has(v)) throw new TypeError('Converting circular structure to JSON');
    seen.add(v);
    let out: unknown;
    if (Array.isArray(v)) {
      out = v.map((x) => norm(x));
    } else {
      const obj: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        const nv = norm((v as Record<string, unknown>)[k]);
        if (nv !== undefined) obj[k] = nv;
      }
      out = obj;
    }
    seen.delete(v);
    return out;
  };
  return JSON.stringify(norm(value));
}

export function codeHTML(code: string): string {
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b(void|bool|boolean|char|byte|short|int|long|float|double|unsigned|signed|const|static|volatile|if|else|for|while|do|switch|case|break|continue|return|sizeof|true|false)\b|\b(HIGH|LOW|INPUT|INPUT_PULLUP|OUTPUT|LED_BUILTIN|A[0-5]|Serial)\b|([A-Za-z_]\w*)(?=\s*\()/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? 'cm' : m[2] ? 'pp' : m[3] ? 'str' : m[4] ? 'num' : m[5] ? 'kw' : m[6] ? 'const' : 'fn';
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(code.slice(last));
  return out;
}

const _QSKIP = new Set(['a0v', 'va', 'vk', 'rpm', 'sat', 'sata', 'satb', 'simMs']);
export function quantizeStateKey(state: Record<string, unknown> | null | undefined): string {
  if (!state) return '';
  let s = '';
  let first = true;
  const push = (k: string, val: unknown) => {
    s += (first ? '' : ',') + k + '=' + String(val);
    first = false;
  };
  for (const k of Object.keys(state)) {
    if (_QSKIP.has(k)) continue;
    const v = state[k];
    if (typeof v === 'number') {
      const bucket = (k === 'angle' || k === 'rot') ? 1 : Math.abs(v) > 10 ? 1 : 0.05;
      push(k, Math.round(v / bucket) * bucket);
    } else if (typeof v === 'boolean' || v == null || typeof v === 'string') {
      push(k, v);
    } else if (Array.isArray(v)) {
      push(k, '[' + v.length + ':' + v.map((x) => (x && typeof x === 'object' ? '?' : x)).join('~') + ']');
    } else {
      try {
        push(k, '{n:' + Object.keys(v as Record<string, unknown>).length + '}');
      } catch {
        push(k, '?');
      }
    }
  }
  return s;
}

export function labelFontSize(camK: number | null | undefined): number {
  const k = camK && camK > 0 ? camK : 1;
  return Math.max(6.5, Math.min(30, Math.round((12 / k) * 2) / 2));
}

export function paramsKey(params: Record<string, unknown> | null | undefined): string {
  if (!params) return '';
  let s = '';
  for (const k of Object.keys(params)) {
    if (k === 'sketchSource') {
      const src = params[k];
      s += 'sketchSource#' + (typeof src === 'string' ? src.length : 0) + ',';
      continue;
    }
    if (k === 'files') {
      const f = params[k];
      s += 'files#' + (f && typeof f === 'object' ? Object.keys(f as Record<string, unknown>).length : 0) + ',';
      continue;
    }
    const v = params[k];
    s += k + '=' + (v && typeof v === 'object' ? JSON.stringify(v) : String(v)) + ',';
  }
  return s;
}

export function mixNum(h: number, n: number): number {
  return (((h * 33) ^ (n | 0)) | 0);
}

export function hashStr(s: unknown, h: number): number {
  let x = h | 0;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) x = mixNum(x, str.charCodeAt(i));
  return x;
}

interface StudioLayerRefs {
  comps: Element | null;
  wires: Element | null;
  wiresHit: Element | null;
  wireUi: Element | null;
  holes: Element | null;
}

export function studioLayers(svg: SVGSVGElement & { _stl?: StudioLayerRefs }): StudioLayerRefs {
  if (!svg._stl) {
    svg._stl = {
      comps: svg.querySelector('#comps-layer'),
      wires: svg.querySelector('#wires-layer'),
      wiresHit: svg.querySelector('#wires-hit-layer'),
      wireUi: svg.querySelector('#wire-ui-layer'),
      holes: svg.querySelector('#holes-layer')
    };
  }
  return svg._stl;
}

export function sweepAxis(vals: number[], gap: number): number[] {
  const n = vals.length;
  if (n < 2) return vals.slice();
  const out = vals.slice();
  const first = out[0] ?? 0;
  const last = out[n - 1] ?? 0;
  const need = gap * (n - 1);
  const span = last - first;
  if (span < need) {
    const over = need - span;
    for (let i = 0; i < n; i++) {
      const v = out[i] ?? 0;
      const t = span > 0 ? (v - first) / span : (n > 1 ? i / (n - 1) : 0.5);
      out[i] = v + (t - 0.5) * over;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) {
      const cur = out[i] ?? 0, prev = out[i - 1] ?? 0;
      if (cur < prev + gap) out[i] = prev + gap;
    }
    for (let i = n - 2; i >= 0; i--) {
      const cur = out[i] ?? 0, next = out[i + 1] ?? 0;
      if (cur > next - gap) out[i] = next - gap;
    }
  }
  return out;
}

export function sweepRow(centers: number[], halfWidths: number[], gapX: number): number[] {
  const n = centers.length;
  if (n < 2) return centers.slice();
  const out = centers.slice();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < n; i++) {
      const need = (halfWidths[i - 1] ?? 0) + (halfWidths[i] ?? 0) + gapX;
      const cur = out[i] ?? 0, prev = out[i - 1] ?? 0;
      if (cur < prev + need) out[i] = prev + need;
    }
    for (let i = n - 2; i >= 0; i--) {
      const need = (halfWidths[i] ?? 0) + (halfWidths[i + 1] ?? 0) + gapX;
      const cur = out[i] ?? 0, next = out[i + 1] ?? 0;
      if (cur > next - need) out[i] = next - need;
    }
  }
  return out;
}

/* ---------- Clipboard with fallback (0795) ---------- */

export interface ClipboardTextarea {
  value: string;
  style: { position: string; left: string; top: string; opacity: string };
  setAttribute(name: string, value: string): void;
  select(): void;
  remove(): void;
}

export interface ClipboardDeps {
  writeText?: (text: string) => Promise<void>;
  execCommand?: (command: 'copy') => boolean;
  createTextarea?: () => ClipboardTextarea;
  appendToBody?: (el: ClipboardTextarea) => void;
}

export type ClipboardResult = 'clipboard' | 'fallback' | 'failed';

/**
 * Copy text using the async Clipboard API, then a hidden-textarea execCommand
 * fallback for restricted contexts (permissions denied, insecure origin).
 * Returns which path succeeded so the UI can show honest feedback.
 */
export async function copyTextToClipboard(text: string, deps: ClipboardDeps = {}): Promise<ClipboardResult> {
  const value = String(text == null ? '' : text);
  const writeText = deps.writeText
    ?? (typeof navigator !== 'undefined' && navigator.clipboard ? (t: string) => navigator.clipboard.writeText(t) : undefined);
  if (writeText) {
    try {
      await writeText(value);
      return 'clipboard';
    } catch (caught) { reportCaughtError('studio-helpers', caught); /* fall through to execCommand */ }
  }
  const execCommand = deps.execCommand
    ?? (typeof document !== 'undefined' && typeof document.execCommand === 'function' ? (cmd: 'copy') => document.execCommand(cmd) : undefined);
  const createTextarea = deps.createTextarea ?? (typeof document !== 'undefined' ? () => document.createElement('textarea') : undefined);
  if (execCommand && createTextarea) {
    let el: ClipboardTextarea | null = null;
    try {
      el = createTextarea();
      el.value = value;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      el.style.top = '0';
      el.style.opacity = '0';
      (deps.appendToBody ?? ((node: ClipboardTextarea) => document.body.appendChild(node as unknown as HTMLElement)))(el);
      el.select();
      const ok = execCommand('copy');
      el.remove();
      el = null;
      if (ok) return 'fallback';
    } catch (caught) { reportCaughtError('studio-helpers', caught); /* ignore and report failure */ } finally {
      if (el) el.remove();
    }
  }
  return 'failed';
}

/* ---------- Keyboard-resizable panels (0772) ---------- */

/** Clamp a panel width to sane bounds, tolerating NaN and inverted bounds. */
export function clampPanelWidth(width: number, min: number, max: number, fallback?: number): number {
  const lo = Number.isFinite(min) ? Math.max(0, min) : 0;
  const hi = Number.isFinite(max) ? Math.max(lo, max) : Number.MAX_SAFE_INTEGER;
  const base = Number.isFinite(width) ? width : Number.isFinite(fallback) ? Number(fallback) : lo;
  return Math.round(Math.max(lo, Math.min(hi, base)));
}

export interface PanelResizeKeyOptions {
  side: 'left' | 'right';
  min: number;
  max: number;
  step?: number;
  largeStep?: number;
}

/**
 * Arrow/Home/End resizing for SidebarResizer. Moving the divider toward the
 * panel grows it: ArrowRight grows a left panel, ArrowLeft grows a right panel.
 * Returns null for keys that are not resize keys.
 */
export function resizePanelWidthByKey(width: number, key: string, options: PanelResizeKeyOptions): number | null {
  const { side, min, max, step = 10, largeStep = 50 } = options;
  const sign = side === 'left' ? 1 : -1;
  const clamp = (w: number) => clampPanelWidth(w, min, max);
  switch (key) {
    case 'ArrowRight':
      return clamp(width + sign * step);
    case 'ArrowLeft':
      return clamp(width - sign * step);
    case 'PageDown':
      return clamp(width + largeStep);
    case 'PageUp':
      return clamp(width - largeStep);
    case 'Home':
      return clamp(min);
    case 'End':
      return clamp(max);
    default:
      return null;
  }
}

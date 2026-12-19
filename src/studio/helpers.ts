/* Pure formatting, export, fingerprinting, and layout helpers for Studio. */
import { esc } from '../shared.ts';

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
  const mant = parseFloat(m[1]);
  if (!isFinite(mant)) return null;
  let suf = (m[2] || '').toLowerCase();
  if (suf.length > 1 && 'kmunp'.includes(suf[0])) suf = suf[0];
  let scale = 1;
  if (suf === 'k') scale = 1e3;
  else if (suf === 'm') scale = (ctl && ctl.id === 'ohms') ? 1e6 : 1e-3;
  else if (suf === 'u') scale = 1e-6;
  else if (suf === 'n') scale = 1e-9;
  else if (suf === 'p') scale = 1e-12;
  else if (suf === 'g') scale = 1e9;
  const frac = m[3] && suf ? parseFloat('0.' + m[3]) * scale : 0;
  return mant * scale + frac;
}

export function download(name: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function csvCell(v: unknown): string {
  let s = String(v == null ? '' : v);
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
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

export interface StudioLayerRefs {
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
  const first = out[0];
  const last = out[n - 1];
  const need = gap * (n - 1);
  const span = last - first;
  if (span < need) {
    const over = need - span;
    for (let i = 0; i < n; i++) {
      const t = span > 0 ? (out[i] - first) / span : (n > 1 ? i / (n - 1) : 0.5);
      out[i] = out[i] + (t - 0.5) * over;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < n; i++) if (out[i] < out[i - 1] + gap) out[i] = out[i - 1] + gap;
    for (let i = n - 2; i >= 0; i--) if (out[i] > out[i + 1] - gap) out[i] = out[i + 1] - gap;
  }
  return out;
}

export function sweepRow(centers: number[], halfWidths: number[], gapX: number): number[] {
  const n = centers.length;
  if (n < 2) return centers.slice();
  const out = centers.slice();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < n; i++) {
      const need = halfWidths[i - 1] + halfWidths[i] + gapX;
      if (out[i] < out[i - 1] + need) out[i] = out[i - 1] + need;
    }
    for (let i = n - 2; i >= 0; i--) {
      const need = halfWidths[i] + halfWidths[i + 1] + gapX;
      if (out[i] > out[i + 1] - need) out[i] = out[i + 1] - need;
    }
  }
  return out;
}

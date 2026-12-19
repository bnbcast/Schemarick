/* Pure formatting, export, fingerprinting, and layout helpers for Studio. */
import { esc } from '../shared.ts';

/* Free numeric entry for component values: accepts plain numbers and engineering notation
   (4700, 4k7, 10k, 1M, 100u, 100µF, 2m2) typed into the inspector number boxes. */
export function parseEngValue(str, ctl) {
  let s = String(str == null ? '' : str).trim().replace(/\s+/g, '').replace(/[ΩΩ]/g, '').replace(/ohm/i, '').replace(/µ/g, 'u');
  if (!s) return null;
  const m = s.match(/^([+-]?[\d.]+)([a-zA-Z]*)([\d.]*)$/);
  if (!m) { const n = parseFloat(s); return isFinite(n) ? n : null; }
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

export function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function csvCell(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function codeHTML(code) {
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b(void|bool|boolean|char|byte|short|int|long|float|double|unsigned|signed|const|static|volatile|if|else|for|while|do|switch|case|break|continue|return|sizeof|true|false)\b|\b(HIGH|LOW|INPUT|INPUT_PULLUP|OUTPUT|LED_BUILTIN|A[0-5]|Serial)\b|([A-Za-z_]\w*)(?=\s*\()/g;
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? 'cm' : m[2] ? 'pp' : m[3] ? 'str' : m[4] ? 'num' : m[5] ? 'kw' : m[6] ? 'const' : 'fn';
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(code.slice(last));
  return out;
}

/* Quantized state fingerprint for art/DOM caches (perf audit R1): non-visual telemetry (a0v, va/vk, rpm,
   op-amp saturation) is EXCLUDED so analog sweeps don't rebuild board art; visual continuous values are
   bucketed coarsely (servo angle 1°, rotation 1°, others 0.05) — animated parts still update, float noise
   no longer busts the cache every tick. */
const _QSKIP = new Set(['a0v', 'va', 'vk', 'rpm', 'sat', 'sata', 'satb', 'simMs']);
export function quantizeStateKey(state) {
  if (!state) return '';
  let s = '', first = true;
  const push = (k, val) => { s += (first ? '' : ',') + k + '=' + val; first = false; };
  for (const k of Object.keys(state)) {
    if (_QSKIP.has(k)) continue;
    const v = state[k];
    if (typeof v === 'number') {
      const bucket = (k === 'angle' || k === 'rot') ? 1 : Math.abs(v) > 10 ? 1 : 0.05;
      push(k, Math.round(v / bucket) * bucket);
    }
    else if (typeof v === 'boolean' || v == null || typeof v === 'string') push(k, v);
    else if (Array.isArray(v)) push(k, '[' + v.length + ':' + v.map((x) => (x && typeof x === 'object' ? '?' : x)).join('~') + ']'); // OLED lines etc: join primitives, no JSON copy
    else { try { push(k, '{n:' + Object.keys(v).length + '}'); } catch (e) { push(k, '?'); } }
  }
  return s;
}

/* Zoom-proof canvas label size: pin/HUD text counter-scales with camera zoom (bucketed to 0.5px so the
   node cache only rebuilds on bucket changes) — readable at 100% without zooming to 200%. */
export function labelFontSize(camK) {
  const k = camK && camK > 0 ? camK : 1;
  return Math.max(6.5, Math.min(30, Math.round((12 / k) * 2) / 2)); /* floor lowered 8→6.5: at high zoom the old floor made labels grow RELATIVE to pin pitch (stacking got worse zooming in); compVisual additionally caps by actual pin pitch */
}

/* Cheap params fingerprint for art/DOM cache keys: sketchSource/files are huge strings (multifile
   projects) whose CONTENT is not visual — stringifying them every tick was a real cost. They are
   represented by length/count only; every other (small, flat) param is included verbatim. */
export function paramsKey(params) {
  if (!params) return '';
  let s = '';
  for (const k of Object.keys(params)) {
    if (k === 'sketchSource') { s += 'sketchSource#' + (params[k] ? params[k].length : 0) + ','; continue; }
    if (k === 'files') { const f = params[k]; s += 'files#' + (f ? Object.keys(f).length : 0) + ','; continue; }
    const v = params[k];
    s += k + '=' + (v && typeof v === 'object' ? JSON.stringify(v) : v) + ',';
  }
  return s;
}

/* Allocation-free numeric fingerprints for paint signatures (was: giant join() strings built every
   tick). DJB2-style mix over numbers + short strings; collisions only cost a repaint or, worst case,
   a missed repaint — lengths + several independent mixes make that vanishingly unlikely, and both
   sig users also key on counts. */
export function mixNum(h, n) { return (((h * 33) ^ (n | 0)) | 0); }
export function hashStr(s, h) { let x = h | 0; const str = String(s || ''); for (let i = 0; i < str.length; i++) x = mixNum(x, str.charCodeAt(i)); return x; }

export function studioLayers(svg) {
  if (!svg._stl) svg._stl = { comps: svg.querySelector('#comps-layer'), wires: svg.querySelector('#wires-layer'), wiresHit: svg.querySelector('#wires-hit-layer'), wireUi: svg.querySelector('#wire-ui-layer'), holes: svg.querySelector('#holes-layer') };
  return svg._stl;
}

/* 1-D label collision sweep: enforce a minimum gap between sorted label centres while staying as
   close as possible to ideal (pin-true) positions. Overflow is distributed proportionally around
   the group centre first (label stays nearest its own pin), then two forward/backward passes
   guarantee the gap. vals must be sorted ascending; returns adjusted copy. */
export function sweepAxis(vals, gap) {
  const n = vals.length;
  if (n < 2) return vals.slice();
  const out = vals.slice();
  const first = out[0], last = out[n - 1], need = gap * (n - 1), span = last - first;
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

/* Row variant: centres must clear each other's text boxes (half-widths hw), not just a fixed gap. */
export function sweepRow(centers, halfWidths, gapX) {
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

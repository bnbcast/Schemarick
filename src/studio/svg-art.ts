/* Breadboard SVG symbols, static canvas defs, and LRU hardware art caches for Studio. */
import '../core/logic.ts';
import { HARDWARE_DEFS, renderHardwareLayout, renderHardwareSvg } from '../hardware-art.ts';
import { paramsKey, quantizeStateKey } from './helpers.ts';
import type { ComponentDef } from '../types/schemarick.d.ts';

interface BreadboardSize {
  w: number;
  h: number;
  rows: number;
  railSegs: unknown[];
}

interface LogicBbLike {
  BB_COL_Y: Record<string, number>;
  bbAllHoles: (slug: string) => string[];
  bbHolePos: (id: string) => [number, number];
  bbSizeFor: (slug: string) => BreadboardSize;
}

interface StudioHardwareLive {
  running?: boolean;
  params?: Record<string, unknown>;
  state?: Record<string, unknown>;
}

const L = ((typeof window !== 'undefined' ? (window as unknown as { SchemarickLogic?: LogicBbLike }).SchemarickLogic : undefined) ??
  (globalThis as unknown as { SchemarickLogic?: LogicBbLike }).SchemarickLogic) as LogicBbLike;

export const isBreadboardSlug = (s: unknown): s is string => typeof s === 'string' && s.startsWith('breadboard-');
const bbHolePathD = (slug: string): string => L.bbAllHoles(slug).map((id) => {
  const p = L.bbHolePos(id);
  return `M${p[0] - 3} ${p[1]}a3 3 0 1 1 6 0a3 3 0 1 1 -6 0`;
}).join('');
const BB_LETTER_COL = (x: number): string => 'abcdefghij'.split('').map((ch) =>
  `<text x="${x}" y="${(L.BB_COL_Y[ch] ?? 0) + 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#55555A">${ch}</text>`
).join('');

const bbSymbolFor = (slug: string): string => {
  const s = L.bbSizeFor(slug);
  const id = slug === 'breadboard-830' ? 'bb102-static' : slug === 'breadboard-400' ? 'bb400-static' : 'bb170-static';
  const label = slug === 'breadboard-830' ? 'MB-102 · 830' : slug === 'breadboard-400' ? 'MB-102 · 400' : 'Mini · 170';
  const letters = BB_LETTER_COL(13) + BB_LETTER_COL(s.w - 13);
  const numSet = (y: number) => [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63]
    .filter((n) => n <= s.rows)
    .map((n) => `<text x="${L.bbHolePos('a' + n)[0]}" y="${y}" text-anchor="middle" font-size="8" fill="#55555A">${n}</text>`)
    .join('');
  const numbers = numSet(54) + numSet(220);
  const railLines = s.railSegs.length ? ([[11, '#C2241F'], [42, '#1D6FD1'], [225, '#C2241F'], [256, '#1D6FD1']] as Array<[number, string]>).map(([y, col]) => {
    const x2a = 26 + 24 * 13;
    const mid = s.railSegs.length > 1 ? `<line x1="353" y1="${y}" x2="${Math.min(s.w - 176, 26 + (s.rows - 1) * 13 + 6)}" y2="${y}" stroke="${col}" stroke-width="2"/>` : '';
    return `<line x1="32" y1="${y}" x2="${x2a}" y2="${y}" stroke="${col}" stroke-width="2"/>${mid}`;
  }).join('') : '';
  const signs = s.railSegs.length ? [18, s.w - 168].map((x) =>
    `<text x="${x}" y="23" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="${x}" y="36" font-size="11" font-weight="800" fill="#1D6FD1">−</text>` +
    `<text x="${x}" y="237" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="${x}" y="250" font-size="11" font-weight="800" fill="#1D6FD1">−</text>`).join('') : '';
  return `<symbol id="${id}" viewBox="0 0 ${s.w} ${s.h}"><rect x="2" y="2" width="${s.w - 4}" height="${s.h - 4}" rx="14" fill="#E9EBEF" stroke="#C7CAD1"/><rect x="30" y="120" width="${s.w - 48}" height="22" rx="6" fill="#DFE2E8"/>${railLines}${letters}${numbers}${signs}<text x="${s.w - 8}" y="14" text-anchor="end" font-size="8" fill="#9A9EA8">${label}</text><path d="${bbHolePathD(slug)}" fill="#26282E" pointer-events="none"/></symbol>`;
};

const BB_SYMBOLS = bbSymbolFor('breadboard-830') + bbSymbolFor('breadboard-400') + bbSymbolFor('breadboard-170');

export const SVG_DEFS = '<defs>' + BB_SYMBOLS + HARDWARE_DEFS +
  ([['Red', '#ff453a'], ['Green', '#30d158'], ['Blue', '#0a84ff'], ['Amber', '#ff9f0a'], ['Purple', '#bf5af2'], ['White', '#ffffff']] as Array<[string, string]>).map(([n, c]) =>
    `<radialGradient id="glow${n}"><stop offset="0%" stop-color="${c}" stop-opacity=".9"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('') +
  '<filter id="part-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.5" stdDeviation="3" flood-opacity=".28"/></filter>' +
  '<filter id="sel-glow" x="-25%" y="-25%" width="150%" height="150%"><feDropShadow dx="0" dy="0" stdDeviation="3.4" flood-color="#0A84FF" flood-opacity=".95"/><feDropShadow dx="0" dy="2" stdDeviation="3" flood-opacity=".28"/></filter>' +
  '<pattern id="studio-grid" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="var(--surface-1)"/><circle cx="1.5" cy="1.5" r="1.15" fill="var(--text-3)" opacity=".28"/></pattern>' +
  '<pattern id="studio-grid-major" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#studio-grid)"/><path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--text-3)" stroke-opacity=".08" stroke-width="1"/></pattern>' +
  '</defs><g id="cam-world"><rect x="-4000" y="-4000" width="9000" height="8000" fill="url(#studio-grid-major)"/><g id="wires-hit-layer"></g><g id="comps-layer"></g><g id="wires-layer"></g><g id="holes-layer"></g><g id="wire-ui-layer"></g><g id="sel-rect-layer" pointer-events="none"></g></g>';

const _studioArtCache = new Map<string, unknown>();
export const _compNodeCache = new Map<string, { key: string }>();

export function getStudioHardware(c: ComponentDef, w: number, h: number, fit: string, live: StudioHardwareLive): unknown {
  const key = `${c.slug}|${w}|${h}|${fit}|${live.running ? 1 : 0}|${paramsKey(live.params)}|${quantizeStateKey(live.state)}`;
  let hit = _studioArtCache.get(key);
  if (hit) {
    _studioArtCache.delete(key);
    _studioArtCache.set(key, hit);
    return hit;
  }
  hit = renderHardwareLayout(c, { x: 0, y: 0, w, h, fit, live });
  if (_studioArtCache.size > 260) {
    const oldest = _studioArtCache.keys().next().value;
    if (oldest !== undefined) _studioArtCache.delete(oldest);
  }
  _studioArtCache.set(key, hit);
  return hit;
}

const _thumbCache = new Map<string, string>();
export function getPartThumb(c: ComponentDef | null | undefined): string {
  if (!c) return '';
  const hit = _thumbCache.get(c.slug);
  if (hit) return hit;
  const svg: string = sanitizeSvgArtwork(renderHardwareSvg(c, { width: 64, height: 38, pad: 2 }) || '');
  if (_thumbCache.size > 160) {
    const oldest = _thumbCache.keys().next().value;
    if (oldest !== undefined) _thumbCache.delete(oldest);
  }
  _thumbCache.set(c.slug, svg);
  return svg;
}

/* ---------------------------------------------------------------------------
 * Allowlist SVG sanitizer for user-supplied artwork (custom parts, imported
 * logos, shared thumbnails). Strips scripts, foreignObject, event handlers,
 * external/JS URLs, and unsafe CSS while keeping the drawing primitives that
 * schematics and hardware art actually use.
 * ------------------------------------------------------------------------- */

const SVG_MAX_LENGTH = 512 * 1024;
const SVG_MAX_DEPTH = 64;
/** Hard ceiling on emitted DOM nodes so hostile/degenerate artwork cannot bloat the document. */
const SVG_MAX_NODES = 20000;

const SVG_ALLOWED_ELEMENTS = new Set([
  'svg', 'g', 'defs', 'symbol', 'use', 'image', 'a', 'title', 'desc', 'metadata',
  'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textPath', 'linearGradient', 'radialGradient', 'stop', 'pattern',
  'clipPath', 'mask', 'filter', 'marker',
  'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feDropShadow', 'feFlood',
  'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feMerge', 'feMergeNode',
  'feOffset', 'feTurbulence'
]);

const SVG_ALLOWED_ATTRS = new Set([
  'id', 'class', 'style', 'transform', 'viewBox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
  'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width',
  'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset',
  'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline',
  'letter-spacing', 'paint-order', 'clip-path', 'clip-rule', 'mask', 'filter', 'offset', 'stop-color',
  'stop-opacity', 'gradientUnits', 'gradientTransform', 'patternUnits', 'patternContentUnits',
  'preserveAspectRatio', 'xmlns', 'xmlns:xlink', 'role', 'aria-label', 'aria-hidden', 'focusable',
  'pointer-events', 'vector-effect', 'shape-rendering', 'visibility', 'display', 'overflow', 'href'
]);

const SVG_ELEMENT_CANON = new Map(Array.from(SVG_ALLOWED_ELEMENTS, (n) => [n.toLowerCase(), n] as const));
const SVG_ATTR_CANON = new Map(Array.from(SVG_ALLOWED_ATTRS, (a) => [a.toLowerCase(), a] as const));
const SVG_VOID_ELEMENTS = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'stop', 'feDropShadow', 'feGaussianBlur', 'feOffset', 'feMergeNode', 'feFlood', 'feTurbulence', 'use', 'image']);
const SVG_TEXT_CONTAINERS = new Set(['text', 'tspan', 'textPath', 'title', 'desc']);
const SVG_URL_ATTRS = new Set(['fill', 'stroke', 'filter', 'clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end']);
const SVG_HREF_ATTRS = new Set(['href', 'xlink:href']);

const SAFE_STYLE_PROPS = new Set([
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity',
  'fill-opacity', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor',
  'dominant-baseline', 'paint-order', 'color', 'display', 'visibility', 'vector-effect', 'shape-rendering'
]);

function escapeSvgText(text: string): string {
  return text.replace(/[&<>]/g, (ch) => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;'));
}

function isLocalSvgUrl(value: string): boolean {
  return /^\s*url\(\s*['"]?#[A-Za-z0-9_-]{1,128}['"]?\s*\)\s*$/.test(value);
}

function isSafeSvgHref(value: string): boolean {
  const v = value.trim();
  if (/^#[A-Za-z0-9_-]{1,128}$/.test(v)) return true;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(v)) return true;
  if (/^\/?[A-Za-z0-9/_-]*hardware-photos\/[a-z0-9-]+\.webp$/i.test(v)) return true;
  if (/^\/?[A-Za-z0-9/_-]*board-art\/boards\/[a-z0-9_-]+\.webp$/i.test(v)) return true;
  return /^https:\/\/[^\s"'<>]+$/i.test(v);
}

function sanitizeStyleAttr(style: string): string | null {
  const out: string[] = [];
  for (const decl of style.split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop) || !val) continue;
    if (/url\s*\(/i.test(val) && !isLocalSvgUrl(val)) continue;
    if (/(expression|javascript:|vbscript:|behavior|-moz-binding|@import)/i.test(val)) continue;
    out.push(`${prop}:${val}`);
  }
  return out.length ? out.join(';') : null;
}

function sanitizeSvgAttrName(rawName: string): string | null {
  const lower = rawName.toLowerCase();
  if (lower.startsWith('on')) return null;
  return SVG_ATTR_CANON.get(lower) ?? null;
}

function sanitizeSvgAttrValue(name: string, rawValue: string): string | null {
  const value = String(rawValue ?? '');
  if (value.length > 8192) return null;
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) return null;
  const lower = value.toLowerCase();
  if (lower.includes('javascript:') || lower.includes('vbscript:') || lower.includes('data:text/html')) return null;
  if (name === 'style') return sanitizeStyleAttr(value);
  if (SVG_HREF_ATTRS.has(name.toLowerCase())) return isSafeSvgHref(value) ? value : null;
  if (SVG_URL_ATTRS.has(name.toLowerCase()) && /url\s*\(/i.test(value) && !isLocalSvgUrl(value)) return null;
  return value;
}

function findTagEnd(src: string, start: number): number {
  let quote = '';
  for (let i = start + 1; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

/** Allowlist-sanitize untrusted SVG markup before it is injected into the DOM. */
export function sanitizeSvgArtwork(markup: string): string {
  const src = String(markup ?? '');
  if (!src) return '';
  if (src.length > SVG_MAX_LENGTH) throw new Error('SVG artwork exceeds the 512 KiB safety limit.');
  let out = '';
  const stack: string[] = [];
  const skipStack: string[] = [];
  let nodes = 0;
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const textEnd = lt < 0 ? src.length : lt;
    if (textEnd > i) {
      const text = src.slice(i, textEnd);
      const parent = stack[stack.length - 1];
      if (skipStack.length === 0 && parent && SVG_TEXT_CONTAINERS.has(parent)) out += escapeSvgText(text);
    }
    if (lt < 0) break;
    i = lt;
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i + 9);
      const text = src.slice(i + 9, end < 0 ? src.length : end);
      const parent = stack[stack.length - 1];
      if (skipStack.length === 0 && parent && SVG_TEXT_CONTAINERS.has(parent)) out += escapeSvgText(text);
      i = end < 0 ? src.length : end + 3;
      continue;
    }
    if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      i = end < 0 ? src.length : end + 2;
      continue;
    }
    if (/^<!doctype/i.test(src.slice(i, i + 9))) {
      const end = src.indexOf('>', i);
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    const gt = findTagEnd(src, i);
    if (gt < 0) break;
    const rawTag = src.slice(i, gt + 1);
    i = gt + 1;
    const nameMatch = /^<\s*\/?\s*([A-Za-z][A-Za-z0-9:_-]*)/.exec(rawTag);
    if (!nameMatch) continue;
    const closing = /^<\s*\//.test(rawTag);
    const rawLower = (nameMatch[1] ?? '').toLowerCase();
    const canonical = SVG_ELEMENT_CANON.get(rawLower);
    if (skipStack.length > 0) {
      const selfClosing = /\/>\s*$/.test(rawTag) || (canonical ? SVG_VOID_ELEMENTS.has(canonical) : false);
      if (closing) {
        if (rawLower === skipStack[skipStack.length - 1]) skipStack.pop();
      } else if (!selfClosing) {
        skipStack.push(rawLower);
      }
      continue;
    }
    if (!canonical) {
      if (!closing && !/\/>\s*$/.test(rawTag)) {
        if (rawLower === 'script' || rawLower === 'style') {
          const closeIdx = src.toLowerCase().indexOf(`</${rawLower}`, i);
          const end = closeIdx < 0 ? -1 : src.indexOf('>', closeIdx);
          i = end < 0 ? src.length : end + 1;
        } else {
          skipStack.push(rawLower);
        }
      }
      continue;
    }
    if (closing) {
      const idx = stack.lastIndexOf(canonical);
      if (idx >= 0) {
        while (stack.length > idx) out += `</${stack.pop()}>`;
      }
      continue;
    }
    if (stack.length >= SVG_MAX_DEPTH) continue;
    if (nodes >= SVG_MAX_NODES) break;
    nodes++;
    const selfClosing = /\/>\s*$/.test(rawTag) || SVG_VOID_ELEMENTS.has(canonical);
    let attrs = '';
    const attrRe = /([A-Za-z_:][A-Za-z0-9_:.-]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
    const body = rawTag.slice(nameMatch[0].length);
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(body)) !== null) {
      const attrRaw = am[1];
      if (attrRaw === undefined) continue;
      const attrName = sanitizeSvgAttrName(attrRaw);
      if (!attrName) continue;
      const rawValue = am[3] ?? am[4] ?? am[5] ?? '';
      if ((canonical === 'use' || canonical === 'textPath') && SVG_HREF_ATTRS.has(attrName.toLowerCase()) && !/^#[A-Za-z0-9_-]{1,128}$/.test(rawValue.trim())) continue;
      const safeValue = sanitizeSvgAttrValue(attrName, rawValue);
      if (safeValue === null) continue;
      attrs += ` ${attrName}="${safeValue.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}"`;
    }
    out += `<${canonical}${attrs}${selfClosing ? '/>' : '>'}`;
    if (!selfClosing) stack.push(canonical);
  }
  while (stack.length) out += `</${stack.pop()}>`;
  return out;
}

/* ---------------------------------------------------------------------------
 * Standalone SVG export (0421): allowlist-sanitize the artwork, rewrite every
 * id (and the url(#id)/href references pointing at it) to a unique XML-safe
 * token, keep entities escaped, and always emit an explicit viewBox plus
 * physical mm width/height so the file prints and renders deterministically.
 * ------------------------------------------------------------------------- */

/** CSS reference resolution (96 px per inch) used to turn canvas pixels into millimeters. */
export const SVG_MM_PER_PX = 25.4 / 96;

export interface SvgExportOptions {
  /** viewBox in user units; defaults to `0 0 widthMm heightMm`. */
  viewBox?: string;
  widthMm?: number;
  heightMm?: number;
  title?: string;
}

export interface SvgExportDocument {
  svg: string;
  viewBox: string;
  widthMm: number;
  heightMm: number;
  ids: string[];
}

/** Sanitize one SVG id to `[A-Za-z_][A-Za-z0-9_.-]*`. */
export function sanitizeSvgExportId(raw: string, fallback = 'id'): string {
  const cleaned = String(raw ?? '').replace(/[^A-Za-z0-9_.-]/g, '_').replace(/^[^A-Za-z_]+/, '');
  return cleaned || fallback;
}

function escapeSvgXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Escape bare ampersands while leaving existing character references intact. */
function escapeBareAmpersands(text: string): string {
  return text.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;');
}

function parseSvgViewBox(value: string): [number, number, number, number] {
  const parts = String(value ?? '').trim().split(/[\s,]+/).map(Number);
  const [x, y, w, h] = parts;
  if (parts.length !== 4 || [x, y, w, h].some((n) => n === undefined || !Number.isFinite(n)) || (w ?? 0) <= 0 || (h ?? 0) <= 0) {
    throw new Error(`Invalid SVG viewBox "${value}".`);
  }
  return [x as number, y as number, w as number, h as number];
}

function formatSvgMm(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * Serialize sanitized SVG artwork into a standalone document with unique ids,
 * escaped entities, an explicit viewBox and physical millimeter dimensions.
 */
export function buildSvgExportDocument(markup: string, options: SvgExportOptions = {}): SvgExportDocument {
  const sanitized = sanitizeSvgArtwork(markup);
  if (!sanitized) throw new Error('SVG export is empty after sanitization.');
  const root = /^\s*<svg\b([^>]*)>/i.exec(sanitized);
  const rootAttrs = root?.[1] ?? '';
  let body = root ? sanitized.slice(root[0].length) : sanitized;
  if (root) body = body.replace(/<\/svg>\s*$/i, '');

  const rootViewBox = /\bviewBox="([^"]+)"/.exec(rootAttrs)?.[1];
  const rootWidthMm = /\bwidth="([\d.]+)mm"/.exec(rootAttrs)?.[1];
  const rootHeightMm = /\bheight="([\d.]+)mm"/.exec(rootAttrs)?.[1];
  const viewBoxRaw = options.viewBox ?? rootViewBox ??
    (options.widthMm !== undefined && options.heightMm !== undefined ? `0 0 ${options.widthMm} ${options.heightMm}` : undefined);
  if (!viewBoxRaw) throw new Error('SVG export needs an explicit viewBox or widthMm/heightMm.');
  const [vbX, vbY, vbW, vbH] = parseSvgViewBox(viewBoxRaw);

  const widthMm = options.widthMm ?? (rootWidthMm !== undefined ? Number(rootWidthMm) : undefined);
  const heightMm = options.heightMm ?? (rootHeightMm !== undefined ? Number(rootHeightMm) : undefined);
  if (widthMm === undefined || heightMm === undefined) {
    throw new Error('SVG export must declare physical width and height in millimeters.');
  }
  if (!Number.isFinite(widthMm) || widthMm <= 0 || !Number.isFinite(heightMm) || heightMm <= 0) {
    throw new Error(`Invalid SVG physical size ${String(widthMm)}x${String(heightMm)} mm.`);
  }

  const seen = new Map<string, number>();
  const firstByRawId = new Map<string, string>();
  const usedIds = new Set<string>();
  body = body.replace(/\bid="([^"]*)"/g, (_match, raw: string) => {
    const occurrence = (seen.get(raw) ?? 0) + 1;
    seen.set(raw, occurrence);
    const base = sanitizeSvgExportId(raw);
    let safe = occurrence === 1 ? base : `${base}_${occurrence}`;
    let suffix = occurrence;
    while (usedIds.has(safe)) safe = `${base}_${++suffix}`;
    usedIds.add(safe);
    if (!firstByRawId.has(raw)) firstByRawId.set(raw, safe);
    return `id="${safe}"`;
  });
  body = body.replace(
    /(url\(\s*#)([^)\s]+)(\s*\))|((?:xlink:)?href="#)([^"]+)(")/g,
    (_match, urlOpen?: string, urlId?: string, urlClose?: string, hrefOpen?: string, hrefId?: string, hrefClose?: string) => {
      if (urlOpen !== undefined) return `${urlOpen}${firstByRawId.get(urlId ?? '') ?? urlId}${urlClose}`;
      return `${hrefOpen}${firstByRawId.get(hrefId ?? '') ?? hrefId}${hrefClose}`;
    }
  );
  body = escapeBareAmpersands(body);

  const viewBox = `${vbX} ${vbY} ${vbW} ${vbH}`;
  const title = options.title === undefined ? '' : `<title>${escapeSvgXml(options.title)}</title>`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${formatSvgMm(widthMm)}mm" height="${formatSvgMm(heightMm)}mm">` +
    `${title}${body}</svg>`;
  return { svg, viewBox, widthMm, heightMm, ids: [...usedIds] };
}

/* ---------------------------------------------------------------------------
 * Safe rich-text helpers: markdown is tokenized into typed segments (never
 * raw HTML), and JSON destined for an inline <script> is escaped so it cannot
 * terminate the element.
 * ------------------------------------------------------------------------- */

export interface SafeMarkdownSegment {
  kind: 'text' | 'bold' | 'italic' | 'code';
  text: string;
}

/**
 * Tokenize a small markdown subset (`**bold**`, `*italic*`, `` `code` ``) into
 * typed segments for React rendering. Raw HTML is deliberately kept as text:
 * the renderer never interprets it, so `<script>` can never become an element.
 */
export function parseSafeMarkdown(text: unknown, maxLength = 200_000): SafeMarkdownSegment[] {
  const src = String(text ?? '').slice(0, Math.max(0, maxLength));
  const out: SafeMarkdownSegment[] = [];
  const re = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(src)) !== null) {
    if (match.index > last) out.push({ kind: 'text', text: src.slice(last, match.index) });
    const token = match[0];
    if (token.startsWith('**')) out.push({ kind: 'bold', text: token.slice(2, -2) });
    else if (token.startsWith('`')) out.push({ kind: 'code', text: token.slice(1, -1) });
    else out.push({ kind: 'italic', text: token.slice(1, -1) });
    last = match.index + token.length;
  }
  if (last < src.length) out.push({ kind: 'text', text: src.slice(last) });
  return out;
}

/** Serialize a value as JSON with `<`, `>`, `&`, U+2028, and U+2029 escaped for inline scripts. */
export function escapeJsonForInlineScript(value: unknown): string {
  let json: string;
  try {
    json = JSON.stringify(value) ?? 'null';
  } catch {
    json = 'null';
  }
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

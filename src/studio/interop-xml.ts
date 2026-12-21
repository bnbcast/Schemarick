/* Hardened XML/SVG/Fritzing interop: a zero-dependency XML parser that never
 * resolves external entities or fetches DTDs, an SVG sanitizer, Fritzing `.fzp`
 * parsing and ZIP archive validation (zip-slip, symlinks, decompression bombs).
 * Strict TS, zero deps.
 */

import { sanitizeZipEntryName } from './zip.ts';

/* ------------------------------------------------------------------------- *
 * Hardened XML parser                                                       *
 * ------------------------------------------------------------------------- */

export interface XmlLimits {
  maxInputChars: number;
  maxDepth: number;
  maxElements: number;
  maxAttributesPerElement: number;
}

export const DEFAULT_XML_LIMITS: Readonly<XmlLimits> = Object.freeze({
  maxInputChars: 16 * 1024 * 1024,
  maxDepth: 128,
  maxElements: 500_000,
  maxAttributesPerElement: 256
});

export interface XmlElement {
  type: 'element';
  name: string;
  attributes: Record<string, string>;
  children: XmlChild[];
}

export interface XmlText { type: 'text'; text: string }
export type XmlChild = XmlElement | XmlText;

export interface XmlParseResult {
  root: XmlElement | null;
  errors: string[];
  warnings: string[];
  dtdRejected: boolean;
  entityRefs: string[];
  stats: { elements: number; maxDepth: number; inputChars: number };
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXmlEntities(raw: string, entityRefs: string[], warnings: string[]): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z][\w.-]*);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    const known = NAMED_ENTITIES[body];
    if (known !== undefined) return known;
    if (!entityRefs.includes(body)) entityRefs.push(body);
    warnings.push(`Unresolved entity &${body}; left literal (external entities are never resolved).`);
    return match;
  });
}

function skipDoctype(src: string, start: number): number {
  let i = start + 9;
  let bracket = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '[') bracket++;
    else if (ch === ']') bracket = Math.max(0, bracket - 1);
    else if (ch === '>' && bracket === 0) return i + 1;
    i++;
  }
  return src.length;
}

/**
 * Parse XML with a hardened, non-validating parser. `<!DOCTYPE>` declarations
 * (including internal entity subsets) are skipped and never resolved, so XXE
 * and billion-laughs payloads cannot read files or expand.
 */
export function parseXmlHardened(text: string, limits?: Partial<XmlLimits>): XmlParseResult {
  const lim: XmlLimits = { ...DEFAULT_XML_LIMITS };
  if (limits) {
    for (const key of Object.keys(lim) as Array<keyof XmlLimits>) {
      const v = limits[key];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) lim[key] = Math.floor(v);
    }
  }
  const src = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const errors: string[] = [];
  const warnings: string[] = [];
  const entityRefs: string[] = [];
  const stats = { elements: 0, maxDepth: 0, inputChars: src.length };
  if (src.length > lim.maxInputChars) {
    return { root: null, errors: [`XML input is ${src.length} characters, exceeding the ${lim.maxInputChars}-character limit.`], warnings, dtdRejected: false, entityRefs, stats };
  }
  let dtdRejected = false;
  let root: XmlElement | null = null;
  const stack: XmlElement[] = [];
  let i = 0;

  const appendText = (raw: string): void => {
    if (!raw) return;
    const decoded = decodeXmlEntities(raw, entityRefs, warnings);
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push({ type: 'text', text: decoded });
    else if (decoded.trim()) warnings.push('Text outside the document element ignored.');
  };

  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { appendText(src.slice(i)); break; }
    if (lt > i) appendText(src.slice(i, lt));
    i = lt;
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      if (end < 0) { errors.push('Unterminated XML comment.'); break; }
      i = end + 3;
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const end = src.indexOf(']]>', i + 9);
      if (end < 0) { errors.push('Unterminated CDATA section.'); break; }
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push({ type: 'text', text: src.slice(i + 9, end) });
      i = end + 3;
      continue;
    }
    if (/^<!doctype/i.test(src.slice(i, i + 9))) {
      dtdRejected = true;
      warnings.push('DOCTYPE declaration ignored; external entities and DTD fetching are disabled.');
      i = skipDoctype(src, i);
      continue;
    }
    if (src.startsWith('<?', i)) {
      const end = src.indexOf('?>', i + 2);
      if (end < 0) { warnings.push('Unterminated processing instruction.'); break; }
      i = end + 2;
      continue;
    }
    if (src.startsWith('</', i)) {
      const end = src.indexOf('>', i + 2);
      if (end < 0) { errors.push('Unterminated closing tag.'); break; }
      const name = src.slice(i + 2, end).trim();
      const open = stack.pop();
      if (!open) errors.push(`Closing tag </${name}> without a matching open tag.`);
      else if (open.name !== name) errors.push(`Mismatched closing tag </${name}>; expected </${open.name}>.`);
      i = end + 1;
      continue;
    }
    if (src[i + 1] === '!') {
      const end = src.indexOf('>', i + 2);
      warnings.push('Unknown markup declaration ignored.');
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    // Start tag.
    let j = i + 1;
    while (j < src.length && !/[\s/>]/.test(src[j] ?? '')) j++;
    const name = src.slice(i + 1, j);
    if (!name) { errors.push('Malformed start tag.'); i++; continue; }
    const attributes: Record<string, string> = {};
    let attrCount = 0;
    let selfClosing = false;
    let closed = false;
    while (j < src.length) {
      while (j < src.length && /\s/.test(src[j] ?? '')) j++;
      if (src[j] === '>') { j++; closed = true; break; }
      if (src[j] === '/' && src[j + 1] === '>') { selfClosing = true; j += 2; closed = true; break; }
      let k = j;
      while (k < src.length && !/[\s=/>]/.test(src[k] ?? '')) k++;
      const attrName = src.slice(j, k);
      if (!attrName) { j++; continue; }
      j = k;
      while (j < src.length && /\s/.test(src[j] ?? '')) j++;
      let value = '';
      if (src[j] === '=') {
        j++;
        while (j < src.length && /\s/.test(src[j] ?? '')) j++;
        const quote = src[j];
        if (quote === '"' || quote === "'") {
          const end = src.indexOf(quote, j + 1);
          if (end < 0) { errors.push(`Unterminated attribute value for "${attrName}".`); j = src.length; break; }
          value = src.slice(j + 1, end);
          j = end + 1;
        } else {
          let e = j;
          while (e < src.length && !/[\s>]/.test(src[e] ?? '')) e++;
          value = src.slice(j, e);
          warnings.push(`Unquoted attribute value for "${attrName}".`);
          j = e;
        }
      } else {
        warnings.push(`Attribute "${attrName}" has no value.`);
      }
      if (attrCount >= lim.maxAttributesPerElement) {
        errors.push(`Attribute limit (${lim.maxAttributesPerElement}) exceeded on <${name}>.`);
        break;
      }
      attrCount++;
      if (Object.prototype.hasOwnProperty.call(attributes, attrName)) warnings.push(`Duplicate attribute "${attrName}" on <${name}>.`);
      attributes[attrName] = decodeXmlEntities(value, entityRefs, warnings);
      if (attrName === 'xmlns' && /^https?:/.test(attributes[attrName])) {
        warnings.push(`Remote namespace URI "${attributes[attrName]}" is recorded but never fetched.`);
      }
    }
    if (!closed) { errors.push(`Unterminated start tag <${name}>.`); break; }
    stats.elements++;
    if (stats.elements > lim.maxElements) {
      errors.push(`Element limit (${lim.maxElements}) exceeded; parsing stopped.`);
      break;
    }
    if (stack.length + 1 > lim.maxDepth) {
      errors.push(`XML depth limit (${lim.maxDepth}) exceeded; parsing stopped.`);
      break;
    }
    stats.maxDepth = Math.max(stats.maxDepth, stack.length + 1);
    const el: XmlElement = { type: 'element', name, attributes, children: [] };
    const parent = stack[stack.length - 1];
    if (parent) parent.children.push(el);
    else if (!root) root = el;
    else warnings.push(`Second root element <${name}> ignored.`);
    if (!selfClosing) stack.push(el);
    i = j;
  }
  if (stack.length) errors.push(`Unclosed element(s): ${stack.map((el) => el.name).join(', ')}.`);
  return { root, errors, warnings, dtdRejected, entityRefs, stats };
}

/** Concatenated text content of an element (direct text children only). */
export function xmlTextContent(el: XmlElement): string {
  return el.children.filter((c): c is XmlText => c.type === 'text').map((c) => c.text).join('');
}

/** Direct child elements. */
export function xmlChildElements(el: XmlElement): XmlElement[] {
  return el.children.filter((c): c is XmlElement => c.type === 'element');
}

/** Trimmed text of the first descendant with the given name, or ''. */
export function xmlTextOf(el: XmlElement | null, name: string): string {
  return xmlTextContent(xmlFind(el, name) ?? ({ type: 'element', name: '__missing__', attributes: {}, children: [] } as XmlElement)).trim();
}

/** Depth-first search for the first element with a name. */
export function xmlFind(el: XmlElement | null, name: string): XmlElement | null {
  if (!el) return null;
  if (el.name === name) return el;
  for (const child of xmlChildElements(el)) {
    const found = xmlFind(child, name);
    if (found) return found;
  }
  return null;
}

/** Depth-first search collecting every element with a name. */
export function xmlFindAll(el: XmlElement | null, name: string): XmlElement[] {
  const out: XmlElement[] = [];
  const visit = (node: XmlElement): void => {
    if (node.name === name) out.push(node);
    for (const child of xmlChildElements(node)) visit(child);
  };
  if (el) visit(el);
  return out;
}

export function xmlAttr(el: XmlElement | null, name: string): string | undefined {
  return el ? el.attributes[name] : undefined;
}

export function escapeXmlText(value: string): string {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escapeXmlAttr(value: string): string {
  return escapeXmlText(value).replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Serialize a parsed XML tree back to text. */
export function serializeXml(el: XmlElement): string {
  const attrs = Object.entries(el.attributes)
    .map(([k, v]) => ` ${k}="${escapeXmlAttr(v)}"`)
    .join('');
  if (!el.children.length) return `<${el.name}${attrs}/>`;
  const inner = el.children
    .map((child) => (child.type === 'text' ? escapeXmlText(child.text) : serializeXml(child)))
    .join('');
  return `<${el.name}${attrs}>${inner}</${el.name}>`;
}

/* ------------------------------------------------------------------------- *
 * SVG sanitizer                                                             *
 * ------------------------------------------------------------------------- */

const SVG_ALLOWED_TAGS = new Set([
  'svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'title',
  'desc', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'use', 'symbol', 'marker',
  'pattern', 'textPath'
]);

const SVG_DANGEROUS_TAGS = new Set(['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video', 'animate', 'animateMotion', 'animateTransform', 'set', 'style', 'handler']);

export interface SvgSanitizeResult {
  svg: string;
  removed: string[];
  errors: string[];
  warnings: string[];
  ok: boolean;
}

function isSafeSvgUrl(value: string): boolean {
  const v = value.trim();
  if (v.startsWith('#')) return true;
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(v)) return true;
  return false;
}

/**
 * Sanitize untrusted SVG artwork: strips `<script>`, event handlers,
 * `foreignObject`, animation elements that can rewrite hrefs, external URLs
 * and CSS imports. DTDs/entities are rejected by the hardened parser.
 */
export function sanitizeSvg(svgText: string): SvgSanitizeResult {
  const removed: string[] = [];
  const parsed = parseXmlHardened(svgText);
  const errors = [...parsed.errors];
  const warnings = [...parsed.warnings];
  if (!parsed.root || parsed.root.name !== 'svg') {
    return { svg: '', removed, errors: [...errors, 'Input is not an SVG document.'], warnings, ok: false };
  }
  const clean = (el: XmlElement): XmlElement | null => {
    if (SVG_DANGEROUS_TAGS.has(el.name)) { removed.push(`<${el.name}>`); return null; }
    if (!SVG_ALLOWED_TAGS.has(el.name)) { removed.push(`<${el.name}>`); return null; }
    const attributes: Record<string, string> = {};
    for (const [name, rawValue] of Object.entries(el.attributes)) {
      const lower = name.toLowerCase();
      const value = rawValue.trim();
      if (lower.startsWith('on')) { removed.push(`@${name}`); continue; }
      if (lower === 'href' || lower === 'xlink:href' || lower === 'src' || lower === 'data') {
        if (!isSafeSvgUrl(value)) { removed.push(`${name}="${value.slice(0, 60)}"`); continue; }
      }
      if (/javascript:/i.test(value) || /expression\s*\(/i.test(value) || /@import/i.test(value)) { removed.push(`${name}="${value.slice(0, 60)}"`); continue; }
      if (/url\s*\(\s*['"]?\s*(?:https?:|\/\/|javascript:)/i.test(value)) { removed.push(`${name}="${value.slice(0, 60)}"`); continue; }
      attributes[name] = rawValue;
    }
    if (el.name === 'use' && !isSafeSvgUrl(attributes.href ?? attributes['xlink:href'] ?? '')) {
      removed.push('<use> without local reference');
      return null;
    }
    const children: XmlChild[] = [];
    for (const child of el.children) {
      if (child.type === 'text') { children.push(child); continue; }
      const cleaned = clean(child);
      if (cleaned) children.push(cleaned);
    }
    return { type: 'element', name: el.name, attributes, children };
  };
  const cleaned = clean(parsed.root);
  if (!cleaned) return { svg: '', removed, errors: [...errors, 'SVG root was rejected.'], warnings, ok: false };
  return { svg: serializeXml(cleaned), removed, errors, warnings, ok: errors.length === 0 };
}

/* ------------------------------------------------------------------------- *
 * Fritzing `.fzp`                                                           *
 * ------------------------------------------------------------------------- */

export interface FritzingConnector { id: string; name: string; type: string; description: string }
export interface FritzingView { layer: 'icon' | 'breadboard' | 'schematic' | 'pcb'; images: string[] }

export interface FritzingPart {
  moduleId: string;
  fritzingVersion: string | null;
  version: string | null;
  title: string;
  label: string;
  author: string;
  description: string;
  family: string;
  variant: string;
  properties: Record<string, string>;
  tags: string[];
  connectors: FritzingConnector[];
  views: FritzingView[];
  buses: string[];
  futureVersion: boolean;
}

export interface FritzingParseResult {
  part: FritzingPart | null;
  errors: string[];
  warnings: string[];
  sanitizedImages: string[];
}

const FRITZING_KNOWN_MINOR = 9;

/** Parse a Fritzing `.fzp` part definition with entity/DTD hardening. */
export function parseFritzingFzp(xml: string): FritzingParseResult {
  const parsed = parseXmlHardened(xml);
  const errors = [...parsed.errors];
  const warnings = [...parsed.warnings];
  const sanitizedImages: string[] = [];
  if (!parsed.root || parsed.root.name !== 'module') {
    return { part: null, errors: [...errors, 'Fritzing part must have a <module> root.'], warnings, sanitizedImages };
  }
  const root = parsed.root;
  const moduleId = root.attributes.moduleId ?? '';
  if (!moduleId) errors.push('Fritzing part is missing moduleId.');
  const fritzingVersion = root.attributes.fritzingVersion ?? null;
  const version = xmlTextOf(root, 'version') || null;
  let futureVersion = false;
  if (fritzingVersion) {
    const m = /^(\d+)\.(\d+)/.exec(fritzingVersion);
    if (m && (Number(m[1]) > 0 || Number(m[2]) > FRITZING_KNOWN_MINOR)) {
      futureVersion = true;
      warnings.push(`Fritzing part version ${fritzingVersion} is newer than the known 0.${FRITZING_KNOWN_MINOR} format; parsing best-effort.`);
    }
  }
  const properties: Record<string, string> = {};
  const propsEl = xmlFind(root, 'properties');
  if (propsEl) {
    for (const prop of xmlFindAll(propsEl, 'property')) {
      const name = prop.attributes.name;
      if (name) properties[name] = xmlTextContent(prop);
    }
  }
  const tags = xmlFind(root, 'tags') ? xmlFindAll(xmlFind(root, 'tags'), 'tag').map((t) => xmlTextContent(t).trim()).filter(Boolean) : [];
  const connectors: FritzingConnector[] = [];
  for (const connector of xmlFindAll(xmlFind(root, 'connectors'), 'connector')) {
    connectors.push({
      id: connector.attributes.id ?? '',
      name: connector.attributes.name ?? '',
      type: connector.attributes.type ?? 'unknown',
      description: xmlTextOf(connector, 'description')
    });
  }
  const views: FritzingView[] = [];
  const viewsEl = xmlFind(root, 'views');
  if (viewsEl) {
    for (const view of xmlChildElements(viewsEl)) {
      const layer = view.name.replace(/View$/, '') as FritzingView['layer'];
      if (!['icon', 'breadboard', 'schematic', 'pcb'].includes(layer)) continue;
      const images: string[] = [];
      for (const layersEl of xmlFindAll(view, 'layers')) {
        const image = layersEl.attributes.image;
        if (!image) continue;
        if (/\.svg$/i.test(image)) {
          images.push(image);
        } else {
          warnings.push(`Fritzing view image "${image}" is not SVG; ignored.`);
        }
      }
      views.push({ layer, images });
    }
  }
  // Sanitize any inline SVG artwork carried in the part document.
  for (const svgEl of xmlFindAll(root, 'svg')) {
    const result = sanitizeSvg(serializeXml(svgEl));
    if (result.removed.length) warnings.push(`Inline SVG sanitized: removed ${result.removed.join(', ')}.`);
    sanitizedImages.push(result.svg);
  }
  const part: FritzingPart = {
    moduleId,
    fritzingVersion,
    version,
    title: xmlTextOf(root, 'title'),
    label: xmlTextOf(root, 'label'),
    author: xmlTextOf(root, 'author'),
    description: xmlTextOf(root, 'description'),
    family: properties.family ?? '',
    variant: properties.variant ?? '',
    properties,
    tags,
    connectors,
    views,
    buses: xmlFindAll(xmlFind(root, 'buses'), 'bus').map((b) => b.attributes.id ?? '').filter(Boolean),
    futureVersion
  };
  return { part, errors, warnings, sanitizedImages };
}

/* ------------------------------------------------------------------------- *
 * ZIP inspection (zip-slip / symlinks / decompression bombs)                *
 * ------------------------------------------------------------------------- */

export interface ZipCentralEntry {
  name: string;
  safeName: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
  externalAttrs: number;
  localOffset: number;
  isDirectory: boolean;
  isSymlink: boolean;
  encrypted: boolean;
  ratio: number;
}

export interface ZipInspection {
  ok: boolean;
  entries: ZipCentralEntry[];
  errors: string[];
  warnings: string[];
  totalCompressed: number;
  totalUncompressed: number;
  ratio: number;
}

export interface ZipInspectOptions {
  maxEntries?: number;
  maxTotalUncompressed?: number;
  maxRatio?: number;
  maxEntryUncompressed?: number;
}

const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_LOCAL_SIG = 0x04034b50;

/**
 * Inspect a ZIP central directory without decompressing anything. Rejects
 * zip-slip names, absolute paths, symlink entries, encrypted entries and
 * decompression-ratio bombs - the exact threats in Fritzing `.fzz` bundles.
 */
export function inspectZip(bytes: Uint8Array, options?: ZipInspectOptions): ZipInspection {
  const maxEntries = options?.maxEntries ?? 4096;
  const maxTotalUncompressed = options?.maxTotalUncompressed ?? 256 * 1024 * 1024;
  const maxRatio = options?.maxRatio ?? 100;
  const maxEntryUncompressed = options?.maxEntryUncompressed ?? 64 * 1024 * 1024;
  const errors: string[] = [];
  const warnings: string[] = [];
  const entries: ZipCentralEntry[] = [];
  let totalCompressed = 0;
  let totalUncompressed = 0;
  const fail = (): ZipInspection => ({ ok: false, entries, errors, warnings, totalCompressed, totalUncompressed, ratio: 0 });
  if (!bytes || bytes.byteLength < 22) {
    errors.push('ZIP archive is truncated (shorter than the end-of-central-directory record).');
    return fail();
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const scanFrom = Math.max(0, bytes.byteLength - 22 - 0xffff);
  for (let i = bytes.byteLength - 22; i >= scanFrom; i--) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) { eocd = i; break; }
  }
  if (eocd < 0) {
    errors.push('ZIP end-of-central-directory record not found (not a ZIP or truncated).');
    return fail();
  }
  const entryCount = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (centralOffset + centralSize > bytes.byteLength) {
    errors.push('ZIP central directory points outside the archive.');
    return fail();
  }
  if (entryCount > maxEntries) {
    errors.push(`ZIP contains ${entryCount} entries, exceeding the ${maxEntries}-entry limit.`);
  }
  const decoder = new TextDecoder('utf-8');
  let p = centralOffset;
  for (let n = 0; n < entryCount; n++) {
    if (p + 46 > bytes.byteLength || view.getUint32(p, true) !== ZIP_CENTRAL_SIG) {
      errors.push(`ZIP central directory entry ${n} is malformed.`);
      break;
    }
    const versionMadeBy = view.getUint16(p + 4, true);
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const compressedSize = view.getUint32(p + 20, true);
    const uncompressedSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const externalAttrs = view.getUint32(p + 38, true);
    const localOffset = view.getUint32(p + 42, true);
    if (p + 46 + nameLen > bytes.byteLength) {
      errors.push(`ZIP entry ${n} name runs past the archive end.`);
      break;
    }
    const rawName = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)).replace(/\0/g, '');
    const host = versionMadeBy >>> 8;
    const unixMode = (externalAttrs >>> 16) & 0xffff;
    const fileType = unixMode & 0xf000;
    const isDirectory = rawName.endsWith('/') || (host === 3 && fileType === 0x4000);
    const isSymlink = host === 3 && fileType === 0xa000;
    const encrypted = (flags & 0x1) !== 0;
    const normalized = rawName.replace(/\\/g, '/');
    if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
      errors.push(`ZIP entry "${rawName}" uses an absolute path.`);
    }
    if (normalized.split('/').some((seg) => seg === '..')) {
      errors.push(`ZIP entry "${rawName}" escapes the archive root (zip-slip).`);
    }
    if (isSymlink) errors.push(`ZIP entry "${rawName}" is a symbolic link.`);
    if (encrypted) errors.push(`ZIP entry "${rawName}" is encrypted and cannot be validated.`);
    if (uncompressedSize > maxEntryUncompressed) {
      errors.push(`ZIP entry "${rawName}" expands to ${uncompressedSize} bytes, exceeding the per-entry limit.`);
    }
    const ratio = uncompressedSize / Math.max(1, compressedSize);
    if (uncompressedSize > 1024 * 1024 && ratio > maxRatio) {
      errors.push(`ZIP entry "${rawName}" has a suspicious compression ratio (${ratio.toFixed(0)}:1).`);
    }
    if (localOffset + 30 <= bytes.byteLength && view.getUint32(localOffset, true) !== ZIP_LOCAL_SIG) {
      warnings.push(`ZIP entry "${rawName}" local header signature is invalid.`);
    }
    entries.push({
      name: rawName,
      safeName: sanitizeZipEntryName(rawName),
      method,
      compressedSize,
      uncompressedSize,
      crc32: crc,
      externalAttrs,
      localOffset,
      isDirectory,
      isSymlink,
      encrypted,
      ratio
    });
    totalCompressed += compressedSize;
    totalUncompressed += uncompressedSize;
    p += 46 + nameLen + extraLen + commentLen;
  }
  if (totalUncompressed > maxTotalUncompressed) {
    errors.push(`ZIP expands to ${totalUncompressed} bytes in total, exceeding the ${maxTotalUncompressed}-byte limit.`);
  }
  const ratio = totalUncompressed / Math.max(1, totalCompressed);
  if (ratio > maxRatio && totalUncompressed > 1024 * 1024) {
    errors.push(`ZIP total compression ratio ${ratio.toFixed(0)}:1 exceeds the ${maxRatio}:1 limit.`);
  }
  return { ok: errors.length === 0, entries, errors, warnings, totalCompressed, totalUncompressed, ratio };
}

export interface FritzingBundleValidation {
  ok: boolean;
  kind: 'fzz' | 'fzp' | 'fz' | 'unknown';
  part: FritzingPart | null;
  zip: ZipInspection | null;
  errors: string[];
  warnings: string[];
  entries: string[];
}

/** Validate a Fritzing bundle (`.fzz` ZIP or `.fzp`/`.fz` XML) before import. */
export function validateFritzingBundle(name: string, bytes: Uint8Array): FritzingBundleValidation {
  const lower = String(name ?? '').toLowerCase();
  const isZip = bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (lower.endsWith('.fzz') || isZip) {
    const zip = inspectZip(bytes);
    const entries = zip.entries.map((e) => e.safeName);
    const hasFzp = entries.some((e) => /\.fzp$/i.test(e));
    if (!hasFzp) zip.errors.push('Fritzing bundle contains no .fzp part definition.');
    return { ok: zip.ok && hasFzp, kind: 'fzz', part: null, zip, errors: zip.errors, warnings: zip.warnings, entries };
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  const kind: FritzingBundleValidation['kind'] = lower.endsWith('.fzp') ? 'fzp' : lower.endsWith('.fz') ? 'fz' : 'unknown';
  if (kind === 'fz') {
    // A .fz sketch has a <fritzing> root; validate it as hardened XML only.
    const parsed = parseXmlHardened(text);
    return { ok: parsed.root !== null && parsed.errors.length === 0, kind, part: null, zip: null, errors: parsed.errors, warnings: parsed.warnings, entries: [] };
  }
  const parsed = parseFritzingFzp(text);
  return { ok: parsed.part !== null && parsed.errors.length === 0, kind, part: parsed.part, zip: null, errors: parsed.errors, warnings: parsed.warnings, entries: [] };
}

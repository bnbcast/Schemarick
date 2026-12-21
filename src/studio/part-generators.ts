/* Parametric part generators, SVG/JSON validators, unit conversion & sub-circuit snippets (strict TS, zero deps). */

interface CircuitValidationResult {
  valid: boolean;
  errors: string[];
}

/* ---------------------------------------------------------------------------
 * URL allowlisting for values rendered into href/src attributes.
 * ------------------------------------------------------------------------- */

export interface SafeUrlOptions {
  allowHttp?: boolean;
  allowMailto?: boolean;
  allowRelative?: boolean;
  allowedHosts?: readonly string[];
  maxLength?: number;
}

const URL_CONTROL_RE = /[\u0000-\u001f\u007f]/;

/**
 * Return a normalized URL only when it is https, an allowed http/mailto URL,
 * or a safe relative path. Blocks javascript:, data:, file:, blob:, vbscript:,
 * embedded credentials, control characters, and protocol-relative tricks.
 */
export function safeExternalUrl(raw: unknown, options: SafeUrlOptions = {}): string | null {
  const text = String(raw ?? '').trim();
  const maxLength = options.maxLength ?? 2048;
  if (!text || text.length > maxLength || URL_CONTROL_RE.test(text)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text);
  if (!scheme) {
    if (options.allowRelative === false) return null;
    if (/\\/.test(text)) return null;
    if (/%3a/i.test(text.slice(0, 16))) return null;
    if (text.startsWith('//')) {
      try {
        const parsed = new URL('https:' + text);
        return parsed.protocol === 'https:' ? parsed.toString() : null;
      } catch {
        return null;
      }
    }
    return text;
  }
  const protocol = (scheme[1] ?? '').toLowerCase();
  if (protocol === 'mailto') {
    if (!options.allowMailto) return null;
    const address = text.slice(scheme[0].length);
    return /^[^\s<>"'@]+@[^\s<>"'@]+\.[^\s<>"'@]+(?:\?[^\s<>"']*)?$/.test(address) ? text : null;
  }
  if (protocol !== 'https' && !(protocol === 'http' && options.allowHttp)) return null;
  try {
    const parsed = new URL(text);
    if (parsed.username || parsed.password) return null;
    if (options.allowedHosts && !options.allowedHosts.includes(parsed.hostname)) return null;
    const normalized = parsed.toString();
    return normalized.length <= maxLength ? normalized : null;
  } catch {
    return null;
  }
}

/** Allow only raster data URLs or safe https/http/relative image sources (never data:text/html or SVG). */
export function safeImageSrc(raw: unknown, options: SafeUrlOptions = {}): string | null {
  const text = String(raw ?? '').trim();
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(text)) {
    return text.length <= 8 * 1024 * 1024 ? text : null;
  }
  if (text.startsWith('#')) return null;
  return safeExternalUrl(text, { ...options, allowMailto: false });
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Validate an imported circuit JSON object against the Schemarick studio schema. */
export function validateCircuitJson(data: unknown): CircuitValidationResult {
  const errors: string[] = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Root value must be a JSON object'] };
  }
  const obj = data as Record<string, unknown>;
  if (!Array.isArray(obj.parts)) errors.push('Missing or invalid "parts" array');
  else {
    obj.parts.forEach((p, i) => {
      if (!p || typeof p !== 'object') errors.push(`parts[${i}] must be an object`);
      else {
        const rec = p as Record<string, unknown>;
        if (typeof rec.id !== 'string' || !rec.id) errors.push(`parts[${i}].id must be a non-empty string`);
        if (typeof rec.slug !== 'string' || !rec.slug) errors.push(`parts[${i}].slug must be a non-empty string`);
        if (typeof rec.x !== 'number' || typeof rec.y !== 'number') errors.push(`parts[${i}] requires numeric x and y`);
      }
    });
  }
  if (obj.wires !== undefined && !Array.isArray(obj.wires)) errors.push('"wires" must be an array when present');
  return { valid: errors.length === 0, errors };
}

/** Generate an embeddable read-only iframe HTML snippet for a Schemarick circuit URL. */
export function buildEmbedIframeHtml(url: string, opts?: { width?: number | string; height?: number; title?: string; sandbox?: string }): string {
  const safeUrl = safeExternalUrl(url, { allowHttp: false, allowMailto: false, allowRelative: true });
  if (!safeUrl) throw new Error('Embed URL must be a safe https or relative URL.');
  const rawWidth = opts?.width ?? '100%';
  const w = typeof rawWidth === 'number'
    ? String(Math.max(1, Math.min(4096, Math.floor(rawWidth))))
    : (/^\d{1,4}(%|px)?$/.test(rawWidth) ? rawWidth : '100%');
  const h = Math.max(120, Math.min(2160, Math.floor(opts?.height ?? 420)));
  const title = escapeHtmlAttr(opts?.title ?? 'Schemarick Circuit');
  const sandbox = escapeHtmlAttr(opts?.sandbox ?? 'allow-scripts');
  return `<iframe src="${escapeHtmlAttr(safeUrl)}" width="${w}" height="${h}" title="${title}" loading="lazy" sandbox="${sandbox}" referrerpolicy="no-referrer" style="border:1px solid #334155;border-radius:8px;background:#0f172a"></iframe>`;
}

interface SvgValidationReport {
  valid: boolean;
  hasViewBox: boolean;
  units: string | null;
  layers: string[];
  warnings: string[];
}

/** Inspect custom part SVG markup for viewBox, physical units, and standard layer IDs. */
export function validateCustomSvg(svgMarkup: string): SvgValidationReport {
  const warnings: string[] = [];
  const hasSvgTag = /<svg\b/i.test(svgMarkup);
  if (!hasSvgTag) warnings.push('Missing <svg> root element');
  const hasViewBox = /\bviewBox\s*=\s*["'][^"']+["']/i.test(svgMarkup);
  if (!hasViewBox) warnings.push('Missing viewBox attribute');
  const unitMatch = /\bwidth\s*=\s*["'][\d.]+(mm|cm|in|px|pt|mil)["']/i.exec(svgMarkup);
  const unitRaw = unitMatch?.[1];
  const units = unitRaw ? unitRaw.toLowerCase() : null;
  if (!units) warnings.push('No explicit physical unit detected on width attribute');
  const layers: string[] = [];
  for (const id of ['breadboard', 'schematic', 'pcb', 'copper0', 'copper1', 'silkscreen']) {
    if (new RegExp(`id\\s*=\\s*["']${id}["']`, 'i').test(svgMarkup)) layers.push(id);
  }
  return { valid: hasSvgTag && hasViewBox, hasViewBox, units, layers, warnings };
}

type LengthUnit = 'px' | 'mm' | 'mil' | 'in';

/** Convert lengths accurately between `px` (96 DPI), `mm`, `mil`, and `in`. */
export function convertLength(value: number, from: LengthUnit, to: LengthUnit, pxPerIn = 96): number {
  const toMm: Record<LengthUnit, number> = {
    mm: 1,
    in: 25.4,
    mil: 0.0254,
    px: 25.4 / Math.max(1, pxPerIn)
  };
  const mm = value * toMm[from];
  return Math.round((mm / toMm[to]) * 10000) / 10000;
}

interface GeneratedPartSpec {
  name: string;
  package: string;
  pitchMm: number;
  widthMm: number;
  heightMm: number;
  pins: Array<{ index: number; label: string; xMm: number; yMm: number }>;
}

/** Generate a generic dual-row IC footprint & pin table (DIP/SOIC/TSSOP). */
export function generateGenericIc(pinCount: number, packageName = 'DIP', labels?: string[], pitchMm = 2.54): GeneratedPartSpec {
  const n = Math.max(2, Math.ceil(pinCount / 2) * 2);
  const half = n / 2;
  const widthMm = packageName.toUpperCase().startsWith('DIP') ? 7.62 : 4.9;
  const heightMm = Math.round(((half - 1) * pitchMm + 2.54) * 100) / 100;
  const pins: GeneratedPartSpec['pins'] = [];
  for (let i = 0; i < half; i++) {
    pins.push({ index: i + 1, label: labels?.[i] ?? `P${i + 1}`, xMm: 0, yMm: Math.round(i * pitchMm * 100) / 100 });
  }
  for (let i = 0; i < half; i++) {
    const idx = half + i;
    const revRow = half - 1 - i;
    pins.push({ index: idx + 1, label: labels?.[idx] ?? `P${idx + 1}`, xMm: widthMm, yMm: Math.round(revRow * pitchMm * 100) / 100 });
  }
  return { name: `${packageName}-${n}`, package: `${packageName}-${n}`, pitchMm, widthMm, heightMm, pins };
}

/** Generate a generic `1xN` or `2xN` pin header footprint (optionally right-angle). */
export function generatePinHeader(cols: number, rows: 1 | 2 = 1, opts?: { pitchMm?: number; rightAngle?: boolean }): GeneratedPartSpec {
  const c = Math.max(1, Math.floor(cols));
  const pitchMm = opts?.pitchMm ?? 2.54;
  const pins: GeneratedPartSpec['pins'] = [];
  let idx = 1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < c; x++) {
      pins.push({ index: idx, label: `${idx}`, xMm: Math.round(x * pitchMm * 100) / 100, yMm: Math.round(y * pitchMm * 100) / 100 });
      idx++;
    }
  }
  const tag = opts?.rightAngle ? '-RA' : '';
  return {
    name: `Header-${rows}x${c}${tag}`,
    package: `HDR-${rows}x${c}${tag}`,
    pitchMm,
    widthMm: Math.round(c * pitchMm * 100) / 100,
    heightMm: Math.round((rows * pitchMm + (opts?.rightAngle ? 4.0 : 0)) * 100) / 100,
    pins
  };
}

/** Generate a generic JST / Molex / Dupont connector spec. */
export function generateConnectorSpec(family: 'JST-PH' | 'JST-XH' | 'Molex-KK' | 'Dupont', pinCount: number): GeneratedPartSpec {
  const pitchMap: Record<typeof family, number> = {
    'JST-PH': 2.0,
    'JST-XH': 2.5,
    'Molex-KK': 2.54,
    Dupont: 2.54
  };
  const pitchMm = pitchMap[family];
  const n = Math.max(1, Math.floor(pinCount));
  const pins = Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    label: `${i + 1}`,
    xMm: Math.round(i * pitchMm * 100) / 100,
    yMm: 0
  }));
  return {
    name: `${family}-${n}P`,
    package: `${family}-${n}P`,
    pitchMm,
    widthMm: Math.round(((n - 1) * pitchMm + 4.0) * 100) / 100,
    heightMm: family === 'JST-PH' ? 4.5 : 5.75,
    pins
  };
}

/** Generate a generic screw terminal block footprint (default 5.08 mm pitch). */
export function generateScrewTerminal(poles: number, pitchMm = 5.08): GeneratedPartSpec {
  const n = Math.max(1, Math.floor(poles));
  const pins = Array.from({ length: n }, (_, i) => ({
    index: i + 1,
    label: `T${i + 1}`,
    xMm: Math.round(i * pitchMm * 100) / 100,
    yMm: 0
  }));
  return {
    name: `Terminal-${n}P`,
    package: `TB-${n}P-${pitchMm}mm`,
    pitchMm,
    widthMm: Math.round(n * pitchMm * 100) / 100,
    heightMm: 7.6,
    pins
  };
}

/** Compute an IPC-7351 courtyard bounding box around a footprint body with a uniform margin (mm). */
export function computeCourtyardRect(
  bodyX: number,
  bodyY: number,
  bodyW: number,
  bodyH: number,
  marginMm = 0.25
): { x: number; y: number; w: number; h: number } {
  return {
    x: Math.round((bodyX - marginMm) * 1000) / 1000,
    y: Math.round((bodyY - marginMm) * 1000) / 1000,
    w: Math.round((bodyW + marginMm * 2) * 1000) / 1000,
    h: Math.round((bodyH + marginMm * 2) * 1000) / 1000
  };
}

interface SubcircuitSnippet {
  id: string;
  name: string;
  description: string;
  parts: Array<{ ref: string; slug: string; value?: string }>;
  nets: string[];
}

/** Reusable sub-circuit building block snippets for quick placement. */
export const SUBCIRCUIT_SNIPPETS: SubcircuitSnippet[] = [
  {
    id: 'voltage-divider',
    name: 'Voltage Divider (2:1)',
    description: 'Two equal resistors scaling Vin to Vin/2 for ADC sensing.',
    parts: [
      { ref: 'R1', slug: 'resistor-10k', value: '10k' },
      { ref: 'R2', slug: 'resistor-10k', value: '10k' }
    ],
    nets: ['VIN', 'VOUT', 'GND']
  },
  {
    id: 'i2c-pullups',
    name: 'I2C Pull-Up Pair',
    description: 'Dual 4.7 kΩ pull-up resistors on SDA and SCL lines to VCC.',
    parts: [
      { ref: 'R1', slug: 'resistor-4k7', value: '4.7k' },
      { ref: 'R2', slug: 'resistor-4k7', value: '4.7k' }
    ],
    nets: ['VCC', 'SDA', 'SCL']
  },
  {
    id: 'h-bridge',
    name: 'MOSFET H-Bridge',
    description: 'Four-switch bidirectional DC motor driver stage with flyback protection.',
    parts: [
      { ref: 'Q1', slug: 'mosfet-n', value: 'IRLZ44N' },
      { ref: 'Q2', slug: 'mosfet-n', value: 'IRLZ44N' },
      { ref: 'Q3', slug: 'mosfet-p', value: 'IRF4905' },
      { ref: 'Q4', slug: 'mosfet-p', value: 'IRF4905' }
    ],
    nets: ['VMOT', 'GND', 'MOT_A', 'MOT_B', 'IN1', 'IN2']
  }
];

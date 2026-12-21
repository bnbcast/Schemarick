/* High-DPI PNG export with bounded memory dimensions and an accurate scale bar (0422).
 * Pure TS: zlib "stored" deflate blocks + Adler-32, PNG chunks with CRC-32 from zip.ts.
 * No canvas or DOM required, so it runs headless in Node tests.
 */

import { crc32 } from './zip.ts';

export interface PngRenderOptions {
  /** Physical board width in mm. */
  widthMm: number;
  /** Physical board height in mm. */
  heightMm: number;
  /** Requested dots per inch. */
  dpi: number;
  /** Hard pixel budget (default 40 megapixels ≈ 160 MB RGBA). */
  maxPixels?: number;
  /** Hard byte budget for the RGBA buffer (default 256 MiB). */
  maxBytes?: number;
  /** Scale-bar length in mm (default 10). */
  scaleBarMm?: number;
  /** Draw the board outline border (default true). */
  drawOutline?: boolean;
}

export interface PngPlan {
  ok: boolean;
  widthPx: number;
  heightPx: number;
  requestedDpi: number;
  effectiveDpi: number;
  clamped: boolean;
  pixels: number;
  estimatedBytes: number;
  scaleBarPx: number;
  mmPerPixel: number;
  errors: string[];
}

const DEFAULT_MAX_PIXELS = 40_000_000;
const DEFAULT_MAX_BYTES = 256 * 1024 * 1024;

/** Plan a high-DPI raster export, clamping DPI to the pixel/byte budget (never allocating blindly). */
export function planPngExport(opts: PngRenderOptions): PngPlan {
  const errors: string[] = [];
  const maxPixels = Math.max(1, Math.floor(opts.maxPixels ?? DEFAULT_MAX_PIXELS));
  const maxBytes = Math.max(4, Math.floor(opts.maxBytes ?? DEFAULT_MAX_BYTES));
  const scaleBarMm = opts.scaleBarMm ?? 10;
  if (!Number.isFinite(opts.widthMm) || opts.widthMm <= 0) errors.push('PNG width must be positive millimetres.');
  if (!Number.isFinite(opts.heightMm) || opts.heightMm <= 0) errors.push('PNG height must be positive millimetres.');
  if (!Number.isFinite(opts.dpi) || opts.dpi <= 0) errors.push('PNG DPI must be positive.');
  if (!Number.isFinite(scaleBarMm) || scaleBarMm <= 0) errors.push('Scale bar length must be positive millimetres.');
  if (errors.length) {
    return { ok: false, widthPx: 0, heightPx: 0, requestedDpi: opts.dpi, effectiveDpi: 0, clamped: false, pixels: 0, estimatedBytes: 0, scaleBarPx: 0, mmPerPixel: 0, errors };
  }
  const requestedDpi = opts.dpi;
  const areaMm2 = opts.widthMm * opts.heightMm;
  const pxBudgetDpi = Math.sqrt(maxPixels / areaMm2) * 25.4;
  const byteBudgetDpi = Math.sqrt(Math.max(0, maxBytes - opts.heightMm) / 4 / areaMm2) * 25.4;
  let effectiveDpi = Math.min(requestedDpi, pxBudgetDpi, byteBudgetDpi);
  effectiveDpi = Math.floor(effectiveDpi * 100) / 100;
  const clamped = effectiveDpi < requestedDpi - 1e-9;
  if (effectiveDpi < 1) {
    return {
      ok: false, widthPx: 0, heightPx: 0, requestedDpi, effectiveDpi: 0, clamped, pixels: 0, estimatedBytes: 0, scaleBarPx: 0, mmPerPixel: 0,
      errors: [`Requested ${opts.widthMm}×${opts.heightMm} mm board cannot fit the pixel/byte budget even at 1 DPI.`]
    };
  }
  const widthPx = Math.max(1, Math.round((opts.widthMm / 25.4) * effectiveDpi));
  const heightPx = Math.max(1, Math.round((opts.heightMm / 25.4) * effectiveDpi));
  const pixels = widthPx * heightPx;
  const estimatedBytes = pixels * 4 + heightPx;
  if (pixels > maxPixels) errors.push(`Planned ${pixels} pixels exceeds the ${maxPixels} pixel budget.`);
  if (estimatedBytes > maxBytes) errors.push(`Planned ${estimatedBytes} bytes exceeds the ${maxBytes} byte budget.`);
  return {
    ok: errors.length === 0,
    widthPx,
    heightPx,
    requestedDpi,
    effectiveDpi,
    clamped,
    pixels,
    estimatedBytes,
    scaleBarPx: Math.round((scaleBarMm / 25.4) * effectiveDpi),
    mmPerPixel: 25.4 / effectiveDpi,
    errors
  };
}

/* ------------------------------ PNG encoding ------------------------------ */

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  const mod = 65521;
  for (let i = 0; i < data.length; i++) {
    a = (a + (data[i] ?? 0)) % mod;
    b = (b + a) % mod;
  }
  return ((b << 16) | a) >>> 0;
}

function u32(value: number): Uint8Array {
  return new Uint8Array([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const body = new Uint8Array(typeBytes.length + data.length);
  body.set(typeBytes, 0);
  body.set(data, typeBytes.length);
  const crc = crc32(body);
  const out = new Uint8Array(4 + body.length + 4);
  out.set(u32(data.length), 0);
  out.set(body, 4);
  out.set(u32(crc), 4 + body.length);
  return out;
}

/** Wrap raw bytes in a zlib stream made of stored (uncompressed) deflate blocks. */
export function zlibStored(raw: Uint8Array): Uint8Array {
  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  let pos = 0;
  do {
    const len = Math.min(0xffff, raw.length - pos);
    const final = pos + len >= raw.length;
    const header = new Uint8Array(5);
    header[0] = final ? 1 : 0;
    header[1] = len & 0xff;
    header[2] = (len >>> 8) & 0xff;
    header[3] = ~len & 0xff;
    header[4] = (~len >>> 8) & 0xff;
    blocks.push(header, raw.subarray(pos, pos + len));
    pos += len;
  } while (pos < raw.length);
  blocks.push(u32(adler32(raw)));
  const total = blocks.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const b of blocks) { out.set(b, p); p += b.length; }
  return out;
}

/** Encode 8-bit RGBA pixels as a PNG (filter 0 on every scanline). */
export function encodePng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('PNG dimensions must be positive integers.');
  if (rgba.length !== width * height * 4) throw new Error(`RGBA buffer length ${rgba.length} != ${width * height * 4}.`);
  const ihdr = new Uint8Array(13);
  ihdr.set(u32(width), 0);
  ihdr.set(u32(height), 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = new Uint8Array(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', new Uint8Array(0))
  ];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}

/* ------------------------------ Tiny raster drawing ------------------------------ */

const FONT_5X7: Record<string, readonly string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  'm': ['00000', '00000', '11010', '10101', '10101', '10101', '10101'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};

interface Canvas {
  width: number;
  height: number;
  rgba: Uint8Array;
}

function setPixel(c: Canvas, x: number, y: number, r: number, g: number, b: number, a = 255): void {
  if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
  const i = (y * c.width + x) * 4;
  c.rgba[i] = r;
  c.rgba[i + 1] = g;
  c.rgba[i + 2] = b;
  c.rgba[i + 3] = a;
}

function fillRect(c: Canvas, x: number, y: number, w: number, h: number, r: number, g: number, b: number): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) setPixel(c, xx, yy, r, g, b);
}

function drawText(c: Canvas, x: number, y: number, text: string, scale: number, r: number, g: number, b: number): void {
  let cursor = x;
  for (const ch of text) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
    if (!glyph) continue;
    for (let gy = 0; gy < 7; gy++) {
      const row = glyph[gy];
      if (!row) continue;
      for (let gx = 0; gx < 5; gx++) {
        if (row[gx] !== '1') continue;
        fillRect(c, cursor + gx * scale, y + gy * scale, scale, scale, r, g, b);
      }
    }
    cursor += 6 * scale;
  }
}

/** Render a board outline plus a labelled, exact-length scale bar into a PNG. */
export function renderBoardPng(opts: PngRenderOptions): { png: Uint8Array; plan: PngPlan } {
  const plan = planPngExport(opts);
  if (!plan.ok) throw new Error(`Cannot render PNG: ${plan.errors.join(' ')}`);
  const { widthPx, heightPx } = plan;
  const canvas: Canvas = { width: widthPx, height: heightPx, rgba: new Uint8Array(widthPx * heightPx * 4) };
  fillRect(canvas, 0, 0, widthPx, heightPx, 255, 255, 255);
  const ink = [15, 23, 42] as const;
  if (opts.drawOutline !== false) {
    const t = Math.max(1, Math.round(plan.effectiveDpi / 96));
    fillRect(canvas, 0, 0, widthPx, t, ink[0], ink[1], ink[2]);
    fillRect(canvas, 0, heightPx - t, widthPx, t, ink[0], ink[1], ink[2]);
    fillRect(canvas, 0, 0, t, heightPx, ink[0], ink[1], ink[2]);
    fillRect(canvas, widthPx - t, 0, t, heightPx, ink[0], ink[1], ink[2]);
  }
  // Exact scale bar: length in pixels derived from the effective DPI.
  const barPx = plan.scaleBarPx;
  const barY = Math.max(8, heightPx - Math.round(plan.effectiveDpi / 8));
  const barX = Math.max(8, Math.round(plan.effectiveDpi / 8));
  const barThickness = Math.max(2, Math.round(plan.effectiveDpi / 48));
  const capH = Math.max(6, Math.round(plan.effectiveDpi / 16));
  fillRect(canvas, barX, barY, barPx, barThickness, ink[0], ink[1], ink[2]);
  fillRect(canvas, barX, barY - Math.floor(capH / 2), barThickness, capH, ink[0], ink[1], ink[2]);
  fillRect(canvas, barX + barPx - barThickness, barY - Math.floor(capH / 2), barThickness, capH, ink[0], ink[1], ink[2]);
  const label = `${opts.scaleBarMm ?? 10}mm`;
  const textScale = Math.max(1, Math.round(plan.effectiveDpi / 300));
  drawText(canvas, barX, barY - capH - 7 * textScale - 2, label, textScale, ink[0], ink[1], ink[2]);
  return { png: encodePng(widthPx, heightPx, canvas.rgba), plan };
}

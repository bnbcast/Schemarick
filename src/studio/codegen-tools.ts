/* Microcontroller & creative-coding code generator utilities (strict TypeScript, zero deps). */

/** Score an Arduino sketch on readability, non-blocking timing, and named constants (`0..100`). */
export function scoreSketchStyle(source: string): { score: number; notes: string[] } {
  let score = 100;
  const notes: string[] = [];
  if (/\bdelay\s*\(/.test(source)) { score -= 15; notes.push('Consider non-blocking millis() instead of delay().'); }
  if (!/\bconst\s+int\b|\bconstexpr\b|#\s*define\b/.test(source)) { score -= 15; notes.push('Name magic pin numbers with `const int` or `#define`.'); }
  if (!/\/\//.test(source) && !/\/\*/.test(source)) { score -= 10; notes.push('Add brief comments explaining circuit behavior.'); }
  const longLines = source.split(/\r?\n/).filter((l) => l.length > 100).length;
  if (longLines > 0) { score -= Math.min(15, longLines * 5); notes.push(`${longLines} line(s) exceed 100 characters.`); }
  return { score: Math.max(0, score), notes };
}

export const EASING_FUNCTIONS: Record<'linear' | 'easeInOutQuad' | 'easeOutCubic' | 'easeOutBounce', (t: number) => number> = {
  linear: (t) => t,
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeOutBounce: (x) => {
    const n1 = 7.5625, d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }
};

/** Convert a 1-bit pixel matrix (rows of `0`/`1`) into an Arduino `PROGMEM` byte array header. */
export function bitmapToProgmemC(name: string, rows: Array<Array<0 | 1 | boolean>>): string {
  const safe = name.replace(/[^A-Za-z0-9_]/g, '_') || 'icon';
  const h = rows.length;
  const w = h ? rows[0].length : 0;
  const bytes: string[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x += 8) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        if (x + bit < w && rows[y][x + bit]) b |= 1 << (7 - bit);
      }
      bytes.push(`0x${b.toString(16).padStart(2, '0')}`);
    }
  }
  return `// ${w}x${h} 1-bit bitmap\nconst uint8_t ${safe}[] PROGMEM = {\n  ${bytes.join(', ')}\n};\n`;
}

/** Pack an 8-bit RGB triple into 16-bit big-endian TFT `RGB565` value. */
export function rgbToRgb565(r: number, g: number, b: number): number {
  return ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | ((b & 0xf8) >> 3);
}

/** Convert RGBA `ImageData` buffer into a C `uint16_t` `RGB565` array header for TFT displays. */
export function imageDataToRgb565Header(name: string, data: Uint8ClampedArray, width: number, height: number): string {
  const safe = name.replace(/[^A-Za-z0-9_]/g, '_') || 'sprite';
  const vals: string[] = [];
  for (let i = 0; i + 3 < data.length; i += 4) {
    vals.push(`0x${rgbToRgb565(data[i], data[i + 1], data[i + 2]).toString(16).padStart(4, '0')}`);
  }
  return `// ${width}x${height} RGB565\nconst uint16_t ${safe}[] PROGMEM = {\n  ${vals.join(', ')}\n};\n`;
}

/** Standard Modbus CRC-16 checksum (`0xA001` reflected polynomial). */
export function crc16Modbus(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let b = 0; b < 8; b++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xa001) : (crc >>> 1);
    }
  }
  return crc & 0xffff;
}

/** Generate a tiny Arduino C snippet implementing Modbus CRC-16. */
export function generateCrc16CSnippet(): string {
  return [
    'uint16_t crc16_modbus(const uint8_t* data, size_t len) {',
    '  uint16_t crc = 0xFFFF;',
    '  for (size_t i = 0; i < len; i++) {',
    '    crc ^= data[i];',
    '    for (uint8_t b = 0; b < 8; b++) crc = (crc & 1) ? ((crc >> 1) ^ 0xA001) : (crc >> 1);',
    '  }',
    '  return crc;',
    '}',
    ''
  ].join('\n');
}

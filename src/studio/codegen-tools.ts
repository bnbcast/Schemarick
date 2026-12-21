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

function sanitizeCIdent(name: string, fallback: string): string {
  const cleaned = String(name || '').replace(/[^A-Za-z0-9_]/g, '_') || fallback;
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
}

/** Convert a 1-bit pixel matrix (rows of `0`/`1`) into an Arduino `PROGMEM` byte array header. */
export function bitmapToProgmemC(name: string, rows: Array<Array<0 | 1 | boolean>>): string {
  const safe = sanitizeCIdent(name, 'icon');
  const h = rows.length;
  const w = h ? rows[0]?.length ?? 0 : 0;
  const bytes: string[] = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x += 8) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        if (x + bit < w && row?.[x + bit]) b |= 1 << (7 - bit);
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
    vals.push(`0x${rgbToRgb565(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0).toString(16).padStart(4, '0')}`);
  }
  return `// ${width}x${height} RGB565\nconst uint16_t ${safe}[] PROGMEM = {\n  ${vals.join(', ')}\n};\n`;
}

/** Standard Modbus CRC-16 checksum (`0xA001` reflected polynomial). */
export function crc16Modbus(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] ?? 0;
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

/** Return N-bit binary, hex, decimal & individual bit array for bit-manipulation visualizers (1..30 bits). */
export function bitBreakdown(value: number, bits = 8): {
  dec: number;
  hex: string;
  bin: string;
  bits: boolean[];
} {
  const n = Number.isFinite(bits) ? Math.max(1, Math.min(30, Math.floor(bits))) : 8;
  const safeVal = Number.isFinite(value) ? value : 0;
  const mask = (1 << n) - 1;
  const v = Math.trunc(safeVal) & mask;
  const arr: boolean[] = [];
  for (let i = n - 1; i >= 0; i--) arr.push(((v >>> i) & 1) === 1);
  return {
    dec: v,
    hex: `0x${v.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0')}`,
    bin: `0b${v.toString(2).padStart(bits, '0')}`,
    bits: arr
  };
}

/** Compute PWM duty cycle %, average voltage, and high/low pulse widths in microseconds. */
export function calcPwmStats(duty0to255: number, freqHz = 490, vRef = 5): {
  dutyPct: number;
  avgVoltage: number;
  highUs: number;
  lowUs: number;
} {
  const d = Math.max(0, Math.min(255, duty0to255)) / 255;
  const periodUs = 1_000_000 / Math.max(1, freqHz);
  return {
    dutyPct: Math.round(d * 1000) / 10,
    avgVoltage: Math.round(d * vRef * 100) / 100,
    highUs: Math.round(periodUs * d),
    lowUs: Math.round(periodUs * (1 - d))
  };
}

/** Convert a `#rrggbb` hex color into Arduino/FastLED/Processing code constants. */
export function hexToColorConstants(hex: string): { rgb: [number, number, number]; fastLed: string; uint32: string } {
  const clean = hex.replace('#', '').trim();
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return {
    rgb: [r, g, b],
    fastLed: `CRGB(${r}, ${g}, ${b})`,
    uint32: `0x${n.toString(16).toUpperCase().padStart(6, '0')}`
  };
}

/** Convert normalized mono PCM samples (`[-1, 1]`) into an Arduino `int8_t PROGMEM` array. */
export function pcmSamplesToCArray(name: string, samples: ArrayLike<number>): string {
  const safe = name.replace(/[^A-Za-z0-9_]/g, '_') || 'sfx';
  const vals: string[] = [];
  for (let i = 0; i < samples.length; i++) {
    vals.push(String(Math.max(-128, Math.min(127, Math.round((samples[i] ?? 0) * 127)))));
  }
  return `// ${samples.length} samples (signed 8-bit PCM)\nconst int8_t ${safe}[] PROGMEM = {\n  ${vals.join(', ')}\n};\n`;
}

/** Analyze a PID step-response log for % overshoot and 2% settling time. */
export function analyzePidStepResponse(
  samples: Array<{ tMs: number; value: number }>,
  setpoint: number
): { overshootPct: number; settlingMs: number | null; peak: number } {
  if (!samples.length || setpoint === 0) return { overshootPct: 0, settlingMs: null, peak: 0 };
  let peak = samples[0]?.value ?? 0;
  for (const s of samples) if (s.value > peak) peak = s.value;
  const overshootPct = Math.max(0, ((peak - setpoint) / Math.abs(setpoint)) * 100);
  const band = Math.abs(setpoint) * 0.02;
  let lastOutsideIdx = -1;
  samples.forEach((s, i) => { if (Math.abs(s.value - setpoint) > band) lastOutsideIdx = i; });
  const nextSample = samples[lastOutsideIdx + 1];
  const settlingMs = lastOutsideIdx < samples.length - 1 && nextSample ? nextSample.tMs : null;
  return { overshootPct: Math.round(overshootPct * 100) / 100, settlingMs, peak };
}

/** Format cubic Bezier control points into a copyable Processing/Canvas snippet. */
export function formatBezierSnippet(
  x1: number, y1: number, cx1: number, cy1: number, cx2: number, cy2: number, x2: number, y2: number
): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  return `bezier(${f(x1)}, ${f(y1)}, ${f(cx1)}, ${f(cy1)}, ${f(cx2)}, ${f(cy2)}, ${f(x2)}, ${f(y2)});`;
}

/** Convert a single OLED/LCD character bitmap glyph into a C array entry. */
export function glyphToCArray(charLabel: string, rows: Array<Array<0 | 1 | boolean>>): string {
  const cols = rows[0]?.length || 0;
  const colBytes: string[] = [];
  for (let x = 0; x < cols; x++) {
    let b = 0;
    for (let y = 0; y < Math.min(8, rows.length); y++) {
      if (rows[y]?.[x]) b |= 1 << y;
    }
    colBytes.push(`0x${b.toString(16).padStart(2, '0')}`);
  }
  return `// '${charLabel}' (${cols}x${rows.length})\n{ ${colBytes.join(', ')} },`;
}

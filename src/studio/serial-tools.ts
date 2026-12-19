/* Serial monitor & plotter utilities (strict TypeScript, zero deps). */

/** Parse a serial line containing `key:value` pairs or whitespace/comma-separated numbers. */
export function parseSerialPlotLine(line: string): Record<string, number> {
  const out: Record<string, number> = {};
  const trimmed = line.trim();
  if (!trimmed) return out;
  const kvMatches = trimmed.match(/([A-Za-z_][\w-]*)\s*[:=]\s*([-+]?\d*\.?\d+)/g);
  if (kvMatches && kvMatches.length) {
    for (const pair of kvMatches) {
      const m = pair.match(/([A-Za-z_][\w-]*)\s*[:=]\s*([-+]?\d*\.?\d+)/);
      if (m) out[m[1]] = parseFloat(m[2]);
    }
    return out;
  }
  const nums = trimmed.split(/[\s,;]+/).map((t) => parseFloat(t)).filter((n) => Number.isFinite(n));
  nums.forEach((n, idx) => { out[`ch${idx + 1}`] = n; });
  return out;
}

/** Convert buffered Serial Plotter samples to RFC-4180 CSV text. */
export function serialSamplesToCsv(samples: Array<Record<string, number>>): string {
  if (!samples.length) return '';
  const keys = Array.from(new Set(samples.flatMap((s) => Object.keys(s))));
  const rows = samples.map((s) => keys.map((k) => (s[k] != null ? String(s[k]) : '')).join(','));
  return [keys.join(','), ...rows].join('\n') + '\n';
}

export interface SerialMacro {
  label: string;
  command: string;
}

export const DEFAULT_SERIAL_MACROS: SerialMacro[] = [
  { label: 'AT', command: 'AT\r\n' },
  { label: 'AT+RST', command: 'AT+RST\r\n' },
  { label: 'AT+GMR', command: 'AT+GMR\r\n' },
  { label: 'Help', command: '?\n' },
  { label: 'Status', command: 'STATUS\n' }
];

/** Format raw bytes as a classic 16-byte-per-row hex dump with ASCII side column. */
export function formatHexDump(bytes: Uint8Array, width = 16): string {
  const w = Math.max(4, width);
  const lines: string[] = [];
  for (let i = 0; i < bytes.length; i += w) {
    const slice = bytes.subarray(i, i + w);
    const addr = i.toString(16).padStart(6, '0');
    const hexParts: string[] = [];
    let ascii = '';
    for (let j = 0; j < w; j++) {
      if (j < slice.length) {
        const b = slice[j];
        hexParts.push(b.toString(16).padStart(2, '0'));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : '.';
      } else {
        hexParts.push('  ');
      }
    }
    lines.push(`${addr}  ${hexParts.join(' ')}  |${ascii}|`);
  }
  return lines.join('\n');
}

/** Prefix a serial message with an `HH:MM:SS.mmm` timestamp. */
export function formatSerialTimestamp(line: string, now = new Date()): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  const ts = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
  return `[${ts}] ${line}`;
}

/** Find the centroid `(x, y)` of pixels matching a target RGB color within Euclidean `tolerance`. */
export function findColorCentroid(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  target: [number, number, number],
  tolerance = 60
): { x: number; y: number; count: number } | null {
  let sx = 0;
  let sy = 0;
  let count = 0;
  const tolSq = tolerance * tolerance;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const dr = data[i] - target[0];
      const dg = data[i + 1] - target[1];
      const db = data[i + 2] - target[2];
      if (dr * dr + dg * dg + db * db <= tolSq) {
        sx += x; sy += y; count++;
      }
    }
  }
  return count ? { x: sx / count, y: sy / count, count } : null;
}

/** Request browser Pointer Lock on a canvas for first-person 3D camera sketches. */
export function requestCanvasPointerLock(canvas: HTMLCanvasElement): void {
  if (typeof canvas.requestPointerLock === 'function') {
    canvas.requestPointerLock();
  }
}

/** Processing-style cursor helper (`CROSS`, `HAND`, `ARROW`, `NONE`). */
export function setCanvasCursor(canvas: HTMLCanvasElement, mode: 'CROSS' | 'HAND' | 'ARROW' | 'NONE'): void {
  canvas.style.cursor = mode === 'CROSS' ? 'crosshair' : mode === 'HAND' ? 'pointer' : mode === 'NONE' ? 'none' : 'default';
}

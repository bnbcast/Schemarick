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

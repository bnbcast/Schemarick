/* Processing-inspired data, table, map projection, date & string helpers (strict TypeScript, zero deps). */

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

/** Parse simple RFC-4180 CSV text into headers + rows. */
export function parseCsvTable(text: string): CsvTable {
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (!lines.length) return { headers: [], rows: [] };
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ) {
        out.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  return { headers: splitLine(lines[0]), rows: lines.slice(1).map(splitLine) };
}

/** Serialize a `CsvTable` back to CSV text. */
export function formatCsvTable(table: CsvTable): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [table.headers, ...table.rows].map((r) => r.map(esc).join(',')).join('\n') + '\n';
}

/** Project `(latDeg, lonDeg)` into `[x, y]` canvas pixels using Web Mercator projection. */
export function projectMercator(latDeg: number, lonDeg: number, width: number, height: number): [number, number] {
  const x = ((lonDeg + 180) / 360) * width;
  const clamped = Math.max(-85.0511, Math.min(85.0511, latDeg));
  const rad = (clamped * Math.PI) / 180;
  const mercN = Math.log(Math.tan(Math.PI / 4 + rad / 2));
  const y = height / 2 - (width * mercN) / (2 * Math.PI);
  return [x, y];
}

/** Project `(latDeg, lonDeg)` into `[x, y]` canvas pixels using equirectangular projection. */
export function projectEquirectangular(latDeg: number, lonDeg: number, width: number, height: number): [number, number] {
  return [((lonDeg + 180) / 360) * width, ((90 - latDeg) / 180) * height];
}

export function year(): number { return new Date().getFullYear(); }
export function month(): number { return new Date().getMonth() + 1; }
export function day(): number { return new Date().getDate(); }

/** Processing-style `nf(num, left, right?)` zero-padded number formatter. */
export function nf(num: number, left = 0, right = 0): string {
  const neg = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (right > 0) {
    const [intPart, fracPart = ''] = abs.toFixed(right).split('.');
    return `${neg}${intPart.padStart(left, '0')}.${fracPart}`;
  }
  return `${neg}${Math.trunc(abs).toString().padStart(left, '0')}`;
}

export function splitTokens(str: string, delim = ' '): string[] {
  return str.split(delim);
}

export function joinStrings(list: string[], sep = ','): string {
  return list.join(sep);
}

export function trimStr(str: string): string {
  return str.trim();
}

export function matchAllStr(str: string, pattern: string | RegExp): string[] | null {
  const re = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
  return str.match(re);
}

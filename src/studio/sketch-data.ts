import { reportCaughtError } from './error-reporting.ts';
/* Processing-inspired data, table, map projection, date & string helpers (strict TypeScript, zero deps). */

interface CsvTable {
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
  return { headers: splitLine(lines[0] ?? ''), rows: lines.slice(1).map(splitLine) };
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
    const [intPart = '', fracPart = ''] = abs.toFixed(right).split('.');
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

/** Load & parse JSON from URL (`loadJSONObject` / `loadJSONArray`). */
export async function loadJSON<T = unknown>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return (await res.json()) as T;
}

/** Serialize JSON and trigger download (`saveJSON`). */
export function saveJSON(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Parse XML string into a DOM `Document` (`parseXML`). */
export function parseXML(xmlText: string): Document {
  return new DOMParser().parseFromString(xmlText, 'application/xml');
}

/** Serialize an XML `Node` back to string (`saveXML`). */
export function serializeXML(node: Node): string {
  return new XMLSerializer().serializeToString(node);
}

/** Load plain text file split into lines (`loadStrings`). */
export async function loadStrings(url: string, signal?: AbortSignal): Promise<string[]> {
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return (await res.text()).split(/\r?\n/);
}

/** Download lines as a plain text file (`saveStrings`). */
export function saveStrings(filename: string, lines: string[]): void {
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Load binary bytes (`loadBytes`). */
export async function loadBytes(url: string, signal?: AbortSignal): Promise<Uint8Array> {
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Download binary bytes (`saveBytes`). */
export function saveBytes(filename: string, bytes: Uint8Array): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Safe localStorage JSON key-value persistence helper. */
export const kvStore = {
  get: <T>(key: string, fallback: T): T => {
    try {
      const raw = localStorage.getItem(key);
      return raw != null ? (JSON.parse(raw) as T) : fallback;
    } catch { return fallback; }
  },
  set: (key: string, val: unknown): void => {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (caught) { reportCaughtError('studio-sketch-data', caught); /* ignore quota */ }
  },
  remove: (key: string): void => {
    try { localStorage.removeItem(key); } catch (caught) { reportCaughtError('studio-sketch-data', caught); /* ignore */ }
  }
};

/** Capture a running canvas as a crisp PNG download (`saveFrame`). */
export function saveFrame(canvas: HTMLCanvasElement, filename = 'frame.png'): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}

/** Record an HTML `<canvas>` stream to a downloadable `.webm` video. */
export function startCanvasWebmRecorder(canvas: HTMLCanvasElement, fps = 60): { stop: () => Promise<Blob | null> } | null {
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') return null;
  const stream = canvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  rec.start();
  return {
    stop: () => new Promise((resolve) => {
      rec.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: mime }) : null);
      rec.stop();
    })
  };
}

/** Deterministic normalized loop phase `t ∈ [0, 1)` for seamless GIF/video loops. */
export function loopPhase(frameCount: number, totalFrames: number): number {
  const n = Math.max(1, Math.round(totalFrames));
  return (((frameCount % n) + n) % n) / n;
}

/** Standard canvas video export resolution presets. */
export const VIDEO_EXPORT_PRESETS: Record<'1080p' | '4k' | 'square' | 'story', { width: number; height: number; label: string }> = {
  '1080p': { width: 1920, height: 1080, label: '1080p Landscape (16:9)' },
  '4k': { width: 3840, height: 2160, label: '4K UHD (16:9)' },
  square: { width: 1080, height: 1080, label: 'Square (1:1)' },
  story: { width: 1080, height: 1920, label: 'Vertical Story (9:16)' }
};

/** Real-time CSV sensor stream logger. */
export class SensorCsvLogger {
  private headers: string[];
  private rows: string[][] = [];

  constructor(headers: string[]) {
    this.headers = ['ts_ms', ...headers];
  }

  log(values: Array<string | number | boolean | null | undefined>, tsMs = Date.now()): void {
    this.rows.push([String(tsMs), ...values.map((v) => String(v ?? ''))]);
  }

  toCsv(): string {
    return formatCsvTable({ headers: this.headers, rows: this.rows });
  }

  clear(): void {
    this.rows = [];
  }
}

/** Lightweight safe Markdown-to-HTML renderer (HTML-escaped first). */
export function renderMiniMarkdown(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s: string) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return md.split(/\r?\n/).map((line) => {
    if (line.startsWith('### ')) return `<h3>${inline(line.slice(4))}</h3>`;
    if (line.startsWith('## ')) return `<h2>${inline(line.slice(3))}</h2>`;
    if (line.startsWith('# ')) return `<h1>${inline(line.slice(2))}</h1>`;
    if (/^[-*]\s+/.test(line)) return `<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`;
    return line.trim() ? `<p>${inline(line)}</p>` : '';
  }).join('\n');
}

/** Built-in compact sample datasets for quick creative-coding & charting sketches. */
export const SAMPLE_DATASETS = {
  weather: [
    { day: 'Mon', tempC: 24, humidity: 58 },
    { day: 'Tue', tempC: 26, humidity: 52 },
    { day: 'Wed', tempC: 22, humidity: 74 },
    { day: 'Thu', tempC: 25, humidity: 61 },
    { day: 'Fri', tempC: 28, humidity: 48 }
  ],
  cities: [
    { name: 'Tokyo', lat: 35.68, lon: 139.69, popM: 37.4 },
    { name: 'London', lat: 51.51, lon: -0.13, popM: 9.0 },
    { name: 'New York', lat: 40.71, lon: -74.01, popM: 18.8 },
    { name: 'Jakarta', lat: -6.21, lon: 106.85, popM: 10.6 }
  ]
};

/** Compute frame source rectangle for a uniform grid sprite sheet. */
export function spriteSheetFrame(
  frameIndex: number,
  frameW: number,
  frameH: number,
  cols: number,
  totalFrames: number
): { sx: number; sy: number; sw: number; sh: number } {
  const n = Math.max(1, totalFrames);
  const f = ((Math.floor(frameIndex) % n) + n) % n;
  const c = Math.max(1, cols);
  return { sx: (f % c) * frameW, sy: Math.floor(f / c) * frameH, sw: frameW, sh: frameH };
}

/** Normalize a numeric series to `[0, 1]` for bar/line/scatter chart rendering. */
export function normalizeSeries(values: number[]): number[] {
  if (!values.length) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  return span > 0 ? values.map((v) => (v - min) / span) : values.map(() => 0.5);
}

/** Safe regex tester returning matches or an error message without throwing. */
export function testRegex(pattern: string, flags: string, input: string): {
  matches: string[];
  error: string | null;
} {
  try {
    const re = new RegExp(pattern, flags);
    const out: string[] = [];
    if (flags.includes('g')) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(input)) !== null) {
        out.push(m[0]);
        if (m[0] === '') re.lastIndex++;
      }
    } else {
      const m = re.exec(input);
      if (m) out.push(m[0]);
    }
    return { matches: out, error: null };
  } catch (e) {
    return { matches: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/** HTTP fetch helper returning clear CORS guidance when browser blocks cross-origin reads. */
export async function safeFetchText(url: string, signal?: AbortSignal): Promise<{ ok: boolean; text: string; error: string | null }> {
  try {
    const res = await fetch(url, signal ? { signal } : {});
    if (!res.ok) return { ok: false, text: '', error: `HTTP ${res.status} ${res.statusText}` };
    return { ok: true, text: await res.text(), error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      text: '',
      error: `${msg} — check network connectivity and ensure the target server enables CORS headers.`
    };
  }
}

/** Preload image URLs while reporting `(loaded, total)` progress. */
export async function preloadImages(
  urls: string[],
  onProgress?: (loaded: number, total: number) => void
): Promise<HTMLImageElement[]> {
  let loaded = 0;
  const total = urls.length;
  return Promise.all(urls.map((url) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { loaded++; onProgress?.(loaded, total); resolve(img); };
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  })));
}

/** Wrap raw SVG element markup in a valid standalone `.svg` document string. */
export function wrapSvgDoc(body: string, width: number, height: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`;
}

/** Format a zero-padded numbered animation frame filename (`frame-0001.png`). */
export function formatFrameFilename(index: number, prefix = 'frame-', ext = 'png', digits = 4): string {
  return `${prefix}${String(Math.max(0, Math.floor(index))).padStart(digits, '0')}.${ext}`;
}

/* Batch 6: GitHub library importer, MicroPython/CircuitPython pin sims, Blockly-to-C++,
 * p5.js hardware bridge, Node-RED dataflow graph, offline registry cache, self-contained archive,
 * live demo & benchmark suite, custom JS plugin shims, data-art gallery, embed cards & thumbnails.
 * Strict TypeScript, zero dependencies.
 */

// 0806. Import real GitHub repo libraries by URL
export function parseGitHubRepoUrl(url: string): { owner: string; repo: string; branch: string } | null {
  const m = url.trim().match(/^https?:\/\/github\.com\/([^/\s]+)\/([^/\s#?]+?)(?:\.git)?(?:\/tree\/([^/\s#?]+))?\/?$/i);
  if (!m) return null;
  const owner = m[1];
  const repo = m[2];
  if (owner === undefined || repo === undefined) return null;
  return { owner, repo, branch: m[3] || 'main' };
}

// 0820. MicroPython REPL console & machine.Pin simulation
export class MicroPythonPinSim {
  private modes = new Map<number, 'IN' | 'OUT'>();
  private values = new Map<number, 0 | 1>();

  evalRepl(line: string): string {
    const trimmed = line.trim();
    const mInit = trimmed.match(/Pin\((\d+)\s*,\s*Pin\.(IN|OUT)\)/);
    if (mInit) {
      const pin = Number(mInit[1]);
      this.modes.set(pin, mInit[2] as 'IN' | 'OUT');
      this.values.set(pin, 0);
      return `Pin(${pin}, Pin.${mInit[2]})`;
    }
    const mSet = trimmed.match(/p(\d+)\.value\(([01])\)/);
    if (mSet) {
      const pin = Number(mSet[1]);
      this.values.set(pin, Number(mSet[2]) as 0 | 1);
      return '';
    }
    const mGet = trimmed.match(/p(\d+)\.value\(\)/);
    if (mGet) {
      return String(this.values.get(Number(mGet[1])) ?? 0);
    }
    return `OK: ${trimmed}`;
  }

  getPin(pin: number): 0 | 1 {
    return this.values.get(pin) ?? 0;
  }
}

// 0821. CircuitPython board / digitalio / neopixel simulation
export class CircuitPythonNeoPixelSim {
  public readonly pixels: Array<[number, number, number]>;
  constructor(count: number) {
    this.pixels = Array.from({ length: Math.max(1, count) }, () => [0, 0, 0]);
  }
  fill(rgb: [number, number, number]): void {
    for (let i = 0; i < this.pixels.length; i++) this.pixels[i] = [...rgb];
  }
  set(index: number, rgb: [number, number, number]): void {
    if (index >= 0 && index < this.pixels.length) this.pixels[index] = [...rgb];
  }
}

// 0822. Block-based visual coding mode (Scratch/Blockly) syncing to C++
export type CodeBlockNode =
  | { kind: 'pinMode'; pin: number; mode: 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP' }
  | { kind: 'digitalWrite'; pin: number; value: 'HIGH' | 'LOW' }
  | { kind: 'delay'; ms: number };

export function compileBlocksToArduinoCpp(blocks: ReadonlyArray<CodeBlockNode>): string {
  const setupLines: string[] = [];
  const loopLines: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'pinMode') setupLines.push(`  pinMode(${b.pin}, ${b.mode});`);
    else if (b.kind === 'digitalWrite') loopLines.push(`  digitalWrite(${b.pin}, ${b.value});`);
    else if (b.kind === 'delay') loopLines.push(`  delay(${Math.max(0, Math.round(b.ms))});`);
  }
  return `void setup() {\n${setupLines.join('\n')}\n}\n\nvoid loop() {\n${loopLines.join('\n')}\n}\n`;
}

// 0824. p5.js live creative-coding mode alongside hardware pins
export function createP5HardwareBridge(readPin: (pin: number) => number, writePin: (pin: number, val: number) => void) {
  return {
    analogRead: (pin: number) => readPin(pin),
    digitalRead: (pin: number) => (readPin(pin) > 2.5 ? 1 : 0),
    digitalWrite: (pin: number, high: boolean | number) => writePin(pin, high ? 5 : 0),
    analogWrite: (pin: number, duty255: number) => writePin(pin, (Math.max(0, Math.min(255, duty255)) / 255) * 5)
  };
}

// 0825. Node-RED style visual dataflow wiring mode
export interface DataflowNode { id: string; type: 'input' | 'scale' | 'threshold' | 'output'; param?: number; }
export interface DataflowEdge { from: string; to: string; }

export function evaluateDataflowGraph(
  nodes: ReadonlyArray<DataflowNode>,
  edges: ReadonlyArray<DataflowEdge>,
  inputValues: Record<string, number>
): Record<string, number> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const vals: Record<string, number> = { ...inputValues };
  for (const edge of edges) {
    const target = nodeMap.get(edge.to);
    if (!target) continue;
    const x = vals[edge.from] ?? 0;
    if (target.type === 'scale') vals[target.id] = x * (target.param ?? 1);
    else if (target.type === 'threshold') vals[target.id] = x >= (target.param ?? 0.5) ? 1 : 0;
    else vals[target.id] = x;
  }
  return vals;
}

// 0827. Offline cached library registry in IndexedDB (in-memory store + JSON serialization)
export interface CachedLibraryEntry { name: string; version: string; cachedAt: number; }

export class OfflineLibraryRegistryCache {
  private map = new Map<string, CachedLibraryEntry>();
  put(entry: CachedLibraryEntry): void { this.map.set(entry.name, entry); }
  get(name: string): CachedLibraryEntry | undefined { return this.map.get(name); }
  list(): CachedLibraryEntry[] { return Array.from(this.map.values()); }
}

// 0830. Export project + pinned libraries as self-contained archive manifest
export function buildSelfContainedArchiveManifest(
  projectName: string,
  files: Record<string, string>,
  pinnedLibs: ReadonlyArray<{ name: string; version: string }>
) {
  return {
    format: 'schemarick-bundle/v1',
    projectName,
    createdAt: new Date().toISOString(),
    files,
    libraries: pinnedLibs.slice()
  };
}

// 0841. Per-library live interactive demo button descriptor
export function buildLibraryDemoUrl(libraryName: string): string {
  return `/studio?demoLib=${encodeURIComponent(libraryName.trim())}`;
}

// 0842. Library benchmark suite comparing tick speed
export function benchmarkLibraryTick(label: string, fn: () => void, iterations = 1000): {
  label: string;
  iterations: number;
  totalMs: number;
  avgUs: number;
} {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (let i = 0; i < iterations; i++) fn();
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const totalMs = Math.max(0, t1 - t0);
  return { label, iterations, totalMs: Number(totalMs.toFixed(3)), avgUs: Number(((totalMs * 1000) / Math.max(1, iterations)).toFixed(2)) };
}

// 0846. Import custom .js plugin shims for proprietary sensors
export function validateCustomShimManifest(manifest: { name?: string; version?: string; entry?: string }): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!manifest.name?.trim()) errors.push('Missing shim name.');
  if (!manifest.version?.trim()) errors.push('Missing shim version.');
  if (!manifest.entry?.trim()) errors.push('Missing shim entry file.');
  return { ok: errors.length === 0, errors };
}

// 0859. Data art gallery (weather rings, stock waves, live audio)
export const DATA_ART_TEMPLATES: ReadonlyArray<{ id: string; title: string; dataset: string; description: string }> = [
  { id: 'weather-rings', title: 'Weather Rings', dataset: 'weather', description: 'Concentric polar rings plotting 365 days of temperature range.' },
  { id: 'stock-waves', title: 'Market Horizon Waves', dataset: 'timeseries', description: 'Layered translucent sine-smoothed price bands.' },
  { id: 'audio-aurora', title: 'Live Audio Aurora', dataset: 'fft', description: 'Real-time microphone spectrum ribbons with persistence trails.' }
];

// 0881. Embed live runnable sketch card in blog posts / docs
export function buildRunnableSketchEmbedHtml(sketchId: string, height = 420): string {
  const id = encodeURIComponent(sketchId);
  return `<iframe src="/studio?embed=1&run=1&sketch=${id}" width="100%" height="${height}" style="border:1px solid #334155;border-radius:10px" allow="serial;bluetooth;midi" loading="lazy"></iframe>`;
}

// 0882. Auto-generated thumbnail preview SVG for every saved sketch
export function generateSketchThumbnailSvg(title: string, accent = '#38bdf8'): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">` +
    `<rect width="320" height="180" rx="12" fill="#0f172a"/>` +
    `<circle cx="250" cy="60" r="42" fill="${accent}" fill-opacity="0.22"/>` +
    `<path d="M 24 126 Q 96 64 168 112 T 296 84" fill="none" stroke="${accent}" stroke-width="3"/>` +
    `<text x="20" y="158" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="#f8fafc">${esc(title.slice(0, 32))}</text>` +
    `</svg>`
  );
}

// 0884. Community showcase wall with live preview hover
export interface ShowcaseItem { id: string; title: string; author: string; tags: string[]; likes: number; }

export function filterShowcaseWall(items: ReadonlyArray<ShowcaseItem>, tag?: string): ShowcaseItem[] {
  if (!tag || tag === 'all') return items.slice();
  const q = tag.toLowerCase();
  return items.filter((item) => item.tags.some((t) => t.toLowerCase() === q));
}

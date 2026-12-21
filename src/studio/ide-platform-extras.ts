/* Multi-language tokenizer, minimap, sticky header, box select, benchmark & TS coverage (strict TS, zero deps). */

const LANG_KEYWORDS: Record<string, Set<string>> = {
  cpp: new Set(['void', 'int', 'float', 'const', 'if', 'else', 'for', 'while', 'return', 'struct', 'class']),
  glsl: new Set(['uniform', 'varying', 'attribute', 'vec2', 'vec3', 'vec4', 'mat4', 'float', 'void', 'return']),
  js: new Set(['const', 'let', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'export', 'import']),
  ts: new Set(['const', 'let', 'function', 'return', 'interface', 'type', 'export', 'import', 'class', 'enum']),
  py: new Set(['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'import', 'from', 'True', 'False'])
};

/** Lightweight syntax tokenizer classifying tokens into `keyword`, `number`, `ident`, or `symbol`. */
export function tokenizeSyntaxLine(line: string, lang: 'cpp' | 'glsl' | 'js' | 'ts' | 'py' = 'cpp'): Array<{ text: string; kind: 'keyword' | 'number' | 'ident' | 'symbol' }> {
  const kw = LANG_KEYWORDS[lang] ?? LANG_KEYWORDS.cpp ?? new Set<string>();
  const parts = line.match(/[A-Za-z_]\w*|\d+(?:\.\d+)?|\s+|./g) ?? [];
  return parts.map((text) => {
    if (/^\d/.test(text)) return { text, kind: 'number' };
    if (/^[A-Za-z_]/.test(text)) return { text, kind: kw.has(text) ? 'keyword' : 'ident' };
    return { text, kind: 'symbol' };
  });
}

/** Build normalized minimap error/warning marker positions (`0..1`) from line diagnostics. */
export function buildMinimapMarkers(totalLines: number, diags: Array<{ line: number; severity: 'error' | 'warning' }>): Array<{ ratio01: number; severity: 'error' | 'warning' }> {
  const denom = Math.max(1, totalLines);
  return diags.map((d) => ({ ratio01: Math.round(Math.max(0, Math.min(1, d.line / denom)) * 1000) / 1000, severity: d.severity }));
}

/** Find the nearest enclosing function declaration line above `topVisibleLine` for sticky scroll. */
export function findStickyEnclosingHeader(source: string, topVisibleLine: number): string | null {
  const lines = source.split(/\r?\n/);
  for (let i = Math.min(lines.length - 1, topVisibleLine - 1); i >= 0; i--) {
    const line = lines[i];
    if (line === undefined) continue;
    if (/^(?:void|int|float|double|bool|char|String|function|def)\s+[A-Za-z_]\w*\s*\(/.test(line.trim())) {
      return line.trim();
    }
  }
  return null;
}

/** Extract a rectangular column/box selection slice across multiple lines. */
export function extractColumnSelection(source: string, startLine: number, endLine: number, startCol: number, endCol: number): string[] {
  const lines = source.split(/\r?\n/);
  const lo = Math.min(startCol, endCol);
  const hi = Math.max(startCol, endCol);
  return lines.slice(Math.max(0, startLine - 1), endLine).map((l) => l.slice(lo, hi));
}

/** Extract top-level C++ function signatures from source text. */
export function extractFunctionSignatures(source: string): string[] {
  const out: string[] = [];
  const re = /^(?:void|int|float|double|bool|char|String|unsigned\s+long)\s+[A-Za-z_]\w*\s*\([^)]*\)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push(m[0].trim());
  return out;
}

export const P5_LIFECYCLE_HOOKS = ['preload', 'setup', 'draw', 'windowResized', 'mousePressed', 'keyPressed'] as const;

export const LIBRARY_QUALITY_BADGES: Readonly<Record<'verified' | 'tested' | 'pure-js' | 'wasm', string>> = {
  verified: '#22c55e',
  tested: '#38bdf8',
  'pure-js': '#eab308',
  wasm: '#a855f7'
};

/** Benchmark a synchronous simulation tick function returning average microseconds per call. */
export function benchmarkTickFn(fn: () => void, iterations = 100): number {
  const n = Math.max(1, iterations);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  for (let i = 0; i < n; i++) fn();
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return Math.round((((t1 - t0) * 1000) / n) * 100) / 100;
}

/** Track sandbox permission approvals for network/hardware libraries. */
export class SandboxPermissionSet {
  private granted = new Set<string>();
  grant(cap: string): void { this.granted.add(cap); }
  revoke(cap: string): void { this.granted.delete(cap); }
  has(cap: string): boolean { return this.granted.has(cap); }
}

/** Compute percentage of `.ts`/`.tsx` files among all source script files. */
export function calcTypeScriptCoveragePct(filePaths: string[]): number {
  const scripts = filePaths.filter((p) => /\.(js|jsx|ts|tsx)$/i.test(p));
  if (scripts.length === 0) return 100;
  const tsCount = scripts.filter((p) => /\.(ts|tsx)$/i.test(p)).length;
  return Math.round((tsCount / scripts.length) * 1000) / 10;
}

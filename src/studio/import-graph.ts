/* Import-graph analysis for architecture audits (hardening 0001/0047).
 *
 * The project cannot install an ESLint `import/no-cycle` plugin, so cycles and
 * layer violations are enforced by a Node test instead. This module is pure:
 * callers read files and pass `{path, source}` pairs, then query the graph.
 * Paths are normalized to forward slashes relative to the project root.
 */

export type ImportKind = 'import' | 'export' | 'dynamic' | 'side-effect';

export interface ImportEdge {
  from: string;
  to: string;
  specifier: string;
  kind: ImportKind;
}

export interface SourceFile {
  /** Project-relative path with forward slashes (`src/studio/history.ts`). */
  path: string;
  source: string;
}

export interface ImportGraph {
  files: ReadonlySet<string>;
  edges: ImportEdge[];
  byFile: ReadonlyMap<string, ImportEdge[]>;
}

export interface ImportCycle {
  /** Closed walk without the repeated final node: [a, b] means a -> b -> a. */
  path: string[];
}

export interface LayerRule {
  name: string;
  /** Rank ordering: a file may only import files with rank <= its own. */
  rank: number;
  match: (path: string) => boolean;
  /** Types/shared leaves may be imported by every layer. */
  alwaysAllowed?: boolean;
}

export interface LayerViolation {
  from: string;
  to: string;
  fromLayer: string;
  toLayer: string;
  specifier: string;
}

/**
 * Blank string/template/comment contents (keeping newlines) so brace matching
 * and global-usage scans cannot be fooled by text inside literals.
 */
export function maskSourceLiterals(source: string): string {
  const out = source.split('');
  let i = 0;
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to && k < out.length; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      const stop = end < 0 ? source.length : end;
      blank(i, stop);
      i = stop;
    } else if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end < 0 ? source.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === '\\') { j += 2; continue; }
        if (source[j] === quote) { j += 1; break; }
        j += 1;
      }
      blank(i + 1, j - 1);
      i = j;
    } else {
      i += 1;
    }
  }
  return out.join('');
}

/** Normalize `a\b/../c` style paths to `a/c` without touching the filesystem. */
export function normalizePath(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

export function relativeDir(path: string): string {
  const normalized = normalizePath(path);
  const index = normalized.lastIndexOf('/');
  return index < 0 ? '' : normalized.slice(0, index);
}

const IMPORT_PATTERNS: ReadonlyArray<readonly [RegExp, ImportKind]> = [
  [/\bimport\s+type\s+[^'"]*?from\s*['"]([^'"]+)['"]/g, 'import'],
  [/\bimport\s+(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g, 'import'],
  [/\bexport\s+(?:type\s+)?[^'"]*?from\s*['"]([^'"]+)['"]/g, 'export'],
  [/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, 'dynamic']
];

/** Extract every static/dynamic module specifier from TypeScript source. */
export function parseImportSpecifiers(source: string): Array<{ specifier: string; kind: ImportKind }> {
  const found: Array<{ specifier: string; kind: ImportKind; index: number }> = [];
  for (const [pattern, kind] of IMPORT_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source)) !== null) {
      const specifier = match[1];
      if (specifier) found.push({ specifier, kind, index: match.index });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const seen = new Set<string>();
  const out: Array<{ specifier: string; kind: ImportKind }> = [];
  for (const entry of found) {
    const key = `${entry.kind}|${entry.specifier}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ specifier: entry.specifier, kind: entry.kind });
  }
  return out;
}

function resolveSpecifier(fromPath: string, specifier: string, files: ReadonlySet<string>): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = normalizePath(`${relativeDir(fromPath)}/${specifier}`);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`
  ];
  return candidates.find((candidate) => files.has(candidate)) ?? null;
}

/** Build the internal import graph; external packages are ignored. */
export function buildImportGraph(files: readonly SourceFile[]): ImportGraph {
  const fileSet = new Set(files.map((file) => normalizePath(file.path)));
  const edges: ImportEdge[] = [];
  for (const file of files) {
    const from = normalizePath(file.path);
    for (const { specifier, kind } of parseImportSpecifiers(file.source)) {
      const to = resolveSpecifier(from, specifier, fileSet);
      if (to) edges.push({ from, to, specifier, kind });
    }
  }
  const byFile = new Map<string, ImportEdge[]>();
  for (const edge of edges) {
    const list = byFile.get(edge.from);
    if (list) list.push(edge);
    else byFile.set(edge.from, [edge]);
  }
  return { files: fileSet, edges, byFile };
}

function canonicalCycle(path: string[]): string {
  if (path.length === 0) return '';
  let best = 0;
  for (let i = 1; i < path.length; i++) if ((path[i] ?? '') < (path[best] ?? '')) best = i;
  return [...path.slice(best), ...path.slice(0, best)].join(' -> ');
}

/** Depth-first cycle detection with canonical de-duplication. */
export function findImportCycles(graph: ImportGraph): ImportCycle[] {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const cycles = new Map<string, ImportCycle>();
  const visit = (node: string): void => {
    state.set(node, 1);
    stack.push(node);
    for (const edge of graph.byFile.get(node) ?? []) {
      const next = edge.to;
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        const start = stack.indexOf(next);
        const cycle = stack.slice(start);
        const key = canonicalCycle(cycle);
        if (!cycles.has(key)) cycles.set(key, { path: cycle });
      } else if (nextState === 0) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };
  for (const file of graph.files) if (!state.get(file)) visit(file);
  return [...cycles.values()].sort((a, b) => a.path.length - b.path.length || canonicalCycle(a.path).localeCompare(canonicalCycle(b.path)));
}

/** Check that imports only point down the layer stack (ui -> domain -> wasm -> core). */
export function auditLayerImports(graph: ImportGraph, layers: readonly LayerRule[]): LayerViolation[] {
  const layerOf = (path: string): LayerRule | undefined => layers.find((layer) => layer.match(path));
  const violations: LayerViolation[] = [];
  for (const edge of graph.edges) {
    const from = layerOf(edge.from);
    const to = layerOf(edge.to);
    if (!from || !to) continue;
    if (to.alwaysAllowed) continue;
    if (to.rank > from.rank) {
      violations.push({
        from: edge.from,
        to: edge.to,
        fromLayer: from.name,
        toLayer: to.name,
        specifier: edge.specifier
      });
    }
  }
  return violations;
}

/** Imports of React/DOM-facing modules or `.tsx` files (purity audit). */
export function findDomOrReactImports(graph: ImportGraph): ImportEdge[] {
  return graph.edges.filter((edge) =>
    edge.to.endsWith('.tsx') ||
    /(^|\/)react(-dom)?(\/|$)/.test(edge.specifier) ||
    /(^|\/)react-dom(\/|$)/.test(edge.specifier)
  );
}

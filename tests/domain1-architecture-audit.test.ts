import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  buildImportGraph, findImportCycles, auditLayerImports, findDomOrReactImports,
  maskSourceLiterals, type SourceFile, type LayerRule
} from '../src/studio/import-graph.ts';
import {
  BATCH_AGGREGATOR, BATCH_MODULE_OWNERS, domainOfBatchModule, validateModuleOwnership
} from '../src/studio/module-ownership.ts';

const root = process.cwd();

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (['node_modules', 'dist', '.git', 'legacy', 'public'].includes(entry)) continue;
      listSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(relative(root, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function readFiles(paths: readonly string[]): SourceFile[] {
  return paths.map((path) => ({ path, source: readFileSync(join(root, path), 'utf8') }));
}

const allPaths = listSourceFiles(join(root, 'src'));
const allFiles = readFiles(allPaths);
const fullGraph = buildImportGraph(allFiles);

test('0001: src/studio has zero import cycles (custom import-graph enforcement)', () => {
  const studioPaths = allPaths.filter((path) => path.startsWith('src/studio/'));
  const graph = buildImportGraph(readFiles(studioPaths));
  const cycles = findImportCycles(graph);
  assert.deepEqual(cycles, [], `import cycles: ${cycles.map((cycle) => cycle.path.join(' -> ')).join(' | ')}`);
  // Sanity: the detector really sees edges, not an empty graph.
  assert.ok(graph.edges.length > 100, `expected a populated graph, got ${graph.edges.length} edges`);
});

test('0047: imports only point down the layer stack core -> wasm -> domain -> ui', () => {
  const layers: LayerRule[] = [
    { name: 'core', rank: 0, match: (path) => path.startsWith('src/core/') },
    { name: 'types', rank: 0, match: (path) => path.startsWith('src/types/'), alwaysAllowed: true },
    { name: 'wasm', rank: 1, match: (path) => path.startsWith('src/wasm/') },
    { name: 'domain', rank: 2, match: (path) => path.startsWith('src/studio/') && !path.endsWith('.tsx') },
    { name: 'ui', rank: 3, match: (path) => path.startsWith('src/studio/') && path.endsWith('.tsx') }
  ];
  const violations = auditLayerImports(fullGraph, layers);
  assert.deepEqual(violations, [], violations.map((v) => `${v.from} [${v.fromLayer}] -> ${v.to} [${v.toLayer}]`).join('; '));
});

test('0048: every batch module has one owner and is only imported by the aggregator', () => {
  const batchFiles = allPaths
    .filter((path) => path.startsWith('src/studio/'))
    .map((path) => path.slice('src/studio/'.length))
    .filter((name) => /^batch.*-extras\.ts$/.test(name));
  assert.equal(batchFiles.length, BATCH_MODULE_OWNERS.length);
  const importers = new Map<string, string[]>();
  for (const edge of fullGraph.edges) {
    const module = edge.to.slice('src/studio/'.length);
    if (!batchFiles.includes(module)) continue;
    const list = importers.get(module) ?? [];
    list.push(edge.from);
    importers.set(module, list);
  }
  const problems = validateModuleOwnership(batchFiles, importers);
  assert.deepEqual(problems, [], problems.map((problem) => `${problem.code}: ${problem.detail}`).join('; '));
  assert.equal(domainOfBatchModule('batch1-eda-extras.ts'), 'eda');
  assert.equal(domainOfBatchModule('unknown-extras.ts'), undefined);
  const aggregatorTargets = new Set(fullGraph.edges
    .filter((edge) => edge.from === BATCH_AGGREGATOR && /batch.*-extras\.ts$/.test(edge.to))
    .map((edge) => edge.to));
  assert.equal(aggregatorTargets.size, batchFiles.length);
});

test('0042: geometry/EDA core modules import no React/.tsx and touch no DOM globals', () => {
  // Pure logic delivered in this domain plus the existing geometry/EDA core.
  const explicitPure = [
    'src/studio/result.ts',
    'src/studio/errors.ts',
    'src/studio/invariants.ts',
    'src/studio/immutable.ts',
    'src/studio/entity-ids.ts',
    'src/studio/referential-integrity.ts',
    'src/studio/clipboard-remap.ts',
    'src/studio/history.ts',
    'src/studio/project-schema.ts',
    'src/studio/dialog-stack.ts',
    'src/studio/async-guard.ts',
    'src/studio/feature-flags.ts',
    'src/studio/memo-selectors.ts',
    'src/studio/browser-capabilities.ts',
    'src/studio/startup-sequence.ts',
    'src/studio/lifecycle.ts',
    'src/studio/selection-state.ts',
    'src/studio/import-graph.ts',
    'src/studio/module-ownership.ts',
    'src/studio/drc-contracts.ts',
    'src/studio/derived-selectors.ts',
    'src/studio/tool-state-machine.ts',
    'src/studio/canonical-json.ts',
    'src/studio/numeric.ts',
    'src/studio/helper-domains.ts',
    'src/studio/project-operations.ts'
  ];
  const edaCore = allPaths.filter((path) => {
    if (!path.startsWith('src/studio/') || path.endsWith('.tsx')) return false;
    const name = path.slice('src/studio/'.length);
    return /^(?:pcb-geometry-|drc-|sim-|export-|interop-|eda-|ee-|schematic)/.test(name);
  });
  const pureModules = [...new Set([...explicitPure, ...edaCore])];
  assert.ok(pureModules.length >= 40, `expected a broad core set, got ${pureModules.length}`);
  const pureSet = new Set(pureModules);
  const domEdges = findDomOrReactImports(fullGraph).filter((edge) => pureSet.has(edge.from));
  assert.deepEqual(domEdges, [], domEdges.map((edge) => `${edge.from} -> ${edge.specifier}`).join('; '));
  const domPattern = /\b(?:document|window|navigator|localStorage|sessionStorage)\s*\.|\b(?:HTMLCanvasElement|OffscreenCanvas)\b|\brequestAnimationFrame\s*\(/;
  // Capability detection is the one module allowed to name browser APIs (it only probes them).
  const capabilityProbe = 'src/studio/browser-capabilities.ts';
  for (const file of readFiles(pureModules)) {
    if (file.path === capabilityProbe) continue;
    assert.doesNotMatch(maskSourceLiterals(file.source), domPattern, `${file.path} must stay runnable in Node`);
  }
});

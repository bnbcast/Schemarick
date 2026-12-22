// SPDX-License-Identifier: MIT
/* Dead-export and unused-file audit (hardening 0073).
 *
 *   node --experimental-strip-types scripts/check-dead-exports.ts           # report
 *   node --experimental-strip-types scripts/check-dead-exports.ts --check   # ratchet
 *
 * A dead export is a named export of a src module whose identifier never
 * appears in any other source, test or script file. An unused file is a src
 * module that no other source/test/script imports (facades and entry points
 * are allowlisted). The scans are textual and deliberately conservative: a
 * coincidental mention counts as a use, so they never report live code as
 * dead. `--check` compares dead exports against the baseline in
 * .dead-exports-baseline.json and fails when the count grows (a new dead
 * export) or shrinks (the baseline must be lowered), and fails on any unused
 * source file.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export const BASELINE_FILE = join(REPO_ROOT, '.dead-exports-baseline.json');

/** Files that are entry points: their exports are consumed by the bundler. */
export const ENTRY_POINTS: ReadonlyArray<string> = Object.freeze([
  'src/main.tsx',
  'src/sw.ts',
  'src/Studio.tsx',
  'src/App.tsx',
  'src/shared.ts',
  'src/icons.tsx',
  'src/types/schemarick.d.ts',
  'src/types/react-shim.d.ts'
]);

/** Deliberate public facade modules that are imported by consumers outside the repo. */
export const UNUSED_FILE_ALLOWLIST: ReadonlyArray<string> = Object.freeze([
  'src/core/index.ts',
  'src/runtime-core.ts'
]);

const DECL = /^export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
const EXPORT_LIST = /^export\s*\{([^}]*)\}/gm;

export interface ExportRef {
  file: string;
  name: string;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

const ROOT = REPO_ROOT.replace(/\\/g, '/').replace(/\/+$/, '');

/** Repo-relative path with forward slashes. */
function rel(file: string): string {
  return file.replace(/\\/g, '/').replace(ROOT + '/', '');
}

/** Repo-relative source files that can declare exports (src only). */
export function sourceFiles(): string[] {
  return walk(join(REPO_ROOT, 'src'))
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map(rel);
}

/** Repo-relative files that can reference an export (src, tests, scripts). */
export function consumerFiles(): string[] {
  return ['src', 'tests', 'scripts']
    .flatMap((dir) => walk(join(REPO_ROOT, dir)))
    .filter((f) => /\.(ts|tsx|mjs)$/.test(f))
    .map(rel);
}

/** Named exports declared in one file. */
export function exportsOf(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(DECL)) if (match[1]) names.add(match[1]);
  for (const match of source.matchAll(EXPORT_LIST)) {
    for (const part of (match[1] ?? '').split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
    }
  }
  return [...names];
}

/** Exports never referenced outside their own file, in deterministic order. */
export function findDeadExports(
  exportFiles: ReadonlyArray<string>,
  consumerFiles: ReadonlyArray<string>,
  read: (file: string) => string
): ExportRef[] {
  const consumers = consumerFiles.map((file) => ({ file, source: read(file) }));
  const dead: ExportRef[] = [];
  for (const file of exportFiles) {
    if (ENTRY_POINTS.includes(file)) continue;
    const source = read(file);
    for (const name of exportsOf(source)) {
      const word = new RegExp(`\\b${name.replace(/[$]/g, '\\$')}\\b`);
      const referenced = consumers.some((other) => other.file !== file && word.test(other.source));
      if (!referenced) dead.push({ file, name });
    }
  }
  return dead.sort((a, b) => (a.file + ':' + a.name).localeCompare(b.file + ':' + b.name));
}

export interface Baseline {
  count: number;
  exports: string[];
}

const MODULE_SPECIFIER = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]|\brequire\s*\(\s*['"]([^'"]+)['"]/g;

/** Resolve a relative module specifier from `consumer` to a repo-relative path (extension stripped). */
function resolveSpecifier(consumer: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const baseDir = consumer.split('/').slice(0, -1);
  const parts = [...baseDir, ...specifier.split('/')];
  const normalized: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') normalized.pop();
    else normalized.push(part);
  }
  return normalized.join('/').replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
}

/** src modules that no other source/test/script imports, in deterministic order. */
export function findUnusedFiles(
  sourceFiles: ReadonlyArray<string>,
  consumerFiles: ReadonlyArray<string>,
  read: (file: string) => string
): string[] {
  const imported = new Set<string>();
  for (const consumer of consumerFiles) {
    const source = read(consumer);
    for (const match of source.matchAll(MODULE_SPECIFIER)) {
      const specifier = match[1] ?? match[2];
      if (!specifier) continue;
      const target = resolveSpecifier(consumer, specifier);
      if (target) imported.add(target);
    }
  }
  return sourceFiles
    .filter((file) => {
      if (ENTRY_POINTS.includes(file) || UNUSED_FILE_ALLOWLIST.includes(file) || /\.d\.ts$/.test(file)) return false;
      return !imported.has(file.replace(/\.(ts|tsx)$/, ''));
    })
    .sort();
}

export function compareWithBaseline(dead: ReadonlyArray<ExportRef>, baseline: Baseline): string[] {
  const current = dead.map((d) => `${d.file}:${d.name}`);
  const problems: string[] = [];
  if (current.length > baseline.count) {
    const known = new Set(baseline.exports);
    for (const entry of current) if (!known.has(entry)) problems.push('new dead export: ' + entry);
  }
  if (current.length < baseline.count) problems.push(`dead exports dropped from ${baseline.count} to ${current.length} - lower the baseline`);
  return problems;
}

function main(): void {
  const check = process.argv.includes('--check');
  const read = (file: string): string => readFileSync(join(REPO_ROOT, file), 'utf8');
  const dead = findDeadExports(sourceFiles(), consumerFiles(), read);
  const unused = findUnusedFiles(sourceFiles(), consumerFiles(), read);
  const entries = dead.map((d) => `${d.file}:${d.name}`);
  if (check) {
    if (!existsSync(BASELINE_FILE)) {
      console.error('FAIL missing .dead-exports-baseline.json');
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
    const problems = compareWithBaseline(dead, baseline);
    for (const file of unused) problems.push(`unused source file: ${file}`);
    for (const p of problems) console.error('FAIL ' + p);
    console.log(
      problems.length
        ? 'DEAD-EXPORTS FAIL'
        : `DEAD-EXPORTS PASS (${dead.length} baselined, no new dead exports, no unused source files)`
    );
    if (problems.length) process.exit(1);
    return;
  }
  writeFileSync(BASELINE_FILE, JSON.stringify({ count: entries.length, exports: entries }, null, 2) + '\n');
  console.log(`wrote ${entries.length} dead export(s) to .dead-exports-baseline.json`);
  if (unused.length) console.log(`unused source file(s): ${unused.join(', ')}`);
  else console.log('no unused source files');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/* SPDX / license-header compliance audit (hardening 0097).
 *
 *   node --experimental-strip-types scripts/check-spdx.ts           # report
 *   node --experimental-strip-types scripts/check-spdx.ts --check   # ratchet
 *
 * Every source file must declare its license with an SPDX identifier in the
 * first few lines. The rollout is ratcheted: files without a header are
 * recorded in .spdx-baseline.json (they predate the policy), so a NEW file
 * without a header fails, and any SPDX id outside the approved set fails
 * immediately (including in already-headered files).
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export const BASELINE_FILE = join(REPO_ROOT, '.spdx-baseline.json');
export const APPROVED_IDS: ReadonlyArray<string> = Object.freeze(['MIT', 'Apache-2.0', 'BSD-3-Clause', 'BSD-2-Clause', '0BSD', 'CC0-1.0', 'ISC']);
/** Directories that contain shipped source. */
export const SOURCE_DIRS: ReadonlyArray<string> = Object.freeze(['src', 'tests', 'scripts', 'crates']);

const SPDX_LINE = /SPDX-License-Identifier:\s*([A-Za-z0-9.+-]+)/;

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      // Build output and dependencies are generated, not shipped source.
      if (entry.name === 'target' || entry.name === 'pkg' || entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') return [];
      return walk(join(dir, entry.name));
    }
    return [join(dir, entry.name)];
  });
}

export function sourceFiles(): string[] {
  return SOURCE_DIRS
    .flatMap((dir) => walk(join(REPO_ROOT, dir)))
    .filter((f) => /\.(ts|tsx|mjs|js|rs)$/.test(f) && !/\.d\.ts$/.test(f))
    .map((f) => relative(REPO_ROOT, f).replace(/\\/g, '/'))
    .sort();
}

/** SPDX id declared in the first `maxLines` lines, or null. */
export function spdxId(source: string, maxLines = 5): string | null {
  const header = source.split('\n').slice(0, maxLines).join('\n');
  return SPDX_LINE.exec(header)?.[1] ?? null;
}

export interface Baseline {
  count: number;
  files: string[];
}

export function auditFiles(files: ReadonlyArray<string>, read: (file: string) => string, baseline: Baseline): string[] {
  const missing = new Set(baseline.files);
  const problems: string[] = [];
  for (const file of files) {
    const id = spdxId(read(file));
    if (id === null) {
      if (!missing.has(file)) problems.push(`${file}: missing SPDX-License-Identifier header`);
    } else if (!APPROVED_IDS.includes(id)) {
      problems.push(`${file}: SPDX id "${id}" is not approved (${APPROVED_IDS.join(', ')})`);
    }
  }
  for (const file of baseline.files) {
    if (!files.includes(file)) problems.push(`${file}: baselined but gone - remove it from .spdx-baseline.json`);
  }
  return problems;
}

function main(): void {
  const check = process.argv.includes('--check');
  const files = sourceFiles();
  const read = (file: string): string => readFileSync(join(REPO_ROOT, file), 'utf8');
  const missing = files.filter((file) => spdxId(read(file)) === null);
  if (check) {
    if (!existsSync(BASELINE_FILE)) {
      console.error('FAIL missing .spdx-baseline.json');
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
    const problems = auditFiles(files, read, baseline);
    for (const p of problems.slice(0, 40)) console.error('FAIL ' + p);
    console.log(problems.length ? `SPDX FAIL (${problems.length})` : `SPDX PASS (${files.length - missing.length}/${files.length} files headered, ${missing.length} baselined)`);
    if (problems.length) process.exit(1);
    return;
  }
  writeFileSync(BASELINE_FILE, JSON.stringify({ count: missing.length, files: missing }, null, 2) + '\n');
  console.log(`wrote ${missing.length}/${files.length} headerless file(s) to .spdx-baseline.json`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

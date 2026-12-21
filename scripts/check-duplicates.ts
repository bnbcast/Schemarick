// SPDX-License-Identifier: MIT
/* Duplicate-logic audit (hardening 0074).
 *
 *   node --experimental-strip-types scripts/check-duplicates.ts           # report
 *   node --experimental-strip-types scripts/check-duplicates.ts --check   # ratchet
 *
 * Finds copy-pasted logic across the Studio modules: windows of consecutive
 * normalized lines that appear verbatim in two different places. Comments,
 * blank lines and import statements are ignored, so only real statements
 * count. `--check` compares the clone fingerprints with the baseline in
 * .duplicates-baseline.json: a new clone fails, a removed clone requires
 * lowering the baseline.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export const BASELINE_FILE = join(REPO_ROOT, '.duplicates-baseline.json');
/** Minimum consecutive statements for a clone to be reported. */
export const WINDOW = 8;

/** Statements of a source file: trimmed, comments/imports/blank lines removed. */
export function normalizedStatements(source: string): string[] {
  const withoutBlockComments = source.replace(/\/\*[\s\S]*?\*\//g, '');
  return withoutBlockComments
    .split('\n')
    .map((line) => line.replace(/\s*\/\/.*$/, '').trim())
    .filter((line) => line.length > 0 && !line.startsWith('import '))
    .map((line) => line.replace(/\s+/g, ' '));
}

export interface CloneGroup {
  fingerprint: string;
  occurrences: string[];
}

/** Clone groups across files: identical windows of WINDOW statements. */
export function findDuplicates(files: Readonly<Record<string, string>>): CloneGroup[] {
  const windows = new Map<string, string[]>();
  for (const [file, source] of Object.entries(files)) {
    const statements = normalizedStatements(source);
    for (let i = 0; i + WINDOW <= statements.length; i++) {
      const window = statements.slice(i, i + WINDOW).join('\n');
      const fingerprint = createHash('sha256').update(window).digest('hex').slice(0, 16);
      const occurrences = windows.get(fingerprint) ?? [];
      /* The same window at the same start line is one occurrence. */
      const location = `${file}:${i + 1}`;
      if (occurrences.length === 0 || occurrences[occurrences.length - 1] !== location) occurrences.push(location);
      windows.set(fingerprint, occurrences);
    }
  }
  return [...windows.entries()]
    .filter(([, occurrences]) => occurrences.length > 1)
    .map(([fingerprint, occurrences]) => ({ fingerprint, occurrences: [...occurrences].sort() }))
    .sort((a, b) => a.fingerprint.localeCompare(b.fingerprint));
}

export interface Baseline {
  count: number;
  fingerprints: string[];
}

export function compareWithBaseline(groups: ReadonlyArray<CloneGroup>, baseline: Baseline): string[] {
  const current = new Set(groups.map((g) => g.fingerprint));
  const known = new Set(baseline.fingerprints);
  const problems: string[] = [];
  for (const group of groups) {
    if (!known.has(group.fingerprint)) problems.push(`new duplicate block: ${group.occurrences.join(' == ')}`);
  }
  for (const fingerprint of baseline.fingerprints) {
    if (!current.has(fingerprint)) problems.push(`duplicate block ${fingerprint} was removed - lower the baseline`);
  }
  return problems;
}

function studioFiles(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of readdirSync(join(REPO_ROOT, 'src', 'studio'))) {
    if (!/\.(ts|tsx)$/.test(entry) || entry.endsWith('.d.ts')) continue;
    out[`src/studio/${entry}`] = readFileSync(join(REPO_ROOT, 'src', 'studio', entry), 'utf8');
  }
  return out;
}

function main(): void {
  const check = process.argv.includes('--check');
  const groups = findDuplicates(studioFiles());
  if (check) {
    if (!existsSync(BASELINE_FILE)) {
      console.error('FAIL missing .duplicates-baseline.json');
      process.exit(1);
    }
    const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
    const problems = compareWithBaseline(groups, baseline);
    for (const p of problems.slice(0, 40)) console.error('FAIL ' + p);
    console.log(problems.length ? `DUPLICATES FAIL (${problems.length})` : `DUPLICATES PASS (${groups.length} baselined clone groups)`);
    if (problems.length) process.exit(1);
    return;
  }
  writeFileSync(BASELINE_FILE, JSON.stringify({ count: groups.length, fingerprints: groups.map((g) => g.fingerprint) }, null, 2) + '\n');
  console.log(`wrote ${groups.length} duplicate group(s) to .duplicates-baseline.json`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

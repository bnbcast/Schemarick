/* Regression-test registry gate (hardening 0889).
 *
 * Every reported production bug must leave a permanent regression test behind.
 * tests/regressions.json records the bug, its issue reference and the exact test
 * that guards it; this script fails when an entry is malformed, points at a
 * missing test file, or the named test no longer exists (renamed/deleted).
 *
 *   node --experimental-strip-types scripts/check-regressions.ts
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export interface RegressionEntry {
  id: string;
  summary: string;
  /** Repo-relative test file, e.g. tests/domain18-quality.test.ts */
  test: string;
  /** Substring of the test() name that guards this bug. */
  match: string;
  /** Issue/PR reference; required for new entries, optional for the pre-registry baseline. */
  issue?: string;
  /** Historical regression that predates the registry (must still be a real test). */
  baseline?: boolean;
}

export interface RegressionRegistry {
  bugs: RegressionEntry[];
}

const ID_RE = /^[A-Za-z0-9._-]+$/;
const ISSUE_RE = /^(#\d+|[A-Za-z][A-Za-z0-9-]*-\d+|https?:\/\/\S+)$/;

/** Extract the string literal names passed to test('name', ...) in a source file. */
export function testNames(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(/\btest\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g)) {
    names.push((m[2] ?? '').replace(/\\(['"`])/g, '$1'));
  }
  return names;
}

/** Validate entries against the loaded test sources. Returns one problem per failure. */
export function validateRegistry(registry: RegressionRegistry, testSources: Map<string, string>): string[] {
  const problems: string[] = [];
  if (!Array.isArray(registry.bugs)) return ['registry.bugs must be an array'];
  const seenIds = new Set<string>();
  const seenGuards = new Set<string>();
  registry.bugs.forEach((entry, index) => {
    const where = `bugs[${index}]${entry?.id ? ` (${entry.id})` : ''}`;
    if (!entry || typeof entry !== 'object') { problems.push(`${where}: not an object`); return; }
    if (!entry.id || !ID_RE.test(entry.id)) problems.push(`${where}: id must match ${String(ID_RE)}`);
    else if (seenIds.has(entry.id)) problems.push(`${where}: duplicate id`);
    else seenIds.add(entry.id);
    if (!entry.summary || !entry.summary.trim()) problems.push(`${where}: missing summary`);
    if (!entry.test || !entry.test.startsWith('tests/') || !entry.test.endsWith('.test.ts')) {
      problems.push(`${where}: test must be a tests/*.test.ts path`);
    }
    if (!entry.match || !entry.match.trim()) problems.push(`${where}: missing match`);
    if (!entry.baseline && (!entry.issue || !ISSUE_RE.test(entry.issue))) {
      problems.push(`${where}: issue is required and must be #123, OWNER-123 or a URL`);
    }
    if (entry.test && entry.match) {
      const guard = `${entry.test}::${entry.match}`;
      if (seenGuards.has(guard)) problems.push(`${where}: duplicate guard ${guard}`);
      seenGuards.add(guard);
      const source = testSources.get(entry.test);
      if (source === undefined) problems.push(`${where}: test file ${entry.test} does not exist`);
      else if (!testNames(source).some((name) => name.includes(entry.match))) {
        problems.push(`${where}: no test() name in ${entry.test} contains "${entry.match}"`);
      }
    }
  });
  return problems;
}

function main(): void {
  const registryPath = join(REPO_ROOT, 'tests', 'regressions.json');
  if (!existsSync(registryPath)) {
    console.error('FAIL tests/regressions.json is missing');
    process.exit(1);
  }
  const registry = JSON.parse(readFileSync(registryPath, 'utf8')) as RegressionRegistry;
  const sources = new Map<string, string>();
  for (const entry of registry.bugs ?? []) {
    if (entry.test && !sources.has(entry.test) && existsSync(join(REPO_ROOT, entry.test))) {
      sources.set(entry.test, readFileSync(join(REPO_ROOT, entry.test), 'utf8'));
    }
  }
  const problems = validateRegistry(registry, sources);
  if (problems.length) {
    for (const p of problems) console.error('FAIL ' + p);
    console.error(`REGRESSIONS FAIL (${problems.length} issue(s) across ${registry.bugs.length} registered bug(s))`);
    process.exit(1);
  }
  console.log(`REGRESSIONS PASS (${registry.bugs.length} registered bug(s) each guarded by a permanent test)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/* Fast/slow test split (hardening 0887).
 *
 * Fast checks (<30 s: smoke + unit suites) run on every PR in .github/workflows/ci.yml;
 * slow E2E/fuzz/soak runs belong to the nightly schedule in .github/workflows/nightly.yml.
 * This helper classifies test files and verifies the two workflows still implement the split.
 *
 *   node --experimental-strip-types scripts/test-split.ts [--check]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

/** File-name markers for suites that are too slow (or environment-heavy) for the PR loop. */
export const SLOW_PATTERNS: ReadonlyArray<RegExp> = Object.freeze([
  /soak/i,
  /fuzz/i,
  /stress/i,
  /perf/i,
  /e2e/i,
  /playwright/i,
  /(^|-)slow(-|\.)/i
]);

export interface TestSplit {
  fast: string[];
  slow: string[];
}

export function splitTestFiles(files: readonly string[]): TestSplit {
  const fast: string[] = [];
  const slow: string[] = [];
  for (const file of files) {
    (SLOW_PATTERNS.some((re) => re.test(file)) ? slow : fast).push(file);
  }
  return { fast: fast.sort(), slow: slow.sort() };
}

/** Verify that CI keeps the fast loop on PRs and the slow/soak loop on the nightly schedule. */
export function checkWorkflowSplit(ciYml: string, nightlyYml: string): string[] {
  const problems: string[] = [];
  const require = (text: string, needle: string, label: string) => {
    if (!text.includes(needle)) problems.push(`${label} is missing "${needle}"`);
  };
  require(ciYml, 'pull_request:', 'ci.yml');
  require(ciYml, 'npm test', 'ci.yml');
  require(ciYml, 'npm run test:unit', 'ci.yml');
  if (/cron:/.test(ciYml)) problems.push('ci.yml should not schedule slow suites; keep them in nightly.yml');
  require(nightlyYml, 'schedule:', 'nightly.yml');
  require(nightlyYml, 'cron:', 'nightly.yml');
  require(nightlyYml, 'npm run test:unit', 'nightly.yml');
  require(nightlyYml, 'cargo test', 'nightly.yml');
  if (!/for i in 1 2 3/.test(nightlyYml)) problems.push('nightly.yml is expected to repeat the unit suite as a soak (3x)');
  return problems;
}

function main(): void {
  const check = process.argv.includes('--check');
  const files = readdirSync(join(REPO_ROOT, 'tests')).filter((f) => f.endsWith('.test.ts'));
  const split = splitTestFiles(files);
  console.log(`fast suite (${split.fast.length}): ${split.fast.join(', ')}`);
  console.log(`slow suite (${split.slow.length}): ${split.slow.join(', ')}`);
  const problems = checkWorkflowSplit(
    readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8'),
    readFileSync(join(REPO_ROOT, '.github/workflows/nightly.yml'), 'utf8')
  );
  for (const p of problems) console.error('FAIL ' + p);
  if (check && problems.length) process.exit(1);
  console.log(problems.length ? 'SPLIT FAIL' : 'SPLIT PASS (PR = fast, nightly = slow/soak)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/* Per-module coverage gate (hardening 0853).
 *
 * c8/istanbul writes coverage/coverage-final.json; this gate enforces the floors in
 * tests/coverage-thresholds.json per core module (statements, branches, functions) so
 * coverage cannot silently regress. Global floors stay in package.json's test:coverage.
 *
 *   npx c8 --reporter=json --exclude=tests/** --exclude=node_modules/** \
 *     node --experimental-strip-types --test <test files>
 *   node --experimental-strip-types scripts/check-coverage.ts [--coverage=coverage/coverage-final.json]
 *     [--thresholds=tests/coverage-thresholds.json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export interface MetricThresholds {
  statements?: number;
  branches?: number;
  functions?: number;
}

export interface CoverageThresholds {
  files: Record<string, MetricThresholds>;
}

export interface FileCoverage {
  statements: number;
  branches: number;
  functions: number;
}

interface IstanbulFile {
  s?: Record<string, number>;
  b?: Record<string, number[]>;
  f?: Record<string, number>;
}

const pct = (hit: number, total: number): number => (total === 0 ? 100 : Math.round((hit / total) * 1000) / 10);

/** Reduce istanbul's per-file counters to statement/branch/function percentages. */
export function summarizeCoverage(istanbul: Record<string, IstanbulFile>): Record<string, FileCoverage> {
  const out: Record<string, FileCoverage> = {};
  for (const [file, data] of Object.entries(istanbul)) {
    const s = Object.values(data.s ?? {});
    const b = Object.values(data.b ?? {}).flat();
    const f = Object.values(data.f ?? {});
    out[file.replace(/\\/g, '/')] = {
      statements: pct(s.filter((n) => n > 0).length, s.length),
      branches: pct(b.filter((n) => n > 0).length, b.length),
      functions: pct(f.filter((n) => n > 0).length, f.length)
    };
  }
  return out;
}

/** Return one problem string per configured metric that is below its floor. */
export function checkThresholds(
  summary: Record<string, FileCoverage>,
  thresholds: CoverageThresholds
): string[] {
  const problems: string[] = [];
  const files = Object.keys(summary);
  for (const [suffix, floors] of Object.entries(thresholds.files)) {
    const match = files.find((f) => f === suffix || f.endsWith('/' + suffix.replace(/^\/+/, '')));
    if (!match) {
      problems.push(`${suffix}: no coverage data (was the file loaded by a test?)`);
      continue;
    }
    const cov = summary[match];
    if (!cov) continue;
    for (const metric of ['statements', 'branches', 'functions'] as const) {
      const floor = floors[metric];
      if (floor === undefined) continue;
      if (cov[metric] < floor) problems.push(`${suffix}: ${metric} ${cov[metric]}% < ${floor}%`);
    }
  }
  return problems;
}

function main(): void {
  const args = process.argv.slice(2);
  const argValue = (flag: string, fallback: string) => {
    const arg = args.find((a) => a.startsWith(flag + '='));
    return arg ? arg.slice(flag.length + 1) : fallback;
  };
  const coveragePath = argValue('--coverage', 'coverage/coverage-final.json');
  const thresholdsPath = argValue('--thresholds', 'tests/coverage-thresholds.json');
  if (!existsSync(join(REPO_ROOT, coveragePath))) {
    console.error(`FAIL no ${coveragePath} - run c8 with --reporter=json first`);
    process.exit(1);
  }
  const summary = summarizeCoverage(JSON.parse(readFileSync(join(REPO_ROOT, coveragePath), 'utf8')) as Record<string, IstanbulFile>);
  const thresholds = JSON.parse(readFileSync(join(REPO_ROOT, thresholdsPath), 'utf8')) as CoverageThresholds;
  const problems = checkThresholds(summary, thresholds);
  const configured = Object.keys(thresholds.files).length;
  if (problems.length) {
    for (const p of problems) console.error('FAIL ' + p);
    console.error(`COVERAGE FAIL (${problems.length} issue(s) across ${configured} configured module(s))`);
    process.exit(1);
  }
  console.log(`COVERAGE PASS (${configured} configured module(s) meet their per-module floors)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

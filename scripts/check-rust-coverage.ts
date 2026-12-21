/* Per-module Rust coverage gate (hardening 0854).
 *
 * `cargo llvm-cov --json` (llvm-cov JSON export v2) is reduced to line/function
 * percentages per source file and checked against the `rust.files` floors in
 * tests/coverage-thresholds.json. Rust branch coverage is region-based and noisy,
 * so only lines and functions are gated.
 *
 *   cargo llvm-cov --manifest-path crates/sim-core/Cargo.toml --json \
 *     --output-path rust-coverage.json
 *   node --experimental-strip-types scripts/check-rust-coverage.ts [rust-coverage.json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export interface RustMetricSummary {
  count: number;
  covered: number;
  percent: number;
}

export interface RustFileCoverage {
  lines: number;
  functions: number;
}

export interface RustThresholds {
  rust?: { files: Record<string, { lines?: number; functions?: number }> };
}

interface LlvmFile {
  filename?: string;
  summary?: {
    lines?: { count?: number; covered?: number };
    functions?: { count?: number; covered?: number };
  };
}

interface LlvmExport {
  data?: Array<{ files?: LlvmFile[] }>;
  files?: LlvmFile[];
}

const pct = (covered: number, count: number): number => (count === 0 ? 100 : Math.round((covered / count) * 1000) / 10);

const metric = (m: { count?: number; covered?: number } | undefined): number =>
  pct(Number(m?.covered ?? 0), Number(m?.count ?? 0));

/** Reduce a llvm-cov JSON export to repo-relative line/function percentages. */
export function summarizeRustCoverage(report: LlvmExport, root: string = REPO_ROOT): Record<string, RustFileCoverage> {
  const files = report.data?.[0]?.files ?? report.files ?? [];
  const out: Record<string, RustFileCoverage> = {};
  const normalizedRoot = root.replace(/\\/g, '/').replace(/\/?$/, '/');
  for (const file of files) {
    const raw = String(file.filename ?? '').replace(/\\/g, '/');
    if (!raw) continue;
    const rel = raw.startsWith(normalizedRoot) ? raw.slice(normalizedRoot.length) : raw;
    out[rel] = { lines: metric(file.summary?.lines), functions: metric(file.summary?.functions) };
  }
  return out;
}

/** Return one problem string per configured metric below its floor or missing data. */
export function checkRustThresholds(
  summary: Record<string, RustFileCoverage>,
  thresholds: RustThresholds
): string[] {
  const problems: string[] = [];
  const files = Object.keys(summary);
  for (const [suffix, floors] of Object.entries(thresholds.rust?.files ?? {})) {
    const match = files.find((f) => f === suffix || f.endsWith('/' + suffix.replace(/^\/+/, '')));
    if (!match) {
      problems.push(`${suffix}: no Rust coverage data (was the module compiled and tested?)`);
      continue;
    }
    const cov = summary[match];
    if (!cov) continue;
    for (const key of ['lines', 'functions'] as const) {
      const floor = floors[key];
      if (floor === undefined) continue;
      if (cov[key] < floor) problems.push(`${suffix}: ${key} ${cov[key]}% < ${floor}%`);
    }
  }
  return problems;
}

function main(): void {
  const reportPath = process.argv[2] ?? 'rust-coverage.json';
  if (!existsSync(join(REPO_ROOT, reportPath))) {
    console.error(`FAIL no ${reportPath} - run cargo llvm-cov --json first`);
    process.exit(1);
  }
  const report = JSON.parse(readFileSync(join(REPO_ROOT, reportPath), 'utf8')) as LlvmExport;
  const thresholds = JSON.parse(readFileSync(join(REPO_ROOT, 'tests', 'coverage-thresholds.json'), 'utf8')) as RustThresholds;
  const problems = checkRustThresholds(summarizeRustCoverage(report), thresholds);
  const configured = Object.keys(thresholds.rust?.files ?? {}).length;
  if (problems.length) {
    for (const p of problems) console.error('FAIL ' + p);
    console.error(`RUST COVERAGE FAIL (${problems.length} issue(s) across ${configured} configured module(s))`);
    process.exit(1);
  }
  console.log(`RUST COVERAGE PASS (${configured} configured module(s) meet their per-module floors)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

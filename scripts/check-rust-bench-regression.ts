/* Criterion benchmark regression gate (hardening 0141).
 * SPDX-License-Identifier: MIT
 *
 * Runs after `cargo bench --bench solver_bench -- --save-baseline candidate`.
 * Compares each kernel's candidate mean against the cached `main` baseline and
 * fails when a benchmark regresses by more than the threshold (default 10%).
 *
 *   node --experimental-strip-types scripts/check-rust-bench-regression.ts \
 *     --baseline-dir crates/sim-core/target/criterion-baseline \
 *     --candidate-dir crates/sim-core/target/criterion \
 *     --candidate-baseline candidate \
 *     --bench-source crates/sim-core/benches/solver_bench.rs
 *
 * On the main branch, persist the fresh baseline instead:
 *
 *   node --experimental-strip-types scripts/check-rust-bench-regression.ts \
 *     --write-baseline-dir crates/sim-core/target/criterion-baseline \
 *     --candidate-dir crates/sim-core/target/criterion \
 *     --candidate-baseline candidate
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export interface BenchEstimate {
  mean: number;
  median: number;
}

export interface BenchRegression {
  benchmark: string;
  baselineMean: number;
  candidateMean: number;
  /** Relative mean change (0.12 = 12% slower, -0.05 = 5% faster). */
  change: number;
  regressed: boolean;
}

export interface BenchComparison {
  compared: BenchRegression[];
  regressions: BenchRegression[];
  missing: string[];
  added: string[];
}

interface CriterionEstimateFile {
  mean?: { point_estimate?: number };
  median?: { point_estimate?: number };
}

/** Parse a Criterion `estimates.json` (absolute times in nanoseconds). */
export function parseCriterionEstimate(text: string): BenchEstimate | null {
  let parsed: CriterionEstimateFile;
  try {
    parsed = JSON.parse(text) as CriterionEstimateFile;
  } catch (err) {
    throw new Error(`invalid Criterion estimates JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  const mean = Number(parsed.mean?.point_estimate);
  const median = Number(parsed.median?.point_estimate);
  if (!Number.isFinite(mean) || !Number.isFinite(median) || mean <= 0 || median <= 0) return null;
  return { mean, median };
}

/** Load `<root>/<benchmark>/<baseline>/estimates.json` entries. */
export function loadEstimates(root: string, baseline: string): Map<string, BenchEstimate> {
  const out = new Map<string, BenchEstimate>();
  if (!existsSync(root)) return out;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(root, entry.name, baseline, 'estimates.json');
    if (!existsSync(file)) continue;
    const estimate = parseCriterionEstimate(readFileSync(file, 'utf8'));
    if (estimate) out.set(entry.name, estimate);
  }
  return out;
}

/** Compare candidate estimates against the baseline; regressions exceed threshold. */
export function compareBenchmarks(
  baseline: Map<string, BenchEstimate>,
  candidate: Map<string, BenchEstimate>,
  threshold: number
): BenchComparison {
  const compared: BenchRegression[] = [];
  const missing: string[] = [];
  const added: string[] = [];
  for (const [name, base] of baseline) {
    const cand = candidate.get(name);
    if (!cand) {
      missing.push(name);
      continue;
    }
    const change = (cand.mean - base.mean) / base.mean;
    compared.push({
      benchmark: name,
      baselineMean: base.mean,
      candidateMean: cand.mean,
      change,
      regressed: change > threshold
    });
  }
  for (const name of candidate.keys()) {
    if (!baseline.has(name)) added.push(name);
  }
  compared.sort((a, b) => b.change - a.change);
  return {
    compared,
    regressions: compared.filter((r) => r.regressed),
    missing,
    added
  };
}

/** Count benchmark registrations in the bench source so a missing run cannot pass silently. */
export function countBenchFunctions(source: string): number {
  return (source.match(/\.bench_function\s*\(/g) ?? []).length;
}

interface CliOptions {
  baselineDir: string;
  candidateDir: string;
  candidateBaseline: string;
  threshold: number;
  writeBaselineDir: string | null;
  benchSource: string | null;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    baselineDir: 'crates/sim-core/target/criterion-baseline',
    candidateDir: 'crates/sim-core/target/criterion',
    candidateBaseline: 'candidate',
    threshold: 0.1,
    writeBaselineDir: null,
    benchSource: null
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = (): string => {
      const value = argv[++i];
      if (value === undefined) throw new Error(`missing value for ${arg}`);
      return value;
    };
    switch (arg) {
      case '--baseline-dir':
        opts.baselineDir = next();
        break;
      case '--candidate-dir':
        opts.candidateDir = next();
        break;
      case '--candidate-baseline':
        opts.candidateBaseline = next();
        break;
      case '--threshold': {
        const value = Number(next());
        if (!Number.isFinite(value) || value <= 0) throw new Error('--threshold must be a positive fraction');
        opts.threshold = value;
        break;
      }
      case '--write-baseline-dir':
        opts.writeBaselineDir = next();
        break;
      case '--bench-source':
        opts.benchSource = next();
        break;
      default:
        throw new Error(`unknown argument: ${arg}`);
    }
  }
  return opts;
}

function formatUs(ns: number): string {
  if (ns >= 1_000_000) return `${(ns / 1_000_000).toFixed(2)}ms`;
  if (ns >= 1_000) return `${(ns / 1_000).toFixed(2)}µs`;
  return `${ns.toFixed(0)}ns`;
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  const candidateDir = resolve(REPO_ROOT, opts.candidateDir);
  const candidate = loadEstimates(candidateDir, opts.candidateBaseline);
  if (candidate.size === 0) {
    console.error(`No Criterion estimates found under ${candidateDir} (baseline '${opts.candidateBaseline}').`);
    process.exit(1);
  }

  if (opts.benchSource) {
    const sourcePath = resolve(REPO_ROOT, opts.benchSource);
    const expected = countBenchFunctions(readFileSync(sourcePath, 'utf8'));
    if (expected > 0 && candidate.size < expected) {
      console.error(`Only ${candidate.size}/${expected} benchmarks produced estimates; a kernel benchmark did not run.`);
      process.exit(1);
    }
  }

  if (opts.writeBaselineDir) {
    const target = resolve(REPO_ROOT, opts.writeBaselineDir);
    if (existsSync(target)) rmSync(target, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    for (const name of candidate.keys()) {
      const src = join(candidateDir, name, opts.candidateBaseline, 'estimates.json');
      const dstDir = join(target, name);
      mkdirSync(dstDir, { recursive: true });
      cpSync(src, join(dstDir, 'estimates.json'));
    }
    writeFileSync(
      join(target, 'baseline.json'),
      `${JSON.stringify({ savedAt: new Date().toISOString(), benchmarks: candidate.size }, null, 2)}\n`,
      'utf8'
    );
    console.log(`Saved ${candidate.size} benchmark baselines to ${target}`);
    return;
  }

  const baselineDir = resolve(REPO_ROOT, opts.baselineDir);
  const baseline = loadEstimates(baselineDir, '');
  // The persisted baseline stores `<dir>/<benchmark>/estimates.json` (no baseline segment).
  const normalizedBaseline = baseline.size > 0 ? baseline : loadFlatEstimates(baselineDir);
  if (normalizedBaseline.size === 0) {
    console.log(`No cached benchmark baseline in ${baselineDir}; skipping regression comparison (first run).`);
    return;
  }

  const result = compareBenchmarks(normalizedBaseline, candidate, opts.threshold);
  const thresholdPct = (opts.threshold * 100).toFixed(1);
  console.log(`Compared ${result.compared.length} benchmarks against ${normalizedBaseline.size} baseline entries (threshold ${thresholdPct}%).`);
  if (result.added.length > 0) console.log(`New benchmarks without a baseline: ${result.added.join(', ')}`);

  const top = result.compared.slice(0, 5);
  for (const row of top) {
    const sign = row.change >= 0 ? '+' : '';
    console.log(
      `  ${row.benchmark}: ${formatUs(row.baselineMean)} -> ${formatUs(row.candidateMean)} (${sign}${(row.change * 100).toFixed(1)}%)`
    );
  }

  if (result.missing.length > 0) {
    console.error(`Baseline benchmarks missing from this run: ${result.missing.join(', ')}`);
  }
  if (result.regressions.length > 0) {
    for (const row of result.regressions) {
      console.error(
        `::error::benchmark regression ${row.benchmark}: +${(row.change * 100).toFixed(1)}% > ${thresholdPct}% ` +
          `(${formatUs(row.baselineMean)} -> ${formatUs(row.candidateMean)})`
      );
    }
  }
  if (result.missing.length > 0 || result.regressions.length > 0) {
    process.exit(1);
  }
  console.log('No Rust kernel benchmark regressions beyond threshold.');
}

/** Read a flat `<root>/<benchmark>/estimates.json` baseline layout. */
function loadFlatEstimates(root: string): Map<string, BenchEstimate> {
  const out = new Map<string, BenchEstimate>();
  if (!existsSync(root)) return out;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(root, entry.name, 'estimates.json');
    if (!existsSync(file)) continue;
    const estimate = parseCriterionEstimate(readFileSync(file, 'utf8'));
    if (estimate) out.set(entry.name, estimate);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main();
}

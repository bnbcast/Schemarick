#!/usr/bin/env node
/* Solver verification report publication (hardening 0200).
 *
 * Builds the analytical solver regression report, writes Markdown + CSV
 * artifacts and appends a summary to the GitHub step summary, so every release
 * publishes the result. ngspice benchmark rows additionally require an ngspice
 * binary and golden data (tracked by 0184).
 *
 * Usage: node --experimental-strip-types scripts/solver-verification-report.ts
 *          [--out=<dir>]
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSolverVerificationReport } from '../src/studio/sim-verify.ts';

export interface SolverVerificationArtifacts {
  markdown: string;
  csv: string;
  ok: boolean;
  total: number;
  passed: number;
  failed: number;
  passRate: number;
}

/** Render the analytical report into its publishable artifacts. */
export function solverVerificationArtifacts(): SolverVerificationArtifacts {
  const report = buildSolverVerificationReport();
  const summary = report.summary();
  return {
    markdown: report.toMarkdown(),
    csv: report.toCsv(),
    ok: summary.failed === 0,
    total: summary.total,
    passed: summary.passed,
    failed: summary.failed,
    passRate: summary.passRate
  };
}

/** Markdown fragment appended to $GITHUB_STEP_SUMMARY on every release run. */
export function verificationStepSummary(artifacts: SolverVerificationArtifacts): string {
  return [
    '## Solver verification report',
    '',
    `${artifacts.passed}/${artifacts.total} analytical cases passed (${(artifacts.passRate * 100).toFixed(1)}%), ${artifacts.failed} failed.`,
    artifacts.ok ? 'Status: PASS' : 'Status: FAIL',
    ''
  ].join('\n');
}

function main(): void {
  const outArg = process.argv.slice(2).find((a) => a.startsWith('--out='));
  const outDir = outArg ? outArg.slice('--out='.length) : join('node_modules', '.cache', 'schemarick');
  const artifacts = solverVerificationArtifacts();
  mkdirSync(outDir, { recursive: true });
  const markdownPath = join(outDir, 'solver-verification-report.md');
  const csvPath = join(outDir, 'solver-verification-report.csv');
  writeFileSync(markdownPath, `${artifacts.markdown}\n`);
  writeFileSync(csvPath, `${artifacts.csv}\n`);
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) appendFileSync(summaryPath, verificationStepSummary(artifacts));
  console.log(`solver-verification-report: ${artifacts.passed}/${artifacts.total} passed -> ${markdownPath}, ${csvPath}`);
  if (!artifacts.ok) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

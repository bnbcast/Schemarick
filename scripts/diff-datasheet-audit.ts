#!/usr/bin/env node
/* Datasheet audit diff (hardening 0944).
 *
 * Compares two `datasheet-audit.json` reports produced by
 * `npm run verify:datasheets:strict` and prints what changed between releases:
 * newly broken / security-failing URLs (regressions), URLs that recovered,
 * status or issue changes, plus the summary deltas. Volatile fields
 * (`generatedAt`, `mode`) are ignored so the diff only reflects real findings.
 *
 * Usage:
 *   node --experimental-strip-types scripts/diff-datasheet-audit.ts <previous.json> <current.json>
 *        [--fail-on-regression] [--json]
 *
 * Exit codes: 0 no regressions (or no --fail-on-regression), 1 regressions found, 2 usage/read error.
 */
import { readFileSync } from 'node:fs';

interface AuditResult {
  url: string;
  slugCount?: number;
  sampleSlugs?: string[];
  status?: string;
  httpStatus?: number | null;
  finalUrl?: string;
  issues?: string[];
}

interface AuditReport {
  generatedAt?: string;
  mode?: string;
  summary?: Record<string, number>;
  results?: AuditResult[];
}

interface NormalizedResult {
  url: string;
  status: string;
  httpStatus: number | null;
  issues: string[];
}

export interface AuditDiff {
  regressions: Array<{ url: string; from: NormalizedResult | null; to: NormalizedResult }>;
  recovered: Array<{ url: string; from: NormalizedResult; to: NormalizedResult | null }>;
  changed: Array<{ url: string; from: NormalizedResult; to: NormalizedResult }>;
  summaryDelta: Record<string, number>;
}

const BAD = new Set(['broken', 'security-fail']);
const SUMMARY_KEYS = ['ok', 'wafBlocked', 'broken', 'securityFail', 'missingDatasheet', 'uniqueUrls'];

function normalize(report: AuditReport): Map<string, NormalizedResult> {
  const out = new Map<string, NormalizedResult>();
  for (const r of report.results ?? []) {
    if (!r || typeof r.url !== 'string' || !r.url) continue;
    out.set(r.url, {
      url: r.url,
      status: String(r.status ?? 'unknown'),
      httpStatus: typeof r.httpStatus === 'number' ? r.httpStatus : null,
      issues: [...(r.issues ?? [])].map(String).sort()
    });
  }
  return out;
}

function isBad(r: NormalizedResult | null): boolean {
  return !!r && BAD.has(r.status);
}

/** Pure diff between two parsed audit reports. */
export function diffAuditReports(previous: AuditReport, current: AuditReport): AuditDiff {
  const before = normalize(previous);
  const after = normalize(current);
  const diff: AuditDiff = { regressions: [], recovered: [], changed: [], summaryDelta: {} };
  for (const [url, to] of after) {
    const from = before.get(url) ?? null;
    if (isBad(to) && !isBad(from)) diff.regressions.push({ url, from, to });
    if (from && (from.status !== to.status || from.httpStatus !== to.httpStatus || from.issues.join('\n') !== to.issues.join('\n'))) {
      diff.changed.push({ url, from, to });
    }
  }
  for (const [url, from] of before) {
    if (!after.has(url) || !isBad(after.get(url) ?? null)) {
      if (isBad(from)) diff.recovered.push({ url, from, to: after.get(url) ?? null });
    }
  }
  for (const key of SUMMARY_KEYS) {
    const a = Number(previous.summary?.[key] ?? 0);
    const b = Number(current.summary?.[key] ?? 0);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) diff.summaryDelta[key] = b - a;
  }
  return diff;
}

function load(path: string): AuditReport {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as AuditReport;
  } catch (e) {
    console.error(`[datasheet-diff] cannot read ${path}: ${(e as Error).message}`);
    process.exit(2);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  if (files.length !== 2) {
    console.error('usage: diff-datasheet-audit.ts <previous.json> <current.json> [--fail-on-regression] [--json]');
    process.exit(2);
  }
  const diff = diffAuditReports(load(files[0] ?? ''), load(files[1] ?? ''));
  if (args.includes('--json')) {
    console.log(JSON.stringify(diff, null, 2));
  } else {
    console.log(`[datasheet-diff] ${files[0]} -> ${files[1]}`);
    for (const [key, delta] of Object.entries(diff.summaryDelta)) {
      console.log(`  summary ${key}: ${delta > 0 ? '+' : ''}${delta}`);
    }
    for (const r of diff.regressions) console.log(`  REGRESSION ${r.url} (${r.from?.status ?? 'new'} -> ${r.to.status})`);
    for (const r of diff.recovered) console.log(`  RECOVERED  ${r.url} (${r.from.status} -> ${r.to?.status ?? 'removed'})`);
    const rest = diff.changed.filter((c) => !diff.regressions.some((r) => r.url === c.url));
    for (const c of rest) console.log(`  CHANGED    ${c.url} (${c.from.status}/${c.from.httpStatus ?? '-'} -> ${c.to.status}/${c.to.httpStatus ?? '-'})`);
    console.log(`[datasheet-diff] ${diff.regressions.length} regression(s), ${diff.recovered.length} recovered, ${diff.changed.length} changed`);
  }
  if (args.includes('--fail-on-regression') && diff.regressions.length) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /diff-datasheet-audit\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();

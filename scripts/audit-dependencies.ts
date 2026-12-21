#!/usr/bin/env node
/* Dependency vulnerability audit wrappers (hardening 0574, 0575).
 *
 * Parses `npm audit --omit=dev --json` and `cargo audit --json` output into a
 * common severity summary and exits non-zero when a high/critical advisory is
 * found. The CI steps themselves are owned by .github/workflows; this script
 * keeps the parsing/gating logic testable locally.
 *
 * Usage: node --experimental-strip-types scripts/audit-dependencies.ts
 *          [--npm] [--cargo] [--min-severity high] [--json]
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

export type AuditSeverity = 'info' | 'low' | 'moderate' | 'high' | 'critical';

const SEVERITY_RANK: Record<AuditSeverity, number> = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };

export interface DependencyAdvisory {
  ecosystem: 'npm' | 'cargo';
  name: string;
  severity: AuditSeverity;
  title: string;
  url?: string;
  range?: string;
  fixAvailable?: boolean;
}

export interface DependencyAuditSummary {
  total: number;
  bySeverity: Record<AuditSeverity, number>;
  blocking: DependencyAdvisory[];
}

export function normalizeAuditSeverity(value: unknown, fallback: AuditSeverity = 'high'): AuditSeverity {
  const text = String(value ?? '').toLowerCase();
  if (text === 'info' || text === 'low' || text === 'moderate' || text === 'high' || text === 'critical') return text;
  if (text === 'medium') return 'moderate';
  return fallback;
}

function summarize(advisories: DependencyAdvisory[], minSeverity: AuditSeverity): DependencyAuditSummary {
  const bySeverity: Record<AuditSeverity, number> = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 };
  const unique = new Map<string, DependencyAdvisory>();
  for (const advisory of advisories) {
    bySeverity[advisory.severity]++;
    unique.set(`${advisory.ecosystem}:${advisory.name}:${advisory.title}`, advisory);
  }
  const blocking = [...unique.values()].filter((a) => SEVERITY_RANK[a.severity] >= SEVERITY_RANK[minSeverity]);
  return { total: unique.size, bySeverity, blocking };
}

/** Summarize npm audit JSON (v2/v3 `vulnerabilities` map). */
export function summarizeNpmAudit(json: unknown, minSeverity: AuditSeverity = 'high'): DependencyAuditSummary {
  const vulnerabilities = (json as { vulnerabilities?: Record<string, unknown> } | null)?.vulnerabilities ?? {};
  const advisories: DependencyAdvisory[] = [];
  for (const [name, raw] of Object.entries(vulnerabilities)) {
    const entry = raw as { severity?: unknown; via?: unknown; range?: unknown; fixAvailable?: unknown } | null;
    const via = Array.isArray(entry?.via) ? entry.via : [];
    const details = via.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object');
    const titles = details.map((d) => String(d.title ?? '')).filter(Boolean);
    const url = details.map((d) => d.url).find((u): u is string => typeof u === 'string');
    advisories.push({
      ecosystem: 'npm',
      name,
      severity: normalizeAuditSeverity(entry?.severity),
      title: (titles.join('; ') || String(via.find((v) => typeof v === 'string') ?? 'npm advisory')).slice(0, 300),
      ...(url ? { url } : {}),
      ...(typeof entry?.range === 'string' ? { range: entry.range } : {}),
      fixAvailable: Boolean(entry?.fixAvailable)
    });
  }
  return summarize(advisories, minSeverity);
}

/** Summarize cargo audit JSON (`vulnerabilities.list` of RUSTSEC advisories). */
export function summarizeCargoAudit(json: unknown, minSeverity: AuditSeverity = 'high'): DependencyAuditSummary {
  const list = (json as { vulnerabilities?: { list?: unknown } } | null)?.vulnerabilities?.list;
  const advisories: DependencyAdvisory[] = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const item = raw as { advisory?: Record<string, unknown>; package?: Record<string, unknown> } | null;
    const advisory = item?.advisory ?? {};
    const pkg = item?.package ?? {};
    advisories.push({
      ecosystem: 'cargo',
      name: String(pkg.name ?? advisory.package ?? 'unknown'),
      severity: normalizeAuditSeverity(advisory.severity, 'high'),
      title: String(advisory.title ?? advisory.id ?? 'RUSTSEC advisory').slice(0, 300),
      ...(typeof advisory.url === 'string' ? { url: advisory.url } : {})
    });
  }
  return summarize(advisories, minSeverity);
}

interface CommandResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(command: string, args: string[]): CommandResult {
  // The command and args are fixed literals (no user input), so enabling the
  // Windows shell only resolves npm.cmd - it cannot introduce injection.
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    timeout: 120_000,
    maxBuffer: 16 * 1024 * 1024
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error?.message ?? '') };
}

function printSummary(label: string, summary: DependencyAuditSummary): void {
  console.log(`[audit] ${label}: ${summary.total} advisory group(s) - critical=${summary.bySeverity.critical} high=${summary.bySeverity.high} moderate=${summary.bySeverity.moderate} low=${summary.bySeverity.low}`);
  for (const advisory of summary.blocking) {
    console.log(`  BLOCK ${advisory.severity.toUpperCase()} ${advisory.ecosystem} ${advisory.name}: ${advisory.title}${advisory.url ? ` (${advisory.url})` : ''}`);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  const minIdx = args.indexOf('--min-severity');
  const minSeverity = normalizeAuditSeverity(minIdx >= 0 ? args[minIdx + 1] : 'high', 'high');
  const runNpm = args.includes('--npm') || !args.includes('--cargo');
  const runCargo = args.includes('--cargo');
  const json = args.includes('--json');
  let blocking = 0;
  let unavailable = 0;

  if (runNpm) {
    const result = run('npm', ['audit', '--omit=dev', '--json']);
    if (!result.stdout.trim()) {
      console.error(`[audit] npm audit could not run: ${result.stderr.trim().slice(0, 300) || 'no output (offline?)'}`);
      unavailable++;
    } else {
      const summary = summarizeNpmAudit(JSON.parse(result.stdout), minSeverity);
      if (json) console.log(JSON.stringify({ npm: summary }, null, 2));
      else printSummary('npm --omit=dev', summary);
      blocking += summary.blocking.length;
    }
  }

  if (runCargo) {
    const lock = 'crates/sim-core/Cargo.lock';
    if (!existsSync(lock)) {
      console.error(`[audit] cargo audit skipped: ${lock} does not exist (run "cargo generate-lockfile" first)`);
      unavailable++;
    } else {
      const result = run('cargo', ['audit', '--json', '--file', lock]);
      if (!result.stdout.trim()) {
        console.error(`[audit] cargo audit could not run: ${result.stderr.trim().slice(0, 300) || 'cargo-audit not installed'}`);
        unavailable++;
      } else {
        const summary = summarizeCargoAudit(JSON.parse(result.stdout), minSeverity);
        if (json) console.log(JSON.stringify({ cargo: summary }, null, 2));
        else printSummary('cargo', summary);
        blocking += summary.blocking.length;
      }
    }
  }

  if (blocking > 0) {
    console.error(`[audit] FAIL: ${blocking} blocking advisor${blocking === 1 ? 'y' : 'ies'} at or above ${minSeverity}`);
    process.exit(1);
  }
  if (unavailable > 0) {
    console.error('[audit] INCOMPLETE: at least one audit could not run');
    process.exit(2);
  }
  console.log(`[audit] PASS: no ${minSeverity}/critical advisories`);
}

const invokedDirectly = process.argv[1] ? /audit-dependencies\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();

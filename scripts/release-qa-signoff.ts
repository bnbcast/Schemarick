/* Release QA sign-off aggregator (hardening 0900).
 *
 * Collects the pass status of every release gate (unit, E2E, fuzz, visual,
 * security, benchmark) into one auditable record and refuses to sign off while
 * any required gate is missing, failed, pending or skipped without acceptance.
 *
 *   node --experimental-strip-types scripts/release-qa-signoff.ts --template
 *   node --experimental-strip-types scripts/release-qa-signoff.ts release-qa.json
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export const REQUIRED_GATES = ['unit', 'e2e', 'fuzz', 'visual', 'security', 'benchmark'] as const;
export type GateName = (typeof REQUIRED_GATES)[number];
export type GateStatus = 'pass' | 'fail' | 'pending' | 'skip';

export interface GateRecord {
  status: GateStatus;
  /** Link or path to the run log/report that proves the status. */
  evidence?: string;
  /** Required when status is `skip`: why this gate does not apply. */
  reason?: string;
}

export interface SignoffRecord {
  release: string;
  commit: string;
  date: string;
  signedOffBy: string;
  gates: Partial<Record<GateName | string, GateRecord>>;
}

export interface SignoffSummary {
  ok: boolean;
  rows: Array<{ gate: string; status: string; detail: string }>;
  problems: string[];
}

const STATUSES: ReadonlySet<string> = new Set(['pass', 'fail', 'pending', 'skip']);

/** Validate one record and reduce it to a printable gate table. */
export function summarizeSignoff(record: SignoffRecord): SignoffSummary {
  const problems: string[] = [];
  const rows: SignoffSummary['rows'] = [];
  if (!/^v?\d+\.\d+\.\d+/.test(String(record.release ?? ''))) problems.push('release must look like v3.5.2');
  if (!/^[0-9a-f]{7,40}$/.test(String(record.commit ?? ''))) problems.push('commit must be a 7-40 char lowercase git SHA');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.date ?? ''))) problems.push('date must be YYYY-MM-DD');
  if (!String(record.signedOffBy ?? '').trim()) problems.push('signedOffBy is required');
  const gates = record.gates ?? {};
  for (const gate of REQUIRED_GATES) {
    const entry = gates[gate];
    if (!entry) {
      problems.push(`${gate}: missing required gate`);
      rows.push({ gate, status: 'missing', detail: 'no record' });
      continue;
    }
    if (!STATUSES.has(entry.status)) {
      problems.push(`${gate}: invalid status ${String(entry.status)}`);
      rows.push({ gate, status: String(entry.status), detail: 'invalid status' });
      continue;
    }
    const detail = entry.status === 'pass'
      ? (entry.evidence ?? '')
      : entry.status === 'skip'
        ? (entry.reason ?? '')
        : '';
    if (entry.status === 'pass' && !entry.evidence) problems.push(`${gate}: pass requires evidence`);
    if (entry.status === 'skip' && !entry.reason) problems.push(`${gate}: skip requires a reason`);
    if (entry.status !== 'pass') problems.push(`${gate}: ${entry.status} is not a release pass`);
    rows.push({ gate, status: entry.status, detail });
  }
  for (const [gate, entry] of Object.entries(gates)) {
    if (!(REQUIRED_GATES as readonly string[]).includes(gate)) {
      if (!entry || !STATUSES.has(entry.status)) problems.push(`${gate}: extra gate has an invalid status`);
      else rows.push({ gate, status: entry.status, detail: entry.evidence ?? entry.reason ?? '' });
    }
  }
  return { ok: problems.length === 0, rows, problems };
}

export function templateRecord(release = 'v0.0.0'): SignoffRecord {
  const gates: Record<string, GateRecord> = {};
  for (const gate of REQUIRED_GATES) gates[gate] = { status: 'pending', evidence: '' };
  return { release, commit: '0000000', date: new Date().toISOString().slice(0, 10), signedOffBy: '', gates };
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes('--template')) {
    console.log(JSON.stringify(templateRecord(), null, 2));
    return;
  }
  const file = args.find((a) => !a.startsWith('--')) ?? 'release-qa.json';
  const path = join(REPO_ROOT, file);
  if (!existsSync(path)) {
    console.error(`FAIL no ${file} - start from: node --experimental-strip-types scripts/release-qa-signoff.ts --template > ${file}`);
    process.exit(1);
  }
  const record = JSON.parse(readFileSync(path, 'utf8')) as SignoffRecord;
  const summary = summarizeSignoff(record);
  console.log(`Release QA sign-off ${record.release} @ ${record.commit} (${record.date}) by ${record.signedOffBy || '(unsigned)'}`);
  for (const row of summary.rows) console.log(`  ${row.status.toUpperCase().padEnd(7)} ${row.gate.padEnd(10)} ${row.detail}`);
  if (!summary.ok) {
    for (const problem of summary.problems) console.error('FAIL ' + problem);
    console.error(`RELEASE QA FAIL (${summary.problems.length} blocking issue(s))`);
    process.exit(1);
  }
  console.log('RELEASE QA PASS (every required gate is green and evidenced)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/* Flaky-test quarantine policy (hardening 0876).
 *
 * A flaky test may only be quarantined through an entry in tests/quarantine.json with an
 * issue link, an owner and a fix SLA. Nothing is silently skipped:
 *   - --check validates every entry (required fields, issue format, duplicate names, SLA expiry)
 *   - --tap <file> scans a TAP run: a quarantined test that now PASSES is reported as healthy
 *     (remove it), a quarantined FAILURE is reported with its issue, and an expired entry fails.
 *
 *   node --experimental-strip-types scripts/test-quarantine.ts --check
 *   node --experimental-strip-types scripts/test-quarantine.ts --tap test-output.tap
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

export interface QuarantineEntry {
  test: string;
  file: string;
  issue: string;
  owner: string;
  since: string;
  slaDays: number;
  reason: string;
}

export interface QuarantineFile {
  version: 1;
  tests: QuarantineEntry[];
}

export const QUARANTINE_PATH = join(REPO_ROOT, 'tests', 'quarantine.json');
const ISSUE_RE = /^(?:#\d+|https?:\/\/\S+|[A-Z][A-Z0-9]+-\d+)$/;

/** Return human-readable problems; an empty array means the quarantine list is valid. */
export function validateQuarantine(entries: readonly QuarantineEntry[], nowMs = Date.now()): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  entries.forEach((entry, i) => {
    const where = `quarantine[${i}]${entry.test ? ` (${entry.test})` : ''}`;
    for (const field of ['test', 'file', 'issue', 'owner', 'since', 'reason'] as const) {
      if (typeof entry[field] !== 'string' || !entry[field].trim()) problems.push(`${where}: missing ${field}`);
    }
    if (entry.issue && !ISSUE_RE.test(entry.issue)) problems.push(`${where}: issue "${entry.issue}" is not #123, ABC-123 or a URL`);
    if (!Number.isInteger(entry.slaDays) || entry.slaDays <= 0) problems.push(`${where}: slaDays must be a positive integer`);
    const since = Date.parse(entry.since);
    if (Number.isNaN(since)) problems.push(`${where}: since "${entry.since}" is not a date`);
    else if (Number.isInteger(entry.slaDays) && entry.slaDays > 0 && nowMs > since + entry.slaDays * 86_400_000) {
      problems.push(`${where}: fix SLA expired on ${new Date(since + entry.slaDays * 86_400_000).toISOString().slice(0, 10)} - fix or re-triage`);
    }
    if (entry.test) {
      if (seen.has(entry.test)) problems.push(`${where}: duplicate quarantine entry for "${entry.test}"`);
      seen.add(entry.test);
    }
  });
  return problems;
}

export interface TapQuarantineStatus {
  test: string;
  status: 'pass' | 'fail' | 'skip';
  issue: string;
  healthy: boolean;
}

/** Match TAP results against the quarantine list. Only quarantined tests are returned. */
export function scanTapForQuarantined(tap: string, entries: readonly QuarantineEntry[]): TapQuarantineStatus[] {
  const byName = new Map(entries.map((e) => [e.test, e]));
  const out: TapQuarantineStatus[] = [];
  for (const line of tap.split(/\r?\n/)) {
    const m = /^(ok|not ok) \d+ - (.+?)(?:\s+#\s+(SKIP|TODO).*)?$/.exec(line);
    if (!m) continue;
    const name = (m[2] ?? '').trim();
    const entry = byName.get(name);
    if (!entry) continue;
    const status: TapQuarantineStatus['status'] = m[3] === 'SKIP' ? 'skip' : m[1] === 'ok' ? 'pass' : 'fail';
    out.push({ test: name, status, issue: entry.issue, healthy: status === 'pass' });
  }
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const file = existsSync(QUARANTINE_PATH) ? JSON.parse(readFileSync(QUARANTINE_PATH, 'utf8')) as QuarantineFile : { version: 1, tests: [] };
  if (!Array.isArray(file.tests)) { console.error('FAIL quarantine.json has no tests array'); process.exit(1); }
  const problems = validateQuarantine(file.tests);
  if (args.includes('--check')) {
    for (const p of problems) console.error('FAIL ' + p);
    if (problems.length) process.exit(1);
    console.log(`QUARANTINE OK (${file.tests.length} entr${file.tests.length === 1 ? 'y' : 'ies'})`);
    return;
  }
  const tapIndex = args.indexOf('--tap');
  const tapFile = tapIndex >= 0 ? args[tapIndex + 1] : undefined;
  if (tapFile !== undefined) {
    const results = scanTapForQuarantined(readFileSync(tapFile, 'utf8'), file.tests);
    for (const r of results) {
      console.log(`${r.status.toUpperCase().padEnd(5)} ${r.test} [${r.issue}]${r.healthy ? ' - passing again: remove from quarantine' : ''}`);
    }
    if (!results.length) console.log('no quarantined tests appeared in the TAP run');
    if (problems.length) { for (const p of problems) console.error('FAIL ' + p); process.exit(1); }
    return;
  }
  console.error('usage: test-quarantine.ts --check | --tap <tap-file>');
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

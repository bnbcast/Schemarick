/* Slow-test reporter (hardening 0899): flags unit tests that take longer than a
 * budget so developer feedback loops stay fast. Accepts TAP (node --test default)
 * or JSON-lines (node --test-reporter=json) from a file or stdin.
 *
 *   node --experimental-strip-types scripts/test-slow-report.ts [tap-file]
 *     [--threshold=2000] [--fail]
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface TestDuration {
  name: string;
  durationMs: number;
  file?: string;
  status?: 'pass' | 'fail';
}

/** Parse TAP subtests and/or node JSON-lines reporter output into test durations. */
export function parseDurations(text: string): TestDuration[] {
  const out: TestDuration[] = [];
  const seen = new Set<string>();
  const push = (entry: TestDuration) => {
    const key = `${entry.file ?? ''}|${entry.name}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  };
  // JSON-lines reporter (node --test-reporter=json).
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    try {
      const obj = JSON.parse(trimmed) as { type?: string; data?: { name?: string; duration_ms?: number; file?: string } };
      if (!obj.type || !obj.type.startsWith('test:') || !obj.data) continue;
      const { name, duration_ms: duration, file } = obj.data;
      if (typeof name !== 'string' || typeof duration !== 'number') continue;
      const status = obj.type === 'test:pass' ? 'pass' as const : obj.type === 'test:fail' ? 'fail' as const : undefined;
      push({ name, durationMs: duration, ...(file !== undefined ? { file } : {}), ...(status !== undefined ? { status } : {}) });
    } catch {
      /* not a JSON line */
    }
  }
  // TAP: a test line followed by an indented YAML block containing duration_ms.
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^(ok|not ok) \d+ - (.+?)(?:\s+#\s+(SKIP|TODO).*)?$/.exec(lines[i] ?? '');
    if (!m) continue;
    for (let j = i + 1; j < Math.min(lines.length, i + 14); j++) {
      const nextLine = lines[j] ?? '';
      if (/^(ok|not ok) \d+ - /.test(nextLine)) break;
      const d = /^\s+duration_ms:\s*([\d.]+)/.exec(nextLine);
      if (d) {
        push({ name: (m[2] ?? '').trim(), durationMs: Number(d[1] ?? 0), status: m[1] === 'ok' ? 'pass' : 'fail' });
        break;
      }
    }
  }
  return out;
}

export function slowTests(durations: readonly TestDuration[], thresholdMs = 2000): TestDuration[] {
  return durations.filter((d) => d.durationMs > thresholdMs).sort((a, b) => b.durationMs - a.durationMs || a.name.localeCompare(b.name));
}

function main(): void {
  const args = process.argv.slice(2);
  const thresholdArg = args.find((a) => a.startsWith('--threshold='));
  const threshold = thresholdArg ? Number(thresholdArg.split('=')[1]) : 2000;
  const fail = args.includes('--fail');
  const file = args.find((a) => !a.startsWith('--'));
  const text = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8');
  const durations = parseDurations(text);
  const slow = slowTests(durations, Number.isFinite(threshold) ? threshold : 2000);
  console.log(`test-slow-report: parsed ${durations.length} durations, ${slow.length} over ${threshold} ms`);
  for (const s of slow) console.log(`SLOW ${s.durationMs.toFixed(0).padStart(8)} ms  ${s.name}${s.file ? `  (${s.file})` : ''}`);
  if (fail && slow.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

/* Domain 18: test-quality tooling.
 * 0875 flake-avoidance helpers, 0876 quarantine policy, 0882 XSS regressions,
 * 0883 performance benchmarks, 0887 fast/slow split, 0899 slow-test reporter,
 * plus a console-noise guard for the pure modules exercised here. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CircuitInstance, ComponentDef } from '../src/types/schemarick.d.ts';
import { esc } from '../src/shared.ts';
import { sanitizeSvg } from '../src/studio/interop-xml.ts';
import { sanitizeSvgArtwork } from '../src/studio/svg-art.ts';
import { sanitizeFiles, sanitizeParams, validateSharePayload } from '../src/studio/share.ts';
import { escapeCsvCell } from '../src/studio/industrial-engine.ts';
import { codeHTML, parseEngValue } from '../src/studio/helpers.ts';
import { buildZip } from '../src/studio/zip.ts';
import { exportBomCsv, exportGerber, type LogicFmtLike } from '../src/studio/schematic.ts';
import { parseDurations, slowTests } from '../scripts/test-slow-report.ts';
import { checkWorkflowSplit, splitTestFiles } from '../scripts/test-split.ts';
import { validateQuarantine, scanTapForQuarantined, type QuarantineEntry } from '../scripts/test-quarantine.ts';
import {
  captureConsole,
  makeTempDir,
  cleanupTempDir,
  REPO_ROOT,
  scanForSleeps,
  waitFor,
  writeTree
} from './domain18-helpers.ts';

/* ------------------------------------------------------------------ *
 * 0875: flake avoidance - deterministic waits, no arbitrary sleeps   *
 * ------------------------------------------------------------------ */

test('0875: waitFor polls deterministic event-loop turns and the scanner bans arbitrary sleeps', async () => {
  let turns = 0;
  await waitFor(() => ++turns >= 3, { timeoutMs: 1000, label: 'three turns' });
  assert.equal(turns, 3);
  await assert.rejects(waitFor(() => false, { timeoutMs: 20, label: 'never' }), /waitFor timed out: never/);

  const badSnippets = [
    'await new Promise((resolve) => set' + 'Timeout(resolve, 500));',
    'await sle' + 'ep(250);',
    'set' + 'Timeout(done, 100);'
  ];
  for (const snippet of badSnippets) assert.ok(scanForSleeps(snippet).length > 0, `scanner should flag: ${snippet}`);
  assert.deepEqual(scanForSleeps('await waitFor(() => ready);'), []);
  // The real suite is scanned too. A sleep may only remain when it is explicitly
  // recorded here (quarantine-style: never silently ignored) and stale entries fail.
  const KNOWN_SLEEPS = new Map<string, string>([
    ['persistence-multitab.test.ts', 'pre-existing setTimeout(0) for a lock microtask; owned by the persistence worker (not Domain 18)'],
    ['domain1-dialogs-async-flags.test.ts', 'pre-existing 50 ms setTimeout inside an abortable() fixture; owned by the dialogs worker (not Domain 18)']
  ]);
  const files = readdirSync(join(REPO_ROOT, 'tests')).filter((f) => f.endsWith('.test.ts'));
  const offenders = new Map<string, string[]>();
  for (const file of files) {
    const hits = scanForSleeps(readFileSync(join(REPO_ROOT, 'tests', file), 'utf8'));
    if (hits.length) offenders.set(file, hits);
  }
  for (const [file, hits] of offenders) {
    assert.ok(KNOWN_SLEEPS.has(file), `undocumented arbitrary sleep in ${file}: ${hits.join(' | ')}`);
    console.log(`known sleep ${file}: ${KNOWN_SLEEPS.get(file)}`);
  }
  for (const file of KNOWN_SLEEPS.keys()) {
    assert.ok(offenders.has(file), `stale KNOWN_SLEEPS entry: ${file} no longer sleeps - remove it`);
  }
});

/* ------------------------------------------------------------------ *
 * 0876: quarantine policy                                            *
 * ------------------------------------------------------------------ */

const validEntry: QuarantineEntry = {
  test: 'flaky example',
  file: 'tests/example.test.ts',
  issue: '#123',
  owner: 'domain-18',
  since: '2026-12-01',
  slaDays: 30,
  reason: 'times out under load'
};

test('0876: quarantine entries require an issue, owner and unexpired SLA; TAP scan surfaces them', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.deepEqual(validateQuarantine([validEntry], now), []);
  assert.ok(validateQuarantine([{ ...validEntry, issue: '' }], now).some((p) => /missing issue/.test(p)));
  assert.ok(validateQuarantine([{ ...validEntry, issue: 'no-issue' }], now).some((p) => /not #123/.test(p)));
  assert.ok(validateQuarantine([{ ...validEntry, slaDays: 0 }], now).some((p) => /slaDays/.test(p)));
  assert.ok(validateQuarantine([{ ...validEntry, since: '2026-01-01', slaDays: 10 }], now).some((p) => /SLA expired/.test(p)));
  assert.ok(validateQuarantine([validEntry, validEntry], now).some((p) => /duplicate/.test(p)));

  const tap = [
    'ok 1 - flaky example',
    'not ok 2 - flaky example',
    'ok 3 - stable test',
    'ok 4 - skipped example # SKIP'
  ].join('\n');
  const results = scanTapForQuarantined(tap, [validEntry, { ...validEntry, test: 'skipped example' }]);
  assert.equal(results.length, 3);
  assert.deepEqual(results.map((r) => `${r.test}:${r.status}`), ['flaky example:pass', 'flaky example:fail', 'skipped example:skip']);
  assert.equal(results[0]?.healthy, true, 'a passing quarantined test is flagged for removal');

  const real = JSON.parse(readFileSync(join(REPO_ROOT, 'tests/quarantine.json'), 'utf8')) as { tests: QuarantineEntry[] };
  assert.deepEqual(real.tests, [], 'quarantine list is empty - no known flaky tests');
  assert.deepEqual(validateQuarantine(real.tests, now), []);
});

/* ------------------------------------------------------------------ *
 * 0882: security regression - XSS through existing sanitizers        *
 * ------------------------------------------------------------------ */

const XSS_PAYLOADS = [
  '<script>alert(1)</script>',
  '" onmouseover="alert(1)',
  "'><img src=x onerror=alert(1)>",
  'javascript:alert(1)',
  '<svg/onload=alert(1)>',
  '"><iframe srcdoc="<script>alert(1)</script>">',
  '${alert(1)}',
  '{{constructor.constructor("alert(1)")()}}'
];

test('0882: HTML/CSV/SVG sanitizers neutralize script, event-handler and formula payloads', () => {
  for (const payload of XSS_PAYLOADS) {
    const escaped = esc(payload);
    assert.ok(!/<\s*(script|img|svg|iframe)\b/i.test(escaped), `esc left a tag for ${payload}`);
    assert.ok(!/["']/.test(escaped), `esc left a quote for ${payload}`);

    const svg = sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg">${payload}</svg>`);
    assert.ok(!/<\s*(script|iframe|foreignObject)\b/i.test(svg.svg), `sanitizeSvg left a tag for ${payload}`);
    assert.ok(!/<[^>]*\son[a-z]+\s*=/i.test(svg.svg), `sanitizeSvg left an event handler for ${payload}`);
    assert.ok(!/<[^>]*javascript\s*:/i.test(svg.svg), `sanitizeSvg left javascript: for ${payload}`);

    const art = sanitizeSvgArtwork(`<svg xmlns="http://www.w3.org/2000/svg"><text>${payload}</text></svg>`);
    assert.ok(!/<\s*(script|iframe|foreignObject)\b/i.test(art), `svg-art left a tag for ${payload}`);
    assert.ok(!/<[^>]*\son[a-z]+\s*=/i.test(art), `svg-art left an event handler for ${payload}`);

    const csv = escapeCsvCell(payload);
    if (/^[=+@\-]/.test(payload)) assert.ok(csv.startsWith("'"), `CSV formula not neutralized: ${csv}`);
  }
  assert.match(escapeCsvCell('=cmd|calc'), /^'=/, 'CSV formula injection is neutralized');
  assert.match(escapeCsvCell('@SUM(A1)'), /^'@/);
  assert.match(escapeCsvCell('+1'), /^'\+/);
  assert.match(escapeCsvCell('-1'), /^'-/);

  const params = sanitizeParams({
    __proto__: { polluted: true },
    constructor: 'x',
    colorHex: 'url(javascript:alert(1))',
    hue: 999,
    ok: 'fine'
  } as unknown);
  assert.equal(Object.prototype.hasOwnProperty.call(params, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(params, 'constructor'), false);
  assert.equal(params.colorHex, undefined, 'invalid colors are dropped');
  assert.equal(params.hue, 360, 'hue is clamped');
  assert.equal(params.ok, 'fine');

  assert.deepEqual(sanitizeFiles({ '../x.ino': 'a', 'x.ino': 'b', 'C:\\y.ino': 'c' }), { 'x.ino': 'b' });
  const protoPayload = JSON.parse('{"__proto__":{"polluted":true}}') as unknown;
  assert.equal(validateSharePayload(protoPayload).ok, false);
  assert.equal(({} as { polluted?: boolean }).polluted, undefined, 'global prototype untouched');
});

/* ------------------------------------------------------------------ *
 * 0883: performance benchmarks with stable thresholds                *
 * ------------------------------------------------------------------ */

function medianMs(fn: () => void, runs = 7): number {
  fn(); // warm-up
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)] ?? 0;
}

test('0883: hot pure paths stay far below their regression ceilings', () => {
  const def: ComponentDef = {
    slug: 'r-1k',
    name: 'Resistor',
    cat: 'Passive Components',
    pins: [{ id: '1', name: '1', type: 'passive' }, { id: '2', name: '2', type: 'passive' }],
    sim: { behavior: 'resistor' }
  };
  const bySlug = new Map([[def.slug, def]]);
  const instances: CircuitInstance[] = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, k: `R${i}`, slug: 'r-1k', x: i * 4, y: (i % 10) * 4, params: { ohms: 1000 } }));
  const bomInstances: CircuitInstance[] = Array.from({ length: 500 }, (_, i) => ({ id: `b${i}`, k: `R${i}`, slug: 'r-1k', x: i, y: 0, params: { ohms: 1000 + (i % 5) } }));
  const fmt: LogicFmtLike = { fmtOhms: (o) => `${o}Ω`, fmtFarad: (f) => `${f}F`, fmtHenry: (h) => `${h}H` };
  const entries = Array.from({ length: 100 }, (_, i) => ({ name: `layer-${i}.gbr`, content: 'X'.repeat(1024) }));

  const zipMs = medianMs(() => { buildZip(entries); });
  const gerberMs = medianMs(() => { exportGerber(instances, [], bySlug, null); });
  const bomMs = medianMs(() => { exportBomCsv(bomInstances, bySlug, fmt); });
  const parseMs = medianMs(() => { for (let i = 0; i < 10_000; i++) parseEngValue(`${i % 1000}k${i % 10}`); });
  const csvMs = medianMs(() => { for (let i = 0; i < 10_000; i++) escapeCsvCell(`=SUM(A${i}),"x"`); });

  console.log(`benchmarks (median ms): zip100=${zipMs.toFixed(2)} gerber100=${gerberMs.toFixed(2)} bom500=${bomMs.toFixed(2)} parse10k=${parseMs.toFixed(2)} csv10k=${csvMs.toFixed(2)}`);
  assert.ok(zipMs < 500, `zip median ${zipMs} ms`);
  assert.ok(gerberMs < 1000, `gerber median ${gerberMs} ms`);
  assert.ok(bomMs < 500, `bom median ${bomMs} ms`);
  assert.ok(parseMs < 500, `parseEngValue median ${parseMs} ms`);
  assert.ok(csvMs < 500, `escapeCsvCell median ${csvMs} ms`);
});

/* ------------------------------------------------------------------ *
 * 0887: fast/slow split                                              *
 * ------------------------------------------------------------------ */

test('0887: test files split into fast/slow buckets and CI keeps the two schedules', () => {
  const split = splitTestFiles(['smoke.ts', 'domain18-exporters.test.ts', 'domain18-soak.test.ts', 'domain18-fuzz.test.ts', 'pcb-geometry-stress.test.ts', 'perf-hardening.test.ts', 'e2e-studio.spec.ts']);
  assert.deepEqual(split.fast, ['domain18-exporters.test.ts', 'smoke.ts']);
  assert.deepEqual(split.slow, ['domain18-fuzz.test.ts', 'domain18-soak.test.ts', 'e2e-studio.spec.ts', 'pcb-geometry-stress.test.ts', 'perf-hardening.test.ts']);

  const ci = readFileSync(join(REPO_ROOT, '.github/workflows/ci.yml'), 'utf8');
  const nightly = readFileSync(join(REPO_ROOT, '.github/workflows/nightly.yml'), 'utf8');
  assert.deepEqual(checkWorkflowSplit(ci, nightly), []);
  const problems = checkWorkflowSplit(ci.replace('npm run test:unit', 'true'), nightly.replace('cron:', 'never:'));
  assert.ok(problems.some((p) => /test:unit/.test(p)));
  assert.ok(problems.some((p) => /cron/.test(p)));
});

/* ------------------------------------------------------------------ *
 * 0899: slow-test reporter                                           *
 * ------------------------------------------------------------------ */

test('0899: slow-test reporter parses TAP and JSON-lines durations and flags the budget', () => {
  const tap = [
    'ok 1 - fast one',
    '  ---',
    '  duration_ms: 12.5',
    '  ...',
    'not ok 2 - slow one',
    '  ---',
    '  duration_ms: 2500',
    '  ...',
    'ok 3 - medium one',
    '  ---',
    '  duration_ms: 1999',
    '  ...'
  ].join('\n');
  const tapDurations = parseDurations(tap);
  assert.deepEqual(tapDurations.map((d) => d.name), ['fast one', 'slow one', 'medium one']);
  assert.deepEqual(slowTests(tapDurations, 2000).map((d) => d.name), ['slow one']);

  const json = [
    JSON.stringify({ type: 'test:pass', data: { name: 'json fast', duration_ms: 5 } }),
    JSON.stringify({ type: 'test:fail', data: { name: 'json slow', duration_ms: 9000 } }),
    'not json'
  ].join('\n');
  const jsonDurations = parseDurations(json);
  assert.deepEqual(jsonDurations.map((d) => [d.name, d.status]), [['json fast', 'pass'], ['json slow', 'fail']]);
  assert.deepEqual(slowTests(jsonDurations, 2000).map((d) => d.name), ['json slow']);
});

/* ------------------------------------------------------------------ *
 * Console-noise guard                                                *
 * ------------------------------------------------------------------ */

test('console-noise guard: pure domain-18 modules emit no unexpected console output', () => {
  const clean = captureConsole(() => {
    esc('<x>');
    sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
    sanitizeSvgArtwork('<svg><circle r="1"/></svg>');
    escapeCsvCell('=1+1');
    parseEngValue('4k7');
    codeHTML('const a = 1 < 2;');
  });
  assert.deepEqual(clean.errors, []);
  assert.deepEqual(clean.warnings, []);

  const noisy = captureConsole(() => { console.error('boom'); console.warn('careful'); return 42; });
  assert.equal(noisy.value, 42);
  assert.deepEqual(noisy.errors, ['boom']);
  assert.deepEqual(noisy.warnings, ['careful'], 'the guard really captures noise');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* 0080: deterministic engines must never read wall-clock time or entropy directly.
 * Allowed exceptions are explicitly listed with a reason; anything else fails. */

const DETERMINISTIC_ENGINES = [
  'src/studio/pcb-autoroute.ts',
  'src/studio/zip.ts',
  'src/studio/industrial-engine.ts',
  'src/studio/collab-tools.ts',
  'src/studio/git-vcs.ts',
  'src/studio/git-vcs-conflicts.ts',
  'src/studio/drc-checks.ts',
  'src/studio/drc-rules.ts',
  'src/studio/pcb-geometry-nm.ts',
  'src/studio/pcb-geometry-polygon.ts'
];

const ALLOWED: Array<{ file: string; pattern: RegExp; reason: string }> = [
  {
    file: 'src/studio/collab-tools.ts',
    pattern: /this\.now = options\.now \?\? \(\(\) => Date\.now\(\)\);/,
    reason: 'HLC clock is injectable; Date.now is only the production default'
  },
  {
    file: 'src/studio/git-vcs-conflicts.ts',
    pattern: /constructor\(cooldownMs: number = 750, now: \(\) => number = \(\) => Date\.now\(\)\)/,
    reason: 'DuplicateActionGuard cooldown clock is injectable; Date.now is only the production default'
  }
];

const FORBIDDEN = /\b(?:Date\.now|Math\.random)\s*\(/;

test('deterministic engines never call Date.now() or Math.random() directly', () => {
  const offenders: string[] = [];
  for (const file of DETERMINISTIC_ENGINES) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (!FORBIDDEN.test(line)) return;
      const allowed = ALLOWED.some((a) => a.file === file && a.pattern.test(line.trim()));
      if (!allowed) offenders.push(`${file}:${idx + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(offenders, [], 'non-deterministic calls found in deterministic engines:\n' + offenders.join('\n'));
});

test('every allowlisted exception still exists (stale entries must be removed)', () => {
  for (const a of ALLOWED) {
    const lines = readFileSync(a.file, 'utf8').split('\n');
    assert.ok(lines.some((l) => a.pattern.test(l.trim())), `stale allowlist entry for ${a.file} (${a.reason})`);
  }
});

/* 0082: EDA/SPICE/Gerber/CSV output must always use ASCII "." decimals, never the host locale. */
const EDA_OUTPUT_FILES = [
  'src/studio/eda-format-tools.ts',
  'src/studio/pcb-export-helpers.ts',
  'src/studio/industrial-engine.ts',
  'src/studio/zip.ts',
  'src/studio/interop-data.ts',
  'src/studio/interop-sexpr.ts'
];
const LOCALE_SENSITIVE = /\btoLocale(?:String|UpperCase|LowerCase)\s*\(/;

test('EDA exporters never format numbers or identifiers with the host locale', () => {
  for (const file of EDA_OUTPUT_FILES) {
    readFileSync(file, 'utf8').split('\n').forEach((line, idx) => {
      assert.equal(LOCALE_SENSITIVE.test(line), false, `${file}:${idx + 1} uses a locale-sensitive API: ${line.trim().slice(0, 120)}`);
    });
  }
});

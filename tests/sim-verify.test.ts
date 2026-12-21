import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  clampForDisplay,
  waveformToCsv,
  SolverVerificationReport,
  buildSolverVerificationReport
} from '../src/studio/sim-verify.ts';
import { solverVerificationArtifacts, verificationStepSummary } from '../scripts/solver-verification-report.ts';

/* 0163 ---------------------------------------------------------------- */
test('0163 display clamping flags off-scale and divergent values instead of hiding them', () => {
  const inRange = clampForDisplay(3.3, { min: 0, max: 5 }, { unit: 'V' });
  assert.equal(inRange.clamped, false);
  assert.equal(inRange.divergent, false);
  assert.match(inRange.text, /3\.3/);
  assert.equal(inRange.value, 3.3);

  const off = clampForDisplay(12, { min: 0, max: 10 }, { unit: 'V' });
  assert.equal(off.clamped, true);
  assert.equal(off.divergent, false);
  assert.equal(off.value, 10, 'plotted value is clamped to the range');
  assert.match(off.text, /off-scale/);
  assert.match(off.text, /12/);

  const wild = clampForDisplay(1e6, { min: 0, max: 10 }, { unit: 'V' });
  assert.equal(wild.divergent, true);
  assert.match(wild.text, /diverged/);
  assert.equal(wild.value, 10);

  const nan = clampForDisplay(NaN, { min: -1, max: 1 }, { unit: 'A' });
  assert.equal(nan.divergent, true);
  assert.match(nan.text, /NaN/);
  assert.match(nan.text, /diverged/);

  const inf = clampForDisplay(-Infinity, { min: -1, max: 1 });
  assert.equal(inf.divergent, true);
  assert.match(inf.text, /∞/);

  const neg = clampForDisplay(-5, { min: 0, max: 10 });
  assert.equal(neg.clamped, true);
  assert.equal(neg.value, 0);
  assert.match(neg.text, /^</);
});

/* 0191 ---------------------------------------------------------------- */
test('0191 CSV export carries ISO units, precision and a solver/tolerance metadata header', () => {
  const csv = waveformToCsv(
    [
      { name: 'time', unit: 's', values: [0, 1e-6, 2e-6] },
      { name: 'v(out)', unit: 'V', values: [0, 1.5, NaN] },
      { name: 'i(R1)', unit: 'A', values: [0, -1.5e-3, Infinity] }
    ],
    { solver: 'mna', timestepSec: 1e-6, reltol: 1e-3, abstol: 1e-12, vntol: 1e-6, maxStep: 1e-4, integration: 'trapezoidal', temperatureC: 27 },
    { precision: 6 }
  );
  const lines = csv.split('\n');
  assert.equal(lines[0], '# Schemarick waveform export');
  assert.ok(lines.some((l) => l === '# solver=mna'));
  assert.ok(lines.some((l) => /^# timestep_s=1\.000000e-6$/.test(l)));
  assert.ok(lines.some((l) => /^# reltol=1\.000000e-3$/.test(l)));
  assert.ok(lines.some((l) => /^# max_step_s=1\.000000e-4$/.test(l)));
  assert.ok(lines.some((l) => l === '# integration=trapezoidal'));
  assert.ok(lines.some((l) => /^# points=3$/.test(l)));
  const header = lines.find((l) => l.startsWith('time ['))!;
  assert.equal(header, 'time [s],v(out) [V],i(R1) [A]');
  const data = lines.slice(lines.indexOf(header) + 1);
  assert.equal(data.length, 3);
  assert.match(data[2] ?? '', /NaN/);
  assert.match(data[2] ?? '', /Inf/);
  assert.match(data[1] ?? '', /1\.50000/, 'fixed precision');

  const truncated = waveformToCsv([
    { name: 'a', unit: 'V', values: [1, 2, 3] },
    { name: 'b', unit: 'A', values: [1] }
  ]);
  assert.ok(truncated.includes('# warning=columns had different lengths'));
  assert.equal(truncated.split('\n').filter((l) => !l.startsWith('#')).length, 2);
  assert.throws(() => waveformToCsv([]), /no columns/);
  assert.match(waveformToCsv([{ name: 'v', unit: 'V', values: [0.000123456] }], {}, { precision: 3 }), /0\.000123/);
});

/* 0200 report content -------------------------------------------------- */
test('0200 solver verification report records analytical cases with tolerances', () => {
  const report = new SolverVerificationReport();
  report.add({ id: 'A', name: 'passing', expected: 10, actual: 10.001, tolerance: 1e-3, unit: 'V' });
  report.add({ id: 'B', name: 'failing', expected: 10, actual: 11, tolerance: 1e-3, unit: 'V' });
  report.add({ id: 'C', name: 'absolute', expected: 0, actual: 1e-7, tolerance: 1e-6, absolute: true });
  const s = report.summary();
  assert.equal(s.total, 3);
  assert.equal(s.passed, 2);
  assert.equal(s.failed, 1);
  assert.ok(Math.abs(s.passRate - 2 / 3) < 1e-12);
  const md = report.toMarkdown();
  assert.match(md, /# Solver verification report/);
  assert.match(md, /\| A \| passing .*\| PASS \|/);
  assert.match(md, /\| B \| failing .*\| FAIL \|/);
  const csv = report.toCsv().split('\n');
  assert.equal(csv[0], 'id,name,domain,expected,actual,tolerance,absolute,unit,error,passed');
  assert.equal(csv.length, 4);
  assert.ok(csv[2]?.endsWith(',0'));

  const built = buildSolverVerificationReport();
  const summary = built.summary();
  assert.ok(summary.total >= 8, `report has ${summary.total} cases`);
  assert.equal(summary.failed, 0, built.toMarkdown());
  assert.equal(summary.passRate, 1);
  const ids = built.results().map((r) => r.id);
  for (const id of ['R-DIV', 'I-R', 'VCVS', 'RC-τ', 'RL-τ', 'AC-DB', 'P-SIN', 'LU']) assert.ok(ids.includes(id), `missing ${id}`);
});

test('0200 solver verification report is published on every release', () => {
  const artifacts = solverVerificationArtifacts();
  assert.equal(artifacts.ok, true);
  assert.ok(artifacts.total >= 8, `report has ${artifacts.total} cases`);
  assert.equal(artifacts.failed, 0);
  assert.match(artifacts.markdown, /# Solver verification report/);
  assert.equal(artifacts.csv.split('\n')[0], 'id,name,domain,expected,actual,tolerance,absolute,unit,error,passed');
  const summary = verificationStepSummary(artifacts);
  assert.match(summary, /## Solver verification report/);
  assert.match(summary, /Status: PASS/);
  assert.match(verificationStepSummary({ ...artifacts, ok: false, failed: 1 }), /Status: FAIL/);

  const deploy = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(deploy, /run: npm run verify:solver/, 'release pipeline runs the report');
  assert.match(deploy, /name: solver-verification-report/, 'report is uploaded as an artifact');
});

/* Domain 18: external CLI validation of generated fabrication outputs (0894).
 * gerbv/kicad-cli are not installed here, so the suite proves the generated
 * artifacts are internally valid and that the external gate degrades honestly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGerberLayer } from '../src/studio/export-gerber.ts';
import {
  buildValidationArtifacts,
  detectTools,
  summarizeValidation,
  type ValidationResult
} from '../scripts/check-export-validators.ts';
import { runNode } from './domain18-helpers.ts';

test('0894: generated Gerber layers pass the internal structural validator', () => {
  const artifacts = buildValidationArtifacts();
  assert.ok(artifacts.has('validator-F_Cu.gbr'));
  assert.ok(artifacts.has('validator-Edge_Cuts.gko'));
  assert.ok(artifacts.has('validator-F_Paste.gtp'));
  assert.match(artifacts.get('validator-PTH.drl') ?? '', /^M48\nMETRIC,TZ\n/);
  for (const [name, content] of artifacts) {
    if (!/\.(gbr|gko|gtp)$/.test(name)) continue;
    const report = validateGerberLayer(content);
    assert.equal(report.ok, true, `${name}: ${report.errors.join('; ')}`);
  }
});

test('0894: tool detection and result folding distinguish pass, fail and missing tools', () => {
  assert.deepEqual(detectTools((cmd) => cmd === 'gerbv'), ['gerbv']);
  assert.deepEqual(detectTools(() => false), []);
  const results: ValidationResult[] = [
    { tool: 'gerbv', artifact: 'a.gbr', ok: true, detail: '<svg 500 bytes>' },
    { tool: 'gerbv', artifact: 'b.drl', ok: false, detail: 'exit 1: parse error' }
  ];
  const summary = summarizeValidation(results);
  assert.equal(summary.ok, false);
  assert.equal(summary.passes.length, 1);
  assert.deepEqual(summary.problems, ['gerbv b.drl: exit 1: parse error']);
});

test('0894: without installed validators the gate skips, and --require=gerbv fails instead', () => {
  const plain = runNode('scripts/check-export-validators.ts');
  if (/EXTERNAL VALIDATORS SKIP/.test(plain.combined)) {
    assert.equal(plain.status, 0);
    const required = runNode('scripts/check-export-validators.ts', ['--require=gerbv']);
    assert.equal(required.status, 1, required.combined);
  } else {
    assert.equal(plain.status, 0, plain.combined);
  }
});

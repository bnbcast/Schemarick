/* Domain 18: release QA sign-off aggregation (0900). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REQUIRED_GATES, summarizeSignoff, templateRecord, type SignoffRecord } from '../scripts/release-qa-signoff.ts';
import { REPO_ROOT, runNode } from './domain18-helpers.ts';

const green: SignoffRecord = {
  release: 'v3.5.2',
  commit: '83516ef',
  date: '2026-12-21',
  signedOffBy: 'release-manager',
  gates: Object.fromEntries(REQUIRED_GATES.map((gate) => [gate, { status: 'pass', evidence: `artifacts/${gate}.log` }]))
};

test('0900: a fully green, evidenced record signs off and lists every gate', () => {
  const summary = summarizeSignoff(green);
  assert.deepEqual(summary.problems, []);
  assert.equal(summary.ok, true);
  assert.deepEqual(summary.rows.map((r) => r.gate), [...REQUIRED_GATES]);
  assert.ok(summary.rows.every((r) => r.status === 'pass'));
});

test('0900: the template is unsigned and every incomplete or unevidenced gate blocks', () => {
  const template = summarizeSignoff(templateRecord('v9.9.9'));
  assert.equal(template.ok, false);
  assert.ok(template.problems.some((p) => /signedOffBy/.test(p)));
  assert.ok(template.problems.some((p) => /unit: pending/.test(p)));

  const broken: SignoffRecord = {
    release: 'nope',
    commit: 'XYZ',
    date: '21-12-2026',
    signedOffBy: '',
    gates: {
      unit: { status: 'pass' },
      e2e: { status: 'skip' },
      fuzz: { status: 'fail', evidence: 'log' },
      visual: { status: 'exploded' as never, evidence: 'log' },
      security: { status: 'pass', evidence: 'scan.log' }
    }
  };
  const summary = summarizeSignoff(broken);
  assert.equal(summary.ok, false);
  for (const pattern of [/release must look like/, /commit must be/, /date must be/, /signedOffBy/, /unit: pass requires evidence/, /e2e: skip requires a reason/, /e2e: skip is not a release pass/, /fuzz: fail is not a release pass/, /visual: invalid status/, /benchmark: missing required gate/]) {
    assert.ok(summary.problems.some((p) => pattern.test(p)), `expected ${String(pattern)} in:\n${summary.problems.join('\n')}`);
  }
});

test('0900: extra gates are validated but not required, and the CLI emits a template', () => {
  const withExtra: SignoffRecord = { ...green, gates: { ...green.gates, rust: { status: 'pass', evidence: 'rust.log' } } };
  assert.deepEqual(summarizeSignoff(withExtra).problems, []);
  const badExtra: SignoffRecord = { ...green, gates: { ...green.gates, rust: { status: 'whatever' as never } } };
  assert.ok(summarizeSignoff(badExtra).problems.some((p) => /rust: extra gate has an invalid status/.test(p)));

  const run = runNode('scripts/release-qa-signoff.ts', ['--template']);
  assert.equal(run.status, 0, run.combined);
  const template = JSON.parse(run.stdout) as SignoffRecord;
  assert.deepEqual(Object.keys(template.gates).sort(), [...REQUIRED_GATES].sort());

  const doc = readFileSync(join(REPO_ROOT, 'docs', 'guides', 'RELEASE-QA.md'), 'utf8');
  for (const gate of REQUIRED_GATES) assert.match(doc, new RegExp('`' + gate + '`'));
});

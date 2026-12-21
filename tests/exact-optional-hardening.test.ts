/* Regression tests for the exactOptionalPropertyTypes hardening pass (item 0053). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPartEdits } from '../src/studio/library-supply-chain.ts';

test('0053 applyPartEdits removes a field when an accepted change is null', () => {
  const parts = [{ slug: 'r1', fields: { MPN: 'R-1', Supplier: 'Acme' } }];
  const preview = {
    changes: [{ slug: 'r1', field: 'MPN' as const, from: 'R-1', to: null }],
    errors: [],
    unchanged: 0,
    missing: []
  };
  const next = applyPartEdits(parts, preview);
  const updated = next[0];
  assert.ok(updated);
  assert.equal(updated.fields.MPN, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(updated.fields, 'MPN'), false);
  assert.equal(updated.fields.Supplier, 'Acme');
  // The source record is copied, never mutated.
  assert.equal(parts[0]?.fields.MPN, 'R-1');
});

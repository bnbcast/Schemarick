import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCircuitDocument, circuitIntegrityReport, repairCircuitDocument,
  mergeCircuitDocuments, pasteCircuitFragment, deleteCircuitInstances,
  cutCircuitInstances, swapCircuitInstance,
  type CircuitDocumentRecord, type OperationError
} from '../src/studio/project-operations.ts';
import { SelectionStore } from '../src/studio/selection-state.ts';
import { parseEntityId } from '../src/studio/entity-ids.ts';

type OpResult<T> = { ok: true; value: T } | { ok: false; error: OperationError };

function mustOk<T>(result: OpResult<T>): T {
  if (!result.ok) assert.fail(`expected success, got ${result.error.code}: ${result.error.message}`);
  return result.value;
}

function mustErr<T>(result: OpResult<T>): OperationError {
  if (result.ok) assert.fail('expected an error result');
  return result.error;
}

function baseDocument(): CircuitDocumentRecord {
  return {
    schema: 'schemarick/circuit',
    version: 2,
    revision: 4,
    instances: [
      { k: 'R1', slug: 'resistor', x: 0, y: 0 },
      { k: 'U1', slug: 'opamp', x: 10, y: 0 }
    ],
    wires: [{ a: { k: 'R1', pin: '1' }, b: { k: 'U1', pin: '+' } }],
    nets: [{ id: 'N1', pins: [{ k: 'R1', pin: '1' }] }],
    sheets: [{ id: 'root', childIds: ['child'] }, { id: 'child', parentId: 'root' }],
    vendorExt: { keep: true }
  };
}

function incomingDocument(): CircuitDocumentRecord {
  return {
    instances: [
      { k: 'R1', slug: 'resistor', x: 5, y: 5 },
      { k: 'U1A', slug: 'opamp', x: 6, y: 6 }
    ],
    wires: [{ a: { k: 'R1', pin: '1' }, b: { k: 'U1A', pin: '-' }, net: 'N1' }],
    nets: [{ id: 'N1', name: 'NET', pins: [{ k: 'R1', pin: '1' }] }],
    sheets: [{ id: 'root', childIds: ['child'] }, { id: 'child', parentId: 'root' }]
  };
}

/* ------------------------------- Normalize ------------------------------- */

test('normalize: rejects malformed/duplicate documents and preserves extras', () => {
  assert.equal(mustErr(normalizeCircuitDocument(null)).code, 'invalid-document');
  assert.equal(mustErr(normalizeCircuitDocument({ wires: [] })).code, 'invalid-document');
  assert.equal(mustErr(normalizeCircuitDocument({ instances: [{ slug: 'x' }] })).code, 'invalid-document');
  assert.equal(mustErr(normalizeCircuitDocument({ instances: [{ k: 'R1' }, { k: 'R1' }] })).code, 'duplicate-id');
  const doc = mustOk(normalizeCircuitDocument({
    instances: [{ k: ' R1 ', slug: 'resistor', x: 'bad', params: { ohms: 10 } }],
    wires: [{ a: { k: 'R1', pin: '' }, b: { x: 3 } }],
    future: { keep: true }
  }));
  assert.equal(doc.instances[0]?.k, 'R1');
  assert.equal(doc.instances[0]?.x, 0);
  assert.deepEqual(doc.instances[0]?.params, { ohms: 10 });
  assert.deepEqual(doc.wires?.[0]?.a, { k: 'R1' });
  assert.deepEqual(doc.future, { keep: true });
});

/* --------------------------- Integrity / repair --------------------------- */

test('integrity: sweep reports dangling refs and repair prunes wires/net pins', () => {
  const broken: CircuitDocumentRecord = {
    instances: [{ k: 'R1', slug: 'resistor', x: 0, y: 0 }],
    wires: [
      { a: { k: 'R1', pin: '1' }, b: { k: 'gone', pin: '1' } },
      { a: { k: 'R1', pin: '2' }, b: { x: 1, y: 1 } }
    ],
    nets: [{ id: 'N1', pins: [{ k: 'R1', pin: '1' }, { k: 'gone', pin: '2' }] }]
  };
  const report = circuitIntegrityReport(broken);
  assert.equal(report.ok, false);
  assert.ok(report.issues.some((issue) => issue.code === 'dangling-reference'));
  const repaired = repairCircuitDocument(broken);
  assert.equal(repaired.removedWires, 1);
  assert.equal(repaired.removedNetPins, 1);
  assert.equal(repaired.document.wires?.length, 1);
  assert.equal(repaired.document.nets?.[0]?.pins?.length, 1);
});

/* ------------------------------- Merge/paste ------------------------------- */

test('merge: remaps colliding designators and entity ids, keeps references consistent', () => {
  const target = baseDocument();
  const incoming = incomingDocument();
  const selection = new SelectionStore();
  selection.select('R1');
  const result = mustOk(mergeCircuitDocuments(target, incoming, {
    expectedRevision: 4,
    seed: 'paste-test',
    writerId: 'tab-1',
    selection
  }));

  assert.equal(result.revision, 5);
  assert.equal(result.document.writerId, 'tab-1');
  assert.deepEqual(result.document.vendorExt, { keep: true });
  const designators = result.document.instances.map((instance) => instance.k);
  assert.deepEqual(designators, ['R1', 'U1', 'R2', 'U2A']);
  assert.equal(new Set(designators).size, designators.length);
  assert.deepEqual(result.report.duplicateDesignators, ['R1', 'U1A']);
  assert.deepEqual(result.report.pastedDesignators, ['R2', 'U2A']);
  assert.deepEqual([...selection.get().selected].sort(), ['R1', 'R2', 'U2A']);

  const pastedWire = result.document.wires?.[1];
  assert.equal(pastedWire?.a.k, 'R2');
  assert.equal(pastedWire?.b.k, 'U2A');
  assert.notEqual(pastedWire?.net, 'N1');
  assert.equal(parseEntityId(pastedWire?.net)?.kind, 'net');

  const pastedNet = result.document.nets?.[1];
  assert.notEqual(pastedNet?.id, 'N1');
  assert.equal(parseEntityId(pastedNet?.id)?.kind, 'net');
  assert.equal(pastedNet?.pins?.[0]?.k, 'R2');

  const sheetIds = result.document.sheets?.map((sheet) => sheet.id) ?? [];
  assert.equal(new Set(sheetIds).size, 4);
  const pastedRoot = result.document.sheets?.[2];
  assert.equal(parseEntityId(pastedRoot?.id)?.kind, 'sheet');
  assert.deepEqual(pastedRoot?.childIds, [result.document.sheets?.[3]?.id]);
  assert.equal(result.document.sheets?.[3]?.parentId, pastedRoot?.id);
  assert.equal(result.integrity.ok, true);
  // Input untouched.
  assert.deepEqual(target.instances.map((i) => i.k), ['R1', 'U1']);
});

test('merge: deterministic output and revision conflict rejection', () => {
  const first = mustOk(mergeCircuitDocuments(baseDocument(), incomingDocument(), { expectedRevision: 4, seed: 'same' }));
  const second = mustOk(mergeCircuitDocuments(baseDocument(), incomingDocument(), { expectedRevision: 4, seed: 'same' }));
  assert.deepEqual(first.document, second.document);
  const conflict = mustErr(mergeCircuitDocuments(baseDocument(), incomingDocument(), { expectedRevision: 3 }));
  assert.equal(conflict.code, 'revision-conflict');
});

test('paste: alias uses the same remap pipeline', () => {
  const cut = mustOk(cutCircuitInstances(baseDocument(), ['R1', 'U1']));
  const pasted = mustOk(pasteCircuitFragment(baseDocument(), cut.clipboard, { seed: 'roundtrip' }));
  assert.equal(pasted.document.instances.length, 4);
  assert.equal(new Set(pasted.document.instances.map((i) => i.k)).size, 4);
});

/* --------------------------------- Delete --------------------------------- */

test('delete: removes instances plus their wires/net pins and prunes selection', () => {
  const selection = new SelectionStore();
  selection.select('R1');
  const result = mustOk(deleteCircuitInstances(baseDocument(), ['R1'], { expectedRevision: 4, selection }));
  assert.deepEqual(result.deleted, ['R1']);
  assert.deepEqual(result.document.instances.map((i) => i.k), ['U1']);
  assert.equal(result.document.wires?.length, 0);
  assert.equal(result.document.nets?.[0]?.pins?.length, 0);
  assert.equal(result.revision, 5);
  assert.deepEqual([...selection.get().selected], []);
  assert.equal(result.integrity.ok, true);
});

test('delete: guarded lookups reject missing, duplicate and stale targets', () => {
  assert.equal(mustErr(deleteCircuitInstances(baseDocument(), ['missing'])).code, 'missing-entity');
  assert.equal(mustErr(deleteCircuitInstances({ instances: [{ k: 'R1' }, { k: 'R1' }] }, ['R1'])).code, 'duplicate-id');
  assert.equal(mustErr(deleteCircuitInstances(baseDocument(), [], { expectedRevision: 4 })).code, 'invalid-designator');
  assert.equal(mustErr(deleteCircuitInstances(baseDocument(), ['R1'], { expectedRevision: 99 })).code, 'revision-conflict');
});

/* ----------------------------------- Cut ----------------------------------- */

test('cut: clipboard keeps internal wiring and the remaining document is repaired', () => {
  const result = mustOk(cutCircuitInstances(baseDocument(), ['R1', 'U1']));
  assert.equal(result.clipboard.instances.length, 2);
  assert.equal(result.clipboard.wires?.length, 1);
  assert.equal(result.clipboard.nets?.[0]?.pins?.length, 1);
  assert.equal(result.document.instances.length, 0);
  assert.equal(result.document.wires?.length, 0);
  assert.equal(result.integrity.ok, true);
});

/* ---------------------------------- Swap ---------------------------------- */

test('swap: replaces an instance and rewrites wire/net references to the new designator', () => {
  const result = mustOk(swapCircuitInstance(baseDocument(), 'R1', { k: 'R5', slug: 'capacitor', x: 1, y: 1 }));
  assert.deepEqual(result.document.instances.map((i) => i.k), ['R5', 'U1']);
  assert.equal(result.document.wires?.[0]?.a.k, 'R5');
  assert.equal(result.document.nets?.[0]?.pins?.[0]?.k, 'R5');
  assert.equal(result.revision, 5);
  assert.equal(result.integrity.ok, true);
});

test('swap: a colliding designator advances deterministically and missing ids are rejected', () => {
  const result = mustOk(swapCircuitInstance(baseDocument(), 'R1', { k: 'U1', slug: 'opamp', x: 1, y: 1 }));
  assert.deepEqual(result.document.instances.map((i) => i.k), ['U2', 'U1']);
  assert.equal(result.document.wires?.[0]?.a.k, 'U2');
  assert.equal(mustErr(swapCircuitInstance(baseDocument(), 'ghost', { k: 'R9', slug: 'x', x: 0, y: 0 })).code, 'missing-entity');
});

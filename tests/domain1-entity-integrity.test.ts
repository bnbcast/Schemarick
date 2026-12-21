import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UlidFactory, generateUlid, isValidUlid, ulidTimestamp, makeEntityId, parseEntityId,
  isEntityId, EntityIdFactory, detectDuplicateIds, assertUniqueIds,
  planIdRemap, applyIdRemap, remapReferenceString, remapReferencesDeep, ENTITY_KINDS
} from '../src/studio/entity-ids.ts';
import {
  EntityIndex, checkReferentialIntegrity, repairReferences,
  sweepCircuitReferences, repairCircuitReferences
} from '../src/studio/referential-integrity.ts';
import {
  remapClipboardFragment, assignDesignators, parseDesignator
} from '../src/studio/clipboard-remap.ts';

/* ------------------------------ Entity ids ------------------------------ */

test('ULID: valid format, decodable timestamp and monotonic ordering in one millisecond', () => {
  let random = 0;
  const factory = new UlidFactory({ now: () => 1_700_000_000_000, random: () => ((random += 0.137) % 1) });
  const ids = Array.from({ length: 200 }, () => factory.next());
  for (const id of ids) assert.equal(isValidUlid(id), true, id);
  assert.equal(new Set(ids).size, ids.length);
  const sorted = [...ids].sort();
  assert.deepEqual(ids, sorted, 'monotonic ULIDs must already be sorted');
  assert.equal(ulidTimestamp(ids[0]!), 1_700_000_000_000);
  assert.equal(isValidUlid('not-a-ulid'), false);
  assert.equal(isValidUlid('8ZZZZZZZZZZZZZZZZZZZZZZZZZ'), false, 'timestamp is capped at 48 bits');
  assert.equal(ulidTimestamp('not-a-ulid'), null);
  assert.equal(isValidUlid(generateUlid({ now: () => 0, random: () => 0.5 })), true);
});

test('Entity ids: kind prefixes round-trip for every entity kind', () => {
  const factory = new EntityIdFactory({ now: () => 42, random: () => 0.25 });
  for (const kind of ENTITY_KINDS) {
    const id = factory.create(kind);
    const parsed = parseEntityId(id);
    assert.equal(parsed?.kind, kind);
    assert.equal(isEntityId(id, kind), true);
    assert.equal(isEntityId(id, kind === 'net' ? 'via' : 'net'), false);
  }
  assert.equal(parseEntityId('cmp_NOPE'), null);
  assert.equal(parseEntityId('unknown_01ARZ3NDEKTSV4RRFFQ69G5FAV'), null);
  assert.throws(() => makeEntityId('net', 'bad'), /Invalid ULID/);
});

test('Entity ids: registry rejects duplicates and detects collisions', () => {
  const factory = new EntityIdFactory({ now: () => 7, random: () => 0.5 });
  const id = factory.create('component');
  assert.equal(factory.has(id), true);
  assert.throws(() => factory.register(id), /Duplicate entity id/);
  assert.equal(factory.size, 1);
  assert.deepEqual(detectDuplicateIds(['a', 'b', 'a', 'c', 'b']), ['a', 'b']);
  assert.throws(() => assertUniqueIds(['x', 'x']), /Duplicate entity ids: x/);
  assert.doesNotThrow(() => assertUniqueIds(['x', 'y']));
});

/* --------------------------- Deterministic remap --------------------------- */

test('Id remap: duplicates and reserved ids get deterministic fresh ULIDs', () => {
  const ids = ['cmp_01ARZ3NDEKTSV4RRFFQ69G5FAV', 'cmp_01ARZ3NDEKTSV4RRFFQ69G5FAV', 'net_01ARZ3NDEKTSV4RRFFQ69G5FAW'];
  const reserved = new Set(['net_01ARZ3NDEKTSV4RRFFQ69G5FAW']);
  const first = planIdRemap(ids, { reserved, seed: 'paste-1' });
  const second = planIdRemap(ids, { reserved, seed: 'paste-1' });
  assert.deepEqual(first.assignments, second.assignments);
  assert.equal(first.assignments[0]?.reason, 'kept');
  assert.equal(first.assignments[1]?.reason, 'duplicate');
  assert.equal(first.assignments[2]?.reason, 'reserved');
  assert.notEqual(first.assignments[1]?.newId, ids[1]);
  assert.equal(parseEntityId(first.assignments[1]?.newId)?.kind, 'component');
  assert.equal(parseEntityId(first.assignments[2]?.newId)?.kind, 'net');
  assert.equal(new Set(first.assignments.map((a) => a.newId)).size, ids.length);
  assert.equal(first.referenceMap.get(ids[0]!), ids[0]);
});

test('Id remap: applies to records and rewrites composite references', () => {
  const plan = planIdRemap(['i1', 'i2']);
  const records = [{ id: 'i1' }, { id: 'i2' }];
  const next = applyIdRemap(records, plan, (r) => r.id, (r, id) => ({ ...r, id }));
  assert.deepEqual(next, records);
  const map = new Map([['i1', 'i9'], ['i10', 'i90']]);
  assert.equal(remapReferenceString('i1', map), 'i9');
  assert.equal(remapReferenceString('i1:D13', map), 'i9:D13');
  assert.equal(remapReferenceString('i10.pin', map), 'i90.pin');
  assert.equal(remapReferenceString('i1x', map), 'i1x');
  const deep = remapReferencesDeep({ a: 'i1:P1', list: ['i2', 'keep'], nested: { b: 'i1' } }, map);
  assert.deepEqual(deep, { a: 'i9:P1', list: ['i2', 'keep'], nested: { b: 'i9' } });
});

/* ------------------------- Referential integrity ------------------------- */

test('EntityIndex: guarded lookups never return dangling entities', () => {
  const index = new EntityIndex([{ id: 'a' }, { id: 'b' }]);
  assert.equal(index.get('a')?.id, 'a');
  assert.equal(index.get('missing'), undefined);
  assert.throws(() => index.require('missing'), /Missing entity: missing/);
  assert.deepEqual(index.filterExisting(['b', 'gone', 'a']), ['b', 'a']);
  assert.deepEqual(index.partition([{ id: 'a' }, { id: 'gone' }]).dropped, [{ id: 'gone' }]);
  assert.throws(() => new EntityIndex([{ id: 'a' }, { id: 'a' }]), /Duplicate entity id/);
});

test('Integrity: detects duplicates, dangling refs, self refs and kind mismatches', () => {
  const entities = [
    { id: 'a', kind: 'component' },
    { id: 'b', kind: 'net' },
    { id: 'a', kind: 'component' }
  ];
  const references = [
    { fromId: 'a', field: 'wire.to', targetId: 'b', targetKind: 'net' },
    { fromId: 'a', field: 'wire.from', targetId: 'ghost', targetKind: 'component' },
    { fromId: 'a', field: 'self', targetId: 'a' },
    { fromId: 'a', field: 'wrong', targetId: 'b', targetKind: 'component' }
  ];
  const report = checkReferentialIntegrity(entities, references);
  assert.equal(report.ok, false);
  assert.deepEqual(report.issues.map((i) => i.code).sort(), ['dangling-reference', 'duplicate-id', 'kind-mismatch', 'self-reference']);
  assert.equal(checkReferentialIntegrity([{ id: 'a' }], [{ fromId: 'a', field: 'x', targetId: 'a' }], { allowSelfReference: true }).ok, true);
  const repaired = repairReferences(entities.filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i), references);
  assert.deepEqual(repaired.removed.map((i) => i.code), ['dangling-reference']);
  assert.equal(repaired.references.some((r) => r.targetId === 'ghost'), false);
});

test('Integrity: circuit sweep finds dangling wires, net pins and sheet parents', () => {
  const doc = {
    instances: [{ id: 'i1', k: 'R1' }, { id: 'i2', k: 'R2' }],
    wires: [
      { a: { inst: 'i1', pin: '1' }, b: { inst: 'i2', pin: '1' } },
      { a: { inst: 'i1', pin: '1' }, b: { inst: 'deleted', pin: '1' } }
    ],
    nets: [{ id: 'N1', pins: [{ inst: 'i1', pin: '1' }, { inst: 'gone', pin: '2' }] }],
    sheets: [
      { id: 'root', childIds: ['child'] },
      { id: 'child', parentId: 'missing-root' }
    ]
  };
  const report = sweepCircuitReferences(doc);
  assert.equal(report.ok, false);
  assert.ok(report.danglingOwners.includes('wire:1'));
  assert.ok(report.danglingOwners.includes('net:N1'));
  assert.ok(report.danglingOwners.includes('sheet:child'));
  const repaired = repairCircuitReferences(doc);
  assert.equal(repaired.removedWires, 1);
  assert.equal(repaired.removedNetPins, 1);
  assert.equal(repaired.document.wires?.length, 1);
  assert.equal(repaired.document.nets?.[0]?.pins?.length, 1);
  assert.equal(sweepCircuitReferences(repaired.document).issues.filter((i) => i.code === 'dangling-reference').length, 1, 'sheet parent still needs manual attention');
});

/* --------------------------- Clipboard remap --------------------------- */

test('Clipboard: cross-project paste remaps ids, references and designators deterministically', () => {
  const fragment = {
    instances: [
      { id: 'cmp_A', k: 'R1', params: { ohms: 10 } },
      { id: 'cmp_B', k: 'U1A', params: {} }
    ],
    wires: [{ id: 'wir_W', from: 'cmp_A', to: 'cmp_B', net: 'net_N' }],
    nets: [{ id: 'net_N', name: 'N1', pins: [{ inst: 'cmp_A', pin: '1' }] }],
    sheets: [
      { id: 'sht_S', parentId: 'sht_P', childIds: ['sht_C'] },
      { id: 'sht_P', childIds: ['sht_S'] },
      { id: 'sht_C', parentId: 'sht_S' }
    ]
  };
  const options = {
    reservedIds: ['cmp_A', 'net_N', 'sht_S'],
    reservedDesignators: ['R1', 'U1', 'U1A'],
    seed: 'cross-project-paste'
  };
  const first = remapClipboardFragment(fragment, options);
  const second = remapClipboardFragment(fragment, options);
  assert.deepEqual(first.fragment, second.fragment);
  assert.deepEqual(first.designators, second.designators);

  const newA = first.referenceMap.get('cmp_A');
  const newN = first.referenceMap.get('net_N');
  assert.ok(newA && newA !== 'cmp_A');
  assert.ok(newN && newN !== 'net_N');
  assert.equal(first.fragment.wires?.[0]?.from, newA);
  assert.equal(first.fragment.wires?.[0]?.net, newN);
  assert.equal(first.fragment.nets?.[0]?.pins?.[0]?.inst, newA);
  assert.equal(first.fragment.sheets?.[0]?.parentId, first.referenceMap.get('sht_P'));
  assert.equal(first.fragment.sheets?.[0]?.childIds?.[0], first.referenceMap.get('sht_C'));

  const designators = first.designators.map((d) => d.newDesignator);
  assert.deepEqual(designators, ['R2', 'U2A']);
  // input untouched
  assert.equal(fragment.instances[0]?.id, 'cmp_A');
  assert.equal(fragment.instances[0]?.k, 'R1');
});

test('Clipboard: designator parser and collision assignment preserve unit letters', () => {
  assert.deepEqual(parseDesignator('U12A'), { prefix: 'U', number: 12, unit: 'A' });
  assert.equal(parseDesignator('not-a-ref'), null);
  const assignments = assignDesignators(['R1', 'R1', 'U1A', 'C3'], ['R1', 'U1']);
  assert.deepEqual(assignments.map((a) => a.newDesignator), ['R2', 'R3', 'U2A', 'C3']);
  assert.deepEqual(assignments.map((a) => a.remapped), [true, true, true, false]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/core/data.ts';
import { BUILTIN_LIBRARY_INDEX } from '../src/studio/library-tools.ts';
import { CURATED_LEARNING_PATHS, STARTER_CIRCUITS, STARTER_EXAMPLES, STARTER_GALLERY, exportExampleBundle } from '../src/studio/examples-catalog.ts';
import { runHeadlessErc } from '../src/studio/schematic-tools.ts';

const catalog = D.generateCatalog();
const uno = catalog.find((c: { slug: string; pins: Array<{ id: string }> }) => c.slug === 'arduino-uno')!;

test('0846: built-in examples reference real Uno pins and real library headers', () => {
  const unoPins = new Set(uno.pins.map((p: { id: string }) => p.id));
  const headers = new Set(BUILTIN_LIBRARY_INDEX.map((l) => l.header));
  for (const example of STARTER_EXAMPLES) {
    for (const pin of example.pins) assert.ok(unoPins.has(pin), `${example.id}: unknown Uno pin ${pin}`);
    for (const lib of example.libraries) assert.ok(headers.has(lib), `${example.id}: unknown library ${lib}`);
    assert.ok(example.code.length > 0);
    const includes = [...example.code.matchAll(/#include\s*<([^>]+)>/g)].map((m) => m[1]).filter((x): x is string => Boolean(x));
    for (const inc of includes) assert.ok(headers.has(inc), `${example.id}: code includes unknown ${inc}`);
  }
  for (const path of CURATED_LEARNING_PATHS) {
    for (const id of path.exampleIds) assert.ok(STARTER_EXAMPLES.some((e) => e.id === id), `learning path ${path.id} references missing example ${id}`);
  }
  for (const [key, entry] of Object.entries(STARTER_GALLERY)) {
    assert.ok(entry.title && entry.code, key);
    for (const inc of [...entry.code.matchAll(/#include\s*<([^>]+)>/g)].map((m) => m[1]).filter((x): x is string => Boolean(x))) {
      assert.ok(headers.has(inc), `gallery ${key}: unknown library ${inc}`);
    }
  }
  const first = STARTER_EXAMPLES[0]!;
  const bundle = exportExampleBundle(first);
  assert.equal(bundle.length, 2);
  assert.ok(bundle.every((f) => f.name.startsWith(`${first.id}/`)));
});

test('0846: starter examples are code snippets, not circuits, so ERC does not apply', () => {
  for (const example of STARTER_EXAMPLES) {
    const record = example as unknown as Record<string, unknown>;
    assert.equal(record.parts, undefined, `${example.id} unexpectedly has parts`);
    assert.equal(record.wires, undefined, `${example.id} unexpectedly has wires`);
    assert.equal(record.nets, undefined, `${example.id} unexpectedly has nets`);
  }
});

test('0846: every starter circuit uses catalog parts/pins and passes ERC', () => {
  assert.ok(STARTER_CIRCUITS.length >= 3);
  for (const circuit of STARTER_CIRCUITS) {
    const declared = new Set(circuit.pins.map((p) => `${p.instance}.${p.pin}`));
    for (const instance of circuit.instances) {
      const part = catalog.find((c: { slug: string }) => c.slug === instance.slug);
      assert.ok(part, `${circuit.id}: unknown catalog part ${instance.slug}`);
      const pinIds = new Set(part.pins.map((p: { id: string }) => p.id));
      const used = circuit.pins.filter((p) => p.instance === instance.id);
      assert.ok(used.length > 0, `${circuit.id}: ${instance.id} has no connected pins`);
      for (const pin of used) assert.ok(pinIds.has(pin.pin), `${circuit.id}: ${instance.slug} has no pin ${pin.pin}`);
    }
    for (const net of circuit.nets) {
      assert.ok(net.pins.length >= 2, `${circuit.id}: net ${net.id} is dangling`);
      for (const pin of net.pins) assert.ok(declared.has(pin), `${circuit.id}: net ${net.id} references undeclared ${pin}`);
    }
    const result = runHeadlessErc({
      instances: circuit.instances,
      pins: circuit.pins.map((p) => ({ instanceId: p.instance, pin: p.pin, net: p.net, ...(p.direction ? { direction: p.direction } : {}) })),
      nets: circuit.nets,
      ...(circuit.values ? { values: circuit.values } : {}),
      ...(circuit.pwrFlagNets ? { pwrFlagNets: circuit.pwrFlagNets } : {})
    });
    assert.deepEqual(result.issues, [], `${circuit.id}: ${result.issues.map((i) => i.rule + ' ' + i.message).join('; ')}`);
    assert.equal(result.summary.error, 0, circuit.id);
  }
});

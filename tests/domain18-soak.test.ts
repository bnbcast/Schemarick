/* Domain 18: soak/endurance tests with deliberately small budgets (0868).
 * Run with `node --expose-gc --experimental-strip-types --test tests/domain18-soak.test.ts`
 * to also assert heap stability; without --expose-gc the structural assertions still run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager } from '../src/studio/history.ts';
import { buildZip } from '../src/studio/zip.ts';
import { decodeShareCode, encodeShareCode } from '../src/studio/share.ts';
import { exportGerber } from '../src/studio/schematic.ts';
import type { CircuitInstance, ComponentDef } from '../src/types/schemarick.d.ts';
import L from '../src/core/logic.ts';

function heapUsed(): number {
  return process.memoryUsage().heapUsed;
}

function maybeGc(): void {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (typeof gc === 'function') gc();
}

test('0868 soak: 5,000 undo/redo cycles stay bounded in entries and bytes', { timeout: 60_000 }, () => {
  const history = new HistoryManager<{ n: number; blob: string }>(40, 256 * 1024);
  maybeGc();
  const before = heapUsed();
  for (let i = 0; i < 5000; i++) {
    history.push({ n: i, blob: 'x'.repeat(64) });
    if (i % 3 === 0) {
      const undone = history.undo({ n: i, blob: '' });
      assert.equal(undone?.n, i);
      const redone = history.redo({ n: i, blob: '' });
      assert.equal(redone?.n, i);
    }
  }
  maybeGc();
  const after = heapUsed();
  const stats = history.stats();
  assert.ok(stats.undoEntries <= 40, 'entry cap holds');
  assert.ok(stats.undoBytes <= 256 * 1024, 'byte cap holds');
  assert.deepEqual(history.validate(), []);
  if ((globalThis as { gc?: () => void }).gc) {
    assert.ok(after - before < 24 * 1024 * 1024, `heap grew ${(after - before) / 1024 / 1024} MiB`);
  }
});

test('0868 soak: 2,000 nodal simulation solves stay finite and do not grow state', { timeout: 60_000 }, () => {
  maybeGc();
  const before = heapUsed();
  let last: { volts: Array<number | null> } | null = null;
  for (let i = 0; i < 2000; i++) {
    const fixed = new Map<number, number>([[0, 5 + (i % 5)], [2, 0]]);
    last = L.solveNodal(3, [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }], fixed) as { volts: Array<number | null> };
    assert.ok(Math.abs((last.volts[1] as number) - (5 + (i % 5)) / 2) < 1e-9, 'divider midpoint');
  }
  maybeGc();
  const after = heapUsed();
  assert.ok(last);
  for (const v of last!.volts) assert.ok(v === null || Number.isFinite(v), 'voltages are finite or floating');
  if ((globalThis as { gc?: () => void }).gc) {
    assert.ok(after - before < 24 * 1024 * 1024, `heap grew ${(after - before) / 1024 / 1024} MiB`);
  }
});

test('0868 soak: 300 ZIP builds and 150 share-code round-trips stay stable', { timeout: 60_000 }, async () => {
  maybeGc();
  const before = heapUsed();
  for (let i = 0; i < 300; i++) {
    const entries = Array.from({ length: 1 + (i % 8) }, (_, j) => ({ name: `layer-${j}.gbr`, content: `G04 iter ${i} entry ${j}*\nM02*` }));
    const zip = buildZip(entries);
    assert.ok(zip.length > 0);
    assert.deepEqual(buildZip(entries), zip, 'deterministic inside the loop');
  }
  for (let i = 0; i < 150; i++) {
    const payload = { i, name: `Project Ω ${i}`, parts: Array.from({ length: i % 10 }, (_, j) => ({ slug: 'r-1k', j })) };
    const code = await encodeShareCode(payload);
    assert.deepEqual(await decodeShareCode(code), payload);
  }
  maybeGc();
  const after = heapUsed();
  if ((globalThis as { gc?: () => void }).gc) {
    assert.ok(after - before < 32 * 1024 * 1024, `heap grew ${(after - before) / 1024 / 1024} MiB`);
  }
});

test('0868 soak: 200 Gerber exports for a 100-part board stay deterministic', { timeout: 60_000 }, () => {
  const def: ComponentDef = {
    slug: 'r-1k',
    name: 'Resistor',
    cat: 'Passive Components',
    pins: [{ id: '1', name: '1', type: 'passive' }, { id: '2', name: '2', type: 'passive' }],
    sim: { behavior: 'resistor' }
  };
  const bySlug = new Map([[def.slug, def]]);
  const instances: CircuitInstance[] = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, k: `R${i}`, slug: 'r-1k', x: i * 4, y: (i % 10) * 4, params: { ohms: 1000 } }));
  let firstHash = '';
  for (let i = 0; i < 200; i++) {
    const g = exportGerber(instances, [], bySlug, null);
    const hash = `${g.gerber.length}:${g.drill.length}:${g.drillCount}`;
    if (i === 0) firstHash = hash;
    else assert.equal(hash, firstHash, 'repeated exports do not drift');
  }
});

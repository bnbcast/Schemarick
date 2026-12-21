import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DialogStack, DialogDraft, DialogDraftSession } from '../src/studio/dialog-stack.ts';
import {
  AbortScope, createAbortScope, abortable, withTimeout, linkSignals, abortableSleep,
  StaleGuard, guardAsync, isCancellation
} from '../src/studio/async-guard.ts';
import { CancelledError, TimeoutError } from '../src/studio/errors.ts';
import {
  FEATURE_FLAG_IDS, FEATURE_FLAGS, FeatureFlagRegistry, assertFeatureFlagId,
  parseFlagOverride
} from '../src/studio/feature-flags.ts';
import { KILL_SWITCH_STORAGE_KEY, type KillSwitchStorage } from '../src/studio/observability-kill-switch.ts';
import { structuralKey, SelectorCache, memoizeByStructuralKey } from '../src/studio/memo-selectors.ts';

/* ------------------------------ Dialog stack ------------------------------ */

test('DialogStack: LIFO order, escape routing and focus return', () => {
  const stack = new DialogStack();
  stack.push({ id: 'settings', restoreFocusTo: 'settings-button' });
  stack.push({ id: 'confirm', restoreFocusTo: 'confirm-button' });
  assert.equal(stack.depth, 2);
  assert.equal(stack.top()?.id, 'confirm');
  assert.equal(stack.isTop('confirm'), true);
  assert.equal(stack.isTop('settings'), false);
  const first = stack.escape();
  assert.equal(first.closed?.id, 'confirm');
  assert.equal(first.restoreFocusTo, 'confirm-button');
  const second = stack.escape();
  assert.equal(second.closed?.id, 'settings');
  assert.equal(second.wasModal, true);
  assert.deepEqual(stack.escape(), { handled: false });
});

test('DialogStack: re-pushing an id updates and moves it, listeners are isolated', () => {
  const stack = new DialogStack();
  const changes: string[] = [];
  stack.subscribe((change) => changes.push(`${change.type}:${change.entry?.id ?? '-'}`));
  stack.subscribe(() => { throw new Error('bad listener'); });
  stack.push({ id: 'a', kind: 'first' });
  stack.push({ id: 'b' });
  stack.push({ id: 'a', kind: 'updated' });
  assert.equal(stack.depth, 2);
  assert.equal(stack.top()?.id, 'a');
  assert.equal(stack.top()?.kind, 'updated');
  assert.deepEqual(changes, ['push:a', 'push:b', 'update:a']);
  assert.deepEqual(stack.validate(), []);
  assert.equal(stack.remove('b')?.id, 'b');
  stack.clear();
  assert.equal(stack.depth, 0);
});

test('DialogDraft: isolates edits until commit and returns defensive copies', () => {
  const initial = { name: 'R1', nested: { x: 1 } };
  const draft = new DialogDraft(initial);
  initial.nested.x = 99; // caller mutation must not leak in
  assert.deepEqual(draft.value, { name: 'R1', nested: { x: 1 } });
  const leaked = draft.value;
  leaked.nested.x = 42;
  assert.equal(draft.value.nested.x, 1);
  draft.update({ name: 'R2', nested: { x: 2 } });
  assert.equal(draft.dirty, true);
  assert.deepEqual(draft.discard(), { name: 'R1', nested: { x: 1 } });
  assert.equal(draft.dirty, false);
  draft.update((current) => ({ ...current, name: 'R3' }));
  assert.deepEqual(draft.commit(), { name: 'R3', nested: { x: 1 } });
  assert.equal(draft.dirty, false);
  draft.reset({ name: 'C1', nested: { x: 0 } });
  assert.deepEqual(draft.initial, { name: 'C1', nested: { x: 0 } });
});

test('DialogDraftSession: edits stay isolated until commit, cancel restores baseline', () => {
  const document = { trackWidth: 0.2, clearance: 0.2 };
  const session = new DialogDraftSession(document);
  session.update({ trackWidth: 0.3, clearance: 0.25 });
  assert.equal(session.dirty, true);
  assert.deepEqual(document, { trackWidth: 0.2, clearance: 0.2 }, 'the document is untouched while editing');
  assert.deepEqual(session.discard(), { trackWidth: 0.2, clearance: 0.2 });
  assert.equal(session.dirty, false);
  session.update((current) => ({ ...current, trackWidth: 0.4 }));
  assert.deepEqual(session.commit(), { trackWidth: 0.4, clearance: 0.2 });
  assert.equal(session.dirty, false);
  // A later cancel returns the committed baseline, not the original open value.
  session.update({ trackWidth: 9, clearance: 9 });
  assert.deepEqual(session.discard(), { trackWidth: 0.4, clearance: 0.2 });
  session.reset({ trackWidth: 0.1, clearance: 0.1 });
  assert.deepEqual(session.value, { trackWidth: 0.1, clearance: 0.1 });
});

test('0034: the PCB/library modals isolate editable state with DialogDraft', () => {
  for (const file of ['PcbDialogs.tsx', 'LibraryBrowserModal.tsx', 'PcbLibraryModal.tsx']) {
    const source = readFileSync(new URL(`../src/studio/${file}`, import.meta.url), 'utf8');
    assert.match(source, /useDialogDraft/, `${file} must use the dialog draft hook`);
    assert.match(source, /\.commit\(\)/, `${file} must commit explicitly`);
    assert.match(source, /\.discard\(\)/, `${file} must discard on cancel`);
    assert.match(source, /const cancel = \(\) => \{[^}]*discard\(\)[^}]*onClose\(\)/, `${file} must discard before closing`);
  }
});

test('AbortScope: parent abort propagates to children and dispose aborts the tree', () => {
  const parent = createAbortScope(undefined, 'pane unmounted');
  const child = parent.child('child work');
  const grandchild = child.child();
  assert.equal(parent.aborted, false);
  parent.abort();
  assert.equal(parent.aborted, true);
  assert.equal(child.aborted, true);
  assert.equal(grandchild.aborted, true);
  assert.ok(child.reason instanceof CancelledError);

  const second = new AbortScope();
  const nested = second.child();
  nested.dispose();
  assert.equal(nested.aborted, true);
  assert.equal(second.aborted, false);
});

test('abortable: resolves normally, rejects on abort and pre-aborted signals', async () => {
  assert.equal(await abortable(Promise.resolve(5)), 5);
  const controller = new AbortController();
  let resolveLater!: (value: number) => void;
  const later = new Promise<number>((resolve) => { resolveLater = resolve; });
  const pending = abortable(later, controller.signal);
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof CancelledError);
  resolveLater(1);
  await assert.rejects(abortable(Promise.resolve(1), controller.signal), (error: unknown) => error instanceof CancelledError);
});

test('withTimeout: deadline produces TimeoutError, early resolution wins, abort wins over deadline', async () => {
  assert.equal(await withTimeout(Promise.resolve('fast'), 100), 'fast');
  await assert.rejects(withTimeout(new Promise(() => {}), 10), (error: unknown) => error instanceof TimeoutError);
  const controller = new AbortController();
  const pending = withTimeout(new Promise(() => {}), 1000, { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, (error: unknown) => error instanceof CancelledError);
});

test('linkSignals: merges any abort source and dispose detaches listeners', () => {
  const a = new AbortController();
  const b = new AbortController();
  const linked = linkSignals(a.signal, b.signal);
  b.abort();
  assert.equal(linked.signal.aborted, true);
  linked.dispose();

  const c = new AbortController();
  const d = new AbortController();
  const second = linkSignals(c.signal, d.signal);
  second.dispose();
  d.abort();
  assert.equal(second.signal.aborted, false);
  c.abort();
});

test('abortableSleep: short sleeps complete, aborted sleeps reject promptly', async () => {
  await abortableSleep(1);
  const controller = new AbortController();
  const sleeping = abortableSleep(1000, controller.signal);
  controller.abort();
  await assert.rejects(sleeping, (error: unknown) => error instanceof CancelledError);
});

test('StaleGuard: only the newest run may publish a result', async () => {
  const guard = new StaleGuard();
  let releaseFirst: (value: string) => void = () => {};
  const first = guard.run(() => new Promise<string>((resolve) => { releaseFirst = resolve; }));
  const second = guard.run(async () => 'second');
  assert.equal(await second, 'second');
  releaseFirst('first');
  assert.equal(await first, undefined);

  let releaseCancelled: (value: string) => void = () => {};
  const cancelled = guard.run(() => new Promise<string>((resolve) => { releaseCancelled = resolve; }));
  guard.cancel();
  releaseCancelled('late');
  assert.equal(await cancelled, undefined);
  const controller = new AbortController();
  const aborted = new StaleGuard(controller.signal);
  controller.abort();
  assert.equal(aborted.stale, true);
  assert.equal(await aborted.run(async () => 'never'), undefined);
});

test('guardAsync: captures success and categorized failure as Result', async () => {
  const ok = await guardAsync(undefined, async () => 42);
  assert.deepEqual(ok, { ok: true, value: 42 });
  const controller = new AbortController();
  controller.abort();
  const cancelled = await guardAsync(controller.signal, async () => 1);
  assert.equal(cancelled.ok, false);
  if (!cancelled.ok) assert.equal(cancelled.error.category, 'cancelled');
  assert.equal(isCancellation(new CancelledError()), true);
  assert.equal(isCancellation(new Error('nope')), false);
});

/* ------------------------------ Feature flags ------------------------------ */

function memoryStorage(seed: Record<string, string> = {}): KillSwitchStorage & { data: Record<string, string> } {
  const data = { ...seed };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => { data[key] = value; },
    removeItem: (key) => { delete data[key]; }
  };
}

test('Feature flags: registry covers every declared id and resolves defaults', () => {
  const ids = FEATURE_FLAGS.map((flag) => flag.id).sort();
  assert.deepEqual(ids, [...FEATURE_FLAG_IDS].sort());
  assert.throws(() => assertFeatureFlagId('nope.flag'), /Unknown feature flag/);
  assert.doesNotThrow(() => assertFeatureFlagId('pcb.fast-drc'));
  const registry = new FeatureFlagRegistry(FEATURE_FLAGS, { storage: memoryStorage(), sources: {} });
  const drc = registry.snapshot().find((flag) => flag.id === 'pcb.fast-drc');
  assert.equal(drc?.enabled, true);
  assert.equal(drc?.source, 'default');
  assert.equal(registry.isEnabled('studio.autoroute-v2'), false);
});

test('Feature flags: persisted overrides win, notify subscribers and can be cleared', () => {
  const storage = memoryStorage();
  const registry = new FeatureFlagRegistry(FEATURE_FLAGS, { storage, sources: {} });
  const snapshots: number[] = [];
  registry.subscribe((snapshot) => snapshots.push(snapshot.length));
  assert.equal(registry.isEnabled('studio.autoroute-v2'), false);
  registry.setOverride('studio.autoroute-v2', true);
  assert.equal(registry.isEnabled('studio.autoroute-v2'), true);
  assert.ok(storage.getItem(KILL_SWITCH_STORAGE_KEY)?.includes('studio.autoroute-v2'));
  assert.equal(snapshots.length, 1);
  // A fresh registry reads the persisted value.
  const reloaded = new FeatureFlagRegistry(FEATURE_FLAGS, { storage, sources: {} });
  assert.equal(reloaded.isEnabled('studio.autoroute-v2'), true);
  registry.setOverride('studio.autoroute-v2', null);
  assert.equal(registry.isEnabled('studio.autoroute-v2'), false);
});

test('Feature flags: URL disable beats persisted enable and parsing is strict', () => {
  const storage = memoryStorage();
  const registry = new FeatureFlagRegistry(FEATURE_FLAGS, {
    storage,
    sources: { search: '?disable=pcb.fast-drc' }
  });
  registry.setOverride('pcb.fast-drc', true);
  const resolved = registry.resolve('pcb.fast-drc');
  assert.equal(resolved.enabled, false);
  assert.equal(resolved.source, 'url-disable');
  assert.equal(parseFlagOverride('ON'), true);
  assert.equal(parseFlagOverride('0'), false);
  assert.equal(parseFlagOverride('maybe'), null);
  assert.equal(parseFlagOverride(1), null);
});

/* ------------------------------ Memo selectors ------------------------------ */

test('structuralKey: order-independent, type-tagged and cycle-safe', () => {
  assert.equal(structuralKey({ a: 1, b: [2, { c: 3 }] }), structuralKey({ b: [2, { c: 3 }], a: 1 }));
  assert.notEqual(structuralKey(1), structuralKey('1'));
  assert.notEqual(structuralKey([1, 2]), structuralKey([2, 1]));
  assert.equal(structuralKey(new Map([['b', 2], ['a', 1]])), structuralKey(new Map([['a', 1], ['b', 2]])));
  assert.equal(structuralKey(new Set([2, 1])), structuralKey(new Set([1, 2])));
  assert.equal(structuralKey(NaN), structuralKey(NaN));
  assert.notEqual(structuralKey(0), structuralKey(-0));
  const circular: Record<string, unknown> = {};
  circular.self = circular;
  assert.throws(() => structuralKey(circular), /circular/);
});

test('memoizeByStructuralKey: hits on equal structures, misses on change, LRU eviction', () => {
  let calls = 0;
  const selector = memoizeByStructuralKey((input: { list: number[]; tag: string }) => {
    calls += 1;
    return input.tag + input.list.length;
  }, { maxEntries: 2 });
  assert.equal(selector({ list: [1, 2], tag: 'a' }), 'a2');
  assert.equal(selector({ tag: 'a', list: [1, 2] }), 'a2');
  assert.equal(calls, 1);
  assert.equal(selector.stats().hits, 1);
  assert.equal(selector({ list: [1], tag: 'b' }), 'b1');
  assert.equal(selector({ list: [1, 2, 3], tag: 'c' }), 'c3');
  assert.equal(selector.stats().evictions, 1);
  assert.equal(selector({ list: [1, 2], tag: 'a' }), 'a2');
  assert.equal(calls, 4, 'the oldest entry was evicted even though it was refreshed earlier');
  assert.equal(selector({ list: [1], tag: 'b' }), 'b1');
  assert.equal(calls, 5, 'evicted entry recomputes');
  assert.equal(selector.invalidate({ list: [1, 2], tag: 'a' }), true);
  selector.clear();
  assert.equal(selector.stats().size, 0);
});

test('SelectorCache: LRU refresh and counters', () => {
  const cache = new SelectorCache<string, number>(2);
  assert.equal(cache.get('a', () => 1), 1);
  assert.equal(cache.get('b', () => 2), 2);
  assert.equal(cache.get('a', () => 99), 1); // refresh a
  assert.equal(cache.get('c', () => 3), 3); // evicts b
  assert.equal(cache.has('b'), false);
  assert.equal(cache.has('a'), true);
  assert.deepEqual(cache.stats(), { hits: 1, misses: 3, evictions: 1, size: 2 });
  cache.resetStats();
  assert.equal(cache.stats().hits, 0);
});

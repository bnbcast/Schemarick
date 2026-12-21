import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectEntry, loadProjectsIndex, saveProjectsIndex } from '../src/studio/projects.ts';

const MAIN_KEY = 'schemarick:projects:v1';
const TMP_KEY = MAIN_KEY + ':tmp';

class MemoryStorage {
  private map = new Map<string, string>();
  failWrites = false;
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string): void {
    if (this.failWrites) throw new DOMException('Quota exceeded', 'QuotaExceededError');
    this.map.set(k, String(v));
  }
  removeItem(k: string): void { this.map.delete(k); }
  clear(): void { this.map.clear(); }
  key(i: number): string | null { return [...this.map.keys()][i] ?? null; }
  get length(): number { return this.map.size; }
}

function withStorage(fn: (store: MemoryStorage) => void): void {
  const store = new MemoryStorage();
  (globalThis as unknown as { localStorage?: MemoryStorage }).localStorage = store;
  try {
    fn(store);
  } finally {
    (globalThis as unknown as { localStorage?: MemoryStorage | undefined }).localStorage = undefined;
  }
}

test('project index saves through a verified envelope and loads back', () => {
  withStorage((store) => {
    const entry = createProjectEntry('Blink', 3, '{"instances":[]}');
    assert.equal(saveProjectsIndex([entry]), true);
    const raw = store.getItem(MAIN_KEY)!;
    const envelope = JSON.parse(raw);
    assert.equal(envelope.__schemarickProjects, 1);
    assert.equal(typeof envelope.checksum, 'number');
    assert.equal(store.getItem(TMP_KEY), null); // staging dropped after the swap
    assert.deepEqual(loadProjectsIndex(), [entry]);
  });
});

test('project index still reads legacy plain-array records', () => {
  withStorage((store) => {
    const entry = createProjectEntry('Legacy', 1, '{}');
    store.setItem(MAIN_KEY, JSON.stringify([entry]));
    assert.deepEqual(loadProjectsIndex(), [entry]);
  });
});

test('a torn or corrupt project index is rejected, and a verified staging record is promoted', () => {
  withStorage((store) => {
    const entry = createProjectEntry('Recovered', 2, '{}');
    assert.equal(saveProjectsIndex([entry]), true);
    const good = store.getItem(MAIN_KEY)!;
    // Simulate a crash mid-swap: verified record in staging, corrupt main record.
    store.setItem(TMP_KEY, good);
    const envelope = JSON.parse(good);
    store.setItem(MAIN_KEY, JSON.stringify({ ...envelope, payload: '[]' })); // checksum mismatch
    assert.deepEqual(loadProjectsIndex(), [entry]);
    assert.equal(store.getItem(MAIN_KEY), good); // promoted
    assert.equal(store.getItem(TMP_KEY), null);
  });
});

test('a failed write reports an error and never destroys the previous record', () => {
  withStorage((store) => {
    const first = createProjectEntry('Keep me', 1, '{}');
    assert.equal(saveProjectsIndex([first]), true);
    const before = store.getItem(MAIN_KEY);
    store.failWrites = true;
    let errors = 0;
    assert.equal(saveProjectsIndex([createProjectEntry('Nope', 1, '{}')], () => { errors++; }), false);
    assert.equal(errors, 1);
    store.failWrites = false;
    assert.equal(store.getItem(MAIN_KEY), before);
    assert.deepEqual(loadProjectsIndex(), [first]);
  });
});

test('project index is unavailable safely when localStorage is missing', () => {
  assert.deepEqual(loadProjectsIndex(), []);
  let errors = 0;
  assert.equal(saveProjectsIndex([], () => { errors++; }), false);
  assert.equal(errors, 1);
});

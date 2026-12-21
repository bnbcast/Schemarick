import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectListing,
  filterProjects,
  normalizeSearchText,
  paginateProjects,
  sortProjects,
  virtualWindow,
  type ProjectListEntry
} from '../src/studio/persistence-listing.ts';

function makeProjects(n: number): ProjectListEntry[] {
  const names = ['Blink 🔌', '电路板', 'Amp Δ', 'café', 'sensor board', 'Ω filter'];
  return Array.from({ length: n }, (_, i) => ({
    id: `p${String(i).padStart(5, '0')}`,
    name: `${names[i % names.length]} ${i % 17}`,
    ts: 1_000_000 + (i % 50),
    updatedAt: 2_000_000 + (i % 50),
    count: i % 13,
    pinned: i % 7 === 0
  }));
}

test('search normalizes Unicode and requires every token (0541)', () => {
  assert.equal(normalizeSearchText('  CAFÉ   Board '), 'café board');
  assert.equal(normalizeSearchText('e\u0301'), 'é'); // decomposed → NFC composed
  const list = [
    { id: 'a', name: 'Blink LED 🔌', ts: 1 },
    { id: 'b', name: '电路板 rev 2', ts: 2 },
    { id: 'c', name: 'servo BLINK', ts: 3 }
  ];
  assert.deepEqual(filterProjects(list, { query: 'blink' }).map((p) => p.id), ['a', 'c']);
  assert.deepEqual(filterProjects(list, { query: 'blink 🔌' }).map((p) => p.id), ['a']);
  assert.deepEqual(filterProjects(list, { query: '电路' }).map((p) => p.id), ['b']);
  assert.deepEqual(filterProjects(list, { query: 'e\u0301' }), []); // no accents in this list
  assert.deepEqual(filterProjects(list, { query: '   ' }).length, 3);
  assert.deepEqual(filterProjects(list, { ids: ['b'] }).map((p) => p.id), ['b']);
});

test('sorting is stable and deterministic with an id tie-breaker (0541)', () => {
  const list = makeProjects(5000);
  const byName = sortProjects(list, 'name');
  for (let i = 1; i < byName.length; i++) {
    const prev = byName[i - 1];
    const cur = byName[i];
    assert.ok(prev !== undefined && cur !== undefined, `missing entry at ${i}`);
    const a = normalizeSearchText(prev.name);
    const b = normalizeSearchText(cur.name);
    assert.ok(a < b || (a === b && prev.id < cur.id), `order broken at ${i}`);
  }
  const byUpdated = sortProjects(list, 'updated');
  assert.equal(byUpdated[0]?.id, 'p00049'); // newest updatedAt first
  assert.equal(byUpdated.at(-1)?.updatedAt, 2_000_000); // oldest updatedAt last
  // Sorting twice and a shuffled copy give identical results.
  assert.deepEqual(sortProjects(list, 'updated').map((p) => p.id), byUpdated.map((p) => p.id));
  assert.deepEqual(sortProjects(list.slice().reverse(), 'updated').map((p) => p.id), byUpdated.map((p) => p.id));
  const ascending = sortProjects(list, 'name', 'asc');
  assert.deepEqual(sortProjects(list, 'name', 'asc').map((p) => p.id), ascending.map((p) => p.id));
});

test('pagination clamps pages and page sizes for very large lists (0532)', () => {
  const list = makeProjects(5000);
  const first = paginateProjects(list, { page: 1, pageSize: 50 });
  assert.equal(first.items.length, 50);
  assert.equal(first.total, 5000);
  assert.equal(first.pageCount, 100);
  assert.equal(first.hasPrev, false);
  assert.equal(first.hasNext, true);
  const last = paginateProjects(list, { page: 999, pageSize: 50 });
  assert.equal(last.page, 100);
  assert.equal(last.items.length, 50);
  assert.equal(last.hasNext, false);
  assert.equal(paginateProjects(list, { page: -3, pageSize: 10_000 }).pageSize, 200); // bounded
  const empty = paginateProjects([], {});
  assert.equal(empty.pageCount, 1);
  assert.equal(empty.items.length, 0);
});

test('virtual scroll windows cover the viewport at every edge (0532)', () => {
  const base = { viewportHeight: 600, itemHeight: 40, totalItems: 5000, overscan: 2 };
  const top = virtualWindow({ ...base, scrollTop: 0 });
  assert.equal(top.startIndex, 0);
  assert.equal(top.endIndex, 17);
  assert.equal(top.offsetTop, 0);
  assert.equal(top.totalHeight, 200_000);
  assert.equal(top.visibleCount, 15);

  const middle = virtualWindow({ ...base, scrollTop: 10_000 });
  assert.equal(middle.startIndex, 248);
  assert.equal(middle.endIndex, 267);
  assert.equal(middle.offsetTop, 248 * 40);

  const bottom = virtualWindow({ ...base, scrollTop: 1_000_000 });
  assert.equal(bottom.endIndex, 5000);
  assert.ok(bottom.startIndex < 5000);

  const empty = virtualWindow({ ...base, totalItems: 0, scrollTop: 500 });
  assert.deepEqual([empty.startIndex, empty.endIndex, empty.totalHeight], [0, 0, 0]);
});

test('the listing pipeline stays deterministic with thousands of entries (0541)', () => {
  const list = makeProjects(5000);
  const run = () => buildProjectListing(list, { query: 'blink 1', pinnedOnly: true, sort: 'name', page: 2, pageSize: 20 });
  const a = run();
  const b = run();
  assert.deepEqual(a.items.map((p) => p.id), b.items.map((p) => p.id));
  assert.ok(a.items.every((p) => p.pinned && normalizeSearchText(p.name).includes('blink')));
  assert.equal(a.page, 2);
  // Every page of a full traversal contains each project exactly once.
  const seen = new Set<string>();
  const firstPage = buildProjectListing(list, { sort: 'updated', pageSize: 100 });
  for (let page = 1; page <= firstPage.pageCount; page++) {
    for (const project of buildProjectListing(list, { sort: 'updated', page, pageSize: 100 }).items) {
      assert.ok(!seen.has(project.id), `duplicate ${project.id}`);
      seen.add(project.id);
    }
  }
  assert.equal(seen.size, 5000);
});

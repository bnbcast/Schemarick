import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import {
  analyzeSnapshotConflicts,
  assertSnapshotCommitAllowed,
  createGitCommit,
  createBranch,
  deleteBranch,
  findConflictMarkers,
  formatGitBundleJson,
  formatPatchBundle,
  getHeadCommit,
  initGitRepo,
  isSafeGitRefName,
  stableStringify,
  switchBranch,
  DuplicateActionGuard,
  type WorkspaceSnapshot
} from '../src/studio/git-vcs.ts';
import {
  AuditTrail,
  DesignReviewStore,
  buildDesignReviewPackPdf,
  revisionEditPolicy
} from '../src/studio/git-review.ts';
import {
  ContentAddressedStore,
  applyHardwareConflictChoices,
  buildHardwareConflicts,
  canonicalManifestJson,
  classifyVcsAsset,
  computeSemanticHardwareDiff,
  computeVirtualWindow,
  createAssetReference,
  createReleaseTag,
  filterIgnoredPaths,
  formatRepoSize,
  hashObject,
  hmacSha256Hex,
  isPathIgnored,
  measureRepoBytes,
  parseGitignore,
  planBranchSwitch,
  pruneGitRepo,
  readVerifiedObject,
  resolveAssetReference,
  resolveDirtySwitch,
  sha256Hex,
  validateReleaseCommit,
  verifyContentHash,
  verifyReleaseTag
} from '../src/studio/git-hardening.ts';

function makeSnapshot(overrides?: Partial<WorkspaceSnapshot>): WorkspaceSnapshot {
  const circuit = JSON.stringify({
    instances: [{ k: 'U1', slug: 'uno', x: 100, y: 120, rot: 0, params: { speed: 16 } }],
    wires: [{ a: { k: 'U1', pin: 'D13' }, b: { k: 'D1', pin: 'A' }, color: '#ef4444' }]
  });
  return {
    projectTitle: 'Blink',
    presetId: 'blink',
    circuitJson: circuit,
    instancesCount: 1,
    wiresCount: 1,
    schLayoutJson: '{"U1":{"x":10,"y":20}}',
    pcbLayoutJson: '{"U1":{"x":50,"y":40}}',
    codeFiles: { 'main.ino': 'void setup() {}\n' },
    mainFile: 'main.ino',
    ...overrides
  };
}

/* ------------------------- 0667 canonical JSON ------------------------- */

test('0667 stable JSON sorts keys recursively so key order never shows as a change', () => {
  assert.equal(stableStringify({ b: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"b":1}');
  assert.equal(stableStringify({ b: 1, a: { d: 2, c: 3 } }), stableStringify({ a: { c: 3, d: 2 }, b: 1 }));
  assert.equal(stableStringify([{ z: 1, a: 2 }]), '[{"a":2,"z":1}]');
  const repo = initGitRepo(makeSnapshot());
  assert.equal(formatGitBundleJson(repo, '2026-01-01T00:00:00.000Z'), formatGitBundleJson(repo, '2026-01-01T00:00:00.000Z'));
});

/* ------------------------ 0668 semantic hardware diff ------------------------ */

test('0668 semantic diff reports moved parts, value/net changes, bendpoints, and DRC delta', () => {
  const base = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 100, y: 120, rot: 0, params: { speed: 16 } },
        { k: 'R1', slug: 'resistor', x: 10, y: 10, rot: 0, params: { ohms: 220 } }
      ],
      wires: [
        { id: 'W1', a: { k: 'U1', pin: 'D13' }, b: { k: 'R1', pin: '1' }, color: '#ef4444' },
        { id: 'W2', a: { k: 'R1', pin: '2' }, b: { k: 'D1', pin: 'A' }, color: '#22c55e', points: [[0, 0], [5, 5]] }
      ]
    }),
    instancesCount: 2,
    wiresCount: 2
  });
  const current = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 140, y: 120, rot: 0, params: { speed: 16 } },
        { k: 'U2', slug: 'led', x: 50, y: 50, rot: 0, params: {} }
      ],
      wires: [
        { id: 'W1', a: { k: 'U1', pin: 'D13' }, b: { k: 'U2', pin: 'A' }, color: '#ef4444' },
        { id: 'W2', a: { k: 'R1', pin: '2' }, b: { k: 'D1', pin: 'A' }, color: '#22c55e', points: [[0, 0], [9, 9]] }
      ]
    }),
    instancesCount: 2,
    wiresCount: 2
  });
  const diff = computeSemanticHardwareDiff(base, current, { base: ['DRC_E1', 'DRC_E2'], current: ['DRC_E2', 'DRC_E3'] });
  assert.deepEqual(diff.partsAdded, ['U2']);
  assert.deepEqual(diff.partsRemoved, ['R1']);
  assert.deepEqual(diff.partsMoved, [{ id: 'U1', from: { x: 100, y: 120 }, to: { x: 140, y: 120 } }]);
  assert.equal(diff.netsChanged.length, 1);
  assert.equal(diff.netsChanged[0]?.id, 'W1');
  assert.deepEqual(diff.bendpointsChanged, ['W2']);
  assert.deepEqual(diff.drcDelta.added, ['DRC_E3']);
  assert.deepEqual(diff.drcDelta.resolved, ['DRC_E1']);
  assert.equal(diff.drcDelta.unchanged, 1);
  assert.match(diff.summary, /moved/);
  assert.equal(computeSemanticHardwareDiff(null, current).partsAdded.length, 2);
});

/* -------------------- 0669 conflict markers block commits -------------------- */

test('0669 conflict markers and structural corruption block committing', () => {
  const conflicted = 'void setup() {\n<<<<<<< HEAD\n  pinMode(13, OUTPUT);\n=======\n  pinMode(9, OUTPUT);\n>>>>>>> feature/pwm\n}\n';
  const hits = findConflictMarkers(conflicted, 'firmware/main.ino');
  assert.deepEqual(hits.map((h) => h.marker), ['<<<<<<<', '=======', '>>>>>>>']);
  assert.equal(hits[0]?.path, 'firmware/main.ino');
  assert.deepEqual(findConflictMarkers('a\n=======\nb\n'), []);

  const snapshot = makeSnapshot({ codeFiles: { 'main.ino': conflicted } });
  const report = analyzeSnapshotConflicts(snapshot);
  assert.equal(report.blocked, true);
  assert.throws(() => assertSnapshotCommitAllowed(snapshot), /Unresolved merge conflicts/);

  const structural = analyzeSnapshotConflicts(makeSnapshot({ circuitJson: '{"instances": [' }));
  assert.equal(structural.blocked, true);
  assert.match(structural.structural[0] ?? '', /invalid JSON/);

  const clean = makeSnapshot();
  assert.equal(analyzeSnapshotConflicts(clean).blocked, false);
  assert.doesNotThrow(() => assertSnapshotCommitAllowed(clean));
});

/* ------------------ 0670 visual conflict resolution model ------------------ */

test('0670 per-component conflicts can Keep Ours / Keep Theirs / stay unresolved', () => {
  const base = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 0, y: 0, params: { value: '1k' } },
        { k: 'R1', slug: 'resistor', x: 1, y: 1, params: {} }
      ],
      wires: []
    })
  });
  const ours = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 10, y: 0, params: { value: '2k' } },
        { k: 'R1', slug: 'resistor', x: 2, y: 1, params: {} }
      ],
      wires: []
    })
  });
  const theirs = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 20, y: 0, params: { value: '1k' } },
        { k: 'R1', slug: 'resistor', x: 5, y: 1, params: {} }
      ],
      wires: []
    })
  });
  const conflicts = buildHardwareConflicts(base, ours, theirs);
  assert.equal(conflicts.length, 2, JSON.stringify(conflicts.map((c) => c.key)));
  const xConflict = conflicts.find((c) => c.id === 'U1' && c.field === 'x');
  assert.ok(xConflict);
  assert.equal(xConflict.ours, 10);
  assert.equal(xConflict.theirs, 20);
  assert.equal(xConflict.recommended, 'ours');
  const r1Conflict = conflicts.find((c) => c.id === 'R1');
  assert.ok(r1Conflict);

  const partial = applyHardwareConflictChoices(conflicts, { [xConflict.key]: 'theirs' });
  assert.equal(partial.resolved, 1);
  assert.deepEqual(partial.unresolved, [r1Conflict.key]);
  assert.equal(partial.merged[xConflict.key], 20);

  const all = applyHardwareConflictChoices(conflicts, { [xConflict.key]: 'ours', [r1Conflict.key]: 'theirs' });
  assert.equal(all.resolved, 2);
  assert.equal(all.unresolved.length, 0);

  // Delete-vs-modify recommends the surviving side.
  const deleted = makeSnapshot({
    circuitJson: JSON.stringify({ instances: [{ k: 'U1', slug: 'uno', x: 0, y: 0 }], wires: [] })
  });
  const modifyVsDelete = buildHardwareConflicts(base, deleted, theirs);
  const deleteConflict = modifyVsDelete.find((c) => c.id === 'R1' && c.field === 'x');
  assert.ok(deleteConflict);
  assert.equal(deleteConflict.ours, undefined);
  assert.equal(deleteConflict.theirs, 5);
  assert.equal(deleteConflict.recommended, 'theirs');
});

/* -------------------- SHA-256 / HMAC correctness -------------------- */

test('pure TS SHA-256 and HMAC-SHA256 match Node crypto', () => {
  for (const sample of ['', 'abc', 'hello world', 'x'.repeat(4096), JSON.stringify({ parts: [1, 2, 3] })]) {
    assert.equal(sha256Hex(sample), createHash('sha256').update(sample).digest('hex'));
    assert.equal(hmacSha256Hex('secret', sample), createHmac('sha256', 'secret').update(sample).digest('hex'));
  }
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

/* -------------------- 0672 signed release tags -------------------- */

test('0672 release tags bind immutable DRC/ERC/BOM manifests with a verifiable signature', () => {
  const manifests = {
    drc: '{"errors":[],"warnings":[{"id":"W1"}]}',
    erc: '{"errors":[]}',
    bom: '{"items":[{"ref":"R1","qty":1}]}'
  };
  const tag = createReleaseTag({
    name: 'v1.0.0-revA',
    commitId: 'abcdef1',
    manifests,
    signedBy: 'Ada <ada@example.com>',
    signingKey: 'release-key',
    createdAtIso: '2026-01-01T00:00:00.000Z'
  });
  assert.equal(tag.immutable, true);
  assert.equal(tag.name, 'v1.0.0-revA');
  assert.match(tag.signature, /^[0-9a-f]{64}$/);
  assert.equal(verifyReleaseTag(tag, 'release-key').valid, true);

  assert.equal(verifyReleaseTag(tag, 'wrong-key').valid, false);
  const tampered = { ...tag, manifests: { ...tag.manifests, bom: '{"items":[]}' } };
  const tamperedResult = verifyReleaseTag(tampered, 'release-key');
  assert.equal(tamperedResult.valid, false);
  assert.ok(tamperedResult.errors.some((e) => /bom manifest hash/.test(e)));

  assert.throws(() => createReleaseTag({ ...{ name: '-bad', commitId: 'abcdef1', manifests, signedBy: 'A', signingKey: 'k' } }), /Invalid release tag/);
  assert.throws(() => canonicalManifestJson('not json'), /not valid JSON/);
  assert.equal(isSafeGitRefName(tag.name), true);
});

/* ------------------ 0673 release commit metadata validation ------------------ */

test('0673 release commits require an author identity and non-empty message', () => {
  assert.equal(validateReleaseCommit({ authorName: 'Ada', authorEmail: 'ada@example.com', message: 'Release rev A' }).ok, true);
  assert.equal(validateReleaseCommit({ authorName: '  ', authorEmail: 'ada@example.com', message: 'x' }).ok, false);
  assert.equal(validateReleaseCommit({ authorName: 'Ada', authorEmail: 'not-an-email', message: 'x' }).ok, false);
  assert.equal(validateReleaseCommit({ authorName: 'Ada', authorEmail: 'ada@example.com', message: '   ' }).ok, false);
  const result = validateReleaseCommit({ authorName: '', authorEmail: 'bad', message: '' });
  assert.equal(result.errors.length, 3);
});

/* ---------------------- 0674 dirty branch switch ---------------------- */

test('0674 switching with uncommitted changes offers stash/commit/discard', () => {
  const clean = planBranchSwitch({ currentBranch: 'main', targetBranch: 'feature', diffs: [] });
  assert.equal(clean.dirty, false);
  assert.equal(clean.canSwitch, true);
  assert.deepEqual(clean.options, []);
  assert.equal(resolveDirtySwitch(clean, 'stash'), 'switch');

  const dirty = planBranchSwitch({ currentBranch: 'main', targetBranch: 'feature', diffs: [{ path: 'a' }, { path: 'b' }, { path: 'a' }] });
  assert.equal(dirty.dirty, true);
  assert.equal(dirty.canSwitch, false);
  assert.deepEqual(dirty.options, ['stash', 'commit', 'discard']);
  assert.deepEqual(dirty.changedPaths, ['a', 'b']);
  assert.match(dirty.warning, /Stash, commit, or discard/);
  assert.equal(resolveDirtySwitch(dirty, 'stash'), 'stash-then-switch');
  assert.equal(resolveDirtySwitch(dirty, 'commit'), 'commit-then-switch');
  assert.equal(resolveDirtySwitch(dirty, 'discard'), 'discard-then-switch');
});

/* ---------------- 0675 binary asset references ---------------- */

test('0675 binary and oversized assets become content-addressed references', () => {
  assert.equal(classifyVcsAsset('capture.png', 100).storage, 'content-addressed');
  assert.equal(classifyVcsAsset('notes.txt', 100).storage, 'inline');
  assert.equal(classifyVcsAsset('big.txt', 400_000).storage, 'content-addressed');
  const ref = createAssetReference('binary-ish payload', 'image/png');
  assert.match(ref.ref, /^sha256:[0-9a-f]{64}$/);
  assert.equal(ref.size, 'binary-ish payload'.length);
  const store = { [ref.hash]: 'binary-ish payload' };
  const resolved = resolveAssetReference(ref, store);
  assert.equal(resolved.verified, true);
  assert.equal(resolved.content, 'binary-ish payload');
  assert.throws(() => resolveAssetReference(ref, { [ref.hash]: 'tampered' }), /failed verification/);
  assert.throws(() => resolveAssetReference(ref, {}), /not found/);
});

/* ---------------- 0676 content-addressed object verification ---------------- */

test('0676 content-addressed objects are SHA-256 verified on every read', () => {
  const store = new ContentAddressedStore();
  const hash = store.put('hello schemarick');
  assert.equal(hash, hashObject('hello schemarick'));
  assert.match(hash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(store.get(hash), 'hello schemarick');
  assert.equal(verifyContentHash('hello schemarick', hash), true);
  assert.equal(verifyContentHash('hello schemarick!', hash), false);
  assert.equal(verifyContentHash('hello schemarick', 'not-a-hash'), false);
  assert.equal(store.has(hash), true);
  assert.throws(() => readVerifiedObject({ [hash]: 'corrupted' }, hash), /failed content verification/);
  assert.throws(() => readVerifiedObject({}, hash), /not found/);
  assert.deepEqual(store.stats(), { objects: 1, bytes: hash.length + 'hello schemarick'.length });
  assert.deepEqual(store.pruneGarbage([]), { removed: [hash] });
  assert.equal(store.has(hash), false);
});

/* ------------------ 0677 repository growth caps / prune ------------------ */

test('0677 prune drops unreachable commits but never reachable history', () => {
  let repo = initGitRepo(makeSnapshot());
  repo = createBranch(repo, 'scratch');
  const orphan = createGitCommit(repo, makeSnapshot({ instancesCount: 9 }), 'scratch experiment');
  repo = orphan.repo;
  const orphanId = orphan.commit.id;
  repo = switchBranch(repo, 'main').repo;
  repo = deleteBranch(repo, 'scratch', { force: true });
  assert.ok(repo.commits[orphanId]);
  const before = measureRepoBytes(repo);
  const pruned = pruneGitRepo(repo, { maxBytes: 1 });
  assert.ok(pruned.removedCommits.includes(orphanId));
  assert.equal(pruned.repo.commits[orphanId], undefined);
  assert.ok(pruned.reclaimedBytes > 0);
  assert.ok(pruned.sizeBytes < before);
  assert.equal(pruned.overBudget, true);
  assert.ok(getHeadCommit(pruned.repo));
  assert.equal(pruned.repo.branches.main, repo.branches.main);
  assert.match(pruned.displaySize, /B|KB|MB/);
  assert.match(formatRepoSize(2048), /KB/);
  assert.match(formatRepoSize(3 * 1024 * 1024), /MB/);
});

/* ---------------------- 0678 patch bundle export ---------------------- */

test('0678 patch bundles export branch history as reviewable mbox patches', () => {
  let repo = initGitRepo(makeSnapshot(), 'Ada <ada@example.com>');
  repo = createGitCommit(repo, makeSnapshot({ codeFiles: { 'main.ino': 'void loop() {}\n' } }), 'Update firmware').repo;
  const bundle = formatPatchBundle(repo);
  assert.match(bundle, /^From [0-9a-f]{7} Mon Sep 17 00:00:00 2001/m);
  assert.match(bundle, /Subject: \[PATCH\] Initial commit/);
  assert.match(bundle, /Subject: \[PATCH\] Update firmware/);
  assert.match(bundle, /--- a\/firmware\/main.ino/);
  assert.match(bundle, /\+\+\+ b\/firmware\/main.ino/);
  assert.match(bundle, /^\+.*void loop/m);
  assert.match(bundle, /-- \n2\.43\.0/);
  const limited = formatPatchBundle(repo, { limit: 1 });
  assert.equal((limited.match(/Subject: \[PATCH\]/g) ?? []).length, 1);
  assert.match(limited, /Update firmware/);
});

/* ------------------ 0679 / 0680 review comments & threads ------------------ */

test('0679/0680 review comments anchor to ids/revisions and threads resolve, reopen, and filter', () => {
  let now = 0;
  const store = new DesignReviewStore(() => new Date(1_700_000_000_000 + now++ * 1000).toISOString());
  const thread = store.addThread({ revisionId: 'revA', anchor: { kind: 'component', componentId: 'U1' }, author: 'Ada', text: 'Check decoupling cap' });
  assert.equal(thread.anchor.kind, 'component');
  store.reply(thread.threadId, 'Bob', 'Agree, moving C3');
  assert.equal(store.isOpen(thread.threadId), true);
  assert.equal(store.resolve(thread.threadId, 'Ada'), true);
  assert.equal(store.resolve(thread.threadId, 'Ada'), false);
  assert.equal(store.filter({ resolved: true }).length, 2);
  assert.equal(store.reopen(thread.threadId, 'Bob'), true);
  assert.equal(store.filter({ resolved: false }).length, 2);
  assert.equal(store.filter({ revisionId: 'revB' }).length, 0);
  assert.equal(store.filter({ anchorKind: 'net' }).length, 0);
  assert.equal(store.filter({ author: 'Bob' }).length, 2);
  assert.equal(store.filter({ text: 'decoupling' }).length, 2);

  const netThread = store.addThread({ revisionId: 'revA', anchor: { kind: 'net', netId: 'N$1' }, author: 'Ada', text: 'Net too wide' });
  store.addThread({ revisionId: 'revB', anchor: { kind: 'coordinate', sheetId: 'sheet1', x: 10, y: 20 }, author: 'Cid', text: 'Silk overlap' });
  assert.equal(store.filter({ anchorKind: 'net' })[0]?.threadId, netThread.threadId);
  assert.equal(store.filter({ anchorKind: 'coordinate' }).length, 1);

  const audit = store.exportAudit();
  assert.ok(audit.some((e) => e.action === 'created'));
  assert.ok(audit.some((e) => e.action === 'resolved'));
  assert.ok(audit.some((e) => e.action === 'reopened'));
  assert.throws(() => store.addThread({ revisionId: 'revA', anchor: { kind: 'component', componentId: '' }, author: 'A', text: 'x' }), /component id/);
  assert.throws(() => store.addThread({ revisionId: '', anchor: { kind: 'net', netId: 'N1' }, author: 'A', text: 'x' }), /revision id/);
});

/* ---------------------- 0681 released revision edits ---------------------- */

test('0681 editing Released or In Fabrication revisions warns and suggests a new branch', () => {
  assert.equal(revisionEditPolicy('Draft').severity, 'none');
  assert.equal(revisionEditPolicy('In Review').severity, 'none');
  const released = revisionEditPolicy('Released', 'edit');
  assert.equal(released.severity, 'critical');
  assert.equal(released.suggestedAction, 'create-revision-branch');
  assert.match(released.warning, /Released/);
  const fab = revisionEditPolicy('In Fabrication', 'move');
  assert.equal(fab.severity, 'critical');
  assert.match(fab.warning, /In Fabrication/);
  assert.equal(revisionEditPolicy('Archived').severity, 'warning');
});

/* ---------------------------- 0691 audit trail ---------------------------- */

test('0691 audit trail records actors/targets and exports JSON and escaped CSV', () => {
  let now = 0;
  const trail = new AuditTrail(() => `2026-01-01T00:00:0${now++}.000Z`);
  trail.record({ actor: 'Ada', action: 'moved', targetKind: 'component', targetId: 'U1', detail: 'x: 10 -> 20' });
  trail.record({ actor: 'Bob', action: 'changed', targetKind: 'rule', targetId: 'DRC-CLEARANCE', detail: '0.2 -> 0.25' });
  trail.record({ actor: 'Ada', action: 'approved', targetKind: 'release-gate', targetId: 'gate-1', detail: 'contains, comma and "quotes"' });
  assert.equal(trail.size(), 3);
  assert.equal(trail.filter({ actor: 'Ada' }).length, 2);
  assert.equal(trail.filter({ targetKind: 'rule' }).length, 1);
  assert.equal(trail.filter({ sinceIso: '2026-01-01T00:00:01.000Z' }).length, 2);
  const parsed = JSON.parse(trail.exportJson()) as Array<{ actor: string }>;
  assert.equal(parsed.length, 3);
  const csv = trail.exportCsv();
  assert.match(csv, /^id,at,actor,action,targetKind,targetId,detail/);
  assert.match(csv, /"contains, comma and ""quotes"""/);
  assert.equal(csv.split('\n').length, 4);
});

/* ------------------------ 0692 virtualized history ------------------------ */

test('0692 virtual window keeps a 1,000+ commit history cheap to render', () => {
  const window = computeVirtualWindow({ total: 1200, scrollTop: 4000, viewportHeight: 400, rowHeight: 40, overscan: 4 });
  assert.equal(window.totalHeight, 48_000);
  assert.equal(window.startIndex, 96);
  assert.equal(window.endIndex, 114);
  assert.equal(window.offsetY, 96 * 40);
  assert.equal(window.visibleCount, 18);
  const atEnd = computeVirtualWindow({ total: 1200, scrollTop: 47_999, viewportHeight: 400, rowHeight: 40 });
  assert.equal(atEnd.endIndex, 1200);
  assert.ok(atEnd.startIndex > 1100);
  const clamped = computeVirtualWindow({ total: 1200, scrollTop: -50, viewportHeight: 400, rowHeight: 40, overscan: 0 });
  assert.equal(clamped.startIndex, 0);
  assert.deepEqual(computeVirtualWindow({ total: 0, scrollTop: 0, viewportHeight: 400, rowHeight: 40 }), {
    startIndex: 0,
    endIndex: 0,
    offsetY: 0,
    totalHeight: 0,
    visibleCount: 0
  });
});

/* ---------------------- 0695 .gitignore-style patterns ---------------------- */

test('0695 gitignore patterns handle globs, anchoring, directory rules, and negation', () => {
  const rules = parseGitignore(['# comment', '*.tmp', 'build/', '/scratch', '!keep.tmp', 'captures/**/*.csv', ''].join('\n'));
  assert.equal(isPathIgnored(rules, 'a/b.tmp'), true);
  assert.equal(isPathIgnored(rules, 'keep.tmp'), false);
  assert.equal(isPathIgnored(rules, 'src/build/out.js'), true);
  assert.equal(isPathIgnored(rules, 'scratch/notes.md'), true);
  assert.equal(isPathIgnored(rules, 'src/scratch/notes.md'), false);
  assert.equal(isPathIgnored(rules, 'captures/a/b.csv'), true);
  assert.equal(isPathIgnored(rules, 'captures/b.csv'), true);
  assert.equal(isPathIgnored(rules, 'captures/b.txt'), false);
  const filtered = filterIgnoredPaths(rules, ['main.ino', 'debug.tmp', 'captures/x.csv', 'docs/readme.md']);
  assert.deepEqual(filtered.ignored, ['debug.tmp', 'captures/x.csv']);
  assert.deepEqual(filtered.kept, ['main.ino', 'docs/readme.md']);
});

/* ------------------ 0696 duplicate commit/merge/sync guard ------------------ */

test('0696 double-clicks inside the cooldown are blocked from creating duplicates', () => {
  let now = 1000;
  const guard = new DuplicateActionGuard(750, () => now);
  assert.equal(guard.shouldBlock('commit:head1:msg'), false);
  assert.equal(guard.shouldBlock('commit:head1:msg'), true);
  assert.equal(guard.shouldBlock('commit:head1:other'), false);
  now = 1800;
  assert.equal(guard.shouldBlock('commit:head1:msg'), false);
  guard.reset('commit:head1:msg');
  assert.equal(guard.shouldBlock('commit:head1:msg'), false);
  guard.reset();
  now = 1800;
  assert.equal(guard.shouldBlock('merge:x'), false);
  assert.equal(guard.shouldBlock('merge:x'), true);
});

/* --------------------- 0699 design review PDF pack --------------------- */

test('0699 design review pack produces a structurally valid PDF', () => {
  const pdf = buildDesignReviewPackPdf({
    title: 'Design Review Pack: Blink',
    revisionId: 'revA',
    generatedAtIso: '2026-01-01T00:00:00.000Z',
    diffSummary: '+1 part · 2 net changes · 1 DRC fixed',
    drcStatus: '0 errors, 2 warnings',
    openComments: [
      { id: 'thread_1', anchor: 'component:U1', author: 'Ada', text: 'Check decoupling capacitor (C3) placement' },
      { id: 'thread_2', anchor: 'net:N$1', author: 'Bob', text: 'Trace is too narrow for 2A' }
    ]
  });
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.ok(pdf.endsWith('%%EOF\n'));
  assert.match(pdf, /\/Type \/Catalog/);
  assert.match(pdf, /\/Type \/Page/);
  assert.match(pdf, /Design Review Pack: Blink/);
  assert.match(pdf, /OPEN COMMENTS/);
  const startxref = pdf.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxref);
  assert.equal(pdf.slice(Number(startxref[1]), Number(startxref[1]) + 4), 'xref');
  assert.match(pdf, /xref\n0 6\n0000000000 65535 f/);
});

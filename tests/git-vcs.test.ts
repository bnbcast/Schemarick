import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkoutCommit,
  computeCommitHash,
  computeLineDiff,
  computeWorkspaceDiff,
  createBranch,
  createGitCommit,
  deleteBranch,
  findMergeBase,
  getBranchCommitHistory,
  getHeadCommit,
  initGitRepo,
  isCommitAncestor,
  loadGitRepo,
  mergeBranchIntoCurrent,
  revertCommit,
  sanitizeBranchName,
  saveGitRepo,
  stageAllFiles,
  switchBranch,
  toggleStageFile,
  verifyGitCommitObject,
  type WorkspaceSnapshot
} from '../src/studio/git-vcs.ts';

function makeSnapshot(overrides?: Partial<WorkspaceSnapshot>): WorkspaceSnapshot {
  const baseCircuit = JSON.stringify({
    instances: [{ k: 'U1', slug: 'uno', x: 100, y: 120, rot: 0 }],
    wires: [{ a: { k: 'U1', pin: 'D13' }, b: { k: 'D1', pin: 'A' }, color: '#ef4444' }]
  });
  return {
    projectTitle: 'Blink LED',
    presetId: 'blink',
    circuitJson: baseCircuit,
    instancesCount: 1,
    wiresCount: 1,
    schLayoutJson: '{"U1":{"x":10,"y":20}}',
    pcbLayoutJson: '{"U1":{"x":50,"y":40}}',
    codeFiles: { 'main.ino': 'void setup() {\n  pinMode(13, OUTPUT);\n}\n' },
    mainFile: 'main.ino',
    ...overrides
  };
}

test('computeCommitHash produces stable 7-char lowercase hex hashes', () => {
  const a = computeCommitHash('hello-world');
  const b = computeCommitHash('hello-world');
  const c = computeCommitHash('different');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{7}$/);
});

test('computeWorkspaceDiff detects board, schematic, pcb, and firmware code changes', () => {
  const base = makeSnapshot();
  const next = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 100, y: 120, rot: 0 },
        { k: 'R1', slug: 'resistor', x: 220, y: 140, rot: 0 }
      ],
      wires: [{ a: { k: 'U1', pin: 'D13' }, b: { k: 'D1', pin: 'A' }, color: '#ef4444' }]
    }),
    instancesCount: 2,
    schLayoutJson: '{"U1":{"x":40,"y":20}}',
    pcbLayoutJson: '{"U1":{"x":80,"y":40}}',
    codeFiles: {
      'main.ino': 'void setup() {\n  pinMode(13, OUTPUT);\n  Serial.begin(9600);\n}\n',
      'sensors.h': '#define THRESHOLD 512\n'
    }
  });

  const diffs = computeWorkspaceDiff(base, next);
  const paths = diffs.map((d) => d.path);
  assert.ok(paths.includes('workspace/board.brd'));
  assert.ok(paths.includes('workspace/Schematic_1.sch'));
  assert.ok(paths.includes('workspace/layout.pcb'));
  assert.ok(paths.includes('firmware/main.ino'));
  assert.ok(paths.includes('firmware/sensors.h'));

  const codeDiff = diffs.find((d) => d.path === 'firmware/main.ino');
  assert.ok(codeDiff);
  assert.equal(codeDiff.additions, 1);
  assert.equal(codeDiff.deletions, 0);
});

test('initGitRepo, staging, commit, branch, switch, merge, and checkout preserve full synchronized state', () => {
  const snap0 = makeSnapshot();
  let repo = initGitRepo(snap0, 'Engineer');
  const rootHead = getHeadCommit(repo);
  assert.ok(rootHead);
  assert.equal(repo.currentBranch, 'main');
  assert.equal(computeWorkspaceDiff(rootHead.snapshot, snap0).length, 0);

  // Create feature branch and commit code + board edit
  repo = createBranch(repo, 'feature/pwm dimmer');
  assert.equal(repo.currentBranch, 'feature/pwm-dimmer');

  const snap1 = makeSnapshot({
    codeFiles: { 'main.ino': 'void setup() {\n  pinMode(9, OUTPUT);\n}\n' },
    instancesCount: 2
  });
  const diffs = computeWorkspaceDiff(rootHead.snapshot, snap1);
  repo = stageAllFiles(repo, diffs);
  assert.equal(repo.stagedFiles.length, diffs.length);
  repo = toggleStageFile(repo, 'firmware/main.ino');
  assert.equal(repo.stagedFiles.includes('firmware/main.ino'), false);

  const committed = createGitCommit(repo, snap1, 'Switch LED to PWM pin 9');
  repo = committed.repo;
  assert.equal(repo.stagedFiles.length, 0);
  assert.equal(getBranchCommitHistory(repo).length, 2);

  // Switch back to main -> restores snap0
  const switched = switchBranch(repo, 'main');
  repo = switched.repo;
  assert.equal(repo.currentBranch, 'main');
  assert.equal(switched.snapshot.codeFiles['main.ino'], snap0.codeFiles['main.ino']);

  // Merge feature branch into main -> updates main with merge commit
  const merged = mergeBranchIntoCurrent(repo, 'feature/pwm-dimmer');
  repo = merged.repo;
  assert.equal(merged.commit.mergeParentId, committed.commit.id);
  assert.equal(merged.snapshot.codeFiles['main.ino'], snap1.codeFiles['main.ino']);

  // Checkout root commit -> restores initial state cleanly
  const checkedOut = checkoutCommit(repo, rootHead.id);
  assert.equal(checkedOut.snapshot.instancesCount, 1);

  // Delete feature branch now that we are on main
  repo = deleteBranch(repo, 'feature/pwm-dimmer');
  assert.equal(repo.branches['feature/pwm-dimmer'], undefined);
});

test('computeLineDiff and sanitizeBranchName handle edge cases cleanly', () => {
  const diff = computeLineDiff('a\nb\nc', 'a\nx\nc');
  assert.equal(diff.additions, 1);
  assert.equal(diff.deletions, 1);
  assert.equal(sanitizeBranchName('  feat / new sensor!! '), 'feat-/-new-sensor!!'.replace(/[^A-Za-z0-9/_.-]/g, ''));
});

test('revertCommit restores the parent snapshot as a new commit', () => {
  const snap0 = makeSnapshot();
  let repo = initGitRepo(snap0);
  const root = getHeadCommit(repo)!;
  repo = createGitCommit(repo, makeSnapshot({ codeFiles: { 'main.ino': 'changed' } }), 'change code').repo;
  const head = getHeadCommit(repo)!;
  const reverted = revertCommit(repo, head.id, 'Engineer');
  assert.equal(reverted.snapshot.codeFiles['main.ino'], snap0.codeFiles['main.ino']);
  assert.equal(reverted.commit.parentId, head.id);
  assert.match(reverted.commit.message, /^Revert "change code"/);
  assert.equal(getBranchCommitHistory(reverted.repo).length, 3);
  assert.throws(() => revertCommit(repo, root.id), /root commit/);
  assert.throws(() => revertCommit(repo, 'deadbee'), /not found/);
});

test('deleteBranch refuses unmerged commits unless forced, and ancestry follows merge parents', () => {
  let repo = initGitRepo(makeSnapshot());
  repo = createBranch(repo, 'feature/x');
  repo = createGitCommit(repo, makeSnapshot({ instancesCount: 5 }), 'feature work').repo;
  const featureHead = getHeadCommit(repo)!;
  repo = switchBranch(repo, 'main').repo;
  assert.throws(() => deleteBranch(repo, 'feature/x'), /not merged/);
  const merged = mergeBranchIntoCurrent(repo, 'feature/x');
  assert.equal(isCommitAncestor(merged.repo, featureHead.id, getHeadCommit(merged.repo)!.id), true);
  assert.equal(isCommitAncestor(merged.repo, 'missing', getHeadCommit(merged.repo)!.id), false);
  const afterMerge = deleteBranch(merged.repo, 'feature/x');
  assert.equal(afterMerge.branches['feature/x'], undefined);

  repo = createBranch(repo, 'feature/y');
  repo = createGitCommit(repo, makeSnapshot({ instancesCount: 7 }), 'unmerged').repo;
  repo = switchBranch(repo, 'main').repo;
  const forced = deleteBranch(repo, 'feature/y', { force: true });
  assert.equal(forced.branches['feature/y'], undefined);
});

test('branch entry points reject unsafe git ref names', () => {
  const repo = initGitRepo(makeSnapshot());
  assert.throws(() => switchBranch(repo, '-evil'), /Unsafe/);
  assert.throws(() => switchBranch(repo, 'a..b'), /Unsafe/);
  assert.throws(() => deleteBranch(repo, 'main'), /main/);
  assert.throws(() => deleteBranch(repo, 'bad~name'), /Unsafe/);
});

test('failed checkouts and merges never mutate the repo (atomic rollback)', () => {
  const repo = initGitRepo(makeSnapshot());
  const copy = structuredClone(repo);
  assert.throws(() => checkoutCommit(repo, 'missing'), /not found/);
  assert.throws(() => mergeBranchIntoCurrent(repo, 'missing'), /not found/);
  assert.deepEqual(repo, copy);
});

test('0666 complex real-world history: merge, revert, detached commits, and history limits', () => {
  let repo = initGitRepo(makeSnapshot(), 'Engineer');
  const rootId = getHeadCommit(repo)!.id;

  repo = createBranch(repo, 'feature/a');
  repo = createGitCommit(repo, makeSnapshot({ instancesCount: 2 }), 'feature A1').repo;
  const a1 = getHeadCommit(repo)!.id;
  repo = createGitCommit(repo, makeSnapshot({ instancesCount: 3 }), 'feature A2').repo;
  const a2 = getHeadCommit(repo)!.id;

  repo = switchBranch(repo, 'main').repo;
  repo = createGitCommit(repo, makeSnapshot({ codeFiles: { 'main.ino': '// main edit\n' } }), 'main M1').repo;
  const m1 = getHeadCommit(repo)!.id;

  const merged = mergeBranchIntoCurrent(repo, 'feature/a');
  repo = merged.repo;
  const mergeId = merged.commit.id;
  assert.equal(merged.commit.mergeParentId, a2);
  assert.equal(isCommitAncestor(repo, a1, mergeId), true);
  assert.equal(isCommitAncestor(repo, rootId, mergeId), true);
  assert.equal(isCommitAncestor(repo, m1, a2), false);
  assert.equal(findMergeBase(repo, mergeId, a2), a2);
  assert.equal(findMergeBase(repo, m1, a2), rootId);
  assert.equal(findMergeBase(repo, rootId, 'missing'), null);
  assert.throws(() => mergeBranchIntoCurrent(repo, 'feature/a'), /Already up to date/);

  // Reverting a merge restores the first parent's snapshot as a new commit.
  const reverted = revertCommit(repo, mergeId, 'Engineer');
  assert.equal(reverted.snapshot.codeFiles['main.ino'], '// main edit\n');
  assert.equal(reverted.commit.parentId, mergeId);
  repo = reverted.repo;

  // A detached commit from an older commit never moves `main`.
  const detached = checkoutCommit(repo, a1);
  assert.equal(detached.repo.detachedHeadId, a1);
  const experiment = createGitCommit(detached.repo, makeSnapshot({ instancesCount: 42 }), 'detached experiment', { author: 'Engineer' });
  assert.equal(experiment.repo.detachedHeadId, experiment.commit.id);
  assert.equal(experiment.repo.branches.main, repo.branches.main);

  const back = switchBranch(experiment.repo, 'main');
  assert.equal(back.repo.detachedHeadId, null);
  assert.equal(back.snapshot.instancesCount, 1);
  assert.equal(getBranchCommitHistory(back.repo, 2).length, 2);
  assert.ok(getBranchCommitHistory(back.repo).length >= 4);

  // A commit on a detached HEAD is still reachable by id for checkout.
  assert.equal(checkoutCommit(back.repo, experiment.commit.id).snapshot.instancesCount, 42);
});

test('0676 commit objects are SHA-256 content-addressed and verified on read', () => {
  let repo = initGitRepo(makeSnapshot());
  const root = getHeadCommit(repo)!;
  assert.match(root.objectHash!, /^sha256:[0-9a-f]{64}$/);
  assert.equal(verifyGitCommitObject(root).ok, true);
  repo = createGitCommit(repo, makeSnapshot({ instancesCount: 2 }), 'second').repo;
  const head = getHeadCommit(repo)!;
  assert.match(head.id, /^[0-9a-f]{7}$/);
  assert.match(head.objectHash!, /^sha256:[0-9a-f]{64}$/);
  assert.equal(verifyGitCommitObject(head).ok, true);
  assert.equal(verifyGitCommitObject({ ...head, message: 'tampered' }).ok, false);
  const { objectHash: _legacyHash, ...legacyHead } = head;
  assert.equal(verifyGitCommitObject(legacyHead).ok, true); // legacy commit
});

test('0676 loading a repo quarantines commits whose content hash was corrupted', () => {
  const store = new Map<string, string>();
  interface TestStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
    clear(): void;
    key(index: number): string | null;
    readonly length: number;
  }
  const fakeStorage: TestStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: () => null,
    length: 0
  };
  (globalThis as { localStorage?: TestStorage }).localStorage = fakeStorage;
  try {
    let repo = initGitRepo(makeSnapshot());
    repo = createGitCommit(repo, makeSnapshot({ instancesCount: 2 }), 'second').repo;
    const head = getHeadCommit(repo)!;
    repo.commits[head.id] = { ...head, message: 'tampered message' };
    saveGitRepo(repo);
    const loaded = loadGitRepo(makeSnapshot());
    assert.equal(loaded.commits[head.id], undefined);
    assert.notEqual(loaded.branches.main, head.id);
    assert.equal(loaded.order.length, 1); // fell back to a fresh, valid repo
    assert.equal(getHeadCommit(loaded)?.message.includes('Initial commit'), true);
  } finally {
    delete (globalThis as { localStorage?: TestStorage }).localStorage;
  }
});

test('0667 workspace diffs ignore JSON key order and array order', () => {
  const base = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 1, y: 2, params: { a: 1, b: 2 } },
        { k: 'R1', slug: 'resistor', x: 3, y: 4, params: {} }
      ],
      wires: [
        { a: { k: 'U1', pin: 'A' }, b: { k: 'R1', pin: '1' } },
        { a: { k: 'U1', pin: 'B' }, b: { k: 'R1', pin: '2' } }
      ]
    }),
    schLayoutJson: '{"U1":{"x":10,"y":20},"R1":{"x":1,"y":2}}'
  });
  const reordered = makeSnapshot({
    circuitJson: JSON.stringify({
      wires: [
        { b: { pin: '2', k: 'R1' }, a: { pin: 'B', k: 'U1' } },
        { b: { pin: '1', k: 'R1' }, a: { pin: 'A', k: 'U1' } }
      ],
      instances: [
        { params: {}, slug: 'resistor', k: 'R1', y: 4, x: 3 },
        { params: { b: 2, a: 1 }, slug: 'uno', k: 'U1', y: 2, x: 1 }
      ]
    }),
    schLayoutJson: '{"R1":{"y":2,"x":1},"U1":{"y":20,"x":10}}'
  });
  assert.deepEqual(computeWorkspaceDiff(base, reordered), []);

  const moved = makeSnapshot({
    circuitJson: JSON.stringify({
      instances: [
        { k: 'U1', slug: 'uno', x: 99, y: 2, params: { a: 1, b: 2 } },
        { k: 'R1', slug: 'resistor', x: 3, y: 4, params: {} }
      ],
      wires: [
        { a: { k: 'U1', pin: 'A' }, b: { k: 'R1', pin: '1' } },
        { a: { k: 'U1', pin: 'B' }, b: { k: 'R1', pin: '2' } }
      ]
    }),
    schLayoutJson: base.schLayoutJson
  });
  const diffs = computeWorkspaceDiff(base, moved);
  assert.equal(diffs.some((d) => d.path === 'workspace/board.brd'), true);
});

test('0700 chaos: randomized git operations preserve repository invariants', () => {
  // Nightly CI raises CHAOS_ITERATIONS for a far longer soak; the unit run stays quick.
  const iterations = Math.max(20, Math.min(5000, Number.parseInt(process.env.CHAOS_ITERATIONS ?? '80', 10) || 80));
  let seed = 1234;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let repo = initGitRepo(makeSnapshot());
  const branches: string[] = ['main'];
  let operations = 0;
  for (let step = 0; step < iterations; step++) {
    const action = Math.floor(random() * 6);
    try {
      if (action === 0 || branches.length === 1) {
        repo = createGitCommit(repo, makeSnapshot({ instancesCount: 1 + Math.floor(random() * 5) }), `chaos commit ${step}`).repo;
      } else if (action === 1) {
        repo = createBranch(repo, `chaos/${step}`);
        branches.push(repo.currentBranch);
      } else if (action === 2) {
        const branchName = branches[Math.floor(random() * branches.length)];
        if (branchName !== undefined) repo = switchBranch(repo, branchName).repo;
      } else if (action === 3) {
        const source = branches[Math.floor(random() * branches.length)];
        if (source && source !== repo.currentBranch) repo = mergeBranchIntoCurrent(repo, source).repo;
      } else if (action === 4) {
        const id = repo.order[Math.floor(random() * repo.order.length)];
        if (id !== undefined) repo = checkoutCommit(repo, id).repo;
      } else {
        const head = getHeadCommit(repo);
        if (head && head.parentId) repo = revertCommit(repo, head.id).repo;
      }
      operations++;
    } catch {
      /* expected errors (already up to date, duplicate branch) must not corrupt state */
    }
    // Kill/restart: the repo survives a JSON persistence round trip unchanged.
    if (step % 17 === 0) {
      const restarted = JSON.parse(JSON.stringify(repo)) as typeof repo;
      assert.deepEqual(restarted, repo);
      repo = restarted;
    }
    // Corrupt frame: a tampered commit object is rejected by content-address verification.
    if (step % 11 === 0) {
      const id = repo.order[Math.floor(random() * repo.order.length)];
      const commit = id ? repo.commits[id] : undefined;
      if (commit) {
        assert.equal(verifyGitCommitObject(commit).ok, true);
        assert.equal(verifyGitCommitObject({ ...commit, objectHash: 'sha256:0000000000000000' }).ok, false);
      }
    }
    assert.deepEqual(repo.order, [...new Set(repo.order)]);
    assert.equal(repo.order.length, Object.keys(repo.commits).length);
    for (const [name, head] of Object.entries(repo.branches)) assert.ok(repo.commits[head], `branch ${name} points to a real commit`);
    for (const id of repo.order) assert.ok(repo.commits[id], `order id ${id} exists`);
  }
  assert.ok(operations > iterations / 3, `completed ${operations} operations`);
});

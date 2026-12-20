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
  getBranchCommitHistory,
  getHeadCommit,
  initGitRepo,
  mergeBranchIntoCurrent,
  sanitizeBranchName,
  stageAllFiles,
  switchBranch,
  toggleStageFile,
  type WorkspaceSnapshot
} from '../src/studio/git-vcs';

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

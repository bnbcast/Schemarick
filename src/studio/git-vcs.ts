/* Global Git Version Control Engine for Schemarick Studio (pure TS, zero DOM deps).
 * Synchronizes Board (.brd), Schematic (.sch), PCB (.pcb), and Firmware Code (main.ino & extra files)
 * across commits, branches, staging, unified line diffs, merges, checkouts, and reverts.
 */

export interface WorkspaceSnapshot {
  projectTitle: string;
  presetId?: string | null;
  circuitJson: string; // canonical serialized circuit (instances, wires, viewLayout, code, files)
  instancesCount: number;
  wiresCount: number;
  schLayoutJson: string;
  pcbLayoutJson: string;
  codeFiles: Record<string, string>;
  mainFile: string;
}

export interface GitCommit {
  id: string; // 7-char deterministic hex hash
  message: string;
  author: string;
  timestamp: string;
  parentId: string | null;
  mergeParentId?: string | null;
  branch: string;
  changedFiles: string[];
  snapshot: WorkspaceSnapshot;
}

export interface GitRepoState {
  version: 1;
  currentBranch: string;
  detachedHeadId: string | null;
  branches: Record<string, string>; // branchName -> headCommitId
  commits: Record<string, GitCommit>; // commitId -> GitCommit
  order: string[]; // chronological commit IDs (oldest -> newest)
  stagedFiles: string[]; // virtual workspace file paths currently staged
}

export type FileChangeKind = 'added' | 'modified' | 'deleted';

export interface DiffLine {
  kind: 'context' | 'add' | 'del';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface WorkspaceFileDiff {
  path: string;
  domain: 'board' | 'schematic' | 'pcb' | 'code';
  kind: FileChangeKind;
  summary: string;
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

const STORAGE_KEY = 'schemarick:git:v1';

/** Deterministic 7-char short SHA-like hash for commits. */
export function computeCommitHash(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0'));
  return combined.slice(0, 7);
}

/** Line-by-line LCS diff for readable code and structured snapshot diffs. */
export function computeLineDiff(beforeText: string, afterText: string, maxLines = 180): {
  lines: DiffLine[];
  additions: number;
  deletions: number;
} {
  const a = beforeText === '' ? [] : beforeText.split('\n');
  const b = afterText === '' ? [] : afterText.split('\n');
  const m = a.length;
  const n = b.length;

  // Fast bounded LCS (for very large files, fall back to prefix/suffix diff)
  if (m * n > 90000) {
    let start = 0;
    while (start < m && start < n && a[start] === b[start]) start++;
    let endA = m - 1;
    let endB = n - 1;
    while (endA >= start && endB >= start && a[endA] === b[endB]) {
      endA--;
      endB--;
    }
    const out: DiffLine[] = [];
    for (let i = Math.max(0, start - 2); i < start; i++) out.push({ kind: 'context', text: a[i], oldLine: i + 1, newLine: i + 1 });
    let additions = 0;
    let deletions = 0;
    for (let i = start; i <= endA; i++) {
      deletions++;
      if (out.length < maxLines) out.push({ kind: 'del', text: a[i], oldLine: i + 1 });
    }
    for (let j = start; j <= endB; j++) {
      additions++;
      if (out.length < maxLines) out.push({ kind: 'add', text: b[j], newLine: j + 1 });
    }
    for (let k = 1; k <= 2 && endA + k < m && endB + k < n; k++) {
      if (out.length < maxLines) out.push({ kind: 'context', text: a[endA + k], oldLine: endA + k + 1, newLine: endB + k + 1 });
    }
    return { lines: out, additions, deletions };
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let deletions = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'context', text: a[i], oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: 'del', text: a[i], oldLine: i + 1 });
      deletions++;
      i++;
    } else {
      raw.push({ kind: 'add', text: b[j], newLine: j + 1 });
      additions++;
      j++;
    }
  }
  while (i < m) {
    raw.push({ kind: 'del', text: a[i], oldLine: i + 1 });
    deletions++;
    i++;
  }
  while (j < n) {
    raw.push({ kind: 'add', text: b[j], newLine: j + 1 });
    additions++;
    j++;
  }

  // Keep changed lines plus up to 2 context lines around each hunk
  const keep = new Uint8Array(raw.length);
  for (let idx = 0; idx < raw.length; idx++) {
    if (raw[idx].kind !== 'context') {
      for (let k = Math.max(0, idx - 2); k <= Math.min(raw.length - 1, idx + 2); k++) keep[k] = 1;
    }
  }
  const filtered = raw.filter((_, idx) => keep[idx] === 1).slice(0, maxLines);
  return { lines: filtered, additions, deletions };
}

function boardSignatureText(snap: WorkspaceSnapshot): string {
  try {
    const parsed = JSON.parse(snap.circuitJson) as {
      instances?: Array<{ k?: string; slug?: string; x?: number; y?: number; rot?: number; params?: Record<string, unknown> }>;
      wires?: Array<{ a?: unknown; b?: unknown; color?: string }>;
    };
    const instLines = (parsed.instances ?? []).map((p) =>
      `PART ${p.k ?? ''} ${p.slug ?? ''} @(${Math.round(p.x ?? 0)},${Math.round(p.y ?? 0)}) rot=${p.rot ?? 0}`
    );
    const wireLines = (parsed.wires ?? []).map((w, idx) =>
      `WIRE #${idx + 1} ${JSON.stringify(w.a)} -> ${JSON.stringify(w.b)} (${w.color ?? ''})`
    );
    return [...instLines, ...wireLines].join('\n');
  } catch {
    return snap.circuitJson;
  }
}

/** Compare a base snapshot (typically HEAD) against the current working workspace across Board, Schematic, PCB, and Code. */
export function computeWorkspaceDiff(base: WorkspaceSnapshot | null, current: WorkspaceSnapshot): WorkspaceFileDiff[] {
  const diffs: WorkspaceFileDiff[] = [];

  // 1. Board (.brd)
  const baseBoardText = base ? boardSignatureText(base) : '';
  const curBoardText = boardSignatureText(current);
  if (!base || baseBoardText !== curBoardText) {
    const ld = computeLineDiff(baseBoardText, curBoardText);
    const dParts = current.instancesCount - (base?.instancesCount ?? 0);
    const dWires = current.wiresCount - (base?.wiresCount ?? 0);
    const partsNote = `${current.instancesCount} parts${dParts ? ` (${dParts > 0 ? '+' : ''}${dParts})` : ''}`;
    const wiresNote = `${current.wiresCount} wires${dWires ? ` (${dWires > 0 ? '+' : ''}${dWires})` : ''}`;
    diffs.push({
      path: 'workspace/board.brd',
      domain: 'board',
      kind: base ? 'modified' : 'added',
      summary: `${partsNote} · ${wiresNote}`,
      additions: ld.additions,
      deletions: ld.deletions,
      lines: ld.lines
    });
  }

  // 2. Schematic (.sch)
  const baseSch = base?.schLayoutJson ?? '{}';
  const curSch = current.schLayoutJson ?? '{}';
  if (base && baseSch !== curSch) {
    const ld = computeLineDiff(prettyJson(baseSch), prettyJson(curSch));
    diffs.push({
      path: 'workspace/Schematic_1.sch',
      domain: 'schematic',
      kind: 'modified',
      summary: 'Schematic sheet layout updated',
      additions: ld.additions,
      deletions: ld.deletions,
      lines: ld.lines
    });
  }

  // 3. PCB (.pcb)
  const basePcb = base?.pcbLayoutJson ?? '{}';
  const curPcb = current.pcbLayoutJson ?? '{}';
  if (base && basePcb !== curPcb) {
    const ld = computeLineDiff(prettyJson(basePcb), prettyJson(curPcb));
    diffs.push({
      path: 'workspace/layout.pcb',
      domain: 'pcb',
      kind: 'modified',
      summary: 'PCB footprint & routing layout updated',
      additions: ld.additions,
      deletions: ld.deletions,
      lines: ld.lines
    });
  }

  // 4. Firmware / Sketch code files
  const baseFiles = base?.codeFiles ?? {};
  const curFiles = current.codeFiles ?? {};
  const allFileNames = Array.from(new Set([...Object.keys(baseFiles), ...Object.keys(curFiles)])).sort();
  for (const fname of allFileNames) {
    const hasBase = Object.prototype.hasOwnProperty.call(baseFiles, fname);
    const hasCur = Object.prototype.hasOwnProperty.call(curFiles, fname);
    const oldVal = hasBase ? String(baseFiles[fname] ?? '') : '';
    const newVal = hasCur ? String(curFiles[fname] ?? '') : '';
    if (hasBase && hasCur && oldVal === newVal) continue;
    const ld = computeLineDiff(oldVal, newVal);
    const kind: FileChangeKind = !hasBase ? 'added' : !hasCur ? 'deleted' : 'modified';
    diffs.push({
      path: `firmware/${fname}`,
      domain: 'code',
      kind,
      summary: kind === 'added' ? 'New firmware file' : kind === 'deleted' ? 'Removed firmware file' : `+${ld.additions} / -${ld.deletions} lines`,
      additions: ld.additions,
      deletions: ld.deletions,
      lines: ld.lines
    });
  }

  return diffs;
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function getHeadCommitId(repo: GitRepoState): string | null {
  if (repo.detachedHeadId && repo.commits[repo.detachedHeadId]) return repo.detachedHeadId;
  return repo.branches[repo.currentBranch] ?? null;
}

export function getHeadCommit(repo: GitRepoState): GitCommit | null {
  const id = getHeadCommitId(repo);
  return id ? repo.commits[id] ?? null : null;
}

export function initGitRepo(initialSnapshot: WorkspaceSnapshot, author = 'Workspace User'): GitRepoState {
  const timestamp = new Date().toISOString();
  const id = computeCommitHash(`init:${timestamp}:${initialSnapshot.circuitJson.slice(0, 128)}`);
  const initialFiles = ['workspace/board.brd', ...Object.keys(initialSnapshot.codeFiles).map((f) => `firmware/${f}`)];
  const rootCommit: GitCommit = {
    id,
    message: `Initial commit (${initialSnapshot.projectTitle})`,
    author,
    timestamp,
    parentId: null,
    branch: 'main',
    changedFiles: initialFiles,
    snapshot: cloneSnapshotData(initialSnapshot)
  };
  return {
    version: 1,
    currentBranch: 'main',
    detachedHeadId: null,
    branches: { main: id },
    commits: { [id]: rootCommit },
    order: [id],
    stagedFiles: []
  };
}

function cloneSnapshotData(snap: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    projectTitle: snap.projectTitle,
    presetId: snap.presetId ?? null,
    circuitJson: snap.circuitJson,
    instancesCount: snap.instancesCount,
    wiresCount: snap.wiresCount,
    schLayoutJson: snap.schLayoutJson,
    pcbLayoutJson: snap.pcbLayoutJson,
    codeFiles: { ...snap.codeFiles },
    mainFile: snap.mainFile
  };
}

export function toggleStageFile(repo: GitRepoState, filePath: string): GitRepoState {
  const exists = repo.stagedFiles.includes(filePath);
  return {
    ...repo,
    stagedFiles: exists ? repo.stagedFiles.filter((f) => f !== filePath) : [...repo.stagedFiles, filePath]
  };
}

export function stageAllFiles(repo: GitRepoState, diffs: ReadonlyArray<WorkspaceFileDiff>): GitRepoState {
  return {
    ...repo,
    stagedFiles: diffs.map((d) => d.path)
  };
}

export function unstageAllFiles(repo: GitRepoState): GitRepoState {
  return {
    ...repo,
    stagedFiles: []
  };
}

export function createGitCommit(
  repo: GitRepoState,
  snapshot: WorkspaceSnapshot,
  message: string,
  options?: { author?: string; changedFiles?: string[]; mergeParentId?: string | null }
): { repo: GitRepoState; commit: GitCommit } {
  const trimmed = message.trim();
  if (!trimmed) throw new Error('Commit message is required.');
  const parentId = getHeadCommitId(repo);
  const timestamp = new Date().toISOString();
  const baseSnap = parentId ? repo.commits[parentId]?.snapshot ?? null : null;
  const computedDiffs = computeWorkspaceDiff(baseSnap, snapshot);
  const changedFiles = options?.changedFiles?.length
    ? options.changedFiles
    : computedDiffs.map((d) => d.path);

  let id = computeCommitHash(`${parentId ?? 'root'}:${trimmed}:${timestamp}:${repo.order.length}:${snapshot.circuitJson.slice(0, 96)}`);
  let salt = 1;
  while (repo.commits[id]) {
    id = computeCommitHash(`${id}:${salt++}`);
  }

  const commit: GitCommit = {
    id,
    message: trimmed,
    author: options?.author || 'Workspace User',
    timestamp,
    parentId,
    mergeParentId: options?.mergeParentId ?? null,
    branch: repo.currentBranch,
    changedFiles,
    snapshot: cloneSnapshotData(snapshot)
  };

  const nextBranches = { ...repo.branches };
  if (!repo.detachedHeadId) {
    nextBranches[repo.currentBranch] = id;
  }

  return {
    commit,
    repo: {
      ...repo,
      detachedHeadId: repo.detachedHeadId ? id : null,
      branches: nextBranches,
      commits: { ...repo.commits, [id]: commit },
      order: [...repo.order, id],
      stagedFiles: []
    }
  };
}

export function sanitizeBranchName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9/_.-]/g, '')
    .replace(/^\/+|\/+$/g, '')
    .slice(0, 48);
}

export function createBranch(repo: GitRepoState, rawName: string, switchImmediately = true): GitRepoState {
  const name = sanitizeBranchName(rawName);
  if (!name) throw new Error('Enter a valid branch name.');
  if (repo.branches[name]) throw new Error(`Branch "${name}" already exists.`);
  const headId = getHeadCommitId(repo);
  if (!headId) throw new Error('No base commit available.');
  return {
    ...repo,
    currentBranch: switchImmediately ? name : repo.currentBranch,
    detachedHeadId: switchImmediately ? null : repo.detachedHeadId,
    branches: { ...repo.branches, [name]: headId },
    stagedFiles: []
  };
}

export function switchBranch(repo: GitRepoState, branchName: string): { repo: GitRepoState; snapshot: WorkspaceSnapshot } {
  const headId = repo.branches[branchName];
  if (!headId || !repo.commits[headId]) throw new Error(`Branch "${branchName}" not found.`);
  return {
    repo: {
      ...repo,
      currentBranch: branchName,
      detachedHeadId: null,
      stagedFiles: []
    },
    snapshot: cloneSnapshotData(repo.commits[headId].snapshot)
  };
}

export function deleteBranch(repo: GitRepoState, branchName: string): GitRepoState {
  if (branchName === 'main') throw new Error('Cannot delete the main branch.');
  if (branchName === repo.currentBranch) throw new Error('Switch to another branch before deleting the active branch.');
  if (!repo.branches[branchName]) throw new Error(`Branch "${branchName}" not found.`);
  const nextBranches = { ...repo.branches };
  delete nextBranches[branchName];
  return { ...repo, branches: nextBranches };
}

export function checkoutCommit(repo: GitRepoState, commitId: string): { repo: GitRepoState; snapshot: WorkspaceSnapshot } {
  const commit = repo.commits[commitId];
  if (!commit) throw new Error(`Commit ${commitId} not found.`);
  const matchingBranch = Object.entries(repo.branches).find(([, head]) => head === commitId)?.[0] ?? null;
  return {
    repo: {
      ...repo,
      currentBranch: matchingBranch ?? repo.currentBranch,
      detachedHeadId: matchingBranch ? null : commitId,
      stagedFiles: []
    },
    snapshot: cloneSnapshotData(commit.snapshot)
  };
}

export function mergeBranchIntoCurrent(
  repo: GitRepoState,
  sourceBranch: string
): { repo: GitRepoState; commit: GitCommit; snapshot: WorkspaceSnapshot } {
  if (sourceBranch === repo.currentBranch) throw new Error('Cannot merge a branch into itself.');
  const srcHeadId = repo.branches[sourceBranch];
  if (!srcHeadId || !repo.commits[srcHeadId]) throw new Error(`Branch "${sourceBranch}" not found.`);
  const srcCommit = repo.commits[srcHeadId];
  const curHead = getHeadCommit(repo);
  if (curHead && curHead.id === srcCommit.id) throw new Error(`Already up to date with "${sourceBranch}".`);

  const mergedSnap = cloneSnapshotData(srcCommit.snapshot);
  const { repo: nextRepo, commit } = createGitCommit(
    { ...repo, detachedHeadId: null },
    mergedSnap,
    `Merge branch '${sourceBranch}' into ${repo.currentBranch}`,
    { mergeParentId: srcHeadId }
  );
  return { repo: nextRepo, commit, snapshot: mergedSnap };
}

export function getBranchCommitHistory(repo: GitRepoState, limit = 60): GitCommit[] {
  const result: GitCommit[] = [];
  const seen = new Set<string>();
  let cursor = getHeadCommitId(repo);
  while (cursor && repo.commits[cursor] && !seen.has(cursor) && result.length < limit) {
    seen.add(cursor);
    const c = repo.commits[cursor];
    result.push(c);
    cursor = c.parentId;
  }
  return result;
}

export function getAllCommitsNewestFirst(repo: GitRepoState): GitCommit[] {
  return [...repo.order].reverse().map((id) => repo.commits[id]).filter(Boolean);
}

export function loadGitRepo(fallbackSnapshot: WorkspaceSnapshot): GitRepoState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as GitRepoState;
      if (parsed && parsed.version === 1 && parsed.branches && parsed.commits && Array.isArray(parsed.order) && parsed.order.length > 0) {
        return {
          ...parsed,
          stagedFiles: Array.isArray(parsed.stagedFiles) ? parsed.stagedFiles : []
        };
      }
    }
  } catch {
    /* fall through to fresh init */
  }
  return initGitRepo(fallbackSnapshot);
}

export function saveGitRepo(repo: GitRepoState): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const serialized = JSON.stringify(repo);
      if (serialized.length < 2_500_000) {
        localStorage.setItem(STORAGE_KEY, serialized);
      }
    }
  } catch {
    /* ignore quota errors */
  }
}

export function formatGitBundleJson(repo: GitRepoState): string {
  return JSON.stringify(
    {
      format: 'schemarick-git-bundle/v1',
      exportedAt: new Date().toISOString(),
      currentBranch: repo.currentBranch,
      branches: repo.branches,
      commits: getAllCommitsNewestFirst(repo).map((c) => ({
        id: c.id,
        branch: c.branch,
        parentId: c.parentId,
        mergeParentId: c.mergeParentId ?? null,
        message: c.message,
        author: c.author,
        timestamp: c.timestamp,
        changedFiles: c.changedFiles,
        snapshot: c.snapshot
      }))
    },
    null,
    2
  );
}

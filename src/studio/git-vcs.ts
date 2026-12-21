/* Global Git Version Control Engine for Schemarick Studio (pure TS, zero DOM deps).
 * Synchronizes Board (.brd), Schematic (.sch), PCB (.pcb), and Firmware Code (main.ino & extra files)
 * across commits, branches, staging, unified line diffs, merges, checkouts, and reverts.
 */

import { reportCaughtError } from './error-reporting.ts';
import { sha256Hex } from './git-hash.ts';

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
  id: string; // 7-char display id derived from SHA-256 (see objectHash for the full digest)
  objectHash?: string; // full `sha256:<hex>` content address of the commit payload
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

/** Stable JSON with recursively sorted object keys, so key order never shows up as a diff. */
export function stableStringify(value: unknown, indent = 0): string {
  const seen = new Set<object>();
  const walk = (v: unknown, depth: number): string => {
    if (v === null) return 'null';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) {
      const items = v.map((item) => walk(item, depth + 1));
      return items.length === 0 ? '[]' : `[${items.join(',')}]`;
    }
    if (v && typeof v === 'object') {
      if (seen.has(v)) throw new Error('Cannot stable-stringify a cyclic structure.');
      seen.add(v);
      const record = v as Record<string, unknown>;
      const keys = Object.keys(record).filter((k) => record[k] !== undefined).sort();
      if (keys.length === 0) {
        seen.delete(v);
        return '{}';
      }
      const pad = indent > 0 ? '\n' + ' '.repeat(indent * (depth + 1)) : '';
      const closePad = indent > 0 ? '\n' + ' '.repeat(indent * depth) : '';
      const body = keys.map((k) => `${JSON.stringify(k)}:${indent > 0 ? ' ' : ''}${walk(record[k], depth + 1)}`).join(',');
      seen.delete(v);
      return `{${pad}${body}${closePad}}`;
    }
    return 'null';
  };
  return walk(value, 0);
}

/** Canonicalize an arbitrary JSON string; returns the input unchanged when it is not JSON. */
export function canonicalizeJsonString(raw: string, indent = 0): string {
  try {
    return stableStringify(JSON.parse(raw), indent);
  } catch {
    return raw;
  }
}

/** Deterministic 7-char short SHA-like hash for commits (truncated SHA-256, collision-salted by callers). */
export function computeCommitHash(seed: string): string {
  return sha256Hex(seed).slice(0, 7);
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
    for (let i = Math.max(0, start - 2); i < start; i++) out.push({ kind: 'context', text: a[i] ?? '', oldLine: i + 1, newLine: i + 1 });
    let additions = 0;
    let deletions = 0;
    for (let i = start; i <= endA; i++) {
      deletions++;
      if (out.length < maxLines) out.push({ kind: 'del', text: a[i] ?? '', oldLine: i + 1 });
    }
    for (let j = start; j <= endB; j++) {
      additions++;
      if (out.length < maxLines) out.push({ kind: 'add', text: b[j] ?? '', newLine: j + 1 });
    }
    for (let k = 1; k <= 2 && endA + k < m && endB + k < n; k++) {
      if (out.length < maxLines) out.push({ kind: 'context', text: a[endA + k] ?? '', oldLine: endA + k + 1, newLine: endB + k + 1 });
    }
    return { lines: out, additions, deletions };
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const row = dp[i];
      if (row === undefined) continue;
      row[j] = a[i] === b[j] ? (dp[i + 1]?.[j + 1] ?? 0) + 1 : Math.max(dp[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }

  const raw: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let deletions = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'context', text: a[i] ?? '', oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      raw.push({ kind: 'del', text: a[i] ?? '', oldLine: i + 1 });
      deletions++;
      i++;
    } else {
      raw.push({ kind: 'add', text: b[j] ?? '', newLine: j + 1 });
      additions++;
      j++;
    }
  }
  while (i < m) {
    raw.push({ kind: 'del', text: a[i] ?? '', oldLine: i + 1 });
    deletions++;
    i++;
  }
  while (j < n) {
    raw.push({ kind: 'add', text: b[j] ?? '', newLine: j + 1 });
    additions++;
    j++;
  }

  // Keep changed lines plus up to 2 context lines around each hunk
  const keep = new Uint8Array(raw.length);
  for (let idx = 0; idx < raw.length; idx++) {
    if ((raw[idx]?.kind ?? 'context') !== 'context') {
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
    const instLines = (parsed.instances ?? [])
      .map((p) =>
        `PART ${p.k ?? ''} ${p.slug ?? ''} @(${Math.round(p.x ?? 0)},${Math.round(p.y ?? 0)}) rot=${p.rot ?? 0} params=${stableStringify(p.params ?? {})}`
      )
      .sort();
    const wireLines = (parsed.wires ?? [])
      .map((w) => `WIRE ${stableStringify(w.a)} -> ${stableStringify(w.b)} (${w.color ?? ''})`)
      .sort();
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
  const baseSch = canonicalizeJsonString(base?.schLayoutJson ?? '{}', 2);
  const curSch = canonicalizeJsonString(current.schLayoutJson ?? '{}', 2);
  if (base && baseSch !== curSch) {
    const ld = computeLineDiff(baseSch, curSch);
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
  const basePcb = canonicalizeJsonString(base?.pcbLayoutJson ?? '{}', 2);
  const curPcb = canonicalizeJsonString(current.pcbLayoutJson ?? '{}', 2);
  if (base && basePcb !== curPcb) {
    const ld = computeLineDiff(basePcb, curPcb);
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

export function getHeadCommitId(repo: GitRepoState): string | null {
  if (repo.detachedHeadId && repo.commits[repo.detachedHeadId]) return repo.detachedHeadId;
  return repo.branches[repo.currentBranch] ?? null;
}

export function getHeadCommit(repo: GitRepoState): GitCommit | null {
  const id = getHeadCommitId(repo);
  return id ? repo.commits[id] ?? null : null;
}

/** True when `ancestorId` is reachable from `descendantId` through parent and merge-parent links. */
export function isCommitAncestor(repo: GitRepoState, ancestorId: string, descendantId: string | null): boolean {
  if (!ancestorId || !descendantId) return false;
  const seen = new Set<string>();
  const stack: string[] = [descendantId];
  while (stack.length) {
    const id = stack.pop() as string;
    if (id === ancestorId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    const c = repo.commits[id];
    if (!c) continue;
    if (c.parentId) stack.push(c.parentId);
    if (c.mergeParentId) stack.push(c.mergeParentId);
  }
  return false;
}

/** Best-effort merge base: a common ancestor of two commits (BFS from the second). */
export function findMergeBase(repo: GitRepoState, aId: string, bId: string): string | null {
  const ancestors = new Set<string>();
  const stack: string[] = [aId];
  while (stack.length) {
    const id = stack.pop() as string;
    if (!id || ancestors.has(id)) continue;
    const commit = repo.commits[id];
    if (!commit) continue;
    ancestors.add(id);
    if (commit.parentId) stack.push(commit.parentId);
    if (commit.mergeParentId) stack.push(commit.mergeParentId);
  }
  const queue: string[] = [bId];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.shift() as string;
    if (!id || seen.has(id)) continue;
    if (ancestors.has(id)) return id;
    seen.add(id);
    const commit = repo.commits[id];
    if (!commit) continue;
    if (commit.parentId) queue.push(commit.parentId);
    if (commit.mergeParentId) queue.push(commit.mergeParentId);
  }
  return null;
}

export function initGitRepo(initialSnapshot: WorkspaceSnapshot, author = 'Workspace User'): GitRepoState {
  const timestamp = new Date().toISOString();
  const id = computeCommitHash(`init:${timestamp}:${initialSnapshot.circuitJson.slice(0, 128)}`);
  const initialFiles = ['workspace/board.brd', ...Object.keys(initialSnapshot.codeFiles).map((f) => `firmware/${f}`)];
  const rootPayload: GitCommitPayload = {
    message: `Initial commit (${initialSnapshot.projectTitle})`,
    author,
    timestamp,
    parentId: null,
    mergeParentId: null,
    branch: 'main',
    changedFiles: initialFiles,
    snapshot: cloneSnapshotData(initialSnapshot)
  };
  const rootCommit: GitCommit = { id, objectHash: computeCommitObjectHash(rootPayload), ...rootPayload };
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

export type GitCommitPayload = Omit<GitCommit, 'id' | 'objectHash'>;

/** Canonical commit payload used for the content address. */
export function computeCommitObjectHash(commit: GitCommitPayload): string {
  return `sha256:${sha256Hex(
    stableStringify({
      parentId: commit.parentId,
      mergeParentId: commit.mergeParentId ?? null,
      message: commit.message,
      author: commit.author,
      timestamp: commit.timestamp,
      branch: commit.branch,
      changedFiles: commit.changedFiles,
      snapshot: commit.snapshot
    })
  )}`;
}

/** Recomputes the content address on read; legacy commits without one are accepted as-is. */
export function verifyGitCommitObject(commit: GitCommit): { ok: boolean; expected: string | null; actual: string | null } {
  if (!commit.objectHash) return { ok: true, expected: null, actual: null };
  const expected = computeCommitObjectHash(commit);
  return { ok: expected === commit.objectHash, expected, actual: commit.objectHash };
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

  const payload: GitCommitPayload = {
    message: trimmed,
    author: options?.author || 'Workspace User',
    timestamp,
    parentId,
    mergeParentId: options?.mergeParentId ?? null,
    branch: repo.currentBranch,
    changedFiles,
    snapshot: cloneSnapshotData(snapshot)
  };
  const commit: GitCommit = { id, objectHash: computeCommitObjectHash(payload), ...payload };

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
  const parts = String(raw ?? '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9/_.-]/g, '')
    .split('/')
    .map((part) => part.replace(/\.{2,}/g, '.').replace(/\.lock$/i, ''))
    .filter((part) => part.length > 0 && part !== '.' && part !== '..');
  return parts.join('/').replace(/^[-./]+|[-./]+$/g, '').slice(0, 48);
}

const GIT_REF_MAX_LEN = 255;
const GIT_REMOTE_MAX_URL = 2048;
const SCP_LIKE_REMOTE = /^git@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?:[A-Za-z0-9._/-]+$/;

/** Validate a branch or tag name against git check-ref-format safety rules. */
export function isSafeGitRefName(name: string): boolean {
  const n = String(name ?? '');
  if (!n || n.length > GIT_REF_MAX_LEN || n === '@') return false;
  if (/[\u0000-\u0020\u007f~^:?*[\]\\]/.test(n)) return false;
  if (n.startsWith('-') || n.startsWith('.') || n.startsWith('/')) return false;
  if (n.endsWith('/') || n.endsWith('.') || n.endsWith('.lock')) return false;
  if (n.includes('..') || n.includes('@{') || n.includes('//')) return false;
  return n.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && !part.startsWith('.') && !part.endsWith('.lock'));
}

/** Throw when a branch/tag name could be interpreted as a git option or path escape. */
export function assertSafeGitRefName(name: string, kind: 'branch' | 'tag' = 'branch'): string {
  const n = String(name ?? '');
  if (!isSafeGitRefName(n)) {
    throw new Error(`Unsafe ${kind} name "${n.slice(0, 48)}": use letters, digits, "/", "_", "-", "." without "..", a leading "-", or a ".lock" suffix.`);
  }
  return n;
}

/** Sanitize a tag name, returning an empty string when nothing safe remains. */
export function sanitizeTagName(raw: string): string {
  const cleaned = sanitizeBranchName(raw);
  return cleaned && isSafeGitRefName(cleaned) ? cleaned : '';
}

/** Validate and normalize a git remote URL: https/ssh only, no embedded credentials, no control chars. */
export function validateGitRemoteUrl(raw: string): string {
  const url = String(raw ?? '').trim();
  if (!url) throw new Error('Remote URL is required.');
  if (url.length > GIT_REMOTE_MAX_URL) throw new Error(`Remote URL exceeds ${GIT_REMOTE_MAX_URL} characters.`);
  if (/[\u0000-\u001f\u007f\s]/.test(url)) throw new Error('Remote URL must not contain whitespace or control characters.');
  if (SCP_LIKE_REMOTE.test(url)) return url;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Remote URL is not a valid absolute URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'ssh:') {
    throw new Error(`Unsupported remote protocol "${parsed.protocol}" (use https:// or ssh://).`);
  }
  if (parsed.password) throw new Error('Remote URL must not embed a password; use a credential helper.');
  if (parsed.protocol === 'https:' && parsed.username) throw new Error('Remote URL must not embed credentials; use a credential helper.');
  if (!parsed.hostname) throw new Error('Remote URL is missing a host.');
  if (!parsed.pathname || parsed.pathname === '/') throw new Error('Remote URL is missing a repository path.');
  return parsed.toString();
}

/** Redact credentials, tokens, and query secrets before a git URL/error is logged or displayed. */
export function redactGitSecrets(text: string): string {
  return String(text ?? '')
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^/\s@]+@/gi, '$1[redacted]@')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[redacted-token]')
    .replace(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, '[redacted-token]')
    .replace(/\bsk-[A-Za-z0-9_-]{20,}\b/g, '[redacted-token]')
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+)?[^\s,;]+/gi, '$1[redacted]')
    .replace(/([?&](?:token|access_token|auth|key|password|secret)=)[^&\s]+/gi, '$1[redacted]');
}

export function createBranch(repo: GitRepoState, rawName: string, switchImmediately = true): GitRepoState {
  const name = sanitizeBranchName(rawName);
  if (!name) throw new Error('Enter a valid branch name.');
  assertSafeGitRefName(name, 'branch');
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
  assertSafeGitRefName(branchName, 'branch');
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

export function deleteBranch(repo: GitRepoState, branchName: string, opts: { force?: boolean } = {}): GitRepoState {
  assertSafeGitRefName(branchName, 'branch');
  if (branchName === 'main') throw new Error('Cannot delete the main branch.');
  if (branchName === repo.currentBranch) throw new Error('Switch to another branch before deleting the active branch.');
  const targetHead = repo.branches[branchName];
  if (!targetHead) throw new Error(`Branch "${branchName}" not found.`);
  const currentHead = getHeadCommitId(repo);
  if (!opts.force && currentHead && targetHead !== currentHead && !isCommitAncestor(repo, targetHead, currentHead)) {
    throw new Error(`Branch "${branchName}" has commits not merged into "${repo.currentBranch}". Merge them first or delete with force.`);
  }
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
  if (curHead && isCommitAncestor(repo, srcHeadId, curHead.id)) throw new Error(`Already up to date with "${sourceBranch}".`);

  const mergedSnap = cloneSnapshotData(srcCommit.snapshot);
  const { repo: nextRepo, commit } = createGitCommit(
    { ...repo, detachedHeadId: null },
    mergedSnap,
    `Merge branch '${sourceBranch}' into ${repo.currentBranch}`,
    { mergeParentId: srcHeadId }
  );
  return { repo: nextRepo, commit, snapshot: mergedSnap };
}

/** Revert a commit by committing its first parent's snapshot on top of the current head.
 *  Like `git revert -m 1`, reverting a merge restores the state before the merge. */
export function revertCommit(
  repo: GitRepoState,
  commitId: string,
  author?: string
): { repo: GitRepoState; commit: GitCommit; snapshot: WorkspaceSnapshot } {
  const target = repo.commits[commitId];
  if (!target) throw new Error(`Commit ${commitId} not found.`);
  if (!target.parentId || !repo.commits[target.parentId]) throw new Error('Cannot revert the root commit.');
  const parentCommit = repo.commits[target.parentId];
  if (!parentCommit) throw new Error('Cannot revert the root commit.');
  const restored = cloneSnapshotData(parentCommit.snapshot);
  const { repo: nextRepo, commit } = createGitCommit(repo, restored, `Revert "${target.message}"`, author !== undefined ? { author } : {});
  return { repo: nextRepo, commit, snapshot: restored };
}

export function getBranchCommitHistory(repo: GitRepoState, limit = 60): GitCommit[] {  const result: GitCommit[] = [];
  const seen = new Set<string>();
  let cursor = getHeadCommitId(repo);
  while (cursor && repo.commits[cursor] && !seen.has(cursor) && result.length < limit) {
    seen.add(cursor);
    const c = repo.commits[cursor];
    if (c === undefined) break;
    result.push(c);
    cursor = c.parentId;
  }
  return result;
}

export function getAllCommitsNewestFirst(repo: GitRepoState): GitCommit[] {
  return [...repo.order].reverse().map((id) => repo.commits[id]).filter((c): c is GitCommit => c !== undefined);
}

const FORBIDDEN_GIT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function loadGitRepo(fallbackSnapshot: WorkspaceSnapshot): GitRepoState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw, (k, v) => (FORBIDDEN_GIT_KEYS.has(k) ? undefined : v)) as GitRepoState;
      if (
        parsed &&
        parsed.version === 1 &&
        parsed.branches &&
        typeof parsed.branches === 'object' &&
        parsed.commits &&
        typeof parsed.commits === 'object' &&
        Array.isArray(parsed.order) &&
        parsed.order.length > 0 &&
        typeof parsed.currentBranch === 'string' &&
        parsed.branches[parsed.currentBranch]
      ) {
        const validOrder = parsed.order.filter((id) => typeof id === 'string' && !FORBIDDEN_GIT_KEYS.has(id) && Boolean(parsed.commits[id]));
        if (validOrder.length > 0) {
          // Verify content addresses on read; corrupted commits are quarantined.
          const verifiedCommits: Record<string, GitCommit> = {};
          for (const [id, commit] of Object.entries(parsed.commits)) {
            if (!commit || typeof commit !== 'object') continue;
            if (verifyGitCommitObject(commit).ok) verifiedCommits[id] = commit;
          }
          const verifiedBranches: Record<string, string> = {};
          for (const [name, head] of Object.entries(parsed.branches)) {
            if (typeof head === 'string' && verifiedCommits[head]) verifiedBranches[name] = head;
          }
          const currentBranch = verifiedBranches[parsed.currentBranch] ? parsed.currentBranch : Object.keys(verifiedBranches)[0];
          const verifiedOrder = validOrder.filter((id) => Boolean(verifiedCommits[id]));
          if (currentBranch && verifiedOrder.length > 0) {
            return {
              ...parsed,
              currentBranch,
              detachedHeadId: parsed.detachedHeadId && verifiedCommits[parsed.detachedHeadId] ? parsed.detachedHeadId : null,
              branches: verifiedBranches,
              commits: verifiedCommits,
              order: verifiedOrder,
              stagedFiles: Array.isArray(parsed.stagedFiles) ? parsed.stagedFiles.filter((f) => typeof f === 'string') : []
            };
          }
        }
      }
    }
  } catch (caught) { reportCaughtError('studio-git-vcs', caught); /* fall through to fresh init */ }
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
  } catch (caught) { reportCaughtError('studio-git-vcs', caught); /* ignore quota errors */ }
}

export function formatGitBundleJson(repo: GitRepoState, exportedAtIso: string = new Date().toISOString()): string {
  return stableStringify(
    {
      format: 'schemarick-git-bundle/v1',
      exportedAt: exportedAtIso,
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
    2
  );
}

/* ---------------------------------------------------------------------------
 * Merge-conflict detection, patch bundles, and duplicate-action guards.
 * ------------------------------------------------------------------------- */

export interface ConflictMarkerHit {
  path: string;
  line: number;
  marker: '<<<<<<<' | '=======' | '>>>>>>>';
}

export interface SnapshotConflictReport {
  blocked: boolean;
  markers: ConflictMarkerHit[];
  structural: string[];
}

/** Finds real conflict-marker hunks (a bare `=======` outside a hunk is ignored). */
export function findConflictMarkers(text: string, path = ''): ConflictMarkerHit[] {
  const hits: ConflictMarkerHit[] = [];
  let inHunk = false;
  const lines = String(text ?? '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (/^<{7}(\s|$)/.test(line)) {
      inHunk = true;
      hits.push({ path, line: i + 1, marker: '<<<<<<<' });
    } else if (inHunk && /^={7}(\s|$)/.test(line)) {
      hits.push({ path, line: i + 1, marker: '=======' });
    } else if (inHunk && /^>{7}(\s|$)/.test(line)) {
      hits.push({ path, line: i + 1, marker: '>>>>>>>' });
      inHunk = false;
    }
  }
  return hits;
}

/** Detects unresolved textual conflict markers and structurally corrupt snapshots. */
export function analyzeSnapshotConflicts(snapshot: WorkspaceSnapshot): SnapshotConflictReport {
  const markers: ConflictMarkerHit[] = [];
  const structural: string[] = [];
  for (const [name, content] of Object.entries(snapshot.codeFiles ?? {})) {
    markers.push(...findConflictMarkers(String(content ?? ''), `firmware/${name}`));
  }
  markers.push(...findConflictMarkers(snapshot.circuitJson ?? '', 'workspace/board.brd'));
  const jsonChecks: Array<[string, string]> = [
    ['workspace/board.brd', snapshot.circuitJson],
    ['workspace/Schematic_1.sch', snapshot.schLayoutJson],
    ['workspace/layout.pcb', snapshot.pcbLayoutJson]
  ];
  for (const [path, raw] of jsonChecks) {
    if (!raw) continue;
    try {
      JSON.parse(raw);
    } catch {
      structural.push(`${path}: invalid JSON (possible unresolved structural merge)`);
    }
  }
  return { blocked: markers.length > 0 || structural.length > 0, markers, structural };
}

/** Throws with a readable message when a snapshot still contains conflicts. */
export function assertSnapshotCommitAllowed(snapshot: WorkspaceSnapshot): void {
  const report = analyzeSnapshotConflicts(snapshot);
  if (!report.blocked) return;
  const first = report.markers[0];
  const detail = first ? `${first.path}:${first.line} (${first.marker})` : report.structural[0];
  throw new Error(`Unresolved merge conflicts must be resolved before committing: ${detail}`);
}

export interface PatchBundleOptions {
  branch?: string;
  limit?: number;
  baseCommitId?: string | null;
}

/** Exports the branch history as an mbox-style patch bundle for GitHub/GitLab review. */
export function formatPatchBundle(repo: GitRepoState, options: PatchBundleOptions = {}): string {
  const branch = options.branch ?? repo.currentBranch;
  const headId = repo.branches[branch] ?? getHeadCommitId(repo);
  const chain: GitCommit[] = [];
  const seen = new Set<string>();
  let cursor: string | null = headId;
  while (cursor && repo.commits[cursor] && !seen.has(cursor) && chain.length < (options.limit ?? 200)) {
    seen.add(cursor);
    const commit = repo.commits[cursor];
    if (commit === undefined) break;
    chain.push(commit);
    cursor = repo.commits[cursor]?.parentId ?? null;
  }
  const stop = options.baseCommitId ?? null;
  const ordered = chain.reverse().filter((c) => c.id !== stop);
  const chunks: string[] = [];
  for (const commit of ordered) {
    const parent = commit.parentId ? repo.commits[commit.parentId] : null;
    const diffs = computeWorkspaceDiff(parent?.snapshot ?? null, commit.snapshot);
    chunks.push(`From ${commit.id} Mon Sep 17 00:00:00 2001`);
    chunks.push(`From: ${commit.author}`);
    chunks.push(`Date: ${commit.timestamp}`);
    chunks.push(`Subject: [PATCH] ${commit.message}`);
    chunks.push('');
    for (const diff of diffs) {
      chunks.push(`--- a/${diff.path}`);
      chunks.push(`+++ b/${diff.path}`);
      chunks.push(`@@ -${diff.deletions} +${diff.additions} @@`);
      for (const line of diff.lines) {
        chunks.push(`${line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}${line.text}`);
      }
    }
    chunks.push('-- ');
    chunks.push('2.43.0');
    chunks.push('');
  }
  return chunks.join('\n');
}

/** Debounces repeated clicks on Commit/Merge/Sync so one gesture creates one operation. */
export class DuplicateActionGuard {
  private recent = new Map<string, number>();
  private readonly cooldownMs: number;
  private readonly now: () => number;

  constructor(cooldownMs: number = 750, now: () => number = () => Date.now()) {
    this.cooldownMs = cooldownMs;
    this.now = now;
  }

  /** Returns true when the same action was already triggered inside the cooldown window. */
  shouldBlock(key: string): boolean {
    const ts = this.now();
    for (const [k, at] of this.recent) {
      if (ts - at > this.cooldownMs) this.recent.delete(k);
    }
    const last = this.recent.get(key);
    if (last !== undefined && ts - last <= this.cooldownMs) return true;
    this.recent.set(key, ts);
    return false;
  }

  reset(key?: string): void {
    if (key === undefined) this.recent.clear();
    else this.recent.delete(key);
  }
}

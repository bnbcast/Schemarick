// SPDX-License-Identifier: MIT
/* Merge-conflict detection and duplicate-action guards extracted from git-vcs.ts (0091). */

export interface ConflictSnapshotLike {
  codeFiles?: Record<string, string>;
  circuitJson: string;
  schLayoutJson: string;
  pcbLayoutJson: string;
}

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
export function analyzeSnapshotConflicts(snapshot: ConflictSnapshotLike): SnapshotConflictReport {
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
export function assertSnapshotCommitAllowed(snapshot: ConflictSnapshotLike): void {
  const report = analyzeSnapshotConflicts(snapshot);
  if (!report.blocked) return;
  const first = report.markers[0];
  const detail = first ? `${first.path}:${first.line} (${first.marker})` : report.structural[0];
  throw new Error(`Unresolved merge conflicts must be resolved before committing: ${detail}`);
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

const GIT_REMOTE_MAX_URL = 2048;
const SCP_LIKE_REMOTE = /^git@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?:[A-Za-z0-9._/-]+$/;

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

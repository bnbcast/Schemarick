/* Git/VCS hardening helpers (strict TS, zero deps):
 * semantic hardware diffs, merge-conflict resolution model, pure TS SHA-256/HMAC
 * for content-addressed objects and signed release tags, release metadata
 * validation, dirty-branch-switch planning, binary asset references, repository
 * growth caps, .gitignore-style matching, and virtualized history windows.
 */
import { reportCaughtError } from './error-reporting.ts';
import {
  canonicalizeJsonString,
  isSafeGitRefName,
  stableStringify,
  type GitRepoState,
  type WorkspaceSnapshot
} from './git-vcs.ts';
import { hmacSha256Hex, sha256Hex, toUtf8Bytes } from './git-hash.ts';

export { hmacSha256Hex, sha256Hex } from './git-hash.ts';

/* ========================================================================== */
/* 0667 helper: canonical manifest JSON                                        */
/* ========================================================================== */

export function canonicalManifestJson(raw: string): string {
  const out = canonicalizeJsonString(raw, 0);
  try {
    JSON.parse(out);
  } catch {
    throw new Error('Manifest is not valid JSON.');
  }
  return out;
}

/* ========================================================================== */
/* 0668. Semantic hardware diffing                                            */
/* ========================================================================== */

export interface SemanticPartRef {
  id: string;
  x: number;
  y: number;
  value: string;
  points: string;
}

export interface SemanticHardwareDiff {
  partsAdded: string[];
  partsRemoved: string[];
  partsMoved: Array<{ id: string; from: { x: number; y: number }; to: { x: number; y: number } }>;
  valuesChanged: Array<{ id: string; from: string; to: string }>;
  netsChanged: Array<{ id: string; from: string; to: string }>;
  bendpointsChanged: string[];
  drcDelta: { added: string[]; resolved: string[]; unchanged: number };
  summary: string;
}

interface ParsedCircuit {
  parts: Map<string, SemanticPartRef>;
  wires: Map<string, { id: string; net: string; points: string }>;
}

function pinKey(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return String(raw ?? '');
  const r = raw as Record<string, unknown>;
  const part = typeof r.k === 'string' ? r.k : typeof r.part === 'string' ? r.part : typeof r.partId === 'string' ? r.partId : '';
  const pin = typeof r.pin === 'string' ? r.pin : typeof r.p === 'string' ? r.p : '';
  return part || pin ? `${part}.${pin}` : stableStringify(r);
}

function parseCircuit(json: string): ParsedCircuit {
  const parts = new Map<string, SemanticPartRef>();
  const wires = new Map<string, { id: string; net: string; points: string }>();
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { parts, wires };
  }
  if (!parsed || typeof parsed !== 'object') return { parts, wires };
  const record = parsed as Record<string, unknown>;
  const rawParts = Array.isArray(record.instances) ? record.instances : Array.isArray(record.parts) ? record.parts : [];
  rawParts.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const p = item as Record<string, unknown>;
    const id = typeof p.k === 'string' ? p.k : typeof p.id === 'string' ? p.id : `part-${index}`;
    parts.set(id, {
      id,
      x: Math.round(Number(p.x ?? 0) || 0),
      y: Math.round(Number(p.y ?? 0) || 0),
      value: stableStringify(p.params ?? p.value ?? {}),
      points: stableStringify(p.points ?? p.bendpoints ?? [])
    });
  });
  const rawWires = Array.isArray(record.wires) ? record.wires : [];
  rawWires.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const w = item as Record<string, unknown>;
    const id = typeof w.id === 'string' ? w.id : `wire-${index + 1}`;
    const a = pinKey(w.a ?? w.from);
    const b = pinKey(w.b ?? w.to);
    const net = `${a}<->${b}${typeof w.color === 'string' ? ` (${w.color})` : ''}`;
    wires.set(id, { id, net, points: stableStringify(w.points ?? w.bendpoints ?? []) });
  });
  return { parts, wires };
}

function drcDelta(base: ReadonlyArray<string> = [], current: ReadonlyArray<string> = []): SemanticHardwareDiff['drcDelta'] {
  const baseSet = new Set(base);
  const currentSet = new Set(current);
  const added = current.filter((issue) => !baseSet.has(issue)).sort();
  const resolved = base.filter((issue) => !currentSet.has(issue)).sort();
  let unchanged = 0;
  for (const issue of currentSet) if (baseSet.has(issue)) unchanged++;
  return { added, resolved, unchanged };
}

/** Structured hardware diff used by the Git modal: parts, moves, values, nets, bendpoints, DRC delta. */
export function computeSemanticHardwareDiff(
  base: WorkspaceSnapshot | null,
  current: WorkspaceSnapshot,
  drc?: { base?: ReadonlyArray<string>; current?: ReadonlyArray<string> }
): SemanticHardwareDiff {
  const before = base ? parseCircuit(base.circuitJson) : { parts: new Map(), wires: new Map() };
  const after = parseCircuit(current.circuitJson);
  const partsAdded: string[] = [];
  const partsRemoved: string[] = [];
  const partsMoved: SemanticHardwareDiff['partsMoved'] = [];
  const valuesChanged: SemanticHardwareDiff['valuesChanged'] = [];
  const bendpointsChanged: string[] = [];

  for (const id of [...after.parts.keys()].sort()) {
    const next = after.parts.get(id);
    const prev = before.parts.get(id);
    if (!next) continue;
    if (!prev) {
      partsAdded.push(id);
      continue;
    }
    if (prev.x !== next.x || prev.y !== next.y) partsMoved.push({ id, from: { x: prev.x, y: prev.y }, to: { x: next.x, y: next.y } });
    if (prev.value !== next.value) valuesChanged.push({ id, from: prev.value, to: next.value });
    if (prev.points !== next.points) bendpointsChanged.push(id);
  }
  for (const id of [...before.parts.keys()].sort()) if (!after.parts.has(id)) partsRemoved.push(id);

  const netsChanged: SemanticHardwareDiff['netsChanged'] = [];
  const wireIds = new Set([...before.wires.keys(), ...after.wires.keys()]);
  for (const id of [...wireIds].sort()) {
    const prev = before.wires.get(id);
    const next = after.wires.get(id);
    if (prev && next) {
      if (prev.net !== next.net) netsChanged.push({ id, from: prev.net, to: next.net });
      if (prev.points !== next.points) bendpointsChanged.push(id);
    } else if (next) {
      netsChanged.push({ id, from: '', to: next.net });
    } else if (prev) {
      netsChanged.push({ id, from: prev.net, to: '' });
    }
  }
  const delta = drcDelta(drc?.base ?? [], drc?.current ?? []);
  const pieces = [
    partsAdded.length ? `+${partsAdded.length} parts` : '',
    partsRemoved.length ? `-${partsRemoved.length} parts` : '',
    partsMoved.length ? `${partsMoved.length} moved` : '',
    valuesChanged.length ? `${valuesChanged.length} values` : '',
    netsChanged.length ? `${netsChanged.length} net changes` : '',
    bendpointsChanged.length ? `${bendpointsChanged.length} bendpoints` : '',
    delta.added.length ? `${delta.added.length} new DRC` : '',
    delta.resolved.length ? `${delta.resolved.length} DRC fixed` : ''
  ].filter(Boolean);
  return {
    partsAdded,
    partsRemoved,
    partsMoved,
    valuesChanged,
    netsChanged,
    bendpointsChanged: [...new Set(bendpointsChanged)].sort(),
    drcDelta: delta,
    summary: pieces.length ? pieces.join(' · ') : 'No semantic hardware changes'
  };
}

/* ========================================================================== */
/* 0670. Visual conflict resolution model (Keep Ours / Keep Theirs / Diff)    */
/* ========================================================================== */

export type ConflictEntityKind = 'part' | 'wire' | 'net';
export type ConflictChoice = 'ours' | 'theirs';

export interface HardwareConflict {
  key: string;
  id: string;
  kind: ConflictEntityKind;
  field: string;
  base: unknown;
  ours: unknown;
  theirs: unknown;
  recommended: ConflictChoice;
  oursLine: string;
  theirsLine: string;
}

function flattenSnapshot(snapshot: WorkspaceSnapshot): Map<string, Map<string, unknown>> {
  const parsed = parseCircuit(snapshot.circuitJson);
  const out = new Map<string, Map<string, unknown>>();
  for (const [id, part] of parsed.parts) {
    out.set(`part:${id}`, new Map<string, unknown>([
      ['x', part.x],
      ['y', part.y],
      ['value', part.value],
      ['points', part.points]
    ]));
  }
  for (const [id, wire] of parsed.wires) {
    out.set(`wire:${id}`, new Map<string, unknown>([
      ['net', wire.net],
      ['points', wire.points]
    ]));
  }
  return out;
}

function showValue(v: unknown): string {
  if (v === undefined) return '∅ (deleted)';
  if (typeof v === 'string') return v;
  return stableStringify(v);
}

/** Builds per-component/per-net conflicts between ours and theirs against a merge base. */
export function buildHardwareConflicts(
  base: WorkspaceSnapshot | null,
  ours: WorkspaceSnapshot,
  theirs: WorkspaceSnapshot
): HardwareConflict[] {
  const b = base ? flattenSnapshot(base) : new Map<string, Map<string, unknown>>();
  const o = flattenSnapshot(ours);
  const t = flattenSnapshot(theirs);
  const entities = [...new Set([...o.keys(), ...t.keys(), ...b.keys()])].sort();
  const conflicts: HardwareConflict[] = [];
  for (const entity of entities) {
    const fields = [...new Set([...(o.get(entity)?.keys() ?? []), ...(t.get(entity)?.keys() ?? []), ...(b.get(entity)?.keys() ?? [])])].sort();
    for (const field of fields) {
      const baseValue = b.get(entity)?.get(field);
      const oursValue = o.get(entity)?.get(field);
      const theirsValue = t.get(entity)?.get(field);
      if (stableStringify(oursValue) === stableStringify(theirsValue)) continue;
      const oursChanged = stableStringify(oursValue) !== stableStringify(baseValue);
      const theirsChanged = stableStringify(theirsValue) !== stableStringify(baseValue);
      if (!oursChanged || !theirsChanged) continue; // only one side changed: auto-merge
      const [kind, id = ''] = entity.split(':', 2);
      conflicts.push({
        key: `${entity}:${field}`,
        id,
        kind: kind as ConflictEntityKind,
        field,
        base: baseValue,
        ours: oursValue,
        theirs: theirsValue,
        recommended: oursValue !== undefined ? 'ours' : 'theirs',
        oursLine: `+ ${id}.${field} = ${showValue(oursValue)}`,
        theirsLine: `+ ${id}.${field} = ${showValue(theirsValue)}`
      });
    }
  }
  return conflicts;
}

/** Applies Keep Ours / Keep Theirs choices and reports anything still unresolved. */
export function applyHardwareConflictChoices(
  conflicts: ReadonlyArray<HardwareConflict>,
  choices: Record<string, ConflictChoice>
): { resolved: number; unresolved: string[]; merged: Record<string, unknown> } {
  let resolved = 0;
  const unresolved: string[] = [];
  const merged: Record<string, unknown> = {};
  for (const conflict of conflicts) {
    const choice = choices[conflict.key];
    if (choice !== 'ours' && choice !== 'theirs') {
      unresolved.push(conflict.key);
      continue;
    }
    resolved++;
    merged[conflict.key] = choice === 'ours' ? conflict.ours : conflict.theirs;
  }
  return { resolved, unresolved, merged };
}

/* ========================================================================== */
/* 0672 / 0676. Pure TS SHA-256, HMAC-SHA256, content-addressed objects       */
/* ========================================================================== */

function toBytes(input: string | Uint8Array): Uint8Array {
  return toUtf8Bytes(input);
}

export interface ContentAddressedStoreStats {
  objects: number;
  bytes: number;
}

/** In-memory content-addressed object store with verification on every read. */
export class ContentAddressedStore {
  private objects = new Map<string, string>();

  put(content: string): string {
    const hash = hashObject(content);
    this.objects.set(hash, content);
    return hash;
  }

  get(hash: string): string {
    return readVerifiedObject(Object.fromEntries(this.objects), hash);
  }

  has(hash: string): boolean {
    return this.objects.has(hash);
  }

  list(): string[] {
    return [...this.objects.keys()].sort();
  }

  stats(): ContentAddressedStoreStats {
    let bytes = 0;
    for (const [hash, content] of this.objects) bytes += hash.length + content.length;
    return { objects: this.objects.size, bytes };
  }

  pruneGarbage(reachable: ReadonlyArray<string>): { removed: string[] } {
    const keep = new Set(reachable);
    const removed: string[] = [];
    for (const hash of [...this.objects.keys()]) {
      if (!keep.has(hash)) {
        this.objects.delete(hash);
        removed.push(hash);
      }
    }
    return { removed: removed.sort() };
  }
}

export function hashObject(content: string | Uint8Array): string {
  return `sha256:${sha256Hex(content)}`;
}

export function verifyContentHash(content: string | Uint8Array, expectedHash: string): boolean {
  const expected = String(expectedHash ?? '').replace(/^sha256:/i, '');
  return /^[0-9a-f]{64}$/i.test(expected) && sha256Hex(content) === expected.toLowerCase();
}

/** Reads an object by hash and refuses corrupted/missing content. */
export function readVerifiedObject(store: Record<string, string>, hash: string): string {
  const content = Object.prototype.hasOwnProperty.call(store, hash) ? store[hash] : undefined;
  if (content === undefined) throw new Error(`Object ${hash} not found.`);
  if (!verifyContentHash(content, hash)) throw new Error(`Object ${hash} failed content verification.`);
  return content;
}

/* ========================================================================== */
/* 0672 / 0673. Signed release tags and release commit validation            */
/* ========================================================================== */

export interface ReleaseManifests {
  drc: string;
  erc: string;
  bom: string;
}

export interface ReleaseTag {
  name: string;
  commitId: string;
  createdAtIso: string;
  signedBy: string;
  immutable: true;
  manifests: ReleaseManifests;
  manifestHashes: ReleaseManifests;
  signature: string;
}

export interface ReleaseTagInput {
  name: string;
  commitId: string;
  manifests: ReleaseManifests;
  signedBy: string;
  signingKey: string;
  createdAtIso?: string;
}

export interface ReleaseCommitInput {
  authorName: string;
  authorEmail: string;
  message: string;
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** Release commits need a real author identity and a non-empty message. */
export function validateReleaseCommit(input: ReleaseCommitInput): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const name = String(input.authorName ?? '').trim();
  const email = String(input.authorEmail ?? '').trim();
  const message = String(input.message ?? '').trim();
  if (!name) errors.push('Author name is required.');
  else if (name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) errors.push('Author name is invalid.');
  if (!email) errors.push('Author email is required.');
  else if (email.length > 254 || !EMAIL_RE.test(email)) errors.push('Author email is invalid.');
  if (!message) errors.push('Commit message is required.');
  else if (message.length > 2000) errors.push('Commit message is too long (2000 characters max).');
  return { ok: errors.length === 0, errors };
}

function releaseSignaturePayload(tag: Pick<ReleaseTag, 'name' | 'commitId' | 'signedBy' | 'manifestHashes'>): string {
  return stableStringify({
    name: tag.name,
    commitId: tag.commitId,
    signedBy: tag.signedBy,
    manifests: tag.manifestHashes
  });
}

/** Creates an immutable release tag bound to DRC/ERC/BOM manifest hashes. */
export function createReleaseTag(input: ReleaseTagInput): ReleaseTag {
  if (!isSafeGitRefName(input.name)) throw new Error(`Invalid release tag name "${input.name}".`);
  if (!/^[0-9a-f]{7,40}$/i.test(input.commitId)) throw new Error('Release tag needs a commit id.');
  if (!input.signedBy.trim()) throw new Error('Release tag needs a signer identity.');
  if (!input.signingKey) throw new Error('Release tag needs a signing key.');
  const manifests: ReleaseManifests = {
    drc: canonicalManifestJson(input.manifests.drc),
    erc: canonicalManifestJson(input.manifests.erc),
    bom: canonicalManifestJson(input.manifests.bom)
  };
  const manifestHashes: ReleaseManifests = {
    drc: sha256Hex(manifests.drc),
    erc: sha256Hex(manifests.erc),
    bom: sha256Hex(manifests.bom)
  };
  const unsigned = {
    name: input.name,
    commitId: input.commitId,
    createdAtIso: input.createdAtIso ?? new Date().toISOString(),
    signedBy: input.signedBy.trim(),
    manifests,
    manifestHashes
  };
  const signature = hmacSha256Hex(input.signingKey, releaseSignaturePayload(unsigned));
  return { ...unsigned, immutable: true, signature };
}

/** Verifies tag signature, manifest integrity, and immutability. */
export function verifyReleaseTag(tag: ReleaseTag, signingKey: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (tag.immutable !== true) errors.push('Release tag is not marked immutable.');
  if (!isSafeGitRefName(tag.name)) errors.push('Release tag name is not a safe git ref.');
  for (const key of ['drc', 'erc', 'bom'] as const) {
    const canonical = canonicalizeJsonString(tag.manifests[key], 0);
    if (canonical !== tag.manifests[key]) errors.push(`${key} manifest is not canonical JSON.`);
    if (sha256Hex(tag.manifests[key]) !== tag.manifestHashes[key]) errors.push(`${key} manifest hash mismatch.`);
  }
  const expected = hmacSha256Hex(signingKey, releaseSignaturePayload(tag));
  if (expected !== tag.signature) errors.push('Release tag signature is invalid.');
  return { valid: errors.length === 0, errors };
}

/* ========================================================================== */
/* 0674. Dirty branch switch planning                                         */
/* ========================================================================== */

export type DirtySwitchChoice = 'stash' | 'commit' | 'discard';

export interface DirtySwitchPlan {
  dirty: boolean;
  canSwitch: boolean;
  targetBranch: string;
  options: DirtySwitchChoice[];
  warning: string;
  changedPaths: string[];
}

export function planBranchSwitch(input: {
  currentBranch: string;
  targetBranch: string;
  diffs: ReadonlyArray<{ path: string }>;
}): DirtySwitchPlan {
  const changedPaths = [...new Set(input.diffs.map((d) => d.path))].sort();
  const dirty = changedPaths.length > 0;
  return {
    dirty,
    canSwitch: !dirty,
    targetBranch: input.targetBranch,
    options: dirty ? ['stash', 'commit', 'discard'] : [],
    warning: dirty
      ? `Switching from "${input.currentBranch}" to "${input.targetBranch}" with ${changedPaths.length} uncommitted change(s). Stash, commit, or discard them first.`
      : '',
    changedPaths
  };
}

/** Maps a user choice to the operation the UI should run before switching. */
export function resolveDirtySwitch(plan: DirtySwitchPlan, choice: DirtySwitchChoice): 'switch' | 'stash-then-switch' | 'commit-then-switch' | 'discard-then-switch' {
  if (!plan.dirty) return 'switch';
  return choice === 'stash' ? 'stash-then-switch' : choice === 'commit' ? 'commit-then-switch' : 'discard-then-switch';
}

/* ========================================================================== */
/* 0675. Binary assets: content-addressed references                          */
/* ========================================================================== */

export const VCS_INLINE_ASSET_MAX_BYTES = 256 * 1024;

const BINARY_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'pdf', 'zip', 'gz', '7z', 'mp3', 'mp4', 'wav', 'ogg', 'webm', 'woff', 'woff2', 'ttf', 'otf', 'stl', 'step', 'stp', 'kicad_pcb', 'gbr', 'drl']);

export function isBinaryPath(path: string): boolean {
  const ext = path.toLowerCase().split('.').pop() ?? '';
  return BINARY_EXTENSIONS.has(ext);
}

export function classifyVcsAsset(path: string, bytes: number, mimeType?: string): { storage: 'inline' | 'content-addressed'; reason: string } {
  if (isBinaryPath(path)) return { storage: 'content-addressed', reason: 'binary asset type' };
  if (mimeType && !/^text\/|json|xml|javascript|typescript/i.test(mimeType)) {
    return { storage: 'content-addressed', reason: `non-text mime type ${mimeType}` };
  }
  if (bytes > VCS_INLINE_ASSET_MAX_BYTES) {
    return { storage: 'content-addressed', reason: `larger than ${VCS_INLINE_ASSET_MAX_BYTES} bytes` };
  }
  return { storage: 'inline', reason: 'small text file' };
}

export interface AssetReference {
  ref: string;
  hash: string;
  mediaType: string;
  size: number;
}

export function createAssetReference(content: string | Uint8Array, mediaType = 'application/octet-stream'): AssetReference {
  const bytes = toBytes(content);
  const hash = sha256Hex(bytes);
  return { ref: `sha256:${hash}`, hash, mediaType, size: bytes.length };
}

export function resolveAssetReference(reference: AssetReference, store: Record<string, string>): { content: string; verified: boolean } {
  const content = store[reference.hash] ?? store[reference.ref];
  if (content === undefined) throw new Error(`Asset ${reference.ref} not found in the object store.`);
  if (!verifyContentHash(content, reference.hash)) throw new Error(`Asset ${reference.ref} failed verification.`);
  return { content, verified: true };
}

/* ========================================================================== */
/* 0677. Repository growth caps / prune & GC                                   */
/* ========================================================================== */

export function measureRepoBytes(repo: GitRepoState): number {
  return new TextEncoder().encode(stableStringify(repo)).length;
}

export function formatRepoSize(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

function reachableCommitIds(repo: GitRepoState): Set<string> {
  const reachable = new Set<string>();
  const stack: string[] = [...Object.values(repo.branches)];
  if (repo.detachedHeadId) stack.push(repo.detachedHeadId);
  while (stack.length) {
    const id = stack.pop() as string;
    if (!id || reachable.has(id)) continue;
    const commit = repo.commits[id];
    if (!commit) continue;
    reachable.add(id);
    if (commit.parentId) stack.push(commit.parentId);
    if (commit.mergeParentId) stack.push(commit.mergeParentId);
  }
  return reachable;
}

export interface PruneResult {
  repo: GitRepoState;
  removedCommits: string[];
  reclaimedBytes: number;
  overBudget: boolean;
  sizeBytes: number;
  displaySize: string;
}

/** Drops unreachable commits oldest-first; reachable history is never removed. */
export function pruneGitRepo(repo: GitRepoState, options: { maxBytes?: number } = {}): PruneResult {
  const beforeBytes = measureRepoBytes(repo);
  const reachable = reachableCommitIds(repo);
  const removable = repo.order.filter((id) => !reachable.has(id));
  const maxBytes = Math.max(1, options.maxBytes ?? 2_000_000);
  const commits = { ...repo.commits };
  const order = [...repo.order];
  const removedCommits: string[] = [];
  let currentBytes = beforeBytes;
  for (const id of removable) {
    if (currentBytes <= maxBytes) break;
    const commit = commits[id];
    if (!commit) continue;
    delete commits[id];
    removedCommits.push(id);
    currentBytes -= new TextEncoder().encode(stableStringify(commit)).length;
  }
  const nextOrder = order.filter((id) => commits[id]);
  const nextRepo: GitRepoState = { ...repo, commits, order: nextOrder };
  const sizeBytes = measureRepoBytes(nextRepo);
  return {
    repo: nextRepo,
    removedCommits,
    reclaimedBytes: Math.max(0, beforeBytes - sizeBytes),
    overBudget: sizeBytes > maxBytes,
    sizeBytes,
    displaySize: formatRepoSize(sizeBytes)
  };
}

/* ========================================================================== */
/* 0695. .gitignore-style exclusion patterns                                   */
/* ========================================================================== */

export interface GitignoreRule {
  pattern: string;
  negated: boolean;
  dirOnly: boolean;
  anchored: boolean;
  regex: RegExp;
}

function globToRegex(glob: string): string {
  let out = '';
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === undefined) break;
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          out += '(?:.*/)?';
        } else {
          out += '.*';
        }
      } else {
        out += '[^/]*';
      }
    } else if (ch === '?') {
      out += '[^/]';
    } else if (ch === '[') {
      const end = glob.indexOf(']', i + 1);
      if (end > i) {
        out += glob.slice(i, end + 1);
        i = end;
      } else {
        out += '\\[';
      }
    } else {
      out += ch.replace(/[.+^${}()|\\]/g, '\\$&');
    }
  }
  return out;
}

export function parseGitignore(text: string): GitignoreRule[] {
  const rules: GitignoreRule[] = [];
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    let line = rawLine.replace(/(?<!\\)\s+$/, '');
    if (!line || line.startsWith('#')) continue;
    let negated = false;
    if (line.startsWith('!')) {
      negated = true;
      line = line.slice(1);
    }
    if (!line) continue;
    if (line.startsWith('\\')) line = line.slice(1);
    const dirOnly = line.endsWith('/');
    if (dirOnly) line = line.slice(0, -1);
    const anchored = line.startsWith('/') || line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    if (!line) continue;
    const body = globToRegex(line);
    const prefix = anchored ? '^' : '(?:^|/)';
    const suffix = dirOnly ? '(?:/.*)?$' : '$';
    try {
      rules.push({ pattern: rawLine.trim(), negated, dirOnly, anchored, regex: new RegExp(`${prefix}${body}${suffix}`) });
    } catch (caught) { reportCaughtError('studio-git-hardening', caught); /* skip malformed patterns */ }
  }
  return rules;
}

/** Last matching rule wins, exactly like git. A rule matching a parent directory also covers its contents. */
export function isPathIgnored(rules: ReadonlyArray<GitignoreRule>, path: string, isDir = false): boolean {
  const normalized = path.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/+$/, '');
  if (!normalized) return false;
  const segments = normalized.split('/');
  const candidates = segments.map((_, index) => segments.slice(0, index + 1).join('/'));
  let ignored = false;
  for (const rule of rules) {
    for (const candidate of candidates) {
      const isDirectoryCandidate = candidate !== normalized || isDir;
      if (rule.dirOnly && !isDirectoryCandidate) continue;
      if (rule.regex.test(candidate)) {
        ignored = !rule.negated;
        break;
      }
    }
  }
  return ignored;
}

export function filterIgnoredPaths(rules: ReadonlyArray<GitignoreRule>, paths: ReadonlyArray<string>): { kept: string[]; ignored: string[] } {
  const kept: string[] = [];
  const ignored: string[] = [];
  for (const path of paths) (isPathIgnored(rules, path) ? ignored : kept).push(path);
  return { kept, ignored };
}

/* ========================================================================== */
/* 0692. Virtualized history window                                           */
/* ========================================================================== */

export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  offsetY: number;
  totalHeight: number;
  visibleCount: number;
}

/** Computes the visible slice for a fixed-row-height virtual list. */
export function computeVirtualWindow(input: {
  total: number;
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  overscan?: number;
}): VirtualWindow {
  const total = Math.max(0, Math.floor(input.total));
  const rowHeight = Math.max(1, input.rowHeight);
  const viewport = Math.max(0, input.viewportHeight);
  const overscan = Math.max(0, Math.floor(input.overscan ?? 4));
  const totalHeight = total * rowHeight;
  if (total === 0) return { startIndex: 0, endIndex: 0, offsetY: 0, totalHeight: 0, visibleCount: 0 };
  const maxScroll = Math.max(0, totalHeight - viewport);
  const scrollTop = Math.min(maxScroll, Math.max(0, input.scrollTop));
  const startIndex = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const endIndex = Math.min(total, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { startIndex, endIndex, offsetY: startIndex * rowHeight, totalHeight, visibleCount: Math.max(0, endIndex - startIndex) };
}

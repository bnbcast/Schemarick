/* Release archive manifest builder, validator, and verifier (hardening 0986).
 *
 * Implements the contract documented in docs/releases/RELEASE-ARCHIVE.md and
 * docs/compliance/templates/release-manifest.schema.json: every released build
 * records its exact artifacts (dist, WASM, schema spec, test report, SBOM, fab
 * sample), gate results, and sign-offs, each artifact hashed with SHA-256, and
 * a later restore can prove the archive is intact.
 *
 * Pure and dependency-free (canonical JSON + SHA-256 only), so the release
 * workflow can run it headlessly.
 */
import { canonicalJson } from './canonical-json.ts';
import { sha256Hex } from './git-hash.ts';

export const RELEASE_MANIFEST_SCHEMA = 'schemarick.release-manifest/v1';

const RELEASE_ARTIFACT_KINDS = ['dist', 'wasm', 'source-tag', 'sbom', 'schema', 'test-report', 'fab-sample'] as const;
type ReleaseArtifactKind = typeof RELEASE_ARTIFACT_KINDS[number];

/** Artifacts the archive must contain for every release (0986). */
const REQUIRED_RELEASE_ARTIFACT_KINDS: readonly ReleaseArtifactKind[] = Object.freeze(['dist', 'wasm', 'schema', 'test-report']);

type GateState = 'pass' | 'fail';
type RustGateState = GateState | 'not-run';
type SignOffDecision = 'approved' | 'approved-with-exception' | 'rejected';

interface ReleaseArtifactEntry {
  name: string;
  sha256: string;
  bytes: number;
  kind?: ReleaseArtifactKind;
}

interface ReleaseSignature {
  name: string;
  role: string;
  date: string;
  decision?: SignOffDecision;
  note?: string;
}

interface ReleaseChecks {
  typecheck: GateState;
  unitTests: GateState;
  smokeTests: GateState;
  rustTests: RustGateState;
  securityScan: GateState;
  coveragePercent?: number;
  drcCorpusPassRate?: number;
}

interface ReleaseSbom {
  format: 'CycloneDX' | 'SPDX';
  sha256: string;
  signed: boolean;
}

interface ReleaseDrcWaiver {
  rule: string;
  location: string;
  justification: string;
  approvedBy: string;
}

export interface ReleaseManifest {
  schema: typeof RELEASE_MANIFEST_SCHEMA;
  version: string;
  gitTag: string;
  gitCommit: string;
  builtAt: string;
  nodeVersion?: string;
  artifacts: ReleaseArtifactEntry[];
  checks: ReleaseChecks;
  sbom?: ReleaseSbom;
  signOff: Record<'engineering' | 'qa' | 'security' | 'fabrication', ReleaseSignature>;
  knownIssues?: string[];
  drcWaivers?: ReleaseDrcWaiver[];
}

interface ReleaseArtifactInput {
  name: string;
  content: string | Uint8Array;
  kind?: ReleaseArtifactKind;
}

export interface BuildReleaseManifestInput {
  version: string;
  gitTag: string;
  gitCommit: string;
  builtAt: string;
  nodeVersion?: string;
  artifacts: readonly ReleaseArtifactInput[];
  checks: ReleaseChecks;
  sbom?: ReleaseSbom;
  signOff: ReleaseManifest['signOff'];
  knownIssues?: string[];
  drcWaivers?: ReleaseDrcWaiver[];
}

interface ManifestValidation {
  ok: boolean;
  errors: string[];
  manifest?: ReleaseManifest;
}

interface ArchiveVerification {
  ok: boolean;
  errors: string[];
  warnings: string[];
  checked: string[];
}

const SEMVER = /^\d+\.\d+\.\d+$/;
const SHA256 = /^[0-9a-f]{64}$/;
const COMMIT = /^[0-9a-f]{7,40}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ARTIFACT_NAME = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/;

const SIGN_OFF_ROLES = ['engineering', 'qa', 'security', 'fabrication'] as const;
const GATE_KEYS = ['typecheck', 'unitTests', 'smokeTests', 'rustTests', 'securityScan'] as const;

function bytesOf(content: string | Uint8Array): number {
  return typeof content === 'string' ? new TextEncoder().encode(content).byteLength : content.byteLength;
}

/** Best-effort artifact classification from the archive naming convention. */
export function classifyArtifact(name: string): ReleaseArtifactKind | undefined {
  const base = name.split('/').pop()?.toLowerCase() ?? name.toLowerCase();
  if (base.startsWith('dist-') || base === 'dist.zip') return 'dist';
  if (base.endsWith('.wasm')) return 'wasm';
  if (base.startsWith('sbom')) return 'sbom';
  if (base.startsWith('schema')) return 'schema';
  if (base.startsWith('test-report')) return 'test-report';
  if (base.startsWith('fab-sample')) return 'fab-sample';
  if (base.startsWith('source-tag')) return 'source-tag';
  return undefined;
}

function validateName(name: unknown, errors: string[], label: string): string | null {
  if (typeof name !== 'string' || !name.trim()) {
    errors.push(`${label}: name is required.`);
    return null;
  }
  const segments = name.split('/');
  if (
    !SAFE_ARTIFACT_NAME.test(name) ||
    name.startsWith('/') ||
    name.includes('\\') ||
    segments.some((segment) => segment === '..' || segment === '.' || segment === '')
  ) {
    errors.push(`${label}: unsafe artifact name "${name}".`);
    return null;
  }
  return name;
}

function validateSignature(raw: unknown, role: string, errors: string[]): ReleaseSignature | null {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!src) {
    errors.push(`signOff.${role}: object is required.`);
    return null;
  }
  const name = typeof src.name === 'string' ? src.name.trim() : '';
  const roleText = typeof src.role === 'string' ? src.role.trim() : '';
  const date = typeof src.date === 'string' ? src.date.trim() : '';
  if (!name) errors.push(`signOff.${role}: name is required.`);
  if (!roleText) errors.push(`signOff.${role}: role is required.`);
  if (!ISO_DATE.test(date)) errors.push(`signOff.${role}: date must be YYYY-MM-DD.`);
  const decision = src.decision;
  if (decision !== undefined && !['approved', 'approved-with-exception', 'rejected'].includes(String(decision))) {
    errors.push(`signOff.${role}: invalid decision.`);
  }
  return {
    name,
    role: roleText,
    date,
    ...(decision !== undefined ? { decision: decision as SignOffDecision } : {}),
    ...(typeof src.note === 'string' ? { note: src.note } : {})
  };
}

function validateChecks(raw: unknown, errors: string[]): ReleaseChecks | null {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  if (!src) {
    errors.push('checks: object is required.');
    return null;
  }
  const checks: Partial<ReleaseChecks> = {};
  for (const key of GATE_KEYS) {
    const value = src[key];
    const allowed = key === 'rustTests' ? ['pass', 'fail', 'not-run'] : ['pass', 'fail'];
    if (!allowed.includes(String(value))) errors.push(`checks.${key}: expected ${allowed.join('|')}.`);
    else (checks as Record<string, unknown>)[key] = value;
  }
  for (const key of ['coveragePercent', 'drcCorpusPassRate'] as const) {
    const value = src[key];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) errors.push(`checks.${key}: must be 0-100.`);
    else checks[key] = value;
  }
  return checks as ReleaseChecks;
}

/** Validate a manifest object against the documented release-manifest contract. */
export function validateReleaseManifest(raw: unknown): ManifestValidation {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['manifest must be a JSON object'] };
  const src = raw as Record<string, unknown>;
  if (src.schema !== RELEASE_MANIFEST_SCHEMA) errors.push(`schema must be "${RELEASE_MANIFEST_SCHEMA}".`);
  const version = typeof src.version === 'string' ? src.version : '';
  if (!SEMVER.test(version)) errors.push('version must be x.y.z.');
  const gitTag = typeof src.gitTag === 'string' ? src.gitTag.trim() : '';
  if (!gitTag) errors.push('gitTag is required.');
  const gitCommit = typeof src.gitCommit === 'string' ? src.gitCommit.trim().toLowerCase() : '';
  if (!COMMIT.test(gitCommit)) errors.push('gitCommit must be 7-40 hex characters.');
  const builtAt = typeof src.builtAt === 'string' ? src.builtAt : '';
  if (!ISO_DATE_TIME.test(builtAt) || Number.isNaN(Date.parse(builtAt))) errors.push('builtAt must be ISO-8601 UTC.');
  if (src.nodeVersion !== undefined && typeof src.nodeVersion !== 'string') errors.push('nodeVersion must be a string.');

  const artifacts: ReleaseArtifactEntry[] = [];
  if (!Array.isArray(src.artifacts) || src.artifacts.length === 0) {
    errors.push('artifacts must be a non-empty array.');
  } else {
    const seen = new Set<string>();
    src.artifacts.forEach((entry, index) => {
      const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
      if (!item) {
        errors.push(`artifacts[${index}]: object is required.`);
        return;
      }
      const name = validateName(item.name, errors, `artifacts[${index}]`);
      if (name === null) return;
      if (seen.has(name)) errors.push(`artifacts[${index}]: duplicate name "${name}".`);
      seen.add(name);
      const sha256 = String(item.sha256 ?? '').toLowerCase();
      if (!SHA256.test(sha256)) errors.push(`artifacts[${index}]: sha256 must be 64 lowercase hex characters.`);
      const bytes = item.bytes;
      if (!Number.isInteger(bytes) || (bytes as number) < 0) errors.push(`artifacts[${index}]: bytes must be a non-negative integer.`);
      const kind = item.kind;
      if (kind !== undefined && !(RELEASE_ARTIFACT_KINDS as readonly string[]).includes(String(kind))) errors.push(`artifacts[${index}]: invalid kind "${String(kind)}".`);
      artifacts.push({ name, sha256, bytes: bytes as number, ...(kind !== undefined ? { kind: kind as ReleaseArtifactKind } : {}) });
    });
  }

  const checks = validateChecks(src.checks, errors);

  let sbom: ReleaseSbom | undefined;
  if (src.sbom !== undefined) {
    const item = src.sbom && typeof src.sbom === 'object' ? (src.sbom as Record<string, unknown>) : null;
    if (!item) errors.push('sbom must be an object.');
    else {
      const format = String(item.format ?? '');
      if (format !== 'CycloneDX' && format !== 'SPDX') errors.push('sbom.format must be CycloneDX or SPDX.');
      const sha256 = String(item.sha256 ?? '').toLowerCase();
      if (!SHA256.test(sha256)) errors.push('sbom.sha256 must be 64 lowercase hex characters.');
      if (typeof item.signed !== 'boolean') errors.push('sbom.signed must be a boolean.');
      if (!errors.length) sbom = { format: format as 'CycloneDX' | 'SPDX', sha256, signed: item.signed === true };
    }
  }

  const signOffSrc = src.signOff && typeof src.signOff === 'object' ? (src.signOff as Record<string, unknown>) : {};
  const signOff = {} as ReleaseManifest['signOff'];
  for (const role of SIGN_OFF_ROLES) {
    const signature = validateSignature(signOffSrc[role], role, errors);
    if (signature) signOff[role] = signature;
  }

  const knownIssues = Array.isArray(src.knownIssues) ? src.knownIssues.filter((entry): entry is string => typeof entry === 'string') : undefined;
  const drcWaivers = Array.isArray(src.drcWaivers)
    ? src.drcWaivers.flatMap((entry, index) => {
        const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
        if (!item || !['rule', 'location', 'justification', 'approvedBy'].every((key) => typeof item[key] === 'string' && String(item[key]).trim())) {
          errors.push(`drcWaivers[${index}]: rule, location, justification, approvedBy are required.`);
          return [];
        }
        return [{ rule: String(item.rule), location: String(item.location), justification: String(item.justification), approvedBy: String(item.approvedBy) }];
      })
    : undefined;

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    errors: [],
    manifest: {
      schema: RELEASE_MANIFEST_SCHEMA,
      version,
      gitTag,
      gitCommit,
      builtAt,
      ...(typeof src.nodeVersion === 'string' ? { nodeVersion: src.nodeVersion } : {}),
      artifacts,
      checks: checks as ReleaseChecks,
      ...(sbom ? { sbom } : {}),
      signOff,
      ...(knownIssues?.length ? { knownIssues } : {}),
      ...(drcWaivers?.length ? { drcWaivers } : {})
    }
  };
}

/** Build a validated manifest, hashing every artifact and enforcing the required kinds. */
export function buildReleaseManifest(input: BuildReleaseManifestInput): ReleaseManifest {
  if (!Array.isArray(input.artifacts) || input.artifacts.length === 0) throw new Error('Release manifest needs at least one artifact.');
  const seen = new Set<string>();
  const artifacts: ReleaseArtifactEntry[] = input.artifacts.map((artifact) => {
    const name = artifact.name;
    if (!SAFE_ARTIFACT_NAME.test(name)) throw new Error(`Unsafe artifact name "${name}".`);
    if (seen.has(name)) throw new Error(`Duplicate artifact "${name}".`);
    seen.add(name);
    const kind = artifact.kind ?? classifyArtifact(name);
    return {
      name,
      sha256: sha256Hex(artifact.content),
      bytes: bytesOf(artifact.content),
      ...(kind ? { kind } : {})
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const presentKinds = new Set(artifacts.map((artifact) => artifact.kind).filter(Boolean));
  const missing = REQUIRED_RELEASE_ARTIFACT_KINDS.filter((kind) => !presentKinds.has(kind));
  if (missing.length) throw new Error(`Release archive is missing required artifact kind(s): ${missing.join(', ')}.`);
  const result = validateReleaseManifest({
    schema: RELEASE_MANIFEST_SCHEMA,
    version: input.version,
    gitTag: input.gitTag,
    gitCommit: input.gitCommit,
    builtAt: input.builtAt,
    ...(input.nodeVersion ? { nodeVersion: input.nodeVersion } : {}),
    artifacts,
    checks: input.checks,
    ...(input.sbom ? { sbom: input.sbom } : {}),
    signOff: input.signOff,
    ...(input.knownIssues ? { knownIssues: input.knownIssues } : {}),
    ...(input.drcWaivers ? { drcWaivers: input.drcWaivers } : {})
  });
  if (!result.ok || !result.manifest) throw new Error(`Invalid release manifest: ${result.errors.join(' ')}`);
  return result.manifest;
}

/** Deterministic manifest JSON with a trailing newline. */
export function releaseManifestJson(manifest: ReleaseManifest): string {
  return canonicalJson(manifest, { indent: 2 }) + '\n';
}

/** Parse a manifest written by an earlier release. */
export function parseReleaseManifest(text: string): ManifestValidation {
  let raw: unknown;
  try {
    raw = JSON.parse(String(text));
  } catch (error) {
    return { ok: false, errors: [`invalid JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  return validateReleaseManifest(raw);
}

/**
 * Recompute every artifact hash from the restored archive and compare it with
 * the manifest. Unlisted files are reported (a restore may keep manifest.json
 * beside the artifacts) but do not fail the check.
 */
export function verifyReleaseArchive(
  manifest: ReleaseManifest,
  files: ReadonlyArray<{ name: string; content: string | Uint8Array }>
): ArchiveVerification {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checked: string[] = [];
  const byName = new Map(files.map((file) => [file.name, file]));
  for (const artifact of manifest.artifacts) {
    const file = byName.get(artifact.name);
    if (!file) {
      errors.push(`missing artifact "${artifact.name}".`);
      continue;
    }
    const sha256 = sha256Hex(file.content);
    const bytes = bytesOf(file.content);
    if (sha256 !== artifact.sha256) errors.push(`hash mismatch for "${artifact.name}".`);
    else if (bytes !== artifact.bytes) errors.push(`size mismatch for "${artifact.name}" (${bytes} != ${artifact.bytes}).`);
    else checked.push(artifact.name);
    byName.delete(artifact.name);
  }
  for (const extra of byName.keys()) {
    if (extra !== 'manifest.json') warnings.push(`unlisted file "${extra}".`);
  }
  if (manifest.checks.rustTests === 'fail') errors.push('manifest records a failing Rust test gate.');
  for (const role of SIGN_OFF_ROLES) {
    if (manifest.signOff[role].decision === 'rejected') errors.push(`${role} sign-off is rejected.`);
  }
  return { ok: errors.length === 0, errors, warnings, checked };
}

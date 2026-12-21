/* Export traceability manifest generator and verifier (hardening 0997).
 *
 * Ties a release package together:
 *   schematic revision -> PCB revision -> firmware hash -> BOM hash
 * plus the fab artifacts when present. Every hash is SHA-256 over canonical
 * JSON (or raw artifact bytes), so the same design always produces the same
 * manifest and any tampering is detectable.
 *
 * Pure and dependency-free apart from the shared canonical JSON serializer and
 * SHA-256 implementation; the export pipeline can call buildTraceabilityManifest()
 * without pulling in browser APIs.
 */
import { canonicalJson } from './canonical-json.ts';
import { sha256Hex } from './git-hash.ts';

export const TRACEABILITY_SCHEMA = 'schemarick.traceability/v1';
export const TRACEABILITY_FILENAME = 'traceability.json';

export interface BomRow {
  refdes: string;
  /** Part slug, not supplier or price. */
  slug: string;
  quantity: number;
  footprint: string;
}

export interface TraceabilityManifest {
  schema: typeof TRACEABILITY_SCHEMA;
  /** Release version, e.g. 3.5.2. */
  version: string;
  gitCommit: string;
  schematicRevision: string;
  pcbRevision: string;
  /** SHA-256 of the built firmware, or "none" when the design has no firmware. */
  firmwareHash: string;
  bomHash: string;
  gerberZipSha256?: string;
  drillSha256?: string;
  cplSha256?: string;
  createdAt: string;
  verifiedBy: string;
  notes?: string;
}

export interface TraceabilityInput {
  version: string;
  gitCommit: string;
  /** Parsed schematic JSON (an object/array), or raw JSON text. */
  schematic: unknown;
  /** Parsed PCB JSON including stack-up, or raw JSON text. */
  pcb: unknown;
  /** Built firmware bytes, or null/undefined when there is none. */
  firmware?: string | Uint8Array | null;
  bom: readonly BomRow[];
  gerberZip?: string | Uint8Array;
  drill?: string | Uint8Array;
  cpl?: string | Uint8Array;
  createdAt: string;
  verifiedBy: string;
  notes?: string;
}

export interface TraceabilityArtifacts {
  schematic?: unknown;
  pcb?: unknown;
  firmware?: string | Uint8Array | null;
  bom?: readonly BomRow[];
  gerberZip?: string | Uint8Array;
  drill?: string | Uint8Array;
  cpl?: string | Uint8Array;
}

export interface TraceabilityVerification {
  ok: boolean;
  errors: string[];
  checked: string[];
}

export type TraceabilityParseResult =
  | { ok: true; manifest: TraceabilityManifest }
  | { ok: false; error: string };

const SHA256_HEX = /^[0-9a-f]{64}$/;
const GIT_COMMIT = /^[0-9a-f]{7,64}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

function requireText(value: unknown, label: string, max = 128): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new Error(`${label} is required.`);
  if (text.length > max) throw new Error(`${label} must be at most ${max} characters.`);
  return text;
}

function requireSha256(value: unknown, label: string): string {
  const text = String(value ?? '').trim().toLowerCase();
  if (!SHA256_HEX.test(text)) throw new Error(`${label} must be a 64-character SHA-256 hex digest.`);
  return text;
}

function requireCommit(value: unknown): string {
  const text = String(value ?? '').trim().toLowerCase();
  if (!GIT_COMMIT.test(text)) throw new Error(`gitCommit must be 7-64 hex characters, got "${String(value ?? '')}".`);
  return text;
}

function requireTimestamp(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!ISO_UTC.test(text) || Number.isNaN(Date.parse(text))) throw new Error(`createdAt must be ISO-8601 UTC, got "${text}".`);
  return text;
}

/** SHA-256 of raw artifact bytes/text. */
export function hashArtifact(content: string | Uint8Array): string {
  return sha256Hex(content);
}

/** SHA-256 of canonical JSON (sorted keys, stable numbers). */
export function hashCanonical(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

/**
 * Hash a design document: objects/arrays are canonicalized; a string is parsed
 * as JSON first when possible, otherwise hashed as raw text.
 */
export function hashDesignValue(value: unknown): string {
  if (typeof value === 'string') {
    try {
      return hashCanonical(JSON.parse(value));
    } catch {
      return hashArtifact(value);
    }
  }
  return hashCanonical(value);
}

/** Normalize + sort BOM rows by refdes then slug. Price and supplier are never included. */
export function normalizeBomRows(rows: readonly BomRow[]): BomRow[] {
  if (!Array.isArray(rows)) throw new Error('BOM rows must be an array.');
  return rows
    .map((row) => {
      const quantity = row?.quantity;
      if (!Number.isInteger(quantity) || quantity < 1) throw new Error(`BOM row ${String(row?.refdes ?? '?')} needs a positive integer quantity.`);
      return {
        refdes: requireText(row.refdes, 'BOM refdes', 64),
        slug: requireText(row.slug, 'BOM part slug', 96),
        quantity,
        footprint: requireText(row.footprint, 'BOM footprint', 96)
      };
    })
    .sort((a, b) => a.refdes.localeCompare(b.refdes) || a.slug.localeCompare(b.slug));
}

export function hashBomRows(rows: readonly BomRow[]): string {
  return hashCanonical(normalizeBomRows(rows));
}

/** Build a validated manifest from the design inputs and exported artifacts. */
export function buildTraceabilityManifest(input: TraceabilityInput): TraceabilityManifest {
  const firmwareHash = input.firmware === undefined || input.firmware === null ? 'none' : hashArtifact(input.firmware);
  if (firmwareHash !== 'none') requireSha256(firmwareHash, 'firmwareHash');
  const manifest: TraceabilityManifest = {
    schema: TRACEABILITY_SCHEMA,
    version: requireText(input.version, 'version', 64),
    gitCommit: requireCommit(input.gitCommit),
    schematicRevision: hashDesignValue(input.schematic),
    pcbRevision: hashDesignValue(input.pcb),
    firmwareHash,
    bomHash: hashBomRows(input.bom),
    createdAt: requireTimestamp(input.createdAt),
    verifiedBy: requireText(input.verifiedBy, 'verifiedBy', 120)
  };
  if (input.gerberZip !== undefined) manifest.gerberZipSha256 = hashArtifact(input.gerberZip);
  if (input.drill !== undefined) manifest.drillSha256 = hashArtifact(input.drill);
  if (input.cpl !== undefined) manifest.cplSha256 = hashArtifact(input.cpl);
  if (input.notes !== undefined) manifest.notes = String(input.notes).slice(0, 2000);
  return manifest;
}

/** Deterministic manifest JSON with a trailing newline. */
export function traceabilityManifestJson(manifest: TraceabilityManifest): string {
  return canonicalJson(manifest, { indent: 2 }) + '\n';
}

/** Parse and validate a manifest written by an earlier release. */
export function parseTraceabilityManifest(text: string): TraceabilityParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(String(text));
  } catch (error) {
    return { ok: false, error: `invalid JSON: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'manifest must be a JSON object' };
  const src = raw as Record<string, unknown>;
  if (src.schema !== TRACEABILITY_SCHEMA) return { ok: false, error: `unknown traceability schema "${String(src.schema).slice(0, 60)}"` };
  try {
    const firmwareHash = src.firmwareHash === 'none' ? 'none' : requireSha256(src.firmwareHash, 'firmwareHash');
    const manifest: TraceabilityManifest = {
      schema: TRACEABILITY_SCHEMA,
      version: requireText(src.version, 'version', 64),
      gitCommit: requireCommit(src.gitCommit),
      schematicRevision: requireSha256(src.schematicRevision, 'schematicRevision'),
      pcbRevision: requireSha256(src.pcbRevision, 'pcbRevision'),
      firmwareHash,
      bomHash: requireSha256(src.bomHash, 'bomHash'),
      createdAt: requireTimestamp(src.createdAt),
      verifiedBy: requireText(src.verifiedBy, 'verifiedBy', 120)
    };
    if (src.gerberZipSha256 !== undefined) manifest.gerberZipSha256 = requireSha256(src.gerberZipSha256, 'gerberZipSha256');
    if (src.drillSha256 !== undefined) manifest.drillSha256 = requireSha256(src.drillSha256, 'drillSha256');
    if (src.cplSha256 !== undefined) manifest.cplSha256 = requireSha256(src.cplSha256, 'cplSha256');
    if (src.notes !== undefined) manifest.notes = String(src.notes).slice(0, 2000);
    return { ok: true, manifest };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function short(hash: string): string {
  return hash === 'none' ? 'none' : hash.slice(0, 12);
}

/** Human-readable chain in the documented order. */
export function traceabilityChain(manifest: TraceabilityManifest): string[] {
  return [
    `schematic ${short(manifest.schematicRevision)}`,
    `-> pcb ${short(manifest.pcbRevision)}`,
    `-> firmware ${short(manifest.firmwareHash)}`,
    `-> bom ${short(manifest.bomHash)}`
  ];
}

export function summarizeTraceability(manifest: TraceabilityManifest): string {
  return `${manifest.schema} v${manifest.version} @ ${manifest.gitCommit}: ${traceabilityChain(manifest).join(' ')}`;
}

function sameHash(errors: string[], checked: string[], label: string, expected: string, actual: string): void {
  checked.push(label);
  if (expected !== actual) errors.push(`${label} mismatch: manifest ${short(expected)} != artifact ${short(actual)}`);
}

function optionalArtifact(
  errors: string[],
  checked: string[],
  label: string,
  expected: string | undefined,
  artifact: string | Uint8Array | undefined
): void {
  if (expected === undefined) {
    if (artifact !== undefined) errors.push(`${label} artifact provided but the manifest has no ${label} hash.`);
    return;
  }
  if (artifact === undefined) {
    errors.push(`missing ${label} artifact.`);
    return;
  }
  sameHash(errors, checked, label, expected, hashArtifact(artifact));
}

/** Recompute the chain from the actual artifacts and compare with the manifest. */
export function verifyTraceabilityManifest(
  manifest: TraceabilityManifest,
  artifacts: TraceabilityArtifacts
): TraceabilityVerification {
  const errors: string[] = [];
  const checked: string[] = [];

  if (artifacts.schematic === undefined) errors.push('missing schematic artifact.');
  else sameHash(errors, checked, 'schematic', manifest.schematicRevision, hashDesignValue(artifacts.schematic));

  if (artifacts.pcb === undefined) errors.push('missing pcb artifact.');
  else sameHash(errors, checked, 'pcb', manifest.pcbRevision, hashDesignValue(artifacts.pcb));

  if (manifest.firmwareHash === 'none') {
    if (artifacts.firmware !== undefined && artifacts.firmware !== null) errors.push('firmware artifact provided but the manifest says none.');
  } else if (artifacts.firmware === undefined || artifacts.firmware === null) {
    errors.push('missing firmware artifact.');
  } else {
    sameHash(errors, checked, 'firmware', manifest.firmwareHash, hashArtifact(artifacts.firmware));
  }

  if (artifacts.bom === undefined) errors.push('missing bom artifact.');
  else sameHash(errors, checked, 'bom', manifest.bomHash, hashBomRows(artifacts.bom));

  optionalArtifact(errors, checked, 'gerberZip', manifest.gerberZipSha256, artifacts.gerberZip);
  optionalArtifact(errors, checked, 'drill', manifest.drillSha256, artifacts.drill);
  optionalArtifact(errors, checked, 'cpl', manifest.cplSha256, artifacts.cpl);

  return { ok: errors.length === 0, errors, checked };
}

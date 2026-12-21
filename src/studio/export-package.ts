/* Manufacturing package metadata and self-verification (0417–0418, 0433–0434,
 * 0447–0448). All hashing is the pure-TS SHA-256 already used by the VCS layer.
 */

import { sha256Hex } from './git-hash.ts';
import { stableStringify } from './helpers.ts';
import { buildZip, sanitizeZipEntryName, type ZipEntry } from './zip.ts';
import { reconcileDrillCounts } from './export-excellon.ts';
import {
  buildTraceabilityManifest,
  traceabilityManifestJson,
  type TraceabilityInput,
  type TraceabilityManifest
} from './observability-traceability.ts';

/** File name of the traceability manifest inside a release package (0997). */
export const TRACEABILITY_ENTRY_NAME = 'traceability.json';

export type ArtifactContent = string | Uint8Array;

export interface ExportArtifact {
  name: string;
  content: ArtifactContent;
}

function utf8(content: ArtifactContent): Uint8Array {
  return typeof content === 'string' ? new TextEncoder().encode(content) : content;
}

export function artifactSize(content: ArtifactContent): number {
  return utf8(content).byteLength;
}

export function artifactSha256(content: ArtifactContent): string {
  return sha256Hex(utf8(content));
}

/* ------------------------------------------------------------------ */
/* 0417: manifest.json                                                */
/* ------------------------------------------------------------------ */

export interface StackupSummary {
  copperLayers: number;
  thicknessMm: number;
  copperOz: number;
  material?: string;
  surfaceFinish?: string;
}

export type DrcStatus = 'pass' | 'warn' | 'fail' | 'not-run';

export interface DrcStatusSnapshot {
  status: DrcStatus;
  errors: number;
  warnings: number;
  /** Revision the DRC was run against. */
  revision?: string;
  /** Current board revision, used to detect outdated results. */
  boardRevision?: string;
  checkedAt?: string;
  stale?: boolean;
}

export interface ManifestInput {
  revision: string;
  stackup: StackupSummary;
  drc: DrcStatusSnapshot;
  files: readonly ExportArtifact[];
  toolVersion?: string | undefined;
  variant?: string;
}

export interface ManifestFileEntry {
  name: string;
  sha256: string;
  size: number;
}

export interface ExportManifest {
  schema: 'schemarick.manufacturing-manifest.v1';
  tool: string;
  toolVersion: string;
  revision: string;
  variant?: string;
  stackup: StackupSummary;
  drc: DrcStatusSnapshot;
  files: ManifestFileEntry[];
}

/** Build the machine-readable manifest embedded in every manufacturing ZIP. */
export function buildExportManifest(input: ManifestInput): ExportManifest {
  if (!input.revision.trim()) throw new Error('Manifest requires a revision.');
  if (!Number.isFinite(input.stackup.thicknessMm) || input.stackup.thicknessMm <= 0) throw new Error('Manifest stackup thickness must be positive.');
  if (!Number.isInteger(input.stackup.copperLayers) || input.stackup.copperLayers < 1) throw new Error('Manifest stackup needs at least one copper layer.');
  const seen = new Set<string>();
  const files = input.files.map((f) => {
    const name = sanitizeZipEntryName(f.name);
    if (seen.has(name)) throw new Error(`Duplicate manifest artifact "${name}".`);
    seen.add(name);
    return { name, sha256: artifactSha256(f.content), size: artifactSize(f.content) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return {
    schema: 'schemarick.manufacturing-manifest.v1',
    tool: 'Schemarick Studio',
    toolVersion: input.toolVersion ?? '0.0.0',
    revision: input.revision,
    ...(input.variant ? { variant: input.variant } : {}),
    stackup: input.stackup,
    drc: input.drc,
    files
  };
}

export function manifestToJson(manifest: ExportManifest): string {
  return stableStringify(manifest) + '\n';
}

/* ------------------------------------------------------------------ */
/* 0418: fabrication notes                                            */
/* ------------------------------------------------------------------ */

export interface FabNotesOptions {
  boardName: string;
  revision: string;
  layers: number;
  thicknessMm: number;
  copperOz: number;
  surfaceFinish: string;
  maskColor: string;
  silkColor: string;
  /** Controlled-impedance note, e.g. `USB 90Ω differential ±10%`. */
  impedance?: string;
  ipcClass: 1 | 2 | 3;
  minTraceMm?: number;
  minDrillMm?: number;
  material?: string | undefined;
  variant?: string;
}

/** Human-readable fabrication README shipped with the Gerber/Excellon set. */
export function buildFabricationNotes(opts: FabNotesOptions): string {
  if (!Number.isFinite(opts.thicknessMm) || opts.thicknessMm <= 0) throw new Error('Fabrication thickness must be positive.');
  if (!Number.isFinite(opts.copperOz) || opts.copperOz <= 0) throw new Error('Copper weight must be positive.');
  if (![1, 2, 3].includes(opts.ipcClass)) throw new Error('IPC class must be 1, 2 or 3.');
  return [
    `# Fabrication Notes — ${opts.boardName}`,
    '',
    `- Revision: ${opts.revision}`,
    ...(opts.variant ? [`- Variant: ${opts.variant}`] : []),
    `- Layer count: ${opts.layers}`,
    `- Board thickness: ${opts.thicknessMm.toFixed(2)} mm`,
    `- Copper weight: ${opts.copperOz} oz (outer layers)`,
    `- Material: ${opts.material ?? 'FR-4, Tg 150 °C'}`,
    `- Surface finish: ${opts.surfaceFinish}`,
    `- Solder mask: ${opts.maskColor}`,
    `- Silkscreen: ${opts.silkColor}`,
    `- Controlled impedance: ${opts.impedance ?? 'none specified'}`,
    `- IPC class: ${opts.ipcClass}`,
    ...(opts.minTraceMm !== undefined ? [`- Minimum trace/space: ${opts.minTraceMm} mm`] : []),
    ...(opts.minDrillMm !== undefined ? [`- Minimum drill: ${opts.minDrillMm} mm`] : []),
    '',
    'All files use millimetres, Gerber RS-274X/X2 and Excellon METRIC,TZ.',
    'Drill files are split into plated (PTH) and non-plated (NPTH).',
    ''
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* 0433: release metadata                                            */
/* ------------------------------------------------------------------ */

export interface ReleaseMetadataInput {
  gitCommit: string;
  schemaVersion: string;
  exportTimestamp: string;
  toolVersion: string;
  revision: string;
  variant?: string;
}

export interface ReleaseMetadata {
  gitCommit: string;
  schemaVersion: string;
  exportTimestamp: string;
  toolVersion: string;
  revision: string;
  variant?: string;
}

function assertGitCommit(commit: string): string {
  const c = commit.trim().toLowerCase();
  if (!/^[0-9a-f]{7,64}$/.test(c)) throw new Error(`Invalid git commit hash "${commit}".`);
  return c;
}

function assertTimestamp(ts: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(ts) || Number.isNaN(Date.parse(ts))) {
    throw new Error(`Export timestamp must be ISO-8601 UTC, got "${ts}".`);
  }
  return ts;
}

export function buildReleaseMetadata(input: ReleaseMetadataInput): ReleaseMetadata {
  return {
    gitCommit: assertGitCommit(input.gitCommit),
    schemaVersion: input.schemaVersion,
    exportTimestamp: assertTimestamp(input.exportTimestamp),
    toolVersion: input.toolVersion,
    revision: input.revision,
    ...(input.variant ? { variant: input.variant } : {})
  };
}

/** Deterministic core payload: everything except the volatile export timestamp. */
export function deterministicReleasePayload(meta: ReleaseMetadata): string {
  const { exportTimestamp: _ignored, ...rest } = meta;
  return stableStringify(rest);
}

/** Full metadata JSON (timestamp included) for the release log. */
export function releaseMetadataJson(meta: ReleaseMetadata): string {
  return stableStringify(meta) + '\n';
}

/* ------------------------------------------------------------------ */
/* 0434: post-export self-verification                                 */
/* ------------------------------------------------------------------ */

const ALLOWED_EXTENSIONS: ReadonlySet<string> = new Set([
  'gbr', 'gtl', 'gbl', 'gts', 'gbs', 'gtp', 'gbp', 'gto', 'gbo', 'gko', 'gml', 'drl', 'xln',
  'net', 'csv', 'json', 'xlsx', 'pdf', 'svg', 'png', 'txt', 'md', 'zip', 'sums', 'sha256', 'log', 'ipc', 'd356'
]);

export interface VerifyExportInput {
  files: readonly ExportArtifact[];
  allowedExtensions?: readonly string[] | undefined;
  drill?: {
    drillPth: number;
    drillNpth: number;
    padHoles: number;
    viaHoles: number;
    mountingHoles: number;
  } | undefined;
  netlist?: { exportedNetCount: number; expectedNetCount: number } | undefined;
}

export interface VerificationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  files: Array<{ name: string; size: number; sha256: string; extension: string }>;
}

function extensionOf(name: string): string {
  const base = name.split('/').pop() ?? name;
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** Verify a finished export set: non-empty, valid extensions, drill/netlist reconciliation. */
export function verifyExportPackage(input: VerifyExportInput): VerificationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const allowed = new Set((input.allowedExtensions ?? [...ALLOWED_EXTENSIONS]).map((e) => e.toLowerCase().replace(/^\./, '')));
  const seen = new Set<string>();
  const files: VerificationReport['files'] = [];
  for (const file of input.files) {
    const name = sanitizeZipEntryName(file.name);
    if (seen.has(name)) errors.push(`Duplicate artifact "${name}".`);
    seen.add(name);
    const content = utf8(file.content);
    const ext = extensionOf(name);
    if (content.byteLength === 0) errors.push(`Artifact "${name}" is empty.`);
    if (!ext) errors.push(`Artifact "${name}" has no extension.`);
    else if (!allowed.has(ext)) errors.push(`Artifact "${name}" has unsupported extension ".${ext}".`);
    files.push({ name, size: content.byteLength, sha256: artifactSha256(content), extension: ext });
  }
  if (input.files.length === 0) errors.push('Export package contains no files.');
  if (input.drill) {
    const rec = reconcileDrillCounts({
      drillPth: input.drill.drillPth,
      drillNpth: input.drill.drillNpth,
      padHoles: input.drill.padHoles,
      viaHoles: input.drill.viaHoles,
      mountingHoles: input.drill.mountingHoles
    });
    errors.push(...rec.errors);
  } else {
    warnings.push('No drill counts supplied; drill reconciliation skipped.');
  }
  if (input.netlist) {
    if (input.netlist.exportedNetCount !== input.netlist.expectedNetCount) {
      errors.push(`Netlist count ${input.netlist.exportedNetCount} != expected ${input.netlist.expectedNetCount}.`);
    }
  } else {
    warnings.push('No netlist counts supplied; netlist reconciliation skipped.');
  }
  return { ok: errors.length === 0, errors, warnings, files };
}

/* ------------------------------------------------------------------ */
/* 0447: DRC staleness / blocker warnings                              */
/* ------------------------------------------------------------------ */

export interface ExportWarning {
  code: string;
  severity: 'warning' | 'error';
  message: string;
}

/** Warn before exporting with unrun/outdated DRC or unresolved blockers. */
export function collectExportWarnings(drc: DrcStatusSnapshot): ExportWarning[] {
  const out: ExportWarning[] = [];
  if (drc.status === 'not-run') {
    out.push({ code: 'drc.not-run', severity: 'warning', message: 'DRC has not been run for this design; the manufacturing package may contain violations.' });
  }
  if (drc.status === 'fail' || drc.errors > 0) {
    out.push({ code: 'drc.blockers', severity: 'error', message: `DRC reports ${drc.errors} unresolved error(s); fix them before fabrication.` });
  }
  if (drc.status === 'warn' || drc.warnings > 0) {
    out.push({ code: 'drc.warnings', severity: 'warning', message: `DRC reports ${drc.warnings} warning(s).` });
  }
  const stale = drc.stale === true || (drc.revision !== undefined && drc.boardRevision !== undefined && drc.revision !== drc.boardRevision);
  if (stale) {
    out.push({
      code: 'drc.stale',
      severity: 'warning',
      message: `DRC results are outdated (checked revision ${drc.revision ?? '?'} vs board ${drc.boardRevision ?? '?'}); re-run DRC.`
    });
  }
  if (drc.status === 'pass' && out.length === 0) return out;
  return out;
}

/* ------------------------------------------------------------------ */
/* 0448: SHA256SUMS.txt                                               */
/* ------------------------------------------------------------------ */

export interface ChecksumEntry {
  sha256: string;
  name: string;
}

/** Deterministic `sha256sum`-compatible checksum file. */
export function buildSha256Sums(files: readonly ExportArtifact[]): string {
  const entries: ChecksumEntry[] = files.map((f) => ({ sha256: artifactSha256(f.content), name: sanitizeZipEntryName(f.name) }));
  entries.sort((a, b) => a.name.localeCompare(b.name));
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.name)) throw new Error(`Duplicate checksum entry "${e.name}".`);
    seen.add(e.name);
  }
  return entries.map((e) => `${e.sha256}  ${e.name}`).join('\n') + '\n';
}

export function parseSha256Sums(text: string): ChecksumEntry[] {
  const out: ChecksumEntry[] = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (!m) throw new Error(`Malformed SHA256SUMS line: "${line}".`);
    const sha256 = m[1];
    const name = m[2];
    if (sha256 === undefined || name === undefined) throw new Error(`Malformed SHA256SUMS line: "${line}".`);
    out.push({ sha256: sha256.toLowerCase(), name: name.trim() });
  }
  return out;
}

export function verifySha256Sums(text: string, files: readonly ExportArtifact[]): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const byName = new Map(files.map((f) => [sanitizeZipEntryName(f.name), f]));
  const entries = parseSha256Sums(text);
  if (entries.length !== files.length) errors.push(`SHA256SUMS lists ${entries.length} files but ${files.length} were supplied.`);
  for (const entry of entries) {
    const file = byName.get(entry.name);
    if (!file) { errors.push(`Checksum entry "${entry.name}" has no matching file.`); continue; }
    const actual = artifactSha256(file.content);
    if (actual !== entry.sha256) errors.push(`Checksum mismatch for "${entry.name}".`);
  }
  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* Full manufacturing package                                         */
/* ------------------------------------------------------------------ */

export interface ManufacturingPackageInput {
  files: readonly ExportArtifact[];
  manifest: ManifestInput;
  toolVersion?: string;
  /** Include manifest.json inside the ZIP (default true). */
  manifestInZip?: boolean;
  /** When supplied, the package runs post-export self-verification (0434). */
  verification?: {
    drill?: VerifyExportInput['drill'];
    netlist?: VerifyExportInput['netlist'];
    allowedExtensions?: readonly string[];
  };
  /**
   * 0997: when supplied, a validated traceability.json (schematic -> PCB ->
   * firmware -> BOM, plus optional fab artifacts) is added to the ZIP and the
   * manifest file list. Pass the individual artifacts, never this package's own
   * ZIP, to avoid a self-referential hash.
   */
  traceability?: TraceabilityInput;
}

export interface ManufacturingPackageResult {
  zip: Uint8Array;
  zipName: string;
  manifestJson: string;
  sums: string;
  filenames: string[];
  verification?: VerificationReport;
  /** Present when the input carried traceability data (0997). */
  traceabilityJson?: string;
  traceabilityManifest?: TraceabilityManifest;
}

/** Assemble the deterministic manufacturing ZIP plus manifest and SHA256SUMS. */
export function buildManufacturingPackage(input: ManufacturingPackageInput, baseName = 'manufacturing'): ManufacturingPackageResult {
  const traceabilityManifest = input.traceability ? buildTraceabilityManifest(input.traceability) : undefined;
  const traceabilityJson = traceabilityManifest ? traceabilityManifestJson(traceabilityManifest) : undefined;
  const manifestFiles = traceabilityJson
    ? [...input.files, { name: TRACEABILITY_ENTRY_NAME, content: traceabilityJson }]
    : input.files;
  const manifest = buildExportManifest({
    ...input.manifest,
    files: manifestFiles,
    toolVersion: input.toolVersion ?? input.manifest.toolVersion
  });
  const manifestJson = manifestToJson(manifest);
  const entries: ZipEntry[] = input.files.map((f) => ({ name: sanitizeZipEntryName(f.name), content: f.content }));
  if (input.manifestInZip !== false) entries.push({ name: 'manifest.json', content: manifestJson });
  if (traceabilityJson) entries.push({ name: TRACEABILITY_ENTRY_NAME, content: traceabilityJson });
  if (!entries.some((e) => e.name.toLowerCase().endsWith('.md'))) {
    entries.push({
      name: 'FABRICATION-NOTES.md',
      content: buildFabricationNotes({
        boardName: baseName,
        revision: input.manifest.revision,
        layers: input.manifest.stackup.copperLayers,
        thicknessMm: input.manifest.stackup.thicknessMm,
        copperOz: input.manifest.stackup.copperOz,
        surfaceFinish: input.manifest.stackup.surfaceFinish ?? 'HASL',
        maskColor: 'green',
        silkColor: 'white',
        ipcClass: 2,
        material: input.manifest.stackup.material
      })
    });
  }
  const zip = buildZip(entries, { deterministic: true });
  const sums = buildSha256Sums(input.files);
  const safeBase = sanitizeZipEntryName(baseName).replace(/\.[^./]+$/, '');
  const verification = input.verification
    ? verifyExportPackage({ files: input.files, ...input.verification })
    : undefined;
  return {
    zip,
    zipName: `${safeBase}.zip`,
    manifestJson,
    sums,
    filenames: entries.map((e) => e.name),
    ...(verification ? { verification } : {}),
    ...(traceabilityJson && traceabilityManifest ? { traceabilityJson, traceabilityManifest } : {})
  };
}

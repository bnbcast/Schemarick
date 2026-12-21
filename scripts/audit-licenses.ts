#!/usr/bin/env node
/* Dependency license audit for npm and Rust crates (hardening 0597).
 *
 * npm: reads package-lock.json and resolves each package's license from the
 * lockfile or node_modules/<name>/package.json.
 * Rust: reads Cargo.lock plus Cargo.toml `license` fields; registry crates are
 * reported as unknown unless cargo metadata is supplied (CI has cargo).
 *
 * Usage: node --experimental-strip-types scripts/audit-licenses.ts
 *          [--root .] [--rust-metadata <cargo-metadata.json>] [--strict] [--json]
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type LicenseVerdict = 'allowed' | 'review' | 'denied' | 'unknown';

export interface LicenseEntry {
  name: string;
  version: string;
  license: string;
  ecosystem: 'npm' | 'cargo';
}

export interface LicenseAuditResult {
  ok: boolean;
  allowed: LicenseEntry[];
  review: LicenseEntry[];
  denied: LicenseEntry[];
  unknown: LicenseEntry[];
}

/** Licenses compatible with distributing the MIT-licensed app. */
export const ALLOWED_LICENSE_IDS = [
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD',
  'Unlicense', 'CC0-1.0', 'MIT-0', 'BlueOak-1.0.0', 'Zlib', 'WTFPL'
] as const;

/** Weak-copyleft / notice-only licenses that need a human legal review, not an automatic fail. */
export const REVIEW_LICENSE_IDS = ['MPL-2.0', 'LGPL-2.1-only', 'LGPL-3.0-only', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'EPL-2.0'] as const;

const ALLOWED = new Set<string>(ALLOWED_LICENSE_IDS.map((l) => l.toLowerCase()));
const REVIEW = new Set<string>(REVIEW_LICENSE_IDS.map((l) => l.toLowerCase()));
const DENIED_PREFIXES = ['gpl-', 'agpl-', 'sspl', 'busl', 'cpal', 'eupl', 'osl'];

/** Classify one SPDX license expression (`MIT OR Apache-2.0`, `(MIT AND BSD-3-Clause)`, …). */
export function classifyLicenseExpression(expression: string): { verdict: LicenseVerdict; ids: string[] } {
  const text = String(expression ?? '').trim();
  if (!text || /^unlicensed$|^unknown$|^see license/i.test(text)) return { verdict: 'unknown', ids: [] };
  const ids = (text.match(/[A-Za-z0-9.+-]+/g) ?? []).filter((t) => !['OR', 'AND', 'WITH', 'LICENSE', 'IN', 'SEE'].includes(t.toUpperCase()));
  let verdict: LicenseVerdict = 'allowed';
  let sawAllowed = false;
  let sawReview = false;
  let sawUnknown = false;
  for (const raw of ids) {
    const id = raw.toLowerCase();
    if (DENIED_PREFIXES.some((p) => id.startsWith(p) && !id.startsWith('lgpl-'))) return { verdict: 'denied', ids };
    if (ALLOWED.has(id)) sawAllowed = true;
    else if (REVIEW.has(id)) sawReview = true;
    else sawUnknown = true;
  }
  // OR expressions only need one compatible branch; AND expressions need every branch.
  const isOr = /\bOR\b/i.test(text);
  if (isOr) {
    if (sawAllowed) verdict = 'allowed';
    else if (sawReview) verdict = 'review';
    else if (sawUnknown) verdict = 'unknown';
  } else {
    if (sawUnknown) verdict = 'unknown';
    else if (sawReview) verdict = 'review';
    else verdict = sawAllowed ? 'allowed' : 'unknown';
  }
  return { verdict, ids };
}

/** Group resolved license entries into allowed / review / denied / unknown buckets. */
export function auditLicenseEntries(entries: LicenseEntry[]): LicenseAuditResult {
  const result: LicenseAuditResult = { ok: true, allowed: [], review: [], denied: [], unknown: [] };
  const seen = new Set<string>();
  for (const entry of entries) {
    const key = `${entry.ecosystem}:${entry.name}@${entry.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { verdict } = classifyLicenseExpression(entry.license);
    result[verdict].push(entry);
  }
  result.ok = result.denied.length === 0 && result.unknown.length === 0;
  return result;
}

interface PackageLockEntry {
  name?: string;
  version?: string;
  license?: string;
  dev?: boolean;
}

/** Resolve license entries from a package-lock.json v2/v3 object. */
export function collectNpmLicenses(lock: unknown, options: { includeDev?: boolean; root?: string } = {}): LicenseEntry[] {
  const packages = (lock as { packages?: Record<string, PackageLockEntry> } | null)?.packages;
  if (!packages) return [];
  const entries: LicenseEntry[] = [];
  for (const [path, info] of Object.entries(packages)) {
    if (!path.startsWith('node_modules/')) continue;
    if (!info || typeof info.version !== 'string') continue;
    if (!options.includeDev && info.dev) continue;
    const name = info.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    let license = info.license ?? '';
    if (!license && options.root) {
      const pkgJson = join(options.root, path, 'package.json');
      if (existsSync(pkgJson)) {
        try {
          license = String(JSON.parse(readFileSync(pkgJson, 'utf8')).license ?? '');
        } catch {
          license = '';
        }
      }
    }
    entries.push({ name, version: info.version, license, ecosystem: 'npm' });
  }
  return entries;
}

/** Parse Cargo.lock into entries, attaching licenses from Cargo.toml / cargo metadata / committed map when available. */
export function collectCargoLicenses(
  cargoLockText: string,
  options: { workspaceLicenses?: Record<string, string>; metadata?: unknown; licenseMap?: Record<string, string> | undefined } = {}
): LicenseEntry[] {
  const entries: LicenseEntry[] = [];
  const metadataLicenses = new Map<string, string>();
  const meta = options.metadata as { packages?: Array<{ name?: string; version?: string; license?: string }> } | undefined;
  for (const p of meta?.packages ?? []) {
    if (p.name && p.version && p.license) metadataLicenses.set(`${p.name}@${p.version}`, p.license);
  }
  const blockRe = /\[\[package\]\]([\s\S]*?)(?=\n\[\[package\]\]|$)/g;
  for (const m of cargoLockText.matchAll(blockRe)) {
    const block = m[1] ?? '';
    const name = /^name\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    const version = /^version\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    if (!name || !version) continue;
    const license = metadataLicenses.get(`${name}@${version}`)
      ?? options.licenseMap?.[`${name}@${version}`]
      ?? options.workspaceLicenses?.[name]
      ?? '';
    entries.push({ name, version, license, ecosystem: 'cargo' });
  }
  return entries;
}

function main(): void {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const root = rootIdx >= 0 ? args[rootIdx + 1] ?? process.cwd() : process.cwd();
  const metaIdx = args.indexOf('--rust-metadata');
  const strict = args.includes('--strict');
  const includeDev = args.includes('--include-dev');
  const entries: LicenseEntry[] = [];
  const lockPath = join(root, 'package-lock.json');
  if (existsSync(lockPath)) entries.push(...collectNpmLicenses(JSON.parse(readFileSync(lockPath, 'utf8')), { root, includeDev }));
  const cargoLock = join(root, 'crates', 'sim-core', 'Cargo.lock');
  if (existsSync(cargoLock)) {
    let metadata: unknown;
    const metaPath = args[metaIdx + 1];
    if (metaIdx >= 0 && metaPath !== undefined && existsSync(metaPath)) metadata = JSON.parse(readFileSync(metaPath, 'utf8'));
    // Offline fallback: the committed map covers every package in Cargo.lock so
    // local/CI unit audits do not require cargo metadata to be generated first.
    let licenseMap: Record<string, string> | undefined;
    const licenseMapPath = join(root, 'crates', 'sim-core', 'cargo-licenses.json');
    if (existsSync(licenseMapPath)) {
      const parsed = JSON.parse(readFileSync(licenseMapPath, 'utf8')) as { packages?: Record<string, string> };
      if (parsed.packages) licenseMap = parsed.packages;
    }
    const cargoToml = join(root, 'crates', 'sim-core', 'Cargo.toml');
    const workspaceLicenses: Record<string, string> = {};
    if (existsSync(cargoToml)) {
      const text = readFileSync(cargoToml, 'utf8');
      const name = /^name\s*=\s*"([^"]+)"/m.exec(text)?.[1];
      const license = /^license\s*=\s*"([^"]+)"/m.exec(text)?.[1];
      if (name && license) workspaceLicenses[name] = license;
    }
    entries.push(...collectCargoLicenses(readFileSync(cargoLock, 'utf8'), { workspaceLicenses, metadata, licenseMap }));
  }
  const result = auditLicenseEntries(entries);
  if (args.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`[licenses] ${entries.length} package(s): ${result.allowed.length} allowed, ${result.review.length} review, ${result.denied.length} denied, ${result.unknown.length} unknown`);
    for (const e of result.denied) console.log(`  DENIED  ${e.ecosystem} ${e.name}@${e.version}: ${e.license}`);
    for (const e of result.review) console.log(`  REVIEW  ${e.ecosystem} ${e.name}@${e.version}: ${e.license}`);
    for (const e of result.unknown) console.log(`  UNKNOWN ${e.ecosystem} ${e.name}@${e.version}: ${e.license || '(no license metadata)'}`);
    console.log(result.ok ? '[licenses] PASS' : '[licenses] FAIL (denied or unknown licenses)');
  }
  if (strict && !result.ok) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /audit-licenses\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();

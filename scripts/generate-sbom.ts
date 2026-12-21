#!/usr/bin/env node
/* Software Bill of Materials generator (hardening 0579).
 *
 * Emits CycloneDX 1.5 or SPDX 2.3 JSON from package-lock.json and Cargo.lock.
 * Deterministic: components are sorted and the timestamp comes from
 * SOURCE_DATE_EPOCH/--timestamp so release artifacts can be reproduced.
 *
 * Usage: node --experimental-strip-types scripts/generate-sbom.ts
 *          [--format cyclonedx|spdx] [--out sbom.cdx.json] [--root .]
 *          [--include-dev] [--timestamp 2026-01-01T00:00:00Z]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';

export interface SbomComponent {
  name: string;
  version: string;
  ecosystem: 'npm' | 'cargo';
  license?: string;
}

export interface SbomMetadata {
  name: string;
  version: string;
  timestamp: string;
  supplier?: string;
}

interface LockPackage {
  name?: string;
  version?: string;
  license?: string;
  dev?: boolean;
}

/** Extract npm components from a package-lock.json v2/v3 document. */
export function componentsFromPackageLock(lock: unknown, options: { includeDev?: boolean } = {}): SbomComponent[] {
  const packages = (lock as { packages?: Record<string, LockPackage> } | null)?.packages;
  if (!packages) return [];
  const out: SbomComponent[] = [];
  for (const [path, info] of Object.entries(packages)) {
    if (!path.startsWith('node_modules/') || !info || typeof info.version !== 'string') continue;
    if (!options.includeDev && info.dev) continue;
    const name = info.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    out.push({ name, version: info.version, ecosystem: 'npm', ...(info.license ? { license: info.license } : {}) });
  }
  return sortAndDedupe(out);
}

/** Extract Rust crate components from a Cargo.lock document. */
export function componentsFromCargoLock(text: string, workspaceLicenses: Record<string, string> = {}): SbomComponent[] {
  const out: SbomComponent[] = [];
  const blockRe = /\[\[package\]\]([\s\S]*?)(?=\n\[\[package\]\]|$)/g;
  for (const m of String(text ?? '').matchAll(blockRe)) {
    const block = m[1] ?? '';
    const name = /^name\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    const version = /^version\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    if (!name || !version) continue;
    out.push({ name, version, ecosystem: 'cargo', ...(workspaceLicenses[name] ? { license: workspaceLicenses[name] } : {}) });
  }
  return sortAndDedupe(out);
}

function sortAndDedupe(components: SbomComponent[]): SbomComponent[] {
  const byKey = new Map<string, SbomComponent>();
  for (const c of components) byKey.set(`${c.ecosystem}:${c.name}@${c.version}`, c);
  return [...byKey.values()].sort((a, b) => (a.ecosystem + ':' + a.name + '@' + a.version).localeCompare(b.ecosystem + ':' + b.name + '@' + b.version));
}

function purl(c: SbomComponent): string {
  if (c.ecosystem === 'npm') return `pkg:npm/${encodeURIComponent(c.name).replace(/%40/g, '@')}@${encodeURIComponent(c.version)}`;
  return `pkg:cargo/${encodeURIComponent(c.name)}@${encodeURIComponent(c.version)}`;
}

function licenseId(c: SbomComponent): string | undefined {
  if (!c.license) return undefined;
  const first = (c.license.split(/\s+(?:OR|AND)\s+/i)[0] ?? '').trim();
  return /^[A-Za-z0-9.+-]+$/.test(first) ? first : undefined;
}

/** Build a CycloneDX 1.5 JSON document. */
export function buildCycloneDxBom(components: SbomComponent[], meta: SbomMetadata): Record<string, unknown> {
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      timestamp: meta.timestamp,
      tools: [{ vendor: 'Schemarick', name: 'generate-sbom', version: '1' }],
      component: { type: 'application', name: meta.name, version: meta.version, ...(meta.supplier ? { supplier: { name: meta.supplier } } : {}) }
    },
    components: components.map((c) => {
      const lic = licenseId(c);
      return {
        type: 'library',
        name: c.name,
        version: c.version,
        purl: purl(c),
        ...(lic ? { licenses: [{ license: { id: lic } }] } : {})
      };
    })
  };
}

/** Build an SPDX 2.3 JSON document. */
export function buildSpdxDocument(components: SbomComponent[], meta: SbomMetadata): Record<string, unknown> {
  const namespace = `https://schemarick.com/sbom/${encodeURIComponent(meta.name)}-${encodeURIComponent(meta.version)}-${meta.timestamp.replace(/[^0-9]/g, '')}`;
  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: `${meta.name}-${meta.version}`,
    documentNamespace: namespace,
    creationInfo: {
      created: meta.timestamp,
      creators: ['Tool: generate-sbom-1', 'Organization: Schemarick']
    },
    packages: [
      {
        SPDXID: 'SPDXRef-Application',
        name: meta.name,
        versionInfo: meta.version,
        downloadLocation: 'NOASSERTION',
        licenseConcluded: 'MIT',
        licenseDeclared: 'MIT'
      },
      ...components.map((c, i) => ({
        SPDXID: `SPDXRef-Package-${i + 1}-${c.ecosystem}-${c.name.replace(/[^A-Za-z0-9.-]/g, '-')}`,
        name: c.name,
        versionInfo: c.version,
        externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: purl(c) }],
        downloadLocation: 'NOASSERTION',
        licenseConcluded: licenseId(c) ?? 'NOASSERTION',
        licenseDeclared: licenseId(c) ?? 'NOASSERTION'
      }))
    ],
    relationships: components.map((c, i) => ({
      spdxElementId: 'SPDXRef-Application',
      relationshipType: 'DEPENDS_ON',
      relatedSpdxElement: `SPDXRef-Package-${i + 1}-${c.ecosystem}-${c.name.replace(/[^A-Za-z0-9.-]/g, '-')}`
    }))
  };
}

function timestampFromArgs(args: string[]): string {
  const idx = args.indexOf('--timestamp');
  const raw = idx >= 0 ? args[idx + 1] : undefined;
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  if (process.env.SOURCE_DATE_EPOCH) {
    const secs = Number(process.env.SOURCE_DATE_EPOCH);
    if (Number.isFinite(secs)) return new Date(secs * 1000).toISOString();
  }
  return new Date().toISOString();
}

function main(): void {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const root = rootIdx >= 0 ? args[rootIdx + 1] ?? process.cwd() : process.cwd();
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 ? args[outIdx + 1] ?? '' : '';
  const releaseIdx = args.indexOf('--release-dir');
  const releaseDir = releaseIdx >= 0 ? args[releaseIdx + 1] ?? '' : '';
  const formatIdx = args.indexOf('--format');
  const format = formatIdx >= 0 ? args[formatIdx + 1] ?? 'cyclonedx' : 'cyclonedx';
  const includeDev = args.includes('--include-dev');
  if (format !== 'cyclonedx' && format !== 'spdx') {
    console.error(`[sbom] unsupported format "${format}" (cyclonedx|spdx)`);
    process.exit(2);
  }
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name?: string; version?: string };
  const components: SbomComponent[] = [];
  const lockPath = join(root, 'package-lock.json');
  if (existsSync(lockPath)) components.push(...componentsFromPackageLock(JSON.parse(readFileSync(lockPath, 'utf8')), { includeDev }));
  const cargoLock = join(root, 'crates', 'sim-core', 'Cargo.lock');
  if (existsSync(cargoLock)) {
    const licenseMap: Record<string, string> = { 'schemarick-sim-core': 'MIT' };
    components.push(...componentsFromCargoLock(readFileSync(cargoLock, 'utf8'), licenseMap));
  }
  const meta: SbomMetadata = {
    name: pkg.name ?? 'schemarick',
    version: pkg.version ?? '0.0.0',
    timestamp: timestampFromArgs(args),
    supplier: 'Schemarick'
  };
  const doc = format === 'spdx' ? buildSpdxDocument(components, meta) : buildCycloneDxBom(components, meta);
  const json = JSON.stringify(doc, null, 2) + '\n';
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, json);
    console.log(`[sbom] wrote ${format} SBOM with ${components.length} component(s) to ${out}`);
  } else if (!releaseDir) {
    process.stdout.write(json);
  }
  if (releaseDir) {
    // Release wiring: emit both standardized formats plus a checksum manifest
    // that the release workflow can sign/attach as supply-chain evidence.
    mkdirSync(releaseDir, { recursive: true });
    const files: Array<[string, string]> = [
      ['sbom.cdx.json', JSON.stringify(buildCycloneDxBom(components, meta), null, 2) + '\n'],
      ['sbom.spdx.json', JSON.stringify(buildSpdxDocument(components, meta), null, 2) + '\n']
    ];
    const checksums: string[] = [];
    for (const [name, content] of files) {
      writeFileSync(join(releaseDir, name), content);
      checksums.push(`${createHash('sha256').update(content).digest('hex')}  ${name}`);
    }
    writeFileSync(join(releaseDir, 'sbom.sha256'), checksums.join('\n') + '\n');
    console.log(`[sbom] wrote CycloneDX + SPDX SBOM and sha256 manifest to ${releaseDir}`);
  }
}

const invokedDirectly = process.argv[1] ? /generate-sbom\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();

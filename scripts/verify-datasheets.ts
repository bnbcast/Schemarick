#!/usr/bin/env node
/* Schemarick Daily Datasheet Verification & Security Bot
   Verifies every unique datasheet URL across all 13,365 catalog entries for:
   1. HTTPS-only, no IP literals, no punycode (xn--), no embedded credentials, no URL shorteners.
   2. Safe manual redirect validation (max 5 hops; every hop re-checked).
   3. Live HTTP availability (2xx) + PDF magic bytes (%PDF-) on .pdf URLs to catch hijacked PDFs.
   4. Domain-parking, malvertising, cryptojacking, obfuscated script & meta-refresh hijack detection.

   Usage:
     node scripts/verify-datasheets.mjs [--dry-run] [--strict] [--limit N] [--write-report] [--markdown path]
                                       [--checksums datasheet-checksums.json] [--snapshot datasheet-catalog-snapshot.json] [--update-snapshot]
   The checksum manifest and catalog snapshot are picked up automatically from the working
   directory when present, so the strict CI gate verifies spec drift without extra flags.
*/
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import '../src/core/logic.ts';
import D from '../src/core/data.ts';
import {
  auditDatasheetMetadata,
  buildCatalogSnapshot,
  diffCatalogSnapshot,
  parseChecksumManifest,
  strictDatasheetFailures,
  verifyChecksumManifest,
  type CatalogSnapshot,
  type ChecksumVerification,
  type SpecDrift
} from '../src/studio/library-datasheet-audit.ts';
import { validateCatalog, unexplainedSchemaErrors } from '../src/studio/library-schema.ts';
import { buildLibraryCoverageReport } from '../src/studio/library-metadata.ts';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const STRICT = args.includes('--strict');
const WRITE_REPORT = args.includes('--write-report');
const UPDATE_SNAPSHOT = args.includes('--update-snapshot');
const limitIdx = args.indexOf('--limit');
const LIMIT = limitIdx !== -1 ? Math.max(1, parseInt(args[limitIdx + 1] ?? '', 10) || 0) : 0;
const mdIdx = args.indexOf('--markdown');
const MD_PATH = mdIdx !== -1 ? args[mdIdx + 1] ?? '' : '';
const checksumsIdx = args.indexOf('--checksums');
const DEFAULT_CHECKSUMS_PATH = 'datasheet-checksums.json';
const CHECKSUMS_PATH = checksumsIdx !== -1 ? (args[checksumsIdx + 1] ?? '') : (existsSync(DEFAULT_CHECKSUMS_PATH) ? DEFAULT_CHECKSUMS_PATH : '');
const snapshotIdx = args.indexOf('--snapshot');
const DEFAULT_SNAPSHOT_PATH = 'datasheet-catalog-snapshot.json';
const SNAPSHOT_PATH = snapshotIdx !== -1 ? (args[snapshotIdx + 1] ?? '') : (UPDATE_SNAPSHOT || existsSync(DEFAULT_SNAPSHOT_PATH) ? DEFAULT_SNAPSHOT_PATH : '');

/** Content prefixes fetched per URL, kept out of the JSON report and used for checksum checks. */
const contentPrefixes = new Map<string, Uint8Array>();

const CONCURRENCY = 6;
const TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 5;
const MAX_SNIFF_BYTES = 65536;
const UA = 'SchemarickDatasheetVerifier/1.0 (+https://schemarick.com)';

const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'rb.gy', 'is.gd', 'ow.ly',
  'cutt.ly', 'shorturl.at', 'buff.ly', 'tiny.cc', 'rebrand.ly', 's.id',
  'v.gd', 'adf.ly', 'bc.vc', 'sh.st', 'ouo.io', 'clck.ru', 'lnkd.in'
]);

const PARKED_OR_AD_DOMAINS = [
  'sedoparking.com', 'bodis.com', 'afternic.com', 'hugedomains.com',
  'dan.com', 'parkingcrew.net', 'above.com', 'sav.com', 'epik.com',
  'popads.net', 'propellerads.com', 'adsterra.com', 'exoclick.com', 'clickadu.com'
];

const MALICIOUS_HTML_PATTERNS = [
  { id: 'domain-parking', rx: /sedoparking|bodis\.com|afternic|hugedomains|parkingcrew|domain\s+is\s+for\s+sale|buy\s+this\s+domain|this\s+domain\s+may\s+be\s+for\s+sale/i },
  { id: 'malvertising-net', rx: /popads\.net|propellerads|adsterra|exoclick|clickadu|juicyads|hilltopads/i },
  { id: 'cryptojacking', rx: /coinhive|cryptoloot|webminerpool|coin-hive\.com/i },
  { id: 'obfuscated-js', rx: /eval\s*\(\s*atob\s*\(|document\.write\s*\(\s*unescape\s*\(|String\.fromCharCode\([^)]{80,}\)/i },
  { id: 'fake-virus-alert', rx: /your\s+(computer|device|pc|mac)\s+(is|has\s+been)\s+infected|critical\s+virus\s+detected|call\s+microsoft\s+support/i },
  { id: 'hidden-iframe', rx: /<iframe[^>]+(?:width\s*=\s*["']?0|height\s*=\s*["']?0|display\s*:\s*none|visibility\s*:\s*hidden)[^>]+src\s*=\s*["']https?:\/\//i }
];

function isIpLiteral(hostname: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return true;
  if (/^[0-9a-f:]+$/i.test(hostname) && hostname.includes(':')) return true;
  return false;
}

function validateUrlStatic(raw: string): { ok: boolean; issues: string[]; parsed: URL | null } {
  const issues: string[] = [];
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, issues: ['invalid-url'], parsed: null };
  }
  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== 'https:') issues.push(`non-https:${parsed.protocol}`);
  if (parsed.username || parsed.password) issues.push('embedded-credentials');
  if (isIpLiteral(host)) issues.push('ip-literal-host');
  if (host.split('.').some((label) => label.startsWith('xn--'))) issues.push('punycode-host');
  if (SHORTENERS.has(host) || [...SHORTENERS].some((s) => host.endsWith('.' + s))) {
    issues.push('url-shortener');
  }
  if (PARKED_OR_AD_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) {
    issues.push('parked-or-ad-domain');
  }
  return { ok: issues.length === 0, issues, parsed };
}

async function readPrefix(res: Response, maxBytes: number): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  const reader = res.body.getReader();
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const buf = Buffer.from(value);
      const take = Math.min(buf.length, maxBytes - total);
      chunks.push(buf.subarray(0, take));
      total += take;
      if (total >= maxBytes) break;
    }
  } finally {
    try { await reader.cancel(); } catch { /* ignore */ }
  }
  return Buffer.concat(chunks, total);
}

function inspectHtmlSecurity(htmlText: string, finalHost: string): string[] {
  const findings: string[] = [];
  for (const rule of MALICIOUS_HTML_PATTERNS) {
    if (rule.rx.test(htmlText)) findings.push(rule.id);
  }
  const metaRefresh = htmlText.match(/<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"'\s>]+)/i);
  if (metaRefresh && metaRefresh[1]) {
    try {
      const target = new URL(metaRefresh[1], `https://${finalHost}`);
      const check = validateUrlStatic(target.href);
      if (!check.ok) findings.push(`meta-refresh-unsafe:${check.issues.join(',')}`);
      if (target.hostname.toLowerCase() !== finalHost && !target.hostname.toLowerCase().endsWith('.' + finalHost)) {
        findings.push(`meta-refresh-cross-host:${target.hostname}`);
      }
    } catch {
      findings.push('meta-refresh-invalid');
    }
  }
  return findings;
}

async function verifyOneUrl(entry: { url: string; slugs: string[] }) {
  const { url, slugs } = entry;
  const staticCheck = validateUrlStatic(url);
  if (!staticCheck.ok) {
    return {
      url,
      slugCount: slugs.length,
      sampleSlugs: slugs.slice(0, 4),
      status: 'security-fail',
      httpStatus: null,
      finalUrl: url,
      issues: staticCheck.issues
    };
  }
  if (DRY_RUN) {
    return {
      url,
      slugCount: slugs.length,
      sampleSlugs: slugs.slice(0, 4),
      status: 'ok-static',
      httpStatus: null,
      finalUrl: url,
      issues: []
    };
  }

  let current = url;
  const hops = [];
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: ac.signal,
        headers: {
          'User-Agent': UA,
          'Accept': 'application/pdf,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Range': `bytes=0-${MAX_SNIFF_BYTES - 1}`
        }
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        try { await res.body?.cancel(); } catch { /* ignore */ }
        if (!loc) {
          return {
            url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
            status: 'broken', httpStatus: res.status, finalUrl: current,
            issues: ['redirect-without-location']
          };
        }
        const nextUrl = new URL(loc, current).href;
        const hopCheck = validateUrlStatic(nextUrl);
        hops.push({ status: res.status, to: nextUrl });
        if (!hopCheck.ok) {
          return {
            url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
            status: 'security-fail', httpStatus: res.status, finalUrl: nextUrl,
            issues: hopCheck.issues.map((i) => `redirect-${i}`), hops
          };
        }
        current = nextUrl;
        if (hop === MAX_REDIRECTS) {
          return {
            url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
            status: 'broken', httpStatus: res.status, finalUrl: current,
            issues: ['too-many-redirects'], hops
          };
        }
        continue;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const buf = await readPrefix(res, MAX_SNIFF_BYTES);
      contentPrefixes.set(url, buf);
      const isExpectedPdf = /\.pdf(?:$|[?#])/i.test(url) || /\.pdf(?:$|[?#])/i.test(current) || contentType.includes('application/pdf');

      if (res.status === 403 || res.status === 429) {
        // Many semiconductor vendors use strict bot WAF (Cloudflare/Akamai) on headless CI requests;
        // still inspect body if HTML to ensure it is not a parked domain or malware page.
        const text = buf.toString('utf8');
        const sec = inspectHtmlSecurity(text, new URL(current).hostname.toLowerCase());
        return {
          url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
          status: sec.length ? 'security-fail' : 'waf-blocked',
          httpStatus: res.status, finalUrl: current,
          contentType, issues: sec.length ? sec : [`http-${res.status}-waf`], hops
        };
      }

      if (res.status < 200 || res.status >= 300) {
        return {
          url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
          status: 'broken', httpStatus: res.status, finalUrl: current,
          contentType, issues: [`http-${res.status}`], hops
        };
      }

      const issues: string[] = [];
      const headAscii = buf.subarray(0, 16).toString('ascii');
      if (isExpectedPdf) {
        if (!headAscii.includes('%PDF-')) {
          const text = buf.toString('utf8');
          const htmlSec = inspectHtmlSecurity(text, new URL(current).hostname.toLowerCase());
          issues.push('hijacked-pdf-or-non-pdf-body', ...htmlSec);
          return {
            url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
            status: 'security-fail', httpStatus: res.status, finalUrl: current,
            contentType, issues, hops
          };
        }
      } else if (contentType.includes('text/html') || buf.subarray(0, 512).toString('utf8').match(/<!doctype html|<html/i)) {
        const text = buf.toString('utf8');
        const htmlSec = inspectHtmlSecurity(text, new URL(current).hostname.toLowerCase());
        if (htmlSec.length) {
          return {
            url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
            status: 'security-fail', httpStatus: res.status, finalUrl: current,
            contentType, issues: htmlSec, hops
          };
        }
      }

      return {
        url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
        status: 'ok', httpStatus: res.status, finalUrl: current,
        contentType, isPdf: headAscii.includes('%PDF-'), issues, hops,
        contentBytes: buf.length
      };
    }
    return {
      url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
      status: 'broken', httpStatus: null, finalUrl: current,
      issues: ['redirect-loop'], hops
    };
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError'
      ? 'timeout'
      : err instanceof Error
        ? String((err as Error & { code?: unknown }).code ?? err.message)
        : String(err);
    return {
      url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
      status: 'broken', httpStatus: null, finalUrl: current,
      issues: [String(msg)], hops
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runPool<T, R>(items: readonly T[], worker: (item: T) => Promise<R>, concurrency: number): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  async function next(): Promise<void> {
    while (idx < items.length) {
      const i = idx++;
      const item = items[i];
      if (item === undefined) continue;
      results[i] = await worker(item);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

interface DatasheetCheckResult {
  url: string;
  slugCount: number;
  sampleSlugs: string[];
  status: string;
  httpStatus: number | null;
  finalUrl: string;
  issues: string[];
}

interface DatasheetVerificationReport {
  generatedAt: string;
  mode: string;
  summary: {
    totalComponents: number;
    missingDatasheet: number;
    uniqueUrls: number;
    totalUniqueInCatalog: number;
    ok: number;
    wafBlocked: number;
    broken: number;
    securityFail: number;
  };
  schema?: { valid: boolean; entries: number; errors: number; warnings: number; byCode: Record<string, number> } | null;
  datasheetMetadata?: { uniqueUrls: number; missingDatasheet: number; errors: number; warnings: number; byCode: Record<string, number> } | null;
  coverage: ReturnType<typeof buildLibraryCoverageReport> | null;
  specDrift: SpecDrift | null;
  checksumCheck: ChecksumVerification | null;
  results: DatasheetCheckResult[];
}

function buildMarkdown(report: DatasheetVerificationReport): string {
  const { summary, results } = report;
  const bad = results.filter((r) => r.status === 'security-fail' || r.status === 'broken');
  const waf = results.filter((r) => r.status === 'waf-blocked');
  const lines = [
    '# Schemarick Daily Datasheet Verification Report',
    '',
    `- **Generated:** ${report.generatedAt}`,
    `- **Mode:** ${report.mode}`,
    `- **Catalog components scanned:** ${summary.totalComponents.toLocaleString()}`,
    `- **Unique datasheet URLs checked:** ${summary.uniqueUrls}`,
    `- **Verified OK:** ${summary.ok}`,
    `- **WAF / Bot-protected (403/429, no security threats):** ${summary.wafBlocked}`,
    `- **Broken links:** ${summary.broken}`,
    `- **Security failures (malvertising / parked / hijacked PDF / non-HTTPS):** ${summary.securityFail}`,
    ''
  ];
  if (report.schema) {
    lines.push('## Catalog Schema', '', `- Valid: **${report.schema.valid}** (${report.schema.errors} errors, ${report.schema.warnings} warnings across ${report.schema.entries} entries)`, '');
  }
  if (report.coverage) {
    const c = report.coverage;
    lines.push(
      '## Verified Library Coverage',
      '',
      '| Metric | Count | % | Definition |',
      '|---|---:|---:|---|',
      `| Total parts | ${c.totalParts} | 100 | generated catalog |`,
      `| Datasheet verified | ${c.datasheetVerified.count} | ${c.datasheetVerified.pct} | ${c.datasheetVerified.definition} |`,
      `| IPC-7351 land pattern | ${c.ipc7351.count} | ${c.ipc7351.pct} | ${c.ipc7351.definition} |`,
      `| 3D model | ${c.model3d.count} | ${c.model3d.pct} | ${c.model3d.definition} |`,
      `| SPICE primitive | ${c.spice.count} | ${c.spice.pct} | ${c.spice.definition} |`,
      `| Height metadata | ${c.heightMetadata.count} | ${c.heightMetadata.pct} | resolved from package/body or category default |`,
      ''
    );
  }
  if (report.datasheetMetadata) {
    const m = report.datasheetMetadata;
    lines.push('## Datasheet Metadata Audit', '', `- Errors: **${m.errors}**, warnings: ${m.warnings}, unique URLs: ${m.uniqueUrls}`, '');
    for (const [code, count] of Object.entries(m.byCode)) lines.push(`- \`${code}\`: ${count}`);
    lines.push('');
  }
  if (report.specDrift) {
    const d = report.specDrift;
    lines.push('## Spec Drift vs Snapshot', '', d.ok ? 'No drift detected.' : `Drift detected: +${d.added.length} added, -${d.removed.length} removed, ~${d.changed.length} changed`, '');
    for (const c of d.changed.slice(0, 25)) lines.push(`- \`${c.slug}\`: ${c.fields.join(', ')}`);
    if (d.changed.length > 25) lines.push(`- … ${d.changed.length - 25} more`);
    lines.push('');
  }
  if (report.checksumCheck) {
    const c = report.checksumCheck;
    lines.push('## Datasheet Content Checksums', '', `- OK: **${c.ok}** (${c.matched.length} matched, ${c.mismatched.length} mismatched, ${c.missingContent.length} missing content)`, '');
    for (const m of c.mismatched.slice(0, 25)) lines.push(`- MISMATCH ${m.url}: expected ${m.expected.slice(0, 16)}… got ${m.actual.slice(0, 16)}…`);
    lines.push('');
  }
  if (bad.length) {
    lines.push('## Action Required', '', '| Status | HTTP | Issues | URL | Affected Slugs |', '|---|---:|---|---|---|');
    for (const r of bad) {
      lines.push(`| ${r.status} | ${r.httpStatus ?? '—'} | ${r.issues.join(', ')} | ${r.url} | ${r.sampleSlugs.join(', ')} (${r.slugCount}) |`);
    }
    lines.push('');
  } else {
    lines.push('All checked datasheet URLs passed availability and security verification.', '');
  }
  if (waf.length) {
    lines.push('## WAF-Protected Vendor Links (Informational)', '');
    for (const r of waf) {
      lines.push(`- \`${r.httpStatus}\` ${r.url} (${r.slugCount} components)`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function main(): Promise<void> {
  const catalog = D.generateCatalog();
  const byUrl = new Map<string, { url: string; slugs: string[] }>();
  let missingDatasheet = 0;

  const schemaAudit = validateCatalog(catalog);
  const metadataAudit = auditDatasheetMetadata(catalog);
  const coverage = buildLibraryCoverageReport(catalog);
  console.log(`[verify-datasheets] schema entries=${catalog.length} valid=${schemaAudit.valid} errors=${schemaAudit.errors.length} warnings=${schemaAudit.warnings.length}`);
  console.log(`[verify-datasheets] datasheet-metadata unique=${metadataAudit.uniqueUrls} errors=${metadataAudit.errors} warnings=${metadataAudit.warnings}`);
  for (const issue of metadataAudit.issues.filter((i) => i.severity === 'error').slice(0, 20)) console.error(`  [${issue.code}] ${issue.message}`);

  let specDrift: SpecDrift | null = null;
  let snapshotError = '';
  if (SNAPSHOT_PATH) {
    const current = buildCatalogSnapshot(catalog, new Date().toISOString());
    if (existsSync(SNAPSHOT_PATH) && !UPDATE_SNAPSHOT) {
      try {
        const prev = JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8')) as CatalogSnapshot;
        if (prev.format !== 'schemarick-catalog-snapshot' || prev.formatVersion !== 1) throw new Error('unrecognized snapshot format');
        specDrift = diffCatalogSnapshot(prev, catalog);
        console.log(`[verify-datasheets] spec-drift ok=${specDrift.ok} added=${specDrift.added.length} removed=${specDrift.removed.length} changed=${specDrift.changed.length}`);
        for (const c of specDrift.changed.slice(0, 20)) console.error(`  [spec-drift] ${c.slug}: ${c.fields.join(', ')}`);
      } catch (err) {
        snapshotError = `cannot read snapshot ${SNAPSHOT_PATH}: ${err instanceof Error ? err.message : String(err)}`;
        console.error(`[verify-datasheets] ${snapshotError}`);
      }
    }
    if (UPDATE_SNAPSHOT || !existsSync(SNAPSHOT_PATH)) {
      writeFileSync(SNAPSHOT_PATH, JSON.stringify(current, null, 2) + '\n');
      console.log(`[verify-datasheets] wrote catalog snapshot ${SNAPSHOT_PATH}`);
    }
  }

  for (const c of catalog) {
    const raw = (typeof c.datasheet === 'string' ? c.datasheet : c.datasheet?.url || '').trim();
    if (!raw) {
      missingDatasheet++;
      continue;
    }
    let rec = byUrl.get(raw);
    if (!rec) {
      rec = { url: raw, slugs: [] };
      byUrl.set(raw, rec);
    }
    rec.slugs.push(c.slug);
  }

  let entries = [...byUrl.values()];
  if (LIMIT > 0) entries = entries.slice(0, LIMIT);

  const results = await runPool(entries, verifyOneUrl, CONCURRENCY);
  const summary = {
    totalComponents: catalog.length,
    missingDatasheet,
    uniqueUrls: results.length,
    totalUniqueInCatalog: byUrl.size,
    ok: results.filter((r) => r.status === 'ok' || r.status === 'ok-static').length,
    wafBlocked: results.filter((r) => r.status === 'waf-blocked').length,
    broken: results.filter((r) => r.status === 'broken').length,
    securityFail: results.filter((r) => r.status === 'security-fail').length
  };

  let checksumCheck: ChecksumVerification | null = null;
  if (CHECKSUMS_PATH) {
    if (DRY_RUN) {
      console.log('[verify-datasheets] checksum check skipped in dry-run (no content fetched)');
    } else if (!existsSync(CHECKSUMS_PATH)) {
      console.error(`[verify-datasheets] checksum manifest not found: ${CHECKSUMS_PATH}`);
    } else {
      try {
        const manifest = parseChecksumManifest(JSON.parse(readFileSync(CHECKSUMS_PATH, 'utf8')));
        if (!manifest) throw new Error('malformed checksum manifest');
        checksumCheck = verifyChecksumManifest(manifest, contentPrefixes);
        console.log(`[verify-datasheets] checksums ok=${checksumCheck.ok} matched=${checksumCheck.matched.length} mismatched=${checksumCheck.mismatched.length} missing=${checksumCheck.missingContent.length}`);
        for (const m of checksumCheck.mismatched.slice(0, 20)) console.error(`  [checksum] ${m.url}: expected ${m.expected.slice(0, 16)}… got ${m.actual.slice(0, 16)}…`);
      } catch (err) {
        console.error(`[verify-datasheets] checksum verification failed: ${err instanceof Error ? err.message : String(err)}`);
        checksumCheck = { ok: false, matched: [], mismatched: [], missingContent: [], unrecorded: [] };
      }
    }
  }

  const report: DatasheetVerificationReport = {
    generatedAt: new Date().toISOString(),
    mode: DRY_RUN ? 'dry-run-static' : 'live-network',
    summary,
    schema: {
      valid: schemaAudit.valid,
      entries: schemaAudit.entries,
      errors: schemaAudit.errors.length,
      warnings: schemaAudit.warnings.length,
      byCode: schemaAudit.byCode
    },
    datasheetMetadata: {
      uniqueUrls: metadataAudit.uniqueUrls,
      missingDatasheet: metadataAudit.missingDatasheet,
      errors: metadataAudit.errors,
      warnings: metadataAudit.warnings,
      byCode: metadataAudit.byCode
    },
    coverage,
    specDrift,
    checksumCheck,
    results
  };

  console.log(
    `[verify-datasheets] components=${summary.totalComponents} uniqueChecked=${summary.uniqueUrls}/${summary.totalUniqueInCatalog} ` +
    `ok=${summary.ok} waf=${summary.wafBlocked} broken=${summary.broken} securityFail=${summary.securityFail} missing=${summary.missingDatasheet}`
  );

  for (const r of results) {
    if (r.status === 'security-fail' || r.status === 'broken') {
      console.error(`  [${r.status}] ${r.url} -> ${r.issues.join(', ')} (affects ${r.slugCount} parts: ${r.sampleSlugs.join(', ')})`);
    }
  }

  if (WRITE_REPORT) {
    writeFileSync('datasheet-audit.json', JSON.stringify(report, null, 2) + '\n');
    console.log('[verify-datasheets] wrote datasheet-audit.json');
  }
  if (MD_PATH) {
    writeFileSync(MD_PATH, buildMarkdown(report));
    console.log(`[verify-datasheets] wrote ${MD_PATH}`);
  }

  const hasHardFailure = summary.securityFail > 0 || summary.broken > 0 || summary.missingDatasheet > 0
    || unexplainedSchemaErrors(schemaAudit).length > 0
    || metadataAudit.errors > 0
    || strictDatasheetFailures(metadataAudit).length > 0
    || snapshotError !== ''
    || (specDrift !== null && !specDrift.ok)
    || (checksumCheck !== null && !checksumCheck.ok);
  if (STRICT && hasHardFailure) {
    console.error('[verify-datasheets] strict gate failed');
    process.exit(1);
  }
  if (summary.securityFail > 0) {
    process.exit(2);
  }
}

main().catch((err) => {
  console.error('[verify-datasheets] fatal:', err);
  process.exit(1);
});

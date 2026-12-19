#!/usr/bin/env node
/* Schemarick Daily Datasheet Verification & Security Bot
   Verifies every unique datasheet URL across all 13,365 catalog entries for:
   1. HTTPS-only, no IP literals, no punycode (xn--), no embedded credentials, no URL shorteners.
   2. Safe manual redirect validation (max 5 hops; every hop re-checked).
   3. Live HTTP availability (2xx) + PDF magic bytes (%PDF-) on .pdf URLs to catch hijacked PDFs.
   4. Domain-parking, malvertising, cryptojacking, obfuscated script & meta-refresh hijack detection.

   Usage:
     node scripts/verify-datasheets.mjs [--dry-run] [--strict] [--limit N] [--write-report] [--markdown path]
*/
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
// Ensure logic.js is loaded if data.js references global/logic helpers
require('../src/core/logic.js');
const D = require('../src/core/data.js');

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const STRICT = args.includes('--strict');
const WRITE_REPORT = args.includes('--write-report');
const limitIdx = args.indexOf('--limit');
const LIMIT = limitIdx !== -1 ? Math.max(1, parseInt(args[limitIdx + 1], 10) || 0) : 0;
const mdIdx = args.indexOf('--markdown');
const MD_PATH = mdIdx !== -1 ? args[mdIdx + 1] : '';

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

function isIpLiteral(hostname) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return true;
  if (/^[0-9a-f:]+$/i.test(hostname) && hostname.includes(':')) return true;
  return false;
}

function validateUrlStatic(raw) {
  const issues = [];
  let parsed;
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

async function readPrefix(res, maxBytes) {
  if (!res.body) return Buffer.alloc(0);
  const chunks = [];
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

function inspectHtmlSecurity(htmlText, finalHost) {
  const findings = [];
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

async function verifyOneUrl(entry) {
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

      const issues = [];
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
        contentType, isPdf: headAscii.includes('%PDF-'), issues, hops
      };
    }
  } catch (err) {
    const msg = err?.name === 'AbortError' ? 'timeout' : (err?.code || err?.message || 'network-error');
    return {
      url, slugCount: slugs.length, sampleSlugs: slugs.slice(0, 4),
      status: 'broken', httpStatus: null, finalUrl: current,
      issues: [String(msg)], hops
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runPool(items, worker, concurrency) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

function buildMarkdown(report) {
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

async function main() {
  const catalog = D.generateCatalog();
  const byUrl = new Map();
  let missingDatasheet = 0;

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

  const report = {
    generatedAt: new Date().toISOString(),
    mode: DRY_RUN ? 'dry-run-static' : 'live-network',
    summary,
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

  const hasHardFailure = summary.securityFail > 0 || summary.broken > 0 || summary.missingDatasheet > 0;
  if (STRICT && hasHardFailure) {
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

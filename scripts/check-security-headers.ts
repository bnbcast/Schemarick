#!/usr/bin/env node
/* Security response-header policy check (hardening 0553-0555, 0593, 0599).
 *
 * Evaluates CSP, nosniff, Referrer-Policy, Permissions-Policy, HSTS, COOP/COEP,
 * and clickjacking protection for a deployed origin. The pure evaluator is
 * unit-tested under tests/; the CLI fetches a live URL.
 *
 * Usage: node --experimental-strip-types scripts/check-security-headers.ts <url>
 *          [--require-hsts] [--strict-style] [--json]
 */
export type HeaderSeverity = 'error' | 'warn';

export interface HeaderFinding {
  id: string;
  severity: HeaderSeverity;
  message: string;
}

export interface HeaderCheckResult {
  ok: boolean;
  findings: HeaderFinding[];
  errors: HeaderFinding[];
  warnings: HeaderFinding[];
}

export type HeadersLike =
  | { get(name: string): string | null }
  | Record<string, string | string[] | undefined>;

function readHeader(headers: HeadersLike, name: string): string {
  const lower = name.toLowerCase();
  if (typeof (headers as { get?: unknown }).get === 'function') {
    return String((headers as { get(n: string): string | null }).get(lower) ?? '').trim();
  }
  const record = headers as Record<string, string | string[] | undefined>;
  for (const key of Object.keys(record)) {
    if (key.toLowerCase() !== lower) continue;
    const value = record[key];
    return Array.isArray(value) ? value.join(', ') : String(value ?? '').trim();
  }
  return '';
}

export interface HeaderCheckOptions {
  /** HSTS is only meaningful (and required) on an https origin. */
  requireHsts?: boolean;
  /** Treat style-src 'unsafe-inline' as an error instead of a tracked warning. */
  strictStyle?: boolean;
  /** Do not require COOP/COEP (e.g. for the GitHub Pages meta-only deployment). */
  skipCrossOriginIsolation?: boolean;
}

/**
 * Evaluate a response header set against the Schemarick policy. Errors are
 * blocking; warnings are tracked known limits (documented in docs/SECURITY.md).
 */
export function evaluateSecurityHeaders(headers: HeadersLike, options: HeaderCheckOptions = {}): HeaderCheckResult {
  const findings: HeaderFinding[] = [];
  const add = (id: string, severity: HeaderSeverity, message: string) => findings.push({ id, severity, message });

  const csp = readHeader(headers, 'content-security-policy');
  if (!csp) {
    add('csp-missing', 'error', 'Content-Security-Policy header is missing.');
  } else {
    const directives = new Map<string, string>();
    for (const part of csp.split(';')) {
      const bits = part.trim().split(/\s+/).filter(Boolean);
      const directive = bits[0];
      if (directive) directives.set(directive.toLowerCase(), bits.slice(1).join(' '));
    }
    const scriptSrc = directives.get('script-src') ?? directives.get('default-src') ?? '';
    if (/'unsafe-eval'/.test(scriptSrc)) add('csp-unsafe-eval', 'error', "script-src allows 'unsafe-eval'.");
    if (/'unsafe-inline'/.test(scriptSrc)) add('csp-unsafe-inline-script', 'error', "script-src allows 'unsafe-inline'.");
    if (!/"wasm-unsafe-eval"/.test(scriptSrc) && !/wasm-unsafe-eval/.test(csp)) add('csp-wasm', 'warn', "script-src does not allow 'wasm-unsafe-eval'; sim-core WASM will not instantiate.");
    const styleSrc = directives.get('style-src') ?? '';
    if (/'unsafe-inline'/.test(styleSrc)) {
      add('csp-style-unsafe-inline', options.strictStyle ? 'error' : 'warn', "style-src allows 'unsafe-inline' (documented React inline-style limit).");
    }
    if (!/object-src\s+'none'/.test(csp)) add('csp-object-src', 'error', "object-src 'none' is required.");
    if (!/base-uri\s+'self'/.test(csp)) add('csp-base-uri', 'error', "base-uri 'self' is required.");
    if (!/default-src\s+'self'/.test(csp)) add('csp-default-src', 'warn', "default-src 'self' is recommended.");
    if (!/frame-ancestors\s+(?:'none'|'self')/.test(csp)) add('csp-frame-ancestors', 'error', 'frame-ancestors is missing; the studio can be clickjacked.');
  }

  const nosniff = readHeader(headers, 'x-content-type-options');
  if (nosniff.toLowerCase() !== 'nosniff') add('nosniff-missing', 'error', 'X-Content-Type-Options: nosniff is required.');

  const referrer = readHeader(headers, 'referrer-policy').toLowerCase();
  if (!['strict-origin-when-cross-origin', 'no-referrer', 'same-origin', 'strict-origin'].includes(referrer)) {
    add('referrer-policy', 'error', 'Referrer-Policy must be strict-origin-when-cross-origin (or stricter).');
  }

  const permissions = readHeader(headers, 'permissions-policy');
  if (!permissions) add('permissions-policy-missing', 'error', 'Permissions-Policy header is missing.');
  else {
    for (const feature of ['camera', 'microphone', 'geolocation', 'serial', 'bluetooth', 'usb']) {
      if (!new RegExp(`(?:^|,)\\s*${feature}\\s*=`).test(permissions)) add('permissions-' + feature, 'warn', `Permissions-Policy does not declare ${feature}.`);
    }
    if (/(?:^|,)\s*(?:camera|microphone|geolocation)\s*=\s*\*/.test(permissions)) add('permissions-wildcard', 'error', 'Sensitive Permissions-Policy features must not be wildcarded.');
  }

  if (options.requireHsts) {
    const hsts = readHeader(headers, 'strict-transport-security');
    if (!hsts) add('hsts-missing', 'error', 'Strict-Transport-Security is required on https origins.');
    else {
      const maxAge = Number((/max-age\s*=\s*(\d+)/.exec(hsts) ?? [])[1] ?? 0);
      if (maxAge < 31_536_000) add('hsts-max-age', 'error', `HSTS max-age must be >= 31536000 (got ${maxAge}).`);
      if (!/includeSubDomains/i.test(hsts)) add('hsts-subdomains', 'warn', 'HSTS should include includeSubDomains.');
    }
  }

  if (!options.skipCrossOriginIsolation) {
    const coop = readHeader(headers, 'cross-origin-opener-policy').toLowerCase();
    if (coop !== 'same-origin') add('coop', 'warn', 'Cross-Origin-Opener-Policy: same-origin is recommended.');
    const coep = readHeader(headers, 'cross-origin-embedder-policy').toLowerCase();
    if (!['require-corp', 'credentialless', 'unsafe-none'].includes(coep)) add('coep', 'warn', 'Cross-Origin-Embedder-Policy is missing (credentialless recommended when isolation is needed).');
  }

  const xfo = readHeader(headers, 'x-frame-options').toUpperCase();
  if (xfo && xfo !== 'DENY' && xfo !== 'SAMEORIGIN') add('x-frame-options', 'error', 'X-Frame-Options must be DENY or SAMEORIGIN when present.');
  const server = readHeader(headers, 'server');
  if (server) add('server-banner', 'warn', `Server header exposes "${server.slice(0, 64)}" (consider hiding it).`);

  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warn');
  return { ok: errors.length === 0, findings, errors, warnings };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith('--'));
  if (!target) {
    console.error('usage: check-security-headers.ts <url> [--require-hsts] [--strict-style] [--json]');
    process.exit(2);
  }
  const url = new URL(target);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, { method: 'GET', redirect: 'follow', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
  const result = evaluateSecurityHeaders(res.headers, {
    requireHsts: args.includes('--require-hsts') || url.protocol === 'https:',
    strictStyle: args.includes('--strict-style'),
    skipCrossOriginIsolation: args.includes('--skip-cross-origin')
  });
  if (args.includes('--json')) {
    console.log(JSON.stringify({ url: url.toString(), status: res.status, ...result }, null, 2));
  } else {
    console.log(`[headers] ${url} -> ${res.status}`);
    for (const f of result.findings) console.log(`  ${f.severity.toUpperCase()} ${f.id}: ${f.message}`);
    console.log(result.ok ? '[headers] PASS' : `[headers] FAIL (${result.errors.length} error(s))`);
  }
  if (!result.ok) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /check-security-headers\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) {
  main().catch((err) => {
    console.error('[headers] fatal:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

/* Post-deploy health check (hardening 0916, 0917, 0918, 0919, 0941).
   Fetches a deployed origin and verifies:
     - HTTP 200 + correct MIME types (text/html, JS, CSS, application/wasm)
     - CSP header (warn by default; --require-csp enforces)
     - security header policy (nosniff, Referrer-Policy, Permissions-Policy,
       COOP/COEP, frame-ancestors; errors are warnings unless --require-csp)
     - asset hashes in /assets/* filenames and that every referenced asset resolves
     - immutable caching on hashed assets, no-cache on index.html/sw.js/manifest
       (warn by default; --require-cache enforces)
     - brotli/gzip content-encoding (warn by default; --require-compression enforces)
   Usage: node --experimental-strip-types scripts/post-deploy-health.ts <base-url>
            [--require-csp] [--require-cache] [--require-compression]
   Exit codes: 0 healthy, 1 unhealthy, 2 usage. */
import { evaluateSecurityHeaders } from './check-security-headers.ts';
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const target = args.find((a) => !a.startsWith('--'));
if (!target) {
  console.error('usage: post-deploy-health.ts <base-url> [--require-csp] [--require-cache] [--require-compression]');
  process.exit(2);
}
const BASE = target.endsWith('/') ? target : target + '/';
const strict = (flag: string) => flags.has(flag);

let failures = 0;
function record(ok: boolean, label: string, detail = '', warnOnly = false): void {
  if (ok) console.log('PASS ' + label);
  else if (warnOnly) console.log('WARN ' + label + (detail ? ' — ' + detail : ''));
  else { console.log('FAIL ' + label + (detail ? ' — ' + detail : '')); failures++; }
}

const HEADERS = { 'accept-encoding': 'br, gzip' };
async function get(url: string): Promise<Response | null> {
  try { return await fetch(url, { headers: HEADERS, redirect: 'follow' }); }
  catch (e) { console.log('FAIL fetch ' + url + ' — ' + (e as Error).message); failures++; return null; }
}
function mimeFor(ext: string): RegExp {
  if (ext === '.js' || ext === '.mjs') return /javascript/;
  if (ext === '.css') return /text\/css/;
  if (ext === '.wasm') return /application\/wasm/;
  if (ext === '.svg') return /image\/svg\+xml/;
  if (ext === '.png') return /image\/png/;
  if (ext === '.json') return /application\/json/;
  if (ext === '.webmanifest') return /(application\/manifest\+json|application\/json)/;
  if (ext === '.html') return /text\/html/;
  return /./;
}

const indexRes = await get(BASE);
if (indexRes) {
  record(indexRes.status === 200, 'index.html responds 200', String(indexRes.status));
  record(/text\/html/.test(indexRes.headers.get('content-type') || ''), 'index.html content-type is text/html', indexRes.headers.get('content-type') || '');
  const headerReport = evaluateSecurityHeaders(indexRes.headers, { requireHsts: BASE.startsWith('https:') });
  for (const finding of headerReport.findings) {
    if (finding.severity === 'error') {
      record(false, 'security header: ' + finding.id, finding.message, !strict('--require-csp'));
    } else {
      console.log('WARN security header: ' + finding.id + ' — ' + finding.message);
    }
  }
  record(/no-cache|max-age=0/.test(indexRes.headers.get('cache-control') || ''), 'index.html is not cached', indexRes.headers.get('cache-control') || '', !strict('--require-cache'));
  const html = await indexRes.text();
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '')
    .filter((u) => u !== '' && !/^(data:|#|mailto:)/.test(u))
    .filter((u) => { try { return new URL(u, BASE).origin === new URL(BASE).origin; } catch (e) { return false; } });
  const unique = [...new Set(refs)];
  for (const ref of unique) {
    const url = new URL(ref, BASE).toString();
    const path = new URL(url).pathname;
    const ext = (path.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
    if (ext === '.html' || path.endsWith('/')) continue;
    const res = await get(url);
    if (!res) continue;
    record(res.status === 200, `asset responds 200: ${path}`, String(res.status));
    record(mimeFor(ext).test(res.headers.get('content-type') || ''), `asset MIME is correct: ${path}`, res.headers.get('content-type') || '');
    if (/\/assets\//.test(path)) {
      record(/-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i.test(path), `asset filename is content-hashed: ${path}`);
      record(/immutable/.test(res.headers.get('cache-control') || ''), `asset is immutable-cached: ${path}`, res.headers.get('cache-control') || '', !strict('--require-cache'));
      record(!!res.headers.get('content-encoding'), `asset is compressed: ${path}`, 'no content-encoding', !strict('--require-compression'));
    }
  }
}

for (const [name, mime, cache] of [
  ['sw.js', /javascript/, true],
  ['manifest.webmanifest', /(application\/manifest\+json|application\/json)/, true]
] as const) {
  const res = await get(BASE + name);
  if (!res) continue;
  record(res.status === 200, `${name} responds 200`, String(res.status));
  record(mime.test(res.headers.get('content-type') || ''), `${name} MIME is correct`, res.headers.get('content-type') || '');
  if (cache) record(/no-cache|max-age=0/.test(res.headers.get('cache-control') || ''), `${name} is not cached`, res.headers.get('cache-control') || '', !strict('--require-cache'));
}

// The Rust core is built into public/wasm during deploy; verify its MIME when present.
const wasmUrl = BASE + 'wasm/schemarick_sim_core_bg.wasm';
const wasmRes = await get(wasmUrl);
if (wasmRes && wasmRes.status === 200) {
  record(/application\/wasm/.test(wasmRes.headers.get('content-type') || ''), '.wasm served as application/wasm', wasmRes.headers.get('content-type') || '');
  record(!!wasmRes.headers.get('content-encoding'), '.wasm is compressed', 'no content-encoding', !strict('--require-compression'));
} else {
  console.log('NOTE no ' + wasmUrl + ' (wasm not built in this target) — MIME not verified');
}

if (failures) {
  console.error(`HEALTH FAIL (${failures} issue(s)) against ${BASE}`);
  process.exit(1);
}
console.log(`HEALTH PASS against ${BASE}`);

export {};

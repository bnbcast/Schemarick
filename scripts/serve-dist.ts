#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* Minimal production static server for the self-hosted container image (hardening 0916-0919, 0921, 0928).
   Serves dist/ with:
     - application/wasm for .wasm, correct MIME types for hashed JS/CSS/SVG/JSON
     - immutable, one-year caching for hashed /assets/*; no-cache for index.html, sw.js, manifest
     - brotli (preferred) / gzip compression for text and wasm assets
     - a real CSP + security headers
     - SPA fallback to index.html, and /healthz for container health checks
   Usage: node --experimental-strip-types scripts/serve-dist.ts   (env: PORT, HOST, DIST_DIR) */
import { createServer, type OutgoingHttpHeaders } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep, relative } from 'node:path';
import { gzipSync, brotliCompressSync } from 'node:zlib';

const DIST = process.env.DIST_DIR || 'dist';
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const START = Date.now();

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://commons.wikimedia.org https://upload.wikimedia.org",
  "font-src 'self'",
  "connect-src 'self' wss:",
  "media-src 'self' blob: mediastream:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join('; ');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.map': 'application/json; charset=utf-8'
};
const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest\+json|javascript|wasm)|image\/svg)/;

function cacheControl(pathname: string): string {
  if (/\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/.test(pathname)) return 'public, max-age=31536000, immutable';
  if (pathname === '/index.html' || pathname.endsWith('/index.html') || pathname === '/sw.js' || pathname === '/manifest.webmanifest') return 'no-cache';
  // The sim-core .wasm filename is not content-hashed yet: revalidate instead of caching forever.
  if (pathname.startsWith('/wasm/') || pathname.endsWith('.wasm')) return 'no-cache';
  return 'public, max-age=3600';
}

const HSTS = 'max-age=31536000; includeSubDomains';

function securityHeaders(extra: OutgoingHttpHeaders): OutgoingHttpHeaders {
  return {
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // The hardware bridge needs serial/Bluetooth/USB and creative sketches use
    // camera/microphone; `()` would block those features for the app itself.
    'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // sim-core needs no SharedArrayBuffer; keeping COEP off lets sandboxed
    // cross-origin datasheet iframes load.
    'Cross-Origin-Embedder-Policy': 'unsafe-none',
    // Ignored on plain HTTP; honored once the TLS-terminating proxy serves HTTPS.
    'Strict-Transport-Security': HSTS,
    ...extra
  };
}

async function readFileOrNull(file: string): Promise<Buffer | null> {
  try {
    const s = await stat(file);
    if (!s.isFile()) return null;
    return await readFile(file);
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  const started = Date.now();
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' }));
      res.end('Method Not Allowed');
      return;
    }
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname: string;
    try { pathname = decodeURIComponent(url.pathname); } catch { pathname = url.pathname; }
    if (pathname === '/healthz') {
      const body = JSON.stringify({ status: 'ok', uptimeSeconds: Math.round((Date.now() - START) / 1000) });
      res.writeHead(200, securityHeaders({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }));
      res.end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    // HTTPS-only enforcement when the TLS-terminating proxy reports a plain-HTTP request.
    const forwardedProto = (String(req.headers['x-forwarded-proto'] || '').split(',')[0] ?? '').trim().toLowerCase();
    if (forwardedProto === 'http') {
      const publicOrigin = process.env.PUBLIC_ORIGIN || '';
      const host = String(req.headers.host || '');
      const hostOk = /^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(host) || /^\[[0-9a-fA-F:]+\](?::\d{1,5})?$/.test(host);
      let target: URL | null = null;
      try {
        if (publicOrigin) target = new URL(req.url || '/', publicOrigin);
        else if (hostOk) target = new URL(req.url || '/', `https://${host}`);
      } catch {
        target = null;
      }
      if (target && target.protocol === 'https:') {
        res.writeHead(301, securityHeaders({ Location: target.toString(), 'Content-Type': 'text/plain; charset=utf-8' }));
        res.end(req.method === 'HEAD' ? undefined : 'HTTPS required');
        return;
      }
    }
    // Path traversal guard: resolve inside DIST only.
    const rel = normalize(pathname).replace(/^([/\\])+/, '');
    if (rel.split(/[\\/]/).includes('..') || rel.includes('\0')) {
      res.writeHead(400, securityHeaders({ 'Content-Type': 'text/plain' }));
      res.end('Bad Request');
      return;
    }
    let file = join(DIST, rel);
    if (!file.startsWith(DIST + sep) && file !== DIST) {
      res.writeHead(400, securityHeaders({ 'Content-Type': 'text/plain' }));
      res.end('Bad Request');
      return;
    }
    let body = await readFileOrNull(file);
    if (!body && !extname(file)) {
      // SPA route: per-route static shells are preferred, then index.html.
      const shell = await readFileOrNull(join(file, 'index.html'));
      body = shell || await readFileOrNull(join(DIST, 'index.html'));
      file = shell ? join(file, 'index.html') : join(DIST, 'index.html');
    }
    if (!body) {
      const notFound = await readFileOrNull(join(DIST, '404.html'));
      const payload = notFound || Buffer.from('Not Found');
      res.writeHead(404, securityHeaders({
        'Content-Type': notFound ? MIME['.html'] : 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Content-Length': payload.length
      }));
      res.end(req.method === 'HEAD' ? undefined : payload);
      return;
    }

    const ext = extname(file).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    let payload: Buffer = body;
    // Cache policy follows the file actually served (SPA fallbacks serve index.html).
    const servedPath = '/' + relative(DIST, file).replace(/\\/g, '/');
    const headers = securityHeaders({
      'Content-Type': mime,
      'Cache-Control': cacheControl(servedPath),
      'X-Frame-Options': 'SAMEORIGIN'
    });
    const accept = String(req.headers['accept-encoding'] || '');
    if (COMPRESSIBLE.test(mime) && payload.length > 1024) {
      if (/\bbr\b/.test(accept)) {
        payload = brotliCompressSync(body);
        headers['Content-Encoding'] = 'br';
      } else if (/\bgzip\b/.test(accept)) {
        payload = gzipSync(body);
        headers['Content-Encoding'] = 'gzip';
      }
      headers['Vary'] = 'Accept-Encoding';
    }
    headers['Content-Length'] = String(payload.length);
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : payload);
    if (process.env.ACCESS_LOG) console.log(`${req.method} ${url.pathname} ${res.statusCode} ${payload.length}B ${Date.now() - started}ms`);
  } catch (e) {
    console.error('serve-dist error', e);
    res.writeHead(500, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => console.log(`serve-dist: http://${HOST}:${PORT} (dist=${DIST})`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

/* Domain 12b: production static-server header verification (0553-0555, 0593, 0599).
 * Boots scripts/serve-dist.mjs against a fixture directory and asserts the real
 * response headers and HTTPS redirect, not just the pure evaluator. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT, waitFor } from './domain18-helpers.ts';
import { evaluateSecurityHeaders } from '../scripts/check-security-headers.ts';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

interface RunningServer {
  port: number;
  child: ChildProcess;
  stop: () => Promise<void>;
}

async function startServer(env: Record<string, string> = {}): Promise<RunningServer> {
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-headers-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><html><body>ok</body></html>');
  // Minimal WASM magic header: enough to verify the served MIME type (0941).
  writeFileSync(join(dir, 'core.wasm'), Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
  const port = await freePort();
  const child = spawn(process.execPath, ['--experimental-strip-types', 'scripts/serve-dist.ts'], {
    cwd: REPO_ROOT,
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DIST_DIR: dir, ...env },
    stdio: 'ignore'
  });
  await waitFor(async () => {
    try {
      return (await fetch(`http://127.0.0.1:${port}/healthz`)).ok;
    } catch {
      return false;
    }
  }, { timeoutMs: 10_000, label: 'serve-dist healthz' });
  return {
    port,
    child,
    stop: async () => {
      child.kill();
      await waitFor(() => child.exitCode !== null || child.signalCode !== null, { timeoutMs: 5000, label: 'serve-dist exit' }).catch(() => { /* forced cleanup */ });
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

function rawGet(port: number, path: string, headers: Record<string, string>): Promise<{ status: number; headers: Record<string, string | string[] | undefined> }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port, path, method: 'GET', headers }, (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, headers: res.headers });
    });
    req.on('error', reject);
    req.end();
  });
}

test('0553-0555: production static server sends hardened response headers', async () => {
  const server = await startServer();
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    assert.equal(res.status, 200);
    const report = evaluateSecurityHeaders(res.headers);
    assert.equal(report.ok, true, report.errors.map((e) => e.message).join(' | '));

    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(res.headers.get('permissions-policy') ?? '', /serial=\(self\)/);
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.match(res.headers.get('strict-transport-security') ?? '', /max-age=31536000/);
    const csp = res.headers.get('content-security-policy') ?? '';
    assert.match(csp, /frame-ancestors 'self'/);
    assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/);
    assert.equal(/script-src[^;]*'unsafe-(?:inline|eval)'/.test(csp), false);

    // 0941: .wasm must be served as application/wasm for streaming instantiation.
    const wasm = await fetch(`http://127.0.0.1:${server.port}/core.wasm`);
    assert.equal(wasm.status, 200);
    assert.equal(wasm.headers.get('content-type'), 'application/wasm');
  } finally {
    await server.stop();
  }
});

test('0593: static server redirects proxied HTTP to HTTPS but keeps health checks reachable', async () => {
  const server = await startServer({ PUBLIC_ORIGIN: 'https://studio.example.com' });
  try {
    const redirect = await rawGet(server.port, '/c/resistor-10k', { 'x-forwarded-proto': 'http' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.location, 'https://studio.example.com/c/resistor-10k');

    const health = await rawGet(server.port, '/healthz', { 'x-forwarded-proto': 'http' });
    assert.equal(health.status, 200);
  } finally {
    await server.stop();
  }
});

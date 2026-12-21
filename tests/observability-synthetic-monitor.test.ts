import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  extractAssetUrls,
  formatProbeResults,
  normalizeBaseUrl,
  parseMonitorArgs,
  runSyntheticChecks,
  severityForFailures,
  summarizeProbeResults,
  type ProbeResult
} from '../scripts/synthetic-monitor.ts';

interface TestServer {
  url: string;
  close: () => Promise<void>;
}

async function serve(handler: (req: http.IncomingMessage, res: http.ServerResponse) => void): Promise<TestServer> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = address && typeof address === 'object' ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  };
}

function healthyHandler(req: http.IncomingMessage, res: http.ServerResponse): void {
  const path = req.url ?? '/';
  const send = (type: string, body: string): void => {
    res.setHeader('content-type', type);
    res.end(body);
  };
  if (path === '/') {
    send('text/html', '<!doctype html><html><head><title>Schemarick Studio</title><link rel="stylesheet" href="/assets/app.css"><link rel="canonical" href="https://example.com/"></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>');
  } else if (path === '/assets/app.js') {
    send('text/javascript', 'console.log(1)');
  } else if (path === '/assets/app.css') {
    send('text/css', 'body{}');
  } else if (path === '/sw.js') {
    send('text/javascript', 'self.addEventListener("install", () => {})');
  } else if (path === '/manifest.webmanifest') {
    send('application/manifest+json', '{"name":"Schemarick"}');
  } else if (path === '/wasm/schemarick_sim_core_bg.wasm') {
    res.setHeader('content-type', 'application/wasm');
    res.end(Buffer.from([0, 97, 115, 109]));
  } else {
    res.statusCode = 404;
    res.end('missing');
  }
}

test('arguments parse into a normalized monitor configuration', () => {
  assert.deepEqual(parseMonitorArgs(['https://example.com', '--json', '--timeout', '5000', '--skip-assets', '--expect-title', 'Studio']), {
    baseUrl: 'https://example.com',
    json: true,
    timeoutMs: 5000,
    checkAssets: false,
    expectTitle: 'Studio',
    help: false
  });
  assert.equal(parseMonitorArgs(['--timeout', '1']).timeoutMs, 1000);
  assert.equal(parseMonitorArgs(['--timeout', '999999']).timeoutMs, 60000);
  assert.equal(parseMonitorArgs(['--help']).help, true);
  assert.throws(() => parseMonitorArgs(['--nope']), /unknown option/);
  assert.throws(() => parseMonitorArgs(['https://a', 'https://b']), /unexpected argument/);
});

test('base URLs accept http(s) only and always end with a slash', () => {
  assert.equal(normalizeBaseUrl('https://example.com'), 'https://example.com/');
  assert.equal(normalizeBaseUrl('http://localhost:3000/studio?x=1#y'), 'http://localhost:3000/studio/');
  assert.equal(normalizeBaseUrl('ftp://example.com'), null);
  assert.equal(normalizeBaseUrl('not a url'), null);
});

test('asset extraction keeps same-origin references, deduplicated, and skips non-assets', () => {
  const html = `
    <link rel="stylesheet" href="/assets/app.css">
    <script src="/assets/app.js"></script>
    <script src="/assets/app.js"></script>
    <a href="https://other.example/x">external</a>
    <a href="#frag">frag</a>
    <img src="data:image/png;base64,AA">
    <a href="/docs/page.html">html</a>
    <a href="/studio/">route</a>
    <img src="logo.png">`;
  assert.deepEqual(extractAssetUrls(html, 'https://example.com/app/'), [
    'https://example.com/assets/app.css',
    'https://example.com/assets/app.js',
    'https://example.com/app/logo.png'
  ]);
  assert.deepEqual(extractAssetUrls('<p>none</p>', 'https://example.com/'), []);
});

test('alert severity follows consecutive failures, with export always SEV-1', () => {
  assert.equal(severityForFailures(0), 'none');
  assert.equal(severityForFailures(1), 'SEV-3');
  assert.equal(severityForFailures(2), 'SEV-2');
  assert.equal(severityForFailures(5), 'SEV-2');
  assert.equal(severityForFailures(1, { exportProbe: true }), 'SEV-1');
  assert.equal(severityForFailures(Number.NaN), 'none');
});

test('run summaries and output formats escalate real failures', () => {
  const pass: ProbeResult = { id: 'availability', state: 'pass', detail: 'ok', durationMs: 3 };
  assert.deepEqual(summarizeProbeResults([pass]), { ok: true, passes: 1, warnings: 0, failures: 0, severity: 'none' });
  assert.equal(summarizeProbeResults([{ ...pass, state: 'fail' }]).severity, 'SEV-3');
  assert.equal(summarizeProbeResults([{ ...pass, state: 'fail' }, { ...pass, id: 'assets', state: 'fail' }]).severity, 'SEV-2');
  assert.equal(summarizeProbeResults([{ ...pass, id: 'export.gerber', state: 'fail' }]).severity, 'SEV-1');

  const text = formatProbeResults([pass]);
  assert.match(text, /PASS availability/);
  assert.match(text, /MONITOR PASS/);
  const json = JSON.parse(formatProbeResults([pass], true)) as { schema: string; summary: { ok: boolean } };
  assert.equal(json.schema, 'schemarick.synthetic-monitor/v1');
  assert.equal(json.summary.ok, true);
});

test('a healthy origin passes availability, shell, assets, service worker, manifest, and wasm', async () => {
  const server = await serve(healthyHandler);
  try {
    const results = await runSyntheticChecks({ baseUrl: server.url });
    const summary = summarizeProbeResults(results);
    assert.equal(summary.ok, true, formatProbeResults(results));
    assert.equal(results.find((result) => result.id === 'availability')?.state, 'pass');
    assert.equal(results.find((result) => result.id === 'studio-shell')?.state, 'pass');
    assert.deepEqual(results.filter((result) => result.id.startsWith('asset:')).map((result) => result.state), ['pass', 'pass']);
    assert.equal(results.find((result) => result.id === 'service-worker')?.state, 'pass');
    assert.equal(results.find((result) => result.id === 'manifest')?.state, 'pass');
    assert.equal(results.find((result) => result.id === 'wasm')?.state, 'pass');
  } finally {
    await server.close();
  }
});

test('--skip-assets omits asset probes', async () => {
  const server = await serve(healthyHandler);
  try {
    const results = await runSyntheticChecks({ baseUrl: server.url, checkAssets: false });
    assert.equal(results.some((result) => result.id.startsWith('asset:')), false);
    assert.equal(summarizeProbeResults(results).ok, true);
  } finally {
    await server.close();
  }
});

test('a broken origin fails availability and escalates; a missing asset fails its probe', async () => {
  const down = await serve((_req, res) => {
    res.statusCode = 500;
    res.end('boom');
  });
  try {
    const results = await runSyntheticChecks({ baseUrl: down.url });
    const summary = summarizeProbeResults(results);
    assert.equal(summary.ok, false);
    assert.equal(summary.severity, 'SEV-2');
    assert.match(formatProbeResults(results), /MONITOR FAIL/);
  } finally {
    await down.close();
  }

  const brokenAsset = await serve((req, res) => {
    if ((req.url ?? '/') === '/assets/app.js') {
      res.statusCode = 404;
      res.end('gone');
      return;
    }
    healthyHandler(req, res);
  });
  try {
    const results = await runSyntheticChecks({ baseUrl: brokenAsset.url });
    assert.equal(results.find((result) => result.id === 'asset:/assets/app.js')?.state, 'fail');
    assert.equal(summarizeProbeResults(results).ok, false);
  } finally {
    await brokenAsset.close();
  }
});

test('a wrong title marker fails the availability probe', async () => {
  const server = await serve((_req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end('<html><body><div id="root"></div><script src="/x.js"></script></body></html>');
  });
  try {
    const results = await runSyntheticChecks({ baseUrl: server.url, checkAssets: false });
    assert.equal(results.find((result) => result.id === 'availability')?.state, 'fail');
    assert.match(results.find((result) => result.id === 'availability')?.detail ?? '', /does not contain/);
  } finally {
    await server.close();
  }
});

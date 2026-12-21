/* Synthetic uptime + end-to-end shell probes for a deployed Studio origin
   (hardening 0993).

   Checks (HTTP only, no browser dependency):
     - availability: 200 + text/html + expected title marker
     - studio-shell: #root and a module script are present (boot precondition)
     - assets: every same-origin script/style/asset referenced by index.html
       responds 200 with a non-empty body
     - service-worker / manifest: present and well-formed (missing = warn)
     - wasm: solver binary responds with application/wasm (missing = warn)

   Usage:
     node --experimental-strip-types scripts/synthetic-monitor.ts <base-url>
       [--json] [--timeout <ms>] [--skip-assets] [--expect-title <text>]

   Exit codes: 0 all probes pass (warnings allowed), 1 a probe failed, 2 usage.

   This script does not schedule itself. Run it from cron, GitHub Actions, or an
   uptime service for 24/7 coverage; the alert thresholds live in
   docs/sre/SYNTHETIC-MONITORING.md. */
import { pathToFileURL } from 'node:url';

export type ProbeState = 'pass' | 'warn' | 'fail';

export interface ProbeResult {
  id: string;
  state: ProbeState;
  detail: string;
  durationMs: number;
  url?: string;
}

export interface ResponseLike {
  ok: boolean;
  status: number;
  headers?: { get(name: string): string | null };
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal; redirect?: 'follow' }
) => Promise<ResponseLike>;

export interface MonitorOptions {
  baseUrl: string;
  timeoutMs?: number;
  expectTitle?: string;
  checkAssets?: boolean;
}

export interface MonitorDeps {
  fetchImpl?: FetchLike;
}

export type MonitorSeverity = 'none' | 'SEV-3' | 'SEV-2' | 'SEV-1';

export interface MonitorSummary {
  ok: boolean;
  passes: number;
  warnings: number;
  failures: number;
  severity: MonitorSeverity;
}

export interface MonitorArgs {
  baseUrl: string | null;
  json: boolean;
  timeoutMs: number;
  checkAssets: boolean;
  expectTitle: string;
  help: boolean;
}

interface FetchTextResult {
  ok: boolean;
  status: number;
  contentType: string;
  body: string;
  error?: string;
}

function defaultFetch(): FetchLike | null {
  return typeof fetch === 'function' ? (fetch as unknown as FetchLike) : null;
}

function clampTimeout(value: number): number {
  if (!Number.isFinite(value)) return 10000;
  return Math.min(60000, Math.max(1000, Math.round(value)));
}

/** Normalize a user-supplied origin; http(s) only, always trailing slash. */
export function normalizeBaseUrl(value: string): string | null {
  try {
    const url = new URL(String(value ?? '').trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    url.search = '';
    const text = url.toString();
    return text.endsWith('/') ? text : text + '/';
  } catch {
    return null;
  }
}

export function parseMonitorArgs(argv: readonly string[]): MonitorArgs {
  const args: MonitorArgs = {
    baseUrl: null,
    json: false,
    timeoutMs: 10000,
    checkAssets: true,
    expectTitle: 'Schemarick',
    help: false
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--json') args.json = true;
    else if (arg === '--skip-assets') args.checkAssets = false;
    else if (arg === '--timeout') args.timeoutMs = clampTimeout(Number(argv[++i]));
    else if (arg === '--expect-title') args.expectTitle = String(argv[++i] ?? args.expectTitle);
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
    else if (args.baseUrl === null) args.baseUrl = arg;
    else throw new Error(`unexpected argument ${arg}`);
  }
  return args;
}

/** Same-origin script/style/asset URLs referenced by an HTML document, deduplicated. */
export function extractAssetUrls(html: string, baseUrl: string): string[] {
  let origin = '';
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    return [];
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const match of String(html).matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = (match[1] ?? '').trim();
    if (!ref || /^(data:|#|mailto:|javascript:|blob:)/i.test(ref)) continue;
    let url: URL;
    try {
      url = new URL(ref, baseUrl);
    } catch {
      continue;
    }
    if (url.origin !== origin) continue;
    if (url.pathname.endsWith('.html') || url.pathname.endsWith('/')) continue;
    const key = url.toString();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** Alert severity from consecutive failures (docs/sre/SYNTHETIC-MONITORING.md). */
export function severityForFailures(consecutiveFailures: number, options: { exportProbe?: boolean } = {}): MonitorSeverity {
  const count = Number.isFinite(consecutiveFailures) ? Math.max(0, Math.floor(consecutiveFailures)) : 0;
  if (options.exportProbe && count > 0) return 'SEV-1';
  if (count === 0) return 'none';
  if (count === 1) return 'SEV-3';
  return 'SEV-2';
}

/** Aggregate a single run; two or more failures escalate to SEV-2, export to SEV-1. */
export function summarizeProbeResults(results: readonly ProbeResult[]): MonitorSummary {
  const passes = results.filter((result) => result.state === 'pass').length;
  const warnings = results.filter((result) => result.state === 'warn').length;
  const failures = results.filter((result) => result.state === 'fail');
  let severity: MonitorSeverity = 'none';
  if (failures.some((failure) => failure.id.startsWith('export'))) severity = 'SEV-1';
  else if (failures.length >= 2) severity = 'SEV-2';
  else if (failures.length === 1) severity = 'SEV-3';
  return { ok: failures.length === 0, passes, warnings, failures: failures.length, severity };
}

export function formatProbeResults(results: readonly ProbeResult[], json = false): string {
  const summary = summarizeProbeResults(results);
  if (json) {
    return JSON.stringify({ schema: 'schemarick.synthetic-monitor/v1', generatedAt: new Date().toISOString(), summary, results }, null, 2);
  }
  const lines = results.map((result) => {
    const label = result.state.toUpperCase().padEnd(4);
    const detail = result.detail ? ` - ${result.detail}` : '';
    const ms = result.durationMs >= 0 ? ` (${result.durationMs} ms)` : '';
    return `${label} ${result.id}${detail}${ms}`;
  });
  lines.push('', summary.ok ? `MONITOR PASS (${summary.passes} pass, ${summary.warnings} warn)` : `MONITOR FAIL (${summary.failures} fail, severity ${summary.severity})`);
  return lines.join('\n');
}

async function fetchText(url: string, fetchImpl: FetchLike, timeoutMs: number): Promise<FetchTextResult> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetchImpl(url, controller ? { signal: controller.signal, redirect: 'follow' } : { redirect: 'follow' });
    const body = await response.text();
    return {
      ok: response.ok,
      status: response.status,
      contentType: response.headers?.get('content-type') ?? '',
      body
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      contentType: '',
      body: '',
      error: error instanceof Error ? error.message : String(error)
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function timed(
  id: string,
  url: string | undefined,
  run: () => Promise<{ state: ProbeState; detail: string }>
): Promise<ProbeResult> {
  const started = Date.now();
  try {
    const outcome = await run();
    return { id, ...outcome, durationMs: Date.now() - started, ...(url ? { url } : {}) };
  } catch (error) {
    return {
      id,
      state: 'fail',
      detail: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
      ...(url ? { url } : {})
    };
  }
}

/** Run every probe against a deployed origin. Throws only on invalid configuration. */
export async function runSyntheticChecks(options: MonitorOptions, deps: MonitorDeps = {}): Promise<ProbeResult[]> {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  if (!baseUrl) throw new Error(`invalid base URL "${options.baseUrl}"`);
  const fetchImpl = deps.fetchImpl ?? defaultFetch();
  if (!fetchImpl) throw new Error('no fetch implementation available');
  const timeoutMs = clampTimeout(options.timeoutMs ?? 10000);
  const expectTitle = options.expectTitle ?? 'Schemarick';
  const results: ProbeResult[] = [];

  const index = await fetchText(baseUrl, fetchImpl, timeoutMs);
  results.push(
    await timed('availability', baseUrl, async () => {
      if (index.error) return { state: 'fail', detail: `fetch failed: ${index.error}` };
      if (index.status !== 200) return { state: 'fail', detail: `HTTP ${index.status}` };
      if (!/text\/html/i.test(index.contentType)) return { state: 'warn', detail: `unexpected content-type ${index.contentType || '(none)'}` };
      if (!index.body.includes(expectTitle)) return { state: 'fail', detail: `HTML does not contain "${expectTitle}"` };
      return { state: 'pass', detail: `HTTP 200, "${expectTitle}" marker present` };
    })
  );

  if (index.status === 200) {
    results.push(
      await timed('studio-shell', baseUrl, async () => {
        const hasRoot = /id=["']root["']/.test(index.body);
        const hasScript = /<script[^>]+src=/i.test(index.body);
        if (hasRoot && hasScript) return { state: 'pass', detail: '#root and a script entry are present' };
        return { state: 'fail', detail: `missing ${[!hasRoot ? '#root' : '', !hasScript ? 'script entry' : ''].filter(Boolean).join(' and ')}` };
      })
    );
  }

  if (options.checkAssets !== false && index.status === 200) {
    const assets = extractAssetUrls(index.body, baseUrl);
    if (!assets.length) {
      results.push({ id: 'assets', state: 'warn', detail: 'no same-origin assets referenced', durationMs: 0 });
    }
    for (const asset of assets.slice(0, 50)) {
      const path = new URL(asset).pathname;
      results.push(
        await timed(`asset:${path}`, asset, async () => {
          const response = await fetchText(asset, fetchImpl, timeoutMs);
          if (response.error) return { state: 'fail', detail: `fetch failed: ${response.error}` };
          if (response.status !== 200) return { state: 'fail', detail: `HTTP ${response.status}` };
          if (!response.body.length) return { state: 'fail', detail: 'empty body' };
          return { state: 'pass', detail: `${response.body.length} bytes` };
        })
      );
    }
    if (assets.length > 50) results.push({ id: 'assets:truncated', state: 'warn', detail: `${assets.length - 50} more assets not probed`, durationMs: 0 });
  }

  results.push(
    await timed('service-worker', baseUrl + 'sw.js', async () => {
      const response = await fetchText(baseUrl + 'sw.js', fetchImpl, timeoutMs);
      if (response.status === 404) return { state: 'warn', detail: 'no service worker (offline cache disabled)' };
      if (response.status !== 200) return { state: 'fail', detail: `HTTP ${response.status}` };
      if (!/javascript/i.test(response.contentType)) return { state: 'warn', detail: `unexpected content-type ${response.contentType || '(none)'}` };
      return { state: 'pass', detail: 'service worker served' };
    })
  );

  results.push(
    await timed('manifest', baseUrl + 'manifest.webmanifest', async () => {
      const response = await fetchText(baseUrl + 'manifest.webmanifest', fetchImpl, timeoutMs);
      if (response.status === 404) return { state: 'warn', detail: 'no web app manifest' };
      if (response.status !== 200) return { state: 'fail', detail: `HTTP ${response.status}` };
      try {
        JSON.parse(response.body);
        return { state: 'pass', detail: 'manifest is valid JSON' };
      } catch {
        return { state: 'fail', detail: 'manifest is not valid JSON' };
      }
    })
  );

  results.push(
    await timed('wasm', baseUrl + 'wasm/schemarick_sim_core_bg.wasm', async () => {
      const response = await fetchText(baseUrl + 'wasm/schemarick_sim_core_bg.wasm', fetchImpl, timeoutMs);
      if (response.status === 404) return { state: 'warn', detail: 'solver WASM not built in this target (JS fallback)' };
      if (response.status !== 200) return { state: 'fail', detail: `HTTP ${response.status}` };
      if (!/application\/wasm/i.test(response.contentType)) return { state: 'warn', detail: `unexpected content-type ${response.contentType || '(none)'}` };
      return { state: 'pass', detail: 'solver WASM served' };
    })
  );

  return results;
}

async function main(argv: readonly string[]): Promise<number> {
  let args: MonitorArgs;
  try {
    args = parseMonitorArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (args.help || !args.baseUrl) {
    console.error('usage: synthetic-monitor.ts <base-url> [--json] [--timeout <ms>] [--skip-assets] [--expect-title <text>]');
    return args.help ? 0 : 2;
  }
  const baseUrl = normalizeBaseUrl(args.baseUrl);
  if (!baseUrl) {
    console.error(`invalid base URL: ${args.baseUrl}`);
    return 2;
  }
  const results = await runSyntheticChecks({
    baseUrl,
    timeoutMs: args.timeoutMs,
    expectTitle: args.expectTitle,
    checkAssets: args.checkAssets
  });
  console.log(formatProbeResults(results, args.json));
  return summarizeProbeResults(results).ok ? 0 : 1;
}

const invokedDirectly = (() => {
  try {
    const entry = process.argv[1];
    return !!entry && import.meta.url === pathToFileURL(entry).href;
  } catch {
    return false;
  }
})();

if (invokedDirectly) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}

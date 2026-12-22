// SPDX-License-Identifier: MIT
/* Domain 2 (0086): async I/O forwards an AbortSignal.
 *
 * Every network fetch in src must receive a signal so unmounted views and
 * cancelled imports can stop the request; the interop worker client must
 * cancel pending requests on abort.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInteropWorkerClient, type WorkerLike } from '../src/studio/interop-worker.ts';
import { buildInteropParseHandlers } from '../src/studio/interop-parse.worker.ts';

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

/** Text of each `fetch(...)` call, with nested parentheses balanced. */
export function fetchCalls(source: string): string[] {
  const calls: string[] = [];
  for (let start = source.indexOf('fetch('); start >= 0; start = source.indexOf('fetch(', start + 1)) {
    let depth = 0;
    let end = start + 'fetch'.length;
    for (; end < source.length; end++) {
      const ch = source[end];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) break;
      }
    }
    calls.push(source.slice(start, end + 1));
  }
  return calls;
}

test('0086 scanner extracts whole fetch calls', () => {
  const calls = fetchCalls("const a = await fetch(url, { signal }); const b = fetch(ok(url) ? u : v);");
  assert.equal(calls.length, 2);
  assert.match(calls[0] ?? '', /signal/);
  assert.match(calls[1] ?? '', /^fetch\(ok\(url\) \? u : v\)$/);
});

test('0086 every fetch in src forwards an AbortSignal', () => {
  const offenders: string[] = [];
  for (const file of walk('src').filter((f) => /\.(ts|tsx)$/.test(f) && f.replace(/\\/g, '/') !== 'src/sw.ts')) {
    const source = readFileSync(file, 'utf8');
    for (const call of fetchCalls(source)) {
      if (!/\bsignal\b/.test(call)) offenders.push(`${file.replace(/\\/g, '/')}: ${call.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.deepEqual(offenders, [], 'pass { signal } to fetch:\n' + offenders.join('\n'));
});

const silentWorker: WorkerLike = { onmessage: null, postMessage: () => {}, terminate: () => {} };

test('0086 worker client cancels a pending request on abort', async () => {
  const client = createInteropWorkerClient({
    spawn: () => silentWorker,
    fallbackHandlers: buildInteropParseHandlers(),
    timeoutMs: 60_000
  });
  const controller = new AbortController();
  const pending = client.run('kicad', { text: '(kicad_pcb)' }, 50 * 1024 * 1024, controller.signal);
  controller.abort();
  const response = await pending;
  assert.equal(response.ok, false);
  assert.match(response.error ?? '', /aborted/);
  client.dispose();
});

test('0086 an already-aborted signal never starts the request', async () => {
  let posted = 0;
  const worker: WorkerLike = { onmessage: null, postMessage: () => { posted++; }, terminate: () => {} };
  const client = createInteropWorkerClient({ spawn: () => worker, fallbackHandlers: buildInteropParseHandlers(), timeoutMs: 1000 });
  const controller = new AbortController();
  controller.abort();
  const response = await client.run('kicad', { text: '(kicad_pcb)' }, 50 * 1024 * 1024, controller.signal);
  assert.equal(response.ok, false);
  assert.match(response.error ?? '', /aborted/);
  assert.equal(posted, 0);
  client.dispose();
});

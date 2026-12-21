// SPDX-License-Identifier: MIT
/* Domain 2 (0084): the interop worker postMessage protocol is versioned and
 * validated on both ends (request vs response discriminated envelopes). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTEROP_WORKER_PROTOCOL_VERSION,
  createInteropWorkerClient,
  createInteropWorkerHandler,
  decodeWorkerMessage,
  encodeWorkerMessage,
  validateWorkerMessage,
  type InteropWorkerRequest,
  type InteropWorkerResponse,
  type WorkerLike
} from '../src/studio/interop-worker.ts';
import { buildInteropParseHandlers } from '../src/studio/interop-parse.worker.ts';

test('0084 encode stamps the protocol version and decode accepts it', () => {
  const encoded = encodeWorkerMessage({ id: 7, kind: 'parse', payload: [1, 2] });
  assert.deepEqual(encoded.errors, []);
  assert.equal((JSON.parse(encoded.json) as { v: number }).v, INTEROP_WORKER_PROTOCOL_VERSION);
  const decoded = decodeWorkerMessage(encoded.json);
  assert.deepEqual(decoded.errors, []);
  assert.equal((decoded.message as InteropWorkerRequest).kind, 'parse');

  const response: InteropWorkerResponse = { v: INTEROP_WORKER_PROTOCOL_VERSION, id: 7, ok: true, result: 1, durationMs: 2 };
  assert.deepEqual(decodeWorkerMessage(encodeWorkerMessage(response).json).errors, []);
});

test('0084 decode rejects missing, stale and malformed versions', () => {
  for (const bad of [
    '{"id":1,"kind":"parse"}',
    '{"v":0,"id":1,"kind":"parse"}',
    '{"v":"1","id":1,"ok":true,"durationMs":0}',
    '{"v":1,"id":"1","ok":true,"durationMs":0}',
    '{"v":1,"id":1}',
    '[]',
    'null',
    'not json'
  ]) {
    const decoded = decodeWorkerMessage(bad);
    assert.equal(decoded.message, null, bad);
    assert.ok(decoded.errors.length > 0, bad);
  }
  assert.match(decodeWorkerMessage('{"id":1,"kind":"parse"}').errors.join(' '), /protocol version/);
});

test('0084 request and response envelopes are discriminated', () => {
  const request = validateWorkerMessage({ v: 1, id: 1, kind: 'dxf', payload: 'x' });
  assert.deepEqual(request.errors, []);
  assert.equal(typeof (request.message as InteropWorkerRequest).kind, 'string');

  const response = validateWorkerMessage({ v: 1, id: 1, ok: false, error: 'boom', durationMs: 3 });
  assert.deepEqual(response.errors, []);
  assert.equal(typeof (response.message as InteropWorkerResponse).ok, 'boolean');
});

test('0084 worker client posts versioned requests and rejects unversioned replies', async () => {
  const handlers = buildInteropParseHandlers();
  const posted: InteropWorkerRequest[] = [];
  const worker: WorkerLike = {
    onmessage: null,
    postMessage(message: unknown) {
      posted.push(message as InteropWorkerRequest);
      /* Reply with a stale envelope (no version): the client must reject it. */
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ id: (message as InteropWorkerRequest).id, ok: true, result: 'x', durationMs: 0 }) }));
    },
    terminate: () => {}
  };
  const client = createInteropWorkerClient({ spawn: () => worker, fallbackHandlers: handlers, timeoutMs: 5000 });
  const result = await client.run('kicad', { text: '(kicad_pcb)' }, 50 * 1024 * 1024);
  assert.equal(result.ok, false);
  assert.match(result.error ?? '', /protocol version/);
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.v, INTEROP_WORKER_PROTOCOL_VERSION);
  client.dispose();
});

test('0084 worker handler responses carry the version', () => {
  const handle = createInteropWorkerHandler({ echo: (payload) => payload });
  const ok = handle.handle({ id: 3, kind: 'echo', payload: 42 });
  assert.equal(ok.v, INTEROP_WORKER_PROTOCOL_VERSION);
  assert.equal(ok.ok, true);
  const unknown = handle.handle({ id: 4, kind: 'nope' });
  assert.equal(unknown.v, INTEROP_WORKER_PROTOCOL_VERSION);
  assert.equal(unknown.ok, false);
});

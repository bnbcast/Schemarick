/* Domain 18: dedicated sim-core Web Worker with transferable buffers and
 * crash recovery (hardening 0137/0138). SPDX-License-Identifier: MIT
 * The protocol and client run against
 * fake workers under Node; the worker entry is exercised through its exported
 * bootstrap with a fake scope and module. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SIM_CORE_WORKER_DEFAULT_TIMEOUT_MS,
  SIM_CORE_WORKER_PROTOCOL_VERSION,
  createSimCoreWorkerClient,
  createSimCoreWorkerHandler,
  decodeSolveRequest,
  encodeSolveRequest,
  spawnSimCoreWorker,
  type DecodedSolveRequest,
  type EncodedSolve,
  type RejectedSolveRequest,
  type SimCoreLastKnownGood,
  type SimCoreWorkerClientOptions,
  type SimCoreWorkerFailure,
  type SimCoreWorkerLike,
  type SimCoreWorkerRequest,
  type SimCoreWorkerResponse,
  type SimCoreWorkerSuccess
} from '../src/wasm/sim-core-worker.ts';
import { startSimCoreWorker, wasmModuleSolver, type SimCoreWorkerScope } from '../src/wasm/sim-core.worker.ts';
import { REPO_ROOT } from './domain18-helpers.ts';

const EDGES = [
  { a: 0, b: 1, ohms: 1000 },
  { a: 1, b: 2, ohms: 1000 }
];
const FIXED = new Map<number, number>([[0, 10]]);

function fakeSolver(nCount: number, _a: Uint32Array, _b: Uint32Array, _o: Float64Array, _fi: Uint32Array, fv: Float64Array): Float64Array {
  const out = new Float64Array(nCount);
  const source = fv[0] ?? 0;
  for (let i = 0; i < nCount; i++) out[i] = i === 0 ? source : i === nCount - 1 ? 0 : source / 2;
  return out;
}

class FakeWorker implements SimCoreWorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  terminated = false;
  posted: Array<{ message: SimCoreWorkerRequest; transfer: Transferable[] }> = [];
  readonly handle = createSimCoreWorkerHandler(fakeSolver);

  postMessage(message: unknown, transfer: Transferable[] = []): void {
    this.posted.push({ message: message as SimCoreWorkerRequest, transfer });
    if (this.terminated) return;
    queueMicrotask(() => {
      const response = this.handle(message);
      this.onmessage?.({ data: response.message });
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  crash(message = 'worker blew up'): void {
    this.onerror?.({ message });
  }
}

test('0137 worker protocol validates inputs and returns transferable buffers', () => {
  assert.equal(SIM_CORE_WORKER_DEFAULT_TIMEOUT_MS, 30_000);
  const encoded: EncodedSolve = encodeSolveRequest(1, 3, EDGES, FIXED);
  assert.equal(encoded.message.v, SIM_CORE_WORKER_PROTOCOL_VERSION);
  assert.equal(encoded.transfer.length, 5, 'every typed-array payload is transferred');
  assert.equal(new Set(encoded.transfer).size, 5, 'transfer list has distinct buffers');
  assert.ok(encoded.message.edgeA instanceof ArrayBuffer);
  assert.equal(encoded.message.edgeA.byteLength, 2 * 4);
  assert.equal(encoded.message.edgeOhms.byteLength, 2 * 8);
  assert.equal(encoded.message.fixedVal.byteLength, 8);

  const decoded: DecodedSolveRequest | RejectedSolveRequest = decodeSolveRequest(encoded.message);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.nCount, 3);
    assert.deepEqual(Array.from(decoded.edgeA), [0, 1]);
    assert.deepEqual(Array.from(decoded.edgeB), [1, 2]);
    assert.deepEqual(Array.from(decoded.edgeOhms), [1000, 1000]);
    assert.deepEqual(Array.from(decoded.fixedIdx), [0]);
    assert.deepEqual(Array.from(decoded.fixedVal), [10]);
  }

  assert.throws(() => encodeSolveRequest(0, 3, EDGES, FIXED), /positive integer/);
  assert.throws(() => encodeSolveRequest(1, 3, [{ a: 0, b: 9, ohms: 1 }], FIXED), /outside/);
  assert.throws(() => encodeSolveRequest(1, 3, [{ a: 0, b: 1, ohms: Number.NaN }], FIXED), /non-finite/);
  assert.throws(() => encodeSolveRequest(1, 3, EDGES, new Map([[0, Number.POSITIVE_INFINITY]])), /non-finite/);

  assert.equal(decodeSolveRequest(null).ok, false);
  assert.equal(decodeSolveRequest({ ...encoded.message, v: 99 }).ok, false);
  assert.equal(decodeSolveRequest({ ...encoded.message, kind: 'other' }).ok, false);
  assert.equal(decodeSolveRequest({ ...encoded.message, id: -1 }).ok, false);
  assert.equal(decodeSolveRequest({ ...encoded.message, edgeB: 'nope' }).ok, false);
  const misaligned = decodeSolveRequest({ ...encoded.message, edgeB: new ArrayBuffer(9) });
  assert.equal(misaligned.ok, false);
  if (!misaligned.ok) assert.match(misaligned.error, /misaligned/);
  assert.equal(decodeSolveRequest({ ...encoded.message, edgeB: new ArrayBuffer(12) }).ok, false, 'mismatched edge lengths');
});

test('0137 worker handler solves in the worker and transfers the result back', () => {
  const handle = createSimCoreWorkerHandler(fakeSolver);
  const encoded = encodeSolveRequest(7, 3, EDGES, FIXED);
  const response = handle(encoded.message);
  assert.equal(response.message.v, SIM_CORE_WORKER_PROTOCOL_VERSION);
  assert.equal(response.message.id, 7);
  assert.equal(response.message.ok, true);
  if (response.message.ok) {
    const success: SimCoreWorkerSuccess = response.message;
    assert.deepEqual(Array.from(new Float64Array(success.result)), [10, 5, 0]);
    assert.equal(response.transfer.length, 1);
    assert.equal(response.transfer[0], success.result);
  }

  const bad = handle({ v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: 3, kind: 'nope' });
  assert.equal(bad.message.ok, false);
  assert.equal(bad.message.id, 3);

  const throwing = createSimCoreWorkerHandler(() => { throw new Error('singular matrix'); });
  const failed = throwing(encoded.message);
  assert.equal(failed.message.ok, false);
  if (!failed.message.ok) {
    const failure: SimCoreWorkerFailure = failed.message;
    assert.match(failure.error, /singular matrix/);
  }
});

test('0137 worker client transfers request buffers and resolves worker results', async () => {
  const workers: FakeWorker[] = [];
  const options: SimCoreWorkerClientOptions = {
    spawn: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    timeoutMs: 2000
  };
  const client = createSimCoreWorkerClient(options);
  try {
    const result = await client.solve(3, EDGES, FIXED);
    assert.deepEqual(Array.from(result), [10, 5, 0]);
    assert.equal(workers.length, 1);
    const posted = workers[0]?.posted[0];
    assert.ok(posted);
    assert.equal(posted.transfer.length, 5, 'client transfers the five input ArrayBuffers');
    assert.equal((posted.message as { kind: string }).kind, 'solve');
    const lkg: SimCoreLastKnownGood | null = client.lastKnownGood();
    assert.equal(lkg?.nCount, 3);
    assert.deepEqual(Array.from(lkg?.result ?? []), [10, 5, 0]);
    assert.equal(client.lastKnownGood()?.nCount, 3);
    assert.equal(client.usesWorker, true, 'a live worker serves the solve');
    assert.equal(client.restartCount, 0);
    assert.equal(client.crashCount, 0);

    await assert.rejects(client.solve(0, [], new Map()), /positive integer/);
    assert.equal(workers[0]?.posted.length, 1, 'invalid input is rejected before posting to the worker');
  } finally {
    client.dispose();
  }
  assert.equal(client.usesWorker, false, 'disposed client has no live worker');
  await assert.rejects(client.solve(3, EDGES, FIXED), /disposed/);
});

test('0137 worker client falls back to the in-process solver when no worker can spawn', async () => {
  const client = createSimCoreWorkerClient({
    spawn: () => null,
    fallbackSolve: (n, edges, fixed) => {
      assert.equal(n, 3);
      assert.equal(edges.length, 2);
      assert.equal(fixed.get(0), 10);
      return Float64Array.from([10, 5, 0]);
    }
  });
  const result = await client.solve(3, EDGES, FIXED);
  assert.deepEqual(Array.from(result), [10, 5, 0]);
  assert.equal(client.usesWorker, false, 'fallback execution is not reported as off-thread');
  assert.equal(client.lastKnownGood(), null, 'fallback results do not claim worker state');
  client.dispose();

  const noFallback = createSimCoreWorkerClient({ spawn: () => null });
  await assert.rejects(noFallback.solve(3, EDGES, FIXED), /Web Workers are unavailable/);
  noFallback.dispose();

  let crashes = 0;
  const throwingSpawn = createSimCoreWorkerClient({
    spawn: () => { throw new Error('CSP blocked worker'); },
    onCrash: () => { crashes++; },
    fallbackSolve: () => Float64Array.from([1, 2, 3])
  });
  assert.deepEqual(Array.from(await throwingSpawn.solve(3, EDGES, FIXED)), [1, 2, 3]);
  assert.equal(crashes, 1, 'spawn failure is reported through onCrash');
  throwingSpawn.dispose();
});

test('0138 onerror terminates, restarts, replays pending solves, and keeps last-known-good state', async () => {
  const workers: FakeWorker[] = [];
  const crashEvents: Array<{ reason: string; restarts: number; willRestart: boolean }> = [];
  const client = createSimCoreWorkerClient({
    spawn: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    timeoutMs: 2000,
    maxRestarts: 2,
    onCrash: (info) => crashEvents.push(info)
  });
  try {
    const first = await client.solve(3, EDGES, FIXED);
    assert.deepEqual(Array.from(first), [10, 5, 0]);
    assert.equal(workers.length, 1);

    // Crash while idle: the worker is restarted eagerly, preserving last-known-good.
    workers[0]?.crash('idle segfault');
    assert.equal(workers[0]?.terminated, true);
    assert.equal(workers.length, 2, 'a replacement worker is spawned automatically');
    assert.equal(client.restartCount, 1);
    assert.equal(client.crashCount, 1);
    assert.deepEqual(crashEvents.at(-1), { reason: 'idle segfault', restarts: 0, willRestart: true });
    const lkg: SimCoreLastKnownGood | null = client.lastKnownGood();
    assert.equal(lkg?.nCount, 3);
    assert.deepEqual(Array.from(lkg?.result ?? []), [10, 5, 0]);
    lkg?.result.fill(999);
    assert.deepEqual(Array.from(client.lastKnownGood()?.result ?? []), [10, 5, 0], 'last-known-good snapshot cannot be mutated by callers');

    // Crash while a solve is in flight: the pending request is replayed on the replacement.
    const active = workers[1];
    assert.ok(active);
    active.postMessage = (_message: unknown, transfer: Transferable[] = []) => {
      active.terminated = true;
      void transfer;
      active.crash('in-flight segfault');
    };
    const inflight = client.solve(3, EDGES, FIXED);
    assert.equal(workers.length, 3, 'second crash spawned another replacement');
    assert.equal(client.restartCount, 2);
    assert.equal(client.crashCount, 2);
    assert.deepEqual(Array.from(await inflight), [10, 5, 0]);

    // Restart budget exhausted: the next crash rejects pending work instead of looping.
    const lastWorker = workers[2];
    assert.ok(lastWorker);
    lastWorker.postMessage = () => { /* hold the request open until the crash */ };
    const exhausted = client.solve(3, EDGES, FIXED);
    lastWorker.crash('third crash');
    await assert.rejects(exhausted, /crashed/);
    assert.equal(client.restartCount, 2, 'restart budget is respected');
    assert.deepEqual(crashEvents.at(-1), { reason: 'third crash', restarts: 2, willRestart: false });
  } finally {
    client.dispose();
  }
});

test('0138 worker timeout rejects without leaking pending state and dispose terminates', async () => {
  const workers: FakeWorker[] = [];
  const client = createSimCoreWorkerClient({
    spawn: () => {
      const worker = new FakeWorker();
      worker.postMessage = () => { /* never replies */ };
      workers.push(worker);
      return worker;
    },
    timeoutMs: 20
  });
  await assert.rejects(client.solve(3, EDGES, FIXED), /timed out/);
  client.dispose();
  assert.equal(workers[0]?.terminated, true);
});

test('0137 worker entry boots from a fake scope, queues early messages, and adapts the WASM module', async () => {
  const posted: Array<{ message: unknown; transfer: Transferable[] }> = [];
  const scope: SimCoreWorkerScope = {
    onmessage: null,
    postMessage(message, transfer = []) { posted.push({ message, transfer }); }
  };
  let resolveLoad!: (mod: { solve_nodal_wasm: typeof fakeSolver } | null) => void;
  const loading = new Promise<{ solve_nodal_wasm: typeof fakeSolver } | null>((resolve) => { resolveLoad = resolve; });
  const started = startSimCoreWorker(scope, () => loading);

  const encoded = encodeSolveRequest(11, 3, EDGES, FIXED);
  scope.onmessage?.({ data: encoded.message });
  assert.equal(posted.length, 0, 'messages are queued until the WASM module is ready');

  resolveLoad({ solve_nodal_wasm: fakeSolver });
  await started.ready;
  assert.equal(posted.length, 1);
  const reply = posted[0]?.message as SimCoreWorkerResponse;
  assert.equal(reply.ok, true);
  assert.equal(reply.id, 11);
  assert.equal(posted[0]?.transfer.length, 1, 'worker replies with a transferable result buffer');
  if (reply.ok) assert.deepEqual(Array.from(new Float64Array(reply.result)), [10, 5, 0]);

  const solver = wasmModuleSolver({ solve_nodal_wasm: fakeSolver });
  assert.deepEqual(Array.from(solver(3, new Uint32Array([0, 1]), new Uint32Array([1, 2]), new Float64Array([1000, 1000]), new Uint32Array([0]), new Float64Array([10]))), [10, 5, 0]);
  assert.throws(() => wasmModuleSolver(null)(3, new Uint32Array(), new Uint32Array(), new Float64Array(), new Uint32Array(), new Float64Array()), /not loaded/);
});

test('0138 worker entry reports an unavailable module and a failed load for queued requests', async () => {
  const posted: SimCoreWorkerResponse[] = [];
  const scope: SimCoreWorkerScope = {
    onmessage: null,
    postMessage(message) { posted.push(message as SimCoreWorkerResponse); }
  };
  const started = startSimCoreWorker(scope, async () => null);
  scope.onmessage?.({ data: { v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: 5, kind: 'solve' } });
  await started.ready;
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.ok, false);
  assert.equal(posted[0]?.id, 5);
  if (posted[0] && !posted[0].ok) assert.match(posted[0].error, /unavailable/);

  const rejected: SimCoreWorkerResponse[] = [];
  const scope2: SimCoreWorkerScope = {
    onmessage: null,
    postMessage(message) { rejected.push(message as SimCoreWorkerResponse); }
  };
  const started2 = startSimCoreWorker(scope2, async () => { throw new Error('bad wasm'); });
  await started2.ready;
  scope2.onmessage?.({ data: { v: SIM_CORE_WORKER_PROTOCOL_VERSION, id: 6, kind: 'solve' } });
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0]?.ok, false);
  if (rejected[0] && !rejected[0].ok) assert.match(rejected[0].error, /bad wasm/);
});

test('0137/0138 worker wiring is present in the loader and worker entry', () => {
  assert.equal(spawnSimCoreWorker(), null, 'Node has no Worker global and degrades to null');
  const loader = readFileSync(join(REPO_ROOT, 'src', 'wasm', 'sim-core-loader.ts'), 'utf8');
  const workerEntry = readFileSync(join(REPO_ROOT, 'src', 'wasm', 'sim-core.worker.ts'), 'utf8');
  const clientSource = readFileSync(join(REPO_ROOT, 'src', 'wasm', 'sim-core-worker.ts'), 'utf8');
  assert.match(workerEntry, /startSimCoreWorker\(scope\)/);
  assert.match(clientSource, /new Worker\(new URL\('\.\/sim-core\.worker\.ts', import\.meta\.url\)/);
  assert.match(clientSource, /transfer: \[message\.edgeA, message\.edgeB, message\.edgeOhms, message\.fixedIdx, message\.fixedVal\]/);
  assert.match(clientSource, /next\.onerror = /);
  assert.match(clientSource, /lastKnownGood/);
  assert.match(loader, /hasHostScope/);
  assert.match(loader, /export async function solveNodalOffThread/);
  assert.match(loader, /export async function warmUpSimCoreWorker/);
  const main = readFileSync(join(REPO_ROOT, 'src', 'main.tsx'), 'utf8');
  assert.match(main, /warmUpSimCoreWorker\(\)/);
  assert.match(main, /reportWorkerHealth\('sim-core'/);
  assert.match(main, /setSimCoreWorkerCrashHook/);
});

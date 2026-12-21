/* Domain 12: runtime security regression tests.
 * Covers the sketch sandbox protocol/watchdog/memory budget (0561-0564),
 * postMessage validation (0565), shader source guards (0566-0567),
 * markup sanitizers (0557-0558), and URL allowlisting (0559). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSketchSandboxBootstrapSource,
  SandboxLimitError,
  SandboxMemoryBudget,
  SketchSandboxRunner,
  SKETCH_SANDBOX_CHANNEL,
  SKETCH_SANDBOX_PROTOCOL_VERSION,
  validateSandboxMessage,
  type SketchWorkerLike
} from '../src/studio/compiler-runtime.ts';
import {
  CollabSignalingGuard,
  RoomAccessControl,
  SlidingWindowRateLimiter,
  validateWindowMessageEvent
} from '../src/studio/collab-tools.ts';
import {
  compileShaderGuarded,
  SHADER_MAX_SOURCE_CHARS,
  ShaderProgramCache,
  validateShaderSource
} from '../src/studio/display-shader-helpers.ts';
import { escapeJsonForInlineScript, parseSafeMarkdown, sanitizeSvgArtwork } from '../src/studio/svg-art.ts';
import { buildEmbedIframeHtml, safeExternalUrl, safeImageSrc } from '../src/studio/part-generators.ts';
import { sanitizeProfileData } from '../src/studio/profile-store.ts';
import { buildZip } from '../src/studio/zip.ts';
import { buildSilkLogoSvg, parseZipStoredEntries } from '../src/studio/studio-wiring.ts';
import { buildBarcodeSvg } from '../src/studio/creative-extras.ts';

/* ------------------------------------------------------------------ *
 * Sketch sandbox (0561-0564)
 * ------------------------------------------------------------------ */

class FakeWorker implements SketchWorkerLike {
  posted: unknown[] = [];
  terminated = false;
  private listeners = new Map<string, Set<(event: unknown) => void>>();

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

class FakeTimers {
  private callbacks = new Map<number, () => void>();
  private next = 1;

  set(callback: () => void): number {
    const id = this.next++;
    this.callbacks.set(id, callback);
    return id;
  }

  clear(handle: unknown): void {
    this.callbacks.delete(handle as number);
  }

  fireAll(): void {
    for (const [id, callback] of [...this.callbacks]) {
      this.callbacks.delete(id);
      callback();
    }
  }

  /** Fire only the most recently armed timer (e.g. the inactivity watchdog). */
  fireLast(): void {
    const entries = [...this.callbacks];
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const [id, callback] = entry;
    this.callbacks.delete(id);
    callback();
  }

  /** Fire only the oldest armed timer (e.g. the lifetime cap). */
  fireFirst(): void {
    const entries = [...this.callbacks];
    const entry = entries[0];
    if (!entry) return;
    const [id, callback] = entry;
    this.callbacks.delete(id);
    callback();
  }

  get pending(): number {
    return this.callbacks.size;
  }
}

const NONCE = 'a'.repeat(32);

function sandboxMessage(kind: string, payload: unknown = {}, nonce = NONCE): Record<string, unknown> {
  return { channel: SKETCH_SANDBOX_CHANNEL, version: SKETCH_SANDBOX_PROTOCOL_VERSION, nonce, kind, seq: 1, payload };
}

test('0561-0562: sandbox messages validate channel, nonce, kind, sequence, and exact fields', () => {
  const clean = validateSandboxMessage(sandboxMessage('input', { x: 1 }), { nonce: NONCE, allowedKinds: ['input'] });
  assert.equal(clean.kind, 'input');
  assert.deepEqual(clean.payload, { x: 1 });

  const polluted = validateSandboxMessage(
    sandboxMessage('input', JSON.parse('{"ok":1,"__proto__":{"bad":true},"constructor":2}')),
    { nonce: NONCE }
  );
  assert.equal(Object.prototype.hasOwnProperty.call(polluted.payload, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(polluted.payload, 'constructor'), false);

  assert.throws(() => validateSandboxMessage({ ...sandboxMessage('input'), extra: true }, { nonce: NONCE }), /unexpected field/);
  assert.throws(() => validateSandboxMessage(sandboxMessage('exploit'), { nonce: NONCE, allowedKinds: ['input'] }), /kind/);
  assert.throws(() => validateSandboxMessage(sandboxMessage('input', {}, 'b'.repeat(32)), { nonce: NONCE }), /nonce/);
  assert.throws(() => validateSandboxMessage({ ...sandboxMessage('input'), version: 2 }, { nonce: NONCE }), /version/);
  assert.throws(() => validateSandboxMessage({ ...sandboxMessage('input'), seq: -1 }, { nonce: NONCE }), /sequence/);
  assert.throws(() => validateSandboxMessage(sandboxMessage('input', { big: 'x'.repeat(2048) }), { nonce: NONCE, maxBytes: 512 }), /exceeds/);
});

test('0563-0564: worker watchdog terminates infinite loops and memory budget rejects over-allocation', () => {
  const worker = new FakeWorker();
  const timers = new FakeTimers();
  const errors: SandboxLimitError[] = [];
  const runner = new SketchSandboxRunner({
    workerFactory: () => worker,
    nonce: NONCE,
    timers,
    onError: (error) => errors.push(error),
    timeoutMs: 50,
    maxLifetimeMs: 5000
  });
  runner.start('void setup() {}\nvoid loop() {}');
  assert.equal(worker.posted.length, 1);
  const init = worker.posted[0] as { payload: { source: string } };
  assert.equal(init.payload.source.includes('void setup'), true);
  const seen: string[] = [];
  runner.subscribe((message) => seen.push(message.kind));
  worker.emit('message', { data: { channel: SKETCH_SANDBOX_CHANNEL, version: SKETCH_SANDBOX_PROTOCOL_VERSION, nonce: NONCE, kind: 'ready', seq: 0, payload: { sandboxed: true } } });
  assert.deepEqual(seen, ['ready']);
  assert.equal(runner.stats.received, 1);
  runner.sendInput({ key: 'A' });
  assert.equal(runner.stats.sent, 2);
  timers.fireLast(); // simulate the watchdog expiring with no worker activity
  assert.equal(worker.terminated, true);
  assert.equal(errors[0]?.code, 'timeout');
  assert.equal(runner.stats.timedOut, true);

  const hostileWorker = new FakeWorker();
  const hostileErrors: SandboxLimitError[] = [];
  const hostileRunner = new SketchSandboxRunner({
    workerFactory: () => hostileWorker,
    nonce: NONCE,
    timers: new FakeTimers(),
    onError: (error) => hostileErrors.push(error)
  });
  hostileRunner.start('void setup() {}');
  hostileWorker.emit('message', { data: { channel: SKETCH_SANDBOX_CHANNEL, version: SKETCH_SANDBOX_PROTOCOL_VERSION, nonce: 'b'.repeat(32), kind: 'frame', seq: 1, payload: {} } });
  assert.equal(hostileWorker.terminated, true);
  assert.equal(hostileErrors[0]?.code, 'message');

  const bigSource = '// ' + 'x'.repeat(200_000) + '\nvoid setup() {}';
  const bigWorker = new FakeWorker();
  const bigRunner = new SketchSandboxRunner({ workerFactory: () => bigWorker, nonce: NONCE, timers: new FakeTimers() });
  bigRunner.start(bigSource);
  const bigInit = bigWorker.posted[0] as { payload: { source: string } };
  assert.equal(bigInit.payload.source.length, bigSource.length, 'source must not be truncated by payload sanitization');
  bigRunner.dispose();

  const lifetimeWorker = new FakeWorker();
  const lifetimeTimers = new FakeTimers();
  const lifetimeErrors: SandboxLimitError[] = [];
  const lifetimeRunner = new SketchSandboxRunner({
    workerFactory: () => lifetimeWorker,
    nonce: NONCE,
    timers: lifetimeTimers,
    onError: (error) => lifetimeErrors.push(error),
    timeoutMs: 5000,
    maxLifetimeMs: 10
  });
  lifetimeRunner.start('void setup() {}');
  lifetimeTimers.fireFirst();
  assert.equal(lifetimeErrors[0]?.code, 'lifetime');

  const budget = new SandboxMemoryBudget(100);
  budget.reserve(60, 'frame buffer');
  budget.reserve(30, 'pixels');
  assert.equal(budget.remainingBytes, 10);
  assert.throws(() => budget.reserve(11, 'texture'), (error) => error instanceof SandboxLimitError && error.code === 'memory');
  budget.release(40);
  assert.equal(budget.usedBytes, 50);
  budget.reset();
  assert.equal(budget.remainingBytes, 100);
});

test('0561-0562: worker bootstrap blocks DOM/storage/network globals and contains no dynamic code execution', () => {
  const source = buildSketchSandboxBootstrapSource({ maxHeapBytes: 123456, maxMessagesPerSecond: 7, maxInputBytes: 4096 });
  for (const blocked of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'localStorage', 'sessionStorage']) {
    assert.ok(source.includes(`'${blocked}'`), `bootstrap blocks ${blocked}`);
  }
  assert.equal(/\beval\s*\(/.test(source), false);
  assert.equal(/new\s+Function/.test(source), false);
  assert.ok(source.includes('self.close()'), 'bootstrap can stop a runaway worker');
  assert.ok(source.includes('performance.memory'), 'bootstrap checks the heap ceiling where exposed');
  assert.ok(source.includes('123456'));
  assert.ok(source.includes('MAX_RATE = 7'));
  assert.ok(source.includes(SKETCH_SANDBOX_CHANNEL));
});

/* ------------------------------------------------------------------ *
 * postMessage + room access control (0565, 0587 model)
 * ------------------------------------------------------------------ */

test('0565: window message validation enforces origin, sender, type, size, and schema', () => {
  const origin = 'https://studio.example.com';
  const sender = { id: 'opener' };
  const data = JSON.parse('{"type":"ice","candidate":"x","__proto__":{"bad":true}}');
  const ok = validateWindowMessageEvent({ origin, source: sender, data }, { allowedOrigins: [origin], expectedSource: sender, allowedTypes: ['ice'] });
  assert.equal(ok.type, 'ice');
  assert.equal(ok.origin, origin);
  assert.equal(Object.prototype.hasOwnProperty.call(ok.data, '__proto__'), false);

  assert.throws(() => validateWindowMessageEvent({ origin: 'https://evil.example', source: sender, data }, { allowedOrigins: [origin] }), /untrusted origin/);
  assert.throws(() => validateWindowMessageEvent({ origin, source: {}, data }, { allowedOrigins: [origin], expectedSource: sender }), /unexpected sender/);
  assert.throws(() => validateWindowMessageEvent({ origin, source: sender, data: { type: 'exploit' } }, { allowedOrigins: [origin], allowedTypes: ['ice'] }), /not allowed/);
  assert.throws(() => validateWindowMessageEvent({ origin, source: sender, data: 'string' }, { allowedOrigins: [origin] }), /plain object/);
  assert.throws(() => validateWindowMessageEvent({ origin, source: sender, data: { blob: 'x'.repeat(500) } }, { allowedOrigins: [origin], maxBytes: 64 }), /exceeds/);
});

test('0590 helper: sliding-window rate limiter caps per-key bursts and recovers after the window', () => {
  let now = 1000;
  const limiter = new SlidingWindowRateLimiter(2, 500, () => now);
  limiter.acquire('peer');
  limiter.acquire('peer');
  assert.equal(limiter.remaining('peer'), 0);
  assert.throws(() => limiter.acquire('peer'), /Rate limit exceeded/);
  now += 501;
  limiter.acquire('peer');
  assert.equal(limiter.remaining('peer'), 1);
  limiter.reset('peer');
  assert.equal(limiter.remaining('peer'), 2);
});

test('0587 model: room roles are enforced authoritatively inside the signaling guard', () => {
  const room = new RoomAccessControl('room_1', 'owner_1', { now: () => 5 });
  assert.equal(room.authorize('owner_1', 'manage_roles'), true);
  assert.equal(room.authorize('viewer_1', 'read'), false);
  room.grant('owner_1', 'viewer_1', 'viewer');
  room.grant('owner_1', 'editor_1', 'editor');
  assert.equal(room.authorize('viewer_1', 'read'), true);
  assert.equal(room.authorize('viewer_1', 'write'), false);
  assert.equal(room.authorize('editor_1', 'write'), true);
  assert.throws(() => room.grant('viewer_1', 'other_1', 'editor'), /not allowed/);
  assert.throws(() => room.revoke('owner_1', 'owner_1'), /owner cannot be revoked/);

  const origin = 'https://studio.example.com';
  const token = 's'.repeat(32);
  const guard = new CollabSignalingGuard({
    allowedOrigins: [origin],
    sessionToken: token,
    accessControl: room,
    now: () => 0
  });
  const base = { roomId: 'room_1', peerId: 'viewer_1', seq: 1, payload: {} };
  assert.throws(() => guard.accept({ ...base, type: 'offer' }, { origin, token }), /not allowed to write/);
  assert.equal(guard.accept({ ...base, type: 'cursor' }, { origin, token }).type, 'cursor');
  assert.throws(() => guard.accept({ ...base, roomId: 'room_2', type: 'cursor' }, { origin, token }), /no access/);
  assert.throws(() => guard.accept({ ...base, peerId: 'stranger', type: 'cursor' }, { origin, token }), /not allowed to read/);
});

/* ------------------------------------------------------------------ *
 * Shader guards (0566-0567)
 * ------------------------------------------------------------------ */

function makeFakeGl(options: { compileOk?: boolean; linkOk?: boolean; log?: string } = {}) {
  const calls = { created: 0, compiled: 0, deleted: 0, sources: [] as string[] };
  const gl = {
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    COMPILE_STATUS: 3,
    LINK_STATUS: 4,
    createShader: () => { calls.created++; return { id: calls.created }; },
    shaderSource: (_shader: unknown, source: string) => { calls.sources.push(source); },
    compileShader: () => { calls.compiled++; },
    getShaderParameter: () => options.compileOk !== false,
    getShaderInfoLog: () => options.log ?? 'ERROR: 0:3: boom',
    deleteShader: () => { calls.deleted++; },
    createProgram: () => ({ id: 'program' }),
    attachShader: () => {},
    linkProgram: () => {},
    getProgramParameter: () => options.linkOk !== false,
    getProgramInfoLog: () => 'link failed',
    deleteProgram: () => {}
  };
  return { gl, calls };
}

test('0566-0567: shader source validation caps size, rejects control bytes and unsafe #include paths', () => {
  assert.equal(validateShaderSource('void main() { gl_FragColor = vec4(1.0); }').ok, true);
  assert.equal(validateShaderSource('#include "common"\nvoid main(){}').includes[0], 'common');
  assert.equal(validateShaderSource('#include "common"', { allowedIncludes: ['noise'] }).ok, false);
  for (const bad of ['#include "../secret.glsl"', '#include "/etc/passwd"', '#include "https://evil.example/x.glsl"', '#include <system>', '#include "a\\b"']) {
    assert.equal(validateShaderSource(`void main(){}\n${bad}`).ok, false, bad);
  }
  assert.equal(validateShaderSource('void main() {\u0000}').ok, false);
  assert.equal(validateShaderSource('x'.repeat(SHADER_MAX_SOURCE_CHARS + 1)).ok, false);
  assert.equal(validateShaderSource('').ok, false);
});

test('0567: guarded compilation deletes failed shaders and never sends oversized source to the GPU', () => {
  const ok = makeFakeGl();
  const compiled = compileShaderGuarded(ok.gl, ok.gl.FRAGMENT_SHADER, 'void main(){}');
  assert.equal(compiled.ok, true);
  assert.equal(ok.calls.compiled, 1);

  const tooBig = makeFakeGl();
  const rejected = compileShaderGuarded(tooBig.gl, tooBig.gl.FRAGMENT_SHADER, 'x'.repeat(SHADER_MAX_SOURCE_CHARS + 1));
  assert.equal(rejected.ok, false);
  assert.equal(tooBig.calls.created, 0, 'no GPU shader object is created for oversized source');

  const failing = makeFakeGl({ compileOk: false });
  const failed = compileShaderGuarded(failing.gl, failing.gl.FRAGMENT_SHADER, 'void main(){}');
  assert.equal(failed.ok, false);
  assert.equal(failing.calls.deleted, 1);
  assert.equal(failed.errors[0]?.line, 3);
});

test('0567: program cache records shader validation and link errors instead of throwing', () => {
  const { gl } = makeFakeGl();
  const cache = new ShaderProgramCache(gl);
  assert.equal(cache.getOrCompile('void main(){}', 'x'.repeat(SHADER_MAX_SOURCE_CHARS + 1)), null);
  assert.match(cache.lastError ?? '', /fragment/);
  assert.equal(cache.stats.failures, 1);

  const good = makeFakeGl();
  const goodCache = new ShaderProgramCache(good.gl);
  const program = goodCache.getOrCompile('void main(){}', 'void main(){}');
  assert.ok(program);
  assert.equal(goodCache.getOrCompile('void main(){}', 'void main(){}'), program);
  assert.equal(goodCache.stats.hits, 1);

  const linking = makeFakeGl({ linkOk: false });
  const linkCache = new ShaderProgramCache(linking.gl);
  assert.equal(linkCache.getOrCompile('void main(){}', 'void main(){}'), null);
  assert.match(linkCache.lastError ?? '', /link failed/);
});

/* ------------------------------------------------------------------ *
 * Markup + URL sanitizers (0557-0559)
 * ------------------------------------------------------------------ */

test('0557: SVG sanitizer keeps drawing primitives and strips scripts, handlers, and traversal URLs', () => {
  const dirty =
    '<svg viewBox="0 0 10 10" onload="alert(1)">' +
    '<script>alert(2)</script><foreignObject><body onload="x()">x</body></foreignObject>' +
    '<rect width="10" height="10" fill="url(javascript:alert(3))" onclick="evil()"/>' +
    '<use href="https://evil.example/sprite.svg#i"/>' +
    '<a href="javascript:alert(4)"><text>hi</text></a>' +
    '</svg>';
  const clean = sanitizeSvgArtwork(dirty);
  assert.equal(/<script|onload|onclick|javascript:|foreignObject|evil\.example/i.test(clean), false);
  assert.equal(clean.includes('<rect'), true);
  assert.equal(clean.includes('hi'), true);
  assert.throws(() => sanitizeSvgArtwork('<svg>' + 'x'.repeat(600 * 1024) + '</svg>'), /512 KiB/);
});

test('0558: markdown tokenizer never emits HTML and inline JSON cannot terminate a script element', () => {
  const segments = parseSafeMarkdown('Hello **bold** and `code` <script>alert(1)</script> *em*');
  assert.equal(segments.some((s) => s.kind === 'bold' && s.text === 'bold'), true);
  assert.equal(segments.some((s) => s.kind === 'code' && s.text === 'code'), true);
  assert.equal(segments.some((s) => s.kind === 'italic' && s.text === 'em'), true);
  const scriptText = segments.filter((s) => s.text.includes('<script>'));
  assert.equal(scriptText.length, 1);
  assert.equal(scriptText[0]?.kind, 'text');

  const payload = { title: '</script><img src=x onerror=alert(1)>', amp: 'a&b', sep: '\u2028' };
  const json = escapeJsonForInlineScript(payload);
  assert.equal(json.includes('</script>'), false);
  assert.equal(json.includes('<'), false);
  assert.deepEqual(JSON.parse(json), payload);
});

test('0559: URL allowlist accepts https/relative/mailto and blocks script, data, file, and credential tricks', () => {
  assert.equal(safeExternalUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(safeExternalUrl('/c/resistor-10k'), '/c/resistor-10k');
  assert.equal(safeExternalUrl('mailto:maker@example.com', { allowMailto: true }), 'mailto:maker@example.com');
  assert.equal(safeExternalUrl('mailto:maker@example.com'), null);
  for (const bad of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://example.com/uuid',
    'https://user:pass@example.com/x',
    'https://example.com/\u0000x'
  ]) {
    assert.equal(safeExternalUrl(bad, { allowHttp: true }), null, bad);
  }
  assert.equal(safeExternalUrl('https://example.com', { allowedHosts: ['trusted.example'] }), null);
  assert.equal(safeExternalUrl('https://trusted.example', { allowedHosts: ['trusted.example'] }), 'https://trusted.example/');

  assert.equal(safeImageSrc('data:image/png;base64,iVBORw0KGgo=')?.startsWith('data:image/png'), true);
  assert.equal(safeImageSrc('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(safeImageSrc('data:text/html,<b>x</b>'), null);
  assert.equal(safeImageSrc('https://upload.wikimedia.org/a.jpg', { allowHttp: true }), 'https://upload.wikimedia.org/a.jpg');
});

test('0559/0560: embed iframe generator validates the URL, escapes attributes, and applies a sandbox', () => {
  assert.throws(() => buildEmbedIframeHtml('javascript:alert(1)'), /safe https/);
  assert.throws(() => buildEmbedIframeHtml('http://example.com/embed'), /safe https/);
  const html = buildEmbedIframeHtml('https://example.com/studio?x=1', { title: 'A "quoted" <title>', height: 99999 });
  assert.match(html, /src="https:\/\/example\.com\/studio\?x=1"/);
  assert.match(html, /sandbox="allow-scripts"/);
  assert.match(html, /referrerpolicy="no-referrer"/);
  assert.equal(html.includes('"quoted"'), false);
  assert.equal(html.includes('&quot;quoted&quot;'), true);
  assert.equal(html.includes('&lt;title&gt;'), true);
  assert.match(html, /height="2160"/);
});

test('0559: maker profile website only stores safe http(s) URLs', () => {
  assert.equal(sanitizeProfileData({ website: 'https://maker.example' }).website, 'https://maker.example/');
  assert.equal(sanitizeProfileData({ website: 'http://maker.example' }).website, 'http://maker.example/');
  assert.equal(sanitizeProfileData({ website: 'javascript:alert(1)' }).website, '');
  assert.equal(sanitizeProfileData({ website: 'data:text/html,<b>x</b>' }).website, '');
  assert.equal(sanitizeProfileData({ website: '/relative' }).website, '');
});

test('0570: archive import normalizes traversal names and enforces entry/size caps', () => {
  const archive = buildZip([
    { name: '../escape/main.ino', content: 'x' },
    { name: 'ok.txt', content: 'y' }
  ]);
  const parsed = parseZipStoredEntries(archive);
  assert.deepEqual(parsed.map((e) => e.name), ['escape/main.ino', 'ok.txt']);
  assert.equal(parsed.some((e) => e.name.split('/').includes('..')), false);
  assert.throws(() => parseZipStoredEntries(archive, { maxEntries: 1 }), /more than 1 entries/);
  assert.throws(() => parseZipStoredEntries(archive, { maxTotalBytes: 1 }), /expands beyond/);
});

test('0559: generated silk-logo and barcode SVG reject unsafe URLs and non-finite geometry', () => {
  assert.equal(buildSilkLogoSvg({ dataUrl: 'javascript:alert(1)', x: 0, y: 0, size: 10 }, true), '');
  assert.equal(buildSilkLogoSvg({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=', x: 0, y: 0, size: 10 }, true), '');
  const logo = buildSilkLogoSvg({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', x: Number.NaN, y: 0, size: Number.NaN }, true);
  assert.ok(logo.includes('width="64"'));
  assert.ok(logo.includes('x="0"'));
  assert.equal(logo.includes('NaN'), false);

  const barcode = buildBarcodeSvg('AB', Number.NaN, Number.NaN);
  assert.ok(barcode.startsWith('<svg'));
  assert.equal(barcode.includes('NaN'), false);
  assert.equal(buildBarcodeSvg('A'.repeat(10_000)), buildBarcodeSvg('A'.repeat(512)));
});

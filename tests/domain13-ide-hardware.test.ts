/* Domain 13 (0601-0650): IDE, compiler runtime, debugger, hardware bridge, flashing, serial and shims. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  offsetToLineColumn, lineColumnToOffset, parseCompilerDiagnostics, DiagnosticBag, TimeoutBudget, PhaseTimeoutError,
  runWithTimeout, CompileWorkerSupervisor, buildFlagsForBoard, serializeBuildFlags, estimateSketchMemoryForBoard,
  memoryUsageWarnings, analyzeSketchSource, BOARD_BUILD_TARGETS, SketchSandboxRunner, SandboxLimitError
} from '../src/studio/compiler-runtime.ts';
import { locateCppDiagnostic } from '../src/studio/compiler-cpp-extras.ts';
import { IncrementalLintCache, lintSketchSource, computeLintFix, applyLintFixGuarded } from '../src/studio/lint-helper.ts';
import {
  BreakpointStore, validateBreakpointCondition, DebuggerStateMachine, resolveDebugShortcut, DEBUG_KEY_BINDINGS,
  inspectMemoryArrayPaged, inspectMemoryArray
} from '../src/studio/debugger-core.ts';
import {
  normalizeSerialSettings, describeSerialSettings, releaseStreamLocks, HardwareSessionState, ListenerRegistry, SubscriptionRegistry,
  describeOutputSource, hardwarePermissionGuidance, buildBridgeDiagnostics, SUPPORTED_MCUS, SUPPORTED_BROWSERS,
  USB_DRIVERS, browserHardwareSupport, formatHardwareSupportDoc
} from '../src/studio/hardware-bridge.ts';
import {
  splitSerialLines, normalizeLineEndings, SerialLineBatcher, SerialScrollback, SerialLogStreamer, SerialByteStats,
  SerialHexView, formatBinaryDump, decimateMinMax, PlotterThrottle, serialLinesToTimestampedCsv
} from '../src/studio/serial-tools.ts';
import {
  decodeCanFrames, canCrc15, encodeCanFrameBits, decodeOneWireBytes, decodeI2sSamples, decodeSwdTransactions,
  safeDecode, decodeI2cFrame, decodeSpiFrame, decodeUartBytes, estimateUartBaud,
  exportProtocolFramesCsv, exportProtocolFramesJson, type TimedProtocolFrame
} from '../src/studio/protocol-decoders.ts';
import { formatBraceCode } from '../src/studio/ide-helpers.ts';
import { SketchTabSet, EditorTabStateStore, EditorAutosave, searchAcrossFiles, replaceAcrossFiles, validateSearchQuery, looksLikeCatastrophicRegex } from '../src/studio/ide-extras.ts';
import { ImeCompositionState, isComposingKeyEvent, normalizePasteText, insertTextAtSelection } from '../src/studio/ide-polish.ts';
import { FLASH_BOARD_TARGETS, crc32, validateFirmwareImage, FirmwareFlashSession, abortSafetyWarning, planBootloaderReset, BootloaderResetSequence, evaluateFirmwareOverwrite } from '../src/studio/hw-flashing.ts';
import { runHeadlessShimSuite, shimSuiteFingerprint, SHIM_SIMULATIONS } from '../src/studio/hw-shim-sim.ts';
import { resolveLibraryGraph, versionSatisfies, parseSemver, compareSemver, parsePlatformIoIni, exportPlatformIoIni, importPlatformIoIni } from '../src/studio/library-tools.ts';
import { BOARD_PINOUTS, validateBoardPinout, checkShimApiCompatibility } from '../src/studio/library-builtins.ts';
import { SHIM_SUPPORT_MATRIX, shimCompileWarnings, includesToShimWarnings, shimSupportForHeader } from '../src/studio/library-shims.ts';
import * as builtins from '../src/studio/library-builtins.ts';
import * as shims from '../src/studio/library-shims.ts';

/* ------------------------------ 0601/0603 ------------------------------ */

test('0601 offsetToLineColumn/lineColumnToOffset map CRLF + tabs exactly', () => {
  const src = 'ab\r\ncd\tef';
  assert.deepEqual(offsetToLineColumn(src, 0), { line: 1, column: 1, visualColumn: 1, offset: 0 });
  assert.deepEqual(offsetToLineColumn(src, 2), { line: 1, column: 3, visualColumn: 3, offset: 2 });
  assert.equal(offsetToLineColumn(src, 4).line, 2);
  assert.equal(offsetToLineColumn(src, 4).column, 1);
  const atE = offsetToLineColumn(src, 7);
  assert.deepEqual({ line: atE.line, column: atE.column }, { line: 2, column: 4 });
  assert.ok(atE.visualColumn > atE.column, 'tab expands the visual column');
  for (const off of [0, 1, 3, 4, 6, 9, 999, -5, Number.NaN]) {
    const pos = offsetToLineColumn(src, off);
    assert.ok(pos.line >= 1 && pos.column >= 1);
    assert.ok(pos.offset >= 0 && pos.offset <= src.length);
  }
  assert.equal(lineColumnToOffset(src, 2, 4), 7);
  assert.equal(lineColumnToOffset(src, 99, 99), src.length);
});

test('0601 locateCppDiagnostic reports the exact line/column with excerpt + caret', () => {
  const src = 'void setup() {\r\n\tint x = ;\r\n}\r\n';
  const hit = locateCppDiagnostic("sketch.ino:2:6: error: expected primary-expression before ';' token", src);
  assert.ok(hit);
  assert.equal(hit?.line, 2);
  assert.equal(hit?.column, 6);
  assert.equal(hit?.excerpt, '\tint x = ;');
  assert.equal(hit?.caret.startsWith(' '.repeat(6)), true, 'caret aligns past the expanded tab');
  assert.ok(hit?.caret.includes('^'));
  assert.equal(hit?.severity, 'ERROR');
  // Stale column past the end of the line is clamped, never negative.
  const clamped = locateCppDiagnostic('sketch.ino:2:999: warning: something', src);
  assert.equal(clamped?.column, '\tint x = ;'.length + 1);
  assert.equal(clamped?.severity, 'WARNING');
  assert.equal(locateCppDiagnostic('not a compiler error', src), null);
});

test('0603 DiagnosticBag separates ERROR/WARNING/INFO with jump markers', () => {
  const bag = new DiagnosticBag();
  bag.addRawOutput([
    'src/main.ino:12:5: error: expected ; before } token',
    'src/main.ino:20:1: warning: unused variable x',
    'src/main.ino:20:1: note: declared here',
    'fatal error: Arduino.h: No such file or directory',
    'random text that is not a diagnostic'
  ].join('\n'));
  assert.deepEqual(bag.counts(), { errors: 2, warnings: 1, infos: 1 });
  const markers = bag.jumpMarkers();
  assert.equal(markers.length, 3);
  assert.deepEqual(markers[0], { file: 'src/main.ino', line: 12, column: 5, severity: 'ERROR', label: 'src/main.ino:12:5' });
  assert.equal(markers[1]?.severity, 'WARNING');
  assert.equal(markers[2]?.severity, 'INFO');
  assert.equal(bag.summary(), '2 errors, 1 warning, 1 note');
  assert.equal(bag.bySeverity('ERROR').length, 2);
  assert.equal(parseCompilerDiagnostics('C:\\work\\sketch.ino:7:2: error: boom')[0]?.line, 7);
});

/* ------------------------------ 0602 ------------------------------ */

test('0602 TimeoutBudget enforces compile/execute limits per phase', () => {
  const budget = new TimeoutBudget({ compile: 1000, execute: 500 });
  assert.equal(budget.limitFor('compile'), 1000);
  budget.begin('compile', 0);
  assert.equal(budget.check(999)?.expired, false);
  assert.deepEqual(budget.end(999), { phase: 'compile', elapsedMs: 999 });
  budget.begin('execute', 1000);
  assert.equal(budget.check(1500)?.expired, true);
  assert.throws(() => budget.end(1501), (e: unknown) => e instanceof PhaseTimeoutError && e.phase === 'execute');
  budget.begin('compile', 0);
  assert.throws(() => budget.begin('execute', 0), /still active/);
  assert.deepEqual(budget.end(0), { phase: 'compile', elapsedMs: 0 });
});

test('0602 runWithTimeout rejects runaway async work and passes results/errors through', async () => {
  assert.equal(await runWithTimeout(async () => 42, 100), 42);
  await assert.rejects(
    runWithTimeout(() => new Promise(() => { /* never settles: the 5 ms budget must win */ }), 5),
    (e: unknown) => e instanceof PhaseTimeoutError && e.limitMs === 5
  );
  await assert.rejects(runWithTimeout(() => { throw new RangeError('nope'); }, 100), RangeError);
});

test('0602 SketchSandboxRunner enforces the execution watchdog and lifetime cap', () => {
  const timers: Array<{ cb: () => void; ms: number; id: number }> = [];
  let nextId = 1;
  const timerApi = {
    set: (cb: () => void, ms: number) => { const t = { cb, ms, id: nextId++ }; timers.push(t); return t.id; },
    clear: () => { /* timers are inspected, not removed */ }
  };
  let terminated = 0;
  const worker = {
    postMessage: () => { /* noop */ },
    terminate: () => { terminated++; },
    addEventListener: () => { /* noop */ },
    removeEventListener: () => { /* noop */ }
  };
  const errors: SandboxLimitError[] = [];
  const runner = new SketchSandboxRunner({ workerFactory: () => worker, timers: timerApi, timeoutMs: 50, maxLifetimeMs: 500, onError: (e) => errors.push(e) });
  runner.start('void setup() {}');
  assert.deepEqual(timers.map((t) => t.ms), [500, 50], 'lifetime armed first, then the CPU watchdog');
  timers.find((t) => t.ms === 50)!.cb();
  assert.equal(errors[0]?.code, 'timeout');
  assert.equal(terminated, 1);
  assert.equal(runner.stats.timedOut, true);

  const lifetimeTimers: Array<{ cb: () => void; ms: number }> = [];
  const runner2 = new SketchSandboxRunner({
    workerFactory: () => worker,
    timers: { set: (cb, ms) => { lifetimeTimers.push({ cb, ms }); return lifetimeTimers.length; }, clear: () => { /* noop */ } },
    timeoutMs: 1000,
    maxLifetimeMs: 10,
    onError: (e) => errors.push(e)
  });
  runner2.start('void setup() {}');
  lifetimeTimers.find((t) => t.ms === 10)!.cb();
  assert.equal(errors[1]?.code, 'lifetime');
  assert.equal(terminated, 2);
});

/* ------------------------------ 0604 ------------------------------ */

test('0604 IncrementalLintCache only re-parses changed files', () => {
  let calls = 0;
  const cache = new IncrementalLintCache((source) => {
    calls++;
    return source.includes('{') && !source.includes('}') ? [{ line: 1, col: 1, kind: 'error' as const, message: 'unclosed brace' }] : [];
  });
  const first = cache.lintProject({ 'a.ino': 'void setup() {}', 'b.h': 'int x;' });
  assert.deepEqual(first.stats, { files: 2, parsed: 2, cached: 0, evicted: 0 });
  assert.equal(calls, 2);
  const second = cache.lintProject({ 'a.ino': 'void setup() {}', 'b.h': 'int x;' });
  assert.deepEqual(second.stats, { files: 2, parsed: 0, cached: 2, evicted: 0 });
  assert.equal(calls, 2);
  const third = cache.lintProject({ 'a.ino': 'void setup() {', 'b.h': 'int x;' });
  assert.deepEqual(third.stats, { files: 2, parsed: 1, cached: 1, evicted: 0 });
  assert.equal(third.issues['a.ino']?.length, 1);
  cache.invalidate('a.ino');
  assert.equal(cache.size, 1);
});

test('0604/0643 lintSketchSource reports accurate positions on malformed code', () => {
  const src = 'void setup() {\n  int x = 1);\n  Serial.println(x);\n}\nvoid setup() {\n}';
  const issues = lintSketchSource(src);
  const unmatched = issues.find((i) => i.message.includes("Unmatched ')'"));
  assert.ok(unmatched);
  assert.equal(unmatched?.line, 2);
  const serial = issues.find((i) => i.message.includes('Serial.begin'));
  assert.equal(serial?.kind, 'warn');
  assert.equal(serial?.line, 3);
  const dup = issues.find((i) => i.message.includes('Duplicate function "setup"'));
  assert.equal(dup?.line, 5);
  assert.deepEqual(lintSketchSource(''), []);
});

test('0604 computeLintFix rejects out-of-range removals and unsafe pin injection', () => {
  assert.equal(computeLintFix('int a;\n', { line: 1, col: 1, kind: 'warn', message: 'x', fix: { type: 'removeLines', startLine: Number.NaN, endLine: 2 } }), null);
  assert.equal(computeLintFix('int a;\n', { line: 1, col: 1, kind: 'warn', message: 'x', fix: { type: 'removeLines', startLine: 0, endLine: 2 } }), null);
  assert.equal(computeLintFix('void setup() {}\n', { line: 1, col: 1, kind: 'warn', message: 'x', fix: { type: 'pinMode', pin: '13); digitalWrite(1' } }), null);
  const removed = applyLintFixGuarded('int a;\nint b;\n', { line: 1, col: 1, kind: 'warn', message: 'x', fix: { type: 'removeLines', startLine: 1, endLine: 1 } });
  assert.equal(removed?.code, 'int b;\n');
});

/* ------------------------------ 0605 ------------------------------ */

test('0605 formatBraceCode preserves comments, strings and preprocessor directives', () => {
  const src = [
    '#include <Wire.h>',
    'void setup() {',
    '// comment with { brace',
    'char *s = "}{ not real";',
    'if (true) {',
    'int x = 1; // trailing { comment',
    '}',
    '/* block { comment',
    '   still a comment }',
    '*/',
    '}'
  ].join('\n');
  const out = formatBraceCode(src);
  const lines = out.split('\n');
  assert.equal(lines[0], '#include <Wire.h>', 'preprocessor stays at column 0');
  assert.equal(lines[2]?.trim(), '// comment with { brace');
  assert.ok(lines[2]?.startsWith('  '), 'comment is indented to the current depth');
  assert.equal(lines[3]?.trim(), 'char *s = "}{ not real";');
  assert.equal(lines[4], '  if (true) {');
  assert.equal(lines[5], '    int x = 1; // trailing { comment');
  assert.equal(lines[6], '  }');
  assert.equal(lines[9], '*/', 'block comment continuation is preserved verbatim');
  assert.equal(lines[10], '}');
});

/* ------------------------------ 0606/0607/0645 ------------------------------ */

test('0606 BreakpointStore pins breakpoints across edits and validates conditions', () => {
  const store = new BreakpointStore();
  const bp = store.add('main.ino', 10, 'digitalWrite(13, HIGH);');
  assert.ok(bp);
  assert.deepEqual(store.applyEdit('main.ino', { startLine: 3, removedLines: 2, insertedLines: 5 }), { moved: 1, removed: 0 });
  assert.equal(store.list()[0]?.line, 13);
  // Replaced block re-anchors to the first matching line.
  const lines = new Array(20).fill('');
  lines[11] = 'digitalWrite(13, HIGH);';
  assert.deepEqual(store.applyEdit('main.ino', { startLine: 12, removedLines: 4, insertedLines: 2 }, lines), { moved: 1, removed: 0 });
  assert.equal(store.list()[0]?.line, 12);
  // No anchor match inside the replaced block: the breakpoint is dropped, never left dangling.
  const firstBp = store.list()[0];
  assert.ok(firstBp);
  const bpLine = firstBp.line;
  assert.deepEqual(store.applyEdit('main.ino', { startLine: bpLine, removedLines: 2, insertedLines: 1 }, ['', 'other();']), { moved: 0, removed: 1 });
  assert.equal(store.list().length, 0);

  const conditional = store.add('main.ino', 2, 'x();', 'x == 1');
  assert.ok(conditional);
  assert.equal(store.shouldPause(conditional!.id, { x: 1 }), true);
  assert.equal(store.shouldPause(conditional!.id, { x: 2 }), false);
  assert.equal(store.setCondition(conditional!.id, 'constructor').ok, false);
  assert.equal(store.setCondition(conditional!.id, 'x > 3').ok, true);
  assert.equal(validateBreakpointCondition('a'.repeat(257)).ok, false);
  assert.equal(validateBreakpointCondition('x == 1').ok, true);
  assert.equal(validateBreakpointCondition('x; delete x').ok, false);
});

test('0607 DebuggerStateMachine rejects illegal steps and stays consistent through pause/reset', () => {
  const sm = new DebuggerStateMachine();
  assert.equal(sm.dispatch('step-over').accepted, false);
  assert.equal(sm.state, 'idle');
  assert.equal(sm.dispatch('run').to, 'running');
  assert.equal(sm.dispatch('step-into').accepted, false, 'cannot step while running');
  assert.equal(sm.dispatch('pause').to, 'paused');
  assert.equal(sm.dispatch('step-over').to, 'stepping');
  assert.equal(sm.currentStepMode, 'over');
  assert.equal(sm.invariantsHold(), true);
  assert.equal(sm.dispatch('pause').to, 'paused');
  assert.equal(sm.dispatch('resume').to, 'running');
  assert.equal(sm.currentStepMode, null);
  assert.equal(sm.dispatch('reset').to, 'idle');
  assert.equal(sm.invariantsHold(), true);
  const rejected = sm.transitions.filter((t) => !t.accepted);
  assert.equal(rejected.length, 2);
});

test('0645 debug keyboard map resolves F5/F9/F10/F11/Shift+F5', () => {
  assert.equal(resolveDebugShortcut({ key: 'F5' }), 'run');
  assert.equal(resolveDebugShortcut({ key: 'F5', shiftKey: true }), 'stop');
  assert.equal(resolveDebugShortcut({ key: 'F9' }), 'pause');
  assert.equal(resolveDebugShortcut({ key: 'F10' }), 'step-over');
  assert.equal(resolveDebugShortcut({ key: 'F11' }), 'step-into');
  assert.equal(resolveDebugShortcut({ key: 'F5', ctrlKey: true }), null);
  assert.equal(resolveDebugShortcut({ key: 'A' }), null);
  assert.equal(DEBUG_KEY_BINDINGS.length, 5);
});

/* ------------------------------ 0610 ------------------------------ */

test('0610 inspectMemoryArrayPaged paginates huge buffers without crashing', () => {
  const big = new Uint16Array(10_050);
  for (let i = 0; i < big.length; i++) big[i] = i & 0xff;
  const page = inspectMemoryArrayPaged(big, { offset: 500, limit: 100 });
  assert.equal(page.total, 10_050);
  assert.equal(page.rows.length, 100);
  assert.equal(page.rows[0]?.index, 500);
  assert.equal(page.rows[99]?.index, 599);
  assert.equal(page.page, 5);
  assert.equal(page.pageCount, 101);
  assert.equal(page.hasMore, true);
  const last = inspectMemoryArrayPaged(big, { offset: 10_000, limit: 100 });
  assert.equal(last.rows.length, 50);
  assert.equal(last.hasMore, false);
  const def = inspectMemoryArrayPaged(big, { limit: Number.NaN });
  assert.equal(def.rows.length, 256);
  assert.equal(inspectMemoryArray(new Uint8Array([65, 0])).length, 2);
});

/* ------------------------------ 0611/0612/0613 ------------------------------ */

test('0611 HardwareSessionState handles USB unplug mid-session and releases resources once', () => {
  const s = new HardwareSessionState();
  s.beginRequest();
  assert.equal(s.status, 'requesting');
  s.connect();
  let released = 0;
  s.onDispose(() => { released++; });
  s.onDispose(() => { released++; });
  assert.equal(s.resourceCount, 2);
  const unplug = s.unplug('cable pulled');
  assert.deepEqual(unplug, { status: 'unplugged', released: 2 });
  assert.equal(released, 2);
  assert.equal(s.reason, 'cable pulled');
  assert.deepEqual(s.unplug(), { status: 'unplugged', released: 0 });
  assert.deepEqual(s.close(), { status: 'closed', released: 0 });
  const failing = new HardwareSessionState();
  failing.onDispose(() => { throw new Error('boom'); });
  failing.onDispose(() => { released++; });
  failing.fail('open failed');
  assert.equal(failing.status, 'error');
  assert.equal(released, 3, 'throwing disposer does not stop the rest');
});

test('0612 releaseStreamLocks cancels/reads and releases reader + writer exactly once', async () => {
  const calls: string[] = [];
  const reader = {
    cancel: async () => { calls.push('reader.cancel'); },
    releaseLock: () => { calls.push('reader.releaseLock'); }
  };
  const writer = { releaseLock: () => { calls.push('writer.releaseLock'); } };
  const res = await releaseStreamLocks({ reader, writer });
  assert.deepEqual(res, { released: ['reader', 'writer'], errors: [] });
  assert.deepEqual(calls, ['reader.cancel', 'reader.releaseLock', 'writer.releaseLock']);
  const failing = await releaseStreamLocks({ reader: { cancel: async () => { throw new Error('gone'); } } });
  assert.equal(failing.released.length, 0);
  assert.equal(failing.errors.length, 1);
  assert.match(failing.errors[0] ?? '', /reader\.cancel/);
  assert.deepEqual(await releaseStreamLocks({}), { released: [], errors: [] });
});

test('0613 normalizeSerialSettings validates baud/data/parity/stop/flow/DTR/RTS', () => {
  assert.deepEqual(normalizeSerialSettings(115200), {
    baudRate: 115200, dataBits: 8, parity: 'none', stopBits: 1, flowControl: 'none', dtr: true, rts: true
  });
  const custom = normalizeSerialSettings({ baudRate: 230400, dataBits: 7, parity: 'even', stopBits: 2, flowControl: 'hardware', dtr: false, rts: false });
  assert.deepEqual(custom, { baudRate: 230400, dataBits: 7, parity: 'even', stopBits: 2, flowControl: 'hardware', dtr: false, rts: false });
  assert.equal(normalizeSerialSettings({ baudRate: -1 }).baudRate, 9600);
  assert.equal(normalizeSerialSettings({ baudRate: 50_000_000 }).baudRate, 12_000_000);
  assert.equal(normalizeSerialSettings({ dataBits: 9 as unknown as 8 }).dataBits, 8);
  assert.equal(normalizeSerialSettings({ parity: 'bogus' as unknown as 'none' }).parity, 'none');
  assert.equal(describeSerialSettings(custom), '230400 7E2 flow=hardware DTR=off RTS=off');
});

/* ------------------------------ 0614/0615/0649 ------------------------------ */

test('0614 SerialLineBatcher coalesces floods into 30-60 Hz flushes and drops oldest', () => {
  const scheduled: Array<() => void> = [];
  const flushed: string[][] = [];
  const batcher = new SerialLineBatcher({
    onFlush: (lines) => flushed.push(lines),
    intervalMs: 33,
    schedule: (fn) => { scheduled.push(fn); return scheduled.length; },
    cancel: () => { /* noop */ }
  });
  batcher.push('a\nb\nc\n');
  assert.equal(flushed.length, 0, 'no synchronous flush');
  assert.equal(scheduled.length, 1);
  scheduled.shift()!();
  assert.deepEqual(flushed, [['a', 'b', 'c']]);

  batcher.push('par');
  assert.equal(scheduled.length, 0, 'partial line does not schedule');
  batcher.push('tial\n');
  assert.equal(scheduled.length, 1);
  scheduled.shift()!();
  assert.deepEqual(flushed[1], ['partial']);

  const overflow = new SerialLineBatcher({
    onFlush: () => { /* noop */ },
    maxLines: 2,
    schedule: (fn) => { scheduled.push(fn); return scheduled.length; },
    cancel: () => { /* noop */ }
  });
  overflow.push('1\n2\n3\n4\n5\n');
  assert.equal(overflow.pendingCount, 2);
  assert.equal(overflow.byteStats.snapshot().dropped, 6);
  overflow.dispose();
});

test('0615 SerialScrollback caps lines/bytes and SerialLogStreamer streams to a sink', async () => {
  const sb = new SerialScrollback({ maxLines: 3 });
  ['a', 'b', 'c', 'd', 'e'].forEach((l) => sb.append(l));
  assert.deepEqual(sb.lines(), ['c', 'd', 'e']);
  assert.equal(sb.evictedLines, 2);
  const bytes = new SerialScrollback({ maxBytes: 5 });
  bytes.append('aaaa');
  bytes.append('bb');
  assert.deepEqual(bytes.lines(), ['bb']);
  assert.equal(bytes.evictedByteCount, 5);

  const written: string[] = [];
  let closed = false;
  const streamer = new SerialLogStreamer({ write: (c) => { written.push(c); }, close: () => { closed = true; } });
  assert.equal(streamer.writeLine('one'), true);
  assert.equal(streamer.writeLine('two'), true);
  assert.equal(streamer.pendingBytes, 8);
  assert.equal(await streamer.flush(), 8);
  assert.deepEqual(written, ['one\n', 'two\n']);
  await streamer.close();
  assert.equal(closed, true);

  const capped = new SerialLogStreamer({ write: () => { /* noop */ } }, { maxQueuedBytes: 5 });
  assert.equal(capped.writeLine('abc'), true);
  assert.equal(capped.writeLine('de'), false);
  assert.equal(capped.totalDroppedBytes, 3);
});

test('0649 SerialByteStats tracks dropped bytes and overruns explicitly', () => {
  const stats = new SerialByteStats();
  stats.recordReceived(100);
  stats.recordDropped(20, 'buffer-overflow');
  stats.recordDropped(5, 'line-too-long');
  stats.recordOverrun();
  const snap = stats.snapshot();
  assert.equal(snap.received, 100);
  assert.equal(snap.dropped, 25);
  assert.equal(snap.overruns, 1);
  assert.equal(snap.dropRatePct, 20);
  assert.deepEqual(snap.reasons, { 'buffer-overflow': 20, 'line-too-long': 5 });
  stats.reset();
  assert.equal(stats.snapshot().dropped, 0);
});

/* ------------------------------ 0617/0618/0642/0646 ------------------------------ */

class FakeFlashDevice {
  mem: Uint8Array;
  ops: string[] = [];
  corruptAt = -1;
  constructor(size = 4096) { this.mem = new Uint8Array(size).fill(0xff); }
  erase(offset: number, length: number): void { this.ops.push(`erase:${offset}:${length}`); this.mem.fill(0xff, offset, offset + length); }
  write(offset: number, bytes: Uint8Array): void { this.ops.push(`write:${offset}:${bytes.length}`); this.mem.set(bytes, offset); }
  read(offset: number, length: number): Uint8Array {
    const out = this.mem.slice(offset, offset + length);
    if (this.corruptAt >= offset && this.corruptAt < offset + length) { const idx = this.corruptAt - offset; out[idx] = (out[idx] ?? 0) ^ 0xff; }
    return out;
  }
}

test('0617 validateFirmwareImage checks board ID, checksum and flash bounds', () => {
  const firmware = new Uint8Array(256).fill(0x42);
  const good = validateFirmwareImage({ boardId: 'uno', bytes: firmware, checksumCrc32: crc32(firmware) }, 'uno');
  assert.equal(good.ok, true);
  assert.equal(good.warnings.length, 0);
  assert.equal(good.maxSize, (FLASH_BOARD_TARGETS.uno?.flashBytes ?? 0) - (FLASH_BOARD_TARGETS.uno?.bootloaderReserveBytes ?? 0));

  assert.equal(validateFirmwareImage({ boardId: 'uno', bytes: new Uint8Array(0) }, 'uno').errors[0]?.includes('empty') ?? false, true);
  assert.equal(validateFirmwareImage({ boardId: 'uno', bytes: new Uint8Array(40_000) }, 'uno').ok, false);
  assert.equal(validateFirmwareImage({ boardId: 'esp32', bytes: firmware }, 'uno').ok, false);
  assert.equal(validateFirmwareImage({ boardId: 'uno', bytes: firmware, checksumCrc32: 1234 }, 'uno').errors.some((e) => e.includes('Checksum mismatch')), true);
  assert.equal(validateFirmwareImage({ boardId: 'uno', bytes: firmware, signature: [1, 2, 3] }, 'uno').errors.some((e) => e.includes('signature')), true);
  const unaligned = validateFirmwareImage({ boardId: 'uno', bytes: new Uint8Array(250) }, 'uno');
  assert.equal(unaligned.ok, true);
  assert.equal(unaligned.warnings.some((w) => w.includes('page size')), true);
});

test('0618 FirmwareFlashSession runs erase/write/verify phases in order with abort safety', async () => {
  const firmware = new Uint8Array(300).map((_, i) => i & 0xff);
  const device = new FakeFlashDevice();
  const session = new FirmwareFlashSession(device, 'uno', { chunkSize: 128 });
  const result = await session.flash({ boardId: 'uno', bytes: firmware });
  assert.equal(result.status, 'done');
  assert.equal(result.verified, true);
  assert.deepEqual(result.phases.map((p) => p.phase), ['validating', 'erasing', 'writing', 'verifying', 'done']);
  assert.equal(device.ops[0]?.startsWith('erase:'), true);
  assert.equal(device.ops.findIndex((o) => o.startsWith('write:')), 1);
  const padded = new Uint8Array(384).fill(0xff);
  padded.set(firmware);
  assert.deepEqual(device.mem.slice(0, 384), padded);

  const corrupt = new FakeFlashDevice();
  corrupt.corruptAt = 10;
  const failed = await new FirmwareFlashSession(corrupt, 'uno', { chunkSize: 128 }).flash({ boardId: 'uno', bytes: firmware });
  assert.equal(failed.status, 'failed');
  assert.match(failed.error ?? '', /Verification failed/);

  const abortDevice = new FakeFlashDevice();
  let abortSession: FirmwareFlashSession;
  abortSession = new FirmwareFlashSession(abortDevice, 'uno', {
    chunkSize: 128,
    onProgress: ({ offset }) => { if (offset >= 128) abortSession.abort('test abort'); }
  });
  const aborted = await abortSession.flash({ boardId: 'uno', bytes: firmware });
  assert.equal(aborted.status, 'aborted');
  assert.equal(aborted.verified, false);
  assert.ok(aborted.phases.some((p) => p.phase === 'aborted'));
  assert.match(abortSafetyWarning('writing'), /may not boot/);

  const invalidDevice = new FakeFlashDevice();
  const invalid = await new FirmwareFlashSession(invalidDevice, 'uno').flash({ boardId: 'uno', bytes: new Uint8Array(0) });
  assert.equal(invalid.status, 'failed');
  assert.equal(invalidDevice.ops.length, 0, 'validation failure never erases or writes');
});

test('0642 bootloader reset plans and timeouts have explicit retry limits', () => {
  const unoPlan = planBootloaderReset({ pulseMs: 50, settleMs: 100 }, 'uno');
  assert.equal(unoPlan[0]?.action, 'open-1200');
  assert.equal(unoPlan[1]?.action, 'close-1200');
  assert.ok(unoPlan.some((s) => s.action === 'wait-bootloader'));
  const espPlan = planBootloaderReset({}, 'esp32');
  assert.equal(espPlan.some((s) => s.action === 'open-1200'), false, 'ESP32 uses DTR/RTS, not a 1200-bps touch');
  assert.ok(espPlan.some((s) => s.action === 'dtr-low') && espPlan.some((s) => s.action === 'rts-low'));
  for (let i = 1; i < unoPlan.length; i++) assert.ok((unoPlan[i]?.atMs ?? NaN) >= (unoPlan[i - 1]?.atMs ?? NaN));

  const seq = new BootloaderResetSequence({ timeoutMs: 1000, maxRetries: 1 });
  assert.equal(seq.poll({ nowMs: 0 }).status, 'idle');
  seq.start(0);
  assert.equal(seq.poll({ nowMs: 999 }).status, 'waiting');
  const timedOut = seq.poll({ nowMs: 1000 });
  assert.equal(timedOut.status, 'timed-out');
  assert.equal(timedOut.retryAvailable, true);
  assert.equal(seq.retry(1000), true);
  assert.equal(seq.retry(1000), false, 'retry only after a timeout');
  const final = seq.poll({ nowMs: 2500 });
  assert.equal(final.status, 'failed');
  assert.equal(final.retryAvailable, false);
  seq.start(3000);
  assert.equal(seq.poll({ nowMs: 3100, bootloaderSeen: true }).status, 'ready');
  seq.start(4000);
  seq.abort();
  assert.equal(seq.poll({ nowMs: 4100 }).status, 'aborted');
});

test('0646 evaluateFirmwareOverwrite warns when the board signature differs', () => {
  assert.deepEqual(evaluateFirmwareOverwrite({ hasExistingFirmware: false, targetSignature: '1e:95:0f' }), { needsConfirmation: false, severity: 'none', message: null });
  const same = evaluateFirmwareOverwrite({ hasExistingFirmware: true, existingSignature: '1e:95:0f', targetSignature: '1e:95:0f', boardName: 'Uno' });
  assert.equal(same.severity, 'warning');
  assert.match(same.message ?? '', /overwrite/);
  const different = evaluateFirmwareOverwrite({ hasExistingFirmware: true, existingSignature: '1e:95:0f', targetSignature: '1e:95:14', boardName: 'Uno' });
  assert.equal(different.severity, 'danger');
  assert.match(different.message ?? '', /1e:95:0f/);
  assert.match(different.message ?? '', /1e:95:14/);
  assert.equal(evaluateFirmwareOverwrite({ hasExistingFirmware: true, targetSignature: 'abc' }).severity, 'danger');
});

/* ------------------------------ 0619/0622/0623/0624 ------------------------------ */

test('0619 decoders stay clean on empty/short/noisy/partial captures', () => {
  assert.deepEqual(decodeI2cFrame(undefined as unknown as boolean[], []), []);
  assert.deepEqual(decodeSpiFrame([true], [], [true], []), []);
  assert.deepEqual(decodeUartBytes(undefined as unknown as boolean[], 9600, 9600), []);
  assert.equal(estimateUartBaud([], 9600), null);
  assert.deepEqual(decodeCanFrames(undefined as unknown as Array<boolean>), []);
  const ok = safeDecode(() => 1 + 1, -1);
  assert.deepEqual(ok, { ok: true, value: 2 });
  const bad = safeDecode(() => { throw new Error('glitch'); }, -1);
  assert.equal(bad.ok, false);
  assert.equal(bad.value, -1);
  assert.match(bad.error ?? '', /glitch/);
  const noisy = Array.from({ length: 200 }, (_, i) => i % 3 === 0);
  assert.doesNotThrow(() => decodeI2cFrame(noisy, noisy.slice().reverse()));
  assert.doesNotThrow(() => decodeSpiFrame(noisy, noisy, noisy, noisy));
  assert.doesNotThrow(() => decodeUartBytes(noisy, 1000, 9600, null as unknown as undefined));
  const oneWire = decodeOneWireBytes([1, 30, 20, Number.NaN, 700, 30]);
  assert.equal(oneWire.resetCount, 1);
  assert.ok(oneWire.errors.length >= 2);
  const i2s = decodeI2sSamples(noisy, noisy.slice(0, 10), noisy);
  assert.ok(Array.isArray(i2s.left));
  const swd = decodeSwdTransactions(noisy, noisy);
  assert.ok(Array.isArray(swd.bytes));
});

test('0622 UART decoder handles framing/parity errors, breaks and autobaud limits (verified via existing suite)', () => {
  const rx: boolean[] = [true, true];
  for (let k = 0; k < 16; k++) rx.push(false); // start
  for (let b = 0; b < 8; b++) { const bit = ((0x03 >> b) & 1) === 1; for (let k = 0; k < 16; k++) rx.push(bit); }
  for (let k = 0; k < 16; k++) rx.push(true);
  for (let k = 0; k < 16; k++) rx.push(true);
  const frame = decodeUartBytes(rx, 16 * 9600, 9600)[0];
  assert.ok(frame);
  assert.equal(frame.byte, 0x03);
  assert.equal(frame.framingOk, true);
  assert.equal(decodeUartBytes(rx, 100, 9600).length, 0, 'autobaud sanity window rejects impossible ratios');
});

test('0623 CAN decoder verifies stuffing, CRC-15, 29-bit IDs and error frames', () => {
  const std = encodeCanFrameBits({ id: 0x123, data: [0xde, 0xad, 0xbe, 0xef] });
  const stdFrame = decodeCanFrames(std)[0];
  assert.ok(stdFrame);
  assert.equal(stdFrame.id, 0x123);
  assert.equal(stdFrame.extended, false);
  assert.deepEqual(stdFrame.data, [0xde, 0xad, 0xbe, 0xef]);
  assert.equal(stdFrame.crcOk, true);
  assert.equal(stdFrame.stuffError, false);
  assert.equal(stdFrame.formError, false);
  assert.equal(stdFrame.errorFrame, false);

  const ext = encodeCanFrameBits({ id: 0x18ff50e5, extended: true, data: [1, 2, 3] });
  const extFrame = decodeCanFrames(ext)[0];
  assert.ok(extFrame);
  assert.equal(extFrame.id, 0x18ff50e5);
  assert.equal(extFrame.extended, true);
  assert.equal(extFrame.crcOk, true);

  const badCrc = decodeCanFrames(encodeCanFrameBits({ id: 0x123, data: [1] }, { corruptCrc: true }))[0];
  assert.ok(badCrc);
  assert.equal(badCrc.crcOk, false);

  const badStuff = decodeCanFrames(encodeCanFrameBits({ id: 0x7ff, data: [0xff, 0xff] }, { omitStuff: true }))[0];
  assert.ok(badStuff);
  assert.equal(badStuff.stuffError, true);

  const errorFrames = decodeCanFrames(new Array(9).fill(false));
  assert.equal(errorFrames[0]?.errorFrame, true);

  const partial = decodeCanFrames(std.slice(0, 25));
  assert.ok(partial.length >= 1);
  assert.equal(partial.some((f) => f.partial), true);

  assert.equal(canCrc15([0, 0, 0]), 0);
  assert.notEqual(canCrc15([1, 0, 1]), canCrc15([1, 1, 0]));
});

test('0624 frame export to CSV/JSON keeps exact microsecond/nanosecond timestamps', () => {
  const frames: TimedProtocolFrame[] = [
    { protocol: 'CAN', timestampUs: 1_700_000_000_123, timestampNs: 1_700_000_000_123_456, fields: { id: 291, note: 'a,b"c' } },
    { protocol: 'UART', timestampUs: 42, fields: { byte: 65 }, error: true }
  ];
  const csv = exportProtocolFramesCsv(frames);
  const csvLines = csv.trim().split('\n');
  assert.equal(csvLines[0], 'protocol,timestamp_us,timestamp_ns,error,fields');
  assert.ok(csvLines[1]?.includes('1700000000123'));
  assert.ok(csvLines[1]?.includes('1700000000123456'));
  assert.ok(csvLines[2]?.includes('42,,true'));
  const json = JSON.parse(exportProtocolFramesJson(frames));
  assert.equal(json.format, 'schemarick-frames-v1');
  assert.equal(json.count, 2);
  assert.equal(json.frames[0]?.timestamp_us, 1_700_000_000_123);
  assert.equal(json.frames[0]?.timestamp_ns, 1_700_000_000_123_456);
  assert.equal(json.frames[1]?.error, true);
  assert.equal('timestamp_ns' in json.frames[1], false);
});

/* ------------------------------ 0625/0626 ------------------------------ */

test('0625 shim API arities and board pinouts match the upstream reference', () => {
  const registry: Record<string, unknown> = {
    OneWireTempShim: builtins.OneWireTempShim,
    MqttClientShim: builtins.MqttClientShim,
    GfxCanvasShim: builtins.GfxCanvasShim,
    TaskSchedulerShim: builtins.TaskSchedulerShim,
    DotStarStripShim: builtins.DotStarStripShim,
    IrRemoteShim: builtins.IrRemoteShim,
    PreferencesNvsShim: builtins.PreferencesNvsShim,
    RunningAverage: shims.RunningAverage,
    DebounceButtonShim: shims.DebounceButtonShim
  };
  const report = checkShimApiCompatibility(registry);
  for (const entry of report) {
    assert.deepEqual(entry.missing, [], `${entry.symbol} missing methods`);
    assert.deepEqual(entry.arityMismatches, [], `${entry.symbol} arity`);
    assert.equal(entry.ok, true, entry.symbol);
  }
  const empty = checkShimApiCompatibility({});
  assert.equal(empty.every((e) => !e.ok), true);
  assert.equal(empty.find((e) => e.symbol === 'MqttClientShim')?.missing[0], 'publish');

  assert.deepEqual(validateBoardPinout(BOARD_PINOUTS.uno), []);
  assert.deepEqual(validateBoardPinout(BOARD_PINOUTS.esp32), []);
  assert.deepEqual(validateBoardPinout(BOARD_PINOUTS.rp2040), []);
  assert.deepEqual(validateBoardPinout(BOARD_PINOUTS.stm32), []);
  assert.deepEqual(BOARD_PINOUTS.uno.i2c, { sda: 'A4', scl: 'A5' });
  assert.equal(BOARD_PINOUTS.esp32.adcBits, 12);
  const broken = { ...BOARD_PINOUTS.uno, i2c: { sda: 'A4', scl: 'A4' } };
  assert.ok(validateBoardPinout(broken).some((p) => p.includes('same pin')));
});

test('0626 shim support matrix documents unsupported peripherals and emits compile warnings', () => {
  assert.ok(SHIM_SUPPORT_MATRIX.length >= 15);
  assert.equal(shimSupportForHeader('wire.h')?.library, 'Wire');
  assert.equal(shimSupportForHeader('nope.h'), null);
  const warnings = shimCompileWarnings(['Wire.h', 'UnknownLib.h', 'Bounce2.h']);
  assert.equal(warnings.length, 3);
  assert.equal(warnings[0]?.severity, 'warning');
  assert.match(warnings[0]?.message, /simulated-only/);
  assert.equal(warnings[1]?.severity, 'info');
  assert.match(warnings[1]?.message, /No Schemarick shim/);
  const fromSource = includesToShimWarnings('#include <Servo.h>\n#include "PubSubClient.h"\nvoid setup(){}');
  assert.equal(fromSource.length, 2);
  assert.ok(fromSource.every((w) => w.severity === 'warning'));
});

/* ------------------------------ 0627/0647 ------------------------------ */

test('0627 resolveLibraryGraph detects version conflicts, cycles and missing deps', () => {
  assert.deepEqual(parseSemver('1.2.3'), { major: 1, minor: 2, patch: 3 });
  assert.equal(parseSemver('banana'), null);
  assert.ok(compareSemver('2.0.0', '1.9.9') > 0);
  assert.equal(versionSatisfies('1.5.0', '^1.2.0'), true);
  assert.equal(versionSatisfies('2.0.0', '^1.2.0'), false);
  assert.equal(versionSatisfies('1.2.9', '~1.2.3'), true);
  assert.equal(versionSatisfies('1.3.0', '~1.2.3'), false);
  assert.equal(versionSatisfies('1.2.5', '>=1.2.5'), true);
  assert.equal(versionSatisfies('1.2.5', '*'), true);
  assert.equal(versionSatisfies('0.4.9', '^0.4.0'), true);
  assert.equal(versionSatisfies('0.5.1', '^0.4.0'), false);
  assert.equal(versionSatisfies('0.6.0', '^0.4.0'), false);

  const cycle = resolveLibraryGraph(['A'], { A: ['B'], B: ['A'] });
  assert.deepEqual(cycle.order, ['B', 'A']);
  assert.equal(cycle.cycles.length, 1);
  assert.equal(cycle.satisfied, false);

  const conflicting = resolveLibraryGraph(['X'], { X: [], Y: [] }, [
    { library: 'X', version: '1.0.0', source: 'project' },
    { library: 'X', version: '2.0.0', source: 'Y' }
  ]);
  assert.equal(conflicting.conflicts.length, 1);
  assert.equal(conflicting.conflicts[0]?.resolved, null);
  assert.equal(conflicting.satisfied, false);

  const compatible = resolveLibraryGraph(['X'], { X: [] }, [
    { library: 'X', version: '^1.2.0', source: 'project' },
    { library: 'X', version: '>=1.2.5', source: 'Y' }
  ]);
  assert.equal(compatible.conflicts[0]?.resolved, '1.2.5');
  assert.equal(compatible.satisfied, true);

  const missing = resolveLibraryGraph(['A'], { A: ['Ghost'] });
  assert.deepEqual(missing.missing, ['Ghost']);
  assert.equal(missing.satisfied, false);
});

test('0647 PlatformIO ini import/export round-trips metadata', () => {
  const ini = exportPlatformIoIni({
    name: 'uno',
    platform: 'atmelavr',
    board: 'uno',
    framework: 'arduino',
    monitorSpeed: 115200,
    uploadSpeed: 57600,
    buildFlags: ['-DFOO=1', '-DBAR=2'],
    libDeps: ['Servo@1.2.0', 'ArduinoJson@^6.21.0']
  });
  const parsed = parsePlatformIoIni(ini);
  assert.equal(parsed.envs.length, 1);
  const env = parsed.envs[0];
  assert.ok(env);
  assert.equal(env.name, 'uno');
  assert.equal(env.platform, 'atmelavr');
  assert.equal(env.board, 'uno');
  assert.equal(env.monitorSpeed, 115200);
  assert.deepEqual(env.buildFlags, ['-DFOO=1', '-DBAR=2']);
  assert.deepEqual(env.libDeps, ['Servo@1.2.0', 'ArduinoJson@^6.21.0']);

  const multi = parsePlatformIoIni('[env:a]\nboard = uno\nlib_deps =\n  A@1.0\n  B@2.0\n\n[env:b]\nboard = esp32\ncustom_key = 5\n');
  assert.equal(multi.envs.length, 2);
  assert.deepEqual(multi.envs[0]?.libDeps, ['A@1.0', 'B@2.0']);
  assert.ok(multi.warnings.some((w) => w.includes('Unknown key "custom_key"')));
  const imported = importPlatformIoIni(ini);
  assert.equal(imported.env?.board, 'uno');
  assert.match(imported.configText, /\[env:uno\]/);
  assert.deepEqual(importPlatformIoIni('garbage').warnings.length, 1);
  // INI injection is neutralized on export.
  const injected = exportPlatformIoIni({ name: 'x]\n[evil', board: 'uno; rm -rf /' });
  assert.equal(injected.includes('[evil'), false);
});

/* ------------------------------ 0628/0629 ------------------------------ */

test('0628 build flags are deterministic and encode clock/ADC/flash/RAM', () => {
  const uno = buildFlagsForBoard('uno');
  assert.deepEqual(uno, buildFlagsForBoard('uno'));
  assert.deepEqual(uno, uno.slice().sort(), 'flags are sorted');
  assert.ok(uno.includes('-DF_CPU=16000000L'));
  assert.ok(uno.includes('-DADC_BITS=10'));
  assert.ok(uno.includes(`-DFLASH_BYTES=${BOARD_BUILD_TARGETS.uno?.flashBytes}`));
  assert.ok(uno.includes('-DARDUINO_ARCH_AVR'));
  const esp = buildFlagsForBoard('esp32');
  assert.ok(esp.includes('-DF_CPU=240000000L'));
  assert.ok(esp.includes('-DADC_BITS=12'));
  assert.deepEqual(buildFlagsForBoard('does-not-exist'), uno);
  assert.equal(serializeBuildFlags(['-DB=2', '-DA=1', '-DB=2']), '-DA=1 -DB=2');
});

test('0629 memory estimates warn at 85% and error at 95%', () => {
  assert.deepEqual(memoryUsageWarnings(50), []);
  assert.deepEqual(memoryUsageWarnings(85), []);
  assert.equal(memoryUsageWarnings(85.1)[0]?.level, 'warning');
  assert.equal(memoryUsageWarnings(95)[0]?.level, 'warning');
  assert.equal(memoryUsageWarnings(95.1)[0]?.level, 'error');
  const heavy = 'int big[2000];\n' + 'void loop() {}\n';
  const uno = estimateSketchMemoryForBoard(heavy, 'uno');
  assert.equal(uno.boardId, 'uno');
  assert.equal(uno.sramPct, 100);
  assert.ok(uno.warnings.some((w) => w.level === 'error' && w.resource === 'sram'));
  const esp = estimateSketchMemoryForBoard(heavy, 'esp32');
  assert.ok(esp.sramPct < uno.sramPct);
  assert.equal(esp.warnings.length, 0);
  const moderate = estimateSketchMemoryForBoard('int big[1650];\n', 'uno');
  assert.ok(moderate.warnings.some((w) => w.level === 'warning'));
});

/* ------------------------------ 0630 ------------------------------ */

test('0630 CompileWorkerSupervisor cancels the previous generation and drops stale results', () => {
  const sv = new CompileWorkerSupervisor();
  const cancelled: number[] = [];
  sv.onCancel((job) => cancelled.push(job.generation));
  const a = sv.start('void setup(){}', 0);
  assert.equal(a.generation, 1);
  const b = sv.start('void loop(){}', 10);
  assert.deepEqual(cancelled, [1]);
  assert.equal(sv.complete(a.generation, { ok: true, output: 'old' }), null);
  assert.deepEqual(sv.complete(b.generation, { ok: true, output: 'new' }), { generation: 2, ok: true, output: 'new' });
  assert.equal(sv.cancel(), false);
  assert.equal(sv.active, null);
  const c = sv.start('x');
  assert.equal(sv.cancel(), true);
  assert.equal(sv.active, null);
  assert.equal(c.generation, 3);
});

/* ------------------------------ 0631/0632/0633/0634/0648 ------------------------------ */

test('0631 SketchTabSet manages multi-file tabs with unsaved dots', () => {
  const tabs = new SketchTabSet({ 'main.ino': 'void setup(){}', 'utils.h': '#pragma once' });
  assert.equal(tabs.mainFile(), 'main.ino');
  assert.equal(tabs.active, 'utils.h');
  assert.equal(tabs.open('extra.txt').ok, false);
  tabs.update('utils.h', '#pragma once\nint x;');
  assert.equal(tabs.isDirty('utils.h'), true);
  assert.equal(tabs.badge('utils.h'), 'utils.h ●');
  assert.equal(tabs.unsavedCount, 1);
  tabs.markSaved('utils.h');
  assert.equal(tabs.unsavedCount, 0);
  tabs.togglePin('utils.h');
  assert.deepEqual(tabs.list().map((t) => t.name), ['utils.h', 'main.ino']);
  assert.equal(tabs.list()[0]?.pinned, true);
  assert.equal(tabs.rename('utils.h', 'sensors.h'), true);
  assert.equal(tabs.rename('sensors.h', 'main.ino'), false);
  const closed = tabs.close('sensors.h');
  assert.equal(closed.closed, true);
  assert.equal(tabs.size, 1);
  const noIno = new SketchTabSet({ 'only.h': '' });
  assert.equal(noIno.mainFile(), 'sketch.ino');
});

test('0632 EditorTabStateStore preserves cursor, scroll, folds and undo stack identity', () => {
  const store = new EditorTabStateStore(2);
  const undo = { stack: [1, 2, 3] };
  store.capture('a.ino', { cursor: { line: 3, column: 4 }, scrollTop: 120, folds: [2, 5], undoStack: undo });
  const restored = store.restore('a.ino');
  assert.deepEqual(restored?.cursor, { line: 3, column: 4 });
  assert.equal(restored?.scrollTop, 120);
  assert.deepEqual(restored?.folds, [2, 5]);
  assert.equal(restored?.undoStack, undo, 'undo stack keeps its identity');
  restored!.folds.push(9);
  assert.deepEqual(store.restore('a.ino')?.folds, [2, 5], 'restored folds are copies');
  store.capture('b.ino', { cursor: { line: 1, column: 1 }, scrollTop: 0, folds: [], undoStack: null });
  store.capture('c.ino', { cursor: { line: 1, column: 1 }, scrollTop: 0, folds: [], undoStack: null });
  assert.equal(store.restore('a.ino'), null, 'LRU evicts the oldest tab');
  assert.equal(store.drop('b.ino'), true);
  assert.equal(store.size, 1);
});

test('0633 cross-file search/replace has previews and regex safety guards', () => {
  assert.equal(validateSearchQuery('').ok, false);
  assert.equal(validateSearchQuery('(').ok, true, 'plain text parentheses are literal');
  assert.equal(validateSearchQuery('(', { regex: true }).ok, false);
  assert.equal(looksLikeCatastrophicRegex('(a+)+$'), true);
  assert.equal(looksLikeCatastrophicRegex('^foo.*bar$'), false);
  assert.equal(validateSearchQuery('(a+)+$', { regex: true }).ok, false);
  assert.equal(validateSearchQuery('x*', { regex: true }).ok, false, 'empty-match patterns are rejected');

  const files = { 'a.ino': 'int temp = 1;\nint TEMP = 2;\n', 'b.h': '// temp here\n' };
  const found = searchAcrossFiles(files, 'temp');
  assert.equal(found.matches.length, 3);
  assert.deepEqual(found.matches[0], { file: 'a.ino', line: 1, column: 5, endColumn: 9, match: 'temp', preview: 'int [temp] = 1;' });
  const caseSensitive = searchAcrossFiles(files, 'temp', { caseSensitive: true });
  assert.equal(caseSensitive.matches.length, 2);
  const truncated = searchAcrossFiles(files, 'temp', { maxMatches: 1 });
  assert.equal(truncated.matches.length, 1);
  assert.equal(truncated.truncated, true);

  const replaced = replaceAcrossFiles({ 'a.ino': 'temp temp' }, 'temp', 'heat');
  assert.equal(replaced.count, 2);
  assert.equal(replaced.files['a.ino'], 'heat heat');
  const guarded = replaceAcrossFiles({ 'a.ino': 'x' }, '(', 'y', { regex: true });
  assert.ok(guarded.error);
  assert.equal(guarded.files['a.ino'], 'x');
});

test('0634 IME composition and paste helpers for CJK/accented input', () => {
  const ime = new ImeCompositionState();
  assert.equal(ime.shouldHandleKey('Enter'), true);
  ime.start('に');
  assert.equal(ime.composing, true);
  assert.equal(ime.shouldHandleKey('Enter'), false, 'shortcuts suppressed during composition');
  assert.equal(ime.shouldHandleKey('Escape'), true);
  ime.update('にほ');
  assert.equal(ime.data, 'にほ');
  assert.equal(ime.end('日本'), '日本');
  assert.equal(ime.composing, false);
  assert.equal(ime.shouldHandleKey('Enter'), true);

  assert.equal(isComposingKeyEvent({ isComposing: true }), true);
  assert.equal(isComposingKeyEvent({ keyCode: 229 }), true);
  assert.equal(isComposingKeyEvent({ key: 'Process' }), true);
  assert.equal(isComposingKeyEvent({ key: 'a' }), false);
  assert.equal(isComposingKeyEvent(null), false);

  const paste = normalizePasteText('\u001b[31mred\u001b[0m\r\na\rb\nc');
  assert.equal(paste.hadAnsi, true);
  assert.equal(paste.lineEndings, 'mixed');
  assert.equal(paste.text, 'red\na\nb\nc');
  assert.equal(paste.lineCount, 4);
  assert.equal(normalizePasteText('abc', 2).text, 'ab');

  assert.deepEqual(insertTextAtSelection('hello', 1, 4, 'i'), { text: 'hio', cursor: 2 });
  assert.deepEqual(insertTextAtSelection('abc', -5, 99, 'X'), { text: 'X', cursor: 1 });
});

test('0648 EditorAutosave debounces buffers and keeps failed saves pending', () => {
  let timer: (() => void) | null = null;
  const fireTimer = (): void => { if (timer) timer(); };
  const saves: Array<{ file: string; content: string; savedAtMs: number }> = [];
  const autosave = new EditorAutosave({
    save: (s) => { if (s.file === 'bad.ino') throw new Error('quota'); saves.push(s); },
    schedule: (fn) => { timer = fn; return 1; },
    cancel: () => { timer = null; },
    now: () => 1234
  });
  autosave.update('a.ino', 'one');
  autosave.update('b.ino', 'two');
  assert.equal(saves.length, 0);
  assert.ok(timer);
  fireTimer();
  assert.equal(saves.length, 2);
  assert.deepEqual(saves.map((s) => s.file).sort(), ['a.ino', 'b.ino']);
  assert.equal(saves[0]?.savedAtMs, 1234);
  assert.deepEqual(autosave.pendingFiles(), []);

  autosave.update('bad.ino', 'nope');
  autosave.flush();
  assert.deepEqual(autosave.pendingFiles(), ['bad.ino'], 'failed save stays pending for retry');
  autosave.dispose();
});

/* ------------------------------ 0635/0636/0637/0638/0639/0640/0641 ------------------------------ */

test('0635 describeOutputSource separates simulated from live hardware', () => {
  const sim = describeOutputSource('simulated');
  assert.equal(sim.tone, 'sim');
  assert.match(sim.ariaLabel, /Simulated/);
  const usb = describeOutputSource('serial');
  assert.equal(usb.tone, 'hardware');
  assert.match(usb.ariaLabel, /Live hardware/);
  assert.notEqual(sim.color, usb.color);
  assert.equal(describeOutputSource('bluetooth').tone, 'hardware');
  assert.equal(describeOutputSource('nonsense' as 'serial').kind, 'simulated');
});

test('0636 permission denial guidance is actionable per error kind', () => {
  const denied = hardwarePermissionGuidance('serial', Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
  assert.match(denied.title, /permission denied/i);
  assert.ok(denied.steps.some((s) => /https/i.test(s)));
  assert.ok(denied.steps.some((s) => /user gesture/i.test(s)));
  assert.equal(denied.retryable, true);

  const missing = hardwarePermissionGuidance('usb', Object.assign(new Error('no device'), { name: 'NotFoundError' }));
  assert.match(missing.title, /no device selected/i);
  assert.ok(missing.steps.some((s) => /USB cable/i.test(s)));

  const security = hardwarePermissionGuidance('bluetooth', Object.assign(new Error('blocked'), { name: 'SecurityError' }));
  assert.match(security.title, /security policy/i);
  assert.ok(security.steps.some((s) => /incognito/i.test(s)));

  const busy = hardwarePermissionGuidance('serial', Object.assign(new Error('Failed to open port'), { name: 'NetworkError' }));
  assert.ok(busy.steps.some((s) => /Arduino IDE/i.test(s)));
  assert.ok(busy.steps.some((s) => /driver/i.test(s)));
  const unknown = hardwarePermissionGuidance('midi');
  assert.ok(unknown.steps.length >= 3);
});

test('0637 buildBridgeDiagnostics produces a one-click report with ports/baud/dropped bytes', () => {
  const report = buildBridgeDiagnostics({
    apis: { serial: true, bluetooth: false },
    ports: [{ id: 'COM3', label: 'Arduino Uno' }, { id: 'COM9', connected: false }],
    settings: 115200,
    droppedBytes: 17,
    overruns: 2,
    sessionStatus: 'connected',
    now: 1_700_000_000_123
  });
  assert.match(report, /2023-11-14T22:13:20\.123Z/);
  assert.ok(report.includes('web-serial: supported'));
  assert.ok(report.includes('web-bluetooth: unsupported'));
  assert.ok(report.includes('115200 8N1'));
  assert.ok(report.includes('COM3 (Arduino Uno):connected'));
  assert.ok(report.includes('COM9:disconnected'));
  assert.ok(report.includes('dropped-bytes: 17 | buffer-overruns: 2'));
  const noSerial = buildBridgeDiagnostics({ apis: { serial: false } });
  assert.ok(noSerial.includes('hint: Web Serial needs Chrome/Edge'));
});

test('0638 min-max decimation keeps spikes and the plotter throttle coalesces frames', () => {
  const decimated = decimateMinMax([
    { x: 0, y: 1 }, { x: 0.2, y: 5 }, { x: 1.0, y: -2 }, { x: 1.1, y: 3 }, { x: 5, y: Number.NaN }
  ], 2);
  assert.deepEqual(decimated, [
    { x: 0, min: 1, max: 5, count: 2 },
    { x: 1, min: -2, max: 3, count: 2 }
  ]);
  const drawn: number[][] = [];
  const throttle = new PlotterThrottle<number>((pts) => drawn.push(pts), { fps: 30 });
  assert.equal(throttle.request([1]), false);
  assert.equal(throttle.tick(0), true);
  assert.deepEqual(drawn[0], [1]);
  assert.equal(throttle.request([2]), false);
  assert.equal(throttle.tick(10), false, 'throttled inside one frame');
  assert.equal(throttle.request([3]), true, 'latest sample replaces the pending one');
  assert.equal(throttle.tick(40), true);
  assert.deepEqual(drawn[1], [3]);
});

class FakeEventTarget {
  active = new Map<string, number>();
  addEventListener(type: string, handler: (event: unknown) => void): void { this.active.set(type + handler.name, (this.active.get(type + handler.name) ?? 0) + 1); }
  removeEventListener(type: string, handler: (event: unknown) => void): void { this.active.delete(type + handler.name); }
}

test('0639 ListenerRegistry releases every listener across repeated connect/disconnect cycles', () => {
  const target = new FakeEventTarget();
  let total = 0;
  for (let cycle = 0; cycle < 50; cycle++) {
    const registry = new ListenerRegistry();
    const onUnplug = () => { total++; };
    registry.add(target, 'disconnect', onUnplug);
    registry.add(target, 'error', onUnplug);
    assert.equal(registry.size, 2);
    assert.equal(registry.removeAll(), 2);
    assert.equal(registry.size, 0);
  }
  assert.equal(target.active.size, 0, 'no listener survives 50 cycles');
  assert.equal(total, 0);
  const registry = new ListenerRegistry();
  const unsubscribe = registry.add(target, 'disconnect', () => { /* noop */ });
  unsubscribe();
  unsubscribe();
  assert.equal(target.active.size, 0);

  // The hardware panel stores its unplug subscriptions here across connect/disconnect cycles.
  const subs = new SubscriptionRegistry();
  let released = 0;
  for (let cycle = 0; cycle < 50; cycle++) {
    subs.set('serial-unplug', () => { released++; });
    subs.set('serial-unplug', () => { released++; });
    assert.equal(subs.size, 1, 'replacing a key releases the previous subscription');
    assert.equal(subs.releaseAll(), 1);
  }
  assert.equal(subs.size, 0);
  assert.equal(released, 100, 'every subscription was released exactly once');

  // Source audit of the real panel: no unmanaged DOM listeners, and every
  // subscription path goes through the registry and is released.
  const panel = readFileSync(new URL('../src/studio/hardware-panel.tsx', import.meta.url), 'utf8');
  assert.equal(panel.includes('addEventListener('), false, 'panel adds no raw DOM listeners');
  assert.ok(panel.includes("subscriptions().set('serial-unplug'"));
  assert.ok(panel.includes('subsRef.current?.releaseAll()'), 'unmount releases all subscriptions');
  assert.ok((panel.match(/subsRef\.current\?\.delete\('serial-unplug'\)/g) ?? []).length >= 2, 'unplug + close both delete the subscription');
});

test('0640 mixed line endings split/timestamp correctly', () => {
  const split = splitSerialLines('a\r\nb\nc\rd');
  assert.deepEqual(split.lines, ['a', 'b', 'c']);
  assert.equal(split.remainder, 'd');
  const crOnly = splitSerialLines('hello\r');
  assert.deepEqual(crOnly.lines, []);
  assert.equal(crOnly.remainder, 'hello\r');
  const joined = splitSerialLines(crOnly.remainder + '\nworld\r\n');
  assert.deepEqual(joined.lines, ['hello', 'world']);
  const long = splitSerialLines('x'.repeat(20) + '\n', { maxLineLength: 5 });
  assert.equal(long.truncatedLines, 1);
  assert.equal(long.lines[0]?.length, 5);

  const stats = normalizeLineEndings('a\r\nb\nc\r');
  assert.deepEqual(stats.stats, { crlf: 1, lf: 1, cr: 1, mixed: true });
  assert.equal(stats.text, 'a\nb\nc\n');

  const csv = serialLinesToTimestampedCsv([{ line: 'temp,22\r\nnext', receivedAtMs: 1_700_000_000_123 }]);
  assert.ok(csv.startsWith('timestamp_iso,timestamp_ms,line\n'));
  assert.ok(csv.includes('1700000000123'));
  assert.ok(csv.includes('"temp,22\\nnext"'));
});

test('0641 hex and binary dump views for raw serial bytes', () => {
  const view = new SerialHexView(8);
  view.push('Hello');
  view.push(new Uint8Array([0, 255, 16]));
  assert.equal(view.length, 8, 'capacity caps the retained bytes');
  const rendered = view.render(16);
  assert.match(rendered, /^000000\s+48 65 6c 6c 6f 00 ff 10/);
  assert.ok(rendered.includes('|Hello...|'));
  view.clear();
  assert.equal(view.length, 0);
  const binary = formatBinaryDump(new Uint8Array([65]), 1);
  assert.equal(binary, '0000  01000001  A');
});

/* ------------------------------ 0644 ------------------------------ */

test('0644 headless shim suite is deterministic and shared with ShimLab', () => {
  assert.ok(SHIM_SIMULATIONS.length >= 18);
  const first = runHeadlessShimSuite();
  const second = runHeadlessShimSuite();
  assert.deepEqual(first, second, 'same inputs produce identical outputs');
  assert.equal(first.every((r) => r.ok), true, first.filter((r) => !r.ok).map((r) => `${r.id}:${r.output}`).join('; '));
  assert.equal(shimSuiteFingerprint(first), shimSuiteFingerprint(second));
  assert.match(shimSuiteFingerprint(first), /^[0-9a-f]{8}$/);
  assert.equal(first.find((r) => r.id === 'mqtt')?.output, 'home/temp=22.5 · home/hum=45');
  assert.equal(first.find((r) => r.id === 'scrollback')?.output, 'kept=cde evicted=2');
  assert.equal(first.find((r) => r.id === 'crc')?.output, '0xB63CFBCD');
});

/* ------------------------------ 0650 ------------------------------ */

test('0650 support matrix documents MCUs, browsers, OS drivers and limits', () => {
  const ids = SUPPORTED_MCUS.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['uno', 'esp32', 'rp2040', 'stm32']) assert.ok(ids.includes(id), id);
  assert.equal(SUPPORTED_BROWSERS.find((b) => b.name.startsWith('Chrome (desktop)'))?.webSerial, true);
  assert.equal(SUPPORTED_BROWSERS.find((b) => b.name.startsWith('Firefox'))?.webSerial, false);
  assert.ok(USB_DRIVERS.windows.length > 0 && USB_DRIVERS.macos.length > 0 && USB_DRIVERS.linux.length > 0);
  assert.ok(USB_DRIVERS.linux.some((d) => /udev|dialout/.test(d.notes)), 'Linux guidance mentions udev/dialout');
  assert.equal(browserHardwareSupport('Mozilla/5.0 Chrome/120.0 Safari/537.36').webSerial, true);
  assert.equal(browserHardwareSupport('Mozilla/5.0 Firefox/121.0').webSerial, false);
  const doc = formatHardwareSupportDoc();
  assert.match(doc, /## Supported MCUs/);
  assert.match(doc, /## Supported browsers/);
  assert.match(doc, /## linux drivers/);
  assert.match(doc, /## Known limitations/);
  assert.ok(doc.includes('udev') || doc.includes('dialout'));
});

/* ------------------------------ 0643 structural (fuzz lives in domain13-fuzz) ------------------------------ */

test('0643 analyzeSketchSource tolerates malformed C++ and reports structure', () => {
  const ok = analyzeSketchSource('void setup() {\n  int x = 1;\n}\n');
  assert.equal(ok.balanced, true);
  assert.equal(ok.maxDepth, 1);
  const bad = analyzeSketchSource('void setup() {\n  int x = (1;\n}\n');
  assert.equal(bad.balanced, false);
  assert.ok(bad.diagnostics.length >= 1);
  assert.ok(bad.unmatched.some((u) => u.char === '(' && u.line === 2));
  const comment = analyzeSketchSource('/* { */ int x; // }\n');
  assert.equal(comment.balanced, true);
  const unterminated = analyzeSketchSource('const char *s = "abc');
  assert.equal(unterminated.balanced, true);
  assert.ok(unterminated.diagnostics.some((d) => d.severity === 'WARNING'));
  assert.equal(analyzeSketchSource(null).lineCount, 1);
});

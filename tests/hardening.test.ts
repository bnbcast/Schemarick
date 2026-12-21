import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZip, crc32, sanitizeZipEntryName } from '../src/studio/zip.ts';
import { b64urlEncodeBytes, decodeShareCode, encodeShareCode, sanitizeFiles, sanitizeParams } from '../src/studio/share.ts';
import { buildDiagnosticBundle, clearLogs, getRecentLogs, logEvent, redactSensitiveText } from '../src/studio/diagnostics.ts';
import {
  analyzeBomRisk,
  analyzeThermalDerating,
  computeMicrostripImpedance,
  escapeCsvCell,
  IndustrialAuditLog
} from '../src/studio/industrial-engine.ts';
import { clampCamera, screenToWorld, worldToScreen } from '../src/studio/camera.ts';
import { cloneSnapshot, pushHistory, popUndo, popRedo } from '../src/studio/history.ts';
import { csvCell } from '../src/studio/helpers.ts';
import { createProjectEntry, loadProjectsIndex } from '../src/studio/projects.ts';
import { CallStackTracker, evalSafeWatchExpr, formatGhostValueHint } from '../src/studio/compiler-runtime.ts';
import { createRectBoardOutline, validateBoardOutline } from '../src/studio/pcb-export-helpers.ts';
import { decodeUartBytes } from '../src/studio/protocol-decoders.ts';
import { parseInventoryCsv } from '../src/studio/part-library-tools.ts';
import { microstripImpedanceOhm, heatsinkThermalCPerW } from '../src/studio/ee-calculators.ts';
import { componentPowerColor, quantizeAdcSample } from '../src/studio/sim-instruments.ts';
import { expandBusNotation } from '../src/studio/eda-format-tools.ts';
import { ErcWaiverList } from '../src/studio/schematic-tools.ts';
import { DipSwitchBank, RotarySwitchState } from '../src/studio/pcb-ui-helpers.ts';
import { stripedWireSvg, snapToBreadboardGrid } from '../src/studio/wire-tools.ts';
import { createViaSpec, generateHatchedPourLines } from '../src/studio/pcb-autoroute.ts';
import { SpatialGridIndex } from '../src/studio/perf-utils.ts';
import { FuseModel, bridgeRectifierOutputV, checkThermalWattageExceeded } from '../src/studio/power-sim-tools.ts';
import { dcMotorStep, encodeSevenSegDigit, pressureToAltitudeM } from '../src/studio/sensor-models.ts';
import { solveWheatstoneBridge, solenoidInductanceUh } from '../src/studio/control-logic-tools.ts';
import { VirtualMqttBroker, SpiFlashMemory } from '../src/studio/comms-buses.ts';
import { NeoPixelStrip, Max7219Matrix, VirtualSdFs } from '../src/studio/robotics-sensors.ts';
import { evaluateBreakpointCondition, formatLogpoint, evaluateWatches } from '../src/studio/debugger-core.ts';
import { checkMaxComponentHeight, thermalFalseColor } from '../src/studio/viewer3d-tools.ts';
import { CollabSignalingGuard, formatStorageQuota, hasRolePermission, isSecureCollabEndpoint } from '../src/studio/collab-tools.ts';
import { createDistortionCurve } from '../src/studio/audio-synth.ts';
import { bitmapToProgmemC, bitBreakdown } from '../src/studio/codegen-tools.ts';
import { recommendDecouplingCaps } from '../src/studio/education-tools.ts';
import { findUnusedIncludes, exportPlatformIoFiles } from '../src/studio/library-tools.ts';
import { parseSerialPlotLine, serialSamplesToCsv, formatHexDump } from '../src/studio/serial-tools.ts';
import { readFileSync } from 'node:fs';
import {
  isSafeGitRefName,
  redactGitSecrets,
  sanitizeTagName,
  validateGitRemoteUrl
} from '../src/studio/git-vcs.ts';
import { HardwareConsentGate, evaluateHardwarePrompt, validateRelayUrl } from '../src/studio/hardware-bridge.ts';
import { sanitizeSvgArtwork } from '../src/studio/svg-art.ts';

test('crc32 matches standard IEEE test vector for "123456789"', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('sanitizeZipEntryName blocks zip-slip, absolute paths, drive letters, and illegal chars', () => {
  assert.equal(sanitizeZipEntryName('../../etc/passwd'), 'etc/passwd');
  assert.equal(sanitizeZipEntryName('C:\\Windows\\System32\\cmd.exe'), 'Windows/System32/cmd.exe');
  assert.equal(sanitizeZipEntryName('gerber/top:layer?.gtl'), 'gerber/top_layer_.gtl');
  assert.equal(sanitizeZipEntryName('../../../'), 'file.bin');
  assert.equal(sanitizeZipEntryName('bad\0name.txt'), 'badname.txt');
});

test('buildZip produces byte-for-byte deterministic output regardless of input ordering', () => {
  const z1 = buildZip([
    { name: 'b.gtl', content: 'G04 top*' },
    { name: 'a.drl', content: 'M48' }
  ]);
  const z2 = buildZip([
    { name: 'a.drl', content: 'M48' },
    { name: 'b.gtl', content: 'G04 top*' }
  ]);
  assert.deepEqual(z1, z2);
});

test('share sanitizers block prototype pollution and path traversal', () => {
  const params = sanitizeParams(JSON.parse('{"__proto__":{"polluted":true},"constructor":"bad","hue":999,"ok":true}'));
  assert.equal(Object.prototype.hasOwnProperty.call(params, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(params, 'constructor'), false);
  assert.equal(params.hue, 360);
  assert.equal(params.ok, true);

  const files = sanitizeFiles({ '../evil.ino': 'bad', 'sub/main.ino': 'bad', 'main.ino': 'void setup(){}' });
  assert.deepEqual(Object.keys(files), ['main.ino']);
});

test('encodeShareCode and decodeShareCode round-trip and reject empty/oversized payloads', async () => {
  const encoded = await encodeShareCode({ v: 1, title: 'RC Filter' });
  const decoded = await decodeShareCode(encoded) as { v: number; title: string };
  assert.deepEqual(decoded, { v: 1, title: 'RC Filter' });
  await assert.rejects(() => decodeShareCode(''), /empty/i);
  await assert.rejects(() => decodeShareCode('S0.' + 'A'.repeat(2_000_010)), /maximum/i);
});

test('diagnostics redacts sensitive paths, tokens, and emails and deduplicates repeated logs', () => {
  clearLogs();
  const redacted = redactSensitiveText('Error in C:\\Users\\Alice\\proj Authorization: Bearer secret123 alice@example.com');
  assert.equal(redacted.includes('Alice'), false);
  assert.equal(redacted.includes('secret123'), false);
  assert.equal(redacted.includes('alice@example.com'), false);

  logEvent('WARN', 'drc', 'Clearance warning');
  logEvent('WARN', 'drc', 'Clearance warning');
  const logs = getRecentLogs(10);
  assert.equal(logs.length, 1);
  assert.equal(logs[0]?.count, 2);

  const bundle = buildDiagnosticBundle([], [], ['Failed at /home/bob/file.ts']);
  assert.equal(bundle.recentErrors[0]?.includes('/home/bob'), false);
  assert.equal(typeof bundle.wasmSupported, 'boolean');
});

test('escapeCsvCell protects against formula injection and RFC-4180 delimiters', () => {
  assert.equal(escapeCsvCell('=cmd|"/C calc"!A0'), '"\'=cmd|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(escapeCsvCell('@risk'), "'@risk");
  assert.equal(escapeCsvCell(-5.25), '-5.25');
  assert.equal(escapeCsvCell('10k, 1%'), '"10k, 1%"');
});

test('industrial engine handles NaN, negative values, and ambient >= maxJunctionC safely', () => {
  const thermal = analyzeThermalDerating(
    [{ ref: 'U1', name: 'LDO', powerW: Number.NaN, thetaJaCPerW: -10, maxJunctionC: 100 }],
    105
  );
  assert.equal(thermal[0]?.status, 'OVER_TEMP');
  assert.equal(Number.isFinite(thermal[0]?.junctionC), true);

  const bom = analyzeBomRisk([{ slug: 'r-10k', qty: -5, unitPriceUsd: Number.NaN, lifecycle: 'Active', alternateCount: 1 }]);
  assert.equal(bom.totalParts, 0);
  assert.equal(bom.extendedCostUsd, 0);

  const si = computeMicrostripImpedance({ traceWidthMm: Number.NaN, dielectricHeightMm: Number.NaN });
  assert.equal(Number.isFinite(si.z0Ohm), true);
});

test('IndustrialAuditLog hash chain verifies cleanly and detects tampering', () => {
  const log = new IndustrialAuditLog(20);
  log.record('INFO', 'erc', 'Passed 0 errors');
  log.record('INFO', 'drc', 'Passed 0 errors');
  log.record('WARN', 'bom', 'Single-source resistor R4');
  assert.deepEqual(log.verifyChain(), { valid: true, brokenIndex: null });

  // Simulate post-hoc tampering
  const entries = log.list();
  const second = entries[1];
  assert.ok(second);
  second.event = 'Tampered!';
  const check = log.verifyChain();
  assert.equal(check.valid, false);
  assert.equal(check.brokenIndex, 1);
});

test('camera clamping and transforms recover safely from NaN and zero zoom', () => {
  const cam = { x: Number.NaN, y: Number.POSITIVE_INFINITY, k: Number.NaN };
  const vp = clampCamera(cam);
  assert.equal(Number.isFinite(cam.x), true);
  assert.equal(Number.isFinite(cam.y), true);
  assert.equal(Number.isFinite(cam.k), true);
  assert.equal(vp.vw > 0 && vp.vh > 0, true);
  const w = screenToWorld(100, 50, { x: 0, y: 0, k: 0 });
  const s = worldToScreen(100, 50, { x: 0, y: 0, k: Number.NaN });
  assert.deepEqual(w, [100, 50]);
  assert.deepEqual(s, [100, 50]);
});

test('history enforces byte-budget eviction and supports cloneSnapshot/undo/redo', () => {
  const undo: Array<{ payload: string }> = [];
  const redo: Array<{ payload: string }> = [];
  pushHistory(undo, redo, cloneSnapshot({ payload: 'a'.repeat(500) }), 40, 2000);
  pushHistory(undo, redo, cloneSnapshot({ payload: 'b'.repeat(500) }), 40, 2000);
  pushHistory(undo, redo, cloneSnapshot({ payload: 'c'.repeat(500) }), 40, 2000);
  assert.equal(undo.length <= 2, true);
  const prev = popUndo(undo, redo, { payload: 'cur' });
  assert.equal(prev !== null, true);
  const next = popRedo(undo, redo, prev!);
  assert.deepEqual(next, { payload: 'cur' });
});

test('csvCell delegates to hardened escapeCsvCell including tab/CR neutralization', () => {
  assert.equal(csvCell('\t=1+1'), "'\t=1+1");
  assert.equal(csvCell('\r@cmd'), '"\'\r@cmd"');
});

test('projects index generates collision-free IDs and survives unavailable localStorage', () => {
  const a = createProjectEntry('Power Board', 5, '{}');
  const b = createProjectEntry('Power Board', 5, '{}');
  assert.notEqual(a.id, b.id);
  assert.deepEqual(loadProjectsIndex(), []);
});

test('CallStackTracker caps recursion depth and evalSafeWatchExpr blocks prototype reads', () => {
  const stack = new CallStackTracker();
  let pushed = 0;
  for (let i = 0; i < 600; i++) {
    if (stack.push('loop', i)) pushed++;
  }
  assert.equal(pushed, 512);
  assert.equal(stack.overflowed, true);

  assert.equal(evalSafeWatchExpr('toString', { x: 2 }), null);
  assert.equal(evalSafeWatchExpr('x + 3', { x: 2 }), 5);
  assert.equal(evalSafeWatchExpr('x / 0', { x: 2 }), null);

  const circular: Record<string, unknown> = {};
  circular.self = circular;
  assert.equal(formatGhostValueHint({ c: circular }).includes('unserializable'), true);
});

test('validateBoardOutline accepts valid boards and rejects zero-area or NaN geometry', () => {
  const ok = createRectBoardOutline(100, 50);
  assert.deepEqual(validateBoardOutline(ok), { valid: true, errors: [] });

  const bad = {
    kind: 'polygon' as const,
    widthMm: 10,
    heightMm: 10,
    vertices: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: Number.NaN, y: 0 }],
    cutouts: [{ xMm: 1, yMm: 1, wMm: -2, hMm: 3 }]
  };
  const res = validateBoardOutline(bad);
  assert.equal(res.valid, false);
  assert.equal(res.errors.length >= 2, true);
});

test('decodeUartBytes rejects invalid sample rates, baud rates, and undersampled streams', () => {
  assert.deepEqual(decodeUartBytes([true, false, true], Number.NaN, 9600), []);
  assert.deepEqual(decodeUartBytes([true, false, true], 0, 9600), []);
  assert.deepEqual(decodeUartBytes([true, false, true], 1000, 9600), []);
  assert.deepEqual(decodeUartBytes([true, false, true], 9600, 0), []);
});

test('ee-calculators, sim-instruments, and inventory CSV handle NaN and negative edge cases', () => {
  assert.equal(Number.isFinite(microstripImpedanceOhm(0.2, 0.2, 0.035, -5)), true);
  assert.equal(Number.isFinite(heatsinkThermalCPerW(Number.NaN).maxThetaSaCPerW), true);
  assert.equal(componentPowerColor(Number.NaN, Number.NaN).color, '#22c55e');
  assert.equal(quantizeAdcSample(Number.NaN, Number.NaN, Number.NaN).code, 0);
  const inv = parseInventoryCsv('slug,qty\nr-10k,12\nbad-row,notanumber\nc-100n,-3');
  assert.deepEqual(inv, [
    { slug: 'r-10k', qty: 12 },
    { slug: 'c-100n', qty: 0 }
  ]);
});

test('expandBusNotation caps huge widths, ErcWaiverList rejects blank waivers, and switch controls clamp safely', () => {
  assert.deepEqual(expandBusNotation('D[0..3]'), ['D0', 'D1', 'D2', 'D3']);
  assert.deepEqual(expandBusNotation('D[0..999999]'), ['D[0..999999]']);

  const waivers = new ErcWaiverList();
  waivers.add('   ', 'must be ignored');
  assert.equal(waivers.isWaived('Floating input pin U1.3'), false);
  waivers.add('U1.3', 'intentional test pin');
  assert.equal(waivers.isWaived('Floating input pin U1.3'), true);

  const dip = new DipSwitchBank(999);
  assert.equal(dip.count, 30);
  const rot = new RotarySwitchState(4);
  assert.equal(rot.select(Number.NaN), 0);
  assert.equal(rot.select(99), 3);
});

test('wire-tools, pcb-autoroute, and SpatialGridIndex neutralize XSS, NaN, and runaway loops', () => {
  const svg = stripedWireSvg('M0 0 L10 10" onload="alert(1)', '#fff', '#000', Number.NaN);
  assert.equal(svg.includes('" onload="'), false);
  assert.equal(svg.includes('&quot;'), true);
  assert.deepEqual(snapToBreadboardGrid({ x: Number.NaN, y: 23 }, 0), { x: 0, y: 20 });

  const via = createViaSpec(Number.NaN, 10, 'through', { drillMm: 0.4, diameterMm: 0.1 });
  assert.equal(via.x, 0);
  assert.equal(via.diameterMm >= via.drillMm, true);
  assert.deepEqual(generateHatchedPourLines(0, 0, -5, 10), []);

  const grid = new SpatialGridIndex(0);
  grid.insert({ id: 'bad', minX: Number.NaN, minY: 0, maxX: 10, maxY: 10 });
  grid.insert({ id: 'huge', minX: 0, minY: 0, maxX: 1e9, maxY: 1e9 });
  assert.deepEqual(grid.query(0, 0, 100, 100), []);
});

test('power-sim, sensor-models, and control-logic handle NaN, zero, and prototype keys safely', () => {
  const fuse = new FuseModel(Number.NaN, true);
  assert.equal(fuse.step(Number.NaN), false);
  assert.equal(fuse.step(2), true);
  assert.equal(fuse.step(0.1), false);
  assert.equal(Number.isFinite(bridgeRectifierOutputV(12, 0.7, 0.5, 1e-3, 0).rippleVpp), true);
  assert.equal(checkThermalWattageExceeded(Number.NaN, Number.NaN).status, 'ok');

  assert.equal(encodeSevenSegDigit('constructor'), 0);
  assert.equal(Number.isFinite(dcMotorStep(Number.NaN, 5, 0.1, { kvRpmPerV: 0 }).backEmfV), true);
  assert.equal(Number.isFinite(pressureToAltitudeM(Number.NaN, 0)), true);

  assert.equal(Number.isFinite(solveWheatstoneBridge(Number.NaN, 0, 100, 100, 100).rxForBalanceOhm), true);
  assert.equal(Number.isFinite(solenoidInductanceUh(10, -5, -10)), true);
});

test('comms-buses and robotics-sensors enforce caps, isolate subscriber faults, and block traversal', () => {
  const broker = new VirtualMqttBroker();
  let got = '';
  broker.subscribe('t', () => { throw new Error('boom'); });
  broker.subscribe('t', (_t, p) => { got = p; });
  for (let i = 0; i < 600; i++) broker.publish('t', `m${i}`);
  assert.equal(got, 'm599');
  assert.equal(broker.history.length, 500);

  const flash = new SpiFlashMemory(Number.NaN);
  assert.equal(flash.readBytes(0, 4).length, 4);

  const strip = new NeoPixelStrip(99999);
  assert.equal(strip.count, 4096);
  const matrix = new Max7219Matrix(999);
  assert.equal(matrix.modules, 64);

  const sd = new VirtualSdFs();
  assert.equal(sd.write('../secret.txt', 'nope'), false);
  assert.equal(sd.write('log.txt', 'ok'), true);
  assert.equal(sd.read('log.txt'), 'ok');
});

test('debugger-core, viewer3d-tools, and collab-tools block prototype lookups and NaN inputs', () => {
  assert.equal(evaluateBreakpointCondition('constructor', { x: 1 }), false);
  assert.equal(evaluateBreakpointCondition('x == 1', { x: 1 }), true);
  assert.equal(formatLogpoint('{constructor}:{x}', { x: 7 }), '{constructor}:7');
  assert.deepEqual(evaluateWatches(['toString', 'x'], { x: 7 }), [
    { name: 'toString', value: '(undefined)' },
    { name: 'x', value: '7' }
  ]);

  assert.equal(checkMaxComponentHeight([{ ref: 'U1', heightMm: Number.NaN }], 10).ok, true);
  assert.equal(thermalFalseColor(Number.NaN), '#1e1b4b');

  assert.deepEqual(formatStorageQuota(-5, Number.NaN), { usedMb: 0, quotaMb: 0, percent: 0 });
  assert.equal(hasRolePermission('__proto__' as 'viewer', 'read'), false);
  assert.equal(hasRolePermission('owner', 'manage_roles'), true);
});

test('audio-synth, codegen-tools, and education-tools enforce safe caps and valid identifiers', () => {
  assert.equal(createDistortionCurve(Number.NaN, 1_000_000).length, 65536);
  const hdr = bitmapToProgmemC('123icon-a', [[1, 0]]);
  assert.equal(hdr.includes('const uint8_t _123icon_a[]'), true);
  assert.equal(bitBreakdown(Number.NaN, 99).bits.length, 30);
  assert.equal(recommendDecouplingCaps(999999).length, 1024);
});

test('library-tools and serial-tools block regex injection, INI injection, prototype keys, and CSV formulas', () => {
  const unused = findUnusedIncludes('#include <a(b[c.h>\nvoid setup(){}');
  assert.deepEqual(unused, ['a(b[c.h']);

  const pio = exportPlatformIoFiles('void setup(){}', {
    name: 'uno]\n[evil',
    platform: 'atmelavr\r\nlib_deps = bad',
    board: 'uno'
  });
  assert.equal(pio[0]?.content.includes('[evil'), false);
  assert.equal(pio[0]?.content.includes('[env:unoevil]'), true);

  const parsed = parseSerialPlotLine('__proto__:1 temp:23.5 constructor:9');
  assert.deepEqual(Object.keys(parsed), ['temp']);
  assert.equal(parsed.temp, 23.5);

  const csv = serialSamplesToCsv([{ '=SUM(A1)': 5 }]);
  assert.equal(csv.startsWith("'=SUM(A1)\n"), true);
  assert.equal(formatHexDump(new Uint8Array([1, 2, 3, 4]), Number.NaN).length > 0, true);
});

/* --- Domain 12: Security, Sandboxing, CSP & Supply-Chain hardening regressions --- */

test('CSP: index.html ships a strict policy with no unsafe-eval and no inline scripts', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /http-equiv="Content-Security-Policy"/);
  const match = /content="([^"]*default-src[^"]*)"/.exec(html);
  assert.ok(match, 'CSP content attribute present');
  const csp = match[1];
  assert.equal(csp?.includes("'unsafe-eval'"), false);
  assert.match(csp ?? '', /script-src 'self'/);
  assert.equal(/script-src[^;]*'unsafe-inline'/.test(csp ?? ''), false);
  assert.match(csp ?? '', /object-src 'none'/);
  assert.match(csp ?? '', /base-uri 'self'/);
});

test('share codec: gzip decompression bombs are cancelled at the 5 MiB ceiling', async () => {
  const bomb = new Uint8Array(6 * 1024 * 1024);
  const compressed = new Uint8Array(
    await new Response(new Blob([bomb]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  );
  assert.ok(compressed.byteLength < 64 * 1024, 'bomb compresses small enough to pass the code-length cap');
  await assert.rejects(() => decodeShareCode('S1.' + b64urlEncodeBytes(compressed)), /maximum safe size/i);
});

test('share codec: prototype-pollution keys are stripped from decoded JSON', async () => {
  const payload = '{"ok":1,"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}';
  const decoded = (await decodeShareCode('S0.' + b64urlEncodeBytes(new TextEncoder().encode(payload)))) as Record<string, unknown>;
  assert.equal(decoded.ok, 1);
  assert.equal(Object.prototype.hasOwnProperty.call(decoded, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(decoded, 'constructor'), false);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('zip entries cannot escape the extraction root (zip-slip regression)', () => {
  for (const bad of ['../a.txt', '..\\..\\b.txt', '/etc/passwd', 'C:\\Windows\\system.ini', 'a/../../b.txt', '....//c.txt']) {
    const safe = sanitizeZipEntryName(bad);
    const parts = safe.split('/');
    assert.equal(safe.startsWith('/'), false, `${bad} -> ${safe}`);
    assert.equal(parts.some((p) => p === '..' || p === '.'), false, `${bad} -> ${safe}`);
    assert.equal(/^[A-Za-z]:/.test(safe), false, `${bad} -> ${safe}`);
  }
});

test('SVG sanitizer strips scripts, event handlers, foreignObject, and unsafe URLs but keeps shapes', () => {
  const dirty =
    '<svg viewBox="0 0 10 10" onload="alert(1)">' +
    '<script>alert(2)</script>' +
    '<foreignObject><body onload="x()">x</body></foreignObject>' +
    '<rect width="10" height="10" fill="url(javascript:alert(3))" onclick="evil()"/>' +
    '<a href="javascript:alert(4)"><text>hi</text></a>' +
    '<path d="M0 0 L5 5" style="fill:url(https://evil.example/x.svg);stroke:#fff"/>' +
    '<use href="https://evil.example/sprite.svg#i"/>' +
    '</svg>';
  const clean = sanitizeSvgArtwork(dirty);
  assert.equal(/<script/i.test(clean), false);
  assert.equal(/onload|onclick/i.test(clean), false);
  assert.equal(/javascript:/i.test(clean), false);
  assert.equal(/foreignObject/i.test(clean), false);
  assert.equal(/evil\.example/.test(clean), false);
  assert.equal(clean.includes('<rect'), true);
  assert.equal(clean.includes('hi'), true);
  assert.equal(clean.includes('stroke:#fff'), true);
  assert.equal(clean.endsWith('</svg>'), true);
});

test('git-vcs rejects unsafe remote URLs and ref names and redacts credentials', () => {
  assert.equal(validateGitRemoteUrl('https://github.com/acme/board.git'), 'https://github.com/acme/board.git');
  assert.equal(validateGitRemoteUrl('git@github.com:acme/board.git'), 'git@github.com:acme/board.git');
  assert.equal(validateGitRemoteUrl('ssh://git@github.com/acme/board.git'), 'ssh://git@github.com/acme/board.git');
  for (const bad of [
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'file:///etc/passwd',
    'http://github.com/a/b',
    'https://user:pass@github.com/a/b.git',
    'https://github.com/a/b\ninjected'
  ]) {
    assert.throws(() => validateGitRemoteUrl(bad), /remote|unsupported|credential|password|control|whitespace|valid/i, bad);
  }
  assert.equal(isSafeGitRefName('feature/pwm'), true);
  assert.equal(isSafeGitRefName('--upload-pack=evil'), false);
  assert.equal(isSafeGitRefName('main..x'), false);
  assert.equal(isSafeGitRefName('bad.lock'), false);
  assert.equal(sanitizeTagName(' v1.0.0 '), 'v1.0.0');
  assert.equal(sanitizeTagName('rel/../secret'), 'rel/secret');
  const redacted = redactGitSecrets(
    'https://user:tok3n@github.com/a/b.git?token=abc123 Authorization: Bearer ghp_' + 'abcdefghijklmnopqrstuvwxyz0123456789'
  );
  assert.equal(redacted.includes('tok3n'), false);
  assert.equal(redacted.includes('abc123'), false);
  assert.equal(redacted.includes('ghp_'), false);
});

test('collab signaling guard enforces origin, token, schema, payload cap, and rate limit', () => {
  let now = 1000;
  const token = 's'.repeat(32);
  const origin = 'https://studio.example.com';
  const guard = new CollabSignalingGuard({
    allowedOrigins: [origin],
    sessionToken: token,
    maxMessagesPerWindow: 3,
    windowMs: 1000,
    now: () => now
  });
  const msg = { type: 'ice', roomId: 'room_1', peerId: 'peer_1', seq: 1, payload: JSON.parse('{"candidate":"x","__proto__":{"bad":true}}') };
  assert.throws(() => guard.accept(msg, { origin: 'https://evil.example.com', token }), /origin/i);
  assert.throws(() => guard.accept(msg, { origin, token: 'wrong' }), /token/i);
  assert.throws(() => guard.accept({ ...msg, type: 'exploit' }, { origin, token }), /type/i);
  assert.throws(() => guard.accept({ ...msg, roomId: '../room' }, { origin, token }), /roomId/i);
  const accepted = guard.accept(msg, { origin, token });
  assert.equal(accepted.type, 'ice');
  assert.equal(Object.prototype.hasOwnProperty.call(accepted.payload, '__proto__'), false);
  guard.accept({ ...msg, seq: 2 }, { origin, token });
  guard.accept({ ...msg, seq: 3 }, { origin, token });
  assert.throws(() => guard.accept({ ...msg, seq: 4 }, { origin, token }), /rate limit/i);
  now += 1001;
  assert.equal(guard.accept({ ...msg, seq: 5 }, { origin, token }).seq, 5);

  const smallGuard = new CollabSignalingGuard({ allowedOrigins: [origin], sessionToken: token, maxPayloadBytes: 64 });
  assert.throws(() => smallGuard.accept({ ...msg, payload: { blob: 'x'.repeat(200) } }, { origin, token }), /exceeds/i);

  assert.equal(isSecureCollabEndpoint('wss://collab.example.com/socket'), true);
  assert.equal(isSecureCollabEndpoint('ws://localhost:8787'), true);
  assert.equal(isSecureCollabEndpoint('ws://collab.example.com/socket'), false);
  assert.equal(isSecureCollabEndpoint('https://collab.example.com'), false);
});

test('hardware bridge requires secure context, user gesture, trusted origin, and top-level frame', async () => {
  const ok = { secureContext: true, userActivation: true, origin: 'https://studio.example.com' };
  assert.equal(evaluateHardwarePrompt(ok).allowed, true);
  assert.equal(evaluateHardwarePrompt({ ...ok, secureContext: false }).allowed, false);
  assert.equal(evaluateHardwarePrompt({ ...ok, userActivation: false }).allowed, false);
  assert.equal(evaluateHardwarePrompt({ ...ok, origin: 'null' }).allowed, false);
  assert.equal(evaluateHardwarePrompt({ ...ok, allowedOrigins: ['https://other.example.com'] }).allowed, false);
  assert.equal(evaluateHardwarePrompt({ ...ok, crossOriginFrame: true }).allowed, false);

  assert.equal(validateRelayUrl('wss://relay.example.com/socket'), 'wss://relay.example.com/socket');
  assert.equal(validateRelayUrl('ws://localhost:8765'), 'ws://localhost:8765/');
  assert.throws(() => validateRelayUrl('ws://evil.example.com'), /wss/i);
  assert.throws(() => validateRelayUrl('javascript:alert(1)'), /wss/i);

  const gate = new HardwareConsentGate();
  let ran = 0;
  await assert.rejects(() => gate.run('flash firmware', async () => { ran++; }), /confirmation/i);
  gate.approve('flash firmware');
  await gate.run('flash firmware', async () => { ran++; });
  await assert.rejects(() => gate.run('flash firmware', async () => { ran++; }), /confirmation/i);
  assert.equal(ran, 1);
});

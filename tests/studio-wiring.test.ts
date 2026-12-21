import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPcbRectDrc,
  annotateFindings,
  buildMarkerOverlaySvg,
  computeIpc2221Summary,
  computeLogBodeSweep,
  computeScopeWindow,
  formatFreq,
  buildManualTraceSvg,
  buildSilkLogoSvg,
  buildThermalOverlaySvg,
  buildCurrentFlowOverlaySvg,
  formatScopeCsv,
  summarizeLogicChannels,
  parseZipStoredEntries,
  formatGitProjectText,
  computeCursorReadout,
  decodeLogicFrames
} from '../src/studio/studio-wiring.ts';
import { sanitizeProfileData, computeProfileBadges, initialsOf } from '../src/studio/profile-store.ts';
import { buildZip } from '../src/studio/zip.ts';
import { componentPowerColor } from '../src/studio/sim-instruments.ts';

test('checkPcbRectDrc reports overlap error and tight clearance warning', () => {
  const overlapping = checkPcbRectDrc([
    { id: 'u1', x: 100, y: 100, w: 60, h: 40 },
    { id: 'r1', x: 140, y: 110, w: 30, h: 20 }
  ]);
  assert.equal(overlapping.length, 1);
  assert.equal(overlapping[0]?.kind, 'error');
  assert.equal(overlapping[0]?.source, 'drc');
  assert.equal(overlapping[0]?.rule, 'overlap');

  const tight = checkPcbRectDrc([
    { id: 'u1', x: 100, y: 100, w: 60, h: 40 },
    { id: 'r1', x: 163, y: 100, w: 30, h: 40 }
  ], 6);
  assert.equal(tight.length, 1);
  assert.equal(tight[0]?.kind, 'warn');
  assert.equal(tight[0]?.rule, 'clearance');

  const clean = checkPcbRectDrc([
    { id: 'u1', x: 100, y: 100, w: 60, h: 40 },
    { id: 'r1', x: 200, y: 100, w: 30, h: 40 }
  ], 6);
  assert.equal(clean.length, 0);
});

test('annotateFindings attaches component bounds and buildMarkerOverlaySvg renders SVG markers', () => {
  const instances = [
    { id: 'i1', slug: 'led', k: 'D1', x: 0, y: 0 },
    { id: 'i2', slug: 'resistor', k: 'R1', x: 0, y: 0 }
  ];
  const rects = [
    { id: 'i1', x: 80, y: 120, w: 40, h: 24 },
    { id: 'i2', x: 180, y: 120, w: 40, h: 24 }
  ];
  const out = annotateFindings(
    [{ kind: 'warn', message: 'D1 is connected straight across power and GND with no series resistor.' }],
    instances as any,
    null,
    rects
  );
  assert.equal(out[0]?.instId, 'i1');
  assert.equal(out[0]?.x, 80);
  const svg = buildMarkerOverlaySvg(out);
  assert.ok(svg.includes('data-layer="drc-erc-markers"'));
  assert.ok(svg.includes('stroke="#ff9f0a"'));
  assert.ok(svg.includes('D1 is connected straight across power'));
});

test('computeIpc2221Summary computes ampacity and flags narrow traces under high load', () => {
  const ok = computeIpc2221Summary(200, 1, 10, 0.3);
  assert.equal(ok.status, 'ok');
  assert.ok(ok.traceCapacityA > 0.2);

  const under = computeIpc2221Summary(2500, 0.5, 10, 0.15);
  assert.equal(under.status, 'under');
  assert.ok(under.minWidthMm > 0.15);
});

test('computeLogBodeSweep hits -3 dB and ~-45 deg at RC cutoff frequency', () => {
  const r = 1000;
  const cUf = 1; // fc ≈ 159.15 Hz
  const sweep = computeLogBodeSweep(r, cUf, 'lowpass', 4, 81);
  assert.ok(Math.abs(sweep.fcHz - 159.15) < 0.2);
  assert.equal(sweep.points.length, 81);
  const nearest = sweep.points.reduce((best, p) =>
    Math.abs(p.freqHz - sweep.fcHz) < Math.abs(best.freqHz - sweep.fcHz) ? p : best
  );
  assert.ok(Math.abs(nearest.magDb - (-3.01)) < 0.6, `Expected ~-3dB at fc, got ${nearest.magDb}`);
  assert.ok(Math.abs(nearest.phaseDeg - (-45)) < 4, `Expected ~-45deg at fc, got ${nearest.phaseDeg}`);
});

test('computeScopeWindow slices timebase and scales Y-axis ticks', () => {
  const pts = Array.from({ length: 120 }, (_, i) => 1 + (i % 10) * 0.2);
  const fixed = computeScopeWindow(pts, 40, '3.3');
  assert.equal(fixed.slice.length, 40);
  assert.equal(fixed.yMax, 3.3);

  const auto = computeScopeWindow(pts, 80, 'auto');
  assert.equal(auto.slice.length, 80);
  assert.ok(auto.yMin >= 0 && auto.yMin <= 1);
  assert.ok(auto.yMax >= 2.8 && auto.yMax <= 3.5);
  assert.equal(auto.ticks.length, 5);
});

test('formatFreq formats Hz, kHz, MHz cleanly', () => {
  assert.equal(formatFreq(159.15), '159 Hz');
  assert.equal(formatFreq(1591.5), '1.59 kHz');
  assert.equal(formatFreq(2500000), '2.50 MHz');
  assert.equal(formatFreq(0), '—');
});

test('buildManualTraceSvg respects F.Cu and B.Cu layer visibility', () => {
  const traces = [
    { id: 't1', layer: 'top' as const, widthMm: 0.4, x1: 10, y1: 20, x2: 80, y2: 20 },
    { id: 't2', layer: 'bottom' as const, widthMm: 0.3, x1: 20, y1: 40, x2: 90, y2: 40 }
  ];
  const both = buildManualTraceSvg(traces, true, true);
  assert.ok(both.includes('data-manual-trace="t1"'));
  assert.ok(both.includes('data-manual-trace="t2"'));
  const topOnly = buildManualTraceSvg(traces, true, false);
  assert.ok(topOnly.includes('t1') && !topOnly.includes('t2'));
});

test('buildSilkLogoSvg and buildThermalOverlaySvg emit expected SVG layers', () => {
  const logoSvg = buildSilkLogoSvg({ dataUrl: 'data:image/png;base64,AAAA', x: 20, y: 20, size: 40 }, true);
  assert.ok(logoSvg.includes('data-layer="silk-logo"'));
  assert.equal(buildSilkLogoSvg({ dataUrl: 'data:image/png;base64,AAAA', x: 20, y: 20, size: 40 }, false), '');

  const thermal = buildThermalOverlaySvg(
    [{ id: 'u1', x: 40, y: 40, w: 60, h: 40 }],
    [{ id: 'u1', slug: 'arduino-uno', k: 'U1', x: 0, y: 0 }] as any,
    componentPowerColor
  );
  assert.ok(thermal.includes('data-layer="thermal-overlay"'));
  assert.ok(thermal.includes('°C'));
});

test('formatScopeCsv and summarizeLogicChannels handle multi-channel waveforms', () => {
  const csv = formatScopeCsv({ A0: [0, 2.5, 5], D9: [0, 5, 0] });
  assert.ok(csv.startsWith('sample,A0,D9\n0,0.000,0.000\n'));
  const sum = summarizeLogicChannels([[0, 1, 0, 1, 0, 1], [0, 1, 0, 1, 0, 1], [0], [0], [0], [0], [0], [0]]);
  assert.equal(sum.edges[0], 5);
  assert.equal(sum.protocolHint, 'UART/CLK');
});

test('buildZip and parseZipStoredEntries round-trip project archives cleanly', () => {
  const bytes = buildZip([
    { name: 'blink.json', content: '{"instances":[]}' },
    { name: 'notes.txt', content: 'hello schemarick' }
  ]);
  const parsed = parseZipStoredEntries(bytes);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0]?.name, 'blink.json');
  assert.equal(parsed[0]?.content, '{"instances":[]}');
  assert.equal(parsed[1]?.name, 'notes.txt');
  assert.equal(parsed[1]?.content, 'hello schemarick');
});

test('formatGitProjectText emits deterministic sorted line-diffable output', () => {
  const txt = formatGitProjectText(
    'Blink',
    [{ id: 'r1', slug: 'resistor', k: 'R1', x: 100, y: 50 }, { id: 'a1', slug: 'led', k: 'D1', x: 20, y: 10 }] as any,
    [{ a: { inst: 'a1', pin: 'A' }, b: { inst: 'r1', pin: '2' }, color: '#ff0000' }],
    { 'main.ino': 'void setup() {}' }
  );
  assert.ok(txt.indexOf('a1 | slug=led') < txt.indexOf('r1 | slug=resistor'));
  assert.ok(txt.includes('[file:main.ino]'));
});

test('buildCurrentFlowOverlaySvg switches direction and color between conventional and electron flow', () => {
  const sample = '<svg><g data-net="0"><title>Net 0</title><path d="M10 10 L50 10 L50 40" stroke="#fff"/></g></svg>';
  const conv = buildCurrentFlowOverlaySvg(sample, false);
  assert.ok(conv.includes('data-mode="conventional"'));
  assert.ok(conv.includes('sch-flow-fwd'));
  assert.ok(conv.includes('marker-end="url(#sch-arrow-i)"'));

  const elec = buildCurrentFlowOverlaySvg(sample, true);
  assert.ok(elec.includes('data-mode="electron"'));
  assert.ok(elec.includes('sch-flow-rev'));
  assert.ok(elec.includes('marker-start="url(#sch-arrow-e)"'));
});

test('computeCursorReadout calculates voltage and sample delta between C1 and C2', () => {
  const readout = computeCursorReadout([0, 1, 2, 3, 4], 0.25, 0.75);
  assert.ok(readout);
  assert.equal(readout.idxA, 1);
  assert.equal(readout.idxB, 3);
  assert.equal(readout.vA, 1);
  assert.equal(readout.vB, 3);
  assert.equal(readout.deltaV, 2);
  assert.equal(readout.deltaSamples, 2);
  assert.equal(computeCursorReadout([], 0.2, 0.8), null);
});

test('decodeLogicFrames classifies 16-ch bus and decodes synchronous byte', () => {
  // Clock toggling 8 rising edges while data stays 1,0,1,0,0,1,0,1 => 0xA5
  const clk: number[] = [0];
  const data: number[] = [0];
  const pattern = [1, 0, 1, 0, 0, 1, 0, 1];
  for (const bit of pattern) {
    clk.push(1, 0);
    data.push(bit, bit);
  }
  const lanes = Array.from({ length: 16 }, () => [0]);
  lanes[0] = clk;
  lanes[1] = data;
  const report = decodeLogicFrames(lanes);
  assert.equal(report.protocolHint, 'I2C/UART');
  assert.deepEqual(report.decodedBytes, ['0xA5']);
});

test('sanitizeProfileData, initialsOf, and computeProfileBadges work cleanly', () => {
  const p = sanitizeProfileData({ name: 'Ada Lovelace', handle: 'Ada! Lab', website: 'javascript:alert(1)' });
  assert.equal(p.handle, 'adalab');
  assert.equal(p.website, '');
  assert.equal(initialsOf('Ada Lovelace'), 'AL');
  const badges = computeProfileBadges({ buildsDone: 5, savedProjects: 2, capturesCount: 1, photosCount: 0 });
  assert.equal(badges.filter((b) => b.earned).length, 4);
});



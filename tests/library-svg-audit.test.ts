import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PidController,
  SVG_STROKE_WEIGHTS,
  auditSchematicSymbolPinAlignment,
  auditSymbolSvg,
  buildAssemblyGuideMarkdown,
  buildBreadboardOverlaySvg,
  buildPocketPinoutCardSvg,
  diffPcbRevisions,
  exportPcbFootprintSvg,
  exportSchematicSymbolSvg,
  formatCliCheckSummary,
  generateBreakawayTabsSvg,
  generateStencilTextSvg,
  renderLayerDiffSvg,
  type PcbDiffPrimitive
} from '../src/studio/pcb-svg-library.ts';

test('0848: schematic symbol SVG has an exact viewBox, standard strokes and aligned pins', () => {
  const audit = auditSchematicSymbolPinAlignment(['A', 'B', 'C'], ['D']);
  assert.equal(audit.ok, true, audit.issues.join('; '));
  assert.deepEqual(audit.viewBox, [0, 0, 140, 3 * 18 + 28]);
  assert.deepEqual(audit.pinRows, [26, 44, 62]);
  assert.deepEqual(audit.strokeWidths, Array(5).fill(SVG_STROKE_WEIGHTS.pin));
  const empty = auditSchematicSymbolPinAlignment([], []);
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.pinRows, []);
});

test('0848: every SVG exporter passes the structural audit', () => {
  const cases: Array<[string, string, boolean]> = [
    ['breakaway tabs', generateBreakawayTabsSvg(5, 5, 4), false],
    ['stencil text', generateStencilTextSvg('A&B <C>', 40, 12, 4), true],
    ['pcb footprint', exportPcbFootprintSvg('F', [{ xMm: 2, yMm: 2, wMm: 1, hMm: 1 }, { xMm: 5, yMm: 3, wMm: 2, hMm: 1 }], 8, 6), true],
    ['breadboard overlay', buildBreadboardOverlaySvg([{ label: 'R1', xMm: 10, yMm: 10 }]), true],
    ['pocket pinout', buildPocketPinoutCardSvg('Uno', [{ num: 1, label: 'VCC' }, { num: 'A0', label: 'ADC' }]), true]
  ];
  for (const [name, svg, requireViewBox] of cases) {
    const audit = auditSymbolSvg(svg, { requireViewBox });
    assert.equal(audit.ok, true, `${name}: ${audit.issues.join('; ')}`);
    assert.ok(audit.elementCount > 0, name);
  }
  const diffPrimitives: PcbDiffPrimitive[] = [
    { id: 't1', layer: 'copper', shape: { kind: 'line', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, widthMm: 0.2 } },
    { id: 'h1', layer: 'drill', shape: { kind: 'circle', center: { x: 2, y: 2 }, radiusMm: 0.5 } },
    { id: 's1', layer: 'silk', shape: { kind: 'rect', x: 0, y: 0, wMm: 2, hMm: 1 } }
  ];
  const [dp0, dp1, dp2] = diffPrimitives;
  assert.ok(dp0 && dp1 && dp2);
  const diffSvg = renderLayerDiffSvg({
    entries: [
      { id: 't1', layer: 'copper', status: 'added', after: dp0.shape },
      { id: 'h1', layer: 'drill', status: 'removed', before: dp1.shape },
      { id: 's1', layer: 'silk', status: 'changed', before: dp2.shape, after: { kind: 'rect', x: 1, y: 1, wMm: 2, hMm: 1 } }
    ],
    counts: { copper: { added: 1, removed: 0, changed: 0 }, drill: { added: 0, removed: 1, changed: 0 }, silk: { added: 0, removed: 0, changed: 1 } },
    identical: false
  });
  const diffAudit = auditSymbolSvg(diffSvg);
  assert.equal(diffAudit.ok, true, diffAudit.issues.join('; '));
  assert.deepEqual([...new Set(diffAudit.strokeWidths)], [SVG_STROKE_WEIGHTS.regular]);
});

test('0848: audit rejects missing viewBox, NaN coordinates and non-standard strokes', () => {
  const noViewBox = auditSymbolSvg('<svg width="10" height="10"><line x1="0" y1="0" x2="1" y2="1" stroke-width="0.2"/></svg>');
  assert.equal(noViewBox.ok, false);
  assert.ok(noViewBox.issues.some((i) => /viewBox/.test(i)));
  const nan = auditSymbolSvg('<svg width="10" height="10" viewBox="0 0 10 10"><line x1="NaN" y1="0" x2="1" y2="1"/></svg>');
  assert.equal(nan.ok, false);
  assert.ok(nan.issues.some((i) => /NaN/.test(i)));
  const oddStroke = auditSymbolSvg('<svg width="10" height="10" viewBox="0 0 10 10"><line x1="0" y1="0" x2="1" y2="1" stroke-width="7.3"/></svg>');
  assert.equal(oddStroke.ok, false);
  assert.ok(oddStroke.issues.some((i) => /Non-standard stroke-width/.test(i)));
  const badViewBox = auditSymbolSvg('<svg width="10" height="10" viewBox="0 0 0 10"><rect width="1" height="1"/></svg>');
  assert.equal(badViewBox.ok, false);
  assert.ok(badViewBox.issues.some((i) => /Invalid viewBox/.test(i)));
});

test('0848: non-SVG pcb-svg-library helpers remain covered', () => {
  const before = { parts: [{ ref: 'R1', x: 1, y: 1 }, { ref: 'R2', x: 2, y: 2 }], traces: 3, vias: 1 };
  const after = { parts: [{ ref: 'R1', x: 1, y: 2 }, { ref: 'R3', x: 3, y: 3 }], traces: 4, vias: 1 };
  assert.deepEqual(diffPcbRevisions(before, after), { added: ['R3'], removed: ['R2'], moved: ['R1'], traceDelta: 1, viaDelta: 0 });
  assert.match(buildAssemblyGuideMarkdown('Board', [{ ref: 'R1', value: '10k', footprint: '0805' }]), /Solder \*\*R1\*\* \(10k, 0805\)/);
  assert.deepEqual(formatCliCheckSummary(0, 0, 2), { exitCode: 0, line: 'PASS ERC=0 DRC=0 WARN=2' });
  assert.deepEqual(formatCliCheckSummary(1, 0), { exitCode: 1, line: 'FAIL ERC=1 DRC=0 WARN=0' });
  const pid = new PidController(1, 0.5, 0);
  assert.ok(pid.step(10, 0, 1) > 0);
  pid.reset();
  assert.equal(pid.step(0, 0, 1), 0);
});

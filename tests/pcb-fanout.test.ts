import test from 'node:test';
import assert from 'node:assert/strict';
import { generateBgaFanout, planTeardrop } from '../src/studio/pcb-fanout.ts';

/* 0328: BGA fanout respects pad pitch, via drill and escape channel widths. */
test('0328 BGA fanout generates dogbone escapes and fails over to via-in-pad when tight', () => {
  const good = generateBgaFanout({
    rows: 4,
    cols: 4,
    pitchMm: 0.8,
    padDiameterMm: 0.4,
    viaDrillMm: 0.2,
    viaPadMm: 0.45,
    escapeChannelMm: 0.3,
    layers: 4,
    traceWidthMm: 0.1,
    clearanceMm: 0.1
  });
  assert.equal(good.pads.length, 16);
  assert.equal(good.vias.length, 16);
  assert.equal(good.tracks.length, 16);
  assert.equal(good.escapeMode, 'dogbone');
  assert.equal(good.errors.length, 0, good.errors.join('; '));
  assert.ok(good.vias.every((v) => v.toLayer === 'In1.Cu'));
  assert.ok(good.vias.every((v) => v.drillMm === 0.2 && v.padMm === 0.45));
  assert.equal(good.pads[0]?.ref, 'A1');
  assert.ok(good.channelUtilizationPct > 0 && good.channelUtilizationPct <= 100);

  const tight = generateBgaFanout({
    rows: 3,
    cols: 3,
    pitchMm: 0.5,
    padDiameterMm: 0.4,
    viaDrillMm: 0.2,
    viaPadMm: 0.45,
    escapeChannelMm: 0.1,
    layers: 2,
    traceWidthMm: 0.1,
    clearanceMm: 0.1
  });
  assert.equal(tight.escapeMode, 'via-in-pad');
  assert.ok(tight.errors.some((e) => /via-in-pad fallback/.test(e)));
  assert.ok(tight.errors.some((e) => /between pads/.test(e)));
  assert.ok(tight.vias.every((v) => v.toLayer === 'B.Cu'));

  const badVia = generateBgaFanout({ rows: 2, cols: 2, pitchMm: 0.8, padDiameterMm: 0.3, viaDrillMm: 0.4, viaPadMm: 0.4, escapeChannelMm: 0.3 });
  assert.ok(badVia.errors.some((e) => /annular ring/.test(e)));
});

/* 0340: teardrop generation respects nearby pads and never causes copper shorts. */
test('0340 teardrop planning is rejected when it would short nearby copper', () => {
  const good = planTeardrop({
    track: { x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 0.2 },
    pad: { x: 0, y: 0, r: 0.5 },
    nearbyPads: [{ x: 2, y: 3, r: 0.2 }],
    copperClearanceMm: 0.15
  });
  assert.equal(good.ok, true, good.reason);
  assert.equal(good.polygon?.length, 3);
  assert.ok((good.minPadClearanceMm ?? 0) > 0.15);

  const shorting = planTeardrop({
    track: { x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 0.2 },
    pad: { x: 0, y: 0, r: 0.5 },
    nearbyPads: [{ x: 1.0, y: 0, r: 0.2 }],
    copperClearanceMm: 0.15
  });
  assert.equal(shorting.ok, false);
  assert.match(shorting.reason ?? '', /short risk/);

  const floating = planTeardrop({
    track: { x1: 5, y1: 5, x2: 10, y2: 5, widthMm: 0.2 },
    pad: { x: 0, y: 0, r: 0.5 }
  });
  assert.equal(floating.ok, false);
  assert.match(floating.reason ?? '', /does not terminate at pad/);

  const tooWide = planTeardrop({
    track: { x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 1.2 },
    pad: { x: 0, y: 0, r: 0.5 }
  });
  assert.equal(tooWide.ok, false);
  assert.match(tooWide.reason ?? '', /exceeds pad diameter/);

  const nearTrack = planTeardrop({
    track: { x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 0.2 },
    pad: { x: 0, y: 0, r: 0.5 },
    nearbyTracks: [{ x1: 0.8, y1: -0.1, x2: 0.8, y2: 0.1 }],
    copperClearanceMm: 0.15
  });
  assert.equal(nearTrack.ok, false);
  assert.match(nearTrack.reason ?? '', /neighbouring track/);
});

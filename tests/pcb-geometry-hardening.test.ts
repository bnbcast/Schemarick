import test from 'node:test';
import assert from 'node:assert/strict';

import {
  mmToNm, nmToMm, milToNm, nmToMil, isIntegerNm, normalizeNm, pointMmToNm, pointNmToMm,
  addNm, subNm, scaleNm, distanceNm, snapNm, quantizeAngleDeg, rotatePointNm,
  polygonAreaNm2Exact, polygonAreaMm2FromNm, bboxNm, validateNmPolygon
} from '../src/studio/pcb-geometry-nm.ts';
import {
  cross3, polygonSignedArea, polygonWinding, polygonPerimeter, polygonBBox, pointOnSegment,
  segmentsIntersect, segmentIntersectionPoint, dedupePolygon, isPolygonSimple, pointInPolygon,
  polygonsIntersect, polygonBoundariesIntersect, pointSegmentDistance, pointPolygonDistance,
  polygonDistance, rotatePoint, rotatePolygon, rotatedBBox, polygonCentroid, scalePolygon,
  offsetPolygonMiter, validatePadPolygon,
  type Polygon
} from '../src/studio/pcb-geometry-polygon.ts';
import {
  boardRectPolygon, checkOutlineClosure, closeOutlinePath, validateCutoutFeature,
  cutoutToCopperClearance, validateCutoutCopperClearance, validateBoardEdgeClearances,
  DEFAULT_EDGE_CLEARANCE_RULES, arcStartPoint, arcEndPoint, validateArc, arcToPolyline,
  arcSvgPath, gerberCoordNm, serializeArcGerber, detectInvertedSweep
} from '../src/studio/pcb-geometry-outline.ts';
import {
  resolvePourIslands, validateThermalRelief, generateValidatedThermalSpokes,
  sortPoursByPriority, serializePours, deserializePours, findPourPriorityConflicts,
  mergeDirtyRegions, planIncrementalRepour, executeIncrementalRepour, CopperPourRebuilder
} from '../src/studio/pcb-geometry-pour.ts';
import {
  validateCourtyard, checkCourtyardOverlap, evaluateCourtyardAndCopper, rotateItem,
  computeMaskPasteApertures, resolvePadForLayer, padGeometrySize, computeTeardropTransition
} from '../src/studio/pcb-geometry-footprint.ts';
import { validateVia, validateViaSpan, validateLayerStackup, buildViaExportMetadata } from '../src/studio/pcb-geometry-via.ts';
import { violatesKeepout, findKeepoutViolations, validateFiducialsAndToolingHoles, validatePanelization } from '../src/studio/pcb-geometry-keepout.ts';
import {
  clipSilkToMask, validateSilkLegibility, FAB_SILK_PROFILES, transformPolarityMarker,
  flipFootprintToBottomLayer, footprintCourtyardBBox
} from '../src/studio/pcb-geometry-silk.ts';
import {
  preserveTraceEndpointsOnMove, computeRatsnestMst, detectSplitNets, classifyNetConnection,
  auditStarGround, cleanupTracks
} from '../src/studio/pcb-geometry-connect.ts';
import { importDxfOutline } from '../src/studio/pcb-geometry-dxf.ts';
import {
  computeSegmentedPasteAperture, checkSolderMaskBridge, generateThermalViaArray,
  validateThermalViaTenting
} from '../src/studio/pcb-geometry-stencil.ts';
import {
  measureDistance, convertMm, formatMeasurement, SNAP_PRIORITY, resolveSnap, buildSnapCandidates,
  snapIndicator, layerOpacity, visibleSelectedLayers, filterDeletableItems, hitTestPads,
  toExportPoint, fromExportPoint, formatGerberCoord, formatExcellonCoord, exportOriginSummary,
  guardLockedEdits, lockedEditMessage
} from '../src/studio/pcb-ui-state.ts';
import { pushAndShoveSegments, ripUpAndRetryOrder } from '../src/studio/batch1-eda-extras.ts';
import { nudgeComponents, rotateComponents, flipComponents } from '../src/studio/pcb-shortcuts.ts';
import {
  validatePcbDimension, validateInspectorDimensions, PCB_DIMENSION_RULES, planPanelLayout
} from '../src/studio/pcb-tools.ts';
import { diffPcbLayers, renderLayerDiffSvg, type PcbDiffPrimitive } from '../src/studio/pcb-svg-library.ts';
import {
  gamepadVisualScene, renderScene2dSvg, buildSceneRepresentations, buildSceneGerber,
  parseSceneGerber, verifySceneParity, sceneSegments, componentFootprint2d
} from '../src/studio/pcb-scene-parity.ts';

const square = (size = 2, x = 0, y = 0): Polygon => [
  { x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size }
];

/* ------------------------------------------------------------------ */
/* 0251                                                               */
/* ------------------------------------------------------------------ */

test('0251: integer-nanometer coordinates eliminate floating-point drift', () => {
  assert.equal(mmToNm(0.1), 100_000);
  assert.equal(mmToNm(1), 1_000_000);
  assert.equal(milToNm(1), 25_400);
  assert.equal(nmToMil(25_400), 1);
  assert.equal(nmToMm(1_500_000), 1.5);
  assert.equal(isIntegerNm(mmToNm(0.3)), true);
  assert.equal(isIntegerNm(0.5), false);

  // 0.1 mm accumulated ten times drifts in floats but is exact in nm.
  let floatSum = 0;
  let nmSum = 0;
  for (let i = 0; i < 10; i++) { floatSum += 0.1; nmSum += mmToNm(0.1); }
  assert.notEqual(floatSum, 1);
  assert.equal(nmSum, mmToNm(1));

  assert.equal(normalizeNm(Number.NaN), 0);
  assert.equal(normalizeNm(Number.POSITIVE_INFINITY), 0);
  assert.equal(snapNm(1_234_567, 100_000), 1_200_000);
  assert.equal(quantizeAngleDeg(45.06), 45.1);
  assert.equal(quantizeAngleDeg(359.97), 0);

  const rotated = rotatePointNm({ x: 1_000_000, y: 0 }, { x: 0, y: 0 }, 90);
  assert.ok(Math.abs(rotated.x) <= 1);
  assert.ok(Math.abs(rotated.y - 1_000_000) <= 1);
  assert.equal(isIntegerNm(rotated.x) && isIntegerNm(rotated.y), true);

  assert.deepEqual(addNm({ x: 1, y: 2 }, { x: 3, y: 4 }), { x: 4, y: 6 });
  assert.deepEqual(subNm({ x: 1, y: 2 }, { x: 3, y: 4 }), { x: -2, y: -2 });
  assert.deepEqual(scaleNm({ x: 3, y: 4 }, 2), { x: 6, y: 8 });
  assert.equal(distanceNm({ x: 0, y: 0 }, { x: 3_000_000, y: 4_000_000 }), 5_000_000);
  assert.deepEqual(pointMmToNm({ x: 1.5, y: 2 }), { x: 1_500_000, y: 2_000_000 });
  assert.deepEqual(pointNmToMm({ x: 1_500_000, y: 2_000_000 }), { x: 1.5, y: 2 });

  // 500 mm × 500 mm exceeds 2^53 nm², so exact area must use BigInt.
  const big = square(500_000_000);
  assert.equal(polygonAreaNm2Exact(big), 250_000_000_000_000_000n);
  assert.equal(polygonAreaMm2FromNm(big), 250_000);
  assert.deepEqual(bboxNm(square(1_000_000)), { minX: 0, minY: 0, maxX: 1_000_000, maxY: 1_000_000 });
  assert.equal(validateNmPolygon(square(1_000_000)).ok, true);
  assert.equal(validateNmPolygon([{ x: 0.5, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]).ok, false);
});

/* ------------------------------------------------------------------ */
/* polygon primitives + 0263                                          */
/* ------------------------------------------------------------------ */

test('0263: custom pad polygons must be simple, CCW outer, CW holes and nested', () => {
  const outer = square(2);
  const hole: Polygon = [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 1.5 }, { x: 1.5, y: 1.5 }, { x: 1.5, y: 0.5 }];
  assert.equal(polygonWinding(outer), 'ccw');
  assert.equal(polygonWinding(hole), 'cw');
  assert.deepEqual(validatePadPolygon(outer, [hole]), { ok: true, errors: [] });

  assert.equal(validatePadPolygon([...outer].reverse(), [hole]).ok, false);
  assert.equal(validatePadPolygon(outer, [[...hole].reverse()]).ok, false);
  const outside: Polygon = [{ x: 1.5, y: 1.5 }, { x: 3, y: 3 }, { x: 2, y: 0 }];
  assert.equal(validatePadPolygon(outer, [outside]).ok, false);
  const bowtie: Polygon = [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }];
  assert.equal(isPolygonSimple(bowtie).simple, false);
  assert.equal(validatePadPolygon(bowtie).ok, false);
});

test('polygon primitives: winding, containment, distances and miter offsets', () => {
  const sq = square(2);
  assert.equal(polygonSignedArea(sq), 4);
  assert.equal(polygonWinding([...sq].reverse()), 'cw');
  assert.equal(polygonPerimeter(sq), 8);
  assert.deepEqual(polygonBBox(sq), { minX: 0, minY: 0, maxX: 2, maxY: 2 });
  assert.equal(pointOnSegment({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 2, y: 0 }), true);
  assert.equal(pointInPolygon({ x: 1, y: 1 }, sq), true);
  assert.equal(pointInPolygon({ x: 2, y: 1 }, sq), true);
  assert.equal(pointInPolygon({ x: 3, y: 1 }, sq), false);
  assert.equal(polygonBoundariesIntersect(sq, square(1, 0.5, 0.5)), false);
  assert.equal(polygonsIntersect(sq, square(1, 0.5, 0.5)), true);
  assert.equal(polygonsIntersect(sq, square(2, 3, 0)), false);
  assert.deepEqual(segmentIntersectionPoint({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }), { x: 1, y: 1 });
  assert.equal(pointSegmentDistance({ x: 1, y: 2 }, { x: 0, y: 0 }, { x: 2, y: 0 }), 2);
  assert.equal(pointPolygonDistance({ x: 4, y: 1 }, sq), 2);
  assert.equal(polygonDistance(sq, square(2, 4, 0)), 2);
  assert.equal(cross3({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }), 1);

  // Concave L-shape offset grows/shrinks without self-intersection.
  const lShape: Polygon = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 }];
  const grown = offsetPolygonMiter(lShape, 0.5);
  assert.equal(grown.ok, true);
  assert.ok(Math.abs(polygonSignedArea(grown.points)) > polygonSignedArea(lShape));
  assert.equal(isPolygonSimple(grown.points).simple, true);
  const shrunk = offsetPolygonMiter(lShape, -0.25);
  assert.equal(shrunk.ok, true);
  assert.ok(polygonSignedArea(shrunk.points) < polygonSignedArea(lShape));

  // A hole (CW ring) grows when offset outward; it shrinks when offset inward.
  const hole = [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 1.5 }, { x: 1.5, y: 1.5 }, { x: 1.5, y: 0.5 }];
  const holeOut = offsetPolygonMiter(hole, 0.2);
  assert.equal(holeOut.ok, true);
  assert.ok(Math.abs(polygonSignedArea(holeOut.points)) > Math.abs(polygonSignedArea(hole)));
  const holeIn = offsetPolygonMiter(hole, -0.2);
  assert.equal(holeIn.ok, true);
  assert.ok(Math.abs(polygonSignedArea(holeIn.points)) < Math.abs(polygonSignedArea(hole)));

  // Collapsing a thin rectangle inward is rejected.
  const thin = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 0.4 }, { x: 0, y: 0.4 }];
  assert.equal(offsetPolygonMiter(thin, -0.3).ok, false);

  assert.deepEqual(dedupePolygon([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }]), [{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  assert.deepEqual(rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, 90), { x: Math.cos(Math.PI / 2), y: 1 });
  assert.equal(polygonCentroid(square(2)).x, 1);
  assert.equal(polygonBBox(scalePolygon(square(2), { x: 1, y: 1 }, 2))?.maxX, 3);
});

/* ------------------------------------------------------------------ */
/* 0257, 0258, 0280, 0281                                             */
/* ------------------------------------------------------------------ */

test('0257: outline closure is enforced within 1 µm before Gerber export', () => {
  const open = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  assert.equal(checkOutlineClosure(open).closed, false);
  assert.equal(checkOutlineClosure(closeOutlinePath(open)).closed, true);
  assert.equal(checkOutlineClosure([...open, { x: 0.0005, y: 0 }]).closed, true);
  const far = checkOutlineClosure([...open, { x: 0.002, y: 0 }]);
  assert.equal(far.closed, false);
  assert.equal(far.gapNm, 2000);
  assert.equal(far.toleranceNm, 1000);
  assert.equal(checkOutlineClosure([{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }, { x: 1, y: 1 }]).closed, false);
  assert.equal(checkOutlineClosure([{ x: 0, y: 0 }, { x: 1, y: 0 }]).closed, false);
});

test('0258: milled slots, NPTH and routed cutouts carry explicit clearance rules', () => {
  const board = { widthMm: 50, heightMm: 50 };
  const slot = { id: 'S1', kind: 'milled-slot' as const, points: square(2, 10, 10) };
  assert.equal(validateCutoutFeature(slot, board).ok, true);
  assert.equal(validateCutoutFeature({ ...slot, kind: 'npth', plated: true }, board).ok, false);
  assert.equal(validateCutoutFeature({ ...slot, kind: 'plated-slot', plated: false }, board).ok, false);
  assert.equal(validateCutoutFeature({ id: 'thin', kind: 'milled-slot', points: square(0.4, 10, 10) }, board).ok, false);
  assert.equal(validateCutoutFeature({ id: 'edge', kind: 'routed-cutout', points: square(2, 0.2, 10) }, board).ok, false);
  assert.equal(validateCutoutFeature({ id: 'out', kind: 'routed-cutout', points: square(2, 49, 10) }, board).ok, false);

  const copper = [{ id: 'C1', points: square(1, 10, 12.1) }];
  const clearance = validateCutoutCopperClearance(slot, copper);
  assert.equal(clearance.ok, false);
  assert.ok((clearance.violations[0]?.clearanceMm ?? NaN) < 0.3);
  assert.equal(cutoutToCopperClearance(slot, square(1, 10, 20)), 8);

  const features = [
    { id: 'track', kind: 'track' as const, points: square(0.2, 0.1, 10) },
    { id: 'pour', kind: 'pour' as const, points: square(2, 1, 1) },
    { id: 'smd', kind: 'smd-pad' as const, points: square(0.4, 0.2, 20) },
    { id: 'tht', kind: 'tht-hole' as const, center: { x: 25, y: 25 }, radiusMm: 0.5 }
  ];
  const report = validateBoardEdgeClearances(features, { widthMm: 100, heightMm: 50 });
  assert.equal(report.find((r) => r.id === 'track')?.ok, false);
  assert.equal(report.find((r) => r.id === 'pour')?.ok, true);
  assert.equal(report.find((r) => r.id === 'smd')?.ok, false);
  assert.equal(report.find((r) => r.id === 'tht')?.ok, true);
  assert.equal(report.find((r) => r.id === 'track')?.requiredMm, DEFAULT_EDGE_CLEARANCE_RULES.track);
  assert.equal(validateBoardEdgeClearances([{ id: 'off', kind: 'tht-hole', center: { x: 0.3, y: 25 }, radiusMm: 0.5 }], { widthMm: 100, heightMm: 50 })[0]?.ok, false);
});

test('0281: arcs serialize exactly, tessellate smoothly and never invert sweep', () => {
  const semi = { cx: 0, cy: 0, radiusMm: 1, startAngleDeg: 0, sweepAngleDeg: 180 };
  assert.equal(validateArc(semi).ok, true);
  assert.equal(validateArc({ ...semi, sweepAngleDeg: 0 }).ok, false);
  assert.equal(validateArc({ ...semi, sweepAngleDeg: 361 }).ok, false);
  assert.equal(validateArc({ ...semi, radiusMm: 0 }).ok, false);
  assert.deepEqual(arcStartPoint(semi), { x: 1, y: 0 });
  assert.ok(Math.abs(arcEndPoint(semi).x + 1) < 1e-12);

  const pts = arcToPolyline(semi, 0.01);
  assert.ok(pts.length > 10);
  const mid = pts[Math.floor(pts.length / 2)];
  assert.ok(Math.abs(mid?.x ?? NaN) < 0.05);
  assert.ok(Math.abs((mid?.y ?? NaN) - 1) < 0.05);
  assert.equal(detectInvertedSweep(semi, pts), false);
  assert.equal(detectInvertedSweep(semi, [...pts].reverse()), true);

  const g = serializeArcGerber(semi);
  assert.equal(g.valid, true);
  assert.equal(g.gcode, 'G75*G03X-1000000Y0I-1000000J0D01*');
  assert.ok(serializeArcGerber({ ...semi, sweepAngleDeg: -180 }).gcode.startsWith('G75*G02'));
  assert.equal(serializeArcGerber({ ...semi, sweepAngleDeg: 0 }).valid, false);
  assert.equal(gerberCoordNm(1), 1_000_000);
  assert.ok(arcSvgPath(semi).includes('A 1 1 0 0 1'));
  assert.ok(arcSvgPath({ ...semi, sweepAngleDeg: 270 }).includes('A 1 1 0 1 1'));

  const big = { ...semi, sweepAngleDeg: 270 };
  const bigPts = arcToPolyline(big, 0.01);
  const last = bigPts[bigPts.length - 1];
  assert.ok(Math.abs((last?.x ?? NaN) - arcEndPoint(big).x) < 1e-9);
  assert.ok(Math.abs((last?.y ?? NaN) - arcEndPoint(big).y) < 1e-9);
  assert.equal(boardRectPolygon({ widthMm: 10, heightMm: 5 }).length, 4);
});

/* ------------------------------------------------------------------ */
/* 0253, 0254, 0255                                                  */
/* ------------------------------------------------------------------ */

test('0253: floating copper-pour islands are removed unless explicitly permitted', () => {
  const island = (id: string, size: number, extra: Record<string, unknown> = {}) => ({
    id, points: square(size), net: 'GND', connected: true, ...extra
  });
  const res = resolvePourIslands([
    island('connected', 2),
    island('floating', 1, { connected: false }),
    island('allowed', 1, { net: 'SHIELD', connected: false, floatingAllowed: true }),
    island('tiny', 0.1)
  ], { minAreaMm2: 0.05 });
  assert.deepEqual(res.kept.map((i) => i.id), ['connected', 'allowed']);
  assert.deepEqual(res.removed.map((r) => [r.id, r.reason]), [['floating', 'floating'], ['tiny', 'too-small']]);
  const permissive = resolvePourIslands([island('floating', 1, { connected: false })], { allowFloating: true });
  assert.equal(permissive.kept.length, 1);
});

test('0254: thermal relief spokes respect width, gap and pad clearance', () => {
  const spec = { padRadiusMm: 1, clearanceMm: 0.3, spokeLengthMm: 0.3, spokeWidthMm: 0.3 };
  const ok = validateThermalRelief(spec);
  assert.equal(ok.ok, true);
  assert.ok(Math.abs(ok.gapAtPadMm - 1.271) < 0.001);
  assert.equal(validateThermalRelief({ ...spec, spokeWidthMm: 0.1 }).ok, false);
  assert.equal(validateThermalRelief({ ...spec, clearanceMm: 0.1 }).ok, false);
  assert.equal(validateThermalRelief({ ...spec, spokeLengthMm: 0.1 }).ok, false);
  const gen = generateValidatedThermalSpokes({ x: 0, y: 0 }, spec);
  assert.equal(gen.spokes.length, 4);
  assert.ok(Math.abs((gen.spokes[0]?.inner?.x ?? NaN) - 1) < 1e-9);
  assert.ok(Math.abs((gen.spokes[0]?.outer?.x ?? NaN) - 1.3) < 1e-9);
  assert.equal(generateValidatedThermalSpokes({ x: 0, y: 0 }, { ...spec, spokeWidthMm: 0.05 }).spokes.length, 0);
});

test('0255: pour priority ordering is deterministic and survives save/load', () => {
  const pours = [
    { id: 'b', priority: 1, net: 'GND', layer: 'F.Cu', points: square() },
    { id: 'a', priority: 1, net: 'GND', layer: 'F.Cu', points: square() },
    { id: 'c', priority: 2, net: 'VCC', layer: 'B.Cu', points: square() }
  ];
  assert.deepEqual(sortPoursByPriority(pours).map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(sortPoursByPriority([...pours].reverse()).map((p) => p.id), ['c', 'a', 'b']);
  const json = serializePours(pours);
  const back = deserializePours(json);
  assert.equal(back.ok, true);
  assert.deepEqual(back.pours.map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(back.pours.map((p) => p.points), sortPoursByPriority(pours).map((p) => p.points));
  assert.equal(serializePours(back.pours), json);
  assert.equal(deserializePours('not json').ok, false);
  assert.equal(deserializePours('{"version":9,"pours":[]}').ok, false);
  assert.deepEqual(findPourPriorityConflicts(pours), [{ ids: ['a', 'b'], priority: 1, layer: 'F.Cu' }]);
});

test('0282: incremental repour is BVH-culled and capped by a rebuild time budget', () => {
  const regions = Array.from({ length: 64 }, (_, i) => ({ id: `P${i}`, points: square(2, (i % 8) * 3, Math.floor(i / 8) * 3) }));
  const dirty = [
    { minX: 0.5, minY: 0.5, maxX: 2.5, maxY: 2.5 },
    { minX: 0.6, minY: 0.6, maxX: 2.4, maxY: 2.4 }
  ];
  assert.deepEqual(mergeDirtyRegions(dirty), [{ minX: 0.5, minY: 0.5, maxX: 2.5, maxY: 2.5 }]);
  const plan = planIncrementalRepour(regions, dirty);
  assert.deepEqual(plan.rebuild.map((r) => r.id), ['P0']);
  assert.equal(plan.untouched.length, 63);
  assert.equal(plan.naiveCandidates, 64);
  assert.ok(plan.bvhCandidates < plan.naiveCandidates);
  const empty = planIncrementalRepour(regions, []);
  assert.equal(empty.rebuild.length, 0);
  assert.equal(empty.untouched.length, 64);
  assert.equal(empty.bvhCandidates, 0);

  // Deterministic fake clock: 6 ms per rebuilt region, 10 ms budget → exactly 2 regions.
  let clock = 0;
  const now = () => clock;
  const everything = planIncrementalRepour(regions, [{ minX: -1, minY: -1, maxX: 100, maxY: 100 }]);
  const capped = executeIncrementalRepour(everything, () => { clock += 6; }, { maxRebuildMs: 10, now });
  assert.equal(capped.capped, true);
  assert.equal(capped.completedIds.length, 2);
  assert.equal(capped.skippedIds.length, 62);
  assert.ok(capped.elapsedMs >= 10);
  const unlimited = executeIncrementalRepour(everything, () => { clock += 6; }, { now });
  assert.equal(unlimited.capped, false);
  assert.equal(unlimited.completedIds.length, 64);
  assert.equal(unlimited.skippedIds.length, 0);
});

test('0283: a new edit cancels the in-flight repour and discards its partial copper', () => {
  const regions = [
    { id: 'A', points: square(2, 0, 0) },
    { id: 'B', points: square(2, 10, 0) },
    { id: 'C', points: square(2, 20, 0) }
  ];
  const dirtyA = { minX: -0.1, minY: -0.1, maxX: 2.1, maxY: 2.1 };
  const dirtyB = { minX: 9.9, minY: -0.1, maxX: 12.1, maxY: 2.1 };

  const rebuilder = new CopperPourRebuilder<string>();
  assert.equal(rebuilder.begin([dirtyA]), 1);
  let supersededGeneration = 0;
  const first = rebuilder.run(planIncrementalRepour(regions, [dirtyA]), (region) => {
    if (region.id === 'A') supersededGeneration = rebuilder.begin([dirtyB]);
    return `copper-${region.id}`;
  });
  assert.equal(first.status, 'cancelled');
  if (first.status !== 'cancelled') throw new Error('expected cancellation');
  assert.equal(first.reason, 'superseded');
  assert.deepEqual(first.discardedIds, ['A']);
  assert.equal(supersededGeneration, 2);
  assert.equal(rebuilder.lastAppliedGeneration, 0, 'nothing from the cancelled generation is applied');
  assert.equal(rebuilder.currentGeneration, 2);
  assert.equal(rebuilder.busy, true, 'the replacement generation is still active');
  assert.deepEqual(rebuilder.inFlightRegions(), [dirtyA, dirtyB], 'the new generation carries the old dirty region');

  const second = rebuilder.run(planIncrementalRepour(regions, rebuilder.inFlightRegions()), (region) => `copper-${region.id}`);
  assert.equal(second.status, 'applied');
  if (second.status !== 'applied') throw new Error('expected apply');
  assert.deepEqual(second.completedIds, ['A', 'B']);
  assert.deepEqual(second.results, ['copper-A', 'copper-B']);
  assert.equal(rebuilder.lastAppliedGeneration, 2);
  assert.equal(rebuilder.run(planIncrementalRepour(regions, [dirtyA]), () => 'stale').status, 'idle');

  const explicit = new CopperPourRebuilder<number>();
  explicit.begin([dirtyA]);
  const cancelled = explicit.run(planIncrementalRepour(regions, [dirtyA]), () => {
    explicit.cancel();
    return 1;
  });
  assert.equal(cancelled.status, 'cancelled');
  if (cancelled.status !== 'cancelled') throw new Error('expected cancellation');
  assert.equal(cancelled.reason, 'cancelled');
  assert.deepEqual(explicit.pendingRegions(), [dirtyA]);
  assert.equal(explicit.busy, false, 'an explicit cancel settles the job');
});

/* ------------------------------------------------------------------ */
/* 0259, 0260, 0261, 0262, 0264                                      */
/* ------------------------------------------------------------------ */

test('0259: courtyard must exist and bound every pad including overhangs', () => {
  const cyd = square(5);
  const inner = { id: 'P1', points: square(1, 1, 1) };
  assert.equal(validateCourtyard(null, []).exists, false);
  assert.equal(validateCourtyard(cyd, [inner]).boundsAllPads, true);
  const overhang = { id: 'J1', points: [{ x: 4, y: 1 }, { x: 6, y: 1 }, { x: 6, y: 2 }, { x: 4, y: 2 }] };
  const bad = validateCourtyard(cyd, [overhang]);
  assert.equal(bad.boundsAllPads, false);
  assert.ok(bad.errors.some((e) => e.includes('J1')));
  const bigger = [{ x: 0, y: 0 }, { x: 7, y: 0 }, { x: 7, y: 5 }, { x: 0, y: 5 }];
  assert.equal(validateCourtyard(bigger, [overhang]).boundsAllPads, true);
});

test('0260: courtyard overlap is reported separately from copper clearance', () => {
  const courtyardA = square(2);
  const courtyardB = square(2, 1.5, 0);
  const copperA = square(0.5, 0.2, 0.2);
  const copperB = square(0.5, 3.2, 3.2);
  const dual = evaluateCourtyardAndCopper(courtyardA, courtyardB, copperA, copperB, 0.15);
  assert.equal(dual.courtyard.overlap, true);
  assert.equal(dual.copper.overlap, false);
  assert.equal(dual.copper.ok, true);
  assert.ok(dual.copper.distanceMm > 2);
  assert.deepEqual(checkCourtyardOverlap(square(1), square(1, 5, 0)), { overlap: false, distanceMm: 4 });
});

test('0261: arbitrary rotation is quantized to 0.1° with exact rotated bboxes', () => {
  const sq = [{ x: -0.5, y: -0.5 }, { x: 0.5, y: -0.5 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.5 }];
  const rot = rotateItem(sq, 45.04);
  assert.equal(rot.angleDeg, 45);
  assert.ok(rot.bbox);
  assert.ok(Math.abs(rot.bbox.maxX - rot.bbox.minX - Math.SQRT2) < 1e-9);
  const l: Polygon = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 }];
  const exact = rotatedBBox(l, 30);
  const bboxOfBbox = polygonBBox(rotatePolygon([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 0, y: 3 }], { x: 0, y: 0 }, 30));
  assert.ok(exact && bboxOfBbox);
  assert.ok((exact.maxX - exact.minX) * (exact.maxY - exact.minY) < (bboxOfBbox.maxX - bboxOfBbox.minX) * (bboxOfBbox.maxY - bboxOfBbox.minY));
});

test('0262: mask expansion and paste reduction work for custom pad shapes', () => {
  const pad = square(1);
  const normal = computeMaskPasteApertures(pad, { maskExpansionMm: 0.05, pasteReductionMm: 0.05 });
  assert.equal(normal.maskOk, true);
  assert.equal(normal.pasteOk, true);
  const maskBox = polygonBBox(normal.mask!);
  const pasteBox = polygonBBox(normal.paste!);
  assert.ok(maskBox && pasteBox);
  assert.ok(Math.abs(maskBox.maxX - maskBox.minX - 1.1) < 1e-9);
  assert.ok(Math.abs(pasteBox.maxX - pasteBox.minX - 0.9) < 1e-9);

  const concave: Polygon = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 3 }, { x: 0, y: 3 }];
  const custom = computeMaskPasteApertures(concave, { maskExpansionMm: 0.1, pasteReductionMm: 0.1 });
  assert.equal(custom.maskOk, true);
  assert.equal(custom.pasteOk, true);
  assert.equal(isPolygonSimple(custom.mask!).simple, true);

  const collapsed = computeMaskPasteApertures(square(1), { maskExpansionMm: 0, pasteReductionMm: 0.6 });
  assert.equal(collapsed.paste, null);
  assert.equal(collapsed.pasteOk, false);

  const invalid = computeMaskPasteApertures([{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }], { maskExpansionMm: 0.1, pasteReductionMm: 0.1 });
  assert.equal(invalid.maskOk, false);
});

test('0264: pad stacks resolve distinct top/inner/bottom geometries and teardrops', () => {
  const stack = {
    id: 'U1.1',
    drillMm: 0.3,
    top: { shape: 'rect' as const, points: square(1) },
    inner: { shape: 'circle' as const, diameterMm: 0.5 },
    bottom: { shape: 'polygon' as const, points: square(2) }
  };
  assert.equal(resolvePadForLayer(stack, 'top')?.shape, 'rect');
  assert.equal(resolvePadForLayer(stack, 'inner')?.shape, 'circle');
  assert.equal(resolvePadForLayer(stack, 'bottom')?.shape, 'polygon');
  const { bottom: _stackBottom, ...stackWithoutBottom } = stack;
  assert.equal(resolvePadForLayer(stackWithoutBottom, 'bottom')?.shape, 'circle');
  assert.deepEqual(padGeometrySize({ shape: 'circle', diameterMm: 0.5 }), { wMm: 0.5, hMm: 0.5 });
  assert.deepEqual(padGeometrySize({ shape: 'rect', widthMm: 1, heightMm: 2 }), { wMm: 1, hMm: 2 });

  const td = computeTeardropTransition({ x: 0, y: 0 }, { wMm: 2, hMm: 2 }, 0.5, 0);
  assert.equal(td.ok, true);
  assert.equal(isPolygonSimple(td.points).simple, true);
  assert.equal(computeTeardropTransition({ x: 0, y: 0 }, { wMm: 2, hMm: 2 }, 2.5, 0).ok, false);
  assert.equal(computeTeardropTransition({ x: 0, y: 0 }, { wMm: 0, hMm: 0 }, 0.5, 0).ok, false);
});

/* ------------------------------------------------------------------ */
/* 0265, 0266, 0267, 0296                                            */
/* ------------------------------------------------------------------ */

test('0265: vias enforce drill ≤ finished hole ≤ pad with minimum annular ring', () => {
  assert.equal(validateVia({ drillMm: 0.3, finishedHoleMm: 0.3, padDiameterMm: 0.6 }).ok, true);
  assert.equal(validateVia({ drillMm: 0.3, finishedHoleMm: 0.35, padDiameterMm: 0.3 }).ok, false);
  assert.equal(validateVia({ drillMm: 0.3, finishedHoleMm: 0.3, padDiameterMm: 0.32, minAnnularRingMm: 0.05 }).ok, false);
  assert.equal(validateVia({ drillMm: Number.NaN, finishedHoleMm: 0.3, padDiameterMm: 0.6 }).ok, false);
  const ring = validateVia({ drillMm: 0.3, finishedHoleMm: 0.3, padDiameterMm: 0.6 });
  assert.equal(ring.annularRingMm, 0.15);
});

test('0266: blind/buried/microvia spans validate strictly against the stackup', () => {
  const stackup = { copperLayers: ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'] };
  assert.equal(validateViaSpan({ kind: 'through', fromLayer: 'F.Cu', toLayer: 'B.Cu' }, stackup).ok, true);
  assert.equal(validateViaSpan({ kind: 'micro', fromLayer: 'F.Cu', toLayer: 'In1.Cu' }, stackup).ok, true);
  assert.equal(validateViaSpan({ kind: 'blind', fromLayer: 'F.Cu', toLayer: 'In2.Cu' }, stackup).ok, true);
  assert.equal(validateViaSpan({ kind: 'buried', fromLayer: 'In1.Cu', toLayer: 'In2.Cu' }, stackup).ok, true);
  assert.equal(validateViaSpan({ kind: 'blind', fromLayer: 'F.Cu', toLayer: 'In1.Cu' }, stackup).ok, false);
  assert.equal(validateViaSpan({ kind: 'blind', fromLayer: 'F.Cu', toLayer: 'B.Cu' }, stackup).ok, false);
  assert.equal(validateViaSpan({ kind: 'micro', fromLayer: 'F.Cu', toLayer: 'In2.Cu' }, stackup).ok, false);
  assert.equal(validateViaSpan({ kind: 'buried', fromLayer: 'In1.Cu', toLayer: 'B.Cu' }, stackup).ok, false);
  assert.equal(validateViaSpan({ kind: 'through', fromLayer: 'F.Cu', toLayer: 'Nope.Cu' }, stackup).ok, false);
  assert.equal(validateViaSpan({ kind: 'through', fromLayer: 'F.Cu', toLayer: 'F.Cu' }, stackup).ok, false);
});

test('0267: stackup enforces copper weight, dielectric thickness and symmetry warnings', () => {
  const good = [
    { name: 'F.Cu', kind: 'copper' as const, thicknessMm: 0.035, copperWeightOz: 1 },
    { name: 'core', kind: 'dielectric' as const, thicknessMm: 0.2, dielectricEr: 4.2 },
    { name: 'B.Cu', kind: 'copper' as const, thicknessMm: 0.035, copperWeightOz: 1 }
  ];
  const v = validateLayerStackup(good);
  assert.equal(v.ok, true);
  assert.equal(v.symmetric, true);
  assert.equal(v.copperCount, 2);
  assert.equal(v.totalThicknessMm, 0.27);
  const [g0, g1, g2] = good;
  if (!g0 || !g1 || !g2) throw new Error('stackup fixture needs three layers');
  assert.equal(validateLayerStackup([{ ...g0, copperWeightOz: 10 }, g1, g2]).ok, false);
  assert.equal(validateLayerStackup([g0, { ...g1, thicknessMm: 0.01 }, g2]).ok, false);
  assert.equal(validateLayerStackup([g0, g1, g1, g2]).ok, false);
  const asym = validateLayerStackup([
    { name: 'F.Cu', kind: 'copper', thicknessMm: 0.035 },
    { name: 'prepreg', kind: 'dielectric', thicknessMm: 0.1 },
    { name: 'In1.Cu', kind: 'copper', thicknessMm: 0.035 },
    { name: 'core', kind: 'dielectric', thicknessMm: 0.3 },
    { name: 'B.Cu', kind: 'copper', thicknessMm: 0.035 }
  ]);
  assert.equal(asym.ok, true);
  assert.equal(asym.symmetric, false);
  assert.ok(asym.warnings.some((w) => w.includes('asymmetric')));
  assert.equal(validateLayerStackup([{ name: 'd', kind: 'dielectric', thicknessMm: 0.1 }]).ok, false);
});

test('0296: tenting and back-drill flags serialize into Gerber/Excellon metadata', () => {
  const meta = buildViaExportMetadata([
    { id: 'V1', xMm: 1.2345, yMm: 2, drillMm: 0.3, padDiameterMm: 0.6, spanKind: 'through', fromLayer: 'F.Cu', toLayer: 'B.Cu', tented: true },
    { id: 'V2', xMm: 3, yMm: 4, drillMm: 0.3, padDiameterMm: 0.6, spanKind: 'blind', fromLayer: 'F.Cu', toLayer: 'In1.Cu', tented: false, backDrillMm: 0.8, backDrillFromLayer: 'B.Cu' },
    { id: 'V3', xMm: 5, yMm: 6, drillMm: 0.45, padDiameterMm: 0.8, spanKind: 'buried', fromLayer: 'In1.Cu', toLayer: 'In2.Cu' }
  ]);
  assert.deepEqual(meta.errors, []);
  assert.ok(meta.gerberAttributeLines.includes('%TA.Mask,Tented*%'));
  assert.ok(meta.gerberAttributeLines.includes('%TA.Mask,Open*%'));
  assert.ok(meta.gerberAttributeLines.includes('%TA.AperFunction,BackDrill*%'));
  assert.ok(meta.gerberAttributeLines.includes('%TO.BackdrillDepth,0.8*%'));
  assert.ok(meta.gerberAttributeLines.includes('%TO.BackdrillFrom,B.Cu*%'));
  const ex = meta.excellonLines.join('\n');
  assert.ok(ex.startsWith('M48'));
  assert.ok(ex.includes('M30'));
  assert.ok(ex.includes('T1C0.3'));
  assert.ok(ex.includes('T2C0.45'));
  assert.ok(ex.includes('X1234500Y2000000'));
  assert.ok(ex.includes('; #@! TA.AperFunction,BackDrill'));
  assert.ok(ex.includes('; #@! TA.Mask,Tented'));
  assert.equal(buildViaExportMetadata([{ id: 'bad', xMm: Number.NaN, yMm: 0, drillMm: 0.3, padDiameterMm: 0.2, spanKind: 'through', fromLayer: 'F.Cu', toLayer: 'B.Cu' }]).errors.length, 2);
});

/* ------------------------------------------------------------------ */
/* 0268, 0278, 0279                                                  */
/* ------------------------------------------------------------------ */

test('0268: keepout zones are scoped by layer and object type', () => {
  const zone = { id: 'K1', layer: 'F.Cu', types: ['copper', 'via'] as const, points: square(10) };
  const copper = { id: 'C1', type: 'copper' as const, layer: 'F.Cu', points: square(2, 2, 2) };
  const via = { id: 'V1', type: 'via' as const, layer: 'F.Cu', points: square(1, 4, 4) };
  const fp = { id: 'F1', type: 'footprint' as const, layer: 'F.Cu', points: square(1, 1, 1) };
  const back = { id: 'C2', type: 'copper' as const, layer: 'B.Cu', points: square(2, 2, 2) };
  assert.equal(violatesKeepout(copper, { ...zone, types: [...zone.types] }), true);
  assert.equal(violatesKeepout(via, { ...zone, types: [...zone.types] }), true);
  assert.equal(violatesKeepout(fp, { ...zone, types: [...zone.types] }), false);
  assert.equal(violatesKeepout(back, { ...zone, types: [...zone.types] }), false);
  assert.deepEqual(findKeepoutViolations([copper, via, fp, back], [{ ...zone, types: [...zone.types] }]).map((v) => v.objectId), ['C1', 'V1']);
  assert.equal(violatesKeepout(back, { ...zone, layer: 'all', types: ['copper'] }), true);
});

test('0278: fiducials and tooling holes clear SMD pads and board edges', () => {
  const board = { widthMm: 50, heightMm: 50 };
  const smdPads = [{ id: 'R1', points: square(1, 20, 20) }];
  const good = validateFiducialsAndToolingHoles({
    fiducials: [{ id: 'F1', center: { x: 5, y: 5 }, copperRadiusMm: 0.5 }],
    toolingHoles: [{ id: 'H1', center: { x: 25, y: 2 }, drillMm: 2 }],
    board,
    smdPads
  });
  assert.deepEqual(good, { ok: true, errors: [] });
  const bad = validateFiducialsAndToolingHoles({
    fiducials: [
      { id: 'F2', center: { x: 0.6, y: 5 }, copperRadiusMm: 0.5 },
      { id: 'F3', center: { x: 20.5, y: 20.5 }, copperRadiusMm: 0.5 }
    ],
    toolingHoles: [{ id: 'H2', center: { x: 1, y: 1 }, drillMm: 2 }],
    board,
    smdPads
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes('F2')));
  assert.ok(bad.errors.some((e) => e.includes('F3')));
  assert.ok(bad.errors.some((e) => e.includes('H2')));
});

test('0279: panelization metadata validates rails, webs, tabs and edge clearance', () => {
  const layout = planPanelLayout(30, 20, 2, 2, { mode: 'mouse-bite', gapMm: 2, railMm: 5 });
  const plan = {
    ...layout,
    railMm: 5,
    gapMm: 2,
    boardW: 30,
    boardH: 20,
    tabWidthMm: 5,
    boardEdgeClearanceMm: 0.5,
    features: [{ id: 'P1', points: square(1, 1, 1) }]
  };
  const ok = validatePanelization(plan);
  assert.equal(ok.ok, true);
  assert.equal(ok.boardCount, 4);
  assert.equal(validatePanelization({ ...plan, railMm: 1 }).ok, false);
  assert.equal(validatePanelization({ ...plan, gapMm: 0.5 }).ok, false);
  assert.equal(validatePanelization({ ...plan, tabWidthMm: 2 }).ok, false);
  assert.equal(validatePanelization({ ...plan, features: [{ id: 'P2', points: square(0.2, 0.1, 0.1) }] }).ok, false);
  const vs = planPanelLayout(30, 20, 2, 2, { mode: 'v-score', railMm: 5 });
  const vPlan = { ...vs, railMm: 5, gapMm: 0, boardW: 30, boardH: 20 };
  assert.equal(validatePanelization(vPlan).ok, true);
  assert.ok(validatePanelization({ ...vPlan, gapMm: 1 }).warnings.length > 0);
});

/* ------------------------------------------------------------------ */
/* 0269, 0270, 0271, 0272                                            */
/* ------------------------------------------------------------------ */

test('0269: silkscreen is clipped out of solder-mask openings', () => {
  const seg = { id: 'S1', a: { x: -1, y: 0 }, b: { x: 1, y: 0 }, widthMm: 0.2 };
  const rep = clipSilkToMask([seg], [{ kind: 'rect', x: -0.2, y: -0.2, w: 0.4, h: 0.4 }]);
  assert.equal(rep.kept.length, 2);
  assert.equal(rep.removed.length, 1);
  assert.ok(Math.abs(rep.removedLengthMm - 0.6) < 1e-9);
  assert.deepEqual(rep.violations, [{ segmentId: 'S1', apertureIndex: 0 }]);
  const thin = { id: 'S2', a: { x: -1, y: 0 }, b: { x: 1, y: 0 }, widthMm: 0 };
  const circ = clipSilkToMask([thin], [{ kind: 'circle', center: { x: 0, y: 0 }, radiusMm: 0.3 }]);
  assert.ok(Math.abs(circ.removedLengthMm - 0.6) < 1e-9);
  assert.equal(clipSilkToMask([seg], []).kept.length, 1);
  const poly = clipSilkToMask([thin], [{ kind: 'polygon', points: square(0.4, -0.2, -0.2) }]);
  assert.ok(poly.removedLengthMm > 0.3 && poly.removedLengthMm < 0.5);
});

test('0270: silkscreen legibility enforces per-fab line width and text height', () => {
  const profile = FAB_SILK_PROFILES['jlcpcb-standard'];
  assert.equal(validateSilkLegibility([{ id: 'L1', kind: 'line', widthMm: 0.1 }], profile).ok, false);
  assert.equal(validateSilkLegibility([{ id: 'T1', kind: 'text', widthMm: 0.2, textHeightMm: 0.5 }], profile).ok, false);
  assert.equal(validateSilkLegibility([{ id: 'T2', kind: 'text', textHeightMm: 0.5 }], profile).ok, false);
  assert.equal(validateSilkLegibility([{ id: 'T3', kind: 'text', widthMm: 0.2, textHeightMm: 1 }], profile).ok, true);
  assert.equal(validateSilkLegibility([{ id: 'L1', kind: 'line', widthMm: 0.12 }], FAB_SILK_PROFILES['pcbway-advanced']).ok, true);
});

test('0271: polarity markers stay oriented on flip and mirror', () => {
  const pin1 = { kind: 'pin1-dot' as const, position: { x: -1, y: 0 }, orientationDeg: 0 };
  assert.deepEqual(transformPolarityMarker(pin1, { mirror: 'x' }).position, { x: 1, y: 0 });
  assert.equal(transformPolarityMarker({ kind: 'diode-cathode', position: { x: 1, y: 0 }, orientationDeg: 0 }, { mirror: 'x' }).orientationDeg, 180);
  assert.equal(transformPolarityMarker({ kind: 'diode-cathode', position: { x: 1, y: 0 }, orientationDeg: 0 }, { mirror: 'y' }).orientationDeg, 0);
  const rot = transformPolarityMarker({ kind: 'cap-plus', position: { x: 1, y: 0 }, orientationDeg: 0 }, { rotateDeg: 90 });
  assert.ok(Math.abs(rot.position.x) < 1e-9);
  assert.ok(Math.abs(rot.position.y - 1) < 1e-9);
  assert.equal(rot.orientationDeg, 90);
  const both = transformPolarityMarker({ kind: 'ic-notch', position: { x: 1, y: 0 }, orientationDeg: 45 }, { rotateDeg: 90, mirror: 'x' });
  assert.equal(both.orientationDeg, 45);
});

test('0272: flipping a footprint mirrors pads, silk, paste, mask and courtyard', () => {
  const tri = [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }];
  const fp = {
    id: 'U1',
    side: 'top' as const,
    primitives: [
      { id: 'p1', layer: 'F.Cu' as const, points: tri },
      { id: 'p2', layer: 'F.SilkS' as const, points: tri, text: 'R1' },
      { id: 'p3', layer: 'F.Paste' as const, points: tri },
      { id: 'p4', layer: 'F.Mask' as const, points: tri },
      { id: 'p5', layer: 'F.CrtYd' as const, points: tri }
    ]
  };
  const flipped = flipFootprintToBottomLayer(fp, { x: 0, y: 0 });
  assert.equal(flipped.side, 'bottom');
  assert.deepEqual(flipped.primitives.map((p) => p.layer), ['B.Cu', 'B.SilkS', 'B.Paste', 'B.Mask', 'B.CrtYd']);
  const firstPrimitive = flipped.primitives[0];
  const secondPrimitive = flipped.primitives[1];
  assert.ok(firstPrimitive && secondPrimitive);
  assert.deepEqual(firstPrimitive.points, [{ x: -1, y: 0 }, { x: -2, y: 0 }, { x: -2, y: 1 }]);
  assert.equal(secondPrimitive.mirrored, true);
  assert.notEqual(footprintCourtyardBBox(fp), null);
  assert.deepEqual(footprintCourtyardBBox(flipped), { minX: -2, minY: 0, maxX: -1, maxY: 1 });
  const back = flipFootprintToBottomLayer(flipped);
  assert.equal(back.side, 'top');
  assert.deepEqual(back.primitives.map((p) => p.layer), ['F.Cu', 'F.SilkS', 'F.Paste', 'F.Mask', 'F.CrtYd']);
  const backSecond = back.primitives[1];
  assert.ok(backSecond);
  assert.equal(backSecond.mirrored, false);
});

/* ------------------------------------------------------------------ */
/* 0273, 0275, 0276, 0277, 0286                                      */
/* ------------------------------------------------------------------ */

test('0273: moving or rotating a pad keeps connected trace endpoints attached', () => {
  const traces = [{ id: 'T1', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, widthMm: 0.2, layer: 'F.Cu' }];
  const res = preserveTraceEndpointsOnMove(traces, [{ padId: 'P1', from: { x: 0, y: 0 }, to: { x: 0, y: 1 } }]);
  const movedTrace = res.traces[0];
  assert.ok(movedTrace);
  assert.deepEqual(movedTrace.a, { x: 0, y: 1 });
  assert.deepEqual(movedTrace.b, { x: 5, y: 0 });
  assert.deepEqual(res.reattached, [{ traceId: 'T1', end: 'a', padId: 'P1' }]);
  const untouched = preserveTraceEndpointsOnMove(traces, [{ padId: 'P2', from: { x: 9, y: 9 }, to: { x: 0, y: 0 } }]);
  const untouchedTrace = untouched.traces[0];
  assert.ok(untouchedTrace);
  assert.deepEqual(untouchedTrace.a, { x: 0, y: 0 });
  assert.equal(untouched.reattached.length, 0);
});

test('0274: locking blocks move, delete, rotate, flip, shove and autoroute edits', () => {
  const items = [
    { id: 'FP1', kind: 'footprint' as const, locked: true },
    { id: 'T1', kind: 'trace' as const, locked: false },
    { id: 'V1', kind: 'via' as const, locked: true }
  ];
  for (const op of ['move', 'delete', 'rotate', 'flip', 'shove', 'autoroute'] as const) {
    const guard = guardLockedEdits(items, op);
    assert.deepEqual(guard.editable.map((i) => i.id), ['T1'], `${op} must only edit unlocked items`);
    assert.deepEqual(guard.blocked.map((i) => i.id), ['FP1', 'V1']);
    assert.equal(guard.messages.length, 2);
    assert.equal(guard.messages[0], `footprint FP1 is locked: ${op} refused.`);
  }
  assert.deepEqual(guardLockedEdits(items, 'move', new Set(['V1', 'T1'])).blocked.map((i) => i.id), ['V1']);
  assert.equal(lockedEditMessage({ id: 'V9', kind: 'via', locked: true }, 'delete'), 'via V9 is locked: delete refused.');

  // Deletion: locked items are reported, hidden unlocked ones stay skipped.
  const state = { activeLayer: 'F.Cu', visible: { 'F.Cu': true, 'B.Cu': false }, selected: {} };
  const del = filterDeletableItems(
    [
      { id: 'a', layer: 'F.Cu' },
      { id: 'b', layer: 'B.Cu' },
      { id: 'c', layer: 'F.Cu', locked: true }
    ],
    new Set(['a', 'b', 'c']),
    state
  );
  assert.deepEqual(del.deletable.map((i) => i.id), ['a']);
  assert.deepEqual(del.skipped.map((i) => i.id), ['b']);
  assert.deepEqual(del.locked.map((i) => i.id), ['c']);

  // Footprint transforms leave locked components untouched.
  const comps = [
    { id: 'R1', xMm: 1, yMm: 2, rotationDeg: 0, layer: 'TopLayer', locked: false },
    { id: 'R2', xMm: 5, yMm: 6, rotationDeg: 45, layer: 'TopLayer', locked: true }
  ];
  const sel = new Set(['R1', 'R2']);
  assert.deepEqual(nudgeComponents(comps, sel, 1, 1).map((c) => [c.xMm, c.yMm]), [[2, 3], [5, 6]]);
  assert.deepEqual(rotateComponents(comps, sel, 90).map((c) => c.rotationDeg), [90, 45]);
  assert.deepEqual(flipComponents(comps, sel).map((c) => c.layer), ['BottomLayer', 'TopLayer']);

  // Shove: a locked neighbour blocks the push instead of being displaced.
  const shoved = pushAndShoveSegments(
    { id: 'active', net: 'N1', x1: 0, y1: 0, x2: 10, y2: 0, widthMm: 0.25 },
    [
      { id: 'locked', net: 'N2', x1: 0, y1: 0.1, x2: 10, y2: 0.1, widthMm: 0.25, locked: true },
      { id: 'free', net: 'N2', x1: 0, y1: 0.1, x2: 10, y2: 0.1, widthMm: 0.25 }
    ],
    0.25
  );
  assert.deepEqual(shoved.blockedBy, ['locked']);
  assert.equal(shoved.shovedCount, 1);
  assert.equal(shoved.updated.find((s) => s.id === 'locked')?.y1, 0.1);

  // Autoroute rip-up never touches a locked net.
  const retry = ripUpAndRetryOrder([
    { net: 'CLK', priority: 1, routed: false, lengthMm: 10, conflicts: 2, locked: true },
    { net: 'SIG', priority: 3, routed: false, lengthMm: 4, conflicts: 1 }
  ]);
  assert.deepEqual(retry.order, ['SIG']);
  assert.deepEqual(retry.blockedLocked, ['CLK']);
  assert.equal(retry.remainingConflicts, 2);
});

test('0275: ratsnest uses an exact Euclidean MST', () => {
  const pins = [
    { id: 'A', net: 'N', x: 0, y: 0 },
    { id: 'B', net: 'N', x: 1, y: 0 },
    { id: 'C', net: 'N', x: 2, y: 0 },
    { id: 'D', net: 'N', x: 0, y: 1 },
    { id: 'E', net: 'M', x: 10, y: 10 }
  ];
  const mst = computeRatsnestMst(pins);
  assert.equal(mst.airwires.length, 3);
  assert.ok(Math.abs(mst.totalLengthMm - 3) < 1e-9);
  assert.equal(mst.perNetLengthMm.M, 0);
  const ids = new Set(mst.airwires.map((w) => `${w.a}-${w.b}`));
  assert.equal(ids.size, 3);
  const squarePins = [{ id: '1', net: 'S', x: 0, y: 0 }, { id: '2', net: 'S', x: 1, y: 0 }, { id: '3', net: 'S', x: 1, y: 1 }, { id: '4', net: 'S', x: 0, y: 1 }];
  assert.ok(Math.abs(computeRatsnestMst(squarePins).totalLengthMm - 3) < 1e-9);
  assert.equal(computeRatsnestMst([{ id: 'X', net: 'N', x: Number.NaN, y: 0 }]).airwires.length, 0);
});

test('0276: split nets are detected after a trace is deleted', () => {
  const pads = [
    { id: 'P1', net: 'N', center: { x: 0, y: 0 }, radiusMm: 0.2 },
    { id: 'P2', net: 'N', center: { x: 4, y: 0 }, radiusMm: 0.2 }
  ];
  const connected = detectSplitNets([{ id: 'S1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, net: 'N' }], pads);
  assert.equal(connected.find((r) => r.net === 'N')?.split, false);
  assert.deepEqual(connected.find((r) => r.net === 'N')?.padGroups, [['P1', 'P2']]);
  const split = detectSplitNets([], pads);
  assert.equal(split.find((r) => r.net === 'N')?.split, true);
  assert.deepEqual(split.find((r) => r.net === 'N')?.padGroups, [['P1'], ['P2']]);
});

test('0277: net ties and star grounds do not raise false short-circuit errors', () => {
  assert.equal(classifyNetConnection('GND', 'GND', []).kind, 'same-net');
  assert.equal(classifyNetConnection('GND', 'AGND', []).kind, 'short');
  const ties = [{ id: 'NT1', netA: 'GND', netB: 'AGND' }];
  assert.equal(classifyNetConnection('GND', 'AGND', ties).kind, 'intentional-tie');
  assert.equal(classifyNetConnection('AGND', 'GND', ties).tieId, 'NT1');
  const star = auditStarGround('GND', ['AGND', 'PGND'], [
    { id: 't1', netA: 'GND', netB: 'AGND' },
    { id: 't2', netA: 'PGND', netB: 'GND' }
  ]);
  assert.equal(star.valid, true);
  assert.deepEqual(star.tieIds, ['t1', 't2']);
  assert.equal(auditStarGround('GND', ['AGND', 'DGND'], [{ id: 't1', netA: 'GND', netB: 'AGND' }]).valid, false);
});

test('0286: zero-width, zero-length and duplicate tracks are cleaned up', () => {
  const tracks = [
    { id: 'ok', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, widthMm: 0.2, layer: 'F.Cu' },
    { id: 'zero', a: { x: 1, y: 1 }, b: { x: 1, y: 1 }, widthMm: 0.2, layer: 'F.Cu' },
    { id: 'neg', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, widthMm: -0.1, layer: 'F.Cu' },
    { id: 'dup', a: { x: 10, y: 0 }, b: { x: 0, y: 0 }, widthMm: 0.2, layer: 'F.Cu' },
    { id: 'nan', a: { x: Number.NaN, y: 0 }, b: { x: 1, y: 0 }, widthMm: 0.2, layer: 'F.Cu' }
  ];
  const cleaned = cleanupTracks(tracks);
  assert.deepEqual(cleaned.tracks.map((t) => t.id), ['ok']);
  assert.deepEqual(cleaned.removed.map((r) => [r.id, r.reason]), [
    ['zero', 'zero-length'],
    ['neg', 'invalid-width'],
    ['dup', 'duplicate'],
    ['nan', 'invalid-coordinate']
  ]);
  const keepDup = cleanupTracks(tracks, { mergeDuplicates: false });
  assert.equal(keepDup.tracks.some((t) => t.id === 'dup'), true);
});

/* ------------------------------------------------------------------ */
/* 0285                                                              */
/* ------------------------------------------------------------------ */

const dxfDoc = (pairs: Array<[number | string, string | number]>): string => pairs.map(([c, v]) => `${c}\n${v}`).join('\n') + '\n';

test('0285: DXF import handles bulges, splines, layers and unit scaling', () => {
  const bulgeDoc = dxfDoc([
    [0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 1], [0, 'ENDSEC'],
    [0, 'SECTION'], [2, 'ENTITIES'],
    [0, 'LWPOLYLINE'], [8, 'OUTLINE'], [90, 2], [70, 1],
    [10, 0], [20, 0], [42, 1],
    [10, 2], [20, 0],
    [0, 'ENDSEC'], [0, 'EOF']
  ]);
  const res = importDxfOutline(bulgeDoc);
  assert.equal(res.ok, true);
  assert.equal(res.unitScaleMm, 25.4);
  assert.equal(res.unitName, 'inch');
  assert.deepEqual(res.layers, ['OUTLINE']);
  assert.equal(res.paths.length, 1);
  const path = res.paths[0];
  assert.ok(path);
  assert.equal(path.closed, true);
  assert.equal(path.kind, 'polyline');
  const firstPoint = path.points[0];
  assert.ok(firstPoint);
  assert.ok(Math.abs(firstPoint.x) < 1e-9 && Math.abs(firstPoint.y) < 1e-9);
  assert.ok(path.points.some((p) => Math.abs(p.x - 25.4) < 0.2 && Math.abs(p.y + 25.4) < 0.2));
  const ys = path.points.map((p) => p.y);
  assert.ok(Math.min(...ys) >= -25.4 - 1e-6);
  assert.ok(Math.max(...path.points.map((p) => p.x)) <= 50.8 + 1e-9);

  const layerDoc = dxfDoc([
    [0, 'SECTION'], [2, 'ENTITIES'],
    [0, 'LINE'], [8, 'A'], [10, 0], [20, 0], [11, 10], [21, 0],
    [0, 'LINE'], [8, 'B'], [10, 0], [20, 0], [11, 0], [21, 10],
    [0, 'ENDSEC'], [0, 'EOF']
  ]);
  const all = importDxfOutline(layerDoc);
  assert.deepEqual(all.layers, ['A', 'B']);
  assert.equal(all.paths.length, 2);
  const onlyA = importDxfOutline(layerDoc, { layers: ['A'] });
  assert.deepEqual(onlyA.layers, ['A']);
  assert.equal(onlyA.paths.length, 1);

  const splineDoc = dxfDoc([
    [0, 'SECTION'], [2, 'ENTITIES'],
    [0, 'SPLINE'], [8, 'CURVE'], [70, 0], [71, 2], [72, 3], [73, 3], [74, 0],
    [40, 0], [40, 0], [40, 0], [40, 1], [40, 1], [40, 1],
    [10, 0], [20, 0],
    [10, 1], [20, 2],
    [10, 2], [20, 0],
    [0, 'ENDSEC'], [0, 'EOF']
  ]);
  const sp = importDxfOutline(splineDoc);
  assert.equal(sp.paths.length, 1);
  const spPath = sp.paths[0];
  assert.ok(spPath);
  assert.ok(spPath.points.length > 8);
  assert.ok(spPath.points.some((p) => Math.abs(p.x - 1) < 1e-6 && Math.abs(p.y - 1) < 1e-6));

  const arcDoc = dxfDoc([
    [0, 'SECTION'], [2, 'ENTITIES'],
    [0, 'ARC'], [8, 'EDGE'], [10, 0], [20, 0], [40, 5], [50, 0], [51, 90],
    [0, 'CIRCLE'], [8, 'EDGE'], [10, 10], [20, 10], [40, 2],
    [0, 'ENDSEC'], [0, 'EOF']
  ]);
  const arcs = importDxfOutline(arcDoc);
  assert.equal(arcs.paths.length, 2);
  const arc0 = arcs.paths[0];
  const arc1 = arcs.paths[1];
  assert.ok(arc0 && arc1);
  assert.equal(arc0.kind, 'arc');
  const arcStart = arc0.points[0];
  const arcEnd = arc0.points[arc0.points.length - 1];
  assert.ok(arcStart && arcEnd);
  assert.ok(Math.abs(arcStart.x - 5) < 1e-6);
  assert.ok(Math.abs(arcEnd.y - 5) < 1e-6);
  assert.equal(arc1.closed, true);
  assert.ok(arc1.points.length > 8);

  assert.equal(importDxfOutline('').ok, false);
  assert.equal(importDxfOutline(dxfDoc([[0, 'SECTION'], [2, 'HEADER'], [0, 'ENDSEC'], [0, 'EOF']])).ok, false);
});

/* ------------------------------------------------------------------ */
/* 0288, 0289, 0295                                                  */
/* ------------------------------------------------------------------ */

test('0288: large thermal pads get windowed paste apertures at target coverage', () => {
  const seg = computeSegmentedPasteAperture({ x: 0, y: 0, w: 5, h: 5 }, { webWidthMm: 0.2, maxApertureMm: 2, targetCoverage: 0.6 });
  assert.equal(seg.ok, true);
  assert.equal(seg.cols, 3);
  assert.equal(seg.rows, 3);
  assert.equal(seg.apertures.length, 9);
  assert.ok(Math.abs(seg.coverage - 0.6) < 0.001);
  for (const ap of seg.apertures) assert.ok(ap.w <= 2 + 1e-9 && ap.h <= 2 + 1e-9);
  const small = computeSegmentedPasteAperture({ x: 0, y: 0, w: 1, h: 1 });
  assert.equal(small.ok, true);
  assert.equal(small.apertures.length, 1);
  assert.equal(computeSegmentedPasteAperture({ x: 0, y: 0, w: 0, h: 1 }).ok, false);
});

test('0289: solder-mask bridge check catches fine-pitch webs', () => {
  const qfn = Array.from({ length: 4 }, (_, i) => ({ id: `Q${i}`, x: i * 0.5, y: 0, w: 0.3, h: 0.9 }));
  const loose = checkSolderMaskBridge(qfn, { maskExpansionMm: 0.05, minBridgeMm: 0.075 });
  assert.equal(loose.ok, true);
  const tight = checkSolderMaskBridge(qfn, { maskExpansionMm: 0.1, minBridgeMm: 0.075 });
  assert.equal(tight.ok, false);
  assert.equal(tight.bridges.length, 3);
  assert.ok(Math.abs(tight.minGapMm) < 1e-9);
  const tssop = Array.from({ length: 20 }, (_, i) => ({ id: `T${i}`, x: 0, y: i * 0.65, w: 1.4, h: 0.4 }));
  assert.equal(checkSolderMaskBridge(tssop, { maskExpansionMm: 0.075, minBridgeMm: 0.1 }).bridges.length, 0);
  assert.equal(checkSolderMaskBridge(tssop, { maskExpansionMm: 0.1, minBridgeMm: 0.075 }).bridges.length, 19);
});

test('0295: thermal via arrays keep mask and paste tenting consistent', () => {
  const pad = { x: 0, y: 0, w: 5, h: 5 };
  const tented = generateThermalViaArray(pad, { rows: 3, cols: 3, tented: true });
  assert.equal(tented.ok, true);
  assert.equal(tented.vias.length, 9);
  assert.equal(tented.maskApertures.length, 0);
  assert.equal(validateThermalViaTenting(tented.vias, tented.maskApertures, tented.pasteApertures).ok, true);
  const untented = generateThermalViaArray(pad, { rows: 3, cols: 3, tented: false });
  assert.equal(untented.maskApertures.length, 9);
  assert.equal(validateThermalViaTenting(untented.vias, untented.maskApertures, untented.pasteApertures).ok, true);
  assert.equal(validateThermalViaTenting(untented.vias, [], untented.pasteApertures).ok, false);
  assert.equal(validateThermalViaTenting(tented.vias, untented.maskApertures, tented.pasteApertures).ok, false);
  assert.equal(validateThermalViaTenting(untented.vias, untented.maskApertures, [{ kind: 'rect', x: 0, y: 0, w: 5, h: 5 }]).ok, false);
});

/* ------------------------------------------------------------------ */
/* 0290, 0291, 0292, 0293, 0294                                      */
/* ------------------------------------------------------------------ */

test('0290: ruler reports exact center-to-center and edge-to-edge in mm/mil', () => {
  const m = measureDistance({ x: 0, y: 0, radiusMm: 0.5 }, { x: 3, y: 4, radiusMm: 0.5 });
  assert.equal(m.centerToCenterMm, 5);
  assert.equal(m.edgeToEdgeMm, 4);
  assert.equal(m.unit, 'mm');
  const mil = measureDistance({ x: 0, y: 0 }, { x: 25.4, y: 0 }, 'mil');
  assert.ok(Math.abs(mil.centerToCenter - 1000) < 1e-9);
  assert.equal(convertMm(25.4, 'mil'), 1000);
  assert.equal(formatMeasurement(1.27, 'mm'), '1.27 mm');
  assert.equal(formatMeasurement(1.27, 'mil'), '50 mil');
  const nan = measureDistance({ x: Number.NaN, y: 0 }, { x: 1, y: 1 });
  assert.equal(Number.isNaN(nan.centerToCenterMm), true);
});

test('0291: snap priorities prefer intersection > pad > endpoint > midpoint > grid', () => {
  assert.deepEqual(SNAP_PRIORITY, ['intersection', 'pad-center', 'track-endpoint', 'midpoint', 'grid']);
  const candidates = buildSnapCandidates({
    pads: [{ id: 'P1', center: { x: 0.1, y: 0.1 } }],
    tracks: [
      { id: 'T1', a: { x: -1, y: 0 }, b: { x: 1, y: 0 } },
      { id: 'T2', a: { x: 0, y: -1 }, b: { x: 0, y: 1 } }
    ]
  });
  assert.ok(candidates.some((c) => c.kind === 'intersection'));
  const snap = resolveSnap({ x: 0.06, y: 0.04 }, candidates, { radiusMm: 0.5 });
  assert.equal(snap?.kind, 'intersection');
  assert.deepEqual(snap?.point, { x: 0, y: 0 });
  assert.equal(snapIndicator(snap)?.color, '#f59e0b');
  const padSnap = resolveSnap({ x: 0.05, y: 0.05 }, [{ kind: 'pad-center', point: { x: 0.1, y: 0.1 } }, { kind: 'midpoint', point: { x: 0, y: 0 } }], { radiusMm: 0.5 });
  assert.equal(padSnap?.kind, 'pad-center');
  const gridSnap = resolveSnap({ x: 1.24, y: -0.76 }, [], { gridMm: 0.5 });
  assert.deepEqual(gridSnap?.point, { x: 1, y: -1 });
  const disabled = resolveSnap({ x: 0.06, y: 0.04 }, candidates, { radiusMm: 0.5, enabled: ['grid'], gridMm: 1 });
  assert.equal(disabled?.kind, 'grid');
  assert.equal(resolveSnap({ x: 5, y: 5 }, [], {}), null);
  assert.equal(snapIndicator(null), null);
});

test('0292: multi-layer selection dims inactive layers and never deletes hidden ones', () => {
  const state = {
    activeLayer: 'F.Cu',
    visible: { 'F.Cu': true, 'B.Cu': true, 'In1.Cu': false },
    selected: { 'F.Cu': true, 'B.Cu': true, 'In1.Cu': true }
  };
  assert.equal(layerOpacity('F.Cu', state), 1);
  assert.equal(layerOpacity('B.Cu', state), 0.25);
  assert.equal(layerOpacity('In1.Cu', state), 0);
  assert.deepEqual(visibleSelectedLayers(state), ['B.Cu', 'F.Cu']);
  const items = [{ id: 'a', layer: 'F.Cu' }, { id: 'b', layer: 'B.Cu' }, { id: 'c', layer: 'In1.Cu' }];
  const del = filterDeletableItems(items, new Set(['a', 'b', 'c']), state);
  assert.deepEqual(del.deletable.map((i) => i.id), ['a', 'b']);
  assert.deepEqual(del.skipped.map((i) => i.id), ['c']);
});

test('0293: hit testing uses zoom-aware screen tolerance for fine-pitch pads', () => {
  const pads = [
    { id: 'P1', center: { x: 1, y: 0 }, radiusMm: 0.1 },
    { id: 'P2', center: { x: 1.2, y: 0 }, radiusMm: 0.1 }
  ];
  assert.equal(hitTestPads({ x: 1.19, y: 0 }, pads, { screenTolerancePx: 8, zoomPxPerMm: 40 })?.id, 'P2');
  assert.equal(hitTestPads({ x: 1.1, y: 0 }, pads, { screenTolerancePx: 8, zoomPxPerMm: 40 })?.id, 'P1');
  assert.equal(hitTestPads({ x: 1.35, y: 0 }, pads, { screenTolerancePx: 1, zoomPxPerMm: 40 }), null);
  assert.equal(hitTestPads({ x: 3, y: 0 }, pads, { screenTolerancePx: 8, zoomPxPerMm: 2 })?.id, 'P2');
  assert.equal(hitTestPads({ x: 1.19, y: 0 }, pads, { screenTolerancePx: 1, zoomPxPerMm: 40, minWorldToleranceMm: 0.5 })?.id, 'P2');
});

test('0294: board origin configuration is reflected in every export coordinate', () => {
  const origin = { mode: 'drill' as const, xMm: 10, yMm: 5 };
  assert.deepEqual(toExportPoint({ x: 12, y: 8 }, origin), { x: 2, y: 3 });
  assert.deepEqual(fromExportPoint({ x: 2, y: 3 }, origin), { x: 12, y: 8 });
  assert.equal(formatGerberCoord(2.5), '2500000');
  assert.equal(formatExcellonCoord(2.5), '2.500');
  const summary = exportOriginSummary(origin);
  assert.deepEqual(summary.gerber, { x: '10000000', y: '5000000' });
  assert.deepEqual(summary.excellon, { x: '10.000', y: '5.000' });
  assert.equal(summary.mode, 'drill');
});

/* ------------------------------------------------------------------ */
/* 0284                                                              */
/* ------------------------------------------------------------------ */

test('0284: 2D canvas, Gerber output and 3D model agree on the same PCB scene', () => {
  const scene = gamepadVisualScene();
  assert.equal(scene.widthMm, 150);
  assert.equal(scene.heightMm, 85);
  assert.ok(scene.traces.length > 20 && scene.vias.length > 0 && scene.components.length > 0);

  const reps = buildSceneRepresentations(scene);
  const report = verifySceneParity(scene, reps);
  assert.equal(report.ok, true, report.mismatches.join('\n'));
  assert.ok(report.checks.length >= 8);
  assert.ok(report.checks.every((c) => c.ok));
  assert.deepEqual(report.mismatches, []);

  const parsed = parseSceneGerber(reps.gerber);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.segments.length, sceneSegments(scene).length);
  assert.equal(parsed.vias.length, scene.vias.length);
  assert.equal(parsed.drills.length, scene.vias.length);
  assert.deepEqual(parsed.outlineBBox, { minX: 0, minY: 0, maxX: 150, maxY: 85 });

  // Every component's 2D rotated footprint is finite and ordered.
  for (const c of scene.components) {
    const box = componentFootprint2d(c);
    assert.ok(box.maxX >= box.minX && box.maxY >= box.minY);
    assert.ok([box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite));
  }

  // A representation that dropped a via is caught by the parity check.
  const tampered = { ...reps, gerber: buildSceneGerber({ ...scene, vias: scene.vias.slice(1) }) };
  const bad = verifySceneParity(scene, tampered);
  assert.equal(bad.ok, false);
  assert.ok(bad.mismatches.some((m) => m.startsWith('gerber-via-flashes')));
  assert.ok(bad.mismatches.some((m) => m.startsWith('excellon-via-drills')));

  assert.ok(renderScene2dSvg(scene).startsWith('<svg'));
});

/* ------------------------------------------------------------------ */
/* 0287                                                              */
/* ------------------------------------------------------------------ */

test('0287: inspectors reject negative/zero widths, drills and mask expansions', () => {
  assert.equal(validatePcbDimension(0.2, PCB_DIMENSION_RULES.traceWidth).ok, true);
  assert.equal(validatePcbDimension(0, PCB_DIMENSION_RULES.traceWidth).ok, false);
  assert.match(validatePcbDimension(-1, PCB_DIMENSION_RULES.traceWidth).error ?? '', /negative/);
  assert.match(validatePcbDimension(Number.NaN, PCB_DIMENSION_RULES.traceWidth).error ?? '', /finite/);
  assert.equal(validatePcbDimension(0, PCB_DIMENSION_RULES.maskExpansion).ok, true);
  assert.equal(validatePcbDimension(-0.01, PCB_DIMENSION_RULES.maskExpansion).ok, false);
  assert.equal(validatePcbDimension(11, PCB_DIMENSION_RULES.traceWidth).ok, false);
  assert.equal(validatePcbDimension(0.05, PCB_DIMENSION_RULES.drill).ok, false);
  const batch = validateInspectorDimensions({ traceWidthMm: 0.2, drillMm: -0.1, maskExpansionMm: 0.05, pasteReductionMm: 0 });
  assert.equal(batch.ok, false);
  assert.deepEqual(Object.keys(batch.values).sort(), ['maskExpansionMm', 'pasteReductionMm', 'traceWidthMm']);
  assert.equal(batch.errors.length, 1);
});

/* ------------------------------------------------------------------ */
/* 0299                                                              */
/* ------------------------------------------------------------------ */

test('0299: layer-diff tool highlights copper/drill/silk changes visually', () => {
  const line = (id: string, layer: 'copper', a: { x: number; y: number }, b: { x: number; y: number }): PcbDiffPrimitive =>
    ({ id, layer, shape: { kind: 'line', a, b, widthMm: 0.2 } });
  const before: PcbDiffPrimitive[] = [
    line('C1', 'copper', { x: 0, y: 0 }, { x: 10, y: 0 }),
    { id: 'D1', layer: 'drill', shape: { kind: 'circle', center: { x: 5, y: 5 }, radiusMm: 0.3 } },
    { id: 'S1', layer: 'silk', shape: { kind: 'rect', x: 1, y: 1, wMm: 2, hMm: 1 } }
  ];
  const secondBefore = before[1];
  assert.ok(secondBefore);
  const after: PcbDiffPrimitive[] = [
    line('C1', 'copper', { x: 0, y: 0 }, { x: 12, y: 0 }),
    secondBefore,
    line('C2', 'copper', { x: 0, y: 2 }, { x: 4, y: 2 })
  ];
  const diff = diffPcbLayers(before, after);
  assert.equal(diff.identical, false);
  assert.deepEqual(diff.counts.copper, { added: 1, removed: 0, changed: 1 });
  assert.deepEqual(diff.counts.drill, { added: 0, removed: 0, changed: 0 });
  assert.deepEqual(diff.counts.silk, { added: 0, removed: 1, changed: 0 });
  assert.deepEqual(diff.entries.map((e) => `${e.layer}:${e.id}:${e.status}`), ['copper:C1:changed', 'copper:C2:added', 'silk:S1:removed']);
  const svg = renderLayerDiffSvg(diff, { title: 'Rev A vs B' });
  assert.ok(svg.includes('#f59e0b'));
  assert.ok(svg.includes('#22c55e'));
  assert.ok(svg.includes('#ef4444'));
  assert.ok(svg.includes('Rev A vs B'));
  assert.ok(svg.includes('copper: +1 ~1 -0'));
  assert.ok(svg.includes('silk: +0 ~0 -1'));
  assert.equal(svg.includes('<script'), false);
  const malicious = diffPcbLayers([], [{ id: '<script>alert(1)</script>', layer: 'copper', shape: { kind: 'circle', center: { x: 0, y: 0 }, radiusMm: 1 } }]);
  const safeSvg = renderLayerDiffSvg(malicious);
  assert.equal(safeSvg.includes('<script>'), false);
  assert.equal(safeSvg.includes('&lt;script&gt;'), true);
  assert.equal(diffPcbLayers(before, before).identical, true);
});

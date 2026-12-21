import test from 'node:test';
import assert from 'node:assert/strict';
import {
  routeBoard,
  runPostRouteDrc,
  computeNetCompletion,
  computeCompletionPct,
  beautifyRoute,
  miterPolyline,
  validateMiteredPath,
  shoveRoute,
  insertMeanderInCorridor,
  AutorouteSession,
  ParallelRouteModel,
  orderNetsDeterministically,
  createSeededRng,
  cloneBoard,
  type RouteBoard,
  type RouteNet,
  type RoutePad
} from '../src/studio/pcb-route-engine.ts';

const pad = (x: number, y: number): RoutePad => ({ x, y });
const net = (id: string, pads: RoutePad[], classId = 'default'): RouteNet => ({ id, name: id, classId, pads });
const mkBoard = (partial: Partial<RouteBoard> = {}): RouteBoard => ({
  width: 12,
  height: 8,
  layers: ['F.Cu', 'B.Cu'],
  nets: [],
  tracks: [],
  vias: [],
  ...partial
});
const routeSummary = (board: RouteBoard) => JSON.stringify({ tracks: board.tracks, vias: board.vias });

/* 0303: deterministic routing order and seed. */
test('0303 identical boards and seeds produce identical routed output', () => {
  const board = mkBoard({
    nets: [
      net('N1', [pad(1, 1), pad(10, 6)]),
      net('N2', [pad(2, 6), pad(9, 1)], 'high-speed'),
      net('N3', [pad(1, 4), pad(10, 4)], 'power'),
      net('N4', [pad(4, 1), pad(4, 6)], 'diff-pair')
    ]
  });
  const a = routeBoard(board, { seed: 42, maxIterations: 20000, now: () => 0 });
  const b = routeBoard(board, { seed: 42, maxIterations: 20000, now: () => 0 });
  assert.equal(routeSummary(a.board), routeSummary(b.board));
  assert.deepEqual(a.progress, b.progress);
  // Input net order must not matter.
  const reordered = [2, 0, 3, 1].map((i) => board.nets[i]);
  assert.ok(reordered.every((n) => n !== undefined));
  const shuffled = { ...board, nets: reordered.filter((n) => n !== undefined) };
  const c = routeBoard(shuffled, { seed: 42, maxIterations: 20000, now: () => 0 });
  assert.equal(routeSummary(c.board), routeSummary(a.board));
  // Deterministic priority ordering: high-speed → diff-pair → power → default.
  const ordered = orderNetsDeterministically(board.nets).map((n) => n.id);
  assert.deepEqual(ordered, ['N2', 'N4', 'N3', 'N1']);
  // Seeded PRNG is reproducible.
  const r1 = createSeededRng(7);
  const r2 = createSeededRng(7);
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
});

/* 0304: hard iteration/time budgets with partial result and progress reporting. */
test('0304 iteration and time budgets return partial results with progress', () => {
  const board = mkBoard({
    nets: [net('A', [pad(1, 1), pad(10, 6)]), net('B', [pad(1, 6), pad(10, 1)]), net('C', [pad(2, 3), pad(9, 4)]), net('D', [pad(3, 1), pad(3, 6)])]
  });
  const iter = routeBoard(board, { maxIterations: 3, seed: 1 });
  assert.equal(iter.budgetExhausted, true);
  assert.ok(iter.progress.length >= 0);
  assert.ok(iter.completionPct <= 100);
  assert.ok(iter.unroutedNetIds.length > 0);

  let t = 0;
  const timed = routeBoard(board, {
    seed: 1,
    maxMs: 250,
    now: () => t,
    onProgress: () => {
      t += 100;
    }
  });
  assert.equal(timed.budgetExhausted, true);
  assert.ok(timed.progress.length > 0);
  assert.ok((timed.progress[timed.progress.length - 1]?.elapsedMs ?? NaN) >= 0);
  assert.equal(typeof timed.progress[0]?.completionPct, 'number');
  assert.ok(timed.board.tracks.length >= 0);
});

/* 0305: user-routed tracks preserved during rip-up-and-retry. */
test('0305 user-routed tracks are preserved identically during autorouting', () => {
  const userTrack = { id: 'USER1', netId: 'U', layer: 'F.Cu' as const, x1: 5, y1: 0, x2: 5, y2: 8, widthMm: 0.3, owner: 'user' as const, locked: true };
  const board = mkBoard({
    nets: [net('A', [pad(1, 4), pad(10, 4)]), net('B', [pad(5, 2), pad(5, 6)]), net('U', [pad(5, 0), pad(5, 8)])],
    tracks: [userTrack]
  });
  const result = routeBoard(board, { maxIterations: 20000, maxRipUps: 8, seed: 3 });
  const kept = result.board.tracks.find((t) => t.id === 'USER1');
  assert.deepEqual(kept, userTrack);
  assert.equal(result.board.tracks.filter((t) => t.owner === 'user').length, 1);
});

/* 0306: post-route DRC after every pass + exact completion percentage. */
test('0306 post-route DRC reports violations and exact completion percentage', () => {
  const board = mkBoard({
    nets: [net('A', [pad(0, 0), pad(4, 0)]), net('B', [pad(0, 2), pad(4, 2)]), net('C', [pad(2, 6)])],
    tracks: [{ id: 'T1', netId: 'A', layer: 'F.Cu', x1: 0, y1: 0, x2: 4, y2: 0, widthMm: 0.25, owner: 'user' }]
  });
  const completion = computeNetCompletion(board);
  assert.equal(completion.connected, 2, 'A is routed, C has one pad; B is not');
  assert.equal(completion.completionPct, 66.7);
  assert.equal(computeCompletionPct(board), 66.7);

  const drc = runPostRouteDrc(board, { edgeClearanceMm: 0 });
  assert.equal(drc.checkedTracks, 1);
  assert.equal(drc.checkedVias, 0);
  assert.equal(drc.completionPct, 66.7);
  assert.equal(drc.ok, true);

  const shorted = mkBoard({
    nets: [net('A', [pad(0, 0), pad(4, 0)]), net('B', [pad(0, 2), pad(4, 2)])],
    tracks: [
      { id: 'T1', netId: 'A', layer: 'F.Cu', x1: 0, y1: 0, x2: 4, y2: 0, widthMm: 0.25, owner: 'user' },
      { id: 'T2', netId: 'B', layer: 'F.Cu', x1: 2, y1: -1, x2: 2, y2: 1, widthMm: 0.25, owner: 'user' }
    ]
  });
  const badDrc = runPostRouteDrc(shorted);
  assert.equal(badDrc.ok, false);
  assert.ok(badDrc.violations.some((v) => v.kind === 'clearance' && v.a && v.b));

  const routed = routeBoard(mkBoard({ nets: [net('A', [pad(1, 1), pad(8, 5)])] }), { maxIterations: 5000 });
  assert.equal(routed.drc.checkedTracks, routed.board.tracks.length);
  assert.equal(routed.drc.completionPct, routed.completionPct);
  assert.ok(routed.drcReports.length >= 1, 'DRC runs automatically after the routing pass');
  assert.deepEqual(routed.drcReports[routed.drcReports.length - 1], routed.drc);
});

/* 0307: rip-up-and-retry with congestion cost maps. */
test('0307 congestion rip-up-and-retry completes nets that greedy routing leaves unrouted', () => {
  const board = mkBoard({
    width: 12,
    height: 12,
    layers: ['F.Cu'],
    nets: [net('A', [pad(0, 5), pad(11, 5)]), net('B', [pad(5, 2), pad(5, 9)])]
  });
  const greedy = routeBoard(board, { maxIterations: 20000, maxRipUps: 0, edgeClearanceMm: 0, seed: 5 });
  assert.equal(greedy.completionPct, 50, 'greedy routing blocks B behind the full-width A trace');
  const retried = routeBoard(board, { maxIterations: 20000, maxRipUps: 6, edgeClearanceMm: 0, seed: 5 });
  assert.ok(retried.rippedUp > 0, 'rip-up must have occurred');
  assert.ok(retried.completionPct > greedy.completionPct, `retry ${retried.completionPct}% vs greedy ${greedy.completionPct}%`);
});

/* 0308: via-count minimisation with configurable via-cost penalties. */
test('0308 via-cost penalty minimises vias and layer transitions', () => {
  const board = mkBoard({
    nets: [net('SIG', [pad(1, 4), pad(11, 4)])],
    keepouts: [{ id: 'WALL', x: 6, y: 1, w: 1, h: 6, layers: ['F.Cu'], kind: 'keepout' }]
  });
  const cheap = routeBoard(board, { viaCost: 2, maxIterations: 20000, edgeClearanceMm: 0, seed: 2 });
  const expensive = routeBoard(board, { viaCost: 1000, maxIterations: 20000, edgeClearanceMm: 0, seed: 2 });
  assert.equal(cheap.completionPct, 100);
  assert.equal(expensive.completionPct, 100);
  assert.ok(cheap.board.vias.length > 0, 'low via cost should cross the wall through a via');
  assert.equal(expensive.board.vias.length, 0, 'high via cost should detour around the wall');
  const cheapLen = cheap.board.tracks.reduce((n, t) => n + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0);
  const expLen = expensive.board.tracks.reduce((n, t) => n + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0);
  assert.ok(expLen > cheapLen, `detour ${expLen} mm should exceed via route ${cheapLen} mm`);
});

/* 0309: post-route beautification. */
test('0309 beautification merges staircases, miter acute angles and drops redundant vias', () => {
  const board = mkBoard({
    nets: [net('N', [pad(0, 0), pad(2, 4)]), net('M', [pad(0, 0), pad(4.5, 2)])],
    tracks: [
      { id: 't1', netId: 'N', layer: 'F.Cu', x1: 0, y1: 0, x2: 2, y2: 0, widthMm: 0.25, owner: 'autorouter' },
      { id: 't2', netId: 'N', layer: 'F.Cu', x1: 2, y1: 0, x2: 2, y2: 2, widthMm: 0.25, owner: 'autorouter' },
      { id: 't3', netId: 'N', layer: 'F.Cu', x1: 2, y1: 2, x2: 2, y2: 4, widthMm: 0.25, owner: 'autorouter' },
      { id: 'a1', netId: 'M', layer: 'F.Cu', x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 0.25, owner: 'autorouter' },
      { id: 'a2', netId: 'M', layer: 'F.Cu', x1: 5, y1: 0, x2: 4.5, y2: 2, widthMm: 0.25, owner: 'autorouter' },
      { id: 'u1', netId: 'N', layer: 'B.Cu', x1: 8, y1: 0, x2: 8, y2: 3, widthMm: 0.25, owner: 'user' }
    ],
    vias: [{ id: 'v1', netId: 'N', x: 2, y: 0, fromLayer: 'F.Cu', toLayer: 'B.Cu', drillMm: 0.3, padMm: 0.6, owner: 'autorouter' }]
  });
  const { board: out, changes } = beautifyRoute(board, { chamferMm: 0.3 });
  assert.ok(changes.merged >= 1, `merged=${changes.merged}`);
  assert.ok(changes.staircases >= 1, `staircases=${changes.staircases}`);
  assert.ok(changes.acuteAngles >= 1, `acute=${changes.acuteAngles}`);
  assert.equal(changes.redundantVias, 1);
  assert.equal(out.vias.length, 0);
  assert.deepEqual(out.tracks.find((t) => t.id === 'u1'), board.tracks.find((t) => t.id === 'u1'), 'user track untouched');
  const nTracks = out.tracks.filter((t) => t.netId === 'N' && t.layer === 'F.Cu');
  const has45 = nTracks.some((t) => Math.abs(Math.abs(t.x2 - t.x1) - Math.abs(t.y2 - t.y1)) < 1e-6 && Math.abs(t.x2 - t.x1) > 1e-6);
  assert.ok(has45, 'staircase corner should be chamfered to 45°');
});

/* 0311: push-and-shove with interactive rollback on deadlock. */
test('0311 push-and-shove displaces tracks and rolls back atomically on deadlock', () => {
  const base = mkBoard({
    nets: [net('A', [pad(0, 5), pad(10, 5)]), net('B', [pad(3, 4.8), pad(8, 4.8)])],
    tracks: [{ id: 'tB', netId: 'B', layer: 'F.Cu', x1: 3, y1: 4.8, x2: 8, y2: 4.8, widthMm: 0.25, owner: 'autorouter' }]
  });
  const ok = shoveRoute(base, { netId: 'A', layer: 'F.Cu', points: [{ x: 1, y: 5 }, { x: 9, y: 5 }] });
  assert.equal(ok.ok, true, ok.reason);
  assert.equal(ok.rolledBack, false);
  assert.deepEqual(ok.shoved, ['tB']);
  assert.equal(ok.violationCount, 0);
  const moved = ok.board.tracks.find((t) => t.id === 'tB');
  assert.ok(moved && Math.abs(moved.y1 - 4.8) > 0.1);

  const firstTrack = base.tracks[0];
  assert.ok(firstTrack);
  const locked = mkBoard({ ...base, tracks: [{ ...firstTrack, locked: true }] });
  const denied = shoveRoute(locked, { netId: 'A', layer: 'F.Cu', points: [{ x: 1, y: 5 }, { x: 9, y: 5 }] });
  assert.equal(denied.ok, false);
  assert.equal(denied.rolledBack, true);
  assert.equal(JSON.stringify(denied.board), JSON.stringify(locked), 'rollback restores the exact board');

  const deadlocked = mkBoard({
    ...base,
    tracks: [
      { id: 'tB', netId: 'B', layer: 'F.Cu', x1: 3, y1: 4.8, x2: 8, y2: 4.8, widthMm: 0.25, owner: 'autorouter' },
      { id: 'tC', netId: 'C', layer: 'F.Cu', x1: 3, y1: 4.3, x2: 8, y2: 4.3, widthMm: 0.25, owner: 'autorouter' }
    ]
  });
  const dead = shoveRoute(deadlocked, { netId: 'A', layer: 'F.Cu', points: [{ x: 1, y: 5 }, { x: 9, y: 5 }] });
  assert.equal(dead.ok, false);
  assert.equal(dead.rolledBack, true);
  assert.match(dead.reason ?? '', /No legal displacement|Deadlock/);
});

/* 0334: 45°, 90° (arc/miter) and free-angle routing without self-intersection. */
test('0334 45/90/free-angle mitering stays clean and rejects self-intersection', () => {
  const m45 = miterPolyline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], '45', { radiusMm: 0.3 });
  assert.equal(m45.ok, true, m45.errors.join('; '));
  for (let i = 1; i < m45.points.length; i++) {
    const dx = Math.abs((m45.points[i]?.x ?? NaN) - (m45.points[i - 1]?.x ?? NaN));
    const dy = Math.abs((m45.points[i]?.y ?? NaN) - (m45.points[i - 1]?.y ?? NaN));
    assert.ok(dx < 1e-6 || dy < 1e-6 || Math.abs(dx - dy) < 1e-6, `segment ${i} is not 45°-aligned`);
  }
  const m90 = miterPolyline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }], '90', { radiusMm: 1 });
  assert.equal(m90.ok, true);
  assert.equal(m90.arcs.length, 1);
  assert.equal(m90.arcs[0]?.r, 1);
  assert.ok(m90.points.some((p) => Math.abs(p.x - 9) < 1e-6 && Math.abs(p.y) < 1e-6));
  assert.ok(m90.points.some((p) => Math.abs(p.x - 10) < 1e-6 && Math.abs(p.y - 1) < 1e-6));
  const crossing = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  const free = miterPolyline(crossing, 'free');
  assert.equal(free.ok, false);
  assert.match(free.errors.join(' '), /self-intersection/);
  const validation = validateMiteredPath(crossing);
  assert.equal(validation.selfIntersections.length, 1);
  assert.deepEqual(validation.selfIntersections[0]?.at, { x: 5, y: 5 });
  const degenerate = validateMiteredPath([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }]);
  assert.equal(degenerate.ok, false);
  assert.ok(degenerate.errors.some((e) => /Degenerate/.test(e)));
});

/* 0336: zero-length nets and already-complete boards return instantly. */
test('0336 zero-length nets and complete boards route instantly', () => {
  const singlePad = mkBoard({ nets: [net('ONE', [pad(3, 3)])] });
  const a = routeBoard(singlePad);
  assert.equal(a.instant, true);
  assert.equal(a.completionPct, 100);
  assert.equal(a.expansions, 0);
  assert.equal(a.passes, 0);

  const complete = mkBoard({
    nets: [net('DONE', [pad(0, 0), pad(5, 0)])],
    tracks: [{ id: 'T', netId: 'DONE', layer: 'F.Cu', x1: 0, y1: 0, x2: 5, y2: 0, widthMm: 0.25, owner: 'user' }]
  });
  const b = routeBoard(complete);
  assert.equal(b.instant, true);
  assert.equal(b.completionPct, 100);

  const empty = routeBoard(mkBoard());
  assert.equal(empty.instant, true);
  assert.equal(empty.completionPct, 100);

  const zeroLength = mkBoard({ nets: [net('SAME', [pad(2, 2), pad(2, 2)])] });
  const c = routeBoard(zeroLength);
  assert.equal(c.instant, true);
  assert.equal(c.completionPct, 100);
});

/* 0337: worker-parallel routing model with live preview and clean cancel. */
test('0337 worker-parallel routing model previews per tick and cancels cleanly', () => {
  const board = mkBoard({
    width: 20,
    height: 12,
    nets: [net('N1', [pad(1, 1), pad(18, 10)]), net('N2', [pad(1, 10), pad(18, 1)]), net('N3', [pad(2, 5), pad(17, 6)]), net('N4', [pad(4, 2), pad(4, 9)])]
  });
  let previews = 0;
  const model = new ParallelRouteModel(board, { workerCount: 2, maxIterations: 8000, onPreview: () => previews++ });
  const first = model.step();
  assert.equal(first.progress.ticks, 1);
  assert.ok(first.routedNetIds.length <= 2 && first.routedNetIds.length > 0);
  assert.equal(previews, 1);
  model.cancel();
  const res = model.run();
  assert.equal(res.canceled, true);
  assert.equal(res.ticks, 1, 'cancel stops before further ticks');
  assert.ok(res.progress.routed < res.progress.total);
  assert.ok(res.board.tracks.length > 0, 'partial routes are kept on cancel');

  const full = new ParallelRouteModel(board, { workerCount: 2, maxIterations: 8000 });
  const done = full.run();
  assert.equal(done.canceled, false);
  assert.equal(done.progress.routed, done.progress.total);
});

/* 0348: meander insertion in tight corridors with graceful fallback. */
test('0348 tight-corridor meander insertion falls back gracefully', () => {
  const path = [{ x: 0, y: 0 }, { x: 20, y: 0 }];
  const fit = insertMeanderInCorridor(path, 4, { corridorWidthMm: 2, amplitudeMm: 1, spacingMm: 0.5, clearanceMm: 0.2, traceWidthMm: 0.2 });
  assert.equal(fit.fits, true);
  assert.equal(fit.insertedMm, 4);
  assert.equal(fit.amplitudeMm, 1);
  assert.ok(fit.points.length > path.length);
  const tight = insertMeanderInCorridor(path, 4, { corridorWidthMm: 0.25, amplitudeMm: 1, spacingMm: 0.5, clearanceMm: 0.2, traceWidthMm: 0.2 });
  assert.equal(tight.fits, false);
  assert.deepEqual(tight.points, path);
  assert.match(tight.reason ?? '', /tight/);
  const short = insertMeanderInCorridor([{ x: 0, y: 0 }, { x: 0.5, y: 0 }], 2, { corridorWidthMm: 2, amplitudeMm: 0.5, spacingMm: 0.4, clearanceMm: 0.2, traceWidthMm: 0.2 });
  assert.equal(short.fits, false);
  assert.match(short.reason ?? '', /long enough/);
});

/* 0349: single-undo autoroute session. */
test('0349 an entire autoroute session undoes in one operation', () => {
  const initial = mkBoard({ nets: [net('A', [pad(1, 1), pad(8, 5)])] });
  const session = new AutorouteSession(initial);
  assert.equal(session.undoDepth, 0);
  const routed = routeBoard(initial, { maxIterations: 4000 });
  session.commit(routed.board);
  assert.equal(session.undoDepth, 1);
  assert.ok(session.current.tracks.length > 0);
  const mid = cloneBoard(session.current);
  const routed2 = routeBoard(session.current, { maxIterations: 4000, seed: 9 });
  session.commit(routed2.board);
  assert.equal(session.undoDepth, 2);
  const undone = session.undo();
  assert.equal(JSON.stringify(undone), JSON.stringify(mid));
  const backToStart = session.undo();
  assert.equal(JSON.stringify(backToStart), JSON.stringify(initial));
  assert.equal(session.undo(), null);
  assert.equal(session.redoDepth, 2);
  const redone = session.redo();
  assert.equal(JSON.stringify(redone), JSON.stringify(mid));
});

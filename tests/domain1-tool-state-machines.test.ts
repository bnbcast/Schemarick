import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ALIGN_STATE_MACHINE, MEASURE_STATE_MACHINE, MIRROR_STATE_MACHINE, POLYGON_STATE_MACHINE,
  ROUTE_STATE_MACHINE, TOOL_KINDS, TOOL_STATE_MACHINES, ToolSession, ToolStateMachine,
  createToolMachine, toolKindForUiTool, validateToolMachineSpec,
  type ToolContext, type ToolKind, type ToolMachineSpec
} from '../src/studio/tool-state-machine.ts';
import { InvariantError } from '../src/studio/invariants.ts';

/** Context that satisfies every guard, used when walking to a target state. */
const FULL_CONTEXT: ToolContext = { pointCount: 8, segmentCount: 4, selectionCount: 3 };

function pathTo(tool: ToolKind, target: string): Array<{ event: string; context: ToolContext }> | null {
  const spec = TOOL_STATE_MACHINES[tool];
  const queue: Array<{ state: string; path: Array<{ event: string; context: ToolContext }> }> = [
    { state: spec.initial, path: [] }
  ];
  const seen = new Set<string>([spec.initial]);
  while (queue.length > 0) {
    const node = queue.shift();
    if (!node) break;
    if (node.state === target) return node.path;
    for (const transition of spec.transitions) {
      if (transition.from !== node.state || seen.has(transition.to)) continue;
      seen.add(transition.to);
      queue.push({ state: transition.to, path: [...node.path, { event: transition.event, context: FULL_CONTEXT }] });
    }
  }
  return null;
}

function machineAt(tool: ToolKind, state: string): ToolStateMachine {
  const machine = createToolMachine(tool);
  const path = pathTo(tool, state);
  assert.ok(path, `no transition path to ${tool}:${state}`);
  for (const step of path) {
    const result = machine.send(step.event, step.context);
    assert.equal(result.ok, true, `${tool}: ${step.event} failed: ${result.ok ? '' : result.error.message}`);
  }
  assert.equal(machine.state, state);
  return machine;
}

test('0037: all five multi-step tools have a sound explicit state machine', () => {
  assert.deepEqual(TOOL_KINDS, ['route', 'polygon', 'measure', 'mirror', 'align']);
  for (const tool of TOOL_KINDS) {
    const spec = TOOL_STATE_MACHINES[tool];
    assert.deepEqual(validateToolMachineSpec(spec), [], `${tool} spec problems`);
    assert.ok(spec.states.length >= 3, `${tool} must model at least idle + 2 steps`);
    assert.ok(spec.activeStates.length >= 1, `${tool} must mark gesture states`);
  }
  assert.equal(createToolMachine('route').state, 'idle');
});

test('0037: spec validation rejects duplicates, unreachable states and missing cancel edges', () => {
  const broken: ToolMachineSpec = {
    tool: 'route',
    label: 'Broken',
    initial: 'idle',
    states: ['idle', 'busy', 'dead'],
    events: ['go', 'cancel'],
    activeStates: ['busy'],
    transitions: [
      { from: 'idle', event: 'go', to: 'busy' },
      { from: 'idle', event: 'go', to: 'busy' }
    ]
  };
  const problems = validateToolMachineSpec(broken);
  assert.ok(problems.some((problem) => problem.includes('duplicate transition')));
  assert.ok(problems.some((problem) => problem.includes('dead') && problem.includes('unreachable')));
  assert.ok(problems.some((problem) => problem.includes('busy') && problem.includes('cancel')));
  assert.throws(() => new ToolStateMachine(broken), InvariantError);
});

test('0037: route tracks anchor -> routing -> commit, guards an empty route and logs only accepted edges', () => {
  const route = new ToolStateMachine(ROUTE_STATE_MACHINE);
  assert.equal(route.state, 'idle');
  assert.equal(route.active, false);
  assert.equal(route.send('extend').ok, false);

  assert.equal(route.send('start').ok, true);
  assert.equal(route.active, true);
  assert.equal(route.send('extend').ok, true);
  assert.equal(route.state, 'routing');

  const rejected = route.send('commit');
  assert.equal(rejected.ok, false);
  if (!rejected.ok) {
    assert.equal(rejected.error.code, 'guard-failed');
    assert.match(rejected.error.message, /segment/);
    assert.equal(rejected.error.state, 'routing');
  }
  assert.equal(route.state, 'routing');
  assert.deepEqual(route.history().map((entry) => entry.event), ['start', 'extend']);

  const loop = route.send('extend');
  assert.equal(loop.ok, true);
  if (loop.ok) assert.equal(loop.value.changed, false, 'extend on routing is a self-loop');

  assert.equal(route.send('commit', { segmentCount: 1 }).ok, true);
  assert.equal(route.state, 'committed');
  assert.equal(route.active, false);
  assert.equal(route.send('finish').ok, true);
  assert.equal(route.state, 'idle');
});

test('0037: polygon refuses to close before three vertices', () => {
  const polygon = new ToolStateMachine(POLYGON_STATE_MACHINE);
  polygon.send('start');
  polygon.send('vertex');
  polygon.send('vertex');
  const early = polygon.send('close', { pointCount: 2 });
  assert.equal(early.ok, false);
  if (!early.ok) assert.equal(early.error.code, 'guard-failed');
  assert.equal(polygon.state, 'drawing');

  polygon.send('vertex');
  assert.equal(polygon.send('close', { pointCount: 3 }).ok, true);
  assert.equal(polygon.state, 'closing');
  polygon.send('commit');
  polygon.send('finish');
  assert.equal(polygon.state, 'idle');
});

test('0037: measure supports restart from the readout', () => {
  const measure = new ToolStateMachine(MEASURE_STATE_MACHINE);
  measure.send('start');
  assert.equal(measure.state, 'first-point');
  measure.send('second-point');
  assert.equal(measure.state, 'readout');
  measure.send('restart');
  assert.equal(measure.state, 'first-point');
  measure.send('cancel');
  assert.equal(measure.state, 'idle');
});

test('0037: mirror requires a selection before applying and stays in preview while flipping', () => {
  const mirror = new ToolStateMachine(MIRROR_STATE_MACHINE);
  mirror.send('start');
  mirror.send('axis');
  const empty = mirror.send('apply', { selectionCount: 0 });
  assert.equal(empty.ok, false);
  mirror.send('flip');
  assert.equal(mirror.state, 'preview');
  assert.equal(mirror.send('apply', { selectionCount: 2 }).ok, true);
  assert.equal(mirror.state, 'applied');
  mirror.send('finish');
  assert.equal(mirror.state, 'idle');
});

test('0037: align walks collect -> choose edge -> apply -> done', () => {
  const align = new ToolStateMachine(ALIGN_STATE_MACHINE);
  align.send('start');
  align.send('edge');
  assert.equal(align.send('apply').ok, false);
  assert.equal(align.send('apply', { selectionCount: 1 }).ok, true);
  assert.equal(align.state, 'applying');
  align.send('complete');
  assert.equal(align.state, 'done');
  align.send('finish');
  assert.equal(align.state, 'idle');
});

test('0037: cancel from every non-initial state returns to idle and is idempotent', () => {
  for (const tool of TOOL_KINDS) {
    const spec = TOOL_STATE_MACHINES[tool];
    for (const state of spec.states) {
      if (state === spec.initial) continue;
      const machine = machineAt(tool, state);
      const cancelled = machine.cancel();
      assert.ok(cancelled, `${tool}:${state} must be cancellable`);
      assert.equal(cancelled.from, state);
      assert.equal(machine.state, spec.initial);
      assert.equal(machine.cancel(), null, 'cancel on idle is a no-op');
    }
  }
});

test('0037: every state/event pair yields Ok or a typed Err and never throws', () => {
  for (const tool of TOOL_KINDS) {
    const spec = TOOL_STATE_MACHINES[tool];
    for (const state of spec.states) {
      for (const event of spec.events) {
        const machine = machineAt(tool, state);
        const outcome = machine.send(event, FULL_CONTEXT);
        assert.equal(typeof outcome.ok, 'boolean');
        if (!outcome.ok) {
          assert.equal(machine.state, state, `${tool}: rejected ${event} must not move state`);
          assert.ok(['unknown-event', 'guard-failed'].includes(outcome.error.code));
        }
      }
    }
  }
});

test('0037: availableEvents reflects guards for enabling UI buttons', () => {
  const route = new ToolStateMachine(ROUTE_STATE_MACHINE);
  route.send('start');
  assert.deepEqual(route.availableEvents().sort(), ['cancel', 'extend']);
  route.send('extend');
  assert.deepEqual(route.availableEvents().sort(), ['cancel', 'extend']);
  assert.deepEqual(route.availableEvents({ segmentCount: 1 }).sort(), ['cancel', 'commit', 'extend']);
});

test('0037: ToolSession cancels the previous gesture on tool switch and resets for reload', () => {
  const session = new ToolSession();
  assert.equal(session.activeTool, null);
  assert.equal(session.send('start').ok, false);

  session.activate('route');
  session.send('start');
  session.send('extend');
  assert.equal(session.state, 'routing');

  assert.deepEqual(session.activate('route'), [], 're-activating the same tool keeps the gesture');
  assert.equal(session.state, 'routing');

  const cancelled = session.activate('polygon');
  assert.equal(cancelled.length, 1);
  assert.equal(cancelled[0]?.tool, 'route');
  assert.equal(cancelled[0]?.event, 'cancel');
  assert.equal(session.activeTool, 'polygon');
  assert.equal(session.state, 'idle');
  assert.deepEqual(session.snapshot().history, []);

  session.send('start');
  session.send('vertex');
  const reset = session.reset();
  assert.equal(reset?.from, 'drawing');
  assert.equal(session.state, 'idle');

  session.deactivate();
  assert.equal(session.activeTool, null);
  assert.equal(session.snapshot().active, false);
});

test('0037: PCB dock tool ids map to the right machines', () => {
  assert.equal(toolKindForUiTool('track'), 'route');
  assert.equal(toolKindForUiTool('connect'), 'route');
  assert.equal(toolKindForUiTool('copper'), 'polygon');
  assert.equal(toolKindForUiTool('measure'), 'measure');
  assert.equal(toolKindForUiTool('mirror'), 'mirror');
  assert.equal(toolKindForUiTool('align'), 'align');
  assert.equal(toolKindForUiTool('select'), undefined);
});

test('0037: the PCB dock drives its tools through the ToolSession', () => {
  const dock = readFileSync(new URL('../src/studio/PcbStudioDock.tsx', import.meta.url), 'utf8');
  assert.match(dock, /from '\.\/tool-state-machine\.ts'/);
  assert.match(dock, /new ToolSession\(\)/);
  assert.match(dock, /toolSession\.activate\(toolKind\)/);
  assert.match(dock, /toolSession\.deactivate\(\)/);
});

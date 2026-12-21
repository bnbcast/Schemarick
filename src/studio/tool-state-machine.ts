/* Explicit finite state machines for multi-step interactive tools (hardening 0037).
 *
 * PCB/schematic tools (route, polygon draw, measure, mirror, align) are
 * multi-step gestures: a click sequence, a preview, then a commit or cancel.
 * Encoding each one as a finite state machine makes illegal transitions
 * (committing an empty route, closing a two-vertex polygon, applying an empty
 * selection) typed errors instead of ad-hoc boolean flags, and lets one
 * ToolSession guarantee that switching tools cancels the previous gesture
 * (hardening 0038: clean reset on tool change).
 */
import { InvariantError } from './invariants.ts';
import { Err, Ok, type Result } from './result.ts';

export type ToolKind = 'route' | 'polygon' | 'measure' | 'mirror' | 'align';

/** Every tool kind, in menu order; the registry must cover exactly these. */
export const TOOL_KINDS: readonly ToolKind[] = ['route', 'polygon', 'measure', 'mirror', 'align'];

/** Facts the caller knows at the moment an event is sent; guards read them. */
export interface ToolContext {
  readonly pointCount?: number;
  readonly segmentCount?: number;
  readonly selectionCount?: number;
}

export type ToolGuard = (context: ToolContext) => boolean;

export interface ToolTransition<S extends string = string, E extends string = string> {
  readonly from: S;
  readonly event: E;
  readonly to: S;
  readonly guard?: ToolGuard;
  /** Human-readable reason shown when the guard rejects the event. */
  readonly guardLabel?: string;
}

export interface ToolMachineSpec<S extends string = string, E extends string = string> {
  readonly tool: ToolKind;
  readonly label: string;
  readonly initial: S;
  readonly states: readonly S[];
  readonly events: readonly E[];
  /** States in which the tool holds an in-progress gesture. */
  readonly activeStates: readonly S[];
  readonly transitions: readonly ToolTransition<S, E>[];
}

/* ------------------------------------------------------------------ */
/* Tool definitions                                                   */
/* ------------------------------------------------------------------ */

export type RouteState = 'idle' | 'anchored' | 'routing' | 'committed';
export type RouteEvent = 'start' | 'extend' | 'commit' | 'finish' | 'cancel';

export const ROUTE_STATE_MACHINE: ToolMachineSpec<RouteState, RouteEvent> = {
  tool: 'route',
  label: 'Route track',
  initial: 'idle',
  states: ['idle', 'anchored', 'routing', 'committed'],
  events: ['start', 'extend', 'commit', 'finish', 'cancel'],
  activeStates: ['anchored', 'routing'],
  transitions: [
    { from: 'idle', event: 'start', to: 'anchored' },
    { from: 'anchored', event: 'extend', to: 'routing' },
    { from: 'routing', event: 'extend', to: 'routing' },
    { from: 'routing', event: 'commit', to: 'committed', guard: (context) => (context.segmentCount ?? 0) >= 1, guardLabel: 'a route needs at least one segment' },
    { from: 'committed', event: 'finish', to: 'idle' },
    { from: 'anchored', event: 'cancel', to: 'idle' },
    { from: 'routing', event: 'cancel', to: 'idle' },
    { from: 'committed', event: 'cancel', to: 'idle' }
  ]
};

export type PolygonState = 'idle' | 'drawing' | 'closing' | 'committed';
export type PolygonEvent = 'start' | 'vertex' | 'close' | 'commit' | 'finish' | 'cancel';

export const POLYGON_STATE_MACHINE: ToolMachineSpec<PolygonState, PolygonEvent> = {
  tool: 'polygon',
  label: 'Polygon draw',
  initial: 'idle',
  states: ['idle', 'drawing', 'closing', 'committed'],
  events: ['start', 'vertex', 'close', 'commit', 'finish', 'cancel'],
  activeStates: ['drawing', 'closing'],
  transitions: [
    { from: 'idle', event: 'start', to: 'drawing' },
    { from: 'drawing', event: 'vertex', to: 'drawing' },
    { from: 'drawing', event: 'close', to: 'closing', guard: (context) => (context.pointCount ?? 0) >= 3, guardLabel: 'a polygon needs at least three vertices' },
    { from: 'closing', event: 'commit', to: 'committed' },
    { from: 'committed', event: 'finish', to: 'idle' },
    { from: 'drawing', event: 'cancel', to: 'idle' },
    { from: 'closing', event: 'cancel', to: 'idle' },
    { from: 'committed', event: 'cancel', to: 'idle' }
  ]
};

export type MeasureState = 'idle' | 'first-point' | 'readout';
export type MeasureEvent = 'start' | 'second-point' | 'restart' | 'cancel';

export const MEASURE_STATE_MACHINE: ToolMachineSpec<MeasureState, MeasureEvent> = {
  tool: 'measure',
  label: 'Measure distance',
  initial: 'idle',
  states: ['idle', 'first-point', 'readout'],
  events: ['start', 'second-point', 'restart', 'cancel'],
  activeStates: ['first-point'],
  transitions: [
    { from: 'idle', event: 'start', to: 'first-point' },
    { from: 'first-point', event: 'second-point', to: 'readout' },
    { from: 'readout', event: 'restart', to: 'first-point' },
    { from: 'first-point', event: 'cancel', to: 'idle' },
    { from: 'readout', event: 'cancel', to: 'idle' }
  ]
};

export type MirrorState = 'idle' | 'selecting' | 'preview' | 'applied';
export type MirrorEvent = 'start' | 'axis' | 'flip' | 'apply' | 'finish' | 'cancel';

export const MIRROR_STATE_MACHINE: ToolMachineSpec<MirrorState, MirrorEvent> = {
  tool: 'mirror',
  label: 'Mirror selection',
  initial: 'idle',
  states: ['idle', 'selecting', 'preview', 'applied'],
  events: ['start', 'axis', 'flip', 'apply', 'finish', 'cancel'],
  activeStates: ['selecting', 'preview'],
  transitions: [
    { from: 'idle', event: 'start', to: 'selecting' },
    { from: 'selecting', event: 'axis', to: 'preview' },
    { from: 'preview', event: 'flip', to: 'preview' },
    { from: 'preview', event: 'apply', to: 'applied', guard: (context) => (context.selectionCount ?? 0) >= 1, guardLabel: 'mirror needs at least one selected entity' },
    { from: 'applied', event: 'finish', to: 'idle' },
    { from: 'selecting', event: 'cancel', to: 'idle' },
    { from: 'preview', event: 'cancel', to: 'idle' },
    { from: 'applied', event: 'cancel', to: 'idle' }
  ]
};

export type AlignState = 'idle' | 'collecting' | 'choosing-edge' | 'applying' | 'done';
export type AlignEvent = 'start' | 'edge' | 'apply' | 'complete' | 'finish' | 'cancel';

export const ALIGN_STATE_MACHINE: ToolMachineSpec<AlignState, AlignEvent> = {
  tool: 'align',
  label: 'Align selection',
  initial: 'idle',
  states: ['idle', 'collecting', 'choosing-edge', 'applying', 'done'],
  events: ['start', 'edge', 'apply', 'complete', 'finish', 'cancel'],
  activeStates: ['collecting', 'choosing-edge', 'applying'],
  transitions: [
    { from: 'idle', event: 'start', to: 'collecting' },
    { from: 'collecting', event: 'edge', to: 'choosing-edge' },
    { from: 'choosing-edge', event: 'apply', to: 'applying', guard: (context) => (context.selectionCount ?? 0) >= 1, guardLabel: 'align needs at least one selected entity' },
    { from: 'applying', event: 'complete', to: 'done' },
    { from: 'done', event: 'finish', to: 'idle' },
    { from: 'collecting', event: 'cancel', to: 'idle' },
    { from: 'choosing-edge', event: 'cancel', to: 'idle' },
    { from: 'applying', event: 'cancel', to: 'idle' },
    { from: 'done', event: 'cancel', to: 'idle' }
  ]
};

/** Every interactive tool covered by the state-machine layer. */
export const TOOL_STATE_MACHINES: Readonly<Record<ToolKind, ToolMachineSpec<string, string>>> = Object.freeze({
  route: ROUTE_STATE_MACHINE,
  polygon: POLYGON_STATE_MACHINE,
  measure: MEASURE_STATE_MACHINE,
  mirror: MIRROR_STATE_MACHINE,
  align: ALIGN_STATE_MACHINE
});

/** Map a PCB dock / menu button id to the tool whose gesture it starts. */
const UI_TOOL_KINDS = new Map<string, ToolKind>([
  ['track', 'route'],
  ['connect', 'route'],
  ['copper', 'polygon'],
  ['solid', 'polygon'],
  ['measure', 'measure'],
  ['protract', 'measure'],
  ['dim', 'measure'],
  ['mirror', 'mirror'],
  ['align', 'align']
]);

export function toolKindForUiTool(id: string): ToolKind | undefined {
  return UI_TOOL_KINDS.get(id);
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

/** Structural problems in a spec; empty means the machine is sound. */
export function validateToolMachineSpec<S extends string, E extends string>(spec: ToolMachineSpec<S, E>): string[] {
  const problems: string[] = [];
  const states = new Set(spec.states);
  const events = new Set(spec.events);
  if (spec.states.length === 0) problems.push('no states declared');
  if (spec.events.length === 0) problems.push('no events declared');
  if (new Set(spec.states).size !== spec.states.length) problems.push('duplicate state');
  if (new Set(spec.events).size !== spec.events.length) problems.push('duplicate event');
  if (!states.has(spec.initial)) problems.push(`initial state ${spec.initial} is not declared`);

  const seen = new Set<string>();
  for (const transition of spec.transitions) {
    if (!states.has(transition.from)) problems.push(`transition from undeclared state ${transition.from}`);
    if (!states.has(transition.to)) problems.push(`transition to undeclared state ${transition.to}`);
    if (!events.has(transition.event)) problems.push(`transition on undeclared event ${transition.event}`);
    const key = `${transition.from}\u0000${transition.event}`;
    if (seen.has(key)) problems.push(`duplicate transition ${transition.from} --${transition.event}-->`);
    seen.add(key);
  }

  for (const state of spec.activeStates) {
    if (!states.has(state)) problems.push(`active state ${state} is not declared`);
    if (state === spec.initial) problems.push(`initial state ${spec.initial} cannot be an active gesture state`);
  }

  // Every reachable state must be reachable from the initial state.
  const reachable = new Set<S>([spec.initial]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const transition of spec.transitions) {
      if (reachable.has(transition.from) && !reachable.has(transition.to)) {
        reachable.add(transition.to);
        grew = true;
      }
    }
  }
  for (const state of spec.states) {
    if (!reachable.has(state)) problems.push(`state ${state} is unreachable from ${spec.initial}`);
  }

  // Every non-initial state must be cancellable back to idle, so tool change /
  // Escape / blur can always reset the gesture without corrupting state.
  for (const state of spec.states) {
    if (state === spec.initial) continue;
    const cancellable = spec.transitions.some(
      (transition) => transition.from === state && transition.event === ('cancel' as E) && transition.to === spec.initial
    );
    if (!cancellable) problems.push(`state ${state} has no cancel transition back to ${spec.initial}`);
  }
  return problems;
}

/* ------------------------------------------------------------------ */
/* Runtime                                                             */
/* ------------------------------------------------------------------ */

export type ToolTransitionErrorCode = 'unknown-event' | 'guard-failed' | 'no-active-tool';

export interface ToolTransitionError {
  readonly code: ToolTransitionErrorCode;
  readonly tool: ToolKind | null;
  readonly state: string | null;
  readonly event: string;
  readonly message: string;
}

export interface ToolTransitionResult {
  readonly tool: ToolKind;
  readonly event: string;
  readonly from: string;
  readonly to: string;
  readonly changed: boolean;
}

/** One tool gesture as a typed, loggable finite state machine. */
export class ToolStateMachine<S extends string = string, E extends string = string> {
  private readonly spec: ToolMachineSpec<S, E>;
  private current: S;
  private readonly log: ToolTransitionResult[] = [];

  constructor(spec: ToolMachineSpec<S, E>) {
    const problems = validateToolMachineSpec(spec);
    if (problems.length > 0) {
      throw new InvariantError(`Invalid ${spec.tool} tool state machine: ${problems.join('; ')}`, { tool: spec.tool, problems });
    }
    this.spec = spec;
    this.current = spec.initial;
  }

  get tool(): ToolKind { return this.spec.tool; }
  get state(): S { return this.current; }
  get initial(): S { return this.spec.initial; }
  get active(): boolean { return this.spec.activeStates.includes(this.current); }

  private find(event: E): ToolTransition<S, E> | undefined {
    return this.spec.transitions.find((transition) => transition.from === this.current && transition.event === event);
  }

  /** Whether `event` is legal from the current state under `context`. */
  can(event: E, context: ToolContext = {}): boolean {
    const transition = this.find(event);
    if (!transition) return false;
    return transition.guard ? transition.guard(context) : true;
  }

  /** Events that would currently be accepted (for enabling UI buttons). */
  availableEvents(context: ToolContext = {}): E[] {
    return this.spec.events.filter((event) => this.can(event, context));
  }

  send(event: E, context: ToolContext = {}): Result<ToolTransitionResult, ToolTransitionError> {
    const transition = this.find(event);
    if (!transition) {
      return Err({
        code: 'unknown-event',
        tool: this.spec.tool,
        state: this.current,
        event: String(event),
        message: `${this.spec.tool}: ${String(event)} is not valid in state ${this.current}`
      });
    }
    if (transition.guard && !transition.guard(context)) {
      return Err({
        code: 'guard-failed',
        tool: this.spec.tool,
        state: this.current,
        event: String(event),
        message: `${this.spec.tool}: ${transition.guardLabel ?? 'guard rejected the event'} (state ${this.current})`
      });
    }
    const from = this.current;
    this.current = transition.to;
    const result: ToolTransitionResult = { tool: this.spec.tool, event: String(event), from, to: transition.to, changed: from !== transition.to };
    this.log.push(result);
    return Ok(result);
  }

  /**
   * Reset the gesture to idle. The spec validator guarantees every
   * non-initial state declares an explicit cancel edge, so this is the same
   * transition the table documents - it can never get stuck in a sub-state.
   */
  cancel(): ToolTransitionResult | null {
    if (this.current === this.spec.initial) return null;
    const from = this.current;
    this.current = this.spec.initial;
    const result: ToolTransitionResult = { tool: this.spec.tool, event: 'cancel', from, to: this.spec.initial, changed: true };
    this.log.push(result);
    return result;
  }

  reset(): ToolTransitionResult | null {
    return this.cancel();
  }

  history(): readonly ToolTransitionResult[] {
    return [...this.log];
  }
}

/** Build a machine for one tool kind from the registry. */
export function createToolMachine(tool: ToolKind): ToolStateMachine {
  return new ToolStateMachine(TOOL_STATE_MACHINES[tool]);
}

export interface ToolSessionSnapshot {
  readonly tool: ToolKind | null;
  readonly state: string | null;
  readonly active: boolean;
  readonly history: readonly ToolTransitionResult[];
}

/**
 * Owns the one active tool gesture. Activating another tool cancels the
 * previous gesture first, so two tools can never share half-finished state.
 */
export class ToolSession {
  private machine: ToolStateMachine | null = null;

  get activeTool(): ToolKind | null { return this.machine?.tool ?? null; }
  get state(): string | null { return this.machine?.state ?? null; }
  get active(): boolean { return this.machine?.active ?? false; }

  /** Switch to `tool`, returning any cancelled transition of the old tool. */
  activate(tool: ToolKind): ToolTransitionResult[] {
    if (this.machine?.tool === tool) return [];
    const cancelled = this.machine?.cancel();
    this.machine = createToolMachine(tool);
    return cancelled ? [cancelled] : [];
  }

  /** Cancel the current gesture (if any) and drop the tool. */
  deactivate(): ToolTransitionResult | null {
    const cancelled = this.machine?.cancel() ?? null;
    this.machine = null;
    return cancelled;
  }

  send(event: string, context: ToolContext = {}): Result<ToolTransitionResult, ToolTransitionError> {
    if (!this.machine) {
      return Err({ code: 'no-active-tool', tool: null, state: null, event, message: `No active tool for ${event}` });
    }
    return this.machine.send(event, context);
  }

  /** Clean reset for tool change / project reload (hardening 0038). */
  reset(): ToolTransitionResult | null {
    return this.machine?.reset() ?? null;
  }

  snapshot(): ToolSessionSnapshot {
    return {
      tool: this.activeTool,
      state: this.state,
      active: this.active,
      history: this.machine?.history() ?? []
    };
  }
}

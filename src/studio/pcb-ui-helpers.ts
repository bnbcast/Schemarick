/* Interactive switch/pot/joystick controls, mirroring, wire disconnect & trace lock (strict TS, zero deps). */

/** Mirror a 2D point horizontally or vertically around an axis coordinate. */
export function mirrorPoint(
  p: { x: number; y: number },
  axis: 'h' | 'v',
  pivot = 0
): { x: number; y: number } {
  return axis === 'h'
    ? { x: pivot * 2 - p.x, y: p.y }
    : { x: p.x, y: pivot * 2 - p.y };
}

/** Remove all wires connected to a given component instance ID. */
export function disconnectAllWires<W extends { from: string; to: string }>(
  wires: W[],
  instanceId: string
): { remaining: W[]; removedCount: number } {
  const prefix = `${instanceId}.`;
  const remaining = wires.filter((w) => !w.from.startsWith(prefix) && !w.to.startsWith(prefix));
  return { remaining, removedCount: wires.length - remaining.length };
}

/** Swap a component's slug/value while preserving its ID, coordinates, and connected wires. */
export function swapComponentVariant<T extends { id: string; slug: string; params?: Record<string, unknown> }>(
  instances: T[],
  instanceId: string,
  newSlug: string,
  extraParams?: Record<string, unknown>
): T[] {
  return instances.map((inst) =>
    inst.id === instanceId
      ? { ...inst, slug: newSlug, params: extraParams ? { ...inst.params, ...extraParams } : inst.params }
      : inst
  );
}

/** Swap gate pin bindings between two sub-gates of a multi-gate IC (e.g. 74HC00, LM358). */
export function swapIcGatePins(
  pinMap: Record<string, string>,
  gateAPins: string[],
  gateBPins: string[]
): Record<string, string> {
  const next = { ...pinMap };
  const n = Math.min(gateAPins.length, gateBPins.length);
  for (let i = 0; i < n; i++) {
    const a = gateAPins[i];
    const b = gateBPins[i];
    if (a === undefined || b === undefined) continue;
    const aVal = next[a];
    const bVal = next[b];
    if (aVal === undefined || bVal === undefined) continue;
    next[a] = bVal;
    next[b] = aVal;
  }
  return next;
}

/** Momentary vs latching pushbutton state machine. */
export class ButtonControlState {
  public closed = false;
  public mode: 'momentary' | 'latching';

  constructor(mode: 'momentary' | 'latching' = 'momentary') {
    this.mode = mode;
  }

  press(): boolean {
    this.closed = this.mode === 'latching' ? !this.closed : true;
    return this.closed;
  }

  release(): boolean {
    if (this.mode === 'momentary') this.closed = false;
    return this.closed;
  }
}

/** Multi-throw rotary switch position model (`0..throws-1`). */
export class RotarySwitchState {
  public position = 0;
  public readonly throws: number;

  constructor(throws = 4) {
    this.throws = Number.isFinite(throws) ? Math.max(1, Math.floor(throws)) : 4;
  }

  select(pos: number): number {
    if (!Number.isFinite(pos)) return this.position;
    this.position = Math.max(0, Math.min(this.throws - 1, Math.floor(pos)));
    return this.position;
  }
}

/** Per-pole toggle bank representing a DIP switch array (capped at 30 poles for safe 32-bit masks). */
export class DipSwitchBank {
  private poles: boolean[];
  public readonly count: number;

  constructor(count = 4) {
    this.count = Number.isFinite(count) ? Math.min(30, Math.max(1, Math.floor(count))) : 4;
    this.poles = new Array<boolean>(this.count).fill(false);
  }

  toggle(index: number): boolean {
    if (index < 0 || index >= this.poles.length) return false;
    this.poles[index] = !this.poles[index];
    return this.poles[index];
  }

  readMask(): number {
    return this.poles.reduce((mask, on, i) => (on ? mask | (1 << i) : mask), 0);
  }
}

/** Potentiometer knob angle (`-135°..+135°`) and normalized wiper resistance helper. */
export class PotentiometerKnob {
  public norm01 = 0.5;
  public readonly totalOhms: number;

  constructor(totalOhms = 10000) {
    this.totalOhms = Number.isFinite(totalOhms) && totalOhms >= 0 ? totalOhms : 10000;
  }

  setNorm(v: number): void {
    if (!Number.isFinite(v)) return;
    this.norm01 = Math.max(0, Math.min(1, v));
  }

  getAngleDeg(): number {
    return Math.round((-135 + this.norm01 * 270) * 10) / 10;
  }

  getWiperOhms(): number {
    return Math.round(this.totalOhms * this.norm01);
  }
}

/** Normalized X/Y analog joystick thumb state (`-1..+1`) with spring-to-center reset. */
export class JoystickAxisState {
  public x = 0;
  public y = 0;

  set(nx: number, ny: number): void {
    this.x = Math.max(-1, Math.min(1, nx));
    this.y = Math.max(-1, Math.min(1, ny));
  }

  center(): void {
    this.x = 0;
    this.y = 0;
  }
}

/** Track locked manually routed trace IDs so autorouter passes preserve them. */
export class TraceLockRegistry {
  private locked = new Set<string>();

  lock(traceId: string): void { this.locked.add(traceId); }
  unlock(traceId: string): void { this.locked.delete(traceId); }
  isLocked(traceId: string): boolean { return this.locked.has(traceId); }
  list(): string[] { return Array.from(this.locked); }
}

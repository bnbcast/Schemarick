/* Type definitions for src/studio-sim.js (circuit simulation state, net builder, solver & sketch tick loop). */

export interface StudioSimInstance {
  id: string;
  slug: string;
  k?: string;
  x?: number;
  y?: number;
  params: Record<string, unknown>;
  state: Record<string, unknown>;
  [key: string]: unknown;
}

export interface StudioSimState {
  instances: StudioSimInstance[];
  wires: Array<Record<string, unknown>>;
  simMs: number;
  warnings: string[];
  dangerInsts?: string[];
  serial: string[];
  [key: string]: unknown;
}

interface StudioSimNetlist {
  list: Array<{ pins: string[]; volts: number | null }>;
  netOf(instId: string, pin: string): number;
  pinIdx: Map<string, number>;
}

export interface StudioSimApi {
  createState(): StudioSimState;
  compDef(slug: string): Record<string, unknown> | undefined;
  instById(st: StudioSimState, id: string): StudioSimInstance | undefined;
  instByK(st: StudioSimState, k: string): StudioSimInstance | undefined;
  rolePin(slug: string, role: string): string | null;
  buildNets(st: StudioSimState): StudioSimNetlist;
  invalidateTopology(st: StudioSimState): void;
  solvePass(st: StudioSimState, opts?: Record<string, unknown>): void;
  sketchApi(st: StudioSimState, ctrl?: StudioSimInstance | null, hooks?: Record<string, unknown>): Record<string, unknown>;
  tick(st: StudioSimState, dtMs: number, hooks?: Record<string, unknown>, paintDynamic?: () => void): void;
  logLine(st: StudioSimState, text: string): void;
  flushSerial(st: StudioSimState, hooks?: Record<string, unknown>): void;
  newInstance(
    st: StudioSimState,
    slug: string,
    x?: number,
    y?: number,
    opts?: Record<string, unknown>,
    k?: string,
    rot?: number
  ): StudioSimInstance | null;
  voltsOf(st: StudioSimState, instId: string, pin: string): number | null;
  readonly ROLES: Record<string, unknown>;
  readonly ROLE_RAIL: Record<string, unknown>;
  bySlug: Record<string, Record<string, unknown>>;
}

declare const SchemarickStudioSim: StudioSimApi;
export default SchemarickStudioSim;

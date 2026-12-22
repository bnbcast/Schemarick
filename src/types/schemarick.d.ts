/* Shared TypeScript domain declarations for Schemarick (incremental JS → TS migration). */

type CategoryName =
  | 'Microcontrollers'
  | 'Sensors'
  | 'Actuators & Displays'
  | 'Passive Components'
  | 'Power & Modules'
  | 'Phones & Computers'
  | 'EDA';

export interface PinDef {
  id: string;
  name: string;
  type: 'power' | 'gnd' | 'digital' | 'analog-in' | 'analog-out' | 'pwm' | 'i2c' | 'spi' | 'uart' | 'signal' | 'passive';
  desc?: string;
  pos?: [number, number];
}

export interface ComponentDef {
  slug: string;
  name: string;
  cat: CategoryName;
  summary?: string;
  voltage?: string;
  pins: PinDef[];
  specs?: Array<[string, string]>;
  aliases?: string[];
  core?: boolean;
  generated?: boolean;
  familySlug?: string;
  sim?: {
    behavior: string;
    w?: number;
    h?: number;
    [key: string]: unknown;
  };
}

/** Safari used to expose the audio context only under the webkit prefix. */
export interface WebkitAudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export interface CircuitInstance {
  id: string;
  k: string;
  slug: string;
  x: number;
  y: number;
  rot?: number;
  scale?: number;
  params: Record<string, unknown>;
  state?: Record<string, unknown>;
}

interface WireEndpoint {
  inst: string | null;
  pin?: string;
  x?: number;
  y?: number;
}

export interface CircuitWire {
  a: WireEndpoint;
  b: WireEndpoint;
  color?: string;
  waypoints?: Array<[number, number]>;
}

interface NetInfo {
  pins: Array<{ inst: string; pin: string }>;
  volts: number | null;
}

export interface Netlist {
  list: NetInfo[];
  netOf(instId: string, pinId: string): number;
}

export interface ErcFinding {
  kind: 'error' | 'warn' | 'info';
  net?: number | null;
  message: string;
}

interface LintFix {
  type: 'pinMode' | 'serialBegin' | 'addDelay' | 'removeLines';
  pin?: string;
  line?: number;
  startLine?: number;
  endLine?: number;
}

export interface LintIssue {
  line: number;
  col: number;
  kind: 'error' | 'warn';
  message: string;
  fix?: LintFix;
}

/* BEGIN GENERATED WASM BINDINGS - source: crates/sim-core/src/lib.rs (scripts/gen-wasm-bindings.ts) */
export interface SimCoreWasmExports {
  solve_nodal_wasm(nCount: number, edgeA: Uint32Array, edgeB: Uint32Array, edgeOhms: Float64Array, fixedIdx: Uint32Array, fixedVal: Float64Array): Float64Array;
  abi_version_wasm(): number;
  memory_bytes_wasm(): number;
  lint_sketch_wasm(source: string): string;
  run_erc_wasm(railNets: Uint32Array, gndNets: Uint32Array, netPinCounts: Uint32Array): string;
  route_manhattan_wasm(ax: number, ay: number, bx: number, by: number, laneOffset: number): Int32Array;
  check_drc_wasm(rectsFlat: Int32Array, minClearance: number): string;
  export_bom_csv_wasm(itemsJson: string): string;
  search_parts_wasm(query: string, namesNewline: string, limit: number): Uint32Array;
}
/* END GENERATED WASM BINDINGS */

/** Loaded WASM module: the generated ABI plus wasm-bindgen's default initializer. */
export interface SimCoreWasmModule extends Partial<SimCoreWasmExports> {
  default?: () => Promise<unknown>;
  [key: string]: unknown;
}

export interface CommonsImageInfo {
  src: string;
  title: string;
  artist: string;
  license: string;
  page: string;
  licenseUrl?: string;
}

export interface NodalEdge {
  a: number;
  b: number;
  ohms: number;
}

interface NodalSolverFn {
  (nCount: number, edges: NodalEdge[], fixed: Map<number, number>): { volts: Array<number | null>; short: boolean } | null;
}

declare global {
  interface Window {
    SchemarickLogic?: {
      setNodalWasmSolver?: (fn: NodalSolverFn) => void;
      [key: string]: unknown;
    };
    SchemarickData?: Record<string, unknown>;
    SchemarickSketch?: Record<string, unknown>;
    SchemarickLearn?: Record<string, unknown>;
    __SCHEMARICK_BY_SLUG?: Record<string, ComponentDef>;
  }
}

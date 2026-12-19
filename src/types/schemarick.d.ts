/* Shared TypeScript domain declarations for Schemarick (incremental JS → TS migration). */

export type CategoryName =
  | 'Microcontrollers'
  | 'Sensors'
  | 'Actuators & Displays'
  | 'Passive Components'
  | 'Power & Modules'
  | 'Phones & Computers';

export interface PinDef {
  id: string;
  name: string;
  type: 'power' | 'gnd' | 'digital' | 'analog-in' | 'analog-out' | 'pwm' | 'i2c' | 'spi' | 'uart' | 'signal';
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

export interface WireEndpoint {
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

export interface NetInfo {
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

export interface LintFix {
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

export interface SimCoreWasmModule {
  default?: () => Promise<unknown>;
  solve_nodal_wasm?: (
    nCount: number,
    edgeA: Uint32Array,
    edgeB: Uint32Array,
    edgeOhms: Float64Array,
    fixedIdx: Uint32Array,
    fixedVal: Float64Array
  ) => Float64Array;
  lint_sketch_wasm?: (source: string) => string;
  run_erc_wasm?: (
    netCount: number,
    powersJson: string,
    groundsJson: string,
    voltagesJson: string
  ) => string;
  route_manhattan_wasm?: (x1: number, y1: number, x2: number, y2: number, midX: number) => Float64Array;
  check_drc_wasm?: (rectsJson: string, minGap: number) => string;
  export_bom_csv_wasm?: (itemsJson: string) => string;
  export_spice_wasm?: (title: string, netsJson: string, partsJson: string) => string;
  search_parts_wasm?: (query: string, namesJson: string, limit: number) => Uint32Array;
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

export interface NodalSolverFn {
  (nCount: number, edges: NodalEdge[], fixed: Map<number, number>): { volts: Array<number | null>; short: boolean };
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

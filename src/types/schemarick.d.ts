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

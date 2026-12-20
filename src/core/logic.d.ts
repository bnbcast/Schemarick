/* Type definitions for src/core/logic.js (pure electronics math, color codes, breadboard & nodal solver). */

export interface NodalEdge {
  a: number;
  b: number;
  ohms: number;
}

export interface NodalSolveResult {
  volts: Array<number | null>;
  short: boolean;
}

export interface SchemarickLogicApi {
  readonly E24: readonly number[];
  readonly E12: readonly number[];
  readonly E6: readonly number[];
  mantissaValues(series: readonly number[], decades: readonly number[]): number[];
  fmtOhms(r: number | null | undefined): string;
  fmtFarad(f: number): string;
  fmtHenry(h: number): string;
  slugify(s: string): string;
  logSliderValue(t: number, min: number, max: number): number;
  logSliderPos(val: number, min: number, max: number): number;
  ohmLaw(v?: number | null, i?: number | null, r?: number | null): { v: number; i: number; r: number; p: number } | null;
  voltageDivider(vin: number, r1: number, r2: number): number | null;
  ledResistor(vSupply: number, vForward: number, currentMa: number): { ohms: number; powerW: number; nearest: number } | null;
  nearestE24(ohms: number): number;
  rcTau(r: number, c: number): number;
  rcChargeAt(v: number, r: number, c: number, t: number): number;
  capEnergy(c: number, v: number): number;
  adcVoltage(adc: number, vRef: number, bits?: number): number;
  voltageToAdc(v: number, vRef: number, bits?: number): number;
  mapRange(x: number, inMin: number, inMax: number, outMin: number, outMax: number): number;
  clamp(x: number, min: number, max: number): number;
  ic555Astable(ra: number, rb: number, c: number): { freq: number; duty: number; tHigh: number; tLow: number };
  ic555Monostable(r: number, c: number): number;
  thermistorC(r: number, r0?: number, beta?: number, t0C?: number): number;
  ultrasonicCm(us: number): number;
  ultrasonicUs(cm: number): number;
  ldrOhms(lux: number): number;
  opAmpSolve(vp: number | null, vn: number | null, vPos?: number, vNeg?: number): number | null;
  lm393Sink(vp: number | null, vn: number | null): boolean | null;
  tl431Target(r1?: number | null, r2?: number | null): number;
  datasheetStatus(entry: Record<string, unknown>): string;
  readonly BAND_COLORS: Readonly<Record<string, string>>;
  resistorColorBands(ohms: number, tol?: number): string[];
  ceramicCode(pF: number): string;
  solveNodal(nCount: number, edges: NodalEdge[], fixed: Array<[number, number]>): NodalSolveResult;
  setNodalWasmSolver(fn: ((nCount: number, edges: NodalEdge[], fixed: Array<[number, number]>) => NodalSolveResult | null) | null): void;
  readonly PIN_TAG_COLORS: Readonly<Record<string, string>>;
  pinTagOf(pinName: string): string;
  pinColorOf(pinName: string): string;
  [key: string]: unknown;
}

declare const SchemarickLogic: SchemarickLogicApi;
export default SchemarickLogic;

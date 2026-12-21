/* SPICE model bindings for catalog parts plus DC/transient convergence smoke tests
 * built on the MNA solver (hardening domain 17: 0826). */

import { buildStaticMna, capacitorCompanion, inductorCompanion, newtonSolve } from './sim-mna.ts';
import { DEFAULT_DIODE, diodeConductance, diodeCurrent, diodeVcrit, pnjlim, thermalVoltage, parseSpiceModelLine, validateSpiceModel, type SpiceValidation } from './sim-devices.ts';

export type SpicePrimitive = 'R' | 'C' | 'L' | 'D' | 'V' | 'none';

export interface CatalogSpicePart {
  slug: string;
  name: string;
  sim?: { behavior?: string };
  params?: Record<string, unknown>;
}

export interface SpiceBinding {
  slug: string;
  behavior: string;
  primitive: SpicePrimitive;
  value: number | null;
  unit: string | null;
  supported: boolean;
  reason?: string;
}

interface BindingSpec {
  primitive: SpicePrimitive;
  valueKey: string;
  unit: string;
  min?: number;
  max?: number;
  minExclusive?: boolean;
}

const BEHAVIOR_BINDINGS: Record<string, BindingSpec> = {
  resistor: { primitive: 'R', valueKey: 'ohms', unit: 'Ω', minExclusive: true, min: 0 },
  capacitor: { primitive: 'C', valueKey: 'farad', unit: 'F', minExclusive: true, min: 0 },
  inductor: { primitive: 'L', valueKey: 'henry', unit: 'H', minExclusive: true, min: 0 },
  diode: { primitive: 'D', valueKey: 'vf', unit: 'V', min: 0, max: 5 },
  led: { primitive: 'D', valueKey: 'vf', unit: 'V', min: 0, max: 5 },
  battery: { primitive: 'V', valueKey: 'vNom', unit: 'V', min: 0, max: 1000 }
};

function numericParam(part: CatalogSpicePart, key: string): number | null {
  const raw = part.params?.[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Attach a SPICE primitive to a catalog part from its simulation behavior + parameters. */
export function bindingForPart(part: CatalogSpicePart): SpiceBinding {
  const behavior = part.sim?.behavior ?? 'none';
  const base = { slug: part.slug, behavior };
  const spec = BEHAVIOR_BINDINGS[behavior];
  if (!spec) return { ...base, primitive: 'none', value: null, unit: null, supported: false, reason: `no SPICE primitive for behavior "${behavior}"` };
  const value = numericParam(part, spec.valueKey);
  if (value === null) return { ...base, primitive: spec.primitive, value: null, unit: spec.unit, supported: false, reason: `missing numeric "${spec.valueKey}"` };
  if (spec.minExclusive && value <= (spec.min ?? 0)) return { ...base, primitive: spec.primitive, value, unit: spec.unit, supported: false, reason: `"${spec.valueKey}" must be > 0` };
  if (spec.min !== undefined && value < spec.min) return { ...base, primitive: spec.primitive, value, unit: spec.unit, supported: false, reason: `"${spec.valueKey}" below ${spec.min}` };
  if (spec.max !== undefined && value > spec.max) return { ...base, primitive: spec.primitive, value, unit: spec.unit, supported: false, reason: `"${spec.valueKey}" above ${spec.max}` };
  return { ...base, primitive: spec.primitive, value, unit: spec.unit, supported: true };
}

export interface SpiceSmokeResult {
  slug: string;
  primitive: SpicePrimitive;
  value: number | null;
  dcConverged: boolean;
  transientConverged: boolean;
  residual: number;
  notes: string[];
}

function dcDivider(value: number, sourceV = 5): { converged: boolean; residual: number; vOut: number } {
  const circuit = buildStaticMna(3, [
    { kind: 'V', a: 1, b: 0, volts: sourceV, id: 'V1' },
    { kind: 'R', a: 1, b: 2, ohms: value, id: 'R1' },
    { kind: 'R', a: 2, b: 0, ohms: value, id: 'R2' }
  ]);
  const sol = circuit.solve();
  const vOut = sol.nodeVoltages[2] ?? NaN;
  const expected = sourceV / 2;
  return { converged: !sol.singular && Math.abs(vOut - expected) < 1e-6 && sol.residual < 1e-9, residual: sol.residual, vOut };
}

function dcSource(value: number): { converged: boolean; residual: number; vNode: number } {
  const circuit = buildStaticMna(2, [
    { kind: 'V', a: 1, b: 0, volts: value, id: 'V1' },
    { kind: 'R', a: 1, b: 0, ohms: 1000, id: 'R1' }
  ]);
  const sol = circuit.solve();
  const vNode = sol.nodeVoltages[1] ?? NaN;
  return { converged: !sol.singular && Math.abs(vNode - value) < 1e-9, residual: sol.residual, vNode };
}

function rcTransient(farad: number, resistance = 1000, sourceV = 5): { converged: boolean; residual: number } {
  const tau = Math.max(1e-12, resistance * farad);
  const h = Math.max(1e-12, tau / 100);
  const g = 1 / resistance;
  let v = 0;
  let iPrev = 0;
  for (let step = 0; step < 1000; step++) {
    const comp = capacitorCompanion(farad, h, 'gear1', v, iPrev);
    v = (sourceV * g + comp.ieq) / (g + comp.conductance);
    iPrev = g * (sourceV - v);
    if (!Number.isFinite(v)) return { converged: false, residual: Infinity };
  }
  return { converged: Math.abs(v - sourceV) < sourceV * 0.01, residual: Math.abs(sourceV - v) };
}

function rlTransient(henry: number, resistance = 1000, sourceV = 5): { converged: boolean; residual: number } {
  const tau = Math.max(1e-12, henry / resistance);
  const h = Math.max(1e-15, tau / 100);
  let i = 0;
  for (let step = 0; step < 1000; step++) {
    const comp = inductorCompanion(henry, h, 'gear1', i, 0);
    i = (sourceV + comp.resistance * i) / (resistance + comp.resistance);
    if (!Number.isFinite(i)) return { converged: false, residual: Infinity };
  }
  const target = sourceV / resistance;
  return { converged: Math.abs(i - target) < target * 0.01, residual: Math.abs(target - i) };
}

function diodeDc(): { converged: boolean; residual: number; vd: number } {
  const R = 1000;
  const Vs = 5;
  const vt = thermalVoltage(DEFAULT_DIODE.temperatureK);
  const vcrit = diodeVcrit(DEFAULT_DIODE);
  const { x, diagnostics } = newtonSolve([0.5], (v) => {
    const vd = v[0] ?? 0;
    return {
      f: [(Vs - vd) / R - diodeCurrent(vd, DEFAULT_DIODE)],
      jacobian: [[-1 / R - diodeConductance(vd, DEFAULT_DIODE)]]
    };
  }, { limit: (next, prev) => [pnjlim(next[0] ?? 0, prev[0] ?? 0, vt, vcrit)] });
  const vd = x[0] ?? NaN;
  return { converged: diagnostics.converged && vd > 0.3 && vd < 1.0, residual: diagnostics.residual, vd };
}

/** Run DC and transient smoke tests for one bound catalog part. */
export function runSpiceSmokeTest(part: CatalogSpicePart): SpiceSmokeResult {
  const binding = bindingForPart(part);
  const notes: string[] = [];
  if (!binding.supported || binding.value === null) {
    return { slug: part.slug, primitive: binding.primitive, value: binding.value, dcConverged: false, transientConverged: false, residual: Infinity, notes: [binding.reason ?? 'unsupported'] };
  }
  const v = binding.value;
  switch (binding.primitive) {
    case 'R': {
      const dc = dcDivider(v);
      if (dc.residual > 1e-12) notes.push(`divider residual ${dc.residual}`);
      return { slug: part.slug, primitive: 'R', value: v, dcConverged: dc.converged, transientConverged: true, residual: dc.residual, notes };
    }
    case 'V': {
      const dc = dcSource(v);
      return { slug: part.slug, primitive: 'V', value: v, dcConverged: dc.converged, transientConverged: true, residual: dc.residual, notes };
    }
    case 'C': {
      const tr = rcTransient(v);
      return { slug: part.slug, primitive: 'C', value: v, dcConverged: true, transientConverged: tr.converged, residual: tr.residual, notes };
    }
    case 'L': {
      const tr = rlTransient(v);
      return { slug: part.slug, primitive: 'L', value: v, dcConverged: true, transientConverged: tr.converged, residual: tr.residual, notes };
    }
    case 'D': {
      const dc = diodeDc();
      return { slug: part.slug, primitive: 'D', value: v, dcConverged: dc.converged, transientConverged: true, residual: dc.residual, notes: [`vd=${round(dc.vd)}V`] };
    }
    default:
      return { slug: part.slug, primitive: binding.primitive, value: v, dcConverged: false, transientConverged: false, residual: Infinity, notes: ['no smoke test for primitive'] };
  }
}

export interface SpiceSmokeSuite {
  results: SpiceSmokeResult[];
  unsupported: SpiceBinding[];
  allConverged: boolean;
}

/** Sample one supported catalog part per behavior and smoke-test it. */
export function smokeTestCatalogBindings(parts: readonly CatalogSpicePart[], perBehavior = 1): SpiceSmokeSuite {
  const seen = new Map<string, number>();
  const results: SpiceSmokeResult[] = [];
  const unsupported = new Map<string, SpiceBinding>();
  for (const part of parts) {
    const binding = bindingForPart(part);
    if (!binding.supported) {
      if (!unsupported.has(binding.behavior)) unsupported.set(binding.behavior, binding);
      continue;
    }
    const n = seen.get(binding.behavior) ?? 0;
    if (n >= perBehavior) continue;
    seen.set(binding.behavior, n + 1);
    results.push(runSpiceSmokeTest(part));
  }
  return { results, unsupported: [...unsupported.values()], allConverged: results.every((r) => r.dcConverged && r.transientConverged) };
}

/** Parse + bounds-check a SPICE `.model` line before attaching it to a part. */
export function validateModelText(line: string): SpiceValidation & { parsed: ReturnType<typeof parseSpiceModelLine> } {
  const parsed = parseSpiceModelLine(line);
  if (!parsed) return { ok: false, errors: ['not a .model line'], warnings: [], parsed: null };
  return { ...validateSpiceModel(parsed), parsed };
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

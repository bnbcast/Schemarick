/* Schematic annotation, component search/replace & ERC waiver helpers (strict TypeScript, zero deps). */
import type { CircuitInstance } from '../types/schemarick.d.ts';

/** Derive standard IEEE/IEC reference designator prefix from a part slug. */
export function refPrefixForSlug(slug: string): string {
  const s = slug.toLowerCase();
  if (/resistor|pot/.test(s)) return 'R';
  if (/capacitor|cap-/.test(s)) return 'C';
  if (/inductor/.test(s)) return 'L';
  if (/led/.test(s)) return 'LED';
  if (/diode|1n4|schottky|zener/.test(s)) return 'D';
  if (/button|switch/.test(s)) return 'SW';
  if (/battery/.test(s)) return 'BT';
  if (/transistor|mosfet|2n|bc5|irf/.test(s)) return 'Q';
  return 'U';
}

/** Auto-annotate circuit instances sequentially (`R1`, `R2`, `U1`, ...) in top-to-bottom, left-to-right order. */
export function autoAnnotateInstances(instances: CircuitInstance[]): CircuitInstance[] {
  const sorted = instances.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const counts = new Map<string, number>();
  const renamed = new Map<string, string>();
  for (const inst of sorted) {
    const pfx = refPrefixForSlug(inst.slug);
    const n = (counts.get(pfx) || 0) + 1;
    counts.set(pfx, n);
    renamed.set(inst.id, `${pfx}${n}`.toLowerCase());
  }
  return instances.map((inst) => ({ ...inst, k: renamed.get(inst.id) || inst.k }));
}

/** Search circuit instances by refdes (`k`), slug, or numeric/string parameter value. */
export function searchComponents(instances: CircuitInstance[], query: string): CircuitInstance[] {
  const q = query.trim().toLowerCase();
  if (!q) return instances.slice();
  return instances.filter((inst) => {
    if (String(inst.k || '').toLowerCase().includes(q)) return true;
    if (inst.slug.toLowerCase().includes(q)) return true;
    return Object.values(inst.params || {}).some((v) => String(v).toLowerCase().includes(q));
  });
}

/** Bulk find-and-replace a parameter value across matching component instances. */
export function replaceComponentParamValue(
  instances: CircuitInstance[],
  paramKey: string,
  fromVal: unknown,
  toVal: unknown
): { instances: CircuitInstance[]; count: number } {
  let count = 0;
  const next = instances.map((inst) => {
    if (inst.params && inst.params[paramKey] === fromVal) {
      count++;
      return { ...inst, params: { ...inst.params, [paramKey]: toVal } };
    }
    return inst;
  });
  return { instances: next, count };
}

export interface ErcWaiver {
  pattern: string;
  comment: string;
}

/** Manage project-scoped ERC waiver/ignore entries with explanatory comments. */
export class ErcWaiverList {
  private waivers: ErcWaiver[] = [];

  add(pattern: string, comment = ''): void {
    this.waivers.push({ pattern, comment });
  }

  remove(pattern: string): void {
    this.waivers = this.waivers.filter((w) => w.pattern !== pattern);
  }

  isWaived(message: string): boolean {
    return this.waivers.some((w) => message.toLowerCase().includes(w.pattern.toLowerCase()));
  }

  list(): ErcWaiver[] {
    return this.waivers.slice();
  }
}

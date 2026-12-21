/* Safe cross-project paste remapping (hardening 0025).
 *
 * Copying a selection from one project and pasting it into another must never
 * reuse an existing entity id, reference designator, net id or hierarchical
 * sheet id. This module builds one deterministic remap plan, rewrites every
 * internal reference consistently (wire endpoints, net pins, sheet parent /
 * child links) and assigns fresh reference designators (R1 -> R2, U1A -> U2A).
 * The input fragment is never mutated.
 */
import {
  planIdRemap,
  remapReferencesDeep,
  type EntityKind,
  type IdRemapPlan
} from './entity-ids.ts';

export interface ClipboardInstance {
  id: string;
  /** Reference designator (`R1`, `U1A`, ...). */
  k?: string;
  [key: string]: unknown;
}

export interface ClipboardWire {
  id?: string;
  from?: string;
  to?: string;
  net?: string;
  [key: string]: unknown;
}

export interface ClipboardNet {
  id: string;
  name?: string;
  pins?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface ClipboardSheet {
  id: string;
  ref?: string;
  parentId?: string | null;
  childIds?: string[];
  [key: string]: unknown;
}

export interface ClipboardFragment {
  instances?: ClipboardInstance[];
  wires?: ClipboardWire[];
  nets?: ClipboardNet[];
  sheets?: ClipboardSheet[];
  [key: string]: unknown;
}

export interface ClipboardRemapOptions {
  /** Entity ids already present in the destination project. */
  reservedIds?: Iterable<string>;
  /** Reference designators already present in the destination project. */
  reservedDesignators?: Iterable<string>;
  /** Salt for deterministic id generation across independent pastes. */
  seed?: string;
  /** Kind hint for ids that are not already prefixed (`N1` -> net ULID). */
  kindOf?: (id: string) => EntityKind | undefined;
}

export interface DesignatorAssignment {
  index: number;
  oldDesignator: string;
  newDesignator: string;
  remapped: boolean;
}

export interface ClipboardRemapResult {
  fragment: ClipboardFragment;
  idPlan: IdRemapPlan;
  designators: DesignatorAssignment[];
  /** old entity id -> new entity id (references already rewritten in `fragment`). */
  referenceMap: ReadonlyMap<string, string>;
}

export interface ParsedDesignator {
  prefix: string;
  number: number;
  unit: string;
}

/** Split `U12A` into prefix `U`, number 12, unit `A`; `null` for non-designators. */
export function parseDesignator(value: unknown): ParsedDesignator | null {
  if (typeof value !== 'string') return null;
  const match = /^([A-Za-z_]+)(\d+)([A-Za-z]?)$/.exec(value.trim());
  if (!match) return null;
  return { prefix: match[1] ?? '', number: Number(match[2]), unit: match[3] ?? '' };
}

function maxNumberForPrefix(used: ReadonlySet<string>, prefix: string): number {
  let max = 0;
  for (const value of used) {
    const parsed = parseDesignator(value);
    if (parsed && parsed.prefix === prefix) max = Math.max(max, parsed.number);
  }
  return max;
}

/**
 * A designator's base number is shared across units: `U1` occupies `U1A`,
 * `U1B`, ... so pasting a unit of an existing part must advance the number.
 */
function baseNumberUsed(used: ReadonlySet<string>, prefix: string, number: number): boolean {
  for (const value of used) {
    const parsed = parseDesignator(value);
    if (parsed && parsed.prefix === prefix && parsed.number === number) return true;
  }
  return false;
}

/**
 * Assign unique reference designators, preserving prefix and unit letter.
 * Existing designators keep their value; collisions advance to the next free
 * number for that prefix (`R1` -> `R2`, `U1A` -> `U2A`).
 */
export function assignDesignators(
  designators: readonly (string | undefined)[],
  reserved: Iterable<string> = []
): DesignatorAssignment[] {
  const used = new Set(reserved);
  const assignments: DesignatorAssignment[] = [];
  designators.forEach((oldDesignator, index) => {
    if (!oldDesignator) return;
    const parsed = parseDesignator(oldDesignator);
    if (!parsed) {
      assignments.push({ index, oldDesignator, newDesignator: oldDesignator, remapped: false });
      return;
    }
    let candidate = oldDesignator;
    let remapped = false;
    if (used.has(candidate) || baseNumberUsed(used, parsed.prefix, parsed.number)) {
      remapped = true;
      let number = Math.max(parsed.number, maxNumberForPrefix(used, parsed.prefix)) + 1;
      for (;;) {
        candidate = `${parsed.prefix}${number}${parsed.unit}`;
        if (!used.has(candidate) && !baseNumberUsed(used, parsed.prefix, number)) break;
        number += 1;
      }
    }
    used.add(candidate);
    assignments.push({ index, oldDesignator, newDesignator: candidate, remapped });
  });
  return assignments;
}

function collectEntityIds(fragment: ClipboardFragment): string[] {
  const ids: string[] = [];
  for (const instance of fragment.instances ?? []) ids.push(instance.id);
  for (const net of fragment.nets ?? []) ids.push(net.id);
  for (const sheet of fragment.sheets ?? []) ids.push(sheet.id);
  for (const wire of fragment.wires ?? []) if (wire.id) ids.push(wire.id);
  return ids;
}

/** Remap a pasted fragment against the destination project's ids/designators. */
export function remapClipboardFragment(
  fragment: ClipboardFragment,
  options: ClipboardRemapOptions = {}
): ClipboardRemapResult {
  const original = fragment;
  const idPlan = planIdRemap(collectEntityIds(original), {
    reserved: options.reservedIds ?? [],
    ...(options.seed !== undefined ? { seed: options.seed } : {}),
    ...(options.kindOf !== undefined ? { kindOf: options.kindOf } : {})
  });
  const referenceMap = idPlan.referenceMap;
  const remapped = remapReferencesDeep(original, referenceMap);

  const instances = remapped.instances ?? [];
  const designators = assignDesignators(
    instances.map((instance) => instance.k),
    options.reservedDesignators ?? []
  );
  const byIndex = new Map(designators.map((assignment) => [assignment.index, assignment] as const));
  remapped.instances = instances.map((instance, index) => {
    const assignment = byIndex.get(index);
    return assignment ? { ...instance, k: assignment.newDesignator } : instance;
  });

  return { fragment: remapped, idPlan, designators, referenceMap };
}

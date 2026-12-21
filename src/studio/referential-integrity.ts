/* Referential integrity and safe entity lookups (hardening 0023/0024).
 *
 * Every entity reference (wire endpoint -> instance, net pin -> instance,
 * sheet -> child sheet, trace -> net, ...) is modelled explicitly so a single
 * sweep can detect dangling ids, duplicate ids and self references after
 * delete / cut / paste / swap operations. The repair pass only removes
 * references to entities that no longer exist; it never renames or rewires a
 * live entity.
 */
import { InvariantError } from './invariants.ts';

/* ------------------------------------------------------------------ */
/* 0023: guarded lookups                                               */
/* ------------------------------------------------------------------ */

/** Map-backed index that never hands out a dangling entity. */
export class EntityIndex<T extends { id: string }> {
  private readonly byId = new Map<string, T>();

  constructor(items: readonly T[] = []) {
    for (const item of items) this.add(item);
  }

  add(item: T): void {
    if (this.byId.has(item.id)) throw new InvariantError(`Duplicate entity id: ${item.id}`, { id: item.id });
    this.byId.set(item.id, item);
  }

  get(id: string): T | undefined {
    return this.byId.get(id);
  }

  has(id: string): boolean {
    return this.byId.has(id);
  }

  require(id: string, label = 'entity'): T {
    const item = this.byId.get(id);
    if (!item) throw new InvariantError(`Missing ${label}: ${id}`, { id });
    return item;
  }

  ids(): string[] {
    return [...this.byId.keys()];
  }

  values(): T[] {
    return [...this.byId.values()];
  }

  get size(): number {
    return this.byId.size;
  }

  /** Keep only ids that still resolve; useful before restoring a selection. */
  filterExisting(ids: Iterable<string>): string[] {
    const kept: string[] = [];
    for (const id of ids) if (this.byId.has(id)) kept.push(id);
    return kept;
  }

  /** Split items into those whose id resolves and those that dangle. */
  partition<U extends { id: string }>(items: readonly U[]): { kept: U[]; dropped: U[] } {
    const kept: U[] = [];
    const dropped: U[] = [];
    for (const item of items) (this.byId.has(item.id) ? kept : dropped).push(item);
    return { kept, dropped };
  }
}

/* ------------------------------------------------------------------ */
/* 0024: generic reference sweep                                      */
/* ------------------------------------------------------------------ */

export interface IntegrityEntity {
  id: string;
  kind?: string;
}

export interface EntityReference {
  /** Id of the entity that owns the reference. */
  fromId: string;
  /** Field/path name (`a.inst`, `pins[3].inst`, ...). */
  field: string;
  /** Id the field points at. */
  targetId: string;
  /** Optional expected kind of the target. */
  targetKind?: string;
}

export type IntegrityIssueCode =
  | 'duplicate-id'
  | 'missing-id'
  | 'dangling-reference'
  | 'self-reference'
  | 'kind-mismatch';

export interface IntegrityIssue {
  code: IntegrityIssueCode;
  severity: 'error' | 'warning';
  entityId: string;
  message: string;
  field?: string;
  targetId?: string;
}

export interface IntegrityReport {
  ok: boolean;
  issues: IntegrityIssue[];
  checkedEntities: number;
  checkedReferences: number;
}

export interface IntegrityOptions {
  /** Self references are legitimate for e.g. a net tied to itself; default false. */
  allowSelfReference?: boolean;
}

export function checkReferentialIntegrity(
  entities: readonly IntegrityEntity[],
  references: readonly EntityReference[],
  options: IntegrityOptions = {}
): IntegrityReport {
  const issues: IntegrityIssue[] = [];
  const byId = new Map<string, IntegrityEntity>();
  for (const entity of entities) {
    if (!entity.id) {
      issues.push({ code: 'missing-id', severity: 'error', entityId: '', message: 'Entity has an empty id' });
      continue;
    }
    if (byId.has(entity.id)) {
      issues.push({ code: 'duplicate-id', severity: 'error', entityId: entity.id, message: `Duplicate entity id: ${entity.id}` });
      continue;
    }
    byId.set(entity.id, entity);
  }

  for (const ref of references) {
    const owner = byId.get(ref.fromId);
    if (!owner) {
      issues.push({
        code: 'dangling-reference', severity: 'error', entityId: ref.fromId,
        field: ref.field, targetId: ref.targetId,
        message: `${ref.field} belongs to missing entity ${ref.fromId}`
      });
      continue;
    }
    if (!ref.targetId) {
      issues.push({
        code: 'dangling-reference', severity: 'error', entityId: ref.fromId,
        field: ref.field, message: `${ref.field} has an empty target id`
      });
      continue;
    }
    if (ref.targetId === ref.fromId && !options.allowSelfReference) {
      issues.push({
        code: 'self-reference', severity: 'warning', entityId: ref.fromId,
        field: ref.field, targetId: ref.targetId,
        message: `${ref.field} references its own entity ${ref.fromId}`
      });
      continue;
    }
    const target = byId.get(ref.targetId);
    if (!target) {
      issues.push({
        code: 'dangling-reference', severity: 'error', entityId: ref.fromId,
        field: ref.field, targetId: ref.targetId,
        message: `${ref.field} references missing entity ${ref.targetId}`
      });
    } else if (ref.targetKind && target.kind && ref.targetKind !== target.kind) {
      issues.push({
        code: 'kind-mismatch', severity: 'error', entityId: ref.fromId,
        field: ref.field, targetId: ref.targetId,
        message: `${ref.field} expects ${ref.targetKind} but ${ref.targetId} is ${target.kind}`
      });
    }
  }

  return { ok: issues.length === 0, issues, checkedEntities: entities.length, checkedReferences: references.length };
}

/** Drop references whose owner or target no longer exists; returns what was removed. */
export function repairReferences(
  entities: readonly IntegrityEntity[],
  references: readonly EntityReference[]
): { references: EntityReference[]; removed: IntegrityIssue[] } {
  const report = checkReferentialIntegrity(entities, references);
  const removed = report.issues.filter((issue) => issue.code === 'dangling-reference');
  const removedKeys = new Set(removed.map((issue) => `${issue.entityId}|${issue.field}|${issue.targetId ?? ''}`));
  const kept = references.filter((ref) => !removedKeys.has(`${ref.fromId}|${ref.field}|${ref.targetId}`));
  return { references: kept, removed };
}

/* ------------------------------------------------------------------ */
/* Project document adapter                                            */
/* ------------------------------------------------------------------ */

export interface CircuitDocumentLike {
  instances?: ReadonlyArray<{ id: string; k?: string }>;
  wires?: ReadonlyArray<{
    a?: { inst?: string | null; pin?: string };
    b?: { inst?: string | null; pin?: string };
  }>;
  nets?: ReadonlyArray<{ id?: string; name?: string; pins?: ReadonlyArray<{ inst: string; pin?: string }> }>;
  sheets?: ReadonlyArray<{ id: string; parentId?: string | null; childIds?: ReadonlyArray<string> }>;
}

export interface CircuitIntegrityReport extends IntegrityReport {
  /** Wires/nets that reference deleted instances, ready to prune. */
  danglingOwners: string[];
}

function instanceReferences(doc: CircuitDocumentLike): EntityReference[] {
  const refs: EntityReference[] = [];
  (doc.wires ?? []).forEach((wire, index) => {
    for (const side of ['a', 'b'] as const) {
      const endpoint = wire[side];
      if (endpoint?.inst) {
        refs.push({ fromId: `wire:${index}`, field: `${side}.inst`, targetId: endpoint.inst, targetKind: 'component' });
      }
    }
  });
  (doc.nets ?? []).forEach((net, netIndex) => {
    (net.pins ?? []).forEach((pin, pinIndex) => {
      refs.push({ fromId: `net:${net.id ?? net.name ?? netIndex}`, field: `pins[${pinIndex}].inst`, targetId: pin.inst, targetKind: 'component' });
    });
  });
  (doc.sheets ?? []).forEach((sheet) => {
    if (sheet.parentId) refs.push({ fromId: `sheet:${sheet.id}`, field: 'parentId', targetId: `sheet:${sheet.parentId}`, targetKind: 'sheet' });
    (sheet.childIds ?? []).forEach((childId, index) => {
      refs.push({ fromId: `sheet:${sheet.id}`, field: `childIds[${index}]`, targetId: `sheet:${childId}`, targetKind: 'sheet' });
    });
  });
  return refs;
}

/** Sweep a circuit-like document for duplicate ids and dangling wire/net/sheet references. */
export function sweepCircuitReferences(doc: CircuitDocumentLike): CircuitIntegrityReport {
  const entities: IntegrityEntity[] = [
    ...(doc.instances ?? []).map((inst) => ({ id: inst.id, kind: 'component' })),
    ...(doc.nets ?? []).map((net, index) => ({ id: `net:${net.id ?? net.name ?? index}`, kind: 'net' })),
    ...(doc.sheets ?? []).map((sheet) => ({ id: `sheet:${sheet.id}`, kind: 'sheet' })),
    ...(doc.wires ?? []).map((_, index) => ({ id: `wire:${index}`, kind: 'wire' }))
  ];
  const report = checkReferentialIntegrity(entities, instanceReferences(doc), { allowSelfReference: true });
  const danglingOwners = [...new Set(report.issues
    .filter((issue) => issue.code === 'dangling-reference')
    .map((issue) => issue.entityId))];
  return { ...report, danglingOwners };
}

/**
 * Repair pass for delete/cut/paste/swap: removes wires with dangling endpoints
 * and drops net pins that point at deleted instances. Live entities are untouched.
 */
export function repairCircuitReferences(doc: CircuitDocumentLike): {
  document: CircuitDocumentLike;
  report: CircuitIntegrityReport;
  removedWires: number;
  removedNetPins: number;
} {
  const report = sweepCircuitReferences(doc);
  const instanceIds = new Set((doc.instances ?? []).map((inst) => inst.id));
  const wires = (doc.wires ?? []).filter((wire) => {
    const a = wire.a?.inst;
    const b = wire.b?.inst;
    return (!a || instanceIds.has(a)) && (!b || instanceIds.has(b));
  });
  let removedNetPins = 0;
  const nets = (doc.nets ?? []).map((net) => {
    const pins = (net.pins ?? []).filter((pin) => instanceIds.has(pin.inst));
    removedNetPins += (net.pins?.length ?? 0) - pins.length;
    return { ...net, pins };
  });
  return {
    document: { ...doc, wires, nets },
    report,
    removedWires: (doc.wires?.length ?? 0) - wires.length,
    removedNetPins
  };
}

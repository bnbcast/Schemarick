/* Pure project import/merge/paste/edit operations (hardening 0018/0019/0022/0023/0024/0025/0027).
 *
 * These helpers operate on the serialized circuit document shape used by the
 * Studio (`instances[].k` reference designators, wire endpoints pointing at
 * them, optional nets/sheets). Every mutation:
 *   1. validates the document and guards entity lookups (EntityIndex),
 *   2. checks the expected revision and bumps it afterwards,
 *   3. remaps colliding ids/designators deterministically on import/paste,
 *   4. repairs dangling references and reports the integrity sweep,
 *   5. keeps an optional SelectionStore in sync.
 * No DOM or React imports, so the whole pipeline runs in Node tests.
 */
import { assignDesignators, remapClipboardFragment, type DesignatorAssignment } from './clipboard-remap.ts';
import { remapReferencesDeep, type IdRemapPlan } from './entity-ids.ts';
import { EntityIndex } from './referential-integrity.ts';
import { sweepCircuitReferences, type CircuitIntegrityReport } from './referential-integrity.ts';
import { SelectionStore, type SelectionSnapshot } from './selection-state.ts';
import { bumpProjectRevision, checkProjectRevision } from './project-schema.ts';
import { Err, Ok, type Result } from './result.ts';

/* ------------------------------------------------------------------ */
/* Document model                                                      */
/* ------------------------------------------------------------------ */

export interface CircuitInstanceRecord {
  /** Reference designator (`R1`, `U1A`, ...) - the instance identity in a project. */
  k: string;
  slug: string;
  x: number;
  y: number;
  rot?: number;
  scale?: number;
  params?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CircuitWireEndpoint {
  /** Designator of the connected instance; absent for a free wire end. */
  k?: string;
  pin?: string;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

export interface CircuitWireRecord {
  a: CircuitWireEndpoint;
  b: CircuitWireEndpoint;
  color?: string;
  waypoints?: Array<[number, number]>;
  [key: string]: unknown;
}

export interface CircuitNetPin {
  k?: string;
  inst?: string;
  pin?: string;
  [key: string]: unknown;
}

export interface CircuitNetRecord {
  id?: string;
  name?: string;
  pins?: CircuitNetPin[];
  [key: string]: unknown;
}

export interface CircuitSheetRecord {
  id: string;
  ref?: string;
  parentId?: string | null;
  childIds?: string[];
  [key: string]: unknown;
}

export interface CircuitDocumentRecord {
  schema?: string;
  version?: number;
  revision?: number;
  instances: CircuitInstanceRecord[];
  wires?: CircuitWireRecord[];
  nets?: CircuitNetRecord[];
  sheets?: CircuitSheetRecord[];
  [key: string]: unknown;
}

export interface CircuitClipboardFragment {
  instances: CircuitInstanceRecord[];
  wires?: CircuitWireRecord[];
  nets?: CircuitNetRecord[];
  sheets?: CircuitSheetRecord[];
}

export type OperationErrorCode =
  | 'invalid-document'
  | 'duplicate-id'
  | 'missing-entity'
  | 'revision-conflict'
  | 'invalid-designator';

export interface OperationError {
  code: OperationErrorCode;
  message: string;
  context?: Record<string, unknown>;
}

function fail(code: OperationErrorCode, message: string, context?: Record<string, unknown>): OperationError {
  return { code, message, ...(context !== undefined ? { context } : {}) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function stringOr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function normalizeEndpoint(value: unknown): CircuitWireEndpoint {
  if (!isRecord(value)) return {};
  const out: CircuitWireEndpoint = { ...value };
  const k = stringOr(value.k).trim();
  if (k) out.k = k;
  else delete out.k;
  const pin = stringOr(value.pin).trim();
  if (pin) out.pin = pin;
  else delete out.pin;
  const x = finiteNumber(value.x);
  if (x !== undefined) out.x = x;
  else delete out.x;
  const y = finiteNumber(value.y);
  if (y !== undefined) out.y = y;
  else delete out.y;
  return out;
}

/** Validate and normalize an untrusted project document without mutating it. */
export function normalizeCircuitDocument(value: unknown): Result<CircuitDocumentRecord, OperationError> {
  if (!isRecord(value)) return Err(fail('invalid-document', 'Project document must be an object.'));
  if (!Array.isArray(value.instances)) return Err(fail('invalid-document', 'Project document is missing an instances array.'));
  const instances: CircuitInstanceRecord[] = [];
  const seen = new Set<string>();
  for (const [index, raw] of value.instances.entries()) {
    if (!isRecord(raw)) return Err(fail('invalid-document', `instances[${index}] is not an object.`));
    const k = stringOr(raw.k).trim();
    if (!k) return Err(fail('invalid-document', `instances[${index}] has no reference designator.`));
    if (seen.has(k)) return Err(fail('duplicate-id', `Duplicate instance designator "${k}" at index ${index}.`, { id: k, index }));
    seen.add(k);
    instances.push({
      ...raw,
      k,
      slug: stringOr(raw.slug),
      x: finiteNumber(raw.x) ?? 0,
      y: finiteNumber(raw.y) ?? 0,
      ...(finiteNumber(raw.rot) !== undefined ? { rot: finiteNumber(raw.rot) as number } : {}),
      ...(finiteNumber(raw.scale) !== undefined ? { scale: finiteNumber(raw.scale) as number } : {}),
      ...(isRecord(raw.params) ? { params: raw.params } : {})
    });
  }
  const wires: CircuitWireRecord[] = [];
  if (value.wires !== undefined) {
    if (!Array.isArray(value.wires)) return Err(fail('invalid-document', 'wires must be an array.'));
    for (const [index, raw] of value.wires.entries()) {
      if (!isRecord(raw)) return Err(fail('invalid-document', `wires[${index}] is not an object.`));
      wires.push({
        ...raw,
        a: normalizeEndpoint(raw.a),
        b: normalizeEndpoint(raw.b),
        ...(typeof raw.color === 'string' ? { color: raw.color } : {}),
        ...(Array.isArray(raw.waypoints)
          ? { waypoints: raw.waypoints.filter((point): point is [number, number] => Array.isArray(point) && typeof point[0] === 'number' && typeof point[1] === 'number') }
          : {})
      });
    }
  }
  const nets: CircuitNetRecord[] = [];
  if (value.nets !== undefined) {
    if (!Array.isArray(value.nets)) return Err(fail('invalid-document', 'nets must be an array.'));
    for (const raw of value.nets) {
      if (!isRecord(raw)) continue;
      nets.push({
        ...raw,
        ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
        ...(typeof raw.name === 'string' ? { name: raw.name } : {}),
        ...(Array.isArray(raw.pins)
          ? {
              pins: raw.pins.filter(isRecord).map((pin) => ({
                ...pin,
                ...(typeof pin.k === 'string' ? { k: pin.k } : {}),
                ...(typeof pin.inst === 'string' ? { inst: pin.inst } : {}),
                ...(typeof pin.pin === 'string' ? { pin: pin.pin } : {})
              }))
            }
          : {})
      });
    }
  }
  const sheets: CircuitSheetRecord[] = [];
  if (value.sheets !== undefined) {
    if (!Array.isArray(value.sheets)) return Err(fail('invalid-document', 'sheets must be an array.'));
    for (const raw of value.sheets) {
      if (!isRecord(raw)) continue;
      const id = stringOr(raw.id).trim();
      if (!id) continue;
      sheets.push({
        ...raw,
        id,
        ...(typeof raw.ref === 'string' ? { ref: raw.ref } : {}),
        ...(typeof raw.parentId === 'string' ? { parentId: raw.parentId } : raw.parentId === null ? { parentId: null } : {}),
        ...(Array.isArray(raw.childIds) ? { childIds: raw.childIds.filter((child): child is string => typeof child === 'string') } : {})
      });
    }
  }
  return Ok({
    ...value,
    instances,
    ...(value.wires !== undefined ? { wires } : {}),
    ...(value.nets !== undefined ? { nets } : {}),
    ...(value.sheets !== undefined ? { sheets } : {})
  });
}

/** All instance designators in the document, in order. */
export function instanceDesignators(doc: CircuitDocumentRecord): string[] {
  return doc.instances.map((instance) => instance.k);
}

function netIds(doc: CircuitDocumentRecord): string[] {
  const ids: string[] = [];
  (doc.nets ?? []).forEach((net, index) => ids.push(net.id ?? net.name ?? `net-${index}`));
  return ids;
}

function sheetIds(doc: CircuitDocumentRecord): string[] {
  return (doc.sheets ?? []).map((sheet) => sheet.id).filter((id) => id.length > 0);
}

/* ------------------------------------------------------------------ */
/* Integrity sweep + repair                                            */
/* ------------------------------------------------------------------ */

/** Referential-integrity sweep over the serialized document (designators as ids). */
export function circuitIntegrityReport(doc: CircuitDocumentRecord): CircuitIntegrityReport {
  return sweepCircuitReferences({
    instances: doc.instances.map((instance) => ({ id: instance.k, k: instance.k })),
    wires: (doc.wires ?? []).map((wire) => ({
      a: { inst: wire.a.k ?? null, ...(wire.a.pin !== undefined ? { pin: wire.a.pin } : {}) },
      b: { inst: wire.b.k ?? null, ...(wire.b.pin !== undefined ? { pin: wire.b.pin } : {}) }
    })),
    nets: (doc.nets ?? []).map((net, index) => ({
      id: net.id ?? net.name ?? `net-${index}`,
      pins: (net.pins ?? []).map((pin) => ({ inst: pin.k ?? pin.inst ?? '', ...(pin.pin !== undefined ? { pin: pin.pin } : {}) }))
    })),
    sheets: doc.sheets ?? []
  });
}

export interface RepairOutcome {
  document: CircuitDocumentRecord;
  report: CircuitIntegrityReport;
  removedWires: number;
  removedNetPins: number;
}

/** Drop wires/pins that reference deleted instances; live entities are untouched. */
export function repairCircuitDocument(doc: CircuitDocumentRecord): RepairOutcome {
  const byDesignator = new Map<string, CircuitInstanceRecord>();
  for (const instance of doc.instances) if (!byDesignator.has(instance.k)) byDesignator.set(instance.k, instance);
  const wires = (doc.wires ?? []).filter((wire) => {
    const a = wire.a.k;
    const b = wire.b.k;
    return (!a || byDesignator.has(a)) && (!b || byDesignator.has(b));
  });
  let removedNetPins = 0;
  const nets = (doc.nets ?? []).map((net) => {
    const pins = (net.pins ?? []).filter((pin) => {
      const id = pin.k ?? pin.inst;
      return !id || byDesignator.has(id);
    });
    removedNetPins += (net.pins?.length ?? 0) - pins.length;
    return { ...net, pins };
  });
  const next: CircuitDocumentRecord = {
    ...doc,
    ...(doc.wires !== undefined ? { wires } : {}),
    ...(doc.nets !== undefined ? { nets } : {})
  };
  return {
    document: next,
    report: circuitIntegrityReport(next),
    removedWires: (doc.wires?.length ?? 0) - wires.length,
    removedNetPins
  };
}

/* ------------------------------------------------------------------ */
/* Shared mutation plumbing                                            */
/* ------------------------------------------------------------------ */

export interface MutationOptions {
  /** Reject the operation when the document revision moved underneath the caller. */
  expectedRevision?: number;
  /** ISO timestamp recorded with the new revision. */
  updatedAt?: string;
  /** Writer/tab id recorded with the new revision. */
  writerId?: string;
  /** Selection store kept in sync with the mutation. */
  selection?: SelectionStore;
}

export interface MutationResult {
  document: CircuitDocumentRecord;
  integrity: CircuitIntegrityReport;
  revision: number;
  selection: SelectionSnapshot | null;
  removedWires: number;
  removedNetPins: number;
}

function checkRevision(doc: CircuitDocumentRecord, options: MutationOptions): OperationError | null {
  if (options.expectedRevision === undefined) return null;
  const check = checkProjectRevision(doc, options.expectedRevision);
  return check.ok ? null : fail('revision-conflict', check.message, { expected: check.expected, actual: check.actual, code: check.code });
}

function finishMutation(
  doc: CircuitDocumentRecord,
  repair: RepairOutcome,
  options: MutationOptions,
  selectionUpdate?: (selection: SelectionStore) => void
): MutationResult {
  // bumpProjectRevision is schema-agnostic; the circuit shape is preserved.
  const revisioned = bumpProjectRevision(repair.document, {
    ...(options.updatedAt !== undefined ? { updatedAt: options.updatedAt } : {}),
    ...(options.writerId !== undefined ? { writerId: options.writerId } : {})
  }) as CircuitDocumentRecord;
  let selection: SelectionSnapshot | null = null;
  if (options.selection) {
    if (selectionUpdate) selectionUpdate(options.selection);
    options.selection.prune(instanceDesignators(revisioned));
    selection = options.selection.get();
  }
  return {
    document: revisioned,
    integrity: repair.report,
    revision: typeof revisioned.revision === 'number' ? revisioned.revision : 0,
    selection,
    removedWires: repair.removedWires,
    removedNetPins: repair.removedNetPins
  };
}

interface IndexedInstance {
  id: string;
  instance: CircuitInstanceRecord;
}

function indexInstances(doc: CircuitDocumentRecord): Result<EntityIndex<IndexedInstance>, OperationError> {
  try {
    return Ok(new EntityIndex(doc.instances.map((instance) => ({ id: instance.k, instance }))));
  } catch (error) {
    return Err(fail('duplicate-id', error instanceof Error ? error.message : String(error)));
  }
}

function requireInstances(index: EntityIndex<IndexedInstance>, designators: readonly string[]): Result<CircuitInstanceRecord[], OperationError> {
  const out: CircuitInstanceRecord[] = [];
  for (const designator of designators) {
    try {
      out.push(index.require(designator, 'component').instance);
    } catch (error) {
      return Err(fail('missing-entity', error instanceof Error ? error.message : String(error), { id: designator }));
    }
  }
  return Ok(out);
}

/* ------------------------------------------------------------------ */
/* Import / merge / paste (0018, 0019, 0025)                           */
/* ------------------------------------------------------------------ */

export interface MergeOptions extends MutationOptions {
  /** Salt for deterministic id generation. */
  seed?: string;
  /** Designators reserved in addition to the target document's. */
  reservedDesignators?: Iterable<string>;
}

export interface MergeReport {
  /** Designators that collided and were remapped, in input order. */
  duplicateDesignators: string[];
  designators: DesignatorAssignment[];
  entityIds: IdRemapPlan;
  integrity: CircuitIntegrityReport;
  revision: number;
  pastedDesignators: string[];
}

export interface MergeResult extends MutationResult {
  report: MergeReport;
}

function fragmentFromDocument(doc: CircuitDocumentRecord): CircuitClipboardFragment {
  return {
    instances: doc.instances,
    ...(doc.wires !== undefined ? { wires: doc.wires } : {}),
    ...(doc.nets !== undefined ? { nets: doc.nets } : {}),
    ...(doc.sheets !== undefined ? { sheets: doc.sheets } : {})
  };
}

/**
 * Merge/paste an incoming document or clipboard fragment into a target.
 * Colliding designators, net ids, sheet ids and wire ids are remapped
 * deterministically; references inside the fragment follow their entity.
 */
export function mergeCircuitDocuments(
  targetInput: unknown,
  incomingInput: unknown,
  options: MergeOptions = {}
): Result<MergeResult, OperationError> {
  const target = normalizeCircuitDocument(targetInput);
  if (!target.ok) return target;
  const incoming = normalizeCircuitDocument(incomingInput);
  if (!incoming.ok) return incoming;
  const revisionError = checkRevision(target.value, options);
  if (revisionError) return Err(revisionError);

  const reservedIds = [
    ...instanceDesignators(target.value),
    ...netIds(target.value),
    ...sheetIds(target.value),
    ...(target.value.wires ?? []).map((wire) => wire.id).filter((id): id is string => typeof id === 'string')
  ];
  const reservedDesignators = [...instanceDesignators(target.value), ...(options.reservedDesignators ?? [])];

  // 1) Reference designators are their own namespace (R1 -> R2), remapped by
  //    the designator engine and applied to every k/inst reference.
  const designatorAssignments = assignDesignators(
    incoming.value.instances.map((instance) => instance.k),
    reservedDesignators
  );
  const designatorMap = new Map<string, string>();
  for (const assignment of designatorAssignments) {
    if (!designatorMap.has(assignment.oldDesignator)) designatorMap.set(assignment.oldDesignator, assignment.newDesignator);
  }
  const designatorRemapped = remapReferencesDeep(fragmentFromDocument(incoming.value), designatorMap);

  // 2) Net/sheet/wire entity ids go through the generic clipboard remapper so
  //    internal references (sheet parent/child, wire net) follow their entity.
  const netIdSet = new Set(netIds(incoming.value));
  const sheetIdSet = new Set(sheetIds(incoming.value));
  const wireIdSet = new Set((incoming.value.wires ?? []).map((wire) => wire.id).filter((id): id is string => typeof id === 'string'));
  const kindOf = (id: string): 'net' | 'sheet' | 'wire' | undefined =>
    netIdSet.has(id) ? 'net' : sheetIdSet.has(id) ? 'sheet' : wireIdSet.has(id) ? 'wire' : undefined;
  const generic = {
    ...(designatorRemapped.wires !== undefined ? { wires: designatorRemapped.wires } : {}),
    ...(designatorRemapped.nets !== undefined
      ? { nets: designatorRemapped.nets.map((net, index) => ({ ...net, id: net.id ?? net.name ?? `net-${index}` })) }
      : {}),
    ...(designatorRemapped.sheets !== undefined ? { sheets: designatorRemapped.sheets } : {})
  };
  const remapped = remapClipboardFragment(generic, {
    reservedIds,
    seed: options.seed ?? 'project-merge',
    kindOf
  });

  const remappedInstances: CircuitInstanceRecord[] = (designatorRemapped.instances ?? []).map((instance, index) => ({
    ...instance,
    k: designatorAssignments[index]?.newDesignator ?? instance.k
  }));
  const remappedWires = (remapped.fragment.wires ?? []) as CircuitWireRecord[];
  const remappedNets = (remapped.fragment.nets ?? []) as CircuitNetRecord[];
  const remappedSheets = (remapped.fragment.sheets ?? []) as CircuitSheetRecord[];

  const merged: CircuitDocumentRecord = {
    ...target.value,
    instances: [...target.value.instances, ...remappedInstances],
    wires: [...(target.value.wires ?? []), ...remappedWires],
    nets: [...(target.value.nets ?? []), ...remappedNets],
    sheets: [...(target.value.sheets ?? []), ...remappedSheets]
  };
  const repair = repairCircuitDocument(merged);
  const pastedDesignators = remappedInstances.map((instance) => instance.k);
  const mutation = finishMutation(target.value, repair, options, (selection) => {
    selection.selectMany(pastedDesignators, { additive: true });
  });
  return Ok({
    ...mutation,
    report: {
      duplicateDesignators: designatorAssignments.filter((entry) => entry.remapped).map((entry) => entry.oldDesignator),
      designators: designatorAssignments,
      entityIds: remapped.idPlan,
      integrity: mutation.integrity,
      revision: mutation.revision,
      pastedDesignators
    }
  });
}

/** Paste a previously cut/copied fragment (alias with clipboard naming). */
export function pasteCircuitFragment(
  target: unknown,
  fragment: CircuitClipboardFragment,
  options: MergeOptions = {}
): Result<MergeResult, OperationError> {
  return mergeCircuitDocuments(target, fragment, options);
}

/* ------------------------------------------------------------------ */
/* Delete / cut (0023, 0024)                                           */
/* ------------------------------------------------------------------ */

export interface DeleteResult extends MutationResult {
  deleted: string[];
}

/** Delete instances and every wire/net pin that referenced them. */
export function deleteCircuitInstances(
  input: unknown,
  designators: readonly string[],
  options: MutationOptions = {}
): Result<DeleteResult, OperationError> {
  const doc = normalizeCircuitDocument(input);
  if (!doc.ok) return doc;
  const revisionError = checkRevision(doc.value, options);
  if (revisionError) return Err(revisionError);
  const index = indexInstances(doc.value);
  if (!index.ok) return index;
  const required = requireInstances(index.value, designators);
  if (!required.ok) return required;
  const deleted = new Set(required.value.map((instance) => instance.k));
  if (deleted.size === 0) return Err(fail('invalid-designator', 'No instances selected for delete.'));

  const remaining: CircuitDocumentRecord = {
    ...doc.value,
    instances: doc.value.instances.filter((instance) => !deleted.has(instance.k)),
    wires: (doc.value.wires ?? []).filter((wire) => !(wire.a.k && deleted.has(wire.a.k)) && !(wire.b.k && deleted.has(wire.b.k))),
    nets: (doc.value.nets ?? []).map((net) => ({
      ...net,
      pins: (net.pins ?? []).filter((pin) => {
        const id = pin.k ?? pin.inst;
        return !id || !deleted.has(id);
      })
    }))
  };
  const repair = repairCircuitDocument(remaining);
  const mutation = finishMutation(doc.value, repair, options, (selection) => {
    for (const id of deleted) selection.deselect(id);
  });
  return Ok({ ...mutation, deleted: [...deleted] });
}

export interface CutResult extends DeleteResult {
  clipboard: CircuitClipboardFragment;
}

/** Cut = copy the internal wiring to a fragment, then delete. */
export function cutCircuitInstances(
  input: unknown,
  designators: readonly string[],
  options: MutationOptions = {}
): Result<CutResult, OperationError> {
  const doc = normalizeCircuitDocument(input);
  if (!doc.ok) return doc;
  const index = indexInstances(doc.value);
  if (!index.ok) return index;
  const required = requireInstances(index.value, designators);
  if (!required.ok) return required;
  const cut = new Set(required.value.map((instance) => instance.k));
  const clipboard: CircuitClipboardFragment = {
    instances: required.value.map((instance) => ({ ...instance })),
    wires: (doc.value.wires ?? [])
      .filter((wire) => {
        const a = wire.a.k;
        const b = wire.b.k;
        return (!a || cut.has(a)) && (!b || cut.has(b));
      })
      .map((wire) => ({ ...wire, a: { ...wire.a }, b: { ...wire.b } })),
    nets: (doc.value.nets ?? [])
      .filter((net) => (net.pins ?? []).some((pin) => cut.has(pin.k ?? pin.inst ?? '')))
      .map((net) => ({ ...net, pins: (net.pins ?? []).filter((pin) => cut.has(pin.k ?? pin.inst ?? '')).map((pin) => ({ ...pin })) }))
  };
  const deleted = deleteCircuitInstances(doc.value, [...cut], options);
  if (!deleted.ok) return deleted;
  return Ok({ ...deleted.value, clipboard });
}

/* ------------------------------------------------------------------ */
/* Swap / replace one instance                                         */
/* ------------------------------------------------------------------ */

export interface SwapOptions extends MutationOptions {
  /** Keep the old designator when the replacement has none. */
  keepDesignatorOnConflict?: boolean;
}

/** Replace an instance, remapping every wire/net reference to its new designator. */
export function swapCircuitInstance(
  input: unknown,
  designator: string,
  replacement: CircuitInstanceRecord,
  options: SwapOptions = {}
): Result<MutationResult, OperationError> {
  const doc = normalizeCircuitDocument(input);
  if (!doc.ok) return doc;
  const revisionError = checkRevision(doc.value, options);
  if (revisionError) return Err(revisionError);
  const index = indexInstances(doc.value);
  if (!index.ok) return index;
  const current = requireInstances(index.value, [designator]);
  if (!current.ok) return current;
  if (!replacement.k) return Err(fail('invalid-designator', 'Replacement instance needs a reference designator.'));

  const reserved = new Set(instanceDesignators(doc.value).filter((id) => id !== designator));
  const [assignment] = assignDesignators([replacement.k], reserved);
  const nextDesignator = assignment?.newDesignator ?? replacement.k;
  const nextInstances = doc.value.instances.map((instance) =>
    instance.k === designator ? { ...replacement, k: nextDesignator } : instance
  );
  const remap = (value: string): string => (value === designator ? nextDesignator : value);
  const nextWires = (doc.value.wires ?? []).map((wire) => ({
    ...wire,
    a: { ...wire.a, ...(wire.a.k !== undefined ? { k: remap(wire.a.k) } : {}) },
    b: { ...wire.b, ...(wire.b.k !== undefined ? { k: remap(wire.b.k) } : {}) }
  }));
  const nextNets = (doc.value.nets ?? []).map((net) => ({
    ...net,
    pins: (net.pins ?? []).map((pin) => ({
      ...pin,
      ...(pin.k !== undefined ? { k: remap(pin.k) } : {}),
      ...(pin.inst !== undefined ? { inst: remap(pin.inst) } : {})
    }))
  }));
  const repair = repairCircuitDocument({ ...doc.value, instances: nextInstances, wires: nextWires, nets: nextNets });
  const mutation = finishMutation(doc.value, repair, options, (selection) => {
    if (selection.isSelected(designator)) {
      selection.deselect(designator);
      selection.select(nextDesignator, { additive: true });
    }
  });
  return Ok(mutation);
}

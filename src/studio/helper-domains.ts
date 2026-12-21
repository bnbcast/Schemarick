/* Ownership registry for the Studio helper modules (hardening 0017/0048).
 *
 * The helper surface grew organically (`helpers.ts` was a grab bag, several PCB
 * modules re-implemented clamp/canonical JSON). This registry assigns every
 * shared helper module to exactly one domain and is enforced by
 * tests/domain1-helper-domains.test.ts:
 *   - one owner per module, no domainless duplicates,
 *   - the three historically overlapping modules have distinct domains,
 *   - canonical JSON and clamp are implemented only in their owning module.
 */

export type HelperDomain =
  | 'shared-format'
  | 'pcb-ui-controls'
  | 'sketch-runtime'
  | 'serialization'
  | 'numeric'
  | 'memoization'
  | 'selection'
  | 'dialog'
  | 'async'
  | 'entity-ids'
  | 'referential-integrity'
  | 'project-operations'
  | 'project-schema'
  | 'history'
  | 'feature-flags'
  | 'capabilities'
  | 'startup'
  | 'lifecycle'
  | 'import-graph'
  | 'module-ownership'
  | 'result'
  | 'errors'
  | 'invariants'
  | 'clipboard'
  | 'derived-selectors'
  | 'tool-state';

export interface HelperModuleOwnership {
  /** File name inside src/studio. */
  module: string;
  domain: HelperDomain;
  purpose: string;
}

export const HELPER_MODULE_OWNERS: readonly HelperModuleOwnership[] = Object.freeze([
  { module: 'helpers.ts', domain: 'shared-format', purpose: 'Cross-view formatting/export/clipboard text helpers (barrel over the domain modules).' },
  { module: 'pcb-ui-helpers.ts', domain: 'pcb-ui-controls', purpose: 'PCB interactive controls: switches, pots, joystick, trace locks.' },
  { module: 'sketch-utils.ts', domain: 'sketch-runtime', purpose: 'Sketch console, table formatting and frame profiling.' },
  { module: 'canonical-json.ts', domain: 'serialization', purpose: 'The single deterministic JSON serializer.' },
  { module: 'numeric.ts', domain: 'numeric', purpose: 'The single clamp/lerp/round implementation.' },
  { module: 'memo-selectors.ts', domain: 'memoization', purpose: 'Structural-key LRU memoization.' },
  { module: 'selection-state.ts', domain: 'selection', purpose: 'Selection/hover/highlight/locked store.' },
  { module: 'dialog-stack.ts', domain: 'dialog', purpose: 'Dialog stack + draft isolation.' },
  { module: 'async-guard.ts', domain: 'async', purpose: 'Abort scopes, timeouts and stale-result guards.' },
  { module: 'entity-ids.ts', domain: 'entity-ids', purpose: 'ULID entity ids, collision detection and deterministic remap.' },
  { module: 'referential-integrity.ts', domain: 'referential-integrity', purpose: 'Entity index and reference sweeps/repairs.' },
  { module: 'project-operations.ts', domain: 'project-operations', purpose: 'Import/merge/paste/delete/cut/swap pipeline.' },
  { module: 'project-schema.ts', domain: 'project-schema', purpose: 'Project schema migrations, round-trip and revisions.' },
  { module: 'history.ts', domain: 'history', purpose: 'Undo/redo snapshots, transactions and linked-view history.' },
  { module: 'feature-flags.ts', domain: 'feature-flags', purpose: 'Typed flag registry with persistence.' },
  { module: 'browser-capabilities.ts', domain: 'capabilities', purpose: 'Optional browser API detection + degradation plan.' },
  { module: 'startup-sequence.ts', domain: 'startup', purpose: 'Deterministic startup steps with progress/timeout recovery.' },
  { module: 'lifecycle.ts', domain: 'lifecycle', purpose: 'Mount/suspend/resume/dispose contract and registry.' },
  { module: 'import-graph.ts', domain: 'import-graph', purpose: 'Import parsing, cycle detection and layer audits.' },
  { module: 'module-ownership.ts', domain: 'module-ownership', purpose: 'Batch-module ownership boundaries.' },
  { module: 'result.ts', domain: 'result', purpose: 'Result/Option primitives.' },
  { module: 'errors.ts', domain: 'errors', purpose: 'Typed error base + categorization/reporting.' },
  { module: 'invariants.ts', domain: 'invariants', purpose: 'Invariant assertions and aggregated reports.' },
  { module: 'clipboard-remap.ts', domain: 'clipboard', purpose: 'Cross-project paste id/designator remapping.' },
  { module: 'derived-selectors.ts', domain: 'derived-selectors', purpose: 'Memoized BOM/ratsnest/DRC summary selectors.' },
  { module: 'tool-state-machine.ts', domain: 'tool-state', purpose: 'Explicit state machines for multi-step interactive tools.' }
]);

export interface HelperOwnershipProblem {
  code: 'duplicate-owner' | 'missing-module' | 'unowned-module' | 'overlapping-export';
  module: string;
  detail: string;
}

/** Module -> domain lookup. */
export function helperDomainOf(module: string): HelperDomain | undefined {
  return HELPER_MODULE_OWNERS.find((owner) => owner.module === module)?.domain;
}

/** Validate the registry against the modules that exist on disk. */
export function validateHelperOwnership(existingModules: readonly string[]): HelperOwnershipProblem[] {
  const problems: HelperOwnershipProblem[] = [];
  const owners = new Map<string, HelperModuleOwnership>();
  for (const owner of HELPER_MODULE_OWNERS) {
    if (owners.has(owner.module)) {
      problems.push({ code: 'duplicate-owner', module: owner.module, detail: `${owner.module} is registered more than once` });
      continue;
    }
    owners.set(owner.module, owner);
    if (!existingModules.includes(owner.module)) {
      problems.push({ code: 'missing-module', module: owner.module, detail: `${owner.module} is registered but does not exist` });
    }
  }
  return problems;
}

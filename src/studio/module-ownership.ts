/* Module ownership registry for the batch* aggregation files (hardening 0048).
 *
 * The `batch*-extras.ts` modules were created by roadmap batches, not by
 * domain, which made it unclear who owns a change. This registry assigns every
 * batch module to exactly one named domain and forbids direct imports from
 * anywhere except the aggregation point (`roadmap-integration.ts`) and tests.
 * A Node test reads the real directory and enforces both rules. The human
 * explanation lives in docs/guides/MODULE-OWNERSHIP.md.
 */

export type StudioDomain =
  | 'eda'
  | 'parts-simulation'
  | 'viewer-3d'
  | 'collab-webgl'
  | 'bridge-ide'
  | 'libraries-gallery'
  | 'platform-performance';

export interface BatchModuleOwner {
  /** File name inside src/studio. */
  module: string;
  domain: StudioDomain;
  description: string;
}

export const BATCH_MODULE_OWNERS: readonly BatchModuleOwner[] = Object.freeze([
  { module: 'batch1-eda-extras.ts', domain: 'eda', description: 'Schematic/PCB EDA helpers from batch 1.' },
  { module: 'batch2-parts-sim-extras.ts', domain: 'parts-simulation', description: 'Parts catalog and simulation helpers from batch 2.' },
  { module: 'batch3-viewer3d-extras.ts', domain: 'viewer-3d', description: '3D viewer helpers from batch 3.' },
  { module: 'batch4-collab-webgl-extras.ts', domain: 'collab-webgl', description: 'Collaboration and WebGL/WebGPU helpers from batch 4.' },
  { module: 'batch5-bridge-ide-extras.ts', domain: 'bridge-ide', description: 'Hardware bridge and IDE helpers from batch 5.' },
  { module: 'batch6-libs-gallery-extras.ts', domain: 'libraries-gallery', description: 'Library and gallery helpers from batch 6.' },
  { module: 'batch7-platform-perf-extras.ts', domain: 'platform-performance', description: 'Platform and performance helpers from batch 7.' }
]);

/** The only production module allowed to import batch modules directly. */
export const BATCH_AGGREGATOR = 'src/studio/roadmap-integration.ts';

export interface OwnershipProblem {
  code: 'unowned-module' | 'missing-module' | 'duplicate-owner' | 'illegal-importer';
  module: string;
  detail: string;
}

/** Validate the registry against the modules that actually exist in src/studio. */
export function validateModuleOwnership(
  existingModules: readonly string[],
  importers: ReadonlyMap<string, readonly string[]> = new Map()
): OwnershipProblem[] {
  const problems: OwnershipProblem[] = [];
  const owners = new Map<string, BatchModuleOwner>();
  for (const owner of BATCH_MODULE_OWNERS) {
    if (owners.has(owner.module)) {
      problems.push({ code: 'duplicate-owner', module: owner.module, detail: `${owner.module} is owned more than once` });
      continue;
    }
    owners.set(owner.module, owner);
  }
  const batchFiles = existingModules.filter((module) => /^batch.*-extras\.ts$/.test(module));
  for (const module of batchFiles) {
    if (!owners.has(module)) problems.push({ code: 'unowned-module', module, detail: `${module} has no domain owner` });
  }
  for (const module of owners.keys()) {
    if (!batchFiles.includes(module)) problems.push({ code: 'missing-module', module, detail: `${module} is registered but does not exist` });
  }
  for (const [module, from] of importers) {
    if (!owners.has(module)) continue;
    for (const importer of from) {
      const allowed = importer === BATCH_AGGREGATOR || /(^|\/)tests\//.test(importer);
      if (!allowed) {
        problems.push({ code: 'illegal-importer', module, detail: `${importer} imports ${module} directly; go through ${BATCH_AGGREGATOR}` });
      }
    }
  }
  return problems;
}

/** Module -> domain lookup for a batch file. */
export function domainOfBatchModule(module: string): StudioDomain | undefined {
  return BATCH_MODULE_OWNERS.find((owner) => owner.module === module)?.domain;
}

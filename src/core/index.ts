/* Typed TypeScript facade over src/core/{logic,learn,data}.js so app code gets strict types
 * while Node CommonJS tests and build scripts continue to require() the UMD modules cleanly.
 */
import './logic.ts';
import './learn.ts';
import './data.ts';
import type { SchemarickLogicApi } from './logic-types.ts';
import type { LearnConcept, LearnTrack, SchemarickLearnApi } from './learn-types.ts';
import type { CatalogEntry, SchemarickDataApi } from './data-types.ts';

type GlobalCoreHost = typeof globalThis & {
  SchemarickLogic?: SchemarickLogicApi;
  SCHEMARICK_LEARN?: SchemarickLearnApi;
  SCHEMARICK_DATA?: SchemarickDataApi;
};

const host = globalThis as GlobalCoreHost;

export function getLogicCore(): SchemarickLogicApi {
  if (!host.SchemarickLogic) {
    throw new Error('SchemarickLogic core module failed to initialize.');
  }
  return host.SchemarickLogic;
}

export function getLearnCore(): SchemarickLearnApi {
  if (!host.SCHEMARICK_LEARN) {
    throw new Error('SCHEMARICK_LEARN core module failed to initialize.');
  }
  return host.SCHEMARICK_LEARN;
}

export function getDataCore(): SchemarickDataApi {
  if (!host.SCHEMARICK_DATA) {
    throw new Error('SCHEMARICK_DATA core module failed to initialize.');
  }
  return host.SCHEMARICK_DATA;
}

export function getConceptById(id: string): LearnConcept | undefined {
  return getLearnCore().byId(id);
}

export function getTrackById(id: string): LearnTrack | undefined {
  return getLearnCore().TRACKS.find((t) => t.id === id);
}

export function getPartBySlug(slug: string): CatalogEntry | undefined {
  return getDataCore().bySlugCore(slug);
}

export function getCorePartsByCategory(category: string): CatalogEntry[] {
  return getDataCore().CORE.filter((p) => p.cat === category);
}

export type { SchemarickLogicApi, SchemarickLearnApi, LearnConcept, LearnTrack, SchemarickDataApi, CatalogEntry };

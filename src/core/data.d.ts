/* Type definitions for src/core/data.js (catalog core articles, presets, projects & categories). */

export interface CatalogEntry {
  slug: string;
  name: string;
  cat: string;
  pins?: Array<{ id?: string; name?: string; role?: string; [key: string]: unknown }>;
  datasheet?: string;
  [key: string]: unknown;
}

export interface StudioPreset {
  id: string;
  name?: string;
  parts?: Array<Record<string, unknown>>;
  wires?: Array<Record<string, unknown>>;
  code?: string;
  [key: string]: unknown;
}

export interface SchemarickDataApi {
  readonly CORE: readonly CatalogEntry[];
  readonly CORE_SLUGS: Readonly<Record<string, CatalogEntry>> | readonly string[];
  bySlugCore: ((slug: string) => CatalogEntry | undefined) & Record<string, CatalogEntry>;
  generateCatalog(): CatalogEntry[];
  bySlugAll(list?: CatalogEntry[]): Record<string, CatalogEntry>;
  readonly PRESETS: readonly StudioPreset[];
  readonly PROJECTS: readonly Record<string, unknown>[];
  readonly CATEGORIES: readonly string[];
  dk: (q: string) => string;
  [key: string]: unknown;
}

declare const SchemarickData: SchemarickDataApi;
export default SchemarickData;

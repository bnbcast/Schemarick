/* Round-trip fidelity for KiCad <-> Schemarick <-> KiCad (0476).
 *
 * Schemarick represents a KiCad document as the lossless S-expression tree
 * plus extracted metadata (KicadDocument). A round trip is: parse -> serialize
 * -> parse again, then compare every preserved facet: tree structure, UUIDs,
 * layer mappings, net codes, custom properties, text blocks and vendor
 * extension nodes. Used by the 25-board open-source corpus test.
 * Strict TS, zero deps.
 */

import {
  parseKicadDocument,
  serializeKicadDocument,
  sexpTreesEqual,
  type KicadDocument,
  type KicadFileKind,
  type SexpNode
} from './interop-sexpr.ts';

export interface RoundTripFacets {
  rootCountEqual: boolean;
  treesEqual: boolean;
  netCodesEqual: boolean;
  layersEqual: boolean;
  uuidsEqual: boolean;
  propertiesEqual: boolean;
  textBlocksEqual: boolean;
  vendorExtEqual: boolean;
  summaryEqual: boolean;
}

export interface RoundTripReport {
  name: string;
  ok: boolean;
  kind: KicadFileKind;
  version: number | null;
  futureVersion: boolean;
  facets: RoundTripFacets;
  /** Root indexes whose trees differ (empty when treesEqual). */
  differingRoots: number[];
  errors: string[];
  warnings: string[];
  inputChars: number;
  serializedChars: number;
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameRoots(a: readonly SexpNode[], b: readonly SexpNode[]): { equal: boolean; differing: number[] } {
  const differing: number[] = [];
  if (a.length !== b.length) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) differing.push(i);
    return { equal: false, differing };
  }
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined || right === undefined || !sexpTreesEqual(left, right)) differing.push(i);
  }
  return { equal: differing.length === 0, differing };
}

function facetsOf(first: KicadDocument, second: KicadDocument, roots: { equal: boolean }): RoundTripFacets {
  return {
    rootCountEqual: first.roots.length === second.roots.length,
    treesEqual: roots.equal,
    netCodesEqual: sameJson(first.netCodes, second.netCodes),
    layersEqual: sameJson(first.layers, second.layers),
    uuidsEqual: sameJson(first.uuids, second.uuids),
    propertiesEqual: sameJson(first.properties, second.properties),
    textBlocksEqual: sameJson(first.textBlocks, second.textBlocks),
    vendorExtEqual: sameJson(first.vendorExt, second.vendorExt),
    summaryEqual: sameJson(first.summary, second.summary)
  };
}

/**
 * Parse one KiCad document, serialize it, parse it again and compare every
 * preserved facet. Never throws: malformed input is reported as errors.
 */
export function assessKicadRoundTrip(name: string, text: string): RoundTripReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const first = parseKicadDocument(text);
  errors.push(...first.errors);
  warnings.push(...first.warnings);
  const serialized = serializeKicadDocument(first);
  const second = parseKicadDocument(serialized);
  errors.push(...second.errors.map((e) => `re-parse: ${e}`));
  warnings.push(...second.warnings.map((w) => `re-parse: ${w}`));
  const roots = sameRoots(first.roots, second.roots);
  const facets = facetsOf(first, second, roots);
  const ok = errors.length === 0 && Object.values(facets).every(Boolean);
  if (!ok && errors.length === 0) {
    const failed = Object.entries(facets).filter(([, value]) => !value).map(([key]) => key);
    errors.push(`Round trip lost data in: ${failed.join(', ')}.`);
  }
  return {
    name,
    ok,
    kind: first.kind,
    version: first.version,
    futureVersion: first.futureVersion,
    facets,
    differingRoots: roots.differing,
    errors,
    warnings,
    inputChars: text.length,
    serializedChars: serialized.length
  };
}

export interface CorpusReport {
  total: number;
  passed: number;
  failed: number;
  reports: RoundTripReport[];
  errors: string[];
}

/** Assess a whole corpus and aggregate the result. */
export function assessKicadCorpus(files: ReadonlyArray<{ name: string; text: string }>): CorpusReport {
  const reports = files.map((file) => assessKicadRoundTrip(file.name, file.text));
  const passed = reports.filter((r) => r.ok).length;
  const errors: string[] = [];
  for (const report of reports) {
    if (!report.ok) errors.push(`${report.name}: ${report.errors.join(' ')}`);
  }
  return { total: reports.length, passed, failed: reports.length - passed, reports, errors };
}

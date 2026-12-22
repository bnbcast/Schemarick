/* Typed TypeScript facade over src/sketch.ts and src/studio-sim.ts (pure ESM). */
import './sketch.ts';
import './studio-sim.ts';
import type { SchemarickSketchApi } from './sketch-types.ts';
import type { StudioSimApi } from './studio-sim-types.ts';

type RuntimeGlobalHost = typeof globalThis & {
  SCHEMARICK_SKETCH?: SchemarickSketchApi;
  SchemarickSketch?: SchemarickSketchApi;
  SCHEMARICK_SIM?: StudioSimApi;
  SchemarickStudioSim?: StudioSimApi;
};

const host = globalThis as RuntimeGlobalHost;

export function getSketchRuntime(): SchemarickSketchApi {
  const api = host.SCHEMARICK_SKETCH ?? host.SchemarickSketch;
  if (!api) {
    throw new Error('Sketch runtime module failed to initialize.');
  }
  return api;
}

export function getStudioSimRuntime(): StudioSimApi {
  const api = host.SCHEMARICK_SIM ?? host.SchemarickStudioSim;
  if (!api) {
    throw new Error('Studio simulation runtime module failed to initialize.');
  }
  return api;
}

export type { SchemarickSketchApi, StudioSimApi };

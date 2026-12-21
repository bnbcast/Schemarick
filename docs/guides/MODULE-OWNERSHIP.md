# Module Ownership Boundaries

The `batch*-extras.ts` modules in `src/studio/` were created by roadmap
batches, not by domain, so "which module owns this change?" was ambiguous.
`src/studio/module-ownership.ts` is the registry that answers it, and
`tests/domain1-architecture-audit.test.ts` enforces the answer against the
real directory and import graph.

## Batch module owners

| Module | Domain |
| --- | --- |
| `batch1-eda-extras.ts` | EDA (schematic/PCB helpers) |
| `batch2-parts-sim-extras.ts` | Parts catalog & simulation |
| `batch3-viewer3d-extras.ts` | 3D viewer |
| `batch4-collab-webgl-extras.ts` | Collaboration & WebGL/WebGPU |
| `batch5-bridge-ide-extras.ts` | Hardware bridge & IDE |
| `batch6-libs-gallery-extras.ts` | Libraries & gallery |
| `batch7-platform-perf-extras.ts` | Platform & performance |

## Rules

1. Every `batch*-extras.ts` file has exactly one owning domain, and every
   registered module must exist on disk.
2. Production code imports batch modules only through the aggregation point
   `src/studio/roadmap-integration.ts` (re-exported by `studio-wiring.ts`).
   Tests may import a batch module directly to exercise it.
3. New helpers go into the domain that owns them; do not add a new batch file
   without registering it here and in `module-ownership.ts`.
4. Shared helper modules (`helpers.ts`, `pcb-ui-helpers.ts`,
   `sketch-utils.ts`, ...) follow the same rule through the registry in
   `src/studio/helper-domains.ts` (one domain owner per module).

## Enforcing it

```bash
node --experimental-strip-types --test tests/domain1-architecture-audit.test.ts
node --experimental-strip-types --test tests/domain1-helper-domains.test.ts
```

The first test fails if a batch module is unowned, registered but missing,
owned twice, or imported directly by anything other than the aggregator.
The second fails if a shared helper module is duplicated across domains or a
canonical implementation (JSON serialization, clamp) is reimplemented.

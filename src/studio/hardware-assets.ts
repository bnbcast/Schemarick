// SPDX-License-Identifier: MIT
/* Lazy loader and coordinate resolver for Schemarick's 3-Pipeline Hardware Asset Factory:
 * - Pure 90° orthographic studio RGBA cutouts (`hardware-photos/{slug}.webp`)
 * - Verified normalized `[0.0–1.0]` `(x, y)` pin coordinates, bounding boxes,
 *   physical `mm` dimensions, pipeline route metadata, and display `screenRect` masks
 *   loaded from `kicad-pack/hardware-assets.json`.
 */
import type { IndexedComponent } from '../catalog.ts';
import type { PinDef } from '../types/schemarick.d.ts';

export interface HardwareAssetRecord {
  readonly file: string;
  readonly w: number;
  readonly h: number;
  readonly route: string;
  readonly dimsMm: readonly [number, number, number];
  readonly bbox: readonly [number, number, number, number];
  readonly qaPassed: boolean;
  readonly screenRect?: readonly [number, number, number, number];
  readonly pins: ReadonlyArray<readonly [string, number, number]>;
}

export interface NormalizedHardwarePin {
  readonly pin: PinDef;
  readonly index: number;
  /** Normalized [0.0..1.0] X center on the hardware asset (or fallback canvas) */
  readonly nx: number;
  /** Normalized [0.0..1.0] Y center on the hardware asset (or fallback canvas) */
  readonly ny: number;
}

let assetsPromise: Promise<Record<string, HardwareAssetRecord>> | null = null;
let assetsCache: Record<string, HardwareAssetRecord> | null = null;

/** Lazy-load the unified 1:1 hardware asset & normalized pin coordinate manifest. */
export function loadHardwareAssets(baseUrl?: string): Promise<Record<string, HardwareAssetRecord>> {
  if (assetsPromise) return assetsPromise;
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const base = (baseUrl ?? `${metaEnv?.BASE_URL ?? '/'}kicad-pack`).replace(/\/+$/, '');
  assetsPromise = fetch(`${base}/hardware-assets.json`)
    .then((res) => (res.ok ? (res.json() as Promise<Record<string, HardwareAssetRecord>>) : {}))
    .then((map) => {
      assetsCache = map;
      return map;
    })
    .catch(() => {
      assetsCache = {};
      return {};
    });
  return assetsPromise;
}

/** Synchronous lookup from the loaded hardware-assets cache. */
export function getHardwareAssetSync(slug: string, familySlug?: string): HardwareAssetRecord | null {
  if (!assetsCache) return null;
  return assetsCache[slug] ?? (familySlug ? assetsCache[familySlug] : undefined) ?? null;
}

/** Async lookup for a component's verified 1:1 hardware asset + normalized pin manifest. */
export async function findHardwareAsset(slug: string, familySlug?: string): Promise<HardwareAssetRecord | null> {
  const map = await loadHardwareAssets();
  return map[slug] ?? (familySlug ? map[familySlug] : undefined) ?? null;
}

/** Allow tests to inject or inspect normalized pin resolution deterministically without network fetch. */
export function resolveNormalizedPins(
  c: Pick<IndexedComponent, 'pins' | 'sim'>,
  asset?: HardwareAssetRecord | null
): NormalizedHardwarePin[] {
  const pins = c.pins ?? [];
  const simW = Math.max(1, c.sim?.w ?? 220);
  const simH = Math.max(1, c.sim?.h ?? 150);

  const assetPinMap = new Map<string, readonly [number, number]>();
  if (asset?.pins) {
    for (const entry of asset.pins) {
      const [id, nx, ny] = entry;
      if (typeof id === 'string' && Number.isFinite(nx) && Number.isFinite(ny)) {
        assetPinMap.set(id, [nx, ny]);
      }
    }
  }

  const bbox = asset?.bbox ?? [0.05, 0.05, 0.95, 0.95];
  const bx0 = bbox[0];
  const by0 = bbox[1];
  const bw = Math.max(0.05, bbox[2] - bbox[0]);
  const bh = Math.max(0.05, bbox[3] - bbox[1]);

  return pins.map((pin, index) => {
    const exact = assetPinMap.get(pin.id);
    if (exact) {
      return {
        pin,
        index,
        nx: Math.min(0.995, Math.max(0.005, exact[0])),
        ny: Math.min(0.995, Math.max(0.005, exact[1]))
      };
    }

    let rawNx = 0.5;
    let rawNy = 0.5;
    if (pin.pos && Number.isFinite(pin.pos[0]) && Number.isFinite(pin.pos[1])) {
      rawNx = Math.min(1, Math.max(0, pin.pos[0] / simW));
      rawNy = Math.min(1, Math.max(0, pin.pos[1] / simH));
    } else {
      const leftCount = Math.ceil(pins.length / 2);
      if (index < leftCount) {
        rawNx = 0.04;
        rawNy = (index + 1) / (leftCount + 1);
      } else {
        rawNx = 0.96;
        rawNy = (index - leftCount + 1) / (pins.length - leftCount + 1);
      }
    }

    const nx = asset ? bx0 + (0.04 + rawNx * 0.92) * bw : rawNx;
    const ny = asset ? by0 + (0.04 + rawNy * 0.92) * bh : rawNy;
    return {
      pin,
      index,
      nx: Math.min(0.995, Math.max(0.005, nx)),
      ny: Math.min(0.995, Math.max(0.005, ny))
    };
  });
}

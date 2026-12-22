// SPDX-License-Identifier: MIT
/* Additive `ai-cad-hybrid` vector board art variants.
 *
 * These are labelled AI restyles of open KiCad 10 layouts (Qwen-Image-Edit-2511 +
 * Lightning LoRA with deterministic KiCad silkscreen overlay) served from
 * `public/board-art/`. Canonical `hardware-photos/*.webp` studio cutouts remain the
 * default; the manifest here only adds an opt-in variant keyed by catalog slug.
 */
import type { NormalizedHardwarePin } from './hardware-assets.ts';

export interface BoardArtEntry {
  readonly id: string;
  readonly name: string;
  readonly file: string;
  readonly w: number;
  readonly h: number;
  readonly artBbox: readonly [number, number, number, number];
  readonly catalogSlugs: readonly string[];
  readonly repo?: string | null;
  readonly relpath?: string | null;
  readonly license?: string;
  readonly model?: string | null;
  readonly pipeline?: string | null;
  readonly style?: string;
  readonly provenance: string;
}

export interface BoardArtManifest {
  readonly version: number;
  readonly count: number;
  readonly catalog: Readonly<Record<string, string>>;
  readonly boards: Readonly<Record<string, BoardArtEntry>>;
}

let artPromise: Promise<BoardArtManifest | null> | null = null;
let artCache: BoardArtManifest | null = null;

function boardArtBase(baseUrl?: string): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  return (baseUrl ?? `${metaEnv?.BASE_URL ?? '/'}board-art`).replace(/\/+$/, '');
}

/** Lazy-load the AI board-art manifest (resolves to null when unavailable). */
export function loadBoardArt(baseUrl?: string): Promise<BoardArtManifest | null> {
  if (artPromise) return artPromise;
  const base = boardArtBase(baseUrl);
  artPromise = fetch(`${base}/manifest.json`)
    .then((res) => (res.ok ? (res.json() as Promise<BoardArtManifest>) : null))
    .then((manifest) => {
      artCache = manifest && typeof manifest.catalog === 'object' && typeof manifest.boards === 'object' ? manifest : null;
      return artCache;
    })
    .catch(() => {
      artCache = null;
      return null;
    });
  return artPromise;
}

/** Synchronous lookup from the loaded manifest cache. */
export function getBoardArtSync(slug: string, familySlug?: string): BoardArtEntry | null {
  if (!artCache) return null;
  const id = artCache.catalog[slug] ?? (familySlug ? artCache.catalog[familySlug] : undefined);
  return id ? artCache.boards[id] ?? null : null;
}

/** Async lookup for a catalog slug's optional AI vector board art variant. */
export async function findBoardArt(slug: string, familySlug?: string): Promise<BoardArtEntry | null> {
  const manifest = await loadBoardArt();
  if (!manifest) return null;
  const id = manifest.catalog[slug] ?? (familySlug ? manifest.catalog[familySlug] : undefined);
  return id ? manifest.boards[id] ?? null : null;
}

/** Allowlist for manifest-provided relative art paths. */
export function isSafeBoardArtFile(file: unknown): file is string {
  return typeof file === 'string' && /^board-art\/boards\/[a-z0-9_-]+\.webp$/i.test(file);
}

/**
 * Remap normalized pin coordinates from the canonical hardware-photo frame into the
 * square AI art frame using each image's board bounding box (normalized 0..1).
 */
export function remapPinsForArt(
  pins: readonly NormalizedHardwarePin[],
  photoBbox: readonly [number, number, number, number] | null | undefined,
  artBbox: readonly [number, number, number, number]
): NormalizedHardwarePin[] {
  const pb = photoBbox ?? [0, 0, 1, 1];
  const pw = Math.max(0.01, pb[2] - pb[0]);
  const ph = Math.max(0.01, pb[3] - pb[1]);
  const aw = Math.max(0.01, artBbox[2] - artBbox[0]);
  const ah = Math.max(0.01, artBbox[3] - artBbox[1]);
  return pins.map((pin) => {
    const u = Math.min(1, Math.max(0, (pin.nx - pb[0]) / pw));
    const v = Math.min(1, Math.max(0, (pin.ny - pb[1]) / ph));
    return { ...pin, nx: artBbox[0] + u * aw, ny: artBbox[1] + v * ah };
  });
}

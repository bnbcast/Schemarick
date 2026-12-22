// SPDX-License-Identifier: MIT
/* Validate an asset pack exported from Schemarick's Colab / KiCad pipelines
 * against Schemarick's built-in catalog schema, IPC-7351B footprint audits,
 * and 1:1 binary glTF (.glb) bounding-box / provenance checks.
 *
 * Usage:
 *   node --experimental-strip-types scripts/validate-colab-pack.ts <pack-dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { validateCatalogEntry } from '../src/studio/library-schema.ts';
import {
  auditIpc7351Density,
  auditPasteMaskPin1,
  selfCheckFootprint,
  type FootprintLike
} from '../src/studio/library-footprint.ts';

interface ModelManifestEntry {
  package: string;
  file: string;
  coordinateSystem?: 'gltf-y-up-meters' | 'cad-z-up-mm';
  scaleToMm?: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  bytes?: number;
  source?: string;
  sourceUrl?: string;
  license?: string;
  verificationStatus?: 'VERIFIED' | 'UNVERIFIED';
}

interface FootprintRecord extends FootprintLike {
  bodyMm?: { lengthMm: number; widthMm: number };
  source?: string;
  verificationStatus?: 'VERIFIED' | 'UNVERIFIED';
}

interface GlbBounds {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
}

const MAX_MODEL_BYTES = 512 * 1024; // 512 KB soft ceiling per deduplicated package GLB
const BBOX_TOLERANCE_MM = 0.05;     // Strict 1:1 manifest vs. GLB mesh tolerance

function readJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

/** Read overall POSITION accessor bounding box from a binary glTF 2.0 (.glb) file. */
export function readGlbBoundingBox(glbPath: string): GlbBounds | null {
  const buf = fs.readFileSync(glbPath);
  if (buf.byteLength < 20) return null;
  if (buf.readUInt32LE(0) !== 0x46546c67) return null; // 'glTF'
  if (buf.readUInt32LE(4) !== 2) return null;          // version 2
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== 0x4e4f534a || 20 + jsonLen > buf.byteLength) return null; // 'JSON'

  const doc = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
    accessors?: Array<{ type?: string; min?: number[]; max?: number[] }>;
    meshes?: Array<{ primitives?: Array<{ attributes?: { POSITION?: number } }> }>;
  };
  const accessors = doc.accessors ?? [];
  const meshes = doc.meshes ?? [];
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let found = false;

  for (const mesh of meshes) {
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      if (typeof posIdx !== 'number') continue;
      const acc = accessors[posIdx];
      if (!acc?.min || !acc.max || acc.min.length < 3 || acc.max.length < 3) continue;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k]!, acc.min[k]!);
        max[k] = Math.max(max[k]!, acc.max[k]!);
      }
      found = true;
    }
  }

  if (!found) return null;
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

function main(): void {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error('Usage: node --experimental-strip-types scripts/validate-colab-pack.ts <pack-dir>');
    process.exit(1);
  }

  const packDir = path.resolve(targetArg);
  if (!fs.existsSync(packDir) || !fs.statSync(packDir).isDirectory()) {
    console.error(`Pack directory not found: ${packDir}`);
    process.exit(1);
  }

  let errorCount = 0;
  let warningCount = 0;
  let unverifiedCount = 0;
  const summary: string[] = [];

  /* 1. Catalog entries */
  const catalogPath = path.join(packDir, 'catalog-batch.json');
  const catalog = readJson<unknown[]>(catalogPath);
  if (catalog !== null) {
    if (!Array.isArray(catalog)) {
      console.error('[catalog] catalog-batch.json must be a JSON array.');
      errorCount++;
    } else {
      const slugs = new Set<string>();
      for (let i = 0; i < catalog.length; i++) {
        const entry = catalog[i];
        const issues = validateCatalogEntry(entry);
        const slug = typeof entry === 'object' && entry !== null && 'slug' in entry
          ? String((entry as { slug: unknown }).slug)
          : `#${i}`;
        if (slugs.has(slug)) {
          console.error(`[catalog:${slug}] error duplicate-slug: Duplicate slug in batch.`);
          errorCount++;
        }
        slugs.add(slug);
        for (const issue of issues) {
          const prefix = `[catalog:${slug}] ${issue.severity} ${issue.code} (${issue.path}):`;
          if (issue.severity === 'error') {
            console.error(`${prefix} ${issue.message}`);
            errorCount++;
          } else {
            console.warn(`${prefix} ${issue.message}`);
            warningCount++;
          }
        }
      }
      summary.push(`catalog: ${catalog.length} entries`);
    }
  } else {
    summary.push('catalog: skipped (no catalog-batch.json)');
  }

  /* 2. PCB footprints */
  const fpPath = path.join(packDir, 'footprints-batch.json');
  const footprints = readJson<FootprintRecord[]>(fpPath);
  if (footprints !== null) {
    if (!Array.isArray(footprints)) {
      console.error('[footprints] footprints-batch.json must be a JSON array.');
      errorCount++;
    } else {
      for (const fp of footprints) {
        if (fp.verificationStatus === 'UNVERIFIED') unverifiedCount++;
        const check = selfCheckFootprint(fp);
        for (const err of check.errors) {
          console.error(`[footprint:${fp.name}] error: ${err}`);
          errorCount++;
        }
        for (const warn of check.warnings) {
          console.warn(`[footprint:${fp.name}] warning: ${warn}`);
          warningCount++;
        }
        const pm = auditPasteMaskPin1(fp);
        for (const issue of pm.issues) {
          console.warn(`[footprint:${fp.name}] paste/mask/pin1: ${issue}`);
          warningCount++;
        }
        if (fp.bodyMm) {
          const ipc = auditIpc7351Density(fp, fp.bodyMm);
          for (const issue of ipc.issues) {
            console.warn(`[footprint:${fp.name}] ipc7351: ${issue}`);
            warningCount++;
          }
        }
      }
      summary.push(`footprints: ${footprints.length} packages`);
    }
  } else {
    summary.push('footprints: skipped (no footprints-batch.json)');
  }

  /* 3. 3D package models manifest + real GLB bounding-box check */
  const manifestPath = path.join(packDir, 'models-manifest.json');
  const manifest = readJson<ModelManifestEntry[]>(manifestPath);
  if (manifest !== null) {
    if (!Array.isArray(manifest)) {
      console.error('[models] models-manifest.json must be a JSON array.');
      errorCount++;
    } else {
      const seen = new Set<string>();
      let bboxChecked = 0;
      for (const m of manifest) {
        if (!m.package || !m.file) {
          console.error('[models] error: manifest entry missing package or file.');
          errorCount++;
          continue;
        }
        if (seen.has(m.package)) {
          console.error(`[models:${m.package}] error: duplicate package entry.`);
          errorCount++;
        }
        seen.add(m.package);
        if (m.verificationStatus === 'UNVERIFIED') unverifiedCount++;
        if (!m.source && !m.sourceUrl) {
          console.warn(`[models:${m.package}] warning missing-source: No CAD/datasheet source cited.`);
          warningCount++;
        }
        if (!(m.widthMm > 0) || !(m.depthMm > 0) || !(m.heightMm > 0)) {
          console.error(`[models:${m.package}] error: dimensions must be positive mm.`);
          errorCount++;
        }
        const modelFile = path.resolve(packDir, m.file);
        if (!modelFile.startsWith(packDir + path.sep) && modelFile !== packDir) {
          console.error(`[models:${m.package}] error: path escapes pack directory (${m.file}).`);
          errorCount++;
          continue;
        }
        if (!fs.existsSync(modelFile)) {
          console.error(`[models:${m.package}] error: missing model file ${m.file}.`);
          errorCount++;
          continue;
        }
        const stat = fs.statSync(modelFile);
        if (stat.size === 0) {
          console.error(`[models:${m.package}] error: empty model file ${m.file}.`);
          errorCount++;
          continue;
        }
        if (stat.size > MAX_MODEL_BYTES) {
          console.warn(
            `[models:${m.package}] warning: ${m.file} is ${(stat.size / 1024).toFixed(1)} KB (> ${MAX_MODEL_BYTES / 1024} KB target).`
          );
          warningCount++;
        }
        const glbBounds = readGlbBoundingBox(modelFile);
        if (glbBounds) {
          const scale = m.scaleToMm ?? (m.coordinateSystem === 'gltf-y-up-meters' ? 1000 : 1);
          const actualW = glbBounds.size[0] * scale;
          const actualH = m.coordinateSystem === 'gltf-y-up-meters' ? glbBounds.size[1] * scale : glbBounds.size[2] * scale;
          const actualD = m.coordinateSystem === 'gltf-y-up-meters' ? glbBounds.size[2] * scale : glbBounds.size[1] * scale;
          const dw = Math.abs(actualW - m.widthMm);
          const dd = Math.abs(actualD - m.depthMm);
          const dh = Math.abs(actualH - m.heightMm);
          if (dw > BBOX_TOLERANCE_MM || dd > BBOX_TOLERANCE_MM || dh > BBOX_TOLERANCE_MM) {
            console.warn(
              `[models:${m.package}] warning bbox-mismatch: manifest (${m.widthMm}x${m.depthMm}x${m.heightMm} mm) ` +
              `vs GLB (${actualW.toFixed(2)}x${actualD.toFixed(2)}x${actualH.toFixed(2)} mm)`
            );
            warningCount++;
          }
          bboxChecked++;
        }
      }
      summary.push(`models: ${manifest.length} packages (${bboxChecked} GLB bboxes checked)`);
    }
  } else {
    summary.push('models: skipped (no models-manifest.json)');
  }

  console.log(`Colab pack check (${packDir})`);
  for (const line of summary) console.log(`  - ${line}`);
  if (unverifiedCount > 0) console.log(`  - unverified records: ${unverifiedCount}`);
  console.log(`Result: ${errorCount} error(s), ${warningCount} warning(s).`);

  if (errorCount > 0) process.exit(1);
}

main();

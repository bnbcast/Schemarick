/* Variant-specific manufacturing exports (0432): RevB-Full vs RevB-NoWiFi produce
 * distinct BOM, CPL and assembly documents from one design.
 */

import { bomToCsv, bomToJson, type BomItem, type BomLine } from './export-bom.ts';
import { memoizedGroupBomLines } from './derived-selectors.ts';
import { buildCplRecords, cplToCsv, CPL_PRESETS, type CplPresetId, type CplSourcePart } from './export-cpl.ts';
import { buildAssemblyDrawingSvg, type AssemblyPart } from './export-drawings.ts';

export interface ExportVariant {
  id: string;
  label: string;
  description?: string;
  /** Reference designators not populated in this variant. */
  dnpRefs: readonly string[];
}

export interface VariantExportInput {
  variants: readonly ExportVariant[];
  bomItems: readonly BomItem[];
  cplParts: readonly CplSourcePart[];
  assemblyParts: readonly AssemblyPart[];
  boardWidthMm: number;
  boardHeightMm: number;
  revision?: string | undefined;
  cplPreset?: CplPresetId;
}

export interface VariantManifest {
  variant: string;
  label: string;
  revision?: string;
  dnpRefs: string[];
  populatedCount: number;
  files: string[];
}

export interface VariantExportBundle {
  variant: string;
  label: string;
  dnpRefs: string[];
  populatedCount: number;
  bomCsv: string;
  bomJson: string;
  cplCsv: string;
  assemblyTopSvg: string;
  assemblyBottomSvg: string;
  manifest: VariantManifest;
}

/** Normalize, dedupe and sort a variant's DNP reference designators. */
export function resolveVariantDnpRefs(variant: ExportVariant): string[] {
  return [...new Set(variant.dnpRefs.map((r) => String(r ?? '').trim().toUpperCase()).filter(Boolean))].sort();
}

function bomForVariant(items: readonly BomItem[], dnp: ReadonlySet<string>): BomLine[] {
  return memoizedGroupBomLines(items.map((item) => ({
    ...item,
    attrs: { ...item.attrs, dnp: dnp.has(item.ref.toUpperCase()) || item.attrs.dnp === true }
  })));
}

/** Build one complete, distinct export bundle per variant. */
export function buildVariantExports(input: VariantExportInput): VariantExportBundle[] {
  const seen = new Set<string>();
  const preset = CPL_PRESETS[input.cplPreset ?? 'jlcpcb'];
  return input.variants.map((variant) => {
    const id = String(variant.id ?? '').trim();
    if (!id) throw new Error('Variant needs an id.');
    if (seen.has(id)) throw new Error(`Duplicate variant id "${id}".`);
    seen.add(id);
    const dnpRefs = resolveVariantDnpRefs(variant);
    const dnp = new Set(dnpRefs);
    const bomLines = bomForVariant(input.bomItems, dnp);
    const cplRecords = buildCplRecords(input.cplParts.map((part) => ({
      ...part,
      dnp: dnp.has(part.ref.toUpperCase()) || part.dnp === true
    })));
    const populated = cplRecords.filter((r) => !r.dnp).length;
    const assemblyParts = input.assemblyParts.filter((p) => !dnp.has(p.ref.toUpperCase()));
    const assemblyCommon = {
      parts: assemblyParts,
      boardWidthMm: input.boardWidthMm,
      boardHeightMm: input.boardHeightMm,
      revision: input.revision,
      title: `${variant.label} Assembly`
    };
    const assemblyTopSvg = buildAssemblyDrawingSvg({ ...assemblyCommon, side: 'top' });
    const assemblyBottomSvg = buildAssemblyDrawingSvg({ ...assemblyCommon, side: 'bottom' });
    const files = [
      `${id}-bom.csv`,
      `${id}-bom.json`,
      `${id}-cpl.csv`,
      `${id}-assembly-top.svg`,
      `${id}-assembly-bottom.svg`
    ];
    return {
      variant: id,
      label: variant.label,
      dnpRefs,
      populatedCount: populated,
      bomCsv: bomToCsv(bomLines, { includeDnp: true }),
      bomJson: bomToJson(bomLines, { includeDnp: true }),
      cplCsv: cplToCsv(cplRecords, preset),
      assemblyTopSvg,
      assemblyBottomSvg,
      manifest: {
        variant: id,
        label: variant.label,
        ...(input.revision ? { revision: input.revision } : {}),
        dnpRefs,
        populatedCount: populated,
        files
      }
    };
  });
}

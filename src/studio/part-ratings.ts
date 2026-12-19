/* Part vendor metadata, package variants, bins, IPC-7351 wizard, ratings & filters (strict TS, zero deps). */

export interface PartVendorMeta {
  manufacturer: string;
  mpn: string;
  sku?: string;
  tags: string[];
}

export function createPartVendorMeta(input: Partial<PartVendorMeta> & { mpn: string }): PartVendorMeta {
  return {
    manufacturer: input.manufacturer?.trim() || 'Generic',
    mpn: input.mpn.trim(),
    sku: input.sku?.trim(),
    tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)))
  };
}

/** Standard compatible package variant options for common 8-pin ICs. */
export const IC8_PACKAGE_VARIANTS = ['DIP-8', 'SOIC-8', 'TSSOP-8'] as const;

/** Organize custom part slugs into named folder bins. */
export class PartBinTree {
  private bins = new Map<string, Set<string>>();

  addToBin(binName: string, slug: string): void {
    let s = this.bins.get(binName);
    if (!s) {
      s = new Set<string>();
      this.bins.set(binName, s);
    }
    s.add(slug);
  }

  move(slug: string, fromBin: string, toBin: string): void {
    this.bins.get(fromBin)?.delete(slug);
    this.addToBin(toBin, slug);
  }

  listBin(binName: string): string[] {
    return Array.from(this.bins.get(binName) ?? []);
  }
}

/** Parametric IPC-7351 two-pad SMD footprint pad estimator (mm). */
export function ipc7351SmdPadWizard(bodyLengthMm: number, bodyWidthMm: number, density: 'least' | 'nominal' | 'most' = 'nominal'): {
  padW: number;
  padH: number;
  pitchMm: number;
} {
  const toe = density === 'most' ? 0.55 : density === 'nominal' ? 0.35 : 0.15;
  const side = density === 'most' ? 0.10 : density === 'nominal' ? 0.05 : -0.05;
  const padW = Math.round((bodyLengthMm * 0.35 + toe) * 100) / 100;
  const padH = Math.round((bodyWidthMm + side * 2) * 100) / 100;
  const pitchMm = Math.round((bodyLengthMm - bodyLengthMm * 0.2 + toe * 0.5) * 100) / 100;
  return { padW, padH, pitchMm };
}

export interface PartElectricalRatings {
  maxV: number;
  maxI: number;
  maxW: number;
  minTempC: number;
  maxTempC: number;
}

/** Check whether an operating point stays within absolute maximum ratings. */
export function checkOperatingRatings(
  r: PartElectricalRatings,
  actual: { v: number; i: number; w: number; tempC: number }
): { ok: boolean; violations: string[] } {
  const v: string[] = [];
  if (Math.abs(actual.v) > r.maxV) v.push(`Voltage ${actual.v}V exceeds max ${r.maxV}V`);
  if (Math.abs(actual.i) > r.maxI) v.push(`Current ${actual.i}A exceeds max ${r.maxI}A`);
  if (actual.w > r.maxW) v.push(`Power ${actual.w}W exceeds max ${r.maxW}W`);
  if (actual.tempC < r.minTempC || actual.tempC > r.maxTempC) v.push(`Temp ${actual.tempC}°C outside [${r.minTempC}, ${r.maxTempC}]°C`);
  return { ok: v.length === 0, violations: v };
}

/** Estimate silicon junction temperature (°C) from ambient, power (W), and thermal resistance θJA (°C/W). */
export function estimateJunctionTempC(ambientC: number, powerW: number, thetaJaCPerW: number): number {
  return Math.round((ambientC + Math.max(0, powerW) * Math.max(0, thetaJaCPerW)) * 10) / 10;
}

/** Suggest drop-in alternative parts matching the same category and pin count. */
export function findDropInAlternatives<T extends { slug: string; cat: string; pinCount: number }>(
  target: T,
  catalog: T[],
  limit = 5
): T[] {
  return catalog
    .filter((item) => item.slug !== target.slug && item.cat === target.cat && item.pinCount === target.pinCount)
    .slice(0, limit);
}

/** Filter catalog records using an optional regex pattern and numeric value range. */
export function filterCatalogParametric<T extends { name: string; value?: number }>(
  items: T[],
  opts: { pattern?: string; minVal?: number; maxVal?: number }
): T[] {
  let re: RegExp | null = null;
  if (opts.pattern?.trim()) {
    try { re = new RegExp(opts.pattern.trim(), 'i'); } catch { re = null; }
  }
  return items.filter((item) => {
    if (re && !re.test(item.name)) return false;
    if (opts.minVal !== undefined && (item.value ?? -Infinity) < opts.minVal) return false;
    if (opts.maxVal !== undefined && (item.value ?? Infinity) > opts.maxVal) return false;
    return true;
  });
}

/** Sort catalog items by popularity, pin count, voltage, or price. */
export function sortCatalogBy<T extends { popularity?: number; pinCount?: number; voltage?: number; price?: number }>(
  items: T[],
  field: 'popularity' | 'pinCount' | 'voltage' | 'price',
  dir: 'asc' | 'desc' = 'desc'
): T[] {
  const mult = dir === 'asc' ? 1 : -1;
  return items.slice().sort((a, b) => ((a[field] ?? 0) - (b[field] ?? 0)) * mult);
}

/** Fast keyboard quick-add (`Shift+A`) matcher across name and slug tokens. */
export function matchesQuickAddQuery(item: { slug: string; name: string }, query: string): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const hay = `${item.slug} ${item.name}`.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

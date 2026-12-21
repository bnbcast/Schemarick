/* Part connector specs, internal buses, tactile/relay footprints, QFN wizard & 3D link (strict TS, zero deps). */

interface ConnectorPinSpec {
  id: string;
  gender: 'male' | 'female' | 'pad';
  mount: 'PTH' | 'SMD';
}

export function createConnectorPin(id: string, gender: ConnectorPinSpec['gender'], mount: ConnectorPinSpec['mount']): ConnectorPinSpec {
  return { id, gender, mount };
}

/** Internal bus definition mapping shared pin IDs inside a custom part. */
export class InternalBusMap {
  private buses = new Map<string, Set<string>>();

  connect(busName: string, pinIds: string[]): void {
    const s = this.buses.get(busName) ?? new Set<string>();
    for (const p of pinIds) s.add(p);
    this.buses.set(busName, s);
  }

  pinsInBus(busName: string): string[] {
    return Array.from(this.buses.get(busName) ?? []);
  }
}

interface PartDatasheetMeta {
  url?: string | undefined;
  localFile?: string | undefined;
  revision?: string;
}

export function createDatasheetMeta(input: PartDatasheetMeta): PartDatasheetMeta {
  return { url: input.url?.trim(), localFile: input.localFile?.trim(), revision: input.revision?.trim() || 'rev1' };
}

/** Standard 6x6mm tactile switch and SPDT sugar-cube relay footprint dimensions (mm). */
export const SWITCH_RELAY_FOOTPRINTS = {
  'tactile-6x6': { bodyW: 6.0, bodyH: 6.0, pinPitchX: 6.5, pinPitchY: 4.5, drillMm: 1.0 },
  'relay-spdt-srd': { bodyW: 19.0, bodyH: 15.5, coilPitchMm: 12.2, contactPitchMm: 2.0, drillMm: 1.3 }
} as const;

/** Extract basic `<module>`, `<title>`, and `<description>` metadata from Fritzing `.fzp` XML. */
export function parseFzpMetadata(xml: string): { moduleId: string; title: string; description: string } {
  const mod = /moduleId="([^"]+)"/.exec(xml)?.[1] ?? '';
  const title = /<title>([^<]*)<\/title>/.exec(xml)?.[1] ?? '';
  const desc = /<description>([^<]*)<\/description>/.exec(xml)?.[1] ?? '';
  return { moduleId: mod, title: title.trim(), description: desc.trim() };
}

/** Track version history entries for custom parts. */
export class PartVersionLog {
  private entries: Array<{ version: string; note: string; dateIso: string }> = [];

  record(version: string, note: string): void {
    this.entries.push({ version, note, dateIso: new Date().toISOString().slice(0, 10) });
  }

  latest(): { version: string; note: string; dateIso: string } | null {
    return this.entries[this.entries.length - 1] ?? null;
  }

  list(): Array<{ version: string; note: string; dateIso: string }> {
    return this.entries.slice();
  }
}

/** Parametric QFN / LQFP perimeter pad coordinate generator (mm). */
export function qfnPadWizard(bodySizeMm: number, pinsPerSide: number, pitchMm = 0.5): Array<{ index: number; xMm: number; yMm: number }> {
  const n = Math.max(1, Math.floor(pinsPerSide));
  const half = bodySizeMm / 2;
  const start = -((n - 1) * pitchMm) / 2;
  const pads: Array<{ index: number; xMm: number; yMm: number }> = [];
  let idx = 1;
  for (let i = 0; i < n; i++) pads.push({ index: idx++, xMm: -half, yMm: Math.round((start + i * pitchMm) * 1000) / 1000 });
  for (let i = 0; i < n; i++) pads.push({ index: idx++, xMm: Math.round((start + i * pitchMm) * 1000) / 1000, yMm: half });
  for (let i = 0; i < n; i++) pads.push({ index: idx++, xMm: half, yMm: Math.round((start + (n - 1 - i) * pitchMm) * 1000) / 1000 });
  for (let i = 0; i < n; i++) pads.push({ index: idx++, xMm: Math.round((start + (n - 1 - i) * pitchMm) * 1000) / 1000, yMm: -half });
  return pads;
}

interface Part3dModelLink {
  format: 'stl' | 'obj' | 'gltf';
  path: string;
  offsetMm: [number, number, number];
  rotateDeg: [number, number, number];
}

export function create3dModelLink(path: string, format: Part3dModelLink['format'] = 'gltf'): Part3dModelLink {
  return { format, path, offsetMm: [0, 0, 0], rotateDeg: [0, 0, 0] };
}

/** Compare footprint bounding areas (mm²) to support visual overlay sizing. */
export function compareFootprintSizes(
  a: { wMm: number; hMm: number },
  b: { wMm: number; hMm: number }
): { areaA: number; areaB: number; ratio: number } {
  const areaA = Math.round(a.wMm * a.hMm * 100) / 100;
  const areaB = Math.round(b.wMm * b.hMm * 100) / 100;
  const ratio = areaB > 0 ? Math.round((areaA / areaB) * 1000) / 1000 : 0;
  return { areaA, areaB, ratio };
}

/** Build a prefilled GitHub Issue URL for reporting a broken component datasheet link. */
export function buildBrokenDatasheetIssueUrl(repo: string, slug: string, badUrl: string): string {
  const title = encodeURIComponent(`Broken datasheet link: ${slug}`);
  const body = encodeURIComponent(`Component: \`${slug}\`\nBroken URL: ${badUrl}\n`);
  return `https://github.com/${repo}/issues/new?title=${title}&body=${body}`;
}

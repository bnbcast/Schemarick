/* Schematic annotation, component search/replace & ERC waiver helpers (strict TypeScript, zero deps). */
import type { CircuitInstance } from '../types/schemarick.d.ts';

/** Derive standard IEEE/IEC reference designator prefix from a part slug. */
export function refPrefixForSlug(slug: string): string {
  const s = slug.toLowerCase();
  if (/resistor|pot/.test(s)) return 'R';
  if (/capacitor|cap-/.test(s)) return 'C';
  if (/inductor/.test(s)) return 'L';
  if (/led/.test(s)) return 'LED';
  if (/diode|1n4|schottky|zener/.test(s)) return 'D';
  if (/button|switch/.test(s)) return 'SW';
  if (/battery/.test(s)) return 'BT';
  if (/transistor|mosfet|2n|bc5|irf/.test(s)) return 'Q';
  return 'U';
}

/** Auto-annotate circuit instances sequentially (`R1`, `R2`, `U1`, ...) in top-to-bottom, left-to-right order. */
export function autoAnnotateInstances(instances: CircuitInstance[]): CircuitInstance[] {
  const sorted = instances.slice().sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const counts = new Map<string, number>();
  const renamed = new Map<string, string>();
  for (const inst of sorted) {
    const pfx = refPrefixForSlug(inst.slug);
    const n = (counts.get(pfx) || 0) + 1;
    counts.set(pfx, n);
    renamed.set(inst.id, `${pfx}${n}`.toLowerCase());
  }
  return instances.map((inst) => ({ ...inst, k: renamed.get(inst.id) || inst.k }));
}

/** Search circuit instances by refdes (`k`), slug, or numeric/string parameter value. */
export function searchComponents(instances: CircuitInstance[], query: string): CircuitInstance[] {
  const q = query.trim().toLowerCase();
  if (!q) return instances.slice();
  return instances.filter((inst) => {
    if (String(inst.k || '').toLowerCase().includes(q)) return true;
    if (inst.slug.toLowerCase().includes(q)) return true;
    return Object.values(inst.params || {}).some((v) => String(v).toLowerCase().includes(q));
  });
}

/** Bulk find-and-replace a parameter value across matching component instances. */
export function replaceComponentParamValue(
  instances: CircuitInstance[],
  paramKey: string,
  fromVal: unknown,
  toVal: unknown
): { instances: CircuitInstance[]; count: number } {
  let count = 0;
  const next = instances.map((inst) => {
    if (inst.params && inst.params[paramKey] === fromVal) {
      count++;
      return { ...inst, params: { ...inst.params, [paramKey]: toVal } };
    }
    return inst;
  });
  return { instances: next, count };
}

export interface ErcWaiver {
  pattern: string;
  comment: string;
}

/** Manage project-scoped ERC waiver/ignore entries with explanatory comments. */
export class ErcWaiverList {
  private waivers: ErcWaiver[] = [];

  add(pattern: string, comment = ''): void {
    this.waivers.push({ pattern, comment });
  }

  remove(pattern: string): void {
    this.waivers = this.waivers.filter((w) => w.pattern !== pattern);
  }

  isWaived(message: string): boolean {
    return this.waivers.some((w) => message.toLowerCase().includes(w.pattern.toLowerCase()));
  }

  list(): ErcWaiver[] {
    return this.waivers.slice();
  }
}

export interface AnnotationScheme {
  sheet?: number;
  order?: 'row' | 'col';
  startIndex?: number;
}

/** Custom reference designator annotation scheme (by sheet, row/column order, and start index). */
export function annotateWithScheme(instances: CircuitInstance[], scheme: AnnotationScheme = {}): CircuitInstance[] {
  const order = scheme.order ?? 'row';
  const start = scheme.startIndex ?? (scheme.sheet ? scheme.sheet * 100 + 1 : 1);
  const sorted = instances.slice().sort((a, b) =>
    order === 'col' ? (a.x - b.x) || (a.y - b.y) : (a.y - b.y) || (a.x - b.x)
  );
  const counts = new Map<string, number>();
  const renamed = new Map<string, string>();
  for (const inst of sorted) {
    const pfx = refPrefixForSlug(inst.slug);
    const n = counts.has(pfx) ? (counts.get(pfx) as number) + 1 : start;
    counts.set(pfx, n);
    renamed.set(inst.id, `${pfx}${n}`.toLowerCase());
  }
  return instances.map((inst) => ({ ...inst, k: renamed.get(inst.id) || inst.k }));
}

export interface TitleBlockMeta {
  title: string;
  author?: string;
  revision?: string;
  date?: string;
  sheet?: string;
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Render a compact ISO-style schematic title block `<g>` SVG snippet at `(x, y)`. */
export function renderTitleBlockSvg(meta: TitleBlockMeta, x: number, y: number, w = 220, h = 58): string {
  const rev = meta.revision ?? '1.0';
  const sheet = meta.sheet ?? '1 / 1';
  const date = meta.date ?? new Date().toISOString().slice(0, 10);
  const author = meta.author ?? 'Schemarick';
  return (
    `<g class="title-block" transform="translate(${x},${y})">` +
    `<rect x="0" y="0" width="${w}" height="${h}" fill="#0f172a" stroke="#64748b" stroke-width="1"/>` +
    `<line x1="0" y1="24" x2="${w}" y2="24" stroke="#475569" stroke-width="0.75"/>` +
    `<line x1="${w - 64}" y1="24" x2="${w - 64}" y2="${h}" stroke="#475569" stroke-width="0.75"/>` +
    `<text x="8" y="16" font-size="11" font-weight="600" fill="#e2e8f0">${escXml(meta.title)}</text>` +
    `<text x="8" y="38" font-size="8.5" fill="#94a3b8">Author: ${escXml(author)}</text>` +
    `<text x="8" y="51" font-size="8.5" fill="#94a3b8">Date: ${escXml(date)}</text>` +
    `<text x="${w - 56}" y="38" font-size="8.5" fill="#94a3b8">Rev: ${escXml(rev)}</text>` +
    `<text x="${w - 56}" y="51" font-size="8.5" fill="#94a3b8">Sheet ${escXml(sheet)}</text>` +
    `</g>`
  );
}

/** Manage populated vs Do-Not-Populate (DNP) component IDs across named design variants. */
export class VariantManager {
  private dnpByVariant = new Map<string, Set<string>>();

  setDnp(variant: string, instanceId: string, dnp: boolean): void {
    let set = this.dnpByVariant.get(variant);
    if (!set) {
      set = new Set<string>();
      this.dnpByVariant.set(variant, set);
    }
    if (dnp) set.add(instanceId);
    else set.delete(instanceId);
  }

  isDnp(variant: string, instanceId: string): boolean {
    return this.dnpByVariant.get(variant)?.has(instanceId) ?? false;
  }

  listVariants(): string[] {
    return Array.from(this.dnpByVariant.keys());
  }

  populatedIds(variant: string, allIds: string[]): string[] {
    const dnp = this.dnpByVariant.get(variant);
    if (!dnp) return allIds.slice();
    return allIds.filter((id) => !dnp.has(id));
  }
}

export type PinDirection = 'in' | 'out' | 'bi' | 'tri' | 'pwr_in' | 'pwr_out' | 'passive';

export interface ErcPinNode {
  instanceId: string;
  pin: string;
  net: string;
  direction: PinDirection;
  voltageV?: number;
  tolerant5V?: boolean;
  noConnect?: boolean;
}

/** Infer default electrical pin direction from common pin label conventions. */
export function classifyPinDirection(pinName: string): PinDirection {
  const p = pinName.trim().toUpperCase();
  if (/^(VCC|VDD|VIN|5V|3V3|3\.3V|12V|VBAT|GND|AGND|DGND|PGND|VSS)$/.test(p)) return 'pwr_in';
  if (/^(VOUT|REG_OUT)$/.test(p)) return 'pwr_out';
  if (/^(TX|TXD|MOSI|SCK|SCLK|OUT|DO|Q)$/.test(p)) return 'out';
  if (/^(RX|RXD|MISO|IN|DI|EN|RST|RESET|CS|SS|CLK)$/.test(p)) return 'in';
  if (/^(SDA|SCL|I2C|IO|GPIO|D\d+|A\d+)$/.test(p)) return 'bi';
  return 'passive';
}

export interface ErcFinding {
  code: 'OUT_CONFLICT' | 'VOLTAGE_MISMATCH' | 'UNDRIVEN_PWR' | 'UNCONNECTED_PIN';
  severity: 'error' | 'warning';
  net?: string;
  message: string;
}

/** ERC: Detect two output or power-output pins driving the same net. */
export function checkOutputConflicts(pins: ErcPinNode[]): ErcFinding[] {
  const byNet = new Map<string, ErcPinNode[]>();
  for (const p of pins) {
    if (!p.net) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const findings: ErcFinding[] = [];
  for (const [net, list] of byNet) {
    const drivers = list.filter((p) => p.direction === 'out' || p.direction === 'pwr_out');
    if (drivers.length > 1) {
      findings.push({
        code: 'OUT_CONFLICT',
        severity: 'error',
        net,
        message: `Net "${net}" has ${drivers.length} competing outputs (${drivers.map((d) => `${d.instanceId}.${d.pin}`).join(', ')})`
      });
    }
  }
  return findings;
}

/** ERC: Detect 5 V outputs wired to 3.3 V non-tolerant inputs on the same net. */
export function checkVoltageDomainMismatch(pins: ErcPinNode[]): ErcFinding[] {
  const byNet = new Map<string, ErcPinNode[]>();
  for (const p of pins) {
    if (!p.net) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const findings: ErcFinding[] = [];
  for (const [net, list] of byNet) {
    const highOut = list.find((p) => (p.direction === 'out' || p.direction === 'pwr_out') && (p.voltageV ?? 0) >= 4.5);
    if (!highOut) continue;
    for (const target of list) {
      if ((target.direction === 'in' || target.direction === 'bi') && (target.voltageV ?? 5) <= 3.6 && !target.tolerant5V) {
        findings.push({
          code: 'VOLTAGE_MISMATCH',
          severity: 'warning',
          net,
          message: `5 V output ${highOut.instanceId}.${highOut.pin} drives 3.3 V non-tolerant pin ${target.instanceId}.${target.pin} on "${net}"`
        });
      }
    }
  }
  return findings;
}

/** ERC: Detect power input pins on nets that lack any power output driver. */
export function checkUndrivenPowerInputs(pins: ErcPinNode[]): ErcFinding[] {
  const byNet = new Map<string, ErcPinNode[]>();
  for (const p of pins) {
    if (!p.net) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const findings: ErcFinding[] = [];
  for (const [net, list] of byNet) {
    const hasPwrIn = list.some((p) => p.direction === 'pwr_in');
    const hasPwrOut = list.some((p) => p.direction === 'pwr_out');
    if (hasPwrIn && !hasPwrOut) {
      findings.push({
        code: 'UNDRIVEN_PWR',
        severity: 'warning',
        net,
        message: `Power net "${net}" has power input pin(s) without a power output or PWR_FLAG`
      });
    }
  }
  return findings;
}

/** ERC: Detect unconnected pins that are not marked with a No-Connect flag. */
export function checkUnconnectedPins(pins: ErcPinNode[]): ErcFinding[] {
  return pins
    .filter((p) => !p.net && !p.noConnect)
    .map((p) => ({
      code: 'UNCONNECTED_PIN',
      severity: 'warning',
      message: `Unconnected pin ${p.instanceId}.${p.pin} is missing a No-Connect flag`
    }));
}

/* Schematic annotation, component search/replace & ERC waiver helpers (strict TypeScript, zero deps). */
import type { CircuitInstance, Netlist } from '../types/schemarick.d.ts';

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

interface ErcWaiver {
  pattern: string;
  comment: string;
}

export interface ErcExclusionLocation {
  instanceId?: string;
  pin?: string;
  net?: string;
  sheet?: string;
}

export interface ErcExclusion {
  ruleId: string;
  location: ErcExclusionLocation;
  reason: string;
  createdAt?: string;
}

function ercLocationKey(location: ErcExclusionLocation): string {
  return [location.sheet, location.instanceId, location.pin, location.net]
    .map((part) => String(part ?? '').trim().toLowerCase())
    .join('\u0000');
}

/** Manage project-scoped ERC waiver/ignore entries with explanatory comments. */
export class ErcWaiverList {
  private waivers: ErcWaiver[] = [];
  private exclusions: ErcExclusion[] = [];

  add(pattern: string, comment = ''): void {
    const clean = String(pattern || '').trim();
    if (!clean) return; // Never allow blank global waiver pattern
    this.waivers.push({ pattern: clean, comment: String(comment || '').trim() });
  }

  remove(pattern: string): void {
    this.waivers = this.waivers.filter((w) => w.pattern !== pattern);
  }

  isWaived(message: string): boolean {
    const lower = String(message || '').toLowerCase();
    return this.waivers.some((w) => w.pattern.length > 0 && lower.includes(w.pattern.toLowerCase()));
  }

  list(): ErcWaiver[] {
    return this.waivers.slice();
  }

  /**
   * Add a scoped exclusion. Rule id, at least one location field, and an audit
   * reason are all mandatory; wildcard/blank global disables are rejected.
   */
  addExclusion(ruleId: string, location: ErcExclusionLocation, reason: string, createdAt?: string): boolean {
    const rule = String(ruleId ?? '').trim();
    const why = String(reason ?? '').trim();
    if (!rule || rule === '*' || /^(all|any)$/i.test(rule)) return false;
    if (!why) return false;
    const clean: ErcExclusionLocation = {};
    for (const key of ['instanceId', 'pin', 'net', 'sheet'] as const) {
      const value = String(location?.[key] ?? '').trim();
      if (value) clean[key] = value;
    }
    if (!Object.keys(clean).length) return false;
    const duplicate = this.exclusions.some(
      (e) => e.ruleId.toLowerCase() === rule.toLowerCase() && ercLocationKey(e.location) === ercLocationKey(clean)
    );
    if (duplicate) return false;
    this.exclusions.push({ ruleId: rule, location: clean, reason: why, ...(createdAt ? { createdAt } : {}) });
    return true;
  }

  /** True when a finding for `ruleId` at `location` has an explicit, reasoned exclusion. */
  isExcluded(ruleId: string, location: ErcExclusionLocation): boolean {
    const rule = String(ruleId ?? '').trim().toLowerCase();
    if (!rule) return false;
    return this.exclusions.some((exclusion) => {
      if (exclusion.ruleId.toLowerCase() !== rule) return false;
      return (Object.keys(exclusion.location) as Array<keyof ErcExclusionLocation>).every(
        (key) => String(exclusion.location[key] ?? '').trim().toLowerCase() === String(location?.[key] ?? '').trim().toLowerCase()
      );
    });
  }

  /** Full audit trail of scoped exclusions (rule id, location, reason). */
  auditTrail(): ErcExclusion[] {
    return this.exclusions.map((e) => ({ ...e, location: { ...e.location } }));
  }

  toJSON(): string {
    return JSON.stringify({ waivers: this.waivers, exclusions: this.exclusions });
  }

  static fromJSON(json: string): ErcWaiverList {
    const list = new ErcWaiverList();
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(json ?? '{}'));
    } catch {
      return list;
    }
    const record = (parsed ?? {}) as Record<string, unknown>;
    if (Array.isArray(record.waivers)) {
      for (const w of record.waivers) {
        if (!w || typeof w !== 'object') continue;
        const waiver = w as Record<string, unknown>;
        list.add(String(waiver.pattern ?? ''), String(waiver.comment ?? ''));
      }
    }
    if (Array.isArray(record.exclusions)) {
      for (const e of record.exclusions) {
        if (!e || typeof e !== 'object') continue;
        const exclusion = e as Record<string, unknown>;
        list.addExclusion(
          String(exclusion.ruleId ?? ''),
          (exclusion.location ?? {}) as ErcExclusionLocation,
          String(exclusion.reason ?? ''),
          typeof exclusion.createdAt === 'string' ? exclusion.createdAt : undefined
        );
      }
    }
    return list;
  }
}

interface AnnotationScheme {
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

interface TitleBlockMeta {
  title: string;
  author?: string;
  revision?: string;
  date?: string;
  sheet?: string;
  sheetIndex?: number;
  sheetTotal?: number;
  company?: string;
  approval?: string;
}

function escXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Render a compact ISO-style schematic title block `<g>` SVG snippet at `(x, y)`. */
export function renderTitleBlockSvg(meta: TitleBlockMeta, x: number, y: number, w = 220, h = 72): string {
  const rev = String(meta.revision ?? '1.0');
  const sheetTotal = Number.isFinite(meta.sheetTotal) ? Math.max(1, Math.floor(meta.sheetTotal as number)) : undefined;
  const sheetIndex = Number.isFinite(meta.sheetIndex) ? Math.max(1, Math.floor(meta.sheetIndex as number)) : undefined;
  const sheet = meta.sheet ?? (sheetIndex && sheetTotal ? `${Math.min(sheetIndex, sheetTotal)} / ${sheetTotal}` : '1 / 1');
  const date = meta.date ?? new Date().toISOString().slice(0, 10);
  const author = meta.author ?? 'Schemarick';
  const title = meta.title || 'Untitled';
  return (
    `<g class="title-block" transform="translate(${x},${y})">` +
    `<rect x="0" y="0" width="${w}" height="${h}" fill="#0f172a" stroke="#64748b" stroke-width="1"/>` +
    `<line x1="0" y1="24" x2="${w}" y2="24" stroke="#475569" stroke-width="0.75"/>` +
    `<line x1="0" y1="58" x2="${w}" y2="58" stroke="#475569" stroke-width="0.75"/>` +
    `<line x1="${w - 64}" y1="24" x2="${w - 64}" y2="58" stroke="#475569" stroke-width="0.75"/>` +
    `<text x="8" y="16" font-size="11" font-weight="600" fill="#e2e8f0">${escXml(title)}</text>` +
    (meta.company ? `<text x="${w - 8}" y="16" text-anchor="end" font-size="8" fill="#cbd5e1">${escXml(meta.company)}</text>` : '') +
    `<text x="8" y="38" font-size="8.5" fill="#94a3b8">Author: ${escXml(author)}</text>` +
    `<text x="8" y="51" font-size="8.5" fill="#94a3b8">Date: ${escXml(date)}</text>` +
    `<text x="${w - 56}" y="38" font-size="8.5" fill="#94a3b8">Rev: ${escXml(rev)}</text>` +
    `<text x="${w - 56}" y="51" font-size="8.5" fill="#94a3b8">Sheet ${escXml(sheet)}</text>` +
    (meta.approval ? `<text x="8" y="67" font-size="8" fill="#94a3b8">Approval: ${escXml(meta.approval)}</text>` : '') +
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

type PinDirection = 'in' | 'out' | 'bi' | 'tri' | 'pwr_in' | 'pwr_out' | 'passive' | 'open_collector' | 'nc';

interface ErcPinNode {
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
  code: 'OUT_CONFLICT' | 'PWR_CONFLICT' | 'VOLTAGE_MISMATCH' | 'UNDRIVEN_PWR' | 'UNDRIVEN_INPUT' | 'UNCONNECTED_PIN';
  severity: 'error' | 'warning';
  net?: string;
  message: string;
}

export interface ErcConflictOptions {
  /** Severity for output-to-output conflicts; `off` suppresses the finding. */
  outputSeverity?: 'error' | 'warning' | 'off';
  /** Severity for power-output-to-power-output conflicts; `off` suppresses the finding. */
  powerSeverity?: 'error' | 'warning' | 'off';
}

/** ERC: Detect two output or power-output pins driving the same net. */
export function checkOutputConflicts(pins: ErcPinNode[], opts: ErcConflictOptions = {}): ErcFinding[] {
  const outputSeverity = opts.outputSeverity ?? 'error';
  const powerSeverity = opts.powerSeverity ?? 'error';
  const byNet = new Map<string, ErcPinNode[]>();
  for (const p of pins) {
    if (!p.net) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const findings: ErcFinding[] = [];
  for (const [net, list] of byNet) {
    const outputs = list.filter((p) => p.direction === 'out');
    const powerOuts = list.filter((p) => p.direction === 'pwr_out');
    if (outputs.length > 1 && outputSeverity !== 'off') {
      findings.push({
        code: 'OUT_CONFLICT',
        severity: outputSeverity,
        net,
        message: `Net "${net}" has ${outputs.length} competing outputs (${outputs.map((d) => `${d.instanceId}.${d.pin}`).join(', ')})`
      });
    }
    if (powerOuts.length > 1 && powerSeverity !== 'off') {
      findings.push({
        code: 'PWR_CONFLICT',
        severity: powerSeverity,
        net,
        message: `Net "${net}" has ${powerOuts.length} competing power outputs (${powerOuts.map((d) => `${d.instanceId}.${d.pin}`).join(', ')})`
      });
    }
    if (outputs.length >= 1 && powerOuts.length >= 1 && outputSeverity !== 'off') {
      findings.push({
        code: 'OUT_CONFLICT',
        severity: outputSeverity,
        net,
        message: `Net "${net}" ties a logic output (${outputs.map((d) => `${d.instanceId}.${d.pin}`).join(', ')}) to a power output (${powerOuts.map((d) => `${d.instanceId}.${d.pin}`).join(', ')})`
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

export interface UndrivenInputOptions {
  /** Net names carrying a PWR_FLAG marker; these satisfy power-input pins. */
  pwrFlagNets?: Iterable<string>;
  /** Also check logic input pins (default true). */
  checkInputs?: boolean;
}

/** ERC: Detect power-input pins without a power driver/PWR_FLAG and input pins without any driver. */
export function checkUndrivenPowerInputs(pins: ErcPinNode[], opts: UndrivenInputOptions = {}): ErcFinding[] {
  const pwrFlags = new Set(Array.from(opts.pwrFlagNets ?? [], (n) => String(n).trim().toUpperCase()));
  const checkInputs = opts.checkInputs !== false;
  const byNet = new Map<string, ErcPinNode[]>();
  for (const p of pins) {
    if (!p.net) continue;
    const list = byNet.get(p.net) ?? [];
    list.push(p);
    byNet.set(p.net, list);
  }
  const findings: ErcFinding[] = [];
  for (const [net, list] of byNet) {
    if (pwrFlags.has(String(net).trim().toUpperCase())) continue;
    const hasPwrIn = list.some((p) => p.direction === 'pwr_in');
    const hasPwrOut = list.some((p) => p.direction === 'pwr_out');
    if (hasPwrIn && !hasPwrOut) {
      findings.push({
        code: 'UNDRIVEN_PWR',
        severity: 'warning',
        net,
        message: `Power net "${net}" has power input pin(s) without a power output or PWR_FLAG`
      });
      continue;
    }
    if (!checkInputs) continue;
    const inputs = list.filter((p) => p.direction === 'in');
    if (!inputs.length) continue;
    const hasDriver = list.some(
      (p) => p.direction === 'out' || p.direction === 'bi' || p.direction === 'tri' || p.direction === 'open_collector' || p.direction === 'pwr_out'
    );
    if (!hasDriver) {
      findings.push({
        code: 'UNDRIVEN_INPUT',
        severity: 'warning',
        net,
        message: `Net "${net}" has input pin(s) (${inputs.map((p) => `${p.instanceId}.${p.pin}`).join(', ')}) but no output driver or PWR_FLAG`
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

/* ------------------------------------------------------------------------- *
 * Domain 5 hardening: ERC issue model, annotation, pin electrical types,    *
 * SI value parsing, exclusions, report formats, rule profiles, and checks.  *
 * ------------------------------------------------------------------------- */

export type ErcSeverity = 'error' | 'warning' | 'info';

export interface ErcLocation {
  instanceId?: string | undefined;
  pin?: string;
  net?: string;
  sheet?: string;
  /** Alternate component reference used by external ERC producers. */
  component?: string;
}

export interface ErcIssue {
  rule: string;
  severity: ErcSeverity;
  message: string;
  location?: ErcLocation;
}

export interface RefdesEntry { id: string; k: string; sheet?: string }

function splitRefdes(k: string): { base: string; unit: string; full: string } {
  const full = String(k ?? '').trim().toUpperCase();
  const m = /^([A-Z_]+)(\d+)([A-Z])?$/.exec(full);
  if (!m) return { base: full, unit: '', full };
  return { base: `${m[1]}${m[2]}`, unit: m[3] ?? '', full };
}

/** ERC: flag duplicate reference designators across sheets (multi-unit U1A/U1B are distinct). */
export function checkDuplicateRefdes(
  instances: readonly RefdesEntry[],
  sheetOf?: (entry: RefdesEntry) => string | undefined
): ErcIssue[] {
  const groups = new Map<string, RefdesEntry[]>();
  for (const inst of instances) {
    const parsed = splitRefdes(inst.k);
    if (!parsed.full) continue;
    const key = `${parsed.base}\u0000${parsed.unit}`;
    groups.set(key, [...(groups.get(key) ?? []), inst]);
  }
  const issues: ErcIssue[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const [base, unit] = key.split('\u0000');
    const ref = `${base}${unit}`;
    const sheets = [...new Set(list.map((i) => sheetOf?.(i) ?? i.sheet).filter((s): s is string => !!s))].sort();
    const firstInstance = list[0];
    if (!firstInstance) continue;
    issues.push({
      rule: 'DUPLICATE_REFDES',
      severity: 'error',
      message: `Duplicate reference designator ${ref} on ${list.length} instances (${list.map((i) => i.id).join(', ')})${sheets.length ? ` across sheets ${sheets.join(', ')}` : ''}.`,
      location: { instanceId: firstInstance.id, ...(sheets[0] ? { sheet: sheets[0] } : {}) }
    });
  }
  return issues.sort((a, b) => a.message.localeCompare(b.message));
}

export interface AnnotationInstance extends CircuitInstance {
  /** Designator is user-locked and must not be renumbered. */
  locked?: boolean;
  /** Unit letter for multi-unit parts (A, B, C, P for a power unit). */
  unit?: string;
  /** Shared group id for units of the same physical part. */
  partGroup?: string;
}

export interface AnnotationOptions {
  startIndex?: number;
  order?: 'row' | 'col';
  prefixFor?: (inst: AnnotationInstance) => string;
}

/**
 * Annotate instances while preserving locked designators and multi-unit suffixes
 * (U1A/U1B/U1C). Units that share a `partGroup` (or an existing base ref) receive
 * one common number.
 */
export function annotateInstances(
  instances: readonly AnnotationInstance[],
  opts: AnnotationOptions = {}
): CircuitInstance[] {
  const order = opts.order ?? 'row';
  const prefixFor = opts.prefixFor ?? ((inst: AnnotationInstance) => refPrefixForSlug(inst.slug));
  const startRaw = opts.startIndex;
  const start = typeof startRaw === 'number' && Number.isFinite(startRaw) ? Math.max(1, Math.floor(startRaw)) : 1;
  const indexed = instances.map((inst, index) => ({ inst, index }));
  indexed.sort((a, b) =>
    order === 'col'
      ? (a.inst.x - b.inst.x) || (a.inst.y - b.inst.y) || (a.index - b.index)
      : (a.inst.y - b.inst.y) || (a.inst.x - b.inst.x) || (a.index - b.index)
  );
  const isLocked = (inst: AnnotationInstance) => inst.locked === true || inst.params?.locked === true;
  const parsedOf = (inst: AnnotationInstance) => splitRefdes(inst.k);
  const unitOf = (inst: AnnotationInstance) => {
    const explicit = inst.unit ?? (typeof inst.params?.unit === 'string' ? inst.params.unit : undefined);
    return String(explicit ?? parsedOf(inst).unit).toUpperCase();
  };

  const groups = new Map<string, Array<{ inst: AnnotationInstance; order: number }>>();
  for (const { inst, index } of indexed) {
    const parsed = parsedOf(inst);
    const unit = unitOf(inst);
    const groupKey = unit
      ? inst.partGroup ?? `units:${parsed.base || `${prefixFor(inst)}?`}`
      : `single:${inst.id}`;
    groups.set(groupKey, [...(groups.get(groupKey) ?? []), { inst, order: index }]);
  }

  const usedByPrefix = new Map<string, Set<number>>();
  const reserve = (prefix: string, n: number) => {
    const set = usedByPrefix.get(prefix) ?? new Set<number>();
    set.add(n);
    usedByPrefix.set(prefix, set);
  };
  const nextFor = (prefix: string) => {
    const used = usedByPrefix.get(prefix) ?? new Set<number>();
    let n = start;
    while (used.has(n)) n++;
    used.add(n);
    usedByPrefix.set(prefix, used);
    return n;
  };

  const orderedGroups = [...groups.entries()].sort(
    (a, b) => Math.min(...a[1].map((m) => m.order)) - Math.min(...b[1].map((m) => m.order))
  );

  // Reserve numbers held by locked designators first so new refs never collide.
  for (const [, members] of orderedGroups) {
    const locked = members.find((m) => isLocked(m.inst));
    if (!locked) continue;
    const parsed = parsedOf(locked.inst);
    const prefix = parsed.base.replace(/\d+$/, '') || prefixFor(locked.inst);
    const num = Number.parseInt(/(\d+)$/.exec(parsed.base)?.[1] ?? '', 10);
    if (Number.isFinite(num)) reserve(prefix, num);
  }

  const assigned = new Map<string, string>();
  for (const [, members] of orderedGroups) {
    const sorted = members.slice().sort((a, b) => a.order - b.order);
    const locked = sorted.find((m) => isLocked(m.inst));
    const firstMember = sorted[0];
    if (!firstMember) continue;
    let prefix = prefixFor(firstMember.inst);
    let number = 0;
    if (locked) {
      const parsed = parsedOf(locked.inst);
      prefix = parsed.base.replace(/\d+$/, '') || prefix;
      number = Number.parseInt(/(\d+)$/.exec(parsed.base)?.[1] ?? '', 10) || 0;
    }
    if (!number) number = nextFor(prefix);
    for (const member of sorted) {
      if (isLocked(member.inst)) {
        assigned.set(member.inst.id, member.inst.k);
        continue;
      }
      assigned.set(member.inst.id, `${prefix}${number}${unitOf(member.inst)}`);
    }
  }
  return instances.map((inst) => ({ ...inst, k: assigned.get(inst.id) ?? inst.k }));
}

export interface MultiUnitMember {
  instanceId: string;
  unit?: string;
  slug: string;
  footprint?: string;
}

export interface MultiUnitPart {
  partGroup: string;
  refBase: string;
  members: readonly MultiUnitMember[];
  requiredUnits?: readonly string[];
}

/** ERC: detect conflicting multi-unit assignments (duplicate/missing units, mixed symbol or footprint). */
export function checkMultiUnitConflicts(parts: readonly MultiUnitPart[]): ErcIssue[] {
  const issues: ErcIssue[] = [];
  const seenBases = new Map<string, string>();
  for (const part of parts) {
    const group = String(part.partGroup || part.refBase || '').trim();
    const base = String(part.refBase ?? '').trim().toUpperCase();
    if (base) {
      const other = seenBases.get(base);
      if (other && other !== group) {
        issues.push({
          rule: 'MULTI_UNIT_REF_CONFLICT',
          severity: 'error',
          message: `Reference base ${base} is shared by part groups "${other}" and "${group}".`,
          location: { instanceId: part.members[0]?.instanceId }
        });
      } else {
        seenBases.set(base, group);
      }
    }
    const units = new Map<string, string[]>();
    for (const member of part.members) {
      const unit = String(member.unit ?? '').trim().toUpperCase();
      units.set(unit, [...(units.get(unit) ?? []), member.instanceId]);
    }
    for (const [unit, ids] of units) {
      if (ids.length > 1) {
        issues.push({
          rule: 'MULTI_UNIT_DUPLICATE',
          severity: 'error',
          message: `Part ${base || group} has ${ids.length} members assigned to unit "${unit || '(default)'}" (${ids.join(', ')}).`,
          location: { instanceId: ids[1] }
        });
      }
      if (unit && !/^[A-Z]$/.test(unit)) {
        issues.push({
          rule: 'MULTI_UNIT_BAD_LETTER',
          severity: 'warning',
          message: `Part ${base || group} uses non-standard unit letter "${unit}".`,
          location: { instanceId: ids[0] }
        });
      }
    }
    for (const required of part.requiredUnits ?? []) {
      const key = String(required).toUpperCase();
      if (!units.has(key)) {
        issues.push({
          rule: 'MULTI_UNIT_MISSING',
          severity: 'error',
          message: `Part ${base || group} is missing required unit "${key}"${key === 'P' ? ' (power unit)' : ''}.`,
          location: { instanceId: part.members[0]?.instanceId }
        });
      }
    }
    const slugs = [...new Set(part.members.map((m) => m.slug).filter(Boolean))].sort();
    if (slugs.length > 1) {
      issues.push({
        rule: 'MULTI_UNIT_SYMBOL_MISMATCH',
        severity: 'error',
        message: `Part ${base || group} mixes different symbols: ${slugs.join(', ')}.`,
        location: { instanceId: part.members[0]?.instanceId }
      });
    }
    const footprints = [...new Set(part.members.map((m) => String(m.footprint ?? '').trim()).filter(Boolean))].sort();
    if (footprints.length > 1) {
      issues.push({
        rule: 'MULTI_UNIT_FOOTPRINT_MISMATCH',
        severity: 'error',
        message: `Part ${base || group} mixes different footprints: ${footprints.join(', ')}.`,
        location: { instanceId: part.members[0]?.instanceId }
      });
    }
  }
  return issues;
}

export type PinElectricalType =
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'tri_state'
  | 'passive'
  | 'power_in'
  | 'power_out'
  | 'open_collector'
  | 'no_connect';

export const PIN_ELECTRICAL_TYPES: readonly PinElectricalType[] = [
  'input',
  'output',
  'bidirectional',
  'tri_state',
  'passive',
  'power_in',
  'power_out',
  'open_collector',
  'no_connect'
];

/** Normalize an electrical pin type from common KiCad/IEC spellings. */
export function normalizePinElectricalType(raw: string): PinElectricalType | null {
  const key = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases: Record<string, PinElectricalType> = {
    in: 'input',
    input: 'input',
    out: 'output',
    output: 'output',
    bi: 'bidirectional',
    bidir: 'bidirectional',
    bidirectional: 'bidirectional',
    io: 'bidirectional',
    tri: 'tri_state',
    tri_state: 'tri_state',
    tristate: 'tri_state',
    passive: 'passive',
    pass: 'passive',
    pwr_in: 'power_in',
    power_in: 'power_in',
    power: 'power_in',
    pwr_out: 'power_out',
    power_out: 'power_out',
    oc: 'open_collector',
    open_collector: 'open_collector',
    opencollector: 'open_collector',
    nc: 'no_connect',
    no_connect: 'no_connect',
    not_connected: 'no_connect',
    unconnected: 'no_connect'
  };
  return aliases[key] ?? null;
}

/** Infer the electrical pin type from an explicit type, PinDef type, or pin label. */
export function classifyPinElectricalType(pin: {
  id: string;
  name?: string;
  type?: string;
  electricalType?: string;
}): PinElectricalType {
  const explicit = pin.electricalType ? normalizePinElectricalType(pin.electricalType) : null;
  if (explicit) return explicit;
  const byType = pin.type ? normalizePinElectricalType(pin.type) : null;
  if (byType) return byType;
  const t = String(pin.type ?? '').toLowerCase().replace(/-/g, '_');
  if (t === 'power' || t === 'gnd') return 'power_in';
  if (t === 'analog_in') return 'input';
  if (t === 'analog_out' || t === 'pwm') return 'output';
  if (t === 'digital' || t === 'i2c' || t === 'spi' || t === 'uart') return 'bidirectional';
  if (t === 'signal') return 'passive';
  const label = String(pin.name ?? pin.id ?? '').trim().toUpperCase();
  if (/^(NC|DNC|N\/C)$/.test(label)) return 'no_connect';
  const dir = classifyPinDirection(label);
  if (dir === 'pwr_in') return 'power_in';
  if (dir === 'pwr_out') return 'power_out';
  if (dir === 'out') return 'output';
  if (dir === 'in') return 'input';
  if (dir === 'bi') return 'bidirectional';
  if (dir === 'tri') return 'tri_state';
  return 'passive';
}

export interface NoConnectPinState {
  instanceId: string;
  pin: string;
  noConnect: boolean;
  attachedWires?: number;
  attachedLabels?: number;
}

/** ERC: No-Connect pins must have zero attached wires or labels. */
export function checkNoConnectPins(pins: readonly NoConnectPinState[]): ErcIssue[] {
  const issues: ErcIssue[] = [];
  for (const pin of pins) {
    if (!pin.noConnect) continue;
    const wires = Math.max(0, pin.attachedWires ?? 0);
    const labels = Math.max(0, pin.attachedLabels ?? 0);
    if (wires || labels) {
      issues.push({
        rule: 'NC_ATTACHED',
        severity: 'error',
        message: `No-Connect pin ${pin.instanceId}.${pin.pin} has ${wires} wire(s) and ${labels} label(s) attached.`,
        location: { instanceId: pin.instanceId, pin: pin.pin }
      });
    }
  }
  return issues;
}

export interface DanglingNetInput {
  nets?: ReadonlyArray<{ id: number | string; pins: readonly string[]; labels?: readonly string[] }>;
  wires?: ReadonlyArray<{ a: string; b: string }>;
  labels?: ReadonlyArray<{ name: string; attachedPins: number }>;
}

/** ERC: warn about single-pin nets, self-connected wires, and unattached net labels. */
export function checkDanglingNets(input: DanglingNetInput): ErcIssue[] {
  const issues: ErcIssue[] = [];
  for (const net of input.nets ?? []) {
    if (net.pins.length === 1) {
      issues.push({
        rule: 'DANGLING_NET',
        severity: 'warning',
        message: `Net ${net.id} has a single pin (${net.pins[0]}) and is dangling.`,
        location: { net: String(net.id) }
      });
    } else if (net.pins.length === 0) {
      issues.push({
        rule: 'EMPTY_NET',
        severity: 'info',
        message: `Net ${net.id} has no pins.`,
        location: { net: String(net.id) }
      });
    }
  }
  for (const [i, wire] of (input.wires ?? []).entries()) {
    if (wire.a === wire.b) {
      issues.push({
        rule: 'SINGLE_NODE_WIRE',
        severity: 'warning',
        message: `Wire ${i + 1} connects node ${wire.a} to itself.`,
        location: { net: wire.a }
      });
    }
  }
  for (const label of input.labels ?? []) {
    if (label.attachedPins <= 0) {
      issues.push({
        rule: 'UNCONNECTED_LABEL',
        severity: 'warning',
        message: `Net label "${label.name}" is not attached to any pin.`,
        location: { net: label.name }
      });
    }
  }
  return issues;
}

export interface FootprintResolvable {
  id: string;
  k: string;
  slug: string;
  footprint?: string;
  params?: Record<string, unknown>;
}

/** ERC: every symbol must have a valid, non-empty footprint mapping before PCB transfer. */
export function validateFootprintMappings(
  instances: readonly FootprintResolvable[],
  resolve?: (inst: FootprintResolvable) => string | undefined
): ErcIssue[] {
  const issues: ErcIssue[] = [];
  for (const inst of instances) {
    const raw = resolve
      ? resolve(inst)
      : inst.footprint ?? (typeof inst.params?.footprint === 'string' ? inst.params.footprint : '');
    const footprint = String(raw ?? '').trim();
    if (!footprint) {
      issues.push({
        rule: 'MISSING_FOOTPRINT',
        severity: 'error',
        message: `${inst.k || inst.id} (${inst.slug}) has no footprint mapping.`,
        location: { instanceId: inst.id }
      });
      continue;
    }
    if (footprint.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9_.:+/\-]*$/.test(footprint)) {
      issues.push({
        rule: 'INVALID_FOOTPRINT',
        severity: 'error',
        message: `${inst.k || inst.id} has invalid footprint "${footprint}".`,
        location: { instanceId: inst.id }
      });
    }
  }
  return issues;
}

/** Verify symbol pin numbers match footprint pad numbers 1:1. */
export function checkPinPadMapping(
  symbolPins: readonly string[],
  footprintPads: readonly string[]
): { ok: boolean; unmappedPins: string[]; extraPads: string[]; duplicatePins: string[] } {
  const clean = (values: readonly string[]) => values.map((v) => String(v ?? '').trim()).filter(Boolean);
  const pins = clean(symbolPins);
  const pads = new Set(clean(footprintPads));
  const pinSet = new Set(pins);
  const duplicatePins = [...new Set(pins.filter((p, i) => pins.indexOf(p) !== i))].sort();
  const unmappedPins = [...new Set(pins.filter((p) => !pads.has(p)))].sort();
  const extraPads = [...pads].filter((p) => !pinSet.has(p)).sort();
  return { ok: !unmappedPins.length && !extraPads.length && !duplicatePins.length, unmappedPins, extraPads, duplicatePins };
}

export interface PcbTransferPart {
  id: string;
  k: string;
  slug: string;
  footprint?: string;
  params?: Record<string, unknown>;
  /** Pin numbers/ids the symbol exposes; required to prove 1:1 pad coverage. */
  symbolPins?: readonly string[];
}

export interface PcbTransferPinPadIssue {
  instanceId: string;
  k: string;
  footprint: string;
  unmappedPins: string[];
  extraPads: string[];
  duplicatePins: string[];
}

export interface PcbTransferGateResult {
  ok: boolean;
  blocked: boolean;
  footprintIssues: ErcIssue[];
  pinPadIssues: PcbTransferPinPadIssue[];
  unverified: Array<{ instanceId: string; k: string; reason: string }>;
  summary: string;
}

/**
 * 0225/0226: hard gate before schematic -> PCB transfer. Every symbol needs a
 * valid, non-empty footprint mapping AND its pin numbers must match the
 * footprint pad numbers 1:1; a footprint whose pads cannot be resolved is
 * blocked as unverified instead of being transferred on trust.
 */
export function gatePcbTransfer(
  parts: readonly PcbTransferPart[],
  opts: {
    resolveFootprint?: (part: PcbTransferPart) => string | undefined;
    resolvePads?: (part: PcbTransferPart, footprint: string) => readonly string[] | undefined;
  } = {}
): PcbTransferGateResult {
  const footprintIssues = validateFootprintMappings(parts, opts.resolveFootprint);
  const blockedIds = new Set(footprintIssues.map((issue) => issue.location?.instanceId).filter((id): id is string => !!id));
  const pinPadIssues: PcbTransferPinPadIssue[] = [];
  const unverified: PcbTransferGateResult['unverified'] = [];
  for (const part of parts) {
    if (blockedIds.has(part.id)) continue;
    const footprint = String(
      (opts.resolveFootprint ? opts.resolveFootprint(part) : part.footprint ?? part.params?.footprint) ?? ''
    ).trim();
    const symbolPins = (part.symbolPins ?? []).map((pin) => String(pin ?? '').trim()).filter(Boolean);
    if (!symbolPins.length) {
      unverified.push({ instanceId: part.id, k: part.k, reason: 'symbol exposes no pin numbers' });
      continue;
    }
    const pads = opts.resolvePads?.(part, footprint);
    if (!pads) {
      unverified.push({ instanceId: part.id, k: part.k, reason: `no pad list available for footprint "${footprint}"` });
      continue;
    }
    const mapping = checkPinPadMapping(symbolPins, pads);
    if (!mapping.ok) {
      pinPadIssues.push({
        instanceId: part.id,
        k: part.k,
        footprint,
        unmappedPins: mapping.unmappedPins,
        extraPads: mapping.extraPads,
        duplicatePins: mapping.duplicatePins
      });
    }
  }
  const blocked = footprintIssues.length > 0 || pinPadIssues.length > 0 || unverified.length > 0;
  const summary = blocked
    ? `PCB transfer blocked: ${footprintIssues.length} footprint issue(s), ${pinPadIssues.length} pin/pad mismatch(es), ${unverified.length} unverified part(s).`
    : `PCB transfer ready: ${parts.length} part(s) verified.`;
  return { ok: !blocked, blocked, footprintIssues, pinPadIssues, unverified, summary };
}

export type SiValueKind =
  | 'resistance'
  | 'capacitance'
  | 'inductance'
  | 'voltage'
  | 'current'
  | 'power'
  | 'frequency'
  | 'unknown';

export interface ParsedSiValue {
  raw: string;
  valid: boolean;
  value: number | null;
  unit: string;
  kind: SiValueKind;
  multiplier: number;
  mantissa: number | null;
  ambiguous: boolean;
  reason?: string;
}

const SI_MULTIPLIERS: Readonly<Record<string, number>> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  'µ': 1e-6,
  'μ': 1e-6,
  m: 1e-3,
  R: 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9
};

/**
 * Strict SI component-value parser (`4k7`, `10uF`, `100n`, `2M2`, `1R5`).
 * Unitless values with n/u/p multipliers are treated as capacitance, otherwise resistance.
 */
export function parseSiValue(raw: string): ParsedSiValue {
  const text = String(raw ?? '').trim();
  const base: ParsedSiValue = {
    raw: text,
    valid: false,
    value: null,
    unit: '',
    kind: 'unknown',
    multiplier: 1,
    mantissa: null,
    ambiguous: false
  };
  if (!text) return { ...base, reason: 'Empty value.' };
  if (text.length > 32) return { ...base, reason: 'Value is too long.' };
  const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))([pnuµμkKMGmR]?)(\d*)([A-Za-zµμΩ]*)$/.exec(text);
  if (!m) return { ...base, reason: 'Not a recognized SI component value.' };
  const whole = Number.parseFloat(m[1] ?? '');
  const multChar = m[2] ?? '';
  const fracDigits = m[3] ?? '';
  const unitRaw = m[4] ?? '';
  if (fracDigits && !multChar) return { ...base, reason: 'Infix digits require a multiplier (e.g. 4k7).' };
  const multiplier = multChar ? SI_MULTIPLIERS[multChar] ?? 1 : 1;
  const fraction = fracDigits ? Number.parseFloat(`0.${fracDigits}`) : 0;
  const sign = whole < 0 ? -1 : 1;
  const mantissa = sign * (Math.abs(whole) + fraction);
  const value = mantissa * multiplier;
  if (!Number.isFinite(value)) return { ...base, reason: 'Value is not finite.' };
  if (value < 0) return { ...base, reason: 'Component value must not be negative.' };
  if (value > 1e15) return { ...base, reason: 'Value exceeds the 1e15 safety cap.' };

  const unitNorm = unitRaw.toLowerCase();
  let kind: SiValueKind = 'unknown';
  let unit = unitRaw;
  if (!unitRaw) {
    if (multChar === 'n' || multChar === 'u' || multChar === 'p' || multChar === 'µ' || multChar === 'μ') {
      kind = 'capacitance';
      unit = 'F';
    } else {
      kind = 'resistance';
      unit = 'Ω';
    }
  } else if (unitNorm === 'r' || unitNorm === 'ohm' || unitNorm === 'ohms' || unitNorm === 'ω' || unitNorm === 'e') {
    kind = 'resistance';
    unit = 'Ω';
  } else if (unitNorm === 'f') {
    kind = 'capacitance';
    unit = 'F';
  } else if (unitNorm === 'h') {
    kind = 'inductance';
    unit = 'H';
  } else if (unitNorm === 'v') {
    kind = 'voltage';
    unit = 'V';
  } else if (unitNorm === 'a') {
    kind = 'current';
    unit = 'A';
  } else if (unitNorm === 'w') {
    kind = 'power';
    unit = 'W';
  } else if (unitNorm === 'hz') {
    kind = 'frequency';
    unit = 'Hz';
  } else {
    return { ...base, value, mantissa, multiplier, unit: unitRaw, reason: `Unknown unit "${unitRaw}".` };
  }

  let ambiguous = false;
  let reason: string | undefined;
  if (!unitRaw && (multChar === 'M' || multChar === 'm')) {
    ambiguous = true;
    reason = `Case-sensitive multiplier "${multChar}" without a unit; write ${multChar === 'M' ? 'MΩ' : 'mΩ'} or the full unit.`;
  }
  if (unitNorm === 'f' && !multChar && Math.abs(value) >= 1) {
    ambiguous = true;
    reason = 'Bare "F" may be a typo for "uF" (microfarad).';
  }
  if (multChar === 'M' && unitNorm === 'f') {
    ambiguous = true;
    reason = 'Megafarad is unusual; check the intended capacitance.';
  }
  return {
    raw: text,
    valid: true,
    value,
    unit,
    kind,
    multiplier,
    mantissa,
    ambiguous,
    ...(reason ? { reason } : {})
  };
}

/** ERC lint: invalid, ambiguous (`10M`/`10m`, bare `F`), or zero component values. */
export function lintComponentValues(values: ReadonlyArray<{ ref: string; value: string }>): ErcIssue[] {
  const issues: ErcIssue[] = [];
  for (const entry of values) {
    const parsed = parseSiValue(entry.value);
    if (!parsed.valid) {
      issues.push({
        rule: 'VALUE_INVALID',
        severity: 'error',
        message: `${entry.ref}: ${parsed.reason ?? 'invalid value'} ("${entry.value}")`,
        location: { instanceId: entry.ref }
      });
      continue;
    }
    if (parsed.ambiguous) {
      issues.push({
        rule: 'VALUE_AMBIGUOUS',
        severity: 'warning',
        message: `${entry.ref}: ${parsed.reason ?? 'ambiguous value notation'} ("${entry.value}")`,
        location: { instanceId: entry.ref }
      });
    }
    if (parsed.value === 0) {
      issues.push({
        rule: 'VALUE_ZERO',
        severity: 'warning',
        message: `${entry.ref}: value "${entry.value}" parses to zero.`,
        location: { instanceId: entry.ref }
      });
    }
  }
  return issues;
}

export interface ErcReportMeta {
  title?: string;
  project?: string;
  generatedAt?: string;
  toolVersion?: string;
}

function ercSeverityCounts(issues: readonly ErcIssue[]): { error: number; warning: number; info: number } {
  const counts = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) counts[issue.severity]++;
  return counts;
}

/** ERC report as stable JSON with a severity summary. */
export function ercReportJson(issues: readonly ErcIssue[], meta: ErcReportMeta = {}): string {
  return JSON.stringify(
    {
      tool: 'Schemarick Studio',
      version: meta.toolVersion ?? '1.0',
      generatedAt: meta.generatedAt ?? new Date().toISOString(),
      project: meta.project ?? 'untitled',
      summary: ercSeverityCounts(issues),
      issues: issues.map((issue) => ({
        rule: issue.rule,
        severity: issue.severity,
        message: issue.message,
        location: issue.location ?? {}
      }))
    },
    null,
    2
  );
}

function csvQuote(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** ERC report as RFC-4180 CSV. */
export function ercReportCsv(issues: readonly ErcIssue[]): string {
  const lines = ['Rule,Severity,Message,Instance,Pin,Net,Sheet'];
  for (const issue of issues) {
    lines.push(
      [
        issue.rule,
        issue.severity,
        issue.message,
        issue.location?.instanceId ?? '',
        issue.location?.pin ?? '',
        issue.location?.net ?? '',
        issue.location?.sheet ?? ''
      ].map(csvQuote).join(',')
    );
  }
  return lines.join('\n') + '\n';
}

/** ERC report as SARIF 2.1.0 for CI code-scanning uploads. */
export function ercReportSarif(issues: readonly ErcIssue[], meta: ErcReportMeta = {}): string {
  const ruleIds = [...new Set(issues.map((issue) => issue.rule))].sort();
  const rules = ruleIds.map((id) => ({ id, name: id, shortDescription: { text: id } }));
  const results = issues.map((issue) => {
    const loc = issue.location;
    const logicalName = loc
      ? [loc.sheet, loc.instanceId, loc.pin, loc.net].filter(Boolean).join('/') || 'schematic'
      : 'schematic';
    return {
      ruleId: issue.rule,
      level: issue.severity === 'error' ? 'error' : issue.severity === 'warning' ? 'warning' : 'note',
      message: { text: issue.message },
      locations: [
        {
          logicalLocations: [
            {
              name: logicalName,
              fullyQualifiedName: logicalName,
              kind: loc?.pin ? 'pin' : loc?.net ? 'net' : 'component'
            }
          ]
        }
      ]
    };
  });
  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'Schemarick Studio',
              version: meta.toolVersion ?? '1.0',
              rules
            }
          },
          results
        }
      ]
    },
    null,
    2
  );
}

function pdfEscapeText(text: string): string {
  return String(text ?? '')
    .replace(/[\\()]/g, (c) => `\\${c}`)
    .replace(/[^\x20-\x7E]/g, '?');
}

function wrapPdfLine(text: string, maxChars = 92): string[] {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/** ERC report as a valid multi-page PDF (Helvetica text, non-ASCII replaced safely). */
export function ercReportPdf(issues: readonly ErcIssue[], meta: ErcReportMeta = {}): string {
  const summary = ercSeverityCounts(issues);
  const lines: string[] = [
    meta.title ?? 'ERC Report',
    ...(meta.project ? [`Project: ${meta.project}`] : []),
    `Generated: ${meta.generatedAt ?? new Date().toISOString()}`,
    `Summary: ${summary.error} error(s), ${summary.warning} warning(s), ${summary.info} info`,
    ''
  ];
  for (const issue of issues) {
    const loc = issue.location
      ? [issue.location.sheet, issue.location.instanceId, issue.location.pin, issue.location.net].filter(Boolean).join('/')
      : '';
    lines.push(`[${issue.severity.toUpperCase()}] ${issue.rule}${loc ? ` @ ${loc}` : ''}`);
    lines.push(...wrapPdfLine(issue.message).map((line) => `  ${line}`));
  }
  if (!issues.length) lines.push('No ERC issues found.');

  const perPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (!pages.length) pages.push(['No ERC issues found.']);

  const fontNum = 3;
  const pageNums = pages.map((_, i) => 4 + i * 2);
  const contentNums = pages.map((_, i) => 5 + i * 2);
  const bodies: string[] = [];
  bodies[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  bodies[1] = `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  bodies[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((pageLines, i) => {
    const commands = ['BT', '/F1 9 Tf', '40 752 Td'];
    pageLines.forEach((line, idx) => {
      commands.push(`${idx ? '0 -15 Td ' : ''}(${pdfEscapeText(line)}) Tj`);
    });
    commands.push('ET');
    const stream = commands.join('\n');
    const pageNum = pageNums[i];
    const contentNum = contentNums[i];
    if (pageNum === undefined || contentNum === undefined) return;
    bodies[pageNum - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 ${fontNum} 0 R >> >> /Contents ${contentNum} 0 R >>`;
    bodies[contentNum - 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 0; i < bodies.length; i++) {
    offsets[i] = pdf.length;
    pdf += `${i + 1} 0 obj\n${bodies[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

export type ErcProfileId = 'strict-industrial' | 'relaxed-prototyping';

export interface ErcRuleProfile {
  id: ErcProfileId;
  name: string;
  severityOverrides: Record<string, ErcSeverity>;
  disabledRules: string[];
}

/** Built-in ERC rule profiles: strict industrial vs relaxed prototyping. */
export const ERC_RULE_PROFILES: Readonly<Record<ErcProfileId, ErcRuleProfile>> = {
  'strict-industrial': {
    id: 'strict-industrial',
    name: 'Strict Industrial',
    severityOverrides: {
      UNCONNECTED_PIN: 'error',
      UNDRIVEN_PWR: 'error',
      UNDRIVEN_INPUT: 'error',
      VALUE_AMBIGUOUS: 'error'
    },
    disabledRules: []
  },
  'relaxed-prototyping': {
    id: 'relaxed-prototyping',
    name: 'Relaxed Prototyping',
    severityOverrides: {
      UNCONNECTED_PIN: 'info',
      UNDRIVEN_PWR: 'warning',
      UNDRIVEN_INPUT: 'warning',
      VALUE_AMBIGUOUS: 'warning'
    },
    disabledRules: []
  }
};

/** Per-project ERC profile selection with JSON persistence. */
export class ErcProfileStore {
  private byProject = new Map<string, ErcProfileId>();

  set(projectId: string, profile: ErcProfileId): void {
    const id = String(projectId ?? '').trim();
    if (!id) throw new Error('Project id must not be empty.');
    if (!ERC_RULE_PROFILES[profile]) throw new Error(`Unknown ERC profile "${profile}".`);
    this.byProject.set(id, profile);
  }

  get(projectId: string): ErcProfileId {
    return this.byProject.get(String(projectId ?? '').trim()) ?? 'strict-industrial';
  }

  remove(projectId: string): boolean {
    return this.byProject.delete(String(projectId ?? '').trim());
  }

  list(): Array<{ projectId: string; profile: ErcProfileId }> {
    return [...this.byProject.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([projectId, profile]) => ({ projectId, profile }));
  }

  toJSON(): string {
    return JSON.stringify(this.list());
  }

  static fromJSON(json: string): ErcProfileStore {
    const store = new ErcProfileStore();
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(json ?? '[]'));
    } catch {
      return store;
    }
    if (!Array.isArray(parsed)) return store;
    for (const row of parsed) {
      if (!row || typeof row !== 'object') continue;
      const record = row as Record<string, unknown>;
      const projectId = String(record.projectId ?? '').trim();
      const profile = String(record.profile ?? '');
      if (projectId && (profile === 'strict-industrial' || profile === 'relaxed-prototyping')) {
        store.byProject.set(projectId, profile);
      }
    }
    return store;
  }

  /** Apply the project's profile to a set of issues (severity overrides + disabled rules). */
  apply(projectId: string, issues: readonly ErcIssue[]): ErcIssue[] {
    const profile = ERC_RULE_PROFILES[this.get(projectId)];
    const disabled = new Set(profile.disabledRules);
    const out: ErcIssue[] = [];
    for (const issue of issues) {
      if (disabled.has(issue.rule)) continue;
      const severity = profile.severityOverrides[issue.rule];
      out.push(severity ? { ...issue, severity } : issue);
    }
    return out;
  }
}

export interface HiddenPowerPinState {
  instanceId: string;
  ref: string;
  pin: string;
  net?: string;
  unit?: string;
}

/** ERC: hidden power pins on multi-gate ICs must map to an active rail net. */
export function checkHiddenPowerPins(
  pins: readonly HiddenPowerPinState[],
  activeRailNets: Iterable<string>
): ErcIssue[] {
  const rails = new Set(
    Array.from(activeRailNets, (rail) => String(rail).trim().toUpperCase()).filter(Boolean)
  );
  const issues: ErcIssue[] = [];
  for (const pin of pins) {
    const net = String(pin.net ?? '').trim();
    const where = `${pin.ref || pin.instanceId}${pin.unit ? pin.unit : ''}.${pin.pin}`;
    if (!net) {
      issues.push({
        rule: 'HIDDEN_POWER_UNMAPPED',
        severity: 'warning',
        message: `Hidden power pin ${where} is not mapped to any rail net.`,
        location: { instanceId: pin.instanceId, pin: pin.pin }
      });
    } else if (!rails.has(net.toUpperCase())) {
      issues.push({
        rule: 'HIDDEN_POWER_OFF_RAIL',
        severity: 'warning',
        message: `Hidden power pin ${where} maps to "${net}", which is not an active rail (${[...rails].sort().join(', ') || 'none'}).`,
        location: { instanceId: pin.instanceId, pin: pin.pin, net }
      });
    }
  }
  return issues;
}

export interface IndustrialPartMeta {
  mpn?: string;
  voltageRatingV?: number | null;
  powerRatingW?: number | null;
}

export interface IndustrialInstanceMeta {
  id: string;
  k: string;
  meta?: IndustrialPartMeta;
}

/** Industrial ERC: warn about missing MPN, voltage rating, or power rating. */
export function checkIndustrialMetadata(
  instances: readonly IndustrialInstanceMeta[],
  profile: ErcProfileId = 'strict-industrial'
): ErcIssue[] {
  const strict = profile === 'strict-industrial';
  const issues: ErcIssue[] = [];
  for (const inst of instances) {
    const meta = inst.meta ?? {};
    const ref = inst.k || inst.id;
    if (!String(meta.mpn ?? '').trim()) {
      issues.push({
        rule: 'MISSING_MPN',
        severity: strict ? 'error' : 'info',
        message: `${ref} is missing a manufacturer part number (MPN).`,
        location: { instanceId: inst.id }
      });
    }
    const voltage =
      typeof meta.voltageRatingV === 'number' && Number.isFinite(meta.voltageRatingV) && meta.voltageRatingV > 0
        ? meta.voltageRatingV
        : null;
    if (voltage === null) {
      issues.push({
        rule: 'MISSING_VOLTAGE_RATING',
        severity: strict ? 'warning' : 'info',
        message: `${ref} is missing a valid voltage rating.`,
        location: { instanceId: inst.id }
      });
    }
    const power =
      typeof meta.powerRatingW === 'number' && Number.isFinite(meta.powerRatingW) && meta.powerRatingW > 0
        ? meta.powerRatingW
        : null;
    if (power === null) {
      issues.push({
        rule: 'MISSING_POWER_RATING',
        severity: strict ? 'warning' : 'info',
        message: `${ref} is missing a valid power rating.`,
        location: { instanceId: inst.id }
      });
    }
  }
  return issues;
}

/** Severity breakdown used by the ERC status bar, inspector, and release gate. */
export function summarizeErcSeverities(
  issues: ReadonlyArray<{ severity?: string; kind?: string }>
): { error: number; warning: number; info: number; total: number; label: string } {
  const counts = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) {
    const severity =
      issue.severity ??
      (issue.kind === 'error' ? 'error' : issue.kind === 'warn' || issue.kind === 'warning' ? 'warning' : 'info');
    if (severity === 'error') counts.error++;
    else if (severity === 'warning') counts.warning++;
    else counts.info++;
  }
  const total = counts.error + counts.warning + counts.info;
  return {
    ...counts,
    total,
    label: total ? `${total} (${counts.error}E/${counts.warning}W/${counts.info}I)` : 'OK'
  };
}

export interface ErcReleaseGate {
  pass: boolean;
  blockers: ErcIssue[];
  warnings: ErcIssue[];
  summary: string;
}

/** Release gate: block manufacturing export while ERC errors remain (warnings optional). */
export function evaluateErcReleaseGate(
  issues: readonly ErcIssue[],
  opts: { allowWarnings?: boolean; profile?: ErcProfileId } = {}
): ErcReleaseGate {
  const profile = opts.profile ? ERC_RULE_PROFILES[opts.profile] : undefined;
  const normalized = profile
    ? issues
        .filter((issue) => !profile.disabledRules.includes(issue.rule))
        .map((issue) => ({ ...issue, severity: profile.severityOverrides[issue.rule] ?? issue.severity }))
    : issues.slice();
  const blockers = normalized.filter((issue) => issue.severity === 'error');
  const warnings = normalized.filter((issue) => issue.severity === 'warning');
  const allowWarnings = opts.allowWarnings !== false;
  const pass = blockers.length === 0 && (allowWarnings || warnings.length === 0);
  return { pass, blockers, warnings, summary: `${blockers.length} blocker(s), ${warnings.length} warning(s)` };
}

export interface AnnotationEntry {
  ref: string;
  slug?: string;
  footprint?: string;
  value?: string;
}

export interface AnnotationDiff {
  added: AnnotationEntry[];
  removed: AnnotationEntry[];
  changed: Array<{ ref: string; from: AnnotationEntry; to: AnnotationEntry; fields: string[] }>;
  unchanged: number;
  duplicateRefs: string[];
  summary: string;
}

/** Diff two annotation sets (forward: Schematic → PCB; backward: PCB → Schematic). */
export function diffAnnotationSets(
  from: readonly AnnotationEntry[],
  to: readonly AnnotationEntry[]
): AnnotationDiff {
  const group = (entries: readonly AnnotationEntry[]) => {
    const map = new Map<string, AnnotationEntry[]>();
    for (const entry of entries) {
      const ref = String(entry.ref ?? '').trim().toUpperCase();
      if (!ref) continue;
      map.set(ref, [...(map.get(ref) ?? []), { ...entry, ref }]);
    }
    return map;
  };
  const fromMap = group(from);
  const toMap = group(to);
  const duplicateRefs = [...new Set([...fromMap.keys(), ...toMap.keys()])]
    .filter((ref) => (fromMap.get(ref)?.length ?? 0) > 1 || (toMap.get(ref)?.length ?? 0) > 1)
    .sort();
  const added: AnnotationEntry[] = [];
  const removed: AnnotationEntry[] = [];
  const changed: AnnotationDiff['changed'] = [];
  let unchanged = 0;
  for (const ref of [...new Set([...fromMap.keys(), ...toMap.keys()])].sort()) {
    const a = fromMap.get(ref)?.[0];
    const b = toMap.get(ref)?.[0];
    if (!a && b) { added.push(b); continue; }
    if (a && !b) { removed.push(a); continue; }
    if (!a || !b) continue;
    const fields: string[] = [];
    for (const key of ['slug', 'footprint', 'value'] as const) {
      if (String(a[key] ?? '') !== String(b[key] ?? '')) fields.push(key);
    }
    if (fields.length) changed.push({ ref, from: a, to: b, fields });
    else unchanged++;
  }
  const summary =
    `${added.length} added, ${removed.length} removed, ${changed.length} changed, ${unchanged} unchanged` +
    (duplicateRefs.length ? `, ${duplicateRefs.length} duplicate ref(s)` : '');
  return { added, removed, changed, unchanged, duplicateRefs, summary };
}

export interface FocusableFinding {
  net?: number | null;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  instId?: string;
  ref?: string;
}

export interface ErcFocusTarget {
  net: number | null;
  centerX: number | null;
  centerY: number | null;
  zoom: number;
  panX: number | null;
  panY: number | null;
}

/**
 * Compute the zoom/pan needed to centre an ERC finding. The canvas transform
 * uses `transform-origin: center`, so pan = zoom * (viewportCenter - target).
 */
export function computeErcFocus(
  finding: FocusableFinding,
  viewport: { width: number; height: number },
  currentZoom = 1,
  targetZoom = 1.6
): ErcFocusTarget {
  const net = typeof finding.net === 'number' && finding.net >= 0 ? finding.net : null;
  const hasBox = Number.isFinite(finding.x) && Number.isFinite(finding.y);
  const centerX = hasBox
    ? (finding.x as number) + (Number.isFinite(finding.w) ? (finding.w as number) / 2 : 0)
    : null;
  const centerY = hasBox
    ? (finding.y as number) + (Number.isFinite(finding.h) ? (finding.h as number) / 2 : 0)
    : null;
  const zoom = hasBox
    ? Math.max(0.25, Math.min(4, Math.max(Number.isFinite(currentZoom) ? currentZoom : 1, targetZoom)))
    : Number.isFinite(currentZoom)
      ? currentZoom
      : 1;
  const vw = Number.isFinite(viewport.width) && viewport.width > 0 ? viewport.width : 0;
  const vh = Number.isFinite(viewport.height) && viewport.height > 0 ? viewport.height : 0;
  return {
    net,
    centerX,
    centerY,
    zoom,
    panX: centerX != null && vw ? zoom * (vw / 2 - centerX) : null,
    panY: centerY != null && vh ? zoom * (vh / 2 - centerY) : null
  };
}

export interface NetlistChecksumInput {
  groups: ReadonlyArray<{ id?: string | number; pins: readonly string[] }>;
}

export interface NetlistParity {
  equal: boolean;
  checksumA: string;
  checksumB: string;
  onlyInA: string[];
  onlyInB: string[];
  moved: Array<{ pin: string; from: string; to: string }>;
}

/** Canonicalize a netlist into sorted, deduplicated pin groups (net ids/order do not matter). */
export function canonicalNetlistGroups(input: NetlistChecksumInput): Array<{ pins: string[] }> {
  const groups = (input.groups ?? [])
    .map((group) => [...new Set((group.pins ?? []).map((pin) => String(pin ?? '').trim()).filter(Boolean))].sort())
    .filter((pins) => pins.length > 0);
  const seen = new Set<string>();
  const unique: Array<{ pins: string[] }> = [];
  for (const pins of groups) {
    const key = pins.join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ pins });
  }
  return unique.sort((a, b) => a.pins.join('\u0000').localeCompare(b.pins.join('\u0000')));
}

function fnv1aHex(text: string): string {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Stable FNV-1a checksum over a canonical netlist. */
export function netlistChecksum(input: NetlistChecksumInput): string {
  return fnv1aHex(canonicalNetlistGroups(input).map((group) => group.pins.join(',')).join('\n'));
}

/** Compare two netlists by checksum and report pin-level differences. */
export function compareNetlistChecksums(a: NetlistChecksumInput, b: NetlistChecksumInput): NetlistParity {
  const groupsA = canonicalNetlistGroups(a);
  const groupsB = canonicalNetlistGroups(b);
  const checksumA = fnv1aHex(groupsA.map((group) => group.pins.join(',')).join('\n'));
  const checksumB = fnv1aHex(groupsB.map((group) => group.pins.join(',')).join('\n'));
  const pinGroup = (groups: Array<{ pins: string[] }>) => {
    const map = new Map<string, string>();
    for (const group of groups) for (const pin of group.pins) map.set(pin, group.pins.join(','));
    return map;
  };
  const mapA = pinGroup(groupsA);
  const mapB = pinGroup(groupsB);
  const onlyInA = [...mapA.keys()].filter((pin) => !mapB.has(pin)).sort();
  const onlyInB = [...mapB.keys()].filter((pin) => !mapA.has(pin)).sort();
  const moved: Array<{ pin: string; from: string; to: string }> = [];
  for (const [pin, from] of mapA) {
    const to = mapB.get(pin);
    if (to !== undefined && to !== from) moved.push({ pin, from, to });
  }
  moved.sort((x, y) => x.pin.localeCompare(y.pin));
  return { equal: checksumA === checksumB, checksumA, checksumB, onlyInA, onlyInB, moved };
}

export interface CanonicalNetlist {
  groups: Array<{ id: number; pins: string[] }>;
  checksum: string;
}

/**
 * 0201: project the simulator's one Netlist into the canonical representation
 * shared by ERC, PCB parity checks and every exporter. Pin keys stay
 * `instanceId:pinId`, are deduplicated/sorted, and net ids are re-numbered
 * deterministically so two equivalent netlists always checksum identically.
 */
export function canonicalNetlistFromNets(nets: Netlist | null | undefined): CanonicalNetlist {
  const pinKey = (pin: unknown): string => {
    if (typeof pin === 'string') return pin.trim();
    if (pin && typeof pin === 'object') {
      const p = pin as { inst?: unknown; pin?: unknown };
      const inst = String(p.inst ?? '').trim();
      const id = String(p.pin ?? '').trim();
      return inst && id ? `${inst}:${id}` : '';
    }
    return '';
  };
  const raw = Array.isArray(nets?.list)
    ? nets.list.map((net) => [...new Set((net?.pins ?? []).map(pinKey).filter(Boolean))].sort())
    : [];
  const groups = canonicalNetlistGroups({ groups: raw.map((pins) => ({ pins })) });
  return {
    groups: groups.map((group, id) => ({ id, pins: group.pins })),
    checksum: netlistChecksum({ groups })
  };
}

export interface GateUnitRef {
  instanceId: string;
  k: string;
  unit?: string;
  partGroup?: string;
  pinNets?: Record<string, string>;
}

export interface PinAssignment {
  instanceId: string;
  pin: string;
  net: string;
}

export interface PinSwapResult {
  assignments: PinAssignment[];
  ok: boolean;
  errors: string[];
  backAnnotation: Array<{ instanceId: string; pin: string; from: string; to: string }>;
}

/** Swap the nets of two pins on one instance (pin swap) and emit the back-annotation delta. */
export function swapPinAssignments(
  assignments: readonly PinAssignment[],
  instanceId: string,
  pinA: string,
  pinB: string
): PinSwapResult {
  const copy = assignments.map((assignment) => ({ ...assignment }));
  const a = copy.find((assignment) => assignment.instanceId === instanceId && assignment.pin === pinA);
  const b = copy.find((assignment) => assignment.instanceId === instanceId && assignment.pin === pinB);
  const errors: string[] = [];
  if (pinA === pinB) errors.push('Cannot swap a pin with itself.');
  if (!a || !b) errors.push('Both pins must exist on the instance.');
  if (a && b && a.net === b.net) errors.push('Both pins are already on the same net; nothing to swap.');
  if (errors.length || !a || !b) return { assignments: copy, ok: false, errors, backAnnotation: [] };
  const fromA = a.net;
  const fromB = b.net;
  a.net = fromB;
  b.net = fromA;
  return {
    assignments: copy,
    ok: true,
    errors: [],
    backAnnotation: [
      { instanceId, pin: pinA, from: fromA, to: fromB },
      { instanceId, pin: pinB, from: fromB, to: fromA }
    ]
  };
}

export interface GateSwapResult {
  instances: GateUnitRef[];
  ok: boolean;
  errors: string[];
  swapped: [string, string] | null;
  backAnnotation: Array<{ instanceId: string; from: string; to: string }>;
}

/**
 * Swap two units of a multi-unit part (gate swap), keeping the base designator
 * and validating that both units expose the same pin set before back-annotating.
 */
export function swapGateUnits(
  instances: readonly GateUnitRef[],
  instanceA: string,
  instanceB: string
): GateSwapResult {
  const copy = instances.map((inst) => ({
    ...inst,
    ...(inst.pinNets ? { pinNets: { ...inst.pinNets } } : {})
  }));
  const a = copy.find((inst) => inst.instanceId === instanceA);
  const b = copy.find((inst) => inst.instanceId === instanceB);
  const errors: string[] = [];
  if (!a || !b) errors.push('Both gate instances must exist.');
  if (a && b) {
    if (a.instanceId === b.instanceId) errors.push('Cannot swap a gate with itself.');
    if (a.partGroup && b.partGroup && a.partGroup !== b.partGroup) errors.push('Gates belong to different parts.');
    const unitA = String(a.unit ?? '').toUpperCase();
    const unitB = String(b.unit ?? '').toUpperCase();
    if (!unitA || !unitB) errors.push('Both gates need a unit letter.');
    else if (unitA === unitB) errors.push('Both gates have the same unit letter.');
    const pinsA = Object.keys(a.pinNets ?? {}).sort();
    const pinsB = Object.keys(b.pinNets ?? {}).sort();
    if (pinsA.length !== pinsB.length || pinsA.some((pin, i) => pin !== pinsB[i])) {
      errors.push('Gates expose different pin sets; swapping would not preserve electrical equivalence.');
    }
  }
  if (errors.length || !a || !b) {
    return { instances: copy, ok: false, errors, swapped: null, backAnnotation: [] };
  }
  const unitA = String(a.unit ?? '').toUpperCase();
  const unitB = String(b.unit ?? '').toUpperCase();
  const baseOf = (k: string) => String(k ?? '').replace(/[A-Z]$/i, '');
  a.unit = unitB;
  b.unit = unitA;
  a.k = `${baseOf(a.k)}${unitB}`;
  b.k = `${baseOf(b.k)}${unitA}`;
  return {
    instances: copy,
    ok: true,
    errors: [],
    swapped: [a.instanceId, b.instanceId],
    backAnnotation: [
      { instanceId: a.instanceId, from: unitA, to: unitB },
      { instanceId: b.instanceId, from: unitB, to: unitA }
    ]
  };
}

export type HeadlessPinDirection =
  | 'in'
  | 'out'
  | 'bi'
  | 'tri'
  | 'pwr_in'
  | 'pwr_out'
  | 'passive'
  | 'open_collector'
  | 'nc';

export interface HeadlessPin {
  instanceId: string;
  pin: string;
  net?: string;
  direction?: HeadlessPinDirection;
  noConnect?: boolean;
  voltageV?: number;
  tolerant5V?: boolean;
  attachedWires?: number;
  attachedLabels?: number;
}

export interface HeadlessErcInput {
  instances?: ReadonlyArray<{
    id: string;
    k: string;
    slug?: string;
    footprint?: string;
    params?: Record<string, unknown>;
  }>;
  pins?: ReadonlyArray<HeadlessPin>;
  nets?: ReadonlyArray<{ id: number | string; pins: readonly string[]; labels?: readonly string[] }>;
  wires?: ReadonlyArray<{ a: string; b: string }>;
  labels?: ReadonlyArray<{ name: string; attachedPins: number }>;
  noConnectPins?: ReadonlyArray<NoConnectPinState>;
  values?: ReadonlyArray<{ ref: string; value: string }>;
  industrial?: ReadonlyArray<IndustrialInstanceMeta>;
  pwrFlagNets?: readonly string[];
  profile?: ErcProfileId;
}

/**
 * Pure headless ERC entry point shared by the CLI runner and tests: runs
 * reference, pin-direction, No-Connect, dangling-net, footprint, value, and
 * industrial metadata checks with a rule profile.
 */
export function runHeadlessErc(input: HeadlessErcInput): {
  issues: ErcIssue[];
  summary: { error: number; warning: number; info: number; total: number; label: string };
} {
  const instances = input.instances ?? [];
  const issues: ErcIssue[] = [];

  issues.push(...checkDuplicateRefdes(instances.map((inst) => ({ id: inst.id, k: inst.k }))));
  issues.push(
    ...validateFootprintMappings(
      instances.map((inst) => ({
        id: inst.id,
        k: inst.k,
        slug: inst.slug ?? '',
        ...(inst.footprint !== undefined ? { footprint: inst.footprint } : {}),
        ...(inst.params !== undefined ? { params: inst.params } : {})
      }))
    )
  );

  const pinNodes = (input.pins ?? []).map((pin) => ({
    instanceId: pin.instanceId,
    pin: pin.pin,
    net: pin.net ?? '',
    direction: pin.direction ?? 'passive',
    ...(pin.voltageV !== undefined ? { voltageV: pin.voltageV } : {}),
    ...(pin.tolerant5V !== undefined ? { tolerant5V: pin.tolerant5V } : {}),
    ...(pin.noConnect !== undefined ? { noConnect: pin.noConnect } : {})
  }));
  const findingToIssue = (finding: ErcFinding): ErcIssue => ({
    rule: finding.code,
    severity: finding.severity,
    message: finding.message,
    ...(finding.net != null ? { location: { net: finding.net } } : {})
  });
  issues.push(...checkOutputConflicts(pinNodes).map(findingToIssue));
  issues.push(
    ...checkUndrivenPowerInputs(pinNodes, input.pwrFlagNets ? { pwrFlagNets: input.pwrFlagNets } : {}).map(findingToIssue)
  );
  issues.push(
    ...checkNoConnectPins(
      input.noConnectPins ??
        (input.pins ?? [])
          .filter((pin) => pin.noConnect)
          .map((pin) => ({
            instanceId: pin.instanceId,
            pin: pin.pin,
            noConnect: true,
            ...(pin.attachedWires !== undefined ? { attachedWires: pin.attachedWires } : {}),
            ...(pin.attachedLabels !== undefined ? { attachedLabels: pin.attachedLabels } : {})
          }))
    )
  );
  issues.push(
    ...checkDanglingNets({
      ...(input.nets ? { nets: input.nets } : {}),
      ...(input.wires ? { wires: input.wires } : {}),
      ...(input.labels ? { labels: input.labels } : {})
    })
  );
  if (input.values) issues.push(...lintComponentValues(input.values));
  if (input.industrial) {
    issues.push(...checkIndustrialMetadata(input.industrial, input.profile ?? 'strict-industrial'));
  }

  const profile = ERC_RULE_PROFILES[input.profile ?? 'strict-industrial'];
  const disabled = new Set(profile.disabledRules);
  const ranked = { error: 0, warning: 1, info: 2 };
  const reported = issues
    .filter((issue) => !disabled.has(issue.rule))
    .map((issue) => ({ ...issue, severity: profile.severityOverrides[issue.rule] ?? issue.severity }))
    .sort((a, b) => ranked[a.severity] - ranked[b.severity] || a.rule.localeCompare(b.rule) || a.message.localeCompare(b.message));
  return { issues: reported, summary: summarizeErcSeverities(reported) };
}

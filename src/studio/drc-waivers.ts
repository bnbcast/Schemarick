/* DRC waiver workflow, BOM compliance gates and signed release governance.
 * Waivers are fingerprinted to the exact violation geometry/net: if the board changes
 * underneath a waiver it becomes stale and is invalidated automatically.
 */
import {
  assertIsoTimestamp, assertNonEmptyString, stableHash
} from './drc-util.ts';
import {
  getDrcRule, type DrcSeverity
} from './drc-rules.ts';
import {
  analyzeBomRisk, runElectricalAssertions,
  type AssertionResult, type BomRiskItem, type ElectricalAssertion,
  type ReleaseGateCheck, type SimulationSnapshot
} from './industrial-engine.ts';
import type { DrcReport, DrcViolation, DrcWaivedEntry } from './drc-checks.ts';
import type { DrcWaiver, DrcWaiverInput } from './drc-contracts.ts';

export type { DrcWaiver, DrcWaiverInput } from './drc-contracts.ts';

export interface WaiverApplyResult {
  active: DrcViolation[];
  waived: DrcWaivedEntry[];
  stale: DrcWaiver[];
  expired: DrcWaiver[];
}

export interface WaiverSignOff {
  approver: string;
  timestamp: string;
  signature: string;
  waiverCount: number;
  staleCount: number;
}

export function fingerprintViolation(violation: Pick<DrcViolation, 'fingerprint'>): string {
  return violation.fingerprint;
}

function waiverId(input: DrcWaiverInput): string {
  return `WV-${stableHash(`${input.ruleId}|${input.fingerprint}|${input.approver}|${input.timestamp}`).slice(0, 10)}`;
}

export function createWaiver(input: DrcWaiverInput): DrcWaiver {
  getDrcRule(input.ruleId);
  assertNonEmptyString(input.fingerprint, 'Waiver fingerprint');
  assertNonEmptyString(input.approver, 'Waiver approver');
  assertNonEmptyString(input.reason, 'Waiver reason');
  assertIsoTimestamp(input.timestamp, 'Waiver timestamp');
  if (input.expiresAt !== undefined) assertIsoTimestamp(input.expiresAt, 'Waiver expiresAt');
  return Object.freeze({ ...input, id: waiverId(input) });
}

/** Registry of approved exceptions. `apply` automatically prunes stale/expired waivers. */
export class WaiverRegistry {
  private waivers: DrcWaiver[] = [];

  add(input: DrcWaiverInput | DrcWaiver): DrcWaiver {
    const waiver = 'id' in input ? input : createWaiver(input);
    if (this.waivers.some((w) => w.id === waiver.id)) return waiver;
    this.waivers.push(waiver);
    return waiver;
  }

  remove(id: string): boolean {
    const before = this.waivers.length;
    this.waivers = this.waivers.filter((w) => w.id !== id);
    return this.waivers.length !== before;
  }

  clear(): void {
    this.waivers = [];
  }

  list(): ReadonlyArray<DrcWaiver> {
    return [...this.waivers];
  }

  get(id: string): DrcWaiver | undefined {
    return this.waivers.find((w) => w.id === id);
  }

  count(): number {
    return this.waivers.length;
  }

  /**
   * Match waivers against the current violations. Waivers whose fingerprint no longer
   * appears (geometry or net changed) are stale; expired ones are expired. Both are
   * removed from the registry so they can never silently keep suppressing a new defect.
   */
  apply(violations: ReadonlyArray<DrcViolation>, nowIso: string = new Date().toISOString()): WaiverApplyResult {
    const now = Date.parse(nowIso);
    const active: DrcViolation[] = [];
    const waived: DrcWaivedEntry[] = [];
    const stale: DrcWaiver[] = [];
    const expired: DrcWaiver[] = [];
    const usedWaivers = new Set<string>();
    for (const violation of violations) {
      const waiver = this.waivers.find((w) => w.fingerprint === violation.fingerprint && w.ruleId === violation.ruleId);
      if (waiver && waiver.expiresAt !== undefined && Date.parse(waiver.expiresAt) < now) {
        expired.push(waiver);
        active.push(violation);
      } else if (waiver) {
        waived.push({ violation, waiverId: waiver.id });
        usedWaivers.add(waiver.id);
      } else {
        active.push(violation);
      }
    }
    for (const waiver of this.waivers) {
      if (usedWaivers.has(waiver.id)) continue;
      if (expired.some((e) => e.id === waiver.id)) continue;
      if (waiver.expiresAt !== undefined && Date.parse(waiver.expiresAt) < now) expired.push(waiver);
      else stale.push(waiver);
    }
    const invalidIds = new Set([...stale, ...expired].map((w) => w.id));
    if (invalidIds.size > 0) this.waivers = this.waivers.filter((w) => !invalidIds.has(w.id));
    return { active, waived, stale, expired };
  }

  /** Explicit sign-off for the waived portion of a release; signature binds the waivers. */
  signOff(approver: string, timestamp: string, staleCount = 0): WaiverSignOff {
    assertNonEmptyString(approver, 'Sign-off approver');
    assertIsoTimestamp(timestamp, 'Sign-off timestamp');
    const fingerprints = this.waivers.map((w) => `${w.id}:${w.fingerprint}`).sort();
    return {
      approver,
      timestamp,
      waiverCount: this.waivers.length,
      staleCount,
      signature: stableHash(`${approver}|${timestamp}|${fingerprints.join(',')}|${staleCount}`)
    };
  }
}

export function verifyWaiverSignOff(
  signOff: WaiverSignOff,
  waivers: ReadonlyArray<{ id: string; fingerprint: string }>,
  staleCount = 0
): boolean {
  const fingerprints = waivers.map((w) => `${w.id}:${w.fingerprint}`).sort();
  return signOff.signature === stableHash(`${signOff.approver}|${signOff.timestamp}|${fingerprints.join(',')}|${staleCount}`);
}

// ---------------------------------------------------------------------------
// BOM lifecycle / compliance gates
// ---------------------------------------------------------------------------
export interface BomComplianceItem extends BomRiskItem {
  rohs: boolean;
  reach: boolean;
  conflictMinerals: boolean;
}

export interface BomGateResult {
  blocked: boolean;
  violations: DrcViolation[];
  riskScore: number;
  atRiskSkus: number;
  complianceMissing: number;
  waivedSlugs: string[];
}

/** Item 0385/0386: NRND/EOL and missing compliance flags block release unless waived. */
export function evaluateBomComplianceGate(
  items: ReadonlyArray<BomComplianceItem>,
  waivedSlugs: ReadonlyArray<string> = []
): BomGateResult {
  const waived = new Set(waivedSlugs);
  const violations: DrcViolation[] = [];
  for (const item of items) {
    if (item.lifecycle !== 'Active' && !waived.has(item.slug)) {
      violations.push(makeBomViolation('DRC-BOM-001', `${item.slug} lifecycle is ${item.lifecycle}`, item.slug));
    }
    const missing: string[] = [];
    if (!item.rohs) missing.push('RoHS');
    if (!item.reach) missing.push('REACH');
    if (!item.conflictMinerals) missing.push('conflict-minerals');
    if (missing.length > 0 && !waived.has(item.slug)) {
      violations.push(makeBomViolation('DRC-BOM-002', `${item.slug} lacks ${missing.join('/')} compliance metadata`, item.slug));
    }
  }
  const risk = analyzeBomRisk(items);
  return {
    blocked: violations.length > 0,
    violations,
    riskScore: risk.riskScore,
    atRiskSkus: risk.atRiskSkus,
    complianceMissing: items.filter((i) => !i.rohs || !i.reach || !i.conflictMinerals).length,
    waivedSlugs: [...waived]
  };
}

function makeBomViolation(ruleId: string, message: string, slug: string): DrcViolation {
  const rule = getDrcRule(ruleId);
  const fingerprint = stableHash(`${rule.id}|${slug}|${message}`);
  return {
    id: `${rule.id}-${fingerprint.slice(0, 8)}`,
    ruleId: rule.id,
    severity: rule.severity,
    category: rule.category,
    message,
    x: 0,
    y: 0,
    itemA: slug,
    nets: [],
    fingerprint
  };
}

// ---------------------------------------------------------------------------
// Testbench gate
// ---------------------------------------------------------------------------
export interface TestbenchGateResult {
  deterministic: boolean;
  passed: number;
  failed: number;
  blocked: boolean;
  results: AssertionResult[];
}

export function evaluateTestbenchGate(
  assertions: ReadonlyArray<ElectricalAssertion>,
  snapshot: SimulationSnapshot
): TestbenchGateResult {
  const first = runElectricalAssertions(assertions, snapshot);
  const second = runElectricalAssertions(assertions, snapshot);
  const deterministic = JSON.stringify(first) === JSON.stringify(second);
  return { deterministic, passed: first.passed, failed: first.failed, blocked: !deterministic || first.failed > 0, results: first.results };
}

// ---------------------------------------------------------------------------
// Signed DRC + ERC + BOM + Testbench release gate
// ---------------------------------------------------------------------------
export interface DrcReleaseGateInput {
  report: DrcReport;
  ercErrors: number;
  bomGate: BomGateResult;
  testbench: TestbenchGateResult;
  waiverSignOff?: WaiverSignOff | null;
  signer?: string;
}

export interface DrcReleaseGateResult {
  allowed: boolean;
  checks: ReleaseGateCheck[];
  summaryMarkdown: string;
  contentSignature: string | null;
}

function hasBlockingSeverity(violations: ReadonlyArray<DrcViolation>): boolean {
  return violations.some((v) => v.severity === 'BLOCKER' || v.severity === 'ERROR');
}

export function evaluateDrcReleaseGate(input: DrcReleaseGateInput): DrcReleaseGateResult {
  const { report } = input;
  const waivedCount = report.waived.length;
  const signOffValid = input.waiverSignOff ? verifyWaiverSignOff(input.waiverSignOff, report.waived.map((w) => ({ id: w.waiverId, fingerprint: w.violation.fingerprint })), report.staleWaivers.length) : waivedCount === 0;
  const checks: ReleaseGateCheck[] = [
    { id: 'drc', label: 'DRC pass or all errors waived', passed: !hasBlockingSeverity(report.violations), blocking: true, detail: `${report.stats.blockers} blocker(s), ${report.stats.errors} error(s), ${report.stats.waived} waived` },
    { id: 'stale-waivers', label: 'No stale/expired waivers', passed: report.staleWaivers.length === 0, blocking: true, detail: `${report.staleWaivers.length} stale` },
    { id: 'waiver-signoff', label: 'Waived DRC explicitly signed off', passed: signOffValid, blocking: true, detail: waivedCount === 0 ? 'No waivers' : input.waiverSignOff ? `Signed by ${input.waiverSignOff.approver}` : 'Sign-off required' },
    { id: 'erc', label: 'ERC zero errors', passed: input.ercErrors === 0, blocking: true, detail: `${input.ercErrors} error(s)` },
    { id: 'bom', label: 'BOM lifecycle/compliance gate', passed: !input.bomGate.blocked, blocking: true, detail: `${input.bomGate.violations.length} BOM issue(s)` },
    { id: 'testbench', label: 'Testbench deterministic & passing', passed: !input.testbench.blocked, blocking: true, detail: `${input.testbench.passed} passed, ${input.testbench.failed} failed${input.testbench.deterministic ? '' : ', non-deterministic'}` },
    { id: 'signature', label: 'Release summary signed', passed: typeof input.signer === 'string' && input.signer.trim().length > 0, blocking: true, detail: input.signer ? `Signer: ${input.signer}` : 'Signer required' }
  ];
  const allowed = checks.every((c) => c.passed || !c.blocking);
  const lines = [
    '# DRC Release Summary',
    '',
    `- Board: ${report.boardFingerprint}`,
    `- Profile: ${report.profileId}`,
    `- DRC: ${report.stats.blockers} blocker / ${report.stats.errors} error / ${report.stats.warnings} warning / ${report.stats.waived} waived / ${report.stats.staleWaivers} stale`,
    `- ERC errors: ${input.ercErrors}`,
    `- BOM: ${input.bomGate.blocked ? 'BLOCKED' : 'OK'} (risk ${input.bomGate.riskScore})`,
    `- Testbench: ${input.testbench.passed} passed / ${input.testbench.failed} failed / deterministic=${input.testbench.deterministic}`,
    `- Signer: ${input.signer ?? 'unsigned'}`,
    '',
    '## Gate Checks',
    ...checks.map((c) => `- [${c.passed ? 'x' : ' '}] **${c.label}** — ${c.detail}${c.blocking ? ' *(blocking)*' : ''}`)
  ];
  const summaryMarkdown = lines.join('\n');
  const contentSignature = allowed ? stableHash(summaryMarkdown) : null;
  return { allowed, checks, summaryMarkdown, contentSignature };
}

export function severityRank(severity: DrcSeverity): number {
  return severity === 'BLOCKER' ? 3 : severity === 'ERROR' ? 2 : severity === 'WARNING' ? 1 : 0;
}

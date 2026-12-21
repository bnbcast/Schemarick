/* DRC cross-probe bridge shared by the Industrial Console, the 2D PCB canvas and
 * the 3D viewer (hardening 0375).
 *
 * One selected violation becomes one `DrcProbeTarget`; every view renders the
 * same target through `DrcCrossProbe.views()` so clicking a violation in any of
 * them highlights the same refs, nets and board location everywhere. The module
 * is pure data/state (no React, no DOM) and composes the existing
 * `CrossProbeSelection` component/net selection.
 */
import { CrossProbeSelection } from './visual-routing-extras.ts';
import { clamp, roundMm, stableHash, unique } from './drc-util.ts';
import type { AnnotatedFinding } from './studio-wiring.ts';
import type { DrcViolation } from './drc-checks.ts';

export type DrcProbeSeverity = 'BLOCKER' | 'ERROR' | 'WARNING' | 'INFO';

export const DRC_PROBE_SEVERITY_ORDER: ReadonlyArray<DrcProbeSeverity> = ['BLOCKER', 'ERROR', 'WARNING', 'INFO'];

const SEVERITY_RANK: Readonly<Record<DrcProbeSeverity, number>> = Object.freeze({
  BLOCKER: 0,
  ERROR: 1,
  WARNING: 2,
  INFO: 3
});

export interface DrcProbePoint {
  x: number;
  y: number;
}

export interface DrcProbeBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DrcProbeComponentPosition {
  ref: string;
  x: number;
  y: number;
}

/** One violation normalized for every view that can cross-probe it. */
export interface DrcProbeTarget {
  /** Stable identity: rule + entities + rounded location. */
  key: string;
  ruleId: string;
  severity: DrcProbeSeverity;
  message: string;
  refs: string[];
  nets: string[];
  source: 'drc' | 'erc';
  layer?: string;
  point?: DrcProbePoint;
  bounds?: DrcProbeBounds;
  actualMm?: number;
  requiredMm?: number;
}

export interface DrcProbeConsoleView {
  rowKey: string;
  ruleId: string;
  severity: DrcProbeSeverity;
  label: string;
  active: boolean;
}

export interface DrcProbePcb2dView {
  highlightRefs: string[];
  highlightNets: string[];
  marker: { x: number; y: number; radiusMm: number } | null;
  bounds: DrcProbeBounds | null;
}

export interface DrcProbeViewer3dView {
  highlightRefs: string[];
  focus: DrcProbePoint | null;
  cameraDistanceMm: number;
}

export interface DrcProbeViews {
  target: DrcProbeTarget;
  console: DrcProbeConsoleView;
  pcb2d: DrcProbePcb2dView;
  viewer3d: DrcProbeViewer3dView;
}

export interface DrcProbeViewOptions {
  /** Board component positions, used to resolve refs to a 3D focus point. */
  components?: ReadonlyArray<DrcProbeComponentPosition>;
}

/** Deterministic probe identity shared by the console row, canvas and 3D marker. */
export function drcProbeKey(input: {
  ruleId: string;
  refs: ReadonlyArray<string>;
  nets: ReadonlyArray<string>;
  point?: DrcProbePoint;
}): string {
  const location = input.point ? `${roundMm(input.point.x, 3)},${roundMm(input.point.y, 3)}` : '';
  const digest = stableHash([input.ruleId, ...input.refs, ...input.nets, location].join('|')).slice(0, 8);
  return `${input.ruleId}-${digest}`;
}

function finitePoint(x: unknown, y: unknown): DrcProbePoint | undefined {
  return typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y) ? { x, y } : undefined;
}

/** Normalize an industrial DRC violation (rule id, nets, layer, actual/required). */
export function probeFromDrcViolation(violation: DrcViolation): DrcProbeTarget {
  const refs = unique([violation.itemA, violation.itemB].filter((item): item is string => Boolean(item)));
  const nets = unique(violation.nets);
  const point = finitePoint(violation.x, violation.y);
  return {
    key: drcProbeKey({ ruleId: violation.ruleId, refs, nets, ...(point ? { point } : {}) }),
    ruleId: violation.ruleId,
    severity: violation.severity,
    message: violation.message,
    refs,
    nets,
    source: 'drc',
    ...(violation.layer !== undefined ? { layer: violation.layer } : {}),
    ...(point ? { point } : {}),
    ...(violation.actualMm !== undefined ? { actualMm: violation.actualMm } : {}),
    ...(violation.requiredMm !== undefined ? { requiredMm: violation.requiredMm } : {})
  };
}

/** Normalize a Studio ERC/DRC finding (severity, ref, net, SVG bounds). */
export function probeFromFinding(finding: AnnotatedFinding): DrcProbeTarget {
  const refs = unique([finding.ref, finding.instId].filter((item): item is string => Boolean(item)));
  const nets = finding.net != null ? [`N${finding.net}`] : [];
  const point = finitePoint(finding.x, finding.y);
  const bounds = point && typeof finding.w === 'number' && typeof finding.h === 'number'
    ? { x: point.x, y: point.y, w: finding.w, h: finding.h }
    : undefined;
  const ruleId = finding.rule ?? (finding.source === 'drc' ? 'DRC-PCB' : 'ERC');
  const severity: DrcProbeSeverity = finding.kind === 'error' ? 'ERROR' : finding.kind === 'warn' ? 'WARNING' : 'INFO';
  return {
    key: drcProbeKey({ ruleId, refs, nets, ...(point ? { point } : {}) }),
    ruleId,
    severity,
    message: String(finding.message ?? ''),
    refs,
    nets,
    source: finding.source,
    ...(point ? { point } : {}),
    ...(bounds ? { bounds } : {})
  };
}

/** Convert every finding to a probe, dropping duplicates and ordering by severity. */
export function probeTargetsFromFindings(findings: ReadonlyArray<AnnotatedFinding>): DrcProbeTarget[] {
  const byKey = new Map<string, DrcProbeTarget>();
  for (const finding of findings) {
    const target = probeFromFinding(finding);
    if (!byKey.has(target.key)) byKey.set(target.key, target);
  }
  return sortDrcProbeTargets([...byKey.values()]);
}

export function sortDrcProbeTargets(targets: ReadonlyArray<DrcProbeTarget>): DrcProbeTarget[] {
  const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return [...targets].sort((a, b) =>
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareText(a.ruleId, b.ruleId) ||
    compareText(a.key, b.key)
  );
}

/** Group probes into ordered severity buckets for the console list. */
export function groupDrcProbeTargets(targets: ReadonlyArray<DrcProbeTarget>): Array<{ severity: DrcProbeSeverity; items: DrcProbeTarget[] }> {
  const sorted = sortDrcProbeTargets(targets);
  return DRC_PROBE_SEVERITY_ORDER
    .map((severity) => ({ severity, items: sorted.filter((target) => target.severity === severity) }))
    .filter((group) => group.items.length > 0);
}

function markerRadius(target: DrcProbeTarget): number {
  if (!target.bounds) return 2.5;
  return clamp(Math.max(target.bounds.w, target.bounds.h) / 2 + 1, 2, 20);
}

function cameraDistance(target: DrcProbeTarget): number {
  if (!target.bounds) return 120;
  return clamp(Math.max(target.bounds.w, target.bounds.h) * 6, 40, 500);
}

/**
 * Selected DRC violation shared by all views. `select` also drives the
 * existing component/net `CrossProbeSelection` so schematic and PCB views
 * receive the same highlight.
 */
export class DrcCrossProbe {
  readonly selection = new CrossProbeSelection();
  private target: DrcProbeTarget | null = null;

  get selected(): DrcProbeTarget | null {
    return this.target;
  }

  get selectedKey(): string | null {
    return this.target?.key ?? null;
  }

  select(target: DrcProbeTarget | null): void {
    this.target = target;
    if (!target) {
      this.selection.selectComponent(null);
      return;
    }
    const ref = target.refs[0];
    const net = target.nets[0];
    if (ref !== undefined) this.selection.selectComponent(ref);
    else if (net !== undefined) this.selection.selectNet(net);
    else this.selection.selectComponent(null);
  }

  /** Select by key from a freshly computed probe list (console row click). */
  selectByKey(key: string, available: ReadonlyArray<DrcProbeTarget>): DrcProbeTarget | null {
    const target = available.find((candidate) => candidate.key === key) ?? null;
    this.select(target);
    return target;
  }

  /** Drop a stale selection when the underlying findings changed (geometry/net edits). */
  reconcile(available: ReadonlyArray<DrcProbeTarget>): boolean {
    if (!this.target) return true;
    if (available.some((candidate) => candidate.key === this.target?.key)) return true;
    this.select(null);
    return false;
  }

  /** Resolve the selection for all three views; null until something is selected. */
  views(options: DrcProbeViewOptions = {}): DrcProbeViews | null {
    const target = this.target;
    if (!target) return null;
    return {
      target,
      console: {
        rowKey: target.key,
        ruleId: target.ruleId,
        severity: target.severity,
        label: `${target.ruleId}: ${target.message}`,
        active: true
      },
      pcb2d: {
        highlightRefs: [...target.refs],
        highlightNets: [...target.nets],
        marker: target.point ? { x: target.point.x, y: target.point.y, radiusMm: markerRadius(target) } : null,
        bounds: target.bounds ?? null
      },
      viewer3d: {
        highlightRefs: [...target.refs],
        focus: this.focus(options),
        cameraDistanceMm: cameraDistance(target)
      }
    };
  }

  /** First ref resolved to a board position. With a component list supplied,
   *  unresolved refs return null instead of leaking schematic coordinates into
   *  the PCB/3D views; without one the raw violation point is used. */
  focus(options: DrcProbeViewOptions = {}): DrcProbePoint | null {
    const target = this.target;
    if (!target) return null;
    for (const ref of target.refs) {
      const component = options.components?.find((candidate) => candidate.ref === ref);
      if (component) return { x: component.x, y: component.y };
    }
    if (options.components !== undefined) return null;
    return target.point ?? null;
  }
}

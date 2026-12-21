/* Theme-aware Industrial Engineering Console modal for Schemarick Studio.
 * Uses CSS variables (--bg-window, --stroke, --ink, --muted, --accent) so both light & dark themes render cleanly.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_NET_CLASSES,
  classifyNetName,
  analyzeThermalDerating,
  computeMicrostripImpedance,
  checkLengthSkewPs,
  evaluateReleaseGate,
  formatSignOffMarkdown
} from './industrial-engine.ts';
import type { ThermalPartInput } from './industrial-engine.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { PerfOverlayState, formatPerfOverlayLines } from './perf-utils.ts';
import { readNavigationVitals, rateWebVital } from './perf-vitals.ts';
import type { WebVitalName } from './perf-vitals.ts';
import { computeVirtualWindow, trailingSpacerHeight } from './perf-list.ts';
import type { DrcProbeTarget } from './drc-cross-probe.ts';
import { buildConsoleSiReport, siReportToJson, siReportToCsv } from './pcb-si-report.ts';
import { buildConvergencePanel } from './sim-runtime.ts';
import type { SolveRecord } from './sim-runtime.ts';
import { explainFinding } from './a11y-diagnostics.ts';
import type { FindingExplanation } from './a11y-diagnostics.ts';

/** Fixed height (px) of one thermal card; drives the virtualized thermal list. */
const THERMAL_ROW_HEIGHT = 58;

/** Compact scientific notation for solver telemetry; infinities stay explicit. */
function sci(v: number): string {
  if (Number.isFinite(v)) return v.toExponential(3);
  return v === Infinity ? '∞' : v === -Infinity ? '−∞' : 'NaN';
}

export interface IndustrialConsoleProps {
  open: boolean;
  onClose: () => void;
  projectName?: string;
  ercErrors?: number;
  drcErrors?: number;
  unroutedAirwires?: number;
  thermalParts?: ThermalPartInput[];
  /** Entities currently drawn on the canvas, shown in the diagnostics overlay. */
  entityCount?: number;
  /** Per-step solver records feeding the convergence telemetry tab. */
  solveRecords?: SolveRecord[];
  /** DRC violations available for cross-probing from the console. */
  drcProbes?: DrcProbeTarget[];
  /** Currently cross-probed violation key (highlighted row). */
  activeProbeKey?: string | null;
  /** Cross-probe callback: focus this violation in the 2D canvas and 3D viewer. */
  onCrossProbe?: (target: DrcProbeTarget) => void;
  onDownload?: (filename: string, content: string, mime: string) => void;
}

/** 0780: contextual "Explain this rule" panel for thermal and SI diagnostics. */
type TabId = 'gate' | 'nets' | 'thermal' | 'si' | 'sim' | 'perf';
function ExplainNote({ info, onClose }: { info: FindingExplanation; onClose?: () => void }) {
  return (
    <div role="note" className="diag-explain" style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(37,99,235,.08)', border: '1px solid rgba(37,99,235,.25)', fontSize: 11.5, lineHeight: 1.45 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <strong>{info.title} <span className="mono" style={{ fontWeight: 400, opacity: .7 }}>({info.ruleId})</span></strong>
        {onClose ? <button type="button" aria-label="Close explanation" onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit' }}>✕</button> : null}
      </div>
      <div>{info.explanation}</div>
      <div><strong>Fix:</strong> {info.remediation}</div>
    </div>
  );
}



const SAMPLE_THERMAL: ThermalPartInput[] = [
  { ref: 'U1', name: 'ATmega328P / MCU', powerW: 0.12, thetaJaCPerW: 95, maxJunctionC: 105 },
  { ref: 'U2', name: 'AMS1117-3.3 Reg', powerW: 0.45, thetaJaCPerW: 90, maxJunctionC: 125 },
  { ref: 'R1', name: '220 Ω 1/4W', powerW: 0.06, thetaJaCPerW: 160, maxJunctionC: 155 }
];

export default function IndustrialConsole({
  open,
  onClose,
  projectName = 'Schemarick Project',
  ercErrors = 0,
  drcErrors = 0,
  unroutedAirwires = 0,
  thermalParts,
  entityCount = 0,
  solveRecords,
  drcProbes,
  activeProbeKey = null,
  onCrossProbe,
  onDownload
}: IndustrialConsoleProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, onClose, open);
  useModalScrollLock(open);
  const [tab, setTab] = useState<TabId>('gate');
  const [ambientC, setAmbientC] = useState(25);
  const [probeNet, setProbeNet] = useState('USB_DP');
  const [traceW, setTraceW] = useState(0.25);
  const [dielH, setDielH] = useState(0.21);
  const [pairGap, setPairGap] = useState(0.2);
  const [lenA, setLenA] = useState(42.0);
  const [lenB, setLenB] = useState(43.2);
  const [irCurrentA, setIrCurrentA] = useState(0.5);
  const [creepageV, setCreepageV] = useState(50);
  const [dnpReviewed, setDnpReviewed] = useState(true);
  const [silkChecked, setSilkChecked] = useState(true);
  const [fiducials, setFiducials] = useState(false);
  const [gerbersReady, setGerbersReady] = useState(false);
  const [perfEnabled, setPerfEnabled] = useState(false);
  const [perfSnap, setPerfSnap] = useState({ visible: false, fps: 60, p95Ms: 16.7, entityCount: 0 });
  const [thermalScroll, setThermalScroll] = useState({ top: 0, height: 320 });
  const [explainedThermal, setExplainedThermal] = useState<string | null>(null);
  const [explainedSi, setExplainedSi] = useState<string | null>(null);
  const [vitals, setVitals] = useState<Partial<Record<WebVitalName, number>>>({});
  const perfRef = useRef<PerfOverlayState | null>(null);
  if (perfRef.current === null) perfRef.current = new PerfOverlayState();

  const thermal = useMemo(
    () => analyzeThermalDerating(thermalParts && thermalParts.length ? thermalParts : SAMPLE_THERMAL, ambientC),
    [thermalParts, ambientC]
  );
  const overTempParts = thermal.filter((t) => t.status === 'OVER_TEMP').length;
  const gate = useMemo(
    () => evaluateReleaseGate({
      ercErrors,
      drcErrors,
      unroutedAirwires,
      overTempParts,
      dnpReviewed,
      silkscreenChecked: silkChecked,
      fiducialsPlaced: fiducials,
      gerbersGenerated: gerbersReady
    }),
    [ercErrors, drcErrors, unroutedAirwires, overTempParts, dnpReviewed, silkChecked, fiducials, gerbersReady]
  );
  const si = useMemo(
    () => computeMicrostripImpedance({ traceWidthMm: traceW, dielectricHeightMm: dielH, pairSpacingMm: pairGap }),
    [traceW, dielH, pairGap]
  );
  const skew = useMemo(() => checkLengthSkewPs(lenA, lenB, si.propDelayPsPerMm, 50), [lenA, lenB, si.propDelayPsPerMm]);
  const matchedClass = useMemo(() => classifyNetName(probeNet), [probeNet]);
  const convergence = useMemo(() => buildConvergencePanel(solveRecords ?? [], { recentLimit: 25 }), [solveRecords]);

  // FPS/frame-time sampling for the diagnostics overlay (React re-renders twice a second, not per frame).
  useEffect(() => {
    if (!open || !perfEnabled) return;
    const perf = perfRef.current;
    if (!perf) return;
    perf.toggle(true);
    perf.setEntityCount(entityCount);
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      if (last > 0) perf.recordFrame(now - last);
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const id = window.setInterval(() => setPerfSnap({ ...perf.snapshot() }), 500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, [open, perfEnabled, entityCount]);

  // Buffered TTFB/FCP are readable without observers; LCP/INP/CLS need live PerformanceObservers.
  useEffect(() => {
    if (!open) return;
    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const paint = performance.getEntriesByType('paint');
      setVitals(readNavigationVitals({ navigation: nav ?? null, paint: paint.map((e) => ({ name: e.name, startTime: e.startTime })) }));
    } catch {
      setVitals({});
    }
  }, [open]);

  const thermalWindow = useMemo(
    () =>
      computeVirtualWindow({
        itemCount: thermal.length,
        rowHeight: THERMAL_ROW_HEIGHT,
        viewportHeight: thermalScroll.height,
        scrollTop: thermalScroll.top,
        overscan: 4
      }),
    [thermal.length, thermalScroll]
  );
  const overlayLines = formatPerfOverlayLines(perfSnap);

  if (!open) return null;

  /* 0345: export the SI/impedance/IR-drop report as structured JSON or CSV. */
  const exportSiReport = (format: 'json' | 'csv') => {
    const report = buildConsoleSiReport({
      projectName,
      traceWidthMm: traceW,
      dielectricHeightMm: dielH,
      pairGapMm: pairGap,
      lengthAMm: lenA,
      lengthBMm: lenB,
      irCurrentA,
      creepageVoltageV: creepageV,
      probeNet,
      psPerMm: si.propDelayPsPerMm
    });
    const content = format === 'json' ? siReportToJson(report) : siReportToCsv(report);
    const filename = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-si-report.${format}`;
    if (onDownload) {
      onDownload(filename, content, format === 'json' ? 'application/json' : 'text/csv');
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(content);
    }
  };

  const exportSignOff = () => {
    const md = formatSignOffMarkdown(projectName, gate, thermal);
    if (onDownload) {
      onDownload(`${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-signoff.md`, md, 'text/markdown');
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(md);
    }
  };

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Industrial Engineering Console"
      style={{
        position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(2,6,23,.62)', padding: 16
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        width: 'min(920px, 96vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.16))', borderRadius: 12,
        boxShadow: '0 24px 64px rgba(0,0,0,.35)', overflow: 'hidden', position: 'relative'
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px',
          borderBottom: '1px solid var(--stroke, rgba(15,23,42,.14))'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <strong style={{ fontSize: 14 }}>Industrial Engineering Console</strong>
            <span className="mono" style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999,
              background: gate.status === 'READY' ? 'rgba(48,209,88,.16)' : 'rgba(255,95,86,.16)',
              color: gate.status === 'READY' ? '#16a34a' : '#dc2626'
            }}>
              {gate.status} · {gate.scorePct}%
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={exportSignOff} style={{ fontSize: 12 }}>Export Sign-Off</button>
            <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4, padding: '8px 16px', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
          {([
            ['gate', 'Release Gate'],
            ['nets', 'Net Classes'],
            ['thermal', 'Thermal Derating'],
            ['si', 'Signal Integrity'],
            ['sim', 'Simulation'],
            ['perf', 'Performance']
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={tab === id ? 'btn-primary' : 'btn-ghost'}
              onClick={() => setTab(id)}
              style={{ fontSize: 12, padding: '5px 12px', borderRadius: 7 }}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ padding: 16, overflowY: 'auto', fontSize: 12.5 }}>
          {tab === 'gate' && (
            <div style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={dnpReviewed} onChange={(e: { target: { checked: boolean } }) => setDnpReviewed(e.target.checked)} /> DNP reviewed
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={silkChecked} onChange={(e: { target: { checked: boolean } }) => setSilkChecked(e.target.checked)} /> Silkscreen verified
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={fiducials} onChange={(e: { target: { checked: boolean } }) => setFiducials(e.target.checked)} /> Fiducials placed
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={gerbersReady} onChange={(e: { target: { checked: boolean } }) => setGerbersReady(e.target.checked)} /> Fab outputs ready
                </label>
              </div>
              {gate.checks.map((c) => (
                <div key={c.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '8px 12px', borderRadius: 8,
                  border: '1px solid var(--stroke, rgba(15,23,42,.12))'
                }}>
                  <span>
                    <strong style={{ color: c.passed ? '#16a34a' : (c.blocking ? '#dc2626' : '#d97706'), marginRight: 8 }}>
                      {c.passed ? '✓' : (c.blocking ? '✕' : '!')}
                    </strong>
                    {c.label} {c.blocking && <span className="muted" style={{ fontSize: 11 }}>(blocking)</span>}
                  </span>
                  <span className="mono muted">{c.detail}</span>
                </div>
              ))}
              {drcProbes && drcProbes.length > 0 && (
                <div style={{ display: 'grid', gap: 6, marginTop: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <strong style={{ fontSize: 12 }}>DRC findings ({drcProbes.length})</strong>
                    <span className="muted" style={{ fontSize: 11 }}>Click a row to cross-probe the 2D canvas and 3D viewer.</span>
                  </div>
                  {drcProbes.map((probe) => {
                    const color = probe.severity === 'BLOCKER' || probe.severity === 'ERROR'
                      ? '#dc2626'
                      : probe.severity === 'WARNING' ? '#d97706' : '#0284c7';
                    const active = probe.key === activeProbeKey;
                    return (
                      <button
                        key={probe.key}
                        type="button"
                        data-probe-key={probe.key}
                        aria-pressed={active}
                        onClick={() => onCrossProbe?.(probe)}
                        style={{
                          display: 'flex', gap: 8, alignItems: 'baseline', textAlign: 'left', color: 'inherit',
                          cursor: onCrossProbe ? 'pointer' : 'default', padding: '7px 10px', borderRadius: 7,
                          border: active ? `1px solid ${color}` : '1px solid var(--stroke, rgba(15,23,42,.12))',
                          background: active ? 'rgba(56,189,248,.10)' : 'transparent'
                        }}
                      >
                        <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color, flex: '0 0 auto' }}>{probe.severity}</span>
                        <span className="mono" style={{ fontSize: 11, flex: '0 0 auto' }}>{probe.ruleId}</span>
                        <span style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{probe.message}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'nets' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <label htmlFor="ind-net-probe">Classify net:</label>
                <input
                  id="ind-net-probe"
                  value={probeNet}
                  onChange={(e: { target: { value: string } }) => setProbeNet(e.target.value)}
                  style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'transparent', color: 'inherit' }}
                />
                <span className="mono" style={{ fontSize: 11.5 }}>
                  → <strong>{matchedClass.name}</strong> ({matchedClass.traceWidthMm} mm / clr {matchedClass.clearanceMm} mm)
                </span>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.16))' }}>
                    <th style={{ padding: '6px 4px' }}>Class</th>
                    <th>Width (mm)</th>
                    <th>Clearance (mm)</th>
                    <th>Via (drill/pad)</th>
                    <th>Max I (A)</th>
                    <th>Z0 Target</th>
                  </tr>
                </thead>
                <tbody>
                  {DEFAULT_NET_CLASSES.map((nc) => (
                    <tr key={nc.id} style={{ borderBottom: '1px solid var(--stroke, rgba(15,23,42,.08))' }}>
                      <td style={{ padding: '6px 4px' }}><strong>{nc.name}</strong></td>
                      <td className="mono">{nc.traceWidthMm}</td>
                      <td className="mono">{nc.clearanceMm}</td>
                      <td className="mono">{nc.viaDrillMm}/{nc.viaPadMm}</td>
                      <td className="mono">{nc.maxCurrentA}</td>
                      <td className="mono">{nc.targetImpedanceOhm ? `${nc.targetImpedanceOhm} Ω` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'thermal' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                Ambient Ta: <strong className="mono">{ambientC} °C</strong>
                <input type="range" min={0} max={85} value={ambientC} onChange={(e: { target: { value: string } }) => setAmbientC(Number(e.target.value))} style={{ flex: 1 }} />
              </label>
              <div
                data-testid="thermal-virtual-list"
                style={{ maxHeight: 320, overflowY: 'auto' }}
                onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
                  const el = e.currentTarget;
                  setThermalScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
                }}
              >
                {thermalWindow.offsetTop > 0 && <div aria-hidden="true" style={{ height: thermalWindow.offsetTop }} />}
                {thermal.slice(thermalWindow.startIndex, thermalWindow.endIndex).map((t) => (
                  <div
                    key={t.ref}
                    style={{
                      height: THERMAL_ROW_HEIGHT,
                      boxSizing: 'border-box',
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--stroke, rgba(15,23,42,.12))',
                      marginBottom: 4
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <strong>{t.ref} · {t.name}</strong>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className="mono" style={{ color: t.status === 'OVER_TEMP' ? '#dc2626' : t.status === 'DERATE_WARN' ? '#d97706' : '#16a34a' }}>
                          Tj {t.junctionC}°C (margin {t.marginC}°C) · {t.status}
                        </span>
                        <button type="button" aria-expanded={explainedThermal === t.ref} aria-label={`Explain ${t.status} for ${t.ref}`}
                          onClick={() => setExplainedThermal(explainedThermal === t.ref ? null : t.ref)}
                          style={{ border: '1px solid var(--stroke, #cbd5e1)', background: 'transparent', borderRadius: 4, fontSize: 10, padding: '0 4px', cursor: 'pointer', color: 'inherit' }}>Why?</button>
                      </span>
                    </div>
                    <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,.2)', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, Math.max(2, t.utilizationPct))}%`, height: '100%',
                        background: t.status === 'OVER_TEMP' ? '#dc2626' : t.status === 'DERATE_WARN' ? '#f59e0b' : '#22c55e'
                      }} />
                    </div>
                  </div>
                ))}
                {trailingSpacerHeight(thermalWindow, THERMAL_ROW_HEIGHT) > 0 && (
                  <div aria-hidden="true" style={{ height: trailingSpacerHeight(thermalWindow, THERMAL_ROW_HEIGHT) }} />
                )}
              </div>
              {explainedThermal && (() => {
                const part = thermal.find((x) => x.ref === explainedThermal);
                if (!part) return null;
                const info = explainFinding({ kind: part.status === 'OVER_TEMP' ? 'error' : part.status === 'DERATE_WARN' ? 'warning' : 'pass', message: 'thermal junction temperature ' + part.status });
                return <ExplainNote info={info} onClose={() => setExplainedThermal(null)} />;
              })()}
            </div>
          )}

          {tab === 'si' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                <label>Trace Width (mm)<input type="number" step={0.01} value={traceW} onChange={(e: { target: { value: string } }) => setTraceW(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>Dielectric H (mm)<input type="number" step={0.01} value={dielH} onChange={(e: { target: { value: string } }) => setDielH(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>Pair Gap (mm)<input type="number" step={0.01} value={pairGap} onChange={(e: { target: { value: string } }) => setPairGap(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>Len A (mm)<input type="number" step={0.1} value={lenA} onChange={(e: { target: { value: string } }) => setLenA(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>Len B (mm)<input type="number" step={0.1} value={lenB} onChange={(e: { target: { value: string } }) => setLenB(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>IR Current (A)<input type="number" step={0.1} value={irCurrentA} onChange={(e: { target: { value: string } }) => setIrCurrentA(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
                <label>Creepage (V)<input type="number" step={10} value={creepageV} onChange={(e: { target: { value: string } }) => setCreepageV(Number(e.target.value))} style={{ width: '100%', marginTop: 4 }} /></label>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Single-Ended Z0</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{si.z0Ohm} Ω</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Differential Zdiff</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{si.zDiffOhm} Ω</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Prop Delay</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{si.propDelayPsPerMm} ps/mm</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Pair Skew</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: skew.withinBudget ? '#16a34a' : '#dc2626' }}>
                    {skew.skewPs} ps
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                {([
                  ['z0', 'single-ended impedance', `Single-Ended Z0 (${si.z0Ohm} Ω)`],
                  ['zdiff', 'differential impedance', `Differential Zdiff (${si.zDiffOhm} Ω)`],
                  ['skew', 'length match skew crosstalk', `Pair Skew (${skew.skewPs} ps)`]
                ] as const).map(([key, message, label]) => {
                  const info = explainFinding({ kind: 'si', message });
                  return (
                    <div key={key}>
                      <button type="button" aria-expanded={explainedSi === key} onClick={() => setExplainedSi(explainedSi === key ? null : key)}
                        style={{ border: '1px solid var(--stroke, #cbd5e1)', background: 'transparent', color: 'inherit', borderRadius: 5, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>
                        Explain {label}
                      </button>
                      {explainedSi === key && <div style={{ marginTop: 4 }}><ExplainNote info={info} onClose={() => setExplainedSi(null)} /></div>}
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn-ghost" onClick={() => exportSiReport('json')} style={{ fontSize: 12 }}>Export SI Report (JSON)</button>
                <button type="button" className="btn-ghost" onClick={() => exportSiReport('csv')} style={{ fontSize: 12 }}>Export SI Report (CSV)</button>
              </div>
            </div>
          )}

          {tab === 'sim' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Solves</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{convergence.summary.solves}</div>
                  <div className="muted" style={{ fontSize: 11 }}>{convergence.summary.converged} converged · {convergence.summary.failed} failed</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Newton Iterations</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{convergence.summary.avgIterations.toFixed(2)} avg</div>
                  <div className="muted" style={{ fontSize: 11 }}>{convergence.summary.maxIterations} max</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Rejected Steps</div>
                  <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: convergence.summary.rejectedSteps > 0 ? '#d97706' : undefined }}>{convergence.summary.rejectedSteps}</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>Step Size</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>{sci(convergence.summary.minStepSec)} – {sci(convergence.summary.maxStepSec)} s</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div className="muted" style={{ fontSize: 11 }}>KCL Residual</div>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>{sci(convergence.summary.avgKclResidual)} avg</div>
                  <div className="muted" style={{ fontSize: 11 }}>{sci(convergence.summary.maxKclResidual)} max</div>
                </div>
              </div>
              <div
                data-testid="convergence-lines"
                className="mono"
                style={{ display: 'grid', gap: 3, padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}
              >
                {convergence.lines.map((line) => <span key={line}>{line}</span>)}
              </div>
              {convergence.recent.length === 0 ? (
                <span className="muted">No solve records captured yet; records appear here while a simulation runs.</span>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.16))' }}>
                      <th style={{ padding: '6px 4px' }}>Iter</th>
                      <th>Status</th>
                      <th>Step (s)</th>
                      <th>KCL residual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {convergence.recent.map((r, i) => (
                      <tr key={`${i}-${r.iterations}-${r.stepSec}`} style={{ borderBottom: '1px solid var(--stroke, rgba(15,23,42,.08))' }}>
                        <td className="mono" style={{ padding: '6px 4px' }}>{r.iterations}</td>
                        <td className="mono" style={{ color: r.converged ? '#16a34a' : '#dc2626' }}>{r.converged ? 'converged' : r.rejected ? 'rejected' : 'failed'}</td>
                        <td className="mono">{sci(r.stepSec)}</td>
                        <td className="mono">{sci(r.kclResidual)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <button
                type="button"
                className="btn-ghost"
                disabled={convergence.summary.solves === 0}
                onClick={() => onDownload?.('simulation-convergence.csv', convergence.csv, 'text/csv')}
                style={{ fontSize: 12, justifySelf: 'start' }}
              >
                Export Convergence CSV
              </button>
            </div>
          )}

          {tab === 'perf' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={perfEnabled}
                  onChange={(e: { target: { checked: boolean } }) => setPerfEnabled(e.target.checked)}
                />
                Show FPS / frame-time p95 / entity-count diagnostics overlay
              </label>
              <div className="mono" style={{ display: 'grid', gap: 3, padding: 10, borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                <span>{overlayLines.fps}</span>
                <span>{overlayLines.p95}</span>
                <span>{overlayLines.entities}</span>
              </div>
              <div style={{ display: 'grid', gap: 4 }}>
                <strong>Session Web Vitals</strong>
                <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.16))' }}>
                      <th style={{ padding: '4px 6px' }}>Metric</th>
                      <th>Value</th>
                      <th>Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['TTFB', 'FCP', 'LCP', 'INP', 'CLS'] as const).map((name) => {
                      const value = vitals[name];
                      const rating = value === undefined ? null : rateWebVital(name, value);
                      return (
                        <tr key={name} style={{ borderBottom: '1px solid var(--stroke, rgba(15,23,42,.08))' }}>
                          <td style={{ padding: '4px 6px' }} className="mono">{name}</td>
                          <td className="mono">{value === undefined ? 'collecting…' : name === 'CLS' ? value.toFixed(3) : `${value} ms`}</td>
                          <td className="mono" style={{ color: rating === 'good' ? '#16a34a' : rating === 'needs-improvement' ? '#d97706' : rating === 'poor' ? '#dc2626' : 'inherit' }}>
                            {rating ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <span className="muted" style={{ fontSize: 11 }}>
                  LCP/INP/CLS require live PerformanceObservers; TTFB/FCP come from buffered entries.
                </span>
              </div>
            </div>
          )}
        </div>

        {perfEnabled && (
          <div
            data-testid="perf-overlay"
            style={{
              position: 'absolute', right: 12, bottom: 12, zIndex: 5, pointerEvents: 'none',
              display: 'grid', gap: 1, padding: '6px 10px', borderRadius: 8,
              background: 'rgba(2,6,23,.82)', color: '#e2e8f0', fontFamily: 'monospace', fontSize: 11, lineHeight: 1.5
            }}
          >
            <span>{overlayLines.fps}</span>
            <span>{overlayLines.p95}</span>
            <span>{overlayLines.entities}</span>
          </div>
        )}
      </div>
    </div>
  );
}

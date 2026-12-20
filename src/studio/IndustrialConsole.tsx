/* Theme-aware Industrial Engineering Console modal for Schemarick Studio.
 * Uses CSS variables (--bg-window, --stroke, --ink, --muted, --accent) so both light & dark themes render cleanly.
 */
import { useMemo, useState } from 'react';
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

export interface IndustrialConsoleProps {
  open: boolean;
  onClose: () => void;
  projectName?: string;
  ercErrors?: number;
  drcErrors?: number;
  unroutedAirwires?: number;
  thermalParts?: ThermalPartInput[];
  onDownload?: (filename: string, content: string, mime: string) => void;
}

type TabId = 'gate' | 'nets' | 'thermal' | 'si';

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
  onDownload
}: IndustrialConsoleProps) {
  const [tab, setTab] = useState<TabId>('gate');
  const [ambientC, setAmbientC] = useState(25);
  const [probeNet, setProbeNet] = useState('USB_DP');
  const [traceW, setTraceW] = useState(0.25);
  const [dielH, setDielH] = useState(0.21);
  const [pairGap, setPairGap] = useState(0.2);
  const [lenA, setLenA] = useState(42.0);
  const [lenB, setLenB] = useState(43.2);
  const [dnpReviewed, setDnpReviewed] = useState(true);
  const [silkChecked, setSilkChecked] = useState(true);
  const [fiducials, setFiducials] = useState(false);
  const [gerbersReady, setGerbersReady] = useState(false);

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

  if (!open) return null;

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
      role="dialog"
      aria-modal="true"
      aria-label="Industrial Engineering Console"
      style={{
        position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(2,6,23,.52)', backdropFilter: 'blur(4px)', padding: 16
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        width: 'min(920px, 96vw)', maxHeight: '86vh', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.16))', borderRadius: 12,
        boxShadow: '0 24px 64px rgba(0,0,0,.35)', overflow: 'hidden'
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
            ['si', 'Signal Integrity']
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
              {thermal.map((t) => (
                <div key={t.ref} style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong>{t.ref} · {t.name}</strong>
                    <span className="mono" style={{ color: t.status === 'OVER_TEMP' ? '#dc2626' : t.status === 'DERATE_WARN' ? '#d97706' : '#16a34a' }}>
                      Tj {t.junctionC}°C (margin {t.marginC}°C) · {t.status}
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

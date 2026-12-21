/* Extracted side-pane and palette tile components for Studio. */
import { reportCaughtError } from './error-reporting.ts';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, CSSProperties, DragEvent, FormEvent, MutableRefObject, RefObject, UIEvent } from 'react';
import { Icon } from '../icons.tsx';
import { getPartThumb } from './svg-art.ts';
import { HtmlMarkup } from './SafeMarkup.tsx';
import { computeLogBodeSweep, decodeLogicFrames, formatFreq } from './studio-wiring.ts';
import { dcSweep, temperatureSweep, diodeShockleyCurrent, bjtEbersMollIc, mosfetLevel1Id, parametricSweep, monteCarloTolerance } from './sim-analysis.ts';
import { formatUiNumber, uiLocale } from './i18n-format.ts';
import type { ScopeYScale } from './studio-wiring.ts';
import type { ComponentDef, WebkitAudioWindow } from '../types/schemarick.d.ts';

interface PartTileProps {
  c: ComponentDef;
  onAdd: (c: ComponentDef) => void;
  showPins?: boolean;
}

/* Memoized drawer tile: skips re-diffing unchanged SVG tiles across Studio state updates. */
export const PartTile = memo(function PartTile({ c, onAdd, showPins }: PartTileProps) {
  return (
    <button type="button" className="part-tile" draggable
      onDragStart={(e: DragEvent<HTMLDivElement>) => { e.dataTransfer.setData('text/plain', c.slug); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={() => onAdd(c)} title={'Add or drag ' + c.name}>
      <HtmlMarkup className="part-tile-svg" html={getPartThumb(c)} />
      <span className="part-tile-nm">{(c.name.split('(')[0] ?? '').trim()}</span>
      {showPins && <span className="part-tile-pins">{(c.pins || []).length}p</span>}
    </button>
  );
});

/* 0786: every canvas chart gets a real summary table (caption + scoped headers)
 * so screen-reader users get the same gist as sighted users. Collapsed by default
 * to keep the pane compact, but always in the accessibility tree. */
function ChartDataTable({ caption, rows }: { caption: string; rows: ReadonlyArray<{ label: string; value: string }> }) {
  return (
    <details className="chart-data-table">
      <summary>Data table</summary>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr><th scope="col">Series</th><th scope="col">Value</th></tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.label + index}><th scope="row">{row.label}</th><td>{row.value}</td></tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

interface SerialPaneProps {
  autoscroll: boolean;
  onToggleAutoscroll: (v: boolean) => void;
  serialRef: RefObject<HTMLPreElement>;
  serialStickRef: MutableRefObject<boolean>;
  serialInputRef: RefObject<HTMLInputElement>;
  serialDraft: string;
  setSerialDraft: (v: string) => void;
  onCopy: () => void;
  onClear: () => void;
  onSend: (e: FormEvent<HTMLFormElement>) => void;
  timeOn: boolean;
  hexOn: boolean;
  wsOn: boolean;
  onToggleTime: () => void;
  onToggleHex: () => void;
  onToggleWs: () => void;
  onExportCsv: () => void;
  macros: Array<{ label: string; command: string }>;
  onMacro: (command: string) => void;
}

export function SerialPane({
  autoscroll, onToggleAutoscroll, serialRef, serialStickRef,
  serialInputRef, serialDraft, setSerialDraft, onCopy, onClear, onSend,
  timeOn, hexOn, wsOn, onToggleTime, onToggleHex, onToggleWs, onExportCsv, macros, onMacro
}: SerialPaneProps) {
  return (
    <div className="right-pane right-pane-serial">
      <div className="serial-toolbar">
        <div className="serial-modes" role="group" aria-label="Serial display options">
          <label className="serial-check" title="Keep the view pinned to the newest line">
            <input type="checkbox" checked={autoscroll !== false} onChange={(e: ChangeEvent<HTMLInputElement>) => onToggleAutoscroll(e.target.checked)} /> Auto-scroll
          </label>
          <label className="serial-check" title="Prefix every line with a wall-clock timestamp">
            <input type="checkbox" checked={timeOn} onChange={onToggleTime} /> Time
          </label>
          <label className="serial-check" title="Show the log as a 16-byte hex dump">
            <input type="checkbox" checked={hexOn} onChange={onToggleHex} /> Hex
          </label>
          <label className="serial-check" title="Show spaces and tabs as visible glyphs">
            <input type="checkbox" checked={wsOn} onChange={onToggleWs} /> Spaces
          </label>
        </div>
        <div className="serial-actions">
          <button type="button" className="btn btn-sm" onClick={onExportCsv} title="Parse numeric values from the log and export CSV">CSV</button>
          <button type="button" className="btn btn-sm" onClick={onCopy} title="Copy the whole log">Copy</button>
          <button type="button" className="btn btn-sm" onClick={onClear} title="Clear the log">Clear</button>
        </div>
      </div>
      <pre className="serial-view serial-pane-box" ref={serialRef} role="log" aria-live="polite" aria-label="Serial monitor" tabIndex={0} onScroll={(e: UIEvent<HTMLPreElement>) => { const el = e.currentTarget; serialStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>— waiting for output —</pre>
      <form className="serial-send-row" onSubmit={onSend}>
        <input className="txt-in mono" type="text" placeholder="Send line to Serial.read()…" aria-label="Serial transmit input" ref={serialInputRef} value={serialDraft} onChange={(e: ChangeEvent<HTMLInputElement>) => setSerialDraft(e.target.value)} />
        <button type="submit" className="btn btn-sm btn-primary"><Icon name="send" size={12} /> Send</button>
      </form>
      <div className="serial-macros" role="group" aria-label="Serial macro commands">
        {macros.map((m) => (
          <button key={m.label} type="button" className="btn btn-sm serial-macro" title={'Fill the send box with: ' + m.command.trim()} onClick={() => onMacro(m.command)}>{m.label}</button>
        ))}
      </div>
    </div>
  );
}

interface PlotPaneProps {
  plotPaused: boolean;
  onTogglePause: () => void;
  onClear: () => void;
  plotStatsRef: RefObject<HTMLDivElement>;
  plotRef: RefObject<HTMLCanvasElement>;
  scopeYScale?: ScopeYScale;
  onScopeYScaleChange?: (v: ScopeYScale) => void;
  scopeWindow?: number;
  onScopeWindowChange?: (v: number) => void;
  scopeTriggerV?: number | null;
  onScopeTriggerChange?: (v: number | null) => void;
  scopeChannelsOn?: Record<string, boolean>;
  onToggleScopeChannel?: (ch: string) => void;
  scopeMathOp?: string;
  onScopeMathOpChange?: (v: string) => void;
  onExportCsv?: () => void;
  onExportPng?: () => void;
  recording?: boolean;
  onToggleRecording?: () => void;
  onAttachCsv?: () => void;
  scopeCursorsOn?: boolean;
  onToggleScopeCursors?: () => void;
  cursorA?: number;
  cursorB?: number;
  onCursorAChange?: (v: number) => void;
  onCursorBChange?: (v: number) => void;
  getLogicLanes?: (count?: 8 | 16) => { names: string[]; lanes: number[][] };
}

export function PlotPane({
  plotPaused,
  onTogglePause,
  onClear,
  plotStatsRef,
  plotRef,
  scopeYScale = '5',
  onScopeYScaleChange,
  scopeWindow = 140,
  onScopeWindowChange,
  scopeTriggerV = null,
  onScopeTriggerChange,
  scopeChannelsOn = { A0: true, A1: true, D9: true, D13: true },
  onToggleScopeChannel,
  scopeMathOp = 'off',
  onScopeMathOpChange,
  onExportCsv,
  onExportPng,
  recording = false,
  onToggleRecording,
  onAttachCsv,
  scopeCursorsOn = false,
  onToggleScopeCursors,
  cursorA = 0.25,
  cursorB = 0.75,
  onCursorAChange,
  onCursorBChange,
  getLogicLanes
}: PlotPaneProps) {
  const [paneMode, setPaneMode] = useState<'scope' | 'logic' | 'bode' | 'curves'>('scope');
  const [logicChCount, setLogicChCount] = useState<8 | 16>(8);
  const [curveKind, setCurveKind] = useState<'diode' | 'bjt' | 'mosfet' | 'thermistor'>('diode');
  const [bodeType, setBodeType] = useState<'lowpass' | 'highpass'>('lowpass');
  const [bodeR, setBodeR] = useState<number>(1000);
  const [bodeC, setBodeC] = useState<number>(1);
  const [bodeDbSpan, setBodeDbSpan] = useState<number>(40);
  const [toneActive, setToneActive] = useState(false);
  const [toneFreq, setToneFreq] = useState(440);
  const [logicInfo, setLogicInfo] = useState<{ hint: string; edges: number[]; bytes: string[] }>({ hint: 'IDLE', edges: Array(16).fill(0), bytes: [] });
  const bodeRef = useRef<HTMLCanvasElement | null>(null);
  const curvesRef = useRef<HTMLCanvasElement | null>(null);
  const logicRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);

  const stopTone = () => {
    if (audioRef.current) {
      try { audioRef.current.osc.stop(); audioRef.current.ctx.close(); } catch (caught) { reportCaughtError('studio-StudioPanes', caught); /* ignore */ }
      audioRef.current = null;
    }
    setToneActive(false);
  };

  const toggleTone = () => {
    if (toneActive) { stopTone(); return; }
    try {
      const AC = window.AudioContext || (window as WebkitAudioWindow).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = toneFreq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      audioRef.current = { ctx, osc, gain };
      setToneActive(true);
    } catch {
      setToneActive(false);
    }
  };

  useEffect(() => {
    if (audioRef.current) audioRef.current.osc.frequency.value = toneFreq;
  }, [toneFreq]);

  useEffect(() => () => { stopTone(); }, []);

  useEffect(() => {
    if (paneMode !== 'logic' || !logicRef.current) return;
    const draw = () => {
      const pc = logicRef.current;
      if (!pc) return;
      const ctx = pc.getContext('2d');
      if (!ctx) return;
      const data = getLogicLanes
        ? getLogicLanes(logicChCount)
        : {
          names: Array.from({ length: logicChCount }, (_, i) => `D${logicChCount === 16 ? i : i + 2}`),
          lanes: Array.from({ length: logicChCount }, () => [] as number[])
        };
      const report = decodeLogicFrames(data.lanes.slice(0, logicChCount));
      setLogicInfo({ hint: report.protocolHint, edges: report.edges, bytes: report.decodedBytes });
      const W = pc.width;
      const H = pc.height;
      ctx.clearRect(0, 0, W, H);
      const padL = 42;
      const padR = 12;
      const laneH = (H - 12) / logicChCount;
      const cols = ['#30D158', '#64D2FF', '#FF9F0A', '#BF5AF2', '#FF5F56', '#FFD60A', '#34D399', '#38BDF8'];
      ctx.font = `${logicChCount === 16 ? 10 : 12}px ui-monospace, monospace`;
      for (let c = 0; c < logicChCount; c++) {
        const col = cols[c % cols.length] ?? '#30D158';
        const yTop = 6 + c * laneH;
        const yMid = yTop + laneH - (logicChCount === 16 ? 3 : 5);
        const yHi = yTop + (logicChCount === 16 ? 3 : 5);
        ctx.strokeStyle = 'rgba(128,128,128,.16)';
        ctx.beginPath();
        ctx.moveTo(padL, yMid);
        ctx.lineTo(W - padR, yMid);
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillText(data.names[c] || `D${c}`, 6, yTop + laneH * 0.7);
        const samples = data.lanes[c] || [];
        if (samples.length) {
          ctx.strokeStyle = col;
          ctx.lineWidth = logicChCount === 16 ? 1.5 : 2;
          ctx.beginPath();
          const step = (W - padL - padR) / Math.max(1, samples.length - 1);
          samples.forEach((v, i) => {
            const x = padL + i * step;
            const y = v > 0.5 ? yHi : yMid;
            if (i === 0) ctx.moveTo(x, y);
            else {
              const prevY = (samples[i - 1] ?? 0) > 0.5 ? yHi : yMid;
              if (prevY !== y) ctx.lineTo(x, prevY);
              ctx.lineTo(x, y);
            }
          });
          ctx.stroke();
        }
      }
    };
    draw();
    const t = setInterval(draw, 300);
    return () => clearInterval(t);
  }, [paneMode, logicChCount, getLogicLanes]);

  const bode = useMemo(
    () => computeLogBodeSweep(bodeR, bodeC, bodeType, 4, 81),
    [bodeR, bodeC, bodeType]
  );
  const bodeFcNominal = 1 / (2 * Math.PI * bodeR * bodeC * 1e-6);
  const bodeTol = useMemo(() => monteCarloTolerance(bodeFcNominal, 10, 200, (fc) => fc, 7), [bodeFcNominal]);
  const capSweep = useMemo(() => parametricSweep([1, 10, 47, 100], (c) => 1 / (2 * Math.PI * bodeR * c * 1e-6)), [bodeR]);
  /* Nearest sampled point to the cutoff, used by both the marker and the data table. */
  const bodeAtFc = useMemo(() => {
    let best: (typeof bode.points)[number] | null = null;
    for (const pt of bode.points) {
      if (!best || Math.abs(pt.freqHz - bode.fcHz) < Math.abs(best.freqHz - bode.fcHz)) best = pt;
    }
    return best;
  }, [bode]);

  /* Sampled characteristic values for the curves summary table (0786). */
  const curveTableRows = useMemo(() => {
    if (curveKind === 'diode') {
      return [0.3, 0.6, 0.9].map((v) => ({ label: `${v} V`, value: `${(diodeShockleyCurrent(v) * 1000).toFixed(3)} mA` }));
    }
    if (curveKind === 'bjt') {
      return [0.3, 0.6, 0.9].map((v) => ({ label: `Vbe ${v} V`, value: `${(bjtEbersMollIc(v) * 1000).toFixed(3)} mA` }));
    }
    if (curveKind === 'mosfet') {
      return [1, 3, 5].map((v) => {
        const r = mosfetLevel1Id(3.5, v);
        return { label: `Vds ${v} V`, value: `${(r.id * 1000).toFixed(2)} mA (${r.region})` };
      });
    }
    return [-40, 25, 125].map((t) => ({ label: `${t} °C`, value: `${(10000 * Math.exp(3950 * (1 / (t + 273.15) - 1 / 298.15)) / 1000).toFixed(2)} kΩ` }));
  }, [curveKind]);

  useEffect(() => {
    if (paneMode !== 'bode' || !bodeRef.current) return;
    const pc = bodeRef.current;
    const ctx = pc.getContext('2d');
    if (!ctx) return;
    const W = pc.width;
    const H = pc.height;
    ctx.clearRect(0, 0, W, H);
    const padL = 40;
    const padR = 38;
    const padT = 18;
    const padB = 26;
    const gW = W - padL - padR;
    const gH = H - padT - padB;
    const logMin = Math.log10(bode.minFreqHz);
    const logMax = Math.log10(bode.maxFreqHz);
    const dbMax = 6;
    const dbMin = -bodeDbSpan;

    // Log frequency grid
    ctx.font = '13px ui-monospace, monospace';
    const decades = Math.round(logMax - logMin);
    for (let d = 0; d <= decades; d++) {
      const f = Math.pow(10, logMin + d);
      const px = padL + (d / decades) * gW;
      ctx.strokeStyle = 'rgba(128,128,128,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, H - padB);
      ctx.stroke();
      ctx.fillStyle = 'rgba(160,168,180,.86)';
      ctx.textAlign = 'center';
      ctx.fillText(formatFreq(f), px, H - 7);
    }

    // dB horizontal grid
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const db = dbMin + ((dbMax - dbMin) * i) / steps;
      const py = H - padB - ((db - dbMin) / (dbMax - dbMin)) * gH;
      ctx.strokeStyle = Math.abs(db) < 0.5 ? 'rgba(160,168,180,.35)' : 'rgba(128,128,128,.14)';
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(W - padR, py);
      ctx.stroke();
      ctx.fillStyle = '#30D158';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(db)}`, padL - 6, py + 4);
      const deg = -90 + (180 * i) / steps;
      ctx.fillStyle = '#64D2FF';
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round(deg)}°`, W - padR + 5, py + 4);
    }

    // Cutoff frequency marker
    const fcX = padL + ((Math.log10(bode.fcHz) - logMin) / (logMax - logMin)) * gW;
    ctx.strokeStyle = 'rgba(255,159,10,.72)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(fcX, padT);
    ctx.lineTo(fcX, H - padB);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#FF9F0A';
    ctx.textAlign = 'left';
    ctx.fillText(`fc ${formatFreq(bode.fcHz)}`, Math.min(W - padR - 108, fcX + 6), padT + 12);

    // Phase curve (°)
    ctx.beginPath();
    bode.points.forEach((pt, idx) => {
      const x = padL + ((Math.log10(pt.freqHz) - logMin) / (logMax - logMin)) * gW;
      const y = H - padB - ((Math.max(-90, Math.min(90, pt.phaseDeg)) + 90) / 180) * gH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#64D2FF';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Magnitude curve (dB)
    ctx.beginPath();
    bode.points.forEach((pt, idx) => {
      const x = padL + ((Math.log10(pt.freqHz) - logMin) / (logMax - logMin)) * gW;
      const clamped = Math.max(dbMin, Math.min(dbMax, pt.magDb));
      const y = H - padB - ((clamped - dbMin) / (dbMax - dbMin)) * gH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#30D158';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }, [paneMode, bode, bodeDbSpan]);

  useEffect(() => {
    if (paneMode !== 'curves' || !curvesRef.current) return;
    const pc = curvesRef.current;
    const ctx = pc.getContext('2d');
    if (!ctx) return;
    const W = pc.width;
    const H = pc.height;
    ctx.clearRect(0, 0, W, H);
    const padL = 52;
    const padR = 14;
    const padT = 18;
    const padB = 28;
    const gW = W - padL - padR;
    const gH = H - padT - padB;
    // Semiconductor / sensor characteristic sweeps.
    const series = curveKind === 'diode'
      ? dcSweep(0, 1.2, 61, (v) => diodeShockleyCurrent(v) * 1000).map((p) => ({ x: p.vin, y: p.vout }))
      : curveKind === 'bjt'
        ? dcSweep(0, 0.9, 61, (vbe) => bjtEbersMollIc(vbe) * 1000).map((p) => ({ x: p.vin, y: p.vout }))
        : curveKind === 'mosfet'
          ? dcSweep(0, 5, 51, (vds) => mosfetLevel1Id(3.5, vds).id * 1000).map((p) => ({ x: p.vin, y: p.vout }))
          : temperatureSweep(-40, 125, 5, (t) => 10000 * Math.exp(3950 * (1 / (t + 273.15) - 1 / 298.15))).map((p) => ({ x: p.tempC, y: p.value / 1000 }));
    if (!series.length) return;
    const firstPoint = series[0];
    const lastPoint = series[series.length - 1];
    if (!firstPoint || !lastPoint) return;
    const xMin = firstPoint.x;
    const xMax = lastPoint.x;
    const yMax = Math.max(...series.map((p) => p.y)) || 1;
    ctx.font = '11px ui-monospace, monospace';
    for (let i = 0; i <= 4; i++) {
      const y = padT + (i / 4) * gH;
      ctx.strokeStyle = 'rgba(128,128,128,.16)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillStyle = 'rgba(160,168,180,.86)';
      ctx.textAlign = 'right';
      ctx.fillText((yMax * (1 - i / 4)).toFixed(yMax > 10 ? 0 : 2), padL - 6, y + 4);
      const x = padL + (i / 4) * gW;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText((xMin + ((xMax - xMin) * i) / 4).toFixed(xMax > 10 ? 0 : 1), x, H - 9);
    }
    ctx.beginPath();
    series.forEach((p, i) => {
      const x = padL + ((p.x - xMin) / (xMax - xMin || 1)) * gW;
      const y = H - padB - (Math.max(0, Math.min(yMax, p.y)) / yMax) * gH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#30D158';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,168,180,.86)';
    ctx.textAlign = 'left';
    ctx.fillText(curveKind === 'diode' ? 'V (volts) → I (mA)' : curveKind === 'bjt' ? 'Vbe (V) → Ic (mA)' : curveKind === 'mosfet' ? 'Vds (V) → Id (mA) @ Vgs 3.5V' : 'T (°C) → R (kΩ)', padL + 6, padT + 12);
  }, [paneMode, curveKind]);

  return (
    <div className="right-pane">
      <div className="mac-insp-card plot-card">
        <div className="insp-title-row">
          <h3>{paneMode === 'scope' ? 'Scope · 4ch' : paneMode === 'logic' ? `Logic · ${logicChCount}ch` : paneMode === 'bode' ? 'Bode · RC' : 'Curves · Sweep'}</h3>
          <div className="segmented plot-seg" role="group" aria-label="Instrument mode">
            <button type="button" className={paneMode === 'scope' ? 'active' : ''}
              aria-pressed={paneMode === 'scope'} onClick={() => setPaneMode('scope')}>
              Scope
            </button>
            <button type="button" className={paneMode === 'logic' ? 'active' : ''}
              aria-pressed={paneMode === 'logic'} onClick={() => setPaneMode('logic')}>
              Logic
            </button>
            <button type="button" className={paneMode === 'bode' ? 'active' : ''}
              aria-pressed={paneMode === 'bode'} onClick={() => setPaneMode('bode')}>
              Bode
            </button>
            <button type="button" className={paneMode === 'curves' ? 'active' : ''}
              aria-pressed={paneMode === 'curves'} onClick={() => setPaneMode('curves')}>
              Curves
            </button>
          </div>
        </div>

        <div key="scope-view" style={{ display: paneMode === 'scope' ? 'block' : 'none' }}>
          <div className="plot-ctrl-grid">
            <label className="plot-ctrl"><span>Volts</span>
              <select aria-label="Oscilloscope vertical scale" className="plot-sel mono" value={scopeYScale}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => onScopeYScaleChange && onScopeYScaleChange(e.target.value as ScopeYScale)}>
                <option value="3.3">0–3.3 V</option>
                <option value="5">0–5 V</option>
                <option value="12">0–12 V</option>
                <option value="auto">Auto</option>
              </select>
            </label>
            <label className="plot-ctrl"><span>Time</span>
              <select aria-label="Oscilloscope timebase window" className="plot-sel mono" value={scopeWindow}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => onScopeWindowChange && onScopeWindowChange(parseInt(e.target.value, 10))}>
                <option value="40">4 s</option>
                <option value="80">8 s</option>
                <option value="140">14 s</option>
              </select>
            </label>
            <label className="plot-ctrl"><span>Trigger</span>
              <select aria-label="Oscilloscope trigger level" className="plot-sel mono" value={scopeTriggerV == null ? '' : String(scopeTriggerV)}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => onScopeTriggerChange && onScopeTriggerChange(e.target.value ? parseFloat(e.target.value) : null)}>
                <option value="">off</option>
                <option value="1.6">1.6 V</option>
                <option value="2.5">2.5 V</option>
                <option value="3.3">3.3 V</option>
              </select>
            </label>
            <label className="plot-ctrl"><span>Math</span>
              <select aria-label="Oscilloscope math channel" className="plot-sel mono" value={scopeMathOp}
                onChange={(e: ChangeEvent<HTMLSelectElement>) => onScopeMathOpChange && onScopeMathOpChange(e.target.value)}>
                <option value="off">off</option>
                <option value="sub">A0 − A1</option>
                <option value="add">A0 + A1</option>
                <option value="mul">A0 × A1</option>
              </select>
            </label>
          </div>
          <div className="plot-act-row">
            <button type="button" className={'btn btn-sm' + (plotPaused ? ' btn-active-soft' : '')} onClick={onTogglePause} title="Pause or resume the live traces">
              {plotPaused ? 'Resume' : 'Freeze'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onClear} title="Clear all traces">Clear</button>
            {onToggleScopeCursors && (
              <button type="button" className={'btn btn-sm' + (scopeCursorsOn ? ' btn-active-soft' : '')} onClick={onToggleScopeCursors} title="Show C1/C2 measurement cursors">Measure</button>
            )}
            <details className="plot-save">
              <summary className="btn btn-sm" title="Export or attach the scope data">Save ▾</summary>
              <div className="plot-save-menu">
                {onExportCsv && <button type="button" onClick={onExportCsv}>CSV data</button>}
                {onExportPng && <button type="button" onClick={onExportPng}>PNG image</button>}
                {onToggleRecording && <button type="button" onClick={onToggleRecording}>{recording ? 'Stop recording' : 'Record video'}</button>}
                {onAttachCsv && <button type="button" onClick={onAttachCsv}>Attach to profile</button>}
              </div>
            </details>
          </div>
          <div className="plot-ch-row">
            {([
              ['A0', '#30D158'],
              ['A1', '#64D2FF'],
              ['D9', '#FF9F0A'],
              ['D13', '#BF5AF2']
            ] as Array<[string, string]>).map(([ch, col]) => {
              const on = scopeChannelsOn[ch] !== false;
              return (
                <button key={ch} type="button" className={'plot-ch-btn mono' + (on ? ' on' : '')}
                  aria-pressed={on}
                  onClick={() => onToggleScopeChannel && onToggleScopeChannel(ch)}
                  style={{ '--ch': col } as CSSProperties}>
                  <i aria-hidden="true" />{ch}
                </button>
              );
            })}
            <button type="button" className={'plot-ch-btn plot-tone mono' + (toneActive ? ' on' : '')}
              onClick={toggleTone}
              style={{ '--ch': '#30D158' } as CSSProperties}
              title="Play/stop Web Audio buzzer test tone">
              {toneActive ? '■ Tone' : '♪ Tone'}
            </button>
            <select aria-label="Buzzer tone frequency" className="plot-sel plot-sel-xs mono" value={toneFreq}
              onChange={(e: ChangeEvent<HTMLSelectElement>) => setToneFreq(parseInt(e.target.value, 10))}>
              <option value="262">262Hz</option>
              <option value="440">440Hz</option>
              <option value="880">880Hz</option>
              <option value="1200">1.2kHz</option>
            </select>
          </div>
          {scopeCursorsOn && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 6, fontSize: 11 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#64D2FF' }}>
                <span className="mono">C1</span>
                <input type="range" min="0" max="1" step="0.01" value={cursorA} aria-label="Cursor C1 position"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => onCursorAChange && onCursorAChange(parseFloat(e.target.value))} style={{ flex: 1 }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#BF5AF2' }}>
                <span className="mono">C2</span>
                <input type="range" min="0" max="1" step="0.01" value={cursorB} aria-label="Cursor C2 position"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => onCursorBChange && onCursorBChange(parseFloat(e.target.value))} style={{ flex: 1 }} />
              </label>
            </div>
          )}
          <div className="scope-stats mono" ref={plotStatsRef} />
          <canvas ref={plotRef} width="640" height="260" className="plot-canvas" role="img" aria-label="Multi-channel oscilloscope" />
          <ChartDataTable
            caption="Oscilloscope channel summary"
            rows={[
              ...(['A0', 'A1', 'D9', 'D13'] as const).map((ch) => ({ label: `Channel ${ch}`, value: scopeChannelsOn[ch] !== false ? 'shown' : 'hidden' })),
              { label: 'Vertical scale', value: String(scopeYScale) === 'auto' ? 'auto' : `0-${scopeYScale} V` },
              { label: 'Timebase', value: `${scopeWindow} samples` },
              { label: 'Trigger', value: scopeTriggerV == null ? 'off' : `${scopeTriggerV} V` },
              { label: 'Math', value: scopeMathOp },
              ...(scopeCursorsOn ? [
                { label: 'Cursor C1', value: `${Math.round((cursorA ?? 0) * 100)}%` },
                { label: 'Cursor C2', value: `${Math.round((cursorB ?? 0) * 100)}%` }
              ] : [])
            ]}
          />
          <p className="small muted" style={{ marginTop: 8 }}>Four traces sampled 10× per second. Freeze to inspect, Measure for cursors, Save to export.</p>
        </div>

        <div key="logic-view" style={{ display: paneMode === 'logic' ? 'block' : 'none' }}>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginBottom: 6 }}>
            <button type="button" className={'btn btn-sm mono' + (logicChCount === 8 ? ' btn-active-soft' : '')} onClick={() => setLogicChCount(8)}>8ch</button>
            <button type="button" className={'btn btn-sm mono' + (logicChCount === 16 ? ' btn-active-soft' : '')} onClick={() => setLogicChCount(16)}>16ch</button>
            {logicInfo.bytes.length > 0 && (
              <span className="mono small" style={{ marginLeft: 'auto', color: '#30D158' }}>
                {logicInfo.bytes.join(' ')}
              </span>
            )}
          </div>
          <div className="scope-stats mono">
            <span>CH <b>{formatUiNumber(uiLocale(), logicChCount)}</b></span>
            <span>PROTO <b style={{ color: '#64D2FF' }}>{logicInfo.hint}</b></span>
            <span>EDGES <b>{formatUiNumber(uiLocale(), logicInfo.edges.reduce((a, b) => a + b, 0))}</b></span>
            <span>BYTES <b>{formatUiNumber(uiLocale(), logicInfo.bytes.length)}</b></span>
          </div>
          <canvas ref={logicRef} width="640" height={logicChCount === 16 ? 320 : 260} className="plot-canvas" role="img" aria-label={`${logicChCount}-channel digital logic analyzer`} />
          <ChartDataTable
            caption="Logic analyzer summary"
            rows={[
              { label: 'Channels', value: `${logicChCount} (${logicChCount === 16 ? 'D0-D15' : 'D2-D9'})` },
              { label: 'Decoded protocol', value: logicInfo.hint },
              { label: 'Total edges', value: String(logicInfo.edges.reduce((a, b) => a + b, 0)) },
              { label: 'Decoded bytes', value: logicInfo.bytes.length ? logicInfo.bytes.join(' ') : 'none' }
            ]}
          />
          <p className="small muted" style={{ marginTop: 8 }}>8/16-channel analyzer ({logicChCount === 16 ? 'D0–D15' : 'D2–D9'}) with live edge counts & synchronous byte decoder.</p>
        </div>

        <div key="bode-view" style={{ display: paneMode === 'bode' ? 'block' : 'none' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center', marginBottom: 6 }}>
            <button type="button" className={'btn btn-sm' + (bodeType === 'lowpass' ? ' btn-active-soft' : '')}
              onClick={() => setBodeType('lowpass')}>Low-pass</button>
            <button type="button" className={'btn btn-sm' + (bodeType === 'highpass' ? ' btn-active-soft' : '')}
              onClick={() => setBodeType('highpass')}>High-pass</button>
            <select aria-label="Bode magnitude scale" className="btn btn-sm mono" value={bodeDbSpan}
              onChange={(e: ChangeEvent<HTMLSelectElement>) => setBodeDbSpan(parseInt(e.target.value, 10))} style={{ marginLeft: 'auto' }}>
              <option value="20">-20 dB</option>
              <option value="40">-40 dB</option>
              <option value="60">-60 dB</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
            <label className="small muted" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span>R (Ω)</span>
              <input type="number" className="txt-in mono" min="10" max="10000000" step="100" value={bodeR}
                aria-label="Filter resistance in ohms"
                onChange={(e: ChangeEvent<HTMLInputElement>) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 1) setBodeR(v); }} />
            </label>
            <label className="small muted" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span>C (µF)</span>
              <input type="number" className="txt-in mono" min="0.001" max="10000" step="0.1" value={bodeC}
                aria-label="Filter capacitance in microfarads"
                onChange={(e: ChangeEvent<HTMLInputElement>) => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v > 0) setBodeC(v); }} />
            </label>
          </div>
          <div className="scope-stats mono">
            <span>fc <b style={{ color: '#FF9F0A' }}>{formatFreq(bode.fcHz)}</b></span>
            <span>TYPE <b>{bodeType === 'lowpass' ? 'LPF' : 'HPF'}</b></span>
            <span>MAG <b style={{ color: '#30D158' }}>dB</b></span>
            <span>PHS <b style={{ color: '#64D2FF' }}>deg</b></span>
          </div>
          <canvas ref={bodeRef} width="640" height="260" className="plot-canvas" role="img" aria-label="RC filter Bode magnitude and phase plot" />
          <ChartDataTable
            caption="RC filter Bode summary"
            rows={[
              { label: 'Resistance', value: `${bodeR} ohm` },
              { label: 'Capacitance', value: `${bodeC} uF` },
              { label: 'Filter type', value: bodeType === 'lowpass' ? 'Low-pass' : 'High-pass' },
              { label: 'Cutoff frequency', value: formatFreq(bode.fcHz) },
              { label: 'Magnitude at cutoff', value: bodeAtFc ? `${bodeAtFc.magDb.toFixed(2)} dB` : 'n/a' },
              { label: 'Phase at cutoff', value: bodeAtFc ? `${bodeAtFc.phaseDeg.toFixed(1)} deg` : 'n/a' },
              { label: 'fc with ±5% parts', value: `${formatFreq(bodeTol.min)} - ${formatFreq(bodeTol.max)}` }
            ]}
          />          <p className="small muted" style={{ marginTop: 8 }}>1st-order RC AC sweep: green magnitude (dB), blue phase (°), dashed cutoff (−3 dB).</p>
          <div className="small muted mono" style={{ marginTop: 2, lineHeight: 1.5 }} title="Monte Carlo over 10% combined R/C tolerance, and fc for standard capacitor values">
            fc parts ±5%: {formatFreq(bodeTol.min)}–{formatFreq(bodeTol.max)} (σ {formatFreq(bodeTol.stdDev)})<br />
            C sweep: {capSweep.map((p) => p.param + 'µF → ' + formatFreq(p.result)).join(' · ')}
          </div>
        </div>

        <div key="curves-view" style={{ display: paneMode === 'curves' ? 'block' : 'none' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center', marginBottom: 6 }}>
            <button type="button" className={'btn btn-sm' + (curveKind === 'diode' ? ' btn-active-soft' : '')} onClick={() => setCurveKind('diode')}>Diode I–V</button>
            <button type="button" className={'btn btn-sm' + (curveKind === 'bjt' ? ' btn-active-soft' : '')} onClick={() => setCurveKind('bjt')}>BJT Ic–Vbe</button>
            <button type="button" className={'btn btn-sm' + (curveKind === 'mosfet' ? ' btn-active-soft' : '')} onClick={() => setCurveKind('mosfet')}>MOSFET Id–Vds</button>
            <button type="button" className={'btn btn-sm' + (curveKind === 'thermistor' ? ' btn-active-soft' : '')} onClick={() => setCurveKind('thermistor')}>NTC R–T</button>
          </div>
          <div className="scope-stats mono">
            {curveKind === 'diode' ? <>
              <span>SWEEP <b style={{ color: '#30D158' }}>0–1.2 V</b></span>
              <span>I @1V <b>{(diodeShockleyCurrent(1) * 1000).toFixed(2)} mA</b></span>
            </> : curveKind === 'bjt' ? <>
              <span>SWEEP <b style={{ color: '#30D158' }}>Vbe 0–0.9 V</b></span>
              <span>Ic @0.7V <b>{(bjtEbersMollIc(0.7) * 1000).toFixed(2)} mA</b></span>
            </> : curveKind === 'mosfet' ? <>
              <span>SWEEP <b style={{ color: '#30D158' }}>Vds 0–5 V</b></span>
              <span>REGION @5V <b>{mosfetLevel1Id(3.5, 5).region}</b></span>
            </> : <>
              <span>RANGE <b style={{ color: '#30D158' }}>−40…125 °C</b></span>
              <span>R @25°C <b>10 kΩ</b></span>
            </>}
          </div>
          <canvas ref={curvesRef} width="640" height="260" className="plot-canvas" role="img" aria-label={curveKind === 'diode' ? 'Diode current-voltage curve' : 'NTC thermistor resistance-temperature curve'} />
          <ChartDataTable
            caption={curveKind === 'diode' ? 'Diode I-V samples' : curveKind === 'bjt' ? 'BJT Ic-Vbe samples' : curveKind === 'mosfet' ? 'MOSFET Id-Vds samples at Vgs 3.5 V' : 'NTC resistance-temperature samples'}
            rows={curveTableRows}
          />
          <p className="small muted" style={{ marginTop: 8 }}>{curveKind === 'diode' ? 'Shockley I–V sweep (Is = 1 pA, n = 1.7) evaluated with dcSweep.' : '10 kΩ B3950 NTC resistance from −40 to 125 °C evaluated with temperatureSweep.'}</p>
        </div>
      </div>
    </div>
  );
}

/* Interactive inline component mini-simulator on article pages. */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../icons.tsx';
import { renderHardwareSvg } from '../hardware-art.ts';
import { HtmlMarkup } from '../studio/SafeMarkup.tsx';
import { fmtCtlValue } from '../shared.ts';
import { loadStudio } from './lazy.ts';

interface SimControl {
  id: string;
  label: string;
  kind?: string;
  min: number;
  max: number;
  def: number;
  step?: number;
  unit?: string;
}

interface MiniSimComponent {
  slug: string;
  name: string;
  vf?: number;
  params?: { tolPct?: number; [key: string]: unknown };
  sim: {
    behavior: string;
    controls?: SimControl[];
  };
}

interface LogicMiniLike {
  clamp: (v: number, lo: number, hi: number) => number;
  ultrasonicUs: (cm: number) => number;
  resistorColorBands: (ohms: number, tolPct: number) => Array<{ name: string; hex: string }> | null;
  fmtOhms: (ohms: number) => string;
  ic555Astable: (ra: number, rb: number, c: number) => { fHz: number; duty: number; periodS: number };
  ldrOhms: (lux: number) => number;
  voltageDivider: (vin: number, r1: number, r2: number) => number;
  voltageToAdc: (v: number, bits: number, vref: number) => number;
  capEnergy: (c: number, v: number) => number;
}

const L = window.SchemarickLogic as unknown as LogicMiniLike;

export default function MiniSim({ c, studioHref }: { c: MiniSimComponent; studioHref: string }) {
  const controls = (c.sim.controls || []).filter((x) => x.kind !== 'text');
  const initVals: Record<string, number> = {};
  controls.forEach((ctl) => {
    initVals[ctl.id] = ctl.kind === 'logselect' ? ctl.min * Math.pow(ctl.max / ctl.min, 0.5) : ctl.def;
  });
  const [vals, setVals] = useState<Record<string, number>>(initVals);
  const [logIdx, setLogIdx] = useState<Record<string, number>>({});
  const [vs, setVs] = useState(5);
  const beh = c.sim.behavior;
  const setCtl = (ctl: SimControl, raw: string) => {
    let v = parseFloat(raw);
    if (ctl.kind === 'logselect') {
      setLogIdx((s) => ({ ...s, [ctl.id]: v }));
      v = ctl.min * Math.pow(ctl.max / ctl.min, v / 1000);
    }
    setVals((s) => ({ ...s, [ctl.id]: v }));
  };

  let readout = '';
  let bandHtml: ReactNode = null;
  let warnTxt = '';
  if (beh === 'led') {
    const vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    const iMa = Math.max(0, (vs - vf) / 220 * 1000);
    const b = L.clamp(iMa / 20, 0, 1);
    readout = `Vs ${vs.toFixed(1)} V · Vf ${vf.toFixed(1)} V · 220 Ω → ${iMa.toFixed(1)} mA · ${Math.round(b * 100)}% brightness`;
    if (iMa > 30) warnTxt = 'Overcurrent (>30 mA) — raise series resistance';
  } else if (beh === 'servo') {
    const deg = vals.targetDeg != null ? vals.targetDeg : 90;
    readout = `PWM ${(1 + deg / 180).toFixed(2)} ms / 20 ms · target ${Math.round(deg)}°`;
  } else if (beh === 'sensor-env') {
    readout = `Temp ${(+(vals.tempC ?? 0)).toFixed(1)} °C` +
      (vals.humidity != null ? ` · RH ${Math.round(vals.humidity)}%` : '') +
      (vals.pressureHPa != null ? ` · ${(+vals.pressureHPa).toFixed(1)} hPa (~${Math.round(44330 * (1 - Math.pow(vals.pressureHPa / 1013.25, 0.1903)))} m)` : '');
  } else if (beh === 'sensor-distance') {
    const cm = vals.distanceCm || 85;
    readout = `Echo ${Math.round(L.ultrasonicUs(cm)).toLocaleString()} µs → ${cm.toFixed(0)} cm · ${cm < 50 ? 'CLOSE ZONE' : cm < 100 ? 'CAUTION ZONE' : 'CLEAR ZONE'}`;
  } else if (beh === 'resistor') {
    const ohms = vals.ohms || 220;
    const bands = L.resistorColorBands(ohms, (c.params && c.params.tolPct) || 5);
    bandHtml = bands ? (
      <div className="band-row">
        {bands.map((b, i) => (
          <span key={i}>
            <span className="band" style={{ display: 'block', background: b.hex }} />
            <span className="band-lab">{b.name.split(' ')[0]}</span>
          </span>
        ))}
        <b className="mono" style={{ marginLeft: 8 }}>{L.fmtOhms(ohms)}</b>
      </div>
    ) : null;
    readout = `${L.fmtOhms(ohms)} · @ 5 V → ${(5 / ohms * 1000).toFixed(1)} mA · P = ${(25 / ohms).toFixed(3)} W`;
  } else if (beh === 'potentiometer') {
    const w = (vals.wiper != null ? vals.wiper : 50) / 100;
    readout = `Wiper ${Math.round(w * 100)}% → ${(5 * w).toFixed(2)} V (of 5 V) · 10-bit ADC ≈ ${Math.round(1023 * w)}`;
  } else if (beh === 'ne555') {
    const r = L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5);
    readout = `f = ${r.fHz.toFixed(2)} Hz · duty ${Math.round(r.duty * 100)}% · T = ${(r.periodS * 1000).toFixed(1)} ms`;
  } else if (beh === 'ldr') {
    const ohms2 = L.ldrOhms(vals.lux || 300);
    const vout = L.voltageDivider(5, ohms2, 10000);
    readout = `${vals.lux} lux → R ≈ ${L.fmtOhms(Math.round(ohms2))} → divider (10 kΩ) = ${vout.toFixed(2)} V · ADC ≈ ${L.voltageToAdc(vout, 10, 5)}`;
  } else if (beh === 'sensor-motion') {
    readout = (vals.motion ?? 0) > 0.5 ? 'MOTION DETECTED — OUT = HIGH (3.3 V)' : 'Idle — OUT = LOW (0.0 V)';
  } else if (beh === 'capacitor') {
    const cv = vals.chargeV || 3;
    readout = `470 µF @ ${cv.toFixed(1)} V → E = ½CV² = ${(L.capEnergy(470e-6, cv) * 1000).toFixed(2)} mJ`;
  } else if (beh === 'ws2812') {
    const hue = vals.hue || 200;
    const br = (vals.brightness || 80) / 100;
    readout = `GRB @ 800 kbps · hue ${hue}° · ${Math.round(br * 100)}% · ≈ ${(1 + br * 59).toFixed(0)} mA peak`;
  } else if (beh === 'regulator') {
    const vin = vals.vin || 12;
    const il = vals.loadA || 0.5;
    const vout = vin >= 7 ? 5 : Math.max(0, vin - 2);
    readout = `Vin ${vin.toFixed(1)} V → Vout ${vout.toFixed(1)} V · Pd = ${Math.max(0, (vin - vout) * il).toFixed(2)} W`;
    if (vin < 7) warnTxt = 'Below dropout voltage (7 V min for 5 V regulation)';
  } else {
    readout = Object.keys(vals).map((k) => `${k}=${(+(vals[k] ?? 0)).toFixed(1)}`).join(' · ') || 'Wire this part in Circuit Studio to inspect live nodal behavior.';
  }

  let liveState: Record<string, number> = {};
  if (beh === 'led') {
    const vf = vals.vf != null ? vals.vf : (c.vf || 2.0);
    liveState = { brightness: L.clamp(Math.max(0, (vs - vf) / 220 * 1000) / 20, 0, 1) };
  } else if (beh === 'servo') {
    liveState = { angle: vals.targetDeg != null ? vals.targetDeg : 90 };
  } else if (beh === 'ne555') {
    liveState = { freq: L.ic555Astable(vals.raOhms || 1000, vals.rbOhms || 47000, vals.cFarad || 1e-5).fHz };
  }

  const hasStage = ['led', 'servo', 'oled', 'lcd', 'resistor', 'ws2812', 'potentiometer', 'sensor-env', 'sensor-distance', 'sensor-motion', 'capacitor', 'ne555'].includes(beh);
  const stage = hasStage ? (
    <HtmlMarkup className="sim-stage" html={renderHardwareSvg(c, { width: 290, height: 164, pad: 8, live: { params: vals, state: liveState, showReadout: true, running: true } })} />
  ) : null;
  const hasControls = controls.length > 0 || beh === 'led';

  return (
    <div className="glass mini-sim-v2">
      <div className="ms-head">
        <div>
          <h3><Icon name="activity" size={15} style={{ color: 'var(--green)' }} /> Interactive Bench</h3>
          <span className="muted small">Runs the same electrical equations as Circuit Studio</span>
        </div>
        <a className="btn btn-sm btn-primary" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Full Circuit in Studio</a>
      </div>
      {hasControls ? (
        <div className={'ms-grid' + (stage ? ' has-stage' : '')}>
          <div className="ms-controls">
            {controls.map((ctl) => {
              const isLog = ctl.kind === 'logselect';
              const sliderVal = isLog ? (logIdx[ctl.id] ?? 500) : (vals[ctl.id] ?? ctl.min);
              const pct = isLog ? sliderVal / 10 : (((vals[ctl.id] ?? ctl.min) - ctl.min) / (ctl.max - ctl.min) * 100);
              return (
                <div className="ctl-row" key={ctl.id}>
                  <label htmlFor={'ms-' + ctl.id}>{ctl.label}</label>
                  <input type="range" id={'ms-' + ctl.id} min={isLog ? 0 : ctl.min} max={isLog ? 1000 : ctl.max} step={isLog ? 1 : (ctl.step || (ctl.max - ctl.min) / 100)} value={sliderVal}
                    style={{ '--fill': pct + '%' }} onChange={(e: any) => setCtl(ctl, e.target.value)} />
                  <output>{fmtCtlValue(ctl, vals[ctl.id] ?? ctl.min)}</output>
                </div>
              );
            })}
            {beh === 'led' && (
              <div className="ctl-row">
                <label htmlFor="ms-vs">Supply voltage</label>
                <input type="range" id="ms-vs" min="0" max="12" step="0.1" value={vs} style={{ '--fill': (vs / 12 * 100) + '%' }} onChange={(e: any) => setVs(parseFloat(e.target.value))} />
                <output>{vs.toFixed(1)} V</output>
              </div>
            )}
            {bandHtml}
            <div className="mini-readout mono" aria-live="polite">{readout}</div>
            {warnTxt && <div className="ms-warn"><Icon name="alert" size={13} /> {warnTxt}</div>}
          </div>
          {stage && <div className="ms-stage-col">{stage}</div>}
        </div>
      ) : (
        <div className="ms-empty">
          <p className="muted small">Wire <b>{c.name}</b> into a complete circuit in Circuit Studio to inspect live pin voltages, waveforms, and firmware execution.</p>
          <a className="btn btn-sm btn-primary" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Open in Studio</a>
        </div>
      )}
    </div>
  );
}

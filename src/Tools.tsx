import { useState } from 'react';
import { Icon } from './icons.tsx';
import { ShimLab } from './studio/shim-lab.tsx';

const BASE_NOSLASH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

interface ResistorBand {
  name: string;
  hex: string;
}

interface LogicToolsLike {
  ohmLaw: (args: { v?: number; i?: number; r?: number }) => { v: number; i: number; r: number; power: number } | null;
  clamp: (v: number, lo: number, hi: number) => number;
  fmtOhms: (ohms: number) => string;
  voltageDivider: (vin: number, r1: number, r2: number) => number | null;
  ledResistor: (vs: number, vf: number, ifMa: number) => { ohms: number; nearestE24: number; powerW: number } | null;
  resistorColorBands: (ohms: number, tolPct: number) => ResistorBand[] | null;
  ic555Astable: (ra: number, rb: number, c: number) => { fHz: number; duty: number; periodS: number } | null;
  rcChargeAt: (r: number, c: number, t: number, vs: number) => number;
  voltageToAdc: (v: number, bits: number, vref: number) => number;
  adcVoltage: (code: number, bits: number, vref: number) => number;
}

type ToolFields = Record<string, string>;

const DEFAULTS: ToolFields = {
  v: '9', i: '0.09', r: '100',
  vin: '12', r1: '10000', r2: '10000',
  vs: '5', vf: '2.0', ifm: '20',
  ra: '1000', rb: '47000', cc: '10',
  rr: '10000', cf: '10', tt: '100',
  vin2: '2.5', bits: '10', vref: '5',
  ohms: '4700',
  cap: '2.6', vbat: '3.7', pl: '2.5', eff: '85'
};

const LED_COLORS = [
  { name: 'Red', vf: '2.0', hex: '#FF453A' },
  { name: 'Amber', vf: '2.1', hex: '#FF9F0A' },
  { name: 'Green', vf: '2.2', hex: '#30D158' },
  { name: 'Blue', vf: '3.2', hex: '#0A84FF' },
  { name: 'White', vf: '3.2', hex: '#F2F5FA' },
  { name: 'IR', vf: '1.2', hex: '#BF5AF2' }
];

const CATS: Array<[string, string]> = [
  ['all', 'All Instruments'],
  ['power', 'Power & LED'],
  ['timing', 'Timing & RC'],
  ['signal', 'Signal & ADC'],
  ['ref', 'Reference']
];

function AxialResistorSvg({ bands, label }: { bands?: ResistorBand[] | null; label?: string }) {
  const b = bands && bands.length ? bands : [];
  const xs = b.length === 5 ? [72, 92, 112, 134, 162] : [76, 100, 124, 160];
  return (
    <svg viewBox="0 0 240 54" className="calc-viz-svg" role="img" aria-label={label || 'Axial resistor color bands'}>
      <line x1="12" y1="27" x2="54" y2="27" stroke="#9AA3B2" strokeWidth="4" strokeLinecap="round" />
      <line x1="186" y1="27" x2="228" y2="27" stroke="#9AA3B2" strokeWidth="4" strokeLinecap="round" />
      <path d="M54 14 Q62 8 74 12 L166 12 Q178 8 186 14 L186 40 Q178 46 166 42 L74 42 Q62 46 54 40 Z"
        fill="#DEC498" stroke="#9B8056" strokeWidth="1.2" />
      <path d="M58 17 L182 17" stroke="#FFF7E6" strokeWidth="2.5" strokeOpacity=".45" strokeLinecap="round" />
      {b.map((band, i) => (
        <rect key={i} x={xs[i] != null ? xs[i] : 74 + i * 22} y="12.6" width="11" height="28.8" rx="1.2"
          fill={band.hex} stroke="rgba(0,0,0,.28)" strokeWidth="0.6" />
      ))}
    </svg>
  );
}

export default function Tools({ onToast }: { onToast?: (msg: string) => void }) {
  const L = window.SchemarickLogic as unknown as LogicToolsLike;
  const [f, setF] = useState<ToolFields>(DEFAULTS);
  const [cat, setCat] = useState('all');

  const set = (k: string) => (e: any) => setF((s) => ({ ...s, [k]: e.target.value }));
  const patch = (obj: Partial<ToolFields>) => setF((s) => ({ ...s, ...(obj as ToolFields) }));
  const n = (k: string, d: number) => {
    const v = parseFloat(f[k] ?? '');
    return isNaN(v) ? d : v;
  };

  const copyText = (txt: string, label: string) => {
    if (!txt) return;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(txt).then(
        () => onToast && onToast(`Copied ${label} result`),
        () => onToast && onToast('Copied to clipboard')
      );
    }
  };

  const V_in = f.v === '' ? null : parseFloat(f.v ?? '');
  const I_in = f.i === '' ? null : parseFloat(f.i ?? '');
  const R_in = f.r === '' ? null : parseFloat(f.r ?? '');
  let ohm: { v: number; i: number; r: number; power: number } | null = null;
  if (V_in != null && !isNaN(V_in) && I_in != null && !isNaN(I_in)) ohm = L.ohmLaw({ v: V_in, i: I_in });
  else if (V_in != null && !isNaN(V_in) && R_in != null && !isNaN(R_in)) ohm = L.ohmLaw({ v: V_in, r: R_in });
  else if (I_in != null && !isNaN(I_in) && R_in != null && !isNaN(R_in)) ohm = L.ohmLaw({ i: I_in, r: R_in });
  const ohmPct = ohm ? L.clamp((ohm.power / 0.5) * 100, 0, 100) : 0;
  const ohmRating = !ohm ? '—' : ohm.power <= 0.0625 ? '⅛ W OK' : ohm.power <= 0.125 ? '¼ W OK' : ohm.power <= 0.25 ? '½ W rec.' : ohm.power <= 0.5 ? '1 W rec.' : 'Power resistor!';
  const ohmCopy = ohm ? `V=${ohm.v.toFixed(2)}V, I=${(ohm.i * 1000).toFixed(1)}mA, R=${L.fmtOhms(ohm.r)}, P=${ohm.power.toFixed(3)}W` : '';

  const vin = n('vin', 12);
  const r1v = Math.max(0, n('r1', 10000));
  const r2v = Math.max(0, n('r2', 10000));
  const vd = L.voltageDivider(vin, r1v, r2v);
  const idivMa = (r1v + r2v) > 0 ? (vin / (r1v + r2v)) * 1000 : 0;
  const vdRatio = (r1v + r2v) > 0 ? (r2v / (r1v + r2v)) * 100 : 0;
  const vdCopy = vd != null ? `Vout=${vd.toFixed(2)}V (${vdRatio.toFixed(1)}% of ${vin}V), Idiv=${idivMa.toFixed(2)}mA` : '';

  const vsN = n('vs', 5);
  const vfN = n('vf', 2);
  const ifN = n('ifm', 20);
  const lr = vsN > vfN && ifN > 0 ? L.ledResistor(vsN, vfN, ifN) : null;
  const lrBands = lr && lr.nearestE24 ? L.resistorColorBands(lr.nearestE24, 5) : null;
  const lrSafe = lr && (lr.nearestE24 || 0) >= lr.ohms;
  const lrCopy = lr ? `R=${Math.round(lr.ohms)}Ω (E24 ${L.fmtOhms(lr.nearestE24)}), P=${(lr.powerW * 1000).toFixed(0)}mW` : '';

  const raN = Math.max(1, n('ra', 1000));
  const rbN = Math.max(1, n('rb', 47000));
  const ccN = Math.max(0.0001, n('cc', 10));
  const t555 = L.ic555Astable(raN, rbN, ccN * 1e-6);
  const dutyPct = t555 ? L.clamp(t555.duty * 100, 50, 99) : 50;
  const t555Copy = t555 ? `f=${t555.fHz.toFixed(2)}Hz, T=${(t555.periodS * 1000).toFixed(1)}ms, duty=${Math.round(dutyPct)}%` : '';

  const rrN = Math.max(1, n('rr', 10000));
  const cfN = Math.max(0.0001, n('cf', 10));
  const ttN = Math.max(0, n('tt', 100));
  const tau = rrN * cfN * 1e-6;
  const vcAtT = tau > 0 ? L.rcChargeAt(rrN, cfN * 1e-6, ttN / 1000, 5) : 0;
  const fcHz = tau > 0 ? 1 / (2 * Math.PI * tau) : 0;
  const rcCopy = tau > 0 ? `τ=${(tau * 1000).toFixed(1)}ms, fc=${fcHz >= 1000 ? (fcHz / 1000).toFixed(2) + 'kHz' : fcHz.toFixed(2) + 'Hz'}, Vc(${ttN}ms)=${vcAtT.toFixed(2)}V` : '';
  const rcCurvePts = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const k = (i / 40) * 5;
      const x = 16 + (k / 5) * 208;
      const y = 66 - (1 - Math.exp(-k)) * 52;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  })();
  const tTauRatio = tau > 0 ? L.clamp((ttN / 1000) / tau, 0, 5) : 0;
  const dotX = 16 + (tTauRatio / 5) * 208;
  const dotY = 66 - (vcAtT / 5) * 52;

  const bitsN = Math.max(2, Math.min(16, Math.round(n('bits', 10))));
  const vrefN = Math.max(0.1, n('vref', 5));
  const vin2N = n('vin2', 2.5);
  const maxCode = Math.pow(2, bitsN) - 1;
  const code = L.voltageToAdc(vin2N, bitsN, vrefN);
  const reconV = L.adcVoltage(code, bitsN, vrefN);
  const lsbMv = (vrefN / Math.pow(2, bitsN)) * 1000;
  const adcPct = L.clamp((code / Math.max(1, maxCode)) * 100, 0, 100);
  const adcOver = vin2N > vrefN;
  const adcCopy = `ADC ${bitsN}-bit: code=${code} (0x${code.toString(16).toUpperCase()}), recon=${reconV.toFixed(3)}V, LSB=${lsbMv.toFixed(2)}mV`;

  const ohmsN = Math.max(0.1, n('ohms', 4700));
  const bands = L.resistorColorBands(ohmsN, 5);
  const bandCopy = bands ? `${L.fmtOhms(ohmsN)} ±5%: ${bands.map((b) => b.name).join(' - ')}` : '';

  const capN = Math.max(0.05, n('cap', 2.6));
  const vbatN = Math.max(1.2, n('vbat', 3.7));
  const plN = Math.max(0, n('pl', 2.5));
  const effN = L.clamp(n('eff', 85), 5, 100);
  const wh = capN * vbatN;
  const hours = plN > 0 ? (wh * 0.9 * (effN / 100)) / plN : 0;
  const drawA = plN > 0 ? plN / (effN / 100) / vbatN : 0;
  const cRate = capN > 0 ? drawA / capN : 0;
  const batCopy = plN > 0 ? `Runtime ≈ ${hours.toFixed(2)}h (${Math.round(hours * 60)}m), draw ≈ ${drawA.toFixed(2)}A @ ${vbatN}V` : '';

  const show = (c: string) => cat === 'all' || cat === c;

  return (
    <div className="view calc-view">
      <header className="calc-hero">
        <div>
          <div className="calc-kicker"><Icon name="calc" size={14} /> Engineering Lab Workbench</div>
          <h1>Electronics Calculators</h1>
          <p className="calc-sub">Interactive circuit formulas with live schematic diagrams, resistor bands, and thermal safety checks — running the exact equations as Circuit Studio.</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => { setF(DEFAULTS); onToast && onToast('Reset all calculators to defaults'); }}>
          <Icon name="reset" size={13} /> Reset Defaults
        </button>
      </header>

      <div className="calc-filter-bar" role="tablist" aria-label="Calculator category">
        {CATS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={cat === id} className={cat === id ? 'on' : ''} onClick={() => setCat(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="calc-grid">
        {show('power') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#FF9F0A' }}><Icon name="power" size={16} /></span>
                <div><h3>Ohm’s Law &amp; Power</h3><span className="calc-formula">V = I · R &nbsp;·&nbsp; P = V · I</span></div>
              </div>
              {ohmCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(ohmCopy, 'Ohm’s Law')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              <button type="button" onClick={() => patch({ v: '5', i: '', r: '220' })}>5V / 220Ω</button>
              <button type="button" onClick={() => patch({ v: '3.3', i: '', r: '1000' })}>3.3V / 1kΩ</button>
              <button type="button" onClick={() => patch({ v: '12', i: '', r: '470' })}>12V / 470Ω</button>
              <button type="button" onClick={() => patch({ v: '9', i: '0.09', r: '' })}>9V / 90mA</button>
            </div>

            <div className="calc-fields-3">
              <label><span>Voltage (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" placeholder="Solve" value={f.v} onChange={set('v')} /></label>
              <label><span>Current (A)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" placeholder="Solve" value={f.i} onChange={set('i')} /></label>
              <label><span>Resistance (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" placeholder="Solve" value={f.r} onChange={set('r')} /></label>
            </div>

            <div className="calc-metrics">
              <div><span>Voltage</span><b className="mono">{ohm ? ohm.v.toFixed(2) + ' V' : '—'}</b></div>
              <div><span>Current</span><b className="mono">{ohm ? (ohm.i * 1000).toFixed(1) + ' mA' : '—'}</b></div>
              <div><span>Resistance</span><b className="mono">{ohm ? L.fmtOhms(ohm.r) : '—'}</b></div>
              <div><span>Power</span><b className="mono" style={{ color: ohm && ohm.power > 0.125 ? 'var(--orange)' : 'var(--green)' }}>{ohm ? ohm.power.toFixed(3) + ' W' : '—'}</b></div>
            </div>

            <div className="calc-gauge">
              <div className="calc-gauge-head">
                <span>Thermal load vs ½ W</span>
                <b style={{ color: ohm && ohm.power > 0.25 ? 'var(--red)' : ohm && ohm.power > 0.125 ? 'var(--orange)' : 'var(--green)' }}>{ohmRating}</b>
              </div>
              <div className="calc-gauge-track">
                <div className="calc-gauge-fill" style={{ width: ohmPct + '%', background: ohm && ohm.power > 0.25 ? '#FF453A' : ohm && ohm.power > 0.125 ? '#FF9F0A' : '#30D158' }} />
              </div>
            </div>
            <p className="calc-note">Clear any one field to solve it from the other two. Derate standard resistors by 2× for longevity.</p>
          </section>
        )}

        {show('power') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#409CFF' }}><Icon name="sliders" size={16} /></span>
                <div><h3>Voltage Divider</h3><span className="calc-formula">Vout = Vin · R2 / (R1 + R2)</span></div>
              </div>
              {vdCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(vdCopy, 'Voltage Divider')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              <button type="button" onClick={() => patch({ vin: '5', r1: '1000', r2: '2000' })}>5V → 3.3V</button>
              <button type="button" onClick={() => patch({ vin: '12', r1: '14000', r2: '10000' })}>12V → 5V</button>
              <button type="button" onClick={() => patch({ vin: '12', r1: '10000', r2: '10000' })}>Half (10k/10k)</button>
            </div>

            <div className="calc-viz-box">
              <svg viewBox="0 0 240 68" className="calc-viz-svg" role="img" aria-label="Voltage divider schematic">
                <line x1="20" y1="34" x2="54" y2="34" stroke="#FF9F0A" strokeWidth="2" />
                <rect x="54" y="24" width="44" height="20" rx="4" fill="var(--surface-2)" stroke="var(--stroke-strong)" />
                <text x="76" y="38" textAnchor="middle" fill="var(--text-1)" fontSize="9.5" fontFamily="var(--mono)">R1</text>
                <line x1="98" y1="34" x2="142" y2="34" stroke="#409CFF" strokeWidth="2" />
                <circle cx="120" cy="34" r="3.5" fill="#409CFF" />
                <line x1="120" y1="34" x2="120" y2="12" stroke="#409CFF" strokeWidth="1.6" strokeDasharray="3 2" />
                <text x="120" y="9" textAnchor="middle" fill="#409CFF" fontSize="9.5" fontFamily="var(--mono)" fontWeight="700">
                  {vd != null ? `Vout ${vd.toFixed(2)}V` : 'SHORT'}
                </text>
                <rect x="142" y="24" width="44" height="20" rx="4" fill="var(--surface-2)" stroke="var(--stroke-strong)" />
                <text x="164" y="38" textAnchor="middle" fill="var(--text-1)" fontSize="9.5" fontFamily="var(--mono)">R2</text>
                <line x1="186" y1="34" x2="218" y2="34" stroke="#8A8F98" strokeWidth="2" />
                <text x="18" y="25" fill="#FF9F0A" fontSize="9" fontFamily="var(--mono)" fontWeight="700">{vin}V</text>
                <text x="220" y="25" textAnchor="end" fill="#8A8F98" fontSize="9" fontFamily="var(--mono)">GND</text>
                <text x="76" y="58" textAnchor="middle" fill="var(--text-3)" fontSize="8.5" fontFamily="var(--mono)">{L.fmtOhms(r1v)}</text>
                <text x="164" y="58" textAnchor="middle" fill="var(--text-3)" fontSize="8.5" fontFamily="var(--mono)">{L.fmtOhms(r2v)}</text>
              </svg>
            </div>

            <div className="calc-fields-3">
              <label><span>Vin (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vin} onChange={set('vin')} /></label>
              <label><span>R1 Top (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.r1} onChange={set('r1')} /></label>
              <label><span>R2 Bot (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.r2} onChange={set('r2')} /></label>
            </div>

            <div className="calc-metrics calc-metrics-3">
              <div><span>Output Vout</span><b className="mono" style={{ color: 'var(--green)' }}>{vd == null ? 'Short' : vd.toFixed(2) + ' V'}</b></div>
              <div><span>Ratio</span><b className="mono">{vdRatio.toFixed(1)}%</b></div>
              <div><span>Quiescent I</span><b className="mono">{idivMa.toFixed(2)} mA</b></div>
            </div>
            <p className="calc-note">Keep load impedance RL ≥ 10× R2 so the divider isn’t sagged down (Req = R2 ‖ RL).</p>
          </section>
        )}

        {show('power') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#FF453A' }}><Icon name="spark" size={16} /></span>
                <div><h3>LED Series Resistor</h3><span className="calc-formula">R = (Vs − Vf) / If</span></div>
              </div>
              {lrCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(lrCopy, 'LED Resistor')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-led-row" role="group" aria-label="LED color presets">
              {LED_COLORS.map((lc) => (
                <button key={lc.name} type="button" className={'calc-led-btn' + (f.vf === lc.vf ? ' on' : '')} onClick={() => patch({ vf: lc.vf })}>
                  <i style={{ background: lc.hex }} />{lc.name}
                </button>
              ))}
            </div>

            <div className="calc-presets">
              {['3.3', '5', '9', '12'].map((vOpt) => (
                <button key={vOpt} type="button" className={f.vs === vOpt ? 'on' : ''} onClick={() => patch({ vs: vOpt })}>{vOpt} V Rail</button>
              ))}
            </div>

            <div className="calc-fields-3">
              <label><span>Supply Vs (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vs} onChange={set('vs')} /></label>
              <label><span>LED Vf (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vf} onChange={set('vf')} /></label>
              <label><span>Current (mA)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.ifm} onChange={set('ifm')} /></label>
            </div>

            {lr ? (
              <>
                {lrBands && <div className="calc-viz-box"><AxialResistorSvg bands={lrBands} label={`E24 ${L.fmtOhms(lr.nearestE24)} resistor`} /></div>}
                <div className="calc-metrics calc-metrics-3">
                  <div><span>Exact R</span><b className="mono">{Math.round(lr.ohms)} Ω</b></div>
                  <div><span>Nearest E24</span><b className="mono" style={{ color: lrSafe ? 'var(--green)' : 'var(--orange)' }}>{L.fmtOhms(lr.nearestE24)}</b></div>
                  <div><span>Dissipation</span><b className="mono">{(lr.powerW * 1000).toFixed(0)} mW</b></div>
                </div>
                <div className="calc-foot-row">
                  <span className="calc-note">{lrSafe ? 'Safe — E24 value meets or exceeds target R.' : 'Undershoots — step up one E24 value to prevent overdrive.'}</span>
                  <a className="small" href={BASE_NOSLASH + '/explore?cat=Passive%20Components'}>Browse E24 <Icon name="arrowRight" size={12} /></a>
                </div>
              </>
            ) : (
              <div className="calc-alert"><Icon name="alert" size={14} /> Supply Vs ({vsN} V) must exceed LED forward voltage Vf ({vfN} V).</div>
            )}
          </section>
        )}

        {show('timing') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#BF5AF2' }}><Icon name="activity" size={16} /></span>
                <div><h3>555 Astable Oscillator</h3><span className="calc-formula">f = 1.44 / ((RA + 2·RB) · C)</span></div>
              </div>
              {t555Copy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(t555Copy, '555 Timer')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              <button type="button" onClick={() => patch({ ra: '1000', rb: '68000', cc: '10' })}>~1 Hz Blink</button>
              <button type="button" onClick={() => patch({ ra: '1000', rb: '6800', cc: '0.1' })}>~1 kHz Tone</button>
              <button type="button" onClick={() => patch({ ra: '1000', rb: '18000', cc: '0.001' })}>~38 kHz IR</button>
            </div>

            <div className="calc-viz-box">
              {(() => {
                const cyc = 96;
                const hiW = (dutyPct / 100) * cyc;
                const x0 = 24;
                const x1 = x0 + hiW;
                const x2 = x0 + cyc;
                const x3 = x2 + hiW;
                const x4 = x2 + cyc;
                const d = `M 10 50 H ${x0} V 16 H ${x1.toFixed(1)} V 50 H ${x2.toFixed(1)} V 16 H ${x3.toFixed(1)} V 50 H ${x4.toFixed(1)} V 16 H 230`;
                return (
                  <svg viewBox="0 0 240 66" className="calc-viz-svg" role="img" aria-label="555 square wave output">
                    <line x1="10" y1="50" x2="230" y2="50" stroke="var(--stroke-strong)" strokeDasharray="3 3" />
                    <path d={d} fill="none" stroke="#BF5AF2" strokeWidth="2.2" strokeLinejoin="round" />
                    <text x={(x0 + x1) / 2} y="12" textAnchor="middle" fill="#BF5AF2" fontSize="8.5" fontFamily="var(--mono)">HIGH {Math.round(dutyPct)}%</text>
                    <text x={(x1 + x2) / 2} y="62" textAnchor="middle" fill="var(--text-3)" fontSize="8.5" fontFamily="var(--mono)">LOW {Math.round(100 - dutyPct)}%</text>
                  </svg>
                );
              })()}
            </div>

            <div className="calc-fields-3">
              <label><span>RA (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.ra} onChange={set('ra')} /></label>
              <label><span>RB (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.rb} onChange={set('rb')} /></label>
              <label><span>C (µF)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.cc} onChange={set('cc')} /></label>
            </div>

            <div className="calc-metrics calc-metrics-3">
              <div><span>Frequency</span><b className="mono" style={{ color: 'var(--green)' }}>{t555 ? (t555.fHz >= 1000 ? (t555.fHz / 1000).toFixed(2) + ' kHz' : t555.fHz.toFixed(2) + ' Hz') : '—'}</b></div>
              <div><span>Period T</span><b className="mono">{t555 ? (t555.periodS * 1000).toFixed(1) + ' ms' : '—'}</b></div>
              <div><span>Duty Cycle</span><b className="mono">{Math.round(dutyPct)}%</b></div>
            </div>

            <div className="calc-foot-row">
              <span className="calc-note">Standard NE555 duty is always &gt;50%.</span>
              <a className="small" href={BASE_NOSLASH + '/studio?preset=ne555-blink'}>Open 555 in Studio <Icon name="arrowRight" size={12} /></a>
            </div>
          </section>
        )}

        {show('timing') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#30D158' }}><Icon name="clock" size={16} /></span>
                <div><h3>RC Time Constant &amp; Filter</h3><span className="calc-formula">τ = R·C &nbsp;·&nbsp; fc = 1 / (2πRC)</span></div>
              </div>
              {rcCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(rcCopy, 'RC Filter')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              <button type="button" onClick={() => patch({ rr: '10000', cf: '10', tt: '100' })}>100ms Debounce</button>
              <button type="button" onClick={() => patch({ rr: '1000', cf: '0.1', tt: '0.1' })}>1.6kHz Audio LP</button>
              <button type="button" onClick={() => patch({ rr: '100000', cf: '10', tt: '1000' })}>1s Delay</button>
            </div>

            <div className="calc-viz-box">
              <svg viewBox="0 0 240 78" className="calc-viz-svg" role="img" aria-label="RC exponential charge curve">
                <line x1="16" y1="66" x2="226" y2="66" stroke="var(--stroke-strong)" />
                <line x1="16" y1="14" x2="226" y2="14" stroke="var(--stroke)" strokeDasharray="3 3" />
                {[1, 3, 5].map((k) => {
                  const tx = 16 + (k / 5) * 208;
                  return (
                    <g key={k}>
                      <line x1={tx} y1="14" x2={tx} y2="66" stroke="var(--stroke)" strokeDasharray="2 3" />
                      <text x={tx} y="75" textAnchor="middle" fill="var(--text-3)" fontSize="8" fontFamily="var(--mono)">{k}τ</text>
                    </g>
                  );
                })}
                <polyline points={rcCurvePts} fill="none" stroke="#30D158" strokeWidth="2.2" />
                <circle cx={dotX} cy={dotY} r="4.2" fill="#30D158" stroke="#fff" strokeWidth="1.4" />
                <text x="16" y="10" fill="var(--text-3)" fontSize="8" fontFamily="var(--mono)">5.0V</text>
              </svg>
            </div>

            <div className="calc-fields-3">
              <label><span>R (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.rr} onChange={set('rr')} /></label>
              <label><span>C (µF)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.cf} onChange={set('cf')} /></label>
              <label><span>Time t (ms)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.tt} onChange={set('tt')} /></label>
            </div>

            <div className="calc-metrics calc-metrics-3">
              <div><span>Time Const τ</span><b className="mono">{(tau * 1000).toFixed(1)} ms</b></div>
              <div><span>Vc @ {ttN}ms</span><b className="mono" style={{ color: 'var(--green)' }}>{vcAtT.toFixed(2)} V</b></div>
              <div><span>-3 dB Cutoff</span><b className="mono">{fcHz >= 1000 ? (fcHz / 1000).toFixed(2) + ' kHz' : fcHz.toFixed(2) + ' Hz'}</b></div>
            </div>
            <p className="calc-note">Reaches 63.2% at 1τ, 95% at 3τ, and 99.3% at 5τ (step input Vs = 5 V).</p>
          </section>
        )}

        {show('signal') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#64D2FF' }}><Icon name="gauge" size={16} /></span>
                <div><h3>ADC Quantization</h3><span className="calc-formula">code = round(Vin / Vref · 2^bits)</span></div>
              </div>
              {adcCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(adcCopy, 'ADC')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              {['8', '10', '12', '16'].map((b) => (
                <button key={b} type="button" className={String(bitsN) === b ? 'on' : ''} onClick={() => patch({ bits: b })}>{b}-bit</button>
              ))}
              <button type="button" className={f.vref === '3.3' ? 'on' : ''} onClick={() => patch({ vref: '3.3' })}>3.3V Ref</button>
              <button type="button" className={f.vref === '5' ? 'on' : ''} onClick={() => patch({ vref: '5' })}>5V Ref</button>
            </div>

            <div className="calc-fields-3">
              <label><span>Input Vin (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vin2} onChange={set('vin2')} /></label>
              <label><span>Resolution</span><input className="txt-in mono" type="number" min="2" max="16" value={f.bits} onChange={set('bits')} /></label>
              <label><span>Vref (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vref} onChange={set('vref')} /></label>
            </div>

            <div className="calc-gauge">
              <div className="calc-gauge-head">
                <span className="mono">0x{code.toString(16).toUpperCase().padStart(Math.ceil(bitsN / 4), '0')}</span>
                <b className="mono">{adcPct.toFixed(1)}% full scale</b>
              </div>
              <div className="calc-gauge-track">
                <div className="calc-gauge-fill" style={{ width: adcPct + '%', background: adcOver ? '#FF453A' : '#64D2FF' }} />
              </div>
            </div>

            <div className="calc-metrics calc-metrics-3">
              <div><span>ADC Code</span><b className="mono" style={{ color: adcOver ? 'var(--red)' : 'var(--green)' }}>{code.toLocaleString()}</b></div>
              <div><span>Reconstructed</span><b className="mono">{reconV.toFixed(3)} V</b></div>
              <div><span>1 LSB Step</span><b className="mono">{lsbMv < 1 ? (lsbMv * 1000).toFixed(1) + ' µV' : lsbMv.toFixed(2) + ' mV'}</b></div>
            </div>
            {adcOver
              ? <div className="calc-alert"><Icon name="alert" size={14} /> Vin exceeds Vref — output clamps at {maxCode}. Use a voltage divider!</div>
              : <p className="calc-note">Matches Arduino (10-bit / 5V), ESP32 &amp; Pico (12-bit / 3.3V), and external 16-bit ADCs.</p>}
          </section>
        )}

        {show('ref') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#FF9F0A' }}><Icon name="passive" size={16} /></span>
                <div><h3>Resistor Color-Band Encoder</h3><span className="calc-formula">digit · digit · multiplier · tolerance</span></div>
              </div>
              {bandCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(bandCopy, 'Color Bands')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              {([['220', '220 Ω'], ['330', '330 Ω'], ['1000', '1 kΩ'], ['4700', '4.7 kΩ'], ['10000', '10 kΩ'], ['100000', '100 kΩ']] as Array<[string, string]>).map(([val, lbl]) => (
                <button key={val} type="button" className={f.ohms === val ? 'on' : ''} onClick={() => patch({ ohms: val })}>{lbl}</button>
              ))}
            </div>

            <div className="calc-viz-box">
              <AxialResistorSvg bands={bands} label={`${L.fmtOhms(ohmsN)} color bands`} />
            </div>

            <div className="calc-fields-1">
              <label><span>Resistance (Ω)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.ohms} onChange={set('ohms')} /></label>
            </div>

            {bands ? (
              <div className="calc-band-chips">
                {bands.map((b, i) => (
                  <div key={i} className="calc-band-item">
                    <span className="calc-band-swatch" style={{ background: b.hex }} />
                    <b>{b.name.split(' ')[0]}</b>
                    <span>{i === bands.length - 1 ? 'Tol' : i === bands.length - 2 ? 'Mult' : 'D' + (i + 1)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="calc-alert"><Icon name="alert" size={14} /> Out of standard band range (0.1 Ω – 1 GΩ).</div>
            )}
            <p className="calc-note">Solved value: <b className="mono">{L.fmtOhms(ohmsN)} ±5%</b> — gold band indicates ±5% tolerance.</p>
          </section>
        )}

        {show('ref') && (
          <section className="glass calc-card">
            <div className="calc-head">
              <div className="calc-title">
                <span className="calc-ic" style={{ color: '#FFD60A' }}><Icon name="battery" size={16} /></span>
                <div><h3>Battery Runtime Estimator</h3><span className="calc-formula">t = Ah · Vbat · DoD · η / Pload</span></div>
              </div>
              {batCopy && <button type="button" className="calc-copy" title="Copy result" onClick={() => copyText(batCopy, 'Battery Runtime')}><Icon name="copy" size={13} /></button>}
            </div>

            <div className="calc-presets">
              <button type="button" onClick={() => patch({ cap: '2.6', vbat: '3.7', eff: '85' })}>18650 (2.6Ah)</button>
              <button type="button" onClick={() => patch({ cap: '1.0', vbat: '3.7', eff: '85' })}>LiPo (1Ah)</button>
              <button type="button" onClick={() => patch({ cap: '2.0', vbat: '4.8', eff: '80' })}>4×AA NiMH</button>
              <button type="button" onClick={() => patch({ cap: '3.2', vbat: '3.2', eff: '88' })}>LiFePO4</button>
            </div>

            <div className="calc-fields-4">
              <label><span>Cap (Ah)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.cap} onChange={set('cap')} /></label>
              <label><span>Cell (V)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.vbat} onChange={set('vbat')} /></label>
              <label><span>Load (W)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.pl} onChange={set('pl')} /></label>
              <label><span>Eff (%)</span><input className="txt-in mono" type="number" inputMode="decimal" step="any" value={f.eff} onChange={set('eff')} /></label>
            </div>

            <div className="calc-metrics calc-metrics-3">
              <div><span>Runtime</span><b className="mono" style={{ color: 'var(--green)' }}>{plN > 0 ? `${hours.toFixed(1)} h` : '—'}</b></div>
              <div><span>Energy</span><b className="mono">{wh.toFixed(1)} Wh</b></div>
              <div><span>Draw @ {vbatN}V</span><b className="mono" style={{ color: cRate > 1 ? 'var(--orange)' : 'var(--text-1)' }}>{drawA.toFixed(2)} A</b></div>
            </div>
            <p className="calc-note">
              {cRate > 1 ? `High discharge (${cRate.toFixed(1)}C) — ensure cell & boost converter handle peak bursts.` : `Assumes 90% usable DoD (${Math.round(hours * 60)} min runtime). Size supplies for peak current, not average.`}
            </p>
          </section>
        )}

        {show('ref') && <ShimLab />}
      </div>
    </div>
  );
}

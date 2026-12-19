/* Runnable projects workbench view. */
import React, { useMemo, useState } from 'react';
import { Icon } from '../icons.jsx';
import { bySlug, norm } from '../catalog.js';
import { BASE_NOSLASH } from './routing.js';
import { svgArt } from './tiles.jsx';

const D = window.SCHEMARICK_DATA;

const PROJ_META = {
  'Blink LED': { concept: 'voltage-current', tip: 'Size the series resistor from (Vsupply − Vf) / I — 220 Ω keeps a red 5 mm LED safely under 15 mA.' },
  'Traffic Light': { concept: 'led-current-limiting', tip: 'Give every LED its own current-limiting resistor so brightness never shifts when multiple outputs turn on.' },
  'Temperature Station': { concept: 'ldr-thermistor-sensing', tip: 'Respect the DHT22 2-second minimum polling interval and keep I2C pull-ups between 4.7 kΩ and 10 kΩ.' },
  'Ultrasonic Parking Sensor': { concept: 'ultrasonic-timing', tip: 'Divide echo round-trip time by 2 (cm ≈ µs × 0.0343 / 2) and filter out stray reflections.' },
  'Servo Radar': { concept: 'pwm-actuation', tip: 'Power servos from a dedicated 5 V rail with shared GND — never pull stall current from the MCU 5 V pin.' },
  '555 RC Timer': { concept: 'timer-555', tip: 'Astable frequency depends only on RA, RB, and C: f = 1.44 / ((RA + 2·RB) · C) — zero firmware needed.' },
  'Soil-Moisture Irrigation': { concept: 'analog-adc', tip: 'Add hysteresis (separate dry-on and wet-off thresholds) so the relay never chatters at the switching point.' },
  'Light Dimmer': { concept: 'voltage-divider', tip: 'Pair the LDR with a 10 kΩ fixed resistor so the midpoint spans the ADC sweet spot across room light levels.' },
  'Weather Station': { concept: 'analog-adc', tip: 'BME280 (0x76) and SSD1306 OLED (0x3C) share SDA/SCL cleanly on one I2C bus with zero pin conflict.' },
  'Bluetooth ESP32 Control': { concept: 'pwm-actuation', tip: 'Match baud rates on both ends and use 3.3 V logic-level shifting when wiring 5 V UART modules to ESP32.' },
  'Burglar Alarm PIR': { concept: 'voltage-current', tip: 'Allow 30–60 s for a real HC-SR501 PIR to stabilize on power-up and debounce the arm/disarm button.' },
  'Plant Monitor (capstone)': { concept: 'ldr-thermistor-sensing', tip: 'Sample slow sensors on a non-blocking millis() scheduler so UI updates and alerts stay responsive.' }
};

export default function Projects() {
  const [q, setQ] = useState('');
  const [diff, setDiff] = useState('all'); // 'all' | '1' | '2' | '3'
  const [onlyPreset, setOnlyPreset] = useState(false);
  const [built, setBuilt] = useState(() => {
    try { return JSON.parse(localStorage.getItem('schemarick:projects:done') || '{}') || {}; } catch (e) { return {}; }
  });

  const toggleBuilt = (title) => {
    setBuilt((prev) => {
      const next = Object.assign({}, prev, { [title]: !prev[title] });
      try { localStorage.setItem('schemarick:projects:done', JSON.stringify(next)); } catch (e) {}
      return next;
    });
  };

  const levelOf = (d) => (String(d).match(/★/g) || []).length || 1;
  const levelLabel = (lvl) => (lvl <= 1 ? 'Beginner' : lvl === 2 ? 'Intermediate' : lvl === 3 ? 'Upper-Int' : 'Advanced');
  const levelTone = (lvl) => (lvl <= 1 ? 'var(--green)' : lvl === 2 ? 'var(--accent-bright)' : lvl === 3 ? 'var(--orange)' : 'var(--purple)');

  const doneCount = D.PROJECTS.filter((p) => built[p.t]).length;
  const presetCount = D.PROJECTS.filter((p) => p.preset).length;
  const pct = Math.round((doneCount / Math.max(1, D.PROJECTS.length)) * 100);

  const filtered = useMemo(() => {
    const nq = norm(q).trim();
    return D.PROJECTS.map((p, idx) => ({ p, idx, lvl: levelOf(p.d) })).filter(({ p, lvl }) => {
      if (onlyPreset && !p.preset) return false;
      if (diff === '1' && lvl !== 1) return false;
      if (diff === '2' && lvl !== 2) return false;
      if (diff === '3' && lvl < 3) return false;
      if (!nq) return true;
      const partNames = p.parts.map((s) => (bySlug.get(s) || {}).name || s).join(' ');
      return norm(p.t + ' ' + p.blurb + ' ' + partNames + ' ' + p.time).includes(nq);
    });
  }, [q, diff, onlyPreset]);

  return (
    <div className="view proj-view">
      <section className="proj-hero glass">
        <div className="proj-hero-main">
          <div className="calc-kicker"><Icon name="projects" size={13} /> Hands-On Curriculum</div>
          <h1>Projects Workbench</h1>
          <p className="calc-sub">12 real electronics builds from first LED blink to multi-sensor capstone — every component links to its pinout &amp; datasheet, and {presetCount} projects open pre-wired inside Circuit Studio.</p>
          <div className="proj-hero-actions">
            <a className="btn btn-primary" href={BASE_NOSLASH + '/studio?preset=blink'} onPointerEnter={loadStudio}><Icon name="play" size={12} /> Start First Build</a>
            <a className="btn" href={BASE_NOSLASH + '/learn'} onPointerEnter={loadLearn}><Icon name="learn" size={14} /> Open Learn Tracks</a>
          </div>
        </div>
        <div className="proj-progress-box">
          <div className="proj-prog-top">
            <span>Build Progress</span>
            <b className="mono">{doneCount} / {D.PROJECTS.length}</b>
          </div>
          <div className="proj-prog-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Projects completed">
            <div className="proj-prog-fill" style={{ width: pct + '%' }} />
          </div>
          <div className="proj-kpi-row">
            <div><b className="mono">{presetCount}</b><span>Live Studio Presets</span></div>
            <div><b className="mono">4</b><span>Skill Tiers</span></div>
            <div><b className="mono">{pct}%</b><span>Completed</span></div>
          </div>
        </div>
      </section>

      <div className="proj-toolbar">
        <label className="search-field proj-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Search builds, sensors, Arduino, 555…" aria-label="Search projects" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button type="button" className="exp-clear-x" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}
        </label>
        <div className="calc-filter-bar proj-seg" role="tablist" aria-label="Filter by difficulty">
          {[['all', 'All (12)'], ['1', 'Beginner'], ['2', 'Intermediate'], ['3', 'Advanced']].map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={diff === id} className={diff === id ? 'on' : ''} onClick={() => setDiff(id)}>{lbl}</button>
          ))}
        </div>
        <button type="button" className={'exp-toggle-btn' + (onlyPreset ? ' on' : '')} aria-pressed={onlyPreset} onClick={() => setOnlyPreset((v) => !v)}>
          <Icon name="studio" size={13} /> Live Preset Ready ({presetCount})
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="glass exp-empty">
          <h3>No matching builds</h3>
          <p className="muted small">Try clearing the search query or switching difficulty filters.</p>
          <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => { setQ(''); setDiff('all'); setOnlyPreset(false); }}>Reset Filters</button>
        </div>
      ) : (
        <div className="proj-grid">
          {filtered.map(({ p, idx, lvl }) => {
            const isDone = !!built[p.t];
            const meta = PROJ_META[p.t] || {};
            const partObjs = p.parts.map((s) => bySlug.get(s)).filter(Boolean);
            const primarySlug = p.parts[0] || '';
            const studioHref = p.preset
              ? BASE_NOSLASH + '/studio?preset=' + p.preset
              : BASE_NOSLASH + '/studio' + (primarySlug ? '?add=' + primarySlug : '');
            return (
              <article key={p.t} className={'glass proj-card' + (isDone ? ' done' : '')}>
                <div className="proj-stage">
                  <span className="proj-num mono">{String(idx + 1).padStart(2, '0')}</span>
                  <div className="proj-stage-parts">
                    {partObjs.slice(0, 3).map((c) => (
                      <div key={c.slug} className="proj-thumb" title={c.name}
                        dangerouslySetInnerHTML={{ __html: svgArt(c, { width: 88, height: 54, pad: 4 }) }} />
                    ))}
                  </div>
                  <button type="button" className={'proj-done-btn' + (isDone ? ' on' : '')} aria-pressed={isDone}
                    title={isDone ? 'Mark as not built' : 'Mark build completed'}
                    onClick={() => toggleBuilt(p.t)}>
                    <Icon name="check" size={12} /> {isDone ? 'Built' : 'Mark built'}
                  </button>
                </div>

                <div className="proj-body">
                  <div className="proj-meta-row">
                    <span className="proj-tier" style={{ color: levelTone(lvl) }}>
                      <span className="proj-stars" aria-label={lvl + ' of 4 difficulty'}>
                        {[1, 2, 3, 4].map((n) => <Icon key={n} name="star" size={11} className={n <= lvl ? 'on' : 'off'} />)}
                      </span>
                      {levelLabel(lvl)}
                    </span>
                    <span className="proj-time mono"><Icon name="clock" size={11} /> {p.time}</span>
                    {p.preset && <span className="proj-ready"><Icon name="studio" size={11} /> Pre-wired</span>}
                  </div>

                  <h3>{p.t}</h3>
                  <p className="proj-blurb">{p.blurb}</p>

                  {meta.tip && (
                    <div className="proj-tip">
                      <Icon name="spark" size={12} />
                      <span>{meta.tip}</span>
                    </div>
                  )}

                  <div className="proj-bom">
                    <span className="proj-bom-lbl">Bill of Materials ({partObjs.length})</span>
                    <div className="proj-bom-list">
                      {partObjs.map((c) => (
                        <a key={c.slug} className="proj-part-link" href={BASE_NOSLASH + '/c/' + c.slug}>
                          <span className="proj-part-dot" style={{ background: catMeta(c.cat).color }} />
                          <span>{c.name.split('(')[0].trim()}</span>
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="proj-actions">
                    <a className={'btn btn-sm ' + (p.preset ? 'btn-primary' : '')} href={studioHref} onPointerEnter={loadStudio}>
                      <Icon name="play" size={11} /> {p.preset ? 'Open Preset in Studio' : 'Build in Studio'}
                    </a>
                    {meta.concept && (
                      <a className="btn btn-sm" href={BASE_NOSLASH + '/concepts/' + meta.concept} onPointerEnter={loadLearn}>
                        <Icon name="learn" size={12} /> Concept
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="proj-bench-notes" aria-label="Bench engineering notes">
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="clock" size={15} style={{ color: 'var(--orange)' }} /><h4>Timing Without MCUs</h4></div>
          <p>The 555 timer build proves you don’t need a microcontroller for crisp oscillators, debounce pulses, or PWM — just R, C, and two comparator thresholds.</p>
        </div>
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="sensor" size={15} style={{ color: 'var(--accent-bright)' }} /><h4>Sensor Bus Discipline</h4></div>
          <p>DHT22 sensors need ≥ 2 s between reads, while shared I2C buses (BME280 + OLED) stay rock-solid with clean 4.7 kΩ pull-ups and distinct addresses.</p>
        </div>
        <div className="glass proj-note-card">
          <div className="proj-note-head"><Icon name="power" size={15} style={{ color: 'var(--red)' }} /><h4>Actuator Power Safety</h4></div>
          <p>Never pull servo, relay-coil, or pump current from an MCU 5 V regulator pin on real hardware — supply actuators separately and tie grounds together.</p>
        </div>
      </section>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { try { console.error('[schemarick]', err); } catch (e) {} }
  render() {
    if (this.state.err) return (
      <div className="view"><h2>Something went wrong</h2>
        <p className="muted">{String((this.state.err && this.state.err.message) || this.state.err)}</p>
        <button className="btn btn-primary" onClick={() => this.setState({ err: null })}>Try again</button>{' '}
        <a className="btn" href={BASE_NOSLASH + '/explore'}>Back to catalog</a>
      </div>);
    return this.props.children;
  }
}

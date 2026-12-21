/* Home view for Schemarick encyclopedia. */
import { useMemo } from 'react';
import { Icon, catMeta } from '../icons.tsx';
import { CATALOG, bySlug, COUNTS, TOP_SUBCATS_BY_CAT } from '../catalog.ts';
import type { IndexedComponent } from '../catalog.ts';
import { BASE_NOSLASH, go } from './routing.ts';
import { loadStudio } from './lazy.ts';
import { svgArt, HardwareTile } from './tiles.tsx';
import { HtmlMarkup } from '../studio/SafeMarkup.tsx';

interface PresetItem {
  id: string;
  title: string;
  desc: string;
  build: unknown[];
}

interface DataHomeLike {
  CORE: unknown[];
  PRESETS: PresetItem[];
  PROJECTS: unknown[];
  CATEGORIES: string[];
}

const D = (window as unknown as { SCHEMARICK_DATA: DataHomeLike }).SCHEMARICK_DATA;

const FAMILY_THUMB: Record<string, string> = {
  'Microcontrollers': 'arduino-uno',
  'Sensors': 'hc-sr04',
  'Actuators & Displays': 'oled-ssd1306',
  'Passive Components': 'resistor',
  'Power & Modules': 'lm7805',
  'Phones & Computers': 'battery-phone-bl-5c'
};

export default function Home({ onOpenSearch }: { onOpenSearch: () => void }) {
  const heroParts = useMemo(
    () => ['arduino-uno', 'esp32-devkit', 'oled-ssd1306', 'bme280', 'sg90-servo', 'resistor']
      .map((s) => bySlug.get(s))
      .filter((x): x is IndexedComponent => Boolean(x)),
    []
  );
  const featured = useMemo(
    () => ['arduino-uno', 'esp32-devkit', 'dht22', 'bme280', 'ne555', 'sg90-servo', 'oled-ssd1306', 'hc-sr04']
      .map((s) => bySlug.get(s))
      .filter((x): x is IndexedComponent => Boolean(x)),
    []
  );
  const isMac = typeof navigator !== 'undefined' && navigator.platform && navigator.platform.indexOf('Mac') !== -1;

  return (
    <div className="view home-view">
      <section className="home-hero">
        <div className="home-hero-copy">
          <div className="hero-kicker">Electronics encyclopedia · live circuit simulator</div>
          <h1>Every component.<br /><span className="grad">Every pin. Every circuit.</span></h1>
          <p className="home-lead">
            Inspect photorealistic hardware pinouts, verify official datasheets, and wire live circuits with real nodal physics — all in one fast workspace.
          </p>
          <div className="hero-cta">
            <a className="btn btn-primary hero-btn-lg" href={BASE_NOSLASH + '/studio'} onPointerEnter={loadStudio}><Icon name="play" size={13} /> Open Circuit Studio</a>
            <a className="btn hero-btn-lg" href={BASE_NOSLASH + '/explore'}>Explore {CATALOG.length.toLocaleString()} Parts</a>
          </div>
          <button type="button" className="hero-search-trigger" onClick={onOpenSearch}>
            <span className="hs-ic" aria-hidden="true"><Icon name="search" size={15} /></span>
            <span className="hs-txt">Jump to Arduino Uno, BME280, 220 Ω, Servo…</span>
            <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
        </div>

        <div className="home-bench glass" aria-label="Interactive hardware showcase">
          <div className="bench-bar">
            <span className="bench-title">Real Hardware Reference</span>
            <span className="bench-sub">Click any part for pinout &amp; live sim</span>
          </div>
          <div className="bench-grid">
            {heroParts.map((p) => (
              <a key={p.slug} className="bench-cell" href={BASE_NOSLASH + '/c/' + p.slug}>
                <HtmlMarkup className="bench-svg" html={svgArt(p, { width: 176, height: 96, pad: 6 })} />
                <span className="bench-lbl">{(p.name.split('(')[0] ?? '').trim()}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <div className="home-stats mac-group" role="list" aria-label="Catalog highlights">
        <div className="home-stat" role="listitem"><b>{CATALOG.length.toLocaleString()}</b><span>Catalog Parts</span></div>
        <div className="home-stat" role="listitem"><b>{D.CORE.length}</b><span>Deep Reference Guides</span></div>
        <div className="home-stat" role="listitem"><b>{D.PRESETS.length}</b><span>Runnable Circuits</span></div>
        <div className="home-stat" role="listitem"><b>{D.PROJECTS.length}</b><span>Guided Builds</span></div>
      </div>

      <div className="sec-head">
        <h2>Browse by Hardware Family</h2>
        <span className="sub">Organized by real-world electronics taxonomy</span>
        <a href={BASE_NOSLASH + '/explore'}>Open full catalog <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="fam-grid">
        {D.CATEGORIES.map((cat) => {
          const cm = catMeta(cat);
          const thumbSlug = FAMILY_THUMB[cat];
          const rep = thumbSlug !== undefined ? bySlug.get(thumbSlug) : undefined;
          const subs = TOP_SUBCATS_BY_CAT[cat] || [];
          return (
            <button key={cat} type="button" className="glass fam-card" onClick={() => go('#/explore?cat=' + encodeURIComponent(cat))}>
              <div className="fam-card-top">
                <HtmlMarkup className="fam-thumb" html={rep ? svgArt(rep, { width: 140, height: 74, pad: 6 }) : ''} />
                <div className="fam-head-meta">
                  <span className="fam-dot" style={{ color: cm.color }}><Icon name={cm.icon} size={17} /></span>
                  <span className="fam-cnt">{(COUNTS[cat] || 0).toLocaleString()}</span>
                </div>
              </div>
              <h3>{cat}</h3>
              <p className="fam-subs">{subs.map(([s]) => s).join(' · ')}</p>
            </button>
          );
        })}
      </div>

      <div className="sec-head">
        <h2>Flagship Components</h2>
        <span className="sub">Pin-accurate hardware diagrams &amp; live interactive models</span>
        <a href={BASE_NOSLASH + '/explore'}>All {CATALOG.length.toLocaleString()} parts <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="hw-grid">
        {featured.map((c) => <HardwareTile key={c.slug} c={c} />)}
      </div>

      <div className="sec-head">
        <h2>Runnable Starter Circuits</h2>
        <span className="sub">Pre-wired in Circuit Studio — press Run to inspect live voltages</span>
        <a href={BASE_NOSLASH + '/projects'}>All {D.PROJECTS.length} projects <Icon name="arrowRight" size={13} /></a>
      </div>
      <div className="circuit-grid">
        {D.PRESETS.slice(0, 4).map((p) => {
          const title = (p.title.split('·')[1] || p.title).trim();
          const tag = (p.title.split('·')[0] || 'Circuit').trim();
          return (
            <a key={p.id} className="glass circuit-card" href={BASE_NOSLASH + '/studio?preset=' + p.id} onPointerEnter={loadStudio}>
              <div className="circuit-card-top">
                <span className="circuit-tag">{tag}</span>
                <span className="circuit-parts">{p.build.length} parts</span>
              </div>
              <h4>{title}</h4>
              <p>{p.desc.slice(0, 115)}…</p>
              <span className="circuit-go"><Icon name="play" size={11} /> Launch in Studio</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

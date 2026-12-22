/* Component article/encyclopedia detail view. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LazyPaneFallback, lazyWithRetry } from '../studio/LazyBoundary.tsx';
import type { PinoutPosterProps } from '../PinoutPoster.tsx';
import { Icon, catMeta } from '../icons.tsx';
import { CATALOG, bySlug, norm, subcatOf, buildDatasheetLinks } from '../catalog.ts';
import type { IndexedComponent } from '../catalog.ts';
import { PIN_COLORS } from '../shared.ts';
import { BASE_NOSLASH, reducedMotion } from './routing.ts';
import { loadStudio } from './lazy.ts';
import { useCommonsImage, prewarmImg, smallThumb } from './commons.ts';
import { svgArt, Tile, HardwareTile } from './tiles.tsx';
import MiniSim from './MiniSim.tsx';
import DatasheetCard, { safeAllDatasheetUrl, safeOctopartUrl, safePdfSearchUrl } from './DatasheetCard.tsx';
import type { PinDef } from '../types/schemarick.d.ts';
import { buildJsonLdSchema } from '../studio/perf-utils.ts';
import { escapeJsonForInlineScript, parseSafeMarkdown, sanitizeSvgArtwork } from '../studio/svg-art.ts';
import { safeExternalUrl, safeImageSrc } from '../studio/part-generators.ts';
import { findEdaEntryBySlug, edaRecordToComponent, getRelatedEdaEntries, findCore3dModel, findVerifiedPhoto, type EdaCatalogRecord, type Core3dModelInfo, type VerifiedPhotoInfo } from '../studio/eda-pack.ts';

/* The pinout poster is the largest part of an article page; load it on demand
 * so it stays out of the initial app shell chunk (retry prompt on failure). */
const PinoutPoster = lazyWithRetry<PinoutPosterProps>(() => import('../PinoutPoster.tsx'), {
  label: 'Pinout reference',
  fallback: <LazyPaneFallback label="pinout reference" />
});

/** Render the supported markdown subset as React nodes; raw HTML is always text, never markup. */
function SafeMarkdown({ text }: { text: unknown }) {
  return (
    <>
      {parseSafeMarkdown(text).map((segment, i) => {
        if (segment.kind === 'bold') return <b key={i}>{segment.text}</b>;
        if (segment.kind === 'italic') return <em key={i}>{segment.text}</em>;
        if (segment.kind === 'code') return <code key={i}>{segment.text}</code>;
        return <span key={i}>{segment.text}</span>;
      })}
    </>
  );
}

/** Allowlist a URL before it reaches an href/src attribute. */
function hrefFor(url: unknown, fallback = '#'): string {
  return safeExternalUrl(url, { allowHttp: true, allowMailto: true }) ?? fallback;
}

function sanitizedSvg(markup: string): string {
  try {
    return sanitizeSvgArtwork(markup);
  } catch {
    return '';
  }
}

/**
 * Render sanitized SVG markup through the DOM parser instead of an HTML sink.
 * The allowlist sanitizer runs first; the parsed node is imported only when it
 * is a real <svg> root (DOMParser never executes scripts).
 */
export function SvgMarkup({ markup, className }: { markup: string; className?: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.replaceChildren();
    if (!markup) return;
    const clean = sanitizedSvg(markup);
    if (!clean) return;
    const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') return;
    host.appendChild(document.importNode(root, true));
  }, [markup]);
  return <div ref={hostRef} className={className} />;
}

interface ArticleComponent extends IndexedComponent {
  lead?: string;
  how?: string;
  wiringNote?: string;
  img?: string;
  imgCredit?: string;
}

interface LogicArticleLike {
  pinTagOf: (p: PinDef) => string[];
  PIN_TAG_COLORS?: Record<string, string>;
  datasheetStatus: (ds: unknown) => string;
  [key: string]: unknown;
}

interface DataArticleLike {
  PRESETS: Array<{ id: string; build: Array<{ slug: string }> }>;
  CORE: ArticleComponent[];
}

const L = window.SchemarickLogic as unknown as LogicArticleLike;
const D = (window as unknown as { SCHEMARICK_DATA: DataArticleLike }).SCHEMARICK_DATA;

const HATNOTES: Record<string, string> = {
  'arduino-uno': 'Not to be confused with the Uno R4 WiFi or R4 Minima (Renesas RA4M1, USB-C) or the larger Mega 2560.',
  'arduino-uno-r4-wifi': 'This is the Uno R4 WiFi (RA4M1 + ESP32-S3, USB-C, 12×8 LED matrix) — not the ATmega328P Uno R3 (USB-B), nor the R4 Minima (same RA4M1/USB-C, no WiFi or matrix).',
  'arduino-uno-r4-minima': 'This is the Uno R4 Minima (RA4M1, USB-C, SWD header) — not the R4 WiFi (adds ESP32-S3, LED matrix, Qwiic) or the Uno R3 (ATmega328P, USB-B).',
  'arduino-mega-2560': 'This is the Mega 2560 (ATmega2560, 54 digital + 16 analog) — not the Uno R3/R4 (14 + 6). Its I2C pins are D20/D21, not A4/A5.',
  'pi-pico-w': 'This is the wireless Pico W (CYW43439) — same external pinout as the Pico, but the onboard LED is WL_GPIO0, not GP25.',
  'pi-pico-2': 'Not the original Pico (RP2040) — Pico 2 uses the RP2350 (Cortex-M33) with the same header layout.',
  'dht22': 'Not to be confused with the lower-range DHT11.',
  'bme280': 'Not to be confused with the BMP280, which has no humidity channel.',
  'esp32-devkit': 'Not to be confused with the single-core ESP8266.',
  'pi-pico': 'Not to be confused with Raspberry Pi single-board computers, or the wireless Pico W.',
  'hc-sr04': 'Not to be confused with infrared distance sensors, which emit light instead of sound.',
  'ne555': 'Not to be confused with the CMOS 7555 and related low-power equivalents.',
  'oled-ssd1306': 'Not to be confused with displays using the similar SH1106 controller.',
  'pir-hc-sr501': 'Not to be confused with active infrared sensors, which emit radiation.',
  'relay-1ch': 'For the semiconductor equivalent, see solid-state relays.',
  'l298n-module': 'Not to be confused with the smaller L293D driver.',
  'led-5mm': 'Not to be confused with an OLED display — an LED is one emitter, not a matrix.',
  'potentiometer': 'When used as a two-terminal variable resistor, see rheostat.',
  'sn74hc595': 'Not to be confused with the 74HC165, which performs the opposite input function.',
  'mpu6050': 'Not to be confused with the 9-axis MPU9250, which adds a magnetometer.',
  'ds3231': 'Not to be confused with the DS1307, which lacks a temperature-compensated crystal.',
  'breadboard-830': 'Not to be confused with perfboard or stripboard, which require soldering.'
};

function wiringStepsFor(c: ArticleComponent): string[] {
  if (c.slug === 'dht22' || c.slug === 'dht11') return ['VCC → 5 V (or 3.3 V)', 'DATA → D2, with 10 kΩ pull-up to VCC (modules include it)', 'GND → GND', 'Sample at most every 2 s'];
  if (c.slug === 'sg90-servo') return ['Signal (orange) → D9', 'VCC (red) → 5 V regulated supply', 'GND (brown) → GND', 'Send 50 Hz PWM: 1.0 ms = 0°, 1.5 ms = 90°, 2.0 ms = 180°'];
  if (c.slug === 'hc-sr04') return ['VCC → 5 V', 'TRIG → D9 (pulse ≥10 µs)', 'ECHO → D10 (divide to 3.3 V for 3.3 V MCUs)', 'GND → GND — distance = echo_µs × 0.0343 / 2'];
  if (c.slug === 'bme280') return ['VIN → 3.3 V (breakouts accept 5 V)', 'SCL → A5 (SCL)', 'SDA → A4 (SDA) — I2C 0x76', 'GND → GND; I2C pull-ups 4.7 kΩ on long runs'];
  if (c.slug === 'oled-ssd1306') return ['GND → GND', 'VCC → 3.3 V or 5 V', 'SCL → A5', 'SDA → A4 (I2C 0x3C)'];
  if (c.slug === 'ne555') return ['Pin 8 → +5 V, pin 1 → GND, pin 4 → +5 V (RESET tied high)', 'Pin 5 → 10 nF capacitor → GND', 'RA: +5 V → pin 7 · RB: pin 7 → pins 2+6', 'Timing C: pins 2+6 → GND · OUT (pin 3) → 220 Ω → LED → GND'];
  if (c.cat === 'Microcontrollers') return ['Power via USB or regulated input rail', 'Share GND with every connected module', 'Match logic voltage (5 V boards are not 3.3 V tolerant)'];
  return ['Connect power pins to the same-voltage rail first', 'Signal pins last — check pinout above', 'Share GND between all modules and the controller'];
}

const PRESET_BY_SLUG: Record<string, string> = {};
D.PRESETS.forEach((p) => p.build.forEach((b) => {
  if (!PRESET_BY_SLUG[b.slug]) PRESET_BY_SLUG[b.slug] = p.id;
}));

const ARTICLE_TOC: Array<[string, string, string]> = [
  ['pinout', 'Pinout', 'chip'],
  ['simulation', 'Live Bench', 'activity'],
  ['specifications', 'Specs', 'sliders'],
  ['wiring', 'Wiring', 'studio'],
  ['datasheet', 'Datasheet', 'file']
];

export default function Article({ slug, onToast }: { slug: string; onToast?: (msg: string) => void }) {
  const coreComponent = bySlug.get(slug) as ArticleComponent | undefined;
  const [edaEntry, setEdaEntry] = useState<EdaCatalogRecord | null>(null);
  const [edaChecked, setEdaChecked] = useState(false);
  const [core3d, setCore3d] = useState<Core3dModelInfo | null>(null);
  const [verifiedPhoto, setVerifiedPhoto] = useState<VerifiedPhotoInfo | null>(null);

  useEffect(() => {
    if (!coreComponent) { setCore3d(null); setVerifiedPhoto(null); return; }
    let active = true;
    void findCore3dModel(coreComponent.slug, coreComponent.familySlug).then((info) => {
      if (active) setCore3d(info);
    });
    void findVerifiedPhoto(coreComponent.slug, coreComponent.familySlug).then((vp) => {
      if (!active) return;
      setVerifiedPhoto(vp);
      if (vp) setIbMode('photo');
    });
    return () => { active = false; };
  }, [coreComponent]);

  useEffect(() => {
    if (coreComponent) { setEdaEntry(null); setEdaChecked(false); return; }
    let active = true;
    setEdaChecked(false);
    void findEdaEntryBySlug(slug).then((hit) => {
      if (!active) return;
      setEdaEntry(hit);
      setEdaChecked(true);
      if (typeof document !== 'undefined') {
        document.title = hit ? `${hit.name} | Schemarick` : 'Not found | Schemarick';
      }
    });
    return () => { active = false; };
  }, [coreComponent, slug]);

  const c = useMemo<ArticleComponent | undefined>(() => {
    if (coreComponent) return coreComponent;
    if (edaEntry) return edaRecordToComponent(edaEntry) as ArticleComponent;
    return undefined;
  }, [coreComponent, edaEntry]);

  const subcat = (c && c.cat === 'EDA' && c._sub) ? c._sub : subcatOf(c);
  const [tipId, setTipId] = useState<string | null>(null);
  const [activeToc, setActiveToc] = useState('pinout');
  const [ibMode, setIbMode] = useState<'hardware' | 'photo'>('hardware');
  const [ibPhotoErr, setIbPhotoErr] = useState(false);
  const [ibPhotoLoaded, setIbPhotoLoaded] = useState(false);
  const [pinQ, setPinQ] = useState('');
  const [pinBus, setPinBus] = useState('All');

  useEffect(() => {
    setIbPhotoErr(false);
    setIbPhotoLoaded(false);
    setTipId(null);
    setIbMode('hardware');
    setPinQ('');
    setPinBus('All');
  }, [slug]);

  const related = useMemo(() => {
    if (!c) return [] as ArticleComponent[];
    if (edaEntry) return getRelatedEdaEntries(edaEntry, 4).map((r) => edaRecordToComponent(r) as ArticleComponent);
    return D.CORE.filter((x) => x.cat === c.cat && x.slug !== c.slug).slice(0, 4);
  }, [c, edaEntry]);
  const siblings = useMemo(() => {
    if (!c) return [] as ArticleComponent[];
    const famSlug = c.familySlug || (c.core ? c.slug : '');
    if (!famSlug) return [] as ArticleComponent[];
    const out: ArticleComponent[] = [];
    for (let i = 0; i < CATALOG.length && out.length < 9; i++) {
      const x = CATALOG[i] as ArticleComponent;
      if ((x.familySlug === famSlug || x.slug === famSlug) && x.slug !== c.slug) out.push(x);
    }
    return out;
  }, [c]);

  const pins = useMemo(() => (c && c.pins) || [], [c]);
  const pinBuses = useMemo(() => {
    const set = new Set<string>();
    pins.forEach((p) => (L.pinTagOf ? L.pinTagOf(p) : [p.type]).forEach((t) => set.add(t)));
    return ['All', ...['Power', 'GND', 'I2C', 'SPI', 'UART', 'PWM', 'ADC', 'GPIO', 'Signal'].filter((b) => set.has(b))];
  }, [pins]);

  const filteredPins = useMemo(() => {
    const nq = norm(pinQ).trim();
    return pins.filter((p) => {
      const tags = L.pinTagOf ? L.pinTagOf(p) : [p.type];
      if (pinBus !== 'All' && !tags.includes(pinBus)) return false;
      if (nq && !norm(p.id + ' ' + p.name + ' ' + (p.desc || '') + ' ' + tags.join(' ')).includes(nq)) return false;
      return true;
    });
  }, [pins, pinQ, pinBus]);

  const photoInfo = useCommonsImage(c ? c.name : '', (c && c.img) || null);
  const localCutoutSrc = verifiedPhoto ? `${BASE_NOSLASH}/${verifiedPhoto.file}` : '';
  const safePhotoSrc = localCutoutSrc || safeImageSrc(photoInfo && photoInfo.src, { allowHttp: true }) || '';
  useEffect(() => {
    if (!safePhotoSrc) return;
    if (typeof requestIdleCallback === 'function') {
      const h = requestIdleCallback(() => prewarmImg(safePhotoSrc), { timeout: 1200 });
      return () => cancelIdleCallback(h);
    }
    const t = setTimeout(() => prewarmImg(safePhotoSrc), 600);
    return () => clearTimeout(t);
  }, [safePhotoSrc]);

  useEffect(() => {
    if (!c) return;
    const main = document.getElementById('main');
    if (!main) return;
    const onScroll = () => {
      let cur = 'pinout';
      ARTICLE_TOC.forEach(([id]) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top - main.getBoundingClientRect().top <= 180) cur = id;
      });
      setActiveToc(cur);
    };
    main.addEventListener('scroll', onScroll, { passive: true });
    return () => main.removeEventListener('scroll', onScroll);
  }, [c, slug]);

  const jsonLd = useMemo(() => (c ? escapeJsonForInlineScript(buildJsonLdSchema({
    name: c.name,
    description: c.summary || c._sub || c.cat,
    url: (typeof location !== 'undefined' ? location.origin : '') + BASE_NOSLASH + '/c/' + c.slug,
    category: c.cat
  })) : ''), [c]);
  const jsonLdRef = useRef<HTMLScriptElement | null>(null);
  useEffect(() => {
    const el = jsonLdRef.current;
    if (el) el.textContent = jsonLd;
  }, [jsonLd]);
  const stageSvg = useMemo(() => (c ? svgArt(c, { width: 400, height: 244, pad: 12 }) : ''), [c]);

  if (!c) {
    if (!edaChecked && (slug.startsWith('eda-') || slug.startsWith('kicad-'))) {
      return (
        <div className="view view-skeleton" role="status" aria-busy="true" aria-label="Loading EDA component">
          <div className="skel skel-title" />
          <div className="skel skel-line" />
          <div className="skel skel-line short" />
        </div>
      );
    }
    return (
      <div className="view">
        <h2>Component not found</h2>
        <p className="muted">No component with slug “{slug}”.</p>
        <a className="btn btn-primary" href={BASE_NOSLASH + '/explore'}>Browse catalog</a>
      </div>
    );
  }

  const fam = (c.generated && c.familySlug ? (bySlug.get(c.familySlug) as ArticleComponent | undefined) : c) || c;
  const cm = catMeta(c.cat);
  const lead = fam.lead || c.summary || '';
  const how = fam.how || c.summary || '';
  const wiring = fam.wiringNote || '';
  const boardHat = /^board-arduino-uno-r4-wifi/.test(c.slug) ? HATNOTES['arduino-uno-r4-wifi']
    : /^board-arduino-uno-r4-minima/.test(c.slug) ? HATNOTES['arduino-uno-r4-minima']
    : /^board-arduino-mega-2560/.test(c.slug) ? HATNOTES['arduino-mega-2560']
    : /^board-pico-w/.test(c.slug) ? HATNOTES['pi-pico-w']
    : /^board-pico-2(?!-w)/.test(c.slug) ? HATNOTES['pi-pico-2'] : '';
  const hat = HATNOTES[c.slug] || boardHat || (!String(c.slug).startsWith('board-') && HATNOTES[fam.slug]) || '';
  const baseSpecs: Array<[string, string]> = (fam !== c && c.generated) ? (fam.specs || []).concat(c.specs || []) : (c.specs || []);
  const specs: Array<[string, string]> = core3d
    ? [
        ...baseSpecs,
        ...(core3d.footprintRef && !baseSpecs.some(([k]) => k === 'Footprint') ? [['Footprint', core3d.footprintRef] as [string, string]] : []),
        ...(core3d.dimsMm && !baseSpecs.some(([k]) => k === '3D Body Size') ? [['3D Body Size', `${core3d.dimsMm[0].toFixed(2)} × ${core3d.dimsMm[1].toFixed(2)} × ${core3d.dimsMm[2].toFixed(2)} mm`] as [string, string]] : []),
        ...(core3d.file && !baseSpecs.some(([k]) => k === '3D CAD Model') ? [['3D CAD Model', 'Verified 1:1 GLB'] as [string, string]] : [])
      ]
    : baseSpecs;
  const cadSourceUrl = edaEntry?.modelSourceUrl || core3d?.sourceUrl;
  const ds = c.datasheet || fam.datasheet || {};
  const dsStatus = L.datasheetStatus(ds);
  const toc = ARTICLE_TOC;
  const preset = PRESET_BY_SLUG[c.slug] || PRESET_BY_SLUG[fam.slug];

  const scrollTo = (id: string) => {
    setActiveToc(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const isBB = String(c.slug).startsWith('breadboard-');
  const voltageTxt = c.voltage || fam.voltage || (specs.find(([k]) => /volt|supply|vcc/i.test(k)) || [])[1] || '—';
  const busList = [...new Set(pins.flatMap((p) => (L.pinTagOf ? L.pinTagOf(p) : [])).filter((t) => ['I2C', 'SPI', 'UART', 'PWM', 'ADC', 'DAC'].includes(t)))];
  const busTxt = busList.length ? busList.slice(0, 3).join(' · ') : (c._sub || c.cat);
  const studioHref = preset ? (BASE_NOSLASH + '/studio?preset=' + preset) : (BASE_NOSLASH + '/studio?add=' + c.slug);
  const dsHref = (dsStatus === 'pdf' || dsStatus === 'blocked')
    ? (ds.url || safeAllDatasheetUrl(c.name))
    : safeAllDatasheetUrl(c.name);
  const dsLabel = dsStatus === 'pdf' ? 'Datasheet PDF' : dsStatus === 'blocked' ? 'Open Datasheet' : 'Find Datasheet';

  const copySummary = () => {
    const text = `${c.name} (${c.cat})\n${lead.split('\n')[0]}\n` + specs.slice(0, 6).map(([k, v]) => `- ${k}: ${v}`).join('\n');
    if (navigator.clipboard) void navigator.clipboard.writeText(text).then(() => onToast && onToast('Copied part summary & specs'));
  };
  const copySpec = (k: string, v: string) => {
    if (navigator.clipboard) void navigator.clipboard.writeText(`${k}: ${v}`).then(() => onToast && onToast(`Copied ${k}`));
  };

  return (
    <div className="view prod-view">
      <script ref={jsonLdRef} type="application/ld+json" />
      <nav className="crumb prod-crumb" aria-label="Breadcrumb">
        <a href={BASE_NOSLASH + '/'}>Home</a>
        <Icon name="chevronRight" size={12} />
        <a href={BASE_NOSLASH + '/explore?cat=' + encodeURIComponent(c.cat)}>{c.cat}</a>
        {c._sub && <><Icon name="chevronRight" size={12} /><span>{subcat}</span></>}
        <Icon name="chevronRight" size={12} />
        <span className="crumb-cur">{c.name}</span>
      </nav>

      <header className="prod-hero-v2 glass" id="art-h1" tabIndex={-1}>
        <div className="prod-hero-left">
          <div className="prod-meta">
            <span className="prod-cat-ic" style={{ color: cm.color }}><Icon name={cm.icon} size={14} /></span>
            <span>{c.cat}</span>
            {c._sub && <><span aria-hidden="true">·</span><span>{subcat}</span></>}
            {c.core && <><span aria-hidden="true">·</span><span style={{ color: 'var(--accent-bright)' }}>Deep Reference</span></>}
          </div>
          <h1>{c.name}</h1>
          {hat && <p className="hatnote">{hat}</p>}
          <p className="prod-lead"><SafeMarkdown text={lead.split('\n')[0]} /></p>

          <div className="prod-kpi-strip" role="list" aria-label="Key hardware metrics">
            <div role="listitem"><span>Voltage</span><b className="mono">{voltageTxt}</b></div>
            <div role="listitem"><span>Terminals</span><b className="mono">{pins.length} {pins.length === 1 ? 'pin' : 'pins'}</b></div>
            <div role="listitem"><span>Interface</span><b>{busTxt}</b></div>
            <div role="listitem"><span>Datasheet</span><b style={{ color: dsStatus === 'pdf' ? 'var(--green)' : 'var(--text-1)' }}>{dsStatus === 'pdf' ? 'Verified PDF' : dsStatus === 'blocked' ? 'Publisher' : 'Search'}</b></div>
          </div>

          <div className="prod-hero-actions">
            <a className="btn btn-primary prod-cta" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={13} /> {preset ? 'Run Pre-Wired Circuit' : 'Open in Circuit Studio'}</a>
            <a className="btn prod-cta-sec" href={hrefFor(dsHref)} target="_blank" rel="noopener noreferrer"><Icon name="file" size={14} /> {dsLabel} <Icon name="external" size={12} /></a>
            {cadSourceUrl && safeExternalUrl(cadSourceUrl, { allowHttp: true }) && (
              <a className="btn prod-cta-sec" href={safeExternalUrl(cadSourceUrl, { allowHttp: true })!} target="_blank" rel="noopener noreferrer"><Icon name="layers" size={14} /> 1:1 3D CAD <Icon name="external" size={12} /></a>
            )}
            <button type="button" className="btn btn-sm prod-copy-btn" onClick={copySummary} title="Copy part summary & key specs"><Icon name="copy" size={13} /> Copy Specs</button>
          </div>
        </div>

        <div className="prod-hero-stage">
          {safePhotoSrc && !ibPhotoErr && (
            <div className="ib-toggle prod-stage-seg" role="tablist" aria-label="Visual mode">
              <button type="button" role="tab" aria-selected={ibMode === 'photo'} className={ibMode === 'photo' ? 'on' : ''} onClick={() => setIbMode('photo')} onMouseEnter={() => prewarmImg(safePhotoSrc)} onFocus={() => prewarmImg(safePhotoSrc)}>{localCutoutSrc ? '1:1 Real Photo' : 'Real Photo'}</button>
              <button type="button" role="tab" aria-selected={ibMode === 'hardware'} className={ibMode === 'hardware' ? 'on' : ''} onClick={() => setIbMode('hardware')}>Vector Diagram</button>
            </div>
          )}
          {safePhotoSrc && !ibPhotoErr && ibMode === 'photo' ? (
            <div className="prod-stage-visual prod-stage-photo">
              <img
                src={safePhotoSrc}
                srcSet={!localCutoutSrc && smallThumb(safePhotoSrc) !== safePhotoSrc ? `${smallThumb(safePhotoSrc)} 320w, ${safePhotoSrc} 640w` : undefined}
                sizes="(max-width:760px) 92vw, 520px"
                alt={c.name + ' — real photograph'}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className={ibPhotoLoaded ? 'loaded' : ''}
                style={localCutoutSrc ? { objectFit: 'contain', maxHeight: 244, filter: 'drop-shadow(0 10px 20px rgba(0,0,0,.38))' } : undefined}
                onLoad={() => setIbPhotoLoaded(true)}
                onError={() => setIbPhotoErr(true)}
              />
              {localCutoutSrc ? (
                <div className="ib-credit">
                  1:1 Verified Photo ({verifiedPhoto?.source}){verifiedPhoto?.sourceUrl && safeExternalUrl(verifiedPhoto.sourceUrl, { allowHttp: true }) ? <> · <a href={safeExternalUrl(verifiedPhoto.sourceUrl, { allowHttp: true })!} target="_blank" rel="noopener noreferrer">Source</a></> : ''}
                </div>
              ) : (photoInfo?.page || c.imgCredit) && (
                <div className="ib-credit">
                  {photoInfo?.page ? <>Photo: <a href={hrefFor(photoInfo.page)} target="_blank" rel="noopener noreferrer">{photoInfo.title.replace(/^File:/, '')}</a>{photoInfo.license ? ` · ${photoInfo.license}` : ''}</> : c.imgCredit}
                </div>
              )}
            </div>
          ) : (
            <button type="button" className="prod-stage-visual" onClick={() => scrollTo('pinout')} title="Jump to interactive pinout diagram" style={{ background: 'transparent', border: 0, color: 'inherit', font: 'inherit' }}>
              <SvgMarkup className="prod-stage-art" markup={stageSvg} />
              <span className="prod-stage-hint"><Icon name="zoomIn" size={12} /> Inspect Interactive Pinout</span>
            </button>
          )}
        </div>
      </header>

      {c.generated && (
        <div className="mac-notice">
          <b>Catalog variant</b> — Permutation of the <a href={BASE_NOSLASH + '/c/' + fam.slug}>{fam.name}</a> family. Electrical model and datasheet are inherited; value, rating, and package are specific to this entry.
        </div>
      )}

      <nav className="prod-nav" aria-label="Section navigation">
        <div className="prod-seg" role="tablist">
          {toc.map(([id, label, ic]) => (
            <button key={id} type="button" role="tab" aria-selected={activeToc === id}
              className={activeToc === id ? 'on' : ''} onClick={() => scrollTo(id)}>
              <Icon name={ic} size={13} /> {label}
            </button>
          ))}
        </div>
        <a className="btn btn-sm btn-primary prod-nav-cta" href={studioHref} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Studio</a>
      </nav>

      <div className="prod-body-v2">
        {how && how !== lead.split('\n')[0] && (
          <section className="prod-overview-copy">
            <p className="prod-prose"><SafeMarkdown text={how} /></p>
          </section>
        )}

        <section className="prod-section" id="pinout">
          <div className="prod-sec-head">
            <h2>Pinout &amp; Terminal Reference</h2>
            <span className="prod-sec-sub">Hover or click any pad or table row to highlight its bus and voltage role</span>
          </div>
          <PinoutPoster c={c} fam={fam} tipId={tipId} setTipId={setTipId} photoInfo={photoInfo} baseNoslash={BASE_NOSLASH} logic={L} />

          {!isBB && pins.length > 0 && (
            <div className="mac-group pin-matrix-card">
              <div className="pin-matrix-bar">
                <label className="search-field pin-search">
                  <Icon name="search" size={13} />
                  <input type="search" placeholder={`Filter ${pins.length} pins (e.g. SDA, PWM, GND, A0)…`} value={pinQ} onChange={(e: any) => setPinQ(e.target.value)} aria-label="Filter pins" />
                  {pinQ && <button type="button" className="exp-clear-x" onClick={() => setPinQ('')} aria-label="Clear pin filter"><Icon name="x" size={11} /></button>}
                </label>
                {pinBuses.length > 2 && (
                  <div className="pin-bus-bar" role="group" aria-label="Filter pins by bus">
                    {pinBuses.map((b) => (
                      <button key={b} type="button" className={pinBus === b ? 'on' : ''} onClick={() => setPinBus(b)}>{b}</button>
                    ))}
                  </div>
                )}
              </div>
              <div className="pin-scroll">
                <table className="pin-table" aria-label="Pin list">
                  <thead>
                    <tr><th>Pin</th><th>Name</th><th>Signal</th><th>Function &amp; Bus</th></tr>
                  </thead>
                  <tbody>
                    {filteredPins.map((p) => {
                      const col = (L.PIN_TAG_COLORS && L.PIN_TAG_COLORS[L.pinTagOf(p)[0] ?? '']) || (PIN_COLORS as Record<string, string>)[p.type] || '#888';
                      const active = tipId === p.id;
                      return (
                        <tr key={p.id} className={active ? 'pin-row-on' : ''} onMouseEnter={() => setTipId(p.id)} onClick={() => setTipId(active ? null : p.id)}>
                          <td>{p.id}</td>
                          <td>{p.name}</td>
                          <td><span className="pin-sig-txt" style={{ color: col }}>{p.type}</span></td>
                          <td>{p.desc} <span className="muted">· {L.pinTagOf(p).join(' / ')}</span></td>
                        </tr>
                      );
                    })}
                    {!filteredPins.length && (
                      <tr><td colSpan={4} className="muted small" style={{ textAlign: 'center', padding: 18 }}>No pins match “{pinQ}”.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section className="prod-section" id="simulation">
          <div className="prod-sec-head">
            <h2>Live Simulation Bench</h2>
            <span className="prod-sec-sub">Real-time electrical model</span>
          </div>
          <MiniSim c={c as any} studioHref={studioHref} />
        </section>

        <div className="prod-two-col">
          <section className="prod-section" id="specifications">
            <div className="prod-sec-head">
              <h2>Technical Specifications</h2>
              <span className="prod-sec-sub">{specs.length} params · click any row to copy</span>
            </div>
            <div className="mac-group">
              <table className="spec-table spec-table-copy">
                <tbody>
                  {specs.map(([k, v], i) => (
                    <tr key={i} onClick={() => copySpec(k, v)} title="Click to copy specification">
                      <td>{k}</td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!isBB && pins.length > 0 && (() => {
              const roleMap: Record<string, number> = {};
              pins.forEach((p) => {
                const key = /^GND/i.test(p.id) ? 'GND' : (p.type || 'signal');
                roleMap[key] = (roleMap[key] || 0) + 1;
              });
              const entries = Object.entries(roleMap).sort((a, b) => b[1] - a[1]);
              return (
                <div className="mac-group prod-pin-summary">
                  <div className="prod-ps-head">
                    <span>Interface &amp; Pin Breakdown</span>
                    <span className="mono">{pins.length} terminals</span>
                  </div>
                  <div className="prod-ps-grid">
                    {entries.map(([role, count]) => {
                      const col = role === 'GND' ? PIN_COLORS.gnd : ((PIN_COLORS as Record<string, string>)[role] || '#8A8F98');
                      return (
                        <div key={role} className="prod-ps-item">
                          <span className="prod-ps-dot" style={{ background: col }} />
                          <span className="prod-ps-lbl">{role}</span>
                          <b className="mono">{count}</b>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </section>

          <section className="prod-section" id="wiring">
            <div className="prod-sec-head">
              <h2>Wiring &amp; Hookup Guide</h2>
              <span className="prod-sec-sub">Voltage-safe checklist</span>
            </div>
            {wiring && <p className="prod-prose" style={{ marginBottom: 10 }}><SafeMarkdown text={wiring} /></p>}
            <div className="mac-group mac-steps">
              <ol>
                {wiringStepsFor(c).map((s, i) => (
                  <li key={i}><span className="step-num">{i + 1}</span><span><SafeMarkdown text={s} /></span></li>
                ))}
              </ol>
            </div>
            <div className="mac-notice mac-notice-warm">
              <b>Studio wiring:</b> Choose any wire color freely for your own circuit organization, and hover any pin or wire to probe live voltage.{' '}
              <a href={studioHref} onPointerEnter={loadStudio}>{preset ? 'Open pre-wired circuit' : 'Wire in Studio'} <Icon name="arrowRight" size={12} /></a>
            </div>
          </section>
        </div>

        {siblings.length > 0 && (
          <section className="prod-section">
            <div className="prod-sec-head">
              <h2>Other Values &amp; Variants in {fam.name}</h2>
              <span className="prod-sec-sub">{siblings.length} related variants</span>
            </div>
            <div className="prod-siblings prod-siblings-wide">
              <div className="prod-sib-list">
                {siblings.map((s) => (
                  <a key={s.slug} href={BASE_NOSLASH + '/c/' + s.slug} className="prod-sib-link">
                    {s.name.replace(fam.name, '').trim() || s.name}
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="prod-section" id="datasheet">
          <div className="prod-sec-head">
            <h2>Datasheet &amp; Documentation</h2>
          </div>
          <DatasheetCard ds={ds} status={dsStatus} name={c.name} specs={specs} voltage={voltageTxt} pinCount={pins.length} buses={busList.length ? busList.join(' · ') : ''} />
          {(() => {
            const fam = c.familySlug ? bySlug.get(c.familySlug) : null;
            const links = buildDatasheetLinks(c, fam);
            if (!links.length) return null;
            return (
              <div className="mac-group prod-refs" style={{ marginTop: 8 }}>
                <ol>
                  {links.map((l, i) => (
                    <li key={i}>
                      <a href={hrefFor(l.url)} target="_blank" rel="noopener noreferrer">{l.label} <span className="muted">· {l.host} · {l.kind}</span> <Icon name="external" size={12} /></a>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })()}
          <div className="mac-group prod-refs">
            <ol>
              <li>Manufacturer reference: <a href={hrefFor((c.datasheet || {}).url)} target="_blank" rel="noopener noreferrer">{(c.datasheet || {}).label || 'Datasheet search'} <Icon name="external" size={12} /></a></li>
              <li>Datasheet mirrors for “{c.name}”: <a href={safeAllDatasheetUrl(c.name)} target="_blank" rel="noopener noreferrer">AllDatasheet <Icon name="external" size={12} /></a> · <a href={safeOctopartUrl(c.name)} target="_blank" rel="noopener noreferrer">Octopart <Icon name="external" size={12} /></a> · <a href={safePdfSearchUrl(c.name)} target="_blank" rel="noopener noreferrer">Direct PDF Search <Icon name="external" size={12} /></a></li>
              <li>Schemarick hardware pinout &amp; nodal model — verify against your exact module revision before PCB fabrication.</li>
            </ol>
          </div>
        </section>

        {related.length > 0 && (
          <section className="prod-section">
            <div className="prod-sec-head">
              <h2>Related {c.cat}</h2>
              <a href={BASE_NOSLASH + '/explore?cat=' + encodeURIComponent(c.cat)}>Browse all {c.cat} <Icon name="arrowRight" size={13} /></a>
            </div>
            <div className="hw-grid">{related.map((r) => <HardwareTile key={r.slug} c={r} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

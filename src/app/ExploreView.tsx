/* Explore/catalog browser view with virtualized rows and facets. */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Icon, catMeta } from '../icons.tsx';
import { CATALOG, CATALOG_CORE_SORTED, getCatalogAz, cmpNameAsc, bySlug, COUNTS, fullSpecs, norm, SUBCATS_BY_CAT, FACETS_BY_KEY } from '../catalog.ts';
import type { IndexedComponent } from '../catalog.ts';
import { BASE_NOSLASH, go } from './routing.ts';
import { loadStudio } from './lazy.ts';
import { svgArt } from './tiles.tsx';
import { HtmlMarkup } from '../studio/SafeMarkup.tsx';
import { hlNodes, FACET_LABELS } from './format.tsx';
import { safeImageSrc } from '../studio/part-generators.ts';
import { loadAllEdaEntries, edaRecordToComponent, loadVerifiedPhotos, getVerifiedPhotoSync } from '../studio/eda-pack.ts';

interface ExploreGuide {
  id: string;
  label: string;
  desc: string;
  cat: string;
  sub: string;
  proto: string;
  core: boolean;
}

interface DataExploreLike {
  PRESETS: Array<{ id: string; build: Array<{ slug: string }> }>;
  CATEGORIES: string[];
  CORE: unknown[];
}

const D = (window as unknown as { SCHEMARICK_DATA: DataExploreLike }).SCHEMARICK_DATA;
const PRESET_BY_SLUG: Record<string, string> = {};
D.PRESETS.forEach((p) => p.build.forEach((b) => {
  if (!PRESET_BY_SLUG[b.slug]) PRESET_BY_SLUG[b.slug] = p.id;
}));

const EXPLORE_GUIDES: ExploreGuide[] = [
  { id: 'boards', label: 'Starter Boards', desc: 'Uno, ESP32, Pico, Nano', cat: 'Microcontrollers', sub: '', proto: '', core: true },
  { id: 'i2c', label: 'I2C Sensors', desc: 'BME280, MPU6050, OLED', cat: 'Sensors', sub: '', proto: 'i2c', core: false },
  { id: 'passives', label: 'Resistors & Caps', desc: 'E24, E96, Ceramic, Electrolytic', cat: 'Passive Components', sub: 'Resistors & fuses', proto: '', core: false },
  { id: 'motion', label: 'Motors & Servos', desc: 'SG90, Steppers, Drivers', cat: 'Actuators & Displays', sub: 'Motors & motion', proto: '', core: false },
  { id: 'power', label: 'Power & Regs', desc: 'LM7805, TP4056, 18650', cat: 'Power & Modules', sub: '', proto: '', core: true },
  { id: 'phones', label: 'Phones & Computers', desc: 'iPhone, Galaxy, PCs, Laptops', cat: 'Phones & Computers', sub: '', proto: '', core: true },
  { id: 'eda', label: 'EDA Library', desc: '25,434 symbols & real 3D CAD models', cat: 'EDA', sub: '', proto: '', core: false }
];

const ROW_H = 58;
const OVERSCAN = 6;

export default function Explore({ initialCat }: { initialCat?: string }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(initialCat || '');
  const [sub, setSub] = useState('');
  const [facet, setFacet] = useState('');
  const [proto, setProto] = useState('');
  const [sort, setSort] = useState('core');
  const [coreOnly, setCoreOnly] = useState(false);
  const [st, setSt] = useState(0);
  const [previewSlug, setPreviewSlug] = useState('');
  const [edaParts, setEdaParts] = useState<IndexedComponent[] | null>(null);
  const [edaLoading, setEdaLoading] = useState(false);
  const [photosReady, setPhotosReady] = useState(false);
  const edaFetchStarted = useRef(false);
  const vpRef = useRef<HTMLDivElement | null>(null);
  const scrollRaf = useRef(0);

  useEffect(() => {
    void loadVerifiedPhotos().then(() => setPhotosReady(true));
  }, []);

  useEffect(() => {
    if (cat !== 'EDA' || edaFetchStarted.current) return;
    edaFetchStarted.current = true;
    setEdaLoading(true);
    void (async () => {
      try {
        const records = await loadAllEdaEntries();
        setEdaParts(records.map(edaRecordToComponent));
      } catch (err) {
        console.warn('EDA shard pack unavailable:', err);
        edaFetchStarted.current = false;
        setEdaParts([]);
      } finally {
        setEdaLoading(false);
      }
    })();
  }, [cat]);

  const edaBySlug = useMemo(() => {
    const map = new Map<string, IndexedComponent>();
    if (edaParts) {
      for (let i = 0; i < edaParts.length; i++) {
        const p = edaParts[i];
        if (p) map.set(p.slug, p);
      }
    }
    return map;
  }, [edaParts]);

  const edaSubCounts = useMemo(() => {
    if (!edaParts) return [] as Array<[string, number]>;
    const counts: Record<string, number> = {};
    for (let i = 0; i < edaParts.length; i++) {
      const sc = edaParts[i]?._sub || 'EDA Symbols';
      counts[sc] = (counts[sc] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [edaParts]);

  const subCounts = useMemo(() => (cat === 'EDA' ? edaSubCounts : (SUBCATS_BY_CAT[cat || ''] || [])), [cat, edaSubCounts]);

  const facetCounts = useMemo(() => {
    if (sub !== 'Capacitors' && sub !== 'Resistors & fuses') return [] as Array<[string, number]>;
    return FACETS_BY_KEY[(cat || '') + '|' + sub] || [];
  }, [cat, sub]);

  const dq = useDeferredValue(q);
  const list = useMemo(() => {
    if (cat === 'EDA') {
      let out = edaParts ?? [];
      const nq = norm(dq).trim();
      const toks = nq ? nq.split(/\s+/) : null;
      if (toks) out = out.filter((c) => toks.every((t) => c._hay.indexOf(t) !== -1));
      if (sub) out = out.filter((c) => c._sub === sub);
      if (proto) out = out.filter((c) => c._proto.indexOf(proto) !== -1);
      if (sort === 'az') out = out.slice().sort(cmpNameAsc);
      return out;
    }
    const base: IndexedComponent[] = sort === 'core' ? CATALOG_CORE_SORTED : sort === 'az' ? getCatalogAz() : CATALOG;
    const nq = norm(dq).trim();
    const toks = nq ? nq.split(/\s+/) : null;
    if (!toks && !cat && !sub && !facet && !proto && !coreOnly) return base;
    let out = base;
    if (toks) out = out.filter((c) => toks.every((t) => c._hay.indexOf(t) !== -1));
    if (cat) out = out.filter((c) => c.cat === cat);
    if (sub) out = out.filter((c) => c._sub === sub);
    if (facet) out = out.filter((c) => c._facet === facet);
    if (proto) out = out.filter((c) => c._proto.indexOf(proto) !== -1);
    if (coreOnly) out = out.filter((c) => c.core);
    return out;
  }, [dq, cat, sub, facet, proto, coreOnly, sort, edaParts]);

  useEffect(() => {
    if (vpRef.current) vpRef.current.scrollTop = 0;
    setSt(0);
  }, [dq, cat, sub, facet, proto, coreOnly, sort]);

  const activePreview = useMemo(() => {
    if (previewSlug) {
      const found = (cat === 'EDA' ? edaBySlug.get(previewSlug) : undefined) || bySlug.get(previewSlug) || edaBySlug.get(previewSlug);
      if (found) return found;
    }
    return list[0] || CATALOG[0];
  }, [previewSlug, list, cat, edaBySlug]);

  const activePreviewPhoto = useMemo(() => {
    if (!photosReady || !activePreview) return null;
    return getVerifiedPhotoSync(activePreview.slug, activePreview.familySlug);
  }, [photosReady, activePreview]);
  const previewSvg = useMemo(
    () => (activePreview ? svgArt(activePreview, { width: 300, height: 170, pad: 10 }) : ''),
    [activePreview]
  );
  const previewSpecs = useMemo(() => (activePreview ? fullSpecs(activePreview).slice(0, 5) : []), [activePreview]);

  const clearAll = () => {
    setQ('');
    setCat('');
    setSub('');
    setFacet('');
    setProto('');
    setCoreOnly(false);
    setSort('core');
  };
  const hasFilters = Boolean(q || cat || sub || facet || proto || coreOnly);
  const applyGuide = (g: ExploreGuide) => {
    setQ('');
    setCat(g.cat);
    setSub(g.sub);
    setFacet('');
    setProto(g.proto);
    setCoreOnly(g.core);
    setSort('core');
  };

  const onVpScroll = (e: any) => {
    const top = e.currentTarget.scrollTop;
    if (scrollRaf.current) return;
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = 0;
      setSt(top);
    });
  };

  const start = Math.max(0, Math.floor(st / ROW_H) - OVERSCAN);
  const count = Math.ceil(580 / ROW_H) + OVERSCAN * 2;
  const end = Math.min(list.length, start + count);
  const previewPreset = activePreview && (PRESET_BY_SLUG[activePreview.slug] || (activePreview.familySlug && PRESET_BY_SLUG[activePreview.familySlug]));
  const previewStudioHref = activePreview
    ? (previewPreset ? BASE_NOSLASH + '/studio?preset=' + previewPreset : BASE_NOSLASH + '/studio?add=' + activePreview.slug)
    : BASE_NOSLASH + '/studio';

  return (
    <div className="view exp-view">
      <header className="exp-header">
        <div>
          <h1>Component Catalog</h1>
          <p className="exp-sub">Browse {CATALOG.length.toLocaleString()} real-world parts by family, bus interface, or electrical value.</p>
        </div>
        <div className="exp-count-badge">
          <b>{list.length.toLocaleString()}</b>
          <span>matching</span>
        </div>
      </header>

      <nav className="exp-cat-bar" aria-label="Hardware families">
        <button type="button" className={'exp-cat-btn' + (!cat ? ' on' : '')} onClick={() => { setCat(''); setSub(''); setFacet(''); }}>
          <span>All Parts</span>
          <span className="exp-cat-cnt">{CATALOG.length.toLocaleString()}</span>
        </button>
        {D.CATEGORIES.map((cName) => {
          const cm = catMeta(cName);
          return (
            <button key={cName} type="button" className={'exp-cat-btn' + (cat === cName ? ' on' : '')}
              onClick={() => { setCat(cat === cName ? '' : cName); setSub(''); setFacet(''); }}>
              <span style={{ color: cm.color, display: 'inline-flex' }} aria-hidden="true"><Icon name={cm.icon} size={15} /></span>
              <span>{cName.replace(' Components', '').replace(' & Displays', '')}</span>
              <span className="exp-cat-cnt">{(COUNTS[cName] || 0).toLocaleString()}</span>
            </button>
          );
        })}
        <button type="button" className={'exp-cat-btn' + (cat === 'EDA' ? ' on' : '')}
          onClick={() => { setCat(cat === 'EDA' ? '' : 'EDA'); setSub(''); setFacet(''); }}>
          <span style={{ color: '#38bdf8', display: 'inline-flex' }} aria-hidden="true"><Icon name="chip" size={15} /></span>
          <span>{edaLoading ? 'EDA…' : 'EDA'}</span>
          <span className="exp-cat-cnt">{(edaParts ? edaParts.length : 25434).toLocaleString()}</span>
        </button>
      </nav>

      {!q && !sub && (
        <div className="exp-guides" aria-label="Guided starting points">
          {EXPLORE_GUIDES.map((g) => {
            const isOn = cat === g.cat && sub === g.sub && proto === g.proto && coreOnly === g.core;
            return (
              <button key={g.id} type="button" className={'exp-guide-card' + (isOn ? ' on' : '')} onClick={() => (isOn ? clearAll() : applyGuide(g))}>
                <strong>{g.label}</strong>
                <span>{g.desc}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="exp-toolbar">
        <label className="search-field exp-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Filter by part name, value, or alias… (e.g. 4.7 kohm, BME280, servo)" value={q} aria-label="Search components" onChange={(e: any) => setQ(e.target.value)} />
          {q && <button type="button" className="exp-clear-x" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}
        </label>

        <div className="exp-proto-seg" role="group" aria-label="Filter by interface">
          {([['', 'Any Bus'], ['i2c', 'I2C'], ['spi', 'SPI'], ['uart', 'UART'], ['pwm', 'PWM'], ['analog-in', 'Analog']] as Array<[string, string]>).map(([v, lbl]) => (
            <button key={v} type="button" className={proto === v ? 'on' : ''} onClick={() => setProto(proto === v ? '' : v)}>{lbl}</button>
          ))}
        </div>

        <select aria-label="Sort order" value={sort} onChange={(e: any) => setSort(e.target.value)}>
          <option value="core">Deep guides first</option>
          <option value="relevance">Relevance</option>
          <option value="az">Name A–Z</option>
        </select>

        <button type="button" className={'exp-toggle-btn' + (coreOnly ? ' on' : '')} aria-pressed={coreOnly} onClick={() => setCoreOnly((v) => !v)}>
          <Icon name="star" size={13} /> Deep guides ({D.CORE.length})
        </button>

        {hasFilters && (
          <button type="button" className="btn btn-sm" onClick={clearAll}>Reset</button>
        )}
      </div>

      <div className="exp-sub-strip" role="group" aria-label="Subcategories">
        {subCounts.slice(0, 12).map(([s, n]) => (
          <button key={s} type="button" className={'exp-sub-btn' + (sub === s ? ' on' : '')} aria-pressed={sub === s}
            onClick={() => { setSub(sub === s ? '' : s); setFacet(''); }}>
            {s} <span>{n.toLocaleString()}</span>
          </button>
        ))}
      </div>

      {facetCounts.length > 0 && (
        <div className="exp-sub-strip exp-facet-strip" role="group" aria-label={sub + ' type'}>
          <span className="exp-strip-lbl">Type:</span>
          {facetCounts.map(([key, n]) => (
            <button key={key} type="button" className={'exp-sub-btn' + (facet === key ? ' on' : '')} aria-pressed={facet === key}
              onClick={() => setFacet(facet === key ? '' : key)}>
              {FACET_LABELS[key] || key} <span>{n.toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}

      <div className="exp-split">
        <div className="vp-wrap exp-list-pane">
          <div className="vp-head">
            <span>{list.length ? `Showing ${start + 1}–${end} of ${list.length.toLocaleString()}` : '0 results'}</span>
            <span className="exp-hint-desktop">Hover or select to Quick Look · click to open</span>
          </div>
          <div className="vp" ref={vpRef} tabIndex={0} role="listbox" aria-label="Components — showing windowed results"
            onScroll={onVpScroll}
            onKeyDown={(e: any) => {
              const el = vpRef.current;
              if (!el) return;
              if (e.key === 'ArrowDown') { el.scrollTop += ROW_H * 3; e.preventDefault(); }
              if (e.key === 'ArrowUp') { el.scrollTop -= ROW_H * 3; e.preventDefault(); }
              if (e.key === 'PageDown') { el.scrollTop += el.clientHeight; e.preventDefault(); }
              if (e.key === 'PageUp') { el.scrollTop -= el.clientHeight; e.preventDefault(); }
            }}>
            <div className="vp-spacer" style={{ height: list.length * ROW_H }}>
              <div className="vp-window" style={{ transform: `translateY(${start * ROW_H}px)` }}>
                {list.slice(start, end).map((c, i) => {
                  const cm = catMeta(c.cat);
                  const isPrev = activePreview && activePreview.slug === c.slug;
                  return (
                    <button key={c.slug} type="button" className={'vrow' + (isPrev ? ' vrow-active' : '')} role="option"
                      aria-selected={isPrev}
                      onMouseEnter={() => setPreviewSlug(c.slug)}
                      onFocus={() => setPreviewSlug(c.slug)}
                      onClick={() => go('#/c/' + c.slug)}>
                      <span className="vrow-ic" style={{ color: cm.color }}><Icon name={cm.icon} size={14} /></span>
                      <span className="vrow-main">
                        <span className="nm">{hlNodes(c.name, dq)}</span>
                        {c._specLine && <span className="vrow-sub">{c._specLine}</span>}
                      </span>
                      <span className="meta">{c._sub}{c.core && <Icon name="star" size={11} style={{ color: 'var(--accent-bright)', marginLeft: 4 }} />}</span>
                      <span className="vrow-chev" aria-hidden="true"><Icon name="chevronRight" size={13} /></span>
                    </button>
                  );
                })}
                {!list.length && (
                  <div className="exp-empty">
                    <div className="exp-empty-ic" aria-hidden="true"><Icon name="search" size={28} /></div>
                    <h3>No components match those filters</h3>
                    <p className="muted">Try broadening your search or clearing the active bus filter.</p>
                    <button type="button" className="btn btn-sm btn-primary" onClick={clearAll}>Reset all filters</button>
                    <div className="exp-empty-sugs">
                      {['dht22', 'sg90 servo', 'esp32', 'resistor 4.7k', 'oled'].map((sug) => (
                        <button key={sug} type="button" className="exp-sub-btn" onClick={() => { clearAll(); setQ(sug); }}>{sug}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {activePreview && (
          <aside className="glass exp-preview" aria-label="Component Quick Look">
            {activePreviewPhoto ? (
              <div className="exp-prev-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 170, padding: 10 }}>
                <img
                  src={safeImageSrc(`${BASE_NOSLASH}/${activePreviewPhoto.file}`) ?? ''}
                  alt={`${activePreview.name} — 1:1 hardware photo`}
                  loading="lazy"
                  decoding="async"
                  style={{ maxWidth: '100%', maxHeight: 150, objectFit: 'contain', filter: 'drop-shadow(0 8px 16px rgba(0,0,0,.35))' }}
                />
              </div>
            ) : (
              <HtmlMarkup className="exp-prev-stage" html={previewSvg} />
            )}
            <div className="exp-prev-body">
              <div className="exp-prev-meta">
                <span>{activePreview.cat}</span>
                <span aria-hidden="true">·</span>
                <span>{(activePreview.pins || []).length} pins</span>
                {activePreview.core && <><span aria-hidden="true">·</span><span style={{ color: 'var(--accent-bright)', display: 'inline-flex', alignItems: 'center', gap: 3 }}><Icon name="star" size={11} /> Deep Guide</span></>}
              </div>
              <h3>{activePreview.name}</h3>
              <p className="exp-prev-desc">{activePreview.summary}</p>
              {previewSpecs.length > 0 && (
                <dl className="ib-list exp-prev-specs">
                  {previewSpecs.map(([k, v], idx) => (
                    <div className="ib-row" key={idx}><dt>{k}</dt><dd>{v}</dd></div>
                  ))}
                </dl>
              )}
              <div className="exp-prev-actions">
                <a className="btn btn-primary" href={BASE_NOSLASH + '/c/' + activePreview.slug}>Open Pinout &amp; Specs</a>
                <a className="btn" href={previewStudioHref} onPointerEnter={loadStudio}><Icon name="play" size={12} /> {previewPreset ? 'Run in Studio' : 'Add to Studio'}</a>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

import { reportCaughtError } from './studio/error-reporting.ts';
import './core/logic.ts';
import './core/data.ts';
import React, { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState, Fragment } from 'react';
import type { ComponentType, ReactElement } from 'react';
import { Icon, BrandLogo, catMeta } from './icons.tsx';
import { CATALOG, bySlug, COUNTS, fullSpecs, norm, searchCatalog } from './catalog.ts';
import { BASE_NOSLASH, go, parseLocation, parseHash } from './app/routing.ts';
import { hlNodes } from './app/format.tsx';
import { loadStudio, loadLearn, loadTools } from './app/lazy.ts';
import { svgArt } from './app/tiles.tsx';
import Home from './app/HomeView.tsx';
import Explore from './app/ExploreView.tsx';
import Article, { SvgMarkup } from './app/ArticleView.tsx';
import Projects from './app/ProjectsView.tsx';
import Profile from './app/ProfileView.tsx';
import ErrorBoundary from './app/ErrorBoundary.tsx';
import { resolveInitialTheme } from './studio/ide-polish.ts';
import { buildFeatureVoteIssueUrl } from './studio/collab-sync-extras.ts';
import { buildUsabilityFeedbackUrl, classifyToastTone, ToastQueue } from './studio/ux-resilience.ts';
import { safeExternalUrl } from './studio/part-generators.ts';
import { useDialogA11y, useModalScrollLock } from './studio/dialog-a11y.ts';
import { ToastStack } from './studio/ToastStack.tsx';
import type { ToastInput, ToastItem } from './studio/ux-resilience.ts';

const Studio: ComponentType = lazy(loadStudio as any);
const Learn: ComponentType = lazy(loadLearn as any);
const Tools: ComponentType = lazy(loadTools as any);

function ViewSkeleton() {
  return (
    <div className="view view-skeleton" role="status" aria-busy="true" aria-label="Loading view">
      <div className="skel skel-title" />
      <div className="skel skel-line" />
      <div className="skel skel-line short" />
      <div className="skel skel-grid">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="skel skel-tile" />)}
      </div>
    </div>
  );
}

const L = window.SchemarickLogic as any;
const D = (window as any).SCHEMARICK_DATA as any;

export default function App() {
  const [route, setRoute] = useState(() => parseHash());
  const [theme, setTheme] = useState(() => { try { const prefersDark = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches; return resolveInitialTheme(localStorage.getItem('schemarick:theme'), prefersDark); } catch (e) { return 'dark'; } }); // dark-first product default; an explicit saved choice still wins
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const r = parseHash();
    if (r.parts[0] === 'studio') return false;
    return typeof window === 'undefined' || window.innerWidth > 760;
  });
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try { const v = parseInt(localStorage.getItem('schemarick:sidebar-w') || '', 10); if (isFinite(v) && v >= 190 && v <= 420) return v; } catch (e) { reportCaughtError('App', e); }
    return 262;
  });
  const wasStudioRef = useRef(route.parts[0] === 'studio');
  const sidebarBeforeStudioRef = useRef(typeof window === 'undefined' || window.innerWidth > 760);
  const sidebarResizeRef = useRef<any>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastQueueRef = useRef<ToastQueue | null>(null);
  if (!toastQueueRef.current) toastQueueRef.current = new ToastQueue();
  const toastQueue = toastQueueRef.current;
  const [palOpen, setPalOpen] = useState(false);
  const [palQ, setPalQ] = useState('');
  const [palScope, setPalScope] = useState('all'); // 'all' | 'core' | 'circuits' | 'nav'
  const [palIdx, setPalIdx] = useState(0);
  const [recentQ, setRecentQ] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('schemarick:recent-search') || '[]').slice(0, 5); } catch (e) { return []; }
  });
  const deferredPalQ = useDeferredValue(palQ);
  const mainRef = useRef<any>(null);
  const palInputRef = useRef<any>(null);
  const palReturnFocus = useRef<any>(null);
  const palDialogRef = useRef<any>(null);
  useDialogA11y(palDialogRef, closePalette, palOpen);
  useModalScrollLock(palOpen);

  function startSidebarResize(e: any) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    sidebarResizeRef.current = { startX: e.clientX, startW: sidebarWidth };
    const onMove = (ev: any) => {
      if (!sidebarResizeRef.current) return;
      const next = Math.round(L.clamp(sidebarResizeRef.current.startW + (ev.clientX - sidebarResizeRef.current.startX), 190, 420));
      setSidebarWidth(next);
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      document.body.style.cursor = '';
      if (sidebarResizeRef.current) {
        setSidebarWidth((w) => { try { localStorage.setItem('schemarick:sidebar-w', String(w)); } catch (err) { reportCaughtError('App', err); } return w; });
      }
      sidebarResizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  }

  useEffect(() => {
    const root = document.documentElement;
    /* Suppress transition storms during the switch (thousands of tiles repaint at once):
       freeze transitions for two frames, swap the theme vars, then release. */
    root.classList.add('theme-switching');
    root.setAttribute('data-theme', theme);
    try { localStorage.setItem('schemarick:theme', theme); } catch (e) { reportCaughtError('App', e); }
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
  }, [theme]);

  /* Instant 0ms SPA routing: intercept ALL internal <a href> clicks so no link ever triggers a full page reload */
  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    const onDocClick = (e: any) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(href)) return;
      let url;
      try { url = new URL(a.href, location.origin); } catch (err) { return; }
      if (url.origin !== location.origin) return;
      let path = url.pathname + url.search;
      if (BASE_NOSLASH && (path === BASE_NOSLASH || path.startsWith(BASE_NOSLASH + '/'))) path = path.slice(BASE_NOSLASH.length) || '/';
      e.preventDefault();
      go(path);
      if (window.innerWidth <= 760 && document.getElementById('sidebar')?.contains(a)) setSidebarOpen(false);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    document.addEventListener('click', onDocClick);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  /* Idle-preload lazy Studio, Learn & Tools chunks immediately after first paint so opening them is 0ms instant */
  useEffect(() => {
    const prefetch = () => { void loadStudio().catch(() => {}); void loadLearn().catch(() => {}); void loadTools().catch(() => {}); };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(prefetch, { timeout: 6000 });
      return () => cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 2500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const { parts } = route;
    const isStudio = parts[0] === 'studio';
    if (isStudio && !wasStudioRef.current) {
      sidebarBeforeStudioRef.current = sidebarOpen;
      setSidebarOpen(false);
    } else if (!isStudio && wasStudioRef.current) {
      if (window.innerWidth > 760) setSidebarOpen(sidebarBeforeStudioRef.current);
    }
    wasStudioRef.current = isStudio;
    const titles: Record<string, string> = { '': 'Schemarick — Electronics encyclopedia & circuit simulator', explore: `Explore ${CATALOG.length.toLocaleString()} components | Schemarick`, studio: 'Circuit Studio | Schemarick', learn: 'Learn electronics | Schemarick', concepts: 'Concepts | Schemarick', quiz: 'Quiz | Schemarick', tools: 'Calculators | Schemarick', projects: 'Projects | Schemarick' };
    if (parts[0] === 'c') { const slug = parts[1]; const c = slug !== undefined ? bySlug.get(slug) : undefined; document.title = c ? c.name + ' | Schemarick' : (slug && (slug.startsWith('eda-') || slug.startsWith('kicad-')) ? 'EDA Component | Schemarick' : 'Not found | Schemarick'); }
    else document.title = titles[parts[0] || ''] || 'Schemarick';
    if (parts[0] !== 'studio' && mainRef.current) mainRef.current.focus({ preventScroll: true });
    if (mainRef.current) mainRef.current.scrollTop = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);
  const toast = (msg: string, options: Omit<ToastInput, 'message'> = {}) => {
    toastQueue.push({ message: msg, tone: classifyToastTone(msg), ...options }, Date.now());
    setToasts([...toastQueue.items()]);
  };
  const pauseToasts = () => { toastQueue.pause(Date.now()); setToasts([...toastQueue.items()]); };
  const resumeToasts = () => { toastQueue.resume(Date.now()); setToasts([...toastQueue.items()]); };
  const dismissToast = (id: string) => { toastQueue.dismiss(id); setToasts([...toastQueue.items()]); };
  useEffect(() => {
    if (!toasts.some((t) => !t.critical && !t.paused)) return undefined;
    const id = setInterval(() => {
      if (toastQueue.tick(Date.now()).length) setToasts([...toastQueue.items()]);
    }, 250);
    return () => clearInterval(id);
  }, [toasts, toastQueue]);
  useEffect(() => {
    const onKey = (e: any) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (palOpen) closePalette(); else openPalette();
      } else if (e.key === 'Escape' && palOpen) closePalette();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [palOpen]);

  function openPalette() {
    palReturnFocus.current = document.activeElement;
    setPalOpen(true); setPalQ(''); setPalScope('all'); setPalIdx(0);
    setTimeout(() => { if (palInputRef.current) palInputRef.current.focus(); }, 25);
  }
  function closePalette() {
    setPalOpen(false);
    if (palReturnFocus.current && palReturnFocus.current.focus) palReturnFocus.current.focus();
  }
  function saveRecent(term: string) {
    const t = String(term || '').trim();
    if (!t || t.length < 2) return;
    setRecentQ((prev) => {
      const next = [t].concat(prev.filter((x: any) => x.toLowerCase() !== t.toLowerCase())).slice(0, 5);
      try { localStorage.setItem('schemarick:recent-search', JSON.stringify(next)); } catch (e) { reportCaughtError('App', e); }
      return next;
    });
  }

  const QUICK_NAV = useMemo(() => [
    { kind: 'nav', id: 'nav-studio', title: 'Open Circuit Studio', sub: 'Interactive schematic & Arduino simulator', ic: 'studio', col: '#0A84FF', href: '#/studio' },
    { kind: 'nav', id: 'nav-explore', title: 'Explore Component Catalog', sub: `${CATALOG.length.toLocaleString()} parts with pinouts & datasheets`, ic: 'search', col: '#30D158', href: '#/explore' },
    { kind: 'nav', id: 'nav-learn', title: 'Learn Electronics', sub: '12 interactive lessons & quizzes', ic: 'learn', col: '#BF5AF2', href: '#/learn' },
    { kind: 'nav', id: 'nav-projects', title: 'Projects Curriculum', sub: '12 guided circuits mapped into Studio', ic: 'projects', col: '#FF9F0A', href: '#/projects' },
    { kind: 'nav', id: 'nav-tools', title: 'Electronics Calculators', sub: 'Ohm’s law, LED resistor, 555 timer, RC, ADC', ic: 'calc', col: '#64D2FF', href: '#/tools' },
    { kind: 'nav', id: 'nav-profile', title: 'Maker Profile', sub: 'Saved circuits, scope CSV captures, build photos & badges', ic: 'user', col: '#30D158', href: '#/profile' }
  ], []);

  const palItems = useMemo(() => {
    const q = deferredPalQ.trim();
    const nq = norm(q);
    const out: any[] = [];
    if (palScope === 'nav') {
      return QUICK_NAV.filter((x: any) => !nq || norm(x.title + ' ' + x.sub).includes(nq));
    }
    if (palScope === 'circuits') {
      return D.PRESETS
        .filter((p: any) => !nq || norm(p.title + ' ' + p.desc).includes(nq))
        .map((p: any) => ({ kind: 'circuit', id: 'cir-' + p.id, title: (p.title.split('·')[1] || p.title).trim(), sub: (p.title.split('·')[0] || 'Circuit').trim() + ' · ' + p.build.length + ' parts', desc: p.desc, ic: 'play', col: '#0A84FF', href: '#/studio?preset=' + p.id, preset: p }));
    }
    if (!q) {
      ['arduino-uno', 'esp32-devkit', 'bme280', 'oled-ssd1306', 'sg90-servo', 'ne555', 'resistor'].forEach((s) => {
        const c = bySlug.get(s);
        if (c) out.push({ kind: 'comp', id: c.slug, title: c.name, sub: c._sub || c.cat, comp: c });
      });
      if (palScope === 'all') {
        QUICK_NAV.slice(0, 3).forEach((n) => out.push(n));
      }
      return out;
    }
    const matches = searchCatalog(q, palScope === 'core' ? 200 : 32).items;
    const filtered = palScope === 'core' ? matches.filter((c) => c.core) : matches;
    filtered.slice(0, 32).forEach((c) => out.push({ kind: 'comp', id: c.slug, title: c.name, sub: c._sub || c.cat, comp: c }));
    if (palScope === 'all') {
      D.PRESETS.filter((p: any) => norm(p.title + ' ' + p.desc).includes(nq)).slice(0, 4).forEach((p: any) => {
        out.push({ kind: 'circuit', id: 'cir-' + p.id, title: (p.title.split('·')[1] || p.title).trim(), sub: 'Runnable circuit · ' + p.build.length + ' parts', desc: p.desc, ic: 'play', col: '#0A84FF', href: '#/studio?preset=' + p.id, preset: p });
      });
      QUICK_NAV.filter((x: any) => norm(x.title + ' ' + x.sub).includes(nq)).slice(0, 3).forEach((n) => out.push(n));
    }
    return out;
  }, [deferredPalQ, palScope, QUICK_NAV]);

  useEffect(() => {
    if (!palOpen) return;
    const el = document.getElementById('pal-opt-' + palIdx);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }, [palIdx, palOpen]);

  const activePalItem = palItems[Math.min(palIdx, Math.max(0, palItems.length - 1))] || null;
  const activePalSvg = useMemo(
    () => (activePalItem && activePalItem.comp ? svgArt(activePalItem.comp, { width: 250, height: 146, pad: 8 }) : ''),
    [activePalItem]
  );

  const openPalItem = (item: any, toStudio: boolean) => {
    if (!item) return;
    if (palQ.trim()) saveRecent(palQ.trim());
    closePalette();
    if (item.kind === 'comp') {
      go(toStudio ? '#/studio?add=' + item.comp.slug : '#/c/' + item.comp.slug);
    } else if (item.href) {
      go(item.href);
    }
  };

  const routeKey = '/' + route.parts.join('/');
  const totalCatalogCount = CATALOG.length + 25434;
  const navMain: Array<[href: string, icon: string, label: string, count: string]> = [
    ['#/', 'home', 'Home', ''],
    ['#/explore', 'search', 'Explore catalog', totalCatalogCount.toLocaleString()],
    ['#/studio', 'studio', 'Circuit Studio', ''],
    ['#/learn', 'learn', 'Learn', '12'],
    ['#/projects', 'projects', 'Projects', '12'],
    ['#/tools', 'calc', 'Calculators', '8']
  ];
  const featured: any[] = ['arduino-uno', 'esp32-devkit', 'dht22', 'ne555', 'oled-ssd1306', 'sg90-servo', 'nodemcu-esp8266'].map((s: string) => bySlug.get(s)).filter(Boolean);
  const isStudioRoute = route.parts[0] === 'studio';
  const isMac = typeof navigator !== 'undefined' && navigator.platform && navigator.platform.indexOf('Mac') !== -1;
  const appChrome = {
    onGoHome: () => go('#/'),
    sidebarOpen,
    onToggleAppSidebar: () => setSidebarOpen((o) => !o),
    onOpenSearch: openPalette,
    theme,
    onToggleTheme: () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); toast('Appearance: ' + t); },
    onOpenProfile: () => go('#/profile'),
    isMac: Boolean(isMac)
  };
  let view: ReactElement;
  if (route.parts.length === 0) view = <Home onOpenSearch={openPalette} />;
  else if (route.parts[0] === 'explore') view = <Explore key={'exp' + (route.params.cat || '')} initialCat={route.params.cat || ''} />;
  else if (route.parts[0] === 'c' && route.parts[1]) view = <Article key={route.parts[1]} slug={route.parts[1]} onToast={toast} />;
  else if (isStudioRoute) view = <Suspense fallback={<ViewSkeleton />}><Studio key={'studio:' + (route.params.preset || route.params.add || route.params.s || 'def').slice(0, 40) + ':' + (route.params.tutor || '')} presetId={route.params.preset || ''} addSlug={route.params.add || ''} shareState={route.params.s || ''} tutor={route.params.tutor === '1'} concept={route.params.concept || ''} onToast={toast} appChrome={appChrome} /></Suspense>;
  else if (route.parts[0] === 'learn' || route.parts[0] === 'concepts' || route.parts[0] === 'quiz') view = <Suspense fallback={<ViewSkeleton />}><Learn key={routeKey + ':' + (route.params.seed || '') + ':' + (route.params.concept || '')} parts={route.parts} params={route.params} /></Suspense>;
  else if (route.parts[0] === 'tools') view = <Suspense fallback={<ViewSkeleton />}><Tools onToast={toast} /></Suspense>;
  else if (route.parts[0] === 'projects') view = <Projects />;
  else if (route.parts[0] === 'profile') view = <Profile onToast={toast} />;
  else view = <div className="view"><h2>Page not found</h2><p className="muted">“{routeKey}” doesn’t exist in the encyclopedia.</p><a className="btn" href={BASE_NOSLASH + '/explore'}>Browse the catalog</a></div>;

  return (
    <Fragment>
      <a className="skip-link" href="#main" onClick={(e: any) => { e.preventDefault(); if (mainRef.current) mainRef.current.focus(); }}>Skip to content</a>
      <div id="app">
        {!isStudioRoute && (
          <header className="titlebar" role="banner">
            <button type="button" className="brand-home-btn" aria-label="Schemarick home" title="Schemarick — go home" onClick={() => go('#/')}><BrandLogo size={22} /></button>
            <button className="icon-btn" aria-label="Toggle sidebar" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((o) => !o)}><Icon name="sidebar" size={16} /></button>
            <div className="window-title"><b>Schemarick</b></div>
            <button className="tb-search" id="open-palette" aria-haspopup="dialog" aria-label="Spotlight search components" onClick={openPalette}>
              <span className="tb-search-ic" aria-hidden="true"><Icon name="search" size={14} /></span>
              <span className="tb-search-text">Search {totalCatalogCount.toLocaleString()} parts, pins, circuits…</span>
              <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>
            <button className="icon-btn" aria-label="Toggle light or dark appearance" title="Appearance" onClick={appChrome.onToggleTheme}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
            </button>
            <button className={'icon-btn profile-btn' + (route.parts[0] === 'profile' ? ' active' : '')} aria-label="Maker profile" aria-current={route.parts[0] === 'profile' ? 'page' : undefined} title="Maker profile" onClick={() => go('#/profile')}>
              <Icon name="user" size={15} />
            </button>
            <a className="btn btn-primary btn-sm" href={BASE_NOSLASH + '/studio'} onPointerEnter={loadStudio}><Icon name="play" size={11} /> Studio</a>
          </header>
        )}
        <div className="shell">
          <aside className={'sidebar' + (sidebarOpen ? ' open' : ' closed')} id="sidebar" style={sidebarOpen ? { width: sidebarWidth, flexBasis: sidebarWidth } : undefined} aria-label="Primary">
            <div className="sidebar-scroll">
              <button type="button" className="brand" onClick={() => go('#/')} style={{ cursor: 'pointer', background: 'transparent', border: 0, color: 'inherit', textAlign: 'left', width: '100%', font: 'inherit' }}>
                <span className="brand-mark" aria-hidden="true"><BrandLogo size={18} /></span>
                <span><span className="brand-title">Schemarick</span><small>Encyclopedia &amp; Studio</small></span>
              </button>
              <nav aria-label="Main navigation">
                {navMain.map(([href, icName, label, cnt]) => {
                  const active = href.slice(1) === (routeKey || '/');
                  const isCalc = href === '#/tools';
                  return (
                    <button key={href} className={'nav-item' + (isCalc ? ' nav-item-calc' : '') + (active ? ' active' : '')} aria-current={active ? 'page' : undefined}
                      onPointerEnter={() => { if (href === '#/studio') loadStudio(); if (href === '#/learn') loadLearn(); if (href === '#/tools') loadTools(); }}
                      onClick={() => { go(href); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" aria-hidden="true"><Icon name={icName} size={15} /></span>
                      <span className="nav-lbl">{label}</span>
                      {cnt ? <span className="cnt">{cnt}</span> : null}
                    </button>
                  );
                })}
              </nav>
              <div className="nav-sec">Catalog</div>
              <nav aria-label="Component categories">
                {D.CATEGORIES.map((cat: string) => {
                  const cm = catMeta(cat);
                  const activeCat = route.parts[0] === 'explore' && route.params.cat === cat;
                  return (
                    <button key={cat} className={'nav-item' + (activeCat ? ' active' : '')} aria-current={activeCat ? 'true' : undefined} onClick={() => { go('#/explore?cat=' + encodeURIComponent(cat)); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" style={{ color: activeCat ? '#fff' : cm.color }}><Icon name={cm.icon} size={15} /></span>
                      <span className="nav-lbl">{cat}</span>
                      <span className="cnt">{(COUNTS[cat] || 0).toLocaleString()}</span>
                    </button>
                  );
                })}
                {(() => {
                  const cm = catMeta('EDA');
                  const activeEda = route.parts[0] === 'explore' && route.params.cat === 'EDA';
                  return (
                    <button key="EDA" className={'nav-item' + (activeEda ? ' active' : '')} aria-current={activeEda ? 'true' : undefined} onClick={() => { go('#/explore?cat=EDA'); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" style={{ color: activeEda ? '#fff' : cm.color }}><Icon name={cm.icon} size={15} /></span>
                      <span className="nav-lbl">EDA Library</span>
                      <span className="cnt">{(25434).toLocaleString()}</span>
                    </button>
                  );
                })()}
              </nav>
              <div className="nav-sec">Featured articles</div>
              <nav aria-label="Featured components">
                {featured.map((c: any) => {
                  const cm = catMeta(c.cat);
                  const activeArt = route.parts[0] === 'c' && route.parts[1] === c.slug;
                  return (
                    <button key={c.slug} className={'nav-item' + (activeArt ? ' active' : '')} onClick={() => { go('#/c/' + c.slug); if (window.innerWidth <= 760) setSidebarOpen(false); }}>
                      <span className="ic" style={{ color: activeArt ? '#fff' : cm.color }}><Icon name={cm.icon} size={14} /></span>
                      <span className="nav-lbl">{c.name}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="side-foot">{totalCatalogCount.toLocaleString()} parts · {D.CORE.length} deep articles<br />Datasheets link to official PDFs<br /><a href={safeExternalUrl(buildFeatureVoteIssueUrl('bnbcast/Schemarick', 'Feature request', 'Describe the feature you would like to see:\n\n')) ?? '#'} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-bright)' }}>Request a feature ↗</a>{' · '}<a href={safeExternalUrl(buildUsabilityFeedbackUrl('bnbcast/Schemarick', { workflow: 'Studio (name the workflow)', whatHappened: 'Describe what confused you', expected: 'What you expected instead', severity: 'minor', ...(typeof navigator !== 'undefined' ? { browser: navigator.userAgent } : {}) })) ?? '#'} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-bright)' }}>Report a confusing workflow ↗</a></div>
          </aside>
          {sidebarOpen && <div className="sidebar-resizer" role="separator" aria-orientation="vertical" aria-label="Resize navigation sidebar" onPointerDown={startSidebarResize} />}
          <main id="main" tabIndex={-1} ref={mainRef}><div id="view"><ErrorBoundary key={routeKey}>{view}</ErrorBoundary></div></main>
        </div>
      </div>

      {/* macOS Spotlight 2-Pane Search Palette */}
      {palOpen && (
        <div ref={palDialogRef} className="palette-back open" role="dialog" aria-modal="true" aria-label="Spotlight search" onClick={(e: any) => { if (e.target === e.currentTarget) closePalette(); }}>
          <div className="palette spotlight">
            <div className="spot-head">
              <span className="spot-ic" aria-hidden="true"><Icon name="search" size={17} /></span>
              <input ref={palInputRef} type="text" placeholder="Search 13,365 parts, pinouts, circuits, or tools… (e.g. BME280, 4k7, servo)" autoComplete="off" aria-label="Spotlight search"
                role="combobox" aria-expanded="true" aria-controls="pal-list" aria-activedescendant={palItems.length ? 'pal-opt-' + palIdx : undefined}
                value={palQ} onChange={(e: any) => { setPalQ(e.target.value); setPalIdx(0); }}
                onKeyDown={(e: any) => {
                  if (e.key === 'ArrowDown') { setPalIdx((i) => Math.min(Math.max(0, palItems.length - 1), i + 1)); e.preventDefault(); }
                  else if (e.key === 'ArrowUp') { setPalIdx((i) => Math.max(0, i - 1)); e.preventDefault(); }
                  else if (e.key === 'Tab') {
                    e.preventDefault();
                    const scopes = ['all', 'core', 'circuits', 'nav'];
                    setPalScope(scopes[(scopes.indexOf(palScope) + 1) % scopes.length] ?? 'all');
                    setPalIdx(0);
                  }
                  else if (e.key === 'Enter') openPalItem(activePalItem, e.metaKey || e.ctrlKey);
                  else if (e.key === 'Escape') closePalette();
                }} />
              {palQ && <button type="button" className="spot-clear" aria-label="Clear search" onClick={() => { setPalQ(''); setPalIdx(0); if (palInputRef.current) palInputRef.current.focus(); }}>Clear</button>}
              <span className="spot-cnt">{palItems.length}</span>
              <button type="button" className="spot-close" aria-label="Close search" title="Close (Esc)" onClick={closePalette}><Icon name="x" size={14} /></button>
            </div>

            <div className="spot-scopes" role="tablist" aria-label="Search scope">
              {[['all', 'All'], ['core', 'Deep Guides'], ['circuits', 'Circuits'], ['nav', 'Pages & Tools']].map(([k = '', lbl = '']) => (
                <button key={k} type="button" role="tab" aria-selected={palScope === k} className={palScope === k ? 'on' : ''}
                  onClick={() => { setPalScope(k); setPalIdx(0); if (palInputRef.current) palInputRef.current.focus(); }}>
                  {lbl}
                </button>
              ))}
              {!palQ && recentQ.length > 0 && (
                <div className="spot-recents">
                  <span>Recent:</span>
                  {recentQ.map((rq: string) => (
                    <button key={rq} type="button" className="spot-rec-btn" onClick={() => { setPalQ(rq); setPalIdx(0); }}>{rq}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="spot-body">
              <div className="pal-results" id="pal-list" role="listbox" aria-label="Search results">
                {!palQ && palScope === 'all' && <div className="spot-sec-lbl">Popular &amp; Quick Actions</div>}
                {palItems.length ? palItems.map((item: any, i: number) => {
                  const cm = item.comp ? catMeta(item.comp.cat) : { icon: item.ic, color: item.col };
                  const active = i === Math.min(palIdx, palItems.length - 1);
                  return (
                    <button key={item.id} type="button" id={'pal-opt-' + i} className={'pal-row' + (active ? ' active' : '')} role="option" aria-selected={active}
                      onMouseEnter={() => setPalIdx(i)} onClick={() => openPalItem(item, false)}>
                      <span className="spot-row-ic" style={{ color: active ? '#fff' : cm.color }}><Icon name={cm.icon} size={15} /></span>
                      <span className="spot-row-txt">
                        <span className="spot-row-title">{hlNodes(item.title, palQ)}</span>
                        <span className="spot-row-sub">{item.sub}{item.comp && item.comp.core ? ' · Deep Guide' : ''}</span>
                      </span>
                    </button>
                  );
                }) : (
                  <div className="spot-empty">
                    <div>No matches for “{palQ}”.</div>
                    <div className="spot-empty-sugs">
                      {['Arduino Uno', 'BME280', '220 ohm', 'SG90'].map((s: string) => (
                        <button key={s} type="button" className="spot-rec-btn" onClick={() => { setPalQ(s); setPalIdx(0); }}>{s}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="spot-preview" aria-label="Quick Look preview">
                {activePalItem && activePalItem.comp ? (
                  <>
                    <SvgMarkup className="spot-prev-stage" markup={activePalSvg} />
                    <div className="spot-prev-meta">{activePalItem.comp.cat} · {(activePalItem.comp.pins || []).length} pins</div>
                    <h4>{activePalItem.comp.name}</h4>
                    <p>{activePalItem.comp.summary}</p>
                    <div className="spot-prev-specs">
                      {fullSpecs(activePalItem.comp).slice(0, 3).map(([k, v]: any, idx: number) => (
                        <div key={idx}><span>{k}</span><b>{v}</b></div>
                      ))}
                    </div>
                    <div className="spot-prev-actions">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openPalItem(activePalItem, false)}>Open Article <Icon name="arrowRight" size={12} /></button>
                      <button type="button" className="btn btn-sm" onClick={() => openPalItem(activePalItem, true)}><Icon name="play" size={11} /> In Studio</button>
                    </div>
                  </>
                ) : activePalItem ? (
                  <div className="spot-prev-generic">
                    <div className="spot-prev-big-ic" style={{ color: activePalItem.col }}><Icon name={activePalItem.ic} size={34} /></div>
                    <h4>{activePalItem.title}</h4>
                    <p>{activePalItem.desc || activePalItem.sub}</p>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openPalItem(activePalItem, false)}>Open <Icon name="arrowRight" size={12} /></button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="pal-foot">
              <span><kbd>↑↓</kbd> navigate</span>
              <span><kbd>Tab</kbd> scope</span>
              <span><kbd>↵</kbd> open</span>
              <span><kbd>{isMac ? '⌘↵' : 'Ctrl↵'}</kbd> open in Studio</span>
              <span><kbd>esc</kbd> close</span>
            </div>
          </div>
        </div>
      )}
      <ToastStack items={toasts} onDismiss={dismissToast} onPause={pauseToasts} onResume={resumeToasts} />
    </Fragment>
  );
}


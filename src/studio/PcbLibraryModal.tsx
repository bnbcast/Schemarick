/* macOS-native Component Library Modal synchronized with Schemarick Catalog & SMT/LCSC Library.
 * Supports both MIN (floating inspector) and MAX (full 3-pane browser) modes, live Catalog category
 * synchronization, debounced NormalizedSearchIndex search, virtualized rows, and Dark/Light themes.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentDef } from '../types/schemarick.d.ts';
import { NormalizedSearchIndex } from './perf-utils.ts';
import { computeVirtualWindow, trailingSpacerHeight } from './perf-list.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { useDialogDraft } from './use-dialog-draft.ts';
import { fetchShardIndex, loadSchbShard } from './library-shard-loader.ts';

const LIB_ROW_HEIGHT = 28;
const MAX_RENDERED_PARTS = 600;

interface LibraryRow {
  key: string;
  part: EasyEdaLibraryPart;
  sub?: string;
}

function flattenPartRows(parts: readonly EasyEdaLibraryPart[]): LibraryRow[] {
  const rows: LibraryRow[] = [];
  for (const p of parts) {
    rows.push({ key: p.id, part: p });
    for (const sub of p.subUnits ?? []) rows.push({ key: `${p.id}:${sub}`, part: p, sub });
  }
  return rows;
}

function useDebouncedValue<T>(value: T, delayMs = 150): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export interface EasyEdaLibraryPart {
  id: string;
  partNo: string;
  footprint: string;
  value: string;
  jlcClass: 'Basic Part' | 'Extended Part';
  manufacturer: string;
  smt: boolean;
  verified: boolean;
  category: string;
  subCategory?: string;
  subUnits?: string[];
  /** Present when synchronized from the live Schemarick Component Catalog. */
  catalogSlug?: string;
}

export interface PcbLibraryModalProps {
  open: boolean;
  initialEngine?: 'EasyEDA' | 'LCSC';
  catalog?: ReadonlyArray<ComponentDef>;
  onClose: () => void;
  onPlacePart: (part: EasyEdaLibraryPart) => void;
  onToast?: (msg: string) => void;
}

const SMT_LIBRARY_PARTS: ReadonlyArray<EasyEdaLibraryPart> = [
  { id: 'p1', partNo: 'GCM21BR71A106ME22L', footprint: 'C0805', value: '10uF', jlcClass: 'Extended Part', manufacturer: 'muRata', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p2', partNo: 'SMF43A_C2990453', footprint: 'SMF_L2.8-W1.8', value: '43V TVS', jlcClass: 'Extended Part', manufacturer: 'Brightking', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p3', partNo: 'ZX-PZ1.0-2-13PWZ', footprint: 'HDR-SMD_13P-1.0mm', value: '13P 1.0mm', jlcClass: 'Extended Part', manufacturer: 'ZX', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p4', partNo: 'CKNR4030Z-150MC', footprint: 'IND-SMD_L4.0-W4.0', value: '15uH', jlcClass: 'Extended Part', manufacturer: 'Cyntec', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p5', partNo: 'RS102M6R3E100R1Z00ZZ', footprint: 'CAP-TH_BD6.3-P2.50', value: '1000uF 6.3V', jlcClass: 'Extended Part', manufacturer: 'Lelon', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p6', partNo: 'BSS123LT1G_C41365202', footprint: 'SOT-23-3', value: '100V 170mA NMOS', jlcClass: 'Basic Part', manufacturer: 'onsemi', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p7', partNo: 'RS2252XSS16', footprint: 'SSOP-16', value: 'Dual 4:1 MUX', jlcClass: 'Extended Part', manufacturer: 'RUNIC', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p8', partNo: 'MCP6542T-I/MS', footprint: 'MSOP-8', value: 'Dual Comparator', jlcClass: 'Extended Part', manufacturer: 'Microchip', smt: true, verified: true, category: 'SMT / LCSC', subUnits: ['MCP6542T-I/MS.1', 'MCP6542T-I/MS.2'] },
  { id: 'p9', partNo: 'STM32H533ZET6', footprint: 'LQFP-144', value: 'ARM Cortex-M33', jlcClass: 'Extended Part', manufacturer: 'STMicroelectronics', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p10', partNo: 'HT3110DRETZ', footprint: 'HTSSOP-28', value: 'Audio Amp', jlcClass: 'Extended Part', manufacturer: 'HEROIC', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p11', partNo: 'BZX384-B68,115', footprint: 'SOD-323', value: '68V Zener', jlcClass: 'Extended Part', manufacturer: 'Nexperia', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p12', partNo: 'RC-01W7321FT', footprint: 'R0201', value: '7.32kΩ 1%', jlcClass: 'Basic Part', manufacturer: 'FH', smt: false, verified: true, category: 'SMT / LCSC' },
  { id: 'p13', partNo: 'TPA6135A2RTET', footprint: 'WQFN-16', value: 'Headphone Amp', jlcClass: 'Extended Part', manufacturer: 'Texas Instruments', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p14', partNo: 'TS-1185EC-B-D-B', footprint: 'SW-SMD_4P-3.6x3.0', value: 'Micro Tact SW', jlcClass: 'Basic Part', manufacturer: 'XKB', smt: true, verified: true, category: 'SMT / LCSC' },
  { id: 'p15', partNo: 'CY8C4026LQI-T412', footprint: 'WQFN-24', value: 'PSoC 4 MCU', jlcClass: 'Extended Part', manufacturer: 'Infineon', smt: true, verified: true, category: 'SMT / LCSC' }
];

const CATALOG_CAT_ORDER = [
  'Microcontrollers',
  'Sensors',
  'Actuators & Displays',
  'Passive Components',
  'Power & Modules',
  'Phones & Computers'
] as const;

const TYPES = ['All', 'Catalog Sync', 'Symbol', 'Footprint', 'SMT / LCSC', 'KiCad (22.9k)', '3D Model'] as const;

function ChipIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="var(--accent-bright)" strokeWidth="1.35" style={{ flexShrink: 0 }} aria-hidden="true">
      <rect x="4.5" y="4.5" width="9" height="9" rx="1.5" />
      <path d="M7 2v2.5M11 2v2.5M7 13.5V16M11 13.5V16M2 7h2.5M2 11h2.5M13.5 7H16M13.5 11H16" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 18 18" fill="var(--accent)" style={{ flexShrink: 0 }} aria-hidden="true">
      <path d="M9 1.5L3 4v4.6c0 3.7 2.55 7.1 6 7.9 3.45-.8 6-4.2 6-7.9V4L9 1.5z" />
      <path d="M6.3 9.1l1.8 1.8 3.6-3.7" stroke="#ffffff" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function PcbLibraryModal({
  open,
  initialEngine = 'EasyEDA',
  catalog = [],
  onClose,
  onPlacePart,
  onToast
}: PcbLibraryModalProps) {
  const [mode, setMode] = useState<'min' | 'max'>('max');
  const [minTab, setMinTab] = useState<'catalog' | 'smt'>('catalog');
  const [minShaded, setMinShaded] = useState(false);
  const [floatPos, setFloatPos] = useState<{ x: number; y: number }>({ x: 84, y: 112 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [activeType, setActiveType] = useState<string>('All');
  const [keywords, setKeywords] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [activeCat, setActiveCat] = useState<string>('All');
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [minScroll, setMinScroll] = useState({ top: 0, height: 320 });
  const [maxScroll, setMaxScroll] = useState({ top: 0, height: 420 });
  const selectionDraft = useDialogDraft<string | null>(open, null);
  const selectedId = selectionDraft.value;
  const setSelectedId = (id: string | null) => { selectionDraft.update(id); };
  const cancel = () => { selectionDraft.discard(); onClose(); };
  const [kicadParts, setKicadParts] = useState<EasyEdaLibraryPart[] | null>(null);
  const [kicadLoading, setKicadLoading] = useState(false);
  const kicadFetchStarted = useRef(false);

  useEffect(() => {
    const wantsKicad = activeType === 'KiCad (22.9k)' || activeCat === 'KiCad Official';
    if (!open || !wantsKicad || kicadFetchStarted.current) return;
    kicadFetchStarted.current = true;
    setKicadLoading(true);
    const base = `${import.meta.env.BASE_URL ?? '/'}kicad-pack`;
    void (async () => {
      try {
        const idx = await fetchShardIndex(base);
        const entry = idx.schb[0];
        if (!entry) {
          setKicadParts([]);
          return;
        }
        const binParts = await loadSchbShard(base, entry);
        setKicadParts(
          binParts.map((bp) => ({
            id: `kicad:${bp.slug}`,
            catalogSlug: bp.slug,
            partNo: bp.name,
            footprint: `${bp.pinCount}-Pin Official KiCad`,
            value: `${bp.pinCount} pins`,
            jlcClass: 'Extended Part' as const,
            manufacturer: 'KiCad Official (CC-BY-SA 4.0)',
            smt: false,
            verified: true,
            category: 'KiCad Official'
          }))
        );
      } catch (err) {
        console.warn('KiCad official shard pack unavailable:', err);
        kicadFetchStarted.current = false;
        setKicadParts([]);
      } finally {
        setKicadLoading(false);
      }
    })();
  }, [open, activeType, activeCat]);

  useEffect(() => {
    if (!open) return;
    if (initialEngine === 'LCSC') { setMinTab('smt'); setActiveType('SMT / LCSC'); setActiveCat('SMT / LCSC'); }
    else { setMinTab('catalog'); setActiveType('All'); setActiveCat('All'); }
  }, [open, initialEngine]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 300, dragRef.current.ox + (e.clientX - dragRef.current.sx)));
      const ny = Math.max(48, Math.min(window.innerHeight - 60, dragRef.current.oy + (e.clientY - dragRef.current.sy)));
      setFloatPos({ x: nx, y: ny });
    };
    const endDrag = () => { dragRef.current = null; };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', endDrag);
    window.addEventListener('pagehide', endDrag);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
      window.removeEventListener('blur', endDrag);
      window.removeEventListener('pagehide', endDrag);
    };
  }, []);

  // Synchronize live Catalog components into unified Library records
  const allParts = useMemo<EasyEdaLibraryPart[]>(() => {
    const synced: EasyEdaLibraryPart[] = catalog.map((c) => {
      const cat = c.cat || 'Other';
      const pinsCount = Array.isArray(c.pins) ? c.pins.length : 0;
      const pkgSpec = c.specs?.find(([k]) => /package|footprint/i.test(k))?.[1];
      const fp = pkgSpec || (pinsCount > 0 ? `${pinsCount}-Pin ${cat.split(' ')[0]}` : cat);
      return {
        id: `cat:${c.slug}`,
        catalogSlug: c.slug,
        partNo: c.name,
        footprint: fp,
        value: c.sim?.behavior ? `${c.sim.behavior}` : cat,
        jlcClass: 'Basic Part',
        manufacturer: 'Schemarick Catalog',
        smt: true,
        verified: true,
        category: cat
      };
    });
    return [...synced, ...SMT_LIBRARY_PARTS, ...(kicadParts ?? [])];
  }, [catalog, kicadParts]);

  // Build synchronized Category Source List with live counts
  const categoryList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allParts) {
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    }
    const ordered: Array<{ id: string; label: string; count: number; isCatalog: boolean }> = [
      { id: 'All', label: 'All Components', count: allParts.length, isCatalog: true }
    ];
    for (const c of CATALOG_CAT_ORDER) {
      const n = counts.get(c) ?? 0;
      if (n > 0) ordered.push({ id: c, label: c, count: n, isCatalog: true });
    }
    for (const [k, n] of counts.entries()) {
      if (k !== 'SMT / LCSC' && k !== 'KiCad Official' && !CATALOG_CAT_ORDER.includes(k as typeof CATALOG_CAT_ORDER[number])) {
        ordered.push({ id: k, label: k, count: n, isCatalog: true });
      }
    }
    ordered.push({ id: 'SMT / LCSC', label: 'SMT / LCSC Parts', count: SMT_LIBRARY_PARTS.length, isCatalog: false });
    ordered.push({
      id: 'KiCad Official',
      label: kicadLoading ? 'KiCad Official…' : 'KiCad Official',
      count: kicadParts ? kicadParts.length : 22910,
      isCatalog: false
    });
    const q = catFilter.trim().toLowerCase();
    return q ? ordered.filter((c) => c.label.toLowerCase().includes(q)) : ordered;
  }, [allParts, catFilter, kicadLoading, kicadParts]);

  const searchIndex = useMemo(
    () =>
      new NormalizedSearchIndex(
        allParts,
        (p) => `${p.partNo} ${p.catalogSlug ?? ''} ${p.footprint} ${p.value} ${p.manufacturer} ${p.category}`
      ),
    [allParts]
  );

  const debouncedKeywords = useDebouncedValue(keywords, 150);

  const filteredParts = useMemo(() => {
    const base = debouncedKeywords.trim()
      ? searchIndex.search(debouncedKeywords, MAX_RENDERED_PARTS)
      : allParts;
    const out: EasyEdaLibraryPart[] = [];
    for (const p of base) {
      if (mode === 'min') {
        if (minTab === 'catalog' && !p.catalogSlug) continue;
        if (minTab === 'smt' && p.catalogSlug) continue;
      } else {
        if (activeCat === 'SMT / LCSC') { if (p.catalogSlug) continue; }
        else if (activeCat === 'KiCad Official') { if (p.category !== 'KiCad Official') continue; }
        else if (activeCat !== 'All' && p.category !== activeCat) continue;
        if (activeType === 'Catalog Sync' && (!p.catalogSlug || p.category === 'KiCad Official')) continue;
        if (activeType === 'SMT / LCSC' && p.catalogSlug) continue;
        if (activeType === 'KiCad (22.9k)' && p.category !== 'KiCad Official') continue;
      }
      out.push(p);
      if (out.length >= MAX_RENDERED_PARTS) break;
    }
    return out;
  }, [allParts, searchIndex, debouncedKeywords, mode, minTab, activeCat, activeType]);

  const partRows = useMemo(() => flattenPartRows(filteredParts), [filteredParts]);

  const minWindow = computeVirtualWindow({
    itemCount: partRows.length,
    rowHeight: LIB_ROW_HEIGHT,
    viewportHeight: minScroll.height,
    scrollTop: minScroll.top,
    overscan: 8
  });
  const maxWindow = computeVirtualWindow({
    itemCount: partRows.length,
    rowHeight: LIB_ROW_HEIGHT,
    viewportHeight: maxScroll.height,
    scrollTop: maxScroll.top,
    overscan: 8
  });

  const selectedPart = useMemo(
    () => allParts.find((p) => p.id === selectedId) ?? filteredParts[0] ?? null,
    [allParts, filteredParts, selectedId]
  );

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open && mode === 'max');
  useModalScrollLock(open && mode === 'max');

  if (!open) return null;

  const toast = (m: string) => onToast && onToast(m);

  // ---------------- MIN MODE (Draggable Floating macOS Library Utility Panel) ----------------
  if (mode === 'min') {
    const startFloatDrag = (e: { target: unknown; clientX: number; clientY: number }) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      dragRef.current = { sx: e.clientX, sy: e.clientY, ox: floatPos.x, oy: floatPos.y };
    };
    return (
      <div
        ref={cardRef}
        role="region"
        aria-label="Floating Component Library"
        data-testid="pcb-library-floating"
        className="mac-float-panel"
        style={{
          position: 'fixed',
          top: floatPos.y,
          left: floatPos.x,
          width: minShaded ? 248 : 352,
          height: minShaded ? 'auto' : 520,
          maxHeight: 'calc(100vh - 96px)',
          zIndex: 1240,
          display: 'flex',
          flexDirection: 'column',
          fontSize: 12
        }}
      >
        <div
          className={`mac-float-head${minShaded ? ' collapsed' : ''}`}
          onPointerDown={startFloatDrag}
        >
          <span className="mac-float-title-group">
            <span className="mac-float-grip" aria-hidden="true" />
            <span>Library</span>
            <span className="mac-float-badge" aria-hidden="true">·</span>
            <span className="mac-float-badge">{allParts.length.toLocaleString()}</span>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <button
              type="button"
              className="mac-float-icon-btn"
              aria-label={minShaded ? 'Expand floating library' : 'Collapse floating library'}
              title={minShaded ? 'Expand' : 'Shade'}
              onClick={() => setMinShaded((v) => !v)}
            >
              {minShaded ? '□' : '−'}
            </button>
            <button
              type="button"
              className="mac-float-icon-btn"
              aria-label="Open full library window"
              title="Expand to full Library"
              onClick={() => { setMinShaded(false); setMode('max'); }}
            >
              ⤢
            </button>
            <button type="button" className="mac-float-icon-btn" aria-label="Close Library" title="Close" onClick={cancel}>✕</button>
          </div>
        </div>

        {!minShaded && (
        <>
        <div style={{ padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 7, borderBottom: '1px solid var(--mac-hairline)' }}>
          <div className="sw-mode-switcher" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <button type="button" className={`sw-mode-tab${minTab === 'catalog' ? ' active' : ''}`} onClick={() => setMinTab('catalog')}>
              Catalog ({catalog.length.toLocaleString()})
            </button>
            <button type="button" className={`sw-mode-tab${minTab === 'smt' ? ' active' : ''}`} onClick={() => setMinTab('smt')}>
              SMT / LCSC ({SMT_LIBRARY_PARTS.length})
            </button>
          </div>
          <input
            type="search"
            aria-label="Library search keywords"
            placeholder="Search parts, footprints, values…"
            value={keywords}
            onChange={(e: { target: { value: string } }) => setKeywords(e.target.value)}
            style={{
              height: 30,
              padding: '0 10px',
              borderRadius: 7,
              border: '1px solid var(--mac-hairline-strong)',
              background: 'var(--mac-field-bg)',
              color: 'var(--text-1)',
              fontSize: 12.5
            }}
          />
        </div>

        <div
          style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}
          onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
            const el = e.currentTarget;
            setMinScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: 12 }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--mac-bar-bg)', zIndex: 2 }}>
              <tr>
                <th style={{ width: '56%', padding: '6px 10px', textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--text-2)', borderBottom: '1px solid var(--mac-hairline)' }}>
                  Component
                </th>
                <th style={{ width: '44%', padding: '6px 8px', textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--text-2)', borderBottom: '1px solid var(--mac-hairline)' }}>
                  Package / Category
                </th>
              </tr>
            </thead>
            <tbody>
              {minWindow.offsetTop > 0 && (
                <tr aria-hidden="true" style={{ height: minWindow.offsetTop }}>
                  <td colSpan={2} style={{ padding: 0, border: 0 }} />
                </tr>
              )}
              {partRows.slice(minWindow.startIndex, minWindow.endIndex).map((row) => {
                const p = row.part;
                const isSel = selectedPart?.id === p.id;
                return (
                  <tr
                    key={row.key}
                    onClick={() => setSelectedId(p.id)}
                    onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                    style={{
                      cursor: 'pointer',
                      height: LIB_ROW_HEIGHT,
                      background: isSel ? 'var(--mac-sel-bg)' : 'transparent',
                      borderBottom: '1px solid var(--mac-hairline)'
                    }}
                  >
                    <td style={{ padding: '4px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-1)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
                        <ChipIcon />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.sub ?? p.partNo}</span>
                      </span>
                    </td>
                    <td style={{ padding: '4px 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-2)', fontFamily: 'var(--mono)', fontSize: 11 }}>
                      {row.sub ? '' : p.footprint}
                    </td>
                  </tr>
                );
              })}
              {trailingSpacerHeight(minWindow, LIB_ROW_HEIGHT) > 0 && (
                <tr aria-hidden="true" style={{ height: trailingSpacerHeight(minWindow, LIB_ROW_HEIGHT) }}>
                  <td colSpan={2} style={{ padding: 0, border: 0 }} />
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{
          padding: '10px 12px', background: 'var(--mac-bar-bg)', borderTop: '1px solid var(--mac-hairline)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexShrink: 0
        }}>
          {selectedPart ? (
            <>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 12, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedPart.partNo}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-3)', fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedPart.footprint}
                </div>
              </div>
              <button
                type="button"
                className="sw-btn primary"
                onClick={() => { selectionDraft.commit(); onPlacePart(selectedPart); toast(`Placed ${selectedPart.partNo}`); }}
              >
                Place
              </button>
            </>
          ) : (
            <span style={{ fontSize: 11.5, color: 'var(--text-3)' }}>Drag titlebar to move · Double-click to place</span>
          )}
        </div>
        </>
        )}
      </div>
    );
  }

  // ---------------- MAX MODE (Full macOS 3-Pane Synchronized Catalog & SMT Library Sheet) ----------------
  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Library"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1250,
        background: 'rgba(0,0,0,0.48)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div
        style={{
          width: 'min(1160px, 96vw)',
          height: 'min(680px, 90vh)',
          background: 'var(--mac-sheet-bg)',
          color: 'var(--text-1)',
          backdropFilter: 'saturate(185%) blur(28px)',
          WebkitBackdropFilter: 'saturate(185%) blur(28px)',
          border: '1px solid var(--mac-hairline-strong)',
          borderRadius: 12,
          boxShadow: 'var(--shadow-pop)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontSize: 12.5
        }}
      >
        {/* Top macOS Sheet Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          padding: '10px 16px', background: 'var(--mac-bar-bg)', borderBottom: '1px solid var(--mac-hairline)', flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 600, fontSize: 14, fontFamily: 'var(--font-display)', color: 'var(--text-1)' }}>
              Component Library
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
              Synced with Catalog ({catalog.length.toLocaleString()} parts) + SMT Library
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="sw-btn subtle" title="Minimize to draggable floating palette" onClick={() => { setMinShaded(false); setMode('min'); }}>
              Float
            </button>
            <button type="button" className="mac-float-icon-btn" aria-label="Close Library" onClick={cancel}>✕</button>
          </div>
        </div>

        {/* Spotlight Search + Segmented Filter Header */}
        <div style={{
          padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, flexWrap: 'wrap', borderBottom: '1px solid var(--mac-hairline)', flexShrink: 0
        }}>
          <div style={{ flex: '1 1 320px', maxWidth: 480, position: 'relative', display: 'flex', alignItems: 'center' }}>
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="var(--text-3)" strokeWidth="1.7" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }} aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.2 13.2l3.8 3.8" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              aria-label="Library search keywords"
              placeholder="Search Catalog & SMT parts (e.g. Arduino, ESP32, LED, 0805)…"
              value={keywords}
              onChange={(e: { target: { value: string } }) => setKeywords(e.target.value)}
              style={{
                width: '100%', height: 32, padding: '0 10px 0 32px', borderRadius: 8,
                border: '1px solid var(--mac-hairline-strong)', background: 'var(--mac-field-bg)',
                color: 'var(--text-1)', fontSize: 12.5
              }}
            />
          </div>

          <div className="sw-mode-switcher" role="group" aria-label="Library part type">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={`sw-mode-tab${activeType === t ? ' active' : ''}`}
                onClick={() => {
                  setActiveType(t);
                  if (t === 'SMT / LCSC') setActiveCat('SMT / LCSC');
                  else if (t === 'Catalog Sync' && activeCat === 'SMT / LCSC') setActiveCat('All');
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Main 3-Pane Split Body: macOS Source List | Parts Table | Inspector Preview */}
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '228px minmax(0, 1fr) 224px', overflow: 'hidden' }}>
          {/* Left Source List */}
          <div style={{
            borderRight: '1px solid var(--mac-hairline)', background: 'var(--mac-sidebar-bg)',
            display: 'flex', flexDirection: 'column', minHeight: 0
          }}>
            <div style={{ padding: 8, borderBottom: '1px solid var(--mac-hairline)' }}>
              <input
                type="search"
                aria-label="Filter library categories"
                placeholder="Filter categories…"
                value={catFilter}
                onChange={(e: { target: { value: string } }) => setCatFilter(e.target.value)}
                style={{
                  width: '100%', height: 28, padding: '0 8px', borderRadius: 6,
                  border: '1px solid var(--mac-hairline-strong)', background: 'var(--mac-field-bg)',
                  color: 'var(--text-1)', fontSize: 12
                }}
              />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '6px 8px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-3)', padding: '4px 8px 3px' }}>
                Catalog Categories
              </div>
              {categoryList.map((cat) => {
                const active = activeCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCat(cat.id);
                      if (cat.id === 'SMT / LCSC') setActiveType('SMT / LCSC');
                      else if (activeType === 'SMT / LCSC') setActiveType('All');
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '6px 9px',
                      borderRadius: 7,
                      border: 'none',
                      background: active ? 'var(--mac-sel-bg)' : 'transparent',
                      color: active ? 'var(--accent-bright)' : 'var(--text-1)',
                      fontWeight: active ? 600 : 400,
                      fontSize: 12,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.label}</span>
                    <span style={{ fontSize: 11, color: active ? 'var(--accent-bright)' : 'var(--text-3)', fontFamily: 'var(--mono)', fontVariantNumeric: 'tabular-nums' }}>
                      {cat.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Virtualized Part Table */}
          <div
            style={{ overflowY: 'auto', minHeight: 0, borderRight: '1px solid var(--mac-hairline)', position: 'relative' }}
            onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
              const el = e.currentTarget;
              setMaxScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--mac-bar-bg)', zIndex: 2 }}>
                <tr>
                  <th style={{ width: '50%', padding: '7px 12px', textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--text-2)', borderBottom: '1px solid var(--mac-hairline)' }}>
                    Component / Part No.
                  </th>
                  <th style={{ width: '32%', padding: '7px 10px', textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--text-2)', borderBottom: '1px solid var(--mac-hairline)' }}>
                    Footprint / Category
                  </th>
                  <th style={{ width: '18%', padding: '7px 10px', textAlign: 'right', fontWeight: 600, fontSize: 11, color: 'var(--text-2)', borderBottom: '1px solid var(--mac-hairline)' }}>
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {maxWindow.offsetTop > 0 && (
                  <tr aria-hidden="true" style={{ height: maxWindow.offsetTop }}>
                    <td colSpan={3} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
                {partRows.slice(maxWindow.startIndex, maxWindow.endIndex).map((row) => {
                  const p = row.part;
                  const isSel = selectedPart?.id === p.id;
                  const isFav = Boolean(favorites[p.id]);
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setSelectedId(p.id)}
                      onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                      style={{
                        cursor: 'pointer',
                        height: LIB_ROW_HEIGHT,
                        background: isSel ? 'var(--mac-sel-bg)' : 'transparent',
                        borderBottom: '1px solid var(--mac-hairline)'
                      }}
                    >
                      <td style={{ padding: '4px 12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <ChipIcon />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: isSel ? 600 : 400, color: 'var(--text-1)' }}>
                            {row.sub ?? p.partNo}
                          </span>
                          {p.verified && <ShieldIcon />}
                        </div>
                      </td>
                      <td style={{ padding: '4px 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-2)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>
                        {row.sub ? '' : p.footprint}
                      </td>
                      <td style={{ padding: '4px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span style={{
                          fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 5,
                          background: p.catalogSlug ? 'var(--mac-sel-bg)' : 'var(--mac-hover)',
                          color: p.catalogSlug ? 'var(--accent-bright)' : 'var(--text-2)'
                        }}>
                          {p.catalogSlug ? 'Catalog' : 'SMT'}
                        </span>
                        <button
                          type="button"
                          aria-label={`Favorite ${p.partNo}`}
                          onClick={(e: { stopPropagation: () => void }) => {
                            e.stopPropagation();
                            setFavorites((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                          }}
                          style={{
                            marginLeft: 6, border: 'none', background: 'transparent', cursor: 'pointer',
                            color: isFav ? 'var(--red)' : 'var(--text-3)', fontSize: 13, padding: 0
                          }}
                        >
                          {isFav ? '♥' : '♡'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {trailingSpacerHeight(maxWindow, LIB_ROW_HEIGHT) > 0 && (
                  <tr aria-hidden="true" style={{ height: trailingSpacerHeight(maxWindow, LIB_ROW_HEIGHT) }}>
                    <td colSpan={3} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
                {partRows.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ padding: 28, textAlign: 'center', color: 'var(--text-3)' }}>
                      No matching components found in {activeCat}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Right Preview Inspector */}
          <div style={{ background: 'var(--mac-sidebar-bg)', padding: 12, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
            {selectedPart ? (
              <>
                <div style={{
                  height: 96, border: '1px solid var(--mac-hairline)', borderRadius: 8, background: 'var(--surface-1)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <svg width="86" height="64" viewBox="0 0 86 68" aria-hidden="true">
                    <rect x="20" y="14" width="46" height="40" rx="3" fill="var(--mac-sel-bg)" stroke="var(--accent-bright)" strokeWidth="1.5" />
                    <line x1="6" y1="24" x2="20" y2="24" stroke="var(--accent-bright)" strokeWidth="1.5" />
                    <line x1="6" y1="44" x2="20" y2="44" stroke="var(--accent-bright)" strokeWidth="1.5" />
                    <line x1="66" y1="24" x2="80" y2="24" stroke="var(--accent-bright)" strokeWidth="1.5" />
                    <line x1="66" y1="44" x2="80" y2="44" stroke="var(--accent-bright)" strokeWidth="1.5" />
                    <text x="43" y="37" textAnchor="middle" fontSize="9" fill="var(--text-1)" fontFamily="monospace">{selectedPart.value.slice(0, 8)}</text>
                  </svg>
                </div>
                <div style={{
                  height: 96, border: '1px solid var(--mac-hairline)', borderRadius: 8, background: '#0b0e14',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <svg width="86" height="64" viewBox="0 0 86 68" aria-hidden="true">
                    <rect x="18" y="16" width="50" height="36" fill="none" stroke="#eab308" strokeWidth="1.2" />
                    <rect x="10" y="21" width="12" height="8" rx="1" fill="#ef4444" />
                    <rect x="10" y="39" width="12" height="8" rx="1" fill="#ef4444" />
                    <rect x="64" y="21" width="12" height="8" rx="1" fill="#ef4444" />
                    <rect x="64" y="39" width="12" height="8" rx="1" fill="#ef4444" />
                  </svg>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-2)', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-1)', wordBreak: 'break-word', fontSize: 12.5 }}>{selectedPart.partNo}</div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--accent-bright)' }}>{selectedPart.footprint}</div>
                  <div>{selectedPart.category}</div>
                  <div style={{ color: 'var(--text-3)' }}>{selectedPart.manufacturer}</div>
                  {selectedPart.catalogSlug && (
                    <div style={{ fontSize: 10.5, color: 'var(--green)', marginTop: 2 }}>
                      ✓ Live-synced across Board, Schematic &amp; PCB
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div style={{ color: 'var(--text-3)', fontSize: 12 }}>Select a component to preview its symbol and footprint.</div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          padding: '10px 16px', background: 'var(--mac-bar-bg)', borderTop: '1px solid var(--mac-hairline)', flexShrink: 0
        }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }}>
            Library › <strong style={{ color: 'var(--text-1)' }}>{activeCat}</strong> ({filteredParts.length.toLocaleString()} shown)
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="sw-btn subtle" onClick={() => toast('Submitted custom part request.')}>
              Request Part
            </button>
            <button type="button" className="sw-btn subtle" onClick={cancel}>
              Cancel
            </button>
            <button
              type="button"
              className="sw-btn primary"
              disabled={!selectedPart}
              onClick={() => {
                if (!selectedPart) return;
                selectionDraft.commit();
                onPlacePart(selectedPart);
                onClose();
              }}
            >
              Place Component
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

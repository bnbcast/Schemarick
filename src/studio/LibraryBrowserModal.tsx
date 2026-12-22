/* macOS-native Component Library Browser Modal synchronized with Schemarick Catalog.
 * Includes live Catalog category source list, debounced NormalizedSearchIndex search,
 * virtualized rows, deprecated lifecycle warnings, and full Dark/Light macOS vibrancy.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentDef } from '../types/schemarick.d.ts';
import { NormalizedSearchIndex } from './perf-utils.ts';
import { computeVirtualWindow, trailingSpacerHeight } from './perf-list.ts';
import { useDialogDraft } from './use-dialog-draft.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { placementWarning } from './library-search.ts';
import { isDeprecatedLifecycle, lifecycleBadge, type PartLifecycleStatus } from './part-library-tools.ts';
import { fetchShardIndex, loadSchbShard } from './library-shard-loader.ts';

const LIFECYCLE_STATES: readonly PartLifecycleStatus[] = ['Active', 'NRND', 'EOL', 'Obsolete', 'Custom'];

function lifecycleOf(part: ComponentDef): PartLifecycleStatus | undefined {
  const raw = (part as ComponentDef & { lifecycle?: unknown }).lifecycle;
  return LIFECYCLE_STATES.find((state) => state === raw);
}

function placementWarningFor(part: ComponentDef): string | null {
  const lifecycle = lifecycleOf(part);
  return placementWarning({ slug: part.slug, ...(lifecycle ? { lifecycle } : {}) });
}

const PART_ROW_HEIGHT = 30;
const MAX_SEARCH_RESULTS = 500;

function useDebouncedValue<T>(value: T, delayMs = 150): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export interface LibraryBrowserModalProps {
  open: boolean;
  onClose: () => void;
  catalog: ReadonlyArray<ComponentDef>;
  onPlace?: (part: ComponentDef) => void;
}

const CATALOG_CAT_ORDER = [
  'Microcontrollers',
  'Sensors',
  'Actuators & Displays',
  'Passive Components',
  'Power & Modules',
  'Phones & Computers'
] as const;

const TYPES = ['All', 'Symbol', 'Footprint', 'Spice Symbol', '3D Model'] as const;

export default function LibraryBrowserModal({ open, onClose, catalog, onPlace }: LibraryBrowserModalProps) {
  interface LibraryDraft {
    engine: 'Catalog' | 'LCSC' | 'KiCad';
    activeType: string;
    query: string;
    catFilter: string;
    activeCat: string;
    selectedSlug: string | null;
  }
  const draft = useDialogDraft<LibraryDraft>(open, {
    engine: 'Catalog', activeType: 'All',
    query: '', catFilter: '', activeCat: 'All', selectedSlug: null
  });
  const d = draft.value;
  const patch = (next: Partial<LibraryDraft>) => draft.update((current) => ({ ...current, ...next }));
  const cancel = () => { draft.discard(); onClose(); };
  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);
  const [tableScroll, setTableScroll] = useState({ top: 0, height: 420 });
  const [kicadParts, setKicadParts] = useState<ComponentDef[] | null>(null);
  const [kicadLoading, setKicadLoading] = useState(false);
  const kicadFetchStarted = useRef(false);

  useEffect(() => {
    if (!open || d.engine !== 'KiCad' || kicadFetchStarted.current) return;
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
        const mapped = binParts.map((bp) => ({
          slug: bp.slug,
          name: bp.name,
          cat: 'KiCad Official',
          summary: `${bp.pinCount} pins (official KiCad CC-BY-SA 4.0)`,
          pins: Array.from({ length: Math.min(bp.pinCount, 2) }, (_, i) => ({
            id: String(i + 1),
            name: `P${i + 1}`,
            type: 'signal' as const
          }))
        })) as unknown as ComponentDef[];
        setKicadParts(mapped);
      } catch (err) {
        console.warn('KiCad official shard pack unavailable:', err);
        kicadFetchStarted.current = false;
        setKicadParts([]);
      } finally {
        setKicadLoading(false);
      }
    })();
  }, [open, d.engine]);

  const activeCatalog = useMemo(
    () => (d.engine === 'KiCad' ? (kicadParts ?? []) : catalog),
    [d.engine, kicadParts, catalog]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of activeCatalog) {
      const cat = p.cat || 'Other';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    const list: Array<{ id: string; label: string; count: number }> = [
      { id: 'All', label: 'All Components', count: activeCatalog.length }
    ];
    for (const c of CATALOG_CAT_ORDER) {
      const n = counts.get(c) ?? 0;
      if (n > 0) list.push({ id: c, label: c, count: n });
    }
    for (const [k, n] of counts.entries()) {
      if (!CATALOG_CAT_ORDER.includes(k as typeof CATALOG_CAT_ORDER[number])) {
        list.push({ id: k, label: k, count: n });
      }
    }
    const q = d.catFilter.trim().toLowerCase();
    return q ? list.filter((g) => g.label.toLowerCase().includes(q)) : list;
  }, [activeCatalog, d.catFilter]);

  const debouncedQuery = useDebouncedValue(d.query, 150);
  const searchIndex = useMemo(
    () => new NormalizedSearchIndex(activeCatalog, (p) => `${p.name ?? ''} ${p.slug ?? ''} ${p.cat ?? ''}`),
    [activeCatalog]
  );

  const results = useMemo(() => {
    const base = debouncedQuery.trim()
      ? searchIndex.search(debouncedQuery, MAX_SEARCH_RESULTS)
      : activeCatalog;
    if (d.activeCat === 'All') return base.slice(0, MAX_SEARCH_RESULTS);
    return base.filter((p) => (p.cat || 'Other') === d.activeCat).slice(0, MAX_SEARCH_RESULTS);
  }, [activeCatalog, searchIndex, debouncedQuery, d.activeCat]);

  const partWindow = useMemo(
    () =>
      computeVirtualWindow({
        itemCount: results.length,
        rowHeight: PART_ROW_HEIGHT,
        viewportHeight: tableScroll.height,
        scrollTop: tableScroll.top,
        overscan: 6
      }),
    [results.length, tableScroll]
  );
  const visibleResults = useMemo(
    () => results.slice(partWindow.startIndex, partWindow.endIndex),
    [results, partWindow.startIndex, partWindow.endIndex]
  );

  const selectedPart = useMemo(() => results.find((r) => r.slug === d.selectedSlug) ?? results[0] ?? null, [results, d.selectedSlug]);
  const selectedWarning = selectedPart ? placementWarningFor(selectedPart) : null;

  if (!open) return null;

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-label="Component Library Browser"
      style={{
        position: 'fixed', inset: 0, zIndex: 1210, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.48)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', padding: 14
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 'min(1100px, 96vw)', height: 'min(680px, 88vh)', display: 'flex', flexDirection: 'column',
        background: 'var(--mac-sheet-bg)', color: 'var(--text-1)',
        backdropFilter: 'saturate(185%) blur(28px)', WebkitBackdropFilter: 'saturate(185%) blur(28px)',
        border: '1px solid var(--mac-hairline-strong)', borderRadius: 12,
        boxShadow: 'var(--shadow-pop)', overflow: 'hidden', fontSize: 12
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '10px 16px', background: 'var(--mac-bar-bg)', borderBottom: '1px solid var(--mac-hairline)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <strong style={{ fontSize: 14, fontFamily: 'var(--font-display)' }}>Component Library</strong>
            <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
              {d.engine === 'KiCad'
                ? kicadLoading
                  ? 'Loading official KiCad SCHB shard…'
                  : `${activeCatalog.length.toLocaleString()} official KiCad symbols`
                : `${catalog.length.toLocaleString()} synchronized Catalog components`}
            </span>
          </div>
          <button type="button" className="mac-float-icon-btn" onClick={cancel} aria-label="Close">✕</button>
        </div>

        {/* Filter Bar */}
        <div style={{
          padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--mac-hairline)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 320px' }}>
            <div className="sw-mode-switcher" role="group" aria-label="Library source">
              {(['Catalog', 'LCSC', 'KiCad'] as const).map((eng) => (
                <button
                  key={eng}
                  type="button"
                  className={`sw-mode-tab${d.engine === eng ? ' active' : ''}`}
                  onClick={() => patch({ engine: eng, activeCat: 'All' })}
                >
                  {eng === 'LCSC' ? 'LCSC / SMT' : eng === 'KiCad' ? 'KiCad (22.9k)' : 'Catalog'}
                </button>
              ))}
            </div>
            <input
              type="search"
              placeholder="Search components (e.g. STM32, Arduino, 0603, Op-Amp, USB)…"
              value={d.query}
              onChange={(e: { target: { value: string } }) => patch({ query: e.target.value })}
              style={{
                flex: 1, minWidth: 200, height: 30, padding: '0 10px', borderRadius: 7,
                border: '1px solid var(--mac-hairline-strong)', background: 'var(--mac-field-bg)', color: 'var(--text-1)', fontSize: 12.5
              }}
            />
          </div>

          <div className="sw-mode-switcher" role="group" aria-label="Component type">
            {TYPES.map((t) => (
              <button key={t} type="button" className={`sw-mode-tab${d.activeType === t ? ' active' : ''}`} onClick={() => patch({ activeType: t })}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split Body */}
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '232px minmax(0, 1fr)' }}>
          {/* Catalog-Synced Source List */}
          <div style={{ borderRight: '1px solid var(--mac-hairline)', background: 'var(--mac-sidebar-bg)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: 8, borderBottom: '1px solid var(--mac-hairline)' }}>
              <input
                type="search"
                placeholder="Filter categories…"
                value={d.catFilter}
                onChange={(e: { target: { value: string } }) => patch({ catFilter: e.target.value })}
                style={{
                  width: '100%', height: 28, padding: '0 8px', borderRadius: 6,
                  border: '1px solid var(--mac-hairline-strong)', background: 'var(--mac-field-bg)', color: 'var(--text-1)', fontSize: 12
                }}
              />
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '6px 8px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-3)', padding: '4px 8px 3px' }}>
                Categories
              </div>
              {categories.map((cat) => {
                const active = d.activeCat === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => patch({ activeCat: cat.id })}
                    style={{
                      width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                      padding: '6px 9px', borderRadius: 7, border: 'none', cursor: 'pointer', textAlign: 'left',
                      background: active ? 'var(--mac-sel-bg)' : 'transparent',
                      color: active ? 'var(--accent-bright)' : 'var(--text-1)',
                      fontWeight: active ? 600 : 400, fontSize: 12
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

          {/* Virtualized Part Table */}
          <div
            style={{ overflowY: 'auto', minHeight: 0 }}
            onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
              const el = e.currentTarget;
              setTableScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--mac-bar-bg)', borderBottom: '1px solid var(--mac-hairline)' }}>
                <tr style={{ textAlign: 'left' }}>
                  <th style={{ padding: '7px 12px', fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>Component Name</th>
                  <th style={{ padding: '7px 8px', width: 92, fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>Sync</th>
                  <th style={{ padding: '7px 12px', fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>Category</th>
                </tr>
              </thead>
              <tbody>
                {partWindow.offsetTop > 0 && (
                  <tr aria-hidden="true" style={{ height: partWindow.offsetTop }}>
                    <td colSpan={3} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
                {visibleResults.map((part) => {
                  const sel = selectedPart?.slug === part.slug;
                  const lifecycle = lifecycleOf(part);
                  const warning = placementWarningFor(part);
                  const badge = lifecycleBadge(lifecycle);
                  return (
                    <tr
                      key={part.slug}
                      onClick={() => patch({ selectedSlug: part.slug })}
                      onDoubleClick={() => { if (onPlace) { draft.commit(); onPlace(part); onClose(); } }}
                      style={{
                        cursor: 'pointer',
                        height: PART_ROW_HEIGHT,
                        borderBottom: '1px solid var(--mac-hairline)',
                        background: sel ? 'var(--mac-sel-bg)' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '5px 12px' }}>
                        <strong style={{ fontWeight: sel ? 600 : 500, color: 'var(--text-1)' }}>{part.name}</strong>{' '}
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>({part.slug})</span>
                        {lifecycle && isDeprecatedLifecycle(lifecycle) && (
                          <span title={warning ?? ''} style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 4, border: `1px solid ${badge.color}`, color: badge.color, fontWeight: 600 }}>⚠ {badge.label}</span>
                        )}
                      </td>
                      <td style={{ padding: '5px 8px' }}>
                        <span className="mono" style={{ fontSize: 10, padding: '2px 5px', borderRadius: 4, background: 'var(--mac-sel-bg)', color: 'var(--accent-bright)', fontWeight: 600 }}>Catalog</span>
                      </td>
                      <td style={{ padding: '5px 12px', color: 'var(--text-2)', fontSize: 11.5 }}>{part.cat}</td>
                    </tr>
                  );
                })}
                {trailingSpacerHeight(partWindow, PART_ROW_HEIGHT) > 0 && (
                  <tr aria-hidden="true" style={{ height: trailingSpacerHeight(partWindow, PART_ROW_HEIGHT) }}>
                    <td colSpan={3} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
                {results.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ padding: 28, textAlign: 'center', color: 'var(--text-3)' }}>
                      No matching components found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '10px 16px', background: 'var(--mac-bar-bg)', borderTop: '1px solid var(--mac-hairline)', fontSize: 11.5
        }}>
          <span style={{ color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }}>
            {selectedWarning && <strong style={{ color: 'var(--orange)', marginRight: 6 }}>⚠ {selectedWarning}</strong>}
            {d.engine} › {d.activeCat} ({results.length.toLocaleString()} shown)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="sw-btn subtle" onClick={cancel}>Cancel</button>
            <button
              type="button"
              className="sw-btn primary"
              disabled={!selectedPart || !onPlace}
              onClick={() => { if (selectedPart && onPlace) { draft.commit(); onPlace(selectedPart); onClose(); } }}
            >
              {selectedWarning ? 'Place anyway' : 'Place'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

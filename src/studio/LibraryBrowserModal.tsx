/* EasyEDA / LCSC-style searchable Library Browser modal for Schemarick Studio.
 * Includes Engine/Type/Class filters, expandable category accordion tree (Amplifiers, Analog ICs,
 * Audio/Motors, Capacitors, Circuit Protection, Clock & Timing, Connectors, etc.),
 * live part/footprint table with SMT badges, multi-unit rows, and Place/Close controls.
 * Theme-aware (light & dark CSS variables).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentDef } from '../types/schemarick.d.ts';
import { NormalizedSearchIndex } from './perf-utils.ts';
import { computeVirtualWindow, trailingSpacerHeight } from './perf-list.ts';
import { useDialogDraft } from './use-dialog-draft.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { placementWarning } from './library-search.ts';
import { isDeprecatedLifecycle, lifecycleBadge, type PartLifecycleStatus } from './part-library-tools.ts';

const LIFECYCLE_STATES: readonly PartLifecycleStatus[] = ['Active', 'NRND', 'EOL', 'Obsolete', 'Custom'];

/** Lifecycle is optional on catalog entries; narrow the untyped field once. */
function lifecycleOf(part: ComponentDef): PartLifecycleStatus | undefined {
  const raw = (part as ComponentDef & { lifecycle?: unknown }).lifecycle;
  return LIFECYCLE_STATES.find((state) => state === raw);
}

/** Prominent pre-placement warning for obsolete/NRND/EOL parts (0827). */
function placementWarningFor(part: ComponentDef): string | null {
  const lifecycle = lifecycleOf(part);
  return placementWarning({ slug: part.slug, ...(lifecycle ? { lifecycle } : {}) });
}

/** Fixed row height (px) of one part row; drives the virtualized table window. */
const PART_ROW_HEIGHT = 28;
/** Hard cap on rendered search results before virtualization kicks in. */
const MAX_SEARCH_RESULTS = 500;

/** Debounce a rapidly-changing value (live search keystrokes) without dropping the final update. */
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

const LIBRARY_TREE: ReadonlyArray<{ category: string; subs: string[] }> = [
  { category: 'Amplifiers', subs: ['Audio Power OpAmps', 'Comparators', 'Current-Sensing Amplifiers', 'Differential OpAmps', 'FET Input Amplifiers', 'High speed & WideBand', 'Instrumentation OpAmps', 'Isolation Amplifiers', 'Low Power OpAmps', 'Operational Amplifiers', 'Precision OpAmps', 'Video Amplifiers'] },
  { category: 'Analog ICs', subs: ['Analog To Digital Converters', 'Digital Potentiometers', 'Digital To Analog Converters', 'Direct Digital Synthesis', 'PMIC - Current & Power', 'PMIC - Current Regulation', 'Touch Screen Controllers'] },
  { category: 'Audio Products/Motors', subs: ['Buzzers', 'MEMS Microphones', 'Micro Motor & Motor', 'Microphones', 'Speakers'] },
  { category: 'Capacitors', subs: ['Aluminum Electrolytic', 'Capacitor Networks, Arrays', 'Ceramic Disc Capacitors', 'Film Capacitors', 'High Voltage Capacitors', 'Multilayer Ceramic (MLCC)', 'Niobium Oxide Capacitors', 'Polypropylene Film', 'Solid Polymer Electrolytic', 'Supercapacitors & Ultracapacitors', 'Tantalum Capacitors', 'Trimmers, Variable'] },
  { category: 'Circuit Protection', subs: ['Automotive Fuses', 'Cartridge Fuses', 'Circuit Breakers', 'ESD Protection Devices', 'Fuse Holders', 'Fuses', 'Gas Discharge Tube (GDT)', 'Resettable Fuses', 'Thermal Cutoffs (TCO)', 'Thyristor Surge Suppressors', 'TVS', 'Varistors'] },
  { category: 'Clock and Timing', subs: ['Clock Buffers, Drivers', 'Clock Generators, PLLs', 'Driver / High Current', 'Embedded Peripheral ICs', 'Real-time Clocks (RTC)', 'Security Authentication ICs'] },
  { category: 'Connectors', subs: ['AC/DC Power Connectors', 'Audio Connectors', 'Barrier Terminal Blocks', 'Battery Connectors', 'Card Edge Connectors', 'D-Sub/DVI/HDMI', 'Ethernet Connectors', 'Female Headers', 'FFC/FPC Connectors', 'IC Sockets', 'IDC Connectors', 'Micro USB Connectors', 'PH Connectors', 'Pin Headers', 'Power Connectors', 'RF / Coaxial', 'RJ11', 'Screw Terminal', 'SIM Card Connectors', 'Test Points', 'USB Connectors', 'Wire To Board', 'XH Connectors'] },
  { category: 'Crystals/Oscillators', subs: ['Crystals', 'Oscillators', 'Resonators'] },
  { category: 'Data Converters', subs: ['ADC', 'DAC'] },
  { category: 'Development Boards', subs: ['Arduino', 'ESP32', 'RP2040', 'STM32'] },
  { category: 'Diodes', subs: ['LED', 'Rectifier', 'Schottky', 'Zener'] },
  { category: 'Display Modules', subs: ['7-Segment', 'E-Paper', 'LCD1602', 'OLED SSD1306', 'TFT ILI9341'] },
  { category: 'Filters/EMI', subs: ['Common Mode Chokes', 'Ferrite Beads'] },
  { category: 'Inductors/Coils', subs: ['Fixed Inductors', 'Power Inductors'] },
  { category: 'Interface ICs', subs: ['CAN', 'I2C/SPI', 'RS-485', 'USB-UART'] },
  { category: 'IoT/Communication', subs: ['BLE', 'LoRa', 'Wi-Fi'] },
  { category: 'Logic ICs', subs: ['74HC Gates', 'Buffers', 'Shift Registers'] },
  { category: 'Memory', subs: ['EEPROM', 'Flash', 'SRAM'] },
  { category: 'Optoelectronics', subs: ['Optocouplers', 'Photoresistors'] },
  { category: 'Power Management', subs: ['BMS', 'Buck/Boost', 'LDO Regulators'] },
  { category: 'Relays', subs: ['Electromechanical', 'SSR'] },
  { category: 'Resistors', subs: ['Chip Resistors (SMD)', 'Potentiometers', 'Through-Hole'] },
  { category: 'RF & Radio', subs: ['Antennas', 'Transceivers'] },
  { category: 'Sensors', subs: ['Gas/Flame', 'Humidity/Temp', 'IMU/Motion', 'Light', 'Ultrasonic'] },
  { category: 'Switches', subs: ['DIP', 'Pushbutton', 'Rotary', 'Slide'] },
  { category: 'Transistors', subs: ['BJT (NPN/PNP)', 'MOSFET (N/P)'] },
  { category: 'Others', subs: ['Mounting Holes', 'QR Code', 'Test Fixtures'] }
];

const TYPES = ['Symbol', 'Footprint', 'Spice Symbol', 'SCH Module', 'PCB Module', '3D Model'] as const;
const CLASSES = ['LCSC', 'JLCPCB Assembled', 'System'] as const;

/** Fixed row height (px) of one flattened category-tree row. */
const TREE_ROW_HEIGHT = 25;

export default function LibraryBrowserModal({ open, onClose, catalog, onPlace }: LibraryBrowserModalProps) {
  interface LibraryDraft {
    engine: 'EasyEDA' | 'LCSC';
    activeType: string;
    activeClass: string;
    query: string;
    catFilter: string;
    expandedCat: string;
    selectedSub: string;
    selectedSlug: string | null;
  }
  const draft = useDialogDraft<LibraryDraft>(open, {
    engine: 'EasyEDA', activeType: 'Symbol', activeClass: 'LCSC',
    query: '', catFilter: '', expandedCat: 'Amplifiers', selectedSub: '', selectedSlug: null
  });
  const d = draft.value;
  const patch = (next: Partial<LibraryDraft>) => draft.update((current) => ({ ...current, ...next }));
  const cancel = () => { draft.discard(); onClose(); };
  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, cancel, open);
  useModalScrollLock(open);
  const [tableScroll, setTableScroll] = useState({ top: 0, height: 420 });
  const [treeScroll, setTreeScroll] = useState({ top: 0, height: 480 });

  const visibleTree = useMemo(() => {
    const q = d.catFilter.trim().toLowerCase();
    if (!q) return LIBRARY_TREE;
    return LIBRARY_TREE
      .map((g) => ({
        category: g.category,
        subs: g.subs.filter((s) => s.toLowerCase().includes(q) || g.category.toLowerCase().includes(q))
      }))
      .filter((g) => g.subs.length > 0 || g.category.toLowerCase().includes(q));
  }, [d.catFilter]);

  // Flatten the accordion into uniform rows so hundreds of expanded sub-categories can be virtualized.
  const treeRows = useMemo(() => {
    const rows: Array<{ key: string; label: string; category: string; sub?: string }> = [];
    const filtering = d.catFilter.trim().length > 0;
    for (const g of visibleTree) {
      const openCat = d.expandedCat === g.category || filtering;
      rows.push({ key: `cat:${g.category}`, label: g.category, category: g.category });
      if (openCat) for (const sub of g.subs) rows.push({ key: `sub:${g.category}:${sub}`, label: sub, category: g.category, sub });
    }
    return rows;
  }, [visibleTree, d.expandedCat, d.catFilter]);
  const treeWindow = useMemo(
    () =>
      computeVirtualWindow({
        itemCount: treeRows.length,
        rowHeight: TREE_ROW_HEIGHT,
        viewportHeight: treeScroll.height,
        scrollTop: treeScroll.top,
        overscan: 6
      }),
    [treeRows.length, treeScroll]
  );

  const debouncedQuery = useDebouncedValue(d.query, 150);
  // Normalize the (possibly 13k+) catalog once; each keystroke only scans cached lowercase text.
  const searchIndex = useMemo(
    () => new NormalizedSearchIndex(catalog, (p) => `${p.name ?? ''} ${p.slug ?? ''} ${p.cat ?? ''}`),
    [catalog]
  );
  const results = useMemo(() => {
    const sub = d.selectedSub.trim().toLowerCase().split(' ')[0] ?? '';
    return searchIndex.search(sub ? `${debouncedQuery} ${sub}` : debouncedQuery, MAX_SEARCH_RESULTS);
  }, [searchIndex, debouncedQuery, d.selectedSub]);

  // Only the visible slice of a 500-row result set is mounted in the DOM.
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
        background: 'rgba(2,6,23,.62)', padding: 14
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div style={{
        width: 'min(1120px, 97vw)', height: 'min(700px, 88vh)', display: 'flex', flexDirection: 'column',
        background: 'var(--bg-window, #ffffff)', color: 'var(--ink, #0f172a)',
        border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 10,
        boxShadow: '0 24px 64px rgba(0,0,0,.35)', overflow: 'hidden', fontSize: 12
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.14))' }}>
          <strong style={{ fontSize: 13.5 }}>Library Browser</strong>
          <button type="button" onClick={cancel} aria-label="Close" style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', fontSize: 15 }}>✕</button>
        </div>

        {/* Filter Bar */}
        <div style={{ padding: '8px 14px', display: 'grid', gap: 6, borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="muted" style={{ minWidth: 84 }}>Search Engine</span>
            {(['EasyEDA', 'LCSC'] as const).map((eng) => (
              <button key={eng} type="button" onClick={() => patch({ engine: eng })}
                style={{ padding: '3px 10px', borderRadius: 5, fontSize: 11.5, cursor: 'pointer', border: `1px solid ${d.engine === eng ? '#2563eb' : 'var(--stroke, rgba(15,23,42,.18))'}`, background: d.engine === eng ? 'rgba(37,99,235,.12)' : 'transparent', color: d.engine === eng ? '#2563eb' : 'inherit' }}>
                {eng === 'LCSC' ? 'LCSC Electronics' : 'EasyEDA'}
              </button>
            ))}
            <input
              type="search"
              placeholder="Keywords (e.g. STM32, 0603, op-amp, USB)..."
              value={d.query}
              onChange={(e: { target: { value: string } }) => patch({ query: e.target.value })}
              style={{ flex: 1, minWidth: 200, padding: '4px 9px', borderRadius: 6, border: '1px solid var(--stroke, rgba(15,23,42,.22))', background: 'transparent', color: 'inherit' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="muted" style={{ minWidth: 84 }}>Types</span>
            {TYPES.map((t) => (
              <button key={t} type="button" onClick={() => patch({ activeType: t })}
                style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, cursor: 'pointer', border: `1px solid ${d.activeType === t ? '#2563eb' : 'transparent'}`, background: d.activeType === t ? 'rgba(37,99,235,.12)' : 'transparent', color: d.activeType === t ? '#2563eb' : 'inherit' }}>
                {t}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span className="muted" style={{ minWidth: 84 }}>Classes</span>
            {CLASSES.map((c) => (
              <button key={c} type="button" onClick={() => patch({ activeClass: c })}
                style={{ padding: '2px 8px', borderRadius: 4, fontSize: 11, cursor: 'pointer', border: `1px solid ${d.activeClass === c ? '#2563eb' : 'transparent'}`, background: d.activeClass === c ? 'rgba(37,99,235,.12)' : 'transparent', color: d.activeClass === c ? '#2563eb' : 'inherit' }}>
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Main Split Body */}
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '230px 1fr' }}>
          {/* Expandable Category Tree */}
          <div style={{ borderRight: '1px solid var(--stroke, rgba(15,23,42,.14))', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: 6 }}>
              <input
                type="search"
                placeholder="Keyword to Filter"
                value={d.catFilter}
                onChange={(e: { target: { value: string } }) => patch({ catFilter: e.target.value })}
                style={{ width: '100%', padding: '3px 7px', borderRadius: 5, border: '1px solid var(--stroke, rgba(15,23,42,.2))', background: 'transparent', color: 'inherit', fontSize: 11.5 }}
              />
            </div>
            <div
              style={{ flex: 1, overflowY: 'auto', padding: '0 6px 8px' }}
              onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
                const el = e.currentTarget;
                setTreeScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
              }}
            >
              {treeWindow.offsetTop > 0 && <div aria-hidden="true" style={{ height: treeWindow.offsetTop }} />}
              {treeRows.slice(treeWindow.startIndex, treeWindow.endIndex).map((row) => {
                if (row.sub !== undefined) {
                  return (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => patch({ selectedSub: d.selectedSub === row.sub ? '' : row.sub as string })}
                      style={{
                        width: '100%', textAlign: 'left', border: 'none', height: TREE_ROW_HEIGHT,
                        padding: '4px 12px', cursor: 'pointer', fontSize: 11.5,
                        background: d.selectedSub === row.sub ? 'rgba(59,130,246,.14)' : 'transparent',
                        color: d.selectedSub === row.sub ? '#2563eb' : 'inherit'
                      }}
                    >
                      {row.label}
                    </button>
                  );
                }
                const openCat = d.expandedCat === row.category || d.catFilter.trim().length > 0;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => { patch({ expandedCat: d.expandedCat === row.category ? '' : row.category, selectedSub: '' }); }}
                    style={{
                      width: '100%', height: TREE_ROW_HEIGHT - 3, marginBottom: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '5px 8px', cursor: 'pointer', fontWeight: 700, fontSize: 11.5, borderRadius: 4,
                      border: '1px solid var(--stroke, rgba(15,23,42,.12))',
                      background: openCat ? '#3b82f6' : 'transparent',
                      color: openCat ? '#fff' : 'inherit'
                    }}
                  >
                    <span>{row.label}</span>
                    <span>{openCat ? '−' : '+'}</span>
                  </button>
                );
              })}
              {trailingSpacerHeight(treeWindow, TREE_ROW_HEIGHT) > 0 && (
                <div aria-hidden="true" style={{ height: trailingSpacerHeight(treeWindow, TREE_ROW_HEIGHT) }} />
              )}
            </div>
          </div>

          {/* Part Table */}
          <div
            style={{ overflowY: 'auto', minHeight: 0 }}
            onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
              const el = e.currentTarget;
              setTableScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-window, #fff)', borderBottom: '1px solid var(--stroke, rgba(15,23,42,.16))' }}>
                <tr style={{ textAlign: 'left' }}>
                  <th style={{ padding: '6px 10px' }}>Title (PartNO)</th>
                  <th style={{ padding: '6px 8px', width: 84 }}>Tags</th>
                  <th style={{ padding: '6px 10px' }}>Category / Footprint</th>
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
                      style={{
                        cursor: 'pointer',
                        height: PART_ROW_HEIGHT,
                        borderBottom: '1px solid var(--stroke, rgba(15,23,42,.08))',
                        background: sel ? 'rgba(37,99,235,.10)' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '5px 10px' }}><strong>{part.name}</strong> <span className="muted mono" style={{ fontSize: 10.5 }}>({part.slug})</span>
                        {lifecycle && isDeprecatedLifecycle(lifecycle) && (
                          <span title={warning ?? ''} style={{ marginLeft: 6, fontSize: 9.5, padding: '1px 4px', borderRadius: 3, border: `1px solid ${badge.color}`, color: badge.color, fontWeight: 700 }}>⚠ {badge.label}</span>
                        )}
                      </td>
                      <td style={{ padding: '5px 8px' }}>
                        <span className="mono" style={{ fontSize: 9.5, padding: '1px 4px', borderRadius: 3, border: '1px solid #3b82f6', color: '#2563eb', marginRight: 4 }}>SMT</span>
                        <span style={{ color: '#2563eb' }}>✓</span>
                      </td>
                      <td style={{ padding: '5px 10px' }} className="mono muted">{part.cat}</td>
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
                    <td colSpan={3} style={{ padding: 24, textAlign: 'center' }} className="muted">
                      No matching components found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 14px', borderTop: '1px solid var(--stroke, rgba(15,23,42,.14))', fontSize: 11.5 }}>
          <span className="muted">
            {selectedWarning && <strong style={{ color: '#f97316' }}>⚠ {selectedWarning} </strong>}
            {d.engine} &gt; {d.activeType} &gt; {d.activeClass}{d.expandedCat ? ` > ${d.expandedCat}` : ''}{d.selectedSub ? ` > ${d.selectedSub}` : ''} ({results.length} shown)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-primary"
              disabled={!selectedPart || !onPlace}
              onClick={() => { if (selectedPart && onPlace) { draft.commit(); onPlace(selectedPart); onClose(); } }}
              style={{ padding: '4px 14px', borderRadius: 6, fontSize: 12 }}
            >
              {selectedWarning ? 'Place anyway' : 'Place'}
            </button>
            <button type="button" className="btn-ghost" onClick={cancel} style={{ padding: '4px 12px', borderRadius: 6, fontSize: 12 }}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
}

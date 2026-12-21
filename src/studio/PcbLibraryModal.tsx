/* EasyEDA-exact Component Library Modal supporting BOTH MIN MODE and MAX MODE.
 * Matches user screenshots pixel-for-pixel:
 * - MIN MODE: Search | Select tabs, Keywords at least 3 characters, Types/Classes dropdowns,
 *   Title(PartNO) | Footprint table with multi-unit rows (MCP6542T-I/MS.1/.2), [MAX] button.
 * - MAX MODE: Search Engine (EasyEDA | LCSC Electronics [NEW]), Types, Classes,
 *   38+ expandable category accordion (Amplifiers..Transistors..商品目录..Others),
 *   [SMT] + blue shield + cart icons, row hover with ♡ / ⚠ + dark EasyEDA hover tooltip card,
 *   right preview pane, breadcrumb, and Apply New Part / Report Error / Edit / Place / More / Cancel footer.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { NormalizedSearchIndex } from './perf-utils.ts';
import { computeVirtualWindow, trailingSpacerHeight } from './perf-list.ts';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { useDialogDraft } from './use-dialog-draft.ts';

/** Fixed row height (px) of one library row; drives the virtualized table window. */
const LIB_ROW_HEIGHT = 27;

/** Fixed row height (px) of one flattened library category-tree row. */
const LIB_TREE_ROW_HEIGHT = 28;

interface LibraryRow {
  key: string;
  part: EasyEdaLibraryPart;
  sub?: string;
}

/** Flatten parts + their sub-units into one uniform-height row list for virtualization. */
function flattenPartRows(parts: readonly EasyEdaLibraryPart[]): LibraryRow[] {
  const rows: LibraryRow[] = [];
  for (const p of parts) {
    rows.push({ key: p.id, part: p });
    for (const sub of p.subUnits ?? []) rows.push({ key: `${p.id}:${sub}`, part: p, sub });
  }
  return rows;
}

/** Debounce a rapidly-changing value (live search keystrokes) without dropping the final update. */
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
}

export interface PcbLibraryModalProps {
  open: boolean;
  initialEngine?: 'EasyEDA' | 'LCSC';
  onClose: () => void;
  onPlacePart: (part: EasyEdaLibraryPart) => void;
  onToast?: (msg: string) => void;
}

const LIBRARY_PARTS: ReadonlyArray<EasyEdaLibraryPart> = [
  { id: 'p1', partNo: 'GCM21BR71A106ME22L', footprint: 'C0805', value: '10uF', jlcClass: 'Extended Part', manufacturer: 'muRata(村田)', smt: true, verified: true, category: 'Capacitors' },
  { id: 'p2', partNo: 'SMF43A_C2990453', footprint: 'SMF_L2.8-W1.8-LS3.7-RD', value: '43V TVS', jlcClass: 'Extended Part', manufacturer: 'Brightking(君耀电子)', smt: true, verified: true, category: 'Circuit Protection' },
  { id: 'p3', partNo: 'ZX-PZ1.0-2-13PWZ', footprint: 'HDR-SMD_ZX-PZ1.0-2-13PWZ', value: '13P 1.0mm', jlcClass: 'Extended Part', manufacturer: 'ZX(兆兴)', smt: true, verified: true, category: 'Connectors', subCategory: '1.25T Connectors' },
  { id: 'p4', partNo: 'CKNR4030Z-150MC', footprint: 'IND-SMD_L4.0-W4.0_LVS404018', value: '15uH', jlcClass: 'Extended Part', manufacturer: 'Cyntec(乾坤)', smt: true, verified: true, category: 'Inductors/Coils/Tr...' },
  { id: 'p5', partNo: 'RS102M6R3E100R1Z00ZZ', footprint: 'CAP-TH_BD6.3-P2.50-D0.5-FD_RS102M6R3E100R1Z00ZZ', value: '1000uF 6.3V', jlcClass: 'Extended Part', manufacturer: 'Lelon(立隆)', smt: true, verified: true, category: 'Capacitors' },
  { id: 'p6', partNo: 'BSS123LT1G_C41365202', footprint: 'SOT-23-3_L2.9-W1.3-P1.90-LS2.4-BR', value: '100V 170mA NMOS', jlcClass: 'Basic Part', manufacturer: 'onsemi(安森美)', smt: true, verified: true, category: 'Transistors' },
  { id: 'p7', partNo: 'RS2252XSS16', footprint: 'SSOP-16_L4.9-W3.9-P0.635-LS6.0-BL', value: 'Dual 4:1 MUX', jlcClass: 'Extended Part', manufacturer: 'RUNIC(润石)', smt: true, verified: true, category: 'Analog ICs' },
  { id: 'p8', partNo: 'MCP6542T-I/MS', footprint: 'MSOP-8_L3.0-W3.0-P0.65-LS4.9-BL', value: 'Dual Comparator', jlcClass: 'Extended Part', manufacturer: 'Microchip(微芯)', smt: true, verified: true, category: 'Amplifiers', subUnits: ['MCP6542T-I/MS.1', 'MCP6542T-I/MS.2'] },
  { id: 'p9', partNo: 'LAIL-PM2.54-29PX2-L', footprint: 'HDR-TH_LAIL-PM2.54-29PX2-L', value: '2x29P 2.54mm', jlcClass: 'Extended Part', manufacturer: 'LAIL', smt: true, verified: true, category: 'Connectors' },
  { id: 'p10', partNo: 'HT3110DRETZ', footprint: 'HTSSOP-28_L9.7-W4.4-P0.65-LS6.4-BL-EP5.5', value: 'Audio Amp', jlcClass: 'Extended Part', manufacturer: 'HEROIC(禾润)', smt: true, verified: true, category: 'Audio Products/M...' },
  { id: 'p11', partNo: 'STM32H533ZET6', footprint: 'LQFP-144_L20.0-W20.0-P0.50-LS22.0-TL', value: 'ARM Cortex-M33', jlcClass: 'Extended Part', manufacturer: 'STMicroelectronics', smt: true, verified: true, category: 'Embedded Proce...' },
  { id: 'p12', partNo: 'YZ137715048P-01', footprint: 'SMD-1_BD1.8-D0.4', value: 'Spring Contact', jlcClass: 'Extended Part', manufacturer: 'YZ', smt: true, verified: true, category: 'Connectors' },
  { id: 'p13', partNo: 'GC4693-C35YA', footprint: 'CSP-35_L5.8-W3.6_GC4693-C35YA', value: 'CMOS Sensor', jlcClass: 'Extended Part', manufacturer: 'GalaxyCore', smt: true, verified: true, category: 'Sensors' },
  { id: 'p14', partNo: 'BZX384-B68,115', footprint: 'SOD-323_L1.8-W1.3-LS2.5-RD', value: '68V Zener', jlcClass: 'Extended Part', manufacturer: 'Nexperia(安世)', smt: true, verified: true, category: 'Diodes' },
  { id: 'p15', partNo: 'EEU-FR1E222SB', footprint: 'CAP-TH_BD16.0-P7.50-D0.8-FD-H20.0', value: '2200uF 25V', jlcClass: 'Extended Part', manufacturer: 'Panasonic(松下)', smt: true, verified: true, category: 'Capacitors' },
  { id: 'p16', partNo: 'RC-01W7321FT', footprint: 'R0201', value: '7.32kΩ 1%', jlcClass: 'Basic Part', manufacturer: 'FH(风华)', smt: false, verified: true, category: 'Resistors' },
  { id: 'p17', partNo: 'TC-1102NT-A', footprint: 'KEY-TH_XKB_TC-1102NT-A', value: 'Tact Switch', jlcClass: 'Extended Part', manufacturer: 'XKB(星坤)', smt: true, verified: true, category: 'Pushbutton Switc...' },
  { id: 'p18', partNo: 'TPA6135A2RTET', footprint: 'WQFN-16_L3.0-W3.0-P0.50-TL-EP1.6', value: 'Headphone Amp', jlcClass: 'Extended Part', manufacturer: 'Texas Instruments', smt: true, verified: true, category: 'Audio Products/M...' },
  { id: 'p19', partNo: 'TS07-667-25-BK-260-SMT-TR', footprint: 'SW-SMD_4P-L6.1-W6.1-P4.50-LS8.4', value: 'SMD Switch 6x6', jlcClass: 'Extended Part', manufacturer: 'C&K', smt: true, verified: true, category: 'Switches' },
  { id: 'p20', partNo: 'W42Q3104KK6L00A0W1', footprint: 'CAP-TH_L13.0-W6.0-P10.0-D0.6', value: '100nF Film', jlcClass: 'Extended Part', manufacturer: 'WIMA', smt: false, verified: true, category: 'Capacitors' },
  { id: 'p21', partNo: 'SJ-2523-SMT-TR', footprint: 'AUDIO-SMD_SJ-2523-SMT-TR', value: '2.5mm Audio Jack', jlcClass: 'Extended Part', manufacturer: 'CUI Devices', smt: true, verified: true, category: 'Connectors' },
  { id: 'p22', partNo: 'TS-1185EC-B-D-B', footprint: 'SW-SMD_4P-L3.6-W3.0-P1.50-LS4.7', value: 'Micro Tact SW', jlcClass: 'Basic Part', manufacturer: 'XKB(星坤)', smt: true, verified: true, category: 'Switches' },
  { id: 'p23', partNo: 'W42Q3224KK6L00F0W1', footprint: 'CAP-TH_L13.0-W6.0-P10.0-D0.6', value: '220nF Film', jlcClass: 'Extended Part', manufacturer: 'WIMA', smt: false, verified: true, category: 'Capacitors' },
  { id: 'p24', partNo: 'CY8C4026LQI-T412', footprint: 'WQFN-24_L4.0-W4.0-P0.50-TL-EP2.7', value: 'PSoC 4 MCU', jlcClass: 'Extended Part', manufacturer: 'Infineon', smt: true, verified: true, category: 'Embedded Proce...' },
  { id: 'p25', partNo: 'BX-0.8-12PWT', footprint: 'CONN-SMD_12P-P0.80_BX-0.8-12PWT', value: '12P 0.8mm Conn', jlcClass: 'Extended Part', manufacturer: 'BX', smt: true, verified: true, category: 'Connectors' }
];

const LIBRARY_PART_INDEX = new NormalizedSearchIndex(
  LIBRARY_PARTS,
  (p) => `${p.partNo} ${p.footprint} ${p.value} ${p.manufacturer} ${p.category} ${p.subCategory ?? ''}`
);

const CATEGORIES: ReadonlyArray<{ id: string; label: string; subs: string[] }> = [
  { id: 'amp', label: 'Amplifiers', subs: ['Audio Power OpAmps', 'Comparators', 'Operational Amplifiers', 'Precision OpAmps'] },
  { id: 'analog', label: 'Analog ICs', subs: ['Analog Multiplexers', 'Digital Potentiometers', 'Touch Controllers'] },
  { id: 'audio1', label: 'Audio Products/M...', subs: ['Buzzers', 'MEMS Microphones', 'Speakers'] },
  { id: 'cap', label: 'Capacitors', subs: ['Multilayer Ceramic (MLCC)', 'Aluminum Electrolytic', 'Film Capacitors', 'Tantalum'] },
  { id: 'prot', label: 'Circuit Protection', subs: ['TVS Diodes', 'ESD Protection', 'Resettable Fuses', 'Varistors'] },
  { id: 'clk', label: 'Clock and Timing', subs: ['Clock Buffers', 'RTCs', 'PLLs'] },
  { id: 'conn', label: 'Connectors', subs: ['1.25T Connectors', 'FFC/FPC Connectors', 'Pin Headers', 'USB Connectors', 'Wire To Board'] },
  { id: 'xtal', label: 'Crystals/Oscillato...', subs: ['SMD Crystals', 'Active Oscillators', 'Ceramic Resonators'] },
  { id: 'conv', label: 'Data Converters', subs: ['ADCs', 'DACs'] },
  { id: 'dev', label: 'Development Boa...', subs: ['Arduino', 'ESP32', 'STM32'] },
  { id: 'diode', label: 'Diodes', subs: ['Schottky Diodes', 'Switching Diodes', 'Zener Diodes', 'LEDs'] },
  { id: 'disp', label: 'Display Modules /...', subs: ['OLED Modules', 'LCD Modules', '7-Segment'] },
  { id: 'elec', label: 'Electrical Applian...', subs: ['Power Adapters', 'Terminal Blocks'] },
  { id: 'mech', label: 'Electromechanica...', subs: ['Motors', 'Solenoids'] },
  { id: 'eperiph', label: 'Embedded Periph...', subs: ['IO Expanders', 'Watchdog Timers'] },
  { id: 'eproc', label: 'Embedded Proce...', subs: ['ARM Cortex-M', 'RISC-V MCUs', 'FPGAs'] },
  { id: 'emi', label: 'Filters/EMI Optimi...', subs: ['Common Mode Chokes', 'Ferrite Beads', 'SAW Filters'] },
  { id: 'gift', label: 'Free Gifts Zone', subs: ['Sample Kits'] },
  { id: 'func', label: 'Functional Modules', subs: ['DC-DC Modules', 'RF Transceiver Modules'] },
  { id: 'fuse', label: 'Fuses', subs: ['SMD Fuses', 'Cartridge Fuses'] },
  { id: 'hw', label: 'Hardwares/Solder...', subs: ['Standoffs', 'Screws', 'Heatsinks'] },
  { id: 'ind', label: 'Inductors/Coils/Tr...', subs: ['Power Inductors', 'Chip Inductors', 'Transformers'] },
  { id: 'iface', label: 'Interface ICs', subs: ['USB-UART', 'CAN Transceivers', 'RS-485', 'I2C Buffers'] },
  { id: 'iot', label: 'IoT/Communicati...', subs: ['2.4GHz Wireless', 'BLE Modules', 'LoRa', 'Wi-Fi'] },
  { id: 'logic', label: 'Logic ICs', subs: ['74HC Series', 'Level Shifters', 'Buffers & Drivers'] },
  { id: 'mem', label: 'Memory', subs: ['NOR Flash', 'EEPROM', 'SRAM'] },
  { id: 'opto', label: 'Optoelectronics', subs: ['Optocouplers', 'IR Emitters', 'Photodiodes'] },
  { id: 'pmic', label: 'Power Manageme...', subs: ['LDO Regulators', 'Buck Converters', 'Battery Chargers'] },
  { id: 'push', label: 'Pushbutton Switc...', subs: ['Tactile Switches', 'Micro Switches'] },
  { id: 'relay', label: 'Relays', subs: ['Signal Relays', 'Power Relays', 'Solid State Relays'] },
  { id: 'res', label: 'Resistors', subs: ['Chip Resistors (SMD)', 'Through-Hole', 'Potentiometers'] },
  { id: 'rf', label: 'RF & Radio', subs: ['RF Amplifiers', 'Antennas', 'RF Switches'] },
  { id: 'sens', label: 'Sensors', subs: ['Temperature', 'IMU / Motion', 'Hall Effect', 'Image Sensors'] },
  { id: 'sw', label: 'Switches', subs: ['Slide Switches', 'DIP Switches', 'Rotary Switches'] },
  { id: 'trans', label: 'Transistors', subs: ['MOSFETs', 'BJTs', 'IGBTs'] },
  { id: 'cn', label: '商品目录', subs: ['常用贴片元件', '国产替代专区'] },
  {
    id: 'others',
    label: 'Others',
    subs: [
      'Allocated Consumables',
      'Failure to provide specific...',
      'Lack of specifications',
      'New Arrivals',
      'New Quadratic Unclassifi...',
      'No specification for star m...',
      'Uncategorized'
    ]
  }
];

const TYPES = ['Symbol', 'Footprint', 'Spice Symbol', 'SCH Module', 'PCB Module', '3D Model'] as const;

function ChipIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 18 18" fill="none" stroke="#2563eb" strokeWidth="1.25" style={{ flexShrink: 0 }} aria-hidden="true">
      <rect x="4.5" y="4.5" width="9" height="9" rx="1" />
      <path d="M7 2v2.5M11 2v2.5M7 13.5V16M11 13.5V16M2 7h2.5M2 11h2.5M13.5 7H16M13.5 11H16" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="#1d6ce0" style={{ flexShrink: 0 }} aria-hidden="true">
      <path d="M9 1.5L3 4v4.6c0 3.7 2.55 7.1 6 7.9 3.45-.8 6-4.2 6-7.9V4L9 1.5z" />
      <path d="M6.3 9.1l1.8 1.8 3.6-3.7" stroke="#ffffff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="#262626" strokeWidth="1.35" style={{ flexShrink: 0 }} aria-hidden="true">
      <circle cx="7.2" cy="14.2" r="1.2" fill="#262626" stroke="none" />
      <circle cx="13.2" cy="14.2" r="1.2" fill="#262626" stroke="none" />
      <path d="M2.5 3.5h2.2l1.6 7.8h7.5l1.4-5.4H5.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function PcbLibraryModal({
  open,
  onClose,
  onPlacePart,
  onToast
}: PcbLibraryModalProps) {
  const [mode, setMode] = useState<'min' | 'max'>('min');
  const [minTab, setMinTab] = useState<'search' | 'select'>('search');
  const [activeType, setActiveType] = useState<string>('Symbol');
  const [keywords, setKeywords] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [expandedCatId, setExpandedCatId] = useState<string>('others');
  const [selectedSub, setSelectedSub] = useState<string>('');
  const [hoveredPart, setHoveredPart] = useState<{ part: EasyEdaLibraryPart; x: number; y: number } | null>(null);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});
  const [minScroll, setMinScroll] = useState({ top: 0, height: 300 });
  const [maxScroll, setMaxScroll] = useState({ top: 0, height: 420 });
  const [treeScroll, setTreeScroll] = useState({ top: 0, height: 420 });
  const selectionDraft = useDialogDraft<string | null>(open, null);
  const selectedId = selectionDraft.value;
  const setSelectedId = (id: string | null) => { selectionDraft.update(id); };
  const cancel = () => { selectionDraft.discard(); onClose(); };

  const activeCategory = useMemo(
    () => CATEGORIES.find((c) => c.id === expandedCatId) ?? null,
    [expandedCatId]
  );

  const visibleCategories = useMemo(() => {
    const q = catFilter.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) => c.label.toLowerCase().includes(q) || c.subs.some((s) => s.toLowerCase().includes(q))
    );
  }, [catFilter]);
  const treeRows = useMemo(() => {
    const rows: Array<{ key: string; label: string; id: string; sub?: string }> = [];
    for (const cat of visibleCategories) {
      rows.push({ key: `cat:${cat.id}`, label: cat.label, id: cat.id });
      if (expandedCatId === cat.id) for (const sub of cat.subs) rows.push({ key: `sub:${cat.id}:${sub}`, label: sub, id: cat.id, sub });
    }
    return rows;
  }, [visibleCategories, expandedCatId]);
  const treeWindow = computeVirtualWindow({
    itemCount: treeRows.length,
    rowHeight: LIB_TREE_ROW_HEIGHT,
    viewportHeight: treeScroll.height,
    scrollTop: treeScroll.top,
    overscan: 6
  });

  const debouncedKeywords = useDebouncedValue(keywords, 150);
  const filteredParts = useMemo(() => LIBRARY_PART_INDEX.search(debouncedKeywords), [debouncedKeywords]);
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
    () => LIBRARY_PARTS.find((p) => p.id === selectedId) ?? null,
    [selectedId]
  );

  const cardRef = useRef<HTMLDivElement | null>(null);
  /* The min-mode panel floats over the canvas (non-modal); only max mode traps focus and locks scroll. */
  useDialogA11y(cardRef, onClose, open && mode === 'max');
  useModalScrollLock(open && mode === 'max');

  if (!open) return null;

  const toast = (m: string) => onToast && onToast(m);

  // ---------------- MIN MODE (Floating Left EasyEDA Library Panel) ----------------
  if (mode === 'min') {
    return (
      <div
        ref={cardRef}
        role="dialog"
        aria-label="Library"
        style={{
          position: 'fixed',
          top: 96,
          left: 64,
          width: 344,
          height: 580,
          maxHeight: 'calc(100vh - 116px)',
          background: '#ffffff',
          color: '#262626',
          border: '1px solid #b8b8b8',
          borderRadius: 5,
          boxShadow: '0 10px 30px rgba(0,0,0,0.34)',
          zIndex: 1240,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontSize: 12.5
        }}
      >
        {/* Title Bar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '6px 10px', background: '#f5f5f5', borderBottom: '1px solid #dcdcdc', flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#595959', fontWeight: 500 }}>
            <span aria-hidden="true">🔍</span>
            <span>Library</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setMode('max')}
              style={{
                padding: '2px 7px', border: '1px solid #b5c7e8', borderRadius: 2,
                background: '#ffffff', color: '#3b82f6', fontSize: 12, fontWeight: 500, cursor: 'pointer'
              }}
            >
              MAX
            </button>
            <button
              type="button"
              aria-label="Close Library"
              onClick={cancel}
              style={{ border: 'none', background: 'transparent', color: '#666666', fontSize: 16, cursor: 'pointer', lineHeight: 1 }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Search | Select Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid #d4d4d4', flexShrink: 0 }}>
          {(['search', 'select'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMinTab(tab)}
              style={{
                padding: '7px 0',
                border: 'none',
                borderRight: tab === 'search' ? '1px solid #d4d4d4' : 'none',
                background: minTab === tab ? '#ffffff' : '#dddddd',
                color: '#262626',
                fontSize: 12.5,
                cursor: 'pointer'
              }}
            >
              {tab === 'search' ? 'Search' : 'Select'}
            </button>
          ))}
        </div>

        {/* Search Input + Dropdown Filters */}
        <div style={{ padding: '12px 12px 10px', display: 'flex', flexDirection: 'column', gap: 10, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid #cfcfcf', paddingBottom: 4 }}>
            <input
              type="text"
              aria-label="Library search keywords"
              placeholder="Keywords at least 3 characters"
              value={keywords}
              onChange={(e: { target: { value: string } }) => setKeywords(e.target.value)}
              style={{
                flex: 1, border: 'none', outline: 'none', fontSize: 12.5,
                background: 'transparent', color: '#262626'
              }}
            />
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="#262626" strokeWidth="1.6" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.2 13.2l3.8 3.8" strokeLinecap="round" />
            </svg>
          </div>

          <label style={{ display: 'grid', gridTemplateColumns: '64px 1fr', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#434343' }}>Types</span>
            <select
              aria-label="Library part type"
              value={activeType}
              onChange={(e: { target: { value: string } }) => setActiveType(e.target.value)}
              style={{
                height: 30, padding: '0 8px', border: '1px solid #cccccc', borderRadius: 3,
                background: '#ffffff', color: '#1f2329', fontSize: 12.5
              }}
            >
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>

        {/* Title(PartNO) | Footprint Table */}
        <div
          style={{ flex: 1, minHeight: 0, overflowY: 'auto', borderTop: '1px solid #cfcfcf', borderBottom: '1px solid #d4d4d4' }}
          onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
            const el = e.currentTarget;
            setMinScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: 12 }}>
            <thead style={{ position: 'sticky', top: 0, background: '#ededed', zIndex: 2 }}>
              <tr>
                <th style={{ width: '50%', padding: '6px 8px', textAlign: 'center', fontWeight: 500, borderRight: '1px solid #d0d0d0', borderBottom: '1px solid #d0d0d0' }}>
                  Title(PartNO)
                </th>
                <th style={{ width: '50%', padding: '6px 8px', textAlign: 'center', fontWeight: 500, borderBottom: '1px solid #d0d0d0' }}>
                  Footprint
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
                const isSel = selectedId === p.id;
                if (row.sub) {
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setSelectedId(p.id)}
                      onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                      style={{
                        cursor: 'pointer',
                        height: LIB_ROW_HEIGHT,
                        background: isSel ? '#f0f6ff' : '#ffffff',
                        borderBottom: '1px solid #ebebeb'
                      }}
                    >
                      <td style={{ padding: '5px 6px 5px 22px', borderRight: '1px solid #ebebeb', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <ChipIcon />
                          <span>{row.sub}</span>
                        </span>
                      </td>
                      <td style={{ padding: '5px 6px' }} />
                    </tr>
                  );
                }
                return (
                  <tr
                    key={row.key}
                    onClick={() => setSelectedId(p.id)}
                    onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                    style={{
                      cursor: 'pointer',
                      height: LIB_ROW_HEIGHT,
                      background: isSel ? '#e6f0ff' : '#ffffff',
                      borderBottom: '1px solid #ebebeb'
                    }}
                  >
                    <td style={{ padding: '6px 6px', borderRight: '1px solid #ebebeb', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: '100%' }}>
                        <ChipIcon />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.partNo}</span>
                      </span>
                    </td>
                    <td style={{ padding: '6px 6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#333333' }}>
                      {p.footprint}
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

        {/* MIN Preview / Place Footer */}
        <div style={{
          height: 68, padding: '6px 10px', background: '#ffffff',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0
        }}>
          {selectedPart ? (
            <>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {selectedPart.partNo}
                </div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>
                  {selectedPart.value} · {selectedPart.footprint}
                </div>
              </div>
              <button
                type="button"
                onClick={() => { if (selectedPart) { selectionDraft.commit(); onPlacePart(selectedPart); onClose(); } }}
                style={{
                  padding: '5px 14px', borderRadius: 3, border: 'none',
                  background: '#4d88ff', color: '#ffffff', fontWeight: 500, cursor: 'pointer', fontSize: 12
                }}
              >
                Place
              </button>
            </>
          ) : (
            <span style={{ fontSize: 11, color: '#9ca3af' }}>Click a component or double-click to place</span>
          )}
        </div>
      </div>
    );
  }

  // ---------------- MAX MODE (Full EasyEDA Component Library Browser) ----------------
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
        background: 'rgba(0,0,0,0.42)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) cancel(); }}
    >
      <div
        style={{
          width: 'min(1180px, 96vw)',
          height: 'min(670px, 90vh)',
          background: '#ffffff',
          color: '#262626',
          border: '1px solid #b8b8b8',
          borderRadius: 4,
          boxShadow: '0 20px 56px rgba(0,0,0,0.42)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          fontSize: 12.5
        }}
      >
        {/* Top Title Bar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '6px 12px', background: '#f5f5f5', borderBottom: '1px solid #dedede', flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#595959' }}>
            <span aria-hidden="true">🔍</span>
            <span>Library</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => { setHoveredPart(null); setMode('min'); }}
              style={{
                padding: '2px 8px', border: '1px solid #b5c7e8', borderRadius: 2,
                background: '#ffffff', color: '#3b82f6', fontSize: 12, cursor: 'pointer'
              }}
            >
              MIN
            </button>
            <button
              type="button"
              aria-label="Close Library"
              onClick={cancel}
              style={{ border: 'none', background: 'transparent', color: '#666666', fontSize: 16, cursor: 'pointer', lineHeight: 1 }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Search Bar + Types Filter Header (Search Engine & Classes removed) */}
        <div style={{ padding: '10px 14px 8px', display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
          {/* Row 1: Keyword Search */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ flex: 1, maxWidth: 520, display: 'flex', alignItems: 'center', borderBottom: '1px solid #cfcfcf', paddingBottom: 3 }}>
              <input
                type="text"
                aria-label="Library search keywords"
                placeholder="Keywords at least 3 characters"
                value={keywords}
                onChange={(e: { target: { value: string } }) => setKeywords(e.target.value)}
                style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, color: '#262626', background: 'transparent' }}
              />
              <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="#1f2329" strokeWidth="1.6" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13.2 13.2l3.8 3.8" strokeLinecap="round" />
              </svg>
            </div>
          </div>

          {/* Row 2: Types */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 64, color: '#9ca3af', fontSize: 12 }}>Types</span>
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveType(t)}
                style={{
                  padding: '4px 10px', borderRadius: 2, cursor: 'pointer', fontSize: 12.5,
                  border: activeType === t ? '1px solid #cfcfcf' : '1px solid transparent',
                  background: '#ffffff',
                  color: activeType === t || t === 'Spice Symbol' ? '#3b82f6' : '#262626'
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Main 3-Pane Split Body */}
        <div style={{
          flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '215px 1fr 145px',
          margin: '0 14px', border: '1px solid #d4d4d4', overflow: 'hidden'
        }}>
          {/* Left Accordion Category Tree */}
          <div style={{ borderRight: '1px solid #d4d4d4', display: 'flex', flexDirection: 'column', minHeight: 0, background: '#ffffff' }}>
            <div style={{ padding: 5, borderBottom: '1px solid #ebebeb' }}>
              <input
                type="text"
                aria-label="Filter library categories"
                placeholder="Keyword to Filter"
                value={catFilter}
                onChange={(e: { target: { value: string } }) => setCatFilter(e.target.value)}
                style={{
                  width: '100%', padding: '5px 8px', border: '1px solid #d4d4d4', borderRadius: 2,
                  fontSize: 12, background: '#ffffff', color: '#1f2329', colorScheme: 'light'
                }}
              />
            </div>
            <div
              style={{ flex: 1, overflowY: 'auto', padding: '5px 5px 10px' }}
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
                      onClick={() => setSelectedSub(selectedSub === row.sub ? '' : row.sub as string)}
                      style={{
                        width: '100%', height: LIB_TREE_ROW_HEIGHT, textAlign: 'left', padding: '5px 8px 5px 20px',
                        border: 'none', background: selectedSub === row.sub ? '#eaf2ff' : 'transparent',
                        color: selectedSub === row.sub ? '#1d4ed8' : '#262626', fontSize: 12, cursor: 'pointer',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                      }}
                    >
                      {row.label}
                    </button>
                  );
                }
                const isOpen = expandedCatId === row.id;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => {
                      setExpandedCatId(isOpen ? '' : row.id);
                      setSelectedSub('');
                    }}
                    style={{
                      width: '100%', height: LIB_TREE_ROW_HEIGHT - 4, marginBottom: 4,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '4px 10px', border: isOpen ? '1px solid #4d88ff' : '1px solid #dfdfdf',
                      background: isOpen ? '#4d88ff' : '#ffffff', color: isOpen ? '#ffffff' : '#262626',
                      fontWeight: 700, fontSize: 13, cursor: 'pointer', textAlign: 'left'
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.label}</span>
                    <span style={{ fontSize: 18, fontWeight: 300, lineHeight: 1, color: isOpen ? '#ffffff' : '#a3a3a3', marginLeft: 6 }}>
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                );
              })}
              {trailingSpacerHeight(treeWindow, LIB_TREE_ROW_HEIGHT) > 0 && (
                <div aria-hidden="true" style={{ height: trailingSpacerHeight(treeWindow, LIB_TREE_ROW_HEIGHT) }} />
              )}
            </div>
          </div>

          {/* Center Part Table */}
          <div
            style={{ overflowY: 'auto', minHeight: 0, borderRight: '1px solid #d4d4d4', position: 'relative' }}
            onMouseLeave={() => setHoveredPart(null)}
            onScroll={(e: { currentTarget: { scrollTop: number; clientHeight: number } }) => {
              const el = e.currentTarget;
              setMaxScroll((prev) => (prev.top === el.scrollTop && prev.height === el.clientHeight ? prev : { top: el.scrollTop, height: el.clientHeight }));
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead style={{ position: 'sticky', top: 0, background: 'linear-gradient(180deg, #e5e5e5, #d9d9d9)', zIndex: 2 }}>
                <tr>
                  <th style={{ width: '48%', padding: '7px 10px', textAlign: 'left', fontWeight: 700, borderRight: '1px solid #c6c6c6', borderBottom: '1px solid #c6c6c6' }}>
                    Title(PartNO)
                  </th>
                  <th style={{ width: '52%', padding: '7px 10px', textAlign: 'left', fontWeight: 700, borderBottom: '1px solid #c6c6c6' }}>
                    Footprint
                  </th>
                </tr>
              </thead>
              <tbody>
                {maxWindow.offsetTop > 0 && (
                  <tr aria-hidden="true" style={{ height: maxWindow.offsetTop }}>
                    <td colSpan={2} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
                {partRows.slice(maxWindow.startIndex, maxWindow.endIndex).map((row) => {
                  const p = row.part;
                  const isSel = selectedId === p.id;
                  const isHov = hoveredPart?.part.id === p.id;
                  const isFav = Boolean(favorites[p.id]);
                  if (row.sub) {
                    return (
                      <tr
                        key={row.key}
                        onClick={() => setSelectedId(p.id)}
                        onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                        style={{
                          cursor: 'pointer',
                          height: LIB_ROW_HEIGHT,
                          background: isSel ? '#ecf4ff' : '#ffffff',
                          borderBottom: '1px solid #efefef'
                        }}
                      >
                        <td style={{ padding: '5px 8px 5px 28px', borderRight: '1px solid #f0f0f0' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <ChipIcon />
                            <span>{row.sub}</span>
                          </span>
                        </td>
                        <td style={{ padding: '5px 8px' }} />
                      </tr>
                    );
                  }
                  return (
                    <tr
                      key={row.key}
                      onClick={() => setSelectedId(p.id)}
                      onDoubleClick={() => { selectionDraft.commit(); onPlacePart(p); onClose(); }}
                      onMouseEnter={(e: { currentTarget: HTMLElement }) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setHoveredPart({ part: p, x: r.left + 120, y: r.bottom + 2 });
                      }}
                      style={{
                        cursor: 'pointer',
                        height: LIB_ROW_HEIGHT,
                        background: isSel ? '#dceaff' : isHov ? '#f5f8fc' : '#ffffff',
                        borderBottom: '1px solid #efefef'
                      }}
                    >
                      <td style={{ padding: '6px 8px', borderRight: '1px solid #f0f0f0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <ChipIcon />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.partNo}</span>
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                            {p.smt && (
                              <span style={{
                                fontSize: 9, lineHeight: '11px', padding: '1px 3px',
                                border: '1px solid #60a5fa', borderRadius: 2, color: '#2563eb', fontWeight: 600
                              }}>
                                SMT
                              </span>
                            )}
                            {p.verified && <ShieldIcon />}
                            <CartIcon />
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '6px 8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.footprint}</span>
                          {isHov && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                              <button
                                type="button"
                                aria-label={`Favorite ${p.partNo}`}
                                onClick={(e: { stopPropagation: () => void }) => {
                                  e.stopPropagation();
                                  setFavorites((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                                }}
                                style={{
                                  border: 'none', background: 'transparent', cursor: 'pointer',
                                  color: '#ef4444', fontSize: 15, lineHeight: 1, padding: 0
                                }}
                              >
                                {isFav ? '♥' : '♡'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Report error for ${p.partNo}`}
                                onClick={(e: { stopPropagation: () => void }) => {
                                  e.stopPropagation();
                                  toast(`Reported symbol/footprint check for ${p.partNo}.`);
                                }}
                                style={{
                                  border: 'none', background: 'transparent', cursor: 'pointer',
                                  color: '#eab308', fontSize: 15, lineHeight: 1, padding: 0
                                }}
                              >
                                ⚠
                              </button>
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {trailingSpacerHeight(maxWindow, LIB_ROW_HEIGHT) > 0 && (
                  <tr aria-hidden="true" style={{ height: trailingSpacerHeight(maxWindow, LIB_ROW_HEIGHT) }}>
                    <td colSpan={2} style={{ padding: 0, border: 0 }} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Right Preview Pane */}
          <div style={{ background: '#ffffff', padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {selectedPart ? (
              <>
                <div style={{
                  height: 112, border: '1px solid #e5e7eb', borderRadius: 3, background: '#fafafa',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <svg width="86" height="68" viewBox="0 0 86 68" aria-hidden="true">
                    <rect x="20" y="14" width="46" height="40" fill="#fffbeb" stroke="#991b1b" strokeWidth="1.6" />
                    <line x1="6" y1="24" x2="20" y2="24" stroke="#991b1b" strokeWidth="1.5" />
                    <line x1="6" y1="44" x2="20" y2="44" stroke="#991b1b" strokeWidth="1.5" />
                    <line x1="66" y1="24" x2="80" y2="24" stroke="#991b1b" strokeWidth="1.5" />
                    <line x1="66" y1="44" x2="80" y2="44" stroke="#991b1b" strokeWidth="1.5" />
                    <text x="43" y="37" textAnchor="middle" fontSize="9" fill="#991b1b" fontFamily="monospace">{selectedPart.value.slice(0, 8)}</text>
                  </svg>
                </div>
                <div style={{
                  height: 112, border: '1px solid #e5e7eb', borderRadius: 3, background: '#0a0a0a',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <svg width="86" height="68" viewBox="0 0 86 68" aria-hidden="true">
                    <rect x="18" y="16" width="50" height="36" fill="none" stroke="#eab308" strokeWidth="1.2" />
                    <rect x="10" y="21" width="12" height="8" fill="#ef4444" />
                    <rect x="10" y="39" width="12" height="8" fill="#ef4444" />
                    <rect x="64" y="21" width="12" height="8" fill="#ef4444" />
                    <rect x="64" y="39" width="12" height="8" fill="#ef4444" />
                  </svg>
                </div>
                <div style={{ fontSize: 11, color: '#4b5563', lineHeight: 1.45 }}>
                  <div style={{ fontWeight: 600, color: '#111827', wordBreak: 'break-all' }}>{selectedPart.partNo}</div>
                  <div>{selectedPart.value}</div>
                  <div style={{ color: '#2563eb' }}>{selectedPart.jlcClass}</div>
                  <div>{selectedPart.manufacturer}</div>
                </div>
              </>
            ) : (
              <div style={{ flex: 1 }} />
            )}
          </div>
        </div>

        {/* Breadcrumb */}
        <div style={{ padding: '7px 14px 4px', fontSize: 12, color: '#262626', flexShrink: 0 }}>
          <span>Library &gt; {activeType}</span>
          {activeCategory && (
            <>
              <span> &gt; </span>
              <span style={{ color: '#0000ee' }}>{activeCategory.label}</span>
            </>
          )}
          {selectedSub && <span> &gt; {selectedSub}</span>}
        </div>

        {/* Footer Buttons */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '6px 14px 10px', flexShrink: 0
        }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={() => toast('Apply New Part form opened.')}
              style={{
                padding: '6px 18px', borderRadius: 4, border: 'none',
                background: '#4d88ff', color: '#ffffff', fontSize: 12.5, cursor: 'pointer'
              }}
            >
              Apply New Part
            </button>
            <button
              type="button"
              disabled={!selectedPart}
              onClick={() => selectedPart && toast(`Reported issue on ${selectedPart.partNo}.`)}
              style={{
                padding: '6px 18px', borderRadius: 4, border: 'none',
                background: selectedPart ? '#4d88ff' : '#a9c4fa',
                color: '#ffffff', fontSize: 12.5, cursor: selectedPart ? 'pointer' : 'default'
              }}
            >
              Report Error
            </button>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              disabled={!selectedPart}
              onClick={() => selectedPart && toast(`Editing ${selectedPart.partNo} footprint.`)}
              style={{
                padding: '6px 16px', borderRadius: 4, border: 'none',
                background: selectedPart ? '#4d88ff' : '#a9c4fa',
                color: '#ffffff', fontSize: 12.5, cursor: selectedPart ? 'pointer' : 'default'
              }}
            >
              ✎ Edit
            </button>
            <button
              type="button"
              disabled={!selectedPart}
              onClick={() => { if (selectedPart) { selectionDraft.commit(); onPlacePart(selectedPart); onClose(); } }}
              style={{
                padding: '6px 18px', borderRadius: 4, border: 'none',
                background: selectedPart ? '#4d88ff' : '#a9c4fa',
                color: '#ffffff', fontSize: 12.5, cursor: selectedPart ? 'pointer' : 'default'
              }}
            >
              📍 Place
            </button>
            <button
              type="button"
              onClick={() => toast('More actions: Clone, Favorite, Open LCSC Datasheet.')}
              style={{
                padding: '6px 16px', borderRadius: 4, border: 'none',
                background: '#4d88ff', color: '#ffffff', fontSize: 12.5, cursor: 'pointer'
              }}
            >
              More ▾
            </button>
            <button
              type="button"
              onClick={cancel}
              style={{
                padding: '6px 16px', borderRadius: 4, border: 'none',
                background: '#4d88ff', color: '#ffffff', fontSize: 12.5, cursor: 'pointer'
              }}
            >
              ✕ Cancel
            </button>
          </div>
        </div>
      </div>

      {/* EasyEDA Dark Hover Tooltip Card */}
      {hoveredPart && (
        <div
          role="tooltip"
          style={{
            position: 'fixed',
            left: Math.min(hoveredPart.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 270),
            top: Math.min(hoveredPart.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 130),
            background: '#222222',
            color: '#f5f5f5',
            padding: '7px 10px',
            borderRadius: 4,
            boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
            fontSize: 12,
            lineHeight: 1.48,
            pointerEvents: 'none',
            zIndex: 1320,
            minWidth: 220
          }}
        >
          <div>Title: {hoveredPart.part.partNo}</div>
          <div>Footprint: {hoveredPart.part.footprint}</div>
          <div>Value: {hoveredPart.part.value}</div>
          <div>JLCPCB Part Class: {hoveredPart.part.jlcClass}</div>
          <div>Manufacturer: {hoveredPart.part.manufacturer}</div>
        </div>
      )}
    </div>
  );
}

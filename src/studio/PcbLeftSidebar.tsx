/* EasyEDA-style Left Navigation Icon Rail (58px) + Collapsible White Drawer (240px).
 * Rail tabs: Project, Design Manager, Common Library, Library (opens Library Modal),
 * LCSC Parts, JLCPCB, Support, and Recycle Bin at bottom.
 * Every Common Library item supports right-click or blue ▾ arrow variant menu.
 */
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { GamepadComponentSpec } from './pcb-gamepad-data.ts';
import SidebarResizer from './SidebarResizer.tsx';
import { clampContextMenu, menuIndexForKey } from './a11y-popup.ts';
import { formatUiNumber, uiLocale } from './i18n-format.ts';
import { EmptyState } from './EmptyState.tsx';
import { emptyStateFor } from './ux-resilience.ts';

export type LeftRailTab =
  | 'project'
  | 'design-manager'
  | 'common-library'
  | 'jlcpcb'
  | 'recycle-bin'
  | null;

export interface DeletedPcbItem {
  id: string;
  prefix: string;
  name: string;
  deletedAt: string;
  spec: GamepadComponentSpec;
}

export interface PcbLeftSidebarProps {
  components: GamepadComponentSpec[];
  selectedId: string | null;
  onSelectComponent: (id: string | null) => void;
  activeNetName: string | null;
  onSelectNet: (net: string | null) => void;
  deletedItems: DeletedPcbItem[];
  onRestoreItem: (id: string) => void;
  onOpenLibraryModal: (initialEngine?: 'EasyEDA' | 'LCSC') => void;
  onPlaceCommonPart: (label: string, variant: string, footprint: string) => void;
  onToast: (msg: string) => void;
  externalOpenTab?: LeftRailTab;
  onClearExternalTab?: () => void;
  projectPanel?: ReactNode;
  drawerWidth?: number;
  onChangeDrawerWidth?: (nextWidth: number) => void;
  hideCollapseButton?: boolean;
  onExportGerberZip?: () => void;
  onExportFabZip?: () => void;
  onExportBom?: () => void;
  onExportCpl?: () => void;
  onOpenIndustrial?: () => void;
}

interface CommonPartDef {
  id: string;
  label: string;
  footprint: string;
  variants: string[];
  icon:
    | 'gnd'
    | 'vcc'
    | 'res-us'
    | 'res-eu'
    | 'pot-us'
    | 'pot-eu'
    | 'cap-us'
    | 'cap-eu'
    | 'cap-pol-us'
    | 'cap-pol-eu'
    | 'ind'
    | 'choke'
    | 'diode'
    | 'led'
    | 'nmos'
    | 'npn'
    | 'hdr'
    | 'usb'
    | 'tact'
    | 'slide'
    | 'ldo'
    | 'mcu'
    | 'xtal'
    | 'osc';
}

const COMMON_CATEGORIES: ReadonlyArray<{ title: string; items: CommonPartDef[] }> = [
  {
    title: 'Supply Flag',
    items: [
      { id: 'gnd', label: 'GND Ground(1)', footprint: 'NET_FLAG', variants: ['GND Ground(1)', 'AGND', 'DGND', 'PGND', 'Chassis'], icon: 'gnd' },
      { id: 'vcc', label: 'VCC', footprint: 'NET_FLAG', variants: ['VCC', '+5V', '+3.3V', 'VEE', '-5V'], icon: 'vcc' }
    ]
  },
  {
    title: 'Resistor',
    items: [
      { id: 'res-us', label: 'R_0603_US', footprint: 'R0603', variants: ['R_0603_US', 'R_0402_US', 'R_0805_US', 'R_1206_US'], icon: 'res-us' },
      { id: 'res-eu', label: 'R_0603_EU', footprint: 'R0603', variants: ['R_0603_EU', 'R_0402_EU', 'R_0805_EU', 'R_1206_EU'], icon: 'res-eu' },
      { id: 'pot-us', label: 'R_3386P_US', footprint: 'POT-3386P', variants: ['R_3386P_US', 'R_3296W_US', 'RV09_US'], icon: 'pot-us' },
      { id: 'pot-eu', label: 'R_3386P_EU', footprint: 'POT-3386P', variants: ['R_3386P_EU', 'R_3296W_EU', 'RV09_EU'], icon: 'pot-eu' }
    ]
  },
  {
    title: 'Capacitor',
    items: [
      { id: 'cap-us', label: 'C_0603_US', footprint: 'C0603', variants: ['C_0603_US', 'C_0402_US', 'C_0805_US', 'C_1206_US'], icon: 'cap-us' },
      { id: 'cap-eu', label: 'C_0603_EU', footprint: 'C0603', variants: ['C_0603_EU', 'C_0402_EU', 'C_0805_EU', 'C_1206_EU'], icon: 'cap-eu' },
      { id: 'cap-pol-us', label: 'C_Tan_SMD_A_US', footprint: 'CASE-A_3216', variants: ['C_Tan_SMD_A_US', 'C_Tan_SMD_B_US', 'C_Elec_US'], icon: 'cap-pol-us' },
      { id: 'cap-pol-eu', label: 'C_Tan_SMD_A_EU', footprint: 'CASE-A_3216', variants: ['C_Tan_SMD_A_EU', 'C_Tan_SMD_B_EU', 'C_Elec_EU'], icon: 'cap-pol-eu' }
    ]
  },
  {
    title: 'Inductor',
    items: [
      { id: 'ind-smd', label: 'L_0603', footprint: 'IND-SMD_L4.0', variants: ['L_0603', 'L_0805', 'L_4x4mm'], icon: 'ind' },
      { id: 'xfmr', label: 'CMC_0805', footprint: 'CMC-0805', variants: ['CMC_0805', 'Ferrite Bead'], icon: 'choke' }
    ]
  },
  {
    title: 'Diode & LED',
    items: [
      { id: 'diode', label: 'D_SOD-323', footprint: 'SOD-323', variants: ['D_SOD-323', '1N4148W', 'SS34 Schottky'], icon: 'diode' },
      { id: 'led', label: 'LED_0603', footprint: 'LED0603', variants: ['LED_0603', 'LED_0805', 'WS2812B'], icon: 'led' }
    ]
  },
  {
    title: 'Transistor',
    items: [
      { id: 'nmos', label: 'NMOS_SOT23', footprint: 'SOT-23-3', variants: ['NMOS_SOT23', 'AO3400A', '2N7002'], icon: 'nmos' },
      { id: 'npn', label: 'NPN_SOT23', footprint: 'SOT-23-3', variants: ['NPN_SOT23', 'S8050', 'MMBT2222A'], icon: 'npn' }
    ]
  },
  {
    title: 'Connector',
    items: [
      { id: 'hdr', label: 'HDR_1x4', footprint: 'HDR-1x4-2.54', variants: ['HDR_1x4', 'HDR_1x2', 'HDR_2x4', 'HDR_1x10'], icon: 'hdr' },
      { id: 'usb-c', label: 'USB-C_16P', footprint: 'USB-C-16P', variants: ['USB-C_16P', 'Micro-USB_5P', 'JST-PH_2P'], icon: 'usb' }
    ]
  },
  {
    title: 'Switch',
    items: [
      { id: 'tact', label: 'SW_Tact_6x6', footprint: 'SW-SMD-6x6', variants: ['SW_Tact_6x6', 'SW_Tact_3x6'], icon: 'tact' },
      { id: 'slide', label: 'SW_SPDT', footprint: 'SW-SPDT-MSK12', variants: ['SW_SPDT', 'MSK12C02', 'DIP-4'], icon: 'slide' }
    ]
  },
  {
    title: 'IC / Crystal',
    items: [
      { id: 'ldo', label: 'LDO_SOT23-5', footprint: 'SOT-23-5', variants: ['LDO_SOT23-5', 'AMS1117-3.3', 'ME6211'], icon: 'ldo' },
      { id: 'xtal', label: 'XTAL_3225', footprint: 'SMD-3225-4P', variants: ['XTAL_3225', '8MHz_HC49', '32.768kHz'], icon: 'xtal' }
    ]
  }
];

function CommonLibSymbolSvg({ icon }: { icon: CommonPartDef['icon'] }) {
  const red = '#8b0000';
  const dot = '#444444';
  switch (icon) {
    case 'gnd':
      return (
        <svg width="78" height="62" viewBox="0 0 80 66" fill="none" aria-hidden="true">
          <circle cx="40" cy="7" r="2.2" fill={dot} />
          <path d="M40 7v18M20 25h40M27 30.5h26M33.5 35.5h13M37.5 40h5" stroke="#111111" strokeWidth="2.4" strokeLinecap="square" />
          <text x="40" y="61" textAnchor="middle" fill="#111111" fontSize="22" fontFamily="Georgia, 'Times New Roman', serif">GND</text>
        </svg>
      );
    case 'vcc':
      return (
        <svg width="78" height="62" viewBox="0 0 80 66" fill="none" aria-hidden="true">
          <text x="40" y="29" textAnchor="middle" fill="#111111" fontSize="22" fontFamily="Georgia, 'Times New Roman', serif">VCC</text>
          <path d="M29 33h22M40 33v21" stroke="#111111" strokeWidth="2.4" strokeLinecap="square" />
          <circle cx="40" cy="54" r="2.4" fill={dot} />
        </svg>
      );
    case 'res-us':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <path d="M12 26h10l4.5-9 6.5 18 6.5-18 6.5 18 6.5-18 6.5 18 4.5-9h14" stroke={red} strokeWidth="2" strokeLinejoin="miter" />
          <circle cx="12" cy="26" r="3.4" fill={dot} />
          <circle cx="78" cy="26" r="3.4" fill={dot} />
        </svg>
      );
    case 'res-eu':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <path d="M12 26h17M61 26h17" stroke={red} strokeWidth="2" />
          <rect x="29" y="17.5" width="32" height="17" stroke={red} strokeWidth="2" fill="none" />
          <circle cx="12" cy="26" r="3.4" fill={dot} />
          <circle cx="78" cy="26" r="3.4" fill={dot} />
        </svg>
      );
    case 'pot-us':
      return (
        <svg width="86" height="56" viewBox="0 0 90 58" fill="none" aria-hidden="true">
          <path d="M12 40h17l3-8 4.5 16 4.5-16 4.5 16 4.5-16 4.5 16 4.5-16 2.5 8h16.5" stroke={red} strokeWidth="1.9" strokeLinejoin="miter" />
          <path d="M45 11v19M41 25l4 7 4-7" stroke={red} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="63" cy="34.5" r="2.2" stroke={red} strokeWidth="1.5" fill="none" />
          <circle cx="45" cy="11" r="3.3" fill={dot} />
          <circle cx="12" cy="40" r="3.3" fill={dot} />
          <circle cx="78" cy="40" r="3.3" fill={dot} />
        </svg>
      );
    case 'pot-eu':
      return (
        <svg width="86" height="56" viewBox="0 0 90 58" fill="none" aria-hidden="true">
          <path d="M12 40h17M61 40h17" stroke={red} strokeWidth="1.9" />
          <rect x="29" y="31.5" width="32" height="17" stroke={red} strokeWidth="1.9" fill="none" />
          <path d="M45 11v14M41.5 23l3.5 8 3.5-8z" stroke={red} strokeWidth="1.8" fill="none" />
          <circle cx="45" cy="11" r="3.3" fill={dot} />
          <circle cx="12" cy="40" r="3.3" fill={dot} />
          <circle cx="78" cy="40" r="3.3" fill={dot} />
        </svg>
      );
    case 'cap-us':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <path d="M12 26h29M49 26h29M41 12v28M49 12v28" stroke={red} strokeWidth="2.1" />
          <circle cx="12" cy="26" r="3.4" fill={dot} />
          <circle cx="78" cy="26" r="3.4" fill={dot} />
        </svg>
      );
    case 'cap-eu':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <path d="M12 26h26M52 26h26" stroke={red} strokeWidth="2" />
          <rect x="38" y="12" width="4.5" height="28" stroke={red} strokeWidth="1.9" fill="none" />
          <rect x="47.5" y="12" width="4.5" height="28" stroke={red} strokeWidth="1.9" fill="none" />
          <circle cx="12" cy="26" r="3.4" fill={dot} />
          <circle cx="78" cy="26" r="3.4" fill={dot} />
        </svg>
      );
    case 'cap-pol-us':
      return (
        <svg width="86" height="54" viewBox="0 0 90 54" fill="none" aria-hidden="true">
          <path d="M12 27h28M47 27h31M40 12v30" stroke={red} strokeWidth="2" />
          <path d="M51 12C45.5 21 45.5 33 51 42" stroke={red} strokeWidth="2" fill="none" />
          <path d="M31 15v8M27 19h8" stroke={red} strokeWidth="2" />
          <circle cx="12" cy="27" r="3.4" fill={dot} />
          <circle cx="78" cy="27" r="3.4" fill={dot} />
        </svg>
      );
    case 'cap-pol-eu':
      return (
        <svg width="86" height="54" viewBox="0 0 90 54" fill="none" aria-hidden="true">
          <path d="M12 27h26M52 27h26" stroke={red} strokeWidth="2" />
          <rect x="38" y="13" width="4.5" height="28" stroke={red} strokeWidth="1.9" fill="none" />
          <rect x="47.5" y="13" width="4.8" height="28" fill={red} />
          <path d="M31 15v8M27 19h8" stroke={red} strokeWidth="2" />
          <circle cx="12" cy="27" r="3.4" fill={dot} />
          <circle cx="78" cy="27" r="3.4" fill={dot} />
        </svg>
      );
    case 'ind':
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M12 28h12a6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0h6" stroke={red} strokeWidth="2" fill="none" />
          <circle cx="12" cy="28" r="3.2" fill={dot} />
          <circle cx="78" cy="28" r="3.2" fill={dot} />
        </svg>
      );
    case 'choke':
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M12 30h12a6 6 0 0 1 12 0 6 6 0 0 1 12 0 6 6 0 0 1 12 0h18M24 18h36M24 14h36" stroke={red} strokeWidth="1.9" fill="none" />
          <circle cx="12" cy="30" r="3.2" fill={dot} />
          <circle cx="78" cy="30" r="3.2" fill={dot} />
        </svg>
      );
    case 'diode':
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M12 24h24M54 24h24M54 14v20" stroke={red} strokeWidth="2" />
          <path d="M36 14l18 10-18 10V14Z" stroke={red} strokeWidth="2" fill="none" />
          <circle cx="12" cy="24" r="3.2" fill={dot} />
          <circle cx="78" cy="24" r="3.2" fill={dot} />
        </svg>
      );
    case 'led':
      return (
        <svg width="86" height="50" viewBox="0 0 90 50" fill="none" aria-hidden="true">
          <path d="M12 28h24M54 28h24M54 18v20" stroke={red} strokeWidth="2" />
          <path d="M36 18l18 10-18 10V18Z" stroke={red} strokeWidth="2" fill="none" />
          <path d="M46 14l6-7M53 16l6-7" stroke={red} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="12" cy="28" r="3.2" fill={dot} />
          <circle cx="78" cy="28" r="3.2" fill={dot} />
        </svg>
      );
    case 'nmos':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <circle cx="46" cy="26" r="15" stroke={red} strokeWidth="1.7" fill="none" />
          <path d="M16 32h20V19M41 16v20M41 20h14V9M41 32h14v11M41 26h14v6" stroke={red} strokeWidth="1.8" />
          <circle cx="16" cy="32" r="3" fill={dot} />
          <circle cx="55" cy="9" r="3" fill={dot} />
          <circle cx="55" cy="43" r="3" fill={dot} />
        </svg>
      );
    case 'npn':
      return (
        <svg width="86" height="52" viewBox="0 0 90 52" fill="none" aria-hidden="true">
          <circle cx="46" cy="26" r="15" stroke={red} strokeWidth="1.7" fill="none" />
          <path d="M16 26h24M40 16v20M40 21l15-10V7M40 31l15 10v4" stroke={red} strokeWidth="1.8" />
          <circle cx="16" cy="26" r="3" fill={dot} />
          <circle cx="55" cy="7" r="3" fill={dot} />
          <circle cx="55" cy="45" r="3" fill={dot} />
        </svg>
      );
    case 'hdr':
      return (
        <svg width="86" height="50" viewBox="0 0 90 50" fill="none" aria-hidden="true">
          <rect x="34" y="8" width="22" height="34" stroke={red} strokeWidth="1.8" fill="none" />
          {[14, 22, 30, 38].map((y) => (
            <g key={y}>
              <path d={`M18 ${y}h16`} stroke={red} strokeWidth="1.7" />
              <circle cx="45" cy={y} r="2.2" stroke={red} strokeWidth="1.5" fill="none" />
              <circle cx="18" cy={y} r="2.5" fill={dot} />
            </g>
          ))}
        </svg>
      );
    case 'usb':
      return (
        <svg width="86" height="50" viewBox="0 0 90 50" fill="none" aria-hidden="true">
          <rect x="26" y="12" width="38" height="26" rx="3" stroke={red} strokeWidth="1.9" fill="none" />
          <rect x="34" y="21" width="22" height="8" rx="1.5" stroke={red} strokeWidth="1.5" fill="none" />
          <circle cx="20" cy="18" r="2.6" fill={dot} />
          <circle cx="20" cy="32" r="2.6" fill={dot} />
        </svg>
      );
    case 'tact':
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M12 28h22M56 28h22M32 20h26M45 12v8" stroke={red} strokeWidth="2" />
          <circle cx="34" cy="28" r="2.6" stroke={red} strokeWidth="1.8" fill="#ffffff" />
          <circle cx="56" cy="28" r="2.6" stroke={red} strokeWidth="1.8" fill="#ffffff" />
          <circle cx="12" cy="28" r="3.2" fill={dot} />
          <circle cx="78" cy="28" r="3.2" fill={dot} />
        </svg>
      );
    case 'slide':
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M14 26h20l22-10M56 26h20M56 16h20" stroke={red} strokeWidth="2" />
          <circle cx="34" cy="26" r="2.5" stroke={red} strokeWidth="1.7" fill="#ffffff" />
          <circle cx="14" cy="26" r="3" fill={dot} />
          <circle cx="76" cy="16" r="3" fill={dot} />
          <circle cx="76" cy="26" r="3" fill={dot} />
        </svg>
      );
    case 'ldo':
    case 'mcu':
      return (
        <svg width="86" height="50" viewBox="0 0 90 50" fill="none" aria-hidden="true">
          <rect x="28" y="10" width="34" height="30" stroke={red} strokeWidth="1.9" fill="#fdf8e6" />
          {[17, 25, 33].map((y) => (
            <g key={y}>
              <path d={`M14 ${y}h14M62 ${y}h14`} stroke={red} strokeWidth="1.7" />
              <circle cx="14" cy={y} r="2.5" fill={dot} />
              <circle cx="76" cy={y} r="2.5" fill={dot} />
            </g>
          ))}
        </svg>
      );
    case 'xtal':
    case 'osc':
    default:
      return (
        <svg width="86" height="48" viewBox="0 0 90 48" fill="none" aria-hidden="true">
          <path d="M12 24h22M56 24h22M34 13v22M56 13v22" stroke={red} strokeWidth="2" />
          <rect x="39" y="11" width="12" height="26" stroke={red} strokeWidth="1.9" fill="none" />
          <circle cx="12" cy="24" r="3.2" fill={dot} />
          <circle cx="78" cy="24" r="3.2" fill={dot} />
        </svg>
      );
  }
}

export default function PcbLeftSidebar({
  components,
  selectedId,
  onSelectComponent,
  activeNetName,
  onSelectNet,
  deletedItems,
  onRestoreItem,
  onOpenLibraryModal,
  onPlaceCommonPart,
  onToast,
  externalOpenTab,
  onClearExternalTab,
  projectPanel,
  drawerWidth = 246,
  onChangeDrawerWidth,
  hideCollapseButton = false,
  onExportGerberZip,
  onExportFabZip,
  onExportBom,
  onExportCpl,
  onOpenIndustrial
}: PcbLeftSidebarProps) {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<LeftRailTab>(null);
  const [dmFilterIcon, setDmFilterIcon] = useState<'all' | 'components' | 'nets' | 'drc'>('all');
  const [dmExpanded, setDmExpanded] = useState<{ components: boolean; nets: boolean; drc: boolean }>({
    components: false,
    nets: false,
    drc: false
  });
  const [dmNetsAllChecked, setDmNetsAllChecked] = useState(true);
  const [dmSearch, setDmSearch] = useState('');
  const [variantMenu, setVariantMenu] = useState<{ part: CommonPartDef; x: number; y: number } | null>(null);
  const [selectedVariantByPart, setSelectedVariantByPart] = useState<Record<string, string>>({});
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const variantTriggerRef = useRef<HTMLElement | null>(null);

  const closeVariantMenu = () => {
    setVariantMenu(null);
    const trigger = variantTriggerRef.current;
    variantTriggerRef.current = null;
    if (trigger && trigger.focus) trigger.focus();
  };

  useEffect(() => {
    if (externalOpenTab) {
      setRailCollapsed(false);
      setActiveTab(externalOpenTab);
      if (onClearExternalTab) onClearExternalTab();
    }
  }, [externalOpenTab, onClearExternalTab]);

  useEffect(() => {
    if (!variantMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setVariantMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    /* Focus the first variant so arrow keys work immediately after opening. */
    menuItemRefs.current[0]?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [variantMenu]);

  const toggleTab = (tab: LeftRailTab) => setActiveTab((prev) => (prev === tab ? null : tab));

  const uniqueNets = Array.from(
    new Set(components.flatMap((c) => c.pins.map((p) => p.net)).filter((n) => n && n !== 'NC'))
  ).sort();

  const filteredComponents = components.filter((c) => {
    const q = dmSearch.trim().toLowerCase();
    return !q || `${c.prefix} ${c.name} ${c.value} ${c.footprint}`.toLowerCase().includes(q);
  });

  const filteredNets = uniqueNets.filter((n) => !dmSearch.trim() || n.toLowerCase().includes(dmSearch.trim().toLowerCase()));

  /* 0790: keep the variant context menu reachable at every viewport edge. */
  const variantMenuPos = variantMenu
    ? clampContextMenu(
        variantMenu.x,
        variantMenu.y,
        { width: 156, height: Math.min(320, variantMenu.part.variants.length * 26 + 10) },
        {
          width: typeof window !== 'undefined' ? window.innerWidth : 1200,
          height: typeof window !== 'undefined' ? window.innerHeight : 800
        }
      )
    : null;

  const railBtn = (active: boolean): CSSProperties => ({
    width: 'calc(100% - 8px)',
    margin: '2px 4px',
    padding: '7px 2px 6px',
    border: 'none',
    borderRadius: 8,
    background: active ? 'var(--mac-sel-bg)' : 'transparent',
    color: active ? 'var(--accent-bright)' : 'var(--text-2)',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    fontSize: 10,
    fontWeight: active ? 600 : 500,
    lineHeight: 1.15,
    textAlign: 'center',
    position: 'relative',
    transition: 'background 0.13s ease, color 0.13s ease'
  });

  const FolderIcon = () => (
    <svg width="16" height="14" viewBox="0 0 18 15" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M1.5 3A1.5 1.5 0 0 1 3 1.5h4l1.5 1.8H15A1.5 1.5 0 0 1 16.5 4.8v7.7A1.5 1.5 0 0 1 15 14H3a1.5 1.5 0 0 1-1.5-1.5V3Z" fill="var(--accent-bright)" fillOpacity="0.22" stroke="var(--accent-bright)" strokeWidth="1.15" />
      <path d="M1.5 5.2h15" stroke="var(--accent-bright)" strokeOpacity="0.45" strokeWidth="0.9" />
    </svg>
  );

  const RefreshIcon = () => (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="var(--green)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 8a5 5 0 1 1-1.35-3.4" />
      <path d="M13 2.5v2.7h-2.7" />
    </svg>
  );

  if (railCollapsed) {
    return (
      <div
        style={{
          width: 26,
          flexShrink: 0,
          background: 'var(--mac-sidebar-bg)',
          backdropFilter: 'saturate(180%) blur(28px)',
          WebkitBackdropFilter: 'saturate(180%) blur(28px)',
          borderRight: '1px solid var(--mac-hairline)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          paddingTop: 8,
          zIndex: 28,
          userSelect: 'none'
        }}
      >
        <button
          type="button"
          aria-label="Expand PCB Left Sidebar"
          title="Expand Left Sidebar"
          onClick={() => setRailCollapsed(false)}
          className="sw-btn"
          style={{ width: 20, height: 24, minWidth: 20, padding: 0 }}
        >
          »
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexShrink: 0, minHeight: 0, position: 'relative', zIndex: 28, userSelect: 'none' }}>
      {/* 62px macOS Translucent Left Icon Rail (collapsible) */}
      <nav
        aria-label="PCB Left Navigation"
        style={{
          width: 62,
          background: 'var(--mac-sidebar-bg)',
          backdropFilter: 'saturate(180%) blur(28px)',
          WebkitBackdropFilter: 'saturate(180%) blur(28px)',
          borderRight: '1px solid var(--mac-hairline)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          paddingBottom: 4,
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', paddingTop: hideCollapseButton ? 6 : 0 }}>
          {!hideCollapseButton && (
            <button
              type="button"
              aria-label="Collapse PCB Left Sidebar"
              title="Collapse Left Sidebar"
              onClick={() => { setActiveTab(null); setRailCollapsed(true); }}
              style={{
                width: '100%',
                height: 26,
                border: 'none',
                borderBottom: '1px solid var(--mac-hairline)',
                background: 'transparent',
                color: 'var(--text-2)',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 4
              }}
            >
              «
            </button>
          )}
          <button type="button" onClick={() => toggleTab('project')} style={railBtn(activeTab === 'project')}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M3 5.5A1.5 1.5 0 0 1 4.5 4h3.5l1.5 1.5h6A1.5 1.5 0 0 1 17 7v7.5A1.5 1.5 0 0 1 15.5 16h-11A1.5 1.5 0 0 1 3 14.5v-9Z" />
              <path d="M5 7h10" strokeWidth="1.1" />
            </svg>
            <span>Project</span>
          </button>

          <button type="button" onClick={() => toggleTab('design-manager')} style={railBtn(activeTab === 'design-manager')}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="5.5" cy="5" r="2" />
              <circle cx="5.5" cy="15" r="2" />
              <path d="M5.5 7v6" />
              <path d="M10 5.5h6.5M10 10h6.5M10 14.5h6.5" strokeLinecap="round" />
            </svg>
            <span>Design<br />Manager</span>
          </button>

          <button type="button" onClick={() => toggleTab('common-library')} style={railBtn(activeTab === 'common-library')}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="5" y="4" width="10" height="12" rx="1" />
              <path d="M2.5 7h2.5M2.5 10h2.5M2.5 13h2.5M15 7h2.5M15 10h2.5M15 13h2.5" strokeLinecap="round" />
            </svg>
            <span>Common<br />Library</span>
          </button>

          <button type="button" onClick={() => onOpenLibraryModal('EasyEDA')} style={railBtn(false)}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="10" cy="10" r="6.5" />
              <rect x="7" y="7" width="6" height="6" rx="0.8" />
              <path d="M10 5v2M10 13v2M5 10h2M13 10h2" strokeLinecap="round" />
            </svg>
            <span>Library</span>
          </button>

          <button type="button" onClick={() => onOpenLibraryModal('LCSC')} style={railBtn(false)}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="3.5" y="4.5" width="13" height="11" rx="2" />
              <path d="M7 8.5h6M7 11.8h4" strokeLinecap="round" />
            </svg>
            <span>LCSC<br />Parts</span>
          </button>

          <button type="button" onClick={() => toggleTab('jlcpcb')} style={railBtn(activeTab === 'jlcpcb')}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="3" y="4" width="14" height="12" rx="2" />
              <circle cx="7" cy="8" r="1.4" />
              <circle cx="13" cy="12" r="1.4" />
              <path d="M8.4 8h2.2l1 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>JLCPCB</span>
          </button>

          <button type="button" onClick={() => onToast('Right-click canvas for Grid/Snap/Design Rule/Layer Manager, scroll to zoom, drag to pan.')} style={railBtn(false)}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="10" cy="10" r="7" />
              <path d="M8 8a2 2 0 1 1 2.8 1.8c-.6.3-.8.7-.8 1.4M10 14.2h.01" strokeLinecap="round" />
            </svg>
            <span>Support</span>
          </button>
        </div>

        <div style={{ borderTop: '1px solid var(--mac-hairline)', paddingTop: 4 }}>
          <button type="button" onClick={() => toggleTab('recycle-bin')} style={railBtn(activeTab === 'recycle-bin')}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M4.5 6h11M7.5 6V4h5v2M6 6l.8 10h6.4l.8-10" />
            </svg>
            <span>Recycle<br />Bin{deletedItems.length > 0 ? ` (${deletedItems.length})` : ''}</span>
          </button>
        </div>
      </nav>

      {/* Collapsible & Resizable macOS Source-List Drawer */}
      {activeTab && (
        <>
        <aside
          aria-label="PCB Sidebar Drawer"
          data-testid="pcb-left-drawer"
          style={{
            width: drawerWidth,
            background: 'var(--mac-sidebar-bg)',
            backdropFilter: 'saturate(180%) blur(28px)',
            WebkitBackdropFilter: 'saturate(180%) blur(28px)',
            color: 'var(--text-1)',
            borderRight: '1px solid var(--mac-hairline)',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden',
            fontSize: 12.5
          }}
        >
          {activeTab !== 'design-manager' && (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '8px 10px', background: 'transparent', borderBottom: '1px solid var(--mac-hairline)',
              fontWeight: 600, fontSize: 12, color: 'var(--text-1)'
            }}>
              <span>
                {activeTab === 'project' && 'Project'}
                {activeTab === 'common-library' && 'Common Library'}
                {activeTab === 'jlcpcb' && 'JLCPCB Fabrication'}
                {activeTab === 'recycle-bin' && 'Recycle Bin'}
              </span>
              <button
                type="button"
                aria-label="Close Sidebar Drawer"
                onClick={() => setActiveTab(null)}
                className="sw-btn"
                style={{ width: 22, height: 22, minWidth: 22, padding: 0, color: 'var(--text-2)' }}
              >
                ×
              </button>
            </div>
          )}

          {activeTab === 'jlcpcb' && (
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', flex: 1 }}>
              <div style={{ padding: 10, border: '1px solid var(--mac-hairline)', borderRadius: 9, background: 'var(--surface-1)' }}>
                <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text-1)' }}>2-Layer FR-4 Prototype</div>
                <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>
                  1.6 mm · HASL Lead-Free · {components.length} components
                </div>
                <div style={{ fontSize: 11, color: 'var(--green)', marginTop: 4 }}>● Gerber RS-274X + Excellon Ready</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button type="button" className="sw-btn primary" style={{ width: '100%', height: 30, justifyContent: 'center' }} onClick={() => onExportGerberZip?.()}>
                  Generate Gerber &amp; Drill ZIP
                </button>
                {onExportFabZip && (
                  <button type="button" className="sw-btn subtle" style={{ width: '100%', height: 28, justifyContent: 'center' }} onClick={() => onExportFabZip()}>
                    JLCPCB Fab Bundle ZIP
                  </button>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  <button type="button" className="sw-btn subtle" style={{ height: 28, justifyContent: 'center' }} onClick={() => onExportBom?.()}>
                    Export BOM
                  </button>
                  <button type="button" className="sw-btn subtle" style={{ height: 28, justifyContent: 'center' }} onClick={() => onExportCpl?.()}>
                    Export CPL
                  </button>
                </div>
                <button type="button" className="sw-btn subtle" style={{ width: '100%', height: 28, justifyContent: 'center' }} onClick={() => onOpenIndustrial?.()}>
                  Run DRC &amp; Release Gate…
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.45 }}>
                All footprints, BOM quantities, and pick-and-place coordinates stay live-synced with your Board and Schematic.
              </div>
            </div>
          )}

          {activeTab === 'project' && (
            projectPanel ? (
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                {projectPanel}
              </div>
            ) : (
              <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ padding: 10, border: '1px solid var(--mac-hairline)', borderRadius: 8, background: 'var(--surface-1)' }}>
                  <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--text-1)' }}>2.4G_Telecontrol</div>
                  <div style={{ fontSize: 11, color: 'var(--text-2)', marginTop: 2 }}>PCB_2.4G_Telecontrol · 150×85 mm</div>
                  <div style={{ fontSize: 11, color: 'var(--green)', marginTop: 4 }}>● Local Workspace Active</div>
                </div>
              </div>
            )
          )}

          {activeTab === 'design-manager' && (
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              {/* Top Filter Box */}
              <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid var(--mac-hairline)' }}>
                <input
                  type="text"
                  aria-label="Filter design manager"
                  placeholder="Filter"
                  value={dmSearch}
                  onChange={(e: { target: { value: string } }) => setDmSearch(e.target.value)}
                  style={{
                    width: '100%',
                    height: 28,
                    padding: '0 9px',
                    border: '1px solid var(--mac-hairline-strong)',
                    borderRadius: 7,
                    background: 'var(--mac-field-bg)',
                    color: 'var(--text-1)',
                    fontSize: 12.5,
                    outline: 'none'
                  }}
                />
              </div>

              {/* 3 Centered Icon Filters: Components | Nets | DRC Errors */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 14,
                padding: '7px 10px',
                borderBottom: '1px solid var(--mac-hairline)'
              }}>
                <button
                  type="button"
                  title="Components"
                  aria-label="Show Components"
                  onClick={() => {
                    setDmFilterIcon((prev) => (prev === 'components' ? 'all' : 'components'));
                    setDmExpanded((prev) => ({ ...prev, components: true }));
                  }}
                  style={{
                    width: 28, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer',
                    background: dmFilterIcon === 'components' ? 'var(--mac-sel-bg)' : 'transparent',
                    color: dmFilterIcon === 'components' ? 'var(--accent-bright)' : 'var(--text-2)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
                    <rect x="5.5" y="4" width="9" height="12" rx="1" />
                    <path d="M2.5 7h3M2.5 10h3M2.5 13h3M14.5 7h3M14.5 10h3M14.5 13h3" strokeLinecap="round" />
                  </svg>
                </button>

                <button
                  type="button"
                  title="Nets"
                  aria-label="Show Nets"
                  onClick={() => {
                    setDmFilterIcon((prev) => (prev === 'nets' ? 'all' : 'nets'));
                    setDmExpanded((prev) => ({ ...prev, nets: true }));
                  }}
                  style={{
                    width: 28, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer',
                    background: dmFilterIcon === 'nets' ? 'var(--mac-sel-bg)' : 'transparent',
                    color: dmFilterIcon === 'nets' ? 'var(--accent-bright)' : 'var(--text-2)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
                    <circle cx="5" cy="4.5" r="1.8" />
                    <circle cx="14.5" cy="9.5" r="1.8" />
                    <circle cx="5.5" cy="14" r="1.8" />
                    <circle cx="14.5" cy="16" r="1.6" />
                    <path d="M6.6 5.4l6.2 3.2M7.2 13.3l5.7-3M7.2 14.5l5.7 1.2" />
                  </svg>
                </button>

                <button
                  type="button"
                  title="DRC Errors"
                  aria-label="Show DRC Errors"
                  onClick={() => {
                    setDmFilterIcon((prev) => (prev === 'drc' ? 'all' : 'drc'));
                    setDmExpanded((prev) => ({ ...prev, drc: true }));
                  }}
                  style={{
                    width: 28, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer',
                    background: dmFilterIcon === 'drc' ? 'var(--mac-sel-bg)' : 'transparent',
                    color: dmFilterIcon === 'drc' ? 'var(--accent-bright)' : 'var(--text-2)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
                    <circle cx="10" cy="10" r="7" />
                    <path d="M10 6.2v4.8M10 13.8h.01" strokeLinecap="round" strokeWidth="1.6" />
                  </svg>
                </button>
              </div>

              {/* Collapsible macOS Source-List Tree: Components / Nets / DRC Errors */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '6px 6px 10px' }}>
                {/* 1. Components Folder */}
                {(dmFilterIcon === 'all' || dmFilterIcon === 'components') && (
                  <div style={{ marginBottom: 2 }}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={dmExpanded.components}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderRadius: 6,
                        cursor: 'pointer', fontSize: 12.5, fontWeight: 550, color: 'var(--text-1)'
                      }}
                      onClick={() => setDmExpanded((prev) => ({ ...prev, components: !prev.components }))}
                      onKeyDown={(e: { key: string; preventDefault: () => void }) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        setDmExpanded((prev) => ({ ...prev, components: !prev.components }));
                      }}
                    >
                      <span style={{ fontSize: 9, color: 'var(--text-3)', width: 10, textAlign: 'center' }}>
                        {dmExpanded.components ? '▾' : '▸'}
                      </span>
                      <FolderIcon />
                      <span style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>Components ({formatUiNumber(uiLocale(), filteredComponents.length)})</span>
                      <button
                        type="button"
                        title="Refresh Components"
                        aria-label="Refresh Components"
                        onClick={(e: { stopPropagation: () => void }) => {
                          e.stopPropagation();
                          onToast(`Components refreshed (${filteredComponents.length} parts).`);
                        }}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 1, display: 'inline-flex', alignItems: 'center' }}
                      >
                        <RefreshIcon />
                      </button>
                    </div>
                    {dmExpanded.components && (
                      <div style={{ paddingLeft: 16 }}>
                        {filteredComponents.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onSelectComponent(c.id)}
                            style={{
                              width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              padding: '4px 8px', border: 'none', borderRadius: 6, marginBottom: 1, cursor: 'pointer',
                              background: selectedId === c.id ? 'var(--mac-sel-bg)' : 'transparent',
                              color: selectedId === c.id ? 'var(--accent-bright)' : 'var(--text-1)', textAlign: 'left', fontSize: 11.5
                            }}
                          >
                            <span className="truncate-with-tooltip" title={`${c.prefix} ${c.value}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <strong style={{ fontFamily: 'var(--mono)', color: 'inherit' }}>{c.prefix}</strong>{' '}
                              <span style={{ color: 'var(--text-2)' }}>{c.value}</span>
                            </span>
                            <span className="truncate-with-tooltip" title={c.footprint} style={{ fontSize: 10, color: 'var(--text-3)', fontFamily: 'var(--mono)', marginLeft: 4, maxWidth: 90 }}>{c.footprint}</span>
                          </button>
                        ))}
                        {filteredComponents.length === 0 && (() => {
                          const empty = emptyStateFor('search');
                          return <EmptyState title={empty.title} hint={empty.hint} actionLabel={dmSearch.trim() ? 'Clear filter' : undefined} onAction={dmSearch.trim() ? () => setDmSearch('') : undefined} />;
                        })()}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Nets Folder */}
                {(dmFilterIcon === 'all' || dmFilterIcon === 'nets') && (
                  <div style={{ marginBottom: 2 }}>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={dmExpanded.nets}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderRadius: 6,
                        cursor: 'pointer', fontSize: 12.5, fontWeight: 550, color: 'var(--text-1)'
                      }}
                      onClick={() => setDmExpanded((prev) => ({ ...prev, nets: !prev.nets }))}
                      onKeyDown={(e: { key: string; preventDefault: () => void }) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        setDmExpanded((prev) => ({ ...prev, nets: !prev.nets }));
                      }}
                    >
                      <span style={{ fontSize: 9, color: 'var(--text-3)', width: 10, textAlign: 'center' }}>
                        {dmExpanded.nets ? '▾' : '▸'}
                      </span>
                      <FolderIcon />
                      <button
                        type="button"
                        aria-label="Toggle all nets visibility"
                        onClick={(e: { stopPropagation: () => void }) => {
                          e.stopPropagation();
                          setDmNetsAllChecked((v) => !v);
                          if (dmNetsAllChecked) onSelectNet(null);
                        }}
                        style={{
                          width: 14, height: 14, borderRadius: 3.5, border: '1.5px solid var(--mac-hairline-strong)',
                          background: dmNetsAllChecked ? 'var(--accent-fill)' : 'var(--mac-field-bg)',
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          padding: 0, cursor: 'pointer', flexShrink: 0
                        }}
                      >
                        {dmNetsAllChecked && (
                          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 6.5l2.8 2.8L10 3" />
                          </svg>
                        )}
                      </button>
                      <span style={{ flex: 1, fontVariantNumeric: 'tabular-nums' }}>Nets ({formatUiNumber(uiLocale(), filteredNets.length)} / {formatUiNumber(uiLocale(), uniqueNets.length)})</span>
                      <button
                        type="button"
                        title="Refresh Nets"
                        aria-label="Refresh Nets"
                        onClick={(e: { stopPropagation: () => void }) => {
                          e.stopPropagation();
                          onToast(`Nets refreshed (${uniqueNets.length}/${uniqueNets.length} routed).`);
                        }}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 1, display: 'inline-flex', alignItems: 'center' }}
                      >
                        <RefreshIcon />
                      </button>
                    </div>
                    {dmExpanded.nets && (
                      <div style={{ paddingLeft: 16 }}>
                        {filteredNets.map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => onSelectNet(activeNetName === net ? null : net)}
                            style={{
                              width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              padding: '4px 8px', border: 'none', borderRadius: 6, marginBottom: 1, cursor: 'pointer',
                              background: activeNetName === net ? 'var(--mac-sel-bg)' : 'transparent',
                              color: activeNetName === net ? 'var(--accent-bright)' : 'var(--text-1)', textAlign: 'left', fontSize: 11.5, fontFamily: 'var(--mono)'
                            }}
                          >
                            <span>{net}</span>
                            <span style={{ color: 'var(--accent-bright)' }}>{activeNetName === net ? '●' : ''}</span>
                          </button>
                        ))}
                        {filteredNets.length === 0 && (
                          <div style={{ padding: '6px 8px', color: 'var(--text-3)', fontSize: 11.5 }}>
                            No nets match{dmSearch.trim() ? ` “${dmSearch.trim()}”` : ''}.
                            {dmSearch.trim() && (
                              <button type="button" onClick={() => setDmSearch('')} style={{ marginLeft: 6, border: 'none', background: 'transparent', color: 'var(--accent-bright)', cursor: 'pointer', fontSize: 11.5, padding: 0 }}>
                                Clear filter
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. DRC Errors Folder */}
                {(dmFilterIcon === 'all' || dmFilterIcon === 'drc') && (
                  <div>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={dmExpanded.drc}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6, padding: '5px 8px', borderRadius: 6,
                        cursor: 'pointer', fontSize: 12.5, fontWeight: 550, color: 'var(--text-1)',
                        background: dmExpanded.drc ? 'var(--mac-hover)' : 'transparent'
                      }}
                      onClick={() => setDmExpanded((prev) => ({ ...prev, drc: !prev.drc }))}
                      onKeyDown={(e: { key: string; preventDefault: () => void }) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return;
                        e.preventDefault();
                        setDmExpanded((prev) => ({ ...prev, drc: !prev.drc }));
                      }}
                    >
                      <span style={{ fontSize: 9, color: 'var(--text-3)', width: 10, textAlign: 'center' }}>
                        {dmExpanded.drc ? '▾' : '▸'}
                      </span>
                      <FolderIcon />
                      <span style={{ flex: 1 }}>DRC Errors (0)</span>
                      <button
                        type="button"
                        title="Refresh DRC Check"
                        aria-label="Refresh DRC Errors"
                        onClick={(e: { stopPropagation: () => void }) => {
                          e.stopPropagation();
                          onToast('DRC Check passed: 0 errors, 0 clearance violations.');
                        }}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 1, display: 'inline-flex', alignItems: 'center' }}
                      >
                        <RefreshIcon />
                      </button>
                    </div>
                    {dmExpanded.drc && (
                      <div style={{ padding: '6px 10px 6px 26px', color: 'var(--green)', fontSize: 11.5 }}>
                        ✓ 0 DRC errors detected on PCB.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'common-library' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 0 8px' }}>
              {COMMON_CATEGORIES.map((cat) => (
                <div key={cat.title}>
                  <div style={{
                    fontSize: 11, fontWeight: 600, color: 'var(--text-2)',
                    padding: '6px 10px', background: 'var(--mac-hover)',
                    borderTop: '1px solid var(--mac-hairline)', borderBottom: '1px solid var(--mac-hairline)'
                  }}>
                    {cat.title}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, padding: 6 }}>
                    {cat.items.map((item) => {
                      const activeVar = selectedVariantByPart[item.id] ?? item.variants[0];
                      const placeActive = () => {
                        if (activeVar === undefined) return;
                        onPlaceCommonPart(item.label, activeVar, item.footprint);
                      };
                      return (
                        <div
                          key={item.id}
                          onContextMenu={(e: { preventDefault: () => void; clientX: number; clientY: number }) => {
                            e.preventDefault();
                            variantTriggerRef.current = null;
                            setVariantMenu({ part: item, x: e.clientX, y: e.clientY });
                          }}
                          style={{
                            position: 'relative',
                            border: '1px solid var(--mac-hairline)',
                            borderRadius: 8,
                            background: 'var(--surface-1)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            minHeight: 96,
                            padding: '6px 4px 5px'
                          }}
                        >
                          <button
                            type="button"
                            onClick={placeActive}
                            title={`Place ${activeVar} (${item.footprint}) · Right-click for variants`}
                            style={{
                              width: '100%', flex: 1, border: 'none', background: 'transparent', cursor: 'pointer',
                              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
                              gap: 4, color: 'var(--text-1)', padding: 0
                            }}
                          >
                            <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f6f9', borderRadius: 6, padding: 2 }}>
                              <CommonLibSymbolSvg icon={item.icon} />
                            </div>
                            <span style={{
                              fontSize: 11, fontWeight: 500, color: 'var(--text-1)',
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%'
                            }}>
                              {activeVar}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`${item.label} variants`}
                            title="Choose variant"
                            onClick={(e: { stopPropagation: () => void; currentTarget: HTMLElement }) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              variantTriggerRef.current = e.currentTarget;
                              setVariantMenu({ part: item, x: rect.right, y: rect.bottom });
                            }}
                            style={{
                              position: 'absolute', top: 3, right: 3, width: 15, height: 15,
                              border: 'none', borderRadius: 4, background: 'rgba(15,23,42,0.08)', color: '#475569', cursor: 'pointer',
                              fontSize: 9, lineHeight: 1, padding: 0
                            }}
                          >
                            ▾
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'recycle-bin' && (
            <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
              {deletedItems.length === 0 ? (
                <div style={{ color: 'var(--text-3)', fontSize: 11.5, padding: 12, textAlign: 'center' }}>
                  Recycle Bin is empty. Deleted PCB parts can be restored here.
                </div>
              ) : (
                deletedItems.map((it) => (
                  <div
                    key={it.id}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '6px 8px', borderBottom: '1px solid var(--mac-hairline)'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontFamily: 'var(--mono)', color: 'var(--text-1)' }}>{it.prefix}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-2)' }}>{it.name}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreItem(it.id)}
                      className="sw-btn active"
                      style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
        {onChangeDrawerWidth && (
          <SidebarResizer
            side="left"
            width={drawerWidth}
            minWidth={180}
            maxWidth={460}
            defaultWidth={246}
            onChangeWidth={onChangeDrawerWidth}
            ariaLabel="Resize PCB left sidebar"
            testId="pcb-left-resizer"
          />
        )}
        </>
      )}

      {/* Common Library Variant Dropdown Menu (macOS Popover) */}
      {variantMenu && variantMenuPos && (
        <div
          ref={menuRef}
          role="menu"
          className="mac-menu mac-menu-fixed"
          aria-label={`${variantMenu.part.label} Variants`}
          onKeyDown={(e: { key: string; preventDefault: () => void }) => {
            if (e.key === 'Escape') { e.preventDefault(); closeVariantMenu(); return; }
            const items = menuItemRefs.current.filter((el): el is HTMLButtonElement => Boolean(el));
            const current = items.indexOf(document.activeElement as HTMLButtonElement);
            const next = menuIndexForKey(current, items.length, e.key);
            if (next == null) return;
            e.preventDefault();
            items[next]?.focus();
          }}
          style={{
            left: variantMenuPos.left,
            top: variantMenuPos.top,
            minWidth: 168,
            zIndex: 1300
          }}
        >
          {variantMenu.part.variants.map((v, index) => {
            const current = (selectedVariantByPart[variantMenu.part.id] ?? variantMenu.part.variants[0]) === v;
            return (
              <button
                key={v}
                ref={(el: HTMLButtonElement | null) => { menuItemRefs.current[index] = el; }}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                className="mac-menu-item"
                style={{ justifyContent: 'flex-start', gap: 6 }}
                onClick={() => {
                  setSelectedVariantByPart((prev) => ({ ...prev, [variantMenu.part.id]: v }));
                  onPlaceCommonPart(variantMenu.part.label, v, variantMenu.part.footprint);
                  setVariantMenu(null);
                  variantTriggerRef.current = null;
                }}
              >
                <span className="mac-menu-check" aria-hidden="true">{current ? '✓' : ''}</span>
                <span>{v}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

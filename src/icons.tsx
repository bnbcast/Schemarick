/* Crisp 16x16 SF-Symbols-inspired vector icon system for Schemarick.
   Uniform 1.55px stroke weight, rounded caps & joins, zero unicode/emoji glyphs. */
import type { CSSProperties, ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  home: <path d="M2.2 7.4 8 2.4l5.8 5M3.8 6.4v6.7c0 .5.4.9.9.9h2.2v-3.4h2.2V14h2.2c.5 0 .9-.4.9-.9V6.4" />,
  search: <><circle cx="7.2" cy="7.2" r="4.6" /><path d="m10.7 10.7 3.1 3.1" /></>,
  studio: <><path d="M1.8 9.2h2.4l1.6-4.4 2.4 6.6 1.8-4.4 1.4 2.2h2.8" /><circle cx="1.8" cy="9.2" r="1" fill="currentColor" stroke="none" /><circle cx="14.2" cy="9.2" r="1" fill="currentColor" stroke="none" /></>,
  learn: <><path d="M1.8 6.2 8 3l6.2 3.2L8 9.4 1.8 6.2Z" /><path d="M4.2 7.6v3.7c0 1 1.7 1.9 3.8 1.9s3.8-.9 3.8-1.9V7.6M14.2 6.4v4.4" /></>,
  projects: <><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" /><circle cx="5.6" cy="5.6" r="1.2" /><circle cx="10.4" cy="10.4" r="1.2" /><path d="M6.8 5.6h2.4c.7 0 1.2.5 1.2 1.2v2.4M5.6 6.8v3.6h3.6" /></>,
  calc: <><rect x="2.6" y="1.6" width="10.8" height="12.8" rx="2.1" /><rect x="4.8" y="3.7" width="6.4" height="2.6" rx="0.6" fill="currentColor" fillOpacity=".18" /><circle cx="5.5" cy="9.1" r="0.85" fill="currentColor" stroke="none" /><circle cx="8" cy="9.1" r="0.85" fill="currentColor" stroke="none" /><circle cx="10.5" cy="9.1" r="0.85" fill="currentColor" stroke="none" /><circle cx="5.5" cy="11.7" r="0.85" fill="currentColor" stroke="none" /><circle cx="8" cy="11.7" r="0.85" fill="currentColor" stroke="none" /><rect x="9.6" y="10.8" width="1.8" height="1.8" rx="0.45" fill="currentColor" stroke="none" /></>,
  sidebar: <><rect x="1.8" y="2.6" width="12.4" height="10.8" rx="2" /><path d="M6 2.6v10.8" /></>,
  panelLeft: <><rect x="1.8" y="2.6" width="12.4" height="10.8" rx="2" /><path d="M6 2.6v10.8" /><path d="M3.6 5.6h1M3.6 8h1" /></>,
  panelRight: <><rect x="1.8" y="2.6" width="12.4" height="10.8" rx="2" /><path d="M10 2.6v10.8" /><path d="M11.4 5.6h1M11.4 8h1" /></>,
  sun: <><circle cx="8" cy="8" r="3" /><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1" /></>,
  moon: <path d="M13.2 9.9A5.6 5.6 0 0 1 6.1 2.8a5.6 5.6 0 1 0 7.1 7.1Z" />,
  mcu: <><rect x="4.4" y="4.4" width="7.2" height="7.2" rx="1.2" /><rect x="6.6" y="6.6" width="2.8" height="2.8" rx="0.4" fill="currentColor" fillOpacity=".22" /><path d="M6.2 1.8v2.4M9.8 1.8v2.4M6.2 11.8v2.4M9.8 11.8v2.4M1.8 6.2h2.4M1.8 9.8h2.4M11.8 6.2h2.4M11.8 9.8h2.4" /></>,
  sensor: <><circle cx="8" cy="8" r="1.9" fill="currentColor" fillOpacity=".25" /><path d="M4.6 4.6a4.8 4.8 0 0 0 0 6.8M11.4 4.6a4.8 4.8 0 0 1 0 6.8M2.5 2.5a7.8 7.8 0 0 0 0 11M13.5 2.5a7.8 7.8 0 0 1 0 11" /></>,
  actuator: <><rect x="2" y="3" width="12" height="8.4" rx="1.8" /><path d="M5.6 13.6h4.8M8 11.4v2.2M5.2 7.2h5.6M8 5.4v3.6" /></>,
  passive: <path d="M1.4 8h2.2l1.1-2.8 1.6 5.6 1.7-5.6 1.6 5.6 1.1-2.8h3.9" />,
  power: <path d="M9.1 1.6 3.5 8.8h4.2l-.8 5.6 5.6-7.2H8.3l.8-5.6Z" fill="currentColor" fillOpacity=".2" />,
  play: <path d="M4.5 3.1 12.8 8l-8.3 4.9V3.1Z" fill="currentColor" strokeLinejoin="round" />,
  pause: <><rect x="4" y="3" width="2.8" height="10" rx="0.8" fill="currentColor" stroke="none" /><rect x="9.2" y="3" width="2.8" height="10" rx="0.8" fill="currentColor" stroke="none" /></>,
  stop: <rect x="3.5" y="3.5" width="9" height="9" rx="1.6" fill="currentColor" stroke="none" />,
  step: <><path d="M3.5 3.4 9.5 8l-6 4.6V3.4Z" fill="currentColor" /><path d="M12 3.4v9.2" /></>,
  pointer: <path d="M3.6 2.2 12.6 8.3l-4.2.9-2.2 4.3-2.6-11.3Z" fill="currentColor" fillOpacity=".15" />,
  hand: <path d="M6.2 8.2V3.6a.9.9 0 0 1 1.8 0v3.6m0-3.2V2.9a.9.9 0 0 1 1.8 0v4.3m0-3.3a.9.9 0 0 1 1.8 0v3.8m0-2a.9.9 0 0 1 1.8 0v4.3c0 2.5-1.7 4.2-4.2 4.2H8.3c-1.8 0-3-.9-3.9-2.4L2.9 9.1a.9.9 0 0 1 1.5-1l1.8 1.7V8.2Z" />,
  holes: <><rect x="2" y="3" width="12" height="10" rx="2" /><circle cx="5.2" cy="6.2" r="0.9" fill="currentColor" stroke="none" /><circle cx="8" cy="6.2" r="0.9" fill="currentColor" stroke="none" /><circle cx="10.8" cy="6.2" r="0.9" fill="currentColor" stroke="none" /><circle cx="5.2" cy="9.8" r="0.9" fill="currentColor" stroke="none" /><circle cx="8" cy="9.8" r="0.9" fill="currentColor" stroke="none" /><circle cx="10.8" cy="9.8" r="0.9" fill="currentColor" stroke="none" /></>,
  undo: <><path d="M5.5 4.2 2.2 7.4l3.3 3.2" /><path d="M2.6 7.4h6.7a4 4 0 1 1 0 8H7.2" transform="translate(0 -1.6)" /></>,
  redo: <><path d="M10.5 4.2 13.8 7.4l-3.3 3.2" /><path d="M13.4 7.4H6.7a4 4 0 1 0 0 8h2.1" transform="translate(0 -1.6)" /></>,
  reset: <><path d="M3 4.2v3.2h3.2" /><path d="M3.4 7.4A5.2 5.2 0 1 1 4.2 11.4" /></>,
  rotate: <><path d="M13 4.2v3.2H9.8" /><path d="M12.6 7.4A5.2 5.2 0 1 0 11.8 11.4" /></>,
  copy: <><rect x="5.4" y="5.4" width="8.4" height="8.4" rx="1.6" /><path d="M10.6 5.4V3.6c0-.8-.6-1.4-1.4-1.4H3.6c-.8 0-1.4.6-1.4 1.4v5.6c0 .8.6 1.4 1.4 1.4h1.8" /></>,
  check: <path d="m3 8.4 3.2 3.3L13.2 4.4" />,
  x: <path d="m4 4 8 8M12 4l-8 8" />,
  trash: <><path d="M2.8 4.4h10.4M6 4.4V3c0-.5.4-.9.9-.9h2.2c.5 0 .9.4.9.9v1.4M4.4 4.4l.7 8.4c.1.7.6 1.2 1.3 1.2h3.2c.7 0 1.2-.5 1.3-1.2l.7-8.4" /></>,
  file: <><path d="M4 2h5.2L12.8 5.6V13c0 .6-.4 1-1 1H4c-.6 0-1-.4-1-1V3c0-.6.4-1 1-1Z" /><path d="M9 2v3.8h3.8" /></>,
  download: <><path d="M8 2.4v7.8M4.8 7.2 8 10.4l3.2-3.2M2.8 13.2h10.4" /></>,
  upload: <><path d="M8 10.4V2.6M4.8 5.8 8 2.6l3.2 3.2M2.8 13.2h10.4" /></>,
  external: <path d="M6.4 3.2h6.4v6.4M12.6 3.4 6.2 9.8M10.4 9.6v2.6c0 .6-.4 1-1 1H3.6c-.6 0-1-.4-1-1V6.4c0-.6.4-1 1-1h2.6" />,
  arrowRight: <path d="M2.8 8h10.4M9 4l4.2 4L9 12" />,
  arrowLeft: <path d="M13.2 8H2.8M7 4 2.8 8 7 12" />,
  chevronRight: <path d="m6 3.5 4.5 4.5L6 12.5" />,
  chevronDown: <path d="m3.5 6 4.5 4.5L12.5 6" />,
  plus: <path d="M8 3.2v9.6M3.2 8h9.6" />,
  minus: <path d="M3.2 8h9.6" />,
  maximize: <path d="M2.6 6V2.6H6M10 2.6h3.4V6M13.4 10v3.4H10M6 13.4H2.6V10" />,
  target: <><circle cx="8" cy="8" r="4.8" /><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" /><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" /></>,
  grid: <><rect x="2.2" y="2.2" width="4.4" height="4.4" rx="0.9" /><rect x="9.4" y="2.2" width="4.4" height="4.4" rx="0.9" /><rect x="2.2" y="9.4" width="4.4" height="4.4" rx="0.9" /><rect x="9.4" y="9.4" width="4.4" height="4.4" rx="0.9" /></>,
  tag: <><path d="M2.4 7.8V3.2c0-.5.4-.8.8-.8h4.6l5.6 5.6a1.1 1.1 0 0 1 0 1.6L9.6 13.4a1.1 1.1 0 0 1-1.6 0L2.4 7.8Z" /><circle cx="5.6" cy="5.6" r="1" fill="currentColor" stroke="none" /></>,
  map: <path d="M2 3.8 6 2.4l4 1.6 4-1.4v9.6l-4 1.4-4-1.6-4 1.4V3.8ZM6 2.4v9.6M10 4v9.6" />,
  help: <><circle cx="8" cy="8" r="6" /><path d="M6.2 6.3a1.9 1.9 0 0 1 3.6.7c0 1.2-1.8 1.5-1.8 2.6" /><circle cx="8" cy="11.7" r="0.8" fill="currentColor" stroke="none" /></>,
  star: <path d="m8 2 1.85 3.75 4.15.6-3 2.93.7 4.12L8 11.45 4.3 13.4l.7-4.12-3-2.93 4.15-.6L8 2Z" fill="currentColor" fillOpacity=".24" />,
  alert: <><path d="M8 2.4 14 13H2L8 2.4Z" /><path d="M8 6.4v3" /><circle cx="8" cy="11.2" r="0.75" fill="currentColor" stroke="none" /></>,
  code: <path d="M5.4 4.4 2 8l3.4 3.6M10.6 4.4 14 8l-3.4 3.6M9.1 3l-2.2 10" />,
  terminal: <><rect x="2" y="2.8" width="12" height="10.4" rx="2" /><path d="m4.8 6.4 2.2 1.8-2.2 1.8M8.4 10h2.8" /></>,
  activity: <path d="M1.6 8.4h2.5l1.6-4.6 2.6 7.8 2-5.2 1.4 2h2.7" />,
  sliders: <><path d="M2.2 4.6h11.6M2.2 8h11.6M2.2 11.4h11.6" /><circle cx="5.4" cy="4.6" r="1.4" fill="var(--bg-window, #14171D)" /><circle cx="10.6" cy="8" r="1.4" fill="var(--bg-window, #14171D)" /><circle cx="6.8" cy="11.4" r="1.4" fill="var(--bg-window, #14171D)" /></>,
  battery: <><rect x="1.8" y="4.6" width="10.8" height="6.8" rx="1.4" /><path d="M14.2 6.8v2.4M4.2 6.8v2.4M6.8 6.8v2.4" /></>,
  clock: <><circle cx="8" cy="8" r="5.8" /><path d="M8 4.6V8l2.4 1.6" /></>,
  send: <path d="M13.8 2.2 7.2 8.8M13.8 2.2 9.4 13.8l-2.2-5-5-2.2 11.6-4.4Z" />,
  share: <><circle cx="11.6" cy="3.6" r="1.8" /><circle cx="4.4" cy="8" r="1.8" /><circle cx="11.6" cy="12.4" r="1.8" /><path d="M6 7.1 10 4.5M6 8.9l4 2.6" /></>,
  spark: <path d="M8 1.8 9.6 6.4 14.2 8 9.6 9.6 8 14.2 6.4 9.6 1.8 8l4.6-1.6L8 1.8Z" fill="currentColor" fillOpacity=".2" />,
  chip: <><rect x="3.5" y="3.5" width="9" height="9" rx="1.6" /><path d="M6 1.6v1.9M10 1.6v1.9M6 12.5v1.9M10 12.5v1.9M1.6 6h1.9M1.6 10h1.9M12.5 6h1.9M12.5 10h1.9" /></>,
  phone: <><rect x="4.6" y="1.6" width="6.8" height="12.8" rx="1.7" /><path d="M7.2 12.4h1.6" /></>,
  monitor: <><rect x="1.8" y="2.8" width="12.4" height="8.8" rx="1.4" /><path d="M8 11.6v1.6M5.2 13.6h5.6" /></>,
  zoomIn: <><circle cx="7.2" cy="7.2" r="4.6" /><path d="m10.7 10.7 3.1 3.1M7.2 5.2v4M5.2 7.2h4" /></>,
  layers: <path d="M8 2.2 2 5.4 8 8.6l6-3.2L8 2.2ZM2 8.4l6 3.2 6-3.2M2 11.2l6 3.2 6-3.2" />,
  gauge: <><path d="M2.6 11.4a5.8 5.8 0 1 1 10.8 0" /><path d="m8 9.6 2.8-3.4" /><circle cx="8" cy="9.8" r="1.1" fill="currentColor" stroke="none" /></>,
  user: <><circle cx="8" cy="5.4" r="2.7" /><path d="M2.8 13.4c.7-2.6 2.7-4 5.2-4s4.5 1.4 5.2 4" /></>
};

interface IconProps {
  name: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}

export function Icon({ name, size = 15, className = '', style, strokeWidth = 1.55 }: IconProps) {
  const glyph = PATHS[name] || PATHS.chip;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ? 'ic-svg ' + className : 'ic-svg'}
      style={style}
    >
      {glyph}
    </svg>
  );
}

const CAT_META: Record<string, { icon: string; color: string }> = {
  'Microcontrollers': { icon: 'mcu', color: '#0A84FF' },
  'Sensors': { icon: 'sensor', color: '#30D158' },
  'Actuators & Displays': { icon: 'actuator', color: '#BF5AF2' },
  'Passive Components': { icon: 'passive', color: '#FF9F0A' },
  'Power & Modules': { icon: 'power', color: '#FFD60A' },
  'Phones & Computers': { icon: 'phone', color: '#64D2FF' },
  'EDA': { icon: 'chip', color: '#38BDF8' }
};

export function catMeta(cat: string): { icon: string; color: string } {
  return CAT_META[cat] || { icon: 'chip', color: '#8A8F98' };
}

export function BrandLogo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" className="ic-svg">
      <path d="M2.2 11.5h2.9l2.1-5.8 3.2 8.8 2.4-6 1.8 3h3.2" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="2.5" cy="11.5" r="1.4" fill="currentColor" />
      <circle cx="17.5" cy="11.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

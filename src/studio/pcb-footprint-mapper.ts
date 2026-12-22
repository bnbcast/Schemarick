// SPDX-License-Identifier: MIT
/* Physical PCB footprint mapper and reverse catalog resolver for bidirectional
 * Board <-> Schematic <-> PCB synchronization.
 * Pure TypeScript, zero React/DOM imports so Node unit suites can exercise it directly.
 */
import type { CircuitInstance, ComponentDef, Netlist, PinDef } from '../types/schemarick.d.ts';
import type { GamepadComponentKind, GamepadComponentSpec, GamepadPinSpec, PcbLayerName } from './pcb-gamepad-data.ts';
import type { ProjectPoint } from './project-store.ts';

export interface PcbPadWorldMm {
  readonly instId: string;
  readonly ref: string;
  readonly pin: string;
  readonly name: string;
  readonly net: string;
  readonly layer: PcbLayerName;
  readonly xMm: number;
  readonly yMm: number;
  readonly wMm: number;
  readonly hMm: number;
  readonly drillMm: number;
}

interface CatalogPlacementSeed {
  readonly slug: string;
  readonly prefix: string;
  readonly params: Record<string, unknown>;
}

const BREADBOARD_SLUGS = new Set([
  'breadboard',
  'breadboard-full',
  'breadboard-half',
  'breadboard-mini',
  'solderless-breadboard'
]);

/** Solderless breadboards act as physical prototyping carriers on Board, not soldered PCB footprints. */
export function isBreadboardCarrierSlug(slug: string): boolean {
  const clean = slug.trim().toLowerCase();
  return BREADBOARD_SLUGS.has(clean) || clean.startsWith('breadboard-');
}

function formatEngineeringOhms(ohms: number): string {
  if (!Number.isFinite(ohms) || ohms <= 0) return '1kΩ';
  if (ohms >= 1_000_000) return `${Number((ohms / 1_000_000).toFixed(2))}MΩ`;
  if (ohms >= 1_000) return `${Number((ohms / 1_000).toFixed(2))}kΩ`;
  return `${Math.round(ohms)}Ω`;
}

export function formatEngineeringFarads(farads: number): string {
  if (!Number.isFinite(farads) || farads <= 0) return '100nF';
  if (farads >= 1e-3) return `${Number((farads * 1e3).toFixed(1))}mF`;
  if (farads >= 1e-6) return `${Number((farads * 1e6).toFixed(1))}µF`;
  if (farads >= 1e-9) return `${Number((farads * 1e9).toFixed(1))}nF`;
  return `${Number((farads * 1e12).toFixed(0))}pF`;
}

export function parseEngineeringValueString(raw: string): { ohms?: number; cFarad?: number } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const match = /^([0-9]+(?:\.[0-9]+)?)\s*([pnuµmkMG]?)\s*(Ω|ohm|ohms|F|H|V)?$/i.exec(trimmed);
  if (!match) return {};
  const base = Number(match[1]);
  if (!Number.isFinite(base)) return {};
  const unitPrefix = match[2] ?? '';
  const unitKind = (match[3] ?? '').toLowerCase();
  const multMap: Record<string, number> = {
    p: 1e-12,
    n: 1e-9,
    u: 1e-6,
    'µ': 1e-6,
    m: unitKind === 'f' ? 1e-3 : 1e-3,
    k: 1e3,
    K: 1e3,
    M: 1e6,
    G: 1e9
  };
  const mult = unitPrefix ? (multMap[unitPrefix] ?? 1) : 1;
  if (unitKind === 'f' || /[pnuµ]$/i.test(unitPrefix)) {
    return { cFarad: base * mult };
  }
  return { ohms: base * mult };
}

interface FootprintProfile {
  readonly kind: GamepadComponentKind;
  readonly footprint: string;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly lcsc: string;
  readonly manufacturer: string;
  readonly drillMm?: number;
}

const FOOTPRINT_DIMENSION_OVERRIDES: Readonly<Record<string, { w: number; h: number; drill?: number }>> = {
  'R_0402': { w: 1.4, h: 0.9 },
  'R_0603': { w: 2.2, h: 1.25 },
  'R_0805': { w: 2.8, h: 1.6 },
  'R_1206': { w: 3.8, h: 2.0 },
  'Axial-0.3"': { w: 8.2, h: 2.8, drill: 0.8 },
  'C_0402': { w: 1.4, h: 0.9 },
  'C_0603': { w: 2.2, h: 1.25 },
  'C_0805': { w: 2.8, h: 1.6 },
  'CP_Radial-5mm': { w: 5.4, h: 5.4, drill: 0.8 },
  'LED_0603': { w: 2.2, h: 1.25 },
  'LED_0805': { w: 2.8, h: 1.6 },
  'LED-5mm': { w: 5.4, h: 5.4, drill: 0.8 },
  'SOT-23': { w: 3.2, h: 2.6 },
  'SOT-223': { w: 6.8, h: 6.6 },
  'DIP-8': { w: 9.8, h: 7.8, drill: 0.8 },
  'SOIC-8': { w: 5.4, h: 6.2 },
  'LQFP-48': { w: 9.2, h: 9.2 },
  'SW-Tact-6mm': { w: 6.2, h: 6.2, drill: 0.9 },
  'Pot-RV09': { w: 9.8, h: 11.2, drill: 1.0 },
  'HDR-1x3': { w: 7.8, h: 2.8, drill: 0.9 },
  'HDR-1x4': { w: 10.4, h: 2.8, drill: 0.9 },
  'OLED-SSD1306-4P': { w: 27.4, h: 27.8, drill: 0.9 },
  'HC-SR04-4P': { w: 45.0, h: 20.4, drill: 0.9 },
  'Arduino-Uno-Module': { w: 53.4, h: 38.0, drill: 0.9 },
  'ESP32-DevKit-30P': { w: 28.0, h: 51.0, drill: 0.9 }
};

export const SUPPORTED_PCB_FOOTPRINTS: ReadonlyArray<string> = Object.freeze(Object.keys(FOOTPRINT_DIMENSION_OVERRIDES));

function inferFootprintProfile(inst: CircuitInstance, def: ComponentDef | undefined): FootprintProfile {
  const slug = inst.slug.toLowerCase();
  const beh = (def?.sim?.behavior ?? '').toLowerCase();
  const pinCount = def?.pins.length ?? 2;
  const customFp = typeof inst.params.footprint === 'string' && inst.params.footprint.trim()
    ? inst.params.footprint.trim()
    : null;

  let base: FootprintProfile;
  if (slug.includes('arduino-uno') || slug === 'uno') {
    base = { kind: 'mcu', footprint: 'Arduino-Uno-Module', widthMm: 53.4, heightMm: 38.0, lcsc: 'C112832', manufacturer: 'Arduino', drillMm: 0.9 };
  } else if (slug.includes('esp32') || slug.includes('nodemcu') || slug.includes('pico')) {
    base = { kind: 'mcu', footprint: 'ESP32-DevKit-30P', widthMm: 28.0, heightMm: 51.0, lcsc: 'C701342', manufacturer: 'Espressif', drillMm: 0.9 };
  } else if (beh === 'controller' || slug.includes('stm32') || slug.includes('atmega')) {
    base = { kind: 'mcu', footprint: pinCount > 16 ? 'LQFP-48' : 'DIP-8', widthMm: Math.max(9.2, Math.ceil(pinCount / 2) * 2.54), heightMm: 10.2, lcsc: 'C8734', manufacturer: 'Microchip / ST' };
  } else if (slug.includes('ne555') || (pinCount === 8 && (beh.includes('555') || def?.cat === 'Power & Modules'))) {
    base = { kind: 'mcu', footprint: 'DIP-8', widthMm: 9.8, heightMm: 7.8, lcsc: 'C46749', manufacturer: 'Texas Instruments', drillMm: 0.8 };
  } else if (slug.includes('oled')) {
    base = { kind: 'header', footprint: 'OLED-SSD1306-4P', widthMm: 27.4, heightMm: 27.8, lcsc: 'C91215', manufacturer: 'Solomon Systech', drillMm: 0.9 };
  } else if (slug.includes('hc-sr04') || slug.includes('ultrasonic')) {
    base = { kind: 'header', footprint: 'HC-SR04-4P', widthMm: 45.0, heightMm: 20.4, lcsc: 'C96548', manufacturer: 'Generic', drillMm: 0.9 };
  } else if (slug.includes('joystick')) {
    base = { kind: 'joystick', footprint: 'JOY-ALPS-16x16', widthMm: 16.0, heightMm: 16.0, lcsc: 'C118678', manufacturer: 'ALPS', drillMm: 1.0 };
  } else if (beh === 'potentiometer' || slug.includes('pot')) {
    base = { kind: 'joystick', footprint: 'Pot-RV09', widthMm: 9.8, heightMm: 11.2, lcsc: 'C118912', manufacturer: 'Bourns', drillMm: 1.0 };
  } else if (beh === 'resistor' || slug.includes('resistor') || slug === 'ldr') {
    base = { kind: 'resistor', footprint: 'R_0805', widthMm: 2.8, heightMm: 1.6, lcsc: 'C17414', manufacturer: 'UNI-ROYAL' };
  } else if (beh === 'capacitor' || slug.includes('capacitor')) {
    const cVal = typeof inst.params.cFarad === 'number' ? inst.params.cFarad : 1e-7;
    base = cVal >= 1e-6
      ? { kind: 'capacitor', footprint: 'CP_Radial-5mm', widthMm: 5.4, heightMm: 5.4, lcsc: 'C72088', manufacturer: 'Panasonic', drillMm: 0.8 }
      : { kind: 'capacitor', footprint: 'C_0805', widthMm: 2.8, heightMm: 1.6, lcsc: 'C49678', manufacturer: 'Samsung' };
  } else if (beh === 'led' || slug.includes('led')) {
    base = slug.includes('5mm')
      ? { kind: 'led', footprint: 'LED-5mm', widthMm: 5.4, heightMm: 5.4, lcsc: 'C72043', manufacturer: 'Everlight', drillMm: 0.8 }
      : { kind: 'led', footprint: 'LED_0805', widthMm: 2.8, heightMm: 1.6, lcsc: 'C2286', manufacturer: 'Hubei KENTO' };
  } else if (beh === 'button' || slug.includes('button') || slug.includes('tact')) {
    base = { kind: 'button', footprint: 'SW-Tact-6mm', widthMm: 6.2, heightMm: 6.2, lcsc: 'C318884', manufacturer: 'Korean Hroparts', drillMm: 0.9 };
  } else if (beh === 'switch' || slug.includes('switch')) {
    base = { kind: 'switch', footprint: 'SW-Slide-3P', widthMm: 8.6, heightMm: 4.2, lcsc: 'C431540', manufacturer: 'C&K', drillMm: 0.9 };
  } else if (slug.includes('crystal')) {
    base = { kind: 'crystal', footprint: 'HC-49S', widthMm: 11.2, heightMm: 4.8, lcsc: 'C12674', manufacturer: 'Yangxing Tech', drillMm: 0.8 };
  } else if (slug.includes('ldo') || slug.includes('ams1117') || slug.includes('7805') || beh === 'transistor') {
    base = { kind: 'ldo', footprint: pinCount <= 3 ? 'SOT-23' : 'SOT-223', widthMm: 6.8, heightMm: 6.6, lcsc: 'C6186', manufacturer: 'AMS' };
  } else if (slug.includes('usb')) {
    base = { kind: 'usb', footprint: 'USB-C-16P', widthMm: 9.0, heightMm: 7.4, lcsc: 'C165948', manufacturer: 'Korean Hroparts' };
  } else if (slug.includes('nrf24') || slug.includes('lora') || slug.includes('rf')) {
    base = { kind: 'wireless', footprint: 'NRF24-2x4-HDR', widthMm: 15.2, heightMm: 29.0, lcsc: 'C132450', manufacturer: 'Nordic', drillMm: 0.9 };
  } else {
    const cols = Math.max(2, Math.ceil(pinCount / 2));
    base = {
      kind: pinCount <= 4 ? 'header' : 'mcu',
      footprint: pinCount <= 3 ? 'HDR-1x3' : pinCount === 4 ? 'HDR-1x4' : `MOD-${pinCount}P`,
      widthMm: Math.max(7.6, Number((cols * 2.54 + 2.4).toFixed(1))),
      heightMm: pinCount <= 4 ? 5.6 : 12.8,
      lcsc: 'C124378',
      manufacturer: 'Generic',
      drillMm: 0.9
    };
  }

  if (customFp) {
    const override = FOOTPRINT_DIMENSION_OVERRIDES[customFp];
    return {
      ...base,
      footprint: customFp,
      ...(override ? { widthMm: override.w, heightMm: override.h } : {}),
      ...(override?.drill !== undefined ? { drillMm: override.drill } : {})
    };
  }
  return base;
}

function mapPinElectricalType(pinType: PinDef['type']): GamepadPinSpec['type'] {
  switch (pinType) {
    case 'power': return 'PWR';
    case 'gnd': return 'GND';
    case 'analog-in':
    case 'analog-out': return 'ADC';
    case 'spi':
    case 'i2c':
    case 'uart':
    case 'digital':
    case 'pwm':
    case 'signal':
    case 'passive':
      return 'IO';
  }
}

export function formatInstanceValue(inst: CircuitInstance, def: ComponentDef | undefined): string {
  if (typeof inst.params.pcbValue === 'string' && inst.params.pcbValue.trim()) {
    return inst.params.pcbValue.trim();
  }
  if (typeof inst.params.ohms === 'number') return formatEngineeringOhms(inst.params.ohms);
  if (typeof inst.params.totalOhms === 'number') return formatEngineeringOhms(inst.params.totalOhms);
  if (typeof inst.params.cFarad === 'number') return formatEngineeringFarads(inst.params.cFarad);
  if (typeof inst.params.vf === 'number') return `${inst.params.vf.toFixed(1)}V`;
  return def ? (def.name.split('(')[0]?.trim() || inst.slug) : inst.slug;
}

/** Project one live CircuitInstance into an interactive PCB component specification. */
export function mapInstanceToPcbComponent(
  inst: CircuitInstance,
  def: ComponentDef | undefined,
  pos: ProjectPoint,
  netNameForPin: (instId: string, pinId: string) => string
): GamepadComponentSpec {
  const profile = inferFootprintProfile(inst, def);
  const pinsDef = def?.pins ?? [
    { id: '1', name: '1', type: 'passive' as const },
    { id: '2', name: '2', type: 'passive' as const }
  ];
  const pins: GamepadPinSpec[] = pinsDef.map((p) => {
    const resolvedNet = netNameForPin(inst.id, p.id);
    return {
      pin: p.id,
      name: p.name || p.id,
      net: resolvedNet || 'NC',
      type: mapPinElectricalType(p.type)
    };
  });

  const layer: PcbLayerName = pos.layer ?? (pos.flip ? 'BottomLayer' : 'TopLayer');
  const rawRot = pos.rot ?? inst.rot ?? 0;
  const rotationDeg = ((Math.round(rawRot / 90) * 90) % 360 + 360) % 360;
  const lcsc = typeof inst.params.lcsc === 'string' && inst.params.lcsc.trim() ? inst.params.lcsc.trim() : profile.lcsc;
  const manufacturer = typeof inst.params.manufacturer === 'string' && inst.params.manufacturer.trim()
    ? inst.params.manufacturer.trim()
    : profile.manufacturer;
  const title = def ? (def.name.split('(')[0]?.trim() || def.name) : inst.slug;

  return {
    id: inst.k,
    prefix: inst.k.toUpperCase(),
    name: title,
    kind: profile.kind,
    footprint: profile.footprint,
    layer,
    xMm: Number(pos.x.toFixed(3)),
    yMm: Number(pos.y.toFixed(3)),
    widthMm: profile.widthMm,
    heightMm: profile.heightMm,
    rotationDeg,
    locked: pos.locked === true,
    prefixVisible: pos.prefixVisible !== false,
    nameVisible: pos.nameVisible === true,
    manufacturer,
    lcsc,
    value: formatInstanceValue(inst, def),
    ...(profile.drillMm !== undefined ? { drillMm: profile.drillMm } : {}),
    padCount: Math.max(1, pins.length),
    description: def?.summary ?? `${title} (${profile.footprint})`,
    pins
  };
}

/** Compute world-mm coordinates for every physical pad of a PCB component. */
export function computeComponentPadsMm(comp: GamepadComponentSpec, instId = comp.id): PcbPadWorldMm[] {
  const n = comp.pins.length;
  if (n === 0) return [];
  const rad = (comp.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const mirrorX = comp.layer === 'BottomLayer' ? -1 : 1;

  const localPads: Array<{ dx: number; dy: number; w: number; h: number }> = [];
  if (n === 1) {
    localPads.push({ dx: 0, dy: 0, w: 1.6, h: 1.6 });
  } else if (n === 2) {
    const span = Math.max(1.1, comp.widthMm * 0.42);
    localPads.push({ dx: -span, dy: 0, w: 1.1, h: Math.min(1.8, comp.heightMm * 0.8) });
    localPads.push({ dx: span, dy: 0, w: 1.1, h: Math.min(1.8, comp.heightMm * 0.8) });
  } else if (n <= 4 && (comp.kind === 'header' || comp.kind === 'joystick' || comp.kind === 'ldo' || comp.kind === 'switch')) {
    const pitch = Math.min(2.54, Math.max(1.27, (comp.widthMm - 2) / Math.max(1, n - 1)));
    const startX = -((n - 1) * pitch) / 2;
    const py = comp.heightMm > 12 ? comp.heightMm * 0.36 : 0;
    for (let i = 0; i < n; i++) {
      localPads.push({ dx: startX + i * pitch, dy: py, w: 1.4, h: 1.4 });
    }
  } else {
    const leftCount = Math.ceil(n / 2);
    const rightCount = n - leftCount;
    const edgeX = Math.max(1.4, comp.widthMm * 0.44);
    const usableH = Math.max(2.54, comp.heightMm - 2.4);
    for (let i = 0; i < leftCount; i++) {
      const t = leftCount === 1 ? 0 : i / (leftCount - 1) - 0.5;
      localPads.push({ dx: -edgeX, dy: t * usableH, w: 1.35, h: 0.95 });
    }
    for (let j = 0; j < rightCount; j++) {
      const t = rightCount === 1 ? 0 : 0.5 - j / (rightCount - 1);
      localPads.push({ dx: edgeX, dy: t * usableH, w: 1.35, h: 0.95 });
    }
  }

  return comp.pins.map((pin, idx) => {
    const loc = localPads[idx] ?? { dx: 0, dy: 0, w: 1.2, h: 1.2 };
    const mx = loc.dx * mirrorX;
    const my = loc.dy;
    const wx = comp.xMm + mx * cos - my * sin;
    const wy = comp.yMm + mx * sin + my * cos;
    return {
      instId,
      ref: comp.id,
      pin: pin.pin,
      name: pin.name,
      net: pin.net,
      layer: comp.layer,
      xMm: Number(wx.toFixed(3)),
      yMm: Number(wy.toFixed(3)),
      wMm: loc.w,
      hMm: loc.h,
      drillMm: comp.drillMm ?? 0
    };
  });
}

/** Resolve any PCB Library entry or quick-place part into a live simulatable catalog slug + params. */
export function resolveCatalogPlacementFromPcbPart(
  input: {
    partNo?: string;
    name?: string;
    value?: string;
    footprint?: string;
    manufacturer?: string;
    lcsc?: string;
    slug?: string;
  },
  hasSlug: (slug: string) => boolean
): CatalogPlacementSeed {
  const hay = `${input.slug ?? ''} ${input.partNo ?? ''} ${input.name ?? ''} ${input.value ?? ''} ${input.footprint ?? ''}`.toLowerCase();
  const parsed = parseEngineeringValueString(input.value ?? input.name ?? '');
  const baseParams: Record<string, unknown> = {};
  if (input.footprint) baseParams.footprint = input.footprint;
  if (input.manufacturer) baseParams.manufacturer = input.manufacturer;
  if (input.lcsc) baseParams.lcsc = input.lcsc;
  if (input.value) baseParams.pcbValue = input.value;

  const pickSlug = (candidates: readonly string[], fallback = 'resistor'): string => {
    for (const c of candidates) {
      if (hasSlug(c)) return c;
    }
    return fallback;
  };

  if (input.slug && hasSlug(input.slug)) {
    const prefix = input.slug.includes('resistor') ? 'r'
      : input.slug.includes('cap') ? 'c'
      : input.slug.includes('led') ? 'led'
      : input.slug.includes('button') || input.slug.includes('switch') ? 'sw'
      : 'u';
    return { slug: input.slug, prefix, params: { ...baseParams, ...parsed } };
  }
  if (/\b(esp32)\b/.test(hay)) {
    return { slug: pickSlug(['esp32-devkit', 'arduino-uno']), prefix: 'u', params: baseParams };
  }
  if (/\b(arduino|uno|atmega)\b/.test(hay)) {
    return { slug: pickSlug(['arduino-uno']), prefix: 'u', params: baseParams };
  }
  if (/\b(555|ne555)\b/.test(hay)) {
    return { slug: pickSlug(['ne555', 'arduino-uno']), prefix: 'u', params: baseParams };
  }
  if (/\b(oled|ssd1306)\b/.test(hay)) {
    return { slug: pickSlug(['oled-ssd1306']), prefix: 'oled', params: baseParams };
  }
  if (/\b(dht22|dht11|bme280|temp)\b/.test(hay)) {
    return { slug: pickSlug(['dht22', 'bme280']), prefix: 'u', params: baseParams };
  }
  if (/\b(sr04|ultrasonic)\b/.test(hay)) {
    return { slug: pickSlug(['hc-sr04']), prefix: 'u', params: baseParams };
  }
  if (/\b(servo|sg90)\b/.test(hay)) {
    return { slug: pickSlug(['sg90-servo']), prefix: 'servo', params: baseParams };
  }
  if (/\b(pot|potentiometer|rv09|joystick)\b/.test(hay)) {
    return {
      slug: pickSlug(['potentiometer']),
      prefix: 'pot',
      params: { ...baseParams, totalOhms: parsed.ohms ?? 10_000, wiper: 50 }
    };
  }
  if (/\b(tact|button|push|sw_|key)\b/.test(hay)) {
    return { slug: pickSlug(['pushbutton', 'tact-switch', 'spst-switch', 'resistor']), prefix: 'sw', params: baseParams };
  }
  if (/\b(led)\b/.test(hay)) {
    const colorHex = /green/i.test(hay) ? '#30d158' : /blue/i.test(hay) ? '#0a84ff' : /yellow|amber/i.test(hay) ? '#ffd60a' : '#ff453a';
    return { slug: pickSlug(['led-5mm', 'led-red', 'resistor']), prefix: 'led', params: { ...baseParams, vf: 2.0, colorHex } };
  }
  if (/\b(cap|capacitor|mlcc|uf|nf|pf|c_0)\b/.test(hay)) {
    return {
      slug: pickSlug(['capacitor', 'resistor']),
      prefix: 'c',
      params: { ...baseParams, cFarad: parsed.cFarad ?? 1e-7 }
    };
  }
  return {
    slug: pickSlug(['resistor']),
    prefix: 'r',
    params: { ...baseParams, ohms: parsed.ohms ?? 1_000 }
  };
}

/** Build a fast pin->netName lookup from the live simulator Netlist. */
export function buildPinNetNameLookup(
  instances: readonly CircuitInstance[],
  nets: Netlist | null | undefined
): { netNamesByIndex: Map<number, string>; netNameOfPin: (instId: string, pinId: string) => string } {
  const netNamesByIndex = new Map<number, string>();
  if (!nets || !Array.isArray(nets.list)) {
    return { netNamesByIndex, netNameOfPin: () => '' };
  }
  const instById = new Map(instances.map((i) => [i.id, i]));
  nets.list.forEach((net, idx) => {
    let chosen = '';
    for (const rawEp of (net.pins ?? []) as ReadonlyArray<string | { inst?: string; pin?: string }>) {
      let instId = '';
      let pinId = '';
      if (typeof rawEp === 'string') {
        const sep = rawEp.indexOf(':');
        instId = sep >= 0 ? rawEp.slice(0, sep) : '';
        pinId = sep >= 0 ? rawEp.slice(sep + 1) : rawEp;
      } else if (rawEp && typeof rawEp === 'object') {
        instId = rawEp.inst ?? '';
        pinId = rawEp.pin ?? '';
      }
      if (!pinId) continue;
      const upper = pinId.toUpperCase();
      if (upper === 'GND' || upper === 'VSS' || upper === '-') { chosen = 'GND'; break; }
      if (upper === '5V' || upper === '+5V') chosen = chosen || '5V';
      else if (upper === '3V3' || upper === '3.3V') chosen = chosen || '3V3';
      else if (upper === 'VCC' || upper === 'VDD' || upper === 'VIN') chosen = chosen || 'VCC';
      else if (['SDA', 'SCL', 'MOSI', 'MISO', 'SCK', 'TX', 'RX'].includes(upper)) chosen = chosen || upper;
      else if (/^(?:D\d+|A\d+)$/.test(upper)) {
        const owner = instById.get(instId);
        if (owner && /uno|esp|nano|mega|pico/i.test(owner.slug)) chosen = chosen || upper;
      }
    }
    netNamesByIndex.set(idx, chosen || `N${idx + 1}`);
  });

  const netNameOfPin = (instId: string, pinId: string): string => {
    const ni = nets.netOf(instId, pinId);
    if (ni < 0) return '';
    const net = nets.list[ni];
    if (!net || net.pins.length < 2) return '';
    return netNamesByIndex.get(ni) ?? `N${ni + 1}`;
  };
  return { netNamesByIndex, netNameOfPin };
}

/* Complete, richly-attributed data model for the 150×85mm Wireless Gamepad PCB
 * matching the EasyEDA Pro layout, colors, footprints, silkscreen, tracks, and vias.
 * Every single component (IC, module, header, joystick, tactile switch, LED, crystal,
 * SMD resistor/capacitor, mounting hole, logo badge) is individually inspectable.
 * Strict TypeScript, zero external dependencies.
 */

export type PcbLayerName = 'TopLayer' | 'BottomLayer' | 'Multi-Layer' | 'TopAssembly' | 'TopSilkLayer';

export type GamepadComponentKind =
  | 'mcu'
  | 'ldo'
  | 'wireless'
  | 'header'
  | 'usb'
  | 'switch'
  | 'joystick'
  | 'button'
  | 'resistor'
  | 'capacitor'
  | 'led'
  | 'crystal'
  | 'hole'
  | 'bumper'
  | 'logo';

export interface GamepadPinSpec {
  pin: string;
  name: string;
  net: string;
  type: 'PWR' | 'GND' | 'IO' | 'CLK' | 'ADC' | 'SWD' | 'RF' | 'USB' | 'NC';
}

export interface GamepadComponentSpec {
  id: string;
  prefix: string;
  name: string;
  kind: GamepadComponentKind;
  footprint: string;
  layer: PcbLayerName;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  locked: boolean;
  prefixVisible: boolean;
  nameVisible: boolean;
  manufacturer: string;
  lcsc: string;
  value: string;
  tolerance?: string;
  rating?: string;
  drillMm?: number;
  padCount: number;
  description: string;
  pins: GamepadPinSpec[];
}

export interface GamepadTraceSpec {
  id: string;
  layer: 'TopLayer' | 'BottomLayer';
  net: string;
  widthMm: number;
  points: ReadonlyArray<readonly [number, number]>;
}

export interface GamepadViaSpec {
  id: string;
  xMm: number;
  yMm: number;
  outerMm: number;
  drillMm: number;
  net: string;
}

export interface GamepadBoardColors {
  canvasBg: string;
  gridMinor: string;
  gridMajor: string;
  axisCenter: string;
  originRed: string;
  originBlue: string;
  topCopper: string;
  topCopperStroke: string;
  bottomCopper: string;
  silkYellow: string;
  bottomSilkGreen: string;
  assemblyTeal: string;
  outlinePurple: string;
  padMetal: string;
  padRing: string;
  drillHole: string;
  dimGray: string;
  keepoutRed: string;
  keepoutBlue: string;
  logoBlue: string;
  shoulderGreen: string;
}

export const EASYEDA_COLORS: GamepadBoardColors = {
  canvasBg: '#090909',
  gridMinor: '#262626',
  gridMajor: '#424242',
  axisCenter: '#787878',
  originRed: '#dc2626',
  originBlue: '#1d4ed8',
  topCopper: '#ff0000',
  topCopperStroke: '#a81818',
  bottomCopper: '#0000ff',
  silkYellow: '#ffff00',
  bottomSilkGreen: '#22c55e',
  assemblyTeal: '#0d7a5f',
  outlinePurple: '#7c3aed',
  padMetal: '#6b7280',
  padRing: '#4b5563',
  drillHole: '#111111',
  dimGray: '#9ca3af',
  keepoutRed: '#e11d48',
  keepoutBlue: '#1d4ed8',
  logoBlue: '#0b2d9c',
  shoulderGreen: '#008000'
};

/** Exact ergonomic 150×85mm controller PCB outline in millimeters. */
export const GAMEPAD_BOARD_WIDTH_MM = 150;
export const GAMEPAD_BOARD_HEIGHT_MM = 85;
export const GAMEPAD_OUTLINE_PATH_MM = [
  'M 34 2',
  'C 42 0.2, 54 0.8, 75 0.8',
  'C 96 0.8, 108 0.2, 116 2',
  'C 124 3.5, 128.5 8, 131.5 16',
  'L 148.5 64',
  'C 151.5 75.5, 146.5 84.5, 136 84.8',
  'C 126.5 85.1, 120 79.5, 114.5 67.5',
  'L 106 54.5',
  'C 103.2 50.8, 99.5 50.2, 95 50.2',
  'L 55 50.2',
  'C 50.5 50.2, 46.8 50.8, 44 54.5',
  'L 35.5 67.5',
  'C 30 79.5, 23.5 85.1, 14 84.8',
  'C 3.5 84.5, -1.5 75.5, 1.5 64',
  'L 18.5 16',
  'C 21.5 8, 26 3.5, 34 2 Z'
].join(' ');

export const GAMEPAD_COMPONENTS: GamepadComponentSpec[] = [
  // ---- Wireless & Headers ----
  {
    id: 'M1', prefix: 'M1', name: 'NRF24L01+P-V2.0', kind: 'wireless',
    footprint: 'NRF24L01-2x4-SMD-EXT', layer: 'TopAssembly',
    xMm: 75.0, yMm: -5.5, widthMm: 14.5, heightMm: 29.0, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: true,
    manufacturer: 'Nordic Semi / Jixin', lcsc: 'C14445', value: '2.4GHz Wireless',
    rating: '3.3V / 11.3mA', padCount: 8,
    description: '2.4 GHz GFSK RF transceiver module (extends 29 mm above PCB top edge).',
    pins: [
      { pin: '1', name: 'GND', net: 'GND', type: 'GND' },
      { pin: '2', name: 'VDD', net: '3V3', type: 'PWR' },
      { pin: '3', name: 'CE', net: 'RF_CE', type: 'IO' },
      { pin: '4', name: 'CSN', net: 'RF_CSN', type: 'IO' },
      { pin: '5', name: 'SCK', net: 'SPI1_SCK', type: 'CLK' },
      { pin: '6', name: 'MOSI', net: 'SPI1_MOSI', type: 'IO' },
      { pin: '7', name: 'MISO', net: 'SPI1_MISO', type: 'IO' },
      { pin: '8', name: 'IRQ', net: 'RF_IRQ', type: 'IO' }
    ]
  },
  {
    id: 'P4', prefix: 'P4', name: 'SWD/UART 1×10', kind: 'header',
    footprint: 'HDR-TH-1x10P-2.54', layer: 'Multi-Layer',
    xMm: 98.5, yMm: 7.4, widthMm: 21.6, heightMm: 11.0, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: true,
    manufacturer: 'XUNPU', lcsc: 'C49257', value: '10P Debug Header',
    rating: '3.3V / 3A', drillMm: 1.0, padCount: 10,
    description: '2.54 mm pitch expansion header exposing UART, SWD, PA13/PA14, 3V3 and GND.',
    pins: [
      { pin: '1', name: 'GND', net: 'GND', type: 'GND' },
      { pin: '2', name: '3V3', net: '3V3', type: 'PWR' },
      { pin: '3', name: 'TX', net: 'UART1_TX', type: 'IO' },
      { pin: '4', name: 'RX', net: 'UART1_RX', type: 'IO' },
      { pin: '5', name: 'PA13', net: 'SWDIO', type: 'SWD' },
      { pin: '6', name: 'PA14', net: 'SWCLK', type: 'SWD' },
      { pin: '7', name: 'GND', net: 'GND', type: 'GND' },
      { pin: '8', name: '3V3', net: '3V3', type: 'PWR' },
      { pin: '9', name: 'SWDIO', net: 'SWDIO', type: 'SWD' },
      { pin: '10', name: 'SWCLK', net: 'SWCLK', type: 'SWD' }
    ]
  },
  {
    id: 'OLED1', prefix: 'OLED1', name: '0.96" OLED HDR', kind: 'header',
    footprint: 'HDR-TH-1x7P-2.54', layer: 'TopLayer',
    xMm: 77.6, yMm: 16.5, widthMm: 18.0, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: false, nameVisible: true,
    manufacturer: 'SSD1306 Generic', lcsc: 'C283976', value: 'SPI OLED 128×64',
    rating: '3.3V', drillMm: 0.9, padCount: 7,
    description: '7-pin SPI OLED display header seated along the top edge of the MCU core module.',
    pins: [
      { pin: '1', name: 'GND', net: 'GND', type: 'GND' },
      { pin: '2', name: 'VCC', net: '3V3', type: 'PWR' },
      { pin: '3', name: 'D0', net: 'OLED_CLK', type: 'CLK' },
      { pin: '4', name: 'D1', net: 'OLED_MOSI', type: 'IO' },
      { pin: '5', name: 'RES', net: 'OLED_RES', type: 'IO' },
      { pin: '6', name: 'DC', net: 'OLED_DC', type: 'IO' },
      { pin: '7', name: 'CS', net: 'OLED_CS', type: 'IO' }
    ]
  },

  // ---- Top-Left Power & USB ----
  {
    id: 'P1', prefix: 'P1', name: 'BAT_2P_PH2.0', kind: 'header',
    footprint: 'JST-PH-2P-SMD', layer: 'TopLayer',
    xMm: 35.8, yMm: 6.6, widthMm: 6.2, heightMm: 8.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'JST Sales', lcsc: 'C131337', value: 'Li-Po 3.7V',
    rating: '5V / 2A', padCount: 2,
    description: '2-pin JST-PH battery input connector for single-cell Li-Po pack.',
    pins: [
      { pin: '1', name: 'VBAT+', net: 'VBAT', type: 'PWR' },
      { pin: '2', name: 'GND', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'SW1', prefix: 'SW1', name: 'SK-12D07', kind: 'switch',
    footprint: 'SW-TH-SPDT-SLIDE', layer: 'Multi-Layer',
    xMm: 43.4, yMm: 5.0, widthMm: 9.0, heightMm: 4.8, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'SHOU HAN', lcsc: 'C128955', value: 'SPDT Power Switch',
    rating: '12V / 0.5A', drillMm: 0.9, padCount: 5,
    description: 'Main slide power toggle switch isolating battery supply from the 3.3V LDO.',
    pins: [
      { pin: '1', name: 'A', net: 'VBAT', type: 'PWR' },
      { pin: '2', name: 'COM', net: 'VIN_SW', type: 'PWR' },
      { pin: '3', name: 'B', net: 'NC', type: 'NC' },
      { pin: '4', name: 'SHLD1', net: 'GND', type: 'GND' },
      { pin: '5', name: 'SHLD2', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'R7', prefix: 'R7', name: '10kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 41.6, yMm: 9.5, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C25804', value: '10kΩ', tolerance: '±1%',
    rating: '1/10W 50V', padCount: 2,
    description: 'Pull-down resistor for power switch status sense line.',
    pins: [
      { pin: '1', name: '1', net: 'VIN_SW', type: 'PWR' },
      { pin: '2', name: '2', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'R8', prefix: 'R8', name: '5.1kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 45.2, yMm: 9.5, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C23186', value: '5.1kΩ', tolerance: '±1%',
    rating: '1/10W 50V', padCount: 2,
    description: 'USB CC / pull-down resistor on power input stage.',
    pins: [
      { pin: '1', name: '1', net: 'VBUS', type: 'PWR' },
      { pin: '2', name: '2', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'P2', prefix: 'P2', name: 'MICRO-USB-5P', kind: 'usb',
    footprint: 'USB-MICRO-B-SMD', layer: 'TopLayer',
    xMm: 54.4, yMm: 7.4, widthMm: 8.2, heightMm: 7.4, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Jing Extension', lcsc: 'C132563', value: 'USB 2.0 Micro-B',
    rating: '5V / 1.5A', padCount: 9,
    description: 'Micro-USB receptacle for charging and USB FS data communication.',
    pins: [
      { pin: '1', name: 'VBUS', net: 'VBUS', type: 'PWR' },
      { pin: '2', name: 'D-', net: 'USB_DM', type: 'USB' },
      { pin: '3', name: 'D+', net: 'USB_DP', type: 'USB' },
      { pin: '4', name: 'ID', net: 'NC', type: 'NC' },
      { pin: '5', name: 'GND', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'C1', prefix: 'C1', name: '10µF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 60.0, yMm: 5.0, widthMm: 1.2, heightMm: 2.0, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Samsung EM', lcsc: 'C19702', value: '10µF', tolerance: '±10%',
    rating: '10V X5R', padCount: 2,
    description: 'Input bulk decoupling capacitor for U1 3.3V LDO regulator.',
    pins: [
      { pin: '1', name: '1', net: 'VBUS', type: 'PWR' },
      { pin: '2', name: '2', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'C2', prefix: 'C2', name: '10µF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 60.0, yMm: 8.8, widthMm: 1.2, heightMm: 2.0, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Samsung EM', lcsc: 'C19702', value: '10µF', tolerance: '±10%',
    rating: '10V X5R', padCount: 2,
    description: 'Output filter capacitor stabilizing the 3V3 rail.',
    pins: [
      { pin: '1', name: '1', net: '3V3', type: 'PWR' },
      { pin: '2', name: '2', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'U1', prefix: 'U1', name: 'ME6211C33M5G', kind: 'ldo',
    footprint: 'SOT-23-5', layer: 'TopLayer',
    xMm: 63.8, yMm: 6.2, widthMm: 2.8, heightMm: 3.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Microne', lcsc: 'C82942', value: '3.3V 500mA LDO',
    rating: '6V max / 500mA', padCount: 5,
    description: 'Low-dropout linear voltage regulator supplying 3.3V to MCU, OLED and nRF24L01+.',
    pins: [
      { pin: '1', name: 'VIN', net: 'VIN_SW', type: 'PWR' },
      { pin: '2', name: 'GND', net: 'GND', type: 'GND' },
      { pin: '3', name: 'CE', net: 'VIN_SW', type: 'IO' },
      { pin: '4', name: 'NC', net: 'NC', type: 'NC' },
      { pin: '5', name: 'VOUT', net: '3V3', type: 'PWR' }
    ]
  },

  // ---- Center MCU Core (STM32F103C8T6) ----
  {
    id: 'U2', prefix: 'U2', name: 'STM32F103C8T6', kind: 'mcu',
    footprint: 'LQFP-48-7x7mm', layer: 'TopLayer',
    xMm: 73.0, yMm: 27.6, widthMm: 7.4, heightMm: 7.4, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'STMicroelectronics', lcsc: 'C8734', value: 'ARM Cortex-M3 72MHz',
    rating: '3.3V / 64KB Flash / 20KB SRAM', padCount: 48,
    description: 'Main gamepad microcontroller scanning dual analog joysticks, 11 buttons, OLED and 2.4G RF.',
    pins: [
      { pin: '1', name: 'VBAT', net: '3V3', type: 'PWR' },
      { pin: '5', name: 'PD0/OSC_IN', net: 'OSC_IN', type: 'CLK' },
      { pin: '6', name: 'PD1/OSC_OUT', net: 'OSC_OUT', type: 'CLK' },
      { pin: '7', name: 'NRST', net: 'NRST', type: 'IO' },
      { pin: '10', name: 'PA0/WKUP', net: 'BTN_WKUP', type: 'IO' },
      { pin: '11', name: 'PA1', net: 'JOYL_X', type: 'ADC' },
      { pin: '12', name: 'PA2', net: 'JOYL_Y', type: 'ADC' },
      { pin: '13', name: 'PA3', net: 'JOYR_X', type: 'ADC' },
      { pin: '14', name: 'PA4', net: 'JOYR_Y', type: 'ADC' },
      { pin: '15', name: 'PA5', net: 'SPI1_SCK', type: 'CLK' },
      { pin: '16', name: 'PA6', net: 'SPI1_MISO', type: 'IO' },
      { pin: '17', name: 'PA7', net: 'SPI1_MOSI', type: 'IO' },
      { pin: '34', name: 'PA13', net: 'SWDIO', type: 'SWD' },
      { pin: '37', name: 'PA14', net: 'SWCLK', type: 'SWD' }
    ]
  },
  {
    id: 'C4', prefix: 'C4', name: '100nF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 71.2, yMm: 22.8, widthMm: 2.0, heightMm: 1.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'YAGEO', lcsc: 'C14663', value: '100nF', tolerance: '±10%',
    rating: '50V X7R', padCount: 2,
    description: 'High-frequency VDD decoupling capacitor directly adjacent to U2.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'C3', prefix: 'C3', name: '100nF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 67.8, yMm: 32.8, widthMm: 1.2, heightMm: 2.0, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'YAGEO', lcsc: 'C14663', value: '100nF', tolerance: '±10%',
    rating: '50V X7R', padCount: 2,
    description: 'Analog VDDA bypass capacitor for clean joystick ADC conversions.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'R5', prefix: 'R5', name: '10kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 80.2, yMm: 21.8, widthMm: 1.9, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C25804', value: '10kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'NRST pull-up resistor.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'NRST', type: 'IO' }]
  },
  {
    id: 'C8', prefix: 'C8', name: '100nF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 80.2, yMm: 24.4, widthMm: 1.9, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'YAGEO', lcsc: 'C14663', value: '100nF', tolerance: '±10%', rating: '50V X7R', padCount: 2,
    description: 'MCU VDD_2 decoupling capacitor.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'R6', prefix: 'R6', name: '10kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 80.2, yMm: 26.8, widthMm: 1.9, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C25804', value: '10kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'BOOT0 pull-down resistor.',
    pins: [{ pin: '1', name: '1', net: 'BOOT0', type: 'IO' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'C5', prefix: 'C5', name: '100nF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 80.2, yMm: 29.2, widthMm: 1.9, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'YAGEO', lcsc: 'C14663', value: '100nF', tolerance: '±10%', rating: '50V X7R', padCount: 2,
    description: 'MCU VDD_3 decoupling capacitor.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'R4', prefix: 'R4', name: '1.5kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 80.2, yMm: 31.6, widthMm: 1.9, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C22843', value: '1.5kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'USB D+ full-speed enumeration pull-up resistor.',
    pins: [{ pin: '1', name: '1', net: 'USB_DP', type: 'USB' }, { pin: '2', name: '2', net: '3V3', type: 'PWR' }]
  },
  {
    id: 'Y1', prefix: 'Y1', name: '8MHz HC-49S', kind: 'crystal',
    footprint: 'HC-49S-SMD', layer: 'TopLayer',
    xMm: 85.0, yMm: 27.6, widthMm: 3.4, heightMm: 10.6, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'YXC', lcsc: 'C12674', value: '8.000 MHz', tolerance: '±20ppm',
    rating: 'CL = 20pF', padCount: 2,
    description: 'Primary HSE quartz crystal oscillator feeding the STM32 PLL (72 MHz system clock).',
    pins: [
      { pin: '1', name: 'IN', net: 'OSC_IN', type: 'CLK' },
      { pin: '2', name: 'OUT', net: 'OSC_OUT', type: 'CLK' }
    ]
  },
  {
    id: 'C7', prefix: 'C7', name: '20pF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 88.6, yMm: 24.4, widthMm: 1.2, heightMm: 2.0, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Murata', lcsc: 'C1648', value: '20pF', tolerance: '±5% C0G', rating: '50V', padCount: 2,
    description: 'HSE crystal load capacitor (pin 1).',
    pins: [{ pin: '1', name: '1', net: 'OSC_IN', type: 'CLK' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'C6', prefix: 'C6', name: '20pF', kind: 'capacitor',
    footprint: 'C0603', layer: 'TopLayer',
    xMm: 88.6, yMm: 30.8, widthMm: 1.2, heightMm: 2.0, rotationDeg: 90,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Murata', lcsc: 'C1648', value: '20pF', tolerance: '±5% C0G', rating: '50V', padCount: 2,
    description: 'HSE crystal load capacitor (pin 2).',
    pins: [{ pin: '1', name: '1', net: 'OSC_OUT', type: 'CLK' }, { pin: '2', name: '2', net: 'GND', type: 'GND' }]
  },
  {
    id: 'LED1', prefix: 'LED1', name: 'PWR_RED', kind: 'led',
    footprint: 'LED0603', layer: 'TopLayer',
    xMm: 72.8, yMm: 38.0, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Everlight', lcsc: 'C2286', value: 'Red LED', rating: '1.8V / 20mA', padCount: 2,
    description: 'Core 3.3V power status LED indicator.',
    pins: [{ pin: '1', name: 'A', net: 'LED1_A', type: 'IO' }, { pin: '2', name: 'K', net: 'GND', type: 'GND' }]
  },
  {
    id: 'R1', prefix: 'R1', name: '1kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 77.2, yMm: 38.0, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C21190', value: '1kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'Current-limiting resistor for LED1 power indicator.',
    pins: [{ pin: '1', name: '1', net: '3V3', type: 'PWR' }, { pin: '2', name: '2', net: 'LED1_A', type: 'IO' }]
  },

  // ---- Dual Analog Joysticks ----
  {
    id: 'U3', prefix: 'U3', name: 'ALPS RKJXV Left', kind: 'joystick',
    footprint: 'JOYSTICK-ALPS-2AXIS-SW', layer: 'Multi-Layer',
    xMm: 33.6, yMm: 29.0, widthMm: 26.8, heightMm: 26.8, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'ALPS Alpine', lcsc: 'C398501', value: '10kΩ Dual Pot + SW',
    rating: '3.3V ADC / 1M cycles', drillMm: 1.2, padCount: 14,
    description: 'Left 2-axis analog thumbstick with VR1 (Y), VR2 (X), and L3 tactile click switch.',
    pins: [
      { pin: 'VR1_1', name: 'VCC', net: '3V3', type: 'PWR' },
      { pin: 'VR1_2', name: 'Y_OUT', net: 'JOYL_Y', type: 'ADC' },
      { pin: 'VR1_3', name: 'GND', net: 'GND', type: 'GND' },
      { pin: 'VR2_1', name: 'VCC', net: '3V3', type: 'PWR' },
      { pin: 'VR2_2', name: 'X_OUT', net: 'JOYL_X', type: 'ADC' },
      { pin: 'VR2_3', name: 'GND', net: 'GND', type: 'GND' },
      { pin: 'SW_1', name: 'L3_BTN', net: 'BTN_L3', type: 'IO' },
      { pin: 'SW_2', name: 'GND', net: 'GND', type: 'GND' }
    ]
  },
  {
    id: 'U4', prefix: 'U4', name: 'ALPS RKJXV Right', kind: 'joystick',
    footprint: 'JOYSTICK-ALPS-2AXIS-SW', layer: 'Multi-Layer',
    xMm: 116.4, yMm: 29.0, widthMm: 26.8, heightMm: 26.8, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'ALPS Alpine', lcsc: 'C398501', value: '10kΩ Dual Pot + SW',
    rating: '3.3V ADC / 1M cycles', drillMm: 1.2, padCount: 14,
    description: 'Right 2-axis analog thumbstick with VR1 (Y), VR2 (X), and R3 tactile click switch.',
    pins: [
      { pin: 'VR1_1', name: 'VCC', net: '3V3', type: 'PWR' },
      { pin: 'VR1_2', name: 'Y_OUT', net: 'JOYR_Y', type: 'ADC' },
      { pin: 'VR1_3', name: 'GND', net: 'GND', type: 'GND' },
      { pin: 'VR2_1', name: 'VCC', net: '3V3', type: 'PWR' },
      { pin: 'VR2_2', name: 'X_OUT', net: 'JOYR_X', type: 'ADC' },
      { pin: 'VR2_3', name: 'GND', net: 'GND', type: 'GND' },
      { pin: 'SW_1', name: 'R3_BTN', net: 'BTN_R3', type: 'IO' },
      { pin: 'SW_2', name: 'GND', net: 'GND', type: 'GND' }
    ]
  },

  // ---- Center Control Buttons & Status LEDs ----
  {
    id: 'WKUP', prefix: 'WKUP', name: 'SW_WKUP', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 57.6, yMm: 45.2, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Tactile 6×6mm', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Wake-up push button wired to STM32 PA0-WKUP.',
    pins: [{ pin: '1', name: 'A', net: 'BTN_WKUP', type: 'IO' }, { pin: '2', name: 'B', net: '3V3', type: 'PWR' }]
  },
  {
    id: 'R2', prefix: 'R2', name: '1kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 64.6, yMm: 44.0, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C21190', value: '1kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'Current-limiting resistor for LED2.',
    pins: [{ pin: '1', name: '1', net: 'GPIO_LED2', type: 'IO' }, { pin: '2', name: '2', net: 'LED2_A', type: 'IO' }]
  },
  {
    id: 'LED2', prefix: 'LED2', name: 'STAT_BLUE', kind: 'led',
    footprint: 'LED0603', layer: 'TopLayer',
    xMm: 64.6, yMm: 46.8, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Everlight', lcsc: 'C72041', value: 'Blue LED', rating: '2.9V / 20mA', padCount: 2,
    description: 'Left user/RF pairing status LED.',
    pins: [{ pin: '1', name: 'A', net: 'LED2_A', type: 'IO' }, { pin: '2', name: 'K', net: 'GND', type: 'GND' }]
  },
  {
    id: 'RESET', prefix: 'RESET', name: 'SW_NRST', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 75.0, yMm: 45.2, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Tactile 6×6mm', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Hardware reset push button pulling STM32 NRST low.',
    pins: [{ pin: '1', name: 'A', net: 'NRST', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'R3', prefix: 'R3', name: '1kΩ', kind: 'resistor',
    footprint: 'R0603', layer: 'TopLayer',
    xMm: 85.4, yMm: 44.0, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'UNI-ROYAL', lcsc: 'C21190', value: '1kΩ', tolerance: '±1%', rating: '1/10W', padCount: 2,
    description: 'Current-limiting resistor for LED3.',
    pins: [{ pin: '1', name: '1', net: 'GPIO_LED3', type: 'IO' }, { pin: '2', name: '2', net: 'LED3_A', type: 'IO' }]
  },
  {
    id: 'LED3', prefix: 'LED3', name: 'STAT_GRN', kind: 'led',
    footprint: 'LED0603', layer: 'TopLayer',
    xMm: 85.4, yMm: 46.8, widthMm: 1.8, heightMm: 1.1, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'Everlight', lcsc: 'C72043', value: 'Green LED', rating: '2.1V / 20mA', padCount: 2,
    description: 'Right user/transmit status LED.',
    pins: [{ pin: '1', name: 'A', net: 'LED3_A', type: 'IO' }, { pin: '2', name: 'K', net: 'GND', type: 'GND' }]
  },
  {
    id: 'KEY_1', prefix: 'KEY_1', name: 'SW_KEY1', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 92.4, yMm: 45.2, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Tactile 6×6mm', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'General-purpose user function button (mode / menu).',
    pins: [{ pin: '1', name: 'A', net: 'BTN_KEY1', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },

  // ---- Left Grip D-Pad ----
  {
    id: 'UP', prefix: 'UP', name: 'SW_UP', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 25.0, yMm: 46.2, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'D-Pad UP', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Directional pad UP tactile switch.',
    pins: [{ pin: '1', name: 'A', net: 'BTN_UP', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'LEFT', prefix: 'LEFT', name: 'SW_LEFT', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 16.0, yMm: 55.6, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'D-Pad LEFT', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Directional pad LEFT tactile switch.',
    pins: [{ pin: '1', name: 'A', net: 'BTN_LEFT', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'RIGHT', prefix: 'RIGHT', name: 'SW_RIGHT', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 34.0, yMm: 55.6, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'D-Pad RIGHT', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Directional pad RIGHT tactile switch.',
    pins: [{ pin: '1', name: 'A', net: 'BTN_RIGHT', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'DOWN', prefix: 'DOWN', name: 'SW_DOWN', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 25.0, yMm: 64.8, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'D-Pad DOWN', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Directional pad DOWN tactile switch.',
    pins: [{ pin: '1', name: 'A', net: 'BTN_DOWN', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },

  // ---- Right Grip Action Buttons ----
  {
    id: 'A+', prefix: 'A+', name: 'SW_A_PLUS', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 118.0, yMm: 49.0, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Action A+', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Upper-left action tactile switch (A+).',
    pins: [{ pin: '1', name: 'A', net: 'BTN_A_PLUS', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'B+', prefix: 'B+', name: 'SW_B_PLUS', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 132.2, yMm: 49.0, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Action B+', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Upper-right action tactile switch (B+).',
    pins: [{ pin: '1', name: 'A', net: 'BTN_B_PLUS', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'A', prefix: 'A', name: 'SW_A', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 118.0, yMm: 61.8, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Action A', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Lower-left primary action button (A).',
    pins: [{ pin: '1', name: 'A', net: 'BTN_A', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },
  {
    id: 'B', prefix: 'B', name: 'SW_B', kind: 'button',
    footprint: 'SW-TH-6x6mm', layer: 'Multi-Layer',
    xMm: 132.2, yMm: 61.8, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: false, prefixVisible: true, nameVisible: false,
    manufacturer: 'OMRON', lcsc: 'C318884', value: 'Action B', rating: '12V / 50mA', drillMm: 1.0, padCount: 4,
    description: 'Lower-right primary action button (B).',
    pins: [{ pin: '1', name: 'A', net: 'BTN_B', type: 'IO' }, { pin: '2', name: 'B', net: 'GND', type: 'GND' }]
  },

  // ---- Mounting Holes, Shoulder Bumper & Logo Badges ----
  {
    id: 'H1', prefix: 'H1', name: 'M3_TL', kind: 'hole',
    footprint: 'MTG-M3-6.2mm', layer: 'Multi-Layer',
    xMm: 26.8, yMm: 13.8, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: false,
    manufacturer: 'Mechanical', lcsc: 'NPTH', value: 'M3 Mounting Hole', drillMm: 3.2, padCount: 1,
    description: 'Top-left M3 enclosure standoff hole.',
    pins: [{ pin: '1', name: 'SHLD', net: 'GND', type: 'GND' }]
  },
  {
    id: 'H2', prefix: 'H2', name: 'M3_ML', kind: 'hole',
    footprint: 'MTG-M3-6.2mm', layer: 'Multi-Layer',
    xMm: 17.6, yMm: 36.6, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: false,
    manufacturer: 'Mechanical', lcsc: 'NPTH', value: 'M3 Mounting Hole', drillMm: 3.2, padCount: 1,
    description: 'Mid-left M3 enclosure standoff hole.',
    pins: [{ pin: '1', name: 'SHLD', net: 'GND', type: 'GND' }]
  },
  {
    id: 'H3', prefix: 'H3', name: 'M3_TR', kind: 'hole',
    footprint: 'MTG-M3-6.2mm', layer: 'Multi-Layer',
    xMm: 123.2, yMm: 13.8, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: false,
    manufacturer: 'Mechanical', lcsc: 'NPTH', value: 'M3 Mounting Hole', drillMm: 3.2, padCount: 1,
    description: 'Top-right M3 enclosure standoff hole.',
    pins: [{ pin: '1', name: 'SHLD', net: 'GND', type: 'GND' }]
  },
  {
    id: 'H4', prefix: 'H4', name: 'M3_MR', kind: 'hole',
    footprint: 'MTG-M3-6.2mm', layer: 'Multi-Layer',
    xMm: 132.4, yMm: 36.6, widthMm: 6.2, heightMm: 6.2, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: false,
    manufacturer: 'Mechanical', lcsc: 'NPTH', value: 'M3 Mounting Hole', drillMm: 3.2, padCount: 1,
    description: 'Mid-right M3 enclosure standoff hole.',
    pins: [{ pin: '1', name: 'SHLD', net: 'GND', type: 'GND' }]
  },
  {
    id: 'BZ1', prefix: 'BZ1', name: 'SHOULDER_PAD', kind: 'bumper',
    footprint: 'MECH-PAD-10.4mm', layer: 'BottomLayer',
    xMm: 118.4, yMm: 9.2, widthMm: 10.4, heightMm: 10.4, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: false,
    manufacturer: 'Mechanical', lcsc: 'BUMP-R', value: 'Piezo / Shoulder Ring', drillMm: 5.2, padCount: 1,
    description: 'Top-right shoulder bumper/buzzer clearance ring with green cap graphic.',
    pins: [{ pin: '1', name: 'GND', net: 'GND', type: 'GND' }]
  },
  {
    id: 'LOGO_L', prefix: 'LOGO_L', name: 'jixin.pro', kind: 'logo',
    footprint: 'SILK-BADGE-7.8x4.8', layer: 'TopSilkLayer',
    xMm: 25.0, yMm: 55.6, widthMm: 7.8, heightMm: 4.8, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: true,
    manufacturer: 'Jixin Studio', lcsc: 'SILK', value: '技小新 / jixin.pro', padCount: 0,
    description: 'Left D-Pad silkscreen brand badge (blue solder mask window with yellow text).',
    pins: []
  },
  {
    id: 'LOGO_R', prefix: 'LOGO_R', name: 'jixin.pro', kind: 'logo',
    footprint: 'SILK-BADGE-7.8x4.8', layer: 'TopSilkLayer',
    xMm: 125.1, yMm: 55.4, widthMm: 7.8, heightMm: 4.8, rotationDeg: 0,
    locked: true, prefixVisible: false, nameVisible: true,
    manufacturer: 'Jixin Studio', lcsc: 'SILK', value: '技小新 / jixin.pro', padCount: 0,
    description: 'Right action-pad silkscreen brand badge (blue solder mask window with yellow text).',
    pins: []
  }
];

/** Dense realistic copper routing traces (TopLayer red & BottomLayer blue) matching screenshot. */
export const GAMEPAD_TRACES: GamepadTraceSpec[] = [
  // Left joystick VR1 / VR2 / SW -> U2 fan-in (BottomLayer blue)
  { id: 't_l1', layer: 'BottomLayer', net: 'JOYL_Y', widthMm: 0.32, points: [[24.2, 26.5], [24.2, 23.0], [29.0, 23.0], [34.5, 28.5], [47.0, 28.5], [53.0, 28.5], [60.5, 28.5], [69.0, 28.5]] },
  { id: 't_l2', layer: 'BottomLayer', net: 'JOYL_X', widthMm: 0.32, points: [[33.6, 19.8], [33.6, 25.0], [36.5, 27.6], [49.0, 27.6], [56.0, 27.6], [69.0, 27.6]] },
  { id: 't_l3', layer: 'BottomLayer', net: 'BTN_L3', widthMm: 0.28, points: [[42.8, 29.0], [49.5, 29.6], [59.0, 29.6], [69.0, 29.6]] },
  { id: 't_l4', layer: 'BottomLayer', net: '3V3', widthMm: 0.35, points: [[24.2, 31.5], [27.0, 34.0], [37.0, 34.0], [44.0, 31.0], [58.0, 31.0], [69.0, 31.0]] },
  // Left D-Pad -> U2
  { id: 't_up', layer: 'BottomLayer', net: 'BTN_UP', widthMm: 0.3, points: [[28.0, 46.2], [44.0, 46.2], [53.0, 37.2], [60.5, 37.2], [69.0, 33.0]] },
  { id: 't_left', layer: 'BottomLayer', net: 'BTN_LEFT', widthMm: 0.3, points: [[13.0, 58.2], [13.0, 62.0], [18.0, 62.0], [28.0, 51.0], [42.0, 51.0], [54.0, 39.0], [60.5, 39.0]] },
  { id: 't_right', layer: 'BottomLayer', net: 'BTN_RIGHT', widthMm: 0.3, points: [[37.0, 53.0], [45.0, 47.0], [54.5, 38.0], [61.0, 38.0]] },
  { id: 't_down', layer: 'BottomLayer', net: 'BTN_DOWN', widthMm: 0.3, points: [[22.0, 64.8], [11.0, 64.8], [11.0, 56.0], [18.0, 49.0], [41.0, 49.0], [52.0, 38.0]] },

  // Right joystick VR1 / VR2 / SW -> U2 fan-in (BottomLayer blue)
  { id: 't_r1', layer: 'BottomLayer', net: 'JOYR_Y', widthMm: 0.32, points: [[107.2, 26.5], [107.2, 23.0], [111.5, 23.0], [114.5, 26.0], [114.5, 28.5], [102.0, 28.5], [91.5, 28.5]] },
  { id: 't_r2', layer: 'BottomLayer', net: 'JOYR_X', widthMm: 0.32, points: [[116.4, 19.8], [116.4, 24.5], [113.0, 27.6], [91.5, 27.6]] },
  { id: 't_r3', layer: 'BottomLayer', net: 'BTN_R3', widthMm: 0.28, points: [[125.8, 29.0], [122.0, 32.8], [108.0, 32.8], [91.5, 32.8]] },
  // Right Action Buttons -> U2
  { id: 't_ap', layer: 'BottomLayer', net: 'BTN_A_PLUS', widthMm: 0.3, points: [[115.0, 49.0], [104.0, 42.0], [91.5, 42.0]] },
  { id: 't_bp', layer: 'BottomLayer', net: 'BTN_B_PLUS', widthMm: 0.3, points: [[129.0, 49.0], [122.0, 43.0], [104.0, 43.0], [91.5, 40.5]] },
  { id: 't_a', layer: 'BottomLayer', net: 'BTN_A', widthMm: 0.3, points: [[115.0, 59.0], [103.0, 45.0], [91.5, 43.2]] },
  { id: 't_b', layer: 'BottomLayer', net: 'BTN_B', widthMm: 0.3, points: [[129.2, 59.0], [124.0, 47.0], [106.0, 44.0], [91.5, 44.0]] },

  // P4 Debug Header vertical drop traces (BottomLayer blue)
  { id: 't_p4_1', layer: 'BottomLayer', net: 'UART1_TX', widthMm: 0.26, points: [[92.2, 3.0], [92.2, 16.5], [92.2, 22.0]] },
  { id: 't_p4_2', layer: 'BottomLayer', net: 'UART1_RX', widthMm: 0.26, points: [[94.4, 3.0], [94.4, 17.5], [94.4, 22.0]] },
  { id: 't_p4_3', layer: 'BottomLayer', net: 'SWDIO', widthMm: 0.26, points: [[96.6, 3.0], [96.6, 20.0]] },
  { id: 't_p4_4', layer: 'BottomLayer', net: 'SWCLK', widthMm: 0.26, points: [[98.8, 3.0], [98.8, 22.5]] },
  { id: 't_p4_5', layer: 'BottomLayer', net: '3V3', widthMm: 0.32, points: [[101.0, 3.0], [101.0, 22.5]] },

  // M1 nRF24L01+ SPI bus traces -> U2
  { id: 't_rf1', layer: 'BottomLayer', net: 'SPI1_SCK', widthMm: 0.26, points: [[72.0, 10.5], [72.0, 19.5], [73.0, 24.0]] },
  { id: 't_rf2', layer: 'BottomLayer', net: 'SPI1_MOSI', widthMm: 0.26, points: [[74.4, 10.5], [74.4, 19.5], [74.0, 24.0]] },
  { id: 't_rf3', layer: 'BottomLayer', net: 'SPI1_MISO', widthMm: 0.26, points: [[76.8, 10.5], [76.8, 19.5], [75.2, 24.0]] },

  // Center Buttons (WKUP, RESET, KEY_1) -> U2
  { id: 't_wkup', layer: 'BottomLayer', net: 'BTN_WKUP', widthMm: 0.28, points: [[57.6, 42.2], [65.0, 42.2], [70.0, 37.0]] },
  { id: 't_rst', layer: 'BottomLayer', net: 'NRST', widthMm: 0.28, points: [[75.0, 42.2], [75.0, 35.0]] },
  { id: 't_k1', layer: 'BottomLayer', net: 'BTN_KEY1', widthMm: 0.28, points: [[92.4, 42.2], [85.0, 42.2], [80.0, 37.0]] },

  // Top-left USB / LDO / Power switch links (TopLayer / BottomLayer)
  { id: 't_pwr1', layer: 'TopLayer', net: 'VIN_SW', widthMm: 0.5, points: [[38.0, 6.2], [43.4, 6.2], [54.4, 6.2], [63.8, 6.2]] },
  { id: 't_usb1', layer: 'BottomLayer', net: 'USB_DM', widthMm: 0.22, points: [[53.8, 10.5], [53.8, 16.5], [64.0, 26.8], [69.0, 26.8]] },
  { id: 't_usb2', layer: 'BottomLayer', net: 'USB_DP', widthMm: 0.22, points: [[55.0, 10.5], [55.0, 16.0], [64.8, 25.8], [69.0, 25.8]] }
];

/** Stitching & signal via array visible near the right side of the MCU core and along traces. */
export const GAMEPAD_VIAS: GamepadViaSpec[] = [
  // 4×5 thermal/GND stitching grid right of U2 core box
  ...[0, 1, 2].flatMap((col) =>
    [0, 1, 2, 3, 4].map((row) => ({
      id: `v_grid_${col}_${row}`,
      xMm: 95.8 + col * 1.15,
      yMm: 29.8 + row * 1.15,
      outerMm: 0.72,
      drillMm: 0.36,
      net: 'GND'
    }))
  ),
  // Additional signal vias
  { id: 'v_p4_1', xMm: 92.2, yMm: 22.0, outerMm: 0.75, drillMm: 0.38, net: 'UART1_TX' },
  { id: 'v_p4_2', xMm: 94.4, yMm: 22.0, outerMm: 0.75, drillMm: 0.38, net: 'UART1_RX' },
  { id: 'v_p4_3', xMm: 96.6, yMm: 20.0, outerMm: 0.75, drillMm: 0.38, net: 'SWDIO' },
  { id: 'v_p4_4', xMm: 98.8, yMm: 22.5, outerMm: 0.75, drillMm: 0.38, net: 'SWCLK' },
  { id: 'v_p4_5', xMm: 101.0, yMm: 22.5, outerMm: 0.75, drillMm: 0.38, net: '3V3' },
  { id: 'v_l1', xMm: 53.0, yMm: 28.5, outerMm: 0.7, drillMm: 0.35, net: 'JOYL_Y' },
  { id: 'v_l2', xMm: 56.0, yMm: 27.6, outerMm: 0.7, drillMm: 0.35, net: 'JOYL_X' },
  { id: 'v_r1', xMm: 102.0, yMm: 28.5, outerMm: 0.7, drillMm: 0.35, net: 'JOYR_Y' },
  { id: 'v_u2_1', xMm: 64.0, yMm: 26.8, outerMm: 0.7, drillMm: 0.35, net: 'USB_DM' },
  { id: 'v_u2_2', xMm: 64.8, yMm: 25.8, outerMm: 0.7, drillMm: 0.35, net: 'USB_DP' }
];

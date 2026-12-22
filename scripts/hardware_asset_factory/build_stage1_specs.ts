// SPDX-License-Identifier: MIT
/**
 * Stage 1: Datasheet & Mechanical Spec Grounding (`spec.json`)
 * Grounds all 865 CORE Schemarick components across all 6 hardware categories
 * into deterministic mechanical dimensions, JEDEC/IEC package archetypes,
 * solder-mask/material palettes, verified pin electrical buses, and automatic
 * Colab GPU Pipeline routing (Route A: CAD -> Blender Cycles, Route B: Parametric
 * bpy -> Blender Cycles, Route C: Reference-Anchored Studio Standardization + BiRefNet).
 */
import fs from 'node:fs';
import path from 'node:path';
import L from '../../src/core/logic.ts';
import D from '../../src/core/data.ts';

interface RawPin {
  id: string;
  name: string;
  type: string;
  desc?: string;
  pos?: [number, number] | null;
}

interface RawCoreEntry {
  slug: string;
  name: string;
  cat: string;
  summary?: string;
  voltage?: string;
  img?: string | null;
  specs?: Array<[string, string]>;
  pins?: RawPin[];
  sim?: { behavior?: string; w?: number; h?: number; params?: Record<string, unknown> };
  datasheet?: { label?: string; url?: string; status?: string | null };
}

export type PipelineRoute =
  | 'ROUTE_A_CAD_CYCLES'
  | 'ROUTE_B_PARAMETRIC_CYCLES'
  | 'ROUTE_C_STUDIO_RELIGHT_BIREFNET';

export interface GroundedPinSpec {
  id: string;
  name: string;
  type: string;
  desc: string;
  buses: string[];
  /** Template normalized [0..1] coordinate from component canvas prior to CAD/CV refinement */
  templateNorm: [number, number];
}

export interface ComponentStage1Spec {
  slug: string;
  name: string;
  cat: string;
  route: PipelineRoute;
  archetype: string;
  dimsMm: [number, number, number];
  aspectRatio: number;
  pitchMm: number;
  solderMaskHex: string;
  padFinish: 'ENIG' | 'HASL' | 'TIN_LEAD';
  partMarking: string;
  resistorBandsHex?: string[];
  ledColorHex?: string;
  cadFile?: string;
  cadFootprintRef?: string;
  cadSourceUrl?: string;
  referenceImgUrl?: string | null;
  studioPromptCategoryExt: string;
  pinCount: number;
  pins: GroundedPinSpec[];
}

const SHARED_STUDIO_LOCK =
  'Orthographic 90-degree flat-lay studio macro product photograph, zero perspective distortion, zero lens warp, crisp edge-to-edge focus (f/16 focus-stacked sharpness), uniform 5600K diffused overhead softbox illumination, subtle realistic specular highlights on metallic and glossy surfaces, isolated on pure solid #FFFFFF background (for clean alpha extraction), zero cast background shadows, zero watermarks, zero floating labels or UI graphics. Preserve 100% of original component layout, pin count, physical outline, and printed markings exactly 1:1.';

const CATEGORY_PROMPT_EXTENSIONS: Record<string, string> = {
  Microcontrollers:
    `${SHARED_STUDIO_LOCK} Authentic precision-milled PCB with exact physical outline, notches, chamfers, and plated mounting holes. Translucent glossy solder mask revealing dense underlying routed copper traces, differential pairs, ground planes, and rows of stitched micro-vias. Realistic metallic HASL/ENIG solder joints and fillets on every SMD resistor, MLCC capacitor, crystal oscillator, voltage regulator, QFP/QFN/BGA microcontroller (with crisp laser-etched part marking), tactile reset switch, USB/barrel/ICSP connectors, and matte-black plastic pin headers. Razor-sharp screen-printed white silkscreen bars (DIGITAL - PWM~, POWER, ANALOG IN, pin labels, bus arrows) with zero smudging or overlap.`,
  Sensors:
    `${SHARED_STUDIO_LOCK} Macro top-down view of sensor PCB breakout preserving exact MEMS cavity opening, optical lens/IR filter window, metallic RF/sensor housing, or exposed sensing element (ultrasonic transducers, gas mesh, photodiode, barometer port). Gold-plated ENIG or tin-plated castellated/through-hole pads, crisp silkscreen pinout (VCC, GND, SDA, SCL, INT), Qwiic/STEMMA JST-SH connectors, tiny 0402/0603 pull-up resistors and decoupling caps with authentic solder menisci.`,
  'Actuators & Displays':
    `${SHARED_STUDIO_LOCK} Exact orthographic front/top studio view preserving true material contrast: anti-reflective deep-black glass stack and visible sub-pixel bezel frame for OLED/TFT/e-Ink displays, crisp copper-orange flexible FPC ribbon cable with gold contact fingers; for motors/servos/relays: brushed steel or black anodized aluminum casing, precision-molded matte ABS/nylon housing and gear splines, braided/insulated multi-color lead wires cleanly aligned, crisp stamped or laser-etched model ratings.`,
  'Passive Components':
    `${SHARED_STUDIO_LOCK} Ultra-sharp macro orthographic studio view of single electronic component at true mechanical proportions: axial resistors with glossy tan/blue epoxy lacquer body, exact sharp IEC color bands, and tinned copper axial leads; ceramic MLCCs with warm tan/brown sintered body and bright nickel/tin end-cap terminations; electrolytic capacitors with brushed aluminum cylindrical can, stamped pressure relief vent, and crisp PVC sleeve polarity stripe; matte-black epoxy IC/transistor packages (TO-220, SOT-23, DIP, SOIC) with brushed metal heatsink tab and crisp laser-etched part code.`,
  'Power & Modules':
    `${SHARED_STUDIO_LOCK} High-density power/RF hardware flat-lay showing heavy copper trace pours, toroidal or shielded wire-wound ferrite inductors, finned black-anodized aluminum heatsinks, molded green/blue screw terminal blocks with realistic recessed brass/steel Phillips screws, multi-turn blue trimmer potentiometers with brass adjustment screw, brushed nickel EMI/RF shielding cans with crisp laser-etched FCC/model markings, and u.FL/SMA gold coaxial connectors.`,
  'Phones & Computers':
    `${SHARED_STUDIO_LOCK} Dead-flat orthographic product photography (front/rear/motherboard view per spec) with exact industrial design proportions: bead-blasted anodized aluminum or brushed titanium unibody, precision chamfered edges, razor-sharp multi-lens camera module reflections, uniform matte-black anti-reflective display glass (off or clean neutral calibration screen), exact speaker grilles, SIM/USB-C/Thunderbolt/HDMI port cutouts, and authentic keyboard/trackpad or motherboard PCIe/DIMM/CPU socket geometry.`
};

function parseDimsFromSpecs(specs: Array<[string, string]>, fallbackW: number, fallbackH: number): [number, number, number] {
  for (const [k, v] of specs) {
    if (!/size|dim|outline|package|footprint|body/i.test(k + ' ' + v)) continue;
    const m3 = v.match(/(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (m3) return [Number(m3[1]), Number(m3[2]), Number(m3[3])];
    const m2 = v.match(/(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*mm/i);
    if (m2) return [Number(m2[1]), Number(m2[2]), 3.2];
  }
  return [fallbackW, fallbackH, 3.2];
}

function solderMaskFor(slug: string, cat: string): string {
  if (/arduino-(uno|nano|mega|leonardo|micro|due|mkr|giga|portenta)/.test(slug)) return '#008187';
  if (/pi-pico|raspberry-pi|teensy|rp2040-zero/.test(slug)) return '#0C7B3B';
  if (/l298n|sim800|ft232|tb6612|redboard|sparkfun|max30102|hx711/.test(slug)) return '#A11C21';
  if (/bme280|bme680|ina219|tcs34725|ccs811|guva|oshpark|max31865/.test(slug)) return '#4D297A';
  if (/stm32-bluepill|hc-sr04|bmp280|mpu6050|relay|tp4056|rfid|gps|w5500|sd-card|pca9685|tm1637|hc-05|dht11|sw-420|adxl345|wemos|pir-hc-sr501|ads1115|lm2596|mt3608|xl4015/.test(slug)) return '#154BA0';
  if (cat === 'Microcontrollers' || /esp32|nodemcu|xiao|feather|metro|microbit|oled/.test(slug)) return '#1A1D23';
  return '#0F5C3A';
}

function classifyArchetype(c: RawCoreEntry): { route: PipelineRoute; archetype: string; defaultDims: [number, number, number]; pitchMm: number } {
  const s = c.slug.toLowerCase();
  const nm = c.name;
  const specText = (c.specs || []).map(([k, v]) => `${k}:${v}`).join(' ');
  const pinCnt = (c.pins || []).length;

  // 1. Bare IC chips (`ic-*`, `board-atmega328p`, bare ESP32 SoCs, logic/timer/analog chips in Passive Components)
  const isBareSoc = c.specs?.some(([k, v]) => k === 'Type' && /^soc$/i.test(v.trim()));
  const isRfCastModule = (c.specs?.some(([k, v]) => k === 'Type' && /^module$/i.test(v.trim())) || /^esp-12[ef]?$/.test(s)) && !/^esp-01/.test(s);
  if (s === 'board-atmega328p') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DIP', defaultDims: [34.8, 7.62, 4.2], pitchMm: 2.54 };
  }
  if (isBareSoc) {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'QFN_DFN', defaultDims: [7.0, 7.0, 0.9], pitchMm: 0.5 };
  }
  if (isRfCastModule) {
    const hasUfl = /u$|ue$|ie$|ib$|02u$/i.test(s);
    return {
      route: 'ROUTE_B_PARAMETRIC_CYCLES',
      archetype: hasUfl ? 'RF_SHIELD_MODULE_UFL' : 'RF_SHIELD_MODULE',
      defaultDims: /mini/.test(s) ? [13.2, 16.6, 2.4] : [18.0, 25.5, 3.1],
      pitchMm: 1.27
    };
  }
  if (s.startsWith('ic-')) {
    if (/wroom|wrover|mini-1|pico-v3/.test(s) && /module/i.test(specText)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'RF_SHIELD_MODULE', defaultDims: [18.0, 25.5, 3.1], pitchMm: 1.27 };
    }
    if (/sot-?223/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SOT223', defaultDims: [6.5, 3.5, 1.6], pitchMm: 2.3 };
    if (/sot-?23/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SOT23', defaultDims: [2.9, 1.6, 1.1], pitchMm: 0.95 };
    if (/to-?263|d2pak/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO263', defaultDims: [10.2, 9.0, 4.5], pitchMm: 1.7 };
    if (/to-?252|dpak/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO252', defaultDims: [6.6, 6.1, 2.3], pitchMm: 2.28 };
    if (/to-?220/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO220', defaultDims: [10.2, 15.6, 4.5], pitchMm: 2.54 };
    if (/to-?92/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO92', defaultDims: [4.8, 4.6, 3.7], pitchMm: 1.27 };
    if (/dip/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DIP', defaultDims: [Math.max(9.2, (pinCnt / 2) * 2.54), 7.62, 3.8], pitchMm: 2.54 };
    if (/soic|sop-?8|sop-?16/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SOIC', defaultDims: [Math.max(4.9, (pinCnt / 2) * 1.27), 3.9, 1.6], pitchMm: 1.27 };
    if (/tssop|msop|ssop/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TSSOP', defaultDims: [Math.max(4.4, (pinCnt / 2) * 0.65), 4.4, 1.1], pitchMm: 0.65 };
    if (/lqfp|tqfp|qfp/i.test(specText)) return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'QFP_TQFP', defaultDims: [10.0, 10.0, 1.4], pitchMm: 0.5 };
    if (/lga|mems|optical|cavity/i.test(specText) || /bme|bmp|lsm|icm|bma|bmi|lis|adxl|vl53|apds|veml|tsl|opt3001|tcs|as7|mlx90640|sph06|ics43|sdp|scd|sgp|sht|ens|aht/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'MEMS_LGA_SENSOR', defaultDims: [3.0, 3.0, 0.95], pitchMm: 0.5 };
    }
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'QFN_DFN', defaultDims: [7.0, 7.0, 0.9], pitchMm: 0.5 };
  }

  // 2. Discrete LEDs, Transistors, Regulators, Diodes, Sensors outside Passive Components
  if (s === 'led-5mm' || s === 'led-3mm' || /^led-(red|green|blue|yellow|white|ir|uv)/.test(s)) {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'LED_5MM_THT', defaultDims: [5.8, 14.0, 5.0], pitchMm: 2.54 };
  }
  if (s === 'led-rgb-5mm') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'LED_RGB_4PIN', defaultDims: [6.2, 15.0, 5.0], pitchMm: 1.27 };
  }
  if (s === 'ws2812b') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'WS2812B_PLCC4', defaultDims: [5.0, 5.0, 1.6], pitchMm: 3.2 };
  }
  if (s === 'lm7805' || s === 'lm317' || s === 'tip120' || /to-?220/i.test(nm + ' ' + specText) && pinCnt <= 5 && c.cat !== 'Power & Modules') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO220', defaultDims: [10.2, 18.5, 4.5], pitchMm: 2.54 };
  }
  if (s === 'lm7805') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO220', defaultDims: [10.2, 18.5, 4.5], pitchMm: 2.54 };
  }
  if (s === 's8050' || s === 'tl431' || s === 'ds18b20' || s === 'a3144-hall') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO92', defaultDims: [4.8, 14.0, 3.7], pitchMm: 1.27 };
  }
  if (s === 'ldr') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'LDR_GL55', defaultDims: [5.4, 12.0, 4.4], pitchMm: 3.4 };
  }
  if (s === 'buzzer-active' || s === 'buzzer-passive') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'BUZZER_THT', defaultDims: [12.0, 12.0, 9.5], pitchMm: 7.6 };
  }
  if (s === 'cell-18650') {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'CELL_18650', defaultDims: [65.0, 18.3, 18.3], pitchMm: 65.0 };
  }

  // 3. All 200 Passive Components -> Route B Parametric JEDEC/IEC Blender Cycles GPU
  if (c.cat === 'Passive Components') {
    if (/smd|0402|0603|0805|1206|1210|2512/.test(s + ' ' + specText) && /resistor/.test(s + ' ' + nm.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SMD_RESISTOR', defaultDims: [2.0, 1.25, 0.55], pitchMm: 1.8 };
    }
    if (/power-resistor|cement|wirewound|5w|10w/i.test(s + ' ' + nm)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'CEMENT_POWER_RESISTOR', defaultDims: [22.0, 9.5, 9.0], pitchMm: 28.0 };
    }
    if (/resistor/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'AXIAL_RESISTOR', defaultDims: [18.0, 3.2, 3.2], pitchMm: 15.24 };
    }
    if (/electrolytic/.test(s + ' ' + specText.toLowerCase()) || s === 'capacitor') {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'ELECTROLYTIC_CAP', defaultDims: [8.0, 16.0, 8.0], pitchMm: 3.5 };
    }
    if (/mlcc|smd/.test(s + ' ' + specText.toLowerCase()) && /cap/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SMD_MLCC', defaultDims: [2.0, 1.25, 0.85], pitchMm: 1.8 };
    }
    if (/tantalum/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TANTALUM_CAP', defaultDims: [5.5, 11.0, 3.5], pitchMm: 2.54 };
    }
    if (/film-cap|polypropylene|polyester/.test(s + ' ' + specText.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'FILM_BOX_CAP', defaultDims: [13.0, 11.0, 5.0], pitchMm: 10.0 };
    }
    if (/ceramic-cap|disc/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'CERAMIC_DISC_CAP', defaultDims: [6.0, 11.5, 2.5], pitchMm: 5.08 };
    }
    if (/supercap/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'ELECTROLYTIC_CAP', defaultDims: [10.5, 20.0, 10.5], pitchMm: 5.0 };
    }
    if (/trimmer|3296/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TRIMMER_3296', defaultDims: [9.5, 10.0, 4.8], pitchMm: 2.54 };
    }
    if (/potentiometer|rheostat/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'ROTARY_POT', defaultDims: [17.0, 24.0, 9.0], pitchMm: 5.0 };
    }
    if (/toroid/.test(s + ' ' + specText.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TOROID_INDUCTOR', defaultDims: [14.0, 14.0, 7.0], pitchMm: 10.0 };
    }
    if (/smd|shielded|cdrh|srn/.test(s + ' ' + specText.toLowerCase()) && /inductor|choke/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SMD_POWER_INDUCTOR', defaultDims: [7.3, 7.3, 4.5], pitchMm: 5.0 };
    }
    if (/inductor|choke/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TOROID_INDUCTOR', defaultDims: [13.5, 13.5, 6.5], pitchMm: 9.0 };
    }
    if (/transformer/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'POWER_TRANSFORMER', defaultDims: [32.0, 27.0, 22.0], pitchMm: 5.0 };
    }
    if (/ferrite/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'FERRITE_BEAD', defaultDims: [14.0, 3.6, 3.6], pitchMm: 12.0 };
    }
    if (/varistor|mov/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'MOV_VARISTOR', defaultDims: [10.5, 14.5, 4.0], pitchMm: 7.5 };
    }
    if (/ptc|polyfuse|resettable/.test(s + ' ' + nm.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'PTC_FUSE', defaultDims: [7.4, 13.5, 3.0], pitchMm: 5.08 };
    }
    if (/fuse/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'GLASS_FUSE', defaultDims: [20.0, 5.2, 5.2], pitchMm: 20.0 };
    }
    if (/1n4148|zener|do-?35|glass/.test(s + ' ' + specText.toLowerCase()) && /diode|zener/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DO35_GLASS_DIODE', defaultDims: [16.0, 2.0, 2.0], pitchMm: 10.16 };
    }
    if (/smd|sma|smb|smc|sod/.test(s + ' ' + specText.toLowerCase()) && /diode|schottky|tvs/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SMA_SMD_DIODE', defaultDims: [5.2, 2.7, 2.2], pitchMm: 4.0 };
    }
    if (/bridge-rectifier|kbpc|db107|mb6s/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DIP', defaultDims: [8.5, 6.5, 3.2], pitchMm: 5.08 };
    }
    if (/diode|1n400|1n58|uf400|tvs|schottky/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DO41_EPOXY_DIODE', defaultDims: [17.0, 2.7, 2.7], pitchMm: 10.16 };
    }
    if (/sot-?23/.test(s + ' ' + specText.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SOT23', defaultDims: [2.9, 1.6, 1.1], pitchMm: 0.95 };
    }
    if (/to-?220|irfz|irf5|irlz|tip|mosfet-n|mosfet-p|triac|scr|igbt/.test(s) && !/2n7000|bs170/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO220', defaultDims: [10.2, 18.5, 4.5], pitchMm: 2.54 };
    }
    if (/transistor|2n2222|2n390|bc54|bc55|2n7000|bs170|jfet/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TO92', defaultDims: [4.8, 14.0, 3.7], pitchMm: 1.27 };
    }
    if (/crystal|hc-?49/.test(s) && !/oscillator|smd/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'HC49_CRYSTAL', defaultDims: [11.0, 13.0, 4.6], pitchMm: 4.88 };
    }
    if (/oscillator|crystal/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SMD_CRYSTAL', defaultDims: [5.0, 3.2, 1.3], pitchMm: 2.54 };
    }
    if (/pushbutton|tact/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'TACT_SWITCH', defaultDims: [6.2, 6.2, 4.3], pitchMm: 4.5 };
    }
    if (/dip-switch/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'DIP_SWITCH', defaultDims: [11.6, 9.8, 4.8], pitchMm: 2.54 };
    }
    if (/switch|toggle|slide|rocker|reed/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SLIDE_SWITCH', defaultDims: [11.6, 6.0, 5.5], pitchMm: 2.54 };
    }
    if (/screw-terminal|terminal-block/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SCREW_TERMINAL', defaultDims: [Math.max(10.5, pinCnt * 5.08), 8.2, 10.0], pitchMm: 5.08 };
    }
    if (/header|jumper/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'PIN_HEADER', defaultDims: [Math.max(10.16, pinCnt * 2.54), 5.0, 8.5], pitchMm: 2.54 };
    }
    if (/jst|xh|ph|molex|xt60|xt30|deans/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'JST_CONNECTOR', defaultDims: [Math.max(8.0, pinCnt * 2.5), 7.5, 6.0], pitchMm: 2.5 };
    }
    if (/usb/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'USB_CONNECTOR', defaultDims: [9.0, 7.5, 3.2], pitchMm: 0.5 };
    }
    if (/barrel-jack|dc-jack/.test(s)) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'BARREL_JACK', defaultDims: [14.4, 9.0, 11.0], pitchMm: 6.0 };
    }
    if (/soic/.test(s + ' ' + specText.toLowerCase()) && !/dip/.test(specText.toLowerCase())) {
      return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'SOIC', defaultDims: [Math.max(4.9, (pinCnt / 2) * 1.27), 3.9, 1.6], pitchMm: 1.27 };
    }
    // Default for logic ICs, timers (NE555, 74HC595, LM358, LM393, optocouplers, EEPROMs, etc.)
    return {
      route: 'ROUTE_B_PARAMETRIC_CYCLES',
      archetype: 'DIP',
      defaultDims: [Math.max(9.6, Math.ceil(Math.max(4, pinCnt) / 2) * 2.54), 7.62, 3.8],
      pitchMm: 2.54
    };
  }

  // 4. Phones & Computers connectors/ports vs complete devices/boards
  if (c.cat === 'Phones & Computers' && /(connector|socket|slot|port|header|jack)$/i.test(s)) {
    return { route: 'ROUTE_B_PARAMETRIC_CYCLES', archetype: 'HIGH_DENSITY_CONNECTOR', defaultDims: [18.0, 8.5, 4.2], pitchMm: 0.8 };
  }

  // 5. Multi-component Dev Boards, Sensors, Displays, Power Modules, Phones & Computers -> Route A (when exact 1:1 board CAD matches) or Route C
  const simW = c.sim?.w || 180;
  const simH = c.sim?.h || 140;
  const defaultDims: [number, number, number] = [
    Math.round((simW * 0.28) * 10) / 10,
    Math.round((simH * 0.28) * 10) / 10,
    4.5
  ];
  return {
    route: 'ROUTE_C_STUDIO_RELIGHT_BIREFNET',
    archetype: c.cat === 'Phones & Computers' ? 'DEVICE_ORTHO' : 'PCB_MODULE',
    defaultDims,
    pitchMm: 2.54
  };
}

function shortPartMarking(c: RawCoreEntry): string {
  const s = c.slug;
  if (s === 'board-atmega328p') return 'ATMEGA328P-PU';
  if (s.startsWith('ic-')) return s.slice(3).toUpperCase();
  const m = c.name.match(/\b([A-Z]{1,4}\d{2,5}[A-Z0-9-]{0,5})\b/);
  if (m && m[1]) return m[1];
  return c.name.split(/[(\u2014–-]/)[0]?.trim().slice(0, 14).toUpperCase() || c.slug.toUpperCase();
}

function main(): void {
  const root = process.cwd();
  const core3dPath = path.join(root, 'public', 'kicad-pack', 'core-3d-map.json');
  const rawCore3d: Record<string, { file?: string; footprintRef?: string; dimsMm?: [number, number, number]; sourceUrl?: string }> =
    fs.existsSync(core3dPath) ? JSON.parse(fs.readFileSync(core3dPath, 'utf8')) : {};

  // Clean bogus fuzzy matches in core-3d-map.json so every mapped CAD model is strictly 1:1 verified
  const coreBySlug = new Map((D.CORE as RawCoreEntry[]).map((entry) => [entry.slug, entry]));
  const cleanedCore3d: typeof rawCore3d = {};
  for (const [slug, info] of Object.entries(rawCore3d)) {
    const fp = (info.footprintRef || info.file || '').toLowerCase();
    const entry = coreBySlug.get(slug);
    const isSoc = entry?.specs?.some(([k, v]) => k === 'Type' && /^soc$/i.test(v.trim()));
    if (fp.includes('937_panel_mount_usb_cable')) continue;
    if (slug === 'esp-01' && fp.includes('esp-12e')) continue;
    if (slug.startsWith('arduino-') && fp.includes('wroom')) continue;
    if (slug.startsWith('laptop-') || slug.startsWith('desktop-') || slug.startsWith('phone-')) continue;
    if (slug === 'case-fan-3pin' && fp.includes('vishay_mold')) continue;
    if (isSoc && fp.includes('wroom')) continue;
    cleanedCore3d[slug] = info;
  }
  if (Object.keys(cleanedCore3d).length !== Object.keys(rawCore3d).length) {
    fs.writeFileSync(core3dPath, JSON.stringify(cleanedCore3d, null, 2) + '\n', 'utf8');
    console.log(`Cleaned ${Object.keys(rawCore3d).length - Object.keys(cleanedCore3d).length} mismatched fuzzy entries from core-3d-map.json`);
  }

  const coreEntries = D.CORE as RawCoreEntry[];
  const outSpecs: ComponentStage1Spec[] = [];
  const routeCounts: Record<string, number> = {};

  for (const c of coreEntries) {
    const base = classifyArchetype(c);
    const cad = cleanedCore3d[c.slug];
    let route = base.route;

    // Upgrade exact open-source Espressif/Seeed CAD matches to ROUTE_A_CAD_CYCLES
    // (DevKits & breakout boards stay on ROUTE_C for crisp real silkscreen; WS2812B uses custom multi-material Pipeline B)
    const exactCadSlugs = new Set([
      'esp32-wroom-32', 'esp32-wroom-32d', 'esp32-wroom-32e', 'esp32-wroom-32u', 'esp32-wroom-32ue',
      'esp32-wrover-b', 'esp32-wrover-e', 'esp32-wrover-ib', 'esp32-wrover-ie',
      'esp32-mini-1', 'esp32-mini-1u', 'esp32-s3-wroom-1', 'esp32-c3-wroom-02'
    ]);
    if (exactCadSlugs.has(c.slug)) {
      route = 'ROUTE_A_CAD_CYCLES';
    }

    const dimsMm = parseDimsFromSpecs(c.specs || [], base.defaultDims[0], base.defaultDims[1]);
    const simW = Math.max(1, c.sim?.w || 180);
    const simH = Math.max(1, c.sim?.h || 140);
    const rawPins = c.pins || [];

    const groundedPins: GroundedPinSpec[] = rawPins.map((p, idx) => {
      let nx = 0.5;
      let ny = 0.5;
      if (p.pos && Number.isFinite(p.pos[0]) && Number.isFinite(p.pos[1])) {
        nx = Math.min(0.98, Math.max(0.02, p.pos[0] / simW));
        ny = Math.min(0.98, Math.max(0.02, p.pos[1] / simH));
      } else {
        const half = Math.ceil(rawPins.length / 2);
        if (idx < half) {
          nx = 0.06;
          ny = (idx + 1) / (half + 1);
        } else {
          nx = 0.94;
          ny = (idx - half + 1) / (rawPins.length - half + 1);
        }
      }
      const buses: string[] = typeof L.pinTagOf === 'function' ? L.pinTagOf(p) : [p.type || 'Signal'];
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        desc: p.desc || '',
        buses,
        templateNorm: [Math.round(nx * 10000) / 10000, Math.round(ny * 10000) / 10000]
      };
    });

    let resistorBandsHex: string[] | undefined;
    if (base.archetype === 'AXIAL_RESISTOR') {
      const ohms = Number(c.sim?.params?.ohms ?? 4700);
      const tol = Number(c.sim?.params?.tol ?? 5);
      const bands = typeof L.resistorColorBands === 'function' ? (L.resistorColorBands(ohms, tol) ?? []) : [];
      resistorBandsHex = bands.map((b: { hex: string }) => b.hex);
    }

    let ledColorHex: string | undefined;
    if (base.archetype.startsWith('LED_')) {
      ledColorHex = String(c.sim?.params?.colorHex ?? (/green/.test(c.slug) ? '#29C94F' : /blue/.test(c.slug) ? '#1E80FF' : /yellow/.test(c.slug) ? '#FFCC00' : /white/.test(c.slug) ? '#F2F6FF' : '#FF3B30'));
    }

    const spec: ComponentStage1Spec = {
      slug: c.slug,
      name: c.name,
      cat: c.cat,
      route,
      archetype: base.archetype,
      dimsMm,
      aspectRatio: Math.round((dimsMm[0] / Math.max(0.1, dimsMm[1])) * 1000) / 1000,
      pitchMm: base.pitchMm,
      solderMaskHex: solderMaskFor(c.slug, c.cat),
      padFinish: /gold|enig|feather|sparkfun|bme|xiao|pico/i.test(c.slug + ' ' + c.name) ? 'ENIG' : 'HASL',
      partMarking: shortPartMarking(c),
      ...(resistorBandsHex ? { resistorBandsHex } : {}),
      ...(ledColorHex ? { ledColorHex } : {}),
      ...(cad?.file ? { cadFile: cad.file } : {}),
      ...(cad?.footprintRef ? { cadFootprintRef: cad.footprintRef } : {}),
      ...(cad?.sourceUrl ? { cadSourceUrl: cad.sourceUrl } : {}),
      referenceImgUrl: c.img ?? null,
      studioPromptCategoryExt: CATEGORY_PROMPT_EXTENSIONS[c.cat] || SHARED_STUDIO_LOCK,
      pinCount: groundedPins.length,
      pins: groundedPins
    };
    outSpecs.push(spec);
    routeCounts[route] = (routeCounts[route] || 0) + 1;
  }

  const outDir = path.join(root, 'scripts', 'hardware_asset_factory');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'stage1_specs.json');
  fs.writeFileSync(outPath, JSON.stringify(outSpecs, null, 2) + '\n', 'utf8');
  console.log(`Stage 1 grounded ${outSpecs.length} CORE specs -> ${outPath}`);
  console.log('Pipeline routing breakdown:', routeCounts);
}

main();

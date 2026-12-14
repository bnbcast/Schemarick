/* Schemarick catalog data: hand-curated CORE articles + deterministic permutation generator.
   Generated variants inherit pins/specs template from their family core entry.
   UMD: browser window.SCHEMARICK_DATA, Node module.exports. */
(function (root, factory) {
  var resolved = root.SchemarickLogic;
  if (!resolved && typeof require === 'function') { try { resolved = require('./logic.js'); } catch (e) {} }
  var api = factory(resolved);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SCHEMARICK_DATA = api;
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';
  if (!L) throw new Error('logic.js must load before data.js');

  function dk(q) {
    var clean = String(q || '').replace(/\([^)]*\)/g, ' ').replace(/\b(datasheet|search)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    return 'https://www.alldatasheet.com/view.jsp?Searchword=' + encodeURIComponent(clean || q);
  }
  // pin shorthand: [id, name, type, desc, x?, y?]
  function P(a) { return { id: a[0], name: a[1], type: a[2], desc: a[3], pos: a[4] != null ? [a[4], a[5]] : null }; }
  function C(o) {
    o.pins = (o.pins || []).map(P);
    o.specs = o.specs || [];
    o.sim = o.sim || { behavior: 'none', controls: [], w: 120, h: 80 };
    o.img = o.img || null; // real reference photo URL (verified); null -> runtime Commons lookup in UI
    o.datasheet = o.datasheet || { label: 'Datasheet search', url: dk(o.name || o.slug), status: null, verified: null };
    if (['pdf', 'blocked', 'dead', 'none'].indexOf(o.datasheet.status) < 0) o.datasheet.status = null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.datasheet.verified || '')) o.datasheet.verified = null;
    if (!o.datasheet.verified && o.datasheet.label) o.datasheet.label = o.datasheet.label.replace(/\(PDF,\s*verified\)/gi, '(PDF)').replace(/,\s*verified/gi, ''); // never claim "verified" without a verified date (17 CORE labels did)
    o.core = true;
    return o;
  }

  var CORE = [
    C({ slug: 'arduino-uno', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Arduino_Uno_-_R3.jpg?width=800', imgCredit: 'Photo: Arduino Uno - R3.jpg by SparkFun Electronics · CC BY 2.0 · Wikimedia Commons', name: 'Arduino Uno R3', cat: 'Microcontrollers', aliases: ['uno', 'atmega328p', 'arduino uno'], family: 'controller',
      voltage: '5V logic · 7–12V input', summary: 'The classic ATmega328P board: 14 digital pins, 6 analog inputs, USB serial — the board most tutorials start with.',
      lead: 'The **Arduino Uno R3** is a microcontroller board built around the ATmega328P, designed for education and rapid prototyping. It is the reference platform of the Arduino ecosystem: thousands of libraries, shields and tutorials assume its pin layout.',
      how: 'The ATmega328P runs at 16 MHz with 32 KB flash, 2 KB SRAM and 1 KB EEPROM. Pins D0–D13 are digital (D3, D5, D6, D9, D10, D11 support PWM), A0–A5 are analog inputs, and A4/A5 double as I2C. Logic is 5 V — the pins are **not** 3.3 V tolerant, so level-shift when talking to 3.3 V-only parts like the ESP32 or RC522.',
      wiringNote: 'Power from USB or a 7–12 V barrel jack. Never power servos or motors from the 5 V pin under load — use a separate regulated 5 V supply and share GND.',
      pins: [
        ['NC','NC','signal','Not connected (power header pin 1)',10,101],['IOREF','IOREF','power','I/O reference voltage',10,111],['RESET','RESET','power','Board reset (power header)',10,120],['3V3','3.3V','power','3.3 V rail (max ~150 mA)',10,130],['5V','5V','power','Regulated 5 V output rail',10,139],['GND','GND','power','Ground reference',10,148],['GND2','GND','power','Second ground pin',10,157],['VIN','VIN','power','Unregulated input 7–12 V',10,167],
        ['A0','A0','analog-in','Analog input 0 (10-bit ADC)',10,185],['A1','A1','analog-in','Analog input 1',10,195],['A2','A2','analog-in','Analog input 2',10,204],['A3','A3','analog-in','Analog input 3',10,213],['A4','A4 / SDA','i2c','I2C data (SDA)',10,222],['A5','A5 / SCL','i2c','I2C clock (SCL)',10,232],
        ['SCL','SCL / D19','i2c','I2C clock (dedicated header pin)',190,67],['SDA','SDA / D18','i2c','I2C data (dedicated header pin)',190,77],['AREF','AREF','power','Analog reference',190,87],['GND3','GND','power','Ground',190,96],['D13','D13 / LED','digital','Digital 13, onboard LED pin',190,106],['D12','D12','digital','Digital 12',190,116],['D11','D11 / PWM','pwm','PWM output',190,125],['D10','D10 / PWM / SS','pwm','PWM output, SPI SS',190,135],['D9','D9 / PWM','pwm','PWM — classic servo signal pin',190,144],['D8','D8','digital','Digital 8',190,154],
        ['D7','D7','digital','Digital 7',190,167],['D6','D6 / PWM','pwm','PWM output',190,176],['D5','D5 / PWM','pwm','PWM output',190,185],['D4','D4','digital','Digital 4',190,195],['D3','D3 / PWM / INT1','pwm','PWM output, external interrupt 1',190,204],['D2','D2 (INT0)','digital','Digital 2, external interrupt 0',190,213],['D1','D1 / TX','uart','UART0 TX (USB-serial shares this pin)',190,222],['D0','D0 / RX','uart','UART0 RX (USB-serial shares this pin)',190,232]],
      specs: [['Microcontroller','ATmega328P'],['Clock','16 MHz'],['Flash / SRAM / EEPROM','32 KB / 2 KB / 1 KB'],['Digital I/O','14 (6 PWM)'],['Analog inputs','6 × 10-bit'],['Operating voltage','5 V'],['Input voltage','7–12 V'],['DC per pin','20 mA (40 mA abs. max)'],['Size','68.6 × 53.4 mm'],['USB','USB-B via ATmega16U2']],
      datasheet: { label: 'Arduino Uno R3 datasheet (PDF)', url: 'https://docs.arduino.cc/resources/datasheets/ABX00066-datasheet.pdf', status: 'dead' }, // 404 verified 2026-12-13; card falls back to lookup
      sim: { behavior: 'controller', w: 200, h: 250, controls: [], params: { mode: 'blink' } } }),

    /* Uno R4 family (CU41): RA4M1 boards share the Uno header layout but are NOT ATmega328P boards.
       Pins are cloned from arduino-uno post-init below (same physical headers); specs/datasheet here are their own. */
    C({ slug: 'arduino-uno-r4-wifi', name: 'Arduino Uno R4 WiFi', cat: 'Microcontrollers', aliases: ['uno r4 wifi', 'ra4m1', 'r7fa4m1ab', 'uno r4', 'arduino uno r4 wifi'], family: 'controller',
      voltage: '5V logic · 6–24V input', summary: 'Uno R4 WiFi: Renesas RA4M1 (Arm Cortex-M4) + ESP32-S3 Wi-Fi/BT, USB-C native USB, 12×8 LED matrix — same Uno pin headers, completely different chip.',
      lead: 'The **Arduino Uno R4 WiFi** replaces the ATmega328P with a 48 MHz Renesas RA4M1 and adds an ESP32-S3 wireless companion, a 12×8 red LED matrix, Qwiic I2C connector and USB-C. It keeps the Uno R3 header positions and 5 V logic, so R3 shields fit — but peripherals, memory and limits are all different.',
      how: 'RA4M1: 256 KB flash, 32 KB SRAM, 8 KB data flash, up to 14-bit ADC (A0–A5 usable as analog inputs; A0 also a 12-bit DAC output). 14 digital pins (6 PWM), I2C on A4/A5 plus the Qwiic connector, SPI on D10–D13. No ATmega16U2 — the RA4M1 speaks USB natively over USB-C. Input 6–24 V via barrel/Vin.',
      wiringNote: 'Not an ATmega328P board: AVR-specific code/libraries will not work. The LED matrix and ESP32-S3 are driven over internal buses — see the R4 docs. A0 can output analog (DAC); A1–A5 cannot.',
      pins: [],
      specs: [['Microcontroller', 'Renesas RA4M1 (R7FA4M1AB)'], ['CPU', 'Arm Cortex-M4F @ 48 MHz'], ['Flash / SRAM / Data flash', '256 KB / 32 KB / 8 KB'], ['Wireless', 'ESP32-S3 Wi-Fi + Bluetooth 5 (via ESP32-S3-MINI-1)'], ['Digital I/O', '14 (6 PWM)'], ['Analog inputs', '6 × up to 14-bit (A0 also 12-bit DAC out)'], ['Operating voltage', '5 V'], ['Input voltage', '6–24 V'], ['USB', 'USB-C, RA4M1 native USB/HID'], ['Display', '12×8 (96) red LED matrix'], ['Size', '68.6 × 53.3 mm']],
      datasheet: { label: 'Arduino Uno R4 WiFi documentation', url: 'https://docs.arduino.cc/hardware/uno-r4-wifi/' },
      sim: { behavior: 'controller', w: 200, h: 250, controls: [], params: { mode: 'blink', rail: 5 } } }),

    C({ slug: 'arduino-uno-r4-minima', name: 'Arduino Uno R4 Minima', cat: 'Microcontrollers', aliases: ['uno r4 minima', 'ra4m1 minima', 'uno r4 minimal'], family: 'controller',
      voltage: '5V logic · 6–24V input', summary: 'Uno R4 Minima: the RA4M1 Uno without wireless — no ESP32-S3, no LED matrix, USB-C native USB, plus a SWD debug header.',
      lead: 'The **Arduino Uno R4 Minima** is the lean sibling of the R4 WiFi: same Renesas RA4M1 and Uno headers, but no ESP32-S3 radio companion and no LED matrix. It adds a 10-pin SWD debug header for J-Link/OpenOCD workflows.',
      how: 'RA4M1 @ 48 MHz, 256 KB flash / 32 KB SRAM / 8 KB data flash, 14 digital (6 PWM), 6 analog (≤14-bit, A0 = 12-bit DAC). USB-C with native USB. Same 6–24 V input range as the WiFi version.',
      wiringNote: 'Choose Minima for wired projects and SWD debugging; choose R4 WiFi when you need Wi-Fi/BT or the LED matrix. Pin headers are identical between the two.',
      pins: [],
      specs: [['Microcontroller', 'Renesas RA4M1 (R7FA4M1AB)'], ['CPU', 'Arm Cortex-M4F @ 48 MHz'], ['Flash / SRAM / Data flash', '256 KB / 32 KB / 8 KB'], ['Digital I/O', '14 (6 PWM)'], ['Analog inputs', '6 × up to 14-bit (A0 also 12-bit DAC out)'], ['Operating voltage', '5 V'], ['Input voltage', '6–24 V'], ['USB', 'USB-C, RA4M1 native USB/HID'], ['Debug', 'SWD 10-pin header'], ['Size', '68.6 × 53.3 mm']],
      datasheet: { label: 'Arduino Uno R4 Minima documentation', url: 'https://docs.arduino.cc/hardware/uno-r4-minima/' },
      sim: { behavior: 'controller', w: 200, h: 250, controls: [], params: { mode: 'blink', rail: 5 } } }),

    C({ slug: 'arduino-mega-2560', name: 'Arduino Mega 2560', cat: 'Microcontrollers', aliases: ['mega 2560', 'atmega2560', 'mega', 'arduino mega'], family: 'controller',
      voltage: '5V logic · 7–12V input', summary: 'The big Uno: ATmega2560 with 54 digital pins (15 PWM), 16 analog inputs, 4 UARTs and 256 KB flash.',
      lead: 'The **Arduino Mega 2560** stretches the Uno layout to ~102 mm: an ATmega2560 (100-pin TQFP) with 54 digital I/O, 16 analog inputs and four hardware UARTs. Same 5 V logic and USB-B + ATmega16U2 as the Uno R3, but I2C moves to D20/D21 and SPI to D50–D53.',
      how: 'ATmega2560 @ 16 MHz, 256 KB flash (8 KB used by bootloader), 8 KB SRAM, 4 KB EEPROM. Digital D0–D53 (PWM on D2–D13 and D44–D46), analog A0–A15, I2C on SDA=D20/SCL=D21, SPI on D50–D53. A4/A5 are analog-only here — do not wire I2C there.',
      wiringNote: 'Mega shields must match the longer board. Never power the board and a shield from two sources at once. The far-edge D22–D53 bank needs its own header row.',
      pins: [],
      specs: [['Microcontroller', 'ATmega2560'], ['Clock', '16 MHz'], ['Flash / SRAM / EEPROM', '256 KB / 8 KB / 4 KB'], ['Digital I/O', '54 (15 PWM)'], ['Analog inputs', '16 × 10-bit'], ['UARTs', '4 hardware serial'], ['Operating voltage', '5 V'], ['Input voltage', '7–12 V'], ['USB', 'USB-B via ATmega16U2'], ['Size', '101.6 × 53.3 mm']],
      datasheet: { label: 'Arduino Mega 2560 documentation', url: 'https://docs.arduino.cc/hardware/mega-2560/' },
      sim: { behavior: 'controller', w: 200, h: 330, controls: [], params: { mode: 'blink', rail: 5 } } }),

    C({ slug: 'pi-pico-w', name: 'Raspberry Pi Pico W', cat: 'Microcontrollers', aliases: ['pico w', 'pico wireless', 'rp2040 wifi', 'cyw43439'], family: 'controller',
      voltage: '3.3V logic · 1.8–3.63V IO', summary: 'Pico W: RP2040 plus CYW43439 Wi-Fi + Bluetooth 5.2 — identical 40-pin pinout to Pico, onboard PCB antenna, LED on WL_GPIO0.',
      lead: 'The **Raspberry Pi Pico W** adds an Infineon CYW43439 wireless module (2.4 GHz Wi-Fi 802.11n + Bluetooth 5.2) to the RP2040 Pico. External pinout is identical to the non-wireless Pico; internally RP2040 GP23–29 talk SPI to the CYW43, and the user LED is driven by WL_GPIO0 on the wireless chip, not GP25.',
      how: 'Same RP2040 dual Cortex-M0+ @ 133 MHz, 264 KB SRAM, 2 MB flash. GP29/ADC3 reads VSYS/3 only on non-W boards (consumed by wireless PSU sensing on W — verify in SDK). Antenna is a PCB trace in a bottom-edge keep-out — no external antenna or U.FL connector exists.',
      wiringNote: 'Fixed 3.3 V IO, not 5 V tolerant (same as Pico). LED code must use the CYW43 driver (WL_GPIO0) on W — blinking GP25 does nothing useful. Keep metal away from the PCB antenna keep-out.',
      pins: [],
      specs: [['CPU', '2× Cortex-M0+ @ 133 MHz (RP2040)'], ['Radio', 'CYW43439: Wi-Fi 802.11n 2.4 GHz · BT 5.2 LE/Classic'], ['Antenna', 'Onboard PCB antenna (no external connector)'], ['SRAM', '264 KB'], ['Flash', '2 MB on-board'], ['ADC', '4 × 12-bit (+VSYS/3)'], ['USB', '1.1 device'], ['IO voltage', '3.3 V fixed — NOT 5 V tolerant'], ['Onboard LED', 'WL_GPIO0 (CYW43), not GP25']],
      datasheet: { label: 'Raspberry Pi Pico W Datasheet (RP-008312-DS)', url: 'https://datasheets.raspberrypi.com/picow/pico-w-datasheet.pdf' },
      sim: { behavior: 'controller', w: 110, h: 267, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'pi-pico-2', name: 'Raspberry Pi Pico 2', cat: 'Microcontrollers', aliases: ['pico 2', 'rp2350', 'raspberry pi pico 2'], family: 'controller',
      voltage: '3.3V logic · 1.8–3.63V IO', summary: 'Pico 2: RP2350 with dual Cortex-M33 @ 150 MHz (or RISC-V Hazard3), 520 KB SRAM, 4 MB flash — same Pico pinout.',
      lead: 'The **Raspberry Pi Pico 2** upgrades the Pico to the RP2350: dual Arm Cortex-M33 cores at 150 MHz (dual Hazard3 RISC-V cores are selectable), 520 KB SRAM and 4 MB flash, keeping the exact Pico 40-pin header layout and GP25 onboard LED.',
      how: 'RP2350 adds a second PIO block (12 state machines total), more DMA/PWM resources and improved ADC/PMP security features. Pin-for-pin compatible headers with Pico/Pico W (non-W), fixed 3.3 V IO.',
      wiringNote: 'Fixed 3.3 V IO, not 5 V tolerant. RP2350 SDK/bootloader differs from RP2040 — use Pico 2 (RP2350) board definitions, not Pico.',
      pins: [],
      specs: [['CPU', '2× Cortex-M33 @ 150 MHz (RP2350, or 2× Hazard3 RISC-V)'], ['SRAM', '520 KB'], ['Flash', '4 MB on-board'], ['ADC', '4 × 12-bit (+VSYS/3)'], ['USB', '1.1 device'], ['IO voltage', '3.3 V fixed — NOT 5 V tolerant'], ['PIO', '2 blocks · 12 state machines']],
      sim: { behavior: 'controller', w: 110, h: 267, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'arduino-nano', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Arduino_Nano.jpg?width=800', imgCredit: 'Photo: Arduino Nano.jpg by David Mellis · CC BY 2.0 · Wikimedia Commons', name: 'Arduino Nano', cat: 'Microcontrollers', aliases: ['nano', 'atmega328p nano', 'arduino nano classic'],
      voltage: '5V logic · USB powered', summary: 'A breadboard-friendly miniature Uno: same ATmega328P, 30 pins, embedded USB-serial.',
      lead: 'The **Arduino Nano** packs the ATmega328P into a 18 × 43 mm DIP-30 board meant to plug straight into a breadboard. Functionally it is an Uno with fewer connectors and an onboard USB-serial chip.',
      how: 'Same CPU, memory and 5 V logic as the Uno. Pin names mirror the Uno (D0–D13, A0–A7 with A6/A7 analog-only) on a 15+15 DIP-30 layout. The Nano Every variant (ATmega4809, 20 MHz, 48 KB flash) shares the same exact pinout and positions — only its internal peripherals, USB-serial (ATSAMD11, Micro-B) and clock differ. Official classic Nano uses an FT232RL USB-serial chip (Mini-B); clones often use CH340/CH9102.',
      wiringNote: 'Pins straddle a breadboard centre gap: row 15↔16 leaves a 300 mil gap. CH340-based clones need the CH340 driver on macOS/Windows.',
      pins: [['D13','D13 / SCK','digital','Digital 13, SPI SCK, onboard LED',8,25],['3V3','3.3V','power','3.3 V rail (~50 mA)',8,39],['AREF','AREF','power','Analog reference',8,52],['A0','A0','analog-in','Analog input 0',8,66],['A1','A1','analog-in','Analog input 1',8,79],['A2','A2','analog-in','Analog input 2',8,93],['A3','A3','analog-in','Analog input 3',8,106],['A4','A4 / SDA','i2c','I2C data (SDA)',8,120],['A5','A5 / SCL','i2c','I2C clock (SCL)',8,133],['A6','A6','analog-in','Analog input 6 (ADC only, no digital)',8,147],['A7','A7','analog-in','Analog input 7 (ADC only, no digital)',8,160],['5V','5V','power','Regulated 5 V out',8,174],['RST','RST','digital','Reset',8,187],['GND','GND','power','Ground',8,201],['VIN','VIN','power','Unregulated input 7–12 V',8,214],
        ['D12','D12 / MISO','digital','Digital 12, SPI MISO',88,25],['D11','D11 / PWM / MOSI','pwm','PWM output, SPI MOSI',88,39],['D10','D10 / PWM / SS','pwm','PWM output, SPI SS',88,52],['D9','D9 / PWM','pwm','PWM output',88,66],['D8','D8','digital','Digital 8',88,79],['D7','D7','digital','Digital 7',88,93],['D6','D6 / PWM','pwm','PWM output',88,106],['D5','D5 / PWM','pwm','PWM output',88,120],['D4','D4','digital','Digital 4',88,133],['D3','D3 / PWM / INT1','pwm','PWM output, external interrupt 1',88,147],['D2','D2 / INT0','digital','Digital 2, external interrupt 0',88,160],['GND2','GND','power','Ground',88,174],['RST2','RST','digital','Reset',88,187],['D0','D0 / RX','uart','UART0 RX',88,201],['D1','D1 / TX','uart','UART0 TX',88,214]],
      specs: [['Microcontroller','ATmega328P'],['Clock','16 MHz'],['Flash / SRAM','32 KB / 2 KB'],['Size','18 × 45 mm'],['USB-serial','FT232RL (clones: CH340)'],['Breadboard pitch','300 mil DIP']],
      datasheet: { label: 'Arduino Nano documentation', url: 'https://docs.arduino.cc/hardware/nano/' },
      sim: { behavior: 'controller', w: 96, h: 240, controls: [], params: { mode: 'blink', rail: 5 } } }),

    /* Batch 32: bare ATmega328P-PU (PDIP-28) — was inherited Uno board pins via the board generator.
       Real PDIP pinout, pin 1 top-left going down the west side, 28→15 up the east side. */
    C({ slug: 'board-atmega328p', name: 'ATmega328P-PU (PDIP-28)', cat: 'Microcontrollers', aliases: ['atmega328p-pu', 'atmega328p dip', 'bare atmega328p'],
      voltage: 'Chip 1.8–5.5V · 5V typical', summary: 'The bare Uno MCU in PDIP-28: RESET, RXD/TXD, XTAL1/XTAL2, ADC0–ADC5 and PB0–PB5 — needs a crystal, reset circuit and supply around it.',
      lead: 'The **ATmega328P-PU** is the same microcontroller that powers the Uno and Nano, as a bare 28-pin DIP chip. Pin 1 (PC6/RESET, marked by the notch dot) runs down the left side: serial, crystal, digital port D, then port B and the ADC inputs up the right side.',
      how: 'On Arduino boards these pins appear as D0–D13 and A0–A5: PD0/PD1 are RXD/TXD, PD5–PD7 + PB0–PB5 are digital/PWM, PC0–PC5 are ADC0–ADC5 (PC4/PC5 double as SDA/SCL, PC6 is RESET-only, PC7 does not exist on this package). ADC6/ADC7 exist only on TQFP/QFN forms — not bonded out on PDIP.',
      wiringNote: 'Needs 5 V (AVCC tied to VCC for ADC use), a 16 MHz crystal on XTAL1/XTAL2 with 18–22 pF caps, and a 10 kΩ pull-up on RESET. Bootloader must be flashed (e.g. via an Uno as ISP) before it runs sketches.',
      pins: [['1','PC6 / RESET','digital','Reset (active LOW) — pin 1, under the notch dot',6,26],['2','PD0 / RXD','uart','Serial RX',6,42],['3','PD1 / TXD','uart','Serial TX',6,57],['4','PD2 / INT0','digital','External interrupt 0 / D2',6,73],['5','PD3 / OC2B / INT1','pwm','Timer2 compare B, external interrupt 1 / D3 PWM',6,89],['6','PD4 / XCK / T0','digital','USART clock, Timer0 counter in / D4 (no PWM)',6,104],['7','VCC','power','Digital supply 5 V',6,120],['8','GND','power','Ground',6,136],['9','PB6 / XTAL1 / TOSC1','signal','Crystal oscillator in (16 MHz)',6,152],['10','PB7 / XTAL2 / TOSC2','signal','Crystal oscillator out',6,167],['11','PD5 / OC0B / T1','pwm','Timer0 compare B, Timer1 counter in / D5 PWM',6,183],['12','PD6 / OC0A / AIN0','pwm','Timer0 compare A, comparator in 0 / D6 PWM',6,199],['13','PD7 / AIN1','digital','Analog comparator in 1 / D7 (not an ADC channel)',6,214],['14','PB0 / ICP1 / CLKO','digital','Timer1 input capture, clock out / D8 (no PWM)',6,230],
        ['28','PC5 / ADC5 / SCL','i2c','ADC5 = A5, I2C clock',130,26],['27','PC4 / ADC4 / SDA','i2c','ADC4 = A4, I2C data',130,42],['26','PC3 / ADC3','analog-in','ADC3 = A3',130,57],['25','PC2 / ADC2','analog-in','ADC2 = A2',130,73],['24','PC1 / ADC1','analog-in','ADC1 = A1',130,89],['23','PC0 / ADC0','analog-in','ADC0 = A0',130,104],['22','GND','power','Ground (second GND)',130,120],['21','AREF','power','ADC reference (100 nF cap to GND)',130,136],['20','AVCC','power','Analog supply — tie to VCC for ADC use',130,152],['19','PB5 / SCK','spi','SPI clock / D13',130,167],['18','PB4 / MISO','spi','SPI MISO / D12',130,183],['17','PB3 / MOSI / OC2A','spi','SPI MOSI, Timer2 compare A / D11 PWM',130,199],['16','PB2 / SS / OC1B','spi','SPI slave select, Timer1 compare B / D10 PWM',130,214],['15','PB1 / OC1A','pwm','Timer1 compare A / D9 PWM',130,230]],
      specs: [['Package', 'PDIP-28 (300 mil narrow DIP)'], ['Core', 'ATmega328P 8-bit AVR @ 16 MHz'], ['Flash / SRAM / EEPROM', '32 KB / 2 KB / 1 KB'], ['ADC', '6-ch 10-bit on PDIP (ADC0–ADC5)'], ['Timers', '2× 8-bit + 1× 16-bit, PWM']],
      datasheet: { label: 'ATmega328P datasheet — Microchip', url: dk('ATmega328P datasheet Microchip') },
      sim: { behavior: 'none', w: 136, h: 256, controls: [], params: {} } }),

    C({ slug: 'esp32-devkit', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/ESP32_Dev_Board.jpg?width=800', imgCredit: 'Photo: ESP32 Dev Board.jpg by Edwiyanto · CC BY-SA 4.0 · Wikimedia Commons', name: 'ESP32 DevKit V1', cat: 'Microcontrollers', aliases: ['esp32', 'esp32 devkit', 'doit esp32'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Espressif dual-core Wi-Fi + Bluetooth SoC board: 240 MHz, 26 GPIO broken out on the 30-pin DevKit, ADC/DAC, touch, deep sleep.',
      lead: 'The **ESP32** is Espressif\u2019s dual-core Wi-Fi + Bluetooth microcontroller, the heart of most connected embedded projects. The DevKit V1 carrier adds USB-serial, a 3.3 V regulator and auto-reset circuitry.',
      how: 'Two Xtensa LX6 cores run up to 240 MHz; radios cover 802.11 b/g/n Wi-Fi and Bluetooth Classic + BLE 4.2. Peripherals include 2× I2C, 2× SPI, 3× UART, 18 ADC channels (12-bit), 2 DACs and 10 capacitive-touch pins. Deep-sleep current is ~10 µA, but Wi-Fi TX bursts reach 300–500 mA — size supplies for peaks. **No GPIO is 5 V tolerant.**',
      wiringNote: 'GPIO 0/2/12/15 are strapping pins — wrong pull levels at reset can prevent boot or flashing. Power the bare module from a stiff 3.3 V rail with bulk capacitance.',
      pins: [['EN','EN','digital','Chip enable (active-low reset)',0,24],['GPIO36','VP / GPIO36','analog-in','ADC1 CH0 (input only)',0,42],['GPIO39','VN / GPIO39','analog-in','ADC1 CH3 (input only)',0,60],['GPIO34','GPIO34','analog-in','ADC1 CH6 (input only)',0,78],['GPIO35','GPIO35','analog-in','ADC1 CH7 (input only)',0,96],['GPIO32','GPIO32','analog-in','ADC1 CH4',0,114],['GPIO33','GPIO33','analog-in','ADC1 CH5',0,132],['GPIO25','GPIO25 / DAC1','analog-out','8-bit DAC 1',0,150],['GPIO26','GPIO26 / DAC2','analog-out','8-bit DAC 2',0,168],['GPIO27','GPIO27','digital','Digital IO',0,186],['GPIO14','GPIO14','digital','Digital IO (SPI2 CLK)',0,204],['GPIO12','GPIO12','digital','Strapping — flash voltage',0,222],['GPIO13','GPIO13','digital','Digital IO (SPI2 MOSI)',0,240],['GND','GND','power','Ground',0,258],['VIN','VIN','power','5 V USB input',0,276],
        ['GPIO23','GPIO23','digital','Digital IO (SPI2 MOSI)',180,24],['GPIO22','GPIO22 / SCL','i2c','I2C clock (default)',180,42],['GPIO1','TX0 / GPIO1','uart','UART0 TX (serial console)',180,60],['GPIO3','RX0 / GPIO3','uart','UART0 RX (serial console)',180,78],['GPIO21','GPIO21 / SDA','i2c','I2C data (default)',180,96],['GPIO19','GPIO19','digital','Digital IO (SPI2 MISO)',180,114],['GPIO18','GPIO18','digital','Digital IO (SPI2 SCK)',180,132],['GPIO5','GPIO5','digital','Digital IO (strapping on some modules)',180,150],['GPIO17','TX2 / GPIO17','uart','UART2 TX',180,168],['GPIO16','RX2 / GPIO16','uart','UART2 RX',180,186],['GPIO4','GPIO4','digital','Digital IO',180,204],['GPIO2','GPIO2','digital','Strapping pin, onboard LED on many boards',180,222],['GPIO15','GPIO15','digital','Strapping — boot logging',180,240],['GPIO0','GPIO0','digital','Boot mode strap (LOW = download)',180,258],['3V3','3V3','power','Regulated 3.3 V out',180,276]],
      specs: [['CPU','2× Xtensa LX6 @ 240 MHz'],['Radios','Wi-Fi 802.11 b/g/n · BT Classic + BLE 4.2'],['Flash (typical board)','4 MB'],['GPIO','34 (some bonded out)'],['ADC','2 × 12-bit SAR'],['Deep sleep','~10 µA (RTC domain)'],['Supply','3.0–3.6 V']],
      datasheet: { label: 'ESP32 Datasheet — Espressif (PDF)', url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 180, h: 300, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'nodemcu-esp8266', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Wemos_LoLin_NodeMCU_V3-2874.jpg?width=800', imgCredit: 'Photo: Wemos LoLin NodeMCU V3-2874.jpg by Raimond Spekking · CC BY-SA 4.0 · Wikimedia Commons', name: 'NodeMCU ESP8266', cat: 'Microcontrollers', aliases: ['esp8266', 'nodemcu', 'esp-12e'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'ESP8266 Wi-Fi board with Lua/Arduino support: 80–160 MHz, single core, beloved for IoT projects.',
      lead: 'The **NodeMCU** is a development board for the ESP8266 Wi-Fi SoC, famous for making internet-of-things projects cheap and approachable. It exposes most ESP-12E module GPIOs with a USB-serial bridge and 3.3 V regulator.',
      how: 'A single Tensilica LX106 core runs at 80 or 160 MHz. There is one 10-bit ADC, and several pins have boot-strap roles (GPIO0, GPIO2, GPIO15). Analog range is 0–1.0 V at the chip — breakout boards often add a divider for 0–3.3 V.',
      wiringNote: 'Power peaks reach ~300 mA during Wi-Fi TX. GPIO16 has no interrupt/PWM — avoid it for timing-critical work.',
      pins: [['A0','A0','analog-in','ADC input (0–1 V chip, divided to 0–3.3 V on board)',0,41],['RSV1','RSV','signal','Reserved — not connected',0,55],['RSV2','RSV','signal','Reserved — not connected',0,68],['SD3','SD3 / GPIO10','spi','Flash SPI SD3 — do not use',0,82],['SD2','SD2 / GPIO9','spi','Flash SPI SD2 — do not use',0,96],['SD1','SD1 / GPIO8','spi','Flash SPI SD1 — do not use',0,109],['CMD','CMD / GPIO11','spi','Flash SPI CMD — do not use',0,123],['SD0','SD0 / GPIO7','spi','Flash SPI SD0 — do not use',0,137],['CLK','CLK / GPIO6','spi','Flash SPI CLK — do not use',0,150],['GND','GND','power','Ground',0,164],['3V3L','3V3','power','3.3 V rail',0,178],['EN','EN','digital','Chip enable (CHIP_PU)',0,192],['RST','RST','digital','Reset (active-low)',0,205],['GND2','GND','power','Ground',0,219],['VIN','Vin','power','5 V input (USB/VU)',0,233],
        ['D0','D0 / GPIO16','digital','Deep-sleep wake; no PWM/interrupt/I2C',172,41],['D1','D1 / GPIO5 / SCL','i2c','I2C clock (default)',172,55],['D2','D2 / GPIO4 / SDA','i2c','I2C data (default)',172,68],['D3','D3 / GPIO0','digital','Strapping: LOW at reset = download; FLASH button',172,82],['D4','D4 / GPIO2','digital','Onboard LED pin (active-low)',172,96],['3V3','3V3','power','3.3 V rail',172,109],['GND3','GND','power','Ground',172,123],['D5','D5 / GPIO14 / SCLK','spi','HSPI clock',172,137],['D6','D6 / GPIO12 / MISO','spi','HSPI MISO',172,150],['D7','D7 / GPIO13 / MOSI','spi','HSPI MOSI',172,164],['D8','D8 / GPIO15 / CS','spi','HSPI CS (boot strap MUST be low)',172,178],['RX','RX / GPIO3 / RXD0','uart','UART0 RX',172,192],['TX','TX / GPIO1 / TXD0','uart','UART0 TX (debug out)',172,205],['GND4','GND','power','Ground',172,219],['3V3B','3V3','power','3.3 V rail',172,233]],
      specs: [['CPU','LX106 @ 80/160 MHz'],['Radio','Wi-Fi 802.11 b/g/n'],['Flash','4 MB typical'],['ADC','1 × 10-bit (0–1 V chip; 0–3.3 V at A0 via divider)'],['Supply','5 V USB/Vin → 3.3 V onboard (AMS1117)']],
      datasheet: { label: 'ESP8266EX Datasheet — Espressif (PDF, verified)', url: 'https://www.espressif.com/sites/default/files/documentation/0a-esp8266ex_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 172, h: 254, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'pi-pico', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Raspberry_Pi_Pico_top.jpg?width=800', imgCredit: 'Photo: Raspberry Pi Pico top.jpg by Phiarc · CC BY-SA 4.0 · Wikimedia Commons', name: 'Raspberry Pi Pico (RP2040)', cat: 'Microcontrollers', aliases: ['pico', 'rp2040', 'raspberry pi pico'],
      voltage: '3.3V logic · 1.8–3.63V IO', summary: 'RP2040 dual Cortex-M0+ board: PIO state machines, USB device, dirt-cheap and fast.',
      lead: 'The **Raspberry Pi Pico** is built on the RP2040 chip: two Arm Cortex-M0+ cores at 133 MHz, 264 KB SRAM, and eight PIO state machines that can implement arbitrary digital protocols in hardware.',
      how: 'The RP2040 exposes 30 GPIOs (26 broken out on Pico headers), 12-bit ADC (4 channels + temperature), 2× I2C/SPI/UART, and a full-speed USB 1.1 device port. The Pico W adds CYW43439 Wi-Fi/Bluetooth with the SAME external 40-pin pinout — only internally GP23–29 are consumed by the wireless SPI link, and the onboard LED moves from GP25 (Pico) to WL_GPIO0 on the CYW43 (Pico W). PIO is the party trick: protocols like WS2812, I2C or VGA are bit-banged by tiny dedicated cores, not the CPU.',
      wiringNote: 'Pico GPIO are fixed 3.3 V IO (1.8–3.3 V range) on BOTH Pico and Pico W — NOT 5 V tolerant. The 5.5 V figure is the VSYS supply input max via the onboard SMPS, not pad tolerance. Never put 5 V logic on any GP pin.',
      pins: [['GP0','GP0 / UART0 TX','uart','UART0 TX / GPIO',0,20],['GP1','GP1 / UART0 RX','uart','UART0 RX / GPIO',0,32],['GND','GND','power','Ground',0,44],['GP2','GP2 / I2C1 SDA','i2c','I2C1 data',0,56],['GP3','GP3 / I2C1 SCL','i2c','I2C1 clock',0,68],['GP4','GP4 / I2C0 SDA','i2c','I2C0 data',0,80],['GP5','GP5 / I2C0 SCL','i2c','I2C0 clock',0,92],['GND2','GND','power','Ground',0,104],['GP6','GP6 / SPI0 RX','spi','SPI0 MISO',0,116],['GP7','GP7 / SPI0 CSn','spi','SPI0 chip select',0,128],['GP8','GP8 / SPI0 SCK','spi','SPI0 clock',0,140],['GP9','GP9 / SPI0 TX','spi','SPI0 MOSI',0,152],['GND3','GND','power','Ground',0,164],['GP10','GP10 / SPI1 RX','spi','SPI1 MISO',0,176],['GP11','GP11 / SPI1 CSn','spi','SPI1 chip select',0,188],['GP12','GP12 / SPI1 SCK','spi','SPI1 clock',0,200],['GP13','GP13 / SPI1 TX','spi','SPI1 MOSI',0,212],['GND4','GND','power','Ground',0,224],['GP14','GP14 / UART1 TX','uart','UART1 TX',0,236],['GP15','GP15 / UART1 RX','uart','UART1 RX',0,248],
        ['VBUS','VBUS','power','USB 5 V in',110,20],['VSYS','VSYS','power','System rail in/out (1.8–5.5 V via SMPS; 5 V out when USB-powered)',110,32],['GND5','GND','power','Ground',110,44],['3V3EN','3V3_EN','power','3V3 regulator enable (active-high)',110,56],['3V3','3V3','power','Regulated 3.3 V out (3V3_OUT)',110,68],['ADCVREF','ADC_VREF','power','ADC reference (tie to 3V3)',110,80],['GP28','GP28 / ADC2','analog-in','ADC channel 2',110,92],['AGND','AGND','power','Analog ground',110,104],['GP27','GP27 / ADC1','analog-in','ADC channel 1',110,116],['GP26','GP26 / ADC0','analog-in','ADC channel 0',110,128],['RUN','RUN','digital','Chip reset (active-low)',110,140],['GP22','GP22 / UART1 RX','uart','UART1 RX',110,152],['GND6','GND','power','Ground',110,164],['GP21','GP21 / I2C0 SCL','i2c','I2C0 clock',110,176],['GP20','GP20 / I2C0 SDA','i2c','I2C0 data',110,188],['GP19','GP19 / UART1 RTS','uart','UART1 RTS',110,200],['GP18','GP18 / UART1 CTS','uart','UART1 CTS',110,212],['GND7','GND','power','Ground',110,224],['GP17','GP17 / UART0 RTS','uart','UART0 RTS',110,236],['GP16','GP16 / UART0 CTS','uart','UART0 CTS',110,248]],
      specs: [['CPU','2× Cortex-M0+ @ 133 MHz'],['SRAM','264 KB'],['Flash','2 MB on-board'],['ADC','4 × 12-bit (+VSYS/3)'],['USB','1.1 device (Pico W adds Wi-Fi/BT)'],['IO voltage','3.3 V fixed — NOT 5 V tolerant']],
      datasheet: { label: 'RP2040 Datasheet — Raspberry Pi (PDF)', url: 'https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf' },
      sim: { behavior: 'controller', w: 110, h: 267, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'stm32-bluepill', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Core_Learning_Board_module_Arduino_STM32_F103_C8T6.jpg?width=800', imgCredit: 'Photo: Core Learning Board module Arduino STM32 F103 C8T6.jpg by Popolon · CC BY-SA 4.0 · Wikimedia Commons', name: 'STM32F103 Blue Pill', cat: 'Microcontrollers', aliases: ['stm32', 'blue pill', 'stm32f103'],
      voltage: '3.3V logic', summary: 'STM32F103C8T6 ARM board: 72 MHz Cortex-M3, tons of peripherals, Maple/D bit of everything.',
      lead: 'The **Blue Pill** is a minimal STM32F103C8T6 board: a 72 MHz Cortex-M3 with CAN, USB, two 12-bit ADCs and DMA, sold for a few dollars and programmed via SWD or the Arduino cores.',
      how: 'The F103C8 offers 64 KB flash (often 128 KB in disguise), 20 KB SRAM, 37 GPIOs, timers with quadrature encoders, and hardware CAN. Thought of as "the fastest cheap board" it appears in printers, CNC and FPV gear. Many boards ship a CKS32F103C8T6 clone chip instead of genuine ST — check the top marking; clones need patched OpenOCD configuration (different SWD DP ID).',
      wiringNote: 'Needs an ST-Link or USB-serial bootloader jumper dance (BOOT0=1) for flashing; return BOOT0 to 0 and reset afterwards. PA9/PA10 are USART1 (not USB — USB is PA11/PA12). The 5V header pin is raw USB VBUS with no protection — never connect USB and external 5 V together. GPIOs are 3.3 V only (a few FT pins excepted).',
      pins: [['PB12','B12','digital','GPIO PB12',0,27],['PB13','B13','digital','GPIO PB13',0,38],['PB14','B14','digital','GPIO PB14',0,49],['PB15','B15','digital','GPIO PB15',0,60],['PA8','A8','digital','GPIO PA8',0,71],['PA9','PA9 / TX1','uart','USART1 TX',0,82],['PA10','PA10 / RX1','uart','USART1 RX',0,93],['PA11','A11 / USBDM','digital','USB device DM',0,104],['PA12','A12 / USBDP','digital','USB device DP',0,115],['PA15','A15','digital','GPIO PA15 (JTDI)',0,126],['PB3','B3','digital','GPIO PB3 (JTDO)',0,137],['PB4','B4','digital','GPIO PB4 (JNTRST)',0,148],['PB5','B5','digital','GPIO PB5',0,159],['PB6','PB6 / SCL','i2c','I2C1 clock',0,170],['PB7','PB7 / SDA','i2c','I2C1 data',0,181],['PB8','B8','digital','GPIO PB8',0,192],['PB9','B9','digital','GPIO PB9',0,203],['5V','5V','power','USB 5 V rail (raw VBUS, unprotected)',0,214],['GND','GND','power','Ground',0,225],['3V3','3.3V','power','3.3 V rail',0,236],
        ['GND2','GND','power','Ground',152,27],['GND3','GND','power','Ground',152,38],['3V3B','3.3V','power','3.3 V rail',152,49],['NRST','R (NRST)','digital','Reset (active-low)',152,60],['PB11','B11','digital','GPIO PB11',152,71],['PB10','B10','digital','GPIO PB10',152,82],['PB1','B1','analog-in','GPIO PB1 / ADC1 ch9',152,93],['PB0','B0','analog-in','GPIO PB0 / ADC1 ch8',152,104],['PA7','A7','analog-in','ADC1 ch7',152,115],['PA6','A6','analog-in','ADC1 ch6',152,126],['PA5','A5','analog-in','ADC1 ch5',152,137],['PA4','A4','analog-in','ADC1 ch4',152,148],['PA3','A3','analog-in','ADC1 ch3',152,159],['PA2','A2','analog-in','ADC1 ch2',152,170],['PA1','A1','analog-in','ADC1 ch1',152,181],['PA0','PA0 / ADC','analog-in','ADC1 ch0, timer input',152,192],['PC15','C15','digital','GPIO PC15 (RTC)',152,203],['PC14','C14','digital','GPIO PC14 (RTC)',152,214],['PC13','PC13','digital','Onboard LED (active-low)',152,225],['VBAT','VB (VBAT)','power','RTC battery backup',152,236]],
      specs: [['CPU','Cortex-M3 @ 72 MHz'],['Flash / RAM','64–128 KB / 20 KB'],['ADC','2 × 12-bit, up to 16 ch'],['Interfaces','CAN, USB, 3× USART, 2× I2C, 2× SPI'],['Supply','3.3 V (5 V USB in)']],
      datasheet: { label: 'STM32F103C8 Datasheet — ST (PDF, verified)', url: 'https://www.st.com/resource/en/datasheet/stm32f103c8.pdf' },
      sim: { behavior: 'controller', w: 152, h: 250, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    /* ---------------- Sensors ---------------- */
    C({ slug: 'dht22', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/AM2302_(DHT22)_digital_temperature_and_humidity_sensor_module.jpg?width=800', imgCredit: 'Photo: AM2302 (DHT22) digital temperature and humidity sensor module.jpg by Suyash Dwivedi · CC BY-SA 4.0 · Wikimedia Commons', name: 'DHT22 (AM2302)', cat: 'Sensors', aliases: ['dht22', 'am2302', 'temperature humidity'],
      voltage: '3.3–6V · single-wire data', summary: 'Digital temperature + humidity sensor with a proprietary single-wire protocol. Needs a pull-up.',
      lead: 'The **DHT22** (AM2302) measures temperature and humidity with a capacitive humidity element and NTC thermistor, reporting over a single data wire. It trades speed for simplicity: a reading at most every 2 seconds.',
      how: 'After a start pulse, the sensor streams 40 bits: humidity (16), temperature (16, sign bit), checksum (8). The line is open-drain — a 4.7–10 kΩ pull-up to VCC is mandatory (modules include it). Accuracy ±2 %RH and ±0.5 °C make it the budget weather-station default.',
      wiringNote: 'VCC → 3.3/5 V, DATA → any digital pin (+pull-up), GND. Sample no faster than every 2 s or readings go stale/NaN.',
      pins: [['VCC','VCC','power','Supply 3.3–6 V',0,20],['DAT','DATA','signal','Single-wire data (open-drain, needs pull-up)',0,45],['NC','NC','signal','Not connected',0,70],['GND','GND','power','Ground',0,95]],
      specs: [['Temperature','−40…+80 °C, ±0.5 °C'],['Humidity','0–100 %RH, ±2 %RH'],['Min sample period','2 s'],['Interface','Proprietary 1-wire'],['Supply','3.3–6 V DC']],
      datasheet: { label: 'DHT22 datasheet (PDF)', url: 'https://www.sparkfun.com/datasheets/Sensors/Temperature/DHT22.pdf' },
      sim: { behavior: 'sensor-env', w: 110, h: 115, controls: [
        { id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 24, unit: '°C', step: 0.1 },
        { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 45, unit: '%RH', step: 1 }], params: { tempC: 24, humidity: 45 } } }),

    C({ slug: 'dht11', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Dht11.jpg?width=800', imgCredit: 'Photo: Dht11.jpg by Edwiyanto · CC BY-SA 4.0 · Wikimedia Commons', name: 'DHT11', cat: 'Sensors', aliases: ['dht11'],
      voltage: '3.3–5.5V · single-wire', summary: 'The cheaper, slower cousin of the DHT22: ±2 °C and integer humidity.',
      lead: 'The **DHT11** is the entry-level humidity/temperature sensor: same single-wire protocol family as the DHT22, lower accuracy and a 1-second minimum sample period.',
      how: 'Humidity returns as an integer percent and temperature as an integer degree. Range 20–90 %RH and 0–50 °C suits room monitoring; for weather, choose the DHT22 or BME280.',
      wiringNote: 'Same wiring as DHT22 (pull-up on DATA). Libraries often share the DHT code with sensor-type selection.',
      pins: [['VCC','VCC','power','Supply 3.3–5.5 V'],['DAT','DATA','signal','1-wire data, pull-up required'],['NC','NC','signal','Not connected'],['GND','GND','power','Ground']],
      specs: [['Temperature','0–50 °C, ±2 °C'],['Humidity','20–90 %RH, ±5 %RH'],['Sample period','≥1 s'],['Supply','3.3–5.5 V']],
      datasheet: { label: 'DHT11 datasheet search', url: dk('DHT11 sensor datasheet') },
      sim: { behavior: 'sensor-env', w: 110, h: 80, controls: [
        { id: 'tempC', label: 'Temperature', min: 0, max: 50, def: 24, unit: '°C', step: 1 },
        { id: 'humidity', label: 'Humidity', min: 20, max: 90, def: 45, unit: '%RH', step: 1 }], params: { tempC: 24, humidity: 45 } } }),

    C({ slug: 'bme280', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/SparkFun_Atmospheric_Sensor_Breakout_-_BME280_13676.jpg?width=800', imgCredit: 'Photo: SparkFun Atmospheric Sensor Breakout - BME280 13676.jpg by SparkFun · CC BY 2.0 · Wikimedia Commons', name: 'BME280', cat: 'Sensors', aliases: ['bme280', 'bosch pressure', 'bmp280'],
      voltage: '1.71–3.6V chip · breakout 3.3–5V', summary: 'Bosch temperature/pressure/humidity over I2C or SPI — the weather-station chip.',
      lead: 'The **BME280** is Bosch\u2019s combined environmental sensor: temperature, relative humidity and barometric pressure in one 2.5 × 2.5 mm package, read over I2C (0x76/0x77) or SPI.',
      how: 'A piezoresistive pressure cell, capacitive humidity element and thermistor share one ASIC with factory calibration coefficients burned into registers. Pressure resolution reaches ~0.16 Pa with filtering; altitude derives from pressure via the barometric formula.',
      wiringNote: 'Breakouts accept 5 V VIN (onboard regulator) but SDA/SCL run at 3.3 V — safe for 5 V MCUs with most modules, still verify. I2C pull-ups 4.7 kΩ typical on long runs.',
      pins: [['VCC','VIN','power','Supply (breakout 3.3–5 V)',0,20],['GND','GND','power','Ground',0,45],['SCL','SCL','i2c','I2C clock (SPI: SCK)',0,70],['SDA','SDA','i2c','I2C data (SPI: SDI)',0,95]],
      specs: [['Pressure','300–1100 hPa'],['Humidity','0–100 %RH'],['Temperature','−40…+85 °C, ±1 °C'],['Addresses','I2C 0x76 / 0x77'],['Supply (chip)','1.71–3.6 V']],
      datasheet: { label: 'BME280 Datasheet — Bosch (PDF, verified)', url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme280-ds002.pdf' },
      sim: { behavior: 'sensor-env', w: 110, h: 115, controls: [
        { id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 21.5, unit: '°C', step: 0.1 },
        { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 48, unit: '%RH', step: 1 },
        { id: 'pressureHPa', label: 'Pressure', min: 950, max: 1050, def: 1013.2, unit: 'hPa', step: 0.1 }], params: { tempC: 21.5, humidity: 48, pressureHPa: 1013.2 } } }),

    C({ slug: 'hc-sr04', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/HC-SR04_ultrasonic_distance_sensor_module_pcb.jpg?width=800', imgCredit: 'Photo: HC-SR04 ultrasonic distance sensor module pcb.jpg by Suyash Dwivedi · CC BY-SA 4.0 · Wikimedia Commons', name: 'HC-SR04 Ultrasonic', cat: 'Sensors', aliases: ['hc-sr04', 'ultrasonic', 'distance sensor'],
      voltage: '5V · TRIG/ECHO', summary: 'Pings 40 kHz ultrasound and times the echo: distance = µs × 0.0343 / 2 cm.',
      lead: 'The **HC-SR04** measures distance by sonar: it emits a burst of 40 kHz ultrasound and times how long the echo takes to return. Range is roughly 2–400 cm with ~3 mm resolution.',
      how: 'Pulse TRIG high for ≥10 µs; the ECHO pin stays high for the round-trip time. Distance (cm) = echo_µs × 0.0343 / 2 (speed of sound ≈343 m/s). A temperature-compensated variant (JSN-SR04T) handles outdoor use.',
      wiringNote: 'ECHO outputs 5 V — divide down for 3.3 V MCUs. Soft/angled surfaces absorb or deflect the ping and report nothing (timeout).',
      pins: [['VCC','VCC','power','5 V supply',63,90],['TRIG','TRIG','digital','Trigger input (≥10 µs pulse)',72,90],['ECHO','ECHO','digital','Echo output (pulse width = distance)',81,90],['GND','GND','power','Ground',90,90]],
      specs: [['Range','2–400 cm'],['Resolution','~3 mm'],['Beam angle','~15°'],['Update','≥60 ms cycle recommended'],['Supply','5 V']],
      datasheet: { label: 'HC-SR04 Datasheet — SparkFun (PDF, verified)', url: 'https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf' },
      sim: { behavior: 'sensor-distance', w: 150, h: 100, controls: [
        { id: 'distanceCm', label: 'Distance to object', min: 2, max: 400, def: 85, unit: 'cm', step: 1 }], params: { distanceCm: 85 } } }),

    C({ slug: 'pir-hc-sr501', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/M%C3%B3dulo_Sensor_de_Presen%C3%A7a_PIR_(Lente_Fresnel_-_Vista_Frontal).png?width=800', imgCredit: 'Photo: Módulo Sensor de Presença PIR (Lente Fresnel - Vista Frontal).png by Luiz Augusto Souza de Mesquita · CC0 · Wikimedia Commons', name: 'HC-SR501 PIR Motion', cat: 'Sensors', aliases: ['pir', 'hc-sr501', 'motion sensor'],
      voltage: '4.5–12V in · 3.3V out', summary: 'Passive infrared motion detector: fires HIGH when a warm body moves across its Fresnel lens.',
      lead: 'The **HC-SR501** is a passive infrared (PIR) motion sensor. Two pyroelectric elements behind a segmented Fresnel lens see opposite IR changes; a moving person unbalances them and the module outputs HIGH.',
      how: 'Onboard trimpots set sensitivity (3–7 m) and output hold time (5 s–5 min); a jumper selects retrigger or single-trigger mode. The BISS0001 chip conditions the signal. Output is 3.3 V even when powered at 5 V.',
      wiringNote: 'Needs 30–60 s warm-up after power-on (false triggers normal). Indoors, pets under ~25 cm trigger readily — mount height matters.',
      pins: [['VCC','VCC','power','4.5–12 V supply',0,25],['OUT','OUT','digital','3.3 V logic out (HIGH = motion)',0,50],['GND','GND','power','Ground',0,75]],
      specs: [['Detection range','3–7 m (trimpot)'],['Angle','110° cone'],['Output','3.3 V HIGH hold'],['Modes','Retrigger / single'],['Warm-up','30–60 s']],
      datasheet: { label: 'HC-SR501 datasheet search', url: dk('HC-SR501 PIR datasheet') },
      sim: { behavior: 'sensor-motion', w: 110, h: 80, controls: [
        { id: 'motion', label: 'Motion detected', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { motion: 0 } } }),

    C({ slug: 'mpu6050', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/GY-521_MPU-6050_Module_3_Axis_Gyroscope_%2B_Accelerometer_0487.jpg?width=800', imgCredit: 'Photo: GY-521 MPU-6050 Module 3 Axis Gyroscope + Accelerometer 0487.jpg by Nevit Dilmen · CC BY-SA 3.0 · Wikimedia Commons', name: 'MPU-6050 IMU', cat: 'Sensors', aliases: ['mpu6050', 'mpu-6050', 'gyroscope', 'accelerometer'],
      voltage: '3.3V chip · breakout 2.3–5.5V', summary: '6-axis accelerometer + gyroscope over I2C (0x68) — the drone/robot balancing staple.',
      lead: 'The **MPU-6050** integrates a 3-axis accelerometer and 3-axis gyroscope with an onboard DMP motion processor, talking I2C (or SPI) to the host. It is the classic inertia sensor for balancing robots and controllers.',
      how: 'Registers stream acceleration (±2/4/8/16 g) and angular rate (±250–2000 °/s) as 16-bit values. The DMP fuses axes in hardware for quaternions. Vibration and mounting orientation dominate real-world error — calibrate offsets at rest.',
      wiringNote: 'I2C address 0x68 (0x69 with AD0 high). Breakouts tolerate 5 V VIN; the chip itself is 3.3 V.',
      pins: [['VCC','VCC','power','Supply (breakout up to 5 V)'],['GND','GND','power','Ground'],['SCL','SCL','i2c','I2C clock'],['SDA','SDA','i2c','I2C data'],['INT','INT','digital','Data-ready interrupt'],['AD0','AD0','digital','Address strap (0x68/0x69)']],
      specs: [['Accel ranges','±2/4/8/16 g'],['Gyro ranges','±250…2000 °/s'],['Interface','I2C (SPI on some variants)'],['Address','0x68 default']],
      datasheet: { label: 'MPU-6000/6050 Product Specification Rev 3.4 — TDK (PDF)', url: 'https://invensense.tdk.com/wp-content/uploads/2015/02/MPU-6000-and-MPU-6050-Product-Specification-Revision-3.4.pdf' },
      sim: { behavior: 'sensor-imu', w: 120, h: 80, controls: [
        { id: 'tiltDeg', label: 'Tilt angle', min: -90, max: 90, def: 0, unit: 'deg', step: 1 },
        { id: 'spinDps', label: 'Spin rate', min: -250, max: 250, def: 0, unit: '°/s', step: 5 }], params: { tiltDeg: 0, spinDps: 0 } } }),

    C({ slug: 'soil-capacitive', name: 'Capacitive Soil Moisture V1.2', cat: 'Sensors', aliases: ['soil moisture', 'capacitive soil'],
      voltage: '3.3–5V · analog out', summary: 'Measures soil moisture by capacitance (no exposed metal = no corrosion). Analog out only (3-pin JST-PH: GND/VCC/AOUT).',
      lead: 'The **capacitive soil moisture sensor** senses water content by how much the soil changes capacitance near its sensing plate. Unlike resistive probes, nothing corrodes — the electronics are sealed behind the plate.',
      how: 'An oscillator\u2019s frequency shifts with dielectric (water ε≈80 vs dry soil ≈4); the module converts it to an analog voltage. Output drops as soil gets wetter on many boards — calibrate dry and wet before trusting percentages.',
      wiringNote: 'AOUT → analog input (inverse: wetter = lower voltage). No digital output on v1.2 boards. Bury only the plate — keep the PCB above soil/water line.',
      pins: [['GND','GND','power','Ground',10,30],['VCC','VCC','power','3.3-5 V supply',10,44],['AO','AOUT','analog-out','Analog output (wet soil = LOW, inverse)',10,58]],
      specs: [['Output','Analog (AOUT) only'],['Supply','3.3–5 V'],['Corrosion','None (capacitive)'],['Range','Relative moisture']],
      datasheet: { label: 'Soil sensor module search', url: dk('capacitive soil moisture sensor v1.2') },
      sim: { behavior: 'sensor-analog', w: 150, h: 80, controls: [
        { id: 'moisturePct', label: 'Soil moisture', min: 0, max: 100, def: 42, unit: '%', step: 1 }], params: { moisturePct: 42 } } }),

    C({ slug: 'mq-2', name: 'MQ-2 Gas Sensor', cat: 'Sensors', aliases: ['mq-2', 'mq2', 'gas sensor', 'smoke'],
      voltage: '5V heater', summary: 'Heated SnO₂ gas sensor for LPG/smoke/methane: analog + comparator digital out.',
      lead: 'The **MQ-2** detects combustible gases and smoke with a heated tin-dioxide element whose resistance falls in their presence. It is a qualitative alarm sensor, not a calibrated analyzer.',
      how: 'A 5 V heater (~150 mA) keeps the sensing surface near 300 °C. Gas concentration changes the element resistance; a load resistor forms a divider to AO. The module\u2019s LM393 comparator drives DO with a trimpot-set threshold.',
      wiringNote: 'Needs 24–48 h burn-in for stable readings. Open-air clean-air baseline (Ro) calibration is mandatory before ppm estimates mean anything.',
      pins: [['VCC','VCC','power','5 V heater supply',37,112],['GND','GND','power','Ground',55,112],['DO','DO','digital','Comparator digital out (active-low)',73,112],['AO','AO','analog-out','Analog gas concentration out',91,112]],
      specs: [['Gases','LPG, methane, CO, smoke, H₂'],['Heater','5 V, ≈150 mA'],['Preheat','24–48 h recommended'],['Outputs','Analog + digital']],
      datasheet: { label: 'MQ-2 datasheet search', url: dk('MQ-2 gas sensor datasheet') },
      sim: { behavior: 'sensor-analog', w: 176, h: 122, controls: [
        { id: 'gasPpm', label: 'Gas level', min: 0, max: 10000, def: 300, unit: 'ppm', step: 50 }], params: { gasPpm: 300 } } }),

    C({ slug: 'ldr', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/GL5528_photoresistors_01.jpg?width=800', imgCredit: 'Photo: GL5528 photoresistors 01.jpg by Retired electrician · CC0 · Wikimedia Commons', name: 'LDR (CdS Photoresistor)', cat: 'Sensors', aliases: ['ldr', 'photoresistor', 'light sensor'],
      voltage: 'Passive · divider element', summary: 'Light-dependent resistor: ~1 MΩ in darkness, ~5–10 kΩ in bright light. The classic divider sensor.',
      lead: 'An **LDR** is a cadmium-sulfide photoresistor whose resistance falls as light increases — roughly 1 MΩ in the dark to a few kΩ in bright light. Paired with a fixed resistor it becomes a light-to-voltage sensor.',
      how: 'Photons create carriers in the CdS film; resistance follows R ≈ R₁₀·(10/lux)^0.7. Response is slow (tens of ms) and spectrally peaked near 550 nm — perfect for dusk switches and auto-brightness demos.',
      wiringNote: 'Polarity-free. Place on the high side of a divider to 5 V with 10 kΩ to GND for bright=high-voltage reading.',
      pins: [['1','Leg 1','signal','Resistor terminal 1 (no polarity)',0,40],['2','Leg 2','signal','Resistor terminal 2 (no polarity)',120,40]],
      specs: [['Dark resistance','≥1 MΩ'],['Light (10 lux)','10–20 kΩ typical'],['Peak wavelength','~540–560 nm'],['Max voltage','~100–150 V'],['Response','10–100 ms']],
      datasheet: { label: 'LDR datasheet search', url: dk('photoresistor LDR datasheet') },
      sim: { behavior: 'ldr', w: 120, h: 80, controls: [
        { id: 'lux', label: 'Light level', min: 0, max: 10000, def: 300, unit: 'lux', step: 10 }], params: { lux: 300 } } }),

    /* ---------------- Actuators & displays ---------------- */
    C({ slug: 'led-5mm', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/5mm_LED_Light-emitting_diode_White_1480334_5_6HDR_Enhancer.jpg?width=800', imgCredit: 'Photo: 5mm LED Light-emitting diode White 1480334 5 6HDR Enhancer.jpg by Nevit Dilmen · CC BY-SA 3.0 · Wikimedia Commons', name: 'LED 5 mm', cat: 'Actuators & Displays', aliases: ['led', 'light emitting diode'], family: 'led',
      voltage: 'Vf 1.8–3.4V by color', summary: 'The workhorse indicator: anode (+ long leg), cathode (− flat side), always with a series resistor.',
      lead: 'A **light-emitting diode (LED)** converts current directly into light. The 5 mm epoxy package with its long anode leg is the universal indicator, defined by forward voltage Vf (red ≈2.0 V, blue/white ≈3.2 V) and a 20 mA nominal current.',
      how: 'Current flows only when anode exceeds cathode by Vf; a series resistor sets current: R = (Vsupply − Vf) / If. At 5 V with a red LED, 150 Ω gives ~20 mA ((5−2)/0.02). Exceeding ~30 mA shortens life dramatically.',
      wiringNote: 'Long leg = anode (+), flat on the rim = cathode (−). Wire backwards and nothing happens (until reverse breakdown at ~−5 V). Always in series with a resistor.',
      pins: [['A','Anode (+)','signal','Long leg. Connect via resistor to supply (+) ',40,85],['K','Cathode (−)','signal','Short leg, flat rim side. To ground',80,85]],
      specs: [['Vf (red)','1.8–2.2 V'],['Vf (blue/white)','3.0–3.4 V'],['If nominal','20 mA'],['If max','30 mA'],['Reverse max','5 V']],
      vf: 2.0, colorHex: '#ff453a',
      datasheet: { label: 'Lite-On 5 mm LED datasheet search', url: dk('5mm LED datasheet Vf') },
      sim: { behavior: 'led', w: 120, h: 95, controls: [
        { id: 'vf', label: 'Forward voltage Vf', min: 1.6, max: 3.4, def: 2.0, unit: 'V', step: 0.1 }], params: { vf: 2.0 } } }),

    C({ slug: 'led-rgb-5mm', name: 'RGB LED 5 mm (4-pin)', cat: 'Actuators & Displays', aliases: ['rgb led', 'rgb led 5mm', 'three color led'], family: 'led',
      voltage: 'Vf R~2.0V G/B~3.2V · 20mA/die', summary: 'One 5 mm dome, three dies (R/G/B), four leads: common-cathode (flat = common side) or common-anode variants — mix colours with three PWM pins + resistors.',
      lead: 'A **5 mm RGB LED** packs red, green and blue dies in one epoxy dome on four leads in a line at 2.54 mm pitch. The flat on the rim marks the common lead: common-cathode parts (flat = −) tie it to GND; common-anode parts tie it to +Vf.',
      how: 'Each die needs its own series resistor (Vf differs: red ≈2.0 V, green/blue ≈3.2 V). Drive the three channels with PWM for millions of colours — or use a WS2812B if you want one-wire control instead.',
      wiringNote: 'Check whether yours is common-cathode or common-anode before wiring (datasheet/flat side) — they are mirror images. Never drive a die without its resistor.',
      pins: [['R','R (red)','signal','Red die anode (CC) / cathode (CA)',30,85],['C','Common (−)','power','Common cathode (flat side) — or + for CA parts',54,85],['G','G (green)','signal','Green die',78,85],['B','B (blue)','signal','Blue die',102,85]],
      specs: [['Package','5 mm epoxy dome, 4 leads @2.54 mm'],['Common','Cathode (flat = common) — CA variants exist'],['Vf','R 1.8–2.2 V · G/B 3.0–3.4 V'],['If','20 mA per die max']],
      vf: 2.0, colorHex: '#ffffff',
      datasheet: { label: '5 mm RGB LED datasheet search', url: dk('5mm RGB common cathode LED datasheet') },
      sim: { behavior: 'led', w: 120, h: 95, controls: [
        { id: 'vf', label: 'Forward voltage Vf', min: 1.6, max: 3.4, def: 2.0, unit: 'V', step: 0.1 }], params: { vf: 2.0 } } }),

    C({ slug: 'sg90-servo', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Tower_Pro_SG90_micro_servo_motor.jpg?width=800', imgCredit: 'Photo: Tower Pro SG90 micro servo motor.jpg by Suyash Dwivedi · CC BY-SA 4.0 · Wikimedia Commons', name: 'SG90 Micro Servo', cat: 'Actuators & Displays', aliases: ['sg90', 'servo', '9g servo'],
      voltage: '4.8–6V · PWM signal', summary: '9-gram hobby servo: a 1–2 ms pulse every 20 ms sets 0–180°. Signal, power, ground.',
      lead: 'The **SG90** is a 9 g hobby servo motor with integrated feedback electronics. A servo is not spun by voltage — it is **commanded by pulse width**: in each 20 ms frame, a 1.0 ms pulse means 0°, 1.5 ms is 90°, 2.0 ms is 180°.',
      how: 'Inside, a DC motor drives the output gear while a potentiometer on the shaft reports angle; the control board compares pulse width to shaft position and drives the motor until they match. Stall torque is ~1.8 kg·cm at 4.8 V, speed ~0.1 s/60°.',
      wiringNote: 'Signal (orange/yellow) → PWM pin (D9), VCC (red) → 5 V, GND (brown) → GND. For more than one servo or heavy load, use an external 5–6 V supply (never the MCU 5 V pin) with common ground.',
      pins: [['SIG','Signal (orange)','pwm','50 Hz PWM, 1–2 ms pulse = 0–180°',134,25],['VCC','VCC (red)','power','4.8–6 V supply',134,50],['GND','GND (brown)','power','Ground',134,75]],
      specs: [['Torque','1.8 kg·cm @ 4.8 V'],['Speed','0.1 s / 60°'],['Range','0–180°'],['Weight','9 g'],['Supply','4.8–6 V']],
      datasheet: { label: 'SG90 servo datasheet search', url: dk('SG90 servo motor datasheet') },
      sim: { behavior: 'servo', w: 140, h: 100, controls: [
        { id: 'targetDeg', label: 'Target angle', min: 0, max: 180, def: 90, unit: 'deg', step: 1 }], params: { targetDeg: 90, angle: 90 } } }),

    C({ slug: 'oled-ssd1306', name: 'OLED Display SSD1306 128×64', cat: 'Actuators & Displays', aliases: ['oled', 'ssd1306', '128x64'],
      voltage: '3.3–5V · I2C 0x3C', summary: 'Monochrome 128×64 OLED over I2C: each pixel is emissive, no backlight, gorgeous contrast.',
      lead: 'The **SSD1306 OLED** module shows 128 × 64 monochrome pixels over I2C at address 0x3C. Each pixel is its own LED — blacks are truly black and contrast effectively infinite.',
      how: 'The SSD1306 controller holds a 1 KB framebuffer (128×64÷8). The host writes pages of bits; an internal charge pump generates the ~7 V panel drive from 3.3 V logic. Draw calls in Adafruit_GFX/u8g2 become bit patterns in GDDRAM.',
      wiringNote: '4-pin I2C modules: GND, VCC, SCL, SDA. SPI variants add DC/CS/RES. Bright full-white screens draw the most current (~20–50 mA).',
      pins: [['GND','GND','power','Ground',20,12],['VCC','VCC','power','3.3–5 V supply',60,12],['SCL','SCL','i2c','I2C clock',100,12],['SDA','SDA','i2c','I2C data',140,12]],
      specs: [['Resolution','128 × 64'],['Controller','SSD1306'],['Interface','I2C 0x3C (SPI variant exists)'],['Colors','Monochrome (blue/yellow variants)']],
      datasheet: { label: 'SSD1306 Datasheet — Solomon Systech (PDF, verified)', url: 'https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf' },
      sim: { behavior: 'oled', w: 170, h: 115, controls: [], params: {} } }),

    C({ slug: 'lcd-16x2', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/16x2_Character_LCD_Display.jpg?width=800', imgCredit: 'Photo: 16x2 Character LCD Display.jpg by oomlout · CC BY-SA 2.0 · Wikimedia Commons', name: 'LCD 16×2 with I2C Backpack', cat: 'Actuators & Displays', aliases: ['lcd 16x2', 'hd44780', 'pcf8574'],
      voltage: '5V · I2C 0x27', summary: 'Two-line × 16-character text LCD with PCF8574 I2C backpack — prints strings, no graphics.',
      lead: 'The **LCD 16×2** displays two rows of sixteen characters. The common I2C backpack (PCF8574 expander) collapses the HD44780 parallel bus to four wires: power, ground, SDA, SCL.',
      how: 'The HD44780 controller renders 5×8 character cells from its CGROM; the PCF8574 translates I2C bytes into the parallel nibbles the LCD expects. Contrast is set by a trimmer on the backpack.',
      wiringNote: 'I2C address usually 0x27 (0x3F on PCF8574A backpacks). Backlight draws ~20 mA. At 3.3 V most modules run dim/out-of-spec — use 5 V.',
      pins: [['GND','GND','power','Ground',182,30],['VCC','VCC','power','5 V supply',182,42],['SDA','SDA','i2c','I2C data (0x27)',182,54],['SCL','SCL','i2c','I2C clock',182,66]],
      specs: [['Format','16 × 2 characters'],['Controller','HD44780 + PCF8574'],['Supply','5 V'],['Backlight','LED, ~20 mA']],
      datasheet: { label: 'HD44780U datasheet search', url: dk('HD44780U datasheet') },
      sim: { behavior: 'lcd', w: 190, h: 90, controls: [
        { id: 'line1', label: 'Line 1 text', min: 0, max: 0, def: 0, unit: '', step: 1, kind: 'text' }], params: { line1: 'Schemarick' } } }),

    C({ slug: 'buzzer-active', name: 'Active Buzzer 5V', cat: 'Actuators & Displays', aliases: ['buzzer', 'active buzzer'],
      voltage: '3–6V DC', summary: 'Self-oscillating beeper: apply DC, get a ~2–4 kHz tone. Passive buzzers need a square wave instead.',
      lead: 'An **active buzzer** contains its own oscillator and driver — DC in, tone out, typically 2–4 kHz at 15–30 mA. A passive piezo disc has no oscillator and must be driven with an AC/square signal; PWM sets its pitch.',
      how: 'The active type switches its coil/piezo at resonance internally; you only gate it. The passive type is a transducer: frequency of the drive waveform becomes pitch, amplitude sets volume.',
      wiringNote: '+ pin to a digital pin (drive through a transistor for volume/protection; GPIO current ~20 mA is marginal), − to GND. Reverse polarity = silence on most modules.',
      pins: [['VCC','VCC (+)','power','3–6 V DC — longer lead, + marked at rim',40,80],['GND','GND (−)','power','Ground',70,80]],
      specs: [['Type','Active (self-oscillating)'],['Voltage','3–6 V DC'],['Tone','~2–4 kHz fixed'],['Current','15–30 mA'],['Pins','2 leads at 7.62 mm pitch (bare can, no module)']],
      datasheet: { label: 'Buzzer module search', url: dk('active buzzer module datasheet 5v') },
      sim: { behavior: 'buzzer', w: 110, h: 80, controls: [
        { id: 'pitchHz', label: 'Tone (passive mode)', min: 100, max: 5000, def: 2000, unit: 'Hz', step: 10 }], params: { pitchHz: 2000 } } }),

    C({ slug: 'buzzer-passive', name: 'Passive Buzzer (Piezo)', cat: 'Actuators & Displays', aliases: ['passive buzzer', 'piezo buzzer', 'ps1240'],
      voltage: '3–30Vpp AC/square', summary: 'Non-polarised piezo transducer (PS1240 class): no oscillator — drive it with a square wave and frequency becomes pitch.',
      lead: 'A **passive buzzer** is just a piezo disc in a can: apply a square wave (100 Hz–10 kHz) and it sings at that frequency. DC does nothing but click once. Neither lead is marked +/− — polarity does not matter.',
      how: 'The piezo ceramic flexes with applied voltage; at resonance (~2–4 kHz for 12 mm cans) it is loudest. Drive from a GPIO square wave (or PWM at 50% duty); volume follows amplitude, pitch follows frequency.',
      wiringNote: 'Either lead to the square-wave pin, other to GND. Series resistor ~100 Ω tames harshness. Not interchangeable with the active buzzer (DC in).',
      pins: [['VCC','Lead A','signal','Square-wave drive (either lead)',40,80],['GND','Lead B','signal','Ground (either lead)',70,80]],
      specs: [['Type','Passive (transducer, non-polarised)'],['Voltage','3–30 Vpp square wave'],['Resonance','~2–4 kHz'],['Pins','2 leads at 7.62 mm pitch (bare can)']],
      datasheet: { label: 'PS1240 passive buzzer search', url: dk('PS1240 passive buzzer datasheet') },
      sim: { behavior: 'buzzer', w: 110, h: 80, controls: [
        { id: 'pitchHz', label: 'Drive frequency', min: 100, max: 5000, def: 2000, unit: 'Hz', step: 10 }], params: { pitchHz: 2000, passive: true } } }),

    C({ slug: 'relay-1ch', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/SRD-05VDC-SL-C_5V_one-channel_relay_module.jpg?width=800', imgCredit: 'Photo: SRD-05VDC-SL-C 5V one-channel relay module.jpg by Suyash Dwivedi · CC BY-SA 4.0 · Wikimedia Commons', name: 'Relay Module 1-Channel 5V', cat: 'Actuators & Displays', aliases: ['relay', 'relay module'],
      voltage: 'Coil 5V · contacts 10A/250VAC', summary: 'Opto-isolated 5 V relay board: a logic pin switches mains-rated contacts (COM/NO/NC).',
      lead: 'A **relay module** lets a 5 V logic signal switch a completely separate load — a lamp, pump or solenoid — through mechanical contacts rated 10 A at 250 VAC. Most blue boards are active-LOW and opto-isolated.',
      how: 'IN drives an optocoupler; the isolated side energizes a Songle SRD-05VDC coil (~70 Ω, 71 mA) that snaps an armature between NC and NO contacts. The JD-VCC jumper separates logic power from coil power for true isolation.',
      wiringNote: 'Never switch mains from a breadboarded prototype without proper insulation/enclosure. Flyback: loads like motors need a diode across them; the module diode protects only its own coil.',
      pins: [['NO','NO','power','Normally-open contact',13,38],['COM','COM','power','Common contact',13,50],['NC','NC','power','Normally-closed contact',13,63],['GND','GND','power','Logic ground (silk: -)',144,32],['VCC','VCC','power','Logic supply 5 V (silk: +)',144,46],['IN','IN / S','signal','Logic input, active-LOW on blue opto boards (silk: S)',144,61],['JD-VCC','JD-VCC','power','Opto-isolated relay supply jumper (cap installed in art)',123,93]],
      specs: [['Coil','5 V, ~71 mA'],['Contacts','NO 10 A / 250 VAC · NC 5 A'],['Trigger','Active-LOW (most boards)'],['Isolation','Optocoupler']],
      datasheet: { label: 'SRD-05VDC relay datasheet search', url: dk('Songle SRD-05VDC-SL-C datasheet') },
      sim: { behavior: 'relay', w: 150, h: 110, controls: [
        { id: 'energized', label: 'Relay energized (IN LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { energized: 0 } } }),

    C({ slug: 'relay-2ch', name: 'Relay Module 2-Channel 5V', cat: 'Actuators & Displays', aliases: ['2 channel relay', 'dual relay module', 'hl-52s'],
      voltage: 'Coil 5V · contacts 10A/250VAC (NO)', summary: 'Black 2-channel opto-isolated relay board (HL-52S class): two Songle cubes, JD-VCC isolation jumper, active-LOW IN1/IN2.',
      lead: 'The **2-channel relay module** duplicates the 1-channel board twice: two blue Songle SRD-05VDC cubes, per-channel blue screw terminals (NO-COM-NC, COM in the middle), PC817 optocouplers and a JD-VCC jumper to separate logic power from coil power.',
      how: 'IN1/IN2 are active-LOW opto inputs (silk: GND IN1 IN2 VCC). With the JD-VCC cap fitted, logic and coils share 5 V; remove it and feed JD-VCC+GND from a separate 5 V supply for true galvanic isolation. Each channel: NO 10 A/250 VAC, NC 5 A.',
      wiringNote: 'COM is the MIDDLE screw of each terminal block — wiring NO/NC swapped is the classic mistake. Coil draw ~142 mA total; mains work needs an enclosure.',
      pins: [['NO1','NO · CH1','power','CH1 normally-open contact',26,22],['COM1','COM · CH1','power','CH1 common contact (middle screw)',42,22],['NC1','NC · CH1','power','CH1 normally-closed contact',58,22],['NO2','NO · CH2','power','CH2 normally-open contact',138,22],['COM2','COM · CH2','power','CH2 common contact (middle screw)',154,22],['NC2','NC · CH2','power','CH2 normally-closed contact',170,22],['GND','GND','power','Logic ground (silk GND)',25,148],['IN1','IN1','signal','CH1 logic input, active-LOW',39,148],['IN2','IN2','signal','CH2 logic input, active-LOW',53,148],['VCC','VCC','power','Logic supply 5 V (silk VCC)',67,148],['JD-VCC','JD-VCC','power','Isolated coil supply — cap to VCC = common 5 V; cap off + external 5 V/GND = isolated',217,148]],
      specs: [['Coil','2× SRD-05VDC-SL-C · 5 V, ~71 mA each'],['Contacts','NO 10 A / 250 VAC · NC 5 A, per channel'],['Trigger','Active-LOW (opto-isolated)'],['Isolation','PC817 + JD-VCC jumper'],['Board','Black PCB (HL-52S class)']],
      datasheet: { label: 'SRD-05VDC relay datasheet search', url: dk('Songle SRD-05VDC-SL-C datasheet') },
      sim: { behavior: 'relay', w: 232, h: 168, controls: [
        { id: 'energized1', label: 'CH1 energized (IN1 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'energized2', label: 'CH2 energized (IN2 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { energized1: 0, energized2: 0 } } }),

    C({ slug: 'relay-4ch', name: 'Relay Module 4-Channel 5V', cat: 'Actuators & Displays', aliases: ['4 channel relay', 'quad relay module'],
      voltage: 'Coil 5V · contacts 10A/250VAC (NO)', summary: 'Blue 4-channel opto-isolated relay board: four Songle cubes with per-channel terminals, JD-VCC isolation jumper, active-LOW IN1–IN4.',
      lead: 'The **4-channel relay module** is the blue JD-VCC family board: four Songle SRD cubes in a row, one blue 3-screw terminal per channel (NO-COM-NC), PC817 optocouplers along the bottom and a GND IN1 IN2 IN3 IN4 VCC header with JD-VCC jumper at the far end.',
      how: 'Each IN pin is active-LOW through its own PC817. Remove the JD-VCC cap and feed JD-VCC+GND separately for galvanic isolation between logic and coils. Per channel: NO 10 A/250 VAC, NC 5 A; coils draw ~284 mA total.',
      wiringNote: 'COM is the middle screw of every block. Mind the total coil current (~0.3 A) and mains insulation. Clone variance exists (Keyestudio black 4ch has no JD-VCC) — follow your board silk.',
      pins: [['NO1','NO · CH1','power','CH1 normally-open contact',22,22],['COM1','COM · CH1','power','CH1 common contact (middle screw)',38,22],['NC1','NC · CH1','power','CH1 normally-closed contact',54,22],['NO2','NO · CH2','power','CH2 normally-open contact',102,22],['COM2','COM · CH2','power','CH2 common contact (middle screw)',118,22],['NC2','NC · CH2','power','CH2 normally-closed contact',134,22],['NO3','NO · CH3','power','CH3 normally-open contact',182,22],['COM3','COM · CH3','power','CH3 common contact (middle screw)',198,22],['NC3','NC · CH3','power','CH3 normally-closed contact',214,22],['NO4','NO · CH4','power','CH4 normally-open contact',262,22],['COM4','COM · CH4','power','CH4 common contact (middle screw)',278,22],['NC4','NC · CH4','power','CH4 normally-closed contact',294,22],['GND','GND','power','Logic ground (silk GND)',125,212],['IN1','IN1','signal','CH1 logic input, active-LOW',139,212],['IN2','IN2','signal','CH2 logic input, active-LOW',153,212],['IN3','IN3','signal','CH3 logic input, active-LOW',167,212],['IN4','IN4','signal','CH4 logic input, active-LOW',181,212],['VCC','VCC','power','Logic supply 5 V (silk VCC)',195,212],['JD-VCC','JD-VCC','power','Isolated coil supply — cap to VCC = common 5 V; cap off + external 5 V/GND = isolated',321,212]],
      specs: [['Coil','4× SRD-05VDC-SL-C · 5 V, ~71 mA each'],['Contacts','NO 10 A / 250 VAC · NC 5 A, per channel'],['Trigger','Active-LOW (opto-isolated)'],['Isolation','PC817 + JD-VCC jumper'],['Board','Blue PCB (generic JD-VCC family)']],
      datasheet: { label: 'SRD-05VDC relay datasheet search', url: dk('Songle SRD-05VDC-SL-C datasheet') },
      sim: { behavior: 'relay', w: 336, h: 232, controls: [
        { id: 'energized1', label: 'CH1 energized (IN1 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'energized2', label: 'CH2 energized (IN2 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'energized3', label: 'CH3 energized (IN3 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'energized4', label: 'CH4 energized (IN4 LOW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { energized1: 0, energized2: 0, energized3: 0, energized4: 0 } } }),

    C({ slug: 'l298n-module', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/M%C3%B3dulo_Driver_de_Motor_Ponte_H_L298N_(Vista_Superior).png?width=800', imgCredit: 'Photo: Módulo Driver de Motor Ponte H L298N (Vista Superior).png by Luiz Augusto Souza de Mesquita · CC0 · Wikimedia Commons', name: 'L298N Motor Driver Module', cat: 'Actuators & Displays', aliases: ['l298n', 'motor driver'],
      voltage: 'Motor 5–35V · logic 5V', summary: 'Dual H-bridge (ST L298): two DC motors, direction + PWM speed. ENA/ENB jumpers matter.',
      lead: 'The **L298N** is a dual full-bridge motor driver: two H-bridges each rated 2 A continuous, letting a microcontroller steer two DC motors with direction pins and PWM-enable pins.',
      how: 'For motor A: IN1/IN2 select direction (10 = one way, 01 = other, 00/11 = brake with ENA high), ENA carries PWM speed. The on-board 78M05 (module) can power logic from motor supply when the source is 5–12 V — remove the ENA jumper for PWM control.',
      wiringNote: 'Motor power (5–35 V) to the 12V/GND screw terminals; logic 5 V to the 5V pin if motor supply >12 V. Always common-ground the MCU and module.',
      pins: [['12V','+12V','power','Motor supply 5-35 V',33,125],['GND','GND','power','Ground',47,125],['5V','+5V','power','Logic 5 V in (or out if ENA jumper removed)',62,125],['ENA','ENA','pwm','Enable A / PWM speed A',93,125],['IN1','IN1','digital','Input 1',105,125],['IN2','IN2','digital','Input 2',116,125],['IN3','IN3','digital','Input 3',128,125],['IN4','IN4','digital','Input 4',140,125],['ENB','ENB','pwm','Enable B / PWM speed B',152,125],['OUT1','OUT1','power','Motor A output 1',17,51],['OUT2','OUT2','power','Motor A output 2',17,64],['OUT4','OUT4','power','Motor B output 2 (right block TOP)',173,51],['OUT3','OUT3','power','Motor B output 1 (right block bottom)',173,64]],
      specs: [['Bridge','Dual H-bridge, 2 A continuous/bridge'],['Motor voltage','5–35 V (module)'],['Logic','5 V'],['Dropout','~2–3 V (bipolar bridge)']],
      datasheet: { label: 'L298 Datasheet — ST (PDF)', url: 'https://www.st.com/resource/en/datasheet/l298.pdf' },
      sim: { behavior: 'motor', w: 190, h: 140, controls: [
        { id: 'speedA', label: 'Motor A speed (ENA PWM %) / direction via slider sign', min: -100, max: 100, def: 60, unit: '%', step: 5 },
        { id: 'speedB', label: 'Motor B speed', min: -100, max: 100, def: -60, unit: '%', step: 5 }], params: { speedA: 60, speedB: -60 } } }),

    C({ slug: 'dc-motor', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Mini_Motor_DC_(Vista_Lateral).png?width=800', imgCredit: 'Photo: Mini Motor DC (Vista Lateral).png by Luiz Augusto Souza de Mesquita · CC0 · Wikimedia Commons', name: 'DC Motor (RF-370 type)', cat: 'Actuators & Displays', aliases: ['dc motor', 'toy motor'],
      voltage: '3–12V by variant', summary: 'Brushed DC motor: more voltage = more speed, reversed polarity = reverse. Needs a driver, never a GPIO.',
      lead: 'A small **brushed DC motor** converts voltage to rotation: speed rises roughly linearly with terminal voltage, direction follows polarity, and torque demand sets current draw.',
      how: 'Permanent magnets and a commutated armature; stall current (0.5–3 A for hobby sizes) flows at zero speed — that is why drivers and flyback diodes exist. No-load draw is ~100–300 mA.',
      wiringNote: 'Always drive through an H-bridge/transistor with a flyback diode across the terminals. A bare GPIO (20–40 mA) will die trying.',
      pins: [['M+','M+','power','Positive terminal — rear copper solder lug (slotted)',0,21],['M-','M−','power','Negative terminal — rear copper solder lug (slotted)',0,63]],
      specs: [['Voltage','3–12 V (variant)'],['No-load current','100–300 mA'],['Stall current','0.5–3 A'],['Speed','~6000 rpm @ 6 V (typ)']],
      datasheet: { label: 'RF-370 motor search', url: dk('RF-370 DC motor datasheet') },
      sim: { behavior: 'motor-load', w: 130, h: 90, controls: [
        { id: 'drivePct', label: 'Drive (from driver)', min: -100, max: 100, def: 0, unit: '%', step: 5 }], params: { drivePct: 0, rpm: 0 } } }),

    C({ slug: 'stepper-28byj48', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/28BYJ-48_unipolar_stepper_motor_with_ULN2003_driver.jpg?width=800', imgCredit: 'Photo: 28BYJ-48 unipolar stepper motor with ULN2003 driver.jpg by Kushagra Keshari · CC BY-SA 4.0 · Wikimedia Commons', name: '28BYJ-48 Stepper + ULN2003', cat: 'Actuators & Displays', aliases: ['stepper', '28byj-48', 'uln2003'],
      voltage: '5V coils · 4-phase', summary: '5 V geared stepper: 4096 half-steps/rev through its 1:64 gearbox, driven via ULN2003 board.',
      lead: 'The **28BYJ-48** is a 5 V unipolar stepper with an integral ~1:64 gearbox: 5.625° motor steps become ~0.09° at the shaft — 4096 half-steps per revolution, perfect for slow, precise positioning.',
      how: 'Four coils are energized in sequence (half-step: 1000,1100,0100,0110,0010,0011,0001,1001 on IN1–IN4). The ULN2003 Darlington board sinks coil current (~80–100 mA/phase) and includes flyback diodes on COM.',
      wiringNote: 'IN1–IN4 → four digital pins, +5V/GND to a stiff 5 V rail (USB through a hub helps), COM → +5 V (red wire = centre tap). Motor cable is a keyed JST-XH 5P: wire order blue, pink, yellow, orange, red = IN1, IN2, IN3, IN4, COM (clone-dependent — verify silkscreen; many boards silkscreen the header IN1–IN7).',
      pins: [['IN1','IN1','digital','Phase 1 input (blue wire)',234,46],['IN2','IN2','digital','Phase 2 input (pink wire)',234,58],['IN3','IN3','digital','Phase 3 input (yellow wire)',234,70],['IN4','IN4','digital','Phase 4 input (orange wire)',234,82],['COM','COM','power','Flyback common / centre tap → +5 V (red wire)',234,94],['VCC','+5V','power','5 V supply',234,106],['GND','GND','power','Ground',234,118]],
      specs: [['Step angle','5.625° motor · 0.088° output'],['Gear','≈1:63.7'],['Resolution','4096 half-steps/rev'],['Coil','~50 Ω, 5 V'],['Board header','IN1 IN2 IN3 IN4 COM +5V GND (east edge)']],
      datasheet: { label: '28BYJ-48 + ULN2003 search', url: dk('28BYJ-48 stepper ULN2003 datasheet') },
      sim: { behavior: 'stepper', w: 264, h: 168, controls: [
        { id: 'stepRate', label: 'Step rate', min: -1000, max: 1000, def: 400, unit: 'steps/s', step: 50 }], params: { stepRate: 400, angle: 0 } } }),

    C({ slug: 'ws2812b', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Adafruit_NeoPixel_Digital_RGB.jpg?width=800', imgCredit: 'Photo: Adafruit NeoPixel Digital RGB.jpg by nabseguf · CC BY-SA 4.0 · Wikimedia Commons', name: 'WS2812B NeoPixel', cat: 'Actuators & Displays', aliases: ['ws2812b', 'neopixel', 'addressable led'],
      voltage: '5V · 800 kbps data', summary: 'Addressable RGB LED: GRB bits at 800 kbps on one wire; each pixel re-shapes the signal downstream.',
      lead: 'The **WS2812B** is an addressable RGB LED with a built-in controller: 24 bits (GRB order) at 800 kbps set its color, and it forwards the rest of the stream to the next pixel. One pin can drive a whole strip.',
      how: 'Bit period is 1.25 µs; pulse widths encode 0s and 1s, a ≥280 µs low latches the frame. Each pixel draws ~1 mA idle and up to 60 mA at full white — power from a separate 5 V rail, data through a 220–470 Ω resistor.',
      wiringNote: 'DIN ← MCU data pin (3.3 V logic usually passes VIH on 5 V power, borderline on some units — a level shifter is safer), DOUT → next pixel. Inject power every ~30 pixels on long strips.',
      pins: [['5V','VDD','power','3.5–5.3 V supply (pin 1, NW corner)',45,27],['DIN','DIN','digital','Data in (800 kbps) (pin 4, NE)',105,27],['GND','GND','power','Ground (pin 3, SE by chamfer)',105,63],['DOUT','DOUT','digital','Data out to next pixel (pin 2, SW)',45,63]],
      specs: [['Rate','800 kbps NRZ'],['Order','GRB, MSB first'],['Current','~1 mA idle · 60 mA full white/px'],['Supply','3.5–5.3 V']],
      datasheet: { label: 'WS2812B Datasheet — Worldsemiconductor (PDF, verified)', url: 'https://cdn-shop.adafruit.com/datasheets/WS2812B.pdf' },
      sim: { behavior: 'ws2812', w: 150, h: 90, controls: [
        { id: 'hue', label: 'Hue', min: 0, max: 360, def: 200, unit: '°', step: 1 },
        { id: 'brightness', label: 'Brightness', min: 0, max: 100, def: 80, unit: '%', step: 1 }], params: { hue: 200, brightness: 80 } } }),

    /* ---------------- Passives & discrete ICs ---------------- */
    C({ slug: 'resistor', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Electronic-Axial-Lead-Resistors-Array.jpg?width=800', imgCredit: 'Photo: Electronic-Axial-Lead-Resistors-Array.jpg by Evan-Amos · Public domain · Wikimedia Commons', name: 'Resistor (family)', cat: 'Passive Components', aliases: ['resistor', 'ohm'], family: 'resistor',
      voltage: 'Rated by power & voltage', summary: 'Limits current and sets voltages. Family base for 3,456+ generated value/tolerance/power/package variants.',
      lead: 'A **resistor** opposes current flow — measured in ohms (Ω), following Ohm\u2019s law V = I·R. It is the most-produced electronic component on Earth, and its color bands (or SMD codes) spell its value.',
      how: '4-band reading: digit, digit, multiplier, tolerance. 4.7 kΩ = yellow · violet · red · gold (47 × 100, ±5 %). Standard values follow the E24 series (24 per decade); power rating (⅛–2 W) must exceed I²R dissipation.',
      wiringNote: 'Non-polarized. In LED circuits R = (Vsupply − Vf)/If. Pull-ups/pull-downs of 4.7–10 kΩ are the default for switches and open-drain buses.',
      pins: [['1','Lead 1','signal','Terminal 1 (axial: left)',15,40],['2','Lead 2','signal','Terminal 2 (axial: right)',135,40]],
      specs: [['Series','E24 (also E12, E96)'],['Tolerance','±1% (brown) · ±5% (gold)'],['Power','⅛ W – 2 W common'],['Temp coefficient','±50–200 ppm/°C']],
      datasheet: { label: 'Vishay thick-film resistor datasheet', url: dk('thick film resistor datasheet') },
      sim: { behavior: 'resistor', w: 150, h: 80, controls: [
        { id: 'ohms', label: 'Resistance', min: 10, max: 1000000, def: 220, unit: 'Ω', step: 10, kind: 'logselect' }], params: { ohms: 220 } } }),

    C({ slug: 'capacitor', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Selection_of_capacitors.jpg?width=800', imgCredit: 'Photo: Selection of capacitors.jpg by WizardTim · CC BY 4.0 · Wikimedia Commons', name: 'Capacitor (family)', cat: 'Passive Components', aliases: ['capacitor', 'cap'], family: 'capacitor',
      voltage: 'Rated WVDC by type', summary: 'Stores charge: ceramic, film and electrolytic families. Base for 4,000+ generated variants.',
      lead: 'A **capacitor** stores energy in an electric field between two plates separated by a dielectric — it blocks DC, passes AC, and smooths power rails. Capacitance (farads) times resistance sets every RC time constant in electronics.',
      how: 'Ceramic discs/SMD (pF–µF, code like 104 = 100 nF) suit decoupling; film types (nF–µF) are stable and low-loss; electrolytics (µF–mF) need polarity care and give bulk storage. Energy stored: E = ½CV².',
      wiringNote: 'Electrolytics: stripe = negative, long leg = +, respect the voltage rating. Decoupling: 100 nF ceramic within millimetres of every IC supply pin.',
      pins: [['+','Positive (+)','signal','Anode (electrolytic) / terminal 1',40,80],['-','Negative (−)','signal','Cathode (striped) / terminal 2',90,80]],
      specs: [['Ceramic','pF–µF, C0G/X7R/Y5V'],['Electrolytic','µF–mF, polarized'],['Film','nF–10 µF'],['Energy','E = ½·C·V²']],
      datasheet: { label: 'Capacitor family datasheets search', url: dk('ceramic capacitor datasheet 104') },
      sim: { behavior: 'capacitor', w: 130, h: 90, controls: [
        { id: 'chargeV', label: 'Charge voltage', min: 0, max: 12, def: 3, unit: 'V', step: 0.1 }], params: { chargeV: 3 } } }),

    C({ slug: 'potentiometer', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Potentiometer.jpg?width=800', imgCredit: 'Photo: Potentiometer.jpg by Iainf · CC BY 2.5 · Wikimedia Commons', name: 'Potentiometer', cat: 'Passive Components', aliases: ['pot', 'potentiometer', 'rotary pot'],
      voltage: 'Divider element', summary: 'Three-terminal variable resistor: terminals + wiper. The analog-input training wheel.',
      lead: 'A **potentiometer** is a resistor with a sliding contact (the wiper). Wired end-to-end across a supply it is a variable voltage divider — the canonical way to feed analog inputs during learning.',
      how: 'Terminal-to-terminal resistance is fixed (e.g. 10 kΩ); the wiper picks a fraction along it: Vwiper = Vin · (wiper fraction). Linear taper is proportional; audio taper (log) suits volume controls.',
      wiringNote: 'Outer lugs to +5 V and GND, middle lug (wiper) to A0. Used as a rheostat, wire wiper to one end so worn spots don\u2019t open-circuit.',
      pins: [['1','Terminal 1','signal','End of resistive track',47,88],['2','Wiper','signal','Moving contact (output)',75,88],['3','Terminal 3','signal','Other end of track',102,88]],
      specs: [['Common values','100 Ω – 1 MΩ'],['Taper','Linear (B) / Log (A)'],['Power','0.1–0.5 W typical pcb pots']],
      datasheet: { label: 'Potentiometer search', url: dk('potentiometer datasheet') },
      sim: { behavior: 'potentiometer', w: 150, h: 95, controls: [
        { id: 'wiper', label: 'Wiper position', min: 0, max: 100, def: 50, unit: '%', step: 1 },
        { id: 'totalOhms', label: 'Total resistance', min: 100, max: 1000000, def: 10000, unit: 'Ω', step: 100 }], params: { wiper: 50, totalOhms: 10000 } } }), // max raised: 220k/470k/1M variants were unrepresentable (36)

    C({ slug: 'pushbutton', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/5_x_Pushbuttons.jpg?width=800', imgCredit: 'Photo: 5 x Pushbuttons.jpg by oomlout · CC BY-SA 2.0 · Wikimedia Commons', name: 'Tactile Pushbutton', cat: 'Passive Components', aliases: ['button', 'pushbutton', 'tactile switch'],
      voltage: 'Signal level', summary: 'Momentary switch: 6 mm tactile — two pin pairs, press bridges them. INPUT_PULLUP is your friend.',
      lead: 'A **tactile pushbutton** is a momentary switch: press and its contacts connect; release and they spring open. The 6 × 6 mm through-hole variety has four legs in two internally-connected pairs.',
      how: 'Left pair is one contact, right pair the other — press bridges left↔right. Inputs use INPUT_PULLUP: pin reads HIGH idle, LOW when pressed (button to GND). Mechanical bounce (~ms) needs software debounce or a hardware RC.',
      wiringNote: 'Straddle the breadboard gap: left legs in the e-row, right legs in f-row, button body over the centre channel so press connects across the gap.',
      pins: [['A1','A1','signal','Left contact (pair)',20,20],['A2','A2','signal','Left contact (pair)',20,60],['B1','B1','signal','Right contact (pair)',100,20],['B2','B2','signal','Right contact (pair)',100,60]],
      specs: [['Style','6 × 6 mm tactile'],['Rating','50 mA / 12 V-ish (signal)'],['Life','~100k presses'],['Pairs','2 + 2 (internal bridge at rest per side)']],
      datasheet: { label: 'Tactile switch datasheet search', url: dk('tactile pushbutton switch datasheet 6x6') },
      sim: { behavior: 'button', w: 120, h: 80, controls: [
        { id: 'pressed', label: 'Pressed', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { pressed: 0 } } }),

    C({ slug: 'ne555', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/NE555_DIP_%26_SOIC.jpg?width=800', imgCredit: 'Photo: NE555 DIP & SOIC.jpg by Swift.Hg · CC BY-SA 3.0 · Wikimedia Commons', name: 'NE555 Timer IC', cat: 'Passive Components', aliases: ['555', 'ne555', 'timer ic'],
      voltage: '3–18V (bipolar) · 2–16V (CMOS TLC555)', summary: 'The eternal timer: astable blinker, monostable one-shot, PWM. f = 1.44/((RA+2RB)·C).',
      lead: 'The **NE555** is the most successful integrated circuit ever made — a timer that oscillates, delays or pulses with two resistors and a capacitor. Designed by Hans Camenzind in 1971, it still ships by the hundred-million.',
      how: 'Internally: a divider sets two comparator thresholds (⅓ and ⅔ of VCC) driving an SR latch and discharge transistor. Astable mode: f = 1.44/((RA+2RB)·C), duty = (RA+RB)/(RA+2RB). Monostable: output pulse = 1.1·R·C. Pin 5 (CTRL) lets you modulate thresholds — the PWM trick.',
      wiringNote: 'Pins 2 and 6 tied together in astable mode. Pin 5 gets a 10 nF cap to GND. Bipolar 555 draws ~3–15 mA quiescent — use TLC555/LMC555 CMOS for battery work.',
      pins: [['1','GND','power','Ground',0,25],['2','TRIG','digital','Trigger input (<⅓ VCC)',0,55],['3','OUT','digital','Output (≤200 mA bipolar)',0,85],['4','RESET','digital','Active-low reset (tie VCC if unused)',0,115],
        ['5','CTRL','analog-in','Control voltage (⅔ VCC ref)',160,115],['6','THRESH','analog-in','Threshold input (⅔ VCC)',160,85],['7','DISCH','signal','Discharge (timing cap switch)',160,55],['8','VCC','power','Supply 3–18 V',160,25]],
      specs: [['Supply','3–18 V (NE555)'],['Output current','±200 mA'],['Astable f','1.44/((RA+2RB)·C)'],['Monostable t','1.1·R·C']],
      datasheet: { label: 'NE555 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/ne555.pdf' },
      sim: { behavior: 'ne555', w: 160, h: 140, controls: [
        { id: 'raOhms', label: 'RA', min: 330, max: 470000, def: 1000, unit: 'Ω', step: 10, kind: 'logselect' },
        { id: 'rbOhms', label: 'RB', min: 330, max: 470000, def: 47000, unit: 'Ω', step: 10, kind: 'logselect' },
        { id: 'cFarad', label: 'Timing capacitor', min: 1e-7, max: 1e-3, def: 1e-5, unit: 'F', step: 1e-7, kind: 'logselect' }], params: { raOhms: 1000, rbOhms: 47000, cFarad: 1e-5 } } }),

    C({ slug: 'sn74hc595', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/74HC595.jpg?width=800', imgCredit: 'Photo: 74HC595.jpg by Towel401 · Public domain · Wikimedia Commons', name: '74HC595 Shift Register', cat: 'Passive Components', aliases: ['74hc595', 'shift register'],
      voltage: '2–6V logic', summary: 'Serial-in, 8 parallel-out: one data line becomes eight pins. Q0–Q7 + storage latch.',
      lead: 'The **74HC595** turns three control wires into eight outputs: clock bits into SER, then pulse the storage register latch (RCLK) to update Q0–Q7 all at once — made for driving LED arrays.',
      how: 'On each SRCLK rising edge, SER shifts into the internal register; each RCLK edge copies it to the output latch. Outputs can sink/source ~8 mA each (70 mA total). OE can tristate outputs; SER lives on pin 14.',
      wiringNote: 'Tie OE and MR(SCLR) to sane levels (OE=GND, MR=VCC) or outputs float/reset. Daisy-chain Q7\u2019 to the next chip\u2019;s SER for 16, 24… outputs.',
      pins: [['1','Q1 / QB','digital','Serial output QB',0,20],['2','Q2 / QC','digital','Serial output QC',0,42],['3','Q3 / QD','digital','Serial output QD',0,64],['4','Q4 / QE','digital','Serial output QE',0,86],['5','Q5 / QF','digital','Serial output QF',0,108],['6','Q6 / QG','digital','Serial output QG',0,130],['7','Q7 / QH','digital','Serial output QH',0,152],['8','GND','power','Ground',0,174],['9','Q7\' / QH\'','digital','Serial-shifted QH\' (daisy-chain out)',170,174],['10','SRCLR','digital','Shift-register clear (active-low; tie HIGH in use)',170,152],['11','SRCLK','digital','Shift clock',170,130],['12','RCLK','digital','Storage/latch clock',170,108],['13','OE','digital','Output enable (active-low)',170,86],['14','SER','digital','Serial data in',170,64],['15','Q0 / QA','digital','Serial output QA',170,42],['16','VCC','power','Positive supply 2-6 V',170,20]],
      specs: [['Outputs','8 parallel (Q0–Q7)'],['Supply','2–6 V'],['Output drive','±8 mA typ per pin'],['Speed','100 MHz class (HC14V?)']],
      datasheet: { label: 'SN74HC595 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/sn74hc595.pdf' },
      sim: { behavior: 'shift', w: 170, h: 200, controls: [
        { id: 'pattern', label: 'Output pattern (0–255)', min: 0, max: 255, def: 170, unit: '', step: 1 }], params: { pattern: 170 } } }),

    C({ slug: 'transistor-2n2222', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Generic_2N2222A.jpeg?width=800', imgCredit: 'Photo: Generic 2N2222A.jpeg by MarkMossGH · CC0 · Wikimedia Commons', name: '2N2222 NPN Transistor', cat: 'Passive Components', aliases: ['2n2222', 'bjt', 'npn'],
      voltage: 'Vceo 30V · Ic 600mA', summary: 'The small-signal NPN workhorse: switches loads up to ~500 mA from a GPIO via a base resistor.',
      lead: 'The **2N2222** is a general-purpose NPN bipolar transistor — the classic way to switch motors, relays and LEDs from a logic pin. A small base current (through ~1 kΩ) controls a collector current β (≈100–300×) larger.',
      how: 'With Vce(sat) ≈0.2–0.3 V, the transistor acts as a closed switch when saturated (Ic ≈ 10×Ib). Base resistor: RB = (Vdrive − 0.7)/Ib. Collector resistor/load goes between +supply and collector; emitter to GND for low-side switching.',
      wiringNote: 'TO-92 pinout (flat side facing you, legs down, left→right): emitter, base, collector (ST PN2222A). Clone pinouts vary — check the datasheet letter code. Always a flyback diode across inductive loads.',
      pins: [['E','Emitter','signal','To GND (low-side switch)',30,90],['B','Base','signal','Control via base resistor (1 kΩ typ)',60,90],['C','Collector','signal','Load to +supply through collector',90,90]],
      specs: [['Type','NPN BJT'],['Vceo','30 V'],['Ic max','600 mA (800 mA abs)'],['hFE','100–300'],['Package','TO-92']],
      datasheet: { label: '2N2222A Datasheet — ST (PDF, verified)', url: 'https://www.st.com/resource/en/datasheet/CD00003223.pdf' },
      sim: { behavior: 'transistor', w: 120, h: 100, controls: [
        { id: 'baseDriveV', label: 'Base drive (via RB 1k)', min: 0, max: 5, def: 0, unit: 'V', step: 0.1 },
        { id: 'beta', label: 'β (hFE)', min: 50, max: 400, def: 200, unit: '', step: 10 }], params: { baseDriveV: 0, beta: 200 } } }),

    C({ slug: 'diode-1n4148', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Diode_1n4148.jpg?width=800', imgCredit: 'Photo: Diode 1n4148.jpg by Vonvon · CC BY-SA 3.0 · Wikimedia Commons', name: '1N4148 Diode', cat: 'Passive Components', aliases: ['1n4148', 'diode'],
      voltage: 'Vf ~0.7V · 75V/200mA', summary: 'Fast small-signal silicon diode: 0.7 V drop, nanosecond switching for logic and clamping.',
      lead: 'The **1N4148** is a fast silicon switching diode: forward drop ~0.7 V, reverse rating 75–100 V, and ~4 ns reverse recovery. It\u2019s the default choice for signal steering, clamping and rectification at small currents.',
      how: 'Current flows anode→cathode once anode exceeds cathode by ~0.6–0.7 V, following the exponential diode equation; beyond ~200–500 mA it heats and fails. The silver band marks the cathode.',
      wiringNote: 'Band end = cathode (−). Across relay/motor coils (cathode to +rail) it eats flyback spikes. For rectifier/power use 1N400x; for drops below 0.3 V use Schottky (BAT54/SS14).',
      pins: [['A','Anode','signal','Band-less end (current enters)',15,40],['K','Cathode (− band)','signal','Striped end (current exits)',135,40]],
      specs: [['Vf','~0.7 V @ 10 mA'],['Vrrm','75–100 V'],['If max','200 mA (450 mA surge)'],['trr','~4 ns']],
      datasheet: { label: '1N4148 Datasheet — Vishay (PDF, verified)', url: 'https://www.vishay.com/docs/81857/1n4148.pdf' },
      sim: { behavior: 'diode', w: 150, h: 80, controls: [
        { id: 'vf', label: 'Forward drop', min: 0.2, max: 1.2, def: 0.7, unit: 'V', step: 0.05 }], params: { vf: 0.7 } } }),

    C({ slug: 'inductor', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/EC24_miniature_axial_inductors.jpg?width=800', imgCredit: 'Photo: EC24 miniature axial inductors.jpg by Retired electrician · CC0 · Wikimedia Commons', name: 'Inductor (family)', cat: 'Passive Components', aliases: ['inductor', 'coil', 'choke'], family: 'inductor',
      voltage: 'Flux/current rated', summary: 'Stores energy in a magnetic field: opposes current change, filters switch-mode supplies.',
      lead: 'An **inductor** stores energy in its magnetic field and resists changes in current (V = L·dI/dt). With capacitors it filters and tunes; in buck/boost converters it is the energy shuttle.',
      how: 'SMD/axial codes read like resistor-ish mantissas with tolerance letters. Saturation current and DCR matter as much as inductance: too much current saturates the core and inductance collapses.',
      wiringNote: 'Non-polarized (mostly). In a 555/MLCC world remember inductor self-resonance — above SRF it behaves capacitively.',
      pins: [['1','Terminal 1','signal','Lead 1',15,40],['2','Terminal 2','signal','Lead 2',135,40]],
      specs: [['Values','nH – mH'],['Core','Ferrite / air / powder'],['Limits','Saturation current, DCR']],
      datasheet: { label: 'Inductor family search', url: dk('inductor datasheet ferrite') },
      sim: { behavior: 'inductor', w: 150, h: 80, controls: [
        { id: 'henry', label: 'Inductance', min: 1e-7, max: 0.1, def: 1e-3, unit: 'H', step: 1e-7, kind: 'logselect' }], params: { henry: 1e-3 } } }),

    C({ slug: 'power-transformer', name: 'Power Transformer', cat: 'Passive Components', aliases: ['transformer', 'mains transformer', 'isolation transformer'],
      voltage: 'Mains-isolated', summary: 'Two magnetically coupled windings: transfers AC energy at a turns ratio, galvanically isolated.',
      lead: 'A **transformer** couples two windings through a shared magnetic core. Voltage ratio follows turns ratio (V₂/V₁ ≈ N₂/N₁); it passes AC only and isolates the secondary from mains earth.',
      how: 'Pick primary voltage, secondary voltage and VA rating. Core saturation, inrush and regulation (voltage sag under load) are the practical limits — not the ideal turns ratio.',
      wiringNote: 'Primary and secondary are isolated — never common a scope earth clip across both sides without checking.',
      pins: [['P1','P1 (primary)','power','Primary 1 — 230 V AC in',48,9],['P2','P2 (primary)','power','Primary 2 — 230 V AC in',102,9],['S1','S1 (secondary)','power','Secondary 1 — 12 V AC out',48,139],['S2','S2 (secondary)','power','Secondary 2 — 12 V AC out',102,139]],
      specs: [['Primary', '230 V AC'], ['Secondary', '12 V AC'], ['Rating', '10 VA']],
      datasheet: { label: 'Transformer search', url: dk('power transformer datasheet') },
      sim: { behavior: 'none', w: 150, h: 150, controls: [], params: {} } }),

    C({ slug: 'ferrite-bead', name: 'Ferrite Bead (Chip)', cat: 'Passive Components', aliases: ['ferrite bead', 'ferrite core', 'emi bead', 'suppression bead'],
      voltage: 'DC passes, HF blocked', summary: 'A lossy ferrite sleeve on a conductor: near-transparent at DC/low frequency, resistive to RF and spikes.',
      lead: 'A **ferrite bead** is a one-turn inductor with a very lossy core. At DC it is just a wire; at tens–hundreds of MHz it dissipates EMI energy as heat instead of reflecting it.',
      how: 'Read impedance at 100 MHz (e.g. 120 Ω @ 100 MHz). More turns raise impedance roughly with turns-squared at low frequency but add capacitance.',
      wiringNote: 'Solder flat like a resistor across the noisy line (chip bead, no leads). For cable suppression use a clamp-on/stat-on ferrite core instead.',
      pins: [['1','Terminal 1','power','In series with the noisy conductor',32,40],['2','Terminal 2','power','To load side',118,40]],
      specs: [['Impedance', '120 Ω @ 100 MHz'], ['Package', '1206 chip (BLM21 class)'], ['DC resistance', '< 0.1 Ω'], ['Current', '2 A']],
      datasheet: { label: 'Ferrite bead search', url: dk('ferrite bead datasheet') },
      sim: { behavior: 'none', w: 150, h: 80, controls: [], params: {} } }),

    C({ slug: 'varistor-mov', name: 'Varistor (MOV)', cat: 'Passive Components', aliases: ['varistor', 'mov', 'metal oxide varistor', 'surge protector'],
      voltage: 'Clamps above varistor voltage', summary: 'Voltage-dependent resistor: near-open below its clamping voltage, sinks large surge currents above it.',
      lead: 'A **varistor (MOV)** is a zinc-oxide disc whose resistance collapses above a threshold voltage. Across a mains or signal line it diverts lightning/inductive surge energy to ground.',
      how: 'Choose varistor voltage above your maximum working voltage (e.g. 275 VAC MOV for 230 VAC mains). Joules rating sets how much surge energy it can absorb before failing short.',
      wiringNote: 'Wire directly across the protected line (+ fuse). MOVs degrade with every surge — protection is consumable.',
      pins: [['1','Lead 1','power','Across the protected line (non-polarized)',56,78],['2','Lead 2','power','Across the protected line (non-polarized)',94,78]],
      specs: [['Varistor voltage', '430 V @ 1 mA'], ['Clamping', '~710 V'], ['Surge', '4500 A 8/20µs']],
      datasheet: { label: 'Varistor search', url: dk('varistor MOV datasheet') },
      sim: { behavior: 'none', w: 150, h: 80, controls: [], params: {} } }),

    /* ---------------- Power & modules ---------------- */
    C({ slug: 'lm7805', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/3-Terminal_regulator_7805_7905.jpg?width=800', imgCredit: 'Photo: 3-Terminal regulator 7805 7905.jpg · CC BY-SA 3.0 · Wikimedia Commons', name: 'LM7805 Voltage Regulator', cat: 'Power & Modules', aliases: ['7805', 'lm7805', 'voltage regulator'],
      voltage: 'In 7–25V → Out 5V', summary: 'Linear 5 V regulator: simple and rugged, but (Vin−5)·I of heat — heatsink or switch to a buck.',
      lead: 'The **LM7805** is a linear regulator that turns 7–25 V input into a clean 5 V output up to ~1–1.5 A. It throws away the difference as heat: P = (Vin − 5)·I, so 12 V in at 1 A means 7 W to dissipate.',
      how: 'A series pass transistor plus error amplifier holds OUT at 5 V (±4 %) from IN pin 1, GND/tab pin 2, OUT pin 3 (TO-220). Needs 0.33 µF in / 0.1 µF out ceramics near the pins; dropout ≈2 V at 1 A.',
      wiringNote: 'Tab is GND on 7805 (not always on other regulators!). Efficiency = 5/Vin; below ~7 V in it drops out of regulation.',
      pins: [['1','IN','power','Input 7–25 V',20,80],['2','GND','power','Ground (tab)',60,80],['3','OUT','power','Regulated 5 V out',100,80]],
      specs: [['Output','5 V ±4 %'],['Current','1–1.5 A'],['Input','7–25 V'],['Dropout','~2 V @ 1 A'],['Package','TO-220']],
      datasheet: { label: 'µA7805 / µA78xx Datasheet — TI SLVS056 Rev. P (PDF, verified)', url: 'https://www.ti.com/lit/ds/slvs056/slvs056.pdf' },
      sim: { behavior: 'regulator', w: 150, h: 110, controls: [
        { id: 'vin', label: 'Input voltage', min: 5, max: 24, def: 12, unit: 'V', step: 0.1 },
        { id: 'loadA', label: 'Load current', min: 0, max: 1.5, def: 0.5, unit: 'A', step: 0.05 }], params: { vin: 12, loadA: 0.5 } } }),

    C({ slug: 'cell-18650', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/18650_and_21700_lithium_ion_battery_cell.jpg?width=800', imgCredit: 'Photo: 18650 and 21700 lithium ion battery cell.jpg by Sevenethics · CC0 · Wikimedia Commons', name: '18650 Li-ion Cell', cat: 'Power & Modules', aliases: ['18650', 'li-ion', 'battery cell'],
      voltage: '3.7V nom · 4.2V max charge', summary: '3.7 V lithium cell, 2000–3500 mAh. Charge to 4.20 V max, never below ~2.5 V, protect or perish.',
      lead: 'The **18650** is an 18 × 65 mm lithium-ion cell: 3.7 V nominal, 4.20 V fully charged, ~2.5 V empty, and 2000–3500 mAh in genuine cells. It powers everything from laptops to flashlights and ESP32 field nodes.',
      how: 'Chemistry (NCA/NMC/LFP-cathode mixes) sets capacity vs drain: energy cells (NCR18650GA, 3500 mAh) vs power cells (INR18650-25R, 2500 mAh/20 A). Internal resistance 30–100 mΩ; coulomb counting tracks state of charge.',
      wiringNote: 'Charge CC-CV to 4.20 V at 0.2–0.5C with a proper charger (TP4056) and protection. Never short, puncture, or charge below 0 °C. "9900 mAh" marketplace cells are fake.',
      pins: [['+','Positive terminal','power','Flat top (button-top variants: raised nub)',170,45],['-','Negative terminal','power','Flat bottom, − wire',22,45]],
      specs: [['Nominal','3.7 V'],['Charge max','4.20 V'],['Cutoff','2.5–3.0 V'],['Capacity','2000–3500 mAh (genuine)'],['Size','Ø18 × 65 mm']],
      datasheet: { label: 'Panasonic NCR18650GA datasheet search', url: dk('NCR18650GA datasheet panasonic') },
      sim: { behavior: 'battery', w: 190, h: 90, controls: [
        { id: 'chargePct', label: 'Charge level', min: 0, max: 100, def: 80, unit: '%', step: 1 },
        { id: 'loadMa', label: 'Load', min: 0, max: 3000, def: 250, unit: 'mA', step: 10 }], params: { chargePct: 80, loadMa: 250 } } }),

    C({ slug: 'tp4056', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/TP4056_board_P1089956.jpg?width=800', imgCredit: 'Photo: TP4056 board P1089956.jpg by -stk · CC BY-SA 4.0 · Wikimedia Commons', name: 'TP4056 Charger Module', cat: 'Power & Modules', aliases: ['tp4056', 'li-ion charger'],
      voltage: 'In 5V USB → 4.2V CC-CV', summary: '1 A linear Li-ion charger + DW01A protection module: Rprog sets current, CHRG/STDBY pins drive LEDs.',
      lead: 'The **TP4056** module charges a single Li-ion cell from 5 V USB: constant-current up to ~1 A, then constant-voltage at 4.20 V, with termination at C/10. Modules add DW01A protection FETs on the OUT terminals.',
      how: 'Charge current I ≈ 1200/Rprog(kΩ) mA (1 kΩ ≈ 1 A). Pins: TEMP, PROG, GND, VCC, BAT, STDBY (green, done), CHRG (red, charging, open-drain), CE. Trickle below 2.95 V, recharge at ~4.05 V.',
      wiringNote: 'Load on OUT± while charging can starve termination (system current ≤ charge current). Load on BAT± bypasses protection — use a power-path charger for charge-and-run designs.',
      pins: [['IN+','IN+','power','USB input + (5 V)',23,25],['IN-','IN-','power','USB input ground',23,97],['B+','B+','power','Battery + (protected side)',167,49],['B-','B-','power','Battery -',167,73],['OUT+','OUT+','power','Protected output +',167,25],['OUT-','OUT-','power','Protected output ground',167,97]],
      specs: [['Input','4.0–8.0 V (5 V USB typ)'],['Charge','CC-CV 4.2 V ±1 %'],['Current','set by Rprog, ≤1 A'],['Protection','DW01A + FS8205 (module)']],
      datasheet: { label: 'TP4056 datasheet search', url: dk('TP4056 datasheet') },
      sim: { behavior: 'charger', w: 180, h: 122, controls: [
        { id: 'cellPct', label: 'Cell charge', min: 0, max: 100, def: 35, unit: '%', step: 1 },
        { id: 'inputV', label: 'USB input', min: 0, max: 8, def: 5, unit: 'V', step: 0.1 }], params: { cellPct: 35, inputV: 5 } } }),

    C({ slug: 'lm2596-module', name: 'LM2596 Buck Converter Module', cat: 'Power & Modules', aliases: ['lm2596', 'buck converter', 'step down'],
      voltage: 'In 4.5–35V → Out 1.25–30V adj', summary: 'The ubiquitous adjustable buck module: LM2596S + shielded 470 inductor + blue multi-turn pot — 3 A class step-down for pennies.',
      lead: 'The **LM2596 module** is the default hobby buck converter: an LM2596S TO-263 regulator, a square shielded 470-marked inductor (47 µH), two electrolytic capacitors (100 µF in, 220 µF out) and a blue 3296 multi-turn trim pot setting the output from ~1.25 V upward.',
      how: '150 kHz switching buck: input up to 35–40 V, output 1.25 V–input, 3 A continuous class (heatsink/derate above ~1.5 A without airflow). The pot sets the feedback divider — tweak it with output measured; input must exceed output by ~1.5 V drop-out.',
      wiringNote: 'IN+ to the higher rail, OUT+ is the regulated rail (NOT the input). Powering a load and turning the pot carelessly can overvoltage it — set voltage before connecting sensitive loads.',
      pins: [['IN+','IN+','power','Input + (4.5-35 V)',10,10],['IN-','IN-','power','Input ground',10,88],['OUT+','OUT+','power','Regulated output +',190,10],['OUT-','OUT-','power','Output ground',190,88]],
      specs: [['Topology','Buck (step-down), 150 kHz'],['Input','4.5–35 V (40 V abs max)'],['Output','1.25 V – Vin, adjustable'],['Current','3 A class (derate >1.5 A)'],['Inductor','470 = 47 µH shielded']],
      datasheet: { label: 'LM2596 datasheet search', url: dk('LM2596 adjustable buck converter datasheet') },
      sim: { behavior: 'buck', w: 200, h: 98, controls: [{ id: 'voutSet', label: 'Output trim', min: 1.25, max: 30, def: 5, unit: 'V', step: 0.05 }], params: { voutSet: 5, vinMin: 4.5, dropout: 1.5, voutMin: 1.25, voutMax: 35, eff: 0.92 } } }),

    C({ slug: 'solar-panel', name: 'Solar Panel (Hobby)', cat: 'Power & Modules', aliases: ['solar panel', 'solar cell', 'photovoltaic'],
      voltage: 'Voc ~6V class · 0.5–2W hobby sizes', summary: 'Polycrystalline hobby panel: dark-blue cell grid in a silver frame, red/black leads — the classic way to trickle-charge a battery outdoors.',
      lead: 'A hobby **solar panel** strings polycrystalline cells in series behind epoxy/glass: a 5–6 V nominal panel delivers roughly its rated watts at full sun into a matching load, less everywhere else. Output is unregulated — always pair with a charge controller (e.g. TP4056-class) for batteries.',
      how: 'Each cell makes ~0.5 V; series strings set the panel voltage (6 V, 12 V, 18 V classes). Current scales with irradiance: rated watts are at 1000 W/m² STC. Partial shade kills a whole substring — bypass diodes matter on big panels.',
      wiringNote: 'Red lead = +, black = −. Never short through a thin wire in sun (it still delivers its Isc). For Li-ion charging use a proper solar charge controller, not a bare TP4056 unless Vin is clamped.',
      pins: [['+','+ (red)','power','Positive lead',84,152],['-','− (black)','power','Negative lead',136,152]],
      specs: [['Cells','Polycrystalline, series string'],['Output','~5–18 V class by size'],['Power','0.5–2 W hobby sizes'],['Frame','Epoxy/silver border, red/black leads']],
      datasheet: { label: 'Solar panel module search', url: dk('hobby solar panel module specification') },
      sim: { behavior: 'none', w: 220, h: 160, controls: [], params: {} } }),

    C({ slug: 'hc-05', name: 'HC-05 Bluetooth Module', cat: 'Power & Modules', aliases: ['hc-05', 'hc05', 'bluetooth spp'],
      voltage: '3.6–6V in · 3.3V logic', summary: 'Classic Bluetooth 2.0 SPP module (NOT BLE): UART bridge, AT-configurable master/slave.',
      lead: 'The **HC-05** is a Bluetooth 2.0+EDR Serial Port Profile module — a wireless UART cable replacement. It is classic Bluetooth, not BLE (that is HM-10); phones almost universally support SPP on Android, iOS is restricted.',
      how: 'Default 9600 baud 8N1; KEY high at boot enters AT mode at 38400 (AT+NAME/ROLE/UART…). Module core logic is 3.3 V; breakouts add a regulator so VCC accepts 3.6–6 V but TX→RX lines still need care from 5 V MCUs.',
      wiringNote: 'TXD→MCU RX, RXD←MCU TX (divide 5 V down). STATE pin reports connection. Role changes persist in NVRAM.',
      pins: [['STATE','STATE','digital','Connection state output',32,217],['RXD','RXD','uart','Module RX (3.3 V! divide 5 V TX)',49,217],['TXD','TXD','uart','Module TX to MCU RX',66,217],['GND','GND','power','Ground',83,217],['VCC','VCC (+5V)','power','3.6-6 V (breakout regulator)',100,217],['KEY','KEY (EN)','digital','AT-mode strap (high at boot)',117,217]],
      specs: [['Bluetooth','2.0+EDR SPP (Class 2, ~10 m)'],['Default baud','9600'],['AT baud','38400'],['Logic','3.3 V']],
      datasheet: { label: 'HC-05 datasheet search', url: dk('HC-05 bluetooth module datasheet') },
      sim: { behavior: 'bluetooth', w: 148, h: 224, controls: [
        { id: 'connected', label: 'Phone connected', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'baud', label: 'Baud', min: 9600, max: 115200, def: 9600, unit: '', step: 9600 }], params: { connected: 0, baud: 9600 } } }),

    C({ slug: 'hc-06', name: 'HC-06 Bluetooth Module', cat: 'Power & Modules', aliases: ['hc-06', 'hc06', 'bluetooth slave'],
      voltage: '3.6–6V in · 3.3V logic', summary: 'Slave-only Bluetooth 2.0 SPP module: fixed role, 4 pins (VCC/TXD/RXD/GND), no KEY button or STATE pin — the simple HC-05 sibling.',
      lead: 'The **HC-06** is the slave-only sibling of the HC-05: a Bluetooth 2.0+EDR SPP UART bridge with a fixed slave role and just four pins. No master mode, no KEY/AT-mode button, no STATE pin.',
      how: 'Default 9600 baud 8N1 (AT-configurable slave parameters). Core logic is 3.3 V; breakouts add a regulator so VCC accepts 3.6–6 V, but RXD still needs 3.3 V (divide 5 V logic down).',
      wiringNote: 'TXD→MCU RX, RXD←MCU TX (divide 5 V down), VCC/GND. If you need master mode or a connection-state pin, use the HC-05.',
      pins: [['VCC','VCC','power','3.6–6 V (breakout)',44,183],['TXD','TXD','uart','Module TX → MCU RX',61,183],['RXD','RXD','uart','Module RX ← MCU TX (3.3 V!)',78,183],['GND','GND','power','Ground',95,183]],
      specs: [['Bluetooth','2.0+EDR SPP slave only'],['Default baud','9600'],['Pins','4 (no KEY/STATE)'],['Logic','3.3 V']],
      datasheet: { label: 'HC-06 bluetooth module datasheet search', url: dk('HC-06 bluetooth module datasheet') },
      sim: { behavior: 'bluetooth', w: 130, h: 190, controls: [
        { id: 'connected', label: 'Phone connected', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' },
        { id: 'baud', label: 'Baud', min: 9600, max: 115200, def: 9600, unit: '', step: 9600 }], params: { connected: 0, baud: 9600 } } }),

    C({ slug: 'esp-01', name: 'ESP8266 ESP-01 Module', cat: 'Microcontrollers', aliases: ['esp-01', 'esp8266-01', 'esp01'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'The original ESP8266 module: bare ESP8266EX + flash + PCB antenna on a 2×4 DIP, 8 pins, no USB/regulator — program via external FTDI.',
      lead: 'The **ESP-01** is the bare-bones ESP8266EX module: exposed QFN chip, SPI flash, silver 26 MHz crystal and a gold PCB monopole antenna on a 2×4 DIP footprint. There is no USB, no regulator and no buttons — an external 3.3 V supply and FTDI adapter do the rest.',
      how: 'ESP8266EX (Tensilica LX106 @ 80/160 MHz) with 512 KB–4 MB flash (variant-dependent). GPIO0 LOW at boot enters UART download mode; CH_PD/EN must be HIGH to run. 8 castellated/DIP pins break out TXD/RXD plus GPIO0/GPIO2.',
      wiringNote: 'Feed clean 3.3 V (≥300 mA peaks), EN and RST HIGH to run, GPIO0 HIGH for normal boot / LOW with reset pulse for flashing. Verify pin 1 (GND) silk — clones vary in row order.',
      pins: [['GND','GND','power','Ground (pin 1)',48,178],['GPIO2','GPIO2','digital','GPIO2 (boot strap, UART TX debug)',66,178],['CH_PD','CH_PD (EN)','digital','Chip enable (HIGH = run)',84,178],['RXD','RXD','uart','UART0 RX',102,178],['GPIO0','GPIO0','digital','Boot mode strap (LOW = download)',48,162],['RST','RST','digital','Reset (active-low)',66,162],['VCC','VCC','power','3.3 V supply',84,162],['TXD','TXD','uart','UART0 TX',102,162]],
      specs: [['SoC','ESP8266EX LX106 @ 80/160 MHz'],['Flash','1 MB typical (512 KB–4 MB variants)'],['GPIO broken out','8 pins (2×4 DIP)'],['Radio','Wi-Fi 802.11 b/g/n, PCB monopole antenna'],['Supply','3.0–3.6 V (3.3 V nominal)']],
      datasheet: { label: 'ESP8266EX Datasheet — Espressif (PDF, verified)', url: 'https://www.espressif.com/sites/default/files/documentation/0a-esp8266ex_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 150, h: 190, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'teensy-40', name: 'Teensy 4.0', cat: 'Microcontrollers', aliases: ['teensy', 'teensy 4', 'imxrt1062'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'NXP i.MX RT1062 @ 600 MHz (Cortex-M7) on a 35×18 mm board: 24 GPIO holes, Micro-B native USB, extreme speed for its size.',
      lead: 'The **Teensy 4.0** packs an NXP i.MX RT1062 (Arm Cortex-M7 at 600 MHz, with a second Cortex-M4 core) onto a postage-stamp board with 24 breadboard GPIO holes and native USB. It is roughly 8× faster than a Teensy 3.x / 30× an Uno.',
      how: 'IMXRT1062: 1 MB flash, 512 KB tightly-coupled SRAM (+512 KB flex), 31 PWM channels, USB device + host, CAN FD, Ethernet MAC (needs magnetics), I2S audio. Pins are 3.3 V only on 4.x (NOT 5 V tolerant) — Teensy 3.2 was 5 V tolerant, 4.x is not.',
      wiringNote: 'Never put 5 V on any Teensy 4.x pin. The program button at the far end + Teensy Loader software handle flashing; pin 13 has the orange onboard LED.',
      pins: [['GND','G','power','Ground',8,29],['0','0','digital','GPIO0',8,42],['1','1','digital','GPIO1',8,56],['2','2','digital','GPIO2',8,69],['3','3','digital','GPIO3',8,83],['4','4','digital','GPIO4',8,96],['5','5','digital','GPIO5',8,110],['6','6','digital','GPIO6',8,123],['7','7','digital','GPIO7',8,137],['8','8','digital','GPIO8',8,150],['9','9','digital','GPIO9',8,164],['10','10','digital','GPIO10',8,177],['23','23','digital','GPIO23',8,191],['VIN','VIN','power','Unregulated input (USB/power jack)',8,204],
        ['5V','5V','power','USB 5 V rail',132,29],['3V3','3V','power','3.3 V rail',132,42],['22','22','digital','GPIO22',132,56],['21','21','digital','GPIO21',132,69],['20','20','digital','GPIO20',132,83],['19','19','digital','GPIO19',132,96],['18','18 / SDA1','i2c','GPIO18 / I2C1 SDA',132,110],['17','17 / SCL1','i2c','GPIO17 / I2C1 SCL',132,123],['16','16','digital','GPIO16',132,137],['15','15','digital','GPIO15',132,150],['14','14','digital','GPIO14',132,164],['13','13 / LED','digital','GPIO13, onboard orange LED',132,177],['12','12','digital','GPIO12',132,191],['11','11','digital','GPIO11',132,204]],
      specs: [['MCU','NXP i.MX RT1062 (MIMXRT1062)'],['CPU','Arm Cortex-M7 @ 600 MHz'],['Flash / RAM','1 MB / 512 KB ITCM+512 KB Flex'],['GPIO','24 holes (0-23)'],['USB','Micro-B, native USB device + host'],['IO voltage','3.3 V — NOT 5 V tolerant (4.x)']],
      datasheet: { label: 'Teensy 4.0 documentation — PJRC', url: dk('Teensy 4.0 IMXRT1062 datasheet') },
      sim: { behavior: 'controller', w: 140, h: 220, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'gps-neo6m', name: 'GPS NEO-6M Module', cat: 'Power & Modules', aliases: ['neo-6m', 'gps', 'u-blox'],
      voltage: '3.3V core · breakout 3.3–5V · UART NMEA', summary: '50-channel GPS receiver streaming NMEA at 9600 baud. Needs sky view and an antenna.',
      lead: 'The **NEO-6M** is a u-blox GPS receiver: 50 channels, ~2.5 m CEP accuracy, streaming $GPGGA/$GPRMC NMEA sentences over UART at 9600 baud by default.',
      how: 'The chip tracks GPS L1 C/A signals down to −161 dBm; a ceramic patch antenna and backup battery (V_BCKP) speed time-to-first-fix. NEO-M9N upgrades to multi-GNSS 92 channels.',
      wiringNote: 'TX→MCU RX. No fix indoors/behind foil — test near a window. Baud/config persist via u-center (UBX-CFG) on supporting firmware.',
      pins: [['VCC','VCC','power','3.3-5 V supply',57,183],['RX','RX','uart','Module RX (connect to MCU TX)',82,183],['TX','TX','uart','Module TX (connect to MCU RX)',107,183],['GND','GND','power','Ground',132,183]],
      specs: [['Channels','50'],['Update','1 Hz (configurable)'],['Sensitivity','−161 dBm tracking'],['Accuracy','~2.5 m CEP'],['Interface','UART NMEA 9600']],
      datasheet: { label: 'u-blox NEO-6M datasheet search', url: dk('NEO-6M u-blox datasheet') },
      sim: { behavior: 'gps', w: 190, h: 190, controls: [
        { id: 'lat', label: 'Latitude', min: -90, max: 90, def: 51.5, unit: '°', step: 0.0001 },
        { id: 'lon', label: 'Longitude', min: -180, max: 180, def: 0, unit: '°', step: 0.0001 },
        { id: 'sats', label: 'Satellites tracked', min: 0, max: 20, def: 9, unit: '', step: 1 }], params: { lat: 51.5, lon: 0, sats: 9 } } }),

    C({ slug: 'rfid-rc522', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/RFID-RC522_photo.jpg?width=800', imgCredit: 'Photo: RFID-RC522 photo.jpg by Giacomo Alessandroni · CC BY-SA 4.0 · Wikimedia Commons', name: 'RC522 RFID Module', cat: 'Power & Modules', aliases: ['rc522', 'rfid', 'mfrc522', 'nfc'],
      voltage: '3.3V ONLY · SPI', summary: '13.56 MHz MIFARE reader (NXP MFRC522). 3.3 V only — a 5 V pin will kill it.',
      lead: 'The **RC522** reads and writes 13.56 MHz ISO 14443-A cards (MIFARE Classic/Ultralight, NTAG) over SPI by default. Read range with the PCB antenna is a few centimetres.',
      how: 'The MFRC522 generates the RF field, modulates for transmit, and demodulates responses; the host MCU drives registers over SPI (also I2C/UART modes). IRQ signals card presence; crypto in Classic cards stops at Crypto1 weaknesses — fine for hobby locks.',
      wiringNote: '**3.3 V only, not 5 V tolerant** — power and logic. SDA pin on the module = SS/CS. Antenna keep-out: no metal behind the board.',
      pins: [['SDA','SDA (SS)','spi','SPI chip select',23,9],['SCK','SCK','spi','SPI clock',38,9],['MOSI','MOSI','spi','SPI MOSI',53,9],['MISO','MISO','spi','SPI MISO',68,9],['IRQ','IRQ','digital','Interrupt (optional)',83,9],['GND','GND','power','Ground',98,9],['RST','RST','digital','Reset (active-low)',113,9],['3V3','3.3V','power','3.3 V supply ONLY',128,9]],
      specs: [['Frequency','13.56 MHz'],['Standards','ISO 14443 A'],['Interface','SPI default (I2C/UART selectable)'],['Range','~3–10 cm']],
      datasheet: { label: 'MFRC522 Datasheet — NXP (PDF)', url: dk('MFRC522 NXP datasheet') },
      sim: { behavior: 'rfid', w: 150, h: 220, controls: [
        { id: 'cardPresent', label: 'Card presented', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { cardPresent: 0 } } }),

    C({ slug: 'ds3231', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/DS3231_based_RTC_module.jpg?width=800', imgCredit: 'Photo: DS3231 based RTC module.jpg by Suyash.dwivedi · CC BY-SA 4.0 · Wikimedia Commons', name: 'DS3231 RTC Module', cat: 'Power & Modules', aliases: ['ds3231', 'rtc', 'real time clock'],
      voltage: '2.3–5.5V · I2C 0x68', summary: 'Temperature-compensated real-time clock (±2 ppm): coin-cell backed, I2C, alarm + 1 Hz output.',
      lead: 'The **DS3231** is a precision real-time clock with an internal temperature-compensated crystal (±2 ppm ≈ ±1 minute/year), buffered I2C time registers, an alarm and a CR2032 backup that keeps time through outages.',
      how: 'Time/date live in BCD registers 00h–12h at I2C 0x68. The TCXO trims against temperature; aging offset register fine-tunes frequency. SQW/INT pin outputs 1 Hz, alarm interrupt, or square waves.',
      wiringNote: 'ZS-042 modules fit a charging diode next to the CR2032 (non-rechargeable!) — remove the diode or fit LIR2032. Pull-ups 4.7 kΩ.',
      pins: [['32K','32K','signal','32.768 kHz output',8,30],['SQW','SQW','signal','Square-wave / alarm output',8,43],['SCL','SCL','i2c','I2C clock',8,56],['SDA','SDA','i2c','I2C data',8,69],['VCC','VCC','power','2.3-5.5 V supply',8,82],['GND','GND','power','Ground',8,95]],
      specs: [['Accuracy','±2 ppm (−40…+85 °C)'],['Address','I2C 0x68'],['Backup','CR2032 (VBAT)'],['Outputs','1 Hz, alarms, 32 kHz']],
      datasheet: { label: 'DS3231 Datasheet — ADI (PDF)', url: dk('DS3231 Maxim datasheet') },
      sim: { behavior: 'rtc', w: 200, h: 128, controls: [
        { id: 'fastDays', label: 'Clock drift demo: days simulated', min: 0, max: 365, def: 30, unit: 'days', step: 1 }], params: { fastDays: 30 } } }),

    C({ slug: 'lm358', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/LM358_low-cost_op_amp.jpg?width=800', imgCredit: 'Photo: LM358 low-cost op amp.jpg by Retired electrician · CC0 · Wikimedia Commons', name: 'LM358 Dual Op-Amp', cat: 'Passive Components', aliases: ['lm358', 'op-amp', 'opamp'],
      voltage: '3–32V single supply (or ±1.5–16V)', summary: 'Dual general-purpose op-amp that works on a single 5 V rail — follower, amplifier, comparator-ish.',
      lead: 'The **LM358** is a dual operational amplifier designed for single-supply operation: it accepts inputs at ground level and drives its output to within ~1.5 V of the positive rail.',
      how: 'Each channel is a differential amplifier with huge open-loop gain (~100 dB). With negative feedback the gain becomes the resistor ratio — follower (×1), non-inverting 1+Rf/R1, or inverting −Rf/R1. The output cannot reach the top rail: on 5 V it saturates near 3.5 V.',
      wiringNote: 'Single supply: pin 8 → +5 V, pin 4 → GND. Unused half: wire as a follower to GND — never leave inputs floating.',
      pins: [['1','OUT1','analog-out','Channel A output',0,28],['2','IN1−','analog-in','Channel A inverting input',0,60],['3','IN1+','analog-in','Channel A non-inverting input',0,92],['4','GND (VEE)','power','Ground / negative rail',0,124],
        ['5','IN2+','analog-in','Channel B non-inverting input',170,124],['6','IN2−','analog-in','Channel B inverting input',170,92],['7','OUT2','analog-out','Channel B output',170,60],['8','VCC','power','Positive supply 3–32 V',170,28]],
      specs: [['Channels','2 (dual)'],['Supply','3–32 V single'],['GBW','~1 MHz'],['Slew','0.3 V/µs'],['Output swing','0 V … VCC−1.5 V'],['Package','DIP-8 / SOIC-8']],
      datasheet: { label: 'LM358 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/lm358.pdf' },
      sim: { behavior: 'opamp', w: 170, h: 150, controls: [], params: { gain: 100000, headroom: 1.5 } } }),

    C({ slug: 'lm393', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/DOV-1X_-_National_Semiconductor_LM393N_on_printed_circuit_board-9800.jpg?width=800', imgCredit: 'Photo: DOV-1X - National Semiconductor LM393N on printed circuit board-9800.jpg by Raimond Spekking · CC BY-SA 4.0 · Wikimedia Commons', name: 'LM393 Comparator', cat: 'Passive Components', aliases: ['lm393', 'comparator'],
      voltage: '2–36V · open-collector out', summary: 'Dual comparator with open-collector outputs: it can only pull DOWN — add a pull-up resistor to read HIGH.',
      lead: 'The **LM393** is a dual voltage comparator: each channel compares two inputs and yanks its output transistor on or off. The output is open-collector — it sinks current to ground or lets go high-impedance.',
      how: 'If IN+ > IN− the output transistor is off and an external pull-up resistor holds the line high; if IN+ < IN− it conducts and pulls the line low. Without a pull-up the "high" state floats — the classic LM393 trap, faithfully simulated.',
      wiringNote: 'Wire a 1–10 kΩ pull-up from OUT to VCC. Pinout matches the LM358 (DIP-8 pin-compatible swap).',
      pins: [['1','OUT1','digital','Channel A open-collector output',0,28],['2','IN1−','analog-in','Channel A inverting input',0,60],['3','IN1+','analog-in','Channel A non-inverting input',0,92],['4','GND','power','Ground',0,124],
        ['5','IN2+','analog-in','Channel B non-inverting input',170,124],['6','IN2−','analog-in','Channel B inverting input',170,92],['7','OUT2','digital','Channel B open-collector output',170,60],['8','VCC','power','Supply 2–36 V',170,28]],
      specs: [['Channels','2 (dual)'],['Output','Open-collector sink'],['Supply','2–36 V single'],['Hysteresis','None (add feedback R)'],['Package','DIP-8 / SOIC-8']],
      datasheet: { label: 'LM393 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/lm393.pdf' },
      sim: { behavior: 'comparator', w: 170, h: 150, controls: [], params: { onOhms: 150 } } }),

    C({ slug: 'uln2003', name: 'ULN2003 Darlington Array', cat: 'Passive Components', aliases: ['uln2003', 'uln2003a', 'darlington array', 'relay driver ic'],
      voltage: 'Inputs 5V logic · outputs 50V/500mA', summary: 'Seven Darlington NPN drivers with built-in flyback diodes: one GPIO sinks a relay, motor or lamp per channel.',
      lead: 'The **ULN2003** packs seven Darlington transistor pairs with common-cathode clamp diodes — the classic bridge between a 5 V logic pin and seven inductive loads (the board inside every 28BYJ-48 kit).',
      how: 'Each channel is a Darlington pair with a 2.7 kΩ series base resistor and a 7.2 kΩ base-emitter bleed: ~3.5 mA in for ~500 mA sunk, saturation drop ~1 V. COM ties to the load positive rail so the internal diodes eat flyback spikes — no external diode needed.',
      wiringNote: 'COM must go to +load voltage (not logic VCC) or the clamp diodes do nothing. Inputs tolerate direct 5 V drive (internal resistor); at 3.3 V drive current roughly halves.',
      pins: [['1','IN1','digital','Input 1 (2.7 kΩ base resistor inside)',0,24],['2','IN2','digital','Input 2',0,41],['3','IN3','digital','Input 3',0,58],['4','IN4','digital','Input 4',0,75],['5','IN5','digital','Input 5',0,92],['6','IN6','digital','Input 6',0,109],['7','IN7','digital','Input 7',0,126],['8','GND','power','Ground (emitters)',0,143],
        ['9','COM','power','Common diode cathode → +load rail',136,143],['10','OUT7','digital','Darlington output 7 (500 mA sink)',136,126],['11','OUT6','digital','Darlington output 6',136,109],['12','OUT5','digital','Darlington output 5',136,92],['13','OUT4','digital','Darlington output 4',136,75],['14','OUT3','digital','Darlington output 3',136,58],['15','OUT2','digital','Darlington output 2',136,41],['16','OUT1','digital','Darlington output 1',136,24]],
      specs: [['Device','ULN2003A'],['Channels','7 Darlington NPN'],['VCE(max)','50 V'],['Current','500 mA/ch'],['Clamp diodes','Common COM'],['Package','DIP-16 / SOIC-16']],
      datasheet: { label: 'ULN2003A Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/uln2003a.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'uln2803', name: 'ULN2803 Darlington Array', cat: 'Passive Components', aliases: ['uln2803', 'uln2803a', 'darlington array 8'],
      voltage: 'Inputs 5V logic · outputs 50V/500mA', summary: 'Eight-channel sibling of the ULN2003: seven loads become eight, same flyback-diode trick.',
      lead: 'The **ULN2803** is the eight-channel version of the ULN2003 Darlington array — seven becomes eight in a DIP-18, for driving eight relays, lamps or stepper phases from logic pins.',
      how: 'Identical Darlington channels with internal 2.7 kΩ base resistors and a common COM clamp cathode. Drive one input with ~3.5 mA to sink up to 500 mA; all eight channels on at once is a thermal problem long before it is an electrical one.',
      wiringNote: 'COM to the positive load rail. 3.3 V logic still works but saturation current per channel drops — check Vil against the datasheet, not habit.',
      pins: [['1','IN1','digital','Input 1 (2.7 kΩ base resistor inside)',0,24],['2','IN2','digital','Input 2',0,41],['3','IN3','digital','Input 3',0,58],['4','IN4','digital','Input 4',0,75],['5','IN5','digital','Input 5',0,92],['6','IN6','digital','Input 6',0,109],['7','IN7','digital','Input 7',0,126],['8','IN8','digital','Input 8',0,143],['9','GND','power','Ground (emitters)',0,160],
        ['10','COM','power','Common diode cathode → +load rail',136,160],['11','OUT8','digital','Darlington output 8 (500 mA sink)',136,143],['12','OUT7','digital','Darlington output 7',136,126],['13','OUT6','digital','Darlington output 6',136,109],['14','OUT5','digital','Darlington output 5',136,92],['15','OUT4','digital','Darlington output 4',136,75],['16','OUT3','digital','Darlington output 3',136,58],['17','OUT2','digital','Darlington output 2',136,41],['18','OUT1','digital','Darlington output 1',136,24]],
      specs: [['Device','ULN2803A'],['Channels','8 Darlington NPN'],['VCE(max)','50 V'],['Current','500 mA/ch'],['Clamp diodes','Common COM'],['Package','DIP-18 / SOIC-18']],
      datasheet: { label: 'ULN2803A Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/uln2803a.pdf' },
      sim: { behavior: 'none', w: 136, h: 176, controls: [], params: {} } }),

    C({ slug: 'pcf8574', name: 'PCF8574 I2C Expander IC', cat: 'Passive Components', aliases: ['pcf8574 chip', 'pcf8574 dip', 'i2c io expander ic'],
      voltage: '2.5-6.0V · I2C 100kHz max', summary: 'The bare DIP-16 version of the I2C port expander: eight quasi-bidirectional pins behind a 100kHz two-wire bus.',
      lead: 'The **PCF8574** is TI’s 8-bit I2C GPIO expander in DIP-16/SOIC-16: three address pins (A0-A2) set one of eight bus addresses, and P0-P7 act as quasi-bidirectional inputs/outputs behind SCL/SDA, with an open-drain INT line that flags input changes.',
      how: 'Write a byte to drive the pins low — they sink up to 25 mA each, 100 mA total through VCC/GND; read a byte to sample them. The trap: pins source almost nothing — the static high-side pull-up is only ~310 µA typical — so drive LEDs as sinks (anode to VCC, cathode to Pn), never as sources.',
      wiringNote: 'Address is 0100 A2 A1 A0 (0x20-0x27). INT is open-drain and needs a pull-up to VCC; A0-A2 tie straight to VCC/GND and must not change mid-frame. Fast-mode 400kHz is NOT specified for this part — 100kHz standard mode only (that is the PCA8574).',
      pins: [['1', 'A0', 'digital', 'Address bit 0 (tie VCC/GND)', 0, 24], ['2', 'A1', 'digital', 'Address bit 1', 0, 41], ['3', 'A2', 'digital', 'Address bit 2', 0, 58], ['4', 'P0', 'digital', 'I/O pin 0 (quasi-bidirectional)', 0, 75], ['5', 'P1', 'digital', 'I/O pin 1', 0, 92], ['6', 'P2', 'digital', 'I/O pin 2', 0, 109], ['7', 'P3', 'digital', 'I/O pin 3', 0, 126], ['8', 'GND', 'power', 'Ground (VSS)', 0, 143],
        ['9', 'P4', 'digital', 'I/O pin 4', 136, 143], ['10', 'P5', 'digital', 'I/O pin 5', 136, 126], ['11', 'P6', 'digital', 'I/O pin 6', 136, 109], ['12', 'P7', 'digital', 'I/O pin 7', 136, 92], ['13', 'INT', 'digital', 'Interrupt out, open-drain (pull-up required)', 136, 75], ['14', 'SCL', 'clock', 'I2C clock in, 100kHz max', 136, 58], ['15', 'SDA', 'signal', 'I2C data, open-drain', 136, 41], ['16', 'VCC', 'power', 'Supply 2.5-6.0V', 136, 24]],
      specs: [['Device', 'PCF8574'], ['I2C address', '0x20-0x27 (0100A2A1A0)'], ['Supply', '2.5-6.0V'], ['Bus', '100kHz standard mode max'], ['Pin sink', '25mA/pin, 100mA total'], ['Pin source', '~310µA typ (quasi-bidirectional)'], ['Packages', 'DIP-16 / SOIC-16 / TSSOP-20 / VQFN']],
      datasheet: { label: 'PCF8574 Datasheet — TI SCPS068K (PDF)', url: 'https://www.ti.com/lit/ds/symlink/pcf8574.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'pcf8574a', name: 'PCF8574A I2C Expander IC', cat: 'Passive Components', aliases: ['pcf8574a chip', 'pcf8574a dip', 'i2c io expander a'],
      voltage: '2.5-6.0V · I2C 100kHz max', summary: 'Same expander, different fixed address bits (0111): ends up at 0x38-0x3F so a PCF8574 and a PCF8574A share one bus.',
      lead: 'The **PCF8574A** is functionally identical to the PCF8574 — same DIP-16/SOIC-16 pinout, same quasi-bidirectional P0-P7, same open-drain INT — except the fixed address bits are 0111 instead of 0100, moving its range to 0x38-0x3F.',
      how: 'That single difference is the point: one PCF8574 (0x20-0x27) plus one PCF8574A (0x38-0x3F) on the same SCL/SDA pair gives 16 expander addresses without any address-strapping tricks. The source-current trap is identical — ~310 µA typical pull-up, drive loads as sinks.',
      wiringNote: 'Address is 0111 A2 A1 A0 (0x38-0x3F). Everything else matches the PCF8574: 100kHz max, 25mA/pin sink (100mA total), INT needs a pull-up.',
      pins: [['1', 'A0', 'digital', 'Address bit 0 (tie VCC/GND)', 0, 24], ['2', 'A1', 'digital', 'Address bit 1', 0, 41], ['3', 'A2', 'digital', 'Address bit 2', 0, 58], ['4', 'P0', 'digital', 'I/O pin 0 (quasi-bidirectional)', 0, 75], ['5', 'P1', 'digital', 'I/O pin 1', 0, 92], ['6', 'P2', 'digital', 'I/O pin 2', 0, 109], ['7', 'P3', 'digital', 'I/O pin 3', 0, 126], ['8', 'GND', 'power', 'Ground (VSS)', 0, 143],
        ['9', 'P4', 'digital', 'I/O pin 4', 136, 143], ['10', 'P5', 'digital', 'I/O pin 5', 136, 126], ['11', 'P6', 'digital', 'I/O pin 6', 136, 109], ['12', 'P7', 'digital', 'I/O pin 7', 136, 92], ['13', 'INT', 'digital', 'Interrupt out, open-drain (pull-up required)', 136, 75], ['14', 'SCL', 'clock', 'I2C clock in, 100kHz max', 136, 58], ['15', 'SDA', 'signal', 'I2C data, open-drain', 136, 41], ['16', 'VCC', 'power', 'Supply 2.5-6.0V', 136, 24]],
      specs: [['Device', 'PCF8574A'], ['I2C address', '0x38-0x3F (0111A2A1A0)'], ['Supply', '2.5-6.0V'], ['Bus', '100kHz standard mode max'], ['Pin sink', '25mA/pin, 100mA total'], ['Pin source', '~310µA typ (quasi-bidirectional)'], ['Packages', 'DIP-16 / SOIC-16 / TSSOP-20 / VQFN']],
      datasheet: { label: 'PCF8574A Datasheet — TI SCPS069H (PDF)', url: 'https://www.ti.com/lit/ds/symlink/pcf8574a.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'max232', name: 'MAX232 RS-232 Level Shifter IC', cat: 'Passive Components', aliases: ['max232 chip', 'rs232 transceiver ic', 'max232 dip'],
      voltage: 'VCC 4.5-5.5V · charge-pump RS-232 levels', summary: 'The classic dual RS-232 driver/receiver: a charge pump makes the RS-232 voltages from a single 5V rail.',
      lead: 'The **MAX232** bridges 5V logic and RS-232 voltage levels: two drivers convert TTL/CMOS to RS-232, two receivers convert back, and an on-chip charge pump generates the positive and negative RS-232 rails from the single 5V supply.',
      how: 'Four 1 µF capacitors run the pump (C1 on pins 1-3, C2 on pins 4-5, storage caps on VS+ pin 2 and VS- pin 6) — guides saying 0.1 µF belong to the MAX202 upgrade, not this part. Data rate tops out at 120 kbit/s; supply current is ~8 mA typical.',
      wiringNote: 'VS+ (pin 2) and VS- (pin 6) are pump outputs for storage capacitors only — never use them as power rails. TI names them VS+/VS-; other makers print V+/V- for the same pins.',
      pins: [['1', 'C1+', 'signal', 'Charge-pump capacitor C1 + lead', 0, 24], ['2', 'VS+', 'power', 'Pump + output — storage cap only (abs max 15V)', 0, 41], ['3', 'C1-', 'signal', 'Charge-pump capacitor C1 − lead', 0, 58], ['4', 'C2+', 'signal', 'Charge-pump capacitor C2 + lead', 0, 75], ['5', 'C2-', 'signal', 'Charge-pump capacitor C2 − lead', 0, 92], ['6', 'VS-', 'power', 'Pump − output — storage cap only (abs min −15V)', 0, 109], ['7', 'T2OUT', 'signal', 'RS-232 out, driver 2', 0, 126], ['8', 'R2IN', 'signal', 'RS-232 in, receiver 2 (±30V tolerant)', 0, 143],
        ['9', 'R2OUT', 'digital', 'Logic out, receiver 2 → UART', 136, 143], ['10', 'T2IN', 'digital', 'Logic in, driver 2 ← UART', 136, 126], ['11', 'T1IN', 'digital', 'Logic in, driver 1 ← UART', 136, 109], ['12', 'R1OUT', 'digital', 'Logic out, receiver 1 → UART', 136, 92], ['13', 'R1IN', 'signal', 'RS-232 in, receiver 1', 136, 75], ['14', 'T1OUT', 'signal', 'RS-232 out, driver 1', 136, 58], ['15', 'GND', 'power', 'Ground', 136, 41], ['16', 'VCC', 'power', 'Supply 4.5-5.5V (nom 5V)', 136, 24]],
      specs: [['Device', 'MAX232'], ['Drivers/receivers', '2 + 2'], ['Supply', '4.5-5.5V'], ['Data rate', '120 kbit/s max'], ['Charge pump', '4 × 1µF capacitors'], ['Supply current', '8mA typ'], ['Package', 'DIP-16 / SOIC-16 class']],
      datasheet: { label: 'MAX232 Datasheet — TI SLLS047N (PDF)', url: 'https://www.ti.com/lit/ds/symlink/max232.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'max17048', name: 'MAX17048 Fuel Gauge IC', cat: 'Passive Components', aliases: ['max17048', 'modelgauge', 'fuel gauge ic'],
      voltage: 'VDD 2.5-4.5V · I2C 0x36', summary: 'Maxim ModelGauge: state-of-charge from cell voltage and a learned model — no current-sense resistor — in a 2×2mm TDFN-8.',
      lead: 'The **MAX17048** is a single-cell ModelGauge fuel gauge: it measures cell voltage through VDD (2.5-5V measurement range on the 1-cell part), tracks state of charge in the SOC register (1%/256 LSB) without a shunt resistor, and reports over I2C at address 0x36.',
      how: 'VCELL (reg 0x02, 78.125 µV/cell LSB) updates every 250 ms active / 45 s in hibernate; SOC (0x04) first validates about 1 s after power-on; CRATE (0x16) reports approximate SOC rate at 0.208%/hr per bit — explicitly not an ampere reading. Hibernate draws ~3 µA typical, active ~23 µA. The MAX17049 sibling senses two cells through CELL, which is not internally connected on the MAX17048.',
      wiringNote: 'There is no VIN pin — VDD is the supply (0.1 µF bypass to GND) and, on the 1-cell part, also the VCELL sense input to battery +. The exposed pad ties to GND. The datasheet text calls 0x6C/0x6D the address — those are 8-bit forms; use 7-bit 0x36.',
      pins: [['1', 'CTG', 'power', 'Ground (test pin — connect to GND)', 41, 38], ['2', 'CELL', 'analog-in', '2-cell sense on MAX17049; not internally connected on MAX17048', 41, 54], ['3', 'VDD', 'power', 'Supply 2.5-4.5V · VCELL sense on MAX17048 (0.1µF bypass)', 41, 70], ['4', 'GND', 'power', 'Ground to battery negative', 41, 86],
        ['5', 'ALRT', 'digital', 'Open-drain alert output, active-low', 118, 86], ['6', 'QSTRT', 'digital', 'Quick-start input (rising edge; tie GND if unused)', 118, 70], ['7', 'SCL', 'clock', 'I2C clock, 400kHz max', 118, 54], ['8', 'SDA', 'signal', 'I2C data, open-drain', 118, 38], ['EP', 'EP', 'power', 'Exposed pad (TDFN) — connect to GND', 80, 60]],
      specs: [['Device', 'MAX17048'], ['Package', 'TDFN-8 2×2mm + EP (also 8-bump WLP)'], ['I2C address', '0x36 (400kHz max)'], ['VDD range', '2.5-4.5V'], ['Quiescent', '3µA typ hibernate'], ['Key registers', 'VCELL 0x02 · SOC 0x04 · CRATE 0x16']],
      datasheet: { label: 'MAX17048/MAX17049 Datasheet — ADI Rev 7 (PDF)', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX17048-MAX17049.pdf' },
      sim: { behavior: 'none', w: 160, h: 120, controls: [], params: {} } }),

    C({ slug: 'dw01a', name: 'DW01A Battery Protection IC', cat: 'Passive Components', aliases: ['dw01a', 'li-ion protection ic', '18650 protection chip'],
      voltage: '1-cell Li-ion · SOT-23-6', summary: 'The SOT-23-6 protection brain on nearly every 18650 pack: over-charge, over-discharge and over-current detection driving external FETs.',
      lead: 'The **DW01A** is the single-cell lithium-ion protection IC found on countless battery packs: it watches the cell through the VM pin, and drives the charge and discharge MOSFET gates on OC and OD to cut the pack off on over-charge, over-discharge or over-current.',
      how: 'OD (pin 1) controls the discharge FET gate and OC (pin 3) the charge FET gate; VM (pin 2 — named CS in the datasheet absolute-maximum section and in common KiCad symbols) is the current-sense and charger-detect input. TD (pin 4) is a test pin that shortens the detection delay for factory test. VCC (pin 5) is fed from the cell through resistor R1.',
      wiringNote: 'Mind the pin-2 naming split: the datasheet pin table says VM, its abs-max section says CS — same pin, shown here as VM per the pin table. The IC detects and drives gates; pair it with external charge/discharge FETs to actually switch pack current.',
      pins: [['1', 'OD', 'digital', 'Discharge-control MOSFET gate', 41, 38], ['2', 'VM', 'analog-in', 'Current-sense / charger-detect input (a.k.a. CS)', 41, 55], ['3', 'OC', 'digital', 'Charge-control MOSFET gate', 41, 72],
        ['4', 'TD', 'digital', 'Test pin — shortens detection delay', 108, 72], ['5', 'VCC', 'power', 'Supply via resistor R1 from cell', 108, 55], ['6', 'GND', 'power', 'Ground', 108, 38]],
      specs: [['Device', 'DW01A'], ['Package', 'SOT-23-6'], ['Role', '1S Li-ion protection (OC/OD FET gates)'], ['Sense pin', 'VM (pin 2; a.k.a. CS)'], ['Supply', 'via R1 from cell to VCC']],
      datasheet: { label: 'DW01A Datasheet — PUOLOP Rev B (LCSC-hosted PDF)', url: 'https://www.lcsc.com/datasheet/C351410.pdf' },
      sim: { behavior: 'none', w: 150, h: 110, controls: [], params: {} } }),

    C({ slug: 'max485', name: 'MAX485 RS-485 Transceiver IC', cat: 'Passive Components', aliases: ['max485 chip', 'rs485 transceiver ic', 'max485 dip'],
      voltage: '5V supply (4.75-5.25V) · RS-485 A/B', summary: 'The half-duplex RS-485/RS-422 transceiver: one driver + one receiver, 2.5Mbps, 12kΩ receiver input for 32 units on the bus.',
      lead: 'The **MAX485** is the classic low-power RS-485/RS-422 transceiver in DIP-8/SOIC-8: a single driver (DI in, A/B out, enabled by DE) and a single receiver (A/B in, RO out, enabled by /RE active-low), running from a 5V supply at up to 2.5 Mbps.',
      how: 'Receiver threshold is ±200mV across a −7V to +12V common-mode range with 70mV hysteresis, and the 12kΩ receiver input allows 32 units on the bus. Two traps from the family datasheet title: despite “slew-rate-limited” in the family name, the MAX485 itself is the unlimited-slew 2.5Mbps part (the slew-limited siblings are MAX483/487 class), and it has NO shutdown mode — DE low only tri-states the driver while idle draw stays ~300µA typical.',
      wiringNote: '5V-only part: the 12V figure in the datasheet is an absolute-maximum stress rating, not an operating supply; 3.3V designs need a MAX3485-class part. The µMAX package (MAX485CUA) uses a different pinout — this entry is DIP-8/SOIC-8. Terminate the bus and fail-safe bias per RS-485 practice.',
      pins: [['1', 'RO', 'digital', 'Receiver output (A>B+200mV = high)', 0, 32], ['2', '/RE', 'digital', 'Receiver enable, active-low (RO Hi-Z when high)', 0, 60], ['3', 'DE', 'digital', 'Driver enable, active-high (A/B Hi-Z when low)', 0, 88], ['4', 'DI', 'digital', 'Driver input (DI high ⇒ A high, B low)', 0, 116],
        ['5', 'GND', 'power', 'Ground', 136, 116], ['6', 'A', 'signal', 'Non-inverting driver out / receiver in', 136, 88], ['7', 'B', 'signal', 'Inverting driver out / receiver in', 136, 60], ['8', 'VCC', 'power', 'Supply 4.75-5.25V', 136, 32]],
      specs: [['Device', 'MAX485'], ['Supply', '4.75-5.25V (5V nom)'], ['Data rate', '2.5 Mbps max (not slew-limited)'], ['Receiver threshold', '±200mV over −7..+12V CM'], ['Receiver input', '12kΩ (32 units max)'], ['Quiescent', '300µA typ (driver off) · 500µA (driving)'], ['Packages', 'DIP-8 / SOIC-8 (µMAX differs)']],
      datasheet: { label: 'MAX481-MAX491 Datasheet — ADI Rev 10 (PDF)', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX1487-MAX491.pdf' },
      sim: { behavior: 'none', w: 136, h: 126, controls: [], params: {} } }),

    C({ slug: 'bq24190', name: 'BQ24190 Battery Charger IC', cat: 'Passive Components', aliases: ['bq24190', 'bq24190 charger', 'ti single cell charger ic'],
      voltage: 'VBUS 3.9-17V · I2C 0x6B', summary: 'TI single-cell buck charger with USB BC1.2 detection and I2C control: 512-4544mA programmable charge in a 4×4mm VQFN-24.',
      lead: 'The **BQ24190** (datasheet SLUSAW5B) is TI single-cell switch-mode charger: 3.9-17V input operating range, USB D+/D− host/charging-port detection (BC1.2 including data contact detection), I2C control at address 0x6B, and register-programmable charge current.',
      how: 'Charge current is programmed over I2C REG02[7:2]: 512mA offset plus 64/128/256/512/1024/2048mA weights, giving 512-4544mA (register default 2048mA). STAT (pin 4) is open-drain: low = charging, high = charge complete or disabled, 1Hz blink = fault. ILIM (pin 10) caps input current with a resistor (I_INMAX = 1V/R × 530, minimum 500mA), TS1/TS2 supervise two NTC thermistors, and SW/BTST/REGN are the converter switching nodes with their bootstrap and bias capacitors.',
      wiringNote: 'Variant trap: on the bq24190 pin 2 = D+ and pin 3 = D−; PSEL/PG belong to the bq24192 sibling sharing those pins. The exposed pad solders to the board ground plane (star vias to PGND). VBUS needs 1µF close to pins 1/24; BAT needs 10µF close to pins 13/14.',
      pins: [['1', 'VBUS', 'power', 'Charger input 3.9-17V (pins 1+24 paralleled; 1µF to PGND)', 58, 56], ['2', 'D+', 'analog-in', 'USB data + — host/charging-port detection (BC1.2/DCD)', 58, 71], ['3', 'D−', 'analog-in', 'USB data − — host/charging-port detection', 58, 86], ['4', 'STAT', 'digital', 'Open-drain status: LOW charging · HIGH done · 1Hz blink = fault (10k pull-up)', 58, 101], ['5', 'SCL', 'clock', 'I2C clock (10k to logic rail)', 58, 116], ['6', 'SDA', 'signal', 'I2C data (10k to logic rail)', 58, 131],
        ['7', 'INT', 'digital', 'Open-drain interrupt pulse to host (10k pull-up)', 74, 144], ['8', 'OTG', 'digital', 'USB current-limit select / boost-mode enable', 89, 144], ['9', 'CE', 'digital', 'Charge enable, active-low (must be pulled high or low)', 104, 144], ['10', 'ILIM', 'analog-in', 'Input current limit by resistor to GND (min 500mA)', 119, 144], ['11', 'TS1', 'analog-in', 'NTC thermistor sense 1 (charge suspends out of window)', 134, 144], ['12', 'TS2', 'analog-in', 'NTC thermistor sense 2', 149, 144],
        ['13', 'BAT', 'power', 'Battery + terminal (pins 13+14; 10µF close)', 162, 131], ['14', 'BAT', 'power', 'Battery + terminal', 162, 116], ['15', 'SYS', 'power', 'System output (pins 15+16)', 162, 101], ['16', 'SYS', 'power', 'System output', 162, 86], ['17', 'PGND', 'power', 'Power ground, converter node (pins 17+18)', 162, 71], ['18', 'PGND', 'power', 'Power ground', 162, 56],
        ['19', 'SW', 'signal', 'Switching node to inductor (pins 19+20; 0.047µF bootstrap to BTST)', 149, 40], ['20', 'SW', 'signal', 'Switching node to inductor', 134, 40], ['21', 'BTST', 'power', 'High-side driver supply (bootstrap capacitor anode)', 119, 40], ['22', 'REGN', 'power', 'Low-side driver bias output (4.7µF to GND; TS bias rail)', 104, 40], ['23', 'PMID', 'power', 'Midpoint after reverse-block FET (input capacitance here)', 89, 40], ['24', 'VBUS', 'power', 'Charger input (with pin 1)', 74, 40],
        ['EP', 'EP', 'power', 'Exposed thermal pad — solder to GND plane', 110, 93]],
      specs: [['Device', 'BQ24190'], ['Package', 'VQFN-24 (RGE) 4×4mm + EP'], ['Input range', '3.9-17V operating'], ['Charge current', '512-4544mA via I2C REG02 (4.5A class)'], ['I2C address', '0x6B'], ['STAT (pin 4)', 'Low=charging · High=done · 1Hz=fault'], ['Host detect', 'USB D+/D− BC1.2 + DCD']],
      datasheet: { label: 'BQ24190 Datasheet SLUSAW5B — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/bq24190.pdf' },
      sim: { behavior: 'none', w: 220, h: 200, controls: [], params: {} } }),

    C({ slug: 'bq25790', name: 'BQ25790 Buck-Boost Charger IC', cat: 'Passive Components', aliases: ['bq25790', 'nvdc charger ic', 'ti buck boost charger'],
      voltage: 'VBUS 3.6-24V · I2C 0x6B · 5A charge', summary: 'TI 1-4 cell NVDC buck-boost charger in 56-ball WCSP: 3.6-24V input, 0.05-5A programmable charge, I2C-controlled.',
      lead: 'The **BQ25790** (datasheet SLUSDF9; 56-pin WCSP, TI package DSBGA/YBG 2.9 × 3.3mm) is TI NVDC buck-boost battery charger: 3.6-24V VBUS operating range (30V is the absolute-maximum stress rating, not an operating input), fast-charge programmable 0.05-5A in 10mA steps, I2C slave at 0x6B.',
      how: 'STAT (ball F1) is open-drain: LOW = charging in progress; HIGH = charging complete, disabled/HIZ, battery-only or OTG (ambiguous — use CHG_STAT registers to distinguish); 1Hz blink on fault/charge-suspend; disablable via DIS_STAT. Ball map below is complete (SLUSDF9 §6): columns A-E grouped (VBUS/PMID/SW1/GND/SW2/SYS/BAT), BTST1 D1, REGN E1, then rows F-H individually — F1 STAT, F2/F3 USB D+/D− detection, F4 ILIM_HIZ, F5 PROG, F6 SDRV ship-FET driver, F7 BTST2; G1 VAC2, G2 ACDRV2, G3 QON, G4 CE (active-low charge enable), G5 INT, G6 BATN, G7 BATP; H1 VAC1, H2 ACDRV1, H3 PG, H4 SCL, H5 SDA, H6 IBAT, H7 TS (single thermistor input — SLUSDF9 has no TS1/TS2 pair and no separate PGND balls).',
      wiringNote: 'Complete 56-ball map (SLUSDF9 §6). Package convention: top view, A1 upper-left, rows A-H × columns 1-7. Column groups (A-E) sit on their first ball; rows F-H are individual balls.',
      pins: [['VBUS', 'VBUS', 'power', 'Input balls A1/B1/C1 (3.6-24V operating)', 30, 28], ['PMID', 'PMID', 'power', 'PMID balls A2-E2 (grouped)', 54, 28], ['SW1', 'SW1', 'signal', 'Switch node 1 balls A3-E3 (grouped)', 78, 28], ['GND', 'GND', 'power', 'Ground balls A4-E4 (grouped; no separate PGND)', 102, 28], ['SW2', 'SW2', 'signal', 'Switch node 2 balls A5-E5 (grouped)', 126, 28], ['SYS', 'SYS', 'power', 'System output balls A6-E6 (grouped)', 150, 28], ['BAT', 'BAT', 'power', 'Battery balls A7-E7 (grouped)', 174, 28],
        ['BTST1', 'BTST1', 'power', 'Bootstrap 1 ball D1', 30, 88], ['REGN', 'REGN', 'power', 'Regulator output ball E1', 30, 108], ['STAT', 'STAT', 'digital', 'Status ball F1: LOW charging · HIGH done/disabled · 1Hz fault', 30, 128], ['BTST2', 'BTST2', 'power', 'Bootstrap 2 ball F7', 174, 128], ['INT', 'INT', 'digital', 'Interrupt ball G5 (open-drain)', 126, 148], ['SCL', 'SCL', 'clock', 'I2C clock ball H4', 102, 168], ['SDA', 'SDA', 'signal', 'I2C data ball H5', 126, 168], ['TS', 'TS', 'analog-in', 'Thermistor ball H7 (single TS — no TS1/TS2 pair)', 174, 168],
        ['D_P', 'D+ (F2)', 'analog-in', 'USB D+ ball F2 (host/charging-port detection)', 54, 128], ['D_M', 'D− (F3)', 'analog-in', 'USB D− ball F3 (host/charging-port detection)', 78, 128], ['ILIM', 'ILIM_HIZ (F4)', 'analog-in', 'Input-current-limit / HIZ control ball F4 (resistor divider)', 102, 128], ['PROG', 'PROG (F5)', 'digital', 'POR default-settings program ball F5 (tied resistance sets defaults)', 126, 128], ['SDRV', 'SDRV (F6)', 'power', 'Ship-FET gate-driver output ball F6', 150, 128],
        ['VAC2', 'VAC2 (G1)', 'power', 'VAC2 input detection ball G1 (port 2)', 30, 148], ['ACDRV2', 'ACDRV2 (G2)', 'power', 'Input-FET driver 2 ball G2 (ACFET2/RBFET2 charge pump)', 54, 148], ['QON', 'QON (G3)', 'digital', 'Ship-FET enable / system-power-reset ball G3', 78, 148], ['CE', 'CE (G4)', 'digital', 'Charge enable, active-low ball G4', 102, 148], ['BATN', 'BATN (G6)', 'analog-in', 'Battery-voltage sense negative ball G6', 150, 148], ['BATP', 'BATP (G7)', 'power', 'Battery-voltage sense positive ball G7', 174, 148],
        ['VAC1', 'VAC1 (H1)', 'power', 'VAC1 input detection ball H1 (port 1)', 30, 168], ['ACDRV1', 'ACDRV1 (H2)', 'power', 'Input-FET driver 1 ball H2 (ACFET1/RBFET1 charge pump)', 54, 168], ['PG', 'PG (H3)', 'digital', 'Power-good open-drain ball H3 (active-low)', 78, 168], ['IBAT', 'IBAT (H6)', 'signal', 'Charging-current sense output ball H6', 150, 168]],
      specs: [['Device', 'BQ25790'], ['Package', 'WCSP 56-ball (DSBGA/YBG) 2.9 × 3.3mm'], ['VIN range', '3.6-24V operating (30V abs max)'], ['Charge current', '0.05-5A, 10mA step'], ['I2C address', '0x6B'], ['STAT', 'F1: LOW=charging · HIGH=done/disabled/HIZ/OTG · 1Hz=fault'], ['Ball map', 'Complete 56-ball map (SLUSDF9 §6)']],
      datasheet: { label: 'BQ25790 Datasheet SLUSDF9 — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/bq25790.pdf' },
      sim: { behavior: 'none', w: 200, h: 196, controls: [], params: {} } }),

    C({ slug: 'ferrite-bead-blm18ag601', name: 'Murata BLM18AG601SN1D Ferrite Bead (0603)', cat: 'Passive Components', aliases: ['blm18ag601', 'blm18 bead', '0603 ferrite bead'],
      voltage: 'Signal bead · 500mA rated', summary: '0603 chip bead: 600Ω @100MHz, 500mA rated current, 0.38Ω max DC resistance (Murata BLM18AG).',
      lead: 'The **Murata BLM18AG601SN1D** is a 0603 (1608M) ferrite chip bead: 600Ω ±25% impedance at 100MHz, 500mA rated current, 0.38Ω maximum DC resistance, in a 1.6×0.8×0.8mm body.',
      how: 'A chip bead passes DC and low frequencies with only its DCR drop while presenting high impedance at RF — place it in series at the cable/connector entry it protects, and derate current at temperature per the datasheet.',
      wiringNote: 'Two-terminal chip component, no polarity: series in the noisy line at the board edge.',
      pins: [['1', 'Terminal 1', 'signal', 'Bead terminal 1 (no polarity)', 39, 68], ['2', 'Terminal 2', 'signal', 'Bead terminal 2 (no polarity)', 141, 68]],
      specs: [['Device', 'BLM18AG601SN1D'], ['Impedance', '600 Ω ±25% @100MHz'], ['Rated current', '500 mA'], ['DC resistance', '0.38 Ω max'], ['Body', '1.6 × 0.8 × 0.8 mm (0603/1608M)']],
      datasheet: { label: 'Murata BLM18AG Datasheet ENFA0003 (PDF)', url: 'https://pim.murata.com/asset/pim4/ferriteBeadInductortypefilter/ENFA0003_PDF_FERRITEBEADINDUCTORTYPEFILTER?lastModifiedDatetime=20260603144239' },
      sim: { behavior: 'none', w: 180, h: 136, controls: [], params: {} } }),

    C({ slug: 'ferrite-bead-blm21ag601', name: 'Murata BLM21AG601SN1D Ferrite Bead (0805)', cat: 'Passive Components', aliases: ['blm21ag601', 'blm21 bead', '0805 ferrite bead'],
      voltage: 'Signal bead · 700mA rated', summary: '0805 chip bead: 600Ω @100MHz, 700mA rated current, 0.20Ω max DCR (Murata BLM21AG).',
      lead: 'The **Murata BLM21AG601SN1D** is an 0805 (2012M) ferrite chip bead: 600Ω ±25% impedance at 100MHz, 700mA rated current, 0.20Ω maximum DC resistance, in a 2.0×1.25×0.85mm body.',
      how: 'Same role as the BLM18 at higher current/lower resistance: series RF suppression at the board edge with minimal DC drop. Derate at temperature per datasheet.',
      wiringNote: 'Two-terminal chip component, no polarity: series in the noisy line at the board edge.',
      pins: [['1', 'Terminal 1', 'signal', 'Bead terminal 1 (no polarity)', 39, 68], ['2', 'Terminal 2', 'signal', 'Bead terminal 2 (no polarity)', 141, 68]],
      specs: [['Device', 'BLM21AG601SN1D'], ['Impedance', '600 Ω ±25% @100MHz'], ['Rated current', '700 mA'], ['DC resistance', '0.20 Ω max'], ['Body', '2.0 × 1.25 × 0.85 mm (0805/2012M)']],
      datasheet: { label: 'Murata BLM21AG/PG Datasheet ENFA0005 (PDF)', url: 'https://pim.murata.com/asset/pim4/ferriteBeadInductortypefilter/ENFA0005_PDF_FERRITEBEADINDUCTORTYPEFILTER?lastModifiedDatetime=20260105172120' },
      sim: { behavior: 'none', w: 180, h: 136, controls: [], params: {} } }),

    C({ slug: 'ferrite-bead-blm21pg221', name: 'Murata BLM21PG221SN1D Power Bead (0805)', cat: 'Passive Components', aliases: ['blm21pg221', 'power ferrite bead', '0805 power bead'],
      voltage: 'Power bead · 2000mA rated', summary: '0805 power-line bead: 220Ω @100MHz, 2000mA rated current, 0.045Ω max DCR (Murata BLM21PG).',
      lead: 'The **Murata BLM21PG221SN1D** is the power-line sibling in 0805 (2012M): 220Ω ±25% at 100MHz with 2000mA rated current (1250mA at 125°C ambient) and only 0.045Ω maximum DC resistance — built to sit in a power rail without wasting volts.',
      how: 'Lower impedance than signal beads trades RF attenuation for current capacity: at 2A the DCR drop is ~90mV worst-case. Check the 125°C derated figure (1250mA) for hot layouts.',
      wiringNote: 'Two-terminal chip component, no polarity: series in the power feed at the connector entry.',
      pins: [['1', 'Terminal 1', 'power', 'Bead terminal 1 (no polarity)', 39, 68], ['2', 'Terminal 2', 'power', 'Bead terminal 2 (no polarity)', 141, 68]],
      specs: [['Device', 'BLM21PG221SN1D'], ['Impedance', '220 Ω ±25% @100MHz'], ['Rated current', '2000 mA (1250 mA @125°C)'], ['DC resistance', '0.045 Ω max'], ['Body', '2.0 × 1.25 × 0.85 mm (0805/2012M)']],
      datasheet: { label: 'Murata BLM21AG/PG Datasheet ENFA0005 (PDF)', url: 'https://pim.murata.com/asset/pim4/ferriteBeadInductortypefilter/ENFA0005_PDF_FERRITEBEADINDUCTORTYPEFILTER?lastModifiedDatetime=20260105172120' },
      sim: { behavior: 'none', w: 180, h: 136, controls: [], params: {} } }),

    C({ slug: 'crystal-3225-xrcjh', name: 'Crystal 3225 SMD (Murata XRCJH class)', cat: 'Passive Components', aliases: ['3225 crystal', 'xrcjh crystal', '3.2x2.5mm crystal'],
      voltage: 'Quartz resonator · 4-pad SMD', summary: '3.2×2.5mm metal-can crystal: diagonal pads are the crystal terminals, the other diagonal is case ground (Murata drawing).',
      lead: 'The **3225 crystal** (Murata XRCJH/XRCJK class) is a 3.2×2.5×0.55-0.6mm SMD metal-case quartz resonator with four corner pads (~1.0×0.7mm): per Murata drawing HDI180, pads (1) and (3) on one diagonal are the crystal terminals and (2) and (4) on the other diagonal are case ground.',
      how: 'XRCJH frequencies span 13/16/20/26/36/40/52MHz (XRCJK adds 12/15.36/24.576MHz); the sampled 16MHz part (XRCJH16M000F1QB5P0) specifies CL 8pF and ESR 80Ω and is discontinued (2020) — treat this as the class pinout. Note Murata makes no 32.768kHz part in this size (its 32.768MHz part is 2016-size; kHz timing crystals in 3225 come from other vendors, unverified here).',
      wiringNote: 'Pin connection (1)(3) crystal terminals on one diagonal, (2)(4) case GND on the other, per Murata drawing HDI180. The XRCJH datasheet PDF itself was not retrievable in this session (series discontinued) — connection is drawing-verified, flagged as such.',
      pins: [['1', 'XTAL (1)', 'analog-in', 'Crystal terminal (diagonal pair with pin 3)', 44, 44], ['2', 'GND (2)', 'power', 'Case ground (diagonal pair with pin 4)', 156, 44], ['3', 'XTAL (3)', 'analog-in', 'Crystal terminal', 156, 96], ['4', 'GND (4)', 'power', 'Case ground', 44, 96]],
      specs: [['Device', 'CRYSTAL 3225'], ['Body', '3.2 × 2.5 × ~0.6 mm'], ['Pads', '4 corner pads ≈1.0 × 0.7 mm'], ['Connection', '(1)(3) crystal · (2)(4) case GND (drawing HDI180)'], ['Freqs (XRCJH)', '13/16/20/26/36/40/52 MHz'], ['Example', 'XRCJH16M000F1QB5P0: CL 8pF, ESR 80Ω (discontinued)']],
      datasheet: { label: 'Murata XRCJH16M000F1QB5P0 — PIM listing', url: 'https://pim.murata.com/en-us/pim/details/?partNum=XRCJH16M000F1QB5P0' },
      sim: { behavior: 'none', w: 200, h: 140, controls: [], params: {} } }),

    C({ slug: 'inductor-shielded-4x4-lqh44pn', name: 'Shielded Power Inductor 4×4mm (Murata LQH44PN class)', cat: 'Passive Components', aliases: ['lqh44pn', 'shielded inductor 4x4', 'smd power inductor 4mm'],
      voltage: 'SMD power inductor · 2 terminals', summary: '4×4mm shielded power inductor series: 1-220µH (example 10µH: 1250mA rated by temp-rise, 0.150Ω DCR).',
      lead: 'The **Murata LQH44PN_PR series** is a shielded (magnetic-resin) 4.0×4.0mm power inductor family spanning 1.0-220µH (±20%, 14 values). Example: LQH44PN100MPRL, 10µH, rated 1450mA by inductance-change (ΔL≤±30%) and 1250mA by temperature-rise (ΔT≤40°C), DCR 0.150Ω.',
      how: 'Murata rated current is the lesser of the ΔL-based and ΔT-based limits — for the 10µH example that is the 1250mA temperature-rise figure. At 1µH the series reaches 4300/3200mA (ΔL/ΔT); at 220µH it falls to 330/280mA. ⚠ “Shielded” and the 4×4mm size are PIM/graphical-corroborated (the word does not appear in datasheet text extraction).',
      wiringNote: 'Two-terminal component in series with the switch node; no polarity. Use the lesser of Isat/Itemp from the datasheet table for the exact value ordered.',
      pins: [['1', 'Terminal 1', 'power', 'Inductor terminal 1', 52, 108], ['2', 'Terminal 2', 'power', 'Inductor terminal 2', 128, 108]],
      specs: [['Device', 'LQH44PN100MPRL'], ['Inductance', '10 µH ±20% (series 1-220µH)'], ['Rated current', '1250 mA (ΔT) / 1450 mA (ΔL)'], ['DCR', '0.150 Ω'], ['Body', '4.0 × 4.0 mm shielded (PIM-corroborated) ⚠']],
      datasheet: { label: 'Murata LQH44PN_PR Datasheet JELF243A-0190 (PDF)', url: 'https://pim.murata.com/asset/pim4/inductor/JELF243A-0190_PDF_INDUCTOR?lastModifiedDatetime=20261126141559' },
      sim: { behavior: 'none', w: 180, h: 140, controls: [], params: {} } }),

    C({ slug: 'switch-tactile-smd-6x6', name: 'SMD Tactile Switch 6×6mm (4-pad)', cat: 'Passive Components', aliases: ['tactile switch smd', '6x6 tactile switch', 'smd pushbutton 6mm'],
      voltage: 'SPST-NO contact · rating per switch datasheet', summary: 'The SMD board-edge button: two pads per side, side pairs internally common; pressing connects the pairs.',
      lead: 'A **6×6mm-class SMD tactile switch** (Panasonic EVQP0Q02Q verified instance) has four terminals A, A′, B, B′: A+A′ are one common pair on one side and B+B′ the common pair on the opposite side — pressing the actuator connects A↔B (SPST normally-open).',
      how: 'Wire one side to the signal and the other to ground (or vice versa); the duplicated pads per side are for solder anchoring and current sharing, not separate circuits. ⚠ Exact pad size/pitch is vendor-specific (Panasonic J-bent land pattern differs from generic flat-pad 6×6 footprints) — the 2+2 common-pair arrangement is the verified commonality across Panasonic/ALPS instances.',
      wiringNote: 'A/A′ (one side) internally common; B/B′ (opposite side) internally common; press = A↔B closed. Confirm land pattern against the exact switch ordered.',
      pins: [['A', 'A', 'digital', 'Common pair side 1', 40, 45], ['A2', "A'", 'digital', 'Common pair side 1 (anchor pad)', 40, 95], ['B2', "B'", 'digital', 'Common pair side 2 (anchor pad)', 140, 95], ['B', 'B', 'digital', 'Common pair side 2', 140, 45]],
      specs: [['Device', 'SMD TACTILE 6×6'], ['Verified instance', 'Panasonic EVQP0Q02Q (EVQQ2, distributor mirror)'], ['Terminals', 'A/A′ side 1 · B/B′ side 2 (internally common pairs)'], ['Action', 'Press connects A↔B (SPST-NO)'], ['Land pattern', 'Vendor-specific ⚠']],
      datasheet: { label: 'Panasonic EVQP0Q02Q Datasheet (distributor mirror)', url: 'https://datasheet.octopart.com/EVQP0Q02Q-Panasonic-datasheet-59328990.pdf' },
      sim: { behavior: 'none', w: 180, h: 140, controls: [], params: {} } }),

    C({ slug: 'drv8833', name: 'DRV8833 Dual H-Bridge IC', cat: 'Passive Components', aliases: ['drv8833', 'dual h-bridge ic', 'drv8833pwp'],
      voltage: 'VM 2.7-10.8V · 1.5A RMS/bridge (PWP/RTY)', summary: 'TI dual H-bridge for two DC motors or one stepper: 1.5A RMS per bridge from a single VM rail, no separate logic supply.',
      lead: 'The **DRV8833** (SLVSAR1E) is TI dual H-bridge driver in 16-pin HTSSOP (PWP, 5.00 × 4.40mm, PowerPAD) / WQFN (RTY): VM operating range 2.7-10.8V, 1.5A RMS / 2A peak per bridge at VM = 5V (PWP/RTY), with nSLEEP, open-drain nFAULT and ISENSE pins.',
      how: 'There is no separate logic VDD pin — VM powers the device, and logic inputs are limited to 5.75V recommended (7V abs max): drive AIN/BIN from 3.3/5V logic, never at VM level near 10.8V. VINT (pin 12) is an internal-supply bypass capacitor only (2.2µF/6.3V to GND) and VCP (pin 9) takes the 0.01µF charge-pump capacitor to VM. ⚠ The PW TSSOP-16 variant is numbered differently (e.g. nSLEEP=1, AOUT1=2, GND=13) and derated to 500mA RMS with no PowerPAD — pinout below is PWP/RTY only. Exposed PowerPAD ties to GND with pin 11.',
      wiringNote: 'AISEN/BISEN are bridge-ground/ISENSE pins (current-sense shunt to GND if used). nSLEEP VIH is ≥2.5V (higher than the ≥2.0V logic inputs) — tie it high to run. Paralleling outputs doubles RMS ratings per datasheet (3A RMS PWP/RTY).',
      pins: [['1', 'AISEN', 'signal', 'Bridge A ground / ISENSE', 0, 24], ['2', 'AOUT2', 'signal', 'Bridge A output 2 (motor A)', 0, 41], ['3', 'BOUT2', 'signal', 'Bridge B output 2 (motor B)', 0, 58], ['4', 'BISEN', 'signal', 'Bridge B ground / ISENSE', 0, 75], ['5', 'BOUT1', 'signal', 'Bridge B output 1', 0, 92], ['6', 'nFAULT', 'digital', 'Fault output, open-drain', 0, 109], ['7', 'BIN1', 'digital', 'Bridge B input 1', 0, 126], ['8', 'BIN2', 'digital', 'Bridge B input 2', 0, 143],
        ['9', 'VCP', 'power', 'Charge-pump cap to VM (0.01µF X7R)', 136, 143], ['10', 'VM', 'power', 'Motor/device supply 2.7-10.8V', 136, 126], ['11', 'GND', 'power', 'Ground (exposed PowerPAD also GND)', 136, 109], ['12', 'VINT', 'power', 'Internal supply bypass (2.2µF/6.3V to GND)', 136, 92], ['13', 'AIN2', 'digital', 'Bridge A input 2', 136, 75], ['14', 'AIN1', 'digital', 'Bridge A input 1', 136, 58], ['15', 'nSLEEP', 'digital', 'Sleep input, active-high enable (VIH ≥2.5V)', 136, 41], ['16', 'AOUT1', 'signal', 'Bridge A output 1', 136, 24]],
      specs: [['Device', 'DRV8833'], ['Package', 'HTSSOP-16 (PWP) / WQFN-16 (RTY); PW TSSOP differs ⚠'], ['VM range', '2.7-10.8V (abs max 11.8V)'], ['Output current', '1.5A RMS / 2A peak per bridge @VM5V (PWP/RTY)'], ['Logic inputs', 'VIH ≥2.0V, ≤5.75V rec — no VDD pin'], ['Protection', 'UVLO ≈2.6V, open-drain nFAULT']],
      datasheet: { label: 'DRV8833 Datasheet SLVSAR1E — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/drv8833.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'cd74hc4051', name: 'TI CD74HC4051 Analog Multiplexer IC', cat: 'Passive Components', aliases: ['74hc4051', 'cd74hc4051', '4051 analog mux'],
      voltage: 'VCC 2-6V · VCC-VEE 2-10V · single/dual supply', summary: 'The classic 8-channel analog mux in DIP-16: three select lines choose one of eight channels onto the common I/O.',
      lead: 'The **TI CD74HC4051** (SCHS122O) is an 8-channel analog multiplexer in PDIP-16: channels CH A0-A7 connect one-at-a-time to the common COM OUT/IN pin, selected by S2/S1/S0 (pins 9/10/11) with active-low enable !E (pin 6); analog signals swing between VEE (pin 7) and VCC (pin 16).',
      how: 'Control truth (TI Table 7-1): !E = L enables; S2S1S0 = 000→A0 (pin 13), 001→A1 (14), 010→A2 (15), 011→A3 (12), 100→A4 (1), 101→A5 (5), 110→A6 (2), 111→A7 (4); !E = H → none (all off). ⚠ Enable naming trap: TI calls pin 6 “!E” (active-low) — other vendors INH/EN labels differ, wire by polarity not name. VEE (pin 7) is the negative analog rail, not logic ground: pin 8 GND is logic ground (tie VEE to GND only for single-supply, allowed since VEE range includes 0V). Recommended HC supply VCC 2-6V, VCC-VEE 2-10V (HCT row 4.5-5.5V does not apply to 74HC); rON typ 70Ω (160Ω max) at VCC-VEE=4.5V, 40Ω typ (120Ω max) at 9V. ⚠ TI §7.3 text typo repeats “40Ω for 4.5V” — p.1/§5.5 confirm 40Ω is the 9V value; web parametric 1.8V single-supply listing conflicts with §5.4 HC min 2V — design to 2V.',
      wiringNote: 'Analog pins are bidirectional (COM is OUT/IN). Tie unused? No — all channels are signal paths; tie !E high to disable entirely.',
      pins: [['1', 'CHA4', 'signal', 'Channel A4 in/out', 0, 24], ['2', 'CHA6', 'signal', 'Channel A6 in/out', 0, 41], ['3', 'COM', 'signal', 'Common in/out (COM OUT/IN)', 0, 58], ['4', 'CHA7', 'signal', 'Channel A7 in/out', 0, 75], ['5', 'CHA5', 'signal', 'Channel A5 in/out', 0, 92], ['6', '!E', 'digital', 'Enable, active-low (L = enabled)', 0, 109], ['7', 'VEE', 'power', 'Negative analog supply', 0, 126], ['8', 'GND', 'power', 'Logic ground', 0, 143],
        ['9', 'S2', 'digital', 'Select bit 2 (MSB)', 136, 143], ['10', 'S1', 'digital', 'Select bit 1', 136, 126], ['11', 'S0', 'digital', 'Select bit 0 (LSB)', 136, 109], ['12', 'CHA3', 'signal', 'Channel A3 in/out', 136, 92], ['13', 'CHA0', 'signal', 'Channel A0 in/out', 136, 75], ['14', 'CHA1', 'signal', 'Channel A1 in/out', 136, 58], ['15', 'CHA2', 'signal', 'Channel A2 in/out', 136, 41], ['16', 'VCC', 'power', 'Positive supply 2-6V (HC recommended)', 136, 24]],
      specs: [['Device', 'CD74HC4051'], ['Channels', '8 (A0-A7 to COM)'], ['Supply', 'VCC 2-6V · VCC-VEE 2-10V (HC)'], ['rON', '70Ω typ @4.5V · 40Ω typ @9V'], ['Enable', '!E active-low (pin 6) ⚠ naming varies'], ['Package', 'DIP-16 (PDIP N)']],
      datasheet: { label: 'CD74HC4051 Datasheet SCHS122 — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/cd74hc4051.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'tlc5940', name: 'TI TLC5940 LED Driver IC', cat: 'Passive Components', aliases: ['tlc5940', 'led driver 16 channel'],
      voltage: 'VCC 3.0-5.5V · LED outputs to 17V rec.', summary: '16-channel constant-current LED sink driver over a serial grayscale+dot-correct chain — the bar-graph/LED-matrix classic in PDIP-28.',
      lead: 'The **TI TLC5940** (SLVS515D) is a 16-channel constant-current sink LED driver in PDIP-28: OUT0-OUT15 sink currents set by one IREF resistor (0-60mA/channel at VCC <3.6V, 0-120mA above), fed by a serial grayscale shift register (SIN/SCLK/XLAT) with dot-correction (DCPRG) and blanking (BLANK).',
      how: 'Pin map (DIP numbering — ⚠ HTSSOP/VQFN variants differ): OUT1-15 on pins 1-15, XERR 16 (open-drain error), SOUT 17, GSCLK 18, DCPRG 19, IREF 20, VCC 21, GND 22, BLANK 23, XLAT 24, SCLK 25, SIN 26, VPRG 27, OUT0 wraps to pin 28. ⚠ There is no “ERA” pin — latch is XLAT, error is XERR. VPRG is multifunction and needs ~20-23V for EEPROM programming — not an ordinary logic input. LED/output voltage to 17V recommended (18V abs max).',
      wiringNote: 'Outputs are current sinks: LED anode to +LED rail, cathode to OUTn. IREF resistor sets full-scale current for all channels.',
      pins: [['1', 'OUT1', 'signal', 'Constant-current sink output 1', 0, 24], ['2', 'OUT2', 'signal', 'Constant-current sink output 2', 0, 41], ['3', 'OUT3', 'signal', 'Constant-current sink output 3', 0, 58], ['4', 'OUT4', 'signal', 'Constant-current sink output 4', 0, 75], ['5', 'OUT5', 'signal', 'Constant-current sink output 5', 0, 92], ['6', 'OUT6', 'signal', 'Constant-current sink output 6', 0, 109], ['7', 'OUT7', 'signal', 'Constant-current sink output 7', 0, 126], ['8', 'OUT8', 'signal', 'Constant-current sink output 8', 0, 143],
        ['9', 'OUT9', 'signal', 'Constant-current sink output 9', 136, 143], ['10', 'OUT10', 'signal', 'Constant-current sink output 10', 136, 126], ['11', 'OUT11', 'signal', 'Constant-current sink output 11', 136, 109], ['12', 'OUT12', 'signal', 'Constant-current sink output 12', 136, 92], ['13', 'OUT13', 'signal', 'Constant-current sink output 13', 136, 75], ['14', 'OUT14', 'signal', 'Constant-current sink output 14', 136, 58], ['15', 'OUT15', 'signal', 'Constant-current sink output 15', 136, 41], ['16', 'XERR', 'digital', 'Error output, open-drain', 136, 24],
        ['17', 'SOUT', 'digital', 'Serial data output (grayscale shift chain)', 0, 160], ['18', 'GSCLK', 'clock', 'Grayscale clock input', 0, 177], ['19', 'DCPRG', 'digital', 'Dot-correction program input', 0, 194], ['20', 'IREF', 'analog-in', 'Current reference resistor node', 0, 211], ['21', 'VCC', 'power', 'Supply 3.0-5.5V recommended', 0, 228], ['22', 'GND', 'power', 'Ground', 0, 245],
        ['23', 'BLANK', 'digital', 'Blanking input (outputs off when high)', 136, 245], ['24', 'XLAT', 'digital', 'Latch input (no ERA pin exists ⚠)', 136, 228], ['25', 'SCLK', 'clock', 'Serial clock input', 136, 211], ['26', 'SIN', 'digital', 'Serial data input', 136, 194], ['27', 'VPRG', 'power', 'EEPROM program voltage (~20-23V) — not a logic input ⚠', 136, 177], ['28', 'OUT0', 'signal', 'Constant-current sink output 0 (wraps to pin 28)', 136, 160]],
      specs: [['Device', 'TLC5940'], ['Channels', '16 constant-current sinks (OUT0-OUT15)'], ['Supply', 'VCC 3.0-5.5V rec · outputs to 17V rec'], ['Per-channel', '0-60mA (VCC<3.6V) / 0-120mA (>3.6V), via IREF'], ['Interface', 'SIN/SCLK/XLAT/BLANK/GSCLK serial chain'], ['Package', 'PDIP-28 (NT) — variants numbered differently ⚠']],
      datasheet: { label: 'TLC5940 Datasheet SLVS515D — TI', url: 'https://www.ti.com/document-viewer/TLC5940/datasheet/pin_configuration_and_functions' },
      sim: { behavior: 'none', w: 136, h: 256, controls: [], params: {} } }),

    C({ slug: 'drv8871', name: 'TI DRV8871 Brushed DC Driver IC', cat: 'Passive Components', aliases: ['drv8871', 'dr8871 h-bridge'],
      voltage: 'VM 6.5-45V · 3.6A peak', summary: 'Single brushed-DC H-bridge in HSOP-8 with resistor-set current chopping (ILIM) — 6.5-45V VM, 3.6A peak drive.',
      lead: 'The **TI DRV8871** (SLVSCY9B) is a single H-bridge brushed-DC motor driver in an 8-pin HSOP (DDA, PowerPAD): VM operating range 6.5-45V, 3.6A peak drive per the datasheet features, with current regulation set by a resistor on ILIM (pin 4) — no external sense resistor.',
      how: '⚠ Rating traps: 50V is absolute-maximum only (−0.3 to 50V), not operating range; the 3.6A peak headline coexists with a 3.5A continuous stress rating in abs-max and OCP trip 3.7min/4.5typ/6.4max A (protection threshold, not a drive rating) — and the TI product page parametric shows 3.7A peak, inconsistent with the datasheet 3.6A headline. There is NO RIPROPI pin on DRV8871 (that is DRV8876-family) — current sense/regulation is ILIM only. PAD thermal pad connects to GND.',
      wiringNote: 'IN1/IN2 logic inputs (≤5.75V-class logic per family practice — verify vs datasheet logic thresholds for this exact revision before raising VM-level drive). ILIM resistor to GND sets chopping threshold.',
      pins: [['1', 'GND', 'power', 'Logic ground', 0, 32], ['2', 'IN2', 'digital', 'Bridge input 2', 0, 60], ['3', 'IN1', 'digital', 'Bridge input 1', 0, 88], ['4', 'ILIM', 'analog-in', 'Current-limit programming (resistor to GND)', 0, 116],
        ['5', 'VM', 'power', 'Motor supply 6.5-45V operating (50V abs max ⚠)', 136, 116], ['6', 'OUT1', 'signal', 'Bridge output 1 (motor)', 136, 88], ['7', 'PGND', 'power', 'Power ground', 136, 60], ['8', 'OUT2', 'signal', 'Bridge output 2 (motor)', 136, 32],
        ['PAD', 'PAD', 'power', 'Exposed thermal pad → GND (unnumbered)', 68, 140]],
      specs: [['Device', 'DRV8871'], ['Package', 'HSOP-8 (DDA) + PowerPAD'], ['VM range', '6.5-45V operating (50V abs max ⚠)'], ['Output current', '3.6A peak (datasheet) ⚠ page shows 3.7A'], ['Current limit', 'ILIM resistor (no RIPROPI pin ⚠)'], ['Protection', 'OCP trip 3.7/4.5/6.4A (threshold, not rating)']],
      datasheet: { label: 'DRV8871 Datasheet SLVSCY9B — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/drv8871.pdf' },
      sim: { behavior: 'none', w: 136, h: 152, controls: [], params: {} } }),

    C({ slug: 'ic-bmp390', name: 'Bosch BMP390 Pressure Sensor', cat: 'Passive Components', aliases: ['bmp390', 'bosch bmp390', 'barometric pressure sensor ic'],
      voltage: 'VDD 1.65-3.6V · VDDIO 1.2-3.6V · I2C 0x76/0x77 or SPI', summary: '10-pin LGA barometric sensor: 300-1250hPa range, 24-bit output, I2C/SPI — pin 5 doubles as I2C address strap (must not float).',
      lead: 'The **Bosch BMP390** (BST-BMP390-DS002-07) is a 10-pin metal-lid LGA (2.0×2.0×0.75mm typ.) pressure sensor: 300-1250hPa full-accuracy operating range, 24-bit pressure+temperature output (0.016Pa resolution in highest-res mode — ⚠ resolution ≠ noise: filtered RMS noise is 0.02Pa), absolute accuracy ±0.50hPa typ.',
      how: 'Interfaces: I2C to 3.4MHz (address 111011x: SDO→GND = 0x76, SDO→VDDIO = 0x77 — SDO must not float) or SPI 3/4-wire to 10MHz. Supplies: VDD 1.65-3.6V (typ 1.8V), VDDIO 1.2-3.6V (typ 1.8V). ⚠ Datasheet height inconsistency: front-page text says max 0.8mm package height while features/outline/product page say 0.75mm typ. — design to 0.8mm max. Operational −40…+85°C (full accuracy 0…+65°C).',
      wiringNote: 'Pin 5 is SDO in 4-wire SPI, DNC in 3-wire SPI, and SA0 address LSB in I2C — strap it deliberately, never float. Pins 3/8/9 are all VSS; pin 7 INT may tie to host INT or DNC.',
      pins: [['1', 'VDDIO', 'power', 'Digital interface supply', 28, 120], ['2', 'SCK', 'clock', 'Serial clock in (SCL in I2C)', 47, 120], ['3', 'VSS', 'power', 'Ground', 66, 120], ['4', 'SDI', 'signal', 'Serial data in/out (SDA in I2C)', 85, 120], ['5', 'SDO/SA0', 'signal', 'SPI data out / I2C addr LSB (must not float ⚠)', 104, 120], ['6', 'CSB', 'digital', 'Chip select (SPI)', 123, 120], ['7', 'INT', 'digital', 'Interrupt output', 142, 120], ['8', 'VSS', 'power', 'Ground', 161, 120], ['9', 'VSS', 'power', 'Ground', 180, 120], ['10', 'VDD', 'power', 'Analog/main supply 1.65-3.6V', 199, 120]],
      specs: [['Device', 'BMP390'], ['Package', '10-pin metal-lid LGA 2.0×2.0×0.75mm typ. ⚠ (0.8 max)'], ['Range', '300-1250 hPa'], ['Resolution', '0.016 Pa (output) — noise 0.02Pa filtered ⚠'], ['Interfaces', 'I2C 0x76/0x77 to 3.4MHz · SPI to 10MHz'], ['Accuracy', '±0.50 hPa typ. absolute']],
      datasheet: { label: 'BMP390 Datasheet BST-BMP390-DS002 — Bosch Sensortec (PDF)', url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp390-ds002.pdf' },
      sim: { behavior: 'none', w: 220, h: 150, controls: [], params: {} } }),

    C({ slug: 'ic-spd5118', name: 'Renesas SPD5118 DDR5 SPD Hub', cat: 'Passive Components', aliases: ['spd5118', 'ddr5 spd hub', 'spd5 hub eeprom'],
      voltage: 'VDDSPD 1.8V nom · I2C/I3C hub', summary: 'The DDR5 SPD hub EEPROM (1024B) with integrated temp sensor: one host bus, one local bus, resistor-strapped address 0x50-0x57.',
      lead: 'The **Renesas SPD5118** is the DDR5 SPD5 hub: a 1024-byte EEPROM (16 blocks × 64B with per-block SW write-protect) plus integrated temperature sensor, bridging one host bus (HSCL/HSDA, pins 3/2) to one local/downstream bus (LSCL/RFU pin 4, LSDA/RFU pin 1) in transparent pass-through mode over I2C (to 1MHz) or I3C Basic (to 12.5MHz).',
      how: 'Addressing is by single HSA pin (pin 8): a 1% resistor to GND sets HID xxx so the host 7-bit address is 1010xxx (0x50-0x57, up to 8 unique); HSA tied directly to GND = HID 000 offline/WP-override mode — there are no A2:A0 pins. ⚠ Flags: package is 9-contact DFN (8 peripheral + thermal pad pin 9 = GND, 2.0×3.0×0.75mm) — Renesas “Lead Count 8” vs “9-pin” is that pad, not an error; Renesas/Octopart parameter listings showing “Input 3-3.6V” conflict with the datasheet 1.8V VDDSPD — do not use 3-3.6V as the supply; pin 6 name was not extracted in this pass ⚠; register-programmed addressing beyond HSA is mentioned by Renesas but its register map was not extracted ⚠.',
      wiringNote: 'VDDSPD (pin 5) 1.8V nominal; VIO (pin 7) is the internal 1.0V LDO output (≥1µF) or external 1.0V input (cap still required); PP IO at 1.0/1.1/1.2/1.8V, OD IO to 3.3V. Pin 6 is ⚠ not extracted — consult the datasheet pin table before layout.',
      pins: [['1', 'LSDA', 'signal', 'Local/downstream data (LSDA/RFU, IO) — pin 1', 28, 120], ['2', 'HSDA', 'signal', 'Host data — pin 2', 50, 120], ['3', 'HSCL', 'clock', 'Host clock — pin 3', 72, 120], ['4', 'LSCL', 'clock', 'Local clock (LSCL/RFU, out) — pin 4', 94, 120], ['5', 'VDDSPD', 'power', 'SPD supply 1.8V nom — pin 5', 116, 120], ['7', 'VIO', 'power', 'IO supply: internal 1.0V LDO out / external 1.0V in — pin 7', 138, 120], ['8', 'HSA', 'analog-in', 'Address strap: resistor to GND sets 0x50-0x57 — pin 8', 158, 120], ['9', 'EP', 'power', 'Thermal pad / GND — pin 9', 85, 59]],
      specs: [['Device', 'SPD5118'], ['Function', 'DDR5 SPD5 hub EEPROM 1024B + temp sensor'], ['Buses', '1 host + 1 local (I2C 1MHz / I3C 12.5MHz)'], ['Address', '1010xxx via HSA resistor (0x50-0x57)'], ['Supply', 'VDDSPD 1.8V nom ⚠ (ignore 3-3.6V listings)'], ['Package', 'DFN 2.0 × 3.0 × 0.75mm, 8 + EP ⚠ pin 6 unextracted']],
      datasheet: { label: 'SPD5118 Datasheet p.1 — Renesas via Alldatasheet mirror', url: 'https://www.alldatasheet.com/html-pdf/1574989/RENESAS/SPD5118/342/1/SPD5118.html' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'lan8720a', name: 'Microchip LAN8720A RMII Ethernet PHY', cat: 'Passive Components', aliases: ['lan8720a', 'lan8720 phy', 'rmii ethernet phy'],
      voltage: '3.3V analog · VDDIO 1.6-3.6V · VDDCR int. 1.2V', summary: 'The little 24-QFN 10/100 Ethernet PHY: 2-bit RMII to the MAC, MDI to the magnetics, strap pins set mode/address at reset.',
      lead: 'The **Microchip LAN8720A** (SMSC Rev.1.4) is a 24-pin QFN (4×4×0.85mm, exposed pad = VSS must ground) 10BASE-T/100BASE-TX Ethernet PHY (IEEE 802.3/802.3u, Auto-MDIX, auto-negotiation) with a 2-bit RMII host interface.',
      how: 'RMII is 2-bit only: TXD[0:1] (pins 17/18) + TXEN (16), RXD[0:1] (8/7) + CRS_DV (11) + RXER (10), REF_CLK in on XTAL1/CLKIN (5, 50MHz) or 25MHz crystal (XTAL2 pin 4); REFCLKO shares pin 14 with nINT. ⚠ TXD2/TXD3/RXD2/RXD3 do not exist on this part (that is the MII LAN8700) and there is no pin literally named REF_CLK or RESERVED. Supplies are not all plain 3.3V: VDDIO (9) is variable 1.6-3.6V, VDDCR (6) is the integrated 3.3→1.2V regulator output (disable via LED1/REGOFF pin 3 for external regulator); exact VDD1A/VDD2A tolerance was not in the extracted pages ⚠. Pins 7/8/10/11 are dual-function straps (MODE0/1/2, PHYAD0) sampled at reset. Perimeter presentation follows standard QFN CCW numbering from the pin-1 marker ⚠ — verify corner orientation against datasheet Fig. 2.1 before layout.',
      wiringNote: 'EPAD ties to GND. RBIAS (24) takes the bias resistor; MDI pairs TXN/TXP (20/21) and RXN/RXP (22/23) go via magnetics to RJ45. Page-level verification here is for LAN8720A/Ai Rev.1.4 — confirm revision before reuse.',
      pins: [['1', 'VDD2A', 'power', 'Analog supply (3.3V single-supply use)', 42, 42], ['2', 'LED2/nINTSEL', 'digital', 'LED2 / interrupt-select strap', 42, 58], ['3', 'LED1/REGOFF', 'digital', 'LED1 / regulator-off strap', 42, 74], ['4', 'XTAL2', 'analog-in', 'Crystal 2', 42, 90], ['5', 'XTAL1/CLKIN', 'clock', 'Crystal 1 / 50MHz RMII REF_CLK input', 42, 106], ['6', 'VDDCR', 'power', 'Internal 1.2V regulator output (3.3→1.2)', 42, 122],
        ['7', 'RXD1/MODE1', 'digital', 'RMII RX data 1 / strap MODE1', 142, 134], ['8', 'RXD0/MODE0', 'digital', 'RMII RX data 0 / strap MODE0', 126, 134], ['9', 'VDDIO', 'power', 'IO supply, variable 1.6-3.6V', 110, 134], ['10', 'RXER/PHYAD0', 'digital', 'RMII RX error / strap PHYAD0', 94, 134], ['11', 'CRS_DV/MODE2', 'digital', 'Carrier sense/data-valid / strap MODE2', 78, 134], ['12', 'MDIO', 'signal', 'Management data', 62, 134],
        ['13', 'MDC', 'clock', 'Management clock', 158, 122], ['14', 'nINT/REFCLKO', 'digital', 'Interrupt (open-drain) / REF_CLK output (strap-shared)', 158, 106], ['15', 'nRST', 'digital', 'Reset, active-low', 158, 90], ['16', 'TXEN', 'digital', 'RMII TX enable', 158, 74], ['17', 'TXD0', 'digital', 'RMII TX data 0', 158, 58], ['18', 'TXD1', 'digital', 'RMII TX data 1', 158, 42],
        ['19', 'VDD1A', 'power', 'Analog supply (3.3V single-supply use)', 62, 26], ['20', 'TXN', 'signal', 'MDI transmit −', 78, 26], ['21', 'TXP', 'signal', 'MDI transmit +', 94, 26], ['22', 'RXN', 'signal', 'MDI receive −', 110, 26], ['23', 'RXP', 'signal', 'MDI receive +', 126, 26], ['24', 'RBIAS', 'analog-in', 'Bias resistor pin', 142, 26],
        ['EP', 'EPAD', 'power', 'Exposed pad = VSS (must ground)', 100, 80]],
      specs: [['Device', 'LAN8720A'], ['Package', '24-QFN 4×4×0.85mm (EP = VSS)'], ['Rate', '10/100BASE-TX · IEEE 802.3u · Auto-MDIX'], ['Host interface', 'RMII 2-bit only (no TXD2/3)'], ['Supplies', '3.3V analog · VDDIO 1.6-3.6V · VDDCR int. 1.2V'], ['Management', 'MDIO/MDC (pins 12/13)']],
      datasheet: { label: 'LAN8720A Datasheet Rev.1.4 — SMSC via Alldatasheet mirror', url: 'https://web.archive.org/web/20250613121750/https://www.alldatasheet.com/html-pdf/516623/SMSC/LAN8720A/97/1/LAN8720A.html' },
      sim: { behavior: 'none', w: 200, h: 190, controls: [], params: {} } }),

    C({ slug: 'ic-pm8150', name: 'Qualcomm PM8150 PMIC', cat: 'Passive Components', aliases: ['pm8150', 'qualcomm pmic 8150'],
      voltage: 'Teardown-documented PMIC (Pixel 4 XL) · datasheet gated', summary: 'Qualcomm PMIC documented verbatim in the Pixel 4 XL teardown — its device-spec datasheet is login-gated, so no pinout is asserted.',
      lead: 'The **Qualcomm PM8150** is documented by exact part number in the Pixel 4 XL teardown (iFixit guide 127320) as a PMIC. ⚠ Its official device-specification PDF (80-PD995-1) is verification-gated on docs.qualcomm.com (sign-in required, not downloadable) — package/pin data is not publicly verifiable in accessible sources and none is asserted here.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — presence-only entry. Note: scanned iFixit teardowns list PM8150/PM8150A/PM8150S/PM8150C — PM8150B was not found in any scanned teardown, do not cite the B suffix from iFixit.',
      wiringNote: 'Placeholder groups only. Presence in Pixel 4 XL is teardown-documented (guide 127320 Steps 6-7).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM8150'], ['Manufacturer', 'Qualcomm'], ['Role', 'PMIC (teardown-stated)'], ['Documented in', 'Pixel 4 XL — iFixit 127320'], ['Pinout', 'Not public ⚠ (datasheet gated)']],
      datasheet: { label: 'Pixel 4 XL Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Google+Pixel+4+XL+Teardown/127320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pm8150a', name: 'Qualcomm PM8150A PMIC', cat: 'Passive Components', aliases: ['pm8150a'],
      voltage: 'Teardown-documented PMIC (Pixel 4 XL) · datasheet gated', summary: 'Qualcomm PMIC documented verbatim in the Pixel 4 XL teardown (iFixit 127320).',
      lead: 'The **Qualcomm PM8150A** is documented by exact part number in the Pixel 4 XL teardown (iFixit guide 127320) as a PMIC. PM8150-family datasheets are verification-gated — no public pinout asserted.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — presence-only entry.',
      wiringNote: 'Placeholder groups only. Presence in Pixel 4 XL is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM8150A'], ['Manufacturer', 'Qualcomm'], ['Role', 'PMIC (teardown-stated)'], ['Documented in', 'Pixel 4 XL — iFixit 127320'], ['Pinout', 'Not public ⚠ (datasheet gated)']],
      datasheet: { label: 'Pixel 4 XL Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Google+Pixel+4+XL+Teardown/127320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pm8150s', name: 'Qualcomm PM8150S PMIC', cat: 'Passive Components', aliases: ['pm8150s'],
      voltage: 'Teardown-documented PMIC (Pixel 4 XL) · datasheet gated', summary: 'Qualcomm power-management IC documented verbatim in the Pixel 4 XL teardown (iFixit 127320).',
      lead: 'The **Qualcomm PM8150S** is documented by exact part number in the Pixel 4 XL teardown (iFixit guide 127320) as a power management IC. No public pinout asserted.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — presence-only entry.',
      wiringNote: 'Placeholder groups only. Presence in Pixel 4 XL is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM8150S'], ['Manufacturer', 'Qualcomm'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Pixel 4 XL — iFixit 127320'], ['Pinout', 'Not public ⚠ (datasheet gated)']],
      datasheet: { label: 'Pixel 4 XL Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Google+Pixel+4+XL+Teardown/127320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-max77826', name: 'Maxim MAX77826 Companion PMIC', cat: 'Passive Components', aliases: ['max77826', 'maxim companion pmic'],
      voltage: 'Teardown-documented PMIC (Pixel 4 XL) · pinout not shown', summary: 'Maxim companion PMIC documented verbatim in the Pixel 4 XL teardown (iFixit 127320).',
      lead: 'The **Maxim MAX77826** is documented by exact part number in the Pixel 4 XL teardown (iFixit guide 127320) as a companion PMIC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Pixel 4 XL is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'MAX77826'], ['Manufacturer', 'Maxim'], ['Role', 'Companion PMIC (teardown-stated)'], ['Documented in', 'Pixel 4 XL — iFixit 127320'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Pixel 4 XL Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Google+Pixel+4+XL+Teardown/127320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pm8250', name: 'Qualcomm PM8250 PMIC', cat: 'Passive Components', aliases: ['pm8250'],
      voltage: 'Teardown-documented PMIC (Galaxy S20 Ultra) · pinout not shown', summary: 'Qualcomm power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Qualcomm PM8250** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM8250'], ['Manufacturer', 'Qualcomm'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pm8150c', name: 'Qualcomm PM8150C PMIC', cat: 'Passive Components', aliases: ['pm8150c'],
      voltage: 'Teardown-documented PMIC (Galaxy S20 Ultra) · pinout not shown', summary: 'Qualcomm power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Qualcomm PM8150C** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM8150C'], ['Manufacturer', 'Qualcomm'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pmx55', name: 'Qualcomm PMX55 PMIC', cat: 'Passive Components', aliases: ['pmx55'],
      voltage: 'Teardown-documented PMIC (Galaxy S20 Ultra) · pinout not shown', summary: 'Qualcomm power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Qualcomm PMX55** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PMX55'], ['Manufacturer', 'Qualcomm'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pm3003a', name: 'Qualcomm PM3003A Power IC', cat: 'Passive Components', aliases: ['pm3003a'],
      voltage: 'Teardown-documented IC (Galaxy S20 Ultra) · pinout not shown', summary: 'Qualcomm power-management part documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Qualcomm PM3003A** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) under power management.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PM3003A'], ['Manufacturer', 'Qualcomm'], ['Role', 'Power management (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-max77705c', name: 'Maxim MAX77705C Power IC', cat: 'Passive Components', aliases: ['max77705c', 'max77705'],
      voltage: 'Teardown-documented IC (Galaxy S20 Ultra) · pinout not shown', summary: 'Maxim power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Maxim MAX77705C** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'MAX77705C'], ['Manufacturer', 'Maxim'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sm3080', name: 'Silicon Mitus SM3080 Power IC', cat: 'Passive Components', aliases: ['sm3080', 'silicon mitus pmic'],
      voltage: 'Teardown-documented IC (Galaxy S20 Ultra) · pinout not shown', summary: 'Silicon Mitus power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Silicon Mitus SM3080** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'SM3080'], ['Manufacturer', 'Silicon Mitus'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-s2miw04x', name: 'Samsung S2MIW04X Power IC', cat: 'Passive Components', aliases: ['s2miw04x'],
      voltage: 'Teardown-documented IC (Galaxy S20 Ultra) · pinout not shown', summary: 'Samsung power-management IC documented verbatim in the Galaxy S20 Ultra teardown (iFixit 131607).',
      lead: 'The **Samsung S2MIW04X** is documented by exact part number in the Galaxy S20 Ultra teardown (iFixit guide 131607) as a power management IC.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S20 Ultra is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'S2MIW04X'], ['Manufacturer', 'Samsung'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'Galaxy S20 Ultra — iFixit 131607'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S20 Ultra Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S20+Ultra+Teardown/131607' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00383-a0', name: 'Apple/Dialog 338S00383-A0 PMIC', cat: 'Passive Components', aliases: ['338s00383-a0', '338s00383'],
      voltage: 'Teardown-documented PMIC (iPhone XS) · pinout not shown', summary: 'Apple/Dialog power-management IC (338S00383-A0) documented in the iPhone XS/XS Max teardown (iFixit 113021).',
      lead: 'The **Apple/Dialog 338S00383-A0** is documented by exact number in the iPhone XS/XS Max teardown (iFixit guide 113021, Steps 8/10) as a power management IC, maker worded “Apple/Dialog Semiconductor”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone XS/XS Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '338S00383-A0'], ['Manufacturer', 'Apple/Dialog Semiconductor'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone XS/XS Max — iFixit 113021'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone XS/XS Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+XS+and+XS+Max+Teardown/113021' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00375', name: 'Apple/Dialog 338S00375 System PMIC', cat: 'Passive Components', aliases: ['338s00375'],
      voltage: 'Teardown-documented PMIC (iPhone XS) · pinout not shown', summary: 'Apple/Dialog system power-management IC (338S00375) documented in the iPhone XS/XS Max teardown (iFixit 113021).',
      lead: 'The **Apple/Dialog 338S00375** is documented by exact number in the iPhone XS/XS Max teardown (iFixit guide 113021) as a system power management IC, maker worded “Apple/Dialog Semiconductor”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone XS/XS Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '338S00375'], ['Manufacturer', 'Apple/Dialog Semiconductor'], ['Role', 'System power management IC (teardown-stated)'], ['Documented in', 'iPhone XS/XS Max — iFixit 113021'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone XS/XS Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+XS+and+XS+Max+Teardown/113021' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00456', name: 'Apple 338S00456 PMIC', cat: 'Passive Components', aliases: ['338s00456'],
      voltage: 'Teardown-documented PMIC (iPhone XS) · pinout not shown', summary: 'Apple power-management IC (338S00456) documented in the iPhone XS/XS Max teardown (iFixit 113021).',
      lead: 'The **Apple 338S00456** is documented by exact number in the iPhone XS/XS Max teardown (iFixit guide 113021) as a power management IC, maker worded “Apple”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone XS/XS Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '338S00456'], ['Manufacturer', 'Apple'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone XS/XS Max — iFixit 113021'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone XS/XS Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+XS+and+XS+Max+Teardown/113021' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-pmb6829', name: 'Intel PMB6829 Power IC', cat: 'Passive Components', aliases: ['pmb6829', 'intel pmb6829'],
      voltage: 'Teardown-documented IC (iPhone XS) · pinout not shown', summary: 'Intel power-management IC (PMB6829) documented in the iPhone XS/XS Max teardown (iFixit 113021) — the modem-era companion part.',
      lead: 'The **Intel PMB6829** is documented by exact part number in the iPhone XS/XS Max teardown (iFixit guide 113021) as a power management IC, maker worded “Intel”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone XS/XS Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'PMB6829'], ['Manufacturer', 'Intel'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone XS/XS Max — iFixit 113021'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone XS/XS Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+XS+and+XS+Max+Teardown/113021' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-343s00437', name: 'Apple 343S00437 PMIC', cat: 'Passive Components', aliases: ['343s00437'],
      voltage: 'Teardown-documented PMIC (iPhone 12 Pro Max) · pinout not shown', summary: 'Apple power-management IC (343S00437) documented in the iPhone 12 Pro Max teardown (iFixit 138640 Step 10).',
      lead: 'The **Apple 343S00437** is documented by exact number in the iPhone 12 Pro Max teardown (iFixit guide 138640 Step 10) as a power management IC, maker worded “Apple” only (Dialog manufacture is not stated there for the 343S series).',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 12 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '343S00437'], ['Manufacturer', 'Apple'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone 12 Pro Max — iFixit 138640 Step 10'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 12 Pro Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+12+Pro+Max+Teardown/138640' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00564-b0', name: 'Apple 338S00564-B0 PMIC', cat: 'Passive Components', aliases: ['338s00564-b0', '338s00564'],
      voltage: 'Teardown-documented PMIC (iPhone 12 Pro Max) · pinout not shown', summary: 'Apple power-management IC (338S00564-B0) documented in the iPhone 12 Pro Max teardown (iFixit 138640).',
      lead: 'The **Apple 338S00564-B0** is documented by exact number in the iPhone 12 Pro Max teardown (iFixit guide 138640) as a power management IC, maker worded “Apple”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 12 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '338S00564-B0'], ['Manufacturer', 'Apple'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone 12 Pro Max — iFixit 138640'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 12 Pro Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+12+Pro+Max+Teardown/138640' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-stb601a', name: 'STMicroelectronics STB601A Power IC', cat: 'Passive Components', aliases: ['stb601a', 'stb601'],
      voltage: 'Teardown-documented IC (iPhone 12 Pro Max) · pinout not shown', summary: 'ST power-management IC (STB601A) documented in the iPhone 12 Pro Max teardown (iFixit 138640).',
      lead: 'The **STMicroelectronics STB601A** is documented by exact part number in the iPhone 12 Pro Max teardown (iFixit guide 138640) as a power management IC. (A similar STB601A0 marking in iPhone XS teardown had only a “possibly for Face ID” role guess — excluded as hedged.)',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 12 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'STB601A'], ['Manufacturer', 'STMicroelectronics'], ['Role', 'Power management IC (teardown-stated)'], ['Documented in', 'iPhone 12 Pro Max — iFixit 138640'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 12 Pro Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+12+Pro+Max+Teardown/138640' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-tps68836', name: 'TI TPS68836 Display Power IC', cat: 'Passive Components', aliases: ['tps68836'],
      voltage: 'Teardown-documented IC (iPhone 12 Pro Max) · pinout not shown', summary: 'TI display power-management IC (TPS68836) documented in the iPhone 12 Pro Max teardown (iFixit 138640 Steps 11/13).',
      lead: 'The **TI TPS68836** is documented by exact part number in the iPhone 12 Pro Max teardown (iFixit guide 138640) with teardown-stated role “display power management”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/OUT) — ball map not published in the teardown source. (A separate “likely display PMIC” 338S00616 marking on the same page was hedged and excluded.)',
      wiringNote: 'Placeholder groups only. Presence in iPhone 12 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'TPS68836'], ['Manufacturer', 'Texas Instruments'], ['Role', 'Display power management (teardown-stated)'], ['Documented in', 'iPhone 12 Pro Max — iFixit 138640'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 12 Pro Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+12+Pro+Max+Teardown/138640' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sdx55m', name: 'Qualcomm SDX55M Modem', cat: 'Passive Components', aliases: ['sdx55m', 'snapdragon x55 iphone', 'sd x55m'],
      voltage: 'Teardown-documented modem (iPhone 12 Pro Max) · ball map not shown', summary: 'Qualcomm X55-family modem (SDX55M) documented in the iPhone 12 Pro Max teardown (iFixit 138640 Step 10).',
      lead: 'The **Qualcomm SDX55M** (X55 family) is documented by exact die ID in the iPhone 12 Pro Max teardown (iFixit guide 138640 Step 10), alongside SDR865/SMR526 companions. ⚠ Evidence rests on a Pro Max teardown unit — vanilla iPhone 12 modem die was not chip-ID’d in fetched pages.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — modem ball maps are not published in teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 12 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SDX55M'], ['Manufacturer', 'Qualcomm'], ['Role', 'Cellular modem, X55 family (teardown-stated)'], ['Documented in', 'iPhone 12 Pro Max — iFixit 138640 Step 10'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 12 Pro Max Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+12+Pro+Max+Teardown/138640' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sdx60m', name: 'Qualcomm SDX60M Modem', cat: 'Passive Components', aliases: ['sdx60m', 'snapdragon x60 iphone'],
      voltage: 'Teardown-documented modem (iPhone 13 Pro) · ball map not shown', summary: 'Qualcomm X60 modem (SDX60M) documented in the iPhone 13 Pro teardown (iFixit 144928 Step 8); SDR868 companion is “most likely” only — excluded.',
      lead: 'The **Qualcomm SDX60M** (X60) is documented by exact die ID in the iPhone 13 Pro teardown (iFixit guide 144928 Step 8); the companion SDR868 is worded “most likely” there and is ⚠ excluded as hedged. Evidence is a Pro teardown unit — vanilla iPhone 13 die not chip-ID’d in fetched pages.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — modem ball maps are not published in teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 13 Pro is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SDX60M'], ['Manufacturer', 'Qualcomm'], ['Role', 'Cellular modem, X60 (teardown-stated)'], ['Documented in', 'iPhone 13 Pro — iFixit 144928 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 13 Pro Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+13+Pro+Teardown/144928' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sdx65m', name: 'Qualcomm SDX65M Modem', cat: 'Passive Components', aliases: ['sdx65m', 'snapdragon x65 iphone'],
      voltage: 'Teardown-documented modem (iPhone 14 Pro Max) · ball map not shown', summary: 'Qualcomm X65 modem (SDX65M) documented in the iPhone 14 Pro Max Chip ID teardown (iFixit 153224 Step 9).',
      lead: 'The **Qualcomm SDX65M** (X65) is documented by exact die ID in the iPhone 14 Pro Max (US, A2651) Chip ID teardown (iFixit guide 153224 Step 9), with SDR735/SMR546 companions. ⚠ Pro Max unit evidence only — vanilla iPhone 14 die not chip-ID’d in fetched pages.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — modem ball maps are not published in teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 14 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SDX65M'], ['Manufacturer', 'Qualcomm'], ['Role', 'Cellular modem, X65 (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max — iFixit 153224 Step 9'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 14 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+14+Pro+Max+Chip+ID/153224' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sdx70m', name: 'Qualcomm SDX70M Modem', cat: 'Passive Components', aliases: ['sdx70m', 'snapdragon x70 iphone'],
      voltage: 'Teardown-documented modem (iPhone 15 Pro Max) · ball map not shown', summary: 'Qualcomm X70 modem (SDX70M) documented in the iPhone 15 Pro Max Chip ID teardown (iFixit 165320 Step 8) — not the Snapdragon-platform X70 die directly.',
      lead: 'The **Qualcomm SDX70M** (X70) is documented by exact die ID in the iPhone 15 Pro Max (US) Chip ID teardown (iFixit guide 165320 Step 8), with SDR735/SMR546 companions. ⚠ Pro Max unit evidence only — vanilla iPhone 15 die not chip-ID’d in fetched pages.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — modem ball maps are not published in teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 15 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SDX70M'], ['Manufacturer', 'Qualcomm'], ['Role', 'Cellular modem, X70 (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max — iFixit 165320 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sdx71m-000', name: 'Qualcomm SDX71M-000 Modem', cat: 'Passive Components', aliases: ['sdx71m-000', 'sdx71m', 'iphone 16 modem'],
      voltage: 'Teardown-documented modem (iPhone 16 Pro) · ball map not shown', summary: 'Qualcomm SDX71M-000 modem documented in the iPhone 16 Pro Chip ID teardown — contradicts pre-launch “X75 in iPhone 16” reports.',
      lead: 'The **Qualcomm SDX71M-000** (X71 family) is documented by exact die ID in the iPhone 16 Pro (US) Chip ID teardown (iFixit guide 177358 Step 5), with SDR735-001/SMR546-002 companions. Correction: pre-launch “X75 in iPhone 16” reports are contradicted by this die ID — do not list iPhone 16 as X75. ⚠ Pro unit evidence only.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — modem ball maps are not published in teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 16 Pro is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SDX71M-000'], ['Manufacturer', 'Qualcomm'], ['Role', 'Cellular modem, X71 family (teardown-stated)'], ['Documented in', 'iPhone 16 Pro — iFixit Chip ID 177358 Step 5'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 16 Pro Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+16+Pro+Chip+ID/177358' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-apple-c1', name: 'Apple C1 Cellular Modem', cat: 'Passive Components', aliases: ['apple c1', 'c1 modem', 'iphone 16e modem'],
      voltage: 'Apple-designed modem (iPhone 16e) · ball map not public', summary: 'Apple first cellular modem, debuting in iPhone 16e per Apple Newsroom — the exception in the Qualcomm iPhone line.',
      lead: 'The **Apple C1** is described by Apple (Newsroom, Feb 2025) as “the first cellular modem designed by Apple”, debuting in iPhone 16e. No Apple-published modem part number or ball map was found in fetched sources — this entry records the Apple-stated existence/role only.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — no modem ball map is public in fetched sources.',
      wiringNote: 'Placeholder groups only. Role/existence are Apple-stated (Newsroom); no teardown die ID was fetched for this pass.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'APPLE C1'], ['Manufacturer', 'Apple'], ['Role', 'Cellular modem — first Apple-designed (Apple-stated)'], ['Documented in', 'iPhone 16e — Apple Newsroom Feb 2025'], ['Pinout', 'Not public ⚠']],
      datasheet: { label: 'Apple debuts iPhone 16e — Apple Newsroom', url: 'https://www.apple.com/newsroom/2025/02/apple-debuts-iphone-16e-a-powerful-new-member-of-the-iphone-16-family/' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-wcn6851', name: 'Qualcomm WCN6851 Wi-Fi/BT Combo SoC', cat: 'Passive Components', aliases: ['wcn6851', 'qualcomm wcn6851'],
      voltage: 'Teardown-documented combo SoC (Xiaomi Mi 11) · ball map not shown', summary: 'Qualcomm Wi-Fi 6 / BT 5.2 combo SoC (WCN6851) documented verbatim in the Xiaomi Mi 11 teardown (iFixit 141047 Step 6).',
      lead: 'The **Qualcomm WCN6851** is documented by exact part number in the Xiaomi Mi 11 teardown (iFixit guide 141047 Step 6) worded “Wi-Fi/BT 5.2 WCN 6851 Wi-Fi 6 wireless combo SoC”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Xiaomi Mi 11 is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'WCN6851'], ['Manufacturer', 'Qualcomm'], ['Role', 'Wi-Fi 6 / BT 5.2 combo SoC (teardown-stated)'], ['Documented in', 'Xiaomi Mi 11 — iFixit 141047 Step 6'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Xiaomi Mi 11 Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Xiaomi+Mi+11+Teardown/141047' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-wcn3998', name: 'Qualcomm WCN3998 Wi-Fi/BT Combo', cat: 'Passive Components', aliases: ['wcn3998', 'qualcomm atheros wcn3998'],
      voltage: 'Teardown-documented combo (OnePlus Nord) · ball map not shown', summary: 'Qualcomm Atheros Wi-Fi 6-ready / Bluetooth 5 combo (WCN3998) documented in the OnePlus Nord teardown (iFixit 135734 Step 9).',
      lead: 'The **Qualcomm Atheros WCN3998** is documented by exact part number in the OnePlus Nord teardown (iFixit guide 135734 Step 9) worded “Wi-Fi 6-ready Chipset with Bluetooth 5…”.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in OnePlus Nord is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'WCN3998'], ['Manufacturer', 'Qualcomm Atheros'], ['Role', 'Wi-Fi 6-ready / BT 5.0 combo (teardown-stated)'], ['Documented in', 'OnePlus Nord — iFixit 135734 Step 9'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'OnePlus Nord Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/OnePlus+Nord+Teardown/135734' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-bcm4358', name: 'Broadcom BCM4358 Wi-Fi Client', cat: 'Passive Components', aliases: ['bcm4358', 'broadcom bcm4358'],
      voltage: 'Teardown-documented chip (Nexus 6P) · ball map not shown', summary: 'Broadcom BCM4358 documented in the Nexus 6P teardown (iFixit 51660 Step 15) — caption states Wi-Fi client only (BT combo not worded).',
      lead: 'The **Broadcom BCM4358** is documented by exact part number in the Nexus 6P teardown (iFixit guide 51660 Step 15), captioned “5G WiFi 802.11ac client”. ⚠ Partial: the caption labels it a Wi-Fi client only — Bluetooth combo function is not worded in that caption and is not asserted here.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — ball map not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Nexus 6P is teardown-documented (Wi-Fi wording only).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'BCM4358'], ['Manufacturer', 'Broadcom'], ['Role', 'Wi-Fi 802.11ac client (teardown caption) ⚠ BT not worded'], ['Documented in', 'Nexus 6P — iFixit 51660 Step 15'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Nexus 6P Teardown — iFixit', url: 'https://www.ifixit.com/Teardown/Nexus+6P+Teardown/51660' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-cs35l42', name: 'Cirrus Logic CS35L42 Audio Amplifier', cat: 'Passive Components', aliases: ['cs35l42', 'cirrus audio amp', 'cs35l42 phone amp'],
      voltage: 'Teardown-documented part (S23 Ultra) · pinout not shown', summary: 'Cirrus Logic haptic/audio amplifier IC documented verbatim in the Galaxy S23 Ultra Chip ID teardown — presence verified, pinout not claimed.',
      lead: 'The **CS35L42** is a Cirrus Logic audio amplifier documented by exact part number in the Galaxy S23 Ultra Chip ID teardown (iFixit guide 158052, Steps 1 and 5). This entry records the teardown-documented presence; no pinout is asserted from that source.',
      how: 'Grouped pins below are a simulator placeholder (power/ground/control/output groups) — the teardown does not publish a pin map. Do not infer earpiece-vs-loudspeaker assignment: the guide lists the part on both board sides without assigning channels.',
      wiringNote: 'Placeholder groups only (VBAT/GND/CTRL/OUT). Presence in Galaxy S23 Ultra is teardown-documented; electrical pinout requires the Cirrus datasheet.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', 'CS35L42'], ['Manufacturer', 'Cirrus Logic'], ['Role', 'Audio amplifier (teardown-stated)'], ['Documented in', 'Galaxy S23 Ultra — iFixit Chip ID 158052'], ['Pinout', 'Not shown (teardown source) ⚠']],
      datasheet: { label: 'Galaxy S23 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Galaxy+S23+Ultra+Chip+ID/158052' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-cs40l26', name: 'Cirrus Logic CS40L26 Haptic Driver', cat: 'Passive Components', aliases: ['cs40l26', 'cirrus haptic driver'],
      voltage: 'Teardown-documented part (S23 Ultra) · pinout not shown', summary: 'Cirrus Logic haptic driver documented verbatim in the Galaxy S23 Ultra Chip ID teardown (OPN as printed, no suffix added).',
      lead: 'The **CS40L26** is a Cirrus Logic haptic driver documented by exact part number in the Galaxy S23 Ultra Chip ID teardown (iFixit guide 158052, Step 1). The OPN is reported exactly as printed — no “-26B” style suffix is inferred.',
      how: 'Grouped pins below are a simulator placeholder; the teardown publishes no pin map for this part.',
      wiringNote: 'Placeholder groups only (VBAT/GND/CTRL/OUT). Presence in Galaxy S23 Ultra is teardown-documented; pinout requires the Cirrus datasheet.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Haptic output group (placeholder)', 132, 120]],
      specs: [['Device', 'CS40L26'], ['Manufacturer', 'Cirrus Logic'], ['Role', 'Haptic driver (teardown-stated)'], ['Documented in', 'Galaxy S23 Ultra — iFixit Chip ID 158052'], ['Pinout', 'Not shown (teardown source) ⚠']],
      datasheet: { label: 'Galaxy S23 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Galaxy+S23+Ultra+Chip+ID/158052' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00537', name: 'Apple 338S00537 Audio Amplifier', cat: 'Passive Components', aliases: ['338s00537', 'apple audio amp', 'iphone audio amplifier ic'],
      voltage: 'Teardown-documented part (iPhone 14/15 Pro Max) · pinout not shown', summary: 'Apple-marked audio amplifier (338S00537) documented in iPhone 14 Pro Max and 15 Pro Max Chip ID teardowns.',
      lead: 'The **Apple 338S00537** is an audio amplifier documented verbatim in both the iPhone 14 Pro Max Chip ID (iFixit 153224, Steps 1 and 8, maker worded “Apple/Cirrus Logic”) and iPhone 15 Pro Max Chip ID (iFixit 165320, Steps 1 and 4, maker worded “Apple” only) teardowns. No commercial Cirrus OPN is documented for these phones — do not infer one.',
      how: 'Grouped pins below are a simulator placeholder; neither teardown publishes a pin map or assigns earpiece/loudspeaker channels.',
      wiringNote: 'Placeholder groups only (VBAT/GND/CTRL/OUT). Presence in iPhone 14/15 Pro Max is teardown-documented; pinout requires a datasheet.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Output group (placeholder)', 132, 120]],
      specs: [['Device', '338S00537'], ['Manufacturer', 'Apple (14PM teardown: Apple/Cirrus Logic)'], ['Role', 'Audio amplifier (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max + 15 Pro Max Chip ID'], ['Pinout', 'Not shown (teardown source) ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00738', name: 'Apple 338S00738 Audio Codec', cat: 'Passive Components', aliases: ['338s00738', 'apple audio codec', 'iphone 14 pro max codec'],
      voltage: 'Teardown-documented part (iPhone 14 Pro Max) · pinout not shown', summary: 'Apple/Cirrus-marked audio codec (338S00738) documented in the iPhone 14 Pro Max Chip ID teardown (Step 5).',
      lead: 'The **Apple 338S00738** is an audio codec (not an amplifier) documented in the iPhone 14 Pro Max Chip ID teardown, iFixit guide 153224 Step 5, maker worded “Apple/Cirrus Logic”. No commercial Cirrus OPN is documented on that page.',
      how: 'Grouped pins below are a simulator placeholder; the teardown publishes no pin map.',
      wiringNote: 'Placeholder groups only (VBAT/GND/CTRL/OUT). Presence is teardown-documented; pinout requires a datasheet.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Audio group (placeholder)', 132, 120]],
      specs: [['Device', '338S00738'], ['Manufacturer', 'Apple/Cirrus Logic (teardown wording)'], ['Role', 'Audio codec (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max — iFixit Chip ID 153224'], ['Pinout', 'Not shown (teardown source) ⚠']],
      datasheet: { label: 'iPhone 14 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+14+Pro+Max+Chip+ID/153224' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-338s00739', name: 'Apple 338S00739 Audio Codec', cat: 'Passive Components', aliases: ['338s00739', 'apple audio codec 15', 'iphone 15 pro max codec'],
      voltage: 'Teardown-documented part (iPhone 15 Pro Max) · pinout not shown', summary: 'Apple audio codec (338S00739) documented in the iPhone 15 Pro Max Chip ID teardown (Step 4), maker worded “Apple”.',
      lead: 'The **Apple 338S00739** is an audio codec documented in the iPhone 15 Pro Max Chip ID teardown, iFixit guide 165320 Step 4. No commercial Cirrus OPN is documented for this phone — do not infer one from the 338S number.',
      how: 'Grouped pins below are a simulator placeholder; the teardown publishes no pin map.',
      wiringNote: 'Placeholder groups only (VBAT/GND/CTRL/OUT). Presence is teardown-documented; pinout requires a datasheet.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['OUT', 'OUT', 'signal', 'Audio group (placeholder)', 132, 120]],
      specs: [['Device', '338S00739'], ['Manufacturer', 'Apple (teardown wording)'], ['Role', 'Audio codec (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max — iFixit Chip ID 165320'], ['Pinout', 'Not shown (teardown source) ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-afem-8234', name: 'Broadcom AFEM-8234 RF Front-End Module', cat: 'Passive Components', aliases: ['afem-8234', 'broadcom fem iphone'],
      voltage: 'Teardown-documented FEM (iPhone 15 Pro Max) · ball map not shown', summary: 'Broadcom front-end module documented verbatim in the iPhone 15 Pro Max Chip ID teardown (Step 8).',
      lead: 'The **Broadcom AFEM-8234** is a front-end module documented by exact part number in the iPhone 15 Pro Max (US) Chip ID teardown, iFixit guide 165320 Step 8. Function subdivision (PA/LNA/filter) is not stated by the teardown and is not inferred here.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 15 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'AFEM-8234'], ['Manufacturer', 'Broadcom'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max (US) — iFixit 165320 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sky58440-11', name: 'Skyworks SKY58440-11 RF Front-End Module', cat: 'Passive Components', aliases: ['sky58440-11', 'sky58440', 'skyworks fem'],
      voltage: 'Teardown-documented FEM (iPhone 15 Pro Max) · ball map not shown', summary: 'Skyworks front-end module documented verbatim in the iPhone 15 Pro Max Chip ID teardown (Step 8).',
      lead: 'The **Skyworks SKY58440-11** is a front-end module documented by exact part number in the iPhone 15 Pro Max (US) Chip ID teardown, iFixit guide 165320 Step 8. Subdivision beyond “front-end module” is not teardown-stated.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 15 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SKY58440-11'], ['Manufacturer', 'Skyworks'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max (US) — iFixit 165320 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-qm76305', name: 'Qorvo QM76305 RF Front-End Module', cat: 'Passive Components', aliases: ['qm76305', 'qorvo fem'],
      voltage: 'Teardown-documented FEM (iPhone 15 Pro Max) · ball map not shown', summary: 'Qorvo front-end module documented verbatim in the iPhone 15 Pro Max Chip ID teardown (Step 8).',
      lead: 'The **Qorvo QM76305** is a front-end module documented by exact part number in the iPhone 15 Pro Max (US) Chip ID teardown, iFixit guide 165320 Step 8.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 15 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'QM76305'], ['Manufacturer', 'Qorvo'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max (US) — iFixit 165320 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-afem-8245', name: 'Broadcom AFEM-8245 RF Front-End Module', cat: 'Passive Components', aliases: ['afem-8245', 'broadcom fem 8245'],
      voltage: 'Teardown-documented FEM (iPhone 14/15 Pro Max) · ball map not shown', summary: 'Broadcom front-end module documented in both iPhone 15 Pro Max (Step 9) and 14 Pro Max (Step 7) Chip ID teardowns.',
      lead: 'The **Broadcom AFEM-8245** is a front-end module documented by exact part number in the iPhone 15 Pro Max Chip ID (iFixit 165320 Step 9) and iPhone 14 Pro Max Chip ID (iFixit 153224 Step 7).',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown sources.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 14/15 Pro Max is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'AFEM-8245'], ['Manufacturer', 'Broadcom'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 15 Pro Max (165320 S9) + 14 Pro Max (153224 S7)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 15 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/iPhone+15+Pro+Max+Chip+ID/165320' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-afem-8231', name: 'Broadcom AFEM-8231 RF Front-End Module', cat: 'Passive Components', aliases: ['afem-8231', 'broadcom fem 8231'],
      voltage: 'Teardown-documented FEM (iPhone 14 Pro Max) · ball map not shown', summary: 'Broadcom front-end module documented verbatim in the iPhone 14 Pro Max Chip ID teardown (Step 9).',
      lead: 'The **Broadcom AFEM-8231** is a front-end module documented by exact part number in the iPhone 14 Pro Max (US, A2651) Chip ID teardown, iFixit guide 153224 Step 9.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 14 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'AFEM-8231'], ['Manufacturer', 'Broadcom'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max (US) — iFixit 153224 Step 9'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 14 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+14+Pro+Max+Chip+ID/153224' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sky58290-20', name: 'Skyworks SKY58290-20 RF Front-End Module', cat: 'Passive Components', aliases: ['sky58290-20', 'sky58290'],
      voltage: 'Teardown-documented FEM (iPhone 14 Pro Max) · ball map not shown', summary: 'Skyworks front-end module documented verbatim in the iPhone 14 Pro Max Chip ID teardown (Step 9).',
      lead: 'The **Skyworks SKY58290-20** is a front-end module documented by exact part number in the iPhone 14 Pro Max (US, A2651) Chip ID teardown, iFixit guide 153224 Step 9.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 14 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SKY58290-20'], ['Manufacturer', 'Skyworks'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max (US) — iFixit 153224 Step 9'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 14 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+14+Pro+Max+Chip+ID/153224' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-afem-8240', name: 'Broadcom AFEM-8240 RF Front-End Module', cat: 'Passive Components', aliases: ['afem-8240', 'broadcom fem 8240'],
      voltage: 'Teardown-documented FEM (iPhone 14 Pro Max) · ball map not shown', summary: 'Broadcom front-end module documented verbatim in the iPhone 14 Pro Max Chip ID teardown (Step 10).',
      lead: 'The **Broadcom AFEM-8240** is a front-end module documented by exact part number in the iPhone 14 Pro Max (US, A2651) Chip ID teardown, iFixit guide 153224 Step 10.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in iPhone 14 Pro Max (US) is teardown-documented.',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'AFEM-8240'], ['Manufacturer', 'Broadcom'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'iPhone 14 Pro Max (US) — iFixit 153224 Step 10'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'iPhone 14 Pro Max Chip ID — iFixit', url: 'https://www.ifixit.com/Guide/iPhone+14+Pro+Max+Chip+ID/153224' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-afem-9146', name: 'Broadcom AFEM-9146 RF Front-End Module', cat: 'Passive Components', aliases: ['afem-9146', 'broadcom fem 9146'],
      voltage: 'Teardown-documented FEM (Galaxy S22 Ultra) · ball map not shown', summary: 'Broadcom front-end module documented verbatim in the Galaxy S22 Ultra Chip ID teardown (Step 7).',
      lead: 'The **Broadcom AFEM-9146** is a front-end module documented by exact part number in the Galaxy S22 Ultra Chip ID teardown, iFixit guide 148073 Step 7. Teardown region is not stated — other-region BOMs are unverified.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S22 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'AFEM-9146'], ['Manufacturer', 'Broadcom'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'Galaxy S22 Ultra — iFixit 148073 Step 7'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S22 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S22+Ultra+Chip+ID/148073' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sky58083-11', name: 'Skyworks SKY58083-11 RF Front-End Module', cat: 'Passive Components', aliases: ['sky58083-11', 'sky58083'],
      voltage: 'Teardown-documented FEM (Galaxy S22 Ultra) · ball map not shown', summary: 'Skyworks front-end module documented verbatim in the Galaxy S22 Ultra Chip ID teardown (Step 7).',
      lead: 'The **Skyworks SKY58083-11** is a front-end module documented by exact part number in the Galaxy S22 Ultra Chip ID teardown, iFixit guide 148073 Step 7 (region unstated).',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S22 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SKY58083-11'], ['Manufacturer', 'Skyworks'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'Galaxy S22 Ultra — iFixit 148073 Step 7'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S22 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S22+Ultra+Chip+ID/148073' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-qpm6815', name: 'Qualcomm QPM6815 RF Front-End Module', cat: 'Passive Components', aliases: ['qpm6815', 'qualcomm fem'],
      voltage: 'Teardown-documented FEM (Galaxy S22 Ultra) · ball map not shown', summary: 'Qualcomm front-end module documented verbatim in the Galaxy S22 Ultra Chip ID teardown (Step 7).',
      lead: 'The **Qualcomm QPM6815** is a front-end module documented by exact part number in the Galaxy S22 Ultra Chip ID teardown, iFixit guide 148073 Step 7 (region unstated).',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S22 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'QPM6815'], ['Manufacturer', 'Qualcomm'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'Galaxy S22 Ultra — iFixit 148073 Step 7'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S22 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S22+Ultra+Chip+ID/148073' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-qdm3572', name: 'Qualcomm QDM3572 Antenna Switch Module', cat: 'Passive Components', aliases: ['qdm3572', 'antenna switch module'],
      voltage: 'Teardown-documented switch module (S22 Ultra) · ball map not shown', summary: 'Qualcomm antenna switch module (not a tuner) documented verbatim in the Galaxy S22 Ultra Chip ID teardown (Step 7).',
      lead: 'The **Qualcomm QDM3572** is documented in the Galaxy S22 Ultra Chip ID teardown (iFixit 148073 Step 7) as an antenna switch module — a switch, not an antenna tuner; no tuner part was confirmed in the teardowns fetched.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — module ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S22 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'QDM3572'], ['Manufacturer', 'Qualcomm'], ['Role', 'Antenna switch module (teardown-stated, not a tuner)'], ['Documented in', 'Galaxy S22 Ultra — iFixit 148073 Step 7'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S22 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S22+Ultra+Chip+ID/148073' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-qpm7815a-001', name: 'Qualcomm QPM7815A-001 RF Front-End Module', cat: 'Passive Components', aliases: ['qpm7815a-001', 'qpm7815a'],
      voltage: 'Teardown-documented FEM (Galaxy S25 Ultra) · ball map not shown', summary: 'Qualcomm front-end module documented verbatim in the Galaxy S25 Ultra Chip ID teardown (Step 8).',
      lead: 'The **Qualcomm QPM7815A-001** is a front-end module documented by exact part number (including suffix) in the Galaxy S25 Ultra Chip ID teardown, iFixit guide 181690 Step 8 (region unstated).',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source.',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S25 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'QPM7815A-001'], ['Manufacturer', 'Qualcomm'], ['Role', 'Front-end module (teardown-stated)'], ['Documented in', 'Galaxy S25 Ultra — iFixit 181690 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Galaxy S25 Ultra Chip ID — iFixit', url: 'https://www.ifixit.com/Teardown/Samsung+Galaxy+S25+Ultra+Chip+ID/181690' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'ic-sky58093-11', name: 'Skyworks SKY58093-11 Low-Band FEM', cat: 'Passive Components', aliases: ['sky58093-11', 'sky58093 low band'],
      voltage: 'Teardown-documented FEM (Galaxy S25 Ultra) · ball map not shown', summary: 'Skyworks low-band TX-RX FEM (PA + LNA per Skyworks) documented in the Galaxy S25 Ultra Chip ID teardown (Step 8).',
      lead: 'The **Skyworks SKY58093-11** is documented in the Galaxy S25 Ultra Chip ID teardown (iFixit 181690 Step 8) and described by Skyworks as a low-band TX-RX front-end module with LTE/GSM PA blocks and LNAs — the subdivision here is manufacturer-stated, unlike the teardown-only FEM rows.',
      how: 'Placeholder pin groups below (VBAT/GND/CTRL/RF) — FEM ball maps are not published in the teardown source. (The same teardown lists two Murata FEMs with no OPN — unverifiable, not entered.)',
      wiringNote: 'Placeholder groups only. Presence in Galaxy S25 Ultra is teardown-documented (region unstated).',
      pins: [['VBAT', 'VBAT', 'power', 'Supply group (placeholder)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['RF', 'RF', 'signal', 'RF port group (placeholder)', 132, 120]],
      specs: [['Device', 'SKY58093-11'], ['Manufacturer', 'Skyworks'], ['Role', 'Low-band TX-RX FEM: PA + LNA (Skyworks-stated)'], ['Documented in', 'Galaxy S25 Ultra — iFixit 181690 Step 8'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'SKY58093-11 product page — Skyworks', url: 'https://www.skyworksinc.com/en/Products/Front-end-Modules/SKY58093-11' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'cd4060b', name: 'CD4060B Counter/Oscillator IC', cat: 'Passive Components', aliases: ['cd4060', 'cd4060b', '4060 counter ic', 'mc14060b'],
      voltage: '3-18V CMOS (TI) · ripple counter + oscillator', summary: 'The 14-stage binary ripple counter with built-in RC/crystal oscillator — Q4-Q10 and Q12-Q14 outputs, one chip clocks a minute hand.',
      lead: 'The **CD4060B** (TI SCHS049C; onsemi MC14060B is a pin-for-pin replacement) combines a 14-stage ripple counter with an oscillator section (pins 9/10/11): ten outputs are bonded out — Q4-Q10 plus Q12-Q14 — while Q1, Q2, Q3 and Q11 are internal stages with no pins.',
      how: 'RESET (pin 12, active-high) zeroes all stages and disables the oscillator; the counter advances on the negative transition of the clock (φI pin 11 / buffered φO pin 9). A crystal connects between pins 10-11; in RC mode pin 10 takes the timing network (RTC is that external resistor network, and the series RS is a separate 2-10×RX resistor — neither is a chip pin, despite loose tables listing “RTC/RS” as pins). ⚠ Vendor supply differs: TI recommends 3-18V (abs max 20V), while Fairchild CD4060BC recommends only 3-15V — use the exact vendor limit. Pins 9/10 are excluded from TI static drive specs (oscillator nodes, not general outputs).',
      wiringNote: 'Count outputs available: Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q12, Q13, Q14 (divide ratios 16…16384). Crystal between pins 10 (intermediate node) and 11 (Schmitt clock input); φO pin 9 is the buffered oscillator output.',
      pins: [['1', 'Q12', 'digital', 'Counter output Q12 (÷4096)', 0, 24], ['2', 'Q13', 'digital', 'Counter output Q13 (÷8192)', 0, 41], ['3', 'Q14', 'digital', 'Counter output Q14 (÷16384)', 0, 58], ['4', 'Q6', 'digital', 'Counter output Q6 (÷64)', 0, 75], ['5', 'Q5', 'digital', 'Counter output Q5 (÷32)', 0, 92], ['6', 'Q7', 'digital', 'Counter output Q7 (÷128)', 0, 109], ['7', 'Q4', 'digital', 'Counter output Q4 (÷16)', 0, 126], ['8', 'VSS', 'power', 'Ground', 0, 143],
        ['9', 'OSC_OUT', 'digital', 'Buffered oscillator output (φO; excluded from static drive specs)', 136, 143], ['10', 'OSC_MID', 'signal', 'Intermediate oscillator node (φ̄O) — crystal to pin 11', 136, 126], ['11', 'OSC_IN', 'clock', 'Clock input, Schmitt trigger (φI/CLOCK)', 136, 109], ['12', 'RESET', 'digital', 'Reset, active-high (zeroes stages, disables oscillator)', 136, 92], ['13', 'Q9', 'digital', 'Counter output Q9 (÷512)', 136, 75], ['14', 'Q8', 'digital', 'Counter output Q8 (÷256)', 136, 58], ['15', 'Q10', 'digital', 'Counter output Q10 (÷1024)', 136, 41], ['16', 'VDD', 'power', 'Supply 3-18V recommended (TI; clones differ)', 136, 24]],
      specs: [['Device', 'CD4060B'], ['Supply', '3-18V recommended (TI) ⚠ clones differ'], ['Outputs', 'Q4-Q10 + Q12-Q14 (10 bonded)'], ['Internal stages', 'Q1, Q2, Q3, Q11 (no pins)'], ['Oscillator', 'φI/φO/φ̄O pins 11/9/10 (crystal 10-11)'], ['Package', 'DIP-16 (PDIP)']],
      datasheet: { label: 'CD4060B Datasheet SCHS049C — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/cd4060b.pdf' },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'sensor-imx214', name: 'Sony IMX214 Camera Sensor', cat: 'Passive Components', aliases: ['imx214', 'sony imx214'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '13.13MP 1/3.06in Sony sensor (1.12µm pixels) documented in Nexus 6 and OnePlus One.',
      lead: 'The **Sony IMX214** is a 13.13MP-effective 1/3.06in (5.867mm diagonal) image sensor with 1.12µm pixels, documented by name in Nexus 6 and OnePlus One teardowns (iFixit) with Sony archived spec page. This entry records verified sensor specs only — no pinout is asserted from those sources.',
      how: 'Placeholder pin groups below (power/ground/control/data) — the actual ball map requires the Sony datasheet (not public for these mobile sensors).',
      wiringNote: 'Placeholder groups only. Documented presence: Nexus 6, OnePlus One (iFixit teardowns).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX214'], ['Resolution', '13.13 MP effective'], ['Format', '1/3.06in (5.867mm diag)'], ['Pixel size', '1.12 µm'], ['Documented in', 'Nexus 6, OnePlus One'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Sony IMX214 product page (archived)', url: 'https://web.archive.org/web/20151220185041/http://www.sony.net/Products/SC-HP/new_pro/april_2014/imx214_e.html' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-imx378', name: 'Sony IMX378 Camera Sensor (attribution disputed)', cat: 'Passive Components', aliases: ['imx378', 'pixel sensor imx378', 'imx377 pixel'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '12.3MP 1/2.3in 1.55µm sensor — Pixel attribution disputed: XDA/Sony-contact says IMX378, GSMArena review says IMX377.',
      lead: 'The **Sony IMX378** attribution to Google Pixel/Pixel XL is ⚠ disputed, not primary-verified: XDA (Oct 2016) reported a Sony contact confirming IMX378 (same 1.55µm / 7.81mm diagonal spec as IMX377, no datasheet distributed), while GSMArena Pixel review names the sensor IMX377 and iFixit confirms only “12.3MP, 1.55µm” with no model. Specs: 12.3MP, 1/2.3in format, 1.55µm pixels.',
      how: 'Placeholder pin groups below — no pinout asserted. Treat “Pixel = IMX378” as probable-but-conflicting-source, never settled fact.',
      wiringNote: 'Placeholder groups only. Attribution conflict recorded in lead/how — verify against teardown-level evidence before citing.',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX378'], ['Resolution', '12.3 MP'], ['Format', '1/2.3in (7.81mm diag)'], ['Pixel size', '1.55 µm'], ['Documented in', 'Pixel attribution ⚠ DISPUTED (IMX377 per GSMArena)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Google Pixel specs — GSMArena (sensor naming source)', url: 'https://www.gsmarena.com/google_pixel-8346.php' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-imx386', name: 'Sony IMX386 Camera Sensor', cat: 'Passive Components', aliases: ['imx386', 'sony imx386'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '12MP 1/2.9in 1.25µm Sony sensor documented in Xiaomi Mi Mix 2 (GSMArena review also names Mi 6/Mi Max 2/Mi Note 3).',
      lead: 'The **Sony IMX386** is a 12MP 1/2.9in sensor with 1.25µm pixels, documented by name in the Xiaomi Mi Mix 2 GSMArena review/spec (the same review sentence also names Mi 6, Mi Max 2 and Mi Note 3 — single-source for those extras). No pinout is asserted from those sources.',
      how: 'Placeholder pin groups below — ball map requires the Sony datasheet (not public). Sony-listed public spec page for IMX386 was not found (current lineup is LYTIA-only); MP/size/pixel rest on GSMArena phone spec/review naming.',
      wiringNote: 'Placeholder groups only. Documented in: Mi Mix 2 (named), Mi 6/Mi Max 2/Mi Note 3 (same review sentence).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX386'], ['Resolution', '12 MP'], ['Format', '1/2.9in'], ['Pixel size', '1.25 µm'], ['Documented in', 'Xiaomi Mi Mix 2 (named); Mi 6/Mi Max 2/Mi Note 3 (same review)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Xiaomi Mi Mix 2 specs — GSMArena', url: 'https://www.gsmarena.com/xiaomi_mi_mix_2-8529.php' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-imx586', name: 'Sony IMX586 Camera Sensor', cat: 'Passive Components', aliases: ['imx586', 'sony imx586 48mp'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '48MP 1/2.0in 0.8µm Sony sensor documented as Mi 11 Ultra telephoto + ultrawide (GSMArena review).',
      lead: 'The **Sony IMX586** is a 48MP 1/2.0in sensor with 0.8µm pixels, documented by name in the Xiaomi Mi 11 Ultra GSMArena review as its telephoto and ultrawide cameras. Wider phone attributions circulating elsewhere were not verified in fetched primary sources and are not claimed here.',
      how: 'Placeholder pin groups below — ball map requires the Sony datasheet (not public).',
      wiringNote: 'Placeholder groups only. Documented in: Mi 11 Ultra (telephoto + ultrawide, GSMArena review).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX586'], ['Resolution', '48 MP'], ['Format', '1/2.0in'], ['Pixel size', '0.8 µm'], ['Documented in', 'Xiaomi Mi 11 Ultra (tele + ultrawide)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Xiaomi Mi 11 Ultra review — GSMArena', url: 'https://www.gsmarena.com/xiaomi_mi_11_ultra-review-2259p5.php' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-imx766', name: 'Sony IMX766 Camera Sensor', cat: 'Passive Components', aliases: ['imx766', 'sony imx766'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '50MP 1/1.56in 1.0µm Sony sensor documented as Oppo Find X3 Pro main + ultrawide (GSMArena review).',
      lead: 'The **Sony IMX766** is a 50MP 1/1.56in sensor with 1.0µm pixels, documented by name in the Oppo Find X3 Pro GSMArena review (“identical 50MP Sony IMX766” for main + ultrawide). Other circulating attributions were not verified in fetched sources and are not claimed.',
      how: 'Placeholder pin groups below — ball map requires the Sony datasheet (not public).',
      wiringNote: 'Placeholder groups only. Documented in: Find X3 Pro (main + ultrawide, GSMArena review).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX766'], ['Resolution', '50 MP'], ['Format', '1/1.56in'], ['Pixel size', '1.0 µm'], ['Documented in', 'Oppo Find X3 Pro (main + ultrawide)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Oppo Find X3 Pro review — GSMArena', url: 'https://www.gsmarena.com/oppo_find_x3_pro-review-2238.php' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-imx800', name: 'Sony IMX800 Camera Sensor', cat: 'Passive Components', aliases: ['imx800', 'sony imx800'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '50MP 1/1.49in 1.0µm Sony sensor documented in Xiaomi Civi 3 launch coverage (GSMArena citing Xiaomi).',
      lead: 'The **Sony IMX800** is a 50MP 1/1.49in sensor with 1.0µm pixels, documented by name in Xiaomi Civi 3 launch news (GSMArena, citing Xiaomi). Other circulating attributions were not verified in fetched sources and are not claimed.',
      how: 'Placeholder pin groups below — ball map requires the Sony datasheet (not public).',
      wiringNote: 'Placeholder groups only. Documented in: Xiaomi Civi 3 (GSMArena launch news).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'IMX800'], ['Resolution', '50 MP'], ['Format', '1/1.49in'], ['Pixel size', '1.0 µm'], ['Documented in', 'Xiaomi Civi 3 (launch news)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'Xiaomi Civi 3 launch news — GSMArena', url: 'https://www.gsmarena.com/xiaomi_civi_3_unveiled_with_dimensity_8200_ultra_chipset_and_dual_32mp_selfie_cameras-news-58673.php' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-samsung-jn1', name: 'Samsung JN1 (S5KJN1) Camera Sensor', cat: 'Passive Components', aliases: ['jn1', 's5kjn1', 'isocell jn1'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '50MP 1/2.76in 0.64µm Samsung ISOCELL sensor documented as Redmi Note 11 main camera (GSMArena review names S5KJN1).',
      lead: 'The **Samsung JN1 (S5KJN1)** is a 50MP 1/2.76in sensor with 0.64µm pixels (Samsung ISOCELL JN1 product page), documented by part number as the Redmi Note 11 main camera in the GSMArena review. Other S5KJN1 phones listed by GSMArena were not individually review-verified in this pass.',
      how: 'Placeholder pin groups below — ball map requires the Samsung datasheet.',
      wiringNote: 'Placeholder groups only. Documented in: Redmi Note 11 main (GSMArena review).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'JN1 (S5KJN1)'], ['Resolution', '50 MP'], ['Format', '1/2.76in'], ['Pixel size', '0.64 µm'], ['Documented in', 'Redmi Note 11 main (review-verified)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'ISOCELL JN1 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/image-sensor/mobile-image-sensor/isocell-jn1/' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'sensor-samsung-gn2', name: 'Samsung GN2 (S5KGN2) Camera Sensor', cat: 'Passive Components', aliases: ['gn2', 's5kgn2', 'isocell gn2'],
      voltage: 'Mobile image sensor · pinout not shown', summary: '50MP 1/1.12in 1.4µm Samsung flagship sensor documented as Mi 11 Ultra main camera (“debut of Samsung GN2”).',
      lead: 'The **Samsung GN2 (S5KGN2)** is a 50MP (8160×6144 per Samsung official spec) 1/1.12in sensor with 1.4µm pixels, documented by name as the Xiaomi Mi 11 Ultra main camera in the GSMArena review (“debut of Samsung GN2”). No second GN2 phone was verified in fetched sources.',
      how: 'Placeholder pin groups below — ball map requires the Samsung datasheet. (GSMArena review prints 8160×6120; Samsung official 8160×6144 used here.)',
      wiringNote: 'Placeholder groups only. Documented in: Mi 11 Ultra main (GSMArena review).',
      pins: [['PWR', 'PWR', 'power', 'Power group (placeholder — pinout not shown)', 36, 120], ['GND', 'GND', 'power', 'Ground group (placeholder)', 68, 120], ['CTRL', 'CTRL', 'digital', 'Control group (placeholder)', 100, 120], ['DATA', 'DATA', 'signal', 'Data group (placeholder)', 132, 120]],
      specs: [['Device', 'GN2 (S5KGN2)'], ['Resolution', '50 MP (8160×6144)'], ['Format', '1/1.12in'], ['Pixel size', '1.4 µm'], ['Documented in', 'Xiaomi Mi 11 Ultra main (debut)'], ['Pinout', 'Not shown ⚠']],
      datasheet: { label: 'ISOCELL GN2 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/image-sensor/mobile-image-sensor/isocell-gn2/' },
      sim: { behavior: 'none', w: 170, h: 140, controls: [], params: {} } }),

    C({ slug: 'tlc555', name: 'TLC555 CMOS Timer IC', cat: 'Passive Components', aliases: ['tlc555', 'cmos 555', '555 cmos'],
      voltage: '2–16V CMOS · µA supply', summary: 'The 555 rebuilt in CMOS: same pinout and formulas, ~300 µA instead of ~10 mA, rail-to-rail output swing.',
      lead: 'The **TLC555** is the CMOS re-implementation of the NE555 — pin-for-pin identical, but it sips microamps, swings output nearly rail-to-rail and oscillates past 1 MHz where the bipolar original wheezes.',
      how: 'Same two-threshold architecture: astable f = 1.44/((RA+2RB)·C), monostable t = 1.1·R·C. CMOS logic thresholds track the supply, so it runs happily from a coin cell pair down near 2 V where a bipolar 555 refuses to start.',
      wiringNote: 'Pin-for-pin NE555 replacement (RESET tied high if unused, 10 nF on CTRL pin 5). Output sources/sinks only a few mA — drive a transistor/MOSFET gate, not a relay coil.',
      pins: [['1','GND','power','Ground',0,32],['2','TRIG','digital','Trigger input (<⅓ VCC)',0,60],['3','OUT','digital','Output (CMOS, few mA)',0,88],['4','RESET','digital','Active-low reset (tie VCC if unused)',0,116],
        ['5','CTRL','analog-in','Control voltage (⅔ VCC ref)',136,116],['6','THRESH','analog-in','Threshold input (⅔ VCC)',136,88],['7','DISCH','signal','Discharge (timing cap switch)',136,60],['8','VCC','power','Supply 2–16 V',136,32]],
      specs: [['Device','TLC555'],['Supply','2–16 V (CMOS)'],['Quiescent','~300 µA class'],['Output','CMOS, rail-to-rail swing'],['Astable f','1.44/((RA+2RB)·C)'],['Package','DIP-8 / SOIC-8']],
      datasheet: { label: 'TLC555 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/tlc555.pdf' },
      sim: { behavior: 'ne555', w: 136, h: 126, controls: [
        { id: 'raOhms', label: 'RA', min: 330, max: 470000, def: 1000, unit: 'Ω', step: 10, kind: 'logselect' },
        { id: 'rbOhms', label: 'RB', min: 330, max: 470000, def: 47000, unit: 'Ω', step: 10, kind: 'logselect' },
        { id: 'cFarad', label: 'Timing capacitor', min: 1e-7, max: 1e-3, def: 1e-5, unit: 'F', step: 1e-7, kind: 'logselect' }], params: { raOhms: 1000, rbOhms: 47000, cFarad: 1e-5 } } }),

    C({ slug: 'attiny85', name: 'ATtiny85 Microcontroller', cat: 'Passive Components', aliases: ['attiny85', 'attiny', 'avr tiny85'],
      voltage: '2.7–5.5V · 20 MHz max', summary: '8 KB flash, 6 GPIO, USI serial and a 10-bit ADC in a DIP-8 — the chip inside a hundred disguises.',
      lead: 'The **ATtiny85** is Atmel/Microchip’s 8-bit AVR in a DIP-8: 8 KB flash, 512 B EEPROM, 512 B RAM, a 10-bit ADC and the USI peripheral that fakes I²C/SPI in hardware. It is the brain of countless LED and sensor gadgets precisely because it needs almost no support parts.',
      how: 'Six usable I/O lines (PB0–PB5; PB5 doubles as RESET). The USI block shifts data for I²C/SPI with two pins; PB3/PB4 carry ADC channels 3/2 (PB2 is ADC1 + SCK for ISP programming). Clock options: internal 8 MHz RC (or 16.5 MHz PLL for USB-ish tricks) vs external crystal.',
      wiringNote: 'ISP programming uses PB0 (MOSI), PB1 (MISO), PB2 (SCK), PB5 (RESET). Leave an SWD/ISP header in the design or the chip is hard to reflash. 100 nF on VCC, always.',
      pins: [['1','PB5 / RESET','digital','Reset (active-low) · ISP',0,32],['2','PB3','analog-in','I/O · ADC3',0,60],['3','PB4','analog-in','I/O · ADC2',0,88],['4','GND','power','Ground',0,116],
        ['5','PB0','digital','I/O · MOSI / SDA (ISP)',136,116],['6','PB1','digital','I/O · MISO (ISP)',136,88],['7','PB2','analog-in','I/O · ADC1 · SCK (ISP)',136,60],['8','VCC','power','Supply 2.7–5.5 V',136,32]],
      specs: [['Device','ATtiny85'],['Flash','8 KB'],['EEPROM','512 B'],['SRAM','512 B'],['ADC','4-ch 10-bit (PB1–PB4)'],['Package','DIP-8 / SOIC-8']],
      datasheet: { label: 'ATtiny85 datasheet search', url: dk('ATtiny85 datasheet Microchip') },
      sim: { behavior: 'none', w: 136, h: 126, controls: [], params: {} } }),

    C({ slug: 'atx-psu', name: 'ATX Power Supply (24-pin)', cat: 'Phones & Computers', aliases: ['atx psu', 'atx power supply', 'pc power supply'],
      voltage: '+12V/+5V/+3.3V rails · +5VSB standby', summary: 'The ATX12V brick: 24-pin main connector, PS_ON# green wire to switch it on, PWR_OK grey wire when rails are good.',
      lead: 'An **ATX PSU** turns mains AC into the PC’s DC rails through the 24-pin ATX connector: +12 V (CPU/GPU/fans), +5 V, +3.3 V, a −12 V legacy rail, and +5VSB standby that is live whenever the cord is plugged in.',
      how: 'The motherboard pulls **PS_ON# (pin 16, green)** low to start the main rails; left floating (the PSU pulls it up internally) only +5VSB runs — that is soft-off. **PWR_OK (pin 8, grey)** goes high 100–500 ms after the rails are stable, and the board holds reset until it does. Tolerances are ±5% (±10% on −12V); +12V must stay within 11.40–12.60 V.',
      wiringNote: 'In Studio: wire PS_ON to this PSU’s own COM pin to switch the main rails on (floating = standby). The grouped pins below are the rail groups of the full 24-pin pinout: 1–2,12–13 +3.3V orange · 4,6,21–23 +5V red · 10–11 +12V yellow · 9 +5VSB purple · 8 PWR_OK grey · 16 PS_ON# green · 14 −12V blue · remaining black COM. Never force an EPS 8-pin CPU plug into a PCIe 8-pin socket — same shell, reversed +12V/GND.',
      pins: [['+12V', '+12V', 'power', 'Main +12V rail (ATX pins 10–11, yellow)', 24, 160], ['+5V', '+5V', 'power', 'Main +5V rail (pins 4, 6, 21–23, red)', 56, 160], ['+3V3', '+3V3', 'power', 'Main +3.3V rail (pins 1–2, 12–13, orange)', 88, 160], ['-12V', '−12V', 'power', '−12V rail (pin 14, blue, low-power legacy)', 120, 160],
        ['+5VSB', '+5VSB', 'power', 'Standby +5V (pin 9, purple) — live whenever AC is present', 152, 160], ['COM', 'COM (GND)', 'power', 'Common ground (black pins)', 184, 160], ['PS_ON', 'PS_ON#', 'digital', 'Power control, active-low (pin 16, green) — ground COM to switch on', 208, 160], ['PWR_OK', 'PWR_OK', 'digital', 'Power good out (pin 8, grey) — high when rails are stable', 228, 160]],
      specs: [['Device', 'ATX12V PSU'], ['Form factor', '150 × 86 × 140 mm class'], ['Main connector', '24-pin ATX (20+4 detachable)'], ['Rails', '+12V / +5V / +3.3V, +5VSB standby, −12V'], ['Tolerance', '±5% main rails; +12V 11.40–12.60V'], ['Standby control', 'PS_ON# pin 16 active-low'], ['Power good', 'PWR_OK pin 8, 100–500 ms'], ['Efficiency tiers', '80 PLUS Bronze→Titanium (85/90/92/94% @50% load, 115V)']],
      datasheet: { label: 'ATX12V Power Supply Design Guide search', url: dk('ATX12V power supply design guide Intel') },
      sim: { behavior: 'atx-psu', w: 240, h: 170, controls: [], params: {} } }),

    C({ slug: 'psu-corsair-hx1000i', name: 'Corsair HX1000i PSU (1000W, ATX 3.1)', cat: 'Phones & Computers', aliases: ['hx1000i', 'corsair hx1000i psu', '1000w atx 3.1 psu'],
      voltage: '+12V 83.3A rail · ATX 3.1 / PCIe 5.1', summary: 'Corsair flagship 1000W ATX 3.1 brick: single 12V rail at 83.3A, one native 600W-class 12V-2x6, 80 PLUS Platinum, fully modular.',
      lead: 'The **Corsair HX1000i** (CP-9020259-NA, model RPS0131) is a 1000W continuous-rated ATX PSU (50°C) with a single +12V rail at 83.3A / 999.6W, ATX 3.1 / PCIe 5.1 certification stated in its tech specs, fully modular Type-4 cabling, and a native 12V-2x6 (12+4-pin) cable for modern GPUs.',
      how: '⚠ Rating sourcing: the “up to 600W” figure for the single 12V-2x6 cable appears in Corsair key-features/FAQ prose (“delivers up to 600W”, “rated for 600W”) — the cable-listing table itself gives only quantity/type/length (1× 12V-2x6 650mm, plus 2× PCIe 8-pin (6+2) dual cables = 4 connectors). Efficiency 80 PLUS Platinum (to 92%; Cybenetics Platinum/A), dimensions 150×86×180mm from FAQ prose ⚠ (not in extracted tech-spec block). ⚠ Generic HXi marketing mentions “three EPS12V connectors” while the HX1000i-specific cable listing shows 2× EPS cables — trust the cable listing for this SKU. 10-year warranty.',
      wiringNote: 'Same grouped ATX24 rail pins and PS_ON# behaviour as the generic ATX PSU entry (evalATXPSU sim): COM/+5VSB always live, main rails only while PS_ON# is pulled low. Aux groups for this SKU (from its cable list): 1× 12V-2x6, 2× EPS 8-pin 4+4, PCIe 8-pin duals, SATA/PATA — see specs.',
      pins: [['+12V', '+12V', 'power', 'Main +12V rail (ATX pins 10–11, yellow)', 24, 160], ['+5V', '+5V', 'power', 'Main +5V rail (pins 4, 6, 21–23, red)', 56, 160], ['+3V3', '+3V3', 'power', 'Main +3.3V rail (pins 1–2, 12–13, orange)', 88, 160], ['-12V', '−12V', 'power', '−12V rail (pin 14, blue, low-power legacy)', 120, 160],
        ['+5VSB', '+5VSB', 'power', 'Standby +5V (pin 9, purple) — live whenever AC is present', 152, 160], ['COM', 'COM (GND)', 'power', 'Common ground (black pins)', 184, 160], ['PS_ON', 'PS_ON#', 'digital', 'Power control, active-low (pin 16, green) — ground COM to switch on', 208, 160], ['PWR_OK', 'PWR_OK', 'digital', 'Power good out (pin 8, grey) — high when rails are stable', 228, 160]],
      specs: [['Device', 'HX1000i'], ['Model', 'CP-9020259-NA (RPS0131)'], ['Wattage', '1000W continuous · +12V 83.3A/999.6W'], ['Standard', 'ATX 3.1 / PCIe 5.1 certified'], ['Native 12V-2x6', '1× cable, up to 600W (prose) ⚠'], ['Cables', '2× EPS 8-pin · 2× PCIe 8-pin duals · SATA/PATA sets'], ['Efficiency', '80 PLUS Platinum (Cybenetics A noise)'], ['Form factor', 'ATX 150 × 86 × 180mm · fully modular'], ['Warranty', '10 years']],
      datasheet: { label: 'HX1000i — Corsair official product page', url: 'https://www.corsair.com/us/en/p/psu/cp-9020259-na/hx1000i-fully-modular-ultra-low-noise-atx-power-supply-cp-9020259-na' },
      sim: { behavior: 'atx-psu', w: 240, h: 170, controls: [], params: {} } }),

    C({ slug: 'atx-motherboard', name: 'ATX Motherboard (LGA1700 / Z790-class)', cat: 'Phones & Computers', aliases: ['atx motherboard', 'z790 motherboard', 'pc motherboard'],
      voltage: 'ATX24 + EPS 12V inputs · board rails generated on-board', summary: 'The ATX mainboard: 305×244mm of slots and headers — CPU socket, DIMMs, PCIe, M.2, SATA — fed by the 24-pin ATX + 8-pin EPS plugs.',
      lead: 'An **ATX motherboard** is the PC’s central board: 305 × 244 mm, carrying the CPU socket, four DIMM slots, PCIe expansion slots, M.2 and SATA storage connectors, all powered from the PSU’s 24-pin ATX plug plus an 8-pin EPS12V CPU feed.',
      how: 'The chipset historically brokered CPU↔memory↔peripherals; on modern boards most high-speed I/O (PCIe lanes, memory controller) lives in the CPU itself and the chipset handles storage/USB-class traffic. The board’s own VRMs chop the PSU’s +12V down to core voltages (~1V class).',
      wiringNote: 'Representative Z790-class layout (pins are connector groups): 24-pin ATX main input, 8-pin EPS CPU power (never swap with a PCIe 8-pin plug), 4× DIMM slots (2 shown), 2× PCIe x16-mechanised slots, M.2, 4× SATA shown as one group, fan header and front-panel header. Boards vary — this is the canonical ATX example, not a specific SKU.',
      pins: [['ATX24', 'ATX24', 'power', '24-pin ATX main power input (grouped; full pinout on ATX PSU entry)', 14, 70], ['EPS8', 'EPS 8-pin', 'power', '8-pin EPS12V CPU power (4× +12V + 4× GND)', 14, 20], ['GND', 'GND', 'power', 'Board ground (ATX24 COM return)', 14, 105], ['SATA1', 'SATA', 'signal', 'SATA 6Gb/s ports (grouped; 4 on the Z790-class example)', 14, 140], ['FAN1', 'FAN1', 'power', '4-pin PWM fan header (GND/+12V/tach/PWM)', 14, 178], ['FP1', 'F-PANEL', 'signal', 'Front-panel header (power switch/LEDs — manual-specific pinout)', 14, 218],
        ['DIMM1', 'DIMM A1', 'signal', 'DDR5 DIMM slot A1 (4 slots on the example board)', 212, 24], ['DIMM2', 'DIMM B1', 'signal', 'DDR5 DIMM slot B1', 212, 140], ['PCIE1', 'PCIe x16 #1', 'signal', 'PCIe slot 1 (x16 mechanical, CPU lanes)', 262, 201], ['PCIE2', 'PCIe x16 #2', 'signal', 'PCIe slot 2 (x16 mechanical, often x4 electrical)', 262, 227], ['M2_1', 'M.2 #1', 'signal', 'M.2 M-key slot (PCIe x4 NVMe)', 279, 202]],
      specs: [['Device', 'ATX MOTHERBOARD'], ['Socket', 'LGA1700'], ['Form factor', 'ATX 305 × 244 mm'], ['Memory slots', '4× DIMM (DDR5 on the example class)'], ['Expansion', '2× PCIe x16-mechanical slots (example class)'], ['Storage', '4× SATA 6Gb/s + 3–4× M.2 (example class)'], ['Power inputs', '24-pin ATX + 8-pin EPS12V']],
      datasheet: { label: 'ATX motherboard form-factor reference search', url: dk('ATX motherboard form factor 305x244 specifications') },
      sim: { behavior: 'pc-board', w: 320, h: 256, controls: [], params: { pwrPin: 'ATX24' } } }),

    C({ slug: 'motherboard-microatx', name: 'microATX Motherboard (244×244mm class)', cat: 'Phones & Computers', aliases: ['microatx motherboard', 'matx board', 'micro atx pc'],
      voltage: 'ATX24 + EPS 12V inputs · board rails generated on-board', summary: 'The square ATX-derivative board: 244×244mm maximum over 9 defined hole locations — same connectors, one less DIMM column of room.',
      lead: 'A **microATX motherboard** (Intel microATX spec v1.2) is the square ATX derivative: 244 × 244mm maximum (9.6in × 9.6in) over 9 defined mounting-hole locations (B,C,F,H,J,L,M,R,S — a board may populate a subset; full-width boards require R). Connector layout mirrors ATX at reduced depth.',
      how: 'Representative layout shown (pins are connector groups, not a specific SKU): ATX24 + EPS inputs, DIMM slots, PCIe slots, M.2, SATA group, fan and front-panel headers. Note on E-ATX: there is no governing Intel E-ATX standard size (vendor-marketed ≈305 × 257-330mm deep, hole count varies by board) — no E-ATX entry is claimed from a primary spec here.',
      wiringNote: 'Representative connector-group layout for the simulator; exact slot counts vary by board. Full pinouts for ATX24/EPS are on the ATX PSU and EPS12V connector entries.',
      pins: [['ATX24', 'ATX24', 'power', '24-pin ATX main power input (grouped; full pinout on ATX PSU entry)', 14, 70], ['EPS8', 'EPS 8-pin', 'power', '8-pin EPS12V CPU power (4× +12V + 4× GND)', 14, 20], ['GND', 'GND', 'power', 'Board ground (ATX24 COM return)', 14, 105], ['SATA1', 'SATA', 'signal', 'SATA 6Gb/s ports (grouped)', 14, 140], ['FAN1', 'FAN1', 'power', '4-pin PWM fan header (GND/+12V/tach/PWM)', 14, 178], ['FP1', 'F-PANEL', 'signal', 'Front-panel header (manual-specific pinout)', 14, 218], ['DIMM1', 'DIMM A1', 'signal', 'Memory slot A1 (grouped)', 212, 24], ['DIMM2', 'DIMM B1', 'signal', 'Memory slot B1', 212, 140], ['PCIE1', 'PCIe x16 #1', 'signal', 'PCIe slot 1 (x16 mechanical)', 262, 201], ['PCIE2', 'PCIe x16 #2', 'signal', 'PCIe slot 2 (x16 mechanical)', 262, 227], ['M2_1', 'M.2 #1', 'signal', 'M.2 M-key slot (PCIe x4 NVMe)', 279, 202]],
      specs: [['Device', 'MICROATX BOARD'], ['Form factor', 'microATX 244 × 244mm max'], ['Mounting holes', '9 defined locations (subset may populate)'], ['Socket', 'Representative layout (not a specific SKU)'], ['Power inputs', '24-pin ATX + 8-pin EPS12V']],
      datasheet: { label: 'microATX Specification v1.2 — Intel (archived PDF)', url: 'https://web.archive.org/web/20040221041404if_/http://www.formfactors.org/developer/specs/matxspe1.2.pdf' },
      sim: { behavior: 'pc-board', w: 320, h: 256, controls: [], params: { pwrPin: 'ATX24' } } }),

    C({ slug: 'motherboard-mini-itx', name: 'Mini-ITX Motherboard (170×170mm)', cat: 'Phones & Computers', aliases: ['mini-itx motherboard', 'mini itx board', 'itx pc board'],
      voltage: 'ATX24 + EPS 12V inputs · board rails generated on-board', summary: 'The 170×170mm square: ATX hole subset (4 holes), one PCIe slot class, two DIMM slots — the small-form-factor standard.',
      lead: 'A **Mini-ITX motherboard** (Mini-ITX addendum/spec v1.1) is the 170 × 170mm maximum square board using 4 mounting holes (C,F,H,J — a subset of the ATX positions), typically one PCIe expansion slot and two DIMM slots around a representative CPU socket area.',
      how: 'Representative layout shown (pins are connector groups, not a specific SKU): ATX24 + EPS inputs, memory slots, PCIe slot, M.2, SATA group, fan and front-panel headers. Full pinouts for ATX24/EPS are on the ATX PSU and EPS12V connector entries.',
      wiringNote: 'Representative connector-group layout for the simulator; exact slot counts vary by board.',
      pins: [['ATX24', 'ATX24', 'power', '24-pin ATX main power input (grouped; full pinout on ATX PSU entry)', 14, 70], ['EPS8', 'EPS 8-pin', 'power', '8-pin EPS12V CPU power (4× +12V + 4× GND)', 14, 20], ['GND', 'GND', 'power', 'Board ground (ATX24 COM return)', 14, 105], ['SATA1', 'SATA', 'signal', 'SATA 6Gb/s ports (grouped)', 14, 140], ['FAN1', 'FAN1', 'power', '4-pin PWM fan header (GND/+12V/tach/PWM)', 14, 178], ['FP1', 'F-PANEL', 'signal', 'Front-panel header (manual-specific pinout)', 14, 218], ['DIMM1', 'DIMM A1', 'signal', 'Memory slot A1 (grouped)', 212, 24], ['DIMM2', 'DIMM B1', 'signal', 'Memory slot B1', 212, 140], ['PCIE1', 'PCIe x16 #1', 'signal', 'PCIe slot 1 (x16 mechanical)', 262, 201], ['PCIE2', 'PCIe x16 #2', 'signal', 'PCIe slot 2 (x16 mechanical)', 262, 227], ['M2_1', 'M.2 #1', 'signal', 'M.2 M-key slot (PCIe x4 NVMe)', 279, 202]],
      specs: [['Device', 'MINI-ITX BOARD'], ['Form factor', 'Mini-ITX 170 × 170mm max'], ['Mounting holes', '4 (C,F,H,J — ATX subset)'], ['Socket', 'Representative layout (not a specific SKU)'], ['Power inputs', '24-pin ATX + 8-pin EPS12V']],
      datasheet: { label: 'Mini-ITX Specification v1.1 — Intel (archived PDF)', url: 'https://web.archive.org/web/20180128063632if_/http://www.formfactors.org/developer/specs/mini_itx_spec_V1_1.pdf' },
      sim: { behavior: 'pc-board', w: 320, h: 256, controls: [], params: { pwrPin: 'ATX24' } } }),

    C({ slug: 'motherboard-eatx', name: 'E-ATX Motherboard (vendor oversize class)', cat: 'Phones & Computers', aliases: ['eatx motherboard', 'e-atx board', 'extended atx'],
      voltage: 'ATX24 + EPS 12V inputs · board rails generated on-board', summary: 'The oversize ATX derivative — with no governing Intel standard size: vendor boards run ≈305×257-330mm, hole patterns vary by board.',
      lead: 'An **E-ATX motherboard** is a vendor-marketed oversize ATX derivative — ⚠ there is no governing Intel E-ATX standard size: vendor depths run ≈257-330mm at 305mm width (secondary-sourced range), with a verified example being the ASUS ROG Maximus Z790/Z690 Extreme at 305 × 277mm (12in × 10.9in). Mounting-hole count varies by board and must be taken per-board — do not assume the ATX 9-hole pattern.',
      how: 'Representative layout shown (connector groups like the ATX entry, pins are groups not a specific SKU). 305×330mm is the SSI-EEB size often shared with E-ATX boards, but hole patterns are not fully aligned (⚠ unverified against primary SSI text in this pass).',
      wiringNote: 'Representative connector-group layout for the simulator; exact dimensions/holes vary by board — check the vendor manual. Full pinouts for ATX24/EPS are on the ATX PSU and EPS12V connector entries.',
      pins: [['ATX24', 'ATX24', 'power', '24-pin ATX main power input (grouped; full pinout on ATX PSU entry)', 14, 70], ['EPS8', 'EPS 8-pin', 'power', '8-pin EPS12V CPU power (4× +12V + 4× GND)', 14, 20], ['GND', 'GND', 'power', 'Board ground (ATX24 COM return)', 14, 105], ['SATA1', 'SATA', 'signal', 'SATA 6Gb/s ports (grouped)', 14, 140], ['FAN1', 'FAN1', 'power', '4-pin PWM fan header (GND/+12V/tach/PWM)', 14, 178], ['FP1', 'F-PANEL', 'signal', 'Front-panel header (manual-specific pinout)', 14, 218], ['DIMM1', 'DIMM A1', 'signal', 'Memory slot A1 (grouped)', 212, 24], ['DIMM2', 'DIMM B1', 'signal', 'Memory slot B1', 212, 140], ['PCIE1', 'PCIe x16 #1', 'signal', 'PCIe slot 1 (x16 mechanical)', 262, 201], ['PCIE2', 'PCIe x16 #2', 'signal', 'PCIe slot 2 (x16 mechanical)', 262, 227], ['M2_1', 'M.2 #1', 'signal', 'M.2 M-key slot (PCIe x4 NVMe)', 279, 202]],
      specs: [['Device', 'EATX BOARD'], ['Form factor', 'E-ATX (no Intel standard ⚠) ≈305 × 257-330mm'], ['Example', 'ASUS ROG Maximus Z790 Extreme 305 × 277mm'], ['Mounting holes', 'Varies by board ⚠'], ['Socket', 'Representative layout (not a specific SKU)'], ['Power inputs', '24-pin ATX + 8-pin EPS12V']],
      datasheet: { label: 'ROG Maximus Z790 Extreme specs — ASUS ROG', url: 'https://rog.asus.com/motherboards/rog-maximus/rog-maximus-z790-extreme-model/spec/' },
      sim: { behavior: 'pc-board', w: 320, h: 256, controls: [], params: { pwrPin: 'ATX24' } } }),

    C({ slug: 'ddr4-udimm', name: 'DDR4-3200 UDIMM 16GB', cat: 'Phones & Computers', aliases: ['ddr4 dimm', 'ddr4 ram', 'desktop memory'],
      voltage: '1.2V · 288-pin edge', summary: 'Desktop DDR4 stick: 288 edge contacts, 1.2V, the notch sits where DDR5 cannot fit — deliberately.',
      lead: 'A **DDR4 UDIMM** is the desktop memory stick: 288 gold edge contacts, 1.2 V nominal, sold in 4–64 GB densities (JEDEC module basis up to 64 GB). Its notch position differs from DDR5’s, so the two generations cannot be seated in each other’s slots despite the same pin count.',
      how: 'Eight 8-chip… banks of DRAM die sit behind the edge fingers; the controller talks in 64-bit bursts (DDR4-3200 = 25.6 GB/s theoretical per channel). CK_P/CK_N is the clock pair, CS# selects the rank, CKE gates the clock, ADDR carries row/column/bank addressing, DQ moves data.',
      wiringNote: 'Pins below are the function groups of the 288-pin edge (full JEDEC pinout in the linked spec): VDD 1.2V input, VSS ground, clock pair, chip select, clock enable, address group, DQ data group and data strobe.',
      pins: [['VDD', 'VDD', 'power', 'Supply 1.2 V', 24, 88], ['VSS', 'VSS', 'power', 'Ground', 58, 88], ['CK_P', 'CK+ (CK_t)', 'clock', 'Clock pair +', 92, 88], ['CK_N', 'CK− (CK_c)', 'clock', 'Clock pair −', 126, 88], ['CS_N', 'CS#', 'digital', 'Chip select, active-low', 160, 88], ['CKE', 'CKE', 'digital', 'Clock enable', 194, 88], ['ADDR', 'ADDR (A/BA/BG)', 'digital', 'Address + bank group lines', 228, 88], ['DQ', 'DQ0–63', 'signal', 'Data bus (64-bit, grouped)', 262, 88], ['DQS', 'DQS', 'signal', 'Data strobe pair (grouped)', 296, 88]],
      specs: [['Device', 'DDR4-3200'], ['Edge pins', '288 (UDIMM)'], ['Voltage', '1.2 V nominal'], ['Example part', '16 GB DDR4-3200 UDIMM'], ['Module max (JEDEC basis)', '64 GB'], ['Notch', 'DDR4 position (incompatible with DDR5)']],
      datasheet: { label: 'DDR4 SDRAM — Wikipedia (JEDEC summary)', url: 'https://en.wikipedia.org/wiki/DDR4_SDRAM' },
      sim: { behavior: 'pc-board', w: 320, h: 96, controls: [], params: { pwrPin: 'VDD', pwrMin: 1.0 } } }),

    C({ slug: 'ddr5-udimm', name: 'DDR5-5600 UDIMM 16GB', cat: 'Phones & Computers', aliases: ['ddr5 dimm', 'ddr5 ram', 'desktop memory ddr5'],
      voltage: '1.1V (on-module PMIC) · 288-pin edge', summary: 'Desktop DDR5 stick: same 288 contacts, different notch, an on-module PMIC making 1.1V from 5V — and ECC inside every chip.',
      lead: 'A **DDR5 UDIMM** keeps the 288-contact edge but moves the notch, drops the rail to 1.1 V and adds two board-level revolutions: an on-module **PMIC** that regulates 5 V down to the DIMM rails, and **on-die ECC** inside each DRAM chip.',
      how: 'On-die ECC corrects errors inside the die (it does not replace system ECC); the PMIC + SPD hub chip at the stick’s end supervise power and JEDEC identity/thermals over a sideband bus. DDR5-5600 moves 44.8 GB/s per channel (PC5-44800) — the JEDEC module ceiling cited for DDR5 is 512 GB.',
      wiringNote: 'Pin groups shown (full JEDEC pinout in the linked spec): VDD is the 1.1V DIMM rail generated by the on-module PMIC from the 5V input. Notch position differs from DDR4 — a DDR5 stick will not seat in a DDR4 slot.',
      pins: [['VDD', 'VDD', 'power', 'DIMM rail 1.1V (from on-module PMIC; 5V in)', 24, 88], ['VSS', 'VSS', 'power', 'Ground', 58, 88], ['CK_P', 'CK+ (CK_t)', 'clock', 'Clock pair +', 92, 88], ['CK_N', 'CK− (CK_c)', 'clock', 'Clock pair −', 126, 88], ['CS_N', 'CS#', 'digital', 'Chip select, active-low', 160, 88], ['CKE', 'CKE', 'digital', 'Clock enable', 194, 88], ['ADDR', 'ADDR (A/BA/BG)', 'digital', 'Address + bank group lines', 228, 88], ['DQ', 'DQ0–63', 'signal', 'Data bus (64-bit ×2 subchannels, grouped)', 262, 88], ['DQS', 'DQS', 'signal', 'Data strobe pair (grouped)', 296, 88]],
      specs: [['Device', 'DDR5-5600'], ['Edge pins', '288 (UDIMM)'], ['Voltage', '1.1V via on-module PMIC (5V in)'], ['Example part', '16 GB DDR5-5600 (PC5-44800)'], ['On-die ECC', 'In every DRAM chip'], ['Module max (JEDEC basis)', '512 GB']],
      datasheet: { label: 'DDR5 SDRAM — Wikipedia (JEDEC summary)', url: 'https://en.wikipedia.org/wiki/DDR5_SDRAM' },
      sim: { behavior: 'pc-board', w: 320, h: 96, controls: [], params: { pwrPin: 'VDD', pwrMin: 0.9 } } }),

    C({ slug: 'ddr5-rdimm-64gb', name: 'DDR5 RDIMM 64GB (Micron MTC40F2046S1RC64BH1)', cat: 'Phones & Computers', aliases: ['ddr5 rdimm', '64gb rdimm', 'registered dimm ddr5', 'mtc40f2046s1rc64bh1'],
      voltage: '1.1V rails · 288-pin RDIMM edge', summary: 'Server registered DDR5 stick: Micron 64GB part at 6400MTPS — rank/PMIC not stated on fetched pages, flagged per vendor.',
      lead: 'The **Micron MTC40F2046S1RC64BH1** is a 64GB DDR5 RDIMM listed at 6400MTPS with 1.1V I/O voltage (Micron catalog API: 4Gb x4 components ×40 — ⚠ rank not stated, do not infer). Registered DIMMs buffer command/address through a register clock driver (SK hynix states RCD explicitly on its RDIMM page).',
      how: 'Vendor variance recorded, not merged: SK hynix HMCG94MEBQA109N is a 64GB x4 RDIMM listed at 4800Mbps (all 28 SK hynix RDIMM finder parts at 4800, despite page text claiming “starting from 5,600Mbps” ⚠ inconsistency; PMIC/voltage/CKD not stated there). Samsung states “on-DIMM PMIC” for its DDR5 RDIMM line (server/HPC context) and 1.1V, but no named 64GB part was found on current official pages ⚠. Current Micron 64GB catalog bins are 6400/7200/8000 only (5600 survives only on an EOL 32GB part; 4800 not in current catalog ⚠).',
      wiringNote: 'Function groups shown like the DDR5 UDIMM entry (full JEDEC RDIMM pinout in linked spec); RDIMM edge is 288-term like UDIMM but electrically incompatible (registered CA path, on-module PMIC/CKD by vendor).',
      pins: [['VDD', 'VDD', 'power', 'DIMM rail 1.1V (from on-module PMIC; 5V in)', 24, 88], ['VSS', 'VSS', 'power', 'Ground', 58, 88], ['CK_P', 'CK+ (CK_t)', 'clock', 'Clock pair +', 92, 88], ['CK_N', 'CK− (CK_c)', 'clock', 'Clock pair −', 126, 88], ['CS_N', 'CS#', 'digital', 'Chip select, active-low', 160, 88], ['CKE', 'CKE', 'digital', 'Clock enable', 194, 88], ['ADDR', 'ADDR (A/BA/BG)', 'digital', 'Address + bank group lines (via RCD on RDIMM)', 228, 88], ['DQ', 'DQ0–63', 'signal', 'Data bus (64-bit ×2 subchannels, grouped)', 262, 88], ['DQS', 'DQS', 'signal', 'Data strobe pair (grouped)', 296, 88]],
      specs: [['Device', 'DDR5 RDIMM 64GB'], ['Example part', 'Micron MTC40F2046S1RC64BH1'], ['Speed', '6400 MTPS (this part)'], ['Voltage', '1.1V I/O (Micron API)'], ['Rank', 'Not stated ⚠'], ['PMIC', 'Not stated on Micron page ⚠ (Samsung states on-DIMM PMIC)']],
      datasheet: { label: 'DDR5 RDIMM — Micron official', url: 'https://www.micron.com/products/memory/dram-modules/rdimm' },
      sim: { behavior: 'pc-board', w: 320, h: 96, controls: [], params: { pwrPin: 'VDD', pwrMin: 0.9 } } }),

    C({ slug: 'ddr4-sodimm', name: 'DDR4 SO-DIMM 8GB (laptop)', cat: 'Phones & Computers', aliases: ['ddr4 sodimm', 'laptop ram ddr4', 'so-dimm'],
      voltage: '1.2V · 260-pin edge', summary: 'The laptop memory stick: 260 contacts — shorter than desktop, same DDR4 protocol, notch in yet another place.',
      lead: 'A **DDR4 SO-DIMM** shrinks desktop DDR4 into laptops: 260 edge contacts, 1.2 V, the same 64-bit interface in a ~70 mm stick for 4–32 GB modules.',
      how: 'Functionally identical to UDIMM DDR4 — clock pair, chip select, clock enable, address and DQ groups over the edge fingers (groups shown below; full pinout in the linked spec). SO-DIMM pin count and notch differ from both desktop generations.',
      wiringNote: '260-pin SO-DIMM edge, 1.2 V. Do not force desktop UDIMM or DDR5 SO-DIMM (262 pins) into this slot — keyed notches exist precisely to stop that.',
      pins: [['VDD', 'VDD', 'power', 'Supply 1.2 V', 20, 72], ['VSS', 'VSS', 'power', 'Ground', 50, 72], ['CK_P', 'CK+ (CK_t)', 'clock', 'Clock pair +', 80, 72], ['CK_N', 'CK− (CK_c)', 'clock', 'Clock pair −', 110, 72], ['CS_N', 'CS#', 'digital', 'Chip select, active-low', 140, 72], ['CKE', 'CKE', 'digital', 'Clock enable', 170, 72], ['ADDR', 'ADDR (A/BA/BG)', 'digital', 'Address + bank group lines', 200, 72], ['DQ', 'DQ0–63', 'signal', 'Data bus (grouped)', 228, 72]],
      specs: [['Device', 'DDR4 SO-DIMM'], ['Edge pins', '260 (SO-DIMM)'], ['Voltage', '1.2 V nominal'], ['Example part', '8 GB DDR4-3200 SO-DIMM'], ['Form', '67.6 mm laptop stick']],
      datasheet: { label: 'DDR4 SDRAM — Wikipedia (SO-DIMM summary)', url: 'https://en.wikipedia.org/wiki/DDR4_SDRAM' },
      sim: { behavior: 'pc-board', w: 240, h: 80, controls: [], params: { pwrPin: 'VDD', pwrMin: 1.0 } } }),

    C({ slug: 'ddr5-sodimm', name: 'DDR5 SO-DIMM 16GB (laptop)', cat: 'Phones & Computers', aliases: ['ddr5 sodimm', 'laptop ram ddr5'],
      voltage: '1.1V (on-module PMIC) · 262-pin edge', summary: 'Laptop DDR5: 262 contacts, on-module PMIC + on-die ECC, twice the desktop headline rate in a 70mm stick.',
      lead: 'A **DDR5 SO-DIMM** is the laptop stick: 262 edge contacts, 1.1 V generated by its on-module PMIC, on-die ECC in every chip, in 8–48 GB modules behind a ~70 mm outline.',
      how: 'Same DDR5 architecture as UDIMM (dual subchannels, PMIC, SPD hub) compressed into SO-DIMM mechanics. Pin groups below; the full 262-pin JEDEC map is in the linked spec.',
      wiringNote: '262-pin edge with DDR5 notch — physically incompatible with DDR4 SO-DIMM (260 pins) despite the similar outline.',
      pins: [['VDD', 'VDD', 'power', 'DIMM rail 1.1V (on-module PMIC; 5V in)', 20, 72], ['VSS', 'VSS', 'power', 'Ground', 50, 72], ['CK_P', 'CK+ (CK_t)', 'clock', 'Clock pair +', 80, 72], ['CK_N', 'CK− (CK_c)', 'clock', 'Clock pair −', 110, 72], ['CS_N', 'CS#', 'digital', 'Chip select, active-low', 140, 72], ['CKE', 'CKE', 'digital', 'Clock enable', 170, 72], ['ADDR', 'ADDR (A/BA/BG)', 'digital', 'Address + bank group lines', 200, 72], ['DQ', 'DQ0–63', 'signal', 'Data bus (grouped)', 228, 72]],
      specs: [['Device', 'DDR5 SO-DIMM'], ['Edge pins', '262 (SO-DIMM)'], ['Voltage', '1.1V via on-module PMIC'], ['Example part', '16 GB DDR5-5600 SO-DIMM'], ['Form', '67.6 mm laptop stick']],
      datasheet: { label: 'DDR5 SDRAM — Wikipedia (SO-DIMM summary)', url: 'https://en.wikipedia.org/wiki/DDR5_SDRAM' },
      sim: { behavior: 'pc-board', w: 240, h: 80, controls: [], params: { pwrPin: 'VDD', pwrMin: 0.9 } } }),

    C({ slug: 'm2-nvme-2280', name: 'M.2 NVMe SSD 2280 (PCIe 4.0 x4)', cat: 'Phones & Computers', aliases: ['m2 nvme', '2280 ssd', 'nvme ssd'],
      voltage: '3.3V · PCIe x4 edge', summary: 'The gum-stick SSD: 22×80mm, M-key edge (75 positions), four PCIe lanes to the host at up to ~8GB/s theoretical.',
      lead: 'An **M.2 NVMe SSD (2280)** is a 22 × 80 mm card with a 75-position edge connector (up to 67 populated after keying notches) that plugs straight into the motherboard — no cable, no caddy.',
      how: 'The **M-key** (notch at pins 59–66, Socket 3) wires **PCIe ×4** + SMBus (plus legacy SATA on dual-life cards): Gen4 x4 peaks near 7.9 GB/s per direction theoretical, Gen3 near 3.9. Form-factor codes read WWLL: 2230/2242/2260/2280/22110 are 22 mm wide × 30–110 mm long.',
      wiringNote: 'Edge groups shown (lane 0 of 4): +3.3V key pins, ground, one PCIe differential pair each way, clock-request and reset. B-key = SATA/PCIe x2, M-key = the x4 NVMe key — the notch is the difference.',
      pins: [['P3V3', '+3.3V', 'power', '3.3V supply key pins', 18, 56], ['GND', 'GND', 'power', 'Ground', 36, 56], ['PETP0', 'PETP0', 'signal', 'PCIe TX lane 0 + (of ×4)', 54, 56], ['PETN0', 'PETN0', 'signal', 'PCIe TX lane 0 −', 72, 56], ['PERP0', 'PERP0', 'signal', 'PCIe RX lane 0 +', 90, 56], ['PERN0', 'PERN0', 'signal', 'PCIe RX lane 0 −', 108, 56], ['CLKREQ', 'CLKREQ#', 'digital', 'PCIe reference-clock request', 126, 56], ['PERST', 'PERST#', 'digital', 'PCIe fundamental reset', 144, 56]],
      specs: [['Device', 'NVME 2280'], ['Form factor', '2280 = 22 × 80 mm'], ['Connector', '75 positions, ≤67 populated'], ['Keying', 'M-key (Socket 3)'], ['Interface', 'PCIe ×4 NVMe + SMBus'], ['Power', '3.3V']],
      datasheet: { label: 'M.2 — Wikipedia (connector/keying summary)', url: 'https://en.wikipedia.org/wiki/M.2' },
      sim: { behavior: 'none', w: 220, h: 64, controls: [], params: {} } }),

    C({ slug: 'pcie-x16-slot', name: 'PCIe x16 Slot Connector', cat: 'Phones & Computers', aliases: ['pcie x16 slot', 'pci express x16 connector', 'pcie slot'],
      voltage: 'Slot power 75W class (x16 graphics, qualified ⚠)', summary: 'The 89mm expansion slot: 164 contacts (2×82), lanes to Gen6 64GT/s PAM4 — slot power is qualified by card class, not universal.',
      lead: 'The **PCIe x16 slot** is the full-length expansion connector: 164 total contacts (2×82) over an 89mm slot (84.3mm card edge), carrying up to x16 differential lanes — Gen3 8GT/s, Gen4 16GT/s, Gen5 32GT/s and Gen6 64GT/s PAM4 per lane (PCI-SIG rates).',
      how: '⚠ Slot power is qualified, not universal: 75W combined (to 5.5A @+12V = 66W plus +3.3V) applies to a full-sized x16 graphics card after initialization as a high-power device; x1 = 10W combined (25W full-size high-power limits), x4-and-wider non-graphics = 25W — and slot 75W must not be conflated with the separate 75W aux 6-pin connector. Contact counts/lengths/power figures rest on secondary compilations (the PCI-SIG CEM spec is member-gated; pinouts.ru and Wikipedia cite each other — circularity flagged). Gen6: PCI-SIG states lightweight FEC + CRC and FLIT-mode encoding at high level; mandatoriness/algorithm/overhead are ⚠ not stated on the public page, and no client/consumer devices were identified on the PCI-SIG integrators list fetched (bounded finding ⚠).',
      wiringNote: 'Grouped edge fingers shown (lane-0 representative plus power/reset groups); full 164-contact map is in the PCI-SIG CEM spec. Smaller slots: x1 25mm/36 contacts, x4 39mm/64, x8 56mm/98.',
      pins: [['P3V3', '+3.3V', 'power', 'Slot +3.3V group (grouped)', 28, 101], ['REFCLK_P', 'REFCLK+', 'clock', 'Reference clock + (grouped)', 52, 101], ['REFCLK_N', 'REFCLK−', 'clock', 'Reference clock − (grouped)', 76, 101], ['PERST', 'PERST#', 'digital', 'Fundamental reset (grouped)', 100, 101], ['PRSNT', 'PRSNT#', 'digital', 'Presence pins (grouped)', 124, 101], ['TX0', 'TX lane 0 ±', 'signal', 'Transmit lane 0 pair (grouped, of x16)', 148, 101], ['RX0', 'RX lane 0 ±', 'signal', 'Receive lane 0 pair (grouped, of x16)', 172, 101], ['P12V', '+12V', 'power', 'Slot +12V group (grouped; 75W class ⚠ qualified)', 196, 101]],
      specs: [['Device', 'PCIE X16 SLOT'], ['Contacts', '164 (2×82)'], ['Slot length', '89mm (card edge 84.3mm)'], ['Lane rates', 'Gen3 8 · Gen4 16 · Gen5 32 · Gen6 64 GT/s'], ['Slot power', '75W class x16 graphics ⚠ qualified'], ['Gen6 FEC', 'FEC+CRC+FLIT stated (detail ⚠ public page)']],
      datasheet: { label: 'PCI Express CEM — PCI-SIG overview', url: 'https://pcisig.com/specification-overview/pci-express-cem' },
      sim: { behavior: 'none', w: 220, h: 120, controls: [], params: {} } }),

    C({ slug: 'ssd-t700-2tb', name: 'Crucial T700 2TB (PCIe Gen5 NVMe)', cat: 'Phones & Computers', aliases: ['crucial t700', 't700 2tb', 'ct2000t700ssd3', 'gen5 nvme'],
      voltage: '3.3V · PCIe Gen5 x4 edge', summary: 'The Gen5 flagship stick: 12,400/11,800 MB/s sequential on PCIe 5.0 x4, 1,200 TBW endurance, M.2 2280.',
      lead: 'The **Crucial T700 2TB** (CT2000T700SSD3 bare / SSD5 with heatsink — identical official spec blocks) is a PCIe Gen5 x4 NVMe SSD in M.2 2280: Crucial rates sequential reads at 12,400 MB/s and writes at 11,800 MB/s, with 1,200 TBW endurance and a limited 5-year warranty.',
      how: 'Attribution care: “Micron 232-layer TLC NAND” appears on the Crucial page only as a company-level tile, not a T700 spec-table line — per-SKU NAND attribution rests on reviews/teardowns. The Phison E26 controller is likewise review-attributed only (the official page never mentions it), and Crucial publishes no power-consumption figure for this drive. Speeds are CrystalDiskMark QD512 fresh-out-of-box figures per Crucial footnote. The SKU is marked EOL by Crucial (superseded by T705) though the page remains live.',
      wiringNote: 'Edge groups shown are lane 0 of 4 like the generic M.2 NVMe entry: +3.3V key pins, ground, one PCIe differential pair each way, clock-request and reset. M-key = the x4 NVMe key.',
      pins: [['P3V3', '+3.3V', 'power', '3.3V supply key pins', 18, 56], ['GND', 'GND', 'power', 'Ground', 36, 56], ['PETP0', 'PETP0', 'signal', 'PCIe TX lane 0 + (of ×4)', 54, 56], ['PETN0', 'PETN0', 'signal', 'PCIe TX lane 0 −', 72, 56], ['PERP0', 'PERP0', 'signal', 'PCIe RX lane 0 +', 90, 56], ['PERN0', 'PERN0', 'signal', 'PCIe RX lane 0 −', 108, 56], ['CLKREQ', 'CLKREQ#', 'digital', 'PCIe reference-clock request', 126, 56], ['PERST', 'PERST#', 'digital', 'PCIe fundamental reset', 144, 56]],
      specs: [['Device', 'T700 2TB'], ['Model', 'CT2000T700SSD3 / SSD5'], ['Form factor', 'M.2 2280'], ['Interface', 'PCIe Gen5 x4 NVMe'], ['Sequential', '12,400 / 11,800 MB/s (CDM QD512)'], ['Endurance', '1,200 TBW'], ['Warranty', '5-year limited'], ['NAND', 'Micron 232-layer TLC (review-attributed)'], ['Controller', 'Phison E26 (review-attributed)'], ['Power', 'Not officially stated']],
      datasheet: { label: 'Crucial T700 2TB (CT2000T700SSD3) — Crucial official', url: 'https://www.crucial.com/ssd/t700/CT2000T700SSD3' },
      sim: { behavior: 'none', w: 220, h: 64, controls: [], params: {} } }),

    C({ slug: 'ssd-sn850x-2tb', name: 'WD Black SN850X 2TB (PCIe Gen4 NVMe)', cat: 'Phones & Computers', aliases: ['sn850x', 'wd black sn850x', 'wds200t2x0e', 'gen4 nvme'],
      voltage: '3.3V · PCIe Gen4 x4 edge', summary: 'Gen4 halo stick: 7,300/6,600 MB/s sequential on PCIe 4.0 x4 with SanDisk TLC, 1,200 TBW at 2TB.',
      lead: 'The **WD Black SN850X 2TB** (WDS200T2X0E / WDS200T2XHE) is a PCIe 4.0 x4 NVMe SSD in M.2 2280 built on SanDisk TLC 3D NAND: WD rates sequential transfers at 7,300 MB/s read / 6,600 MB/s write, with 1,200 TBW endurance.',
      how: 'The 2TB rating sits at the top of the SN850X range — smaller capacities write slower. WD spec block states rates and endurance; power draw is not in the accessed spec block, so no wattage is claimed here.',
      wiringNote: 'Edge groups shown are lane 0 of 4 like the generic M.2 NVMe entry: +3.3V key pins, ground, one PCIe differential pair each way, clock-request and reset. M-key = the x4 NVMe key.',
      pins: [['P3V3', '+3.3V', 'power', '3.3V supply key pins', 18, 56], ['GND', 'GND', 'power', 'Ground', 36, 56], ['PETP0', 'PETP0', 'signal', 'PCIe TX lane 0 + (of ×4)', 54, 56], ['PETN0', 'PETN0', 'signal', 'PCIe TX lane 0 −', 72, 56], ['PERP0', 'PERP0', 'signal', 'PCIe RX lane 0 +', 90, 56], ['PERN0', 'PERN0', 'signal', 'PCIe RX lane 0 −', 108, 56], ['CLKREQ', 'CLKREQ#', 'digital', 'PCIe reference-clock request', 126, 56], ['PERST', 'PERST#', 'digital', 'PCIe fundamental reset', 144, 56]],
      specs: [['Device', 'SN850X 2TB'], ['Model', 'WDS200T2X0E / WDS200T2XHE'], ['Form factor', 'M.2 2280'], ['Interface', 'PCIe 4.0 x4 NVMe'], ['Sequential', '7,300 / 6,600 MB/s'], ['NAND', 'SanDisk TLC 3D NAND'], ['Endurance', '1,200 TBW'], ['Power', 'Not in accessed WD spec block']],
      datasheet: { label: 'WD Black SN850X NVMe SSD — SanDisk/WD official', url: 'https://www.sandisk.com/products/ssd/internal-ssd/wd-black-sn850x-nvme-ssd' },
      sim: { behavior: 'none', w: 220, h: 64, controls: [], params: {} } }),

    C({ slug: 'sata-ssd-25', name: '2.5" SATA SSD', cat: 'Phones & Computers', aliases: ['sata ssd', '2.5 inch ssd', 'sata drive'],
      voltage: 'SATA 6Gb/s · +5V (2.5in class)', summary: 'The laptop-era SSD brick: 7-pin data + 15-pin power on one edge, 6Gb/s serial link, powered from a single 5V segment in 2.5" drives.',
      lead: 'A **2.5in SATA SSD** is the classic laptop/desktop upgrade drive: a 100 × 70 × 7 mm brick with a combined edge — 7-pin differential data plus 15-pin power — running Serial ATA at 6 Gb/s.',
      how: 'Data uses two differential pairs (A+/A− transmit, B−/B+ receive from the host side; 3 grounds interleaved, 1st-mating). Power carries +3.3V / +5V / +12V segments (3 pins each, one pre-charge) plus grounds — 2.5in drives typically use only the +5V segment. SATA 3.2+ redefines pin 3 as PWDIS/DevSleep: donors beware.',
      wiringNote: 'Data pins below are the full 7-pin data connector; power pins are the segment groups of the 15-pin power connector (full 15-pin map in the linked spec).',
      pins: [['SG1', 'GND', 'power', 'Data ground (1st-mating)', 16, 22], ['SAP', 'A+', 'signal', 'Data pair A + (transmit, host→device)', 16, 38], ['SAN', 'A−', 'signal', 'Data pair A −', 16, 54], ['SG2', 'GND', 'power', 'Data ground', 16, 70], ['SBN', 'B−', 'signal', 'Data pair B − (receive)', 16, 86], ['SBP', 'B+', 'signal', 'Data pair B +', 16, 102], ['SG3', 'GND', 'power', 'Data ground', 16, 118], ['P3V3', '+3.3V', 'power', 'Power segment +3.3V (pins 1–3; pin 3 = PWDIS on SATA 3.3+)', 16, 136], ['P5V', '+5V', 'power', 'Power segment +5V (pins 7–9, pin 7 pre-charge) — the 2.5in working rail', 16, 152], ['P12V', '+12V', 'power', 'Power segment +12V (pins 13–15, pin 13 pre-charge)', 16, 168], ['PGND', 'GND', 'power', 'Power ground (pins 4–6, 10, 12)', 16, 184]],
      specs: [['Device', 'SATA SSD'], ['Form factor', '2.5in ≈ 100 × 70 × 7 mm'], ['Data connector', '7-pin (2 differential pairs)'], ['Power connector', '15-pin (3.3/5/12V segments + GND)'], ['Interface', 'SATA 6 Gb/s (SATA III)'], ['Typical rail (2.5in)', '+5V segment']],
      datasheet: { label: 'Serial ATA — Wikipedia (connector summary)', url: 'https://en.wikipedia.org/wiki/Serial_ATA' },
      sim: { behavior: 'none', w: 220, h: 190, controls: [], params: {} } }),

    C({ slug: 'ssd-870-evo-1tb', name: 'Samsung 870 EVO 1TB SATA SSD', cat: 'Phones & Computers', aliases: ['870 evo', 'samsung 870 evo', 'mz-77e1t0'],
      voltage: 'SATA 6Gb/s · +5V', summary: 'Samsung mainstream 2.5in SATA SSD: V-NAND TLC, 560/530 MB/s, 600 TBW at 1TB behind a 6.8mm shell.',
      lead: 'The **Samsung 870 EVO (1TB, MZ-77E1T0)** is the mainstream 2.5in SATA SSD: 100 × 69.85 × 6.8 mm, Samsung V-NAND TLC, an in-house controller (named MKX on Samsung UK pages, unnamed in the current datasheet), 1 GB LPDDR4 DRAM cache and a 5-year / 600 TBW warranty.',
      how: 'Sequential reads top out at 560 MB/s; the 530 MB/s write figure is up-to with Intelligent TurboWrite active (sustained ~530 MB/s class on the 1TB and up). Random QD32 reaches 98k read / 88k write IOPS — the SATA ceiling. Devslp idle is ~3 mW, the number that matters in a laptop left asleep.',
      wiringNote: 'Same combined edge as the generic 2.5in SATA SSD entry: 7-pin data pair groups plus 15-pin power segments (full maps in the linked SATA reference).',
      pins: [['SG1', 'GND', 'power', 'Data ground (1st-mating)', 16, 22], ['SAP', 'A+', 'signal', 'Data pair A + (transmit, host→device)', 16, 38], ['SAN', 'A−', 'signal', 'Data pair A −', 16, 54], ['SG2', 'GND', 'power', 'Data ground', 16, 70], ['SBN', 'B−', 'signal', 'Data pair B − (receive)', 16, 86], ['SBP', 'B+', 'signal', 'Data pair B +', 16, 102], ['SG3', 'GND', 'power', 'Data ground', 16, 118], ['P3V3', '+3.3V', 'power', 'Power segment +3.3V (pins 1–3; pin 3 = PWDIS on SATA 3.3+)', 16, 136], ['P5V', '+5V', 'power', 'Power segment +5V (pins 7–9, pin 7 pre-charge) — the 2.5in working rail', 16, 152], ['P12V', '+12V', 'power', 'Power segment +12V (pins 13–15, pin 13 pre-charge)', 16, 168], ['PGND', 'GND', 'power', 'Power ground (pins 4–6, 10, 12)', 16, 184]],
      specs: [['Device', '870 EVO 1TB'], ['Model', 'MZ-77E1T0'], ['Form factor', '2.5in · 100 × 69.85 × 6.8 mm'], ['Interface', 'SATA 6 Gb/s'], ['NAND', 'Samsung V-NAND TLC'], ['DRAM cache', '1GB LPDDR4'], ['Sequential', '560 / 530 MB/s (up to, TurboWrite)'], ['Endurance', '600 TBW'], ['Warranty', '5-year limited']],
      datasheet: { label: 'Samsung 870 EVO Data Sheet Rev 2.0 (PDF)', url: 'https://downloadcenter.samsung.com/content/UM/202604/20260416135201062/Samsung_SSD_870_EVO_Data_Sheet_Rev.2.0.pdf' },
      sim: { behavior: 'none', w: 220, h: 190, controls: [], params: {} } }),

    C({ slug: 'wd-blue-2tb-hdd', name: 'WD Blue 2TB HDD (WD20EARZ)', cat: 'Phones & Computers', aliases: ['wd blue 2tb', 'wd20earz', 'western digital blue 2tb'],
      voltage: 'SATA 6Gb/s · +5V/+12V', summary: 'WD current mainstream 2TB desktop drive — the CMR one: 5400 RPM, 64MB cache, 180 MB/s max media rate.',
      lead: 'The **WD Blue 2TB (WD20EARZ)** is WD current mainstream desktop HDD: 3.5in air-filled, SATA 6 Gb/s, 5400 RPM with 64 MB cache and — the reason it sits next to its sibling — conventional magnetic recording (CMR), stated explicitly in WD datasheet.',
      how: 'Datasheet internal transfer rate maxes at 180 MB/s (the store page 185 MB/s figure is a rounded marketing number; WD publishes no sustained-rate field). Active read/write draws 4.0W, idle 2.4W. Do not confuse it with the WD20EZBX 2TB — an older 7200 RPM / 256MB device-managed SMR drive still on sale: same capacity, different recording technology.',
      wiringNote: 'Standard 3.5in SATA edge: 7-pin data groups plus 15-pin power segments grouped like the 2.5in SSD entry. Unlike a 2.5in drive, this one uses both the +5V and +12V rails.',
      pins: [['SG1', 'GND', 'power', 'Data ground (1st-mating)', 16, 22], ['SAP', 'A+', 'signal', 'Data pair A + (transmit, host→device)', 16, 38], ['SAN', 'A−', 'signal', 'Data pair A −', 16, 54], ['SG2', 'GND', 'power', 'Data ground', 16, 70], ['SBN', 'B−', 'signal', 'Data pair B − (receive)', 16, 86], ['SBP', 'B+', 'signal', 'Data pair B +', 16, 102], ['SG3', 'GND', 'power', 'Data ground', 16, 118], ['P3V3', '+3.3V', 'power', 'Power segment +3.3V (pins 1–3; pin 3 = PWDIS on SATA 3.3+)', 16, 136], ['P5V', '+5V', 'power', 'Power segment +5V (pins 7–9, pin 7 pre-charge)', 16, 152], ['P12V', '+12V', 'power', 'Power segment +12V (pins 13–15, pin 13 pre-charge) — spindle rail', 16, 168], ['PGND', 'GND', 'power', 'Power ground (pins 4–6, 10, 12)', 16, 184]],
      specs: [['Device', 'WD20EARZ'], ['Capacity', '2TB (2 trillion bytes)'], ['Form factor', '3.5in · 26.1 × 147 × 101.6 mm'], ['Interface', 'SATA 6 Gb/s'], ['Speed', '5400 RPM'], ['Cache', '64 MB'], ['Recording', 'CMR (WD-stated)'], ['Transfer', '180 MB/s max (datasheet)'], ['Power', '4.0W R/W · 2.4W idle'], ['Weight', '0.45 kg'], ['Warranty', '2-year limited']],
      datasheet: { label: 'WD Blue PC HDD Data Sheet (PDF)', url: 'https://documents.westerndigital.com/content/dam/doc-library/en_us/assets/public/western-digital/product/internal-drives/wd-blue-hdd/data-sheet-western-digital-wd-blue-pc-hdd.pdf' },
      sim: { behavior: 'none', w: 220, h: 190, controls: [], params: {} } }),

    C({ slug: 'gpu-rtx4070', name: 'GeForce RTX 4070 (12GB)', cat: 'Phones & Computers', aliases: ['rtx 4070', 'geforce rtx 4070', 'graphics card'],
      voltage: 'PCIe slot 75W + 16-pin 12VHPWR aux', summary: 'Ada Lovelace mainstream card: 12GB GDDR6X, 5888 CUDA cores, 200W — fed by a 16-pin 12VHPWR cable at up to 600W-rated class.',
      lead: 'The **GeForce RTX 4070** (2023) is NVIDIA’s mainstream Ada card: 12 GB GDDR6X on a 192-bit bus, 5,888 CUDA cores, 200 W total graphics power — drawn from the PCIe slot (75 W) plus a **16-pin 12VHPWR** connector (6× +12V + 6× GND power pins + 4 sense/sideband pins, 600 W cable class).',
      how: 'The 12VHPWR sense pins encode the PSU’s allowed wattage by grounding patterns (revision-dependent decoding — CEM 5.0 vs 12V-2×6 differ); power pins share ~9.5 A/pin rated contacts. Many board-partner cards ship with a single 8-pin instead — check the exact SKU.',
      wiringNote: 'Pins are connector groups: PCIe x16 edge (164 contacts total, grouped), the 16-pin aux-power inlet, and the display outputs (3× DisplayPort + 1× HDMI on the reference layout).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe CEM edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', '12VHPWR 16-pin', 'power', '+12V inlet group (6× +12V + 6× GND + 4 sense pins)', 150, 8], ['HDMI', 'HDMI', 'signal', 'HDMI 2.1 output', 281, 43], ['DP1', 'DP 1', 'signal', 'DisplayPort output 1', 281, 71], ['DP2', 'DP 2', 'signal', 'DisplayPort output 2', 281, 99]],
      specs: [['Device', 'RTX 4070'], ['Memory', '12 GB GDDR6X, 192-bit'], ['Cores', '5,888 CUDA cores'], ['Total graphics power', '200 W'], ['Aux power', '16-pin 12VHPWR (600W cable class)'], ['Slot power', 'PCIe x16, 75W from slot']],
      datasheet: { label: 'GeForce RTX 4070 specifications search', url: dk('GeForce RTX 4070 specifications NVIDIA') },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rtx5090', name: 'GeForce RTX 5090 (32GB)', cat: 'Phones & Computers', aliases: ['rtx 5090', 'geforce rtx 5090', 'blackwell flagship'],
      voltage: 'PCIe slot + 600W-class Gen5 aux cable', summary: 'Blackwell halo card: 21,760 CUDA cores, 32GB GDDR7 on 512-bit bus, 575W TGP — NVIDIA page figures with in-page discrepancies flagged.',
      lead: 'The **GeForce RTX 5090 Founders Edition** is NVIDIA Blackwell halo card: 21,760 CUDA cores, 32GB GDDR7 on a 512-bit interface, 2.41GHz boost (2.01GHz base), 575W total graphics power, with 3× DisplayPort 2.1b (UHBR20) + 1× HDMI 2.1b outputs.',
      how: '⚠ In-page discrepancies on the NVIDIA page fetched, reported not resolved: spec table lists “1× 600W PCIe Gen 5 cable” (or 4× PCIe 8-pin via adapter) and 1,000W minimum system power, while the prepare-your-system section says “1× 450W or greater” cable, 850W minimum PSU and 3× or 4× 8-pin options. The familiar “12V-2x6” connector name is ⚠ inferred, not quoted — the page says “PCIe Gen 5 cable”. Slot size also conflicts: spec table 2-slot vs prepare section 3-slot (61mm). MSRP and exact release date render as placeholders ($XXX / January XX) on the fetched page and are not claimed.',
      wiringNote: 'Pins are connector groups like the RTX 4070 entry: PCIe x16 edge (grouped), the Gen5 aux-power inlet group, and display outputs (3× DP + 1× HDMI on the reference layout; 2 DP pins shown + HDMI).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Gen5 aux 16-pin', 'power', '+12V inlet group (600W-class cable per spec table; see discrepancy note)', 150, 8], ['HDMI', 'HDMI 2.1b', 'signal', 'HDMI 2.1b output', 281, 43], ['DP1', 'DP 2.1b #1', 'signal', 'DisplayPort 2.1b (UHBR20) output 1', 281, 71], ['DP2', 'DP 2.1b #2', 'signal', 'DisplayPort 2.1b output 2 (third DP grouped in specs)', 281, 99]],
      specs: [['Device', 'RTX 5090'], ['CUDA cores', '21,760'], ['Memory', '32 GB GDDR7, 512-bit'], ['Boost clock', '2.41 GHz (base 2.01 GHz)'], ['TGP', '575 W'], ['Aux power', '1× 600W Gen5 cable (spec table) ⚠ see how'], ['Outputs', '3× DP 2.1b (UHBR20) + 1× HDMI 2.1b'], ['Slot size', '2-Slot (spec table) ⚠ prepare section says 3-slot/61mm']],
      datasheet: { label: 'GeForce RTX 5090 — NVIDIA official', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rx7900xtx', name: 'AMD Radeon RX 7900 XTX (24GB)', cat: 'Phones & Computers', aliases: ['rx 7900 xtx', '7900xtx', 'radeon 7900 xtx'],
      voltage: 'PCIe slot + 2× 8-pin aux power', summary: 'RDNA 3 halo card: 96 CUs, 24GB GDDR6 at 960GB/s, 355W TBP — AMD-page specs with derived bus width flagged.',
      lead: 'The **Radeon RX 7900 XTX** is AMD RDNA 3 flagship: 96 compute units (6,144 stream processors), boost clock up to 2,500MHz (2,300MHz Game Clock), 24GB GDDR6 at up to 20Gbps / 960GB/s, 355W typical board power (800W minimum PSU), fed by 2× 8-pin aux connectors.',
      how: '⚠ “384-bit” bus width is derived from 960GB/s ÷ 20Gbps — AMD fetched page does not state it explicitly. The fetched page text says generic “AMD RDNA architecture”; RDNA 3 designation is ⚠ not explicit in the extracted text. Display output itemisation was not in the fetched spec rows, so outputs are shown as one grouped pin.',
      wiringNote: 'Pins are connector groups like the RTX entries: PCIe x16 edge (grouped), the 2× 8-pin aux-power inlet group, and a grouped display-output pin.',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe CEM edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', '2× 8-pin aux', 'power', 'Aux +12V inlet group (2× 8-pin connectors)', 150, 8], ['IO', 'Display outputs', 'signal', 'HDMI/DP outputs (grouped; itemisation ⚠ not in fetched AMD specs)', 281, 71]],
      specs: [['Device', 'RX 7900 XTX'], ['Architecture', 'RDNA 3 ⚠ (page text generic)'], ['Compute units', '96 (6,144 stream processors)'], ['Boost clock', '2,500 MHz (Game 2,300 MHz)'], ['Memory', '24 GB GDDR6 · 960 GB/s'], ['Bus width', '384-bit derived ⚠ (not stated)'], ['TBP', '355 W (800W PSU min)'], ['Aux power', '2× 8-pin']],
      datasheet: { label: 'Radeon RX 7900 XTX — AMD official', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/7000-series/amd-radeon-rx-7900xtx.html' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-arc-a770', name: 'Intel Arc A770 16GB (Limited Edition)', cat: 'Phones & Computers', aliases: ['arc a770', 'intel arc a770 le', 'a770 16gb'],
      voltage: 'PCIe slot + aux 8-pin class (ARK unstated ⚠)', summary: 'Intel Xe HPG flagship: 32 Xe-cores, 16GB GDDR6/256-bit at 560GB/s, 225W TBP (Intel ARK).',
      lead: 'The **Intel Arc A770 16GB** (ARK SKU 229151; Limited Edition is the Intel reference card) is Intel Xe HPG flagship graphics: 32 Xe-cores (512 Xe Vector / XMX engines, 32 RT units), 16GB GDDR6 on a 256-bit bus at 17.5Gbps / 560GB/s, 225W TBP, graphics clock 2,100MHz per ARK.',
      how: '⚠ LE-specific boost (2.25GHz commonly listed) and aux-power connectors are NOT stated on the fetched Intel ARK/overview pages — the commonly listed 1× 8-pin + 1× 6-pin LE reference wiring is recorded as unverified, not asserted. Display outputs are likewise not itemised in the fetched ARK rows relied on here.',
      wiringNote: 'Pins are connector groups: PCIe x16 edge (grouped), aux-power inlet group (connector count ⚠ unverified on ARK), and a grouped display-output pin.',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe CEM edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux power', 'power', 'Aux inlet group (connectors not stated on ARK ⚠)', 150, 8], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped; itemisation ⚠ not in fetched ARK rows)', 281, 71]],
      specs: [['Device', 'ARC A770 16GB'], ['Xe-cores', '32 (512 Vector/XMX, 32 RT)'], ['Graphics clock', '2,100 MHz (ARK); LE boost ⚠ unverified'], ['Memory', '16 GB GDDR6 · 256-bit · 560 GB/s'], ['TBP', '225 W'], ['Aux power', 'Not stated on ARK ⚠']],
      datasheet: { label: 'Intel Arc A770 16GB — Intel ARK (SKU 229151)', url: 'https://www.intel.com/content/www/us/en/products/sku/229151/intel-arc-a770-graphics-16gb/specifications.html' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rtx5080', name: 'GeForce RTX 5080 (16GB)', cat: 'Phones & Computers', aliases: ['rtx 5080', 'geforce rtx 5080', 'blackwell 5080'],
      voltage: 'PCIe slot + Gen5 aux cable (spec table)', summary: 'Blackwell second card: 10,752 CUDA cores, 16GB GDDR7/256-bit, 360W TGP — with the 5090 copy-paste discrepancy on its page flagged.',
      lead: 'The **GeForce RTX 5080 Founders Edition** is NVIDIA Blackwell second card: 10,752 CUDA cores, 16GB GDDR7 on a 256-bit interface, 2.62GHz boost (2.30GHz base), 360W TGP with 850W minimum PSU (Ryzen 9 9950X config footnote), 3× DisplayPort 2.1b + 1× HDMI 2.1b outputs, 2-slot 304×137mm card.',
      how: '⚠ In-page discrepancy (5090 copy-paste): the spec table lists “3× PCIe 8-pin cables via adapter in box OR 1× 450W+ PCIe Gen 5 cable”, while the prepare-your-system section says “3× PCIe 8-pin cables to included RTX 5090 Power Connector Adapter… supports 3× or 4× PCIe 8-pin” — wrong adapter name for a 5080 page and a 4× option nowhere in the spec table. Spec-table entry treated as authoritative here; the 4×/5090-adapter wording is flagged as carried over from the 5090 page. Physical connector name (16-pin/12V-2×6) is ⚠ never stated on the fetched page — only “450W+ PCIe Gen 5 cable”. Memory bandwidth is not listed in the fetched spec section.',
      wiringNote: 'Pins are connector groups like the other RTX entries: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Gen5 aux inlet', 'power', 'Aux inlet group (1× 450W+ Gen5 cable per spec table ⚠)', 150, 8], ['IO', 'Display outputs', 'signal', '3× DP 2.1b (UHBR20) + HDMI 2.1b (grouped)', 281, 71]],
      specs: [['Device', 'RTX 5080'], ['CUDA cores', '10,752'], ['Memory', '16 GB GDDR7, 256-bit'], ['Clocks', '2.62 GHz boost / 2.30 GHz base'], ['TGP', '360 W (850W PSU min)'], ['Aux power', '1× 450W+ Gen5 cable (spec table) ⚠ see how'], ['Outputs', '3× DP 2.1b + 1× HDMI 2.1b'], ['Slot size', '2-slot · 304 × 137 mm']],
      datasheet: { label: 'GeForce RTX 5080 — NVIDIA official', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5080/' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rtx5070-ti', name: 'GeForce RTX 5070 Ti (16GB)', cat: 'Phones & Computers', aliases: ['rtx 5070 ti', 'geforce rtx 5070 ti', 'blackwell 5070 ti'],
      voltage: 'PCIe slot + aux (spec table)', summary: 'Blackwell upper card: 8,960 CUDA cores, 16GB GDDR7/256-bit, 300W TGP — FE dimensions not stated for Ti on the family page.',
      lead: 'The **GeForce RTX 5070 Ti** (NVIDIA family specs table, left column — no standalone Ti page exists, /rtx-5070-ti/ 404s) lists 8,960 CUDA cores, 16GB GDDR7 on a 256-bit interface, 2.45GHz boost / 2.30GHz base, 300W TGP with 750W minimum system power, and 3× DisplayPort 2.1b (UHBR20) + 1× HDMI 2.1b outputs.',
      how: '⚠ Same discrepancy pattern as 5090/5080: the page prepare-section is leftover RTX 5090 FE copy (“850W minimum”, “3× or 4× PCIe 8-pin… RTX 5090 Power Connector Adapter”, “450W+ Gen5 cable”, 3-slot clearance) contradicting the Ti spec table on every point — spec table treated as authoritative, prepare block flagged as carry-over. Connector verbatim from spec table: “2x PCIe 8-pin cables (adapter in box) OR 300 W or greater PCIe Gen 5 cable” (card-side connector name never stated ⚠). ⚠ FE dimensions are NOT stated for Ti (Length/Width/Slots read “Varies by manufacturer” — the adjacent 242×112mm/2-Slot figures belong to the non-Ti RTX 5070, do not transfer).',
      wiringNote: 'Pins are connector groups like the other RTX entries: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux inlet', 'power', 'Aux group (2× 8-pin via adapter OR 1× 300W+ Gen5 cable per spec table ⚠)', 150, 8], ['IO', 'Display outputs', 'signal', '3× DP 2.1b (UHBR20) + HDMI 2.1b (grouped)', 281, 71]],
      specs: [['Device', 'RTX 5070 TI'], ['CUDA cores', '8,960'], ['Memory', '16 GB GDDR7, 256-bit'], ['Clocks', '2.45 GHz boost / 2.30 GHz base'], ['TGP', '300 W (750W PSU min)'], ['Aux power', '2× 8-pin or 1× 300W+ Gen5 cable (spec table) ⚠'], ['Outputs', '3× DP 2.1b + 1× HDMI 2.1b'], ['Slot size', 'Not stated for Ti ⚠ (5070 column is 2-slot)']],
      datasheet: { label: 'GeForce RTX 5070 family specs — NVIDIA official', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rtx5070', name: 'GeForce RTX 5070 (12GB)', cat: 'Phones & Computers', aliases: ['rtx 5070', 'geforce rtx 5070', 'blackwell 5070'],
      voltage: 'PCIe slot + aux (spec table)', summary: 'Blockwell mainstream card: 6,144 CUDA cores, 12GB GDDR7/192-bit, 250W TGP, 2-slot FE at 242×112mm.',
      lead: 'The **GeForce RTX 5070** (NVIDIA family specs table, second column) lists 6,144 CUDA cores, 12GB GDDR7 on a 192-bit interface, 2.51GHz boost / 2.33GHz base, 250W TGP with 650W minimum system power, 2-slot 242×112mm FE dimensions, and 3× DisplayPort 2.1b + 1× HDMI 2.1b outputs.',
      how: '⚠ Power-connector line is verbatim identical to the RTX 5070 Ti (300W) line including “300 W or greater PCIe Gen 5 cable” — suspicious copy-over, though not numerically contradictory (a ≥300W cable also covers 250W); card-side connector type is never named on the page ⚠. SFF-Ready row extraction yields 3 entries for 2 models (layout artifact ⚠) — dimensions otherwise parse cleanly. Buy-card shows placeholder “Starting at $XXX.XX” ⚠.',
      wiringNote: 'Pins are connector groups like the other RTX entries: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux inlet', 'power', 'Aux group (2× 8-pin via adapter OR 1× 300W+ Gen5 cable verbatim ⚠)', 150, 8], ['IO', 'Display outputs', 'signal', '3× DP 2.1b + HDMI 2.1b (grouped)', 281, 71]],
      specs: [['Device', 'RTX 5070'], ['CUDA cores', '6,144'], ['Memory', '12 GB GDDR7, 192-bit'], ['Clocks', '2.51 GHz boost / 2.33 GHz base'], ['TGP', '250 W (650W PSU min)'], ['Aux power', '2× 8-pin or 1× 300W+ Gen5 cable (verbatim ⚠)'], ['Outputs', '3× DP 2.1b + 1× HDMI 2.1b'], ['Slot size', '2-slot · 242 × 112 mm']],
      datasheet: { label: 'GeForce RTX 5070 family specs — NVIDIA official', url: 'https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5070-family/' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-rx9070xt', name: 'AMD Radeon RX 9070 XT (16GB)', cat: 'Phones & Computers', aliases: ['rx 9070 xt', '9070xt', 'radeon 9070 xt'],
      voltage: 'PCIe slot + 2× 8-pin aux power', summary: 'RDNA gaming card: 64 CUs, 16GB GDDR6/256-bit at 640GB/s, 304W TBP — AMD page does not state “RDNA 4” in its spec rows.',
      lead: 'The **Radeon RX 9070 XT** lists on AMD official page: 64 compute units (4,096 stream processors), up to 2,970MHz boost / 2,400MHz game frequency, 16GB GDDR6 at up to 20Gbps / 640GB/s on a 256-bit interface, 64MB Infinity Cache, 304W typical board power (750W minimum PSU), and 2× 8-pin aux power.',
      how: '⚠ Architecture generation is unverifiable from the fetched AMD page: zero occurrences of “RDNA 4” or a Graphics Architecture field in the HTML — only generic “AMD RDNA” teaser text. Do not cite this page for “RDNA 4”. Labels on the page are Boost Frequency / Game Frequency and Typical Board Power (Desktop) verbatim.',
      wiringNote: 'Pins are connector groups like the other GPU entries: PCIe x16 edge (grouped), 2× 8-pin aux inlet group, and a grouped display-output pin (output itemisation not in fetched AMD specs ⚠).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe CEM edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', '2× 8-pin aux', 'power', 'Aux +12V inlet group (2× 8-pin connectors)', 150, 8], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped; itemisation ⚠ not in fetched AMD specs)', 281, 71]],
      specs: [['Device', 'RX 9070 XT'], ['Architecture', 'RDNA ⚠ (page never says RDNA 4)'], ['Compute units', '64 (4,096 stream processors)'], ['Clocks', '2970 MHz boost / 2400 MHz game'], ['Memory', '16 GB GDDR6 · 256-bit · 640 GB/s'], ['Cache', '64 MB Infinity Cache'], ['TBP', '304 W (750W PSU min)'], ['Aux power', '2× 8-pin']],
      datasheet: { label: 'Radeon RX 9070 XT — AMD official', url: 'https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070xt.html' },
      sim: { behavior: 'pc-board', w: 300, h: 140, controls: [], params: { pwrPin: 'PWR12V' } } }),

    C({ slug: 'gpu-voodoo-graphics', name: '3dfx Voodoo Graphics (1996)', cat: 'Phones & Computers', aliases: ['voodoo graphics', '3dfx voodoo', 'monster 3d'],
      voltage: 'PCI 2.1 slot-powered · VGA passthru', summary: 'The add-in 3D accelerator that created PC gaming 3D: PixelFX + TexelFX chips, scalable memory, VGA passthru cable.',
      lead: 'The **3dfx Voodoo Graphics** (1996) is the add-in 3D accelerator that created PC gaming 3D: a PCI 2.1 card pairing the PixelFX rasterizer and TexelFX texture engines — retail Diamond Monster 3D shipped 4MB EDO DRAM (2MB frame + 2MB texture). Memory was scalable per chip (1/2/4MB each side), so there is no single Voodoo memory size. Process (600nm), 50MHz clock and bus width are ⚠ not stated on the fetched 3dfx pages.',
      how: 'Voodoo rendered to its own framebuffer while the host 2D card picture looped through its VGA passthru cable — hence the passthru pin group below. TDP is not documented on fetched pages (n/d).',
      wiringNote: 'Pins are connector groups: PCI edge (grouped) and the VGA passthru in/out group. No aux-power input exists on this card.',
      pins: [['PCIE_EDGE', 'PCI edge', 'signal', 'PCI 2.1 edge fingers (grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['IO', 'VGA passthru', 'signal', 'VGA passthru in/out to 2D card (grouped)', 281, 71]],
      specs: [['Device', 'VOODOO GRAPHICS'], ['Year', '1996'], ['Process', '600nm ⚠ not on fetched 3dfx pages'], ['Memory', '1/2/4MB frame + 1/2/4MB texture (config-dep.)'], ['Clock', '50 MHz ⚠'], ['Interface', 'PCI 2.1'], ['TDP', 'Not documented']],
      datasheet: { label: '3dfx Voodoo Graphics — archived 3dfx page (1996)', url: 'https://web.archive.org/web/19961023025804/http://www.3dfx.com/products/voodoo.html' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'gpu-geforce-256', name: 'NVIDIA GeForce 256 (1999)', cat: 'Phones & Computers', aliases: ['geforce 256', 'geforce256', 'first gpu nvidia'],
      voltage: 'AGP 4X slot-powered', summary: 'The first “GPU”: hardware transform & lighting on a 128-bit interface, AGP 4X, August 1999.',
      lead: 'The **NVIDIA GeForce 256** (31 Aug 1999) is the first GPU-branded NVIDIA card, adding hardware transform and lighting: 128-bit memory interface (verified) on AGP 4X per the NVIDIA brief (PCI partner variants ⚠). Memory size/config (32MB SDR, DDR variant), 120MHz core and 220nm process are ⚠ standard-reported values — the fetched NVIDIA page table is scrambled/generic and does not state them cleanly.',
      how: 'TDP is not documented on fetched pages (n/d). Connector groups below are simplified edge/output groups.',
      wiringNote: 'Pins are connector groups: AGP edge (grouped) and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'AGP edge', 'signal', 'AGP 4X edge fingers (grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped)', 281, 71]],
      specs: [['Device', 'GEFORCE 256'], ['Year', '1999 (Aug 31)'], ['Process', '220nm ⚠ not on fetched page'], ['Memory', '32MB SDR (DDR variant) ⚠ / 128-bit ✓'], ['Clock', '120 MHz ⚠'], ['Interface', 'AGP 4X ✓ (PCI variants ⚠)'], ['TDP', 'Not documented']],
      datasheet: { label: 'GeForce 256 — archived NVIDIA page', url: 'https://web.archive.org/web/20031003011052/http://www.nvidia.com/page/geforce256.html' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'gpu-radeon-9700pro', name: 'ATI Radeon 9700 Pro (2002)', cat: 'Phones & Computers', aliases: ['radeon 9700 pro', '9700 pro', 'ati r300'],
      voltage: 'AGP 8X slot-powered', summary: 'ATI R300 flagship: 128MB DDR on a 256-bit bus, universal AGP 3.0 — first part to beat GeForce 4 Ti outright.',
      lead: 'The **ATI Radeon 9700 Pro** (R300; 2002 ⚠ — pages fetched are 2003 captures) is ATI flagship: 128MB DDR SDRAM (verified) on a 256-bit bus (verified), AGP 2X/4X/8X universal AGP 3.0 (verified). Process (150nm) and 325MHz core clock are ⚠ not stated on the fetched ATI page; TDP is n/d (ATI stated only a ≥300W PSU recommendation).',
      how: 'Connector groups below are simplified edge/output groups.',
      wiringNote: 'Pins are connector groups: AGP edge (grouped) and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'AGP edge', 'signal', 'Universal AGP 3.0 edge fingers (grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped)', 281, 71]],
      specs: [['Device', 'RADEON 9700 PRO'], ['Year', '2002 ⚠ (2003 captures fetched)'], ['Process', '150nm ⚠'], ['Memory', '128 MB DDR SDRAM ✓ / 256-bit ✓'], ['Clock', '325 MHz ⚠'], ['Interface', 'AGP 2X/4X/8X Universal 3.0 ✓'], ['TDP', 'Not documented (≥300W PSU rec.)']],
      datasheet: { label: 'Radeon 9700 Pro specs — archived ATI page', url: 'https://web.archive.org/web/20031205145025/http://www.ati.com/products/radeon9700/radeon9700pro/specs.html' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'gpu-8800-ultra', name: 'NVIDIA GeForce 8800 Ultra (2007)', cat: 'Phones & Computers', aliases: ['8800 ultra', 'geforce 8800 ultra', 'g80 ultra'],
      voltage: 'PCIe x16 slot + aux (grouped)', summary: 'G80 halo at 612MHz with 384-bit GDDR3 — NVIDIA own specs page misprints its memory as 512MB (flagged).',
      lead: 'The **GeForce 8800 Ultra** (May 2007) is NVIDIA G80 halo card: 612MHz core (verified), 384-bit GDDR3 interface (verified on family page), PCIe x16. ⚠ Memory size: the NVIDIA specs page lists “512MB” — an apparent template error matching the 8800 GT; its other fields (612MHz, 1,080MHz memory clock, 103.7GB/s) match the 768MB Ultra, recorded here as 768MB ⚠. Process (90nm) and 175W TDP are ⚠ not stated on fetched pages.',
      how: 'Connector groups below are simplified edge/aux/output groups; aux connector count is not itemised in the fetched specs ⚠.',
      wiringNote: 'Pins are connector groups: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux power', 'power', 'Aux inlet group (count ⚠ not in fetched specs)', 150, 8], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped)', 281, 71]],
      specs: [['Device', '8800 ULTRA'], ['Year', '2007 (May)'], ['Process', '90nm ⚠'], ['Memory', '768 MB GDDR3 ⚠ (page misprints 512MB) / 384-bit ✓'], ['Clock', '612 MHz ✓'], ['Interface', 'PCIe x16 ✓'], ['TDP', '175 W ⚠']],
      datasheet: { label: 'GeForce 8800 Ultra specs — archived NVIDIA page', url: 'https://web.archive.org/web/20120425050728/http://www.geforce.com/hardware/desktop-gpus/geforce-8800-ultra/specifications' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'gpu-gtx480', name: 'NVIDIA GeForce GTX 480 (2010)', cat: 'Phones & Computers', aliases: ['gtx 480', 'geforce gtx 480', 'fermi 480'],
      voltage: 'PCIe 2.0 x16 slot + aux (grouped)', summary: 'Fermi flagship: 700MHz, 1536MB GDDR5/384-bit at 40nm — the hot, hungry first Fermi card.',
      lead: 'The **GeForce GTX 480** (2010 ⚠ year from capture context) is NVIDIA Fermi flagship: 700MHz core (verified), 1536MB GDDR5 on 384-bit bus (verified), 40nm process (“3.0B transistors in 40nm” on the NVIDIA datasheet), PCIe 2.0 x16. TDP is ⚠ not stated on fetched pages (the page lists only a 600W minimum system PSU).',
      how: 'Connector groups below are simplified edge/aux/output groups; aux connector count is not itemised in the fetched specs ⚠.',
      wiringNote: 'Pins are connector groups: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux power', 'power', 'Aux inlet group (count ⚠ not in fetched specs)', 150, 8], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped)', 281, 71]],
      specs: [['Device', 'GTX 480'], ['Year', '2010 ⚠'], ['Process', '40nm ✓ (datasheet)'], ['Memory', '1536 MB GDDR5 ✓ / 384-bit ✓'], ['Clock', '700 MHz ✓'], ['Interface', 'PCIe 2.0 x16 ✓'], ['TDP', 'Not stated (600W PSU min listed) ⚠']],
      datasheet: { label: 'GeForce GTX 480/470 Web Datasheet — NVIDIA (PDF)', url: 'https://web.archive.org/web/20120813000304/http://www.geforce.com/Active/en_US/en_US/pdf/GTX-480-470-Web-Datasheet.pdf' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'gpu-gtx1080ti', name: 'NVIDIA GeForce GTX 1080 Ti (2017)', cat: 'Phones & Computers', aliases: ['gtx 1080 ti', 'geforce gtx 1080 ti', 'pascal ti'],
      voltage: 'PCIe x16 slot + aux (grouped)', summary: 'Pascal halo: 1480MHz base, 11GB GDDR5X/352-bit, 250W — the long-reigning flagship.',
      lead: 'The **GeForce GTX 1080 Ti** (2017) is NVIDIA Pascal halo card: 1480MHz base clock (1582MHz boost listed), 11GB GDDR5X on a 352-bit bus (verified), 250W maximum graphics card power (verified). Process (16nm FinFET) and PCIe 3.0 x16 generation are ⚠ not stated/verified on the fetched capture.',
      how: 'Connector groups below are simplified edge/aux/output groups; aux connector count is not itemised in the fetched specs ⚠.',
      wiringNote: 'Pins are connector groups: PCIe x16 edge (grouped), aux-power inlet group, and display outputs (grouped).',
      pins: [['PCIE_EDGE', 'PCIe x16 edge', 'signal', 'PCIe edge fingers (164 contacts, grouped)', 60, 134], ['GND', 'GND', 'power', 'Edge ground return', 90, 134], ['PWR12V', 'Aux power', 'power', 'Aux inlet group (count ⚠ not in fetched specs)', 150, 8], ['IO', 'Display outputs', 'signal', 'Display outputs (grouped)', 281, 71]],
      specs: [['Device', 'GTX 1080 TI'], ['Year', '2017 ✓'], ['Process', '16nm FinFET ⚠'], ['Memory', '11 GB GDDR5X ✓ / 352-bit ✓'], ['Clocks', '1480 MHz base / 1582 boost ✓'], ['Interface', 'PCIe 3.0 x16 ⚠ (generation unverified)'], ['TDP', '250 W ✓ (max graphics power)']],
      datasheet: { label: 'GeForce GTX 1080 Ti specs — archived NVIDIA page (2017)', url: 'https://web.archive.org/web/20170407013626/http://www.geforce.com/hardware/desktop-gpus/geforce-gtx-1080-ti/specifications' },
      sim: { behavior: 'none', w: 300, h: 140, controls: [], params: {} } }),

    C({ slug: 'desktop-mac-mini-m4', name: 'Apple Mac mini (M4, 2024)', cat: 'Phones & Computers', aliases: ['mac mini m4', 'mac mini 2024', 'apple mac mini'],
      voltage: 'AC-powered mini desktop (no battery)', summary: 'Apple 12.7cm-square mini PC: M4 or M4 Pro, front USB-C + headphone jack, rear TB4/TB5 — and no USB-A port at all.',
      lead: 'The **Mac mini (M4, 2024)** is Apple compact desktop in a 12.7 × 12.7 × 5.0cm silver slab: M4 (10-core CPU 4P+6E / 10-core GPU, 16GB unified, 256GB SSD) or M4 Pro (12-core CPU 8P+4E / 16-core GPU configurable to 14c/20c, 24GB unified, 512GB SSD); weights 0.67kg (M4) / 0.73kg (M4 Pro).',
      how: 'Front: 2× USB-C with USB 3 support (to 10Gb/s — ⚠ not Thunderbolt) and a 3.5mm headphone jack with high-impedance support. Rear: 3× Thunderbolt (M4: TB4 to 40Gb/s; M4 Pro: TB5 to 120Gb/s), HDMI (to 8K60/4K240), Gigabit Ethernet (10Gb CTO option). No USB-A port is listed anywhere in Apple complete port list, and no SD slot is listed. The P/E split of the configurable 14-core M4 Pro CPU is ⚠ not stated on the specs page.',
      wiringNote: 'Diagram pins are connector groups (front ports on the front edge of the top-view art; rear groups annotated on the top face). No battery — the machine is AC-powered, so no gated battery sim is claimed for this entry.',
      pins: [['USBC', '2× USB-C front', 'signal', 'USB 3 to 10Gb/s front ports — not Thunderbolt (grouped)', 60, 128], ['AUDIO', 'Headphone jack', 'signal', 'Front 3.5mm with high-impedance support', 168, 128], ['TB', '3× TB4/TB5 rear', 'signal', 'Rear Thunderbolt USB-C (M4 TB4 40Gb/s · M4 Pro TB5 120Gb/s) grouped', 120, 52], ['HDMI', 'HDMI', 'signal', 'Rear HDMI (to 8K@60 / 4K@240)', 96, 52], ['ETH', 'Ethernet', 'signal', 'Gigabit Ethernet standard (10Gb CTO)', 144, 52]],
      specs: [['Device', 'MAC MINI M4'], ['Chip', 'M4 10c/10c GPU · M4 Pro 12c/16c GPU (14c/20c config)'], ['Memory', '16GB (to 32GB) · M4 Pro 24GB (to 64GB)'], ['Storage', '256GB (to 2TB) · M4 Pro 512GB (to 8TB)'], ['Front ports', '2× USB-C 10Gb/s ⚠ not TB · 3.5mm hi-Z'], ['Rear ports', '3× TB4/TB5 · HDMI · GbE (10Gb CTO)'], ['USB-A', 'None listed (inferred from complete port list) ⚠'], ['Dimensions', '127 × 127 × 50 mm'], ['Weight', '0.67 kg (M4) / 0.73 kg (M4 Pro)']],
      datasheet: { label: 'Mac mini (2024) Tech Specs — Apple Support', url: 'https://support.apple.com/en-us/121555' },
      sim: { behavior: 'none', w: 240, h: 150, controls: [], params: {} } }),

    C({ slug: 'cpu-i7-13700k', name: 'Intel Core i7-13700K (LGA1700)', cat: 'Phones & Computers', aliases: ['i7-13700k', 'core i7 13700k', 'raptor lake cpu'],
      voltage: 'VCCIN-fed on-board VRM · FCLGA1700', summary: 'Raptor Lake’s 16-core/24-thread flagship-mainstream: 8P+8E cores, 5.4GHz peak, LGA1700 lands under an IHS.',
      lead: 'The **Core i7-13700K** (2022) is Intel’s 16-core (8 performance + 8 efficiency) / 24-thread Raptor Lake desktop CPU in **FCLGA1700**: 3.40 GHz P-core base, up to 5.40 GHz turbo, 125 W base power (253 W max turbo), on Intel 7 process.',
      how: 'The motherboard’s voltage regulators turn the PSU’s +12V (EPS12V input) into the core rails; the CPU presents ~1700 spring-loaded lands against the socket. Below are the power/signal groups, not all 1700 lands — the full land map is in Intel’s datasheet.',
      wiringNote: 'Simplified land groups for the simulator (full LGA1700 land pinout in the linked ARK/datasheet): VCCIN is the VRM-fed input domain, VCORE/VCCIO/GND the core+IO rails and ground mesh, PLTRST# the platform reset.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped lands)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground land mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Base clock pair (grouped)', 188, 140]],
      specs: [['Device', 'i7-13700K'], ['Socket', 'FCLGA1700 (LGA1700)'], ['Cores', '16 (8P + 8E) / 24 threads'], ['Clocks', 'P 3.40 GHz base, 5.40 GHz max turbo'], ['Process', 'Intel 7'], ['Power', '125W base / 253W max turbo']],
      datasheet: { label: 'Intel Core i7-13700K — Intel ARK', url: 'https://ark.intel.com/content/www/us/en/ark/products/230500.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen7-7800x3d', name: 'AMD Ryzen 7 7800X3D (AM5)', cat: 'Phones & Computers', aliases: ['7800x3d', 'ryzen 7 7800x3d', 'x3d cpu'],
      voltage: 'AM5 socket · on-board VRM fed', summary: 'The gaming king: 8 Zen4 cores + 64MB of stacked 3D V-Cache under the IHS (96MB L3 total), Socket AM5.',
      lead: 'The **Ryzen 7 7800X3D** (2023) pairs 8 Zen 4 cores with **3D V-Cache**: a second L3 die stacked on the CCD lifts total L3 to **96 MB** (32 MB base + 64 MB stacked), boosting at 5.0 GHz in Socket AM5 at 120W TDP.',
      how: 'Like other AM5 parts it exposes its lands to the motherboard VRMs; the stacked cache die sits between the core die and the IHS. Land groups (not all 1718 socket contacts) are shown below with the simplification declared — full map in AMD’s documentation.',
      wiringNote: 'Simplified socket-contact groups for the simulator: input/core/IO power domains, ground mesh, reset and reference clock. DDR5-5200 is the official memory speed for this CPU.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', '7800X3D'], ['Socket', 'AM5'], ['Cores', '8 cores / 16 threads'], ['Clocks', '4.2 GHz base / 5.0 GHz boost'], ['Cache', '32 MB L2+L3 base + 64 MB 3D V-Cache = 96 MB L3'], ['TDP', '120 W']],
      datasheet: { label: 'AMD Ryzen 7 7800X3D product page', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-7-7800x3d.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-athlon-64-3200p', name: 'AMD Athlon 64 3200+ (Socket 754)', cat: 'Phones & Computers', aliases: ['athlon 64 3200+', 'ada3200aep5ap', 'athlon 64 2003'],
      voltage: 'Socket 754 · 89W TDP class', summary: 'The original hammer: 2.0GHz Clawhammer on Socket 754 — the 3200+ that opened the 64-bit desktop era in 2003.',
      lead: 'The **Athlon 64 3200+** (2003 launch part, Clawhammer ADA3200AEP5AP) is AMD first mainstream 64-bit desktop CPU: 2.0GHz, 1MB L2 (no L3), 89W, in **Socket 754** — not the later Socket 939 parts that reused the same “3200+” branding.',
      how: 'AMD OPN package character distinguishes them: A = 754-pin lidded, D = 939-pin lidded. The 754 family also includes the 2.2GHz/512KB Newcastle (ADA3200AEP4AX); every 939-branded 3200+ (Venice/Winchester steppings, 67-89W) came later. Contact groups below are simplified socket-contact groups — the full 754-pin map is in the linked AMD datasheets.',
      wiringNote: 'Simplified contact groups (full 754-pin map in AMD Power and Thermal Data Sheet 30430): VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'ATHLON 64 3200+'], ['Socket', '754 (launch Clawhammer ADA3200AEP5AP)'], ['Cores', '1 core / 1 thread'], ['Clocks', '2.0 GHz'], ['Cache', '1 MB L2 (no L3)'], ['TDP', '89 W']],
      datasheet: { label: 'AMD Athlon 64 Power and Thermal Data Sheet 30430 (PDF)', url: 'https://www.amd.com/content/dam/amd/en/documents/archived-tech-docs/datasheets/30430.pdf' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-phenom-ii-x4-955', name: 'AMD Phenom II X4 955 Black Edition (AM3)', cat: 'Phones & Computers', aliases: ['phenom ii 955', 'phenom ii x4 955 be', '955 black edition'],
      voltage: 'Socket AM3 · 125W TDP class', summary: 'Deneb quad-core at 3.2GHz with 6MB L3 and an unlocked multiplier — AMD budget overclocking staple of 2009.',
      lead: 'The **Phenom II X4 955 Black Edition** pairs four cores at 3.2GHz with a shared 6MB L3 in **Socket AM3** at 125W TDP, with an unlocked multiplier for manual tuning. (The 2009 launch year is inferred from AMD model-comparison page captured Dec 2009; that page carries no launch-date field.)',
      how: 'The archived AMD comparison page lists only the 125W Black Edition 955; a later 95W C3 revision appears in secondary sources but is not documented on the fetched AMD page, so only the 125W BE is specified here. Contact groups below are simplified socket-contact groups — full AM3 pin map in AMD documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups. Full AM3 (941-contact) pin map is in the linked AMD documentation.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'PHENOM II X4 955 BE'], ['Socket', 'AM3'], ['Cores', '4 cores / 4 threads'], ['Clocks', '3.2 GHz'], ['Cache', '6 MB L3'], ['TDP', '125 W']],
      datasheet: { label: 'AMD Phenom II model comparison (archived)', url: 'https://web.archive.org/web/20101221045849/http://www.amd.com/us/products/desktop/processors/phenom-ii/Pages/phenom-ii-model-number-comparison.aspx' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-fx-8350', name: 'AMD FX-8350 (AM3+)', cat: 'Phones & Computers', aliases: ['fx-8350', 'fx8350', 'amd fx 8350 vishera'],
      voltage: 'Socket AM3+ · 125W TDP class', summary: 'Vishera eight-core flagship: 4.0/4.2GHz with 8MB L3 on AM3+ — the last of the FX line.',
      lead: 'The **FX-8350** (Vishera, Socket AM3+) is AMD eight-core desktop flagship: 4.0GHz base / 4.2GHz boost, 8MB shared L3, 125W TDP. (A 2012 launch year is commonly listed; the archived AMD product page fetched carries no launch-date field, so the year is not asserted from AMD here.)',
      how: 'Vishera pairs eight cores at 4.0-4.2GHz with 8MB of shared L3 on Socket AM3+ boards with 125W-class VRMs. Contact groups below are simplified socket-contact groups — full AM3+ pin map in AMD documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'FX-8350'], ['Socket', 'AM3+'], ['Cores', '8 cores / 8 threads'], ['Clocks', '4.0 GHz base / 4.2 GHz boost'], ['Cache', '8 MB L3'], ['TDP', '125 W']],
      datasheet: { label: 'AMD FX-8350 product page (archived)', url: 'https://web.archive.org/web/20220505224343/https://www.amd.com/en/product/1451' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen-7-1800x', name: 'AMD Ryzen 7 1800X (AM4)', cat: 'Phones & Computers', aliases: ['ryzen 7 1800x', '1800x', 'first ryzen'],
      voltage: 'Socket AM4 · 95W TDP class', summary: 'Summit Ridge launch flagship: 8 Zen cores / 16 threads at 3.6/4.0GHz — the CPU that restarted the core-count war.',
      lead: 'The **Ryzen 7 1800X** (2017, Summit Ridge) launched AMD Zen desktop line: 8 cores / 16 threads at 3.6GHz base / 4.0GHz max boost, 16MB L3, 95W TDP, Socket AM4. (AMD lists 4.0GHz Max Boost; the 4.1GHz XFR figure is not in AMD spec table.)',
      how: 'Summit Ridge brought SMT and a shared 16MB L3 pool across two core complexes to the mainstream socket. Contact groups below are simplified socket-contact groups (AM4 is a 1331-contact PGA) — full map in AMD documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'RYZEN 7 1800X'], ['Socket', 'AM4'], ['Cores', '8 cores / 16 threads'], ['Clocks', '3.6 GHz base / 4.0 GHz boost'], ['Cache', '16 MB L3'], ['TDP', '95 W']],
      datasheet: { label: 'AMD Ryzen 7 1800X support page', url: 'https://www.amd.com/en/support/downloads/drivers.html/processors/ryzen/ryzen-1000-series/amd-ryzen-7-1800x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen-9-5950x', name: 'AMD Ryzen 9 5950X (AM4)', cat: 'Phones & Computers', aliases: ['ryzen 9 5950x', '5950x', 'zen 3 flagship'],
      voltage: 'Socket AM4 · 105W TDP class', summary: 'Zen 3 halo part: 16 cores / 32 threads at 3.4/4.9GHz with 64MB L3 — AM4 generation peak.',
      lead: 'The **Ryzen 9 5950X** (2020, Vermeer) is the Zen 3 halo desktop CPU: 16 cores / 32 threads at 3.4GHz base / 4.9GHz boost, 64MB L3, 105W TDP, Socket AM4.',
      how: 'Vermeer unifies each 8-core complex into a single 32MB L3 slice (64MB total here) instead of splitting cache per quad — the architectural change behind the IPC jump. Contact groups below are simplified socket-contact groups — full AM4 map in AMD documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'RYZEN 9 5950X'], ['Socket', 'AM4'], ['Cores', '16 cores / 32 threads'], ['Clocks', '3.4 GHz base / 4.9 GHz boost'], ['Cache', '64 MB L3'], ['TDP', '105 W']],
      datasheet: { label: 'AMD Ryzen 9 5950X product page', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-9-5950x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-intel-8086', name: 'Intel 8086 (1978)', cat: 'Phones & Computers', aliases: ['8086', 'intel 8086', 'first x86'],
      voltage: '5 MHz part · supply not stated on fetched source', summary: 'The 5MHz 16-bit processor of June 1978 that founded the x86 line — Intel history confirms date and clock; package/power are flagged unverified in-entry.',
      lead: 'The **Intel 8086** (June 1978) is the 16-bit processor that founded the x86 line — verified here at its initial 5 MHz clock from Intel own history page. Package, cache and power figures commonly listed elsewhere (40-pin DIP, no on-chip cache, pre-TDP era) are NOT stated on that Intel source, so this entry does not assert them; they are recorded as unverified in the specs below.',
      how: 'Single-core/single-thread terminology is anachronistic for 1978; the 8086 is one core with no on-chip cache. The simplified contact groups below are a simulator placeholder, not a pinout — the Intel history page fetched publishes no pin map.',
      wiringNote: 'Simplified contact groups only (VCC/GND/clock/bus groups) — no verified 8086 pin map is claimed in this entry. See specs for the explicit unverified package/cache/TDP flags.',
      pins: [['VCC', 'VCC', 'power', 'Supply rail (grouped; level not stated on fetched Intel source)', 58, 60], ['GND', 'GND', 'power', 'Ground (grouped)', 58, 140], ['CLK', 'CLK', 'clock', 'Clock input (grouped)', 142, 60], ['BUS', 'BUS', 'signal', 'Bus contacts (grouped)', 142, 140]],
      specs: [['Device', 'INTEL 8086'], ['Year', '1978 (June)'], ['Clock', '5 MHz (initial part)'], ['Package', 'Not stated on fetched Intel source'], ['Cache', 'None on-chip (not stated on fetched source)'], ['TDP', 'Not specified (pre-TDP era)']],
      datasheet: { label: 'Intel 8086 history — Intel', url: 'https://www.intel.com/content/www/us/en/history/virtual-vault/articles/the-intel-8086.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-pentium-p54c-75', name: 'Intel Pentium 75 MHz (P54C, Socket 5)', cat: 'Phones & Computers', aliases: ['pentium p54c', 'pentium 75', 'pentium socket 5'],
      voltage: 'Socket 5 (SPGA) · 3.3V core era', summary: 'The shrinkage Pentium: 75MHz P54C on Socket 5 with 16KB L1 — successor to the 1993 original P5.',
      lead: 'The **Pentium 75 MHz (P54C)** is the first shrink-core Pentium: 75MHz (P54C range 75-100MHz), 16KB L1 cache (8KB code + 8KB data), Socket 5 SPGA, 8.0W max active dissipation (3.0W typical) per the Intel datasheet. Correction to the common premise: 1993 was the original P5 Pentium (60/66MHz, Socket 4); the P54C core followed in 1994 — a year not confirmed on an Intel page fetched for this entry.',
      how: 'P54C moved the Pentium to a 3.3V core (with board regulation from 5V) and Socket 5. Contact groups below are simplified socket-contact groups — full SPGA pin map in the linked Intel datasheet.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board regulator, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'PENTIUM 75 (P54C)'], ['Socket', '5 (SPGA)'], ['Cores', '1 core / 1 thread'], ['Clocks', '75 MHz (P54C range 75-100 MHz)'], ['Cache', '16 KB L1 (8K code + 8K data)'], ['Power', '8.0W max active · 3.0W typ']],
      datasheet: { label: 'Intel Pentium Processor Datasheet 241997-010 (hosted copy)', url: 'https://datasheets.chipdb.org/Intel/x86/Pentium/24199710.PDF' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-pentium-iii-katmai-500', name: 'Intel Pentium III 500 MHz (Katmai, Slot 1)', cat: 'Phones & Computers', aliases: ['pentium iii katmai', 'pentium 3 500', 'slot 1 pentium iii'],
      voltage: 'Slot 1 (SC242) · 28W class', summary: 'Katmai cartridge CPU: 500MHz with 512KB L2 at half core clock in a Slot 1 SECC package.',
      lead: 'The **Pentium III 500 MHz (Katmai)** (datasheet May 1999; exact launch month not verified here) is Intel Slot 1 cartridge CPU: 500MHz, 32KB L1 (16K+16K), 512KB L2 running at half core clock, 28.0W, in SC242 SECC/SECC2 packages.',
      how: 'Katmai added SSE instructions and moved L2 into the cartridge; L2 at half-speed (250MHz) is the defining compromise of early Slot 1 parts. Contact groups below are simplified edge-contact groups — full SC242 map in the linked Intel datasheet.',
      wiringNote: 'Simplified edge-contact groups: core input domain, ground mesh, reset and reference clock groups along the Slot 1 edge.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'PENTIUM III 500'], ['Socket', 'Slot 1 (SC242 SECC/SECC2)'], ['Cores', '1 core / 1 thread'], ['Clocks', '500 MHz'], ['Cache', '32 KB L1 · 512 KB L2 @ ½ clock'], ['TDP', '28.0 W']],
      datasheet: { label: 'Intel Pentium III Datasheet 244452-002 (hosted copy)', url: 'https://datasheets.chipdb.org/Intel/x86/Pentium%20III/24445202.pdf' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-core-2-duo-e6600', name: 'Intel Core 2 Duo E6600 (LGA775)', cat: 'Phones & Computers', aliases: ['core 2 duo e6600', 'e6600 conroe', 'core 2 duo'],
      voltage: 'PLGA775 · 65W TDP class', summary: 'Conroe dual-core at 2.40GHz with 4MB L2 — the Core 2 launch chip that buried NetBurst.',
      lead: 'The **Core 2 Duo E6600** (Q3 2006, Conroe) is Intel quad-trimmed dual-core flagship: 2 cores / 2 threads at 2.40GHz, 4MB shared L2, 65W TDP, PLGA775 package.',
      how: 'Conroe moved to a wide, short-pipeline design with shared L2 between the two cores — the architecture that ended the Pentium 4 era. Contact groups below are simplified socket-contact groups — full LGA775 map in Intel documentation (ARK page via Wayback snapshot; live page unpublished).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'CORE 2 DUO E6600'], ['Socket', 'PLGA775 (LGA775)'], ['Cores', '2 cores / 2 threads'], ['Clocks', '2.40 GHz'], ['Cache', '4 MB L2'], ['TDP', '65 W']],
      datasheet: { label: 'Intel Core 2 Duo E6600 — ARK (Wayback snapshot)', url: 'https://web.archive.org/web/20210716023734/https://www.intel.com/content/www/us/en/products/sku/27250/intel-core2-duo-processor-e6600-4m-cache-2-40-ghz-1066-mhz-fsb/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-core-i7-920', name: 'Intel Core i7-920 (LGA1366)', cat: 'Phones & Computers', aliases: ['core i7 920', 'i7-920 bloomfield', 'nehalem 920'],
      voltage: 'FCLGA1366 · 130W TDP class', summary: 'Bloomfield launch flagship: quad-core Nehalem with integrated memory controller and QuickPath, 2.66GHz.',
      lead: 'The **Core i7-920** (Q4 2008, Bloomfield) is the launch Nehalem desktop CPU: 4 cores / 8 threads at 2.66GHz, 8MB Smart Cache, 130W TDP, FCLGA1366 package with integrated DDR3 memory controller and QuickPath Interconnect.',
      how: 'Nehalem moved the memory controller on-die, ended the front-side bus for high-end Intel desktops, and added Hyper-Threading back. Contact groups below are simplified socket-contact groups — full LGA1366 map in Intel documentation (ARK via Wayback snapshot).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'CORE i7-920'], ['Socket', 'FCLGA1366 (LGA1366)'], ['Cores', '4 cores / 8 threads'], ['Clocks', '2.66 GHz'], ['Cache', '8 MB Smart Cache'], ['TDP', '130 W']],
      datasheet: { label: 'Intel Core i7-920 — ARK (Wayback snapshot)', url: 'https://web.archive.org/web/20210717115910/https://www.intel.com/content/www/us/en/products/sku/37147/intel-core-i7920-processor-8m-cache-2-66-ghz-4-80-gts-intel-qpi/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-core-i7-4770k', name: 'Intel Core i7-4770K (LGA1150)', cat: 'Phones & Computers', aliases: ['core i7 4770k', '4770k haswell', 'i7-4770k'],
      voltage: 'FCLGA1150 · 84W TDP class', summary: 'Haswell K- thought leader: 4c/8t at 3.50GHz base / 3.90GHz turbo with unlocked multiplier, 84W.',
      lead: 'The **Core i7-4770K** (Q2 2013, Haswell) is Intel mainstream flagship: 4 cores / 8 threads at 3.50GHz base (up to 3.90GHz turbo per ARK), 8MB Smart Cache, 84W TDP, FCLGA1150 package with integrated voltage regulation.',
      how: 'Haswell integrated the voltage regulator on-package and ran the desktop socket at FCLGA1150 — the K suffix marks the unlocked multiplier. Contact groups below are simplified socket-contact groups — full LGA1150 map in Intel ARK documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'CORE i7-4770K'], ['Socket', 'FCLGA1150 (LGA1150)'], ['Cores', '4 cores / 8 threads'], ['Clocks', '3.50 GHz base / 3.90 GHz turbo'], ['Cache', '8 MB Smart Cache'], ['TDP', '84 W']],
      datasheet: { label: 'Intel Core i7-4770K — Intel ARK', url: 'https://www.intel.com/content/www/us/en/products/sku/75123/intel-core-i74770k-processor-8m-cache-up-to-3-90-ghz/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-core-i7-8700k', name: 'Intel Core i7-8700K (LGA1151)', cat: 'Phones & Computers', aliases: ['core i7 8700k', '8700k coffee lake', 'i7-8700k'],
      voltage: 'FCLGA1151 · 95W TDP class', summary: 'Coffee Lake K flagship: first mainstream Intel 6-core / 12-thread desktop at 3.70/4.70GHz, 95W.',
      lead: 'The **Core i7-8700K** (Q4 2017, Coffee Lake) is Intel mainstream six-core flagship: 6 cores / 12 threads at 3.70GHz base (up to 4.70GHz turbo per ARK), 12MB Smart Cache, 95W TDP, FCLGA1151 package.',
      how: 'Coffee Lake raised mainstream Intel desktop from four to six cores on the same LGA1151 socket generation. Contact groups below are simplified socket-contact groups — full LGA1151 map in Intel ARK documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'CORE i7-8700K'], ['Socket', 'FCLGA1151 (LGA1151)'], ['Cores', '6 cores / 12 threads'], ['Clocks', '3.70 GHz base / 4.70 GHz turbo'], ['Cache', '12 MB Smart Cache'], ['TDP', '95 W']],
      datasheet: { label: 'Intel Core i7-8700K — Intel ARK', url: 'https://www.intel.com/content/www/us/en/products/sku/126684/intel-core-i78700k-processor-12m-cache-up-to-4-70-ghz/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a4', name: 'Apple A4 SoC', cat: 'Phones & Computers', aliases: ['apple a4', 'a4 soc', 's5l8900'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Apple first silicon: Cortex-A8 + PowerVR SGX535 in the original iPad and iPhone 4.',
      lead: 'The **Apple A4** pairs one Cortex-A8 core with a PowerVR SGX535 GPU; first device iPad (1st generation). Process (45nm Samsung) and GPU configuration are teardown-sourced (†), not Apple-published.',
      how: '† figures in these A-series entries come from teardowns (Chipworks/TechInsights/AnandTech via the linked compilation); Apple never published process nodes or (for A4-A10) GPU core counts. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock. No pin-level BGA map is claimed.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A4'], ['Process', '45nm Samsung †'], ['CPU', '1× Cortex-A8'], ['GPU', 'PowerVR SGX535 ×1 †'], ['First device', 'iPad (1st generation)']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a5', name: 'Apple A5 SoC', cat: 'Phones & Computers', aliases: ['apple a5', 'a5 soc', 's5l8940'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Dual Cortex-A9 + dual-core SGX543MP2: iPad 2 and iPhone 4S generation.',
      lead: 'The **Apple A5** pairs two Cortex-A9 cores with a dual-core PowerVR SGX543MP2 GPU; first device iPad 2. Process (45nm Samsung, later 32nm shrink) and GPU count are teardown-sourced (†).',
      how: '† figures are teardown-sourced, not Apple-published (see A4 entry note). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A5'], ['Process', '45nm Samsung; later 32nm shrink †'], ['CPU', '2× Cortex-A9'], ['GPU', 'PowerVR SGX543MP2 ×2 †'], ['First device', 'iPad 2']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a6', name: 'Apple A6 SoC', cat: 'Phones & Computers', aliases: ['apple a6', 'a6 soc', 'swift soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Apple first custom Swift cores with triple-core SGX543MP3 — the iPhone 5 chip.',
      lead: 'The **Apple A6** pairs two custom Swift cores with a triple-core PowerVR SGX543MP3 GPU; first device iPhone 5. Process (32nm HKMG Samsung) and GPU count are teardown-sourced (†).',
      how: '† figures are teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A6'], ['Process', '32nm HKMG Samsung †'], ['CPU', '2× Swift (custom)'], ['GPU', 'PowerVR SGX543MP3 ×3 †'], ['First device', 'iPhone 5']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a7', name: 'Apple A7 SoC', cat: 'Phones & Computers', aliases: ['apple a7', 'a7 soc', 'first 64-bit phone soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 64-bit phone SoC: dual Cyclone cores + G6430 GPU in the iPhone 5s.',
      lead: 'The **Apple A7** pairs two Cyclone cores with a 4-cluster PowerVR G6430 GPU; first device iPhone 5s — the first 64-bit SoC in a phone. Process (28nm HKMG Samsung) and GPU clustering are teardown-sourced (†).',
      how: '† figures are teardown-sourced, not Apple-published (“4-cluster” is AnandTech terminology). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A7'], ['Process', '28nm HKMG Samsung †'], ['CPU', '2× Cyclone'], ['GPU', 'PowerVR G6430 (4-cluster) †'], ['First device', 'iPhone 5s']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a8', name: 'Apple A8 SoC', cat: 'Phones & Computers', aliases: ['apple a8', 'a8 soc', 'typhoon soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Dual Typhoon cores + GX6450 GPU: the iPhone 6 generation chip at 20nm.',
      lead: 'The **Apple A8** pairs two Typhoon cores with a 4-cluster PowerVR GX6450 GPU; first devices iPhone 6 / 6 Plus. Process (20nm TSMC) and GPU clustering are teardown-sourced (†).',
      how: '† figures are teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A8'], ['Process', '20nm TSMC †'], ['CPU', '2× Typhoon'], ['GPU', 'PowerVR GX6450 (4-cluster) †'], ['First device', 'iPhone 6 / 6 Plus']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a9', name: 'Apple A9 SoC', cat: 'Phones & Computers', aliases: ['apple a9', 'a9 soc', 'twister soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Dual Twister cores + 6-core GT7600: iPhone 6s chip dual-sourced from Samsung and TSMC.',
      lead: 'The **Apple A9** pairs two Twister cores with a 6-core PowerVR GT7600 GPU; first devices iPhone 6s / 6s Plus. It was dual-sourced — 14nm Samsung 14LPE and 16nm TSMC 16FFC dies both shipped († teardown-sourced).',
      how: '† figures are teardown-sourced, not Apple-published; the dual-source split is a teardown finding, not an Apple statement. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A9'], ['Process', '14nm Samsung 14LPE / 16nm TSMC 16FFC †'], ['CPU', '2× Twister'], ['GPU', 'PowerVR GT7600 ×6 †'], ['First device', 'iPhone 6s / 6s Plus']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a10-fusion', name: 'Apple A10 Fusion SoC', cat: 'Phones & Computers', aliases: ['apple a10', 'a10 fusion', 'a10 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First Fusion part: 2 performance + 2 efficiency cores with GT7600 Plus GPU in iPhone 7.',
      lead: 'The **Apple A10 Fusion** pairs a 2+2 big.LITTLE-style CPU (2 performance + 2 efficiency cores) with a 6-core PowerVR GT7600 Plus GPU; first devices iPhone 7 / 7 Plus. Process (16nm TSMC FinFET) and GPU count are teardown-sourced (†).',
      how: '† figures are teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A10 FUSION'], ['Process', '16nm FinFET TSMC †'], ['CPU', '4 (2 performance + 2 efficiency)'], ['GPU', 'PowerVR GT7600 Plus ×6 †'], ['First device', 'iPhone 7 / 7 Plus']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a11-bionic', name: 'Apple A11 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a11', 'a11 bionic', 'a11 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '6-core CPU (2P+4E) + first Apple-designed GPU: iPhone 8/X generation at 10nm.',
      lead: 'The **Apple A11 Bionic** pairs a 6-core CPU (2 performance + 4 efficiency) with Apple first in-house 3-core GPU; first devices iPhone 8 / 8 Plus / X. Process (10nm TSMC 10FF) is teardown-sourced (†).',
      how: '† process figure is teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A11 BIONIC'], ['Process', '10nm TSMC 10FF †'], ['CPU', '6 (2P + 4E)'], ['GPU', '3-core (Apple-designed)'], ['First device', 'iPhone 8 / 8 Plus / X']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a12-bionic', name: 'Apple A12 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a12', 'a12 bionic', 'a12 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 7nm phone SoC: 6-core CPU + 4-core GPU in iPhone XS generation.',
      lead: 'The **Apple A12 Bionic** (TSMC N7, 7nm) pairs a 6-core CPU (2P + 4E) with a 4-core GPU; first devices iPhone XS / XS Max / XR.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A12 BIONIC'], ['Process', '7nm (TSMC N7)'], ['CPU', '6 (2P + 4E)'], ['GPU', '4-core'], ['First device', 'iPhone XS / XS Max / XR']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a13-bionic', name: 'Apple A13 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a13', 'a13 bionic', 'a13 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'iPhone 11 generation chip: 6-core CPU + 4-core GPU on optimized 7nm.',
      lead: 'The **Apple A13 Bionic** pairs a 6-core CPU (2P + 4E) with a 4-core GPU; first devices iPhone 11 / 11 Pro / 11 Pro Max. The N7P variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A13 BIONIC'], ['Process', '7nm (TSMC N7P) † variant'], ['CPU', '6 (2P + 4E)'], ['GPU', '4-core'], ['First device', 'iPhone 11 / 11 Pro / 11 Pro Max']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a14-bionic', name: 'Apple A14 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a14', 'a14 bionic', 'a14 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 5nm phone SoC, debuting in iPad Air before iPhone 12: 6-core CPU + 4-core GPU.',
      lead: 'The **Apple A14 Bionic** pairs a 6-core CPU (2P + 4E) with a 4-core GPU; first device iPad Air (4th generation), announced before iPhone 12. The N5 variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published (Apple states 5nm). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A14 BIONIC'], ['Process', '5nm (TSMC N5) † variant'], ['CPU', '6 (2P + 4E)'], ['GPU', '4-core'], ['First device', 'iPad Air (4th generation)']],
      datasheet: { label: 'Apple Newsroom — A14 Bionic announcement', url: 'https://www.apple.com/newsroom/2020/10/all-new-ipad-air-with-advanced-a14-bionic-chip-available-to-order-starting-today/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a15-bionic', name: 'Apple A15 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a15', 'a15 bionic', 'a15 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'iPhone 13 chip with binned GPUs: 5-core in Pro models, 4-core in 13/mini.',
      lead: 'The **Apple A15 Bionic** pairs a 6-core CPU (2P + 4E) with a binned GPU — 5-core in iPhone 13 Pro models, 4-core in iPhone 13/mini (⚠ binning, not two chips); first device class iPhone 13 series. The N5P variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A15 BIONIC'], ['Process', '5nm (TSMC N5P) † variant'], ['CPU', '6 (2P + 4E)'], ['GPU', '5-core (Pro) / 4-core (13/mini) — binned ⚠'], ['First device', 'iPhone 13 series']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a16-bionic', name: 'Apple A16 Bionic SoC', cat: 'Phones & Computers', aliases: ['apple a16', 'a16 bionic', 'a16 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'iPhone 14 Pro chip: 6-core CPU + 5-core GPU on Apple “4nm” process (N4P-class).',
      lead: 'The **Apple A16 Bionic** pairs a 6-core CPU (2P + 4E) with a 5-core GPU; first devices iPhone 14 Pro / 14 Pro Max. Apple markets “4 nm”; the TSMC N4P designation (technically 5nm family) is ⚠ contested/teardown-sourced.',
      how: '⚠ Process naming is contested between Apple marketing (“4 nm”) and teardown node identification (N4P). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A16 BIONIC'], ['Process', '4nm-class (TSMC N4P) ⚠'], ['CPU', '6 (2P + 4E)'], ['GPU', '5-core'], ['First device', 'iPhone 14 Pro / 14 Pro Max']],
      datasheet: { label: 'Apple silicon — Wikipedia (A-series table)', url: 'https://en.wikipedia.org/wiki/Apple_silicon' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a17-pro', name: 'Apple A17 Pro SoC', cat: 'Phones & Computers', aliases: ['apple a17 pro', 'a17 pro soc', 'a17'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 3nm phone SoC: 6-core CPU + 6-core GPU with hardware ray tracing (iPhone 15 Pro).',
      lead: 'The **Apple A17 Pro** pairs a 6-core CPU (2P + 4E) with a 6-core GPU; first devices iPhone 15 Pro / 15 Pro Max. Apple states first 3nm chip; the N3B variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A17 PRO'], ['Process', '3nm (TSMC N3B) † variant'], ['CPU', '6 (2P + 4E)'], ['GPU', '6-core'], ['First device', 'iPhone 15 Pro / 15 Pro Max']],
      datasheet: { label: 'Apple Newsroom — A17 Pro announcement', url: 'https://www.apple.com/newsroom/2023/09/apple-unveils-iphone-15-pro-and-iphone-15-pro-max/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a18', name: 'Apple A18 SoC', cat: 'Phones & Computers', aliases: ['apple a18', 'a18 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Base iPhone 16 chip: 6-core CPU (2P+4E) + 5-core GPU on second-gen 3nm.',
      lead: 'The **Apple A18** pairs a 6-core CPU (2P + 4E) with a 5-core GPU on second-generation 3nm; first devices iPhone 16 / 16 Plus. The N3E variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published (Apple states 2nd-gen 3nm). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A18'], ['Process', '3nm 2nd-gen (TSMC N3E) †'], ['CPU', '6 (2P + 4E)'], ['GPU', '5-core'], ['First device', 'iPhone 16 / 16 Plus']],
      datasheet: { label: 'Apple iPhone 16 tech specs', url: 'https://www.apple.com/iphone-16/specs/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-apple-a18-pro', name: 'Apple A18 Pro SoC', cat: 'Phones & Computers', aliases: ['apple a18 pro', 'a18 pro soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Pro iPhone 16 chip: 6-core CPU + 6-core GPU on second-gen 3nm with larger die.',
      lead: 'The **Apple A18 Pro** pairs a 6-core CPU (2P + 4E) with a 6-core GPU on second-generation 3nm; first devices iPhone 16 Pro / 16 Pro Max. The N3E variant name is teardown-sourced (†).',
      how: '† variant naming is teardown-sourced, not Apple-published (Apple states 2nd-gen 3nm). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'APPLE A18 PRO'], ['Process', '3nm 2nd-gen (TSMC N3E) † variant'], ['CPU', '6 (2P + 4E)'], ['GPU', '6-core'], ['First device', 'iPhone 16 Pro / 16 Pro Max']],
      datasheet: { label: 'Apple Newsroom — A18 Pro announcement', url: 'https://www.apple.com/newsroom/2024/09/apple-debuts-iphone-16-pro-and-iphone-16-pro-max/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-kirin-980', name: 'HiSilicon Kirin 980', cat: 'Phones & Computers', aliases: ['kirin 980', 'hisilicon 980'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 7nm phone SoC (official): 2+2+4 A76/A55 octa-core + Mali-G76 MP10, LTE Cat21.',
      lead: 'The **HiSilicon Kirin 980** (TSMC 7nm per HiSilicon official page) is an octa-core (2+2+4) SoC: 2× Cortex-A76 @2.6GHz (prime-rate pair, no single prime) + 2× A76 @1.92GHz + 4× A55 @1.8GHz, Mali-G76 MP10 GPU, LTE Cat21 (1.4Gbps DL); first device Mate 20 Pro (Oct 2018).',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'KIRIN 980'], ['Process', 'TSMC 7nm (HiSilicon official)'], ['CPU', '2×A76@2.6 + 2×A76@1.92 + 4×A55@1.8'], ['GPU', 'Mali-G76 MP10'], ['Modem', 'LTE Cat21 · 1.4 Gbps DL'], ['First device', 'Mate 20 Pro (2018)']],
      datasheet: { label: 'HiSilicon Kirin 980 — HiSilicon official', url: 'https://www.hisilicon.com/en/products/Kirin/Kirin-flagship-chips/Kirin-980' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-kirin-990-5g', name: 'HiSilicon Kirin 990 5G', cat: 'Phones & Computers', aliases: ['kirin 990 5g', 'kirin 990', 'hisilicon 990'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '7nm+ EUV flagship with integrated Balong 5000 (sub-6 SA/NSA): Mali-G76 MP16, Mate 30 Pro 5G chip.',
      lead: 'The **HiSilicon Kirin 990 5G** (TSMC 7nm+ EUV per HiSilicon) pairs 2× Cortex-A76 @2.86GHz + 2× A76 @2.36GHz + 4× A55 @1.95GHz with a Mali-G76 MP16 GPU and integrated Balong 5000 modem (sub-6 SA/NSA, no mmWave); first devices Mate 30 5G / Mate 30 Pro 5G (Sep 2019). The 2.3/1.25 Gbps modem peaks are press-reported from Huawei IFA presentation, not on the HiSilicon page.',
      how: 'Do not confuse the press-reported integrated rates (2.3 DL / 1.25 UL Gbps) with standalone Balong 5000 peaks. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'KIRIN 990 5G'], ['Process', 'TSMC 7nm+ EUV (HiSilicon official)'], ['CPU', '2×A76@2.86 + 2×A76@2.36 + 4×A55@1.95'], ['GPU', 'Mali-G76 MP16'], ['Modem', 'Balong 5000 integrated · sub-6 SA/NSA (2.3/1.25 press-reported)'], ['First device', 'Mate 30 Pro 5G (2019)']],
      datasheet: { label: 'HiSilicon Kirin 990 5G — HiSilicon official', url: 'https://www.hisilicon.com/en/products/Kirin/Kirin-flagship-chips/Kirin-990-5G' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-kirin-9000', name: 'HiSilicon Kirin 9000', cat: 'Phones & Computers', aliases: ['kirin 9000', 'hisilicon 9000'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Last official flagship Kirin: single-prime A77 octa-core + Mali-G78 MP24 on 5nm, Mate 40 Pro chip.',
      lead: 'The **HiSilicon Kirin 9000** (5nm per HiSilicon official page) pairs a single-prime octa-core — 1× Cortex-A77 @3.13GHz + 3× A77 @2.54GHz + 4× A55 @2.05GHz — with a Mali-G78 MP24 GPU and integrated Balong 5000-class modem (5G SA/NSA); first devices Mate 40 Pro / Pro+ (Oct 2020). Huawei stated no SoC-level modem peak at launch, so none is claimed here (standalone Balong 5000 peaks are not Kirin 9000 figures).',
      how: 'The later Kirin 9000S is deliberately not catalogued from inferred specs: its process, TaiShan cores and Maleoon GPU rest only on teardown/screenshot reports with no official Huawei spec sheet. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'KIRIN 9000'], ['Process', '5nm (HiSilicon official)'], ['CPU', '1×A77@3.13 + 3×A77@2.54 + 4×A55@2.05'], ['GPU', 'Mali-G78 MP24'], ['Modem', 'Balong 5000-class integrated (peak not officially stated)'], ['First device', 'Mate 40 Pro (2020)']],
      datasheet: { label: 'HiSilicon Kirin 9000 — HiSilicon official', url: 'https://www.hisilicon.com/en/products/Kirin/Kirin-flagship-chips/Kirin-9000' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-400', name: 'Qualcomm Snapdragon 400 (MSM8226)', cat: 'Phones & Computers', aliases: ['snapdragon 400', 'msm8226', 'sd400'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Entry Snapdragon family of 2013: quad-core LTE phones at ≤1.7GHz — MSM8226-specifics flagged unverified from Qualcomm page.',
      lead: 'The **Snapdragon 400 (MSM8226)** is documented here only to the level Qualcomm own family page/brief supports: quad CPU up to 1.6GHz/core (type unnamed), Adreno 306 on the product page vs “A305 or A306” in the brief, LTE ≤150Mbps / HSPA+ ≤42Mbps. MSM8226-specific process (28nm), Cortex-A7 and Cat-3 claims circulate widely but are ⚠ unverifiable from the Qualcomm sources fetched — recorded as such in specs.',
      how: 'Qualcomm page is a family page (dual-Krait + quad variants) and never names MSM8226 or Cortex-A7. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 400'], ['Process', 'Not stated on Qualcomm page ⚠'], ['CPU', 'Quad ≤1.6 GHz (family brief; type unnamed)'], ['GPU', 'Adreno 306 [page] / A305 or A306 [brief] ⚠'], ['Modem', 'LTE ≤150 / HSPA+ ≤42 Mbps (brief)'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 400 Mobile Processor — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/4-series/snapdragon-processors-400' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-410', name: 'Qualcomm Snapdragon 410', cat: 'Phones & Computers', aliases: ['snapdragon 410', 'sd410', 'msm8916 class'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 64-bit Snapdragon 400-series: quad-core 28nm at ≤1.2GHz (brief says 1.4 ⚠), Adreno 306, Cat4 LTE.',
      lead: 'The **Snapdragon 410** (28nm per Qualcomm page) is a quad-core 64-bit part at ≤1.2GHz on the product page — the linked brief says ≤1.4GHz, a ⚠ clock conflict between Qualcomm own documents, flagged here rather than resolved. GPU Adreno 306; modem 150/50Mbps (Cat4). Qualcomm names no first device.',
      how: 'Cortex-A53 core naming appears nowhere on the fetched Qualcomm page/brief — not asserted here. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 410'], ['Process', '28nm (Qualcomm page)'], ['CPU', 'Quad ≤1.2 GHz [page] / ≤1.4 GHz [brief] ⚠'], ['GPU', 'Adreno 306'], ['Modem', '150 / 50 Mbps (Cat 4)'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 410 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/4-series/snapdragon-processors-410' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-425', name: 'Qualcomm Snapdragon 425', cat: 'Phones & Computers', aliases: ['snapdragon 425', 'sd425'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Entry-level 64-bit Snapdragon: ≤1.4GHz, Adreno 308, X6 LTE — core count/type not stated by Qualcomm.',
      lead: 'The **Snapdragon 425** is Qualcomm entry-level high-volume platform: 64-bit CPU at ≤1.4GHz (core count/type not stated on page/brief ⚠), Adreno 308 GPU, X6 LTE modem (Cat4 150 / Cat5 75 Mbps). The brief “28nm” refers to the RF transceiver generation, not the SoC node — SoC process is ⚠ not stated.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 425'], ['Process', 'Not stated (28nm RF only) ⚠'], ['CPU', '≤1.4 GHz 64-bit (count unstated) ⚠'], ['GPU', 'Adreno 308'], ['Modem', 'X6 LTE Cat4 150 / Cat5 75 Mbps'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 425 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/4-series/snapdragon-425-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-630', name: 'Qualcomm Snapdragon 630', cat: 'Phones & Computers', aliases: ['snapdragon 630', 'sd630'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '14nm mainstream part: Kryo-class ≤2.2GHz (config unstated), Adreno 508, X12 LTE 600Mbps.',
      lead: 'The **Snapdragon 630** (14nm per Qualcomm brief) runs at ≤2.2GHz 64-bit — core count/configuration and Kryo naming are ⚠ not stated on page/brief — with Adreno 508 GPU and X12 LTE modem (600/150Mbps Cat12/13).',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 630'], ['Process', '14nm (brief)'], ['CPU', '≤2.2 GHz (config unstated) ⚠'], ['GPU', 'Adreno 508'], ['Modem', 'X12 LTE 600 / 150 Mbps'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 630 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/6-series/snapdragon-630-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-665', name: 'Qualcomm Snapdragon 665', cat: 'Phones & Computers', aliases: ['snapdragon 665', 'sd665'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '11nm FinFET mainstream: Kryo 260 octa-core (4P+4E) ≤2.0GHz, Adreno 610, X12 LTE.',
      lead: 'The **Snapdragon 665** (11nm FinFET per Qualcomm brief) is a Kryo 260 octa-core (4 performance + 4 efficiency) at ≤2.0GHz with Adreno 610 GPU and X12 LTE modem (600/150Mbps). Qualcomm states no distinct prime core and no Arm core names.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 665'], ['Process', '11nm FinFET (brief)'], ['CPU', 'Kryo 260 octa (4P + 4E) ≤2.0 GHz'], ['GPU', 'Adreno 610'], ['Modem', 'X12 LTE 600 / 150 Mbps'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 665 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/6-series/snapdragon-665-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-680', name: 'Qualcomm Snapdragon 680 4G', cat: 'Phones & Computers', aliases: ['snapdragon 680', 'sd680'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Efficient 6nm mid-tier 4G part: Kryo 265 octa ≤2.4GHz, Adreno 610, X11 LTE 390Mbps (not 600).',
      lead: 'The **Snapdragon 680 4G** (6nm per Qualcomm page/brief) is a Kryo 265 octa-core at ≤2.4GHz (split/prime ⚠ unstated) with Adreno 610 GPU. Its X11 LTE modem peaks at 390/150Mbps in the brief configuration — ⚠ not the often-quoted 600Mbps.',
      how: 'Qualcomm positions it mid-tier; no first device is named. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 680 4G'], ['Process', '6nm'], ['CPU', 'Kryo 265 octa ≤2.4 GHz (split unstated) ⚠'], ['GPU', 'Adreno 610'], ['Modem', 'X11 LTE 390 / 150 Mbps ⚠'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 680 4G Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/6-series/snapdragon-680-4g-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-7-gen-1', name: 'Qualcomm Snapdragon 7 Gen 1', cat: 'Phones & Computers', aliases: ['snapdragon 7 gen 1', 'sd 7 gen 1'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '4nm upper-midrange: Kryo ≤2.5GHz (config unstated), unnamed Adreno GPU, X62 5G 4.4Gbps DL.',
      lead: 'The **Snapdragon 7 Gen 1** (4nm per Qualcomm page/brief) runs Kryo cores at ≤2.5GHz — count/configuration/Arm types ⚠ not stated — with an “Adreno GPU” whose model number Qualcomm does not print on page or brief, and an X62 5G modem rated 4.4Gbps downlink in the brief.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 7 GEN 1'], ['Process', '4nm'], ['CPU', 'Kryo ≤2.5 GHz (config unstated) ⚠'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X62 5G · 4.4 Gbps DL (brief)'], ['First device', 'Not named by Qualcomm ⚠']],
      datasheet: { label: 'Snapdragon 7 Gen 1 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/7-series/snapdragon-7-gen-1-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-8-gen-1', name: 'Qualcomm Snapdragon 8 Gen 1', cat: 'Phones & Computers', aliases: ['snapdragon 8 gen 1', 'sd 8 gen 1', 'sm8450'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'First 8-series Gen refresh: 4nm Kryo ≤3.0GHz with Cortex-X2 technology, X65 5G 10Gbps DL.',
      lead: 'The **Snapdragon 8 Gen 1** (4nm per Qualcomm page/brief) runs Kryo cores at ≤3.0GHz “with Cortex-X2 technology” — prime breakdown ⚠ not stated — with an unnamed-model Adreno GPU and X65 5G modem rated 10Gbps downlink in the brief.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 8 GEN 1'], ['Process', '4nm'], ['CPU', 'Kryo ≤3.0 GHz, Cortex-X2 tech (breakdown unstated) ⚠'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X65 5G · 10 Gbps DL (brief)'], ['First device', 'Motorola Edge X30 (Dec 2021) — GSMArena']],
      datasheet: { label: 'Snapdragon 8 Gen 1 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/8-series/snapdragon-8-gen-1-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-8-plus-gen-1', name: 'Qualcomm Snapdragon 8+ Gen 1', cat: 'Phones & Computers', aliases: ['snapdragon 8 plus gen 1', '8+ gen 1', 'sm8475'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Revised 4nm 8 Gen 1 at ≤3.2GHz with X65 10Gbps DL — interconnect Fab move is not documented on fetched pages.',
      lead: 'The **Snapdragon 8+ Gen 1** (4nm per Qualcomm brief) raises the Kryo ceiling to ≤3.2GHz (also listed 3.0GHz variant) over the 8 Gen 1, keeping the X65 5G modem at 10Gbps downlink. Core configuration and GPU model number are ⚠ not stated on page/brief.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 8+ GEN 1'], ['Process', '4nm (brief)'], ['CPU', 'Kryo ≤3.2 GHz (config unstated) ⚠'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X65 5G · 10 Gbps DL'], ['First device', 'Xiaomi 12S (Jul 2022) — GSMArena dates']],
      datasheet: { label: 'Snapdragon 8+ Gen 1 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/8-series/snapdragon-8-plus-gen-1-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-8-gen-2', name: 'Qualcomm Snapdragon 8 Gen 2', cat: 'Phones & Computers', aliases: ['snapdragon 8 gen 2', 'sd 8 gen 2', 'sm8550'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Clean 1+4+3 Kryo layout at ≤3.36GHz prime, X70 modem 10/3.5Gbps — Galaxy S23 generation chip.',
      lead: 'The **Snapdragon 8 Gen 2** (4nm per Qualcomm brief) is the first 8-series part here with a fully stated CPU layout: 1 prime core ≤3.36GHz + 4 performance ≤2.8GHz + 3 efficiency ≤2.0GHz = 8. GPU is listed only as “Adreno GPU” ⚠; X70 5G modem peaks at 10/3.5Gbps per Qualcomm page/brief.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 8 GEN 2'], ['Process', '4nm (brief)'], ['CPU', '1 Prime ≤3.36 + 4 Perf ≤2.8 + 3 Eff ≤2.0 = 8'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X70 5G · 10 / 3.5 Gbps'], ['First device', 'vivo iQOO 11 (Dec 2022) — GSMArena dates']],
      datasheet: { label: 'Snapdragon 8 Gen 2 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/8-series/snapdragon-8-gen-2-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-8-gen-3', name: 'Qualcomm Snapdragon 8 Gen 3', cat: 'Phones & Computers', aliases: ['snapdragon 8 gen 3', 'sd 8 gen 3', 'sm8650'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '4nm flagship with X75 10/3.5Gbps modem — Qualcomm briefs conflict on core grouping, flagged not resolved.',
      lead: 'The **Snapdragon 8 Gen 3** (4nm per Qualcomm brief) pairs Kryo cores with the X75 5G modem (10/3.5Gbps per Qualcomm page). ⚠ Qualcomm own briefs conflict on the CPU layout: REV_G brief lists 1 Prime 3.4GHz + 5 Perf 3.2GHz + 2 Eff 2.3GHz (=8) at 3.4GHz prime, while the SM8650-Q-AB brief lists 1 Prime 3.3 + 4 Perf 2.95 + 1 Eff 2.1 (=6 listed) — both are reported in specs, neither is silently chosen.',
      how: 'GPU model number is ⚠ not printed on page/brief (“Adreno GPU”). Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 8 GEN 3'], ['Process', '4nm (brief)'], ['CPU', '⚠ Briefs conflict: 1+5+2 @3.4 (REV_G) vs 1+4+1 @3.3 (SM8650)'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X75 5G · 10 / 3.5 Gbps (page)'], ['First device', 'Xiaomi 14 (Oct 2023) — GSMArena explicit first']],
      datasheet: { label: 'Snapdragon 8 Gen 3 Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/8-series/snapdragon-8-gen-3-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-snapdragon-8-elite', name: 'Qualcomm Snapdragon 8 Elite', cat: 'Phones & Computers', aliases: ['snapdragon 8 elite', 'sd 8 elite', 'sm8750', 'oryon'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '3nm Oryon flagship with X80 10/3.5Gbps — prime clocks/counts conflict across Qualcomm briefs, flagged.',
      lead: 'The **Snapdragon 8 Elite** (3nm per Qualcomm brief) debuts Qualcomm Oryon CPU cores with the X80 5G modem (10/3.5Gbps per page/brief). ⚠ Qualcomm documents conflict: SM8750-3-AB brief lists 2 Prime ≤4.32GHz + 5 Perf ≤3.53GHz (=7 listed), REV_D brief lists Prime ≤4.47GHz with counts absent, product page says Oryon at 4.47GHz — all reported, none silently chosen. GPU model number is ⚠ not printed.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'SNAPDRAGON 8 ELITE'], ['Process', '3nm (brief)'], ['CPU', 'Oryon ⚠ briefs conflict: 2P≤4.32+5≤3.53 vs Prime≤4.47 (counts absent)'], ['GPU', 'Adreno GPU (model not stated) ⚠'], ['Modem', 'X80 5G · 10 / 3.5 Gbps'], ['First device', 'Xiaomi 15 series (Oct 2024) — GSMArena explicit first']],
      datasheet: { label: 'Snapdragon 8 Elite Mobile Platform — Qualcomm', url: 'https://www.qualcomm.com/smartphones/products/8-series/snapdragon-8-elite-mobile-platform' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-exynos-980', name: 'Samsung Exynos 980', cat: 'Phones & Computers', aliases: ['exynos 980', 's5e7885 class'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '8nm integrated-5G Exynos (2020): 2×A77 + 6×A55 octa-core, Mali-G76 MP5, 3.55Gbps EN-DC modem.',
      lead: 'The **Exynos 980** (8nm FinFET per Samsung Semiconductor) is an octa-core (2× Cortex-A77 @2.2GHz + 6× A55) with Mali-G76 MP5 GPU and integrated 5G modem peaking at 3.55Gbps EN-DC (2.55Gbps sub-6 standalone). Samsung Semi page names no first device ⚠.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'EXYNOS 980'], ['Process', '8nm FinFET'], ['CPU', '2×A77@2.2GHz + 6×A55 (octa)'], ['GPU', 'Mali-G76 MP5'], ['Modem', '3.55 Gbps EN-DC (2.55 sub-6 SA)'], ['First device', 'Not named on Samsung Semi page ⚠']],
      datasheet: { label: 'Exynos 980 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/processor/mobile-processor/exynos-980/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-exynos-1080', name: 'Samsung Exynos 1080', cat: 'Phones & Computers', aliases: ['exynos 1080'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '5nm EUV flagship (2020): 1×A78 prime octa-core, Mali-G78 MP10, 5.1Gbps sub-6 modem.',
      lead: 'The **Exynos 1080** (5nm FinFET EUV per Samsung Semiconductor) is an octa-core (1× Cortex-A78 @2.8GHz prime + 3× A78 + 4× A55) with Mali-G78 MP10 GPU and 5.1Gbps sub-6 (3.67Gbps mmWave) modem. Samsung Semi page names no first device ⚠.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'EXYNOS 1080'], ['Process', '5nm FinFET (EUV)'], ['CPU', '1×A78@2.8 (prime) + 3×A78 + 4×A55'], ['GPU', 'Mali-G78 MP10'], ['Modem', '5.1 Gbps sub-6 (3.67 mmWave)'], ['First device', 'Not named on Samsung Semi page ⚠']],
      datasheet: { label: 'Exynos 1080 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/processor/mobile-processor/exynos-1080/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-exynos-2100', name: 'Samsung Exynos 2100', cat: 'Phones & Computers', aliases: ['exynos 2100', 's5e2100 class'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '5nm EUV flagship (2021): Cortex-X1 prime octa-core, Mali-G78, 7.35Gbps mmWave modem.',
      lead: 'The **Exynos 2100** (5nm EUV per Samsung press release) is an octa-core (1× Cortex-X1 @2.9GHz prime + 3× A78 + 4× A55) with Mali-G78 GPU — the MP suffix is ⚠ not stated on the official pages fetched — and a modem peaking at 7.35Gbps mmWave (5.1Gbps sub-6). No first device is named in fetched Samsung sources ⚠.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'EXYNOS 2100'], ['Process', '5nm EUV'], ['CPU', '1×X1@2.9 (prime) + 3×A78 + 4×A55'], ['GPU', 'Mali-G78 (MP suffix not stated) ⚠'], ['Modem', '7.35 Gbps mmWave (5.1 sub-6)'], ['First device', 'Not named in fetched Samsung sources ⚠']],
      datasheet: { label: 'Exynos 2100 — Samsung Semiconductor press release', url: 'https://news.samsungsemiconductor.com/global/samsung-sets-new-standard-for-flagship-mobile-processors-with-exynos-2100/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-exynos-2200', name: 'Samsung Exynos 2200', cat: 'Phones & Computers', aliases: ['exynos 2200', 'xclipse 2200'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '4nm EUV flagship (2022): X2 prime tri-cluster + Xclipse RDNA2 GPU, 10Gbps EN-DC modem.',
      lead: 'The **Exynos 2200** (4nm EUV per Samsung Semiconductor) is an octa-core (1× Cortex-X2 prime + 3× A710 + 4× A510) with a Samsung Xclipse GPU based on AMD RDNA 2 — the commonly listed “Xclipse 920” model number is ⚠ not stated on the fetched official pages — and a 10Gbps EN-DC modem.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'EXYNOS 2200'], ['Process', '4nm EUV'], ['CPU', '1×X2 (prime) + 3×A710 + 4×A510'], ['GPU', 'Samsung Xclipse (RDNA 2; model no. not stated) ⚠'], ['Modem', '10 Gbps EN-DC'], ['First device', 'Not named on Samsung Semi page ⚠']],
      datasheet: { label: 'Exynos 2200 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/processor/mobile-processor/exynos-2200/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-exynos-2400', name: 'Samsung Exynos 2400', cat: 'Phones & Computers', aliases: ['exynos 2400', 'xclipse 940'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '4nm deca-core flagship (2024): 1+5+4 tri-cluster with Xclipse 940 RDNA3, 12.1Gbps FR2 modem.',
      lead: 'The **Exynos 2400** (4nm, 3rd-gen low-power per Samsung Semiconductor) is a deca-core tri-cluster (1 large + 5 mid + 4 small; the single Cortex-X4 prime is ⚠ inferred from the 1-large cluster, not stated as a literal spec line) with Xclipse 940 (RDNA 3) GPU and modem rated 12.1Gbps FR2 / 9.6Gbps FR1 (the same page also prints a 12.12Gbps card figure ⚠ rounding discrepancy).',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'EXYNOS 2400'], ['Process', '4nm (3rd-gen low-power)'], ['CPU', 'Deca 1 large (X4 inferred ⚠) + 5 mid + 4 small'], ['GPU', 'Xclipse 940 (RDNA 3)'], ['Modem', '12.1 Gbps FR2 / 9.6 FR1 ⚠ (page also prints 12.12)'], ['First device', 'Not named on Samsung Semi page ⚠']],
      datasheet: { label: 'Exynos 2400 — Samsung Semiconductor', url: 'https://semiconductor.samsung.com/processor/mobile-processor/exynos-2400/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-1200', name: 'MediaTek Dimensity 1200', cat: 'Phones & Computers', aliases: ['dimensity 1200', 'mt6893 class'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: '6nm flagship (2021): Ultra-core A78 @3.0GHz octa-core, Mali-G77 MC9, integrated 5G.',
      lead: 'The **Dimensity 1200** (6nm per MediaTek press release; TSMC 6nm) is an octa-core with a 1× Cortex-A78 @3.0GHz Ultra-Core prime + 3× A78 @2.6GHz + 4× A55 @2.0GHz and Mali-G77 MC9 GPU, positioned flagship 5G by MediaTek. No specific first handset is named on the fetched MediaTek pages ⚠.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 1200'], ['Process', '6nm (TSMC, per press release)'], ['CPU', '1×A78@3.0 (Ultra) + 3×A78@2.6 + 4×A55@2.0'], ['GPU', 'Arm Mali-G77 MC9'], ['Class', 'Flagship 5G (MediaTek)'], ['First device', 'Not named on MediaTek pages ⚠']],
      datasheet: { label: 'Dimensity 1200 — MediaTek', url: 'https://www.mediatek.com/press-room/mediatek-launches-6nm-dimensity-1200-flagship-5g-soc-with-unrivaled-ai-and-multimedia-for-powerful-5g-experiences' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-8100', name: 'MediaTek Dimensity 8100', cat: 'Phones & Computers', aliases: ['dimensity 8100'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'TSMC N5 premium part: 4×A78 @2.85GHz + 4×A55 (no prime tier stated), Mali-G610 MC6.',
      lead: 'The **Dimensity 8100** (TSMC N5 per MediaTek) is an octa-core (4× Cortex-A78 ≤2.85GHz + 4× A55 ≤2.0GHz — ⚠ no distinct prime tier stated) with Mali-G610 MC6 GPU, positioned premium in the 8000 family.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 8100'], ['Process', 'TSMC N5 (5nm-class)'], ['CPU', '4×A78≤2.85 + 4×A55≤2.0 (no prime tier)'], ['GPU', 'Arm Mali-G610 MC6'], ['Class', 'Premium (MediaTek)'], ['First device', 'Not named on MediaTek page ⚠']],
      datasheet: { label: 'Dimensity 8100 — MediaTek', url: 'https://www.mediatek.com/products/smartphones/mediatek-dimensity-8100' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-8200', name: 'MediaTek Dimensity 8200', cat: 'Phones & Computers', aliases: ['dimensity 8200'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'TSMC 4nm-class (node letter unstated): A78 prime @3.1GHz octa-core, Mali-G610 MC6.',
      lead: 'The **Dimensity 8200** (TSMC 4nm per MediaTek — ⚠ no N-letter node stated on the fetched page, do not upgrade to “N4”) is an octa-core (1× Cortex-A78 @3.1GHz prime + 3× A78 @3.0GHz + 4× A55 @2.0GHz) with Mali-G610 MC6 GPU.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 8200'], ['Process', 'TSMC 4nm (N-letter unstated) ⚠'], ['CPU', '1×A78@3.1 (prime) + 3×A78@3.0 + 4×A55@2.0'], ['GPU', 'Arm Mali-G610 MC6'], ['Class', 'Premium (MediaTek)'], ['First device', 'Not named on MediaTek page ⚠']],
      datasheet: { label: 'Dimensity 8200 — MediaTek', url: 'https://www.mediatek.com/products/smartphones/mediatek-dimensity-8200' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-9000', name: 'MediaTek Dimensity 9000', cat: 'Phones & Computers', aliases: ['dimensity 9000'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'TSMC N4 flagship (2021): Cortex-X2 prime @3.05GHz tri-cluster, Mali-G710 MC10.',
      lead: 'The **Dimensity 9000** (TSMC N4 per MediaTek) is an octa-core (1× Cortex-X2 @3.05GHz prime + 3× A710 ≤2.85GHz + 4× A510 ≤1.8GHz) with Mali-G710 MC10 GPU, positioned flagship.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 9000'], ['Process', 'TSMC N4 (4nm-class)'], ['CPU', '1×X2@3.05 (prime) + 3×A710≤2.85 + 4×A510≤1.8'], ['GPU', 'Arm Mali-G710 MC10'], ['Class', 'Flagship (MediaTek)'], ['First device', 'Not named on MediaTek page ⚠']],
      datasheet: { label: 'Dimensity 9000 — MediaTek', url: 'https://www.mediatek.com/products/smartphones/mediatek-dimensity-9000' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-9300', name: 'MediaTek Dimensity 9300', cat: 'Phones & Computers', aliases: ['dimensity 9300'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'All-big-core flagship (2023): 4×X4 + 4×A720 octa-core, Immortalis-G720 MC12, TSMC 4nm 3rd-gen.',
      lead: 'The **Dimensity 9300** (TSMC 4nm, 3rd generation per MediaTek) abandons little cores: 4× Cortex-X4 ≤3.25GHz + 4× Cortex-A720 ≤2.0GHz with Immortalis-G720 MC12 GPU. ⚠ MediaTek lists all four X4 at “up to 3.25GHz” — a 1+3 prime split is unverifiable from the fetched pages and is not claimed.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 9300'], ['Process', 'TSMC 4nm (3rd generation)'], ['CPU', '4×X4≤3.25 + 4×A720≤2.0 (all-big-core; no prime split stated) ⚠'], ['GPU', 'Arm Immortalis-G720 MC12'], ['Class', 'Flagship (MediaTek)'], ['First device', 'Not named on MediaTek page ⚠']],
      datasheet: { label: 'Dimensity 9300 — MediaTek', url: 'https://www.mediatek.com/products/smartphones/mediatek-dimensity-9300' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-dimensity-9400', name: 'MediaTek Dimensity 9400', cat: 'Phones & Computers', aliases: ['dimensity 9400'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'TSMC 3nm 2nd-gen flagship (2024): Cortex-X925 prime @3.62GHz octa-core, Immortalis-G925 MC12.',
      lead: 'The **Dimensity 9400** (TSMC 3nm, 2nd generation per MediaTek) is an octa-core (1× Cortex-X925 ≤3.62GHz prime + 3× X4 + 4× A720) with Immortalis-G925 MC12 GPU, positioned flagship.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'DIMENSITY 9400'], ['Process', 'TSMC 3nm (2nd generation)'], ['CPU', '1×X925≤3.62 (prime) + 3×X4 + 4×A720'], ['GPU', 'Arm Immortalis-G925 MC12'], ['Class', 'Flagship (MediaTek)'], ['First device', 'Not named on MediaTek page ⚠']],
      datasheet: { label: 'Dimensity 9400 — MediaTek', url: 'https://www.mediatek.com/products/smartphones/mediatek-dimensity-9400' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-google-tensor-g1', name: 'Google Tensor (1st gen)', cat: 'Phones & Computers', aliases: ['google tensor', 'tensor g1', 'pixel 6 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Google first custom phone SoC (Pixel 6 family) — process and CPU configuration not stated by Google, flagged in-entry.',
      lead: 'The **Google Tensor** (1st generation) is Google custom phone SoC debuting in Pixel 6 / Pixel 6 Pro. ⚠ Google launch blog and official Pixel specs fetched state no process node and no CPU core configuration — commonly reported figures (node, Cortex clusters) are therefore not asserted in this entry.',
      how: 'This entry documents existence, name and first devices only; all silicon parameters are recorded as not-stated-by-Google. Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'GOOGLE TENSOR'], ['Process', 'Not stated by Google ⚠'], ['CPU', 'Not stated by Google ⚠'], ['GPU', 'Not stated by Google ⚠'], ['First device', 'Pixel 6 / Pixel 6 Pro']],
      datasheet: { label: 'Introducing Google Tensor — Google Blog', url: 'https://blog.google/products-and-platforms/devices/pixel/introducing-google-tensor/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-google-tensor-g2', name: 'Google Tensor G2', cat: 'Phones & Computers', aliases: ['tensor g2', 'pixel 7 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Second Tensor generation (Pixel 7) — process/CPU again unstated by Google, flagged in-entry.',
      lead: 'The **Google Tensor G2** debuts in Pixel 7 / Pixel 7 Pro. ⚠ As with G1, Google fetched sources state no process node and no CPU core configuration — secondary figures are not asserted here.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'TENSOR G2'], ['Process', 'Not stated by Google ⚠'], ['CPU', 'Not stated by Google ⚠'], ['GPU', 'Not stated by Google ⚠'], ['First device', 'Pixel 7 / Pixel 7 Pro']],
      datasheet: { label: 'Pixel 7 launch — Google Blog', url: 'https://blog.google/products-and-platforms/devices/pixel/pixel-7-pixel-7-pro/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-google-tensor-g3', name: 'Google Tensor G3', cat: 'Phones & Computers', aliases: ['tensor g3', 'pixel 8 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Third Tensor generation (Pixel 8) — “latest ARM CPUs” qualitative only from Google; parameters flagged unstated.',
      lead: 'The **Google Tensor G3** debuts in Pixel 8 / Pixel 8 Pro. ⚠ Google states only qualitative “latest generation of ARM CPUs, an upgraded GPU” — no core count/names and no process node in fetched sources, so none are asserted here.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'TENSOR G3'], ['Process', 'Not stated by Google ⚠'], ['CPU', '“Latest ARM CPUs” only (qualitative) ⚠'], ['GPU', 'Not stated by Google ⚠'], ['First device', 'Pixel 8 / Pixel 8 Pro']],
      datasheet: { label: 'Tensor G3 / Pixel 8 — Google Blog', url: 'https://blog.google/products-and-platforms/devices/pixel/google-tensor-g3-pixel-8/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'soc-google-tensor-g4', name: 'Google Tensor G4', cat: 'Phones & Computers', aliases: ['tensor g4', 'pixel 9 soc'],
      voltage: 'BGA SoC · ball-field groups simplified', summary: 'Fourth Tensor generation (Pixel 9 series) — process/CPU unstated by Google, flagged in-entry.',
      lead: 'The **Google Tensor G4** debuts in the Pixel 9 series (Pixel 9 / 9 Pro / 9 Pro XL / 9 Pro Fold). ⚠ Google fetched sources again state no process node and no CPU configuration — not asserted here.',
      how: 'Ball-field groups below are simplified — the full BGA map is not public.',
      wiringNote: 'Simplified ball-field groups only: power domains, ground mesh, reset and reference clock.',
      pins: [['VCCIN', 'VCCIN', 'power', 'SoC power domain (grouped balls)', 36, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 36, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 36, 140], ['VSS', 'VSS (GND)', 'power', 'Ground ball mesh (grouped)', 164, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 164, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 164, 140]],
      specs: [['Device', 'TENSOR G4'], ['Process', 'Not stated by Google ⚠'], ['CPU', 'Not stated by Google ⚠'], ['GPU', 'Not stated by Google ⚠'], ['First device', 'Pixel 9 series']],
      datasheet: { label: 'Pixel 9 Pro XL launch — Google Blog', url: 'https://blog.google/products-and-platforms/devices/pixel/google-pixel-9-pro-xl/' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'socket-lga1700', name: 'LGA1700 CPU Socket', cat: 'Phones & Computers', aliases: ['lga1700 socket', 'fclga1700', '1700 socket'],
      voltage: 'Board-VRM fed · FCLGA1700 package interface', summary: 'Intel 12th-14th gen land grid: 1700 lands by designation (ARK-verified FCLGA1700, 45.0×37.5mm package).',
      lead: 'The **LGA1700 socket** (Intel FCLGA1700) carries 12th- to 14th-generation Core desktop CPUs: ARK pages fetched state “Sockets Supported: FCLGA1700” and package size 45.0 × 37.5mm (verified on 12th-gen i5-12500 and 13th-gen i5-13400 pages). Land count 1700 follows the FCLGA1700 designation ⚠ — ARK fetched text does not spell out “1700 lands”, and socket housing dimensions are not in ARK ⚠.',
      how: 'Contact groups below are simplified socket-contact groups like the CPU entries — the full land map is in Intel datasheets. 14th-gen coverage here is by socket-family continuity (no 14th-gen ARK page fetched successfully this pass).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'LGA1700 SOCKET'], ['Package', 'FCLGA1700 (ARK-verified)'], ['Lands', '1700 ⚠ (from designation)'], ['CPU package size', '45.0 × 37.5 mm (ARK-verified)'], ['Generations', '12th-14th gen Core (12th/13th fetched)'], ['Socket dims', 'Not in ARK ⚠']],
      datasheet: { label: 'Intel Core i5-12500 — Intel ARK (FCLGA1700)', url: 'https://www.intel.com/content/www/us/en/products/sku/96144/intel-core-i512500-processor-18m-cache-up-to-4-60-ghz/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'socket-lga1200', name: 'LGA1200 CPU Socket', cat: 'Phones & Computers', aliases: ['lga1200 socket', 'fclga1200', '1200 socket'],
      voltage: 'Board-VRM fed · FCLGA1200 package interface', summary: 'Intel 10th/11th gen land grid: 1200 lands by designation (ARK-verified FCLGA1200, 37.5×37.5mm package).',
      lead: 'The **LGA1200 socket** (Intel FCLGA1200) carries 10th/11th-generation Core desktop CPUs: ARK page fetched states “Sockets Supported: FCLGA1200” and package size 37.5 × 37.5mm (i7-10700F page). Land count 1200 follows the designation ⚠ — ARK fetched text does not spell it out, and socket housing dimensions are not in ARK ⚠.',
      how: 'Contact groups below are simplified socket-contact groups like the CPU entries — the full land map is in Intel datasheets.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'LGA1200 SOCKET'], ['Package', 'FCLGA1200 (ARK-verified)'], ['Lands', '1200 ⚠ (from designation)'], ['CPU package size', '37.5 × 37.5 mm (ARK-verified)'], ['Generations', '10th/11th gen Core'], ['Socket dims', 'Not in ARK ⚠']],
      datasheet: { label: 'Intel Core i7-10700F — Intel ARK (FCLGA1200)', url: 'https://www.intel.com/content/www/us/en/products/sku/199318/intel-core-i710700f-processor-16m-cache-up-to-4-80-ghz/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'socket-am5', name: 'AMD Socket AM5', cat: 'Phones & Computers', aliases: ['am5 socket', 'socket am5', 'am5 lga'],
      voltage: 'Board-VRM fed · AM5 socket interface', summary: 'AMD 7000/8000/9000-series desktop socket — AMD pages state only the socket name; pin count/form are NOT verified from AMD sources here.',
      lead: 'The **Socket AM5** is AMD desktop platform socket for Ryzen 7000/8000/9000 series. ⚠ Explicit verification limit: fetched AMD product/press pages state only “CPU Socket: AM5” — the commonly listed 1718-pin LGA form and package dimensions could NOT be verified from AMD pages reachable this session (Socket AM5 thermal-design guide was not retrieved, doc-number probes 57243/57450 returned no such document), so they are recorded here as unverified rather than repeated.',
      how: 'Contact groups below are simplified socket-contact groups like other CPU entries — no verified land map is claimed. DDR5-5200 is the official memory speed class for AM5 CPUs (see 7800X3D entry).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups. Pin count (1718 commonly listed) is UNVERIFIED from AMD pages — see lead.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'SOCKET AM5'], ['Socket', 'AM5 (AMD-stated)'], ['Pin count', '1718 commonly listed ⚠ NOT verified from AMD pages'], ['Form', 'Not stated on fetched AMD pages ⚠'], ['Package dims', 'Not on fetched AMD pages ⚠']],
      datasheet: { label: 'Ryzen 9 7950X product page — AMD', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-9-7950x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'socket-am4', name: 'AMD Socket AM4', cat: 'Phones & Computers', aliases: ['am4 socket', 'socket am4'],
      voltage: 'Board-VRM fed · AM4 socket interface', summary: 'AMD Ryzen 1000-5000 desktop socket — AMD pages state only the socket name; 1331-pin count is likewise unverified here.',
      lead: 'The **Socket AM4** carried Ryzen 1000 through 5000 series desktops. ⚠ As with AM5, fetched AMD pages state only “CPU Socket: AM4” — the commonly listed 1331-pin PGA form could NOT be verified from AMD sources reachable this session and is recorded as unverified.',
      how: 'Contact groups below are simplified socket-contact groups like other CPU entries — no verified pin map is claimed.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups. Pin count (1331 commonly listed) is UNVERIFIED from AMD pages — see lead.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'SOCKET AM4'], ['Socket', 'AM4 (AMD-stated)'], ['Pin count', '1331 commonly listed ⚠ NOT verified from AMD pages'], ['Form', 'Not stated on fetched AMD pages ⚠'], ['Generations', 'Ryzen 1000-5000 series']],
      datasheet: { label: 'Ryzen 9 5950X product page — AMD', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-9-5950x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-core-ultra-9-285k', name: 'Intel Core Ultra 9 285K (LGA1851)', cat: 'Phones & Computers', aliases: ['core ultra 9 285k', '285k arrow lake', 'ultra 9 285k'],
      voltage: 'FCLGA1851 · board VRM fed', summary: 'Arrow Lake halo: 8P+16E cores at up to 5.7GHz (TVB) with 36MB Smart Cache — ARK lists PBP/MTP, no literal “TDP” field.',
      lead: 'The **Core Ultra 9 285K** (Arrow Lake) is Intel LGA1851 flagship: 8 performance + 16 efficient cores (24 threads), P-core 3.7GHz base / 5.5GHz max turbo, E-core 3.2/4.6GHz, overall max turbo 5.7GHz (listed under Max Turbo / Thermal Velocity Boost ⚠ — distinct from the 5.5GHz P-core field), 36MB Smart Cache (40MB total L2).',
      how: 'ARK lists no field literally named TDP: Processor Base Power is 125W and Maximum Turbo Power is 250W. iGPU is “Intel Graphics” with 4 Xe-cores per ARK GPU Name field (no Arc branding there ⚠). Memory: DDR5-6400, 2 channels, max 256GB. Contact groups below are simplified socket-contact groups — full LGA1851 map in Intel datasheets.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'CORE ULTRA 9 285K'], ['Socket', 'FCLGA1851 (ARK-verbatim)'], ['Cores', '24 (8P + 16E) / 24 threads'], ['Clocks', 'P 3.7/5.5GHz · E 3.2/4.6 · max 5.7 TVB ⚠'], ['Cache', '36MB Smart Cache (40MB L2 total)'], ['Power', 'PBP 125W / MTP 250W (no “TDP” field ⚠)']],
      datasheet: { label: 'Intel Core Ultra 9 285K — Intel ARK (SKU 241060)', url: 'https://www.intel.com/content/www/us/en/products/sku/241060/intel-core-ultra-9-processor-285k-36m-cache-up-to-5-70-ghz/specifications.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen-9-9950x', name: 'AMD Ryzen 9 9950X (AM5)', cat: 'Phones & Computers', aliases: ['ryzen 9 9950x', '9950x zen5', 'ryzen 9950x'],
      voltage: 'Socket AM5 · 170W TDP class', summary: 'Zen 5 dual-CCD halo: 16 cores / 32 threads at 4.3/5.7GHz with 64MB L3 on AM5.',
      lead: 'The **Ryzen 9 9950X** (Zen 5) is AMD AM5 flagship: 16 cores / 32 threads at 4.3GHz base / up to 5.7GHz boost, 64MB L3, 170W default TDP, integrated Radeon graphics (2 cores, 2200MHz).',
      how: 'Memory: DDR5 2-channel, max 256GB UDIMM — 2×1R/2×2R up to DDR5-5600, 4×1R/4×2R up to DDR5-3600; ECC support requires motherboard support (AMD wording). Contact groups below are simplified socket-contact groups — full AM5 map in AMD documentation (pin count itself unverified from AMD pages — see Socket AM5 entry).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'RYZEN 9 9950X'], ['Socket', 'AM5'], ['Cores', '16 cores / 32 threads'], ['Clocks', '4.3 GHz base / 5.7 GHz boost'], ['Cache', '64 MB L3'], ['TDP', '170 W']],
      datasheet: { label: 'Ryzen 9 9950X product page — AMD', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-9-9950x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen-7-9800x3d', name: 'AMD Ryzen 7 9800X3D (AM5)', cat: 'Phones & Computers', aliases: ['ryzen 7 9800x3d', '9800x3d', 'ryzen 9800x3d'],
      voltage: 'Socket AM5 · 120W TDP class', summary: 'Zen 5 gaming flagship with 2nd-gen 3D V-Cache: 8c/16t at 4.7/5.2GHz, 96MB total L3 (AMD-stated total only).',
      lead: 'The **Ryzen 7 9800X3D** is AMD AM5 gaming flagship: 8 cores / 16 threads at 4.7GHz base / up to 5.2GHz boost, 96MB total L3 cache, 120W default TDP, integrated Radeon graphics (2 cores, 2200MHz).',
      how: '⚠ The fetched AMD page states total L3 (96MB) and “2nd gen AMD 3D V-Cache technology” but never the 32MB+64MB breakdown — do not cite the 64MB stack figure as AMD-stated from this source (contrast the 7800X3D entry, whose 96MB = 32+64 split is the earlier generation claim). Memory: DDR5 2-channel UDIMM max 256GB (2×1R/2×2R to DDR5-5600, 4× to DDR5-3600), ECC with motherboard support. Contact groups below are simplified socket-contact groups — full AM5 map in AMD documentation (pin count itself unverified — see Socket AM5 entry).',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'RYZEN 7 9800X3D'], ['Socket', 'AM5'], ['Cores', '8 cores / 16 threads'], ['Clocks', '4.7 GHz base / 5.2 GHz boost'], ['Cache', '96 MB L3 total (split not AMD-stated ⚠)'], ['TDP', '120 W']],
      datasheet: { label: 'Ryzen 7 9800X3D product page — AMD', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9800x3d.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'cpu-ryzen-5-7600x', name: 'AMD Ryzen 5 7600X (AM5)', cat: 'Phones & Computers', aliases: ['ryzen 5 7600x', '7600x', 'ryzen 7600x'],
      voltage: 'Socket AM5 · 105W TDP class', summary: 'Zen 4 mainstream six-core: 4.7/5.3GHz (boost is Max Boost, bursty ⚠), 32MB L3, 105W on AM5.',
      lead: 'The **Ryzen 5 7600X** is AMD Zen 4 mainstream part: 6 cores / 12 threads at 4.7GHz base / up to 5.3GHz max boost, 32MB L3 (6MB L2), 105W default TDP, integrated Radeon graphics (2 cores, 2200MHz), Socket AM5.',
      how: '⚠ “Up to 5.3GHz” is AMD Max Boost (single-core bursty workload, varies with cooling/BIOS/thermal interface per AMD footnote) — not an all-core sustained clock. Memory: DDR5 2-channel max 128GB UDIMM (2×1R/2×2R DDR5-5200, 4× DDR5-3600), ECC with motherboard support. Contact groups below are simplified socket-contact groups — full AM5 map in AMD documentation.',
      wiringNote: 'Simplified contact groups: VCORE input domain from the board VRM, ground mesh, reset and reference clock groups.',
      pins: [['VCCIN', 'VCCIN', 'power', 'VRM input domain (grouped contacts)', 12, 60], ['VCORE', 'VCORE', 'power', 'Core voltage rail (grouped)', 12, 100], ['VCCIO', 'VCCIO', 'power', 'IO voltage rail (grouped)', 12, 140], ['VSS', 'VSS (GND)', 'power', 'Ground contact mesh (grouped)', 188, 100], ['PLTRST', 'PLTRST#', 'digital', 'Platform reset (grouped)', 188, 60], ['BCLK', 'BCLK', 'signal', 'Reference clock (grouped)', 188, 140]],
      specs: [['Device', 'RYZEN 5 7600X'], ['Socket', 'AM5'], ['Cores', '6 cores / 12 threads'], ['Clocks', '4.7 GHz base / 5.3 GHz boost ⚠ (Max Boost)'], ['Cache', '32 MB L3 (6 MB L2)'], ['TDP', '105 W']],
      datasheet: { label: 'Ryzen 5 7600X product page — AMD', url: 'https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7600x.html' },
      sim: { behavior: 'none', w: 200, h: 200, controls: [], params: {} } }),

    C({ slug: 'case-fan-120', name: '120mm PWM Case Fan', cat: 'Phones & Computers', aliases: ['120mm fan', 'pc fan 4-pin', 'pwm fan'],
      voltage: '+12V · 4-pin PWM header', summary: 'The universal 120mm chassis fan: black/yellow/green/blue 4-wire lead, tach pulses out, 25kHz PWM in.',
      lead: 'A **120mm PWM case fan** cools everything from a PC chassis to a radiator on Intel’s 4-wire spec: **pin 1 GND (black), pin 2 +12V (yellow), pin 3 tach/sense (green), pin 4 PWM control (blue)** — the fan spins at full speed with no PWM signal, and slows as the 25 kHz duty cycle drops.',
      how: 'The tach output pulses twice per revolution (open-collector) so the board can measure RPM; speed control is by constant-+12V pulse-width modulation, not voltage. 3-pin fans (GND/+12V/tach) plug into the same header minus the blue wire and are speed-controlled by voltage instead.',
      wiringNote: 'Header pins below follow the Intel 4-wire pin order (1 GND, 2 +12V, 3 Sense, 4 Control). Fan colours follow the 4-wire spec; 3-wire colour schemes vary by maker.',
      pins: [['FGND', 'GND (black)', 'power', 'Ground (pin 1)', 10, 40], ['P12V', '+12V (yellow)', 'power', '+12V feed (pin 2)', 10, 64], ['TACH', 'TACH (green)', 'signal', 'Tachometer output, 2 pulses/rev (pin 3)', 10, 88], ['PWM', 'PWM (blue)', 'digital', 'PWM speed control ~25kHz (pin 4)', 10, 112]],
      specs: [['Device', '120MM FAN'], ['Size', '120 × 120 × 25 mm class'], ['Header', '4-pin PWM (Intel 4-wire spec)'], ['Wire colours', 'Black/yellow/green/blue (pins 1–4)'], ['Tach', '2 pulses per revolution'], ['Control', '~25 kHz PWM duty']],
      datasheet: { label: 'Intel 4-Wire PWM Controlled Fans Specification search', url: dk('Intel 4-wire PWM controlled fans specification') },
      sim: { behavior: 'pc-fan', w: 160, h: 160, controls: [], params: {} } }),

    C({ slug: 'case-fan-3pin', name: '120mm Case Fan (3-pin)', cat: 'Phones & Computers', aliases: ['3 pin fan', '120mm fan 3 wire', '3-pin pwm fan'],
      voltage: '+12V · 3-pin header (GND/+12V/tach)', summary: 'The voltage-controlled sibling of the 4-pin PWM fan: black/red/tach lead, tach pulses out, no PWM wire.',
      lead: 'A **120mm 3-pin case fan** uses the first three contacts of the fan header family: pin 1 GND, pin 2 +12V, pin 3 tach/sense (2 pulses per revolution) — speed is set by the applied voltage, not by PWM duty.',
      how: 'Wire colours ⚠ differ from the Intel 4-wire scheme: the commonly documented 3-wire colours are black GND, red +12V, and yellow or blue tach (PinoutGuide, crowd-sourced), while Intel 4-wire spec colours are yellow +12V / green tach. No Intel 3-wire colour table was found (formfactors archive holds only the 4-wire spec), board manuals checked state black = GND in text — colour alone is not a reliable identifier for the tach or +12V wires on 3-pin fans (white tach also seen; Dell-proprietary variants differ).',
      wiringNote: 'Header pins below follow function order 1 GND, 2 +12V, 3 Sense. Verify wire colours against the fan maker — do not assume Intel 4-wire colours (yellow/green) on a 3-wire lead.',
      pins: [['FGND', 'GND (black)', 'power', 'Ground (pin 1) — black in all documented schemes', 10, 40], ['P12V', '+12V (red*)', 'power', '+12V feed (pin 2) — *red in common 3-wire scheme, yellow in Intel 4-wire ⚠', 10, 64], ['TACH', 'TACH', 'signal', 'Tachometer output, 2 pulses/rev (pin 3) — yellow/blue/white seen ⚠', 10, 88]],
      specs: [['Device', '120MM FAN 3-PIN'], ['Size', '120 × 120 × 25 mm class'], ['Header', '3-pin (GND/+12V/tach)'], ['Wire colours', 'Black/red/yellow-or-blue ⚠ (no Intel 3-wire colour spec found)'], ['Tach', '2 pulses per revolution'], ['Control', 'Voltage (motherboard fan control)']],
      datasheet: { label: 'Intel 4-Wire PWM Fans Spec (pin-function reference)', url: 'https://web.archive.org/web/20110726062453/http://www.formfactors.org/developer/specs/4_Wire_PWM_Spec.pdf' },
      sim: { behavior: 'pc-fan', w: 160, h: 160, controls: [], params: {} } }),

    C({ slug: 'cooler-dark-rock-pro-5', name: 'be quiet! Dark Rock Pro 5', cat: 'Phones & Computers', aliases: ['dark rock pro 5', 'be quiet dark rock pro 5', 'bk036'],
      voltage: 'Fans: 4-pin PWM headers (grouped)', summary: 'Dual-tower flagship cooler: 7 heatpipes, 120+135mm Silent Wings PWM fans, 270W TDP claim, 168mm tall.',
      lead: 'The **be quiet! Dark Rock Pro 5** (BK036) is a dual-tower air cooler with 7× 6mm heatpipes, two PWM fans (120×120×25 + 135×135×25 Silent Wings per the technical-data table), a 270W TDP cooling claim, and 145×136×168mm overall dimensions.',
      how: 'Socket support verbatim from be quiet!: Intel 1851 / 1700 / 1200 / 1150 / 1151 / 1155 and AMD AM5 / AM4 — LGA1851 and AM5 both listed. Fan speeds at 100% PWM: Quiet 1500/1300rpm, Performance 2000/1700rpm (in listed fan order); overall noise 8.9/16.3/23.3 dB(A) at 50/75/100%. ⚠ Fan-name inconsistency on the page: a top icon reads “135mm + 120mm Light Wings LX” while tech data consistently says Silent Wings — table treated as authoritative, icon flagged erroneous.',
      wiringNote: 'Pins below are the fan-header group only (the heatsink itself is passive): 1 GND black, 2 +12V yellow, 3 tach green, 4 PWM blue per Intel 4-wire spec — see the 120mm PWM fan entry.',
      pins: [['FGND', 'GND (black)', 'power', 'Fan ground (header pin 1)', 26, 186], ['P12V', '+12V (yellow)', 'power', 'Fan +12V feed (header pin 2)', 60, 186], ['TACH', 'TACH (green)', 'signal', 'Tachometer output (header pin 3)', 94, 186], ['PWM', 'PWM (blue)', 'digital', 'PWM speed control ~25kHz (header pin 4)', 128, 186]],
      specs: [['Device', 'DARK ROCK PRO 5'], ['Model', 'BK036'], ['Heatpipes', '7 × 6mm'], ['TDP claim', '270 W (be quiet! stated)'], ['Fans', '120 + 135mm Silent Wings PWM (Q/P modes)'], ['Noise', '8.9 / 16.3 / 23.3 dB(A) @50/75/100%'], ['Dimensions', '145 × 136 × 168 mm (overall)'], ['Sockets (verbatim)', 'Intel 1851/1700/1200/1150/1151/1155 · AMD AM5/AM4']],
      datasheet: { label: 'Dark Rock Pro 5 — be quiet! official', url: 'https://www.bequiet.com/en-eu/products/dark-rock-pro-5' },
      sim: { behavior: 'none', w: 190, h: 200, controls: [], params: {} } }),

    C({ slug: 'cooler-nh-d15-g2', name: 'Noctua NH-D15 G2', cat: 'Phones & Computers', aliases: ['nh-d15 g2', 'noctua nh-d15 g2', 'nhd15 g2'],
      voltage: 'Fans: 4-pin PWM headers (grouped)', summary: 'Noctua second-gen dual-tower flagship: 8 heatpipes, dual 140mm NF-A14x25r G2 fans, 168mm tall, AM5+LGA1851 listed.',
      lead: 'The **Noctua NH-D15 G2** is Noctua second-generation dual-tower flagship: 8× 6mm copper heatpipes (nickel-plated, soldered to fins), dual 140×140×25mm NF-A14x25r G2 PWM fans (0-1500rpm collective range), at 168mm total height with or without fans.',
      how: 'Socket compatibility verbatim from the specifications page: “AM5, AM4, LGA1700, LGA1851, LGA1954, LGA1156, LGA1155, LGA1150, LGA1151, LGA1200” — ⚠ the overview prose lists a shorter set without LGA1954 and in different order (recorded discrepancy). Dimensions: width 150mm both configs; depth 152mm with fans / 127mm without. ⚠ No separate 1-fan height row and no per-fan PPA/PPB speed split are given (collective 0-1500rpm only).',
      wiringNote: 'Pins below are the fan-header group only (the heatsink itself is passive): 1 GND black, 2 +12V yellow, 3 tach green, 4 PWM blue per Intel 4-wire spec — see the 120mm PWM fan entry.',
      pins: [['FGND', 'GND (black)', 'power', 'Fan ground (header pin 1)', 26, 186], ['P12V', '+12V (yellow)', 'power', 'Fan +12V feed (header pin 2)', 60, 186], ['TACH', 'TACH (green)', 'signal', 'Tachometer output (header pin 3)', 94, 186], ['PWM', 'PWM (blue)', 'digital', 'PWM speed control ~25kHz (header pin 4)', 128, 186]],
      specs: [['Device', 'NH-D15 G2'], ['Heatpipes', '8 × 6mm, soldered'], ['Fans', '2× NF-A14x25r G2 PWM 140mm · 0-1500rpm ⚠'], ['Height', '168mm (with and without fans)'], ['Width / Depth', '150mm / 152mm (fans) · 127mm (bare)'], ['Sockets (verbatim)', 'AM5/AM4 · LGA1700/1851/1954/115x/1200 ⚠']],
      datasheet: { label: 'NH-D15 G2 Specifications — Noctua official', url: 'https://www.noctua.at/en/products/nh-d15-g2/specifications' },
      sim: { behavior: 'none', w: 190, h: 200, controls: [], params: {} } }),

    C({ slug: 'usb-c-receptacle', name: 'USB-C Receptacle (24-pin)', cat: 'Phones & Computers', aliases: ['usb-c port', 'usb type-c', 'type c connector'],
      voltage: '5V VBUS · PD-negotiated rail', summary: 'The reversible 24-pin connector on every modern phone and laptop: CC pins detect orientation and negotiate power, SuperSpeed pairs carry USB 3.x and DisplayPort.',
      lead: 'A **USB-C receptacle** is the 24-contact oval connector specified by the USB-IF: four GND pins, four VBUS pins, two CC pins, four USB 2.0 data pins (two D+/D- pairs), two SBU sideband pins, and eight SuperSpeed pins wired as transmit/receive differential pairs. It is fully reversible because the duplicated contact sets and dual CC pins let the plug land either way up.',
      how: 'The CC pins do double duty: they advertise source/sink roles, resolve orientation, and carry the USB Power Delivery handshake that negotiates voltages above the default 5V VBUS. The SBU pins carry analog-audio sideband or DisplayPort AUX depending on negotiated mode; the TX/RX pairs transport USB 3.x SuperSpeed or DisplayPort video in alt mode.',
      wiringNote: 'Pins below are the nine function groups of the 24-pin connector (full contact map in the linked USB-C reference): GND group of four, VBUS group of four, CC1, CC2, the USB 2.0 D+ and D- pairs, SBU1, SBU2 and the SuperSpeed TX/RX groups.',
      pins: [['GND', 'GND ×4', 'power', 'Ground group (4 of 24 contacts)', 24, 99], ['VBUS', 'VBUS ×4', 'power', 'Bus power group, 5V default, PD-negotiated higher rail (4 contacts)', 44, 99], ['CC1', 'CC1', 'signal', 'Configuration channel 1 — orientation + PD', 64, 99], ['CC2', 'CC2', 'signal', 'Configuration channel 2 — orientation + PD', 84, 99], ['D_P', 'D+ (USB2)', 'signal', 'USB 2.0 data pair + (contacts A6/B6)', 104, 99], ['D_M', 'D− (USB2)', 'signal', 'USB 2.0 data pair − (contacts A7/B7)', 124, 99], ['SBU1', 'SBU1', 'signal', 'Sideband use: analog audio or DP AUX +', 144, 99], ['SBU2', 'SBU2', 'signal', 'Sideband use: analog audio or DP AUX −', 164, 99], ['TXRX', 'TX/RX pairs', 'signal', 'SuperSpeed transmit/receive differential pairs (8 contacts, grouped)', 184, 99]],
      specs: [['Device', 'USB-C RECEPTACLE'], ['Contacts', '24 (reversible)'], ['Default VBUS', '5V (PD-negotiated above)'], ['Configuration', 'CC1/CC2 orientation + USB PD'], ['Data', 'USB 2.0 D+/D- + SuperSpeed pairs'], ['Alt modes', 'DisplayPort video · analog audio on SBU']],
      datasheet: { label: 'USB-C — Wikipedia (connector reference)', url: 'https://en.wikipedia.org/wiki/USB-C' },
      sim: { behavior: 'none', w: 200, h: 110, controls: [], params: {} } }),

    C({ slug: 'thunderbolt-5-port', name: 'Thunderbolt 5 Port (USB-C)', cat: 'Phones & Computers', aliases: ['thunderbolt 5', 'tb5 port', 'thunderbolt5 usb-c'],
      voltage: 'USB PD (req ≤140W · avail ≤240W) · PAM-3 lanes', summary: 'Intel 80Gb/s symmetric (120Gb/s asymmetric boost) over USB-C: PCIe Gen4 tunneling ≥64Gb/s, DP 2.1 dual-6K minimum.',
      lead: 'A **Thunderbolt 5 port** is Intel USB4 v2-generation USB-C port: 80Gb/s bidirectional symmetric bandwidth, or 120Gb/s in one direction with 40Gb/s in the other via Bandwidth Boost (asymmetric, video-triggered rebalancing — never 120+120). It is built on PAM-3 signaling, DisplayPort 2.1 and PCIe Gen4 tunneling at ≥64Gb/s minimum (Intel requirement).',
      how: 'Minimum requirements in Intel Tech Brief: dual 6K displays (the consumer “dual 8K” claim needs 3:1 display stream compression — marketing max, not the certified minimum), USB 3.2 tunneling 10Gb/s required (20Gb/s available), charging required to 140W with up to 240W available (PD 3.1 EPR supported, not required). ⚠ No single-thread performance claim was found in fetched Intel sources — throughput only. USB-IF gives the 120Gb/s asymmetric mode no consumer “USB 120Gbps” name. Cable caveat: 80/120Gb/s PAM-3 works over existing passive cables at short length (Intel newsroom: passive to 1m); v2 defines new 80Gb/s active cables.',
      wiringNote: 'Same 24-pin USB-C shell as the USB-C receptacle entry — groups below mirror it, with the SuperSpeed group carrying PAM-3 Thunderbolt lanes. Full contact map in the linked USB-C reference.',
      pins: [['GND', 'GND ×4', 'power', 'Ground group (4 of 24 contacts)', 24, 99], ['VBUS', 'VBUS ×4', 'power', 'Bus power group; PD contract to 240W available (4 contacts)', 44, 99], ['CC1', 'CC1', 'signal', 'Configuration channel 1 — orientation + PD', 64, 99], ['CC2', 'CC2', 'signal', 'Configuration channel 2 — orientation + PD', 84, 99], ['D_P', 'D+ (USB2)', 'signal', 'USB 2.0/3.2 fallback pair + (contacts A6/B6)', 104, 99], ['D_M', 'D− (USB2)', 'signal', 'USB 2.0/3.2 fallback pair − (contacts A7/B7)', 124, 99], ['SBU1', 'SBU1', 'signal', 'Sideband / DP AUX +', 144, 99], ['SBU2', 'SBU2', 'signal', 'Sideband / DP AUX −', 164, 99], ['TXRX', 'TX/RX PAM-3', 'signal', 'Thunderbolt lanes: 80Gb/s symmetric · 120/40 asymmetric boost (grouped)', 184, 99]],
      specs: [['Device', 'THUNDERBOLT 5'], ['Bandwidth', '80Gb/s sym · 120/40 asymmetric (boost)'], ['PCIe tunneling', '≥64Gb/s min (Intel req., Gen4 basis)'], ['Display', 'Dual 6K min req · dual 8K w/ DSC (marketing)'], ['Power', 'PD req ≤140W · avail ≤240W'], ['Signaling', 'PAM-3 over USB-C (DP 2.1)']],
      datasheet: { label: 'Thunderbolt 5 Technology Brief — Intel (PDF)', url: 'https://www.thunderbolttechnology.net/sites/default/files/Thunderbolt_5_TechBrief_2023_09_12.pdf' },
      sim: { behavior: 'none', w: 200, h: 110, controls: [], params: {} } }),

    C({ slug: 'usb-a-port', name: 'USB-A Port (Type-A)', cat: 'Phones & Computers', aliases: ['usb-a port', 'usb type-a', 'usb a connector'],
      voltage: '5V VBUS · pins 1-4 (USB 2.0) + 5-9 (USB 3.x)', summary: 'The rectangular USB standard since 1996: VBUS/D−/D+/GND, with a second SuperSpeed row hiding under the tongue on USB 3.x shells.',
      lead: 'A **USB Type-A port** carries the original USB contact map: pin 1 VBUS (+5V), pin 2 D−, pin 3 D+, pin 4 GND (power return). USB 3.x Type-A shells keep pins 1-4 identical for backward compatibility and add a second contact row: pin 5 StdA_SSRX−, 6 StdA_SSRX+, 7 GND_DRAIN, 8 StdA_SSTX−, 9 StdA_SSTX+ carrying one SuperSpeed lane (5/10Gbit/s).',
      how: 'The metal shell/shield makes contact before the internal pins on mating and is typically grounded for ESD/shielding — it is not pin 4 GND itself, and per-product shell termination (direct GND/chassis, via components, or float) is implementation-specific ⚠. ⚠ Shell alone does not prove capability: USB 3.x and USB 2.0 Standard-A shells are mutually compatible (unmated SuperSpeed contacts just limit the link to USB 2.0); the real distinction is the extra pins 5-9 contacts, and blue tongue colour is only recommended for USB 3.x (Pantone 300 C) — indicative, never proof. ⚠ Pin-1 physical corner orientation was not extracted from spec figures in this pass — confirm face-on orientation from the spec figure/datasheet before PCB layout. (USB-IF spec PDFs/ZIPs were not parsed directly; tables corroborated via USB hardware references citing the USB 2.0 spec and USB 3.1 Legacy Connectors compliance document.)',
      wiringNote: 'Pin order 1 VBUS, 2 D−, 3 D+, 4 GND in both generations; pins 5-9 exist only on USB 3.x shells (shown grouped as SSR/SST pairs + drain). On Type-B the SuperSpeed directions reverse (StdB_SSTX on 5-6).',
      pins: [['VBUS', 'VBUS (1)', 'power', 'Bus power +5V (pin 1)', 24, 87], ['D_M', 'D− (2)', 'signal', 'USB 2.0 data − (pin 2)', 47, 87], ['D_P', 'D+ (3)', 'signal', 'USB 2.0 data + (pin 3)', 70, 87], ['GND', 'GND (4)', 'power', 'Ground, power return (pin 4)', 93, 87], ['SSRX', 'SSR−/+ (5-6)', 'signal', 'SuperSpeed receive pair StdA_SSRX−/+ (pins 5-6, USB 3.x only)', 116, 87], ['DRAIN', 'GND_DRAIN (7)', 'power', 'SuperSpeed signal return/drain (pin 7, USB 3.x only)', 139, 87], ['SSTX', 'SSTX−/+ (8-9)', 'signal', 'SuperSpeed transmit pair StdA_SSTX−/+ (pins 8-9, USB 3.x only)', 162, 87]],
      specs: [['Device', 'USB-A PORT'], ['Contacts', '4 (USB 2.0) / 9 + shell (USB 3.x)'], ['VBUS', '5V (pin 1)'], ['Data', 'D−/D+ (2/3) + SuperSpeed lane (5-9)'], ['Shell', 'Shield — mates first, typically grounded ⚠ impl-specific']],
      datasheet: { label: 'USB 3.0 — Wikipedia (Type-A pin assignment)', url: 'https://en.wikipedia.org/wiki/USB_3.0' },
      sim: { behavior: 'none', w: 180, h: 100, controls: [], params: {} } }),

    C({ slug: 'micro-usb-port', name: 'Micro-USB Port (5-pin)', cat: 'Phones & Computers', aliases: ['micro usb', 'micro-usb b', 'micro usb port'],
      voltage: '5V VBUS', summary: 'The pre-USB-C phone charging port: five pins — VBUS, D-, D+, ID and GND — in a keyed trapezoidal Micro-B shell.',
      lead: 'A **Micro-USB (Micro-B) port** is the five-contact trapezoidal connector that charged a decade of phones: pin 1 VBUS, pin 2 D-, pin 3 D+, pin 4 ID and pin 5 GND. The shell is keyed so the plug only enters one way up.',
      how: 'VBUS carries the 5V charge and data power while D-/D+ form the USB 2.0 pair. The ID pin distinguishes host from peripheral in USB On-The-Go: a grounded ID signals a host (A-device), a floating ID a peripheral (B-device).',
      wiringNote: 'Pin order left to right: 1 VBUS, 2 D-, 3 D+, 4 ID, 5 GND.',
      pins: [['VBUS', 'VBUS', 'power', 'Bus power 5V (pin 1)', 30, 87], ['D_M', 'D-', 'signal', 'USB data − (pin 2)', 60, 87], ['D_P', 'D+', 'signal', 'USB data + (pin 3)', 90, 87], ['ID', 'ID', 'digital', 'OTG role detect: grounded = host/A-device (pin 4)', 120, 87], ['GND', 'GND', 'power', 'Ground (pin 5)', 150, 87]],
      specs: [['Device', 'MICRO-USB B'], ['Contacts', '5 (Micro-B)'], ['VBUS', '5V'], ['Data', 'USB 2.0 D-/D+'], ['Role pin', 'ID (OTG host/peripheral)']],
      datasheet: { label: 'Micro-USB 5-pin pinout search', url: dk('Micro-USB 5-pin connector pinout VBUS D- D+ ID GND') },
      sim: { behavior: 'none', w: 180, h: 100, controls: [], params: {} } }),

    C({ slug: 'hdmi-a-port', name: 'HDMI-A Port (19-pin)', cat: 'Phones & Computers', aliases: ['hdmi port', 'hdmi type a', 'hdmi connector'],
      voltage: '+5V (pin 18) · TMDS links', summary: 'The 19-pin Type-A A/V connector: three TMDS video data pairs plus a clock pair, DDC for EDID, CEC control and hot-plug detect.',
      lead: 'An **HDMI Type-A port** carries digital audio and video on TMDS differential pairs: three data pairs (TMDS 0, 1, 2) plus a TMDS clock pair. Around them sit the DDC channel that reads the display EDID, +5V power for that read, CEC consumer control, and hot-plug detect.',
      how: 'The source sends TMDS 0-2 and the TMDS clock, each a differential pair with its own shield; the sink pulls hot-plug detect (pin 19) high before the source starts. DDC (pins 15-16) is an I2C-like link to the EDID EEPROM, powered by the +5V on pin 18 even with video off.',
      wiringNote: 'Pin groups below follow the HDMI Type-A map: TMDS pairs 0-2 plus clock (pins 1-12 with shields), CEC pin 13, DDC pins 15-16, +5V pin 18, HPD pin 19. Pin 14 is reserved and pin 17 is the DDC/CEC ground.',
      pins: [['TMDS0', 'TMDS 0 pair', 'signal', 'Video data pair 0 (pins 7/9, shield 8)', 22, 99], ['TMDS1', 'TMDS 1 pair', 'signal', 'Video data pair 1 (pins 4/6, shield 5)', 43, 99], ['TMDS2', 'TMDS 2 pair', 'signal', 'Video data pair 2 (pins 1/3, shield 2)', 64, 99], ['TMDS_CK', 'TMDS clock pair', 'clock', 'TMDS clock pair (pins 10/12, shield 11)', 85, 99], ['CEC', 'CEC', 'digital', 'Consumer-device control bus (pin 13)', 106, 99], ['SCL', 'DDC SCL', 'digital', 'EDID read clock (pin 15)', 127, 99], ['SDA', 'DDC SDA', 'signal', 'EDID read data (pin 16)', 148, 99], ['P5V', '+5V', 'power', 'EDID power +5V (pin 18)', 169, 99], ['HPD', 'HPD', 'digital', 'Hot-plug detect — sink pulls high (pin 19)', 190, 99]],
      specs: [['Device', 'HDMI-A'], ['Contacts', '19 (Type-A)'], ['Video links', '3 TMDS data pairs + clock pair'], ['Control', 'CEC (pin 13) · DDC EDID (pins 15-16)'], ['Power', '+5V pin 18'], ['Detect', 'HPD pin 19']],
      datasheet: { label: 'HDMI — Wikipedia (connector reference)', url: 'https://en.wikipedia.org/wiki/HDMI' },
      sim: { behavior: 'none', w: 210, h: 110, controls: [], params: {} } }),

    C({ slug: 'sim-socket', name: 'SIM Card Socket (ISO 7816)', cat: 'Phones & Computers', aliases: ['sim socket', 'sim card holder', 'smartcard contacts'],
      voltage: 'ISO 7816 classes: A 5V · B 3V · C 1.8V', summary: 'The spring-contact holder for a SIM: six active contacts C1-C3 and C5-C7 per ISO 7816, with C4 and C8 reserved in the SIM profile.',
      lead: 'A **SIM socket** holds the subscriber identity module against six spring contacts laid out by ISO/IEC 7816: C1 VCC, C2 RST, C3 CLK, C5 GND, C6 VPP and C7 I/O. C4 and C8 exist in the card standard but are reserved for SIM use.',
      how: 'The phone powers the card through C1 at one of the ISO voltage classes (A: 5V, B: 3V, C: 1.8V), resets it on C2, clocks it on C3, and exchanges half-duplex serial data on the single bidirectional C7 line with C5 as ground. C6 (VPP) was the legacy programming-voltage pin for older EEPROM cards.',
      wiringNote: 'Contact groups below are the six active ISO 7816 contacts in order C1, C2, C3, C5, C6, C7. C4 and C8 are not connected in SIM sockets.',
      pins: [['VCC', 'C1 · VCC', 'power', 'Supply to card (ISO class A/B/C)', 42, 62], ['RST', 'C2 · RST', 'digital', 'Reset input to card', 66, 62], ['CLK', 'C3 · CLK', 'clock', 'Card clock', 90, 62], ['GND', 'C5 · GND', 'power', 'Ground', 114, 62], ['VPP', 'C6 · VPP', 'power', 'Programming voltage (legacy cards)', 138, 62], ['IO', 'C7 · I/O', 'signal', 'Bidirectional serial data', 162, 62]],
      specs: [['Device', 'SIM SOCKET'], ['Standard', 'ISO/IEC 7816 contact layout'], ['Active contacts', 'C1 VCC · C2 RST · C3 CLK · C5 GND · C6 VPP · C7 I/O'], ['Voltage classes', 'A 5V · B 3V · C 1.8V'], ['Reserved', 'C4 and C8 (SIM profile)']],
      datasheet: { label: 'ISO 7816 SIM contact assignment search', url: dk('ISO IEC 7816 SIM contact assignment C1 VCC C2 RST C3 CLK C5 GND C6 VPP C7 IO') },
      sim: { behavior: 'none', w: 190, h: 130, controls: [], params: {} } }),

    C({ slug: 'sata-data-connector', name: 'SATA Data Connector (7-pin)', cat: 'Phones & Computers', aliases: ['sata data connector', 'serial ata data', 'sata signal connector'],
      voltage: 'Serial ATA · low-voltage differential pairs', summary: 'The seven-pin SATA signal connector: two differential pairs (A and B) framed by three grounds in an L-keyed shell.',
      lead: 'A **SATA data connector** is the slim seven-pin half of the Serial ATA interface: pin 1 GND, pin 2 A+, pin 3 A-, pin 4 GND, pin 5 B-, pin 6 B+ and pin 7 GND.',
      how: 'Pair A carries one direction of the 1.5/3/6 Gb/s serial link and pair B the opposite direction, each a 100-ohm differential pair. The three ground pins frame the pairs, and the asymmetric L-section of the shell keys the cable so it cannot be inserted reversed.',
      wiringNote: 'Pin order left to right: 1 GND, 2 A+, 3 A-, 4 GND, 5 B-, 6 B+, 7 GND. The full drive edge combines this with the separate 15-pin power segment.',
      pins: [['GND_A', 'GND (1)', 'power', 'Ground (pin 1)', 33, 41], ['A_P', 'A+ (2)', 'signal', 'Differential pair A + (pin 2)', 53, 41], ['A_M', 'A- (3)', 'signal', 'Differential pair A − (pin 3)', 73, 41], ['GND_B', 'GND (4)', 'power', 'Ground between pairs (pin 4)', 93, 41], ['B_M', 'B- (5)', 'signal', 'Differential pair B − (pin 5)', 113, 41], ['B_P', 'B+ (6)', 'signal', 'Differential pair B + (pin 6)', 133, 41], ['GND_C', 'GND (7)', 'power', 'Ground (pin 7)', 153, 41]],
      specs: [['Device', 'SATA DATA'], ['Contacts', '7 (signal segment)'], ['Pairs', 'A+/A- and B+/B- differential'], ['Rates', 'SATA 1.5 / 3 / 6 Gb/s'], ['Impedance', '100 ohm differential class']],
      datasheet: { label: 'Serial ATA — Wikipedia (connector reference)', url: 'https://en.wikipedia.org/wiki/Serial_ATA' },
      sim: { behavior: 'none', w: 190, h: 92, controls: [], params: {} } }),

    C({ slug: 'sata-power-connector', name: 'SATA Power Connector (15-pin)', cat: 'Phones & Computers', aliases: ['sata power connector', 'sata power cable', '15 pin sata power'],
      voltage: '+3.3V/+5V/+12V segments · PWDIS on pin 3 (SATA 3.2+)', summary: 'The 15-pin drive power segment: three voltage rails in threes with pre-charge pins, interleaved grounds, and the PWDIS trap on pin 3.',
      lead: 'The **SATA power connector** is the 15-pin power segment of the Serial ATA drive edge: pins 1-3 +3.3V, 4-6 GND, 7-9 +5V, 10 GND, 11 staggered-spin-up/activity, 12 GND, 13-15 +12V — five ground pins total, three pins per voltage for current sharing and staggered mating.',
      how: 'Pin 3 is the trap: pre-SATA-3.2 it is the third +3.3V pin (2nd-mate pre-charge), but SATA 3.3+ redefines it as PWDIS/DevSleep — driven HIGH (2.1-3.6V) it cuts drive power completely, so a legacy PSU feeding +3.3V on pin 3 prevents PWDIS drives from spinning up (workarounds: adapters without 3.3V, tape pin 3). Pre-charge pins mate second (pins 3, 7, 13) while pins 4 and 12 are 1st-mate grounds. Pin 11 definition changed across revisions (staggered spin-up / activity / DAS / vendor) ⚠ behaviour is host/device/firmware-dependent. Each pin ~1.5A.',
      wiringNote: 'Grouped segment pins below mirror the 2.5in SATA SSD entry. The full SATA-IO spec is member/purchase-gated; pin groups here follow the published SATA power table (see linked reference).',
      pins: [['P3V3', '+3.3V (1-3)', 'power', 'Pins 1-3 +3.3V; pin 3 = PWDIS/DevSleep on SATA 3.3+ (2nd-mate pre-charge)', 30, 99], ['GND_A', 'GND (4-6)', 'power', 'Pins 4-6 ground (pin 4 = 1st-mate, longest)', 58, 99], ['P5V', '+5V (7-9)', 'power', 'Pins 7-9 +5V (pin 7 = pre-charge, 2nd-mate)', 86, 99], ['GND_B', 'GND (10)', 'power', 'Pin 10 ground', 114, 99], ['PIN11', 'Pin 11', 'digital', 'Staggered spin-up / activity / DAS / vendor (definition varies by revision ⚠)', 142, 99], ['GND_C', 'GND (12)', 'power', 'Pin 12 ground (1st-mate)', 170, 99], ['P12V', '+12V (13-15)', 'power', 'Pins 13-15 +12V (pin 13 = pre-charge, 2nd-mate)', 198, 99]],
      specs: [['Device', 'SATA POWER 15P'], ['Segments', '+3.3V · GND · +5V · GND · pin11 · GND · +12V'], ['Pin 3 ⚠', 'PWDIS/DevSleep on SATA 3.3+ (HIGH = drive power off)'], ['Per-pin current', '~1.5A class'], ['Grounds', '5 pins (4,5,6,10,12)']],
      datasheet: { label: 'Serial ATA — Wikipedia (15-pin power table)', url: 'https://en.wikipedia.org/wiki/Serial_ATA' },
      sim: { behavior: 'none', w: 220, h: 110, controls: [], params: {} } }),

    C({ slug: 'atx24-connector', name: 'ATX 24-pin Main Connector', cat: 'Phones & Computers', aliases: ['atx24 connector', 'atx 24 pin', 'main power connector'],
      voltage: '+12V/+5V/+3.3V rails · +5VSB standby', summary: 'The 24-pin block that feeds the whole motherboard: three main rails, −12V legacy, +5VSB standby, PS_ON# and PWR_OK.',
      lead: 'The **ATX 24-pin main connector** is the motherboard power inlet from the ATX12V specification: four +3.3V orange pins, five +5V red pins, two +12V yellow pins, one −12V blue pin, +5VSB purple standby, PWR_OK grey and PS_ON# green, with the remaining pins as black COM ground.',
      how: 'The board pulls PS_ON# (pin 16) low to start the supply; PWR_OK (pin 8) rises 100-500ms after the rails settle and releases the board from reset. +5VSB (pin 9) stays live whenever AC is present so wake events work in soft-off.',
      wiringNote: 'Grouped rail pins below mirror the ATX PSU entry: +3.3V pins 1-2 and 12-13, +5V pins 4/6/21-23, +12V pins 10-11, −12V pin 14, PWR_OK pin 8, +5VSB pin 9, PS_ON# pin 16, the rest COM.',
      pins: [['P12V', '+12V', 'power', 'Main +12V rail (pins 10-11, yellow)', 28, 101], ['P5V', '+5V', 'power', 'Main +5V rail (pins 4, 6, 21-23, red)', 52, 101], ['P33', '+3.3V', 'power', 'Main +3.3V rail (pins 1-2, 12-13, orange)', 76, 101], ['M12V', '−12V', 'power', '−12V rail (pin 14, blue)', 100, 101], ['SB', '+5VSB', 'power', 'Standby +5V (pin 9, purple)', 124, 101], ['COM', 'COM', 'power', 'Common ground (black pins)', 148, 101], ['PS_ON', 'PS_ON#', 'digital', 'Power control active-low (pin 16, green)', 172, 101], ['PWR_OK', 'PWR_OK', 'digital', 'Power-good output (pin 8, grey)', 196, 101]],
      specs: [['Device', 'ATX24 CONNECTOR'], ['Contacts', '24 (20+4 detachable class)'], ['Rails', '+12V / +5V / +3.3V / −12V / +5VSB'], ['Standby control', 'PS_ON# pin 16 active-low'], ['Power good', 'PWR_OK pin 8, 100-500 ms']],
      datasheet: { label: 'ATX12V 24-pin pinout search', url: dk('ATX12V power supply design guide 24 pin pinout Intel') },
      sim: { behavior: 'none', w: 230, h: 120, controls: [], params: {} } }),

    C({ slug: 'eps12v-connector', name: 'EPS12V 8-pin CPU Connector', cat: 'Phones & Computers', aliases: ['eps 8-pin', 'eps12v connector', 'cpu power 8 pin', 'p4 power'],
      voltage: '+12V feed · 4x +12V + 4x GND', summary: 'The eight-pin CPU power plug: four +12V pins on the clip side, four grounds opposite — same shell as PCIe power, opposite pinout.',
      lead: 'An **EPS12V 8-pin connector** feeds the CPU voltage regulators directly with 12V: pins 1-4 are ground on one row and pins 5-8 are +12V on the other, with the +12V row on the locking-clip side.',
      how: 'Four paralleled +12V pins and four grounds keep contact resistance low for the high-current CPU feed. The shell matches the PCIe 8-pin power plug but the +12V and GND halves are mirrored — forcing one into the other destroys the board.',
      wiringNote: 'Rows: pins 1-4 GND, pins 5-8 +12V; the +12V row sits on the clip side of the shell. Never substitute a PCIe 8-pin plug.',
      pins: [['CLIP', 'Retention clip', 'digital', 'Locking clip marks the +12V half (pins 5-8 side)', 95, 24], ['P12V', '+12V (pins 5-8)', 'power', '+12V feed x4, clip side', 85, 44], ['GND', 'GND (pins 1-4)', 'power', 'Ground return x4', 85, 68]],
      specs: [['Device', 'EPS12V 8-PIN'], ['Contacts', '8 (2 rows x 4)'], ['Pinout', 'Pins 1-4 GND · pins 5-8 +12V'], ['Keying', '+12V on clip side'], ['Warning', 'Not interchangeable with PCIe 8-pin']],
      datasheet: { label: 'EPS12V 8-pin pinout search', url: dk('EPS12V 8 pin connector pinout pins 5-8 positive clip side') },
      sim: { behavior: 'none', w: 190, h: 110, controls: [], params: {} } }),

    C({ slug: 'pcie-8pin-connector', name: 'PCIe 8-pin Aux Power Connector (6+2)', cat: 'Phones & Computers', aliases: ['pcie 8 pin', '6+2 connector', 'pcie power cable', 'gpu power 8 pin'],
      voltage: '+12V aux · sense-coded 75/150W', summary: 'The 6+2 graphics aux plug: 3× +12V, 3× COM and two sense pins that tell the card whether it may draw 75W or 150W.',
      lead: 'The **PCIe 8-pin aux power connector** (6+2) feeds graphics cards 12V beyond the slot. Per Intel ATX 3.x pinout: row A (pins 1-4, away from latch) is +12V ×3 plus SENSE1; row B (pins 5-8, latch side) is COM, SENSE0, COM, COM — 3× +12V, 3× COM and two grounded sense pins, rated 7.0A/pin max with all contacts energised.',
      how: 'The sense pins code the cable class to the card: SENSE1+GND and SENSE0+GND = 2×4 cable (150W); SENSE1 open with SENSE0 GND = 2×3 cable (75W); both open = no aux cable; SENSE1 GND with SENSE0 open = reserved. Sense pins are grounded in the PSU or by a jumper to an adjacent ground in the connector (implementation varies by cable maker). The detachable “+2” piece is column 4 (pin 4 SENSE1 + pin 8 COM) — its whole purpose is grounding SENSE1 so the card sees a 150W cable instead of 75W; ⚠ this column mapping is derived with high confidence from Intel 2×3-to-2×4 compatibility statement plus pin numbering (no fetched diagram states it in words).',
      wiringNote: 'Never force this plug into an EPS12V 8-pin CPU socket: +12V sits on opposite rows (PCIe latch-side row is GND/sense; EPS latch-side row is +12V ×4) and housings are keyed differently — swapping shorts +12V to GND. Pin numbers are Intel plug numbering; plug vs header mirrors — trust the table, not a photo left/right.',
      pins: [['P12V_A', '+12V (1)', 'power', 'Row A pin 1 +12V (yellow), away from latch', 28, 101], ['P12V_B', '+12V (2)', 'power', 'Row A pin 2 +12V', 52, 101], ['P12V_C', '+12V (3)', 'power', 'Row A pin 3 +12V', 76, 101], ['SENSE1', 'SENSE1 (4)', 'digital', 'Row A pin 4 sense to GND (in detachable +2 piece)', 100, 101], ['COM_A', 'COM (5)', 'power', 'Row B pin 5 COM/GND (latch side)', 124, 101], ['SENSE0', 'SENSE0 (6)', 'digital', 'Row B pin 6 sense to GND', 148, 101], ['COM_B', 'COM (7)', 'power', 'Row B pin 7 COM/GND', 172, 101], ['COM_C', 'COM (8)', 'power', 'Row B pin 8 COM/GND (in +2 piece)', 196, 101]],
      specs: [['Device', 'PCIE 8-PIN (6+2)'], ['Pinout', '3× +12V · 3× COM · SENSE1/SENSE0 to GND'], ['Sense decode', '2×4=150W · 2×3=75W · open=none'], ['Rating', '7.0A/pin max (Intel ATX 3.x)'], ['Detachable +2', 'Column 4: SENSE1 + COM only (no +12V) ⚠ derived'], ['Keying', 'Unique vs EPS12V — never swap']],
      datasheet: { label: 'Intel ATX 3.x PSU Design Guide Rev 2.1a (PDF)', url: 'https://cdrdv2-public.intel.com/336521/336521_Rev2p1a.pdf' },
      sim: { behavior: 'none', w: 220, h: 120, controls: [], params: {} } }),

    C({ slug: 'sd-card-socket', name: 'SD Card Socket (9-pin)', cat: 'Phones & Computers', aliases: ['sd socket', 'sd card slot', 'secure digital socket'],
      voltage: '3.3V supply (VDD)', summary: 'The full-size SD slot: nine contacts — four data lines in 4-bit mode, CMD, clock, dual grounds and power.',
      lead: 'An **SD card socket** is the 9-contact host receptacle for full-size Secure Digital cards: DAT3/CD, CMD, VSS, VDD, CLK, VSS, DAT0, DAT1 and DAT2. In the default 4-bit bus mode DAT0-DAT3 carry data; DAT3 doubles as card-detect on the host side.',
      how: 'Commands and responses share the single CMD line, data moves on DAT0 (1-bit mode) or DAT0-DAT3 (4-bit), and the card is clocked by CLK from the host. SPI mode reuses the same pins as CS/MOSI/MISO — DAT3 becomes chip-select and DAT0 becomes the data-out line.',
      wiringNote: 'Pin order per the SD Physical Layer specification: 1 DAT3/CD, 2 CMD, 3 VSS, 4 VDD, 5 CLK, 6 VSS, 7 DAT0, 8 DAT1, 9 DAT2. microSD omits the second VSS (pin 3).',
      pins: [['DAT3', 'DAT3 / CD', 'signal', 'Data 3 (4-bit) · card-detect · SPI chip-select (pin 1)', 24, 99], ['CMD', 'CMD', 'signal', 'Command/response · SPI MOSI (pin 2)', 44, 99], ['VSS_A', 'VSS (3)', 'power', 'Ground (pin 3)', 64, 99], ['VDD', 'VDD', 'power', 'Supply 3.3V (pin 4)', 84, 99], ['CLK', 'CLK', 'clock', 'Serial clock into card (pin 5)', 104, 99], ['VSS_B', 'VSS (6)', 'power', 'Ground (pin 6)', 124, 99], ['DAT0', 'DAT0', 'signal', 'Data 0 · SPI MISO (pin 7)', 144, 99], ['DAT1', 'DAT1', 'signal', 'Data 1 · SDIO interrupt (pin 8)', 164, 99], ['DAT2', 'DAT2', 'signal', 'Data 2 (pin 9)', 184, 99]],
      specs: [['Device', 'SD CARD SOCKET'], ['Contacts', '9 (full-size SD)'], ['Bus modes', '1-bit / 4-bit · SPI'], ['Supply', '3.3V (VDD)'], ['Note', 'microSD omits pin 3 VSS (8 contacts)']],
      datasheet: { label: 'SD card — Wikipedia (pin reference)', url: 'https://en.wikipedia.org/wiki/SD_card' },
      sim: { behavior: 'none', w: 200, h: 120, controls: [], params: {} } }),

    C({ slug: 'microsd-socket', name: 'microSD Socket (8-pin)', cat: 'Phones & Computers', aliases: ['microsd slot', 'micro sd socket', 'tf card slot'],
      voltage: '3.3V supply (VDD)', summary: 'The thumbnail-sized card slot: eight contacts — the SD set minus one ground — with DAT2 in the corner where SD keeps DAT3.',
      lead: 'A **microSD socket** is the spring-contact holder for microSD cards: eight contacts numbered DAT2 (1), DAT3/CD (2), CMD (3), VDD (4), CLK (5), VSS (6), DAT0 (7) and DAT1 (8). It is the full-size SD pinout with the second VSS contact omitted.',
      how: 'Functionally identical to SD: CMD carries commands, CLK clocks the card, DAT0-DAT3 move data in 4-bit mode, and pin 2 doubles as host card-detect. microSDHC and microSDXC cards follow the same contacts at higher capacities.',
      wiringNote: 'microSD pin order: 1 DAT2, 2 DAT3/CD, 3 CMD, 4 VDD, 5 CLK, 6 VSS, 7 DAT0, 8 DAT1. Compare full-size SD (9 pins, extra VSS at pin 3).',
      pins: [['DAT2', 'DAT2 (1)', 'signal', 'Data 2 (microSD pin 1)', 26, 93], ['DAT3', 'DAT3 / CD (2)', 'signal', 'Data 3 · card-detect · SPI chip-select (pin 2)', 44, 93], ['CMD', 'CMD (3)', 'signal', 'Command/response · SPI MOSI (pin 3)', 62, 93], ['VDD', 'VDD (4)', 'power', 'Supply 3.3V (pin 4)', 80, 93], ['CLK', 'CLK (5)', 'clock', 'Serial clock into card (pin 5)', 98, 93], ['VSS', 'VSS (6)', 'power', 'Ground (pin 6)', 116, 93], ['DAT0', 'DAT0 (7)', 'signal', 'Data 0 · SPI MISO (pin 7)', 134, 93], ['DAT1', 'DAT1 (8)', 'signal', 'Data 1 · SDIO interrupt (pin 8)', 152, 93]],
      specs: [['Device', 'MICROSD SOCKET'], ['Contacts', '8 (microSD)'], ['Bus modes', '1-bit / 4-bit · SPI'], ['Supply', '3.3V (VDD)'], ['Vs SD', 'Omits the pin-3 VSS of full-size SD']],
      datasheet: { label: 'SD card — Wikipedia (microSD pin reference)', url: 'https://en.wikipedia.org/wiki/SD_card' },
      sim: { behavior: 'none', w: 170, h: 110, controls: [], params: {} } }),

    C({ slug: 'displayport-port', name: 'DisplayPort Port (20-pin)', cat: 'Phones & Computers', aliases: ['displayport port', 'dp port', 'display port connector'],
      voltage: 'DP_PWR 3.3V · 500mA max (pin 20)', summary: 'The 20-pin A/V connector: four main-link lanes, an AUX channel for link training, hot-plug detect and a 3.3V power pin — source-side pinout shown.',
      lead: 'A **DisplayPort port** carries video, audio and data on four main-link lanes (ML_Lane0-3 differential pairs) plus a bidirectional AUX channel that negotiates the link. Pin 20 (DP_PWR) supplies 3.3V at up to 500mA, and pin 18 (Hot_Plug_Detect) tells the source a sink is attached.',
      how: 'The main link runs at RBR/HBR/HBR2 lane rates (1.62/2.7/5.4 Gb/s per lane); the sink answers AUX-channel writes with link-training status until the lanes lock. CONFIG1/2 (pins 13-14) identify dual-mode cable adaptors in newer revisions — their naming varies by DisplayPort version, so check the revision your cable targets.',
      wiringNote: 'Source-side pinout grouped below (the sink side mirrors lanes 0-3); ground pins 2/5/8/11/16 are omitted from the groups. Passive DP-to-DP cables must leave pin 20 unconnected — two DP_PWR sources on one cable short together.',
      pins: [['ML0', 'ML_Lane0 ±', 'signal', 'Main link lane 0 p/n (pins 1/3)', 24, 99], ['ML1', 'ML_Lane1 ±', 'signal', 'Main link lane 1 p/n (pins 4/6)', 43, 99], ['ML2', 'ML_Lane2 ±', 'signal', 'Main link lane 2 p/n (pins 7/9)', 62, 99], ['ML3', 'ML_Lane3 ±', 'signal', 'Main link lane 3 p/n (pins 10/12)', 81, 99], ['CFG', 'CONFIG1/2', 'digital', 'Pins 13/14 — adaptor detect (version-dependent naming)', 100, 99], ['AUXP', 'AUX+', 'signal', 'Aux channel + (pin 15)', 119, 99], ['AUXM', 'AUX−', 'signal', 'Aux channel − (pin 17)', 138, 99], ['HPD', 'Hot_Plug_Detect', 'digital', 'Sink attached detect (pin 18)', 157, 99], ['PWR_RTN', 'PWR return', 'power', 'DP_PWR return (pin 19)', 176, 99], ['DP_PWR', 'DP_PWR', 'power', '+3.3V, 500mA max (pin 20)', 193, 99]],
      specs: [['Device', 'DISPLAYPORT'], ['Contacts', '20 (source side)'], ['Main link', '4 lanes ML_Lane0-3'], ['AUX', 'AUX CH +/− (pins 15/17)'], ['Power', 'DP_PWR +3.3V 500mA max (pin 20)'], ['Detect', 'Hot_Plug_Detect (pin 18)']],
      datasheet: { label: 'DisplayPort — Wikipedia (pin reference)', url: 'https://en.wikipedia.org/wiki/DisplayPort' },
      sim: { behavior: 'none', w: 210, h: 110, controls: [], params: {} } }),

    C({ slug: 'trrs-jack', name: '3.5mm TRRS Jack (4-pole)', cat: 'Phones & Computers', aliases: ['trrs jack', 'headset jack', 'aux jack 4 pole', 'ctia omtp'],
      voltage: 'Analog audio · mic bias from host', summary: 'The four-pole headset jack: tip and ring 1 are left/right audio in both standards — CTIA and OMTP swap only ground and microphone on ring 2/sleeve.',
      lead: 'A **3.5mm TRRS jack** is the four-contact headset connector standardized mechanically as JEITA/EIAJ RC-5325A: tip, ring 1, ring 2 and sleeve. Both wiring standards agree on tip = left audio and ring 1 = right audio, but CTIA puts ground on ring 2 and microphone on the sleeve, while OMTP swaps exactly those two.',
      how: 'CTIA (AHJ) is the current de-facto phone standard: ring 2 = ground, sleeve = microphone. OMTP (older) is the mirror image. Plugging a CTIA headset into an OMTP device leaves the microphone dead and hums the ground — adapters exist purely to swap ring 2 and sleeve.',
      wiringNote: 'Pin order tip to sleeve: CTIA — L, R, GND, MIC. OMTP — L, R, MIC, GND. Confirm the headset standard before wiring a DIY cable.',
      pins: [['TIP', 'Tip · L', 'signal', 'Left audio (tip) — same in CTIA and OMTP', 35, 52], ['RING1', 'Ring 1 · R', 'signal', 'Right audio (ring 1) — same in both standards', 67, 52], ['RING2', 'Ring 2', 'signal', 'CTIA: ground · OMTP: microphone', 97, 52], ['SLEEVE', 'Sleeve', 'signal', 'CTIA: microphone · OMTP: ground', 137, 52]],
      specs: [['Device', 'TRRS 3.5MM'], ['Poles', '4 (tip, ring 1, ring 2, sleeve)'], ['CTIA', 'L · R · GND · MIC'], ['OMTP', 'L · R · MIC · GND'], ['Standard', 'JEITA/EIAJ RC-5325A (mechanical)']],
      datasheet: { label: 'Phone connector (audio) — Wikipedia TRRS standards', url: 'https://en.wikipedia.org/wiki/Phone_connector_(audio)' },
      sim: { behavior: 'none', w: 180, h: 110, controls: [], params: {} } }),

    C({ slug: 'barrel-jack-5521', name: 'Barrel Jack 5.5×2.1mm DC', cat: 'Phones & Computers', aliases: ['barrel jack', 'dc barrel jack', '5.5x2.1 plug', 'coax power jack'],
      voltage: 'DC input (polarity by convention only — verify marking)', summary: 'The ubiquitous coaxial DC in: 5.5mm barrel × 2.1mm centre pin — centre-positive is convention, never a guarantee.',
      lead: 'A **5.5×2.1mm barrel jack** mates the 5.5mm-outer cylindrical plug with a 2.1mm centre pin used on countless wall adapters and gadget inputs. Dimensionally it sits in JEITA RC-5320A Class 4 territory (voltage class 10.5V < V ≤ 13.5V, rated 13.5V/2A in the Hosiden lineup).',
      how: 'The near-universal convention wires centre pin positive (+) and barrel negative/ground (−), marked with the ⊕—●—⊖ symbol on equipment. But IEC 60130-10 defines only the dimensions for this size (Type A: 5.5mm OD × 2.1mm ID) — no standard guarantees polarity for generic plugs, and centre-negative units exist. Wrong polarity can destroy unprotected equipment: always verify the marking.',
      wiringNote: 'Do NOT assume centre-positive from size alone. EIAJ Type-04 note: the dimensionally matching plug class (CUI PP-015) specifies a 3.3mm insulator ID (+0.2/−0) inside the 5.5mm tip — “3.4mm” appears only in secondary summaries, and the centre contact itself is ø1.0mm on PP-015.',
      pins: [['TIP', 'Centre pin (+ conv.)', 'power', '2.1mm centre pin — positive by convention only (verify marking)', 30, 55], ['SLEEVE', 'Barrel (− conv.)', 'power', '5.5mm outer barrel — ground by convention only', 140, 55]],
      specs: [['Device', 'BARREL 5.5×2.1'], ['Outer', '5.5mm barrel'], ['Centre pin', '2.1mm (mating)'], ['Polarity', 'NOT standardized — verify marking'], ['EIAJ-04 equiv.', '3.3mm insulator ID nominal (PP-015 class)'], ['Standard', 'IEC 60130-10 Type A dimensions']],
      datasheet: { label: 'CUI PP-015 Barrel Plug Datasheet (PDF)', url: 'https://www.sameskydevices.com/product/resource/pp-015.pdf' },
      sim: { behavior: 'none', w: 180, h: 110, controls: [], params: {} } }),

    C({ slug: 'fpc-zif-connector', name: 'FPC/FFC ZIF Connector (Hirose FH12 class)', cat: 'Phones & Computers', aliases: ['fpc connector', 'zif connector', 'flex cable socket', 'ffc connector'],
      voltage: 'Rated 50V AC · 0.5A/contact (Hirose series)', summary: 'The flip-lock flex socket on every display and camera flex: 0.5/1.0mm pitch, top- or bottom-contact, FPC or FFC cable.',
      lead: 'An **FPC/FFC ZIF connector** (Hirose FH12/FH28/FH52 class) clamps a flexible printed circuit or flat flexible cable with zero insertion force: 0.5mm or 1.0mm pitch contact rows in discrete position counts (Hirose examples span 4-80 positions by series), as top-contact, bottom-contact or vertical variants with front-flip, back-flip or one-action actuators.',
      how: 'Ratings on the verified Hirose series are consistent: 0.5A per contact and 50V AC (FH28: 50Vrms), with a 70%-of-rated derating note when current flows through all contacts on FH12/FH28. Most series accept both FPC and FFC cable at 0.3±0.05mm thickness, but exceptions are series-specific (FPC-only FH26/FH36/FH62, FFC-only TF49, shielded-FFC FH48) — always check the series recommended wire type. These ratings are Hirose-verified only; Molex/JAE figures were not retrievable this session.',
      wiringNote: 'Contacts below show a 10-position 0.5mm example row. Real connectors come in discrete counts per series datasheet — positions are consecutive conductors of the mated flex, and the contact side (top/bottom) must match the cable termination side.',
      pins: [['1', 'Contact 1', 'signal', 'Flex conductor 1 (example row)', 32, 51], ['2', 'Contact 2', 'signal', 'Flex conductor 2', 49, 51], ['3', 'Contact 3', 'signal', 'Flex conductor 3', 66, 51], ['4', 'Contact 4', 'signal', 'Flex conductor 4', 83, 51], ['5', 'Contact 5', 'signal', 'Flex conductor 5', 100, 51], ['6', 'Contact 6', 'signal', 'Flex conductor 6', 117, 51], ['7', 'Contact 7', 'signal', 'Flex conductor 7', 134, 51], ['8', 'Contact 8', 'signal', 'Flex conductor 8', 151, 51], ['9', 'Contact 9', 'signal', 'Flex conductor 9', 168, 51], ['10', 'Contact 10', 'signal', 'Flex conductor 10', 185, 51]],
      specs: [['Device', 'FPC ZIF (FH12 CLASS)'], ['Pitch', '0.5mm / 1.0mm (series)'], ['Positions', 'Discrete sets, 4-80 by series (Hirose examples)'], ['Variants', 'Top / bottom contact · vertical'], ['Actuators', 'Front-flip · back-flip · one-action (Hirose)'], ['Rating', '0.5A/contact · 50V AC (Hirose series)'], ['Cable', 'FPC/FFC 0.3±0.05mm (series exceptions apply)']],
      datasheet: { label: 'Hirose FH12 Series — Hirose Electric', url: 'https://www.hirose.com/en/product/series/FH12' },
      sim: { behavior: 'none', w: 220, h: 110, controls: [], params: {} } }),

    C({ slug: 'connector-jst-ph', name: 'JST PH Connector (2.0mm)', cat: 'Phones & Computers', aliases: ['jst ph', 'jst ph series', 'ph wire-to-board connector'],
      voltage: '100V AC/DC · 2A (AWG #24)', summary: 'JST 2.0mm-pitch wire-to-board series with friction lock — the smaller sibling of JST XH.',
      lead: 'The **JST PH series** is a 2.0mm-pitch wire-to-board connector system rated 2A AC/DC (AWG #24) and 100V AC/DC with 800VAC/1min withstand. JST classifies its retention as a friction lock in the product profile — no positive-lock claim appears in JST catalog text for PH.',
      how: 'PH pairs a crimp housing on the wire side with vertical or horizontal board headers; the 2.0mm pitch suits battery leads, fans and small sensor looms where the 2.5mm XH series (3A/250V) is oversized. Housings are built to the circuit count ordered — contacts below show a 2-circuit example arrangement.',
      wiringNote: 'Example 2-circuit arrangement shown. JST catalog wording for retention on both PH and XH is “Friction lock” — do not specify either as a positive-lock part on the basis of diagram “(Lock side)” labels.',
      pins: [['1', 'Contact 1', 'power', 'Circuit 1 contact (2A class)', 58, 57], ['2', 'Contact 2', 'power', 'Circuit 2 contact (2A class)', 118, 57]],
      specs: [['Device', 'JST PH'], ['Pitch', '2.0 mm'], ['Current', '2A AC/DC (AWG #24)'], ['Voltage', '100V AC/DC'], ['Withstand', '800 VAC / 1 min'], ['Lock', 'Friction lock (JST catalog wording)']],
      datasheet: { label: 'JST PH Series Catalog — JST (PDF)', url: 'https://www.jst-mfg.com/product/pdf/eng/ePH.pdf' },
      sim: { behavior: 'none', w: 180, h: 110, controls: [], params: {} } }),

    C({ slug: 'laptop-dell-xps-13-9340', name: 'Dell XPS 13 9340', cat: 'Phones & Computers', aliases: ['xps 13 9340', 'dell xps 13 2024', 'xps 13 core ultra'],
      voltage: 'USB-C PD (either TB4 port) · 3-cell 55Wh 11.55V', summary: 'Dell 2024 flagship: Core Ultra H-series, soldered LPDDR5x, two Thunderbolt 4 ports and nothing else — no jack, no card reader.',
      lead: 'The **Dell XPS 13 9340** (2024) is Dell 13.4in flagship built on Intel Core Ultra 5 125H / Ultra 7 155H / 165H (28W class), with soldered LPDDR5/LPDDR5x onboard memory (8-64GB, no slots), one M.2 slot accepting 2230 or 2280 PCIe Gen4 NVMe, and a 3-cell 55Wh 11.55V battery.',
      how: 'Only two external ports exist — Thunderbolt 4 USB-C with Power Delivery on both sides (charging via either) — with no microSD reader and no 3.5mm jack (a USB-C adapter is required for audio). Display options are 13.4in-class 500-nit QHD+/FHD+ 120Hz panels or a 2.8K OLED 60Hz touch panel. Some retail listings claim a Core Ultra 9 185H option; the Dell manual lists only 125H/155H/165H, so 185H is not claimed for this model.',
      wiringNote: 'Diagram pins are connector groups: the two TB4 ports are the only external connectors and double as charge inputs. Memory is onboard soldered LPDDR5/5x — there are no SO-DIMM slots to mis-seat.',
      pins: [['USBC', '2× TB4 (charge)', 'power', 'Thunderbolt 4 USB-C with PD charging via either port (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', 'Display', 'signal', '13.4in QHD+ / FHD+ 120Hz or 2.8K OLED options (grouped)', 110, 195], ['STORAGE', 'M.2 slot', 'signal', 'M.2 2230 or 2280, PCIe Gen4 NVMe', 150, 195], ['RAM', 'LPDDR5x', 'signal', 'Soldered onboard LPDDR5/5x, 8-64GB (no slots)', 190, 195], ['AUDIO', 'Audio', 'signal', 'No 3.5mm jack — USB-C adapter required (grouped)', 230, 195], ['PORTS', 'Ports', 'signal', 'Only external ports: 2× TB4 (no microSD, HDMI or USB-A)', 270, 195]],
      specs: [['Device', 'XPS 13 9340'], ['CPU', 'Core Ultra 5 125H · Ultra 7 155H/165H'], ['Memory', 'Soldered LPDDR5/5x 8-64GB (no slots)'], ['Storage', 'M.2 2230 or 2280 · PCIe Gen4 NVMe'], ['Battery', '3-cell 55Wh · 11.55V'], ['Display', '13.4in QHD+/FHD+ 120Hz · 2.8K OLED'], ['Ports', '2× Thunderbolt 4 only'], ['Weight', '1.19 kg (OLED) / 1.22 kg min'], ['Dimensions', '295.3 × 199.1 × 14.8-15.3 mm']],
      datasheet: { label: 'Dell XPS 13 9340 Owner Manual — Dell', url: 'https://www.dell.com/support/manuals/en-us/xps-13-9340-laptop/xps-13-9340_owners_manual/' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-dell-xps-13-9340-board', name: 'Dell XPS 13 9340 Motherboard', cat: 'Phones & Computers', aliases: ['xps 13 9340 motherboard', 'xps 13 9340 system board', 'dell xps 9340 board'],
      voltage: 'USB-C PD input · board rails generated on-board', summary: 'The 9340 system board: Core Ultra H CPU, soldered LPDDR5x packages, single M.2 slot (2230 or 2280) and the two TB4 connectors.',
      lead: 'The **XPS 13 9340 motherboard** integrates a Core Ultra 5/7 H-series CPU with onboard LPDDR5/LPDDR5x memory packages (Dell manual: no memory slots, integrated on the system board), one M.2 slot accepting 2230 or 2280 PCIe Gen4 NVMe drives, and connectors for the 55Wh battery and 13.4in panel options.',
      how: 'Because memory is soldered, capacity is fixed at purchase (8GB LPDDR5-6400 up to 64GB LPDDR5x-7467 per Dell supported options). Storage is the one user slot: a 2230 drive (Dell capacities to 512GB) or a 2280 drive (to 4TB) in the same connector.',
      wiringNote: 'Connector groups shown: TB4 charge/data ports, ground, soldered-memory group, M.2 slot, display, battery, fan and audio (no onboard 3.5mm jack connector). Powered in Studio only with USBC wired to another part at 19V+ plus a GND return.',
      pins: [['USBC', '2× TB4', 'power', 'USB-C PD charge + Thunderbolt 4 (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['RAM', 'LPDDR5x', 'signal', 'Soldered onboard memory (no slots)', 92, 209], ['M2', 'M.2 slot', 'signal', '2230 or 2280 PCIe Gen4 NVMe', 126, 209], ['DISPLAY', 'Display', 'signal', '13.4in panel options (grouped)', 160, 209], ['BATT', 'Battery', 'power', '3-cell 55Wh 11.55V connector', 194, 209], ['FAN', 'Fan', 'power', 'Fan header (grouped)', 228, 209], ['AUDIO', 'Audio', 'signal', 'Speakers/mic — no 3.5mm jack (grouped)', 262, 209]],
      specs: [['Device', 'XPS 13 9340 BOARD'], ['CPU option', 'Core Ultra 5 125H / 7 155H / 165H'], ['Memory', 'Soldered LPDDR5/5x 8-64GB'], ['Storage', '1× M.2 (2230 or 2280) Gen4 NVMe'], ['Battery', '3-cell 55Wh · 11.55V']],
      datasheet: { label: 'Dell XPS 13 9340 Owner Manual — Dell', url: 'https://www.dell.com/support/manuals/en-us/xps-13-9340-laptop/xps-13-9340_owners_manual/' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-framework-13', name: 'Framework Laptop 13', cat: 'Phones & Computers', aliases: ['framework laptop 13', 'framework 13', 'framework modular laptop'],
      voltage: 'USB-C charging via Expansion Cards · 55Wh/61Wh swappable', summary: 'The modular 13.5in laptop: swappable mainboards, SO-DIMM slots, four Expansion Card bays and a replaceable battery across generations.',
      lead: 'The **Framework Laptop 13** is the modular 13.5in laptop whose mainboard generations span Intel 11th/12th/13th Gen (DDR4-3200 SO-DIMM) and Ryzen 7040 / Core Ultra Series 1 (DDR5-5600 SO-DIMM): always two SO-DIMM slots, one M.2 2280 NVMe socket, four user-selectable Expansion Card slots and a swappable battery.',
      how: 'The chassis is constant across generations (13.5in 3:2 2256×1504 display, 1.3kg, 15.85 × 296.63 × 228.98mm); generations differ in mainboard CPU, memory generation and battery (55Wh early, 61Wh module from 2023, generation/config dependent). Verification note: frame.work returned 403 at fetch time, so specs come from Wayback snapshots of official Framework pages — and Framework own numbers disagree on later-board memory maximum (“up to 98GB” in spec tables vs 96GB overview = 2×48), so both are reported in the specs below rather than resolved.',
      wiringNote: 'Diagram pins are connector groups: USB-C charge input through the Expansion Card ports, both SO-DIMM slots, the M.2 socket, display and battery module. Mainboard generation decides DDR4 vs DDR5 — the slots are generation-specific.',
      pins: [['DCIN', 'USB-C charge', 'power', 'USB-C charging via Expansion Card ports (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['EXPANSION', '4× Expansion Cards', 'signal', 'USB-C/A, HDMI, DP, Ethernet, microSD, storage cards (grouped)', 110, 195], ['SODIMM', '2× SO-DIMM', 'signal', 'DDR4-3200 (Intel gens) / DDR5-5600 (Ryzen/Ultra) slots (grouped)', 150, 195], ['M2', 'M.2 2280', 'signal', 'Single M.2 2280 NVMe socket', 190, 195], ['DISPLAY', '13.5in 3:2', 'signal', '2256×1504 60Hz standard; 2.8K 120Hz option on later configs (grouped)', 230, 195], ['BATT', 'Battery', 'power', '55Wh or 61Wh swappable module (generation-dependent)', 270, 195]],
      specs: [['Device', 'FRAMEWORK LAPTOP 13'], ['CPU gens', 'Intel 11th-13th · Ryzen 7040 · Core Ultra S1'], ['Memory', '2× SO-DIMM (DDR4/ DDR5 by gen); 64GB stated early, 96GB overview later (98GB in some tables)'], ['Storage', '1× M.2 2280 NVMe'], ['Battery', '55Wh / 61Wh swappable'], ['Display', '13.5in 3:2 2256×1504 (2.8K option later)'], ['Ports', '4× Expansion Cards + 3.5mm combo'], ['Weight', '1.3 kg'], ['Dimensions', '296.63 × 228.98 × 15.85 mm']],
      datasheet: { label: 'Framework Laptop 13 — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250219013038id_/https://frame.work/laptop13' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-framework-13-board', name: 'Framework Laptop 13 Mainboard', cat: 'Phones & Computers', aliases: ['framework 13 mainboard', 'framework laptop mainboard', 'framework board'],
      voltage: 'USB-C input · board rails generated on-board', summary: 'The swappable Framework mainboard: generation-specific CPU + twin SO-DIMM sockets, single M.2 2280 socket and four Expansion Card interconnects.',
      lead: 'The **Framework Laptop 13 mainboard** is the replaceable computer core of the machine: a generation-specific CPU (Intel 11th-13th Gen on DDR4, Ryzen 7040 / Core Ultra on DDR5), two SO-DIMM sockets, one M.2 2280 NVMe socket, and interconnects for the four Expansion Card slots, display, battery, ports and fan.',
      how: 'Generations are not interchangeable: DDR4 boards (Intel 11th-13th) and DDR5 boards (Ryzen 7040, Core Ultra Series 1) use different memory, and battery fit is 55Wh or 61Wh by generation/configuration. Official maximum-memory figures conflict between Framework table text (up to 98GB) and overview (96GB = 2×48) — this entry repeats both claims with their sources rather than picking one.',
      wiringNote: 'Connector groups shown: charge input, both SO-DIMM sockets, M.2 socket, Expansion Card interconnects, battery and fan. Powered in Studio only with DCIN wired to another part at 19V+ plus a GND return.',
      pins: [['DCIN', 'USB-C in', 'power', 'Charging input via Expansion Card ports (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['SODIMM1', 'SO-DIMM A', 'signal', 'DDR4 (Intel gens) / DDR5 (Ryzen/Ultra) socket A', 92, 209], ['SODIMM2', 'SO-DIMM B', 'signal', 'Socket B (official max figures conflict — see specs)', 126, 209], ['M2', 'M.2 2280', 'signal', 'Single NVMe socket', 160, 209], ['EXPANSION', 'Expansion Cards', 'signal', '4× card interconnects (grouped)', 194, 209], ['BATT', 'Battery', 'power', '55/61Wh module connector', 228, 209], ['FAN', 'Fan', 'power', 'CPU fan header (grouped)', 262, 209]],
      specs: [['Device', 'FW13 MAINBOARD'], ['CPU gens', 'Intel 11th-13th (DDR4) · Ryzen 7040 / Ultra S1 (DDR5)'], ['Memory', '2× SO-DIMM; 64GB early stated max, 96GB overview / 98GB tables later'], ['Storage', '1× M.2 2280 NVMe'], ['Battery', '55Wh / 61Wh by generation']],
      datasheet: { label: 'Framework Laptop Comparison — official (Wayback)', url: 'https://web.archive.org/web/20231129120415id_/https://frame.work/laptop-comparison' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-framework-16', name: 'Framework Laptop 16', cat: 'Phones & Computers', aliases: ['framework laptop 16', 'framework 16', 'framework gaming laptop'],
      voltage: 'USB-C charging either side (to 240W) · 85Wh', summary: 'Modular 16in gaming laptop: Ryzen HS mainboard, twin M.2 slots, six Expansion Cards and an optional RX 7700S graphics bay.',
      lead: 'The **Framework Laptop 16** pairs Ryzen 7 7840HS / Ryzen 9 7940HS mainboards (2× DDR5 SO-DIMM, primary M.2 2280 + secondary M.2 2230 storage) with a 16in 165Hz display, six user-selectable Expansion Card slots, an 85Wh battery and a rear PCIe x8 Expansion Bay.',
      how: 'The bay takes either the Graphics Module — Radeon RX 7700S, 8GB GDDR6, 100W TGP, with its own fans — or a slimmer iGPU-only Shell, which is also why weight/dimensions differ (2.1kg shell vs 2.4kg with graphics module). Official figures conflict: the overview claims 64GB max memory and “10TB” storage, while the spec table lists 96GB (2×48) and drives summing to 6TB; both claims are reported in the specs. Live frame.work was 403 at fetch time — specs are from Wayback official snapshots.',
      wiringNote: 'Diagram pins are connector groups: USB-C charge inputs, six Expansion Card slots, both SO-DIMM sockets, both M.2 sockets, display and the Expansion Bay link. The bay is a PCIe x8 mechanical/electrical interface, not a fixed GPU.',
      pins: [['DCIN', 'USB-C charge', 'power', 'USB-C charging either side, to 240W', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['EXPANSION', '6× Expansion Cards', 'signal', 'USB-C/A, HDMI, DP, Ethernet, microSD, storage, audio (grouped)', 110, 195], ['SODIMM', '2× DDR5 SO-DIMM', 'signal', 'DDR5-5600 slots (grouped)', 150, 195], ['M2', '2× M.2', 'signal', 'Primary 2280 + secondary 2230 NVMe (grouped)', 190, 195], ['DISPLAY', '16in 165Hz', 'signal', '16in 16:10 2560×1600 matte, 165Hz VRR (grouped)', 230, 195], ['BAY', 'Expansion Bay', 'power', 'PCIe x8 bay: RX 7700S Graphics Module or Shell (grouped)', 270, 195]],
      specs: [['Device', 'FRAMEWORK LAPTOP 16'], ['CPU', 'Ryzen 7 7840HS · Ryzen 9 7940HS'], ['Memory', '2× DDR5 SO-DIMM (64GB overview / 96GB spec-table — conflict)'], ['Storage', 'M.2 2280 + M.2 2230 (overview 10TB claim vs 6TB listed)'], ['Battery', '85Wh · 15.48V nominal (4S1P)'], ['Display', '16in 2560×1600 165Hz · 500 nit · 100% DCI-P3'], ['Expansion Bay', 'RX 7700S 8GB GDDR6 100W or iGPU Shell'], ['Weight', '2.1 kg (Shell) / 2.4 kg (Graphics Module)'], ['Dimensions', '356.58 × 270.00 × 17.95 mm (Shell)']],
      datasheet: { label: 'Framework Laptop 16 — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250824235320id_/https://frame.work/laptop16' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-framework-16-board', name: 'Framework Laptop 16 Mainboard', cat: 'Phones & Computers', aliases: ['framework 16 mainboard', 'framework laptop 16 board', 'framework 16 motherboard'],
      voltage: 'USB-C input · board rails generated on-board', summary: 'The Laptop 16 mainboard: Ryzen HS CPU, twin DDR5 SO-DIMM, dual M.2 sockets and the PCIe x8 Expansion Bay interconnect.',
      lead: 'The **Framework Laptop 16 mainboard** carries a Ryzen 7 7840HS or Ryzen 9 7940HS, two DDR5-5600 SO-DIMM sockets, primary M.2 2280 and secondary M.2 2230 storage sockets, six Expansion Card interconnects and the PCIe x8 rear-bay link for the Graphics Module or Shell.',
      how: 'Graphics is modular at the bay, not the mainboard: with the Shell fitted the machine is iGPU-only (Radeon 780M on the HS die); the RX 7700S Graphics Module adds its own GPU, memory and fans behind the bay connector. Memory-maximum figures conflict in Framework own docs (64GB overview vs 96GB spec table) — reported, not resolved, in specs.',
      wiringNote: 'Connector groups shown: charge inputs, both SO-DIMM sockets, both M.2 sockets, Expansion Bay link, battery and fan. Powered in Studio only with DCIN wired to another part at 19V+ plus a GND return.',
      pins: [['DCIN', 'USB-C in', 'power', 'Charging input either side (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['SODIMM1', 'SO-DIMM A', 'signal', 'DDR5-5600 socket A', 92, 209], ['SODIMM2', 'SO-DIMM B', 'signal', 'DDR5-5600 socket B (max figure conflict — see specs)', 126, 209], ['M2A', 'M.2 2280', 'signal', 'Primary NVMe socket', 160, 209], ['M2B', 'M.2 2230', 'signal', 'Secondary NVMe socket', 194, 209], ['BAY', 'Expansion Bay', 'signal', 'PCIe x8 bay link (grouped)', 228, 209], ['BATT', 'Battery', 'power', '85Wh pack connector', 262, 209]],
      specs: [['Device', 'FW16 MAINBOARD'], ['CPU', 'Ryzen 7 7840HS / 9 7940HS'], ['Memory', '2× DDR5 SO-DIMM (64GB overview / 96GB table conflict)'], ['Storage', 'M.2 2280 + M.2 2230'], ['Bay', 'PCIe x8 Graphics Module / Shell']],
      datasheet: { label: 'Framework Laptop 16 — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250824235320id_/https://frame.work/laptop16' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-thinkpad-x1-carbon-g11', name: 'Lenovo ThinkPad X1 Carbon Gen 11', cat: 'Phones & Computers', aliases: ['x1 carbon gen 11', 'thinkpad x1 carbon g11', 'x1 carbon 2023'],
      voltage: 'USB-C PD (TB4) · 57Wh battery', summary: 'Lenovo 14in premium ultrabook: 13th-gen Intel, soldered LPDDR5x to 64GB, single M.2 2280 Gen4 slot, 57Wh Rapid Charge battery.',
      lead: 'The **ThinkPad X1 Carbon Gen 11** (PSREF December 2023) is Lenovo 14in premium business laptop: 13th-generation Intel Core i5/i7 U- and P-series with Iris Xe, soldered LPDDR5/x memory (16/32/64GB — no slots, not upgradable), one M.2 2280 PCIe 4.0 ×4 slot to 2TB, and a 57Wh battery with Rapid Charge on a 65W adapter.',
      how: 'Ports: 2× Thunderbolt 4 / USB4 40Gbps (PD 3.0, DP 1.4a), 2× USB-A 3.2 Gen1 (one Always On), HDMI 2.1 (4K60) and a 3.5mm combo jack, with optional Nano-SIM on WWAN models. PSREF lists the i5-1340P and i7-1360P as special-bid only; an i5-1350P appears only in footnotes with no spec row, so it is not listed as a standard option here. Starting weight is 1.12kg (build-dependent); depth is 14.96mm with the 720p camera and 15.36mm with other cameras.',
      wiringNote: 'Diagram pins are connector groups: TB4 charge/data ports, display, the single M.2 slot, soldered-memory group, remaining ports and battery. There are no memory slots on this board.',
      pins: [['USBC', '2× TB4 (charge)', 'power', 'Thunderbolt 4 / USB4 with PD 3.0 charging (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '14in 16:10', 'signal', 'WUXGA IPS options or 2.8K OLED (grouped)', 110, 195], ['STORAGE', 'M.2 2280', 'signal', 'Single M.2 2280 PCIe 4.0 ×4 slot, to 2TB', 150, 195], ['RAM', 'LPDDR5x', 'signal', 'Soldered LPDDR5/x 16/32/64GB (no slots, not upgradable)', 190, 195], ['PORTS', 'Ports', 'signal', '2× TB4 · 2× USB-A · HDMI 2.1 · 3.5mm combo (grouped)', 230, 195], ['BATT', '57Wh battery', 'power', '57Wh pack, Rapid Charge to 80% in 1h on 65W', 270, 195]],
      specs: [['Device', 'X1 CARBON GEN 11'], ['CPU', '13th-gen Core i5/i7 U/P-series (Iris Xe)'], ['Memory', 'Soldered LPDDR5/x 16/32/64GB'], ['Storage', '1× M.2 2280 PCIe 4.0 ×4 (to 2TB)'], ['Battery', '57Wh · Rapid Charge 65W'], ['Display', '14in WUXGA IPS / 2.8K OLED options'], ['Ports', '2× TB4 · 2× USB-A · HDMI 2.1 · 3.5mm'], ['Weight', 'Starting at 1.12 kg'], ['Dimensions', '315.6 × 222.5 × 14.96-15.36 mm']],
      datasheet: { label: 'ThinkPad X1 Carbon Gen 11 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_X1_Carbon_Gen_11/ThinkPad_X1_Carbon_Gen_11_Spec.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-thinkpad-x1-carbon-g11-board', name: 'ThinkPad X1 Carbon Gen 11 Motherboard', cat: 'Phones & Computers', aliases: ['x1 carbon g11 motherboard', 'x1 carbon gen 11 board', 'x1 carbon system board'],
      voltage: 'USB-C PD input · board rails generated on-board', summary: 'The X1 Carbon G11 system board: 13th-gen Intel CPU, soldered LPDDR5x packages, single M.2 2280 Gen4 slot and 57Wh battery connector.',
      lead: 'The **X1 Carbon Gen 11 motherboard** integrates a 13th-generation Intel Core U/P-series CPU with soldered LPDDR5/x packages (16/32/64GB per PSREF; no slots, not upgradable), a single M.2 2280 PCIe 4.0 ×4 storage slot (to 2TB), and connectors for the 57Wh battery and 14in display options.',
      how: 'Effective memory speed is capacity-dependent in PSREF (16GB at 6400, 32/64GB at 6000; 64GB is LPDDR5x silicon down-clocked). Special-bid CPUs (i5-1340P, i7-1360P) exist in PSREF footnotes only — standard options are the table CPUs. There is exactly one storage slot; no second M.2 or SATA bay exists on this board.',
      wiringNote: 'Connector groups shown: TB4 charge ports, ground, soldered-memory group, M.2 slot, display, battery, fan and fixed ports. Powered in Studio only with USBC wired to another part at 19V+ plus a GND return.',
      pins: [['USBC', '2× TB4', 'power', 'USB-C PD charge + Thunderbolt 4 (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['RAM', 'LPDDR5x', 'signal', 'Soldered LPDDR5/x 16-64GB (no slots)', 92, 209], ['M2', 'M.2 2280', 'signal', 'PCIe 4.0 ×4 NVMe slot, to 2TB', 126, 209], ['DISPLAY', 'Display', 'signal', '14in WUXGA / 2.8K OLED options (grouped)', 160, 209], ['BATT', 'Battery', 'power', '57Wh pack connector', 194, 209], ['FAN', 'Fan', 'power', 'Fan header (grouped)', 228, 209], ['PORTS', 'Ports', 'signal', 'USB-A / HDMI 2.1 / combo jack (grouped)', 262, 209]],
      specs: [['Device', 'X1 CARBON G11 BOARD'], ['CPU option', '13th-gen Core i5/i7 U/P-series'], ['Memory', 'Soldered LPDDR5/x 16-64GB'], ['Storage', '1× M.2 2280 PCIe 4.0 ×4 (to 2TB)'], ['Battery', '57Wh']],
      datasheet: { label: 'ThinkPad X1 Carbon Gen 11 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_X1_Carbon_Gen_11/ThinkPad_X1_Carbon_Gen_11_Spec.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'cooler-hyper-212-evo', name: 'Cooler Master Hyper 212 EVO', cat: 'Phones & Computers', aliases: ['hyper 212 evo', 'hyper212', 'cpu air cooler tower'],
      voltage: 'Fan: +12V 4-pin PWM header', summary: 'The budget tower that cooled a decade of builds: four direct-contact heatpipes behind one 120mm PWM fan.',
      lead: 'The **Cooler Master Hyper 212 EVO** (RR-212E-20PK-R1/R2) is the archetypal budget tower cooler: four Ø6mm direct-contact heatpipes, an aluminium fin stack (120 × 80 × 159mm overall) and a 120×120×25mm fan spinning 600-2000 RPM under PWM control.',
      how: 'Cooler Master lists support for LGA2066/2011-v3/2011/1366/1200/1156/1155/1151/1150 and AM4/AM3+/AM3/AM2+/AM2/FM2+/FM2/FM1. Notably absent from the CM spec table: LGA1700 and AM5 — out-of-box support for current sockets depends on the bracket revision in the box, so it is not claimed here. CM publishes no TDP rating for this cooler, so none is listed.',
      wiringNote: 'Pins below are the fan header only (the heatsink itself is passive): 1 GND black, 2 +12V yellow, 3 tach green, 4 PWM blue per the Intel 4-wire fan spec — see the 120mm PWM case fan entry for header behaviour.',
      pins: [['FGND', 'GND (black)', 'power', 'Fan ground (header pin 1)', 26, 186], ['P12V', '+12V (yellow)', 'power', 'Fan +12V feed (header pin 2)', 60, 186], ['TACH', 'TACH (green)', 'signal', 'Tachometer output (header pin 3)', 94, 186], ['PWM', 'PWM (blue)', 'digital', 'PWM speed control ~25kHz (header pin 4)', 128, 186]],
      specs: [['Device', 'HYPER 212 EVO'], ['Model', 'RR-212E-20PK-R1/R2'], ['Heatpipes', '4 × Ø6mm direct-contact'], ['Fan', '120 × 120 × 25mm · 600-2000 RPM PWM'], ['Overall', '120 × 80 × 159 mm'], ['Sockets (CM-listed)', 'LGA1200/115x/1366/2011(-v3)/2066 · AM4/AM3(+)/AM2(+)/FM1/FM2(+)'], ['Not CM-listed', 'LGA1700 · AM5 (bracket-revision dependent)'], ['TDP', 'Not published by Cooler Master']],
      datasheet: { label: 'Cooler Master Hyper 212 EVO — archived manufacturer page', url: 'https://web.archive.org/web/20240604152415/https://www.coolermaster.com/en-global/products/hyper-212-evo/' },
      sim: { behavior: 'none', w: 190, h: 200, controls: [], params: {} } }),

    C({ slug: 'laptop-framework-12', name: 'Framework Laptop 12', cat: 'Phones & Computers', aliases: ['framework laptop 12', 'framework 12', 'framework convertible'],
      voltage: 'USB-C charging via Expansion Card · 50Wh battery', summary: 'Framework convertible 12.2in machine: 13th-gen Intel, single DDR5 SO-DIMM, M.2 2230 slot, four hot-swap Expansion Cards and a touchscreen hinge.',
      lead: 'The **Framework Laptop 12** (2025) is Framework convertible 12.2in entry machine: 13th-generation Intel Core i3-1315U or i5-1334U (no i7 option), a single DDR5 SO-DIMM slot (to 48GB at DDR5-5200; Framework-branded 5600 modules downclock), one M.2 2230 NVMe slot (officially to 2TB), four hot-swappable Expansion Card slots and a fixed 3.5mm combo jack.',
      how: 'The display is a 12.2in 1920×1200 60Hz touchscreen (>400 nit, DC dimming) with MPP 2.0 / USI 2.0 stylus support on a 360° hinge. Charging is via a USB-C Expansion Card in any slot — there are no fixed USB ports. Verification flags: the 50Wh battery figure appears only on the official specs page (single source; the launch blog and configurator do not state Wh), and exact first-shipment dates are unofficial beyond “pre-orders April 2025, shipments mid-2025”.',
      wiringNote: 'Diagram pins are connector groups: charge input through the Expansion Card slots, the single SO-DIMM, M.2 2230 socket, display and battery module. Unlike Laptop 13/16 there is exactly one memory slot.',
      pins: [['DCIN', 'USB-C charge', 'power', 'Charges via a USB-C Expansion Card in any slot (USB-PD, DP Alt Mode)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['EXPANSION', '4× Expansion Cards', 'signal', 'Hot-swappable USB-C/A, HDMI, DP, Ethernet, microSD/SD, storage (grouped)', 110, 195], ['SODIMM', '1× SO-DIMM', 'signal', 'Single DDR5 slot, to 48GB at DDR5-5200', 150, 195], ['M2', 'M.2 2230', 'signal', 'Single M.2 2230 NVMe slot, officially to 2TB', 190, 195], ['DISPLAY', '12.2in touch', 'signal', '12.2in 1920×1200 60Hz touchscreen, stylus + 360° hinge (grouped)', 230, 195], ['BATT', '50Wh battery', 'power', '50Wh pack (single official source — see specs)', 270, 195]],
      specs: [['Device', 'FRAMEWORK LAPTOP 12'], ['CPU', 'Core i3-1315U / i5-1334U (13th gen, no i7)'], ['Memory', '1× DDR5 SO-DIMM to 48GB @5200'], ['Storage', '1× M.2 2230 NVMe (officially to 2TB)'], ['Battery', '50Wh — single official source (flagged)'], ['Display', '12.2in 1920×1200 touch 60Hz · stylus'], ['Ports', '4× Expansion Cards + fixed 3.5mm combo'], ['Weight', '1.3 kg'], ['Dimensions', '287.00 × 213.88 × 18.45 mm (axis order inferred)']],
      datasheet: { label: 'Framework Laptop 12 — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250531070807/https://frame.work/laptop12' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-framework-12-board', name: 'Framework Laptop 12 Mainboard', cat: 'Phones & Computers', aliases: ['framework 12 mainboard', 'framework laptop 12 board', 'framework 12 motherboard'],
      voltage: 'USB-C input · board rails generated on-board', summary: 'The Laptop 12 mainboard: 13th-gen Intel CPU, a single DDR5 SO-DIMM socket, M.2 2230 socket and four Expansion Card interconnects.',
      lead: 'The **Framework Laptop 12 mainboard** carries a 13th-generation Intel Core i3-1315U or i5-1334U, exactly one DDR5 SO-DIMM socket (to 48GB running at DDR5-5200), one M.2 2230 NVMe socket (officially to 2TB), and interconnects for the four hot-swappable Expansion Card slots and the 12.2in touchscreen display.',
      how: 'This is the entry-level Framework board: one memory slot and the short 2230 storage format, neither expandable to the Laptop 13 pattern. The 50Wh battery figure is single-source on the official specs page and is flagged as such on both entries — treat it as the best available official number, not a corroborated one.',
      wiringNote: 'Connector groups shown: charge input, the single SO-DIMM socket, Expansion Card interconnects, M.2 2230 socket, display, battery and fan. Powered in Studio only with DCIN wired to another part at 19V+ plus a GND return.',
      pins: [['DCIN', 'USB-C in', 'power', 'Charging input via Expansion Card slot (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['SODIMM', '1× SO-DIMM', 'signal', 'Single DDR5 socket, to 48GB @5200', 92, 209], ['EXPANSION', 'Expansion Cards', 'signal', '4× hot-swap interconnects (grouped)', 126, 209], ['M2', 'M.2 2230', 'signal', 'Single NVMe socket (officially to 2TB)', 160, 209], ['DISPLAY', 'Display', 'signal', '12.2in touchscreen (grouped)', 194, 209], ['BATT', 'Battery', 'power', '50Wh connector (single-source figure)', 228, 209], ['FAN', 'Fan', 'power', 'Fan header (grouped)', 262, 209]],
      specs: [['Device', 'FW12 MAINBOARD'], ['CPU', 'Core i3-1315U / i5-1334U'], ['Memory', '1× DDR5 SO-DIMM to 48GB @5200'], ['Storage', '1× M.2 2230 NVMe (officially to 2TB)'], ['Battery', '50Wh (single official source)']],
      datasheet: { label: 'Framework Laptop 12 — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250531070807/https://frame.work/laptop12' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-zephyrus-g14-2024', name: 'ASUS ROG Zephyrus G14 (2024)', cat: 'Phones & Computers', aliases: ['zephyrus g14 2024', 'rog zephyrus g14', 'ga403'],
      voltage: '180W Slim Power barrel or 100W USB-C PD · 73Wh', summary: 'AMD’s 14in OLED gaming ultrabook: Ryzen 9 8945HS + 90W RTX Laptop GPU, soldered LPDDR5X, 73Wh battery at 1.5kg.',
      lead: 'The **ROG Zephyrus G14 (2024, GA403)** pairs a Ryzen 9 8945HS (8c/16t, to 5.2GHz, XDNA NPU) — the only CPU on the fetched global/US spec pages ⚠ — with RTX 4050/4060/4070 Laptop GPUs at 90W (65W + 25W Dynamic Boost), soldered LPDDR5X-6400 (16GB US / 32GB global configs), one M.2 PCIe 4.0 slot and a 73Wh 4S1P battery.',
      how: 'Display is a 14in Nebula OLED (2880×1800, 120Hz, 0.2ms, 500 nits, 100% DCI-P3). Ports: HDMI 2.1, USB4 Type-C (DP/PD to 40Gbps), USB 3.2 Gen2 Type-C (DP, 10Gbps), 2× USB-A, microSD UHS-II and a 3.5mm combo jack; power via 180W Slim Power barrel or 100W USB-C adapter. ⚠ M.2 slot length is not stated on fetched pages (only “single-sided SSDs only” due to nearby components) — no 2280 claim is made. RAM/SSD capacities vary by region; the US spec extraction omits HDMI while global pages list it (global used).',
      wiringNote: 'Diagram pins are connector groups: barrel + USB-C charge inputs, ground, display, soldered memory, M.2 slot and battery. Powered in Studio via the USB-C PD group (USBC) at 19V+ with a GND return.',
      pins: [['BARREL', 'Slim Power jack', 'power', '180W barrel adapter input (grouped; voltage not stated on fetched pages)', 30, 195], ['USBC', 'USB4 + USB-C', 'power', 'USB4 Type-C PD (to 40Gbps) + USB-C 10Gbps DP (grouped)', 70, 195], ['GND', 'GND', 'power', 'Ground return', 110, 195], ['DISPLAY', '14in OLED', 'signal', '2880×1800 120Hz OLED Nebula (grouped)', 150, 195], ['RAM', 'LPDDR5X', 'signal', 'Soldered LPDDR5X-6400 onboard (16/32GB by region)', 190, 195], ['STORAGE', 'M.2 slot', 'signal', '1× M.2 PCIe 4.0 NVMe (length not stated ⚠; single-sided only)', 230, 195], ['BATT', '73Wh battery', 'power', '73Wh 4S1P pack connector', 270, 195]],
      specs: [['Device', 'ZEPHYRUS G14 2024'], ['CPU', 'Ryzen 9 8945HS (only CPU on fetched pages ⚠)'], ['GPU', 'RTX 4050/4060/4070 Laptop · 90W'], ['Memory', 'Soldered LPDDR5X-6400 16/32GB (region)'], ['Storage', '1× M.2 PCIe 4.0 (length unstated ⚠)'], ['Battery', '73Wh · 4S1P 4-cell'], ['Display', '14in 2880×1800 OLED 120Hz'], ['Ports', 'HDMI 2.1 · USB4 · USB-C · 2× USB-A · microSD · 3.5mm'], ['Weight', '1.50 kg'], ['Dimensions', '310 × 220 × 15.9-16.3 mm']],
      datasheet: { label: 'ROG Zephyrus G14 (2024) Tech Specs — ASUS ROG', url: 'https://rog.asus.com/laptops/rog-zephyrus/rog-zephyrus-g14-2024/spec/' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-zephyrus-g14-2024-board', name: 'ASUS ROG Zephyrus G14 (2024) Motherboard', cat: 'Phones & Computers', aliases: ['zephyrus g14 motherboard', 'ga403 board', 'zephyrus g14 mainboard'],
      voltage: 'Barrel/USB-C PD input · board rails generated on-board', summary: 'The GA403 mainboard: Ryzen 9 8945HS, soldered LPDDR5X packages, single M.2 slot and 90W RTX Laptop GPU group.',
      lead: 'The **Zephyrus G14 (2024) motherboard** integrates a Ryzen 9 8945HS with soldered LPDDR5X-6400 memory (dual-channel, max = fitted capacity, no expansion), one M.2 PCIe 4.0 slot (single-sided drives only per ASUS), and the 90W RTX Laptop GPU group (4050/4060/4070 by SKU).',
      how: '⚠ M.2 length is not stated on fetched ASUS spec pages, so no 2280 claim is made for the slot. CPU breadth beyond 8945HS (later/regional refreshes) is unverifiable from the fetched global/US pages. Battery is a 73Wh 4S1P 4-cell pack.',
      wiringNote: 'Connector groups shown: Slim Power barrel, USB-C charge/data, ground, soldered memory, M.2 slot, GPU group, battery and display. Powered in Studio via USBC at 19V+ with a GND return.',
      pins: [['BARREL', 'Slim Power', 'power', '180W barrel jack (grouped)', 24, 209], ['USBC', 'USB4/USB-C', 'power', 'USB4 PD + USB-C DP charge inputs (grouped)', 58, 209], ['GND', 'GND', 'power', 'Board ground', 92, 209], ['RAM', 'LPDDR5X', 'signal', 'Soldered onboard LPDDR5X-6400', 126, 209], ['M2', 'M.2 slot', 'signal', 'PCIe 4.0 NVMe (length unstated ⚠)', 160, 209], ['GPU', 'RTX Laptop GPU', 'signal', '90W RTX 4050-4070 (grouped)', 194, 209], ['BATT', 'Battery', 'power', '73Wh 4S1P connector', 228, 209], ['DISPLAY', 'Display', 'signal', '14in OLED panel (grouped)', 262, 209]],
      specs: [['Device', 'GA403 BOARD'], ['CPU', 'Ryzen 9 8945HS (fetched pages)'], ['Memory', 'Soldered LPDDR5X-6400 (max = fitted)'], ['Storage', '1× M.2 PCIe 4.0 (single-sided only)'], ['Battery', '73Wh · 4S1P']],
      datasheet: { label: 'ROG Zephyrus G14 (2024) Tech Specs — ASUS ROG', url: 'https://rog.asus.com/laptops/rog-zephyrus/rog-zephyrus-g14-2024/spec/' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-dell-xps-14-9440', name: 'Dell XPS 14 9440', cat: 'Phones & Computers', aliases: ['xps 14 9440', 'dell xps 14 2024', 'xps 14 core ultra'],
      voltage: 'USB-C PD via any TB4 · 6-cell 70Wh 11.70V', summary: 'Dell 14.5in flagship: Core Ultra 7 H-series, soldered LPDDR5X to 64GB, 3× Thunderbolt 4, 70Wh battery.',
      lead: 'The **Dell XPS 14 9440** (2024) is Dell 14.5in flagship built on Intel Core Ultra 7 155H or 165H only (16 cores 6P+8E+2LP-E / 22 threads, 28W, 24MB cache per the Dell manual), with soldered onboard LPDDR5X (16-64GB, not upgradeable), one M.2 slot (2230 or 2280 PCIe Gen4) and a 6-cell 70Wh 11.70V battery.',
      how: 'Ports: 3× Thunderbolt 4 USB-C (PD + DP, charging via any), microSD v6.0 slot and a headset combo jack (⚠ the manual audio table omits the jack — it is verified in the External Ports table). Display options are a 14.5in 3.2K OLED touch (48-120Hz, 400 nits) or FHD+ IPS non-touch (500 nits). ⚠ The manual panel table contains a diagonal/height-width typo — resolutions/brightness above are as printed. Retail SKUs beyond the manual two CPUs are unverifiable from live Dell pages (discontinued).',
      wiringNote: 'Diagram pins are connector groups: the three TB4 ports double as charge inputs; memory is soldered onboard with no slots exists.',
      pins: [['USBC', '3× TB4 (charge)', 'power', 'Thunderbolt 4 USB-C with PD charging via any port (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '14.5in options', 'signal', '3.2K OLED touch or FHD+ IPS (grouped)', 110, 195], ['STORAGE', 'M.2 slot', 'signal', '2230 or 2280 PCIe Gen4 NVMe (single slot)', 150, 195], ['RAM', 'LPDDR5X', 'signal', 'Soldered onboard LPDDR5X 16-64GB (no slots)', 190, 195], ['PORTS', 'Ports', 'signal', '3× TB4 · microSD v6.0 · headset combo jack (grouped)', 230, 195], ['BATT', '70Wh battery', 'power', '6-cell 70Wh 11.70V pack connector', 270, 195]],
      specs: [['Device', 'XPS 14 9440'], ['CPU', 'Core Ultra 7 155H / 165H (manual options only)'], ['Memory', 'Soldered LPDDR5X 16-64GB (no slots)'], ['Storage', 'M.2 2230 or 2280 · PCIe Gen4 NVMe'], ['Battery', '6-cell 70Wh · 11.70V'], ['Display', '14.5in 3.2K OLED touch / FHD+ IPS'], ['Ports', '3× TB4 · microSD · headset jack'], ['Weight', '1.68-1.80 kg'], ['Dimensions', '320 × 215.98 × 6.70-18.03 mm']],
      datasheet: { label: 'Dell XPS 14 9440 Owner Manual — Dell', url: 'https://www.dell.com/support/manuals/en-us/xps-14-9440-laptop/xps-14-9440-owners-manual/processor?guid=guid-d2665eb7-d594-4e42-9f85-a04f7221818e&lang=en-us' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-dell-xps-14-9440-board', name: 'Dell XPS 14 9440 Motherboard', cat: 'Phones & Computers', aliases: ['xps 14 9440 motherboard', 'xps 14 system board', 'dell xps 14 board'],
      voltage: 'USB-C PD input · board rails generated on-board', summary: 'The 9440 system board: Core Ultra 7 H CPU, soldered LPDDR5X packages, single 2230-or-2280 M.2 slot and 70Wh battery connector.',
      lead: 'The **XPS 14 9440 motherboard** integrates a Core Ultra 7 155H/165H with onboard LPDDR5X memory (16GB min, 64GB max; 6400MT/s iGPU configs, 7467MT/s dGPU configs per Dell manual), one M.2 slot accepting 2230 (to 1TB) or 2280 (to 4TB) PCIe Gen4 NVMe, and connectors for the 70Wh battery and 14.5in display options.',
      how: 'Memory is integrated and not upgradeable — capacity is fixed at purchase. Storage is the single user slot. ⚠ Manual display-table geometry labels contain a typo (diagonal listed in mm); resolutions/connections here follow the manual printed values for panels/ports only.',
      wiringNote: 'Connector groups shown: TB4 charge/data ports, ground, soldered-memory group, M.2 slot, display, battery, fan and microSD/jack group. Powered in Studio only with USBC wired to another part at 19V+ plus a GND return.',
      pins: [['USBC', '3× TB4', 'power', 'USB-C PD charge + Thunderbolt 4 (grouped)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['RAM', 'LPDDR5X', 'signal', 'Soldered onboard LPDDR5X 16-64GB (no slots)', 92, 209], ['M2', 'M.2 slot', 'signal', '2230 or 2280 PCIe Gen4 NVMe', 126, 209], ['DISPLAY', 'Display', 'signal', '14.5in OLED/IPS options (grouped)', 160, 209], ['BATT', 'Battery', 'power', '6-cell 70Wh 11.70V connector', 194, 209], ['FAN', 'Fan', 'power', 'Fan header (grouped)', 228, 209], ['PORTS', 'Ports', 'signal', 'microSD v6.0 + headset jack (grouped)', 262, 209]],
      specs: [['Device', 'XPS 14 9440 BOARD'], ['CPU option', 'Core Ultra 7 155H / 165H'], ['Memory', 'Soldered LPDDR5X 16-64GB'], ['Storage', '1× M.2 (2230 or 2280) Gen4 NVMe'], ['Battery', '6-cell 70Wh · 11.70V']],
      datasheet: { label: 'Dell XPS 14 9440 Owner Manual — Dell', url: 'https://www.dell.com/support/manuals/en-us/xps-14-9440-laptop/xps-14-9440-owners-manual/memory?guid=guid-05867936-5f4f-49a0-aba0-bdb592fd6959&lang=en-us' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'desktop-framework-desktop', name: 'Framework Desktop (2025)', cat: 'Phones & Computers', aliases: ['framework desktop', 'framework mini pc', 'framework strix halo desktop'],
      voltage: 'AC 100-240V via 400W FlexATX PSU (IEC C14)', summary: 'Framework compact desktop: soldered Ryzen AI Max (395/385), 2× M.2 2280, front Expansion Cards and a 400W FlexATX PSU in a slatted cube.',
      lead: 'The **Framework Desktop** (2025) is a compact desktop built on soldered Ryzen AI Max silicon: AI Max+ 395 (16c/32t, 64MB L3, Radeon 8060S 40CU) with 64/128GB LPDDR5x-8000, or AI Max 385 (8c/16t, 32MB L3, Radeon 8050S 32CU) with 32GB — memory tied to CPU choice, max 128GB, non-upgradeable.',
      how: 'Storage is 2× M.2 2280 PCIe 4.0 x4 (to 8TB each per launch specs; no 2230 listed ⚠). Front: 2× user-selectable Expansion Card slots (USB 3.2 Gen2 interface; plug type depends on card). Rear: HDMI 2.1, 2× DP 2.1, 2× USB4 USB-C, 5GbE RJ45, 2× USB-A, 3.5mm combo — up to 4 displays. Power is a semi-custom 400W FlexATX PSU (ATX 3.0, IEC C14). ⚠ Exact first-shipment date is unverified (“early Q3 2025” promised; Oct 2025 post implies staggered fulfilment); dimension axis order is as listed by Framework. Specs from Wayback official snapshots (live frame.work 403 at fetch).',
      wiringNote: 'Diagram pins are connector groups: AC inlet, rear display/USB4/network groups, front Expansion Card slots and audio. This is an AC-powered desktop — no battery sim is claimed; the Studio pc-board gate keys on the ACIN group.',
      pins: [['ACIN', 'IEC C14 inlet', 'power', 'AC input to 400W FlexATX PSU, 100-240V (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DP', '2× DP 2.1', 'signal', 'Rear DisplayPort 2.1 outputs (grouped)', 110, 195], ['USB4', '2× USB4', 'signal', 'Rear USB4 USB-C ports (grouped)', 150, 195], ['USB', 'USB-A + front cards', 'signal', '2× USB-A rear + 2× front Expansion Card slots (grouped)', 190, 195], ['ETH', '5GbE', 'signal', 'RJ45 5 Gbit Ethernet (Wi-Fi 7 RZ717 also fitted)', 230, 195], ['AUDIO', '3.5mm combo', 'signal', 'Rear combo audio jack', 270, 195]],
      specs: [['Device', 'FRAMEWORK DESKTOP'], ['CPU', 'Ryzen AI Max+ 395 (16c) / AI Max 385 (8c), soldered'], ['Memory', 'LPDDR5x-8000 soldered 32GB (385) / 64-128GB (395)'], ['Storage', '2× M.2 2280 PCIe 4.0 x4 (to 8TB each)'], ['GPU', 'Radeon 8060S 40CU (395) / 8050S 32CU (385)'], ['PSU', '400W FlexATX ATX 3.0 · IEC C14'], ['Ports', 'HDMI 2.1 · 2× DP 2.1 · 2× USB4 · 5GbE · 2× USB-A · audio'], ['Dimensions', '96.8 × 205.5 × 226.1 mm (as listed)'], ['Weight', '3.1 kg']],
      datasheet: { label: 'Framework Desktop — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250226232141/https://frame.work/desktop' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'ACIN', pwrMin: 100 } } }),

    C({ slug: 'desktop-framework-desktop-board', name: 'Framework Desktop Mainboard', cat: 'Phones & Computers', aliases: ['framework desktop mainboard', 'framework desktop motherboard', 'framework mini-itx board'],
      voltage: 'FlexATX PSU input · board rails generated on-board', summary: 'The Framework Desktop mainboard (Mini-ITX class): soldered AI Max SoC + LPDDR5x, dual M.2 2280 slots, rear I/O group.',
      lead: 'The **Framework Desktop mainboard** integrates a soldered Ryzen AI Max 385/395 package with LPDDR5x-8000 memory (32GB on 385; 64/128GB on 395, non-upgradeable), two M.2 2280 PCIe 4.0 x4 storage slots with heatspreaders, and the rear I/O group (HDMI 2.1, 2× DP 2.1, 2× USB4, 5GbE, 2× USB-A, audio).',
      how: 'Memory capacity is bound to the CPU choice because the LPDDR5x packages sit with the SoC. ⚠ Only 2280 storage is listed by Framework (no 2230 support claimed). The 400W FlexATX PSU is a separate module feeding the board via its ATX 3.0 interface.',
      wiringNote: 'Connector groups shown: PSU/AC input group, ground, soldered-memory group, both M.2 slots, rear display/USB4/network groups. Powered in Studio only with ACIN wired to another part at 100V+ plus a GND return (honest AC gating — DC bench sources will not power it).',
      pins: [['ACIN', 'PSU in', 'power', 'FlexATX PSU feed group (AC inlet on PSU module)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['RAM', 'LPDDR5x', 'signal', 'Soldered LPDDR5x-8000 (32GB / 64-128GB by CPU)', 92, 209], ['M2A', 'M.2 2280 #1', 'signal', 'PCIe 4.0 x4 NVMe slot 1', 126, 209], ['M2B', 'M.2 2280 #2', 'signal', 'PCIe 4.0 x4 NVMe slot 2', 160, 209], ['DP', 'DP 2.1', 'signal', 'Rear DisplayPort 2.1 outputs (grouped)', 194, 209], ['USB4', 'USB4', 'signal', 'Rear USB4 USB-C ports (grouped)', 228, 209], ['ETH', '5GbE+audio', 'signal', 'RJ45 5GbE + combo jack (grouped)', 262, 209]],
      specs: [['Device', 'FW DESKTOP BOARD'], ['CPU', 'Ryzen AI Max+ 395 / AI Max 385 (soldered)'], ['Memory', 'LPDDR5x-8000 soldered, tied to CPU'], ['Storage', '2× M.2 2280 PCIe 4.0 x4'], ['Form', 'Mini-ITX mainboard (Framework-listed)']],
      datasheet: { label: 'Framework Desktop — official specs (Wayback of frame.work)', url: 'https://web.archive.org/web/20250226232141/https://frame.work/desktop' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'ACIN', pwrMin: 100 } } }),

    C({ slug: 'laptop-hp-pavilion-15', name: 'HP Pavilion 15 (15-eh3000 series)', cat: 'Phones & Computers', aliases: ['hp pavilion 15', 'pavilion 15-eh3000', 'hp pavilion laptop'],
      voltage: 'Charge input (type not verified ⚠) · 3-cell 41Wh', summary: 'HP mainstream 15.6in line (2023, Ryzen 7000U): 41Wh battery and FHD touch display snippet-verified; memory/storage/ports NOT retrieved — flagged.',
      lead: 'The **HP Pavilion 15 (15-eh3000 series, 2023)** is HP mainstream 15.6in line on AMD Ryzen 7000 U-series: Ryzen 7 7730U / Ryzen 5 7530U verified from the HP official specifications document (via search-index snippets of that document — direct HP fetch was Akamai-blocked this session †), with Ryzen 5 7520U / Ryzen 3 7330U listed in the HP maintenance-guide processor table (probable).',
      how: '⚠ Verification limits are recorded in specs: RAM type/slots/max, storage sizes and the port list (including USB-C version) were NOT retrieved — HP direct fetches were blocked and search snippets ran dry — so those rows are marked unverified rather than filled from sibling Pavilion lines. Verified † items: 3-cell 41Wh battery, 15.6in diagonal with FHD 1920×1080 IPS micro-edge BrightView 250-nit touch options (nontouch variant not snippet-confirmed), ≈1.75kg weight, 36.02 × 23.4 × 1.79cm minimum dimensions.',
      wiringNote: 'Diagram pins are connector groups with unverified groups labelled as such (memory/storage/ports). No gated sim is claimed for this entry (behavior none) because the charge-input type/voltage were not verified.',
      pins: [['DCIN', 'Charge in', 'power', 'Charge input group (connector type not verified ⚠)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '15.6in', 'signal', '15.6in FHD touch IPS option † (grouped)', 110, 195], ['RAM', 'Memory', 'signal', 'Type/slots/max NOT retrieved ⚠', 150, 195], ['STORAGE', 'Storage', 'signal', 'M.2 sizes NOT retrieved ⚠', 190, 195], ['PORTS', 'Ports', 'signal', 'USB-C/USB-A/HDMI/audio NOT retrieved ⚠ (grouped)', 230, 195], ['BATT', '41Wh battery', 'power', '3-cell 41Wh pack connector †', 270, 195]],
      specs: [['Device', 'HP PAVILION 15'], ['Series', '15-eh3000 (2023)'], ['CPU', 'Ryzen 7 7730U / Ryzen 5 7530U † (7520U/7330U probable)'], ['Memory', 'Not retrieved ⚠ UNVERIFIED'], ['Storage', 'Not retrieved ⚠ UNVERIFIED'], ['Battery', '3-cell 41Wh †'], ['Display', '15.6in FHD touch IPS 250nit † (nontouch ⚠)'], ['Ports', 'Not retrieved ⚠ UNVERIFIED'], ['Weight', '≈1.75 kg †'], ['Dimensions', '360.2 × 234 × 17.9 mm (minimum) †']],
      datasheet: { label: 'HP Pavilion 15-eh3000 series specifications — HP Support (document ish_7406157)', url: 'https://support.hp.com/gb-en/document/ish_7406157-7406204-16' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-hp-pavilion-15-eg3000', name: 'HP Pavilion 15-eg3000 (Intel, 2023)', cat: 'Phones & Computers', aliases: ['hp pavilion 15 eg3000', 'pavilion 15-eg3000 intel', 'hp pavilion 15 intel'],
      voltage: 'AC smart-pin adapter (grouped) · 3-cell 41Wh', summary: 'Intel 13th-gen Pavilion 15 line from HP official spec API: DDR4-3200 configs, PCIe NVMe 512GB/1TB, USB-C 10Gbps PD+DP.',
      lead: 'The **HP Pavilion 15-eg3000** (Intel 13th-gen line, 2023) offers Core i3-1315U / i5-1335U / i7-1355U / i7-1360P configurations with DDR4-3200 memory (8GB 2×4 / 16GB 2×8 configs verified), PCIe NVMe M.2 storage (512GB and 1TB verified), one USB-C 10Gbps port (Power Delivery + DisplayPort 1.4 + HP Sleep and Charge), 2× USB-A 5Gbps, HDMI 2.1, AC smart pin and combo jack, on a 3-cell 41Wh battery at 1.75kg.',
      how: '⚠ Verification limits from HP official spec API text: explicit SO-DIMM slot count/max is not stated (2-stick configs imply 2 slots — inferred, unverifiable; largest config seen is 16GB), storage sizes beyond 512GB/1TB and M.2 slot count are unverified, and the series spec data contains no Display field at all (size/resolution/nits unverified — model name implies 15.6in class only). B&O audio with dual speakers is HP-stated.',
      wiringNote: 'Diagram pins are connector groups with unverified groups labelled as such (memory slots/storage/display). No gated sim is claimed (behavior none) — adapter voltage is not stated in fetched specs.',
      pins: [['DCIN', 'AC smart pin', 'power', 'AC adapter input (HP API port list; voltage not stated ⚠)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['USBC', 'USB-C 10Gbps', 'signal', 'USB-C: PD + DisplayPort 1.4 + Sleep and Charge (grouped)', 110, 195], ['DISPLAY', 'Display', 'signal', 'Panel spec NOT in HP spec data ⚠ (grouped)', 150, 195], ['RAM', 'DDR4-3200', 'signal', '8/16GB configs verified; slots/max unasserted ⚠ (grouped)', 190, 195], ['STORAGE', 'M.2 NVMe', 'signal', '512GB/1TB verified; slot count unasserted ⚠ (grouped)', 230, 195], ['BATT', '41Wh battery', 'power', '3-cell 41Wh pack connector', 270, 195]],
      specs: [['Device', 'HP PAVILION 15-EG3000'], ['CPU', 'Core i3-1315U / i5-1335U / i7-1355U / i7-1360P'], ['Memory', 'DDR4-3200 8/16GB configs (slots/max ⚠ unasserted)'], ['Storage', 'PCIe NVMe M.2 512GB/1TB verified ⚠'], ['Battery', '3-cell 41Wh'], ['Display', 'Not stated in HP spec data ⚠'], ['Ports', 'USB-C 10Gbps PD+DP1.4 · 2× USB-A · HDMI 2.1 · AC smart pin · combo'], ['Weight', '1.75 kg'], ['Dimensions', '360 × 234 × 18 mm']],
      datasheet: { label: 'HP Pavilion 15-eg3000 series specs — HP Support API', url: 'https://support.hp.com/wcc-services/pdp/specifications/us-en?seriesOid=2101549751' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-vivobook-s14-oled-s5406ma', name: 'ASUS Vivobook S 14 OLED (S5406MA, 2024)', cat: 'Phones & Computers', aliases: ['vivobook s 14 oled', 'vivobook s5406ma', 'asus vivobook s14'],
      voltage: 'USB-C 90W (MA) / 65W (SA/SAL) · 75Wh', summary: 'ASUS 14in OLED thin-and-light: Core Ultra H/V-series, soldered LPDDR5X to 32GB, single M.2 2280, 75Wh at 1.3kg.',
      lead: 'The **ASUS Vivobook S 14 OLED (S5406MA, 2024)** offers Intel Core Ultra 9 185H / Ultra 7 155H / Ultra 5 125H (Meteor Lake) with soldered LPDDR5X memory (16GB on MA), one M.2 2280 PCIe 4.0 x4 slot (single-sided drives only per ASUS footnote), and a 75Wh 4S1P battery charged by a 90W USB-C adapter.',
      how: 'The same ASUS techspec page also lists later Lunar Lake SA/SAL refresh columns (Ultra 7 258V/256V, Ultra 5 228V/226V, 32GB options, 65W adapter) — ⚠ one ASUS entry reads “32GB LPDDR5X on Package — Max Total system memory up to: 16GB” (internally inconsistent, likely ASUS data error; RAM speed not stated on techspec page). Display variants listed (3K 120Hz headline, 3K 60Hz, WUXGA 60Hz) cannot be paired to sub-models from the flattened page ⚠; US page lists WUXGA glossy instead. Ports: 2× Thunderbolt 4 (no USB4-named ports), 2× USB-A, HDMI 2.1 TMDS, combo jack, microSD (⚠ region/SKU-dependent — absent on US techspec).',
      wiringNote: 'Diagram pins are external connector groups. No gated sim is claimed (behavior none) — adapter wattages are ASUS-stated per column (90W MA / 65W SA-SAL).',
      pins: [['USBC', 'USB-C charge', 'power', 'USB-C adapter input group (90W MA / 65W SA-SAL ⚠ column varies)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt 4', 'signal', 'USB-C TB4 ports 40Gbps DP+PD (grouped)', 110, 195], ['DISPLAY', '14in OLED', 'signal', 'OLED panel variants (grouped ⚠ pairing unconfirmed)', 150, 195], ['RAM', 'LPDDR5X', 'signal', 'Soldered/on-package LPDDR5X 16-32GB (grouped)', 190, 195], ['STORAGE', 'M.2 2280', 'signal', 'Single PCIe 4.0 x4 slot, single-sided only ⚠', 230, 195], ['BATT', '75Wh battery', 'power', '75Wh 4S1P pack connector', 270, 195]],
      specs: [['Device', 'VIVOBOOK S 14 OLED'], ['CPU', 'Ultra 9 185H / Ultra 7 155H / Ultra 5 125H (MA)'], ['Memory', 'Soldered LPDDR5X 16GB MA (32GB V-series) ⚠'], ['Storage', '1× M.2 2280 PCIe 4.0 x4 (single-sided only)'], ['Battery', '75Wh 4S1P (90W/65W USB-C)'], ['Display', '14in OLED variants ⚠ (3K120 headline)'], ['Ports', '2× TB4 · 2× USB-A · HDMI 2.1 · combo · microSD ⚠'], ['Weight', '1.30 kg'], ['Dimensions', '310.5 × 221.9 × 13.9-15.9 mm']],
      datasheet: { label: 'Vivobook S 14 OLED (S5406) Tech Specs — ASUS', url: 'https://www.asus.com/laptops/for-home/vivobook/asus-vivobook-s-14-oled-s5406/techspec/' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-macbook-pro-14-m1', name: 'Apple MacBook Pro 14 (M1 Pro/Max, 2021)', cat: 'Phones & Computers', aliases: ['macbook pro 14 m1 pro', 'mbp 14 m1', 'macbook pro m1 2021'],
      voltage: 'MagSafe 3 · 70Wh listed (69.6Wh actual)', summary: 'First Apple-silicon pro laptop: M1 Pro/Max with HDMI + SDXC return, 70Wh battery (69.6Wh actual footnote).',
      lead: 'The **MacBook Pro 14-inch (M1 Pro/M1 Max, 2021)** pairs M1 Pro (8-core CPU 6P+2E base / 14-core GPU; configurable 10-core CPU with 14- or 16-core GPU) or M1 Max (10-core CPU, 24-core configurable / 32-core GPU) with 16GB unified base-listed memory (32GB Pro-or-Max, 64GB Max-only ⚠ — base specs are phrased under M1 Pro on the specs page, do not infer a Max base config), 512GB SSD base-listed (to 8TB), and a 14.2in Liquid Retina XDR display (3024×1964, ProMotion to 120Hz).',
      how: 'Ports: 3× Thunderbolt 4, MagSafe 3, HDMI (one display to 4K60; version unnamed on specs page), SDXC, 3.5mm hi-Z jack. Battery marketed 70Wh with footnote actual rating 69.6Wh (14in) — both shown. Adapters: 67W with M1 Pro 8-core, 96W with 10-core Pro/Max. Weight single 14in value 1.6kg across tiers ⚠.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 4', 'signal', 'USB-C TB4 ports to 40Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI output (4K@60; version unnamed) (grouped)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm with high-impedance support', 230, 195], ['BATT', '70Wh battery', 'power', '70Wh listed / 69.6Wh actual pack connector', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 14 M1'], ['Chip', 'M1 Pro 8c/14c GPU base · configurable 10c · M1 Max 10c/24-32c GPU'], ['Memory', '16GB base-listed (32GB Pro/Max · 64GB Max only) ⚠'], ['Storage', '512GB base-listed (to 8TB) ⚠'], ['Display', '14.2in Liquid Retina XDR 3024×1964 120Hz'], ['Ports', '3× TB4 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '70Wh listed (69.6Wh actual footnote)'], ['Weight', '1.6 kg (single 14in value ⚠)'], ['Dimensions', '312.6 × 221.2 × 15.5 mm']],
      datasheet: { label: 'MacBook Pro (14-inch, 2021) Tech Specs — Apple Support', url: 'https://support.apple.com/en-us/111902' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-16-m1', name: 'Apple MacBook Pro 16 (M1 Pro/Max, 2021)', cat: 'Phones & Computers', aliases: ['macbook pro 16 m1 pro', 'mbp 16 m1', 'macbook pro 16 2021'],
      voltage: 'MagSafe 3 · 100Wh listed (99.6Wh actual)', summary: 'First 16in Apple-silicon pro laptop: M1 Pro/Max, 100Wh headline (99.6Wh actual), HDMI+SDXC return.',
      lead: 'The **MacBook Pro 16-inch (M1 Pro/M1 Max, 2021)** pairs a 10-core CPU (8P+2E — the only 16in CPU; the 8-core M1 Pro CPU is 14in-only ⚠) with M1 Pro 16-core GPU (200GB/s) or M1 Max 24-core configurable / 32-core GPU (400GB/s), 16GB/512GB base on Pro tiers (32GB/1TB on Max tiers), and a 16.2in Liquid Retina XDR display (3456×2234, ProMotion to 120Hz).',
      how: 'Ports: 3× Thunderbolt 4, MagSafe 3, HDMI, SDXC, 3.5mm jack. Battery headline 100Wh, footnote actual rating 99.6Wh (16in) — both shown. Weights differ by chip: M1 Pro 2.1kg / M1 Max 2.2kg. Memory: 64GB is M1 Max-only; storage to 8TB.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 4', 'signal', 'USB-C TB4 ports to 40Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI output (grouped)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm headphone jack', 230, 195], ['BATT', '100Wh battery', 'power', '100Wh listed / 99.6Wh actual pack connector', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 16 M1'], ['Chip', 'M1 Pro 10c/16c GPU · M1 Max 10c/24-32c GPU'], ['Memory', '16GB Pro (32GB) · 32GB Max (64GB Max-only)'], ['Storage', '512GB Pro base · 1TB Max base (to 8TB)'], ['Display', '16.2in Liquid Retina XDR 3456×2234 120Hz'], ['Ports', '3× TB4 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '100Wh listed (99.6Wh actual footnote)'], ['Weight', '2.1 kg (Pro) / 2.2 kg (Max)'], ['Dimensions', '355.7 × 248.1 × 16.8 mm']],
      datasheet: { label: 'MacBook Pro (16-inch, 2021) Tech Specs — Apple Support', url: 'https://support.apple.com/en-us/111901' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-15-m2', name: 'Apple MacBook Air 15 (M2, 2023)', cat: 'Phones & Computers', aliases: ['macbook air 15 m2', 'mba 15 m2', 'macbook air 15 2023'],
      voltage: 'MagSafe 3 · 66.5Wh', summary: 'First 15in Air: M2 with 10-core GPU (no config line), 8/16/24GB unified, 66.5Wh battery at 1.51kg.',
      lead: 'The **MacBook Air 15-inch with M2** (2023) pairs an 8-core CPU (4P+4E) with a 10-core GPU (single configuration listed — no configurable-GPU line on the page ⚠), 8GB unified memory (to 16/24GB), 256GB SSD (to 2TB) and a 15.3in Liquid Retina display (2880×1864, 500 nits).',
      how: 'Ports in Apple exact wording: MagSafe 3 charging port, 3.5mm jack, two Thunderbolt/USB 4 ports (Thunderbolt 3 to 40Gb/s, USB 4 to 40Gb/s, USB 3.1 Gen 2 to 10Gb/s). Battery listed only as 66.5Wh — ⚠ no actual-rating footnote on the page. Weight 1.51kg nominal varies by configuration.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt/USB4', 'signal', 'USB-C ports (Apple wording ⚠) (grouped)', 110, 195], ['DISPLAY', '15.3in Liquid Retina', 'signal', '2880×1864 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '8GB base, configurable to 16/24GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '66.5Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 15 M2'], ['Chip', 'M2 8-core CPU (4P+4E) · 10-core GPU (single config ⚠)'], ['Memory', '8GB unified (16/24GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '15.3in Liquid Retina 2880×1864 500 nits'], ['Ports', 'MagSafe 3 · 2× Thunderbolt/USB4 · 3.5mm'], ['Battery', '66.5Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.51 kg'], ['Dimensions', '340.4 × 237.6 × 11.5 mm']],
      datasheet: { label: 'MacBook Air (15-inch, M2, 2023) — Apple Support Specs', url: 'https://support.apple.com/en-us/111346' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-15-m3', name: 'Apple MacBook Air 15 (M3, 2024)', cat: 'Phones & Computers', aliases: ['macbook air 15 m3', 'mba 15 m3', 'macbook air 15 2024'],
      voltage: 'MagSafe 3 · 66.5Wh', summary: 'M3 generation of the 15in Air: ray-tracing 10-core GPU, same 66.5Wh chassis — port wording drops the USB 3.1 line.',
      lead: 'The **MacBook Air 15-inch with M3** (2024) pairs an 8-core CPU (4P+4E) with a 10-core GPU (hardware-accelerated ray tracing, AV1 decode), 8GB unified memory (to 16/24GB), 256GB SSD (to 2TB) and the same 15.3in Liquid Retina display (2880×1864, 500 nits).',
      how: 'Ports in Apple exact wording: “MagSafe 3 port” (not “charging port”), 3.5mm jack, two Thunderbolt/USB 4 ports — ⚠ the USB 3.1 Gen 2 bullet present on the M2 page is absent here (wording difference verified; hardware implication not stated). Battery 66.5Wh with no actual-rating footnote ⚠. Weight 1.51kg.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt/USB4', 'signal', 'USB-C ports (Apple wording ⚠) (grouped)', 110, 195], ['DISPLAY', '15.3in Liquid Retina', 'signal', '2880×1864 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '8GB base, configurable to 16/24GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '66.5Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 15 M3'], ['Chip', 'M3 8-core CPU (4P+4E) · 10-core GPU (ray tracing)'], ['Memory', '8GB unified (16/24GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '15.3in Liquid Retina 2880×1864 500 nits'], ['Ports', 'MagSafe 3 · 2× Thunderbolt/USB4 · 3.5mm'], ['Battery', '66.5Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.51 kg'], ['Dimensions', '340.4 × 237.6 × 11.5 mm']],
      datasheet: { label: 'MacBook Air (15-inch, M3, 2024) — Apple Support Specs', url: 'https://support.apple.com/en-us/118552' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-thinkpad-x1-carbon-g12', name: 'Lenovo ThinkPad X1 Carbon Gen 12', cat: 'Phones & Computers', aliases: ['x1 carbon gen 12', 'thinkpad x1 carbon g12', 'x1c g12'],
      voltage: 'USB-C PD (TB4) · 57Wh', summary: 'Aluminium X1 Carbon generation: Core Ultra Series 1, soldered LPDDR5X to 64GB, single M.2 2280, 57Wh at ~1.08kg.',
      lead: 'The **ThinkPad X1 Carbon Gen 12** (PSREF May 2026) offers Intel Core Ultra Series 1 (Ultra 5 125H/125U/135U, Ultra 7 155H/155U/165H/165U), soldered LPDDR5X-6400 (16/32/64GB, no slots — ⚠ 64GB is a later PSREF option; launch-era listings capped at 32GB, verify against the specific CTO model), one M.2 2280 PCIe 4.0 x4 slot (to 2TB tested offerings), and a 57Wh battery with Rapid Charge on a 65W adapter.',
      how: 'Displays are all 14in 16:10: WUXGA IPS 400/500-nit options or 2.8K OLED 120Hz (400 nits, True Black 500; touch is add-on-film ⚠, not on-cell). Ports: 2× Thunderbolt 4/USB4 40Gbps (PD 3.0, DP 2.1), HDMI 2.1 (to 4K@60), 2× USB-A 5Gbps (one Always On), combo jack. ⚠ PSREF marks CPU/display/storage as one-option-per-model and region-dependent; storage “2TB max” is based on Lenovo-tested offerings, not a hardware ceiling; weight is a starting figure (1.08kg trackpad / 1.09kg haptic) varying by build.',
      wiringNote: 'Diagram pins are connector groups: TB4 charge/data ports, display, soldered memory, M.2 slot, ports and battery. There are no memory slots on this board.',
      pins: [['USBC', '2× TB4 (charge)', 'power', 'Thunderbolt 4 / USB4 with PD 3.0 charging (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '14in 16:10', 'signal', 'WUXGA IPS or 2.8K OLED 120Hz options (grouped)', 110, 195], ['STORAGE', 'M.2 2280', 'signal', 'Single PCIe 4.0 x4 slot, to 2TB tested (grouped)', 150, 195], ['RAM', 'LPDDR5X', 'signal', 'Soldered LPDDR5X-6400 16/32/64GB (no slots)', 190, 195], ['PORTS', 'Ports', 'signal', '2× TB4 · HDMI 2.1 · 2× USB-A · combo jack (grouped)', 230, 195], ['BATT', '57Wh battery', 'power', '57Wh pack, Rapid Charge 65W to 80% in 1h', 270, 195]],
      specs: [['Device', 'X1 CARBON GEN 12'], ['CPU', 'Core Ultra Series 1 (125H-165U options)'], ['Memory', 'Soldered LPDDR5X-6400 16/32/64GB ⚠'], ['Storage', '1× M.2 2280 PCIe 4.0 x4 (to 2TB tested)'], ['Battery', '57Wh · Rapid Charge 65W'], ['Display', '14in WUXGA IPS / 2.8K OLED 120Hz'], ['Ports', '2× TB4 · HDMI 2.1 · 2× USB-A · combo'], ['Weight', 'Starting at 1.08 kg ⚠'], ['Dimensions', '312.8 × 214.75 × 14.96 mm']],
      datasheet: { label: 'ThinkPad X1 Carbon Gen 12 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_X1_Carbon_Gen_12/ThinkPad_X1_Carbon_Gen_12_Spec.PDF' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-zenbook-s14-oled-ux5406', name: 'ASUS Zenbook S 14 OLED (UX5406, 2024)', cat: 'Phones & Computers', aliases: ['zenbook s 14 oled', 'zenbook ux5406', 'asus zenbook s14 lunar lake'],
      voltage: 'USB-C 65W (grouped) · 72Wh', summary: 'ASUS Lunar Lake thin-and-light: Ultra 9 288V/Ultra 7 258V, on-package LPDDR5X to 32GB, single M.2 2280, 72Wh at 1.20kg.',
      lead: 'The **ASUS Zenbook S 14 OLED UX5406** (2024) offers Intel Core Ultra 9 288V (32GB) / Ultra 7 258V (32GB) / Ultra 7 256V / Ultra 5 226V (16GB) (Series 2 Lunar Lake, 8c/8t) with on-package LPDDR5X (“Memory on Package”, max = fitted capacity — no slots listed), one M.2 2280 PCIe 4.0 x4 slot, and a 72Wh battery on a 65W USB-C adapter behind a 14in 3K OLED 120Hz display.',
      how: '⚠ ASUS page conflicts recorded: 72Wh is the 2024 launch figure (77Wh also listed on current pages — likely later variant, do not cite as 2024 spec); one entry reads “32GB LPDDR5X on Package — Max Total system memory up to: 16GB” (internally inconsistent, likely ASUS data error); panel variants (3K120 / 3K60 / WUXGA) cannot be paired to sub-models from the flattened page, and US SKUs list WUXGA glossy instead. RAM speed appears only in marketing copy (8533MHz, Series 2) — not in techspec table. Ports: 2× Thunderbolt 4, USB-A 3.2 Gen2, HDMI 2.1 TMDS, combo jack — ⚠ no microSD in ASUS official listing (any microSD claim unverifiable here). SSD is single-sided-only per ASUS footnote on the sibling S5406 line — verify per SKU before generalizing (recorded for UX5406 only as single slot fitted).',
      wiringNote: 'Diagram pins are external connector groups. Memory is on-package with no slots documented; no gated sim binding is claimed beyond the USB-C charge group (behavior none — adapter wattage is ASUS-stated 65W but connector voltage not itemised in fetched specs).',
      pins: [['USBC', 'USB-C charge', 'power', '65W USB-C adapter input group (TB4 ports also DP/PD) ⚠ voltage not itemised', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '14in OLED', 'signal', '3K OLED variants (grouped ⚠ pairing unconfirmed)', 110, 195], ['RAM', 'LPDDR5X', 'signal', 'On-package LPDDR5X 16/32GB (no slots listed)', 150, 195], ['STORAGE', 'M.2 2280', 'signal', 'Single PCIe 4.0 x4 slot, 512GB/1TB fitted (grouped)', 190, 195], ['PORTS', 'Ports', 'signal', '2× TB4 · USB-A · HDMI 2.1 TMDS · combo (grouped)', 230, 195], ['BATT', '72Wh battery', 'power', '72Wh 2S2P pack connector (launch figure ⚠)', 270, 195]],
      specs: [['Device', 'ZENBOOK S 14 OLED'], ['CPU', 'Ultra 9 288V / Ultra 7 258V-256V / Ultra 5 226V'], ['Memory', 'On-package LPDDR5X 16/32GB ⚠'], ['Storage', '1× M.2 2280 PCIe 4.0 x4'], ['Battery', '72Wh launch ⚠ (77Wh also listed)'], ['Display', '14in 3K OLED 120Hz variants ⚠'], ['Ports', '2× TB4 · USB-A · HDMI 2.1 · combo (no microSD ⚠)'], ['Weight', '1.20 kg'], ['Dimensions', '310.3 × 214.7 × 11.9-12.9 mm']],
      datasheet: { label: 'Zenbook S 14 OLED (UX5406) Tech Specs — ASUS', url: 'https://www.asus.com/laptops/for-home/zenbook/asus-zenbook-s-14-ux5406/techspec/' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-rog-flow-z13-2025', name: 'ASUS ROG Flow Z13 (2025, GZ302)', cat: 'Phones & Computers', aliases: ['rog flow z13 2025', 'flow z13 gz302', 'rog z13 strix halo'],
      voltage: '200W rectangle adapter 20V/10A · 70Wh', summary: 'Detachable-keyboard 13.4in tablet-laptop on Ryzen AI Max+ 395: 128GB LPDDR5X-8000 soldered, M.2 2230, 70Wh at 1.20kg.',
      lead: 'The **ASUS ROG Flow Z13 (2025, GZ302)** pairs a Ryzen AI MAX+ 395 (16 Zen 5 cores, Radeon 8060S 40CU integrated, XDNA NPU to 50 TOPS) with 128GB LPDDR5X-8000 onboard/soldered unified memory, a 1TB PCIe 4.0 M.2 2230 SSD (single-sided only per ASUS) and a 70Wh battery on a 200W 20V/10A rectangle-connector adapter, behind a 13.4in 2560×1600 180Hz Nebula anti-glare display with detachable backlit keyboard and 170° kickstand.',
      how: '⚠ Region/SKU variance: fetched ASUS global page lists GZ302EA-RU094W with AI MAX+ 395/128GB; US material also referenced a GZ302EA-DS96 with Ryzen AI MAX 390 — CPU/RAM vary by region, do not generalize one SKU. Memory is unified CPU/iGPU (reallocation needs reboot per ASUS). Stock SSD form factor is 2230 (not 2280). ⚠ ASUS markets “13-inch”/“12mm thick” in copy vs techspec 13.4in / 13.0-14.9mm — techspec dimensions used here. Ports: 2× USB4 40Gbps (DP+PD), USB-A 3.2 Gen2, HDMI 2.1 FRL, microSD UHS-II, combo jack, XG Mobile GC34 support.',
      wiringNote: 'Diagram pins are connector groups. No gated sim is claimed (behavior none) — the 200W adapter is ASUS-stated 20V/10A but the rectangle-connector voltage rail is not itemised as a sim pin here beyond the group label.',
      pins: [['DCIN', '200W adapter in', 'power', 'Rectangle-connector adapter input 20V/10A (grouped)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '13.4in Nebula', 'signal', '2560×1600 180Hz anti-glare touch (grouped)', 110, 195], ['RAM', 'LPDDR5X-8000', 'signal', '128GB onboard/soldered unified (grouped) ⚠ region', 150, 195], ['STORAGE', 'M.2 2230', 'signal', 'Single PCIe 4.0 slot, single-sided only ⚠ (grouped)', 190, 195], ['PORTS', 'Ports', 'signal', '2× USB4 · USB-A · HDMI 2.1 · microSD · combo (grouped)', 230, 195], ['BATT', '70Wh battery', 'power', '70Wh 4S1P pack connector', 270, 195]],
      specs: [['Device', 'ROG FLOW Z13 2025'], ['CPU', 'Ryzen AI MAX+ 395 (16c/32t) ⚠ region SKUs vary'], ['GPU', 'Radeon 8060S 40CU integrated (no discrete)'], ['Memory', '128GB LPDDR5X-8000 onboard (max = fitted)'], ['Storage', '1× M.2 2230 PCIe 4.0 (single-sided only ⚠)'], ['Battery', '70Wh 4S1P · 200W adapter 20V/10A'], ['Display', '13.4in 2560×1600 180Hz anti-glare'], ['Ports', '2× USB4 40Gbps · USB-A · HDMI 2.1 · microSD · combo'], ['Weight', '1.20 kg'], ['Dimensions', '300 × 204 × 13.0-14.9 mm ⚠ (techspec)']],
      datasheet: { label: 'ROG Flow Z13 (2025) Tech Specs — ASUS ROG', url: 'https://rog.asus.com/laptops/rog-flow/rog-flow-z13-2025/spec/' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-legion-slim5-14', name: 'Lenovo Legion Slim 5 14 (14APH8)', cat: 'Phones & Computers', aliases: ['legion slim 5 14', 'legion slim5', '14aph8'],
      voltage: '170W slim-tip AC or USB-C PD 140W · 73.6Wh', summary: 'Lenovo 14.5in OLED gaming slim: Ryzen HS + 90-105W RTX Laptop GPU, soldered LPDDR5x, dual M.2 slots, 73.6Wh.',
      lead: 'The **Legion Slim 5 14 (14APH8, 2023)** pairs Ryzen HS CPUs (5 7640HS / 7 7840HS / 9 7940HS) with RTX 3050/4050/4060 Laptop GPUs (95-105W TGP), soldered LPDDR5x-6400 (16/32GB, no slots), 2× M.2 2280 PCIe 4.0 x4 slots and a 73.6Wh battery, behind a 14.5in 2880×1800 OLED 120Hz display.',
      how: '⚠ PSREF is a family spec: exact CPU/GPU/RAM combos per region/SKU are not stated (retail Lenovo pages 403 at fetch), and PSREF internally conflicts on external display max (p.2 “up to 4K@60Hz” vs p.5 “HDMI 2.1, up to 8K/60Hz”) — both recorded, neither chosen. SSD >1TB/slot is unverifiable from PSREF (Lenovo-tested offerings cap at 1TB each). Weight “less than 1.75kg” is approximate per configuration.',
      wiringNote: 'Diagram pins are connector groups: slim-tip AC input, USB-C PD charge port, ground, OLED display, soldered memory, dual M.2 slots and battery. Powered in Studio via the USBC PD group at 19V+ with a GND return.',
      pins: [['DCIN', 'Slim-tip in', 'power', '170W slim-tip AC adapter input (grouped)', 30, 195], ['USBC', 'USB-C PD 140W', 'power', 'USB-C Gen2 (data + DP1.4 + Lenovo PD 140W) charge input (grouped)', 70, 195], ['GND', 'GND', 'power', 'Ground return', 110, 195], ['DISPLAY', '14.5in OLED', 'signal', '2880×1800 120Hz OLED 400nits (grouped)', 150, 195], ['RAM', 'LPDDR5x', 'signal', 'Soldered LPDDR5x-6400 16/32GB (no slots)', 190, 195], ['STORAGE', '2× M.2 2280', 'signal', 'PCIe 4.0 x4 slots, to 1TB each tested (grouped)', 230, 195], ['BATT', '73.6Wh battery', 'power', '73.6Wh pack connector', 270, 195]],
      specs: [['Device', 'LEGION SLIM 5 14'], ['CPU', 'Ryzen 5 7640HS / 7 7840HS / 9 7940HS'], ['GPU', 'RTX 3050/4050/4060 Laptop · 95-105W'], ['Memory', 'Soldered LPDDR5x-6400 16/32GB'], ['Storage', '2× M.2 2280 PCIe 4.0 x4 (to 1TB ea. tested)'], ['Battery', '73.6Wh · Rapid Charge Boost'], ['Display', '14.5in 2880×1800 OLED 120Hz 400nits'], ['Ports', 'HDMI 2.1 · 2× USB-C · 2× USB-A · 4-in-1 reader · combo'], ['Weight', '<1.75 kg (PSREF approx.)'], ['Dimensions', '327.49 × 250.62 × 17.9-21.29 mm']],
      datasheet: { label: 'Legion Slim 5 14APH8 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/Legion/Legion_Slim_5_14APH8/Legion_Slim_5_14APH8_Spec.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-legion-slim5-14-board', name: 'Lenovo Legion Slim 5 14 Motherboard', cat: 'Phones & Computers', aliases: ['legion slim 5 motherboard', '14aph8 board', 'legion slim5 board'],
      voltage: 'Slim-tip/USB-C PD input · board rails generated on-board', summary: 'The 14APH8 system board: Ryzen HS CPU, soldered LPDDR5x packages, dual M.2 2280 slots and RTX Laptop GPU group.',
      lead: 'The **Legion Slim 5 14 motherboard** integrates a Ryzen HS CPU (7640HS/7840HS/7940HS) with soldered LPDDR5x-6400 (16/32GB), two M.2 2280 PCIe 4.0 x4 slots, the RTX Laptop GPU group (95-105W), and connectors for the 73.6Wh battery and 14.5in OLED panel.',
      how: '⚠ PSREF family-spec limits apply: per-region CPU/GPU/RAM combos are not stated, SSD >1TB/slot is unverifiable from PSREF-tested offerings, and the HDMI/USB-C max-resolution conflict (4K@60 vs 8K@60 across PSREF pages) is recorded in the device entry — this board entry claims only the connector groups.',
      wiringNote: 'Connector groups shown: slim-tip input, USB-C PD input, ground, soldered memory, both M.2 slots, GPU group and battery. Powered in Studio via USBC at 19V+ with a GND return.',
      pins: [['DCIN', 'Slim-tip in', 'power', '170W slim-tip AC input (grouped)', 24, 209], ['USBC', 'USB-C PD', 'power', 'USB-C charge input group (PD 140W port)', 58, 209], ['GND', 'GND', 'power', 'Board ground', 92, 209], ['RAM', 'LPDDR5X', 'signal', 'Soldered onboard LPDDR5x-6400 (no slots)', 126, 209], ['M2A', 'M.2 #1', 'signal', 'PCIe 4.0 x4 NVMe slot 1 (2280)', 160, 209], ['M2B', 'M.2 #2', 'signal', 'PCIe 4.0 x4 NVMe slot 2 (2280)', 194, 209], ['GPU', 'RTX Laptop GPU', 'signal', 'RTX 3050/4050/4060 group (95-105W)', 228, 209], ['BATT', 'Battery', 'power', '73.6Wh pack connector', 262, 209]],
      specs: [['Device', 'LEGION SLIM 5 BOARD'], ['CPU option', 'Ryzen HS 7640HS/7840HS/7940HS'], ['Memory', 'Soldered LPDDR5x-6400 16/32GB'], ['Storage', '2× M.2 2280 PCIe 4.0 x4'], ['Battery', '73.6Wh']],
      datasheet: { label: 'Legion Slim 5 14APH8 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/Legion/Legion_Slim_5_14APH8/Legion_Slim_5_14APH8_Spec.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-16-m3pro', name: 'Apple MacBook Pro 16 (M3 Pro, 2023)', cat: 'Phones & Computers', aliases: ['macbook pro 16 m3 pro', 'mbp 16 m3 pro', 'macbook pro 16 2023'],
      voltage: 'MagSafe 3 · 100Wh listed (99.6Wh actual)', summary: 'Apple 16in pro laptop, M3 generation: M3 Pro 12-core CPU, 18GB unified, three Thunderbolt 4 ports, 100Wh battery.',
      lead: 'The **MacBook Pro 16-inch with M3 Pro** (Nov 2023) pairs a 12-core CPU (6P+6E) / 18-core GPU M3 Pro with 18GB unified memory (36GB option), 512GB SSD (to 4TB) and a 16.2in Liquid Retina XDR display (3456×2234, ProMotion to 120Hz, SDR 600 nits).',
      how: 'Ports: 3× Thunderbolt 4 (to 40Gb/s), HDMI, SDXC, MagSafe 3 and 3.5mm jack. Battery headline 100Wh with Apple footnote actual rating 99.6Wh (16in model) — both shown as Apple prints them. ⚠ No base M3 chip exists in 16in — Pro/Max only. Weight/dimensions are per-chassis across tiers.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 4', 'signal', 'USB-C TB4 ports, to 40Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI output (grouped)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm headphone jack', 230, 195], ['BATT', '100Wh battery', 'power', '100Wh listed / 99.6Wh actual pack connector', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 16 M3 PRO'], ['Chip', 'M3 Pro 12-core CPU (6P+6E) / 18-core GPU'], ['Memory', '18GB unified (36GB)'], ['Storage', '512GB SSD (to 4TB)'], ['Display', '16.2in Liquid Retina XDR 3456×2234 120Hz'], ['Ports', '3× TB4 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '100Wh listed (99.6Wh actual footnote)'], ['Weight', '2.14 kg'], ['Dimensions', '355.7 × 248.1 × 16.8 mm']],
      datasheet: { label: 'MacBook Pro (16-inch, Nov 2023) — Apple Support Specs', url: 'https://support.apple.com/en-us/117737' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-16-m4pro', name: 'Apple MacBook Pro 16 (M4 Pro, 2024)', cat: 'Phones & Computers', aliases: ['macbook pro 16 m4 pro', 'mbp 16 m4 pro', 'macbook pro 16 2024'],
      voltage: 'MagSafe 3 · 100Wh listed (99.6Wh actual)', summary: 'Apple 16in pro laptop, M4 generation: M4 Pro 14-core CPU, 24GB unified, three Thunderbolt 5 ports, 100Wh battery.',
      lead: 'The **MacBook Pro 16-inch with M4 Pro** (2024) pairs a 14-core CPU (10P+4E) / 20-core GPU M4 Pro with 24GB unified memory (48GB option), 512GB SSD (to 4TB) and a 16.2in Liquid Retina XDR display (3456×2234, ProMotion to 120Hz, SDR to 1000 nits outdoors, nano-texture configurable).',
      how: 'Ports step up to 3× Thunderbolt 5 (to 120Gb/s) plus HDMI, SDXC, MagSafe 3 and 3.5mm jack. Battery headline 100Wh, footnote actual rating 99.6Wh (both generations). ⚠ The 14in M4 Pro 12-core/16-GPU variant does not exist in 16in — 16in M4 Pro is 14-core/20-GPU only.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 5', 'signal', 'USB-C TB5 ports, to 120Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI output (grouped)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm headphone jack', 230, 195], ['BATT', '100Wh battery', 'power', '100Wh listed / 99.6Wh actual pack connector', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 16 M4 PRO'], ['Chip', 'M4 Pro 14-core CPU (10P+4E) / 20-core GPU'], ['Memory', '24GB unified (48GB)'], ['Storage', '512GB SSD (to 4TB)'], ['Display', '16.2in Liquid Retina XDR 3456×2234 120Hz'], ['Ports', '3× TB5 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '100Wh listed (99.6Wh actual footnote)'], ['Weight', '2.14 kg'], ['Dimensions', '355.7 × 248.1 × 16.8 mm']],
      datasheet: { label: 'MacBook Pro (16-inch, 2024) — Apple Support Specs', url: 'https://support.apple.com/en-us/121554' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-m4-13', name: 'Apple MacBook Air 13 (M4, 2025)', cat: 'Phones & Computers', aliases: ['macbook air m4 13', 'macbook air 13 m4', 'mba m4 13'],
      voltage: 'MagSafe 3 · 53.8Wh', summary: 'Apple thin-and-light 13in: M4 with 8-core GPU base, 16GB unified, dual Thunderbolt 4 and a 53.8Wh battery at 1.24kg.',
      lead: 'The **MacBook Air 13-inch with M4** (2025) pairs a 10-core CPU (4 performance + 6 efficiency) with an 8-core GPU base chip (configurable to 10-core GPU), 16GB unified memory (to 24/32GB), 256GB SSD (to 2TB) and a 13.6in Liquid Retina display (2560×1664, 500 nits).',
      how: 'Ports: MagSafe 3 charging, 2× Thunderbolt 4 USB-C (to 40Gb/s) and a 3.5mm headphone jack — no other fixed ports. Battery listed at 53.8Wh; ⚠ neither Air specs page gives a separate actual/minimum Wh rating footnote (footnote covers test method only), so no second figure is claimed. Weight 1.24kg nominal varies by configuration.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt 4', 'signal', 'USB-C TB4 ports, to 40Gb/s (grouped)', 110, 195], ['DISPLAY', '13.6in Liquid Retina', 'signal', '2560×1664 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '16GB base, configurable to 24/32GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '53.8Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 13 M4'], ['Chip', 'M4 10-core CPU · 8-core GPU base (10-core config)'], ['Memory', '16GB unified (24/32GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '13.6in Liquid Retina 2560×1664 500 nits'], ['Ports', 'MagSafe 3 · 2× TB4 · 3.5mm jack'], ['Battery', '53.8Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.24 kg'], ['Dimensions', '304.1 × 215 × 11.3 mm']],
      datasheet: { label: 'MacBook Air (13-inch, M4) — Apple Support Specs', url: 'https://support.apple.com/en-us/122209' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-m4-15', name: 'Apple MacBook Air 15 (M4, 2025)', cat: 'Phones & Computers', aliases: ['macbook air m4 15', 'macbook air 15 m4', 'mba m4 15'],
      voltage: 'MagSafe 3 · 66.5Wh', summary: 'The 15in Air: full 10-core GPU M4, 16GB unified, dual Thunderbolt 4 and a 66.5Wh battery at 1.51kg.',
      lead: 'The **MacBook Air 15-inch with M4** (2025) pairs a 10-core CPU (4 performance + 6 efficiency) with a 10-core GPU (only configuration), 16GB unified memory (to 24/32GB), 256GB SSD (to 2TB) and a 15.3in Liquid Retina display (2880×1864, 500 nits).',
      how: 'Ports match the 13in: MagSafe 3, 2× Thunderbolt 4 (to 40Gb/s), 3.5mm headphone jack. Battery listed at 66.5Wh with no separate actual-rating footnote on the specs page ⚠. Weight 1.51kg nominal varies by configuration.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt 4', 'signal', 'USB-C TB4 ports, to 40Gb/s (grouped)', 110, 195], ['DISPLAY', '15.3in Liquid Retina', 'signal', '2880×1864 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '16GB base, configurable to 24/32GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '66.5Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 15 M4'], ['Chip', 'M4 10-core CPU · 10-core GPU'], ['Memory', '16GB unified (24/32GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '15.3in Liquid Retina 2880×1864 500 nits'], ['Ports', 'MagSafe 3 · 2× TB4 · 3.5mm jack'], ['Battery', '66.5Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.51 kg'], ['Dimensions', '340.4 × 237.6 × 11.5 mm']],
      datasheet: { label: 'MacBook Air (15-inch, M4) — Apple Support Specs', url: 'https://support.apple.com/en-us/122210' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-m2-13', name: 'Apple MacBook Air 13 (M2, 2022)', cat: 'Phones & Computers', aliases: ['macbook air m2', 'macbook air m2 13', 'mba m2'],
      voltage: 'MagSafe 3 · 52.6Wh', summary: 'Apple thin-and-light 13in, M2 generation: 8-core GPU base, 8GB unified base, dual Thunderbolt/USB4 ports — Apple does not call them TB4.',
      lead: 'The **MacBook Air (M2, 2022)** pairs an 8-core CPU (4 performance + 4 efficiency) with an 8-core GPU (configurable to 10-core), 8GB unified memory (to 16/24GB), 256GB SSD (to 2TB) and a 13.6in Liquid Retina display (2560×1664, 500 nits).',
      how: 'Ports: MagSafe 3, 3.5mm headphone jack, and two Thunderbolt/USB 4 ports (⚠ Apple wording is “Thunderbolt / USB 4 ports” with Thunderbolt 3 up to 40Gb/s — a “TB4” claim is not supported by Apple wording on this page). Battery listed only as 52.6Wh — ⚠ no actual-rating footnote on the page. Weight 1.24kg nominal varies by configuration.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt/USB4', 'signal', 'USB-C ports: Thunderbolt 3/USB4 to 40Gb/s (Apple wording ⚠)', 110, 195], ['DISPLAY', '13.6in Liquid Retina', 'signal', '2560×1664 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '8GB base, configurable to 16/24GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '52.6Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 13 M2'], ['Chip', 'M2 8-core CPU (4P+4E) · 8-core GPU (10-core config)'], ['Memory', '8GB unified (16/24GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '13.6in Liquid Retina 2560×1664 500 nits'], ['Ports', 'MagSafe 3 · 2× Thunderbolt/USB4 · 3.5mm'], ['Battery', '52.6Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.24 kg'], ['Dimensions', '304.1 × 215 × 11.3 mm']],
      datasheet: { label: 'MacBook Air (M2, 2022) — Apple Support Specs', url: 'https://support.apple.com/en-us/111867' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-air-m3-13', name: 'Apple MacBook Air 13 (M3, 2024)', cat: 'Phones & Computers', aliases: ['macbook air m3', 'macbook air m3 13', 'mba m3'],
      voltage: 'MagSafe 3 · 52.6Wh', summary: 'M3 generation of the 13in Air: same chassis/battery, ray-tracing GPU — ports still “Thunderbolt / USB 4” in Apple wording.',
      lead: 'The **MacBook Air 13-inch with M3** (2024) pairs an 8-core CPU (4 performance + 4 efficiency) with an 8-core GPU (configurable to 10-core, hardware-accelerated ray tracing), 8GB unified memory (to 16/24GB), 256GB SSD (to 2TB) and the same 13.6in Liquid Retina display (2560×1664, 500 nits).',
      how: 'Ports: MagSafe 3, 3.5mm jack with advanced high-impedance support (Audio section), and two Thunderbolt/USB 4 ports — ⚠ Apple page does not call them Thunderbolt 4 and its port list omits the USB 3.1 Gen 2 line present on the M2 page (transcription difference; physical support unverifiable from this page alone). Battery 52.6Wh with no actual-rating footnote ⚠. Weight 1.24kg.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; no slots are documented.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '2× Thunderbolt/USB4', 'signal', 'USB-C ports (Apple wording ⚠ not “TB4”) (grouped)', 110, 195], ['DISPLAY', '13.6in Liquid Retina', 'signal', '2560×1664 @224ppi, 500 nits (grouped)', 150, 195], ['RAM', 'Unified memory', 'signal', '8GB base, configurable to 16/24GB (grouped)', 190, 195], ['STORAGE', 'Storage', 'signal', '256GB base, configurable to 2TB (grouped)', 230, 195], ['BATT', '52.6Wh battery', 'power', 'Battery pack connector (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK AIR 13 M3'], ['Chip', 'M3 8-core CPU (4P+4E) · 8-core GPU (10-core config, ray tracing)'], ['Memory', '8GB unified (16/24GB)'], ['Storage', '256GB SSD (to 2TB)'], ['Display', '13.6in Liquid Retina 2560×1664 500 nits'], ['Ports', 'MagSafe 3 · 2× Thunderbolt/USB4 · 3.5mm hi-Z'], ['Battery', '52.6Wh listed (no actual-rating footnote ⚠)'], ['Weight', '1.24 kg'], ['Dimensions', '304.1 × 215 × 11.3 mm']],
      datasheet: { label: 'MacBook Air (13-inch, M3) — Apple Support Specs', url: 'https://support.apple.com/en-us/118551' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-msi-stealth-16-a13v', name: 'MSI Stealth 16 Studio (A13V, 2023)', cat: 'Phones & Computers', aliases: ['msi stealth 16 studio', 'stealth 16 a13v', 'msi stealth 16'],
      voltage: '240W adapter (grouped) · 99.9Whr battery', summary: 'MSI 16in creator-gaming slim: i9-13900H + RTX 40-series 105W, dual DDR5 slots, dual M.2 Gen4, 99.9Whr.',
      lead: 'The **MSI Stealth 16 Studio A13V** (2023) pairs up to Intel i9-13900H (overview-spec’ed; lower tiers ⚠ not enumerated on fetched matrices) with RTX 4050/4060/4070 Laptop GPUs at MSI-quoted “105W Maximum Graphics Power with Dynamic Boost” (base TGP not stated ⚠), 2× DDR5-5200 slots (max 64GB), 2× M.2 PCIe Gen4 slots and a 99.9Whr battery on a 240W adapter.',
      how: 'Display options are 16in QHD+ 240Hz / UHD+ 120Hz / FHD+ 165Hz IPS-level panels. Ports: 1× Thunderbolt 4, USB-C Gen2 DP, USB-A Gen2, HDMI 2.1 (8K@60/4K@120), microSD reader (⚠ microSD, not full-size SD), RJ45 and combo audio. ⚠ Live msi.com is 403 — specs are from Wayback captures of official MSI pages; base (non-boost) GPU TGP is not stated there.',
      wiringNote: 'Diagram pins are connector groups. No gated sim is claimed (behavior none) because the adapter voltage is not stated in fetched specs.',
      pins: [['DCIN', '240W adapter in', 'power', 'Adapter input group (voltage not stated ⚠)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', 'Thunderbolt 4', 'signal', 'USB-C TB4 (DP/PD3.0) grouped with USB-C DP', 110, 195], ['DISPLAY', '16in options', 'signal', 'QHD+240Hz / UHD+120Hz / FHD+165Hz (grouped)', 150, 195], ['RAM', '2× DDR5-5200', 'signal', 'Slots, max 64GB (grouped)', 190, 195], ['STORAGE', '2× M.2 Gen4', 'signal', 'NVMe PCIe Gen4 slots (grouped)', 230, 195], ['BATT', '99.9Whr battery', 'power', '4-cell 99.9Whr pack connector', 270, 195]],
      specs: [['Device', 'STEALTH 16 STUDIO'], ['CPU', 'Up to i9-13900H (lower tiers ⚠ not enumerated)'], ['GPU', 'RTX 4050/4060/4070 Laptop · 105W w/ Dynamic Boost'], ['Memory', 'DDR5-5200 · 2 slots · max 64GB'], ['Storage', '2× M.2 NVMe PCIe Gen4'], ['Battery', '99.9Whr · 240W adapter'], ['Display', '16in QHD+240Hz / UHD+120Hz / FHD+165Hz'], ['Ports', 'TB4 · USB-C · USB-A · HDMI 2.1 · microSD · RJ45'], ['Weight', '1.99 kg'], ['Dimensions', '355.8 × 259.7 × 19.95 mm']],
      datasheet: { label: 'Stealth 16 Studio A13V Specification — MSI (archived)', url: 'https://web.archive.org/web/20250322183303/https://www.msi.com/Laptop/Stealth-16-Studio-A13VX/Specification' },
      sim: { behavior: 'none', w: 300, h: 210, controls: [], params: {} } }),

    C({ slug: 'laptop-dell-xps-16-9640', name: 'Dell XPS 16 9640', cat: 'Phones & Computers', aliases: ['xps 16 9640', 'dell xps 16 2024', 'xps 16 core ultra'],
      voltage: 'USB-C PD via TB4 · 6-cell 99.5Wh 11.70V', summary: 'Dell 16.3in flagship: Core Ultra 7/9 H-series, RTX 40-series options, soldered LPDDR5X, 99.5Wh battery.',
      lead: 'The **Dell XPS 16 9640** (2024) is built on Intel Core Ultra 7 155H/165H or Core Ultra 9 185H (all 16c/22t, 24MB cache; 185H is listed here, unlike the XPS 14 manual), with onboard LPDDR5X (16GB Arc-only; to 64GB @7467 on RTX 4070 configs — manual wording “integrated, not upgradable”, not the word soldered ⚠), one M.2 slot (2230 or 2280 Gen4) and a 6-cell 99.5Wh 11.70V battery.',
      how: 'Ports vary by GPU ⚠: Arc/RTX 4050/4060 configs have 3× Thunderbolt 4; RTX 4070 config has 2× TB4 (left) + 1× USB 3.2 Gen2 Type-C (right). Plus microSD v6.0 and a headset combo jack; video via TB4 only, no Ethernet or security slot. Displays: 16.28in FHD+ 120Hz non-touch or UHD+ OLED touch. GPU TGPs and CPU↔GPU pairing restrictions were not fetched ⚠.',
      wiringNote: 'Diagram pins are connector groups: TB4 charge/data ports, display, soldered-memory group, M.2 slot, GPU group and battery.',
      pins: [['USBC', '3× TB4 (charge)', 'power', 'Thunderbolt 4 USB-C PD (4070 config: 2×TB4 + 1× handled in specs ⚠) grouped', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['DISPLAY', '16.3in options', 'signal', 'FHD+ 120Hz or UHD+ OLED touch (grouped)', 110, 195], ['RAM', 'LPDDR5X', 'signal', 'Onboard LPDDR5X 16-64GB (integrated, no slots)', 150, 195], ['STORAGE', 'M.2 slot', 'signal', '2230 or 2280, PCIe Gen4 NVMe (grouped)', 190, 195], ['GPU', 'RTX Laptop GPU', 'signal', 'RTX 4050/4060/4070 Laptop (grouped)', 230, 195], ['BATT', '99.5Wh battery', 'power', '6-cell 99.5Wh 11.70V pack connector', 270, 195]],
      specs: [['Device', 'XPS 16 9640'], ['CPU', 'Core Ultra 7 155H/165H · Ultra 9 185H'], ['Memory', 'Onboard LPDDR5X 16-64GB (not upgradeable)'], ['GPU', 'RTX 4050/4060/4070 Laptop'], ['Storage', 'M.2 2230 or 2280 · Gen4 NVMe'], ['Battery', '6-cell 99.5Wh · 11.70V'], ['Display', '16.28in FHD+ 120Hz / UHD+ OLED'], ['Ports', '3× TB4 (⚠ 4070: 2×TB4+USB-C) · microSD · jack'], ['Weight', '2.13-2.34 kg'], ['Dimensions', '358.18 × 240.05 × 18.70 mm']],
      datasheet: { label: 'Dell XPS 16 9640 Owner Manual — Dell', url: 'https://www.dell.com/support/manuals/en-us/xps-16-9640-laptop/xps-16-9640-owners-manual/' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'USBC', pwrMin: 19 } } }),

    C({ slug: 'laptop-thinkpad-t480', name: 'Lenovo ThinkPad T480', cat: 'Phones & Computers', aliases: ['thinkpad t480', 't480 laptop', 'lenovo t480'],
      voltage: 'USB-C PD 45/65W · 24Wh internal + 24/48/72Wh external', summary: 'The serviceable ThinkPad classic: swappable battery packs, two SO-DIMM slots, and a bay that takes SATA or NVMe — exclusively.',
      lead: 'The **ThinkPad T480** (2018) is Lenovo 14in business laptop built around Intel 8th-generation U-series CPUs (i5-8250U / i5-8350U, i7-8550U / i7-8650U; DDR4-2400), two DDR4 SO-DIMM sockets for an official 32GB maximum, and a storage bay that takes a 2.5in SATA drive or an M.2 2280 NVMe SSD — exclusively one or the other.',
      how: 'Power is split: a built-in 24Wh battery plus a removable external pack (24/48/72Wh), charged from 45W or 65W USB-C adapters. A factory 128GB PCIe NVMe option could occupy the WWAN slot as a second drive (mutually exclusive with a WWAN modem) — Lenovo documents only that factory option, so aftermarket WWAN-slot SSD support is not claimed here. The FCBGA1356 CPU package is per Intel ARK, not stated in Lenovo PSREF/HMM.',
      wiringNote: 'Diagram pins are connector groups: USB-C power input, battery connections, memory slots, storage bay, WWAN slot and ports. The CPU is not a user pin — it presents as the board SoC (see the T480 motherboard entry).',
      pins: [['DCIN', 'USB-C PD in', 'power', '45/65W USB-C adapter input (charge)', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['EXTBAT', 'Ext. battery', 'power', 'Removable 24/48/72Wh pack connector', 110, 195], ['PORTS', 'Ports', 'signal', '2× USB-A, USB-C PD+DP, USB-C TB3, HDMI 1.4b, RJ-45, combo jack, 4-in-1 reader (grouped)', 150, 195], ['SODIMM', '2× SO-DIMM', 'signal', 'DDR4-2400 slots, 32GB official max (grouped)', 190, 195], ['STORAGE', 'Storage bay', 'signal', '2.5in SATA or M.2 2280 NVMe — exclusive (grouped)', 230, 195], ['WWAN', 'WWAN slot', 'signal', 'WWAN modem or factory 128GB NVMe option (grouped)', 270, 195]],
      specs: [['Device', 'THINKPAD T480'], ['CPU', 'i5-8250U/8350U · i7-8550U/8650U (8th gen U)'], ['CPU package', 'FCBGA1356 (Intel ARK)'], ['Memory', '2× DDR4 SO-DIMM · 32GB max official'], ['Storage', '2.5in SATA XOR M.2 2280 NVMe'], ['WWAN slot', 'Modem or factory 128GB NVMe option'], ['Battery', '24Wh internal + 24/48/72Wh external'], ['Display', '14in HD / FHD / WQHD options'], ['Dimensions', '336.6 × 232.5 × 19.95 mm'], ['Weight', '1.58-1.87 kg (configuration-dependent)']],
      datasheet: { label: 'ThinkPad T480 PSREF — Lenovo (PDF)', url: 'https://psref.lenovo.com/syspool/Sys/PDF/ThinkPad/ThinkPad_T480/ThinkPad_T480_Spec.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-thinkpad-t480-board', name: 'ThinkPad T480 Motherboard', cat: 'Phones & Computers', aliases: ['t480 motherboard', 't480 system board', 'thinkpad t480 board'],
      voltage: 'USB-C PD input · board rails generated on-board', summary: 'The T480 system board: FCBGA1356 CPU, twin DDR4 SO-DIMM sockets, exclusive SATA/M.2 bay, WWAN slot and dual-battery connectors.',
      lead: 'The **ThinkPad T480 motherboard** carries the FCBGA1356 CPU (8th-gen U-series per Intel ARK), two DDR4 SO-DIMM sockets (32GB official maximum, DDR4-2400), the dual-option storage bay, a WWAN slot, and connectors for both the built-in 24Wh battery and the removable external pack.',
      how: 'Storage is either/or at the connector level: the bay wires to a 2.5in SATA device or an M.2 2280 NVMe card (PSREF notes the NVMe link runs PCIe 3.0 x2 through the adapter). The WWAN slot holds a modem or the factory 128GB NVMe option — never both. No battery FRU part numbers are published in PSREF/HMM, so none are listed here.',
      wiringNote: 'Connector groups shown: USB-C charge input, both SO-DIMM sockets, bay, WWAN slot, fan header and internal-battery connector. Board is powered in Studio only with DCIN wired to another part at 19V+ plus a GND return.',
      pins: [['DCIN', 'USB-C PD in', 'power', 'Charge input group (45/65W adapters)', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['SODIMM1', 'SO-DIMM A', 'signal', 'DDR4 SO-DIMM socket A (32GB max total official)', 92, 209], ['SODIMM2', 'SO-DIMM B', 'signal', 'DDR4 SO-DIMM socket B', 126, 209], ['BAY', 'Bay', 'signal', '2.5in SATA or M.2 2280 NVMe (exclusive, grouped)', 160, 209], ['WWAN', 'WWAN slot', 'signal', 'WWAN modem or factory 128GB NVMe (exclusive)', 194, 209], ['FAN', 'Fan', 'power', 'CPU fan header (grouped)', 228, 209], ['INTBAT', 'Int. battery', 'power', 'Built-in 24Wh pack connector', 262, 209]],
      specs: [['Device', 'T480 BOARD'], ['CPU option', '8th-gen U-series (FCBGA1356, Intel ARK)'], ['Memory', '2× DDR4 SO-DIMM'], ['Storage', 'SATA 2.5in XOR M.2 2280 NVMe'], ['Batteries', '24Wh internal + external pack'], ['Form', '14in laptop mainboard (grouped connectors shown)']],
      datasheet: { label: 'ThinkPad T480 Hardware Maintenance Manual — Lenovo (PDF)', url: 'https://download.lenovo.com/pccbbs/mobiles_pdf/t480_hmm_en.pdf' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'DCIN', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-14-m3', name: 'Apple MacBook Pro 14 (M3 Pro)', cat: 'Phones & Computers', aliases: ['macbook pro 14 m3 pro', 'mbp 14 m3', 'macbook pro m3'],
      voltage: 'MagSafe 3 · 72.4Wh listed (69.6Wh actual rating)', summary: 'Apple 14in pro laptop: M3 Pro silicon, Liquid Retina XDR 120Hz display, three Thunderbolt 4 ports and a 72.4Wh battery.',
      lead: 'The **MacBook Pro 14-inch with M3 Pro** (2023) pairs an 11-core CPU (5 performance + 6 efficiency) / 14-core GPU M3 Pro — configurable to 12-core CPU / 18-core GPU — with 18GB unified memory (to 36GB), 512GB SSD (to 4TB) and a 14.2in Liquid Retina XDR display (3024×1964, ProMotion to 120Hz).',
      how: 'Ports: 3× Thunderbolt 4 (to 40Gb/s), HDMI (to 8K60 / 4K240), SDXC, MagSafe 3 charging and a 3.5mm headphone jack with high-impedance support. Apple lists the battery at 72.4Wh with a footnote stating the actual rating is 69.6Wh for the 14in model — both numbers are shown here exactly as Apple prints them.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; the spec page documents no memory slots.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 4', 'signal', 'USB-C TB4 ports, to 40Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI out (to 8K@60 / 4K@240)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm with high-impedance support', 230, 195], ['DISPLAY', 'Liquid Retina XDR', 'signal', '14.2in 3024×1964, ProMotion 120Hz (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 14 M3 PRO'], ['Chip', 'M3 Pro 11-core CPU / 14-core GPU (12c/18c config)'], ['Memory', '18GB unified (to 36GB)'], ['Storage', '512GB SSD (to 4TB)'], ['Display', '14.2in Liquid Retina XDR 3024×1964 120Hz'], ['Ports', '3× TB4 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '72.4Wh listed (69.6Wh actual per Apple footnote)'], ['Weight', '1.61 kg'], ['Dimensions', '312.6 × 221.2 × 15.5 mm']],
      datasheet: { label: 'MacBook Pro (14-inch, M3 Pro) — Apple Support Specs', url: 'https://support.apple.com/en-us/117736' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-14-m3-board', name: 'MacBook Pro 14 (M3 Pro) Logic Board', cat: 'Phones & Computers', aliases: ['macbook pro m3 logic board', 'mbp14 m3 board', 'macbook pro 14 motherboard m3'],
      voltage: 'MagSafe 3 input · board rails generated on-board', summary: 'The M3 Pro logic board: Apple silicon SoC with unified memory, Apple-listed storage options, TB4/HDMI/SDXC connectors and MagSafe input.',
      lead: 'The **MacBook Pro 14-inch (M3 Pro) logic board** integrates the M3 Pro SoC with unified memory (18GB base, 36GB configurable), Apple-listed storage capacities (512GB to 4TB), and the connector set of the machine: MagSafe 3, 3× Thunderbolt 4, HDMI and SDXC.',
      how: 'Apple spec pages list unified-memory and storage configurations rather than slot/connector service options, and this entry claims no more than that: capacities are shown as Apple lists them, with no socket pinout invented. Battery is listed at 72.4Wh with Apple footnote actual rating 69.6Wh for the 14in model.',
      wiringNote: 'Connector groups shown: MagSafe input, ground, TB4 ports, HDMI, SDXC, storage group, fans and battery. Powered in Studio only with MAGSAFE wired to another part at 19V+ plus a GND return.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Charging input', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['TB', 'Thunderbolt 4', 'signal', '3× TB4 USB-C (grouped)', 92, 209], ['HDMI', 'HDMI', 'signal', 'HDMI output connector', 126, 209], ['SDXC', 'SDXC', 'signal', 'Card slot connector', 160, 209], ['SSD', 'Storage', 'signal', '512GB-4TB capacity options (Apple-listed)', 194, 209], ['FAN', 'Fans', 'power', 'Cooling fans (grouped)', 228, 209], ['BATT', 'Battery', 'power', '72.4Wh listed / 69.6Wh actual pack connector', 262, 209]],
      specs: [['Device', 'MBP14 M3 PRO BOARD'], ['SoC', 'Apple M3 Pro'], ['Memory', 'Unified 18GB (to 36GB), no slots listed'], ['Storage', '512GB-4TB options'], ['Battery', '72.4Wh listed (69.6Wh actual)']],
      datasheet: { label: 'MacBook Pro (14-inch, M3 Pro) — Apple Support Specs', url: 'https://support.apple.com/en-us/117736' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-14-m4', name: 'Apple MacBook Pro 14 (M4 Pro)', cat: 'Phones & Computers', aliases: ['macbook pro 14 m4 pro', 'mbp 14 m4', 'macbook pro m4'],
      voltage: 'MagSafe 3 · 72.4Wh listed', summary: 'M4 Pro generation: Thunderbolt 5 ports to 120Gb/s, 24GB base memory, same XDR display, 72.4Wh battery.',
      lead: 'The **MacBook Pro 14-inch with M4 Pro** (2024) steps up to a 12-core CPU (8P+4E) / 16-core GPU base chip — configurable 14-core CPU / 20-core GPU — with 24GB unified memory (48GB listed option), 512GB SSD (to 4TB) and the same 14.2in Liquid Retina XDR display (3024×1964, ProMotion 120Hz), now rated 1000 nits SDR outdoors.',
      how: 'The headline change is the ports: 3× Thunderbolt 5 (to 120Gb/s) replace TB4, alongside HDMI (8K60/4K240), SDXC, MagSafe 3 and the 3.5mm high-impedance headphone jack. Apple lists 72.4Wh; unlike the M3 page, this spec page prints no actual-rating footnote, so no second figure is claimed.',
      wiringNote: 'Diagram pins are external connector groups. Unified-memory capacities are Apple-listed configurations; the spec page documents no memory slots.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Magnetic charging input', 30, 195], ['GND', 'GND', 'power', 'Ground return', 70, 195], ['TB', '3× Thunderbolt 5', 'signal', 'USB-C TB5 ports, to 120Gb/s (grouped)', 110, 195], ['HDMI', 'HDMI', 'signal', 'HDMI out (to 8K@60 / 4K@240)', 150, 195], ['SDXC', 'SDXC slot', 'signal', 'SDXC card slot', 190, 195], ['AUDIO', 'Headphone jack', 'signal', '3.5mm with high-impedance support', 230, 195], ['DISPLAY', 'Liquid Retina XDR', 'signal', '14.2in 3024×1964, ProMotion 120Hz (grouped)', 270, 195]],
      specs: [['Device', 'MACBOOK PRO 14 M4 PRO'], ['Chip', 'M4 Pro 12-core CPU / 16-core GPU (14c/20c config)'], ['Memory', '24GB unified (48GB option)'], ['Storage', '512GB SSD (to 4TB)'], ['Display', '14.2in Liquid Retina XDR 3024×1964 120Hz'], ['Ports', '3× TB5 · HDMI · SDXC · MagSafe 3 · 3.5mm'], ['Battery', '72.4Wh listed'], ['Weight', '1.60 kg'], ['Dimensions', '312.6 × 221.2 × 15.5 mm']],
      datasheet: { label: 'MacBook Pro (14-inch, M4 Pro) — Apple Support Specs', url: 'https://support.apple.com/en-us/121553' },
      sim: { behavior: 'pc-board', w: 300, h: 210, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'laptop-macbook-pro-14-m4-board', name: 'MacBook Pro 14 (M4 Pro) Logic Board', cat: 'Phones & Computers', aliases: ['macbook pro m4 logic board', 'mbp14 m4 board', 'macbook pro 14 motherboard m4'],
      voltage: 'MagSafe 3 input · board rails generated on-board', summary: 'The M4 Pro logic board: M4 Pro SoC with unified memory, Apple-listed storage options, TB5/HDMI/SDXC connectors and MagSafe input.',
      lead: 'The **MacBook Pro 14-inch (M4 Pro) logic board** integrates the M4 Pro SoC with unified memory (24GB base, 48GB listed option), Apple-listed storage capacities (512GB to 4TB), and the machine connector set: MagSafe 3, 3× Thunderbolt 5, HDMI and SDXC.',
      how: 'As with the M3 board, Apple lists capacities rather than serviceable connectors, and this entry claims no more: no storage or memory socket pinout is invented. Battery listed at 72.4Wh; the M4 Pro spec page carries no actual-rating footnote.',
      wiringNote: 'Connector groups shown: MagSafe input, ground, TB5 ports, HDMI, SDXC, storage group, fans and battery. Powered in Studio only with MAGSAFE wired to another part at 19V+ plus a GND return.',
      pins: [['MAGSAFE', 'MagSafe 3', 'power', 'Charging input', 24, 209], ['GND', 'GND', 'power', 'Board ground', 58, 209], ['TB', 'Thunderbolt 5', 'signal', '3× TB5 USB-C (grouped)', 92, 209], ['HDMI', 'HDMI', 'signal', 'HDMI output connector', 126, 209], ['SDXC', 'SDXC', 'signal', 'Card slot connector', 160, 209], ['SSD', 'Storage', 'signal', '512GB-4TB capacity options (Apple-listed)', 194, 209], ['FAN', 'Fans', 'power', 'Cooling fans (grouped)', 228, 209], ['BATT', 'Battery', 'power', '72.4Wh listed pack connector', 262, 209]],
      specs: [['Device', 'MBP14 M4 PRO BOARD'], ['SoC', 'Apple M4 Pro'], ['Memory', 'Unified 24GB (48GB option), no slots listed'], ['Storage', '512GB-4TB options'], ['Battery', '72.4Wh listed']],
      datasheet: { label: 'MacBook Pro (14-inch, M4 Pro) — Apple Support Specs', url: 'https://support.apple.com/en-us/121553' },
      sim: { behavior: 'pc-board', w: 300, h: 220, controls: [], params: { pwrPin: 'MAGSAFE', pwrMin: 19 } } }),

    C({ slug: 'tl431', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/TL431_(TI)_in_TO-92.jpg?width=800', imgCredit: 'Photo: TL431 (TI) in TO-92.jpg by Retired electrician · CC0 · Wikimedia Commons', name: 'TL431 Programmable Reference', cat: 'Power & Modules', aliases: ['tl431', 'voltage reference', 'shunt regulator'],
      voltage: 'Cathode 2.5–36V · REF 2.495V', summary: 'The adjustable shunt reference: two resistors set any voltage from 2.495 V to 36 V.',
      lead: 'The **TL431** is a three-terminal adjustable shunt voltage reference. It sinks whatever current needed to hold its cathode at V_REF·(1+R1/R2) — with REF internally fixed at 2.495 V.',
      how: 'Wire REF to a divider tap off the cathode node: Vout = 2.495·(1 + R1/R2), where R1 goes cathode→REF and R2 REF→GND (anode). REF tied straight to cathode gives the plain 2.495 V reference. Cathode current must stay ~1–100 mA (bias through a resistor from a higher rail).',
      wiringNote: 'Series resistor from supply to cathode sets bias current. At 12 V → 5 V/10 mA: (12−5)/0.01 = 700 Ω. Vendor trap: onsemi/generic TO-92 TL431 swaps the K and REF ends vs TI — verify the exact maker\'s datasheet.' ,
      pins: [['K','Cathode (K)','power','Cathode — to load/output node',49,150],['A','Anode (A)','power','Anode — to ground side',74,150],['REF','Reference (REF)','signal','Reference input (2.495 V)',99,150]],
      specs: [['Reference','2.495 V ±1% typ'],['Range','2.5–36 V (divider-set)'],['Cathode current','1–100 mA'],['Packages','TO-92 / SOT-23']],
      datasheet: { label: 'TL431 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/tl431.pdf' },
      sim: { behavior: 'shunt-regulator', w: 148, h: 172, controls: [], params: { vref: 2.495, shuntOhms: 8 } } }),

    C({ slug: 'ds18b20', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/SparkFun_DS18B20_1.jpg?width=800', imgCredit: 'Photo: SparkFun DS18B20 1.jpg by SparkFun Electronics · CC BY 2.0 · Wikimedia Commons', name: 'DS18B20 Temperature Sensor', cat: 'Sensors', aliases: ['ds18b20', '1-wire temperature', 'one wire'],
      voltage: '3.0–5.5V · 1-Wire', summary: 'Digital thermometer on the 1-Wire bus: −55…+125 °C, 9–12 bit, parasite-power capable, many sensors share one pin.',
      lead: 'The **DS18B20** is a digital thermometer talking the Dallas/Maxim **1-Wire** protocol: every chip carries a unique 64-bit ROM code, so dozens can share a single data line with a 4.7 kΩ pull-up.',
      how: 'After a reset/presence handshake the host issues commands (Convert T 0x44, Read Scratchpad 0xBE). Conversion takes up to 750 ms at 12-bit resolution. In parasite-power mode the chip steals power from the data line through a capacitor — no VCC wire needed, but the bus needs a strong pull-up during conversion.',
      wiringNote: 'TO-92 (flat facing you): GND, DQ, VCC. Resolution is configurable 9–12 bit — 12-bit costs 750 ms per reading.',
      pins: [['GND','GND','power','Ground',20,90],['DQ','DQ (1-Wire)','signal','Data line, 4.7 kΩ pull-up to VCC',60,90],['VDD','VDD','power','3.0–5.5 V (or parasite power)',100,90]],
      specs: [['Range','−55…+125 °C'],['Accuracy','±0.5 °C (−10…+85 °C)'],['Resolution','9–12 bit (0.0625 °C @12)'],['Conversion','≤750 ms @12-bit'],['IDs','64-bit ROM per chip'],['Supply','3.0–5.5 V']],
      datasheet: { label: 'DS18B20 Programmable Resolution 1-Wire Thermometer (PDF, verified)', url: 'https://cdn-shop.adafruit.com/datasheets/DS18B20.pdf', status: 'pdf', verified: '2026-12-12' },
      sim: { behavior: 'sensor-env', w: 120, h: 105, controls: [
        { id: 'tempC', label: 'Temperature', min: -20, max: 80, def: 22, unit: '°C', step: 0.5 }], params: { tempC: 22 } } }),

    C({ slug: 'ds18b20-waterproof', name: 'DS18B20 Waterproof Probe', cat: 'Sensors', aliases: ['ds18b20 waterproof', 'ds18b20 probe', 'temperature probe'],
      voltage: '3.0–5.5V · 1-Wire', summary: 'DS18B20 in a sealed stainless-steel tube on a 1 m cable: same 1-Wire digital thermometer for wet/outdoor sensing.',
      lead: 'The **DS18B20 waterproof probe** is the same Maxim 1-Wire thermometer sealed in a stainless tube with a black cable gland. Three bare wire ends come out: red = VDD, yellow = DQ data, black = GND.',
      how: 'Identical silicon to the TO-92 DS18B20: 64-bit ROM ID, 9–12 bit conversion up to 750 ms, 4.7 kΩ pull-up on DQ. The tube adds thermal mass — readings lag air temperature changes by minutes.',
      wiringNote: 'Red → 3.3/5 V, Yellow → data pin (+4.7 kΩ pull-up to VDD), Black → GND. Submersible; keep the bare wire ends dry.',
      pins: [['VDD','VDD (red)','power','3.0–5.5 V supply',216,12],['DQ','DQ (yellow)','signal','1-Wire data, 4.7 kΩ pull-up',218,30],['GND','GND (black)','power','Ground',216,48]],
      specs: [['Range', '−55…+125 °C'], ['Accuracy', '±0.5 °C (−10…+85 °C)'], ['Probe', 'Ø6 × 50 mm stainless tube, ~1 m cable'], ['Interface', '1-Wire digital']],
      datasheet: { label: 'DS18B20 Programmable Resolution 1-Wire Thermometer (PDF, verified)', url: 'https://cdn-shop.adafruit.com/datasheets/DS18B20.pdf', status: 'pdf', verified: '2026-12-12' },
      sim: { behavior: 'sensor-env', w: 220, h: 110, controls: [
        { id: 'tempC', label: 'Temperature', min: -20, max: 80, def: 22, unit: '°C', step: 0.5 }], params: { tempC: 22 } } }),

    C({ slug: 'max31855', name: 'MAX31855 Thermocouple Module', cat: 'Sensors', aliases: ['max31855', 'thermocouple', 'k-type'],
      voltage: '3.3–5V · SPI', summary: 'SPI thermocouple-to-digital converter (K-type): screw terminal for the probe wires, 14-bit temperature −200…+1350 °C with cold-junction compensation on-chip.',
      lead: 'The **MAX31855** module reads a K-type thermocouple over SPI: the screw terminal takes the chromel/alumel wires, the SOIC-8 chip measures the hot junction and compensates using its own die temperature, and the host clocks out 14-bit temperature plus fault flags.',
      how: 'Thermocouple voltage is ~41 µV/°C — the MAX31855 amplifies it, digitises at 0.25 °C resolution and adds cold-junction compensation internally. Open-circuit, short-to-GND/VCC faults surface as status bits (and the module DO/FAULT pin on some boards).',
      wiringNote: 'Twist the thermocouple pair to the terminal (+ to +, − to −); keep the junction itself in the measured medium. SPI is 3.3 V logic (module VCC 3.3–5 V but level-shift SCK/MOSI from 5 V MCUs).',
      pins: [['VCC','VCC','power','3.3–5 V supply',48,96],['GND','GND','power','Ground',72,96],['SCK','SCK','spi','SPI clock',96,96],['CS','CS','spi','SPI chip select',120,96],['SO','SO','spi','SPI data out (temperature)',144,94]],
      specs: [['Thermocouple','K-type (other types via chip variants)'],['Range','−200…+1350 °C (K-type)'],['Resolution','0.25 °C (14-bit)'],['Interface','SPI']],
      datasheet: { label: 'MAX31855 datasheet search', url: dk('MAX31855 thermocouple converter datasheet') },
      sim: { behavior: 'sensor-env', w: 190, h: 104, controls: [
        { id: 'tempC', label: 'Temperature', min: -20, max: 300, def: 24, unit: '°C', step: 0.5 }], params: { tempC: 24 } } }),

    C({ slug: 'vl53l0x', name: 'VL53L0X Time-of-Flight', cat: 'Sensors', aliases: ['vl53l0x', 'tof', 'lidar'],
      voltage: '2.6–3.5V · I2C 0x29', summary: 'Laser ToF distance sensor: 3 cm–2 m ranged by timing 940 nm photons, I2C 0x29.',
      lead: 'The **VL53L0X** measures distance by direct time-of-flight: it pulses a 940 nm VCSEL and times the returning photons with single-photon avalanche diodes — millimetre-ish precision to 2 m in a fingernail-sized module.',
      how: 'An ST-provided tuning sequence configures the SPAD timing; range results land in registers over I2C (default 0x29, remappable via XSHUT for multi-sensor setups). Accuracy degrades on dark/angled surfaces and in sunlight — returned signal-rate (kC), not just distance, tells you trust.',
      wiringNote: 'Breakouts add a regulator (3.3–5 V in) but I2C stays 3.3 V. XSHUT is active-low shutdown/enable per sensor.',
      pins: [['VIN','VIN','power','Breakout input 3.3–5 V (chip 2.6–3.5 V via onboard regulator)',15,108],['GND','GND','power','Ground',45,108],['SCL','SCL','i2c','I2C clock',75,108],['SDA','SDA','i2c','I2C data (0x29)',105,108],['GPIO1','GPIO1','digital','Interrupt output (threshold crossing)',135,108],['XSHUT','XSHUT','digital','Shutdown control (active-low)',160,108]],
      specs: [['Range','0.03–2 m (88% white)'],['Accuracy','±3% typical'],['FOV','25°'],['Interface','I2C 0x29'],['Supply','2.6–3.5 V chip; breakout 3.3–5 V in']],
      datasheet: { label: 'VL53L0X Datasheet — ST (PDF, verified)', url: 'https://www.st.com/resource/en/datasheet/vl53l0x.pdf' },
      sim: { behavior: 'sensor-distance', w: 170, h: 122, controls: [
        { id: 'distanceCm', label: 'Distance to target', min: 3, max: 200, def: 80, unit: 'cm', step: 1 }], params: { distanceCm: 80 } } }),

    C({ slug: 'ky040-rotary-encoder', name: 'KY-040 Rotary Encoder', cat: 'Sensors', aliases: ['ky-040', 'rotary encoder', 'encoder'],
      voltage: '3.3–5V · quadrature out', summary: 'Detented knob encoder: CLK/DT quadrature pulses per detent plus a push switch. Relative position only.',
      lead: 'The **KY-040** module turns a knob into digital pulses: two channels (CLK/DT) in quadrature — whichever leads tells direction — at ~20–30 detents per revolution, plus a pushbutton.',
      how: 'Gray-code quadrature: stepping CW makes CLK lead DT by 90°. Count edges (interrupt on CLK, sample DT) for relative turns — there is no absolute position and no power-on reference. Contact bounce needs a few-ms debounce or state-table decoding.',
      wiringNote: 'CLK→interrupt pin, DT→digital, SW→digital with pull-up (active-low), + to 3.3/5 V, GND. Pull-ups 10 kΩ standard.',
      pins: [['CLK','CLK (A)','digital','Quadrature channel A',36,152],['DT','DT (B)','digital','Quadrature channel B',52,152],['SW','SW (push)','digital','Pushbutton (active-low)',68,152],['VCC','VCC (+)','power','3.3-5 V supply',84,152],['GND','GND','power','Ground',100,152]],
      specs: [['Detents','~20–30 / revolution'],['Output','Quadrature CLK/DT + switch'],['Supply','3.3–5 V'],['Switch','Active-low, pull-up']],

      datasheet: { label: 'KY-040 module datasheet search', url: dk('KY-040 rotary encoder module datasheet') },
      sim: { behavior: 'encoder', w: 136, h: 160, controls: [
        { id: 'detents', label: 'Net detents turned', min: -200, max: 200, def: 0, unit: '', step: 1 },
        { id: 'pressed', label: 'Knob pressed (SW)', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { detents: 0, pressed: 0 } } }),

    C({ slug: 'adxl345', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/SparkFun_Triple-Axis-Accelerometer-Breakout_ADXL345_09836-_01c.jpg?width=800', imgCredit: 'Photo: SparkFun Triple-Axis-Accelerometer-Breakout ADXL345 09836- 01c.jpg by SparkFun · CC BY 2.0 · Wikimedia Commons', name: 'ADXL345 Accelerometer', cat: 'Sensors', aliases: ['adxl345', 'accelerometer'],
      voltage: '2.0–3.6V chip · I2C/SPI', summary: '3-axis MEMS accelerometer ±2/4/8/16 g over I2C (0x53) or SPI — tilt, tap, free-fall.',
      lead: 'The **ADXL345** is Analog Devices\u2019 3-axis MEMS accelerometer: 13-bit measurements to ±16 g, activity/tap/free-fall interrupts, and a 32-deep FIFO, over I2C or SPI.',
      how: 'Proof masses on three axes deflect with acceleration (gravity included: tilt is just the gravity vector rotating through the axes). Registers stream at up to ±3200 Hz; DEVID 0xE5 at 0x00 confirms wiring. Like all MEMS, uncalibrated offset is several mg — zero it at rest.',
      wiringNote: 'Chip is 3.3 V max (most breakouts add regulation). I2C address 0x53 (SA0 low) or 0x54.',
      pins: [['GND','GND','power','Ground'],['VCC','VCC','power','2.0-3.6 V (breakout may accept 5 V)'],['CS','CS','spi','SPI chip-select (GND = I2C mode)'],['INT1','INT1','digital','Activity/tap interrupt 1'],['INT2','INT2','digital','Activity/tap interrupt 2'],['SDO','SDO','spi','SPI data out / I2C address select'],['SDA','SDA / SDI','i2c','I2C data or SPI MOSI'],['SCL','SCL / SCK','i2c','I2C clock or SPI clock']],
      specs: [['Axes','3 (X/Y/Z)'],['Ranges','±2/4/8/16 g'],['Resolution','13-bit full-res'],['Address','I2C 0x53/0x54'],['Supply','2.0–3.6 V']],
      datasheet: { label: 'ADXL345 3-Axis Digital Accelerometer Datasheet (PDF, verified)', url: 'https://www.sparkfun.com/datasheets/Sensors/Accelerometer/ADXL345.pdf', status: 'pdf', verified: '2026-12-12' },
      sim: { behavior: 'sensor-imu', w: 140, h: 100, controls: [
        { id: 'tiltDeg', label: 'Tilt angle', min: -90, max: 90, def: 0, unit: 'deg', step: 1 },
        { id: 'spinDps', label: 'Spin rate', min: -250, max: 250, def: 0, unit: '°/s', step: 5 }], params: { tiltDeg: 0, spinDps: 0 } } }),

    C({ slug: 'thermistor-ntc', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/NTC_bead.jpg?width=800', imgCredit: 'Photo: NTC bead.jpg by Ansgar Hellwig · CC BY-SA 2.0 de · Wikimedia Commons', name: 'NTC Thermistor 10 kΩ B3950', cat: 'Sensors', aliases: ['thermistor', 'ntc', 'temperature divider'],
      voltage: 'Passive · divider element', summary: 'Negative-tempco resistor: 10 kΩ at 25 °C, ~3.6 kΩ at 50 °C. The beta equation turns resistance into temperature.',
      lead: 'An **NTC thermistor** is a resistor whose value falls predictably with temperature. The common 10 kΩ/B3950 part is 33.6 kΩ at 0 °C and 3.6 kΩ at 50 °C — pair it with a fixed 10 kΩ in a divider and read temperature to ±0.5 °C.',
      how: 'R(T) = R₀·exp(B·(1/T − 1/T₀)) with R₀ = 10 kΩ at T₀ = 298.15 K and B ≈ 3950 K. Firmware inverts it: measure the divider voltage, recover R, then T = 1/(1/T₀ + ln(R/R₀)/B). Keep divider current under ~2.5 mW dissipation or the bead heats itself.',
      wiringNote: 'Non-polarized. Thermistor on top to VCC, 10 kΩ to GND gives voltage rising with temperature.',
      pins: [['1','Lead 1','signal','Terminal 1 (no polarity)',0,40],['2','Lead 2','signal','Terminal 2 (no polarity)',120,40]],
      specs: [['R @25 °C','10 kΩ ±1–5%'],['Beta','3950 K typical'],['Range','−40…+125 °C (part-dep.)'],['Self-heat','keep P < ~2.5 mW']],
      datasheet: { label: 'NTC thermistor datasheet search', url: dk('NTC thermistor 10k B3950 datasheet') },
      sim: { behavior: 'thermistor', w: 120, h: 80, controls: [
        { id: 'tempC', label: 'Temperature', min: -20, max: 100, def: 25, unit: '°C', step: 0.5 }], params: { tempC: 25, r0: 10000, beta: 3950 } } }),

    C({ slug: '74hc165', name: '74HC165 Parallel-In Shift Register', cat: 'Passive Components', aliases: ['74hc165', 'shift register input'],
      voltage: '2–6V logic', summary: 'Mirror of the 74HC595: 8 parallel inputs become one serial line — 8 switches/pins cost 3 MCU wires.',
      lead: 'The **74HC165** is an 8-bit parallel-in/serial-out shift register. Pulse SH/LD low to load eight parallel inputs, then clock them out one by one on QH — H first, A last.',
      how: 'While SH/LD is low the parallel data loads and clock is inhibited; each CLK rising edge (CLKINH held low) shifts toward QH. QH\u2032 is the complementary serial output for daisy-chaining.',
      wiringNote: 'Tie CLKINH and SER to GND if unused. Sample once per load frame so switch bounce settles between frames. Decouple 100 nF.',
      pins: [['1','SH/LD','digital','Shift/load control (parallel load when LOW)',0,20],['2','CLK','digital','Clock input',0,42],['3','E','digital','Parallel input E',0,64],['4','F','digital','Parallel input F',0,86],['5','G','digital','Parallel input G',0,108],['6','H','digital','Parallel input H',0,130],['7','QH\'','digital','Serial output QH\' (shifted)',0,152],['8','GND','power','Ground',0,174],['9','QH','digital','Serial output QH',170,174],['10','SER','digital','Serial data in (daisy-chain)',170,152],['11','A','digital','Parallel input A',170,130],['12','B','digital','Parallel input B',170,108],['13','C','digital','Parallel input C',170,86],['14','D','digital','Parallel input D',170,64],['15','CLKINH','digital','Clock inhibit (HIGH = clocks paused)',170,42],['16','VCC','power','Positive supply 2-6 V',170,20]],
      specs: [['Function','8-bit PISO shift register'],['Supply','2–6 V'],['Clock max','~24 MHz @5V'],['Output drive','±4 mA typ'],['Package','DIP-16 / SOIC-16']],
      datasheet: { label: 'SN74HC165 Datasheet — TI (PDF, verified)', url: 'https://www.ti.com/lit/ds/symlink/sn74hc165.pdf' },
      sim: { behavior: 'shift-in', w: 170, h: 200, controls: [{ id: 'pattern', label: 'Parallel input pattern (A=LSB)', min: 0, max: 255, def: 181, unit: '', step: 1 }], params: { pattern: 181 } } }),

    C({ slug: 'max7219', name: 'MAX7219 LED Display Driver', cat: 'Actuators & Displays', aliases: ['max7219', 'led driver'],
      voltage: '4.5–5.5V · 3-wire serial', summary: 'Drives 8 seven-segment digits or an 8×8 LED matrix from 3 wires — multiplexing and brightness in hardware.',
      lead: 'The **MAX7219** drives eight 7-segment digits or an 8×8 LED matrix from a simple 3-wire serial link, handling multiplexing, segment decoding and brightness internally.',
      how: 'While CS is low, bits enter DIN on CLK rising edges; raising CS latches a 16-bit word (address + data): decode mode, intensity, scan limit, shutdown. One chip multiplexes all digits at ~800 Hz+. Segment current is set by RSET on the module.',
      wiringNote: 'Module VCC is 5 V — 3.3 V logic is borderline on some units (level-shift to be safe). Add 10 µF + 100 nF at VCC; matrix current bursts are real.',
      pins: [['VCC','VCC','power','4.5–5.5 V supply'],['GND','GND','power','Ground'],['DIN','DIN','spi','Serial data in'],['CS','CS / LOAD','spi','Latch on rising CS'],['CLK','CLK','spi','Serial clock'],['DOUT','DOUT','digital','Serial out → next module DIN (OUT header, top pad)']],
      specs: [['Drives','8-digit 7-seg or 8×8 matrix'],['Serial','16-bit words'],['Intensity','16 levels'],['Supply','4.5–5.5 V']],
      datasheet: { label: 'MAX7219/MAX7221 Serially Interfaced LED Display Driver (PDF, verified)', url: 'https://cdn-shop.adafruit.com/datasheets/MAX7219.pdf', status: 'pdf', verified: '2026-12-12' },
      sim: { behavior: 'max7219', w: 284, h: 78, controls: [{ id: 'value', label: 'Displayed value', min: 0, max: 9999, def: 1234, unit: '', step: 1 }, { id: 'brightness', label: 'Intensity', min: 0, max: 15, def: 8, unit: '', step: 1 }], params: { value: 1234, brightness: 8 } } }),

    C({ slug: 'tm1637', name: 'TM1637 4-Digit Display Module', cat: 'Actuators & Displays', aliases: ['tm1637', '7 segment display'],
      voltage: '3.3–5V · CLK/DIO 2-wire', summary: 'Runs four-digit seven-segment clock displays over just two wires (CLK/DIO — not I2C, despite looking like it).',
      lead: 'The **TM1637** is a cheap LED-driver chip that runs four-digit seven-segment displays over two wires. Its bus mimics I2C timing but is proprietary — there is no address byte.',
      how: 'The host writes segment data per digit (with ACK), then a display-control byte 0x88|brightness turns it on. The colon point is a bit in digit 3\u2019s data byte. Key-scan exists on-chip but most modules don\u2019t expose it.',
      wiringNote: 'CLK/DIO usually work with MCU internal pull-ups; add 4.7 kΩ for long wires. Power at your logic voltage class (3.3 or 5 V).',
      pins: [['CLK','CLK','digital','Clock (proprietary, not I2C)'],['DIO','DIO','signal','Data with ACK'],['VCC','VCC','power','3.3–5 V'],['GND','GND','power','Ground']],
      specs: [['Digits','4 on module'],['Interface','CLK/DIO proprietary'],['Brightness','8 levels'],['Supply','3.3–5 V module']],
      datasheet: { label: 'TM1637 Datasheet — Titan Micro via LCSC (PDF, verified)', url: 'https://datasheet.lcsc.com/datasheet/pdf/02336ea48ea44ca18c72517dd3cb7b47.pdf?productCode=C318791' },
      sim: { behavior: 'tm1637', w: 160, h: 100, controls: [{ id: 'value', label: 'Displayed value', min: 0, max: 9999, def: 1200, unit: '', step: 1 }, { id: 'brightness', label: 'Brightness', min: 0, max: 7, def: 5, unit: '', step: 1 }], params: { value: 1200, brightness: 5 } } }),

    C({ slug: 'l293d', name: 'L293D Quad Half-H Driver', cat: 'Passive Components', aliases: ['l293d', 'motor driver ic'],
      voltage: 'Logic 4.5–7V · motor 4.5–36V', summary: 'Two full H-bridges in a DIP-16: run two DC motors at 600 mA/channel from logic pins.',
      lead: 'The **L293D** is a quad half-H driver: two full H-bridges that let a microcontroller run two DC motors with direction and PWM speed pins.',
      how: 'Per bridge: EN high + IN1\u2260IN2 drives one way, IN1=IN2 brakes, EN low coasts — PWM the EN pin for speed. The D suffix adds internal clamp diodes, but Darlington outputs still drop ~1.4 V per side and heat up.',
      wiringNote: 'Tie ALL GND pins (4, 5, 12, 13). VCC1 (pin 16) is 5 V logic, VCC2 (pin 8) is the motor rail — don\u2019t confuse them. Bulk cap at VCC2, common ground.',
      pins: [['1','1EN','pwm','Enable bridge A',0,24],['2','1IN','digital','Direction A1',0,48],['3','1OUT','signal','Motor A +',0,72],['4','GND','power','Ground',0,96],['5','GND','power','Ground',0,120],['6','2OUT','signal','Motor A \u2212',0,144],['7','2IN','digital','Direction A2',0,168],['8','VCC2','power','Motor supply 4.5–36 V',0,192],['9','2EN','pwm','Enable bridge B',190,192],['10','3IN','digital','Direction B1',190,168],['11','3OUT','signal','Motor B +',190,144],['12','GND','power','Ground',190,120],['13','GND','power','Ground',190,96],['14','4OUT','signal','Motor B \u2212',190,72],['15','4IN','digital','Direction B2',190,48],['16','VCC1','power','Logic 4.5–7 V',190,24]],
      specs: [['Channels','4 half-H = 2 full bridges'],['Continuous','600 mA/ch'],['Peak','1.2 A/ch'],['Motor supply','4.5–36 V'],['Dropout','~1.4 V/side'],['Package','DIP-16']],
      datasheet: { label: 'L293D Datasheet — TI (PDF, verified)', url: 'https://www.ti.com/lit/ds/symlink/l293d.pdf' },
      sim: { behavior: 'motor', w: 190, h: 220, controls: [{ id: 'speedA', label: 'Motor A drive', min: -100, max: 100, def: 60, unit: '%', step: 5 }, { id: 'speedB', label: 'Motor B drive', min: -100, max: 100, def: -60, unit: '%', step: 5 }], params: { speedA: 60, speedB: -60 } } }),

    C({ slug: 'tb6612fng', name: 'TB6612FNG Motor Driver Module', cat: 'Actuators & Displays', aliases: ['tb6612', 'tb6612fng'],
      voltage: 'Motor 2.5–13.5V · logic 2.7–5.5V', summary: 'Dual MOSFET H-bridge: the cool, efficient L298N replacement — 1.2 A average per channel.',
      lead: 'The **TB6612FNG** is Toshiba\u2019s dual MOSFET H-bridge — the efficient replacement for L298N/L293D in small robots, rated 1.2 A average per channel.',
      how: 'PWMA/PWMB carry PWM speed; AIN1/2 (BIN1/2) set direction: unequal drives, equal with PWM high shorts-brakes, STBY low puts everything in standby. MOSFET outputs drop only ~0.5 \u03a9\u00d7I, so far less heat than bipolar bridges.',
      wiringNote: 'VM (motor) and VCC (logic) are separate rails — a very common beginner fire. Tie STBY high to run. Bulk electrolytic at VM, common GND, never exceed 13.5 V on VM.',
      pins: [['VM','VM','power','Motor supply 2.5-13.5 V',30,6],['VCC','VCC','power','Logic supply 2.7-5.5 V',52,6],['GND','GND','power','Ground',74,6],['AO1','AO1','power','Motor A out 1',96,6],['AO2','AO2','power','Motor A out 2',118,6],['BO2','BO2','power','Motor B out 2',140,6],['BO1','BO1','power','Motor B out 1',162,6],['PWMA','PWMA','pwm','PWM speed A',30,124],['AIN2','AIN2','digital','Input A2',52,124],['AIN1','AIN1','digital','Input A1',74,124],['STBY','STBY','digital','Standby (LOW = off)',96,124],['BIN1','BIN1','digital','Input B1',118,124],['BIN2','BIN2','digital','Input B2',140,124],['PWMB','PWMB','pwm','PWM speed B',162,124]],
      specs: [['Bridges','Dual MOSFET H-bridge'],['Motor VM','2.5–13.5 V'],['Current','1.2 A avg / 3.2 A peak per ch'],['RDS(on)','~0.5 \u03a9 typ'],['Logic VCC','2.7–5.5 V']],
      datasheet: { label: 'TB6612FNG datasheet search', url: dk('TB6612FNG Toshiba datasheet') },
      sim: { behavior: 'motor', w: 190, h: 130, controls: [{ id: 'speedA', label: 'Motor A drive', min: -100, max: 100, def: 60, unit: '%', step: 5 }, { id: 'speedB', label: 'Motor B drive', min: -100, max: 100, def: -60, unit: '%', step: 5 }], params: { speedA: 60, speedB: -60 } } }),

    C({ slug: 'pca9685', name: 'PCA9685 16-Channel PWM Driver', cat: 'Actuators & Displays', aliases: ['pca9685', 'servo driver'],
      voltage: 'Logic 2.3–5.5V · I2C 0x40–0x7F', summary: '16 channels of 12-bit PWM over I2C — a whole robot arm of servos from two wires.',
      lead: 'The **PCA9685** is a 16-channel, 12-bit PWM controller on I2C: one chip can drive sixteen servos, all from SDA/SCL.',
      how: 'Each channel has ON/OFF 12-bit counters clocked by a prescaled free-running oscillator (24–1526 Hz); a servo centre pulse (1.5 ms at 50 Hz) is count \u2248307/4096. Full-on/full-off bits override counters. OE gates all outputs at once.',
      wiringNote: 'Logic VCC \u2260 servo V+ rail: servos need their own stiff 5–6 V supply (amps!) with bulk capacitance, common GND. Address straps A0–A5 set 0x40–0x7F. OE LOW = outputs on.',
      pins: [['GND','GND','power','Ground',7,24],['VCC','VCC','power','Logic supply 3.3-5 V',7,36],['SCL','SCL','i2c','I2C clock',7,48],['SDA','SDA','i2c','I2C data',7,60],['OE','OE (overline)','digital','Output enable (active-low)',7,72],['V+','V+','power','Servo power rail 5-6 V (header pin; also on the green V+ screw terminal)',7,84]],
      specs: [['Channels','16'],['Resolution','12-bit per channel'],['PWM freq','24–1526 Hz'],['Address','0x40–0x7F'],['Output','25 mA sink class/pin']],
      datasheet: { label: 'PCA9685 Datasheet — NXP (PDF, verified)', url: 'https://www.nxp.com/docs/en/data-sheet/PCA9685.pdf' },
      sim: { behavior: 'pca9685', w: 220, h: 96, controls: [{ id: 'freqHz', label: 'PWM frequency', min: 24, max: 1526, def: 50, unit: 'Hz', step: 1 }, { id: 'pulseUs', label: 'Ch0 pulse width', min: 500, max: 2500, def: 1500, unit: '\u00b5s', step: 10 }], params: { freqHz: 50, pulseUs: 1500 } } }),

    C({ slug: 'ina219', name: 'INA219 Current/Power Monitor', cat: 'Sensors', aliases: ['ina219', 'power monitor'],
      voltage: 'Chip 3–5.5V · bus 0–26V · I2C', summary: 'High-side voltage, shunt current and power over I2C — watch a battery or motor\u2019s appetite in real numbers.',
      lead: 'The **INA219** measures high-side voltage, shunt current and computed power over I2C — the standard way to watch a battery or a motor\u2019s appetite.',
      how: 'Load current flows through the module\u2019s shunt; the chip digitizes the mV drop across it plus the bus voltage, and on-chip calibration produces current (mA) and power (mW) readings directly.',
      wiringNote: 'VIN+ goes toward the source, VIN\u2212 toward the load — current passes THROUGH the module, it is not paralleled. Bus can be 26 V while VCC stays 3.3 V.',
      pins: [['VCC','VCC','power','3–5.5 V supply'],['GND','GND','power','Ground'],['SCL','SCL','i2c','I2C clock'],['SDA','SDA','i2c','I2C data (0x40 typ)'],['VIN+','VIN+','signal','Toward supply in'],['VIN\u2212','VIN\u2212','signal','Toward load return (via shunt)']],
      specs: [['Bus voltage','0–26 V'],['Shunt range','\u00b140\u2013320 mV programmable'],['ADC','9–12-bit programmable'],['Module shunt','0.1 \u03a9 typ'],['Address','I2C 0x40–0x4F']],
      datasheet: { label: 'INA219 Datasheet — TI (PDF, verified)', url: 'https://www.ti.com/lit/ds/symlink/ina219.pdf' },
      sim: { behavior: 'sensor-power', w: 160, h: 110, controls: [{ id: 'busV', label: 'Bus voltage', min: 0, max: 26, def: 12, unit: 'V', step: 0.1 }, { id: 'loadA', label: 'Load current', min: 0, max: 3, def: 0.5, unit: 'A', step: 0.05 }], params: { busV: 12, loadA: 0.5 } } }),

    C({ slug: 'sx1278', name: 'SX1278 LoRa Module (433 MHz)', cat: 'Power & Modules', aliases: ['sx1278', 'lora', 'sx1276'],
      voltage: '3.3V ONLY · SPI', summary: 'Semtech LoRa transceiver: kilometres of range at tens of bits per second over SPI.',
      lead: 'The **SX1278** is Semtech\u2019s LoRa transceiver: kilometers of range at tens of bits per second, or FSK at up to 300 kbps — the radio in most 433 MHz LoRa modules.',
      how: 'The host configures frequency, spreading factor (SF7–12), bandwidth and sync word over SPI registers; DIO0 interrupts signal TxDone/RxDone. Higher SF trades airtime for sensitivity (\u2248\u2212137 dBm). The packet engine handles preamble/sync/CRC in hardware.',
      wiringNote: '3.3 V only — power and logic. Fit the antenna before transmitting (the PA destroys itself into an open). Module padouts vary wildly — trust silkscreen, not tutorials.',
      pins: [['3V3','3V3','power','3.3 V supply',8,43],['GND','GND','power','Ground',8,61],['MOSI','MOSI','spi','SPI MOSI',8,79],['MISO','MISO','spi','SPI MISO',8,97],['SCK','SCK','spi','SPI clock',8,115],['NSS','NSS','spi','SPI chip select',152,133],['RST','RST','digital','Reset (active-low)',152,115],['DIO0','DIO0','digital','Interrupt',152,97],['DIO1','DIO1','digital','Interrupt',152,79],['DIO2','DIO2','digital','Interrupt',152,61]],
      specs: [['Band','410–525 MHz (SX1278)'],['Sensitivity','\u2212137 dBm (SF12/BW125)'],['TX power','+20 dBm PA_BOOST'],['LoRa rate','~0.018–37.5 kbps'],['FSK','300 kbps']],
      datasheet: { label: 'SX1278 product page — Semtech', url: 'https://www.semtech.com/products/wireless-rf/lora-connect/sx1278' },
      sim: { behavior: 'lora', w: 160, h: 180, controls: [{ id: 'sf', label: 'Spreading factor', min: 7, max: 12, def: 9, unit: '', step: 1 }, { id: 'txDbm', label: 'TX power', min: 5, max: 20, def: 14, unit: 'dBm', step: 1 }, { id: 'rssi', label: 'RSSI', min: -140, max: -40, def: -87, unit: 'dBm', step: 1 }], params: { sf: 9, txDbm: 14, rssi: -87 } } }),

    C({ slug: 'sim800l', name: 'SIM800L GSM/GPRS Module', cat: 'Power & Modules', aliases: ['sim800l', 'gsm', 'gprs'],
      voltage: 'Core 3.4–4.4V · TX bursts ~2A · UART AT', summary: 'A complete quad-band GSM/GPRS modem on a UART: AT commands in, SMS/data out — with famous 2 A TX bursts.',
      lead: 'The **SIM800L** is a complete quad-band GSM/GPRS modem on a UART: send it AT commands and it registers on a cell network, sends SMS and opens data connections.',
      how: 'All control is text AT commands (AT+CSQ, AT+CMGS=\u2026) over 115200-baud UART. The module camps on the network and bursts its PA in 577 \u00b5s slots — hence the famous 2 A supply spikes.',
      wiringNote: 'Feed VCC from a stiff 3.4–4.4 V rail with \u22651000 \u00b5F at the module (5 V boards exist with an onboard regulator — verify yours). Antenna connected before TX; common GND.',
      pins: [['VCC','VCC','power','3.4-4.4 V core (regulator boards vary) - needs 2 A peaks',48,173],['GND','GND','power','Ground',68,173],['TXD','TXD','uart','Module TX (2.8 V logic!)',88,173],['RXD','RXD','uart','Module RX (2.8 V logic - level-shift)',108,173],['RST','RST','power','Power key / reset pulse',128,173]],
      specs: [['Bands','850/900/1800/1900 MHz'],['Supply','3.4–4.4 V'],['UART','115200 default auto-baud'],['Peak TX','~2 A bursts']],
      datasheet: { label: 'SIM800L hardware design search', url: dk('SIM800L SIMCom hardware design datasheet') },
      sim: { behavior: 'gsm', w: 160, h: 180, controls: [{ id: 'registered', label: 'Registered on network', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }, { id: 'signalCsq', label: 'Signal quality (CSQ)', min: 0, max: 31, def: 19, unit: '', step: 1 }], params: { registered: 1, signalCsq: 19 } } }),

    C({ slug: 'w5500', name: 'W5500 Ethernet Module', cat: 'Power & Modules', aliases: ['w5500', 'ethernet'],
      voltage: '3.3V ONLY · SPI · 10/100BASE-T', summary: 'Hardwired TCP/IP in silicon: 8 socket buffers live in the chip, the MCU just moves bytes over SPI.',
      lead: 'The **W5500** is a hardwired TCP/IP Ethernet controller: the whole protocol stack lives in the chip, so a small MCU just reads and writes socket registers over SPI.',
      how: 'Each of 8 hardware sockets has its own TX/RX buffers (32 KB total). The chip handles ARP, retransmission and checksums; PHY auto-negotiates 10/100 with auto-MDIX on the module.',
      wiringNote: '3.3 V only on power and SPI logic. Magnetics are required external parts (on the module) — the bare chip cannot drive the wire alone.',
      pins: [['3V3','3V3','power','3.3 V supply',27,173],['GND','GND','power','Ground',42,173],['CS','CS','spi','SPI chip select',57,173],['SCK','SCK','spi','SPI clock',72,173],['MOSI','MOSI','spi','SPI MOSI',87,173],['MISO','MISO','spi','SPI MISO',102,173],['INT','INT','digital','Interrupt',117,173],['RST','RST','digital','Reset (active-low)',132,173]],
      specs: [['Ethernet','10BASE-T/100BASE-TX'],['Stack','Hardwired TCP/IP\u00b7UDP\u00b7ICMP'],['Sockets','8 independent'],['Buffers','32 KB total'],['Supply','3.0–3.6 V']],
      datasheet: { label: 'W5500 Datasheet — WIZnet (PDF, verified)', url: 'https://docs.wiznet.io/assets/files/W5500_ds_v110e-226ffec190c588b69f88d629789585e1.pdf' },
      sim: { behavior: 'ethernet', w: 160, h: 180, controls: [{ id: 'linkUp', label: 'Link up', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }, { id: 'throughputMbps', label: 'Throughput', min: 0, max: 100, def: 40, unit: 'Mbps', step: 5 }], params: { linkUp: 1, throughputMbps: 40 } } }),

    C({ slug: 'sd-card-module', name: 'microSD Card Module (SPI)', cat: 'Power & Modules', aliases: ['sd card', 'microsd module'],
      voltage: 'Card 3.3V · module VCC 3.3/5V w/ regulator', summary: 'A microSD socket broken out to six SPI pins — mass storage for data loggers, FAT handled by host libraries.',
      lead: 'The common **microSD module** breaks a microSD socket out to six SPI pins — mass storage for data loggers, with the FAT filesystem handled by a host library.',
      how: 'In SPI mode the host clocks commands (CMD0/CMD17/CMD24\u2026) framed by CS; init runs at 400 kHz before raising speed. All filesystem logic (FAT32) is in MCU firmware, not on the module.',
      wiringNote: 'Bare socket pins are 3.3 V only — only modules with an onboard regulator AND level shifter accept 5 V VCC. Decouple 100 nF + 10 \u00b5F; don\u2019t yank cards mid-write.',
      pins: [['GND','GND','power','Ground',40,173],['VCC','VCC','power','3.3 V logic (module may take 5 V)',56,173],['CS','CS','spi','SPI chip select',72,173],['SCK','SCK','spi','SPI clock',88,173],['MOSI','MOSI','spi','SPI MOSI (order varies by SKU - read silkscreen)',104,173],['MISO','MISO','spi','SPI MISO',120,173]],
      specs: [['Interface','SPI mode'],['Card supply','3.3 V'],['Init clock','400 kHz then faster'],['Filesystem','FAT12/16/32 via host']],
      datasheet: { label: 'microSD module datasheet search', url: dk('microSD card module SPI datasheet') },
      sim: { behavior: 'sdcard', w: 160, h: 180, controls: [{ id: 'inserted', label: 'Card inserted', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }, { id: 'usedPct', label: 'Card used', min: 0, max: 100, def: 35, unit: '%', step: 1 }], params: { inserted: 1, usedPct: 35 } } }),

    C({ slug: 'dfplayer-mini', name: 'DFPlayer Mini MP3 Module', cat: 'Actuators & Displays', aliases: ['dfplayer', 'dfplayer mini', 'mp3 module', 'yx5300'],
      voltage: '3.2–5V · UART 9600 + IO trigger', summary: 'Tiny MP3 player module: microSD on board, 3 W speaker amp, UART commands or IO-triggered tracks — the hobby-project sound board.',
      lead: 'The **DFPlayer Mini** is a complete MP3/WAV player on a 20×20 mm board: microSD slot covering most of the face, a 3 W mono speaker amplifier, and either serial commands (9600 baud) or simple IO pins that play numbered tracks.',
      how: 'Tracks live on microSD (FAT16/32, ≤32 GB) as 0001.mp3… style names. UART protocol: 0x7E frame, CMD byte (play 0x03, volume 0x06…), checksum. IO_1/IO_2 trigger tracks without a library at reduced volume; BUSY goes LOW while playing.',
      wiringNote: 'Power from a stiff 5 V rail (TX bursts + amp peaks); speaker 3–8 Ω on SPK_1/SPK_2 (floating outputs — never ground either). TTL UART is 3.3 V.',
      pins: [['VCC','VCC','power','3.2–5 V supply',4,32],['RX','RX','uart','UART RX (9600 baud)',4,48],['TX','TX','uart','UART TX / BUSY status',4,64],['DAC_R','DAC_R','signal','Line out right',4,80],['DAC_L','DAC_L','signal','Line out left',4,96],['SPK_1','SPK_1 (+SPK)','power','Speaker + (floating)',4,112],['GND','GND','power','Ground',4,128],['SPK_2','SPK_2 (-SPK)','power','Speaker - (floating, never GND)',4,144],['BUSY','BUSY','digital','Busy output (LOW while playing)',156,32],['USB-','USB-','signal','USB data -',156,48],['USB+','USB+','signal','USB data +',156,64],['ADKEY2','ADKEY_2','analog-in','AD key 2',156,80],['ADKEY1','ADKEY_1','analog-in','AD key 1',156,96],['IO_2','IO_2','digital','IO trigger track 2',156,112],['GND2','GND','power','Ground',156,128],['IO_1','IO_1','digital','IO trigger track 1',156,144]],
      specs: [['Audio','MP3/WAV (folder/track naming)'],['Storage','microSD FAT16/32 ≤32 GB'],['Amplifier','3 W mono, 3–8 Ω speaker'],['Control','UART 9600 baud + IO triggers'],['Supply','3.2–5 V']],
      datasheet: { label: 'DFPlayer Mini documentation — DFRobot', url: dk('DFPlayer Mini DFR0299 datasheet') },
      sim: { behavior: 'none', w: 160, h: 160, controls: [], params: {} } }),

    C({ slug: '24c02', name: '24C02 I2C EEPROM (256B)', cat: 'Passive Components', aliases: ['24c02', 'eeprom', '24c02n'],
      voltage: '1.8–5.5V · I2C 0x50', summary: '256 bytes of I2C non-volatile memory: the fridge-magnet of config storage, found in modules everywhere.',
      lead: 'The **24C02** is a 256-byte I2C EEPROM — the fridge-magnet of nonvolatile config memory, found in monitors, chargers and module boards everywhere.',
      how: 'Random-access byte/page writes and sequential reads over I2C; during the internal write cycle (~5 ms) the chip NACKs — poll for ACK instead of fixed delays. Page writes wrap within the 8-byte page if you overrun it.',
      wiringNote: '4.7 k\u03a9 pull-ups on SDA/SCL; WP to GND to allow writes (HIGH silently protects). Pins 1\u20133 strap behaviour varies by vendor — follow your exact table.',
      pins: [['1','A0/NC','digital','Address strap A0 (vendor-dep!)',0,28],['2','A1/NC','digital','Address strap A1',0,58],['3','A2/NC','digital','Address strap A2',0,88],['4','GND','power','Ground (VSS)',0,118],['5','SDA','i2c','I2C data',140,118],['6','SCL','i2c','I2C clock',140,88],['7','WP','digital','Write-protect (HIGH = read-only)',140,58],['8','VCC','power','1.8–5.5 V supply',140,28]],
      specs: [['Capacity','2 Kbit = 256 Byte'],['Address','0x50 + straps where fitted'],['Page write','8 Byte'],['Endurance','~1M cycles'],['Supply','1.8–5.5 V']],
      datasheet: { label: 'AT24C02 datasheet search', url: dk('AT24C02 Microchip datasheet') },
      sim: { behavior: 'eeprom-24c02', w: 140, h: 140, controls: [{ id: 'addr', label: 'Address', min: 0, max: 255, def: 0, unit: '', step: 1 }, { id: 'storedByte', label: 'Stored byte', min: 0, max: 255, def: 65, unit: '', step: 1 }], params: { addr: 0, storedByte: 65 } } }),

    C({ slug: 'ft232r', name: 'FT232R USB-UART Module', cat: 'Power & Modules', aliases: ['ft232r', 'ftdi', 'usb serial'],
      voltage: 'USB 5V in · IO 5V/3.3V configurable', summary: 'FTDI\u2019s USB-to-UART bridge: plug in and the OS gains a virtual COM port wired straight to your MCU.',
      lead: 'The **FT232R** is FTDI\u2019s USB-to-UART bridge: plug it in and the OS gains a virtual COM port wired straight to your MCU\u2019s serial pins.',
      how: 'The R variant integrates its own oscillator and configuration EEPROM (baud defaults, pin inversion, IO voltage), so no crystal is needed. Drivers present a COM/VCP; the chip handles USB framing, buffers and modem lines.',
      wiringNote: 'Pin order and IO voltage vary by breakout — verify silkscreen and whether VCC is USB 5 V or a 3.3 V jumper setting. Cross TX\u2194RX. USB ground is the signal ground.',
      pins: [['RX','RX','uart','Target RX pad (silk RX)'],['GND','GND','power','Ground'],['RXI','RX-I','uart','FT232 RXD input pad'],['TXO','TX-O','uart','FT232 TXD output pad'],['3V3','3.3V','power','3.3 V rail out (slider-selected)'],['TX','TX','uart','Target TX pad (silk TX)']],
      specs: [['USB','USB 2.0 full-speed 12 Mb/s'],['UART','300 baud\u20133 Mbaud chip'],['IO voltage','5/3.3/2.5/1.8 V configurable'],['Supply','3.3–5.25 V']],
      datasheet: { label: 'FT232R Datasheet — FTDI (PDF)', url: 'https://ftdichip.com/wp-content/uploads/2020/08/DS_FT232R.pdf' },
      sim: { behavior: 'usb-uart', w: 150, h: 130, controls: [{ id: 'connected', label: 'USB connected', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }, { id: 'baud', label: 'Baud', min: 9600, max: 921600, def: 115200, unit: '', step: 1, kind: 'logselect' }], params: { connected: 1, baud: 115200 } } }),

    C({ slug: 'mcp23017', name: 'MCP23017 I2C IO Expander', cat: 'Passive Components', aliases: ['mcp23017', 'io expander'],
      voltage: '1.7–5.5V · I2C 0x20–0x27 · 16 GPIO', summary: 'Two I2C wires become sixteen GPIO pins — keypads, LEDs and buttons hang off it when the MCU runs out of pins.',
      lead: 'The **MCP23017** turns two I2C wires into sixteen GPIO pins — keypads, LEDs and buttons hang off it when the MCU runs out of pins.',
      how: 'The host writes registers (direction, output latches, interrupt control) over I2C and reads GPIO ports for inputs. Interrupt-on-change flags INTA/INTB so the MCU needn\u2019t poll. Internal 100 k\u03a9 pull-ups are register-selectable.',
      wiringNote: 'RESET must be held HIGH or the chip sits in reset. GPIO levels follow VCC \u2014 don\u2019t feed 5 V banks into a 3.3 V-powered chip. 4.7 k\u03a9 I2C pull-ups.',
      pins: [['GPB0','GPB0','digital','Port B bit 0',0,20],['GPB1','GPB1','digital','Port B bit 1',0,40],['GPB2','GPB2','digital','Port B bit 2',0,60],['GPB3','GPB3','digital','Port B bit 3',0,80],['GPB4','GPB4','digital','Port B bit 4',0,100],['GPB5','GPB5','digital','Port B bit 5',0,120],['GPB6','GPB6','digital','Port B bit 6',0,140],['GPB7','GPB7','digital','Port B bit 7',0,160],['VDD','VDD (VCC)','power','Positive supply 1.8-5.5 V',0,180],['VSS','VSS (GND)','power','Ground',0,200],['NC','NC','digital','No internal connection',0,220],['SCL','SCL','i2c','I2C clock',0,240],['SDA','SDA','i2c','I2C data',0,260],['NC2','NC2','digital','No internal connection',0,280],['A0','A0','digital','Hardware address bit A0',190,280],['A1','A1','digital','Hardware address bit A1',190,260],['A2','A2','digital','Hardware address bit A2',190,240],['RESET','RESET','digital','Reset (active-low)',190,220],['INTB','INTB','digital','Port B interrupt out (open-drain)',190,200],['INTA','INTA','digital','Port A interrupt out (open-drain)',190,180],['GPA0','GPA0','digital','Port A bit 0',190,160],['GPA1','GPA1','digital','Port A bit 1',190,140],['GPA2','GPA2','digital','Port A bit 2',190,120],['GPA3','GPA3','digital','Port A bit 3',190,100],['GPA4','GPA4','digital','Port A bit 4',190,80],['GPA5','GPA5','digital','Port A bit 5',190,60],['GPA6','GPA6','digital','Port A bit 6',190,40],['GPA7','GPA7','digital','Port A bit 7',190,20]],
      specs: [['GPIO','16 (2\u00d78 ports)'],['Address','0x20–0x27 (A2A1A0)'],['I2C','100/400 kHz, 1.7 MHz HS'],['Supply','1.7–5.5 V'],['Interrupts','Interrupt-on-change']],
      datasheet: { label: 'MCP23017 datasheet search', url: dk('MCP23017 datasheet DS20001952') },
      sim: { behavior: 'io-expander', w: 190, h: 300, controls: [{ id: 'patternA', label: 'Port A outputs', min: 0, max: 255, def: 170, unit: '', step: 1 }, { id: 'patternB', label: 'Port B outputs', min: 0, max: 255, def: 85, unit: '', step: 1 }], params: { patternA: 170, patternB: 85 } } }),

    C({ slug: 'mg996r', name: 'MG996R High-Torque Servo', cat: 'Actuators & Displays', aliases: ['mg996r', 'servo metal gear'],
      voltage: '4.8–7.2V · PWM signal', summary: 'The metal-gear big brother of the SG90: same three wires, roughly five times the torque.',
      lead: 'The **MG996R** is the metal-gear big brother of the SG90: same three wires and pulse protocol, roughly five times the torque for robot arms and steering.',
      how: 'Command is pulse width, not voltage: each 20 ms frame, ~1.0 ms \u2248 0\u00b0, 1.5 ms \u2248 90\u00b0, 2.0 ms \u2248 180\u00b0. Onboard electronics compare the pulse to a shaft potentiometer and drive the motor (through three metal gears) until they match.',
      wiringNote: 'Power from a separate stiff 5\u20136 V supply rated \u22652.5\u20133 A per servo under load \u2014 never the MCU 5 V pin \u2014 with common ground. Bulk cap at the connector tames stall dips.',
      pins: [['SIG','Signal (orange)','pwm','50 Hz PWM, 1\u20132 ms pulse = 0\u2013180\u00b0',163,25],['VCC','VCC (red)','power','4.8\u20137.2 V supply',163,50],['GND','GND (brown)','power','Ground',163,75]],
      specs: [['Torque','9.4 kg\u00b7cm @4.8V \u00b7 11 @6V'],['Speed','0.17 s/60\u00b0 @4.8V'],['Gears','Metal'],['Weight','~55 g'],['Supply','4.8\u20137.2 V'],['Stall','~2.5 A @6V class']],
      datasheet: { label: 'MG996R servo datasheet search', url: dk('MG996R servo TowerPro datasheet') },
      sim: { behavior: 'servo', w: 170, h: 118, controls: [{ id: 'targetDeg', label: 'Target angle', min: 0, max: 180, def: 90, unit: 'deg', step: 1 }], params: { targetDeg: 90, angle: 90 } } }),

    C({ slug: 'max30102', name: 'MAX30102 Pulse Oximeter', cat: 'Sensors', aliases: ['max30102', 'heart rate', 'spo2'],
      voltage: 'Module 3.3–5V · I2C 0x57', summary: 'Optical heart-rate + SpO2 in one chip: red/IR PPG with a 32-deep FIFO over I2C.',
      lead: 'The **MAX30102** is an integrated optical pulse-oximetry chip that measures heart rate and blood oxygen (SpO2) from a fingertip. Red and infrared emitters plus a photodetector and FIFO do in one 5\u00d75 mm part what discrete PPG front-ends struggle to.',
      how: 'The LEDs pulse into the finger in sequence and the photodetector samples reflected light for each wavelength. Pulsatile blood flow modulates absorption (the AC component) on a large DC tissue background. Heart rate comes from periodicity; SpO2 uses the red/IR ratio-of-ratios against a calibration curve.',
      wiringNote: '3.3 V logic on breakouts; I2C pull-ups required. The finger must cover the window firmly and still — motion and ambient light are the main failure modes. Not a medical device.',
      pins: [['VIN','VIN','power','Module 3.3–5 V (onboard regs)',0,20],['GND','GND','power','Ground',0,45],['SCL','SCL','i2c','I2C clock',0,70],['SDA','SDA','i2c','I2C data',0,95],['INT','INT','digital','Data-ready / FIFO interrupt',120,50],['RD','RD','digital','Data-ready input (clone breakout pin; often unconnected)',120,74]],
      specs: [['Channels','Red 660 nm + IR 880 nm PPG'],['Interface','I2C 0x57'],['Sample rates','50\u20133200 sps'],['FIFO','32-deep'],['Supply','VDD 1.8 V core, LED 2.8\u20135 V']],
      datasheet: { label: 'MAX30102 Pulse Oximeter & Heart-Rate Sensor Datasheet (PDF, verified)', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX30102.pdf', status: 'pdf', verified: '2026-12-12' },
      sim: { behavior: 'sensor-pulseox', w: 120, h: 110, controls: [{ id: 'heartRateBpm', label: 'Heart rate', min: 30, max: 220, def: 72, unit: 'bpm', step: 1 }, { id: 'spo2Pct', label: 'SpO2', min: 70, max: 100, def: 98, unit: '%', step: 1 }, { id: 'fingerPresent', label: 'Finger present', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }], params: { heartRateBpm: 72, spo2Pct: 98, fingerPresent: 1 } } }),

    C({ slug: 'tcs34725', name: 'TCS34725 Color Sensor', cat: 'Sensors', aliases: ['tcs34725', 'color sensor', 'rgb sensor'],
      voltage: '2.7–3.6V · I2C 0x29', summary: 'RGB + clear light-to-digital converter: identifies colours and estimates lux/CCT behind an IR-blocking filter.',
      lead: 'The **TCS34725** is an ams OSRAM colour-light-to-digital converter with separate red, green, blue and clear channels behind an IR-blocking filter. It identifies illuminated colours and estimates lux and colour temperature.',
      how: 'Four filtered photodiodes charge integrators whose counts scale with light level, gain and integration time. The clear channel anchors lux computation, while channel ratios give chromaticity for CCT and RGB matching. Counts saturate at 65535 — auto-ranging is the host\u2019s job.',
      wiringNote: '3.3 V part — level-shift 5 V buses. Shine the target from a few mm away; glossy reflections and saturation are the usual errors. Fixed address 0x29.',
      pins: [['VCC','VCC','power','Breakout 3–5 V (regulator+level-shift on Adafruit; bare chip 2.7–3.6 V)',0,20],['GND','GND','power','Ground',0,42],['SCL','SCL','i2c','I2C clock',0,64],['SDA','SDA','i2c','I2C data',0,86],['INT','INT','digital','Threshold interrupt (active-LOW, opt.)',120,50],['LED','LED','digital','White illuminator LED control (active-LOW, opt.)',120,74]],
      specs: [['Channels','RGB + Clear, IR-blocking filter'],['Gain','1\u00d7/4\u00d7/16\u00d7/60\u00d7'],['Integration','2.4\u2013614 ms'],['Interface','I2C 0x29'],['Supply','2.7–3.6 V']],
      datasheet: { label: 'TCS34725 datasheet search', url: dk('TCS34725 ams OSRAM datasheet') },
      sim: { behavior: 'sensor-color', w: 120, h: 105, controls: [{ id: 'red', label: 'Red counts', min: 0, max: 255, def: 180, unit: '', step: 1 }, { id: 'green', label: 'Green counts', min: 0, max: 255, def: 120, unit: '', step: 1 }, { id: 'blue', label: 'Blue counts', min: 0, max: 255, def: 60, unit: '', step: 1 }, { id: 'clearLux', label: 'Clear lux', min: 0, max: 10000, def: 500, unit: 'lux', step: 10 }], params: { red: 180, green: 120, blue: 60, clearLux: 500 } } }),

    C({ slug: 'tfmini-s', name: 'TFmini-S LiDAR', cat: 'Sensors', aliases: ['tfmini-s', 'tfmini', 'lidar'],
      voltage: '4.5–5V · UART 115200', summary: 'Miniature phase-shift LiDAR: ±6 cm over 0.1–12 m in a ~3° beam, 100 Hz UART frames.',
      lead: 'The **Benewake TFmini-S** is a miniature phase-shift LiDAR measuring distance along a narrow ~3\u00b0 beam. It replaces ultrasonic modules whenever accuracy, speed or a tight spot size matters.',
      how: 'The emitter intensity-modulates the IR beam and the receiver measures the phase delay of the return, converting phase to distance. Returned signal-strength frames help the host reject weak or saturated echoes. Dark targets and sunlight cut the range documented at 90% reflectivity.',
      wiringNote: 'Cross TX/RX and feed 5 V from a rail tolerating ~140 mA peaks; UART is TTL. Keep the window dust-free — contamination reads as a very close obstacle.',
      pins: [['GND','GND','power','Ground - JST GH 1.25-4P pin 1 (black wire)',86,75],['VCC','VCC','power','4.5-5 V supply - pin 2 (red wire)',97,75],['RX','RXD / SDA','uart','Module RX (UART) / SDA (I2C mode 0x10) - pin 3 (white wire)',108,75],['TX','TXD / SCL','uart','Module TX (UART) / SCL (I2C mode) - pin 4 (green wire)',119,75]],
      specs: [['Range','0.10\u201312 m @90% reflectivity'],['Accuracy','\u00b16 cm typ'],['Beam','~3\u00b0 FOV, 850 nm'],['Rate','100\u20131000 Hz configurable'],['Interface','UART 115200 8N1']],
      datasheet: { label: 'TFmini-S manual search', url: dk('Benewake TFmini-S LiDAR datasheet') },
      sim: { behavior: 'sensor-distance', w: 210, h: 80, controls: [{ id: 'distanceCm', label: 'Distance', min: 10, max: 1200, def: 150, unit: 'cm', step: 1 }, { id: 'strengthPct', label: 'Signal strength', min: 0, max: 100, def: 90, unit: '%', step: 1 }], params: { distanceCm: 150, strengthPct: 90 } } }),

    C({ slug: 'ccs811', name: 'CCS811 Air Quality Sensor', cat: 'Sensors', aliases: ['ccs811', 'eco2', 'tvoc'],
      voltage: '1.65–3.6V · I2C 0x5A/0x5B', summary: 'Metal-oxide eCO2 + TVOC over I2C: infers ventilation quality from VOC load — a proxy, not true CO2.',
      lead: 'The **CCS811** is an ams metal-oxide air-quality sensor reporting equivalent CO2 (eCO2) and total VOCs over I2C. It infers ventilation quality from VOC load rather than measuring CO2 gas directly.',
      how: 'A heated metal-oxide element changes resistance in the presence of reducing gases and hydrogen from VOCs. Firmware maps that response to an eCO2 figure assuming a typical indoor VOC mixture co-varying with occupancy. The host should feed real temperature and humidity for compensation.',
      wiringNote: 'Hold WAKE low to run; keep the gas inlet vented. Modules vary in regulator and pin order — check silkscreen. For true CO2 use an NDIR sensor (MH-Z19B).',
      pins: [['VCC','VCC','power','Chip 1.65\u20133.6 V (breakout per regulator)',0,20],['GND','GND','power','Ground',0,42],['SCL','SCL','i2c','I2C clock',0,64],['SDA','SDA','i2c','I2C data',0,86],['WAK','WAKE','digital','Wake (active-LOW, tie low)',130,35],['INT','INT','digital','Data-ready (open-drain, opt.)',130,68]],
      specs: [['eCO2','400\u20138192 ppm (equivalent)'],['TVOC','0\u20131187 ppb'],['Interface','I2C 0x5A/0x5B'],['Drive modes','250 ms\u201360 s'],['Run-in','~48 h first power-on']],
      datasheet: { label: 'CCS811 datasheet search', url: dk('CCS811 ams datasheet') },
      sim: { behavior: 'sensor-air', w: 130, h: 105, controls: [{ id: 'co2Ppm', label: 'eCO2', min: 400, max: 8192, def: 900, unit: 'ppm', step: 10 }, { id: 'tvocPpb', label: 'TVOC', min: 0, max: 1187, def: 200, unit: 'ppb', step: 5 }, { id: 'tempC', label: 'Ambient temp (comp.)', min: 5, max: 40, def: 23, unit: '\u00b0C', step: 0.5 }, { id: 'humidity', label: 'Ambient RH (comp.)', min: 10, max: 80, def: 45, unit: '%RH', step: 1 }], params: { co2Ppm: 900, tvocPpb: 200, tempC: 23, humidity: 45 } } }),

    C({ slug: 'pms5003', name: 'PMS5003 Dust Sensor', cat: 'Sensors', aliases: ['pms5003', 'pm2.5', 'dust sensor'],
      voltage: '5V · UART 9600', summary: 'Laser-scattering dust sensor reporting PM1.0/PM2.5/PM10 concentrations over UART.',
      lead: 'The **PMS5003** is a Plantower laser-scattering dust sensor reporting PM1.0, PM2.5 and PM10 mass concentrations over UART. A fan draws air across a laser-illuminated chamber and the sensor sizes scattered-light pulses into particle counts.',
      how: 'Each particle crossing the laser beam produces a light pulse whose height correlates with size and whose rate correlates with concentration. Firmware histograms pulses by size class and converts counts to \u00b5g/m\u00b3 assuming a standard particle density.',
      wiringNote: 'Feed 5 V from a stiff rail (bulk capacitance); UART is TTL. Keep inlet/outlet unobstructed. SET HIGH / RESET HIGH is the normal run state.',
      pins: [['VCC','5V (+)','power','5 V, ~100 mA working',0,20],['GND','GND (\u2212)','power','Ground',0,42],['TXD','TXD','uart','Module TX \u2192 MCU RX',0,64],['RXD','RXD','uart','Host TX \u2192 module',0,86],['SET','SET','digital','HIGH = active run',140,35],['RESET','RESET','digital','Active-LOW reset, tie HIGH idle',140,68]],
      specs: [['PM range','0\u2013500 \u00b5g/m\u00b3 effective'],['Channels','PM1.0 / PM2.5 / PM10'],['Interface','UART 9600 8N1'],['Warm-up','30 s'],['Current','~80\u2013100 mA @5 V']],
      datasheet: { label: 'PMS5003 manual search', url: dk('PMS5003 Plantower datasheet') },
      sim: { behavior: 'sensor-air', w: 140, h: 110, controls: [{ id: 'pm1UgM3', label: 'PM1.0', min: 0, max: 500, def: 12, unit: '\u00b5g/m\u00b3', step: 1 }, { id: 'pm25UgM3', label: 'PM2.5', min: 0, max: 500, def: 35, unit: '\u00b5g/m\u00b3', step: 1 }, { id: 'pm10UgM3', label: 'PM10', min: 0, max: 500, def: 55, unit: '\u00b5g/m\u00b3', step: 1 }], params: { pm1UgM3: 12, pm25UgM3: 35, pm10UgM3: 55 } } }),

    C({ slug: 'mh-z19b', name: 'MH-Z19B CO2 Sensor (NDIR)', cat: 'Sensors', aliases: ['mh-z19b', 'mhz19', 'co2 sensor'],
      voltage: '4.5–5.5V · UART 9600', summary: 'True CO2 by dual-wavelength NDIR: 0–5000 ppm over UART, the reference choice for ventilation control.',
      lead: 'The **MH-Z19B** is a Winsen non-dispersive infrared (NDIR) CO2 module reporting true carbon-dioxide concentration over UART. Unlike MOX eCO2 sensors it measures CO2 itself.',
      how: 'Two IR wavelengths pass through the gas chamber — 4.26 \u00b5m is absorbed by CO2, a reference wavelength is not. The detector compares both channels so source ageing cancels to first order. Automatic baseline calibration assumes periodic 400 ppm fresh air — disable it in never-ventilated rooms.',
      wiringNote: 'Standard 4-pin modules expose only VCC/TX/RX/GND (PWM variants wire differently — check suffix). Warm up 2\u20133 minutes before trusting values.',
      pins: [['VCC','VCC','power','5 V nominal (4.5\u20135.5 V)',0,20],['TX','TX','uart','Module TX \u2192 MCU RX, 9600 baud',0,45],['RX','RX','uart','Module RX \u2190 MCU TX',0,68],['GND','GND','power','Ground',0,88]],
      specs: [['Range','0\u20135000 ppm (variants exist)'],['Accuracy','\u00b1(50 ppm + 3% of reading)'],['Method','NDIR dual-wavelength'],['Warm-up','~120 s'],['Interface','UART 9600 8N1']],
      datasheet: { label: 'MH-Z19B manual search', url: dk('MH-Z19B Winsen CO2 sensor manual') },
      sim: { behavior: 'sensor-air', w: 120, h: 105, controls: [{ id: 'co2Ppm', label: 'CO2 concentration', min: 0, max: 5000, def: 850, unit: 'ppm', step: 10 }], params: { co2Ppm: 850 } } }),

    C({ slug: 'fc-37-rain', name: 'FC-37 Rain/Wetness Board', cat: 'Sensors', aliases: ['fc-37', 'rain sensor'],
      voltage: '3.3–5V · AO + DO module', summary: 'Nickel-plated interdigitated plate + LM393 board: analog wetness and a threshold digital out.',
      lead: 'The **FC-37** is the classic hobby rain/wetness module: a nickel-plated interdigitated plate wired to an LM393 comparator board with analog and threshold-digital outputs.',
      how: 'Water films bridge the plate\u2019s interleaved traces and drop the resistance between them from megohms toward kilohms. That resistance forms a divider producing AO, while the LM393 compares AO against a trimpot reference for DO.',
      wiringNote: 'Power only during sampling bursts to slow plate corrosion (continuous DC electrolyses it). Calibrate dry and wet — AO polarity is inverted on many clones (wet \u2248 LOW).',
      pins: [['VCC','VCC','power','3.3-5 V supply',234,52],['GND','GND','power','Ground',234,68],['DO','DO','digital','Digital rain detect (LM393, active-low)',234,84],['AO','AO','analog-out','Analog wetness out (inverted on many clones)',234,100]],
      specs: [['Outputs','Analog AO + digital DO'],['Supply','3.3\u20135 V'],['Plate','~55\u00d740 mm class (clones vary)'],['Measure','Relative wetness only']],
      datasheet: { label: 'FC-37 module search', url: dk('FC-37 rain sensor plate LM393 module') },
      sim: { behavior: 'sensor-analog', w: 240, h: 150, controls: [{ id: 'rainPct', label: 'Wetness', min: 0, max: 100, def: 30, unit: '%', step: 1 }], params: { rainPct: 30 } } }),

    C({ slug: 'guva-s12sd-uv', name: 'GUVA-S12SD UV Sensor', cat: 'Sensors', aliases: ['guva-s12sd', 'uv sensor'],
      voltage: 'Module 3–5V · photodiode bare', summary: 'UVA/UVB photodiode (240–370 nm, peak ~350 nm): bare device needs a transimpedance amp; modules give voltage out.',
      lead: 'The **GUVA-S12SD** is a UV-sensitive photodiode (sold bare or as an op-amp breakout) responsive from ~240 to 370 nm with peak sensitivity near 350 nm. It measures UVA/UVB irradiance for sun-exposure and curing monitors.',
      how: 'UV photons create electron\u2013hole pairs, generating a current proportional to irradiance. On op-amp modules a transimpedance stage converts that current to a readable voltage; bare devices need the same external circuit. Output in raw volts is unit-dependent and must be mapped to UV index by calibration.',
      wiringNote: 'Do not expect a bare GUVA-S12SD to drive an ADC directly at low UV — use the op-amp module or build a TIA. Keep the can window clean and unfiltered.',
      pins: [['SIG','SIG (OUT)','analog-out','Signal voltage out (LM358 TIA)',20,158],['GND','GND','power','Ground',42,158],['VCC','VCC','power','2.7-5.5 V supply (module)',63,158]],
      specs: [['Band','240\u2013370 nm, peak ~350 nm'],['Type','UV photodiode'],['Output','Current (bare) / voltage (module)'],['Supply','3\u20135 V (module)']],
      datasheet: { label: 'GUVA-S12SD datasheet search', url: dk('GUVA-S12SD UV sensor datasheet') },
      sim: { behavior: 'sensor-analog', w: 84, h: 168, controls: [{ id: 'uvIndex', label: 'UV index', min: 0, max: 11, def: 3, unit: 'UVI', step: 0.1 }], params: { uvIndex: 3 } } }),

    C({ slug: 'a3144-hall', name: 'A3144 Hall-Effect Switch', cat: 'Sensors', aliases: ['a3144', 'hall sensor'],
      voltage: 'Bare chip 4.5–24V · south-pole switch', summary: 'Unipolar Hall switch in TO-92: south pole near the flat face pulls OUT low. The bike/door/RPM sensor.',
      lead: 'The **A3144** is an Allegro chopper-stabilized Hall-effect switch in a TO-92 package that turns on when a south magnetic pole approaches its flat face. It is the standard non-contact position, speed and lid sensor.',
      how: 'Current through the Hall plate generates a voltage proportional to magnetic flux density normal to the face. An on-chip Schmitt trigger snaps the output on at the south-pole operate point (~\u2212100 G) and off at the weaker release point, giving hysteresis against chatter. The open-collector output needs a pull-up.',
      wiringNote: 'The bare chip refuses 3.3 V supplies (4.5\u201324 V) — only regulator modules accept 5 V rails, and OUT still needs a 1\u201310 k\u03a9 pull-up. Present the flat face to the magnet\u2019s south pole; north does nothing.',
      pins: [['VCC','VCC','power','Bare 4.5\u201324 V; modules 5 V typ',40,70],['GND','GND','power','Ground',60,70],['OUT','OUT','digital','Open-collector, active-LOW on south pole',80,70]],
      specs: [['Operate','~100 G south-pole typ'],['Hysteresis','~50 G typ'],['Output','Open-collector \u226420 mA'],['Supply','4.5\u201324 V bare'],['Package','TO-92SUA']],
      datasheet: { label: 'A3144 Datasheet - Allegro (PDF)', url: 'https://www.allegromicro.com/-/media/files/datasheets/a3144-datasheet.pdf', status: 'dead' }, // soft-404 verified 2026-12-13
      sim: { behavior: 'sensor-hall', w: 120, h: 95, controls: [{ id: 'fieldGauss', label: 'Field at face (\u2212 = south)', min: -400, max: 400, def: 0, unit: 'G', step: 10 }], params: { fieldGauss: 0 } } }),

    C({ slug: 'flex-2p2', name: 'Flex Sensor 2.2\u2033', cat: 'Sensors', aliases: ['flex sensor', 'bend sensor'],
      voltage: 'Passive · divider element', summary: 'Conductive-ink strip: ~10 k\u03a9 flat rising to tens of k\u03a9 at 90\u00b0 bend. Gloves, fingers, joint angles.',
      lead: 'The **2.2-inch flex sensor** is a conductive-polymer strip whose resistance rises as it bends — roughly 10 k\u03a9 flat to several tens of kilohms at 90\u00b0. It is the classic bend input for gloves and robotic fingers.',
      how: 'Carbon-based ink on a flexible substrate forms a percolation network that stretches and micro-cracks under bend, lengthening current paths. Response is monotonic with bend angle but shows hysteresis and creep — calibrate flat and bent per unit.',
      wiringNote: 'Use a ~10 k\u03a9 divider resistor and a strain-relieved connector — soldering directly to end contacts destroys the ink layer. Never promise absolute angle across sensors.',
      pins: [['1','Terminal 1','signal','End contact 1, no polarity',10,35],['2','Terminal 2','signal','End contact 2, no polarity',130,35]],
      specs: [['Length','2.2\u2033 (55 mm strip)'],['Flat resistance','~10 k\u03a9 (\u00b130%)'],['Bent 90\u00b0','~30\u2013110 k\u03a9'],['Cycle life','>1M flexes typ']],
      datasheet: { label: 'Flex sensor datasheet search', url: dk('Spectra Symbol flex sensor 2.2 inch datasheet') },
      sim: { behavior: 'sensor-analog', w: 140, h: 75, controls: [{ id: 'bendDeg', label: 'Bend angle', min: 0, max: 90, def: 0, unit: '\u00b0', step: 1 }], params: { bendDeg: 0 } } }),

    C({ slug: 'piezo-disc', name: 'Piezo Disc (knock sensor)', cat: 'Sensors', aliases: ['piezo', 'piezo disc', 'knock sensor'],
      voltage: 'Passive · spikes to \u00b120V — clamp!', summary: 'PZT ceramic on brass: knocks make volts-scale spikes with no power supply — but unclamped they exceed both rails.',
      lead: 'A **piezo disc** is a PZT ceramic element bonded to a brass diaphragm that converts mechanical strain into electric charge — and, driven in reverse, vibration into sound. As a sensor it detects knocks with no power supply at all.',
      how: 'Bending the disc strains the PZT and polarizes it, driving charge onto the two electrodes proportional to force. That charge discharges through the attached load with time constant \u03c4 = R\u00b7C, so a knock appears as a decaying bipolar spike.',
      wiringNote: 'Never connect a bare piezo to a floating digital pin — open-circuit spikes reach \u00b120 V. Load with ~1 M\u03a9 and clamp with diodes to the rails. Shield long leads.',
      pins: [['PLUS','+ (centre)','signal','Ceramic centre electrode (red lead)',10,35],['MINUS','\u2212 (rim)','signal','Brass diaphragm rim electrode',130,35]],
      specs: [['Diameter','20\u201335 mm (27 mm typ entry)'],['Capacitance','~12 nF typ'],['Resonant freq','~4\u20135 kHz as emitter'],['Output','Volts-scale spikes per tap']],
      datasheet: { label: 'Piezo disc datasheet search', url: dk('piezoelectric disc sensor 27mm Murata datasheet') },
      sim: { behavior: 'piezo', w: 140, h: 75, controls: [{ id: 'knockPct', label: 'Knock strength', min: 0, max: 100, def: 40, unit: '%', step: 5 }], params: { knockPct: 40 } } }),

    C({ slug: 'flame-sensor', name: 'Flame Sensor Module (KY-026)', cat: 'Sensors', aliases: ['flame sensor', 'ky-026', 'fire detector'],
      voltage: '3.3–5V module · LM393 out', summary: 'IR photodiode sees flame flicker (760–1100 nm): LM393 board gives analog AO plus threshold digital DO with red/green LEDs.',
      lead: 'The **flame sensor module** watches for fire with an infrared photodiode tuned to the 760–1100 nm flicker of flames. An LM393 comparator turns the photodiode signal into a digital alarm (DO), and AO exposes the raw level.',
      how: 'The photodiode converts IR intensity to current; the op-amp/comparator stage squares it against the trimpot threshold. Sunlight and incandescent lamps also emit in band — false alarms come free.',
      wiringNote: 'VCC/GND power the board; DO goes LOW when flame is detected (within threshold range); AO rises with IR intensity. Aim the black dome at the protected area.',
      pins: [['VCC','VCC','power','3.3–5 V module supply',0,20],['GND','GND','power','Ground',0,42],['DO','DO','digital','Digital flame detect (active-low)',130,35],['AO','AO','analog-out','Analog IR intensity out',130,65]],
      specs: [['Sensor','IR photodiode, 760–1100 nm'],['Board','LM393 + trimpot + LEDs'],['Outputs','AO analog + DO digital'],['Supply','3.3–5 V']],
      datasheet: { label: 'Flame sensor module search', url: dk('flame sensor module KY-026 datasheet') },
      sim: { behavior: 'sensor-motion', w: 164, h: 114, controls: [{ id: 'motion', label: 'Flame detected', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { motion: 0 } } }),

    C({ slug: 'sw-420-vibration', name: 'SW-420 Vibration Switch Module', cat: 'Sensors', aliases: ['sw-420', 'vibration switch'],
      voltage: '3.3–5V module · LM393 out', summary: 'Ball-type vibration switch + LM393: shake it and DO pulses. Event pulses, not levels — debounce in software.',
      lead: 'The **SW-420** module pairs a momentary ball-type vibration switch with an LM393 comparator and sensitivity trimpot. Shaking or knocking makes the contact bounce open and the board emits brief digital pulses.',
      how: 'Inside the metal can a loose conductive element rests bridging the contacts; acceleration throws it clear for milliseconds. The comparator squares those events into clean DO pulses whose rate rises with shake intensity. Orientation matters — most sensitive along its axis.',
      wiringNote: 'Treat DO as an event pulse source needing debounce/interrupt counting, not a level. Verify idle polarity per clone and mount rigidly — a loose module false-triggers on its own buzz.',
      pins: [['VCC','VCC','power','3.3\u20135 V module supply',5,33],['GND','GND','power','Ground',5,48],['DO','DO','digital','LM393 pulses on shake',5,64]],
      specs: [['Switch','SW-420 ball type, momentary-open at rest (NC class)'],['Board','LM393 + trimpot + LEDs'],['Supply','3.3\u20135 V']],
      datasheet: { label: 'SW-420 module search', url: dk('SW-420 vibration switch module LM393') },
      sim: { behavior: 'sensor-motion', w: 140, h: 100, controls: [{ id: 'motion', label: 'Shaking', min: 0, max: 1, def: 0, unit: '', step: 1, kind: 'toggle' }], params: { motion: 0 } } }),

    C({ slug: 'ky-039-pulse', name: 'KY-039 Finger Pulse Sensor', cat: 'Sensors', aliases: ['ky-039', 'pulse sensor'],
      voltage: '3.3–5V module', summary: 'IR LED + phototransistor finger-pulse module: raw PPG waveform out (some clones add LM393 DO). Wellness demo only.',
      lead: 'The **KY-039** heartbeat module shines infrared light into a fingertip and watches the reflected intensity pulse with each heartbeat. It outputs a raw amplified photoplethysmography (PPG) waveform for the host to peak-detect into BPM.',
      how: 'Blood volume in the finger rises and falls with the cardiac cycle, absorbing more or less of the reflected IR light. The phototransistor converts that modulation to current and the module amplifier presents it as a voltage wave riding a large DC offset. All beat detection lives in host firmware.',
      wiringNote: 'Pin order and even DO presence vary by clone — read the silkscreen. The finger must fully cover the LED/phototransistor pair, pressed lightly and held still in shade. Wellness demo only, never medical measurement.',
      pins: [['VCC','VCC','power','Module supply, commonly 5 V',0,20],['GND','GND','power','Ground',0,42],['S','S (AO)','analog-out','Amplified pulse waveform',130,35],['DO','DO','digital','Threshold digital out (some clones)',130,65]],
      specs: [['Type','Optical reflective pulse (IR LED + phototransistor)'],['Output','Analog waveform (DO on some clones)'],['Supply','3.3\u20135 V typ (clone-dep.)'],['Use','Wellness demo only']],
      datasheet: { label: 'KY-039 module search', url: dk('KY-039 heartbeat pulse sensor module datasheet') },
      sim: { behavior: 'sensor-pulse-wave', w: 140, h: 100, controls: [{ id: 'fingerPresent', label: 'Finger present', min: 0, max: 1, def: 1, unit: '', step: 1, kind: 'toggle' }, { id: 'heartRateBpm', label: 'Heart rate', min: 40, max: 200, def: 72, unit: 'bpm', step: 1 }], params: { fingerPresent: 1, heartRateBpm: 72 } } }),

    C({ slug: 'breadboard-830', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/Electronics-White-Breadboard.jpg?width=800', imgCredit: 'Photo: Electronics-White-Breadboard.jpg by Evan-Amos · Public domain · Wikimedia Commons', name: 'Breadboard 830 (MB-102)', cat: 'Power & Modules', aliases: ['breadboard', 'mb-102', 'protoboard'],
      voltage: 'Passive · ≤350 mA rails?', summary: 'Solderless prototyping board: 630 terminal ties + 4 power rails. The gap is a feature, not a bug.',
      lead: 'The **830-hole breadboard (MB-102)** is the solderless prototyping board: 63 rows × 10 columns of spring contacts split by a centre gap, plus two pairs of power rails (+/−) down the edges.',
      how: 'Under each hole a metal clip grips component leads and jumper wires. Rows a–e are connected horizontally per row; the centre gap splits each row into left/right halves — perfect for DIP chips bridging the channel.',
      wiringNote: 'Rails carry only ~350–500 mA safely and are NOT continuous end-to-end on MB-102 (split midway) — bridge the gap segment or expect voltage drop. Never put 12 V grid power on a breadboard prototype.',
      pins: [['+','Rail +','power','Red rail (top segments split mid-board)'],['-','Rail −','power','Blue rail'],['a1-e30','Terminal field','signal','Rows a–e / f–j spring contacts']],
      specs: [['Terminal points','630'],['Rails','200 (4×50)'],['Pitch','2.54 mm'],['Centre gap','7.62 mm (300 mil)']],
      datasheet: { label: 'MB-102 breadboard search', url: dk('MB-102 breadboard datasheet') },
      sim: { behavior: 'breadboard', w: 864, h: 264, controls: [], params: {} } }),

    /* ---- Batch 23: non-passive catalog expansion (boards, sensors, displays, actuators, tools/modules) ---- */
    C({ slug: 'esp32-s3-devkitc', name: 'ESP32-S3 DevKitC-1', cat: 'Microcontrollers', aliases: ['esp32-s3', 'devkitc', 'esp32s3'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Official Espressif ESP32-S3 board: dual Micro-USB (native USB + UART bridge), 2×22 headers of S3 GPIOs, vector instructions + ML acceleration.',
      lead: 'The **ESP32-S3-DevKitC-1** is Espressif’s own ESP32-S3 development board: a WROOM-1 module, CP2102N USB-UART bridge and TWO Micro-USB ports (left = UART bridge for flashing, right = native USB-OTG on GPIO19/20).',
      how: 'The S3 adds vector (SIMD) instructions for ML, dual I2S, and 45 GPIOs — here broken out on two 22-pin headers (J1/J3). GPIO43/44 are UART0; GPIO19/20 are the native USB D−/D+. No DAC and no classic-ESP32-only pins (GPIO34–39 input-only behaviour does not apply).',
      wiringNote: 'Flash via the UART (left) Micro-USB port; native-USB CDC appears on the right port. Strapping: GPIO0 high = SPI boot; GPIO45/46 low at reset. 3.3V logic only.',
      pins: [['3V3','3V3','power','3.3V regulator output',10,52],['3V3','3V3','power','3.3V regulator output',10,63],['RST','RST','digital','Reset (EN/CHIP_PU, active-low)',10,74],['GPIO4','GPIO4','analog-in','IO / ADC1_CH3',10,85],['GPIO5','GPIO5','analog-in','IO / ADC1_CH4',10,96],['GPIO6','GPIO6','analog-in','IO / ADC1_CH5',10,107],['GPIO7','GPIO7','analog-in','IO / ADC1_CH6',10,118],['GPIO15','GPIO15','digital','IO / U0RTS',10,129],['GPIO16','GPIO16','digital','IO / U0CTS',10,140],['GPIO17','GPIO17','digital','IO / U1TXD',10,151],['GPIO18','GPIO18','digital','IO / U1RXD',10,162],['GPIO8','GPIO8','analog-in','IO / ADC1_CH7',10,173],['GPIO3','GPIO3','analog-in','IO / ADC1_CH2 (strapping: JTAG source)',10,184],['GPIO46','GPIO46','digital','IO (strapping, low at reset)',10,195],['GPIO9','GPIO9','analog-in','IO / ADC1_CH8',10,206],['GPIO10','GPIO10','analog-in','IO / ADC1_CH9',10,217],['GPIO11','GPIO11','digital','IO',10,228],['GPIO12','GPIO12','digital','IO / FSPICLK',10,239],['GPIO13','GPIO13','digital','IO / FSPID',10,250],['GPIO14','GPIO14','digital','IO / FSPIQ',10,261],['5V','5V','power','USB 5V input',10,272],['GND','GND','power','Ground',10,283],
        ['GND','GND','power','Ground',170,52],['GPIO43','GPIO43 / TX0','uart','UART0 TX',170,63],['GPIO44','GPIO44 / RX0','uart','UART0 RX',170,74],['GPIO1','GPIO1','analog-in','IO / ADC1_CH0',170,85],['GPIO2','GPIO2','analog-in','IO / ADC1_CH1',170,96],['GPIO42','GPIO42','digital','IO / MTMS',170,107],['GPIO41','GPIO41','digital','IO / MTDI',170,118],['GPIO40','GPIO40','digital','IO / MTDO',170,129],['GPIO39','GPIO39','digital','IO / MTCK',170,140],['GPIO38','GPIO38','digital','IO (RGB LED on v1.1)',170,151],['GPIO37','GPIO37','digital','IO',170,162],['GPIO36','GPIO36','digital','IO / SPIIO7',170,173],['GPIO35','GPIO35','digital','IO / SPIIO6',170,184],['GPIO0','GPIO0','digital','IO (boot strapping, high = SPI boot)',170,195],['GPIO45','GPIO45','digital','IO (strapping, low at reset)',170,206],['GPIO48','GPIO48','digital','IO (RGB LED on v1.0)',170,217],['GPIO47','GPIO47','digital','IO',170,228],['GPIO21','GPIO21','digital','IO / EMAC_TX_EN',170,239],['GPIO20','GPIO20 / USB D+','uart','Native USB data+',170,250],['GPIO19','GPIO19 / USB D−','uart','Native USB data−',170,261],['GND','GND','power','Ground',170,272],['GND','GND','power','Ground',170,283]],
      specs: [['SoC', 'ESP32-S3 dual-core Xtensa LX7 @ 240 MHz'], ['Radios', 'Wi-Fi 802.11 b/g/n · Bluetooth 5 LE + Mesh'], ['USB', '2× Micro-USB (native OTG + CP2102N UART bridge)'], ['IO voltage', '3.3V fixed — NOT 5V tolerant']],
      datasheet: { label: 'ESP32-S3 DevKitC-1 user guide v1.1 — Espressif', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html' }, // old URL 404s
      sim: { behavior: 'controller', w: 180, h: 300, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'bbc-microbit', name: 'BBC micro:bit V2', cat: 'Microcontrollers', aliases: ['microbit', 'micro:bit', 'bbc microbit'],
      voltage: '3V logic · USB or 2×AAA', summary: 'The BBC’s pocket educational computer (nRF52833): 5×5 LED matrix, accelerometer, compass, microphone, Bluetooth — all on a 20-pin gold edge connector.',
      lead: 'The **BBC micro:bit V2** is the classroom computer: an nRF52833 SoC with a 5×5 LED matrix, motion/heading sensors, temp + microphone on the reverse, and every pin brought out on the bottom gold edge (P0–P16, P19, P20, 3V, 0V).',
      how: 'Programs run in MakeCode (blocks/Python), MicroPython or C++. P0/P1/P2 are the default touch-capable analog pins; P3/P4/P10 drive segments of the LED matrix; P19/P20 are the SPI/I2C-capable pair. All IO is 3V — no 5V tolerance.',
      wiringNote: 'Clip to the edge with crocodile clips or a breakout (mind P0 vs the 0V rail — the silkscreen numbers start at 0). Power: micro-USB or 2×AAA pack (3V).',
      pins: [['P0','P0','analog-in','IO pin 0 (touch-capable)',8,166],['P1','P1','analog-in','IO pin 1 (touch-capable)',18,166],['P2','P2','analog-in','IO pin 2 (touch-capable)',28,166],['P3','P3','digital','IO pin 3 (LED matrix column)',38,166],['P4','P4','digital','IO pin 4 (LED matrix column)',48,166],['P5','P5','digital','IO pin 5 (LED matrix row)',58,166],['P6','P6','digital','IO pin 6 (LED matrix row)',68,166],['P7','P7','digital','IO pin 7 (LED matrix row)',78,166],['P8','P8','digital','IO pin 8 (LED matrix row)',88,166],['P9','P9','digital','IO pin 9 (LED matrix row)',98,166],['P10','P10','digital','IO pin 10 (LED matrix column)',108,166],['P11','P11','digital','IO pin 11 (LED matrix column)',118,166],['P12','P12','digital','IO pin 12',128,166],['P13','P13','digital','IO pin 13',138,166],['P14','P14','analog-in','IO pin 14 (analog)',148,166],['P15','P15','digital','IO pin 15',158,166],['P16','P16','analog-in','IO pin 16 (analog)',168,166],['P19','P19','i2c','IO pin 19 (I2C SDA on V2)',178,166],['P20','P20','i2c','IO pin 20 (I2C SCL on V2)',188,166],['3V','3V','power','3V supply out',198,166],['0V','0V','power','Ground',206,166]],
      specs: [['SoC', 'Nordic nRF52833 (Cortex-M4 @ 64 MHz)'], ['Memory', '512 KB flash · 128 KB RAM'], ['Radio', 'Bluetooth 5'], ['On-board', '5×5 LED matrix, accel, compass, mic, temp, light'], ['Edge', '20-pin gold fingers']],
      datasheet: { label: 'BBC micro:bit product specification', url: 'https://microbit.org/get-started/user-guide/pins/' },
      sim: { behavior: 'controller', w: 210, h: 170, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'esp32-c3-supermini', name: 'ESP32-C3 SuperMini', cat: 'Microcontrollers', aliases: ['esp32c3 supermini', 'c3 supermini'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Keychain-size ESP32-C3 RISC-V board: Wi-Fi + BLE 5.0, USB-C, 16 castellated pads (GPIO0–10, GPIO20/21 UART + power) — the cheapest way to put a radio on a pin.',
      lead: 'The **ESP32-C3 SuperMini** shrinks the ESP32-C3 RISC-V chip onto a ~22.5×18 mm board with USB-C and castellated edges: GPIO0–GPIO10, GPIO20/21 (UART0) plus power.',
      how: 'Single-core 160 MHz RISC-V with Wi-Fi b/g/n and BLE 5.0. GPIO8 drives the onboard LED (active-low), GPIO9 is the BOOT strapping pin (hold low at reset for download mode); strapping pins are GPIO2/8/9 and ADC1 sits on GPIO0–4. USB-C carries native USB-Serial-JTAG.',
      wiringNote: 'Power the 5V pad from USB 5V; logic is 3.3V. Castellation pads solder to carrier boards or plated holes — they do not fit breadboard pins.',
      pins: [['GPIO0','GPIO0','analog-in','IO / ADC1_CH0',5,39],['GPIO1','GPIO1','analog-in','IO / ADC1_CH1',5,56],['GPIO2','GPIO2','analog-in','IO / ADC1_CH2 (strapping)',5,73],['GPIO3','GPIO3','analog-in','IO / ADC1_CH3',5,90],['GPIO4','GPIO4','analog-in','IO / ADC1_CH4',5,107],['3V3','3V3','power','3.3V regulator out',5,124],['GND','GND','power','Ground',5,141],['5V','5V','power','USB 5V in',5,158],['GPIO21','GPIO21 / TX0','uart','UART0 TX',115,39],['GPIO20','GPIO20 / RX0','uart','UART0 RX',115,56],['GPIO10','GPIO10','digital','IO',115,73],['GPIO9','GPIO9','digital','IO — BOOT strap (low = download)',115,90],['GPIO8','GPIO8','digital','IO (onboard LED, active-low)',115,107],['GPIO7','GPIO7','digital','IO',115,124],['GPIO6','GPIO6','digital','IO',115,141],['GPIO5','GPIO5','analog-in','IO / ADC2_CH0',115,158]], // 16 castellated pads 8/side (antenna end top, USB end bottom in art orientation)
      specs: [['SoC', 'ESP32-C3 RISC-V @ 160 MHz'], ['Radios', 'Wi-Fi 802.11 b/g/n · BLE 5.0'], ['USB', 'USB-C (native USB-Serial-JTAG)'], ['Size', '≈22.5 × 18 mm']],
      datasheet: { label: 'ESP32-C3 datasheet — Espressif (PDF)', url: 'https://www.espressif.com/sites/default/files/documentation/esp32-c3_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 120, h: 176, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'seeed-xiao-rp2040', name: 'Seeed XIAO RP2040', cat: 'Microcontrollers', aliases: ['xiao rp2040', 'xiao', 'seeed xiao'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Thumb-sized RP2040 board (21×17.5 mm): 14 castellated pads, USB-C, battery-charger pads — a Pico shrunk to a postage stamp.',
      lead: 'The **Seeed XIAO RP2040** packs the Raspberry Pi RP2040 into a 21×17.5 mm castellated board: TX/RX, SDA/SCL, D0–D9, USB-C and a LiPo charger circuit on test pads.',
      how: 'Dual Cortex-M0+ @ 133 MHz with PIO, 264 KB SRAM, 2 MB flash. D0/D1 are the default UART (TX/RX), D4/D5 the default I2C (SDA/SCL); every D-pin is ADC-capable except D6/D7. BOOTSEL boots the USB mass-storage bootloader.',
      wiringNote: 'Castellated pads solder down; treat TX/RX/SDA/SCL as aliases of D0/D1/D4/D5 in code. 3.3V logic only. The B−/B+ pads take a single-cell LiPo (charging via USB-C).',
      pins: [['TX','TX (D0)','uart','UART TX — D0 alias',0,48],['RX','RX (D1)','uart','UART RX — D1 alias',0,63],['SDA','SDA (D4)','i2c','I2C data — D4 alias',0,78],['SCL','SCL (D5)','i2c','I2C clock — D5 alias',0,93],['D0','D0','analog-in','GPIO0 / ADC0',0,108],['D1','D1','analog-in','GPIO1 / ADC1',0,123],['D2','D2','analog-in','GPIO2 / ADC2',0,138],['D3','D3','analog-in','GPIO3 / ADC3',170,48],['D4','D4','analog-in','GPIO4 / ADC4 (SDA)',170,63],['D5','D5','analog-in','GPIO5 / ADC5 (SCL)',170,78],['D6','D6','digital','GPIO6',170,93],['D7','D7','digital','GPIO7',170,108],['D8','D8','digital','GPIO8',170,123],['D9','D9','digital','GPIO29 (onboard LED when high)',170,138]],
      specs: [['SoC', 'RP2040 @ 133 MHz'], ['Memory', '264 KB SRAM · 2 MB flash'], ['USB', 'USB-C device (BOOTSEL mass-storage)'], ['Size', '21 × 17.5 mm']],
      datasheet: { label: 'Seeed XIAO RP2040 wiki', url: 'https://wiki.seeedstudio.com/XIAO-RP2040/' },
      sim: { behavior: 'controller', w: 170, h: 190, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'seeed-xiao-esp32c3', name: 'Seeed XIAO ESP32C3', cat: 'Microcontrollers', aliases: ['xiao esp32c3', 'xiao c3', 'seeed xiao esp32c3'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Thumb-sized ESP32-C3 RISC-V board (21×17.5 mm): Wi-Fi + BLE 5.0, USB-C, 14 castellated pads (TX/RX, SDA/SCL, D0–D9) plus 5V/3V3/GND test pads.',
      lead: 'The **Seeed XIAO ESP32C3** puts the single-core RISC-V ESP32-C3 on a 21×17.5 mm castellated stamp: TX/RX UART, SDA/SCL I2C, D0–D9 GPIO (D0–D5 ADC-capable), USB-C with native USB-Serial-JTAG and a LiPo charger on test pads.',
      how: 'ESP32-C3 @ 160 MHz with Wi-Fi b/g/n and BLE 5.0. Default UART0 is GPIO20/21 (TX/RX pads), I2C0 is GPIO8/9 (SDA/SCL pads); D0–D5 carry ADC1/ADC2 inputs. Strapping pins GPIO2/8/9 must be high at reset for normal boot.',
      wiringNote: 'Castellated pads solder down (they do not fit breadboard pins). Logic is 3.3V only — never drive 5V into a pad. Power via USB-C 5V pad or an external 5V source on the test pads.',
      pins: [['TX','TX','uart','UART TX — GPIO20',4,48],['RX','RX','uart','UART RX — GPIO21',4,63],['SDA','SDA','i2c','I2C data — GPIO8',4,78],['SCL','SCL','i2c','I2C clock — GPIO9',4,93],['D0','D0','analog-in','GPIO0 / ADC1_CH0',4,108],['D1','D1','analog-in','GPIO1 / ADC1_CH1',4,123],['D2','D2','analog-in','GPIO2 / ADC1_CH2 (strapping)',4,138],['D3','D3','analog-in','GPIO3 / ADC1_CH3',166,48],['D4','D4','analog-in','GPIO4 / ADC1_CH4',166,63],['D5','D5','analog-in','GPIO5 / ADC2_CH0',166,78],['D6','D6','digital','GPIO6',166,93],['D7','D7','digital','GPIO7',166,108],['D8','D8','digital','GPIO8 (SDA alias)',166,123],['D9','D9','digital','GPIO9 (SCL alias)',166,138]],
      specs: [['SoC', 'ESP32-C3 RISC-V @ 160 MHz'], ['Radios', 'Wi-Fi 802.11 b/g/n · BLE 5.0'], ['USB', 'USB-C (native USB-Serial-JTAG)'], ['Size', '21 × 17.5 mm']],
      datasheet: { label: 'ESP32-C3 datasheet — Espressif (PDF)', url: 'https://www.espressif.com/sites/default/files/documentation/esp32-c3_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 170, h: 190, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'adafruit-feather-esp32', name: 'Adafruit Feather ESP32 (HUZZAH32)', cat: 'Microcontrollers', aliases: ['feather esp32', 'feather huzzah32', 'adafruit feather esp32'],
      voltage: '3.3V logic · USB/LiPo 3.7V in', summary: 'Adafruit Feather-format ESP32 board (51×23 mm): dual-core ESP32 with Wi-Fi + BLE, Micro-B USB, JST-PH LiPo battery connector and 28 castellated pads.',
      lead: 'The **Feather ESP32 HUZZAH32** puts the dual-core ESP32 on Adafruit\'s 51×23 mm Feather footprint: BAT/EN/USB power pads west, GPIO13/12/27/33/15/32/14 digital, SDA/SCL, RST/3V/GND, A0–A5 analog, SPI (SCK/MOSI/MISO) and TX/RX east — plus a JST-PH battery connector and coin-cell-ready 3.3V regulation.',
      how: 'Dual-core ESP32 @ 240 MHz with Wi-Fi + BLE. GPIO32/33/34/35/36/39 are the A0–A5 ADC inputs (ADC2 conflicts with Wi-Fi on some channels); hardware SPI is on the SCK/MOSI/MISO pads and I2C on SDA/SCL (GPIO21/22).',
      wiringNote: '3.3V logic only. Feed USB 5V or a 3.7V LiPo on the JST/battery pads; the 3V pad is regulated 3.3V out. Castellation is Feather-form-factor — a FeatherWing shield mates pad-for-pad.',
      pins: [['BAT','BAT','power','Battery JST-PH + pad (3.7V nominal)',8,65],['EN','EN','power','Enable (boot strap)',8,84],['USB','USB','power','USB 5V input pad',8,104],['GPIO13','GPIO13','digital','GPIO13',8,123],['GPIO12','GPIO12','digital','GPIO12 (strapping)',8,142],['GPIO27','GPIO27','digital','GPIO27',8,161],['GPIO33','GPIO33','digital','GPIO33 / ADC1_CH5',8,180],['GPIO15','GPIO15','digital','GPIO15 (strapping)',8,199],['GPIO32','GPIO32','analog-in','GPIO32 / ADC1_CH4 (A0)',8,218],['GPIO14','GPIO14','digital','GPIO14',8,237],['SCL','SCL','i2c','I2C clock — GPIO22',8,256],['SDA','SDA','i2c','I2C data — GPIO21',8,276],['RST','RST','digital','Reset button pad',142,63],['3V','3V','power','Regulated 3.3V out',142,78],['NC','NC','digital','No-connect pad',142,93],['GND','GND','power','Ground',142,109],['A0','A0','analog-in','ADC input (GPIO32)',142,124],['A1','A1','analog-in','ADC input (GPIO33)',142,139],['A2','A2','analog-in','ADC input (GPIO34)',142,154],['A3','A3','analog-in','ADC input (GPIO35)',142,169],['A4','A4','analog-in','ADC input (GPIO36)',142,184],['A5','A5','analog-in','ADC input (GPIO39)',142,199],['SCK','SCK','spi','SPI clock',142,214],['MOSI','MOSI','spi','SPI MOSI data',142,229],['MISO','MISO','spi','SPI MISO data',142,244],['RX','RX','uart','UART RX (GPIO3)',142,259],['TX','TX','uart','UART TX (GPIO1)',142,274],['GPIO21','GPIO21','digital','GPIO21 (I2C SDA default)',142,289]],
      specs: [['SoC', 'ESP32-D0WD dual-core @ 240 MHz'], ['Radios', 'Wi-Fi 802.11 b/g/n · BLE 4.2'], ['USB', 'Micro-B (UART bridge) + JST-PH LiPo'], ['Size', '51 × 23 mm (Feather form factor)']],
      datasheet: { label: 'ESP32 datasheet — Espressif (PDF)', url: 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf' },
      sim: { behavior: 'controller', w: 150, h: 330, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'waveshare-rp2040-zero', name: 'Waveshare RP2040-Zero', cat: 'Microcontrollers', aliases: ['rp2040 zero', 'rp2040-zero', 'waveshare zero'],
      voltage: '3.3V logic — NOT 5V tolerant', summary: 'Castellated RP2040 mini module (18×23 mm): USB-C, 20 GPIO broken out on three pad edges plus power,BOOT/RESET buttons and an onboard WS2812B.',
      lead: 'The **Waveshare RP2040-Zero** shrinks the RP2040 onto an 18×23 mm castellated board: 5V/GND/3V3 west, GP0–GP13 east, GP17–GP25 + GND south, USB-C north, BOOT/RESET tacts and a centre WS2812B LED. 20 of the RP2040\'s 29 GPIOs reach headers; the rest are test-pad only.',
      how: 'Dual Cortex-M0+ @ 133 MHz, 264 KB SRAM, 2 MB flash, PIO state machines. GP26–GP29 are the ADC inputs (GP29 also senses VSYS/3). BOOTSEL boots the USB mass-storage bootloader; no SWD debug pins are broken out.',
      wiringNote: 'Castellated edges solder to carrier boards. Power from USB-C 5V or the 5V pad; 3V3 pad is regulated out. Logic is 3.3V only — the pads are not 5V tolerant.',
      pins: [['5V','5V','power','USB 5V in (VSYS)',4,22],['GND','GND','power','Ground',4,34],['3V3','3V3','power','Regulated 3.3V out',4,46],['GP29','GP29','analog-in','GPIO29 / ADC3 (VSYS sense)',4,58],['GP28','GP28','analog-in','GPIO28 / ADC2',4,70],['GP27','GP27','analog-in','GPIO27 / ADC1',4,82],['GP26','GP26','analog-in','GPIO26 / ADC0',4,94],['GP15','GP15','digital','GPIO15',4,106],['GP14','GP14','digital','GPIO14',4,118],['GP0','GP0','digital','GPIO0',106,20],['GP1','GP1','digital','GPIO1',106,28],['GP2','GP2','digital','GPIO2',106,37],['GP3','GP3','digital','GPIO3',106,45],['GP4','GP4','digital','GPIO4 (I2C0 SDA default)',106,53],['GP5','GP5','digital','GPIO5 (I2C0 SCL default)',106,61],['GP6','GP6','digital','GPIO6',106,69],['GP7','GP7','digital','GPIO7',106,78],['GP8','GP8','digital','GPIO8',106,86],['GP9','GP9','digital','GPIO9',106,94],['GP10','GP10','digital','GPIO10',106,102],['GP11','GP11','digital','GPIO11',106,110],['GP12','GP12','digital','GPIO12',106,119],['GP13','GP13','digital','GPIO13',106,127],['GP17','GP17','digital','GPIO17 (SPI0 CS default)',12,136],['GP18','GP18','digital','GPIO18 (SPI0 SCK default)',22,136],['GP19','GP19','digital','GPIO19 (SPI0 MOSI default)',31,136],['GP20','GP20','digital','GPIO20 (SPI0 MISO default)',41,136],['GP21','GP21','digital','GPIO21',50,136],['GP22','GP22','digital','GPIO22',60,136],['GP23','GP23','digital','GPIO23',69,136],['GP24','GP24','digital','GPIO24',79,136],['GP25','GP25','digital','GPIO25 (onboard LED)',88,136],['GND','GND','power','Ground',98,136]],
      specs: [['SoC', 'RP2040 dual Cortex-M0+ @ 133 MHz'], ['Memory', '264 KB SRAM · 2 MB flash'], ['USB', 'USB-C device (BOOTSEL mass-storage)'], ['Size', '18 × 23 mm']],
      datasheet: { label: 'RP2040 datasheet — Raspberry Pi (PDF)', url: 'https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf' },
      sim: { behavior: 'controller', w: 110, h: 140, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'seeed-wio-terminal', name: 'Seeed Wio Terminal', cat: 'Microcontrollers', aliases: ['wio terminal', 'seeed wio', 'wio'],
      voltage: '3.3V logic · USB-C 5V in', summary: 'ATSAMD51P19 (120 MHz Cortex-M4) main MCU with a 2.4-inch colour LCD, Wi-Fi/BLE via an ESP32-D0WD coprocessor, Grove connectors and a user header (D1–D3, A0–A3, SDA/SCL, TX/RX, 5V/GND).',
      lead: 'The **Seeed Wio Terminal** pairs an ATSAMD51P19 Cortex-M4F @ 120 MHz with a 320×240 colour LCD, an ESP32-D0WD Wi-Fi/BLE coprocessor, Grove I2C + UART connectors, microSD, a buzzer, light sensor and IMU. The user header along the bottom brings out D1–D3, A0–A3, SDA/SCL, TX/RX and 5V/GND.',
      how: 'The SAMD51 runs your Arduino sketch (480 KB flash, 128 KB SRAM, hardware FPU + crypto). The ESP32 is a network coprocessor spoken to over SPI/AT commands — it is not the sketch CPU, so its pins do not appear on the user header.',
      wiringNote: '3.3V logic on every user pin. SDA/SCL are the default hardware I2C pins; TX/RX are the second UART (the Grove UART port)'+"'"+'s pins. Power from USB-C (5V) — the 5V header pin is USB-fed.',
      pins: [['D1','D1','digital','Digital IO 1',18,140],['D2','D2','digital','Digital IO 2',32,140],['D3','D3','digital','Digital IO 3',45,140],['A0','A0','analog-in','Analog input 0',59,140],['A1','A1','analog-in','Analog input 1',72,140],['A2','A2','analog-in','Analog input 2',86,140],['A3','A3','analog-in','Analog input 3',99,140],['SDA','SDA','i2c','I2C data',113,140],['SCL','SCL','i2c','I2C clock',126,140],['TX','TX','uart','UART TX',140,140],['RX','RX','uart','UART RX',153,140],['5V','5V','power','USB 5V rail',167,140],['GND','GND','power','Ground',180,140]],
      specs: [['SoC', 'ATSAMD51P19 Cortex-M4F @ 120 MHz'], ['Display', '2.4" 320×240 colour LCD'], ['Radios', 'Wi-Fi + BLE via ESP32-D0WD coprocessor'], ['USB', 'USB-C']],
      datasheet: { label: 'ATSAMD51 datasheet — Microchip (PDF)', url: dk('ATSAMD51P19 datasheet Microchip') },
      sim: { behavior: 'controller', w: 200, h: 150, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'adafruit-metro-m4', name: 'Adafruit Metro M4 Express', cat: 'Microcontrollers', aliases: ['metro m4', 'metro m4 express', 'adafruit metro'],
      voltage: '3.3V logic · USB-C 5V in', summary: 'Adafruit Metro M4 Express (SAMD51J19 @ 120 MHz): Uno-format shield-compatible headers but 3.3V logic — NOT 5V tolerant. A0 is a true DAC output; timers/pin functions differ from ATmega boards.',
      lead: 'The **Adafruit Metro M4 Express** fits the ATSAMD51J19 (120 MHz Cortex-M4F) onto the classic Uno shield footprint: power header west, analog header with A0–A5 + dedicated SDA/SCL, digital D0–D13 east, USB-C, a NeoPixel dome LED, QSPI flash and a 10-pin SWD header.',
      how: 'SAMD51 @ 120 MHz with 512 KB flash / 192 KB SRAM, true 12-bit DAC on A0, hardware crypto and floating-point. Pin functions follow the Arduino SAMD core (variant.cpp), not the ATmega328P map — check the pinout diagram for which pins carry timers/USB/SWD.',
      wiringNote: 'Shield-compatible mechanically and pin-count-wise, but every pin is 3.3V logic — 5V shields can damage it. Power via USB-C; the 5V pin is the USB rail, 3V3 is regulated.',
      pins: [['NC','NC','digital','No-connect (header position 1)',9,78],['IOREF','IOREF','power','I/O reference voltage',9,89],['RESET','RESET','power','Board reset',9,100],['3V3','3V3','power','3.3V regulated rail',9,111],['5V','5V','power','USB 5V rail',9,122],['GND','GND','power','Ground',9,133],['GND2','GND','power','Ground',9,144],['VIN','VIN','power','Raw supply input',9,155],['A0','A0','analog-in','Analog in / 12-bit DAC out',9,174],['A1','A1','analog-in','Analog input 1',9,185],['A2','A2','analog-in','Analog input 2',9,196],['A3','A3','analog-in','Analog input 3',9,207],['A4','A4','analog-in','Analog input 4 (SDA alias)',9,218],['A5','A5','analog-in','Analog input 5 (SCL alias)',9,229],['SCL','SCL','i2c','I2C clock (dedicated header pin)',192,52],['SDA','SDA','i2c','I2C data (dedicated header pin)',192,63],['AREF','AREF','power','Analog reference',192,74],['GND3','GND','power','Ground',192,85],['D13','D13','digital','Digital 13 (built-in LED)',192,96],['D12','D12','digital','Digital 12',192,107],['D11','D11','digital','Digital 11 / PWM',192,118],['D10','D10','digital','Digital 10 / PWM',192,129],['D9','D9','digital','Digital 9 / PWM',192,140],['D8','D8','digital','Digital 8',192,151],['D7','D7','digital','Digital 7',192,170],['D6','D6','digital','Digital 6 / PWM',192,181],['D5','D5','digital','Digital 5 / PWM',192,192],['D4','D4','digital','Digital 4',192,203],['D3','D3','digital','Digital 3 / PWM',192,214],['D2','D2','digital','Digital 2',192,225],['D1','D1','uart','Digital 1 / UART TX',192,236],['D0','D0','uart','Digital 0 / UART RX',192,247]],
      specs: [['SoC', 'ATSAMD51J19 Cortex-M4F @ 120 MHz'], ['Memory', '512 KB flash · 192 KB SRAM'], ['USB', 'USB-C (native USB + CDC/MIDI/HID)'], ['Extras', 'NeoPixel dome · QSPI flash · SWD header']],
      datasheet: { label: 'ATSAMD51J19 datasheet — Microchip (PDF)', url: dk('ATSAMD51J19 datasheet Microchip') },
      sim: { behavior: 'controller', w: 200, h: 250, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'arduino-leonardo', name: 'Arduino Leonardo', cat: 'Microcontrollers', aliases: ['leonardo', 'arduino leonardo'],
      voltage: '5V logic', summary: 'Arduino Leonardo (ATmega32U4 @ 16 MHz): Uno-format board with native USB (Micro-B) — appears as keyboard/mouse/CDC. Header labels match the Uno, plus A6–A11 analog aliases on D12/D10/D9/D8/D6/D4 and TX1/RX1 on D1/D0.',
      lead: 'The **Arduino Leonardo** puts the ATmega32U4 @ 16 MHz on the Uno R3 header layout, but its USB is native: the 32U4 is a USB device in silicon, so the board enumerates as a CDC serial port, keyboard or mouse with no bridge chip. D0/D1 double as UART RX/TX (Serial1), and A6–A11 analog aliases hide on D12/D10/D9/D8/D6/D4.',
      how: 'ATmega32U4 with 32 KB flash (4 KB seized by the Caterina bootloader), 2.5 KB SRAM. Native USB is driven by the chip itself — uploading resets the USB connection, and sketches can be USB HID devices. Reset sits at the NE corner by the USB port.',
      wiringNote: '5V logic throughout, like the Uno. Vin takes 7–12V. Because Serial0 is the native USB CDC, use Serial1 for classic UART wiring on D0/D1.',
      pins: [['NC','NC','digital','No-connect (header position 1)',9,78],['IOREF','IOREF','power','I/O reference voltage',9,89],['RESET','RESET','power','Board reset',9,100],['3V3','3V3','power','3.3V rail (max ~150 mA)',9,111],['5V','5V','power','Regulated 5V output rail',9,122],['GND','GND','power','Ground',9,133],['GND2','GND','power','Ground',9,144],['VIN','VIN','power','Raw supply input (7–12V)',9,155],['A0','A0','analog-in','Analog input 0',9,174],['A1','A1','analog-in','Analog input 1',9,185],['A2','A2','analog-in','Analog input 2',9,196],['A3','A3','analog-in','Analog input 3',9,207],['A4','A4','analog-in','Analog input 4 (SDA alias)',9,218],['A5','A5','analog-in','Analog input 5 (SCL alias)',9,229],['SCL','SCL','i2c','I2C clock (dedicated header pin)',192,52],['SDA','SDA','i2c','I2C data (dedicated header pin)',192,63],['AREF','AREF','power','Analog reference',192,74],['GND3','GND','power','Ground',192,85],['D13','D13','digital','Digital 13 (built-in LED)',192,96],['D12','D12','digital','Digital 12 / analog A11 alias',192,107],['D11','D11','digital','Digital 11 / PWM',192,118],['D10','D10','digital','Digital 10 / PWM / analog A8 alias',192,129],['D9','D9','digital','Digital 9 / PWM / analog A9 alias',192,140],['D8','D8','digital','Digital 8 / analog A10 alias',192,151],['D7','D7','digital','Digital 7',192,170],['D6','D6','digital','Digital 6 / PWM / analog A6 alias',192,181],['D5','D5','digital','Digital 5 / PWM',192,192],['D4','D4','digital','Digital 4 / analog A7 alias',192,203],['D3','D3','digital','Digital 3 / PWM',192,214],['D2','D2','digital','Digital 2 (interrupt 0)',192,225],['D1','D1','uart','Digital 1 / Serial1 TX',192,236],['D0','D0','uart','Digital 0 / Serial1 RX',192,247]],
      specs: [['SoC', 'ATmega32U4 @ 16 MHz'], ['Memory', '32 KB flash · 2.5 KB SRAM'], ['USB', 'Micro-B (native USB CDC/HID, no bridge)'], ['Form factor', 'Uno R3 headers']],
      datasheet: { label: 'ATmega32U4 datasheet — Microchip (PDF)', url: dk('ATmega32U4 datasheet Microchip') },
      sim: { behavior: 'controller', w: 200, h: 250, controls: [], params: { mode: 'blink', rail: 5 } } }),

    C({ slug: 'esp32-cam', name: 'ESP32-CAM', cat: 'Microcontrollers', aliases: ['esp32cam', 'ai thinker esp32-cam'],
      voltage: '3.3V logic · 5V in via MB adapter', summary: 'ESP32 + OV2640 camera on a stamp-size module: the cheapest Wi-Fi camera node — needs a USB-TTL adapter to program.',
      lead: 'The **ESP32-CAM** (AI-Thinker) combines an ESP32-S with an OV2640 camera on a 27×14.5 mm footprint — the go-to board for Wi-Fi camera traps, timelapses and QR scanners.',
      how: 'Programs over UART (GPIO1/GPIO3) with GPIO0 held low at reset; most people flash through the MB USB adapter or any USB-TTL and then switch GPIO0 back high. The camera needs ~160 mA+ burst current — weak 5V rails cause brownout resets.',
      wiringNote: 'Program with GPIO0 grounded, run with GPIO0 floating/high. Power from a stiff 5V capable of 500 mA peaks; the onboard regulator resets if you feed it less.',
      pins: [['5V','5V','power','5V input (from MB adapter)',0,18],['GND','GND','power','Ground',0,32],['3V3','3V3','power','3.3V rail',0,46],['GPIO0','GPIO0','digital','Boot strap — LOW at reset = download',0,60],['U0T','U0T (GPIO1)','uart','UART TX — programming + serial',0,74],['U0R','U0R (GPIO3)','uart','UART RX — programming + serial',0,88],['GPIO14','GPIO14','digital','IO (camera HSYNC on some revisions)',0,102],['GPIO15','GPIO15','digital','IO (camera VSYNC)',0,116],['GPIO13','GPIO13','digital','IO',176,18],['GPIO12','GPIO12','digital','IO (camera PCLK)',176,32],['GPIO2','GPIO2','digital','IO / status LED pin',176,46],['GPIO1','GPIO1','digital','IO (camera data bit)',176,60],['GPIO3','GPIO3','digital','IO',176,74],['GPIO16','GPIO16','digital','IO (PSRAM/flash on some boards)',176,88],['GPIO4','GPIO4','power','IO — also the flash-LED driver pin',176,102],['GPIO21','GPIO21','digital','IO',176,116]],
      specs: [['SoC', 'ESP32 dual-core @ 240 MHz'], ['Camera', 'OV2640 2MP (601×488 to UXGA)'], ['Radio', 'Wi-Fi b/g/n · BLE 4.2'], ['Power', '5V in, ≥500 mA peaks']],
      datasheet: { label: 'ESP32-CAM module documentation', url: dk('ESP32-CAM AI Thinker datasheet') },
      sim: { behavior: 'controller', w: 176, h: 136, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'sht31', name: 'SHT31 Humidity/Temperature Sensor', cat: 'Sensors', aliases: ['sht31', 'sht31-d'],
      voltage: '2.4–5.5V · I2C 0x44/0x45', summary: 'Sensirion SHT31-D: ±2% RH / ±0.3 °C calibrated humidity+temperature in one I2C chip — the lab-grade upgrade from DHT22.',
      lead: 'The **SHT31-D** measures relative humidity and temperature with factory-calibrated digital output over I2C (0x44, or 0x45 with ADDR high) — far more accurate and repeatable than thermistor/1-Wire hobby sensors.',
      how: 'A capacitive polymer RH element and a bandgap temperature sensor feed an on-chip ADC + calibration coefficients (CRC-checked frames). Heater and alert pins help with condensation recovery; repeatability is typically ±2% RH.',
      wiringNote: 'I2C only (plus an optional alert pin). 3.3V or 5V breaks out via the onboard regulator — check the specific board. Keep self-heating low: no fast polling bursts.',
      pins: [['VCC','VCC','power','Supply 2.4–5.5 V',0,20],['GND','GND','power','Ground',0,45],['SCL','SCL','i2c','I2C clock',0,70],['SDA','SDA','i2c','I2C data (0x44/0x45)',0,95]],
      specs: [['Humidity', '0–100% RH ±2%'], ['Temperature', '−40…125 °C ±0.3 °C typ'], ['Interface', 'I2C 0x44/0x45'], ['Supply', '2.4–5.5 V']],
      datasheet: { label: 'SHT31-D datasheet - Sensirion (PDF)', url: 'https://sensirion.com/media/documents/907CAA0F/63A5A569/Datasheet_SHT31.pdf', status: 'dead' }, // 404 verified 2026-12-13
      sim: { behavior: 'sensor-env', w: 110, h: 115, controls: [{ id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 24, unit: '°C', step: 0.1 }, { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 45, unit: '%RH', step: 1 }], params: { tempC: 24, humidity: 45 } } }),

    C({ slug: 'bme680', name: 'BME680 Air Quality Sensor', cat: 'Sensors', aliases: ['bme680', 'bosch bme680'],
      voltage: '1.8–3.6V chip · 3.3–5V modules · I2C/SPI', summary: 'Bosch BME680: humidity + pressure + temperature PLUS a heated metal-oxide gas sensor (VOC/air-quality index) in one tiny module.',
      lead: 'The **BME680** is the BME280’s successor with a fourth sensing element: a micro-hotplate gas sensor whose resistance tracks VOCs, letting Bosch’s BSEC software estimate an air-quality (IAQ) index.',
      how: 'The gas element must be heated in a profile (temperature steps) and read as resistance vs temperature; the firmware (BSEC) fuses it with RH to estimate CO₂-equivalent and IAQ. Raw resistance alone is hard to interpret across humidity swings.',
      wiringNote: '10-minute burn-in matters after manufacture. Heater pulses draw ~12 mA bursts. I2C 0x76/0x77 or SPI on the 6-pad GY variant.',
      pins: [['VCC','VCC','power','Regulated supply (module)',0,16],['GND','GND','power','Ground',0,36],['SCL','SCL','i2c','I2C clock',0,56],['SDA','SDA','i2c','I2C data (0x76/0x77)',0,76],['CS','CS','spi','SPI chip select (SPI mode)',0,94],['SDO','SDO','spi','SPI data out / I2C addr select',0,108]],
      specs: [['Humidity', '10–90% RH ±3%'], ['Pressure', '300–1100 hPa ±0.12'], ['Gas', 'VOC resistance (heated)'], ['Interface', 'I2C 0x76/77 · SPI']],
      datasheet: { label: 'BME680 datasheet - Bosch (PDF)', url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bme680-ds001.pdf' }, // path fixed (old /data/ path 404s; bst-bme680-ds001 verified alive)
      sim: { behavior: 'sensor-env', w: 110, h: 115, controls: [{ id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 24, unit: '°C', step: 0.1 }, { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 45, unit: '%RH', step: 1 }, { id: 'pressureHPa', label: 'Pressure', min: 950, max: 1050, def: 1013, unit: 'hPa', step: 0.1 }], params: { tempC: 24, humidity: 45, pressureHPa: 1013 } } }),

    C({ slug: 'bmp280', name: 'BMP280 Pressure Sensor', cat: 'Sensors', aliases: ['bmp280', 'bosch bmp280'],
      voltage: '1.8–3.6V chip · 3.3–5V GY modules · I2C/SPI', summary: 'Bosch BMP280: tiny absolute-pressure sensor (±1 hPa) for altimeters and weather stations — the BME280 without humidity, on blue GY boards.',
      lead: 'The **BMP280** is Bosch’s entry pressure sensor: 300–1100 hPa absolute pressure and temperature over I2C/SPI, factory-trimmed, in a 2×2.5 mm LGA — everything in the BME280 except the humidity element.',
      how: 'A piezoresistive bridge is read by an internal 24-bit ADC and compensated with factory trim coefficients over the bus. Altitudes derive from pressure via the barometric formula — ±1 m relative accuracy is realistic with filtering.',
      wiringNote: 'GY-BMP280 boards are BLUE (the purple boards are BME280) with 6 pads: VCC GND SCL SDA CS SDO — CS selects SPI vs I2C address. Vent the port; do not wash flux into it.',
      pins: [['VCC','VCC','power','Regulated supply (module)',0,20],['GND','GND','power','Ground',0,45],['SCL','SCL','i2c','I2C clock',0,70],['SDA','SDA','i2c','I2C data (0x76/0x77)',0,95]],
      specs: [['Pressure', '300–1100 hPa ±1 (typ 0.16)'], ['Temperature', '−40…85 °C ±1 °C'], ['Interface', 'I2C 0x76/77 · SPI'], ['Supply', '1.8–3.6 V chip']],
      datasheet: { label: 'BMP280 datasheet - Bosch (PDF)', url: 'https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmp280-ds001.pdf' }, // path fixed (old /data/ path 404s; bst-bmp280-ds001 verified alive)
      sim: { behavior: 'sensor-env', w: 110, h: 115, controls: [{ id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 24, unit: '°C', step: 0.1 }, { id: 'pressureHPa', label: 'Pressure', min: 950, max: 1050, def: 1013, unit: 'hPa', step: 0.1 }], params: { tempC: 24, pressureHPa: 1013 } } }),

    C({ slug: 'vl53l1x', name: 'VL53L1X Time-of-Flight Sensor', cat: 'Sensors', aliases: ['vl53l1x', 'tof 4m'],
      voltage: '2.6–3.5V · I2C 0x29', summary: 'ST VL53L1X: laser ToF ranging to 4 m at 50 Hz with a narrow 15° field of view — the long-range sibling of the VL53L0X.',
      lead: 'The **VL53L1X** times 940 nm laser pulses to measure distance up to ~4 m (white target) at up to 50 Hz, with a tighter 15° FOV than the L0X so it spots small or distant targets.',
      how: 'An SPAD array times single photons; ST’s tuning firmware handles offset/gain calibration and ambient rejection. Range shrinks fast on dark, angled or sunlit targets — signal-rate (kC) tells you how much to trust a reading.',
      wiringNote: 'Same 0x29 I2C address and breakout style as the VL53L0X but a different tuning driver — libraries are not interchangeable. Cover-glass crosstalk calibration matters at <10 cm.',
      pins: [['VIN','VIN','power','Breakout input 3.3–5 V (chip 2.6–3.5 V)',15,108],['GND','GND','power','Ground',45,108],['SCL','SCL','i2c','I2C clock',75,108],['SDA','SDA','i2c','I2C data (0x29)',105,108],['GPIO1','GPIO1','digital','Interrupt (threshold crossing)',135,108],['XSHUT','XSHUT','digital','Shutdown control',160,108]],
      specs: [['Range', '0.04–4 m (white, indoor)'], ['Accuracy', '±3% typical'], ['FOV', '15° cut down'], ['Interface', 'I2C 0x29']],
      datasheet: { label: 'VL53L1X datasheet — ST (PDF)', url: 'https://www.st.com/resource/en/datasheet/vl53l1x.pdf' },
      sim: { behavior: 'sensor-distance', w: 170, h: 122, controls: [{ id: 'distanceCm', label: 'Distance to target', min: 3, max: 400, def: 80, unit: 'cm', step: 1 }], params: { distanceCm: 80 } } }),

    C({ slug: 'aht20', name: 'AHT20 Humidity/Temperature Sensor', cat: 'Sensors', aliases: ['aht20', 'aht10'],
      voltage: '2.0–5.5V · I2C 0x38', summary: 'AHT20: the cheap white I2C humidity+temperature module inside a million ESP8266 weather nodes — calibrated, no CRC hassle, 0x38 always.',
      lead: 'The **AHT20** is the ubiquitous white-capsule humidity/temperature sensor on ESP8266/ESP32 weather modules: I2C at fixed address 0x38, factory calibrated, ±2% RH typical.',
      how: 'A capacitive RH element and thermistor feed an internal ASIC that returns calibrated T/RH as two 20-bit values in one I2C frame. First conversion after power-up takes ~80 ms; the status bit says when data is ready.',
      wiringNote: 'Address is always 0x38 (no select pin). Very common clones ship AHT10 firmware-compatible variants — most Arduino libraries accept both. Keep the capsule dry of flux wash.',
      pins: [['VCC','VCC','power','Supply 2.0–5.5 V',30,82],['GND','GND','power','Ground',52,82],['SCL','SCL','i2c','I2C clock',74,82],['SDA','SDA','i2c','I2C data (0x38)',96,82]],
      specs: [['Humidity', '0–100% RH ±2%'], ['Temperature', '−40…85 °C ±0.3 °C'], ['Interface', 'I2C 0x38'], ['Supply', '2.0–5.5 V']],
      datasheet: { label: 'AHT20 datasheet — ASAIR', url: dk('AHT20 datasheet ASAIR') },
      sim: { behavior: 'sensor-env', w: 120, h: 90, controls: [{ id: 'tempC', label: 'Temperature', min: -10, max: 50, def: 24, unit: '°C', step: 0.1 }, { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 45, unit: '%RH', step: 1 }], params: { tempC: 24, humidity: 45 } } }),

    C({ slug: 'ads1115', name: 'ADS1115 16-bit ADC Module', cat: 'Sensors', aliases: ['ads1115', 'gy-ads1115'],
      voltage: '2.0–5.5V · I2C 0x48–0x4B', summary: 'TI ADS1115: 16-bit 4-channel I2C ADC with PGA — measure 0–6.144 V signals with 152 µV resolution from any 3.3/5V MCU.',
      lead: 'The **ADS1115** module adds a true 16-bit analog-to-digital converter to microcontrollers: four single-ended (or two differential) inputs, a programmable-gain amplifier up to ±6.144 V FS, and 860 SPS over I2C.',
      how: 'A delta-sigma ADC oversamples and filters noise internally; the PGA scales small signals up before conversion (down to ±256 mV full-scale). Address pins ADDR tie to 0x48–0x4B, so four modules share one bus.',
      wiringNote: 'Set the PGA range above your max input or you clip silently. Tie ADDR to GND/VCC/SDA/SCL for 0x48/49/4A/4B. It never drives outputs — read results over I2C.',
      pins: [['VCC','VCC','power','Supply 2.0–5.5 V',18,92],['GND','GND','power','Ground',33,92],['SCL','SCL','i2c','I2C clock',48,92],['SDA','SDA','i2c','I2C data',63,92],['A0','A0','analog-in','Analog input 0',78,92],['A1','A1','analog-in','Analog input 1',93,92],['A2','A2','analog-in','Analog input 2',108,92],['A3','A3','analog-in','Analog input 3',123,92]],
      specs: [['Resolution', '16-bit delta-sigma'], ['Rate', '8–860 SPS'], ['PGA ranges', '±6.144 V … ±0.256 V'], ['Address', '0x48–0x4B']],
      datasheet: { label: 'ADS1115 datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/ads1115.pdf' },
      sim: { behavior: 'sensor-analog', w: 140, h: 100, controls: [{ id: 'inputV', label: 'A0 input voltage', min: 0, max: 5, def: 1.65, unit: 'V', step: 0.01 }], params: { inputV: 1.65 } } }),

    C({ slug: 'hx711', name: 'HX711 Load Cell Amplifier', cat: 'Sensors', aliases: ['hx711', 'hx711 module'],
      voltage: '2.6–5.5V · 2-wire bit-bang', summary: 'HX711: 24-bit bridge-sensor ADC for strain-gauge load cells — the chip inside every cheap digital scale and smart-bin project.',
      lead: 'The **HX711** reads Wheatstone-bridge load cells with a 24-bit ADC and programmable gain (128×/64×), talking to the MCU over just two wires (DT data + SCK clock) — no I2C/SPI at all.',
      how: 'Pulse SCK 25× for channel A gain-128, 26× for channel B, 27× for channel A gain-64. DT falls when a conversion is ready; rates are 10 SPS (jumper low) or 80 SPS (jumper high). Offset/gain calibration against a known weight is mandatory.',
      wiringNote: 'Keep SCK pulses <60 µs or the chip power-cycles. Long unshielded bridge wires pick up mains hum — twist them and calibrate with the cell screwed down.',
      pins: [['VCC','VCC','power','Supply 2.6–5.5 V',52,92],['GND','GND','power','Ground',74,92],['DT','DT (DOUT)','digital','Data out — falls when ready',96,92],['SCK','SCK (PD_SCK)','digital','Clock in — pulse to read',118,92]],
      specs: [['ADC', '24-bit sigma-delta'], ['Gain', '128 / 64 PGA'], ['Rate', '10 or 80 SPS'], ['Bus', '2-wire proprietary (DT/SCK)']],
      datasheet: { label: 'HX711 datasheet — AVIA', url: dk('HX711 datasheet AVIA') },
      sim: { behavior: 'sensor-analog', w: 140, h: 100, controls: [{ id: 'weightG', label: 'Load on cell', min: 0, max: 5000, def: 0, unit: 'g', step: 10 }], params: { weightG: 0 } } }),

    C({ slug: 'acs712', name: 'ACS712 Current Sensor Module', cat: 'Power & Modules', aliases: ['acs712', 'acs712t'],
      voltage: '5V · analog out', summary: 'ACS712 (5A/20A/30A): Hall-effect isolated current sensing — measure motor draw without breaking the wire, 185 mV/A at 5A.',
      lead: 'The **ACS712 module** measures DC (and AC) current flowing through its screw terminals via an isolated Hall sensor: the MCU reads a voltage proportional to current, galvanically isolated from the load.',
      how: 'Zero current sits at VCC/2 (2.5 V at 5 V supply); sensitivity is 185 mV/A (5A), 100 mV/A (20A) or 66 mV/A (30A) versions. The internal conductor resistance (~1.2 mΩ) drops almost no voltage but dissipates I²R heat at full current.',
      wiringNote: 'Match the variant (5/20/30A) to your shunt — the wrong one misreads 3×. It is noisy unfiltered: average 50+ samples and re-zero at true zero current.',
      pins: [['VCC','VCC','power','5 V supply',34,102],['GND','GND','power','Ground',58,102],['OUT','OUT','analog-out','Current-sense voltage (185 mV/A @5A)',82,102],['VIN+','VIN+','power','Load current in (+ terminal)',106,102],['VIN-','VIN−','power','Load current out (− terminal)',130,102]],
      specs: [['Ranges', '5A / 20A / 30A variants'], ['Sensitivity', '185 / 100 / 66 mV per A'], ['Isolation', '2.1 kVrms'], ['Zero point', 'VCC/2']],
      datasheet: { label: 'ACS712 datasheet — Allegro', url: dk('ACS712 Allegro datasheet') },
      sim: { behavior: 'sensor-analog', w: 160, h: 110, controls: [{ id: 'currentA', label: 'Load current', min: -5, max: 5, def: 0, unit: 'A', step: 0.1 }], params: { currentA: 0 } } }),

    C({ slug: 'veml7700', name: 'VEML7700 Ambient Light Sensor', cat: 'Sensors', aliases: ['veml7700', 'veml6030'],
      voltage: '1.8–3.6V · I2C 0x10', summary: 'Vishay VEML7700: lux-accurate ambient light sensing (0.004–120 klx) with excellent sunlight immunity for auto-brightness projects.',
      lead: 'The **VEML7700** reports illuminance in lux directly over I2C (0x10) with a spectral response closely matched to the human eye — the part behind countless auto-dimming displays.',
      how: 'A photodiode integrates ambient light while an IR-compensated channel rejects sunlight heat; gain/integration-time registers trade resolution for update rate down to 3.6 mlx steps. A threshold interrupt flags sudden light changes.',
      wiringNote: 'It reads lux, unlike a raw LDR divider — no calibration curve needed. Keep the window clear of dark enclosures or add the datasheet correction factor.',
      pins: [['VIN','VIN','power','Supply 1.8–3.6 V',30,82],['GND','GND','power','Ground',52,82],['SCL','SCL','i2c','I2C clock',74,82],['SDA','SDA','i2c','I2C data (0x10)',96,82]],
      specs: [['Range', '0.004–120,000 lux'], ['Accuracy', '±10% (typ, matched spectrum)'], ['Interface', 'I2C 0x10'], ['Supply', '1.8–3.6 V']],
      datasheet: { label: 'VEML7700 datasheet — Vishay', url: dk('VEML7700 Vishay datasheet') },
      sim: { behavior: 'sensor-analog', w: 120, h: 90, controls: [{ id: 'lux', label: 'Ambient light', min: 0, max: 10000, def: 300, unit: 'lx', step: 10 }], params: { lux: 300 } } }),

    C({ slug: 'mq-135', name: 'MQ-135 Air Quality Sensor', cat: 'Sensors', aliases: ['mq135', 'mq-135 module'],
      voltage: '5V heater · analog + digital', summary: 'MQ-135: heated SnO₂ element sensitive to NH₃, benzene, smoke and CO₂ — the classic (if crude) air-quality module with AO + DO.',
      lead: 'The **MQ-135** is a heated tin-dioxide gas sensor on an LM393 breakout: AO varies with reducing-gas concentration (ammonia, benzene, smoke, alcohol), DO flips at the trimpot threshold.',
      how: 'The 5V heater (~31 Ω) must burn in for 24–48 h before readings stabilise, and the sensing resistance follows a log-log curve vs ppm — without a calibration gas you get trends, not lab numbers.',
      wiringNote: 'Watch heater power (~150 mA continuous) in battery designs. AO is ratiometric to VCC; DO threshold is set by the onboard trimpot.',
      pins: [['VCC','VCC','power','5 V (heater)',37,112],['GND','GND','power','Ground',55,112],['DO','DO','digital','LM393 digital out',73,112],['AO','AO','analog-out','Gas-sensitive analog voltage',91,112]],
      specs: [['Senses', 'NH₃ · benzene · smoke · CO₂ (trend)'], ['Heater', '5V ≈150 mA'], ['Outputs', 'AO analog + DO digital'], ['Burn-in', '24–48 h']],
      datasheet: { label: 'MQ-135 manual (Winsen)', url: dk('MQ-135 sensor datasheet Winsen') },
      sim: { behavior: 'sensor-analog', w: 176, h: 122, controls: [{ id: 'gasPpm', label: 'Gas level', min: 0, max: 10000, def: 300, unit: 'ppm', step: 50 }], params: { gasPpm: 300 } } }),

    C({ slug: 'mq-7', name: 'MQ-7 Carbon Monoxide Sensor', cat: 'Sensors', aliases: ['mq7', 'mq-7 module'],
      voltage: '5V heater · analog + digital', summary: 'MQ-7: CO-specific heated sensor that must cycle its heater (60 s at 5V / 90 s at 1.4V) — the cheap carbon-monoxide alarm element.',
      lead: 'The **MQ-7** detects carbon monoxide with a heated SnO₂ element, but only reads correctly when its heater cycles between 5V (burn-off) and 1.4V (measure) — a timer the MCU must drive.',
      how: 'At 5V the heater cleans the surface; at 1.4V CO adsorbs and resistance falls with CO ppm (20–2000 ppm range). Sampling mid-cycle without the heater profile gives garbage — most modules hard-wire 5V and only trend.',
      wiringNote: 'For anything resembling a safety reading use a certified electrochemical CO cell instead; the MQ-7 is a demonstrator. AO threshold DO via LM393 trimpot.',
      pins: [['VCC','VCC','power','5 V (heater)',37,112],['GND','GND','power','Ground',55,112],['DO','DO','digital','LM393 digital out',73,112],['AO','AO','analog-out','CO-sensitive analog voltage',91,112]],
      specs: [['Senses', 'CO 20–2000 ppm'], ['Heater cycle', '5V 60 s / 1.4V 90 s'], ['Outputs', 'AO analog + DO digital'], ['Burn-in', '24–48 h']],
      datasheet: { label: 'MQ-7 manual (Winsen)', url: dk('MQ-7 sensor datasheet Winsen') },
      sim: { behavior: 'sensor-analog', w: 176, h: 122, controls: [{ id: 'gasPpm', label: 'CO level', min: 20, max: 2000, def: 50, unit: 'ppm', step: 10 }], params: { gasPpm: 50 } } }),

    C({ slug: 'soil-resistive-module', name: 'Resistive Soil Moisture Module (HL-69)', cat: 'Sensors', aliases: ['soil resistive', 'hl-69', 'fc-28 probe'],
      voltage: '3.3–5V · AO + DO', summary: 'HL-69: the forked resistive probe + LM393 board in every plant-watering kit — cheap, and famously eaten away by electrolysis within months.',
      lead: 'The **HL-69 resistive soil module** is a forked FR4 probe wired to an LM393 comparator board: AO falls as soil conductivity rises, DO flips when drier than the trimpot threshold.',
      how: 'Two exposed tracks form a resistor through the soil; wetter soil = lower resistance. Continuous DC excitation electrolyses the tracks away — power the probe only during readings if it must live a season.',
      wiringNote: 'Prefer the capacitive v1.2 probe for permanent installs. DO blue fleet: trimpot sets dry threshold clockwise = drier trigger. AO reads ~0–4V in wet soil at 5V supply.',
      pins: [['AO','AO','analog-out','Moisture analog voltage',158,107],['DO','DO','digital','LM393 digital out',174,107],['GND','GND','power','Ground',190,107],['VCC','VCC','power','3.3–5 V supply',206,107]], // header centres on-board at y107 (was y128 floating below the board)
      specs: [['Probe', 'Resistive fork (FR4)'], ['Board', 'LM393 + trimpot + LEDs'], ['Outputs', 'AO analog + DO digital'], ['Weakness', 'Probe corrodes under DC']],
      datasheet: { label: 'HL-69 soil module tutorial', url: dk('HL-69 soil moisture sensor module') },
      sim: { behavior: 'sensor-analog', w: 240, h: 140, controls: [{ id: 'moisturePct', label: 'Soil moisture', min: 0, max: 100, def: 40, unit: '%', step: 1 }], params: { moisturePct: 40 } } }),

    C({ slug: 'mpu9250', name: 'MPU-9250 9-Axis IMU', cat: 'Sensors', aliases: ['mpu9250', 'gy-9250'],
      voltage: '3.3V logic (5V-tolerant boards) · I2C/SPI', summary: 'MPU-9250: the MPU-6050 plus a magnetometer (AK8963) — 9-axis accel/gyro/compass on GY-9250 breakouts for heading-aware projects.',
      lead: 'The **MPU-9250** adds a compass to the GY-521 formula: the same Bosch-style noise-optimised 6-axis core plus an AK8963 magnetometer inside, still 3.3V logic over I2C/SPI.',
      how: 'The internal DMP fuses accel+gyro (magnetometer needs manual reads through the MPU’s aux I2C). Hard/soft-iron calibration is mandatory for a usable heading, and the DMP adds latency most projects do not need.',
      wiringNote: 'Address 0x68/0x69 by AD0 like the MPU-6050; the AK8963 sits behind the MPU at 0x0C. Keep motors/batteries away from the compass end of the board.',
      pins: [['VCC','VCC','power','Supply (3.3V logic)'],['GND','GND','power','Ground'],['SCL','SCL','i2c','I2C clock'],['SDA','SDA','i2c','I2C data'],['INT','INT','digital','Data-ready / DMP interrupt'],['AD0','AD0','digital','I2C address select']],
      specs: [['Axes', 'Accel + gyro + compass (9-axis)'], ['Mag', 'AK8963 16-bit'], ['Interface', 'I2C 0x68/69 · SPI'], ['Supply', '3.3V logic']],
      datasheet: { label: 'MPU-9250 product brief — TDK', url: dk('MPU-9250 datasheet TDK') },
      sim: { behavior: 'sensor-imu', w: 120, h: 80, controls: [{ id: 'tiltDeg', label: 'Tilt angle', min: -90, max: 90, def: 0, unit: 'deg', step: 1 }, { id: 'spinDps', label: 'Spin rate', min: -250, max: 250, def: 0, unit: '°/s', step: 5 }], params: { tiltDeg: 0, spinDps: 0 } } }),

    C({ slug: 'jsn-sr04t', name: 'JSN-SR04T Ultrasonic Sensor (UART Probe)', cat: 'Sensors', aliases: ['jsnsr04t', 'jsn-sr04t waterproof'],
      voltage: '5V · UART 9600 baud (or pulse mode)', summary: 'JSN-SR04T: waterproof probe on a cable + separate control board — distance in mm over UART, the parking-sensor upgrade to HC-SR04.',
      lead: 'The **JSN-SR04T** splits the sensor from the electronics: a sealed probe on a cable snaps into the control board’s JST socket, and the board defaults to UART mode streaming distance in millimetres at 9600 baud.',
      how: 'A 40 kHz piezo pair in one sealed capsule times echoes over 25 cm–4.5 m. Jumpers select trigger-pulse mode (TRIG/ECHO pins like HC-SR04) vs UART containment mode. The expansion socket takes a second probe.',
      wiringNote: 'UART mode needs only VCC/TX/RX/GND — RX takes a trigger byte (0x55) if you want on-demand reads. It cannot do <25 cm in UART mode; pulse mode reaches ~20 cm.',
      pins: [['VCC','VCC','power','5 V supply',173,130],['TX','TX','uart','Distance out (ASCII mm @9600)',191,130],['RX','RX','uart','Trigger byte in / pulse trig',209,130],['GND','GND','power','Ground',227,130]],
      specs: [['Range', '25 cm–4.5 m (UART)'], ['Modes', 'UART / pulse (jumper)'], ['Probe', 'Sealed, cabled'], ['Supply', 'DC 5 V']],
      datasheet: { label: 'JSN-SR04T module manual', url: dk('JSN-SR04T ultrasonic module manual') },
      sim: { behavior: 'sensor-distance', w: 260, h: 140, controls: [{ id: 'distanceCm', label: 'Distance to target', min: 25, max: 450, def: 80, unit: 'cm', step: 1 }], params: { distanceCm: 80 } } }),

    C({ slug: 'ili9341-tft', name: 'ILI9341 2.8″ TFT Display Module', cat: 'Actuators & Displays', aliases: ['ili9341', '2.8 inch tft'],
      voltage: '3.3V logic · 5V-tolerant boards vary · SPI', summary: 'ILI9341 2.8″ 320×240 colour TFT module with resistive touch — the chunky SPI display behind half the DIY oscilloscopes and instrument clusters.',
      lead: 'The **ILI9341 2.8″ module** is a 320×240 colour LCD with an STMPE811/ADS7846 resistive touch layer, driven over SPI plus a separate touch SPI bus (14 pins total in the common breakout).',
      how: 'Framebuffers are streamed as 16-bit RGB565 over SPI at up to ~40 MHz; the controller holds no framebuffer, so partial window writes (CASET/PASET) keep redraws fast. Backlight LED pin takes 3.3V.',
      wiringNote: 'Shared SPI bus with the touch controller needs separate CS lines. Logic is 3.3V — many red modules tolerate 5V on VCC only; level-shift MOSI/SCK/CS from 5V MCUs.',
      pins: [['VCC','VCC','power','3.3 V logic supply (red boards tolerate 5V)'],['GND','GND','power','Ground'],['CS','CS','spi','Display SPI chip select'],['RST','RST','digital','Display reset'],['DC','DC','digital','Data/command select'],['MOSI','MOSI (SDI)','spi','Display SPI data'],['SCK','SCK','spi','Display SPI clock'],['LED','LED','power','Backlight (3.3V)'],['MISO','MISO (SDO)','spi','Display SPI data out (status)'],['T_CLK','T_CLK','spi','Touch SPI clock'],['T_CS','T_CS','spi','Touch chip select'],['T_DI','T_DI','spi','Touch SPI data in'],['T_DO','T_DO','spi','Touch SPI data out'],['PEN','PEN','digital','Touch pen-interrupt (active-low)']],
      specs: [['Resolution', '320 × 240 (RGB565)'], ['Interface', 'SPI display + SPI touch'], ['Touch', 'Resistive 4-wire'], ['Size', '2.8″ module']],
      datasheet: { label: 'ILI9341 datasheet — Ilitek', url: dk('ILI9341 datasheet Ilitek') },
      sim: { behavior: 'oled', w: 190, h: 172, controls: [], params: {} } }),

    C({ slug: 'st7789-tft', name: 'ST7789 1.54″ IPS TFT Display', cat: 'Actuators & Displays', aliases: ['st7789', '1.47 inch tft', 'st7789v'],
      voltage: '3.3V logic · SPI/I2C', summary: 'ST7789 1.54″ 240×240 IPS TFT: punchy full-colour SPI display with in-plane switching — the modern small screen for instruments and watches.',
      lead: 'The **ST7789** drives a 240×240 IPS LCD over SPI (or 3-wire variants): wide viewing angles, 262k colours, and the same command set lineage as the ST7735 that made small TFTs ubiquitous.',
      how: 'Windows are set with CASET/PASET then streamed RGB565; MADCTL flips orientation per module wiring (240×240 square needs no rotation games). BLK backlight is a simple transistor-driven LED pin.',
      wiringNote: '3.3V logic only. Bare modules lack level shifting — use a 3.3V MCU or a level shifter. Some boards strap SPI-vs-I2C with solder jumpers; check the silk.',
      pins: [['GND','GND','power','Ground'],['VCC','VCC','power','3.3 V supply'],['SCL','SCL','spi','SPI clock / I2C clock strap'],['SDA','SDA','spi','SPI data in (MOSI)'],['RES','RES','digital','Reset (active-low)'],['DC','DC','digital','Data/command'],['CS','CS','spi','SPI chip select'],['BLK','BLK','power','Backlight enable']],
      specs: [['Resolution', '240 × 240 IPS'], ['Colours', '262K (RGB565/666)'], ['Interface', 'SPI (8-bit 8080 on some)'], ['Size', '1.54″ module']],
      datasheet: { label: 'ST7789V datasheet — Sitronix', url: dk('ST7789V datasheet Sitronix') },
      sim: { behavior: 'oled', w: 190, h: 172, controls: [], params: {} } }),

    C({ slug: 'sh1106-oled', name: 'SH1106 1.3″ OLED Display', cat: 'Actuators & Displays', aliases: ['sh1106', '1.3 inch oled'],
      voltage: '3.3–5V · I2C 0x3C or SPI', summary: 'SH1106 1.3″ OLED module: 128×64 monochrome on the SH1106 controller (132×64 RAM — mind the 2-pixel column offset) over I2C or SPI.',
      lead: 'The **SH1106 1.3″ OLED** looks like the SSD1306 module but runs the SH1106 controller: 132×64 display RAM behind a 128×64 panel, so column-addressed writes start 2 px in or the image shifts.',
      how: 'Page-addressed GDDRAM like the SSD1306, but the extra 4 RAM columns per side trip up libraries that assume 128-wide RAM. I2C modules are 4-pin (GND VCC SCL SDA); SPI forms add DC/CS/RES/MOSI/SCK.',
      wiringNote: 'Use an SH1106 driver setting (DISPLAYOFFSET/column offset) — an SSD1306 library shifted by 2 px is the classic bug. 3.3–5V modules have onboard regulation.',
      pins: [['GND','GND','power','Ground',20,12],['VCC','VCC','power','3.3–5 V supply',60,12],['SCL','SCL','i2c','I2C clock',100,12],['SDA','SDA','i2c','I2C data (0x3C)',140,12]],
      specs: [['Resolution', '128 × 64'], ['Controller', 'SH1106 (132×64 RAM)'], ['Interface', 'I2C 0x3C (SPI variant exists)'], ['Size', '1.3″ module']],
      datasheet: { label: 'SH1106 datasheet — SINO Wealth', url: dk('SH1106 datasheet') },
      sim: { behavior: 'oled', w: 170, h: 115, controls: [], params: {} } }),

    C({ slug: 'nema17-stepper', name: 'NEMA17 Stepper Motor (42×42)', cat: 'Actuators & Displays', aliases: ['nema17', '42 stepper', '17HS4401'],
      voltage: 'Coil 2.5–12V via driver · 1.8°/step', summary: 'NEMA17 42 mm hybrid stepper: 1.8° steps, ~40 N·cm holding torque — the frame size behind most desktop 3D printers and CNC routers.',
      lead: 'The **NEMA17** is the 42×42 mm bipolar hybrid stepper: two coils (6-wire unipolar variants exist, but bipolar A+/A−/B+/B− is the norm now), 200 full steps per revolution, driven by chopper drivers like the A4988/TMC2209.',
      how: 'Torque comes from alternating coil polarity; microstepping (8–256×) smooths motion for the driver, not extra holding torque. Rated current (typ 1.7 A/phase for 17HS4401) is set in the driver — stall torque collapses if you under-drive it.',
      wiringNote: 'Never connect/disconnect coils live on a spinning driver (back-EMF spikes kill H-bridges). Phase pairs: measure continuity — A pair and B pair are the two low-resistance combos.',
      pins: [['A+','A+','power','Coil A +',24,170],['A-','A−','power','Coil A −',40,172],['B+','B+','power','Coil B +',56,174],['B-','B−','power','Coil B −',72,176]],
      specs: [['Frame', '42 × 42 mm (NEMA17)'], ['Step angle', '1.8° (200/rev)'], ['Holding torque', '≈40–59 N·cm'], ['Typical', '17HS4401 · 1.7 A/phase']],
      datasheet: { label: 'NEMA17 stepper specifications (17HS4401 class)', url: dk('17HS4401 stepper motor specifications') },
      sim: { behavior: 'stepper', w: 240, h: 190, controls: [{ id: 'stepRate', label: 'Step rate', min: -1000, max: 1000, def: 400, unit: 'steps/s', step: 50 }], params: { stepRate: 400, angle: 0 } } }),

    C({ slug: 'solenoid-jf0530', name: 'JF-0530 Push Solenoid (5V)', cat: 'Actuators & Displays', aliases: ['jf-0530', 'push solenoid', '5v solenoid'],
      voltage: 'Coil 5V DC · ~1A pull', summary: 'JF-0530 frame solenoid: power the coil and the spring-loaded plunger snaps out ~10 mm — door locks, dispensers and pinball-style kickers.',
      lead: 'The **JF-0530** is an open-frame push solenoid: a blue-tape coil in a zinc U-frame yanks its plunger out ~10 mm when energised, driven by a transistor/MOSFET (flyback diode mandatory).',
      how: 'Current in the coil magnetises the frame and pulls the plunger against its return spring. Pull force falls steeply with stroke, and holding it energised cooks the coil — pulse it, or PWM-hold at reduced duty.',
      wiringNote: 'Red wire +, black −. Always a flyback diode (1N4007) across the coil for inductive kickback. Intermittent duty only — continuous energising overheats in minutes.',
      pins: [['+','+ (red)','power','Coil + (red wire)',5,54],['-','− (black)','power','Coil − (black wire)',5,74]],
      specs: [['Stroke', '≈10 mm pull-in'], ['Coil', '5V DC ≈1 A'], ['Frame', 'Open U-frame ~35×20 mm'], ['Duty', 'Intermittent']],
      datasheet: { label: 'JF-0530 solenoid specifications', url: dk('JF-0530 solenoid specifications') },
      sim: { behavior: 'motor-load', w: 180, h: 128, controls: [{ id: 'drivePct', label: 'Energised', min: 0, max: 100, def: 0, unit: '%', step: 100 }], params: { drivePct: 0 } } }),

    C({ slug: 'blower-5015', name: '5015 Blower Fan 5V', cat: 'Actuators & Displays', aliases: ['5015 blower', 'turbo blower fan'],
      voltage: '5V DC brushless', summary: '5015 tangential blower (50×50×15 mm): sucks air from the top face and jets it out the side duct — for hotends, enclosures and chip cooling.',
      lead: 'The **5015 blower** is a tangential (centrifugal) fan, not an axial one: air enters the round top intake and exits the rectangular side duct at several m/s — perfect for blowing along a surface.',
      how: 'A brushless impeller spins inside the snail housing; tachometer leads on some variants report speed. Static pressure beats axial fans for forcing air through ducts and heatsink fins.',
      wiringNote: 'Red +, black −; blue/yellow tach wires where fitted. Runs best at full 5V (stalls/chatters below ~3.5V). JST-PH on some hobby versions.',
      pins: [['+','+ (red)','power','Fan + (red wire)',83,124],['-','− (black)','power','Fan − (black wire)',92,124]],
      specs: [['Size', '50 × 50 × 15 mm'], ['Voltage', '5V DC brushless'], ['Bearing', 'Sleeve/ball'], ['Outlet', 'Tangential duct']],
      datasheet: { label: '5015 blower fan specifications', url: dk('5015 blower fan specifications') },
      sim: { behavior: 'motor-load', w: 180, h: 128, controls: [{ id: 'drivePct', label: 'Drive', min: 0, max: 100, def: 0, unit: '%', step: 5 }], params: { drivePct: 0 } } }),

    C({ slug: 'digital-multimeter', name: 'Digital Multimeter (DT-830 Class)', cat: 'Power & Modules', aliases: ['multimeter', 'dmm', 'dt830', 'voltmeter'],
      voltage: '9V battery · bench tool', summary: 'The yellow-holstered, dark-bodied DT-830-class DMM: DC/AC volts, DC current, resistance, diode/beeper and hFE — the first instrument on every electronics bench.',
      lead: 'A **handheld digital multimeter** (DT-830 class) measures DC/AC voltage, DC current, resistance and diode drop with a rotary mode dial, a 3½-digit LCD and three banana jacks along the bottom edge: COM (black, left), VΩmA (red) and 10ADC (red).',
      how: 'The dial selects the range network; the meter auto-switches nothing (manual ranging on this class). The combined VΩmA jack measures volts/Ω/diode/continuity and ≤200 mA (fused); the separate 10ADC jack is an UNFUSED shunt — 10 A max for 10 s, every 15 min. Voltage mode draws 10 MΩ input impedance.',
      wiringNote: 'Red lead in VΩmA for volts/Ω (fused 200 mA max); move it to 10ADC ONLY for load current — that jack has no fuse. Black lead always in COM (bottom-left). Never volts across a current jack.',
      pins: [['10A','10ADC','power','10A DC current jack — UNFUSED shunt, 10 s max',146,240],['VΩmA','VΩmA','signal','Volts / Ω / diode / continuity / ≤200 mA jack (fused)',100,240],['COM','COM','power','Common / black lead jack',54,240]], // bottom jack row centres (was east-edge column x166)
      specs: [['Display', '3½-digit LCD (1999 count)'], ['DCV', '200 mV–1000 V'], ['DCA', '200 µA–10 A'], ['Resistance', '200 Ω–2 MΩ']],
      datasheet: { label: 'DT-830D user manual', url: dk('DT-830D multimeter manual') },
      sim: { behavior: 'multimeter', w: 200, h: 280, controls: [{ id: 'mode', label: 'Dial mode', kind: 'select', options: ['VDC', 'VAC', 'diode', 'OFF'], def: 'VDC' }], params: { mode: 'VDC' } } }),

    C({ slug: 'dso138-oscilloscope', name: 'DSO138 DIY Oscilloscope Kit', cat: 'Power & Modules', aliases: ['dso138', 'oscilloscope kit'],
      voltage: '9V in · 200 kHz bandwidth', summary: 'DSO138: the build-it-yourself 2.4″ TFT oscilloscope kit (STM32F103 + 12-bit ADC) that taught a generation to solder — a bench tool you assemble.',
      lead: 'The **DSO138** is a solder-it-yourself educational oscilloscope: STM32F103C8 core, 2.4″ colour TFT, 200 kHz bandwidth, single channel with test-signal output.',
      how: 'An analog front-end attenuator (×1/×5) feeds the STM32’s 12-bit ADC at up to 1 MSPS with period-accurate triggering; firmware draws the waveform, V/div and time/div on the TFT. Accuracy is educational, not metrological.',
      wiringNote: 'Input is 1 MΩ with a small capacitance probe — not for mains work without an isolated probe. Powered by 9V barrel or USB (module-dependent); the 1 kHz test pin checks your build.',
      pins: [['5V','5V','power','Module 5V power',40,140],['GND','GND','power','Ground',70,140],['IN','IN','signal','Signal input (BNC/probe)',100,140],['TP','TP (1kHz)','signal','1 kHz test output pin',130,140]],
      specs: [['Bandwidth', '200 kHz'], ['ADC', '12-bit · 1 MSPS'], ['Display', '2.4″ TFT 320×240'], ['Power', '9V barrel / USB']],
      datasheet: { label: 'DSO138 oscilloscope kit manual', url: dk('DSO138 oscilloscope kit manual') },
      sim: { behavior: 'dso138', w: 200, h: 150, controls: [], params: {} } }),

    C({ slug: 'logic-analyzer-8ch', name: '8-Channel USB Logic Analyzer', cat: 'Power & Modules', aliases: ['logic analyzer', 'saleae clone', '8ch analyzer'],
      voltage: 'USB 5V · 3.3V/5V inputs', summary: 'The generic 8-channel USB logic analyzer (Saleae-clone hardware): 24 MSa/s capture decoded into I2C/SPI/UART waveforms in PulseView/sigrok.',
      lead: 'A **USB logic analyzer** (the ubiquitous blue 8CH board) samples eight digital lines at up to 24 MSa/s into your PC, where sigrok/PulseView decodes I2C, SPI, UART, 1-Wire and more.',
      how: 'An FX2LP-class USB chip streams sample buffers to the host; channel 0 is the trigger/reference. It is a sniffer only — it cannot drive lines — and thresholds follow the 3.3/5V supply you feed it.',
      wiringNote: 'Connect GND first, then D0–D7; keep leads short for >10 MHz clocks. 5V-tolerant inputs on most clones, but check yours. It measures logic levels, not analog voltages.',
      pins: [['GND','GND','power','Ground (connect first)',20,100],['D0','D0','digital','Channel 0 (also trigger ref)',40,100],['D1','D1','digital','Channel 1',60,100],['D2','D2','digital','Channel 2',80,100],['D3','D3','digital','Channel 3',100,100],['D4','D4','digital','Channel 4',120,100],['D5','D5','digital','Channel 5',140,100],['D6','D6','digital','Channel 6',160,100],['D7','D7','digital','Channel 7',180,100],['VCC','VCC','power','5V USB + threshold reference',200,100]],
      specs: [['Channels', '8 digital'], ['Sample rate', '24 MSa/s max'], ['Voltage', '3.3/5V tolerant inputs'], ['Software', 'PulseView / sigrok']],
      datasheet: { label: 'Generic 8CH USB logic analyzer (sigrok wiki)', url: dk('8 channel USB logic analyzer sigrok') },
      sim: { behavior: 'logic-analyzer', w: 220, h: 110, controls: [], params: {} } }),

    C({ slug: 'xl4015-buck-module', name: 'XL4015 Buck Converter Module (5A)', cat: 'Power & Modules', aliases: ['xl4015', '5a buck module'],
      voltage: 'In 4–38V · out adjustable', summary: 'XL4015 5A synchronous buck module: the big brother of LM2596 — 4..38V in, 1.25V-to-input out, heatsinked TO-263 switcher for power-hungry loads.',
      lead: 'The **XL4015 module** is a 5A synchronous buck converter board (XL4015E1 + SS54 + 47µH/100µF): set the blue trimpot for any output from 1.25V up to just below input.',
      how: 'A 180 kHz current-mode PWM step-down with built-in low-side sync switch hits ~96% efficiency at 12V→5V/3A. The TO-263 tab wants the heatsink plate under it — 5A continuous without airflow cooks the board.',
      wiringNote: 'IN+/IN− from your source, OUT+/OUT− to the load — never back-drive a buck from its output. Turn the pot fully CCW before first power-up, then trim up under light load.',
      pins: [['IN+','IN+','power','Input + (4–38V)',30,100],['IN-','IN−','power','Input ground',60,100],['OUT+','OUT+','power','Regulated output +',130,100],['OUT-','OUT−','power','Output ground',160,100]],
      specs: [['Input', '4–38 V DC'], ['Output', '1.25V – input−1V'], ['Current', '5A max (heatsinked)'], ['Efficiency', '≈96% @ 12V→5V/3A']],
      datasheet: { label: 'XL4015 datasheet — XLSEMI', url: dk('XL4015 datasheet XLSEMI') },
      sim: { behavior: 'buck', w: 190, h: 110, controls: [{ id: 'voutSet', label: 'Output trim', min: 1.25, max: 30, def: 5, unit: 'V', step: 0.05 }], params: { voutSet: 5, vinMin: 4, dropout: 1.3, voutMin: 1.25, voutMax: 36, eff: 0.96 } } }),

    C({ slug: 'ch340-usb-ttl', name: 'CH340 USB-TTL Serial Module', cat: 'Power & Modules', aliases: ['ch340 module', 'usb ttl', 'usb to serial'],
      voltage: '5V/3.3V · UART bridge', summary: 'CH340C/G USB-to-TTL module: program ESP8266/Arduino-class boards and talk serial from any PC over USB-C/micro-B.',
      lead: 'The **CH340 USB-TTL module** bridges USB to a 3.3/5V UART (TXD/RXD) with the WCH CH340 chip — the poor-man’s programmer for ESP8266/ESP32 dev boards and bare ATmega chips alike.',
      how: 'TXD/RXD cross-connect to the target (module TX→target RX). The 3.3V jumper selects the IO voltage; EN/RST/DTR pins auto-reset ESP8266/Arduino boards during upload on the fancier variants.',
      wiringNote: 'Never tie two TX pins together: always cross TX↔RX and share GND. 3.3V jumper down for ESP8266/ESP32 targets; 5V for classic Arduino taps.',
      pins: [['TXD','TXD','uart','Module TX → target RX',30,90],['RXD','RXD','uart','Module RX → target TX',55,90],['VCC','VCC','power','Target power jumper (5V/3.3V)',80,90],['GND','GND','power','Ground',105,90],['3V3','3V3','power','3.3V rail / jumper select',130,90]],
      specs: [['Chip', 'CH340C/G (WCH)'], ['Baud', '50…2 Mbaud'], ['Logic', '3.3V or 5V selectable'], ['Driver', 'WCH (built into modern OSes)']],
      datasheet: { label: 'CH340 datasheet — WCH', url: dk('CH340 datasheet WCH') },
      sim: { behavior: 'none', w: 160, h: 100, controls: [], params: {} } }),

    C({ slug: 'ds1302-rtc-module', name: 'DS1302 RTC Module (with Battery)', cat: 'Power & Modules', aliases: ['ds1302 module', 'rtc module ds1302'],
      voltage: '2.0–5.5V · 3-wire bus', summary: 'DS1302 real-time clock module with CR2032 backup: calendar/clock over a simple 3-wire (CLK/IO/RST) bus — the $2 timekeeper in a million projects.',
      lead: 'The **DS1302 module** keeps wall-clock time (seconds to years, leap-year aware) on its own CR2032 backup cell, talking to the MCU over three wires: clock, bidirectional data and reset.',
      how: 'Time registers BCD-count internally; the trickle-charge pins can top up a rechargeable cell. Accuracy is ±2 ppm/V-class crystal dependent — fine for clocks and loggers with occasional re-sync.',
      wiringNote: 'Set the time once and it persists across power loss on the coin cell. IO is bidirectional — never wire it to two outputs. 5V or 3.3V both work.',
      pins: [['CLK','CLK (SCLK)','digital','Serial clock in',30,100],['IO','IO (DAT)','signal','Bidirectional data',55,100],['RST','RST (CE)','digital','Chip enable / reset',80,100],['VCC','VCC','power','Main supply 2.0–5.5V',105,100],['GND','GND','power','Ground',130,100]],
      specs: [['Clock', 'sec–year, leap-year aware'], ['Backup', 'CR2032 (many years)'], ['Bus', '3-wire CLK/DATA/CE'], ['Supply', '2.0–5.5 V']],
      datasheet: { label: 'DS1302 datasheet — Analog Devices', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/DS1302.pdf' },
      sim: { behavior: 'none', w: 150, h: 110, controls: [], params: {} } }),

    C({ slug: 'as608-fingerprint', name: 'AS608 Optical Fingerprint Module', cat: 'Power & Modules', aliases: ['as608', 'fingerprint sensor module'],
      voltage: '3.3V logic · 5V tolerant boards · UART', summary: 'AS608 optical fingerprint reader: enrol and match prints on-module, answer over UART — door locks and attendance toys without DSP headaches.',
      lead: 'The **AS608 fingerprint module** images your finger optically, extracts minutiae on-chip, and stores templates internally — you send commands over UART (57600) and get match IDs back.',
      how: 'Enrol twice per finger, store up to ~1000 templates in flash, then search/verify on-module. The sensor glass hates direct sun and dirty fingers; a dry fingertip reads best.',
      wiringNote: '3.3V logic on most boards (some silk-screened 5V-tolerant) — check yours before wiring to 5V UART. TX/RX cross over; IRQ can wake the MCU on touch.',
      pins: [['VCC','VCC','power','Supply (3.3V logic)',30,100],['TXD','TXD','uart','Module TX → MCU RX',55,100],['RXD','RXD','uart','Module RX → MCU TX',80,100],['GND','GND','power','Ground',105,100],['IRQ','IRQ','digital','Touch interrupt',130,100]],
      specs: [['Capacity', '≈1000 templates'], ['Interface', 'UART 57600 (+IRQ)'], ['Capture', 'Optical, <1 s'], ['Supply', '3.3V logic']],
      datasheet: { label: 'AS608 optical fingerprint module manual', url: dk('AS608 fingerprint module manual') },
      sim: { behavior: 'none', w: 160, h: 110, controls: [], params: {} } }),

    C({ slug: 'pam8403-amplifier', name: 'PAM8403 Audio Amplifier Module', cat: 'Power & Modules', aliases: ['pam8403', '3w amp module'],
      voltage: '5V · 2×3W stereo Class-D', summary: 'PAM8403 breakout: two 3W Class-D channels from 5V for 4Ω/8Ω speakers — the standard sound upgrade for ESP32 audio projects.',
      lead: 'The **PAM8403 module** is a 2×3W stereo Class-D amplifier on 5V: line-level L/R in (pads or jack), speaker +/− screw/pin outputs, >90% efficient with no heatsink at desk volume.',
      how: 'Filter-free modulation drives the voice coils directly (LC filters on some boards); bridge-tied outputs mean neither speaker terminal is ground — do not tie L− to R− or chassis.',
      wiringNote: '5V only, ≥1A supply. BTL outputs: keep +/− pairs per channel separate. Add a 100µF bulk cap at VCC for bass transients.',
      pins: [['VCC','VCC','power','5 V supply',25,102],['GND','GND','power','Ground',50,102],['LIN','LIN','signal','Left line input',75,102],['RIN','RIN','signal','Right line input',100,102],['L+','L+','power','Left speaker +',125,102],['L-','L−','power','Left speaker −',150,102],['R+','R+','power','Right speaker +',175,102],['R-','R−','power','Right speaker −',200,102]],
      specs: [['Output', '2 × 3W into 4Ω @5V THD+N~0.3%'], ['Supply', '5V (4.5–5.5V)'], ['Class', 'D, filter-free'], ['Inputs', 'Line-level L/R']],
      datasheet: { label: 'PAM8403 datasheet — PowerAmp', url: dk('PAM8403 datasheet') },
      sim: { behavior: 'none', w: 220, h: 110, controls: [], params: {} } }),

    C({ slug: 'max485-module', name: 'MAX485 RS-485 Module', cat: 'Power & Modules', aliases: ['max485', 'rs485 module', 'rs-485'],
      voltage: '5V · differential bus', summary: 'MAX485 half-duplex RS-485 transceiver module: convert UART to a noise-immune differential pair for Modbus and long cable runs.',
      lead: 'The **MAX485 module** turns a 3.3/5V UART into RS-485 differential signalling (A/B pair) for multi-drop buses up to 1200 m — the industrial serial standard behind Modbus.',
      how: 'RE/DE pins steer the driver: DE high talks, RE low listens. The bus needs 120Ω termination at both far ends and a common ground reference; idle bias keeps the line in a defined state.',
      wiringNote: 'A/B swapped just inverts logic (swap them back). Long stubs beat short buses — keep taps centimetres, not metres. 5V supply, TTL side is 5V-tolerant boards vary.',
      pins: [['RO','RO','digital','Receiver out → MCU RX',25,100],['RE','RE̅','digital','Receiver enable (low active)',50,100],['DE','DE','digital','Driver enable (high transmits)',75,100],['DI','DI','digital','Driver in → MCU TX',100,100],['VCC','VCC','power','5V supply',125,100],['GND','GND','power','Ground',150,100],['A','A','signal','Bus A (differential +)',175,100],['B','B','signal','Bus B (differential −)',200,100]],
      specs: [['Bus', 'RS-485 half-duplex, 32 nodes'], ['Rate', 'up to 2.5 Mbps'], ['Supply', '5V (3.3V variants exist)'], ['Range', '≈1200 m @ low baud']],
      datasheet: { label: 'MAX485 datasheet — Analog Devices', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX485.pdf' },
      sim: { behavior: 'none', w: 220, h: 110, controls: [], params: {} } }),

    C({ slug: 'pcf8574-expander', name: 'PCF8574 I2C Expander Module', cat: 'Power & Modules', aliases: ['pcf8574 module', 'i2c backpack'],
      voltage: '2.5–5.5V · I2C 0x20–0x27', summary: 'PCF8574 backpack module: eight quasi-bidirectional IO pins behind I2C plus the logic header — the classic way to add buttons/LEDs when GPIOs run out.',
      lead: 'The **PCF8574 module** (with TCA9539-style pinout silk on many boards) gives an MCU 8 more I/O lines over I2C: write a byte to drive pins, read a byte to sample them, address set by A0–A2 jumpers.',
      how: 'Pins are quasi-bidirectional: strong pull-up current for sinking LEDs, weak pull-up for sourcing — read a pin by writing it high first. The same chip in PCF8574A form answers at 0x38–0x3F.',
      wiringNote: 'Address jumpers on the backpack set 0x20–0x27. It will not source LED current — sink LEDs to the pin. Interrupt (INT) variant boards pull INT low on change.',
      pins: [['VCC','VCC','power','2.5–5.5 V supply',25,102],['GND','GND','power','Ground',50,102],['SDA','SDA','i2c','I2C data',75,102],['SCL','SCL','i2c','I2C clock',100,102],['P0','P0','digital','IO expander pin 0',15,8],['P1','P1','digital','IO expander pin 1',32,8],['P2','P2','digital','IO expander pin 2',49,8],['P3','P3','digital','IO expander pin 3',66,8],['P4','P4','digital','IO expander pin 4',83,8],['P5','P5','digital','IO expander pin 5',100,8],['P6','P6','digital','IO expander pin 6',117,8],['P7','P7','digital','IO expander pin 7',134,8]],
      specs: [['IO', '8 quasi-bidirectional'], ['Address', '0x20–0x27 (A-jumpers)'], ['Current', '25 mA sink / 300 µA source'], ['Bus', 'I2C 100/400 kHz']],
      datasheet: { label: 'PCF8574 datasheet — TI', url: 'https://www.ti.com/lit/ds/symlink/pcf8574.pdf' },
      sim: { behavior: 'pcf8574', w: 150, h: 110, controls: [], params: {} } }),

    C({ slug: 'irf520-mosfet-module', name: 'IRF520 MOSFET Switch Module', cat: 'Power & Modules', aliases: ['irf520 module', 'mosfet module'],
      voltage: 'Gate 3.3–5V · load to 24V/5A', summary: 'IRF520 module: one logic-level-gated MOSFET with screw terminals and an opto-isolated 3.3/5V trigger — PWM a motor/heater/strip from any GPIO.',
      lead: 'The **IRF520 module** is a single-N-channel MOSFET switch board: the signal side (IN/VCC/GND, opto-isolated) triggers the power side (VIN+/VIN− screw terminals) for loads to 24V/5A.',
      how: 'The optocoupler drives the IRF520 gate hard on/off; PWM the IN pin for brightness/speed. It is logic-level enough for 3.3V triggers on most clones, but RDS(on) rises sharply below 5V gate drive.',
      wiringNote: 'Common GND between logic and load sides is required unless your clone truly isolates. Add a flyback diode across inductive loads (motors/solenoids) — the module has none fitted reliably.',
      pins: [['IN','IN','digital','Trigger input (3.3/5V logic)',25,100],['VCC','VCC','power','Logic supply 3.3–5V',55,100],['GND','GND','power','Logic ground',85,100],['VIN+','VIN+','power','Load + (to 24V)',125,100],['VIN-','VIN−','power','Module power − (to load return)',155,100],['LOAD+','LOAD+','power','Load + (switched output)',146,20],['LOAD-','LOAD−','power','Load − (switched output)',162,20]],
      specs: [['MOSFET', 'IRF520N · 100V · 33A class'], ['Load', 'to 24V / 5A practical'], ['Trigger', '3.3–5V opto-isolated'], ['Use', 'PWM motors/heaters/LED strips']],
      datasheet: { label: 'IRF520N datasheet — Infineon', url: dk('IRF520N datasheet Infineon') },
      sim: { behavior: 'none', w: 180, h: 110, controls: [], params: {} } }),

    /* ---------------- Batch 29: more boards, sensors, power & comms modules ---------------- */
    C({ slug: 'pi-pico-2-w', name: 'Raspberry Pi Pico 2 W', cat: 'Microcontrollers', aliases: ['pico 2 w', 'pico 2 wireless', 'rp2350 wifi', 'cyw43439 pico 2'], family: 'controller',
      voltage: '3.3V logic · 1.8–3.63V IO', summary: 'Pico 2 W: RP2350 + Infineon CYW43439 Wi-Fi/Bluetooth — the Pico 2 pinout with radios. The onboard LED lives on the wireless chip (WL_GPIO0).',
      lead: 'The **Raspberry Pi Pico 2 W** pairs the RP2350 (dual Cortex-M33 @ 150 MHz, 520 KB SRAM, 4 MB flash) with the Infineon CYW43439 radio used on Pico W, keeping the exact 40-pin Pico header layout.',
      how: 'Wireless traffic runs over an internal SPI link to the CYW43439 (GP23–29 consumed internally, antenna keep-out at the board end). The user LED is WL_GPIO0 on the radio chip, not GP25 — drive it through the Pico SDK cyw43_arch API.',
      wiringNote: 'Fixed 3.3 V IO, NOT 5 V tolerant. Use Pico 2 (RP2350) board definitions, and the cyw43 driver for Wi-Fi/BLE and the onboard LED.',
      pins: [],
      specs: [['CPU', '2× Cortex-M33 @ 150 MHz (RP2350)'], ['SRAM / Flash', '520 KB / 4 MB'], ['Radio', 'Wi-Fi 802.11n · Bluetooth 5.2 BLE (CYW43439)'], ['ADC', '4 × 12-bit'], ['IO voltage', '3.3 V fixed — NOT 5 V tolerant']],
      datasheet: { label: 'RP2350 Datasheet — Raspberry Pi (PDF)', url: 'https://datasheets.raspberrypi.com/rp2350/rp2350-datasheet.pdf' },
      sim: { behavior: 'controller', w: 110, h: 267, controls: [], params: { mode: 'blink', rail: 3.3 } } }),

    C({ slug: 'arduino-nano-every', name: 'Arduino Nano Every', cat: 'Microcontrollers', aliases: ['nano every', 'atmega4809 nano', 'nano 4809'], family: 'controller',
      voltage: '5V logic · USB powered', summary: 'Nano Every: ATmega4809 @ 20 MHz with 48 KB flash and 6 KB SRAM in the classic Nano 30-pin footprint — same pinout, much more headroom.',
      lead: 'The **Arduino Nano Every** swaps the classic Nano ATmega328P for an ATmega4809: 48 KB flash, 6 KB SRAM, 20 MHz, Micro-USB with the ATSAMD11 as USB-serial — while keeping the identical 15+15 DIP-30 pinout so existing carriers and shields still fit.',
      how: 'The megaAVR 4809 adds USARTs with better baud accuracy, more timers, DAC, and 12-bit ADC options the 328P lacks. Code written for Nano (328P) mostly ports directly; pin mapping and A6/A7 analog-only behave the same.',
      wiringNote: 'Same exact pinout and positions as the classic Nano. Micro-B USB (not Mini-B) and a UPDI debug header under the board distinguish it. 5 V logic.',
      pins: [],
      specs: [['Microcontroller', 'ATmega4809'], ['Clock', '20 MHz'], ['Flash / SRAM', '48 KB / 6 KB'], ['Size', '18 × 45 mm'], ['USB-serial', 'ATSAMD11 (Micro-B)'], ['Breadboard pitch', '300 mil DIP']],
      datasheet: { label: 'Arduino Nano Every documentation', url: 'https://docs.arduino.cc/hardware/nano-every' },
      sim: { behavior: 'controller', w: 96, h: 240, controls: [], params: { mode: 'blink', rail: 5 } } }),

    C({ slug: 'scd41-co2-sensor', name: 'SCD41 CO₂ / Temp / Humidity Sensor', cat: 'Sensors', aliases: ['scd41', 'co2 sensor', 'sensirion scd41'],
      voltage: '3.3V · I2C 0x62', summary: 'Sensirion SCD41: true NDIR CO₂ (400–40,000 ppm) plus temperature and humidity in one tiny module — finally a CO₂ reading you can trust indoors.',
      lead: 'The **SCD41** measures CO₂ with a real nondispersive-infrared cell (photoacoustic NDIR), plus temperature and relative humidity, over I2C at 0x62. Unlike MQ gas sensors it reports actual CO₂ concentration.',
      how: 'A thermal emitter and photoacoustic microphone sense CO₂ absorption; on-chip compensation uses the T/RH die. Single-shot or periodic measurement modes; automatic self-calibration (ASC) corrects drift assuming weekly fresh-air exposure.',
      wiringNote: '3.3 V only — no 5 V supply. Keep the white sensor cap away from direct sun and your fingers (heat and oils skew readings). Warm-up ~5 s after power-on.',
      pins: [['VCC','VCC','power','Supply 3.3 V',25,92],['GND','GND','power','Ground',50,92],['SCL','SCL','i2c','I2C clock',75,92],['SDA','SDA','i2c','I2C data (0x62)',100,92]],
      specs: [['CO₂ range', '400–40,000 ppm (±40 ppm + 5%)'], ['Temp', '−10–60 °C'], ['Humidity', '0–100 %RH'], ['Interface', 'I2C 0x62 / UART'], ['Supply', '3.3 V']],
      datasheet: { label: 'SCD41 datasheet — Sensirion', url: dk('SCD41 datasheet Sensirion') },
      sim: { behavior: 'sensor-air', w: 120, h: 100, controls: [{ id: 'co2Ppm', label: 'CO₂', min: 400, max: 5000, def: 850, unit: 'ppm', step: 10 }, { id: 'tempC', label: 'Temperature', min: -10, max: 60, def: 23.5, unit: '°C', step: 0.1 }, { id: 'humidity', label: 'Humidity', min: 0, max: 100, def: 45, unit: '%RH', step: 1 }], params: { co2Ppm: 850, tempC: 23.5, humidity: 45 } } }),

    C({ slug: 'vl53l4cd', name: 'VL53L4CD Time-of-Flight (Long Range)', cat: 'Sensors', aliases: ['vl53l4cd', 'tof long range', 'lidar sensor'],
      voltage: '2.6–3.5V chip · breakout 3.3–5V · I2C 0x29', summary: 'VL53L4CD: ST FlightSense ToF ranging to ~1.3 m with fast 55 Hz updates and ±1 mm repeatability in bright conditions.',
      lead: 'The **VL53L4CD** is ST next-generation FlightSense time-of-flight sensor: 940 nm VCSEL pulses timed by a SPAD array, ranging from a few cm to about 1.3 m at up to 55 Hz.',
      how: 'Faster and tighter than the VL53L0X: histogram processing rejects ambient light, and the 18° field of view suits bin-fill and presence sensing. Ranges use the same I2C register flow at 0x29.',
      wiringNote: 'Breakouts add a regulator (5 V in OK) but I2C stays 3.3 V logic. XSHUT brings the sensor out of shutdown for multi-sensor buses.',
      pins: [],
      specs: [['Range', '0.01–1.3 m (target dependent)'], ['Repeatability', '±1 mm typical'], ['Rate', 'up to 55 Hz'], ['FOV', '18°'], ['Interface', 'I2C 0x29']],
      datasheet: { label: 'VL53L4CD Datasheet — ST (PDF)', url: 'https://www.st.com/resource/en/datasheet/vl53l4cd.pdf' },
      sim: { behavior: 'sensor-distance', w: 170, h: 122, controls: [{ id: 'distanceCm', label: 'Target distance', min: 2, max: 130, def: 60, unit: 'cm', step: 1 }], params: { distanceCm: 60 } } }),

    C({ slug: 'bh1750-lux-sensor', name: 'BH1750 Ambient Light Sensor', cat: 'Sensors', aliases: ['bh1750', 'lux sensor', 'gy-302', 'light intensity'],
      voltage: '3.3V · I2C 0x23/0x5C', summary: 'BH1750 (GY-302): true digital lux meter, 1–65,535 lx over I2C — perfect for auto-brightness, solar tracking and plant lights.',
      lead: 'The **BH1750** is a digital ambient-light sensor: it integrates detector current changes scaled for human-eye response and reports illuminance directly in lux over I2C — no ADC maths, no LDR divider guessing.',
      how: 'Select H-resolution mode (1 lx steps, ~120 ms) for interiors or L-resolution for speed. The ADDR pin picks 0x23 or 0x5C so two sensors share a bus. Response is linear enough for display dimming and solar positioning.',
      wiringNote: '3.3 V supply (many breakouts tolerate 5 V via regulator — check silk). The white epoxy window must face the light; keep it out of shadows.',
      pins: [['VCC','VCC','power','Supply 3.3 V',20,86],['GND','GND','power','Ground',42,86],['SCL','SCL','i2c','I2C clock',64,86],['SDA','SDA','i2c','I2C data',86,86],['ADDR','ADDR','digital','Address select (L = 0x23, H = 0x5C)',108,86]],
      specs: [['Range', '1–65,535 lx'], ['Interface', 'I2C 0x23 / 0x5C'], ['Resolution', '1 lx (H-mode)'], ['Supply', '3.3 V (2.4–3.6 V)']],
      datasheet: { label: 'BH1750 datasheet — ROHM', url: dk('BH1750FVI datasheet ROHM') },
      sim: { behavior: 'sensor-air', w: 120, h: 95, controls: [{ id: 'lux', label: 'Light level', min: 1, max: 10000, def: 300, unit: 'lx', step: 10 }], params: { lux: 300 } } }),

    C({ slug: 'mlx90614-ir-thermometer', name: 'MLX90614 Infrared Thermometer', cat: 'Sensors', aliases: ['mlx90614', 'ir thermometer', 'non contact temperature'],
      voltage: '3.3–5V · I2C / SMBus 0x5A', summary: 'MLX90614: non-contact object temperature from −70 to +380 °C — point it at a motor, pan or forehead and read over I2C.',
      lead: 'The **MLX90614** is Melexis thermopile sensor in a TO-39 can: it measures infrared energy from the target (and its own die temperature) and reports object temperature over I2C/SMBus or PWM.',
      how: 'A thermopile array converts IR flux to a voltage; on-chip DSP linearises against die temperature and outputs object temp at 0.02 °C resolution. Field of view is 90° on the standard B variant (D narrows it).',
      wiringNote: 'Modules usually silk VCC/GND/SCL/SDA — wire SCL/SDA to I2C with pull-ups. The metal can must see the target; do not stick tape over the lens.',
      pins: [['VCC','VCC','power','Supply 3.3–5 V',25,92],['GND','GND','power','Ground',50,92],['SCL','SCL','i2c','I2C clock',75,92],['SDA','SDA','i2c','I2C data (0x5A)',100,92]],
      specs: [['Object range', '−70 to +380 °C'], ['Accuracy', '±0.5 °C (typical zone)'], ['Resolution', '0.02 °C'], ['Interface', 'I2C 0x5A / PWM'], ['Supply', '3.3–5 V']],
      datasheet: { label: 'MLX90614 datasheet — Melexis', url: dk('MLX90614 datasheet Melexis') },
      sim: { behavior: 'sensor-env', w: 120, h: 100, controls: [{ id: 'tempC', label: 'Object temp', min: -40, max: 300, def: 36.5, unit: '°C', step: 0.5 }], params: { tempC: 36.5 } } }),

    C({ slug: 'as5600-rotary-encoder', name: 'AS5600 Magnetic Rotary Encoder', cat: 'Sensors', aliases: ['as5600', 'magnetic encoder', 'rotary position sensor'],
      voltage: '3.3–5V · I2C 0x36', summary: 'AS5600: contactless absolute angle from a diametrically-magnetised magnet — 12-bit I2C angle plus analog/PWM output for knobs, valves and BLDC commutation.',
      lead: 'The **AS5600** reads the angle of a small diametrically-magnetised magnet placed above the chip — so a shaft can pass through a panel with no mechanical coupling at all. Angle arrives over I2C (0x36), or as analog/PWM on OUT.',
      how: 'Two Hall plates sense the rotating field; on-chip DSP outputs 12-bit absolute angle (0–4095) and continuously tracks multi-turn pushes. Zero-position and output range are programmable and stored in OTP.',
      wiringNote: 'Magnet gap is 0.5–3 mm above the chip centre — offset magnets read wrong angles. OUT gives ratiometric analog or PWM depending on configuration bits.',
      pins: [['VCC','VCC','power','Supply 3.3–5 V',18,92],['GND','GND','power','Ground',40,92],['SCL','SCL','i2c','I2C clock',62,92],['SDA','SDA','i2c','I2C data (0x36)',84,92],['OUT','OUT','signal','Analog / PWM angle output',106,92]],
      specs: [['Resolution', '12-bit absolute (4096/rev)'], ['Outputs', 'I2C 0x36 · analog · PWM'], ['Magnet gap', '0.5–3 mm'], ['Supply', '3.3–5 V']],
      datasheet: { label: 'AS5600 datasheet — ams OSRAM', url: dk('AS5600 datasheet ams') },
      sim: { behavior: 'encoder', w: 120, h: 100, controls: [{ id: 'angleDeg', label: 'Magnet angle', min: 0, max: 360, def: 0, unit: '°', step: 1 }], params: { angleDeg: 0 } } }),

    C({ slug: 'vs1838b-ir-receiver', name: 'VS1838B Infrared Receiver', cat: 'Sensors', aliases: ['vs1838b', 'ir receiver', 'infrared receiver', 'tsop'],
      voltage: '2.5–5.5V · 38 kHz demodulated out', summary: 'VS1838B: the classic 3-pin IR receiver — a bandpass-filtered, demodulated digital output for any remote control at 38 kHz.',
      lead: 'The **VS1838B** hides a photodiode, bandpass filter, AGC and demodulator in one epoxy package: point a TV-style remote at it and OUT idles HIGH, pulsing LOW with each 38 kHz burst.',
      how: 'The detector only responds near 38 kHz, so room light and other remotes are mostly ignored. NEC, Sony and RC protocols all decode from the pulse train with the IRremote library.',
      wiringNote: 'Facing the flat side: OUT, GND, VCC left-to-right. Add a 100 Ω + 10 µF RC filter on VCC — phone chargers and LED lamps inject noise that causes phantom codes.',
      pins: [['OUT','OUT','digital','Demodulated data (idle HIGH, active LOW)',16,74],['GND','GND','power','Ground',32,74],['VCC','VCC','power','Supply 2.5–5.5 V',48,74]],
      specs: [['Carrier', '38 kHz (VS1838B)'], ['Output', 'Digital, active LOW'], ['Range', '≈35 m typical'], ['Supply', '2.5–5.5 V']],
      datasheet: { label: 'VS1838B datasheet', url: dk('VS1838B datasheet infrared receiver') },
      sim: { behavior: 'sensor-analog', w: 64, h: 84, controls: [], params: {} } }),

    C({ slug: 'ina226-power-monitor', name: 'INA226 Power Monitor Module', cat: 'Sensors', aliases: ['ina226', 'power monitor i2c', 'gy-ina226'],
      voltage: 'Chip 2.7–5.5V · bus 0–36V · I2C', summary: 'INA226: the INA219 big sibling — 36 V bus, 16-bit ADCs and alert pins, reporting bus volts, shunt mV, current and power over I2C.',
      lead: 'The **INA226** monitors high-side bus voltage and shunt current with 16-bit ADCs, computing power on-chip: the part to reach for when a 24 V rail or a solar input needs watching.',
      how: 'Calibration divides the bus range (0–36 V) and shunt range independently, so small currents resolve cleanly even on a 36 V rail. Programmable conversion/averaging trades noise against refresh rate.',
      wiringNote: 'VIN+ toward the source, VIN− toward the load — current passes THROUGH the shunt. Bus can be 36 V while VCC stays 3.3 V.',
      pins: [['VCC','VCC','power','Supply 2.7–5.5 V'],['GND','GND','power','Ground'],['SCL','SCL','i2c','I2C clock'],['SDA','SDA','i2c','I2C data (0x40 typ)'],['VIN+','VIN+','signal','Bus in (toward supply)'],['VIN−','VIN−','signal','Bus out (toward load, via shunt)']],
      specs: [['Bus voltage', '0–36 V'], ['Shunt range', '±81.92 mV programmable'], ['ADC', '16-bit'], ['Module shunt', '0.002 Ω typ'], ['Address', 'I2C 0x40–0x4F']],
      datasheet: { label: 'INA226 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/ina226.pdf' },
      sim: { behavior: 'sensor-power', w: 160, h: 110, controls: [{ id: 'busV', label: 'Bus voltage', min: 0, max: 36, def: 12, unit: 'V', step: 0.1 }, { id: 'loadA', label: 'Load current', min: 0, max: 5, def: 0.8, unit: 'A', step: 0.05 }], params: { busV: 12, loadA: 0.8 } } }),

    C({ slug: 'ina3221-power-monitor', name: 'INA3221 Triple Power Monitor', cat: 'Sensors', aliases: ['ina3221', 'triple channel power monitor'],
      voltage: 'Chip 2.7–5.5V · bus 0–26V each · I2C', summary: 'INA3221: three INA219-style channels on one I2C chip — watch three rails or three solar strings with one address.',
      lead: 'The **INA3221** packs three voltage/current monitor channels into a single I2C device: bus volts, shunt mV, current and power per channel, each with its own shunt and alert logic.',
      how: 'All three channels share one ADC sequencer; conversion time and averaging are programmable per chip. Used to supervise multi-rail supplies, battery plus loads, or solar array strings.',
      wiringNote: 'Each channel is a VIN+/VIN− pair across its own shunt — three in, three out. All GNDs are the one logic ground; bus voltages are differential to it.',
      pins: [['VCC','VCC','power','Supply 2.7–5.5 V',22,132],['GND','GND','power','Ground',44,132],['SCL','SCL','i2c','I2C clock',66,132],['SDA','SDA','i2c','I2C data (0x40 typ)',88,132],['VIN1+','VIN1+','signal','Channel 1 bus in',150,22],['VIN1-','VIN1−','signal','Channel 1 bus out (via shunt)',150,38],['VIN2+','VIN2+','signal','Channel 2 bus in',150,66],['VIN2-','VIN2−','signal','Channel 2 bus out (via shunt)',150,82],['VIN3+','VIN3+','signal','Channel 3 bus in',150,110],['VIN3-','VIN3−','signal','Channel 3 bus out (via shunt)',150,126]],
      specs: [['Channels', '3 (independent shunts)'], ['Bus voltage', '0–26 V each'], ['ADC', '12-bit programmable'], ['Interface', 'I2C 0x40–0x43'], ['Supply', '2.7–5.5 V']],
      datasheet: { label: 'INA3221 Datasheet — TI (PDF)', url: 'https://www.ti.com/lit/ds/symlink/ina3221.pdf' },
      sim: { behavior: 'sensor-power', w: 170, h: 140, controls: [{ id: 'busV', label: 'Bus voltage', min: 0, max: 26, def: 12, unit: 'V', step: 0.1 }, { id: 'loadA', label: 'Load current', min: 0, max: 3, def: 0.5, unit: 'A', step: 0.05 }], params: { busV: 12, loadA: 0.5 } } }),

    C({ slug: 'mcp3008-adc', name: 'MCP3008 8-Channel 10-bit ADC (DIP-16)', cat: 'Sensors', aliases: ['mcp3008', 'spi adc', '8 channel adc'],
      voltage: '2.7–5.5V · SPI', summary: 'MCP3008: eight single-ended 10-bit ADC channels over SPI in a friendly DIP-16 — the classic way to add analog inputs to a Pi or ESP32.',
      lead: 'The **MCP3008** is a successive-approximation ADC with 8 multiplexed inputs and a simple SPI readout at up to 200 ksps (3.3 V) / 1 Msps (5 V). Raspberry Pi GPIO has no ADC — this chip is the standard fix.',
      how: 'Send a start/config byte (channel + single-ended/differential), clock 13–16 bits and read the 10-bit result. VREF sets full-scale (tie to your reference rail for ratiometric reads).',
      wiringNote: 'VDD and VREF both need power; tie AGND and DGND together. Inputs must stay between the rails — overvoltage (>VDD+0.6) can latch the chip.',
      pins: [['CH0','CH0','analog-in','Analog input channel 0',4,12],['CH1','CH1','analog-in','Analog input channel 1',4,30],['CH2','CH2','analog-in','Analog input channel 2',4,48],['CH3','CH3','analog-in','Analog input channel 3',4,66],['CH4','CH4','analog-in','Analog input channel 4',4,84],['CH5','CH5','analog-in','Analog input channel 5',4,102],['CH6','CH6','analog-in','Analog input channel 6',4,120],['CH7','CH7','analog-in','Analog input channel 7',4,138],['DGND','DGND','power','Digital ground',132,12],['CS','CS̅','spi','Chip select (active LOW)',132,30],['DIN','DIN (MOSI)','spi','Config data in',132,48],['CLK','CLK (SCK)','spi','Serial clock',132,66],['DOUT','DOUT (MISO)','spi','Result data out',132,84],['VREF','VREF','power','Reference voltage (full-scale)',132,102],['VDD','VDD','power','Supply 2.7–5.5 V',132,120],['AGND','AGND','power','Analog ground',132,138]],
      specs: [['Channels', '8 single-ended / 4 differential'], ['Resolution', '10-bit SAR'], ['Rate', '200 ksps @3.3V · 1 Msps @5V'], ['Interface', 'SPI'], ['Supply', '2.7–5.5 V']],
      datasheet: { label: 'MCP3008 Datasheet — Microchip', url: dk('MCP3008 datasheet Microchip') },
      sim: { behavior: 'none', w: 136, h: 160, controls: [], params: {} } }),

    C({ slug: 'mt3608-boost-module', name: 'MT3608 Boost Converter Module', cat: 'Power & Modules', aliases: ['mt3608', 'boost module', 'step up converter'],
      voltage: 'In 2–24V · out to 28V · 2A class', summary: 'MT3608 boost module: tiny red step-up board that turns 3.3–5V into 12/19/24V — the cheap way to power things above your rail.',
      lead: 'The **MT3608 module** is a small synchronous boost converter (MT3608 + storage inductor + trimpot): feed it 2–24 V and trim the output anywhere from just above input to 28 V.',
      how: 'A 1.2 MHz PWM controller switches the inductor to pump energy to the output cap; efficiency peaks around 85–90 % at a few hundred mA. Output starts near input voltage — a boost cannot regulate below its input.',
      wiringNote: 'IN+/IN− from source, OUT+/OUT− to load — never back-feed the output. Set the pot fully CCW first power-up, then trim up under light load. Your meter is the spec sheet.',
      pins: [['IN+','IN+','power','Input + (2–24 V)',20,32],['IN-','IN−','power','Input ground',20,68],['OUT+','OUT+','power','Boosted output +',150,32],['OUT-','OUT−','power','Output ground',150,68]],
      specs: [['Input', '2–24 V DC'], ['Output', '1–28 V (above input)'], ['Current', '2A peak (heatsinked class)'], ['Switching', '1.2 MHz']],
      datasheet: { label: 'MT3608 datasheet', url: dk('MT3608 datasheet') },
      sim: { behavior: 'boost', w: 170, h: 100, controls: [{ id: 'voutSet', label: 'Output trim', min: 3, max: 28, def: 12, unit: 'V', step: 0.1 }], params: { voutSet: 12, vinMin: 2, voutMax: 28, voutMin: 5, eff: 0.88 } } }),

    C({ slug: 'ams1117-33-module', name: 'AMS1117-3.3 Regulator Module', cat: 'Power & Modules', aliases: ['ams1117', '3.3v regulator module', 'ldo module'],
      voltage: 'In 4.5–12V · out 3.3V rigid', summary: 'AMS1117-3.3 module: the ubiquitous SOT-223 LDO board that turns 5–12 V into a clean 3.3 V rail for ESP32s and radios. Simple, cheap, and honest about dropout.',
      lead: 'The **AMS1117-3.3 module** drops any 4.5–12 V input to a steady 3.3 V with an SOT-223 LDO, input/output caps and a power LED — the workhorse rail for 3.3 V projects fed from USB or wall warts.',
      how: 'A PNP pass transistor with on-chip feedback holds 3.3 V ±1 % while input stays above ~4.4 V (dropout ≈1.1 V at full load). Excess voltage becomes heat: 9 V in at 0.5 A is 2.8 W in a part with no heatsink.',
      wiringNote: 'VIN/GND in, VOUT/GND out (4 pins). Do not feed 3.3 V into VIN expecting regulation — you get ≈2.2 V and brown-outs. Keep a cap at the load for radio TX bursts.',
      pins: [['VIN','VIN','power','Input 4.5–12 V',25,82],['GND','GND','power','Ground',52,82],['VOUT','VOUT','power','Regulated 3.3 V out',79,82],['GND2','GND','power','Second ground',106,82]],
      specs: [['Output', '3.3 V ±1%'], ['Input', '4.5–12 V'], ['Current', '≤1 A (thermal limits apply)'], ['Dropout', '≈1.1 V @ 1A']],
      datasheet: { label: 'AMS1117 datasheet', url: dk('AMS1117 datasheet 3.3V') },
      sim: { behavior: 'regulator', w: 130, h: 90, controls: [{ id: 'vin', label: 'Input volts', min: 4, max: 12, def: 9, unit: 'V', step: 0.5 }, { id: 'loadA', label: 'Load current', min: 0, max: 1, def: 0.3, unit: 'A', step: 0.05 }], params: { vin: 9, loadA: 0.3 } } }),

    C({ slug: 'bss138-level-shifter', name: 'BSS138 4-Channel Level Shifter', cat: 'Power & Modules', aliases: ['bss138', 'level shifter', 'logic level converter', 'bidirectional shifter'],
      voltage: 'LV 1.8–3.3V ↔ HV 3.3–5V rails', summary: 'BSS138 shifter: four bidirectional channels that translate 3.3 V logic to 5 V (and back) with two MOSFETs per channel — the I2C-era handshake that just works.',
      lead: 'The **BSS138 level shifter module** carries four self-biased MOSFET channels: wire LVB/GNDB to your 3.3 V side and HVB/GNDH to the 5 V side, and signals cross either way with no direction pins to configure.',
      how: 'Each channel is an N-MOSFET pull-down pair: a LOW on either side pulls the other LOW through the FET; a HIGH floats up to that side rail through its pull-up. Perfect for open-drain buses (I2C, 1-Wire) and fine for push-pull logic at ≤100 kHz-ish speeds.',
      wiringNote: 'Both rails must be powered and both grounds connected to their side grounds. A HIGH floats up through the pull-up on that side — push-pull drivers work, but rise times suffer above ~100 kHz.',
      pins: [['LVB','LVB','power','Low-voltage rail (e.g. 3.3 V)',14,104],['HVB','HVB','power','High-voltage rail (e.g. 5 V)',30,104],['GNDB','GNDB','power','Low-voltage ground',46,104],['GNDH','GNDH','power','High-voltage ground',62,104],['LV1','LV1','signal','Channel 1 low side',78,104],['HV1','HV1','signal','Channel 1 high side',94,104],['LV2','LV2','signal','Channel 2 low side',110,104],['HV2','HV2','signal','Channel 2 high side',126,104],['LV3','LV3','signal','Channel 3 low side',142,104],['HV3','HV3','signal','Channel 3 high side',158,104],['LV4','LV4','signal','Channel 4 low side',174,104],['HV4','HV4','signal','Channel 4 high side',190,104]],
      specs: [['Channels', '4 bidirectional'], ['LV rail', '1.8–3.3 V'], ['HV rail', '3.3–5.5 V'], ['Use', 'I2C · UART · SPI (slow)']],
      datasheet: { label: 'BSS138 datasheet — Nexperia', url: dk('BSS138 datasheet Nexperia') },
      sim: { behavior: 'level-shifter', w: 200, h: 115, controls: [], params: {} } }),

    C({ slug: 'nrf24l01-module', name: 'NRF24L01+ 2.4 GHz Module', cat: 'Power & Modules', aliases: ['nrf24l01', 'nrf24', '2.4ghz radio module'],
      voltage: '1.9–3.6V · SPI', summary: 'NRF24L01+ module: the $2-class 2.4 GHz radio with PCB antenna, 2 Mbps air rate and hardware ACKs — every RC car and wireless sensor node starter kit.',
      lead: 'The **NRF24L01+ module** is a 2.4 GHz GFSK transceiver with an onboard PCB antenna: six communication pipes, auto-ACK and retransmit in silicon, spoken to over SPI.',
      how: 'The Enhanced ShockBurst engine handles addressing, CRC and retries on-chip — you load a payload and it flies with ACK. Air-data rates 250 kbps–2 Mbps trade range against speed; TX power is programmable −18…0 dBm.',
      wiringNote: '3.3 V only — a bare module dies on 5 V (many breakout sellers add a regulator; unmarked ones do not). Decouple with 10 µF right at VCC or TX bursts brown it out.',
      pins: [['VCC','VCC','power','Supply 1.9–3.6 V',16,165],['GND','GND','power','Ground',33,165],['CE','CE','digital','Chip enable (TX/RX active)',50,165],['CSN','CSN̅','spi','SPI chip select (active LOW)',67,165],['SCK','SCK','spi','SPI clock',84,165],['MOSI','MOSI','spi','Command/data in',101,165],['MISO','MISO','spi','Status/data out',118,165],['IRQ','IRQ','digital','Interrupt (TX done / RX ready)',135,165]],
      specs: [['Band', '2.400–2.4835 GHz'], ['Rates', '250 kbps – 2 Mbps'], ['TX power', '−18…0 dBm programmable'], ['Pipes', '6 (one TX)'], ['Supply', '1.9–3.6 V']],
      datasheet: { label: 'nRF24L01+ Product Specification — Nordic', url: dk('nRF24L01P product specification Nordic') },
      sim: { behavior: 'none', w: 150, h: 175, controls: [], params: {} } }),

    C({ slug: 'hc-12-module', name: 'HC-12 433 MHz Serial Radio Module', cat: 'Power & Modules', aliases: ['hc-12', '433mhz uart radio', 'hc12'],
      voltage: '3.3–5.5V · UART · 433 MHz', summary: 'HC-12: transparent UART-to-433 MHz radio with up to 1 km range — wire two Arduinos together over the air with Serial.begin and nothing else.',
      lead: 'The **HC-12** moves raw UART bytes over a 433 MHz link (Si4463 radio inside): both ends see a normal serial port, making it the lazy genius choice for untethered sensor nodes.',
      how: 'Air rates 5–250 kbps trade range for speed; FU modes (transparent, half-duplex, low-power) are set at runtime with AT commands through the SET pin. Typical usable range several hundred metres outdoors.',
      wiringNote: 'The spring antenna is not optional decoration. UART is 3.3 V logic on most units — check before wiring to 5 V TX. Hold SET low at boot to enter AT mode.',
      pins: [['VCC','VCC','power','Supply 3.3–5.5 V (3.6 V typ)',18,145],['GND','GND','power','Ground',36,145],['RXD','RXD','uart','Module RX ← MCU TX',54,145],['TXD','TXD','uart','Module TX → MCU RX',72,145],['SET','SET','digital','AT-command mode (active LOW)',90,145],['ANT','ANT','signal','Antenna feed pad — spring whip soldered at north edge (not a header pin)',60,56]],
      specs: [['Band', '433 MHz (Si4463)'], ['Air rate', '5–250 kbps'], ['Range', '≈600 m open field'], ['TX power', 'up to +20 dBm'], ['Supply', '3.3–5.5 V']],
      datasheet: { label: 'HC-12 module manual', url: dk('HC-12 module manual datasheet') },
      sim: { behavior: 'bluetooth', w: 120, h: 155, controls: [{ id: 'connected', label: 'Paired link', min: 0, max: 1, def: 0, unit: '', step: 1 }, { id: 'baud', label: 'Baud', min: 1200, max: 115200, def: 9600, unit: '', step: 1200 }], params: { connected: 0, baud: 9600 } } }),

    C({ slug: 'a4988-stepper-driver', name: 'A4988 Stepper Motor Driver Module', cat: 'Actuators & Displays', aliases: ['a4988', 'stepper driver', 'pololu a4988'],
      voltage: 'Logic 3.3/5V · motor 8–35V', summary: 'A4988 module: the classic STEP/DIR microstepping driver (up to 1/16) in a DIP-format carrier — every desktop 3D printer and CNC plotter started here.',
      lead: 'The **A4988 carrier** turns STEP/DIR pulses into five microstep phases for a bipolar stepper: set the onboard current limit pot for your motor, feed 8–35 V, and pulse STEP to move.',
      how: 'The Allegro translator plus dual H-bridges chop motor current with internal PWM current control; MS1–MS3 straps pick full/half/1/4/1/8/1/16 microstepping. RESET+SLEEP tied high enables the bridges (jumper them on most carriers).',
      wiringNote: 'Set current limit BEFORE connecting a motor you care about — the pot is live and small. Tie RESET to SLEEP. Never hot-plug VMOT with the motor connected.',
      pins: [['STEP','STEP','digital','Step pulse input',8,16],['DIR','DIR','digital','Direction input',8,35],['MS1','MS1','digital','Microstep select 1',8,54],['MS2','MS2','digital','Microstep select 2',8,73],['MS3','MS3','digital','Microstep select 3',8,92],['RESET','RST̅','digital','Reset (tie to SLEEP)',8,111],['SLEEP','SLP̅','digital','Sleep (tie to RESET)',8,130],['ENABLE','EN̅','digital','Driver enable (active LOW) — bottom pin on Pololu carrier',8,149],['VDD','VDD','power','Logic supply 3.3–5 V',142,16],['GND','GND','power','Logic ground',142,35],['VMOT','VMOT','power','Motor supply 8–35 V',142,54],['2B','2B','signal','Coil B−',142,73],['2A','2A','signal','Coil B+',142,92],['1A','1A','signal','Coil A+',142,111],['1B','1B','signal','Coil A−',142,130],['GND2','GND','power','Power ground',142,149]],
      specs: [['Microsteps', 'full – 1/16'], ['Motor volts', '8–35 V'], ['Current', '±2 A peak, heatsink advised'], ['Logic', 'STEP/DIR, 3.3 V tolerant']],
      datasheet: { label: 'A4988 datasheet — Allegro', url: dk('A4988 datasheet Allegro') },
      sim: { behavior: 'a4988', w: 150, h: 170, controls: [], params: {} } }),

    C({ slug: 'stlink-v2-programmer', name: 'ST-LINK/V2 SWD Programmer', cat: 'Power & Modules', aliases: ['stlink', 'st-link v2', 'swd programmer', 'stm32 debugger'],
      voltage: 'USB 5V · SWD 3.3V target', summary: 'ST-LINK/V2 dongle: USB to SWD/JTAG for STM32 — flash and single-step Blue Pills and Nucleo boards from OpenOCD or STM32CubeProgrammer.',
      lead: 'The **ST-LINK/V2** is the little black USB dongle that programs and debugs STM32 (and clone) targets over SWD: SWCLK, SWDIO, SWO trace, target reset and 3.3 V reference.',
      how: 'An STM32F103 inside speaks CMSIS-DAP-style SWD to the target ARM core: flash programming, halt/run, breakpoints and SWO trace output without touching the target bootloader jumpers.',
      wiringNote: 'Common ground always; the 3.3V pin is a reference/sense (do not power a hungry target from it). Hold NRST low-to-high sequencing if your tooling complains.',
      pins: [['SWCLK','SWCLK','signal','SWD clock → target SWCLK',104,32],['SWDIO','SWDIO','signal','SWD data → target SWDIO',116,32],['SWO','SWO','signal','Serial wire output trace ← target',128,32],['GND','GND','power','Ground',140,32],['3V3','3.3V','power','Target 3.3 V sense/reference',152,32],['RST','RST','digital','Target reset (NRST)',164,32]],
      specs: [['Interface', 'SWD (+JTAG on some)'], ['Host', 'USB 2.0 full-speed'], ['Target volts', '1.65–3.6 V sense'], ['Tools', 'OpenOCD · STM32CubeProgrammer']],
      datasheet: { label: 'ST-LINK/V2 user manual — ST', url: dk('ST-LINK V2 user manual ST UM0985') },
      sim: { behavior: 'none', w: 170, h: 64, controls: [], params: {} } }),

    C({ slug: 'cp2102-usb-ttl', name: 'CP2102 USB-TTL Serial Module', cat: 'Power & Modules', aliases: ['cp2102', 'usb ttl', 'usb uart dongle'],
      voltage: 'USB 5V · UART 3.3V logic', summary: 'CP2102 USB-TTL dongle: the other classic USB-serial bridge — Silicon Labs QFN chip, Micro-B/C USB and a 6-pin header for flashing ESP8266s and friends.',
      lead: 'The **CP2102 module** bridges USB to a 3.3 V UART with a Silicon Labs CP2102N: TXD/RXD cross to your target, DTR/CTS handshaking for auto-reset circuits, and a 5 V/3.3 V jumper to pick the rail.',
      how: 'The bridge synthesises baud rates to 921600 with a built-in crystal and announces itself as a virtual COM port (VCP driver). DTR drives the classic capacitor-coupled auto-reset on ESP8266/ESP32 dev boards.',
      wiringNote: 'Cross TX→RX. The VCC pin often follows the jumper selection (5 V or 3.3 V) — check before feeding a 3.3 V-only board. Some clones ship counterfeit chips that need an older driver.',
      pins: [['TXD','TXD','uart','Module TX → target RX',20,95],['RXD','RXD','uart','Module RX ← target TX',40,95],['VCC','VCC','power','Selectable 5 V / 3.3 V out',60,95],['GND','GND','power','Ground',80,95],['DTR','DTR','digital','Auto-reset handshake',100,95],['CTS','CTS','digital','Clear to send',120,95]],
      specs: [['Chip', 'CP2102N (QFN-28)'], ['Baud', '300 – 921600'], ['Logic', '3.3 V UART'], ['Driver', 'SiLabs VCP']],
      datasheet: { label: 'CP2102N Datasheet — Silicon Labs (PDF)', url: 'https://www.silabs.com/documents/public/data-sheets/CP2102N.pdf' },
      sim: { behavior: 'usb-uart', w: 140, h: 105, controls: [{ id: 'connected', label: 'USB connected', min: 0, max: 1, def: 1, unit: '', step: 1 }, { id: 'baud', label: 'Baud', min: 300, max: 921600, def: 115200, unit: '', step: 300 }], params: { connected: 1, baud: 115200 } } }),

    C({ slug: 'tp5100-charger-module', name: 'TP5100 2S Li-Ion Charger Module', cat: 'Power & Modules', aliases: ['tp5100', '2s charger', '18650 charger module'],
      voltage: 'In 5–18V · 1S/2S battery out', summary: 'TP5100 module: the 2-cell sibling of TP4056 — charges 1S or 2S lithium packs from a 5–18 V input with a slide switch selecting cell count.',
      lead: 'The **TP5100 charger module** handles what TP4056 cannot: 2-series lithium packs (8.4 V full). A slide/jumper switch flips it between 4.2 V (1S) and 8.4 V (2S) charge termination.',
      how: 'A switching buck charger (TP5100 IC) with programmable charge current (set by a resistor: ~0.1–2 A) drives CC/CV charging; red/green LEDs flag charging vs done. VIN range suits 12 V wall adapters.',
      wiringNote: 'Set the 1S/2S switch BEFORE connecting the pack — wrong setting cooks cells. BAT+ and BAT− go to the pack ends with no middle tap needed for charging.',
      pins: [['IN+','IN+','power','Input + (5–18 V)',20,32],['IN-','IN−','power','Input ground',20,68],['BAT+','BAT+','power','Battery + (1S 4.2V / 2S 8.4V)',150,32],['BAT-','BAT−','power','Battery −',150,68]],
      specs: [['Cells', '1S (4.2 V) or 2S (8.4 V), switchable'], ['Input', '5–18 V'], ['Charge current', '0.1–2 A (resistor-set)'], ['Indicator', 'Red charging · green done']],
      datasheet: { label: 'TP5100 datasheet', url: dk('TP5100 datasheet charger') },
      sim: { behavior: 'none', w: 170, h: 100, controls: [], params: {} } }),

    C({ slug: 'gc9a01-round-tft', name: 'GC9A01 Round TFT Display 240×240', cat: 'Actuators & Displays', aliases: ['gc9a01', 'round tft', 'circular display'],
      voltage: '3.3V · SPI', summary: 'GC9A01: a genuinely round 1.28in 240×240 IPS TFT with SPI interface — the face of DIY smartwatches, gauges and rotary knobs with screens.',
      lead: 'The **GC9A01 module** puts a circular 240×240 IPS panel behind a round bezel with a GRAM controller spoken to over 4-wire SPI — draw dials, gauges and watch faces with straight library calls.',
      how: 'The controller holds a full 240×240×16 framebuffer (RGB565); CS/DC/RST/MOSI/SCK write pixels, and the round active area maps inside the visible circle. Backlight LED pin dims or PWMs brightness.',
      wiringNote: '3.3 V logic only. Square-image content gets clipped by the circle — draw inside the inscribed circle (radius 120 px) and keep text inside it.',
      pins: [['VCC','VCC','power','Supply 3.3 V',12,26],['GND','GND','power','Ground',12,44],['CS','CS̅','spi','Display chip select (active LOW)',12,62],['RST','RST','digital','Controller reset (active LOW)',12,80],['DC','DC','digital','Data/command select',12,98],['MOSI','MOSI (SDA)','spi','Pixel data in',12,116],['SCK','SCK (SCL)','spi','Serial clock',12,134],['LED','LED (BL)','power','Backlight (3.3 V or PWM)',12,152]],
      specs: [['Size / res', '1.28 in · 240 × 240 round'], ['Controller', 'GC9A01 (GRAM)'], ['Interface', '4-wire SPI'], ['Supply', '3.3 V']],
      datasheet: { label: 'GC9A01 datasheet', url: dk('GC9A01 datasheet display') },
      sim: { behavior: 'oled', w: 190, h: 190, controls: [], params: {} } }),

    C({ slug: 'max31865-pt100', name: 'MAX31865 PT100 RTD Module', cat: 'Sensors', aliases: ['max31865', 'pt100 module', 'rtd converter'],
      voltage: '3.3–5V · SPI', summary: 'MAX31865 module: precision PT100-to-digital converter over SPI — calibrated kiln, reflow-oven and espresso-boiler temperatures without the thermocouple maths.',
      lead: 'The **MAX31865** turns a PT100 RTD element into a digital temperature over SPI: ratiometric measurement against a reference resistor, faults detected, resolution 0.03125 °C.',
      how: 'A matched current source and ADC measure the RTD resistance ratio; on-chip registers store the reference value so firmware applies nominal PT100 curves (Callendar–Van Dusen) directly.',
      wiringNote: 'Wire the PT100 to the screw terminals in the configuration your board selects (2/3/4-wire jumpers on the silk). SPI pins need 3.3 V logic on most modules.',
      pins: [['VIN','VIN','power','Supply 3.3–5 V',18,105],['GND','GND','power','Ground',37,105],['SCLK','SCLK','spi','SPI clock',56,105],['SDO','SDO (MISO)','spi','Data out (status/temp)',75,105],['SDI','SDI (MOSI)','spi','Data in',94,105],['CS','CS̅','spi','Chip select (active LOW)',113,105],['PT100+','PT100 FORCE+','signal','PT100 force terminal +',132,14],['PT100-','PT100 FORCE−','signal','PT100 force terminal −',132,30]],
      specs: [['Sensor', 'PT100 RTD (2/3/4-wire)'], ['Resolution', '0.03125 °C'], ['Interface', 'SPI'], ['Faults', 'Open/short detect on-chip']],
      datasheet: { label: 'MAX31865 Datasheet — Analog Devices (PDF)', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/max31865.pdf' },
      sim: { behavior: 'sensor-env', w: 150, h: 115, controls: [{ id: 'tempC', label: 'PT100 temp', min: -40, max: 300, def: 25, unit: '°C', step: 0.5 }], params: { tempC: 25 } } }),

    C({ slug: 'pn532-nfc-module', name: 'PN532 NFC/RFID Module', cat: 'Power & Modules', aliases: ['pn532', 'nfc module', 'nfc reader'],
      voltage: '3.3–5V · I2C/UART/SPI selectable', summary: 'PN532 module: the Elechouse NFC reader with an etched coil antenna — reads MIFARE cards and tags, emulates cards, and talks I2C, UART or SPI by jumper.',
      lead: 'The **PN532 module** carries NXP PN532 controller behind a printed loop antenna: read/write ISO14443A cards and tags (MIFARE Classic/Ultralight), or peer-to-peer with phones.',
      how: 'The 13.56 MHz RF front end handles anticollision, CRC and crypto offload for MIFARE; the host switches interface (I2C/UART/SPI) via solder jumpers and speaks a command/response set over the bus.',
      wiringNote: 'Select the bus with the SEL jumpers before wiring — I2C needs the pull-ups the module provides. Metal behind the antenna detunes it badly; keep standoff.',
      pins: [['VCC','VCC','power','Supply 3.3–5 V',22,110],['GND','GND','power','Ground',43,110],['SDA','SDA','i2c','I2C data (I2C mode)',64,110],['SCL','SCL','i2c','I2C clock (I2C mode)',85,110],['TX','TX','uart','UART TX (UART mode)',106,110],['RX','RX','uart','UART RX (UART mode)',127,110]],
      specs: [['Frequency', '13.56 MHz ISO14443A/B'], ['Cards', 'MIFARE Classic/Ultralight'], ['Interfaces', 'I2C · UART · SPI (jumper)'], ['Supply', '3.3–5 V']],
      datasheet: { label: 'PN532 datasheet — NXP', url: dk('PN532 datasheet NXP') },
      sim: { behavior: 'none', w: 170, h: 120, controls: [], params: {} } }),

    C({ slug: 'max98357a-amplifier', name: 'MAX98357A I2S Amplifier Module', cat: 'Power & Modules', aliases: ['max98357a', 'i2s amp', 'max98357'],
      voltage: '5V · I2S in · 3W out', summary: 'MAX98357A breakout: raw I2S audio from an ESP32 straight to a 3 W speaker — no DAC chip, no floating grounds, classroom-radio simple.',
      lead: 'The **MAX98357A module** is a Class-D amp that eats I2S directly: BCLK/LRC/DIN from your ESP32 (or ESP8266-with-I2S) become speaker drive on screw terminals, up to 3.2 W into 4 Ω.',
      how: 'The chip oversamples I2S internally (no external DAC or reconstruction filters), runs a digital interpolator and drives the output bridge with spread-spectrum modulation to kill EMI whine.',
      wiringNote: 'GAIN and SD pins set volume/shutdown (tie SD high to run). BTL speaker pair must float — neither terminal is ground. 5 V rail with bulk cap for bass peaks.',
      pins: [['VIN','VIN','power','Supply 5 V',18,100],['GND','GND','power','Ground',35,100],['BCLK','BCLK','signal','Bit clock ← MCU I2S',52,100],['LRC','LRC (WS)','signal','Word select ← MCU I2S',69,100],['DIN','DIN','signal','Serial audio data ← MCU',86,100],['SD','SD','digital','Shutdown (LOW = mute)',103,100],['SPK+','SPK+','signal','Speaker + (BTL — floats)',124,30],['SPK-','SPK−','signal','Speaker − (BTL — floats)',124,54]],
      specs: [['Output', '3.2 W into 4 Ω @5 V'], ['Input', 'I2S (8–48 kHz)'], ['Class', 'D, filterless'], ['Supply', '2.5–5.5 V']],
      datasheet: { label: 'MAX98357A Datasheet — Analog Devices (PDF)', url: 'https://www.analog.com/media/en/technical-documentation/data-sheets/MAX98357A.pdf' },
      sim: { behavior: 'none', w: 140, h: 110, controls: [], params: {} } }),

    C({ slug: 'inmp441-i2s-mic', name: 'INMP441 I2S MEMS Microphone Module', cat: 'Sensors', aliases: ['inmp441', 'i2s microphone', 'mems mic module'],
      voltage: '3.3V · I2S out', summary: 'INMP441 module: bottom-port MEMS mic born for I2S — ESP32 speech recognition starters all eat from a header like this one.',
      lead: 'The **INMP441 module** pairs a bottom-port MEMS capsule with an I2S-output ADC: feed it 3.3 V and BCLK/WS from the MCU and get clean 24-bit stereo sample clocks out (one channel used per chip).',
      how: 'The MEMS diaphragm modulates capacitance with sound pressure; the internal sigma-delta ADC emits left or right I2S slot depending on the L/R pin. 60 dB SNR and flat response to 15 kHz.',
      wiringNote: 'Solder-side matters: the sound port faces DOWN on the capsule — the module hole must see open air. L/R pin chooses the slot; tie it deliberately, never float.',
      pins: [['VDD','VDD','power','Supply 3.3 V',18,95],['GND','GND','power','Ground',37,95],['SCK','SCK (BCLK)','signal','Bit clock ← MCU I2S',56,95],['WS','WS (LRC)','signal','Word select ← MCU I2S',75,95],['LR','L/R','digital','Channel select (L or R slot)',94,95],['SD','SD','signal','I2S data out → MCU DIN',113,95]],
      specs: [['SNR', '60 dB(A)'], ['Response', '60 Hz – 15 kHz'], ['Output', 'I2S 24-bit'], ['Supply', '1.8–3.3 V']],
      datasheet: { label: 'INMP441 datasheet — TDK InvenSense', url: dk('INMP441 datasheet') },
      sim: { behavior: 'none', w: 130, h: 105, controls: [], params: {} } }),

    C({ slug: 'usb-c-pd-trigger', name: 'USB-C PD Trigger Board (9/12/15/20V)', cat: 'Power & Modules', aliases: ['pd trigger', 'usb-c trigger', '20v pd decoy'],
      voltage: 'USB-C PD in · selectable 5–20V out', summary: 'USB-C PD trigger: a tiny board that negotiates 9/12/15/20 V with a USB-PD charger — laptop bricks become bench supplies for your projects.',
      lead: 'The **USB-C PD trigger board** tricks a USB Power Delivery power supply into offering its 9, 12, 15 or 20 V contracts: pick with the DIP switches, take VBUS/GND out the terminals, and your 20 V rail is live.',
      how: 'A PD sink controller (IP2721-class) reads the charger source capabilities over CC lines and requests the selected voltage contract; the switch array sets the requested PDO.',
      wiringNote: 'Output follows the contract you asked for — read the switch silk before attaching a 5 V load. The terminals pass raw PD volts; your downstream regulator still matters.',
      pins: [['VBUS','VBUS','power','Negotiated output + (5/9/12/15/20 V)',38,75],['GND','GND','power','Ground',82,75]],
      specs: [['Contracts', '5 / 9 / 12 / 15 / 20 V selectable'], ['Input', 'USB-C PD source'], ['Current', 'Per-charger PDO (typ. 3 A)'], ['Selection', '4-way DIP switch']],
      datasheet: { label: 'USB-C PD trigger board manual', url: dk('USB-C PD trigger board 20V') },
      sim: { behavior: 'none', w: 120, h: 85, controls: [], params: {} } }),

    C({ slug: 'bms-2s-protection', name: '2S Li-Ion BMS Protection Board', cat: 'Power & Modules', aliases: ['2s bms', 'battery protection board', 'pcm 2s'],
      voltage: '2S pack · B+/B− · P+/P−', summary: '2S BMS/PCM board: DW01A + dual MOSFET protection for 2-cell 18650 packs — overcharge, over-discharge and short-circuit cut-off for your DIY battery.',
      lead: 'The **2S protection board (PCM)** sits between a 2-cell lithium pack and the world: B+/B− solder to the pack ends, P+/P− face your load, and the DW01A protector watches each cell for trouble.',
      how: 'The protector IC compares both cell voltages against thresholds and drives the 8205A dual-MOSFET switch to disconnect on overcharge (4.25 V/cell), over-discharge (2.5 V/cell) or output short.',
      wiringNote: 'B+ is pack positive END, B− pack negative END — there is no middle tap on 2-wire PCMs. Charge through P+/P− only; never bypass the board for charging.',
      pins: [['B+','B+','power','Pack positive (2S = 8.4 V)',20,30],['B-','B−','power','Pack negative',20,65],['P+','P+','power','Protected output +',130,30],['P-','P−','power','Protected output −',130,65]],
      specs: [['Cells', '2S (7.4 V nom)'], ['Protection', 'Over-charge · over-discharge · short'], ['MOSFET', '8205A dual'], ['Current', '3–6 A class by board']],
      datasheet: { label: 'DW01A protection IC datasheet', url: dk('DW01A battery protection datasheet') },
      sim: { behavior: 'none', w: 150, h: 95, controls: [], params: {} } }),

    C({ slug: 'xt60-connector', name: 'XT60 Connector (Pair)', cat: 'Power & Modules', aliases: ['xt60', 'xt60 connector', 'battery connector'],
      voltage: 'DC to 60V · 30A continuous class', summary: 'XT60: the yellow banana-bullet connector that ended battery-connector anarchy in RC — gold-plated 3.5 mm bullets in a keyed, polarized housing.',
      lead: 'The **XT60** is a pair of gold-plated 3.5 mm bullet plugs in a glass-filled nylon housing (male on the battery, female on the device): polarity is mechanical, contact resistance is milliohm-class, and the pair carries tens of amps.',
      how: 'Springs in the female socket grip slotted male bullets; the housing ribs key the orientation so red-to-red is the only way it mates. Rated 30 A continuous (60 A burst), 500 V insulation class.',
      wiringNote: 'Solder quickly with a hot iron — overhanging solder blobs stop the pair mating. Heatshrink the joint; the exposed bullet length before insertion is live.',
      pins: [['+','+ (red wire)','power','Positive — battery side',28,105],['-','− (black wire)','power','Negative — battery side',62,105]],
      specs: [['Contacts', '2 × 3.5 mm gold-plated bullet'], ['Rating', '30 A continuous / 60 A burst'], ['Insulation', '500 V class'], ['Polarity', 'Keyed housing']],
      datasheet: { label: 'XT60 connector specification', url: dk('XT60 connector specification') },
      sim: { behavior: 'none', w: 90, h: 115, controls: [], params: {} } })
  ];

  /* ---------- Permutation generator ---------- */
  var bySlug = {};
  CORE.forEach(function (c) { bySlug[c.slug] = c; });
  var CORE_SLUGS = CORE.map(function (c) { return c.slug; });

  /* Batch 24 pin-position alignment (audit): poster/Studio dots are placed by pos/sim fractions, so pos
     must equal the DRAWN pad centres in hardware-art.js. Several cores (batch 23 hand-written spreads,
     west-column BME data vs bottom-pad art, pos:null displays) landed dots off-pad — reset pos here,
     centrally, before famEntry cloning propagates them to generated variants. */
  (function () {
    function setPos(slug, arr) { var e = bySlug[slug]; if (!e) return; e.pins.forEach(function (p, i) { if (arr[i]) p.pos = [arr[i][0], arr[i][1]]; }); }
    function bottomRow(n, w, h, x0f, xf, yf) { var a = []; for (var i = 0; i < n; i++) a.push([Math.round(w * (x0f + (xf - x0f) * (n === 1 ? 0 : i / (n - 1)))), Math.round(h * yf)]); return a; }
    // GY-BME/BMP/SHT boards: 6 bottom castellated pads (art centres x-frac .216-.784, y .938); sim 110x115
    var bme4 = [[24, 108], [36, 108], [49, 108], [61, 108]];
    setPos('bme280', bme4); setPos('sht31', bme4); setPos('bmp280', bme4);
    setPos('bme680', bme4.concat([[74, 108], [86, 108]]));
    // GY-9250 bottom pads: VCC GND SCL SDA [XDA XCL] AD0 INT (sim 120x80) — INT/AD0 are pads 8/7
    setPos('mpu9250', [[18, 74], [30, 74], [42, 74], [54, 74], [102, 74], [90, 74]]);
    // Displays with pos:null in batch 23: bottom headers (sim 190x172)
    setPos('ili9341-tft', Array.from({ length: 14 }, function (_, i) { return [12, Math.round(20 + i * 10.3)]; })); // west rail (batch 26 Elecrow form)
    setPos('st7789-tft', [[36, 162], [53, 162], [70, 162], [87, 162], [104, 162], [121, 162], [138, 162], [155, 162]]);
    // ESP32-C3 SuperMini: 8 cast pads/side, centres y39+i*17 (sim 120x176)
    var c3ys = [39, 56, 73, 90, 107, 124, 141, 158];
    setPos('esp32-c3-supermini', c3ys.map(function (y) { return [5, y]; }).concat(c3ys.map(function (y) { return [115, y]; })));
    // ESP32 DevKit (15/side @15.5) / ESP32-S3-DevKitC (22/side @11): header centres x10/170 (sim 180x300)
    var dkYs = []; for (var di = 0; di < 15; di++) dkYs.push(Math.round(54 + di * 15.5));
    var dkPos = dkYs.map(function (y) { return [10, y]; }).concat(dkYs.map(function (y) { return [170, y]; }));
    var s3Ys = []; for (var si3 = 0; si3 < 22; si3++) s3Ys.push(Math.round(51.5 + si3 * 11));
    var s3Pos = s3Ys.map(function (y) { return [10, y]; }).concat(s3Ys.map(function (y) { return [170, y]; }));
    setPos('esp32-devkit', dkPos); setPos('esp32-s3-devkitc', s3Pos);
    // ESP32-CAM: 8 cast pads/side x5/172, y18+i*14 (sim 176x136)
    var camYs = []; for (var ci = 0; ci < 8; ci++) camYs.push(18 + ci * 14);
    setPos('esp32-cam', camYs.map(function (y) { return [5, y]; }).concat(camYs.map(function (y) { return [172, y]; })));
    // micro:bit core: 21 edge fingers, centres 16.4+i*8.86, holes y158 (sim 210x170)
    var mb = []; for (var mi = 0; mi < 21; mi++) mb.push([Math.round(16.4 + mi * 8.86), 158]);
    setPos('bbc-microbit', mb);
    // NEMA17 core: wire-tip ends in art order (red/yellow/green/grey)
    setPos('nema17-stepper', [[20, 148], [16, 160], [28, 170], [36, 176]]);
    // Batch 25 dedicated-art parts: pos = dedicated branch pad centres
    setPos('hx711', [[132, 30], [132, 45], [132, 60], [132, 75]]); // right-edge header, top→bottom VCC GND DT SCK
    setPos('acs712', [[7, 30], [7, 60], [7, 45], [144, 44], [144, 60]]); // west header VCC/OUT/GND + east screw terminal
    setPos('ds1302-rtc-module', [[7, 61], [7, 78], [7, 95], [7, 27], [7, 44]]); // CLK IO RST VCC GND on west header
    setPos('xl4015-buck-module', [[20, 42], [20, 58], [172, 42], [172, 58]]); // IN pair west, OUT pair east screw terminals
    setPos('irf520-mosfet-module', [[27, 101], [45, 101], [63, 101], [102, 20], [118, 20]]); // bottom signal header + top load terminal
    setPos('dso138-oscilloscope', [[129, 8], [44, 145], [15, 72], [70, 145]]); // 5V=barrel, GND=south hdr, IN=BNC, TP=south hdr
    /* Batch 33 parity audit: entries whose pins had pos=null (poster/Studio dots fell back to generic
       fractions, off the drawn pads). Coordinates = drawn pad centres mapped art→sim fractions. */
    setPos('dht11', [[44, 165], [60, 165], [76, 165], [92, 165]]); // blade centres on the 136x200 art canvas (sim resized to match below; was 110x80 letterboxed)
    setPos('mpu6050', [[18, 74], [30, 74], [42, 74], [54, 74], [102, 74], [90, 74]]); // GY-521 bottom header pads 1-4,7(INT→8),AD0→pad7; art180x136→sim120x80
    setPos('adxl345', [[21, 93], [35, 93], [49, 93], [63, 93], [77, 93], [91, 93], [105, 93], [119, 93]]); // GY-291 cast pads 1-8; art180x136→sim140x100
    setPos('max7219', [[4, 22], [4, 33], [4, 44], [4, 55], [4, 66], [280, 22]]); // IN header west rows + DOUT on OUT header top; art=sim 284x78
    setPos('tm1637', [[3, 27], [3, 42], [3, 58], [3, 73]]); // left-edge header CLK DIO VCC GND; art210x112→sim160x100
    setPos('ft232r', [[38, 123], [53, 123], [68, 123], [83, 123], [98, 123], [113, 123]]); // castellated bottom pads; art160x180→sim150x130
    var inaPos = [[45, 130], [62, 130], [79, 130], [96, 130], [16, 54], [16, 70]]; // bottom header VCC GND SCL SDA + west screw VIN+/VIN−; art=sim 160x140
    setPos('ina219', inaPos); setPos('ina226-power-monitor', inaPos);
    /* Batch 34 audit (sensor/power HIGH): pins were on board edges while art pads are bottom/west rows. */
    setPos('dht22', [[44, 165], [60, 165], [76, 165], [92, 165]]); // bottom blades on the 136x200 art canvas (sim resized to match; was 110x115)
    setPos('pir-hc-sr501', [[51, 75], [59, 75], [68, 75]]); // centred bottom header VCC OUT GND; art170x134→sim110x80
    setPos('max30102', [[27, 103], [40, 103], [52, 103], [64, 103], [77, 103], [89, 103]]); // bottom cast row; art136x148→sim120x110
    setPos('tcs34725', [[27, 98], [40, 98], [52, 98], [64, 98], [77, 98], [89, 98]]); // art136x148→sim120x105
    setPos('ccs811', [[30, 98], [43, 98], [56, 98], [70, 98], [83, 98], [97, 98]]); // art136x148→sim130x105
    setPos('ky-039-pulse', [[35, 138], [57, 138], [79, 138], [101, 138]]); // 4-pad row; art=sim 136x148
    setPos('flame-sensor', [[53, 105], [71, 105], [89, 105], [107, 105]]); // bottom header VCC GND DO AO; art164x114 = sim
    setPos('pms5003', [[132, 36], [132, 42], [132, 47], [132, 52], [132, 57], [132, 62]]); // east JST contacts 1-6; art200x148→sim140x110
    setPos('mh-z19b', [[27, 37], [27, 47], [27, 57], [27, 67]]); // west header VCC TX RX GND on the 214x96 art canvas (sim resized to match; was 120x105 stretch-distorted)
    setPos('soil-capacitive', [[22, 12], [35, 12], [48, 12]]); // gold contact centres on the 70x290 blade (sim resized to match; fractions unchanged so poster dots don't move)
    setPos('ds18b20', [[42, 90], [60, 90], [77, 90]]); // TO-92 legs GND DQ VDD (tips y=150/172); art148x172→sim120x105
    setPos('ldr', [[47, 75], [73, 72]]); // both leads exit bottom; art200x150→sim120x80 (was axial opposite edges)
    setPos('thermistor-ntc', [[5, 34], [5, 48]]); // parallel leads exit west; art180x100→sim120x80
    setPos('flex-2p2', [[11, 36], [11, 45]]); // west contacts on the 240x86 art canvas (sim resized to match; was 140x75)
    setPos('piezo-disc', [[62, 138], [110, 138]]); // both leads exit bottom; art=sim 160x148
    setPos('lm7805', [[48, 153], [74, 153], [100, 153]]); // TO-220 legs IN GND OUT; art=sim 148x186
    setPos('sg90-servo', [[116, 69], [118, 72], [116, 74]]); // JR connector sockets (SIG VCC GND), 0.8-scaled group; art300x210→sim140x100
    setPos('mg996r', [[155, 88], [157, 91], [155, 94]]); // JR connector sockets; art300x210→sim170x118
    setPos('stepper-28byj48', [[224, 57], [226, 69], [228, 81], [230, 93], [232, 105], [234, 117], [236, 128]]); // ULN2003 header centres after the art's rotate(-9) group; art=sim 264x168
    setPos('dc-motor', [[13, 23], [13, 65]]); // rear copper lugs M+ M− canonical fractions (Studio contain remap applies)
    setPos('led-5mm', [[59, 180], [91, 172]]); // lead tips on the 150x196 art canvas (anode longer); sim resized to match (was 120x95)
    setPos('led-rgb-5mm', [[33, 176], [57, 184], [81, 176], [105, 176]]); // lead centres R C G B on the 150x196 art canvas (common lead longer: tip 184); sim resized to match (was 120x95)
    setPos('buzzer-active', [[28, 67], [82, 67]]); setPos('buzzer-passive', [[28, 67], [82, 67]]); // can leads fracs .25/.75
    setPos('ws2812b', [[26, 49], [123, 49], [123, 99], [26, 99]]); // side terminal pads VDD DIN GND DOUT; art=sim 148x148
    setPos('ams1117-33-module', [[25, 82], [51, 82], [77, 82], [103, 82]]); // bottom header centres (was drifting +3)
    /* Batch 34 LOW: pin dots at board edge instead of drawn pad centres. */
    bySlug['nodemcu-esp8266'].pins.forEach(function (p) { if (p.pos) p.pos[0] = p.pos[0] < 86 ? 10 : 162; });
    var bp = bySlug['stm32-bluepill']; if (bp) bp.pins.forEach(function (p, i) { if (!p.pos) return; var wSide = p.pos[0] < 76; p.pos[0] = wSide ? 9 : 143; p.pos[1] = Math.round(22 + ((i % 20) + 0.5) * 10.6); });
    bySlug['pi-pico'].pins.forEach(function (p) { if (p.pos) p.pos[0] = p.pos[0] === 0 ? 4 : 106; });
    if (bySlug['seeed-xiao-rp2040']) bySlug['seeed-xiao-rp2040'].pins.forEach(function (p) { if (p.pos) p.pos[0] = p.pos[0] === 0 ? 4 : 166; });
    var e01 = bySlug['esp-01']; if (e01) e01.pins.forEach(function (p) { if (p.pos && p.pos[1] === 162) p.pos[1] = 167; else if (p.pos && p.pos[1] === 178) p.pos[1] = 183; }); // drawn pad centres 166.5/182.5
    var r1ch = bySlug['relay-1ch']; if (r1ch && r1ch.pins[6]) r1ch.pins[6].pos = [141, 94]; // JD-VCC = 3rd jumper pin (cap bridges VCC↔JD-VCC, matches 2ch/4ch)
    /* Batch 38 studio-alignment audit: sim aspect ≠ art aspect made contain-fit dots miss pads by
       up to 20 units. Resize sims to the art canvas (pos fractions then match in Studio AND poster). */
    function setSim(slug2, w3, h3) { var e3 = bySlug[slug2]; if (e3) e3.sim = Object.assign({}, e3.sim, { w: w3, h: h3 }); }
    setSim('ina219', 160, 140); setSim('ina226-power-monitor', 160, 140); setSim('ws2812b', 148, 148);
    setSim('power-transformer', 180, 136); setSim('ferrite-bead', 180, 136); setSim('ky-039-pulse', 136, 148);
    setSim('potentiometer', 152, 162); setSim('lm7805', 148, 186); setSim('piezo-disc', 160, 148);
    setSim('dht11', 136, 200); setSim('dht22', 136, 200); setSim('soil-capacitive', 70, 290); setSim('mh-z19b', 214, 96); setSim('flex-2p2', 240, 86); setSim('oled-ssd1306', 190, 190); setSim('sh1106-oled', 190, 154); /* SH1106 core is the wide 1.3in form */ setSim('led-5mm', 150, 196); setSim('led-rgb-5mm', 150, 196); // aspect wave: sim = art canvas (was contain-letterboxed/stretch-distorted)
    setPos('ferrite-bead', [[39, 68], [141, 68]]);
    setPos('potentiometer', [[48, 149], [76, 149], [104, 149]]);
    setPos('power-transformer', [[58, 8], [122, 8], [58, 126], [122, 126]]); // lead tips (art y=8/126)
    /* Batch 36 passives audit: core DIP lead rows + x-fractions to the drawn icChip leads, and
       core capacitor/transistor/pushbutton pins onto their drawn leads/feet. */
    function dipRows(slug2, side2) { var e2 = bySlug[slug2]; if (!e2) return; var H3 = Math.max(126, 32 + side2 * 16); var icW3 = side2 <= 4 ? 84 : side2 <= 7 ? 56 : side2 <= 10 ? 48 : 40; var leadW3 = Math.round(Math.max(6, Math.min(10, icW3 * 0.18))); var chipX3 = (136 - icW3) / 2; var wFx = (chipX3 - leadW3 / 2) / 136, eFx = 1 - wFx;
      function ly3(r) { return Math.round((18 + (r + 0.5) * (H3 - 36) / side2) / H3 * e2.sim.h); }
      var west3 = e2.pins.filter(function (p) { return p.pos && p.pos[0] < e2.sim.w / 2; }).sort(function (a, b) { return a.pos[1] - b.pos[1]; });
      var east3 = e2.pins.filter(function (p) { return p.pos && p.pos[0] >= e2.sim.w / 2; }).sort(function (a, b) { return a.pos[1] - b.pos[1]; });
      west3.forEach(function (p, i3) { p.pos[0] = Math.round(wFx * e2.sim.w); p.pos[1] = ly3(i3); });
      east3.forEach(function (p, i3) { p.pos[0] = Math.round(eFx * e2.sim.w); p.pos[1] = ly3(i3); }); }
    dipRows('ne555', 4); dipRows('sn74hc595', 8); dipRows('74hc165', 8); dipRows('l293d', 8); dipRows('24c02', 4); dipRows('mcp23017', 14); dipRows('lm358', 4); dipRows('lm393', 4); dipRows('tlc555', 4); dipRows('attiny85', 4); dipRows('uln2003', 8); dipRows('uln2803', 9); dipRows('pcf8574', 8); dipRows('pcf8574a', 8); dipRows('max232', 8); dipRows('max485', 4); dipRows('drv8833', 8); dipRows('cd4060b', 8); dipRows('cd74hc4051', 8); dipRows('drv8871', 4);
    /* Batch 39 poster re-audit minors: dots onto drawn pad centres (TFmini JST, HC-SR04 header, VS1838B legs, varistor tips, XT60 wire ends, VL53 holes, OLED pin rects). */
    setPos('tfmini-s', [[86, 64], [97, 64], [108, 64], [119, 64]]);
    setPos('hc-sr04', [[63, 97], [72, 97], [81, 97], [90, 97]]); // real 2.54mm pitch on 43mm board = .0591 fraction (was .080: 34% too wide, art+data alike)
    setPos('vs1838b-ir-receiver', [[16, 79], [32, 79], [48, 79]]);
    setPos('varistor-mov', [[56, 75], [94, 75]]);
    setPos('xt60-connector', [[24, 115], [72, 115]]); // '+' = female red wire tip, '-' = male black wire tip
    ['vl53l0x', 'vl53l1x', 'vl53l4cd'].forEach(function (s2) { var e2 = bySlug[s2]; if (e2) e2.pins.forEach(function (p, pi) { if (p.pos) { p.pos[1] = 106; p.pos[0] = [40, 58, 76, 94, 112, 130][pi]; } }); }); // GY-530 hdr(31,101.5,6,18) centres 40..130 (was Adafruit pitch-29.2 row)
    ['oled-ssd1306', 'sh1106-oled'].forEach(function (s2) { var e2 = bySlug[s2]; if (e2) e2.pins.forEach(function (p, pi) { if (p.pos) { p.pos[0] = [22, 67, 112, 157][pi] || p.pos[0]; p.pos[1] = 15; } }); }); // drawn pin-rect centres on the 190x190 art canvas (sim resized to match; was y=9 on 170x115)
    setPos('mcp3008-adc', [[39, 26], [39, 41], [39, 57], [39, 72], [39, 88], [39, 104], [39, 119], [39, 135], [97, 135], [97, 119], [97, 104], [97, 88], [97, 72], [97, 57], [97, 41], [97, 26]]);
    if (bySlug['board-atmega328p']) bySlug['board-atmega328p'].pins.forEach(function (p) { if (p.pos) p.pos[0] = p.pos[0] < 68 ? 44 : 92; }); // DIP lead centres fx .327/.673
    setPos('resistor', [[10, 40], [140, 40]]); setPos('diode-1n4148', [[10, 40], [140, 40]]); setPos('inductor', [[10, 40], [140, 40]]); // axial lead tips fx .065/.935 (was .1/.9: dots ~9px inside tips)
    setPos('capacitor', [[50, 86], [83, 80]]);
    setPos('transistor-2n2222', [[42, 87], [60, 87], [77, 87]]);
    setPos('pushbutton', [[26, 23], [26, 53], [94, 23], [94, 53]]);
    // Bottom-pad-cluster group (cnt=min(8,n), pitch16 on 176 canvas, y-frac .926). Batch 33 gave
    // aht20/veml7700/ch340/as608/pam8403/max485 dedicated art drawn AT these positions.
    ['aht20', 'veml7700', 'ads1115', 'ch340-usb-ttl', 'as608-fingerprint', 'pam8403-amplifier', 'max485-module'].forEach(function (slug) {
      var e = bySlug[slug]; if (!e) return;
      var cnt = Math.min(8, e.pins.length), x0 = Math.max(18, (176 - 16 * cnt) / 2);
      e.pins.forEach(function (p, i) { if (i < cnt) p.pos = [Math.round((x0 + (i + 0.5) * 16) / 176 * e.sim.w), Math.round(0.926 * e.sim.h)]; });
    });
    // MAX485 A/B sit on the green screw terminals in the batch-33 art, not the TTL header row.
    setPos('max485-module', [[40, 102], [60, 102], [80, 102], [100, 102], [120, 102], [140, 102], [160, 38], [176, 38]]);
  })();

  /* CU41/CU43: R4 boards share Uno physical headers (pins cloned from Uno R3, A0 desc corrected);
     Pico W / Pico 2 share the Pico 40-pin pinout. Mega gets its own correct key-pin set (I2C on D20/D21). */
  function clonePins(srcSlug) {
    return (bySlug[srcSlug].pins || []).map(function (p) {
      return { id: p.id, name: p.name, type: p.type, desc: p.desc, pos: p.pos ? p.pos.slice() : null };
    });
  }
  ['arduino-uno-r4-wifi', 'arduino-uno-r4-minima'].forEach(function (s) {
    bySlug[s].pins = clonePins('arduino-uno');
    bySlug[s].pins.forEach(function (p) { if (p.id === 'A0') p.desc = 'Analog input 0 — also 12-bit DAC output on RA4M1'; });
  });
  ['pi-pico-w', 'pi-pico-2', 'pi-pico-2-w'].forEach(function (s) { bySlug[s].pins = clonePins('pi-pico'); });
  /* Batch 29: Nano Every shares the classic Nano pinout exactly; VL53L4CD shares the VL53L0X breakout pinout. */
  bySlug['arduino-nano-every'].pins = clonePins('arduino-nano');
  bySlug['vl53l4cd'].pins = clonePins('vl53l0x');
  bySlug['arduino-mega-2560'].pins = [
    P(['5V', '5V', 'power', 'Regulated 5 V out', 9, 138]), P(['3V3', '3.3V', 'power', '3.3 V rail', 9, 129]), P(['GND', 'GND', 'power', 'Ground', 9, 148]), P(['GND2', 'GND', 'power', 'Second ground', 9, 157]), P(['VIN', 'VIN', 'power', 'Unregulated input 7–12 V', 9, 167]),
    P(['A0', 'A0', 'analog-in', 'Analog input 0', 9, 185]), P(['A1', 'A1', 'analog-in', 'Analog input 1', 9, 194]), P(['A2', 'A2', 'analog-in', 'Analog input 2', 9, 203]), P(['A3', 'A3', 'analog-in', 'Analog input 3', 9, 212]), P(['A4', 'A4', 'analog-in', 'Analog input 4 (analog only on Mega)', 9, 221]), P(['A5', 'A5', 'analog-in', 'Analog input 5 (analog only on Mega)', 9, 230]), P(['A6', 'A6', 'analog-in', 'Analog input 6', 9, 239]), P(['A7', 'A7', 'analog-in', 'Analog input 7', 9, 248]), P(['A8', 'A8', 'analog-in', 'Analog input 8', 9, 257]), P(['A15', 'A15', 'analog-in', 'Analog input 15 (end of 16-channel bank)', 9, 320]),
    P(['SCL', 'SCL / D21', 'i2c', 'I2C clock — Mega I2C is on D20/D21, NOT A5', 191, 67]), P(['SDA', 'SDA / D20', 'i2c', 'I2C data — Mega I2C is on D20/D21, NOT A4', 191, 76]),
    P(['D13', 'D13 / LED', 'digital', 'Digital 13, onboard LED', 191, 105]), P(['D12', 'D12 / PWM', 'pwm', 'Digital 12, PWM', 191, 115]), P(['D11', 'D11 / PWM / MOSI', 'pwm', 'PWM, SPI MOSI', 191, 124]), P(['D10', 'D10 / PWM / SS', 'pwm', 'PWM, SPI SS', 191, 134]), P(['D9', 'D9 / PWM', 'pwm', 'PWM (servo)', 191, 144]), P(['D8', 'D8', 'digital', 'Digital 8', 191, 153]), P(['D7', 'D7', 'digital', 'Digital 7', 191, 167]), P(['D6', 'D6 / PWM', 'pwm', 'Digital 6, PWM', 191, 176]), P(['D5', 'D5 / PWM', 'pwm', 'Digital 5, PWM', 191, 186]), P(['D4', 'D4 / PWM', 'pwm', 'Digital 4, PWM', 191, 195]), P(['D3', 'D3 / PWM / INT1', 'pwm', 'Digital 3, PWM, external interrupt 1', 191, 204]), P(['D2', 'D2 / INT0', 'digital', 'Digital 2, interrupt 0, PWM', 191, 214]),
    P(['D50', 'D50 / MISO', 'spi', 'SPI MISO (Mega SPI is D50–D53, on the far-end bank)', 168, 321]), P(['D51', 'D51 / MOSI', 'spi', 'SPI MOSI', 173, 321]), P(['D52', 'D52 / SCK', 'spi', 'SPI SCK', 179, 321]), P(['D53', 'D53 / SS', 'spi', 'SPI SS (must be output when master)', 184, 321]),
    P(['D0', 'D0 / RX0', 'uart', 'UART0 RX', 191, 233]), P(['D1', 'D1 / TX0', 'uart', 'UART0 TX', 191, 223])
  ];

  var _famTmpl = {};
  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      for (var k in o) deepFreeze(o[k]);
    }
    return o;
  }
  function famPinsSim(familySlug) {
    var t = _famTmpl[familySlug]; if (t) return t;
    var f = bySlug[familySlug];
    t = {
      pins: f ? deepFreeze(f.pins.map(function (p) { return { id: p.id, name: p.name, type: p.type, desc: p.desc, pos: p.pos ? p.pos.slice() : null }; })) : deepFreeze([]),
      sim: f ? deepFreeze(JSON.parse(JSON.stringify(f.sim))) : deepFreeze({ behavior: 'none', controls: [], w: 120, h: 80 })
    };
    return _famTmpl[familySlug] = t;
  }
  function famEntry(familySlug, slug, name, cat, keySpecs, extra) {
    var f = bySlug[familySlug];
    var e = {
      slug: slug, id: slug, name: name, cat: cat, generated: true, familySlug: familySlug,
      aliases: (f ? f.aliases : []).concat([slug.replace(/-/g, ' ')]),
      voltage: f ? f.voltage : '', summary: (f ? f.summary : '') + ' Variant: ' + name + '.',
      img: null, // generated variants resolve photos by their own name via Commons; family photo inheritance misleads (BD)
      pins: famPinsSim(familySlug).pins, specs: keySpecs || [], // delta specs only; consumers concat family specs (fullSpecs)
      datasheet: f ? JSON.parse(JSON.stringify(f.datasheet)) : { label: 'Datasheet search', url: dk(name), status: null, verified: null },
      sim: famPinsSim(familySlug).sim,
      vf: f && f.vf, colorHex: f && f.colorHex, params: extra || {}
    };
    var nvSpec = (keySpecs || []).find(function (s) { return s[0] === 'Nominal voltage'; });
    if (nvSpec) e.voltage = nvSpec[1] + ' nom'; // CU49: variant voltage wins over family 3.7V
    return e;
  }

  var _catalog = null;
  function generateCatalog() {
    if (_catalog) return _catalog;
    var out = CORE.slice();
    var i, v, tol, pw, pkg;

    /* Resistors: E24 × decades(0..6 → 1Ω…9.1MΩ) × tol(1%,5%) × power(4) × package(3) = 24*7*2*4*3 = 4032 */
    var rVals = L.mantissaValues(L.E24, [0, 1, 2, 3, 4, 5, 6]);
    var rTol = [1, 5], rPow = ['125mW', '250mW', '500mW', '1W'], rPkg = ['Axial', '0805 SMD', '1206 SMD'];
    rVals.forEach(function (ohms) {
      rTol.forEach(function (t) {
        rPow.forEach(function (p) {
          rPkg.forEach(function (k) {
            var nm = 'Resistor ' + L.fmtOhms(ohms) + ' ' + t + '% ' + p + ' ' + k;
            var er1 = famEntry('resistor', 'resistor-' + L.slugify(L.fmtOhms(ohms)) + '-' + t + 'pct-' + p.toLowerCase() + '-' + L.slugify(k),
              nm, 'Passive Components',
              [['Resistance', L.fmtOhms(ohms)], ['Tolerance', '±' + t + '%'], ['Power rating', p], ['Package', k], ['Color bands', L.resistorColorBands(ohms, t).map(function (b) { return b.name; }).join(' · ')]],
              { ohms: ohms, tolPct: t, power: p, pkg: k }); if (/SMD/.test(k)) { var sx1 = /1206/.test(k) ? [43, 107] : [48, 103]; er1.pins = er1.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, sx1[pi ? 1 : 0], 40]); }); } out.push(er1); // SMD end-termination centres per package (was x=117 for both: east of the 0805 body)
          });
        });
      });
    });

    /* Ceramic capacitors: E12 × 5 decades (10pF…100nF=60) × WV(5) × pkg(3) × dielectric(3) = 2700 */
    var cVals = L.mantissaValues(L.E12, [-10, -9, -8, -7, -6]); // 10^-11..? mantissa*10^(d-1): e-10→10pF..82pF? compute: 10*10^-11=1e-10=100pF... adjust below
    cVals = [];
    L.E12.forEach(function (m) { for (var e = -11; e <= -7; e++) cVals.push(m * Math.pow(10, e)); }); // 10pF (10*1e-11=1e-10=100pF?) -- final values formatted by fmtFarad anyway
    var cWV = ['16V', '25V', '50V', '100V', '250V'], cPkg = ['Disc', '0805 SMD', '1206 SMD'], cDi = ['C0G', 'X7R', 'Y5V'];
    cVals.forEach(function (f) {
      cWV.forEach(function (w) {
        cPkg.forEach(function (k) {
          cDi.forEach(function (d) {
            var ec1 = famEntry('capacitor', 'ceramic-cap-' + L.slugify(L.fmtFarad(f)) + '-' + w.toLowerCase() + '-' + L.slugify(k) + '-' + d.toLowerCase(),
              'Ceramic Capacitor ' + L.fmtFarad(f) + ' ' + w + ' ' + k + ' ' + d, 'Passive Components',
              [['Capacitance', L.fmtFarad(f)], ['Code', L.ceramicCode(f)], ['Working voltage', w], ['Dielectric', d], ['Package', k]],
              { farad: f, wv: w, pkg: k, dielectric: d }); ec1.pins = ec1.pins.map(function (pp, pi) { var cp2 = /SMD/.test(k) ? (pi ? [96, 45] : [34, 45]) : (pi ? [85, 86] : [45, 86]); return P([pp.id, pp.name, pp.type, pp.desc, cp2[0], cp2[1]]); }); out.push(ec1); // pins onto drawn leads/terminations per package
          });
        });
      });
    });

    /* Electrolytic: E6 × decades(0.1µF…4700µF-ish 30) × WV(6) × temp(2) × pkg(2) = 720 */
    var elVals = [];
    L.E6.forEach(function (m) { for (var e2 = -7; e2 <= -3; e2++) elVals.push(m * Math.pow(10, e2 - 1) * 10); });
    elVals = elVals.filter(function (f, ix, a) { return a.indexOf(f) === ix && f <= 0.0470001; }); // cap at 47000 µF (epsilon: engine Math.pow ulp differs)
    ['6.3V', '10V', '16V', '25V', '50V', '100V'].forEach(function (w) {
      [85, 105].forEach(function (t) {
        ['Radial', 'SMD V-chip'].forEach(function (k) {
          elVals.forEach(function (f) {
            var ee1 = famEntry('capacitor', 'electrolytic-cap-' + L.slugify(L.fmtFarad(f)) + '-' + w.toLowerCase().replace('.', '') + '-' + t + 'c-' + L.slugify(k),
              'Electrolytic Capacitor ' + L.fmtFarad(f) + ' ' + w + ' ' + t + '°C ' + k, 'Passive Components',
              [['Capacitance', L.fmtFarad(f)], ['Working voltage', w], ['Temperature', t + '°C'], ['Package', k], ['Polarity', 'Striped = negative']],
              { farad: f, wv: w, tempC: t, pkg: k }); if (!/V-chip/.test(k)) ee1.sim = Object.assign({}, ee1.sim, { w: 148, h: 160 }); ee1.pins = ee1.pins.map(function (pp, pi) { var ep2 = /V-chip/.test(k) ? (pi ? [116, 65] : [14, 65]) : (pi ? [94, 142] : [56, 152]); return P([pp.id, pp.name, pp.type, pp.desc, ep2[0], ep2[1]]); }); out.push(ee1); // radial: 148x160 art lead centres (was 130x90 fractions); V-chip keeps inherited sim
          });
        });
      });
    });

    /* Film capacitors: 30 values × WV(4) × type(2) × pkg(2) = 480 */
    var filmVals = [];
    L.E6.forEach(function (m) { for (var e3 = -8; e3 <= -5; e3++) filmVals.push(m * Math.pow(10, e3)); });
    ['63V', '100V', '250V', '630V'].forEach(function (w) {
      ['Polyester', 'Polypropylene'].forEach(function (ty) {
        ['Radial', 'Box'].forEach(function (k) {
          filmVals.forEach(function (f) {
            var ef1 = famEntry('capacitor', 'film-cap-' + L.slugify(L.fmtFarad(f)) + '-' + w.toLowerCase() + '-' + ty.toLowerCase() + '-' + k.toLowerCase(),
              'Film Capacitor ' + L.fmtFarad(f) + ' ' + w + ' ' + ty + ' ' + k, 'Passive Components',
              [['Capacitance', L.fmtFarad(f)], ['Working voltage', w], ['Dielectric', ty], ['Package', k]], { farad: f, wv: w, pkg: k, dielectric: ty }); ef1.pins = ef1.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, pi ? 87 : 43, 85]); }); out.push(ef1);
          });
        });
      });
    });

    /* Inductors: per-package value allow-lists (CU transformer audit: no 82mH 0805, no 10nH axial drum) */
    var indVals = [];
    L.E12.forEach(function (m) { for (var e4 = -8; e4 <= -3; e4++) indVals.push(m * Math.pow(10, e4)); });
    [5, 10, 20].forEach(function (t) {
      indVals.forEach(function (h) {
        var pkgsInd = [];
        if (h >= 1e-6) pkgsInd.push('Axial'); // drum-core axials start ~1 uH
        if (h <= 1e-4) pkgsInd.push('0805 SMD'); // chip wirewound/multilayer ceiling ~100 uH
        if (h <= 1e-3) pkgsInd.push('1210 SMD');
        pkgsInd.forEach(function (k) {
          var ei1 = famEntry('inductor', 'inductor-' + L.slugify(L.fmtHenry(h)) + '-' + t + 'pct-' + L.slugify(k),
            'Inductor ' + L.fmtHenry(h) + ' ±' + t + '% ' + k, 'Passive Components',
            [['Inductance', L.fmtHenry(h)], ['Tolerance', '±' + t + '%'], ['Package', k]], { henry: h, pkg: k, tolPct: t }); if (/SMD/.test(k)) ei1.pins = ei1.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, pi ? 110 : 41, 40]); }); out.push(ei1);
        });
      });
    });

    /* LEDs: 8 colors × 5 pkg × 3 lens × 3 brightness = 360 */
    var ledColors = [['Red', 2.0, '#ff453a'], ['Amber', 2.1, '#ff9f0a'], ['Yellow', 2.1, '#ffd60a'], ['Green', 2.2, '#30d158'], ['Blue', 3.2, '#0a84ff'], ['White', 3.2, '#f5f6f8'], ['Purple', 3.4, '#bf5af2'], ['Pink', 3.1, '#ff6482']];
    var vfByColor = {};
    ledColors.forEach(function (c) { vfByColor[c[0]] = c; });
    ledColors.forEach(function (c) {
      ['3mm', '5mm', '10mm', '0805 SMD', '1206 SMD'].forEach(function (k) {
        ['Diffused', 'Clear'].forEach(function (lens) { // 'Frosted' dropped: synonym of Diffused (was 1/3 duplicates)
          ['Standard 20mA', 'High-brightness', 'Low-power 2mA'].forEach(function (br) {
            var vfEff = Math.round((c[1] + (br.indexOf('Low') === 0 ? -0.2 : br.indexOf('High') === 0 ? 0.15 : 0)) * 100) / 100;
            var e = famEntry('led-5mm', 'led-' + c[0].toLowerCase() + '-' + L.slugify(k) + '-' + lens.toLowerCase() + '-' + br.split(' ')[0].toLowerCase(),
              'LED ' + c[0] + ' ' + k + ' ' + lens + ' ' + br, 'Actuators & Displays',
              [['Color', c[0]], ['Forward voltage Vf', vfEff + ' V typ'], ['Package', k], ['Lens', lens], ['Drive class', br]], { vf: vfEff });
            e.vf = vfEff; e.colorHex = c[2];
            if (/SMD/.test(k)) { e.sim = Object.assign({}, e.sim, { w: 160, h: 96 }); e.pins = e.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, pi === 0 ? 119 : 41, 48]); }); } // A=right termination, K=left on the 160x96 SMD art (sim matched; thru-hole gens keep the 150x196 template sim)
            out.push(e);
          });
        });
      });
    });

    /* Potentiometers: 13 values × taper2 × size3 × mount2 = 156 */
    [100, 220, 470, 1000, 2200, 4700, 10000, 22000, 47000, 100000, 220000, 470000, 1000000].forEach(function (ohms) {
      ['Linear', 'Logarithmic'].forEach(function (tp) {
        ['6mm', '9mm', '16mm'].forEach(function (sz) {
          ['Panel', 'PCB'].forEach(function (mt) {
            out.push(famEntry('potentiometer', 'potentiometer-' + L.slugify(L.fmtOhms(ohms)) + '-' + tp.toLowerCase().slice(0, 3) + '-' + sz + '-' + mt.toLowerCase(),
              'Potentiometer ' + L.fmtOhms(ohms) + ' ' + tp + ' ' + sz + ' ' + mt, 'Passive Components',
              [['Resistance', L.fmtOhms(ohms)], ['Taper', tp], ['Size', sz], ['Mounting', mt]], { totalOhms: ohms, taper: tp === 'Logarithmic' ? 'log' : 'linear' })); // canonical totalOhms (was {ohms}: sim reads totalOhms, so all 156 pots simulated as 10k)
          });
        });
      });
    });

    /* Diodes: per-type PACKAGE ALLOW-LIST (batch 21 — BAT54 is SOD-123-only, 1N4007 has no DO-35 form, etc.);
       the bridge rectifier is a 4-pin SIP block, generated once as such. */
    var DIODE_PKGS = { '1N4148': ['DO-35', 'SMA', 'SOD-123'], '1N4001': ['DO-41', 'SMA'], '1N4004': ['DO-41', 'SMA'], '1N4007': ['DO-41', 'SMA'], 'BAT54': ['SOD-123'], 'SS14': ['DO-41', 'SMA'], 'UF4007': ['DO-41', 'SMA'], '1N5819': ['DO-41', 'SMA'], 'BZX55C5V1': ['DO-35'], '1N4733': ['DO-41'], '1N4735': ['DO-41'], 'RB400VAM': ['Bridge SIP'] };
    [['1N4148', 'Fast signal', 0.7], ['1N4001', 'Rectifier 50V', 1.1], ['1N4004', 'Rectifier 400V', 1.1], ['1N4007', 'Rectifier 1000V', 1.1], ['BAT54', 'Schottky', 0.35], ['SS14', 'Schottky 40V 1A', 0.45], ['UF4007', 'Fast rectifier', 1.0], ['1N5819', 'Schottky 40V', 0.45],
     ['BZX55C5V1', 'Zener 5.1V', 0.7], ['1N4733', 'Zener 5.1V 1W', 0.7], ['1N4735', 'Zener 6.2V 1W', 0.7], ['RB400VAM', 'Bridge 400V', 1.1]].forEach(function (d) {
      (DIODE_PKGS[d[0]] || ['DO-41']).forEach(function (k) {
        var e = famEntry('diode-1n4148', 'diode-' + d[0].toLowerCase() + '-' + L.slugify(k), 'Diode ' + d[0] + ' — ' + d[1] + ' ' + k, 'Passive Components',
          [['Type', d[0]], ['Class', d[1]], ['Vf', '~' + d[2] + ' V'], ['Package', k]], { vf: d[2] });
        e.summary = d[0] + ' diode (' + d[1] + ', ' + k + ') — Vf ≈ ' + d[2] + ' V. Cathode band marks the K end.';
        e.lead = 'The **' + d[0] + '** is a ' + d[1].toLowerCase() + ' diode in ' + k + ' (forward drop ≈ ' + d[2] + ' V). The silver/black band marks the cathode (−).';
        e.voltage = 'Vf ≈ ' + d[2] + ' V';
        e.vf = d[2];
        if (d[0] !== '1N4148') e.datasheet = { label: d[0] + ' datasheet search', url: dk(d[0] + ' diode datasheet'), status: null, verified: null }; // was inheriting the 1N4148 Vishay PDF (41 wrong-family entries)
        if (d[0] === 'RB400VAM') e.pins = [['AC1','~','power','AC input 1',41,68],['DC+','+','power','DC output +',61,68],['DC-','−','power','DC output -',82,68],['AC2','~','power','AC input 2',102,68]].map(function (a) { return P(a); }); // 4-pin bridge on drawn lead centres (was y90 > simH80, x to edge)
        if (/SMA|SOD/.test(k)) e.pins = e.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, pi ? 127 : 23, 40]); }); // gull feet, not axial tips
        out.push(e);
      });
    });
    [2.4, 3.3, 3.9, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1, 12].forEach(function (vz) {
      ['DO-41 500mW', 'DO-15 1W'].forEach(function (k) {
        var ez = famEntry('diode-1n4148', 'zener-diode-' + String(vz).replace('.', '') + 'v-' + L.slugify(k), 'Zener Diode ' + vz + 'V ' + k, 'Passive Components',
          [['Zener voltage', vz + ' V'], ['Package', k]], { vf: 0.7 });
        ez.summary = 'Zener diode, ' + vz + ' V breakdown (' + k + ') — holds a near-constant voltage in reverse breakdown for references and simple regulators.';
        ez.lead = 'The **' + vz + ' V zener** (' + k + ') breaks down at ' + vz + ' V in reverse and holds that voltage — the classic cheap voltage reference and over-voltage clamp.';
        ez.voltage = 'VZ ' + vz + ' V';
        ez.familySlug = null; ez.aliases = ez.aliases.filter(function (a) { return a !== '1n4148'; }); ez.datasheet = { label: vz + 'V zener diode datasheet search', url: dk(vz + 'V zener diode datasheet'), status: null, verified: null }; // own identity (was 1N4148 template specs/PDF)
        out.push(ez);
      });
    });

    /* Transistors: per-device PACKAGE ALLOW-LIST (batch 21 — every device was generated in every package:
       IRF540N in SOT-23, BC547 in TO-220 etc. don't exist). Small-signal BJTs: TO-92 + SOT-23 (MMBT/BC847 forms);
       2N7000/BS170: TO-92 only; power parts: TO-220 only (BD139 is TO-126 in reality — TO-220 closest here). */
    var TR_PKGS = { '2N2222': ['TO-92', 'SOT-23'], '2N3904': ['TO-92', 'SOT-23'], 'BC547': ['TO-92', 'SOT-23'], 'BC548': ['TO-92', 'SOT-23'], '2N3906': ['TO-92', 'SOT-23'], 'BC557': ['TO-92', 'SOT-23'], '2N7000': ['TO-92'], 'BS170': ['TO-92'], 'IRF540N': ['TO-220'], 'TIP31C': ['TO-220'], 'TIP41C': ['TO-220'], 'BD139': ['TO-220'], 'IRFZ44N': ['TO-220'], 'IRLZ44N': ['TO-220'], 'IRF3205': ['TO-220'], 'FQP30N06L': ['TO-220'], 'IRF5305': ['TO-220'], 'IRF9540': ['TO-220'], 'TIP32C': ['TO-220'], 'TIP42C': ['TO-220'], 'BD140': ['TO-220'], 'BC337': ['TO-92'], 'BC327': ['TO-92'], 'AO3400A': ['SOT-23'], 'AO3401A': ['SOT-23'], 'SI2302DS': ['SOT-23'], 'SI2301DS': ['SOT-23'] };
    [['2N2222', 'NPN', '600mA'], ['2N3904', 'NPN', '200mA'], ['BC547', 'NPN', '100mA'], ['BC548', 'NPN', '100mA'], ['2N3906', 'PNP', '200mA'], ['BC557', 'PNP', '100mA'], ['2N7000', 'NMOS logic', '200mA'], ['BS170', 'NMOS logic', '500mA'], ['IRF540N', 'NMOS power', '33A'], ['TIP31C', 'NPN power', '3A'], ['TIP41C', 'NPN power', '6A'], ['BD139', 'NPN power', '1.5A'], ['IRFZ44N', 'NMOS power', '49A'], ['IRLZ44N', 'NMOS logic', '68A'], ['IRF3205', 'NMOS power', '110A'], ['FQP30N06L', 'NMOS logic', '30A'], ['IRF5305', 'PMOS power', '31A'], ['IRF9540', 'PMOS power', '23A'], ['TIP32C', 'PNP power', '3A'], ['TIP42C', 'PNP power', '6A'], ['BD140', 'PNP power', '1.5A'], ['BC337', 'NPN', '800mA'], ['BC327', 'PNP', '500mA'], ['AO3400A', 'NMOS logic', '5.7A'], ['AO3401A', 'PMOS logic', '4A'], ['SI2302DS', 'NMOS logic', '2.8A'], ['SI2301DS', 'PMOS logic', '3A']].forEach(function (t) {
      (TR_PKGS[t[0]] || ['TO-92', 'TO-220', 'SOT-23']).forEach(function (k) {
        ['Standard', 'High-gain'].forEach(function (g) {
          var et = famEntry('transistor-2n2222', 'transistor-' + t[0].toLowerCase() + '-' + L.slugify(k) + '-' + g.toLowerCase().replace('-', ''),
            'Transistor ' + t[0] + ' ' + t[1] + ' ' + k + ' ' + g, 'Passive Components',
            [['Device', t[0]], ['Type', t[1]], ['Current class', t[2]], ['Package', k], ['Grade', g]], {});
          // Display names per device family (ids stay E/B/C for the sim), datasheet pin-number order L->R (TO-92 flat face):
          // BJTs all 1=E 2=B 3=C incl. Philips BC547/548/557 complementary pairs (Philips BC547 + BC556/557 PINNING tables:
          // "1 emitter 2 base 3 collector" for BOTH polarities - an earlier C-B-E reading from Wikipedia's photo was the
          // mirrored/back view). MOSFETs per Philips PINNING tables: 2N7000 1=drain 2=gate 3=source (D-G-S);
          // BS170 1=source 2=gate 3=drain (S-G-D) - i.e. swapped vs Wikipedia's lead numbering, which proved backwards.
          var dispNames = /MOS/.test(t[1]) ? (k === 'SOT-23' ? ['S', 'G', 'D'] : (t[0] === 'BS170' ? ['S', 'G', 'D'] : ['D', 'G', 'S'])) : null; /* /MOS/ widens to PMOS: TO-92 BS170 S-G-D, 2N7000-class D-G-S; SOT-23 MOS index-mapped S-G-D = G top-centre, S bottom-left, D bottom-right */
          if (dispNames) et.pins = et.pins.map(function (pp, i2) { return P([pp.id, dispNames[i2] || pp.name, pp.type, pp.desc, pp.pos[0], pp.pos[1]]); });
          // Package pin geometry (batch 36 audit): TO-92 legs, SOT-23 top-centre lead, TO-220 B-C-E order
          if (k === 'TO-92') et.pins = et.pins.map(function (pp, i2) { return P([pp.id, pp.name, pp.type, pp.desc, [42, 60, 77][i2], 87]); });
          else if (k === 'SOT-23') { var sotPos = { B: [60, 15], E: [37, 84], C: [83, 84], G: [60, 15], S: [37, 84], D: [83, 84] }; et.pins = et.pins.map(function (pp) { var fnL = pp.name === 'Emitter' ? 'E' : pp.name === 'Base' ? 'B' : pp.name === 'Collector' ? 'C' : pp.name; var sp = sotPos[fnL] || pp.pos; return P([pp.id, pp.name, pp.type, pp.desc, sp[0], sp[1]]); }); } // keyed by DISPLAYED function: all catalog SOT-23 BJTs are pin1=B (top-centre slot) pin2=E (bottom-left) pin3=C (bottom-right) in this art orientation
          else if (k === 'TO-220') { et.sim = Object.assign({}, et.sim, { w: 148, h: 186 }); if (/MOS/.test(t[1])) et.pins = et.pins.map(function (pp, i2) { return P([pp.id, ['G', 'D', 'S'][i2], pp.type, pp.desc, [48, 74, 100][i2], 176]); }); else { var byId = {}; et.pins.forEach(function (pp) { byId[pp.id] = pp; }); et.pins = ['B', 'C', 'E'].map(function (id2, i2) { var src = byId[id2]; return P([id2, id2, src ? src.type : 'signal', src ? src.desc : id2, [48, 74, 100][i2], 176]); }); } } // TO-220 art canvas 148x186 leg tips; TO-220 MOSFETs are G-D-S L->R (unlike TO-92 2N7000 S-G-D)
          // Page text must describe THIS device, not the 2N2222 template it was cloned from (batch 22)
          var TR_TXT = {
            '2N7000': ['N-channel logic-level MOSFET (60V, 200mA) — threshold ~2.1V, driven from any 3.3V/5V logic pin.', 'VDS 60V · logic-level'],
            'BS170': ['N-channel logic-level MOSFET (60V, 500mA) — the higher-current sibling of the 2N7000 for small loads.', 'VDS 60V · logic-level'],
            'IRF540N': ['N-channel power MOSFET (100V, 33A) for PWM motor/solenoid drive — needs a gate resistor and a real heatsink at high current.', 'VDS 100V · 33A'],
            'TIP31C': ['NPN power transistor (100V, 3A Darlington-class) for relay/motor switching with a proper base resistor.', 'VCEO 100V · 3A'],
            'TIP41C': ['NPN power transistor (100V, 6A) — the higher-current sibling of the TIP31C for power switching.', 'VCEO 100V · 6A'],
            'BD139': ['NPN medium-power transistor (80V, 1.5A, TO-126) — classic audio-driver and regulator pass device.', 'VCEO 80V · 1.5A'],
            'IRFZ44N': ['N-channel power MOSFET (55V, 49A) — the classic 12V motor/PSU switch; TO-220 G-D-S front view, tab is drain. Needs <10V gate drive and a heatsink at real current.', 'VDS 55V · 49A'],
            'IRLZ44N': ['Logic-level N-channel MOSFET (55V, 68A) — fully enhanced at 5V gate drive, so a GPIO/MCU pin drives it directly.', 'VDS 55V · logic-level'],
            'IRF3205': ['N-channel power MOSFET (55V, 110A) — big low-RDS(on) switch for high-current 12V loads; huge gate charge wants a real driver.', 'VDS 55V · 110A'],
            'FQP30N06L': ['Logic-level N-channel MOSFET (60V, 30A) in TO-220 — designed to switch fully on from 5V logic.', 'VDS 60V · logic-level'],
            'IRF5305': ['P-channel power MOSFET (−55V, −31A) — source to +rail, gate pulled near ground turns it on: the easy high-side switch.', 'VDS −55V · −31A'],
            'IRF9540': ['P-channel power MOSFET (−100V, −23A) — high-side switching complement to the IRF540N class.', 'VDS −100V · −23A'],
            'TIP32C': ['PNP power transistor (100V, 3A) — complementary partner to the TIP31C for push-pull and high-side drive.', 'VCEO 100V · 3A'],
            'TIP42C': ['PNP power transistor (100V, 6A) — higher-current complement to the TIP41C.', 'VCEO 100V · 6A'],
            'BD140': ['PNP medium-power transistor (80V, 1.5A, TO-126) — complementary partner to the BD139 audio driver.', 'VCEO 80V · 1.5A'],
            'AO3400A': ['N-channel logic-level MOSFET (30V, 5.7A, SOT-23) — pin 1=G, 2=S, 3=D top view; RDS(on) typ 18mΩ @10V (max 48mΩ @2.5V), VGS(th) 0.65-1.45V.', 'VDS 30V · logic-level'],
            'AO3401A': ['P-channel MOSFET (−30V, −4.0A, SOT-23) — pin 1=G, 2=S, 3=D top view; RDS(on) typ 41mΩ @−10V, VGS(th) −0.5…−1.3V.', 'VDS −30V · P-ch'],
            'SI2302DS': ['N-channel MOSFET (20V, 2.8A, SOT-23, Tech Public sheet) — pin 1=G, 2=S, 3=D; RDS(on) max 85mΩ @4.5V, VGS(th) 0.4-1.5V. Generic SI2302 clones differ — use this exact sheet.', 'VDS 20V'],
            'SI2301DS': ['P-channel MOSFET (−20V, −3A, SOT-23, Tech Public sheet) — pin 1=G, 2=S, 3=D; RDS(on) typ 64mΩ @−4.5V, VGS(th) −0.4…−1.0V.', 'VDS −20V · P-ch']
          };
          if (TR_TXT[t[0]]) { et.summary = TR_TXT[t[0]][0]; et.lead = 'The **' + t[0] + '** is a ' + TR_TXT[t[0]][0]; et.voltage = TR_TXT[t[0]][1]; }
          var TR_DS = {
            'AO3400A': ['AO3400A Datasheet — AOS via LCSC (PDF)', 'https://datasheet.lcsc.com/datasheet/pdf/130876b936da464599428c58fd8de8f6.pdf?productCode=C20917'],
            'AO3401A': ['AO3401A Datasheet — AOS via LCSC (PDF)', 'https://datasheet.lcsc.com/datasheet/pdf/fee353dd1e9e0bc90b295f14f381aa4c.pdf?productCode=C15127'],
            'SI2302DS': ['SI2302DS Datasheet — Tech Public via LCSC (PDF)', 'https://datasheet.lcsc.com/datasheet/pdf/04a273f47dc27a88131250216e11f465.pdf?productCode=C5310967'],
            'SI2301DS': ['SI2301DS Datasheet — Tech Public via LCSC (PDF)', 'https://datasheet.lcsc.com/datasheet/pdf/11318f66fb3de0c146f3cf14bfd9221a.pdf?productCode=C2841444']
          };
          if (TR_DS[t[0]]) et.datasheet = { label: TR_DS[t[0]][0], url: TR_DS[t[0]][1], status: null, verified: null };
          else { et.summary = t[0] + ' ' + t[1] + ' transistor (' + t[2] + ') in ' + k + ' — a general-purpose small-signal ' + t[1] + ' for amplification and switching.'; et.lead = 'The **' + t[0] + '** is a ' + t[1] + ' small-signal transistor (' + t[2] + ', ' + k + ') for amplification and switching.'; et.voltage = t[1] + ' · ' + t[2]; }
          out.push(et);
        });
      });
    });

    /* Batteries: ALLOW-LIST only (CU49/CU34 — impossible chemistry×size combos were drawn as real products).
       Li-ion codes are form factors (14500 IS the AA-size li-ion); CR2032 is primary lithium only;
       9V block is a multi-cell PP3 pack with its own nominal voltage. */
    var BATT_SINGLES = [
      ['Li-ion', '3.7V', '4.2V', 3.0, 4.2, ['18650', '21700', '14500', '26650'], ['Standard', 'High-capacity', 'High-drain']],
      ['LiFePO4', '3.2V', '3.65V', 2.6, 3.65, ['18650', '26650'], ['Standard', 'High-capacity']],
      ['NiMH', '1.2V', '1.5V', 1.0, 1.5, ['AA', 'AAA'], ['Standard', 'High-capacity']],
      ['Alkaline', '1.5V', '1.65V', 0.9, 1.65, ['AA', 'AAA'], ['Standard']],
      ['Primary lithium', '3.0V', '3.3V', 2.0, 3.3, ['CR2032'], ['Standard']]
    ];
    var BATT_META = {
      'Li-ion 18650': ['2600', '3400', '2500', 'Ø18 × 65 mm', 'Flat top'],
      'Li-ion 21700': ['4000', '5000', '4000', 'Ø21 × 70 mm', 'Flat top'],
      'Li-ion 14500': ['900', '1100', null, 'Ø14 × 50 mm', 'Button top'],
      'Li-ion 26650': ['4000', '5000', '4000', 'Ø26 × 65 mm', 'Flat top'],
      'LiFePO4 18650': ['1200', '1800', null, 'Ø18 × 65 mm', 'Flat top'],
      'LiFePO4 26650': ['2500', '3000', null, 'Ø26 × 65 mm', 'Flat top'],
      'NiMH AA': ['2000', '2600', null, 'Ø14 × 50 mm', 'Button (nipple) +'],
      'NiMH AAA': ['800', '1000', null, 'Ø10 × 44 mm', 'Button (nipple) +'],
      'Alkaline AA': ['2500', null, null, 'Ø14 × 50 mm', 'Button (nipple) +'],
      'Alkaline AAA': ['1200', null, null, 'Ø10 × 44 mm', 'Button (nipple) +'],
      'Primary lithium CR2032': ['225', null, null, 'Ø20 × 3.2 mm', 'Face + (top) / − (bottom)']
    };
    BATT_SINGLES.forEach(function (ch) {
      ch[5].forEach(function (sz) {
        ch[6].forEach(function (cap) {
          var meta = BATT_META[ch[0] + ' ' + sz];
          var capIdx = cap === 'Standard' ? 0 : cap === 'High-capacity' ? 1 : 2;
          var capMah = meta ? meta[capIdx] : null;
          if (!capMah) return; // e.g. 14500 High-drain does not credibly exist (CU battery audit)
          var rech = ch[0] !== 'Alkaline' && ch[0] !== 'Primary lithium';
          var eB = famEntry('cell-18650', 'battery-' + L.slugify(ch[0]) + '-' + L.slugify(sz) + '-' + cap.toLowerCase().replace('-', ''),
            'Battery ' + ch[0] + ' ' + sz + ' ' + ch[1] + ' — ' + cap, 'Power & Modules',
            [['Chemistry', ch[0]], ['Nominal voltage', ch[1]], ['Size', sz], ['Class', cap], ['Capacity', capMah + ' mAh'], ['Dimensions', meta[3]], ['Terminals', meta[4]], ['Rechargeable', rech ? 'Yes' : 'No — primary cell']],
            { vNom: parseFloat(ch[1]), vMax: parseFloat(ch[2]) });
          eB.summary = ch[0] + ' ' + sz + ' cell (' + ch[1] + ' nominal, ' + capMah + ' mAh' + (rech ? ', rechargeable' : ', primary (not rechargeable)') + ').';
          eB.aliases = eB.aliases.filter(function (a) { return a !== '18650' && a !== 'li-ion'; }).concat(sz === '18650' ? ['18650'] : []);
          eB.datasheet = { label: ch[0] + ' ' + sz + ' battery datasheet search', url: dk(ch[0] + ' ' + sz + ' battery'), status: null, verified: null };
          if (sz === 'CR2032') {
            eB.pins = [P(['+', '+ (top face)', 'power', 'Positive face (top)', 74, 24]), P(['-', '− (bottom face)', 'power', 'Negative face (bottom)', 74, 124])];
            eB.sim = { behavior: 'battery', w: 148, h: 148, controls: [{ id: 'chargePct', label: 'Remaining charge', min: 0, max: 100, def: 80, unit: '%', step: 1 }, { id: 'loadMa', label: 'Load', min: 0, max: 30, def: 5, unit: 'mA', step: 1 }], params: { chargePct: 80, loadMa: 5, vNom: parseFloat(ch[1]), vMax: parseFloat(ch[2]) } }; // was hardcoded vMax 3.0, overriding the tuple's 3.3 (fresh CR2032 OCV) — catalog/sim mismatch
          } else {
            eB.sim = { behavior: 'battery', w: 190, h: 90, controls: [{ id: 'chargePct', label: rech ? 'Charge level' : 'Remaining charge', min: 0, max: 100, def: 80, unit: '%', step: 1 }, { id: 'loadMa', label: 'Load', min: 0, max: cap === 'High-drain' ? 10000 : ch[0] === 'NiMH' ? 3000 : ch[0] === 'Alkaline' ? 1000 : 2500, def: 250, unit: 'mA', step: 10 }], params: { chargePct: 80, loadMa: 250, vNom: parseFloat(ch[1]), vMax: parseFloat(ch[2]) } };
          }
          out.push(eB);
        });
      });
    });
    /* 9V PP3 packs: correct per-chemistry pack nominals (never a single 1.2/1.5V cell). Both studs on TOP: small male = +, hex female = −. */
    [['Alkaline', '9V', 9.0, 9.9, '550', false], ['NiMH', '8.4V', 8.4, 10.0, '250', true], ['Li-ion', '7.4V', 7.4, 8.4, '650', true]].forEach(function (nb) {
      var e9 = famEntry('cell-18650', 'battery-' + L.slugify(nb[0]) + '-9v-block-standard',
        'Battery ' + nb[0] + ' 9V block ' + nb[1] + ' — Standard', 'Power & Modules',
        [['Chemistry', nb[0]], ['Nominal voltage', nb[1]], ['Size', '9V block'], ['Class', 'Standard'], ['Capacity', nb[4] + ' mAh'], ['Dimensions', 'PP3 26.5 × 17.5 × 48.5 mm'], ['Terminals', 'Top studs: small (+) / hex (−)'], ['Rechargeable', nb[5] ? 'Yes' : 'No — primary cell']], { vNom: nb[2], vMax: nb[3] });
      e9.summary = nb[0] + ' 9V PP3 block (' + nb[1] + ' nominal, ' + nb[4] + ' mAh' + (nb[5] ? ', rechargeable' : ', primary') + '). Both terminals on top: small stud +, hex −.';
      e9.aliases = e9.aliases.filter(function (a) { return a !== '18650' && a !== 'li-ion'; });
      e9.datasheet = { label: nb[0] + ' 9V PP3 battery datasheet search', url: dk(nb[0] + ' 9V PP3 battery'), status: null, verified: null };
      e9.pins = [P(['-', '− (hex stud)', 'power', 'Negative terminal (larger hex stud, left in front view)', 48, 15]), P(['+', '+ (small stud)', 'power', 'Positive terminal (small round stud, right in front view)', 88, 14])];
      e9.sim = { behavior: 'battery', w: 136, h: 176, controls: [{ id: 'chargePct', label: nb[5] ? 'Charge level' : 'Remaining charge', min: 0, max: 100, def: 80, unit: '%', step: 1 }, { id: 'loadMa', label: 'Load', min: 0, max: 500, def: 100, unit: 'mA', step: 10 }], params: { chargePct: 80, loadMa: 100, vNom: nb[2], vMax: nb[3] } };
      out.push(e9);
    });

    /* Crystals: 16 freq × 3 load × 2 pkg = 96 (template via ne555 pins trimmed at render by familySlug fallback) */
    [4000000, 8000000, 12000000, 16000000, 20000000, 25000000, 32768, 11059200, 14318000, 18432000, 24000000, 32000000, 40000000, 48000000].forEach(function (hz) {
      if (hz === 32768) return; // 32.768kHz tuning-fork crystals are not HC49/5032 parts
      [12, 18, 20].forEach(function (cl) {
        ['HC49', 'SMD 5032'].forEach(function (k) {
          var lbl = hz >= 1000000 ? (hz / 1000000) + ' MHz' : hz >= 1000 ? (hz / 1000) + ' kHz' : hz + ' Hz';
          var e = famEntry('ne555', 'crystal-' + hz + 'hz-' + cl + 'pf-' + L.slugify(k),
            'Crystal ' + lbl + ' ' + cl + 'pF ' + k, 'Passive Components',
            [['Frequency', lbl], ['Load capacitance', cl + ' pF'], ['Package', k]], { hz: hz });
          e.pins = [{ id: '1', name: 'XTAL1', type: 'signal', desc: 'Crystal terminal 1', pos: [20, 40] }, { id: '2', name: 'XTAL2', type: 'signal', desc: 'Crystal terminal 2', pos: [100, 40] }];
          e.sim = { behavior: 'none', controls: [], w: 120, h: 100 };
          e.familySlug = null; // own identity (was NE555 template: timer summary/specs/TI datasheet/555 aliases on every crystal)
          e.aliases = e.aliases.filter(function (a) { return a !== '555' && a !== 'ne555' && a !== 'timer ic'; });
          e.summary = 'Quartz crystal ' + lbl + ' ' + cl + 'pF ' + k + ' — passive timing resonator; needs load capacitors and an oscillator circuit (not a standalone clock).';
          e.voltage = 'Passive — no supply';
          e.datasheet = { label: 'Crystal ' + lbl + ' datasheet search', url: dk(lbl + ' crystal ' + k + ' datasheet'), status: null, verified: null };
          out.push(e);
        });
      });
    });

    /* Fuses: per-package allow-lists — cartridge IEC ratings fast+slow, blade ATO whole-amps fast only, SMD chip fuses */
    [['5×20mm cartridge', ['100mA','250mA','500mA','1A','2A','3.15A','5A','6.3A','10A','15A'], ['Fast-acting','Slow-blow']],
     ['Blade ATO', ['1A','2A','3A','4A','5A','7.5A','10A','15A','20A','25A','30A','40A'], ['Fast-acting']],
     ['SMD', ['100mA','250mA','500mA','1A','2A','3.15A','5A','6.3A'], ['Fast-acting','Slow-blow']]].forEach(function (fp) {
      fp[1].forEach(function (r) {
        fp[2].forEach(function (t) {
          var k = fp[0];
          var e = famEntry('resistor', 'fuse-' + r.toLowerCase().replace('.', '') + '-' + t.split('-')[0].toLowerCase() + '-' + L.slugify(k),
            'Fuse ' + r + ' ' + t + ' ' + k, 'Passive Components',
            [['Rating', r], ['Trip', t], ['Package', k]], {});
          e.pins = k === 'Blade ATO'
            ? [{ id: '1', name: 'Blade 1', type: 'power', desc: 'In series with the protected rail', pos: [70, 75] }, { id: '2', name: 'Blade 2', type: 'power', desc: 'To load', pos: [140, 75] }]
            : [{ id: '1', name: 'Terminal 1', type: 'power', desc: 'In series with the protected rail', pos: [15, 40] }, { id: '2', name: 'Terminal 2', type: 'power', desc: 'To load', pos: [135, 40] }];
          e.sim = { behavior: 'none', controls: [], w: 150, h: 80 };
          e.familySlug = null; // own identity (connIdentity precedent): resistor aliases/specs/datasheet were polluting every fuse page + search
          e.aliases = e.aliases.filter(function (a) { return a !== 'resistor' && a !== 'ohm'; });
          e.summary = 'Fuse ' + r + ' ' + t + ' ' + k + ' — sacrificial series protector; opens the circuit on overcurrent.';
          e.voltage = r + ' · ' + k;
          e.datasheet = { label: 'Fuse ' + r + ' ' + k + ' datasheet search', url: dk('fuse ' + r + ' ' + k + ' datasheet'), status: null, verified: null };
          out.push(e);
        });
      });
    });

    /* Switches: per-type colours/mounts/pins (CU audio audit: no blue slide knobs, no panel-mount DIP/tactile nonsense,
       no phantom pushbutton pins on toggles/DIPs). Tactile 24 + Slide 3 + DIP 4+8-way 4 + Toggle 4 + Rotary 12 = 47 */
    var switchDefs = [
      ['Tactile 6mm', ['Black', 'Red', 'Blue', 'Green', 'Yellow', 'White'], ['Panel mount', 'PCB mount'], null],
      ['Tactile 12mm', ['Black', 'Red', 'Blue', 'Green', 'Yellow', 'White'], ['Panel mount', 'PCB mount'], null],
      ['Slide SPDT', ['Black', 'White', 'Red'], ['PCB mount'], [['1', 'COM', 'signal', 'Common pole', 66, 100], ['2', 'NO', 'signal', 'Normally open', 80, 100], ['3', 'NC', 'signal', 'Normally closed', 94, 100]]],
      ['DIP 4-way', ['Red', 'Black'], ['PCB mount'], 'dip4'],
      ['DIP 8-way', ['Red', 'Black'], ['PCB mount'], 'dip8'],
      ['Toggle SPST', ['Black'], ['Panel mount', 'PCB mount'], [['1', 'Terminal 1', 'signal', 'Switch terminal 1', 68, 130], ['2', 'Terminal 2', 'signal', 'Switch terminal 2', 88, 130]]],
      ['Toggle DPDT', ['Black'], ['Panel mount', 'PCB mount'], [['1A', 'Pole A1', 'signal', 'Pole A terminal 1', 52, 130], ['2A', 'Pole A2', 'signal', 'Pole A terminal 2', 72, 130], ['3A', 'Pole A3', 'signal', 'Pole A common', 92, 130], ['1B', 'Pole B1', 'signal', 'Pole B terminal 1', 52, 143], ['2B', 'Pole B2', 'signal', 'Pole B terminal 2', 72, 143], ['3B', 'Pole B3', 'signal', 'Pole B common', 92, 143]]],
      ['Rotary selector', ['Black', 'Red', 'Blue', 'Green', 'Yellow', 'White'], ['Panel mount', 'PCB mount'], [['COM', 'COM', 'signal', 'Common pole', 54, 128], ['1', 'Position 1', 'signal', 'Switched contact 1', 74, 128], ['2', 'Position 2', 'signal', 'Switched contact 2', 94, 128]]]
    ];
    switchDefs.forEach(function (sd) {
      sd[1].forEach(function (col) {
        sd[2].forEach(function (mt) {
          var e = famEntry('pushbutton', 'switch-' + L.slugify(sd[0]) + '-' + col.toLowerCase() + '-' + mt.split(' ')[0].toLowerCase(),
            sd[0] + ' Switch ' + col + ' ' + mt, 'Passive Components',
            [['Type', sd[0]], ['Cap color', col], ['Mounting', mt]], {});
          if (sd[3] === 'dip4' || sd[3] === 'dip8') {
            var nw = sd[3] === 'dip8' ? 8 : 4, dp = [];
            for (var i2 = 0; i2 < nw; i2++) {
              var sxc = Math.round((156 - (16 + nw * 12)) / 2 + 12.5 + i2 * 12);
              dp.push(P([String(i2 + 1) + 'A', 'SW' + (i2 + 1) + ' in', 'signal', 'Switch ' + (i2 + 1) + ' terminal A (bottom)', sxc, 83]));
              dp.push(P([String(i2 + 1) + 'B', 'SW' + (i2 + 1) + ' out', 'signal', 'Switch ' + (i2 + 1) + ' terminal B (top)', sxc, 42]));
            }
            e.pins = dp;
          } else if (sd[3]) {
            e.pins = sd[3].map(function (a) { return P(a); });
          }
          e.sim = Object.assign({}, e.sim, { w: 156, h: /toggle/i.test(sd[0]) ? 150 : 136 }); // art canvas (was inheriting pushbutton 120x80, pins off-canvas)
          if (/slide/i.test(sd[0])) e.pins = e.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, [69, 82, 95][pi], 93]); });
          else if (/rotary/i.test(sd[0])) e.pins = e.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, [55, 75, 95][pi], 110]); });
          else if (/toggle/i.test(sd[0])) e.pins = e.pins.map(function (pp, pi) { var tg = /dpdt/i.test(sd[0]) ? [[56, 112], [76, 112], [96, 112], [56, 132], [76, 132], [96, 132]][pi] : [[72, 117], [92, 117]][pi]; return P([pp.id, pp.name, pp.type, pp.desc, tg[0], tg[1]]); });
          out.push(e);
        });
      });
    });

    /* MCU board variants: 20 boards × package(3) × header(2) × flash(2 codes) = 240 — templates rotate core boards */
    var boardNames = ['Arduino Uno R4 WiFi', 'Arduino Uno R4 Minima', 'ESP32-S3 DevKitC-1', 'ESP32-C3 SuperMini', 'Seeed XIAO ESP32C3', 'Pico W (CYW43439)', 'Pico 2 (RP2350)', 'Teensy 4.0', 'Feather ESP32', 'Wemos D1 mini', 'NodeMCU v3 Lua', 'Adafruit Metro M4', 'SparkFun RedBoard', 'Arduino Mega 2560', 'Arduino Leonardo', 'Seeed XIAO RP2040', 'Wio Terminal', 'BBC micro:bit V2', 'ESP8266-01 adapter', 'ATmega328P bare DIP', 'RP2040 Zero'];
    /* Per-board pin overrides (inheritance audit): boards created from a platform template (ESP32/Pico/Uno)
       previously displayed that platform's pinout wholesale. Each named board now gets its OWN pin list. */
    var boardPinType = function (id) { return /^(GND|0V|5V|3V3|3V|VIN|VBUS|BAT|USB|NC|EN)$/.test(id) ? 'power' : 'digital'; };
    var colPins = function (e, west, east, opt) {
      /* opt.yr = [westY0f, westY1f, eastY0f, eastY1f] and opt.xin = [westXf, eastXf] as fractions of
         the TEMPLATE sim size, so variant dots land on the dedicated art's drawn pad ranges
         (batch 34 audit: Feather/XIAO/RP2040-Zero/C3/S3-variant spreads were 20–40px off-pad). */
      opt = opt || {};
      var W2 = e.sim.w, H2 = e.sim.h, arr = [];
      var wx = opt.xin ? Math.round(opt.xin[0] * W2) : 0, ex = opt.xin ? Math.round(opt.xin[1] * W2) : W2;
      var wy0 = opt.yr ? opt.yr[0] * H2 : 24, wy1 = opt.yr ? opt.yr[1] * H2 : H2 - 24;
      var ey0 = opt.yr ? opt.yr[2] * H2 : 24, ey1 = opt.yr ? opt.yr[3] * H2 : H2 - 24;
      west.forEach(function (id, i) { arr.push(P([id, id, boardPinType(id), id + ' pin', wx, Math.round(wy0 + i * (wy1 - wy0) / Math.max(1, west.length - 1))])); });
      east.forEach(function (id, i) { arr.push(P([id, id, boardPinType(id), id + ' pin', ex, Math.round(ey0 + i * (ey1 - ey0) / Math.max(1, east.length - 1))])); });
      return arr;
    };
    /* CU41/CU43: named boards get their TRUE template — never a rotated one. R4/Mega/Pico W pages
       previously displayed another board's specs/pins/datasheet wholesale via famEntry. */
    var boardTplFixed = {
      'Arduino Uno R4 WiFi': 'arduino-uno-r4-wifi', 'Arduino Uno R4 Minima': 'arduino-uno-r4-minima',
      'Arduino Mega 2560': 'arduino-mega-2560', 'Pico W (CYW43439)': 'pi-pico-w', 'Pico 2 (RP2350)': 'pi-pico-2',
      'NodeMCU v3 Lua': 'nodemcu-esp8266', 'Wemos D1 mini': 'nodemcu-esp8266', 'ESP8266-01 adapter': 'esp-01',
      'ESP32-S3 DevKitC-1': 'esp32-s3-devkitc', 'ESP32-C3 SuperMini': 'esp32-c3-supermini', 'Seeed XIAO ESP32C3': 'seeed-xiao-esp32c3', 'Feather ESP32': 'adafruit-feather-esp32', // S3/C3 variants previously inherited classic-ESP32 specs/datasheet/roles (retargeted to their true cores)
      'Seeed XIAO RP2040': 'seeed-xiao-rp2040', 'RP2040 Zero': 'waveshare-rp2040-zero', 'Teensy 4.0': 'teensy-40',
      'Adafruit Metro M4': 'adafruit-metro-m4', 'SparkFun RedBoard': 'arduino-uno', 'Arduino Leonardo': 'arduino-leonardo', 'ATmega328P bare DIP': 'board-atmega328p',
      'Wio Terminal': 'seeed-wio-terminal', 'BBC micro:bit V2': 'bbc-microbit' // was pi-pico: Pico specs/datasheet/roles on micro:bit pages; Wio/XIAO/Feather/Zero/Metro/Leo now own true cores (pins+specs+roles+rails)
    };
    boardNames.forEach(function (bn, bi) {
      var tpl = boardTplFixed[bn]; if (!tpl) return; // fail-closed: no rotated-template inheritance
      var fixedBoard = !!boardTplFixed[bn];
      (fixedBoard ? ['Dev board'] : ['Dev board', 'Module', 'DIP carrier']).forEach(function (k) {
        ['Headers soldered', 'Header kit'].forEach(function (hd) {
          var e = famEntry(tpl, 'board-' + L.slugify(bn) + '-' + L.slugify(k) + '-' + (hd === 'Headers soldered' ? 'soldered' : 'kit'),
            bn + ' — ' + k + ' (' + hd + ')', 'Microcontrollers',
            [['Board', bn], ['Form factor', k], ['Headers', hd], ['Template platform', bySlug[tpl].name]], {});
          if (bn === 'BBC micro:bit V2') { e.sim = Object.assign({}, e.sim, { w: 210, h: 170 }); var mbIds = ['P0','P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11','P12','P13','P14','P15','P16','P19','P20','3V','0V']; var mbX = [16,25,34,43,52,61,70,78,87,96,105,114,123,132,140,149,158,167,176,185,194]; e.pins = mbIds.map(function (id, i) { return P([id, id, boardPinType(id), id + ' edge-connector pin', mbX[i], 158]); }); /* drawn finger centres 16.4+i*8.86, holes y=158 (was uniform fraction spread at y166, up to 11.6px off) */ e.summary = 'BBC micro:bit V2 (nRF52833): 5×5 LED matrix, accelerometer, compass and Bluetooth. All user I/O is on the bottom edge connector: P0–P16, P19, P20, 3V and 0V.'; e.voltage = '3V · USB or 2×AAA pack'; }
          /* Wio/XIAO-C3/Feather/Zero/Metro/Leonardo pins+specs now come from their own cores (seeed-wio-terminal etc.) */
          if (bn === 'ESP32-C3 SuperMini') { e.sim = Object.assign({}, e.sim, { w: 120, h: 176 }); e.summary = 'ESP32-C3 SuperMini keychain board: single-core RISC-V ESP32-C3 with Wi-Fi + BLE 5.0 over 16 castellated pads (GPIO0–GPIO10, GPIO20/21 UART + power).'; e.voltage = '3.3V logic — NOT 5V tolerant'; } // pins inherited from corrected C3 core (16 pads)
          /* XIAO ESP32C3 pins/specs from seeed-xiao-esp32c3 core */
          if (bn === 'Seeed XIAO RP2040') { e.sim = Object.assign({}, e.sim, { w: 170, h: 190 }); e.pins = colPins(e, ['TX','RX','SDA','SCL','D0','D1','D2'], ['D3','D4','D5','D6','D7','D8','D9'], { yr: [.25, .724, .25, .724], xin: [.024, .976] }); e.summary = 'Seeed XIAO RP2040: thumb-sized RP2040 board, 14 castellated pads (TX/RX, SDA/SCL, D0–D9) plus 5V/3V3/GND test pads. USB-C.'; e.voltage = '3.3V logic — NOT 5V tolerant'; }
          /* RP2040 Zero pins/specs from waveshare-rp2040-zero core */
          if (bn === 'ESP32-S3 DevKitC-1') { e.summary = 'ESP32-S3-DevKitC-1: official Espressif S3 board with dual Micro-USB (native USB on GPIO19/20, UART0 bridge on GPIO43/44) and 2×22 breakout headers of ESP32-S3 GPIOs.'; e.voltage = '3.3V logic — NOT 5V tolerant'; } // pins inherited from corrected S3 core (J1/J3 22-per-side)
          /* Feather ESP32 pins/specs from adafruit-feather-esp32 core */
          if (bn === 'Wemos D1 mini') { e.pins = colPins(e, ['TX','RX','A0','D0','D1','D2','D3','D4'], ['D5','D6','D7','D8','3V3','GND','5V','RST'], { yr: [.205, .803, .205, .803], xin: [.064, .942] }); e.summary = 'Wemos/Lolin D1 mini: ESP8266EX on a 16-pin mini board (TX, RX, A0, D0–D8, 5V/3V3/GND/RST). Micro-USB, CH340 USB-serial.'; e.voltage = '3.3V logic · 5V USB in'; } // pads x11/162, y52..204 at pitch 18 (was colPins defaults x=0/W, y24..230 — up to 25px off)
          /* Leonardo/Metro summaries now live on their own cores */
          if (bn === 'Adafruit Metro M4' || bn === 'SparkFun RedBoard' || bn === 'Arduino Leonardo') { var cp1 = {'NC':[9,78],'IOREF':[9,89],'RESET':[9,100],'3V3':[9,111],'5V':[9,122],'GND':[9,133],'GND2':[9,144],'VIN':[9,155],'A0':[9,174],'A1':[9,185],'A2':[9,196],'A3':[9,207],'A4':[9,218],'A5':[9,229],'SCL':[192,52],'SDA':[192,63],'AREF':[192,74],'GND3':[192,85],'D13':[192,96],'D12':[192,107],'D11':[192,118],'D10':[192,129],'D9':[192,140],'D8':[192,151],'D7':[192,170],'D6':[192,181],'D5':[192,192],'D4':[192,203],'D3':[192,214],'D2':[192,225],'D1':[192,236],'D0':[192,247]}; e.pins = e.pins.map(function (p) { var q = cp1[p.id]; return q ? P([p.id, p.name, p.type, p.desc, q[0], q[1]]) : p; }); } // clone-art pitch-11 header pads (west y72/168, east y46/164) — inherited Uno positions were up to 23px off-pad
          if (bn === 'ATmega328P bare DIP') e.summary = 'ATmega328P in PDIP-28 DIP form - the bare Uno MCU, not a board: RESET (pin 1), RXD/TXD, XTAL1/XTAL2 crystal pins, ADC0–ADC5 (ADC6/ADC7 exist only on TQFP/QFN parts) and PB0–PB5 SPI/PWM pins. Needs an external 16 MHz crystal, reset circuit and 5V supply.';
          out.push(e);
        });
      });
    });

    /* Sensor module variants: per-name interface allow-lists (the blanket 5-interface × 3-supply product
       of every sensor created ~345 pages claiming buses their pins don't implement — pruned CU batch 17). */
    var sensorNames = ['DHT11 module', 'AM2320 sensor', 'SHT31 humidity', 'BMP280 pressure', 'BME680 gas', 'CCS811 air quality', 'PMS5003 dust', 'MH-Z19 CO₂', 'DS18B20 probe', 'MAX31855 thermocouple', 'VL53L0X ToF', 'TFmini-S LiDAR', 'JSN-SR04T ultrasonic', 'MAX30102 heart-rate', 'TCS34725 color', 'PIR AM312 mini', 'Flame sensor', 'Rain board FC-37', 'Hall A3144 module', 'Vibration SW-420', 'Tilt switch module', 'Flex sensor 2.2"', 'Piezo knock sensor', 'MQ-135 air quality', 'MQ-7 CO sensor', 'Ultrasonic HC-SR05 waterproof', 'GPS NEO-M9N', 'RFID RC522 Mini', 'Heart pulse KY-039', 'Heartbeat MAX30100'];
    /* CU5: named sensors get their true core template (JSN-SR04T/VL53/TFmini previously inherited DHT22/BME280 pins+sim) */
    var sensorTplFixed = {
      'VL53L0X ToF': 'vl53l0x', 'TFmini-S LiDAR': 'tfmini-s', 'JSN-SR04T ultrasonic': 'hc-sr04', 'Ultrasonic HC-SR05 waterproof': 'hc-sr04',
      'MAX30102 heart-rate': 'max30102', 'Heartbeat MAX30100': 'max30102', 'Heart pulse KY-039': 'ky-039-pulse', 'TCS34725 color': 'tcs34725',
      'CCS811 air quality': 'ccs811', 'PMS5003 dust': 'pms5003', 'MH-Z19 CO₂': 'mh-z19b',
      'BME680 gas': 'bme280', 'BMP280 pressure': 'bme280', 'SHT31 humidity': 'bme280', 'DHT11 module': 'dht11',
      'Flame sensor': 'flame-sensor', 'DS18B20 probe': 'ds18b20-waterproof', 'Vibration SW-420': 'sw-420-vibration',
      'Rain board FC-37': 'fc-37-rain', 'MQ-135 air quality': 'mq-2', 'MQ-7 CO sensor': 'mq-2',
      'GPS NEO-M9N': 'gps-neo6m', 'RFID RC522 Mini': 'rfid-rc522', 'PIR AM312 mini': 'pir-hc-sr501',
      'AM2320 sensor': 'dht11', 'Hall A3144 module': 'a3144-hall', 'Flex sensor 2.2"': 'flex-2p2',
      'Piezo knock sensor': 'piezo-disc', 'Tilt switch module': 'sw-420-vibration', 'MAX31855 thermocouple': 'max31855'
    };
    var sensorIfaceFixed = {
      'DHT11 module': ['Digital'], 'AM2320 sensor': ['I2C'], 'SHT31 humidity': ['I2C'], 'BMP280 pressure': ['I2C', 'SPI'],
      'BME680 gas': ['I2C', 'SPI'], 'CCS811 air quality': ['I2C', 'SPI'], 'PMS5003 dust': ['UART'], 'MH-Z19 CO₂': ['UART'],
      'DS18B20 probe': ['Digital'], 'MAX31855 thermocouple': ['SPI'], 'VL53L0X ToF': ['I2C'], 'TFmini-S LiDAR': ['UART', 'I2C'],
      'JSN-SR04T ultrasonic': ['UART', 'Digital'], 'MAX30102 heart-rate': ['I2C'], 'TCS34725 color': ['I2C'],
      'PIR AM312 mini': ['Digital'], 'Flame sensor': ['Analog', 'Digital'], 'Rain board FC-37': ['Analog', 'Digital'],
      'Hall A3144 module': ['Digital', 'Analog'], 'Vibration SW-420': ['Digital'], 'Tilt switch module': ['Digital', 'Analog'],
      'Flex sensor 2.2"': ['Analog'], 'Piezo knock sensor': ['Analog'], 'MQ-135 air quality': ['Analog', 'Digital'],
      'MQ-7 CO sensor': ['Analog', 'Digital'], 'Ultrasonic HC-SR05 waterproof': ['UART', 'Digital'], 'GPS NEO-M9N': ['UART'],
      'RFID RC522 Mini': ['SPI'], 'Heart pulse KY-039': ['Analog'], 'Heartbeat MAX30100': ['I2C']
    };
    sensorNames.forEach(function (sn, si) {
      var tpl = sensorTplFixed[sn]; if (!tpl) return; // fail-closed: no rotated-template inheritance
      ['I2C', 'SPI', 'UART', 'Analog', 'Digital'].forEach(function (iface) {
        if (sensorIfaceFixed[sn] && sensorIfaceFixed[sn].indexOf(iface) < 0) return; // only interfaces this part really has
        ['3.3V', '5V', '3.3–5V'].forEach(function (vs) {
          var e = famEntry(tpl, 'sensor-module-' + L.slugify(sn) + '-' + iface.toLowerCase() + '-' + L.slugify(vs),
            sn + ' (' + iface + ', ' + vs + ')', 'Sensors',
            [['Module', sn], ['Interface', iface], ['Supply', vs]], {});
          if (sn === 'Hall A3144 module') e.pins = [['VCC','VCC','power','Module 3.3-5 V supply',30,88],['GND','GND','power','Ground',52,88],['DO','DO','digital','LM393 comparator output (active-LOW)',74,88],['AO','AO','analog-out','A3144 raw analogue output',96,88]].map(function (a) { return P(a); }); // KY-024 module form, not the bare TO-92S pinout
          if (sn === 'AM2320 sensor') { e.pins = [['VCC','VCC','power','3.3-5 V supply'],['GND','GND','power','Ground'],['SCL','SCL','i2c','I2C clock (0x5C)'],['SDA','SDA','i2c','I2C data']].map(function (a, i) { return P([a[0], a[1], a[2], a[3], [44, 60, 76, 92][i], 165]); }); e.summary = 'AM2320 humidity/temperature sensor — a true I2C part (address 0x5C, capacitive polymer), not a DHT-style 1-Wire device.'; } // blades x36..74 mid-blade y66 (= DHT11 positions; was .25-.75 fractions, up to 18px off)
          if (sn === 'PIR AM312 mini') { e.pins = e.pins.map(function (p, i) { return P([p.id, p.name, p.type, p.desc, [36, 52, 68][i], 74]); }); } // AM312 header centres x36/52/68 (was HC-SR501 pos 51/59/68: VCC dot landed on OUT pin)
          if (sn === 'JSN-SR04T ultrasonic' || sn === 'Ultrasonic HC-SR05 waterproof') { var jDig = iface === 'Digital'; e.pins = (jDig ? [['VCC','VCC','power','5 V supply'],['TRIG','TRIG','digital','Trigger pulse input ≥10 µs (pulse mode)'],['ECHO','ECHO','digital','Echo pulse output — width ∝ distance'],['GND','GND','power','Ground']] : [['VCC','VCC','power','5 V supply'],['TX','TX','uart','UART distance output (9600 baud, mm)'],['RX','RX','uart','UART trigger input / mode'],['GND','GND','power','Ground']]).map(function (a, i) { return P([a[0], a[1], a[2], a[3], Math.round(e.sim.w * [0.665, 0.735, 0.803, 0.873][i]), e.sim.h - 8]); }); e.summary = jDig ? 'JSN-SR04T-class waterproof ultrasonic sensor: separate sealed probe + control board. Pulse mode (VCC/TRIG/ECHO/GND): ≥10 µs TRIG pulse, ECHO width ∝ distance. Jumpers also select UART mode.' : 'JSN-SR04T-class waterproof ultrasonic sensor: separate sealed probe + control board. UART mode (VCC/TX/RX/GND, 9600 baud) or pulse mode — not an HC-SR04 board.'; }
          if (sn === 'Tilt switch module') { e.pins = [['VCC','VCC','power','3.3-5 V supply',5,31],['GND','GND','power','Ground',5,44],['AO','AO','analog-out','Ball-switch contact output',5,56],['DO','DO','digital','Comparator output — sustained level while tilted',5,69]].map(function (a) { return P(a); }); e.summary = 'Tilt switch module (KY-020 class, SW-520D ball switch + LM393): DO is a sustained level for as long as the module is tilted past the ball-contact angle — not momentary shake pulses like the SW-420.'; }
          if (sn === 'GPS NEO-M9N') { e.pins = [['VCC','VCC','power','3.3-5 V supply',57,181],['RX','RX','uart','GPS RX (38400 baud default)',82,181],['TX','TX','uart','GPS TX NMEA out',107,181],['PPS','PPS','digital','1PPS timing pulse',158,181],['GND','GND','power','Ground',133,181]].map(function (a) { return P(a); }); e.summary = 'GY-NEO-M9N multi-GNSS breakout: u-blox NEO-M9N receiver, UART at 38400 baud (changeable), PPS timing pin, ceramic patch antenna. 9600-baud NEO-6M settings do not apply.'; } // drawn pads x57/82/107/133 sim (art hdr centres 45/65/85/105 of 150 wide); PPS has no drawn pad yet (kept off the TX pad)
          if (sn === 'BME680 gas') { e.pins = [['VCC','VCC','power','3.3-5 V supply via regulator',24,108],['GND','GND','power','Ground',36,108],['SCL','SCL','i2c','I2C clock (0x76/0x77)',49,108],['SDA','SDA','i2c','I2C data',61,108],['CS','CS','spi','SPI chip select (SPI mode)',74,108],['SDO','SDO','spi','SPI data out / I2C address select',86,108]].map(function (a) { return P(a); }); } // bottom castellated row (= core bme680); was west column x=0, up to 131px off the drawn pads
          out.push(e);
        });
      });
    });

    /* Actuator/display module variants: explicit templates only (fail-closed, batch 17) */
    var actNames = ['MG996R servo', 'SG90 360° continuous servo', 'WS2811 strip 5m', 'TM1637 4-digit display', 'MAX7219 dot matrix', 'ST7735 1.8" TFT', 'ILI9341 2.8" TFT touch', 'SSD1309 OLED 128×64', 'SH1106 OLED', '16×2 LCD parallel (HD44780)', '20×4 LCD I2C', '28BYJ-48 + ULN2003 kit', 'L293D module', 'TB6612FNG driver', '5V solenoid JF-0530', 'Vibration coin motor'];
    /* Explicit templates (CU batch7: rotation gave SG90-360 OLED pins, TM1637 buzzer pins, etc.) */
    var actTplFixed = {
      'MG996R servo': 'mg996r', 'SG90 360° continuous servo': 'sg90-servo', 'WS2811 strip 5m': 'ws2812b',
      'TM1637 4-digit display': 'tm1637', 'MAX7219 dot matrix': 'max7219',
      'ST7735 1.8" TFT': 'oled-ssd1306', 'ILI9341 2.8" TFT touch': 'ili9341-tft', // ILI9341 repointed to its true core (was SSD1306 OLED template: wrong datasheet/specs)
      'SSD1309 OLED 128×64': 'oled-ssd1306', 'SH1106 OLED': 'oled-ssd1306',
      '16×2 LCD parallel (HD44780)': 'lcd-16x2', '20×4 LCD I2C': 'lcd-16x2',
      '28BYJ-48 + ULN2003 kit': 'stepper-28byj48', 'L293D module': 'l293d',
      'TB6612FNG driver': 'tb6612fng', '5V solenoid JF-0530': 'dc-motor', 'Vibration coin motor': 'dc-motor'
    };
    actNames.forEach(function (an, ai) {
      var tpl = actTplFixed[an]; if (!tpl) return; // fail-closed: no rotated-template inheritance
      ['Standard', 'High-torque', 'Low-voltage'].forEach(function (v) {
        if (/WS2811 strip/.test(an) && v !== 'Standard') return; // servo adjectives on a strip are meaningless (CU LED audit)
        var ea = famEntry(tpl, 'actuator-module-' + L.slugify(an) + '-' + v.toLowerCase().replace('-', ''),
          an + ' — ' + v, 'Actuators & Displays',
          [['Module', an], ['Variant', v]], {});
        if (/WS2811 strip/.test(an)) {
          ea.sim = Object.assign({}, ea.sim, { w: 240, h: 90 }); ea.pins = [['5V','+5V','power','Strip input +5 V',34,60],['DIN','DIN','digital','Data in (400 kbps default)',34,45],['GND','GND','power','Ground',34,30]].map(function (a) { return P(a); }); // west-end pads on the 240x90 strip canvas (was inherited square 148 sim, x2.67 distortion)
          ea.familySlug = null; ea.datasheet = { label: 'WS2811 datasheet search', url: dk('WS2811 datasheet'), status: null, verified: null };
          ea.summary = 'WS2811 addressable RGB strip 5 m (external driver per pixel, 400 kbps default). Cut every pixel.';
          ea.voltage = '5V · 400 kbps';
          ea.specs = [['Module', an], ['Chip', 'WS2811 (external driver per pixel)'], ['Rate', '400 kbps default (800 kHz mode available)'], ['Supply', '5V'], ['Cut', 'Every pixel']];
        }
        if (/ST7735/.test(an)) { ea.sim = Object.assign({}, ea.sim, { w: 150, h: 235 }); ea.pins = [['VCC','VCC','power','3.3-5 V supply'],['GND','GND','power','Ground'],['CS','CS','spi','SPI chip select'],['RST','RST','digital','Reset'],['DC','DC','digital','Data/command'],['SDA','SDA','spi','SPI MOSI data'],['SCK','SCK','spi','SPI clock'],['LED','LED','power','Backlight enable']] /* real 1.8in module order W-E (was reversed, matching wrong silk) */.map(function (a, i) { return P([a[0], a[1], a[2], a[3], Math.round(ea.sim.w * (22 + i * 14) / 150), 7]); }); ea.familySlug = null; ea.aliases = ea.aliases.filter(function (a) { return !/oled|ssd1306|128x64/i.test(a); }).concat(['st7735']); ea.summary = '1.8 inch TFT colour LCD (ST7735, 128x160, SPI) — compact display for mini dashboards and handhelds.'; ea.voltage = '3.3V logic · SPI'; ea.datasheet = { label: 'ST7735 datasheet search', url: dk('ST7735 datasheet'), status: null, verified: null }; ea.specs = ea.specs.concat([['Controller', 'ST7735'], ['Resolution', '128×160'], ['Interface', 'SPI']]); } // own identity (was SSD1306 OLED template text/datasheet)
        if (/SSD1309|SH1106/.test(an)) { ea.sim = Object.assign({}, ea.sim, { w: 190, h: 154 }); ea.specs = ea.specs.concat([['Controller', /SH1106/.test(an) ? 'SH1106' : 'SSD1309'], ['Resolution', '128×64']]); } // wide 1.3in/2.42in form (was inherited square 190x190 SSD1306 specs)
        if (/ILI9341/.test(an)) ea.pins = [['VCC','VCC','power','3.3 V supply'],['GND','GND','power','Ground'],['CS','CS','spi','Display SPI CS'],['RST','RST','digital','Reset'],['DC','DC','digital','Data/command'],['MOSI','MOSI','spi','Display MOSI'],['SCK','SCK','spi','Display SCK'],['LED','LED','power','Backlight'],['MISO','MISO','spi','Display MISO'],['T_CLK','T_CLK','spi','Touch SCK'],['T_CS','T_CS','spi','Touch CS'],['T_DI','T_DI','spi','Touch MOSI'],['T_DO','T_DO','spi','Touch MISO'],['PEN','PEN','digital','Touch interrupt']].map(function (a, i) { return P([a[0], a[1], a[2], a[3], 11, Math.round(13 + i * 6.9)]); });
        if (/LCD parallel/.test(an)) ea.pins = ['VSS','VDD','V0','RS','RW','E','D0','D1','D2','D3','D4','D5','D6','D7','A','K'].map(function (id, i2) { return P([id, id, id === 'VSS' || id === 'VDD' || id === 'A' || id === 'K' ? 'power' : 'digital', 'HD44780 parallel pin ' + id, 24 + i2 * 8, 4]); }); // fractions match the 16-pin top header art
        if (/solenoid|coin/i.test(an)) ea.pins = ea.pins.map(function (pp, pi) { var pos2 = /coin/i.test(an) ? (pi === 0 ? [123, 33] : [123, 57]) : (pi === 0 ? [4, 38] : [4, 52]); return P([pp.id, pp.id === 'M+' ? '+' : pp.id === 'M-' ? '−' : pp.name, pp.type, pp.desc, pos2[0], pos2[1]]); }); // coil terminals are +/− (coin leads exit east; solenoid wires exit west tips)
        if (/L293D module/.test(an)) ea.pins = [['EN1','EN1','pwm','Enable motor A (jumper/PWM)',30,166],['IN1','IN1','digital','Input 1',48,166],['IN2','IN2','digital','Input 2',66,166],['IN3','IN3','digital','Input 3',84,166],['IN4','IN4','digital','Input 4',102,166],['EN2','EN2','pwm','Enable motor B',120,166],['VCC','VCC','power','Logic 5 V',138,166],['GND','GND','power','Ground',156,166],['M1A','M1A','power','Motor A out 1',18,32],['M1B','M1B','power','Motor A out 2',18,48],['M2A','M2A','power','Motor B out 1',172,32],['M2B','M2B','power','Motor B out 2',172,48]].map(function (a) { return P(a); });
        if (/MAX7219 dot matrix/.test(an)) { ea.sim = Object.assign({}, ea.sim, { w: 156, h: 156 }); ea.pins = ea.pins.map(function (pp, pi) { var mp = [[7, 41], [7, 59], [7, 77], [7, 95], [7, 113], [150, 41]][pi]; return mp ? P([pp.id, pp.name, pp.type, pp.desc, mp[0], mp[1]]) : pp; }); } // matrix header pads (see display generator)
        out.push(ea);
      });
    });

    /* ---- Permutation expansion v2 (Wave 6) ---- */
    // E96 precision resistors: 96 mantissas x 4 decades x 2 pkg x 2 power = 1536
    var e96Vals = [], seen96 = {};
    for (var k96 = 0; k96 < 96; k96++) {
      var m96 = Math.round(Math.pow(10, k96 / 96) * 100);
      [-1, 0, 1, 2].forEach(function (d) { var v96 = m96 * Math.pow(10, d); if (!seen96[v96]) { seen96[v96] = 1; e96Vals.push(v96); } });
    }
    e96Vals.forEach(function (ohms) {
      ['0603 SMD', '0805 SMD'].forEach(function (k) {
        ['100mW', '125mW'].forEach(function (pw) {
          var e96 = famEntry('resistor', 'resistor-e96-' + L.slugify(L.fmtOhms(ohms)) + '-1pct-' + L.slugify(k) + '-' + pw.toLowerCase(),
            'Resistor E96 ' + L.fmtOhms(ohms) + ' 1% ' + pw + ' ' + k, 'Passive Components',
            [['Resistance', L.fmtOhms(ohms)], ['Tolerance', '±1%'], ['Series', 'E96'], ['Power rating', pw], ['Package', k]], { ohms: ohms, tolPct: 1, power: pw, pkg: k });
          e96.pins = e96.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, pi ? 103 : 48, 40]); }); // SMD end terminations (art centres 69.5/150.5 of 220 -> sim 48/103); was axial tips 10/140 floating off-chip
          out.push(e96);
        });
      });
    });
    // Metal-oxide power resistors: E12 x 5 decades (120) x 2 pkg x 2 power = 480
    var moxVals = L.mantissaValues(L.E12, [1, 2, 3, 4, 5]);
    moxVals.forEach(function (ohms) {
      ['Metal oxide axial', 'Ceramic power'].forEach(function (k) {
        ['2W', '5W'].forEach(function (pw) {
          var eM = famEntry('resistor', 'power-resistor-' + L.slugify(L.fmtOhms(ohms)) + '-' + L.slugify(k) + '-' + pw.toLowerCase(),
            'Power Resistor ' + L.fmtOhms(ohms) + ' ' + pw + ' ' + k, 'Passive Components',
            [['Resistance', L.fmtOhms(ohms)], ['Power rating', pw], ['Body', k]], { ohms: ohms, tolPct: 5, power: pw, pkg: k });
          out.push(eM);
        });
      });
    });
    // Tantalum capacitors: E12 (<=470uF, 33) x WV(6) x case(4) = 792. NOTE: stripe = (+) anode (opposite electrolytic)
    var tantVals = [];
    /* Epsilon on the 470uF boundary: 47*10^-5 vs the 470e-6 literal differs by 1 ulp between
       Node and browser Math.pow, which silently dropped all 24x 470uF tantalums in-browser. */
    L.E12.forEach(function (m) { for (var et = -7; et <= -5; et++) { var fT = m * Math.pow(10, et); if (fT <= 470e-6 * 1.0000001) tantVals.push(fT); } });
    ['6.3V', '10V', '16V', '25V', '35V', '50V'].forEach(function (w) {
      ['Case A', 'Case B', 'Case C', 'Case D'].forEach(function (k) {
        tantVals.forEach(function (f) {
          var eT = famEntry('capacitor', 'tantalum-cap-' + L.slugify(L.fmtFarad(f)) + '-' + w.toLowerCase().replace('.', '') + '-' + L.slugify(k),
            'Tantalum Capacitor ' + L.fmtFarad(f) + ' ' + w + ' ' + k, 'Passive Components',
            [['Capacitance', L.fmtFarad(f)], ['Working voltage', w], ['Case', k], ['Polarity', 'Marked/stripe end = POSITIVE anode (opposite electrolytic!)']], { farad: f, wv: w, pkg: k }); eT.pins = eT.pins.map(function (pp, pi) { var tp = { 'Case A': [[34, 45], [103, 45]], 'Case B': [[30, 45], [107, 45]], 'Case C': [[25, 45], [113, 45]], 'Case D': [[21, 45], [118, 45]] }[k]; var tpp = tp[pi]; return P([pp.id, pp.name, pp.type, pp.desc, tpp[0], tpp[1]]); }); // + on the stripe, − on far termination, per case
          out.push(eT);
        });
      });
    });
    // Logic ICs: per-chip TI-verified pin maps (CU opamp/logic audit) — generic "Pin N" replaced by real functions
    var LOGIC_MAPS = {
      L1: ['1A','1B','1Y','2A','2B','2Y','GND','3Y','3A','3B','4Y','4A','4B','VCC'],
      L2: ['1Y','1A','1B','2Y','2A','2B','GND','3A','3B','3Y','4A','4B','4Y','VCC'],
      L3: ['1A','1Y','2A','2Y','3A','3Y','GND','4Y','4A','5Y','5A','6Y','6A','VCC'],
      L4: ['1A','1B','NC','1C','1D','1Y','GND','2Y','2A','2B','NC','2C','2D','VCC'],
      L5: ['1CLR','1D','1CLK','1PRE','1Q',"1Q'",'GND',"2Q'",'2Q','2PRE','2CLK','2D','2CLR','VCC'],
      L6: ['1OE','1A','1Y','2OE','2A','2Y','GND','3Y','3A','3OE','4Y','4A','4OE','VCC'],
      L7: ['A','B','QA','QB','QC','QD','GND','CLK','CLR','QE','QF','QG','QH','VCC'],
      L9: ['1G','1A','1B','1Y0','1Y1','1Y2','1Y3','GND','2Y3','2Y2','2Y1','2Y0','2B','2A','2G','VCC'],
      L10: ['DIR','A1','A2','A3','A4','A5','A6','A7','A8','GND','B8','B7','B6','B5','B4','B3','B2','B1','OE','VCC'],
      L11: ['D3','D2','D1','D0','Y','W','OE','GND','C','B','A','D7','D6','D5','D4','VCC'],
      L12: ['CLR','1Q','1D','2D','2Q','3Q','3D','4D','4Q','GND','CLK','5Q','5D','6D','6Q','7Q','7D','8D','8Q','VCC'],
      L13: ['Q12','Q6','Q5','Q7','Q4','Q3','Q2','GND','Q1','CP','MR','Q9','Q8','Q10','Q11','VCC'],
      L14: ['1A','1B','OUT1','OUT2','2A','2B','VSS','3A','3B','OUT3','OUT4','4A','4B','VDD'],
      L15: ['A-IN','A-OUT','B-OUT','B-IN','CTRL-B','CTRL-C','VSS','C-IN','C-OUT','D-OUT','D-IN','CTRL-D','CTRL-A','VDD']
    };
    [['74HC00', 'Quad 2-input NAND', 'L1'], ['74HC02', 'Quad NOR', 'L2'], ['74HC04', 'Hex inverter', 'L3'], ['74HC08', 'Quad AND', 'L1'], ['74HC20', 'Dual 4-input NAND', 'L4'], ['74HC32', 'Quad OR', 'L1'], ['74HC74', 'Dual D flip-flop', 'L5'], ['74HC86', 'Quad XOR', 'L1'], ['74HC125', 'Quad tri-state buffer', 'L6'], ['74HC139', 'Dual 2-to-4 decoder', 'L9'], ['74HC164', '8-bit SIPO shift register', 'L7'], ['74HC165', '8-bit PISO shift register', 'CORE165'], ['74HC245', 'Octal bus transceiver', 'L10'], ['74HC251', '8-input multiplexer', 'L11'], ['74HC273', 'Octal D flip-flop', 'L12'], ['74HC4040', '12-bit ripple counter', 'L13'], ['74HCT00', 'TTL-level NAND', 'L1'], ['74LS00', 'LS TTL NAND', 'L1'], ['CD4011', 'CMOS quad NAND', 'L14'], ['CD4066', 'Quad bilateral switch', 'L15']].forEach(function (chip) {
      var mapNames = chip[2] === 'CORE165' ? null : LOGIC_MAPS[chip[2]];
      var nP2 = chip[2] === 'CORE165' ? 16 : mapNames.length;
      var voltLbl = chip[0].indexOf('HCT') === 0 ? '4.5\u20135.5V supply ONLY' : chip[0].indexOf('LS') === 4 ? '5V supply' : chip[0].indexOf('CD4') === 0 ? '3\u201318V supply' : '2\u20136V supply';
      var pkgs = (chip[0] === '74LS00' || chip[0] === '74HC4040') ? ['DIP', 'SOIC'] : ['DIP', 'SOIC', 'TSSOP'];
      pkgs.forEach(function (k) {
        ['Commercial', 'Industrial'].forEach(function (gr) {
          var tplL = chip[2] === 'CORE165' ? '74hc165' : 'ne555';
          var eL = famEntry(tplL, 'logic-ic-' + chip[0].toLowerCase() + '-' + k.toLowerCase() + '-' + gr.toLowerCase(),
            chip[0] + ' — ' + chip[1] + ' (' + k + ', ' + gr + ')', 'Passive Components',
            [['Device', chip[0]], ['Function', chip[1]], ['Pins', nP2], ['Package', k], ['Grade', gr]], {});
          var pxL = /SOIC/.test(k) ? [37, 113] : /TSSOP/.test(k) ? [41, 109] : nP2 >= 20 ? [49, 101] : nP2 >= 16 ? [44, 107] : [39, 111]; // drawn icChip lead centres on the 150-wide sim (was fx 0/1 at canvas edges, up to 44px off)
          if (mapNames) {
            var halfL = nP2 / 2, pinsL2 = [], simHL = 30 + halfL * 26, artHL = Math.max(126, 32 + halfL * 16);
            for (var pi2 = 0; pi2 < halfL; pi2++) {
              var leftName = mapNames[pi2], rightName = mapNames[nP2 - 1 - pi2];
              var isPwrL = /^(GND|VCC|VDD|VSS)$/.test(leftName), isPwrR = /^(GND|VCC|VDD|VSS)$/.test(rightName);
              pinsL2.push({ id: String(pi2 + 1), name: leftName, type: isPwrL ? 'power' : 'digital', desc: leftName === 'NC' ? 'No connect' : 'Pin ' + (pi2 + 1) + ' \u2014 ' + leftName, pos: [pxL[0], Math.round((18 + (pi2 + 0.5) * (artHL - 36) / halfL) / artHL * simHL)] });
              pinsL2.push({ id: String(nP2 - pi2), name: rightName, type: isPwrR ? 'power' : 'digital', desc: rightName === 'NC' ? 'No connect' : 'Pin ' + (nP2 - pi2) + ' \u2014 ' + rightName, pos: [pxL[1], Math.round((18 + (pi2 + 0.5) * (artHL - 36) / halfL) / artHL * simHL)] });
            }
            pinsL2.sort(function (a, b) { return (+a.id) - (+b.id); });
            eL.pins = pinsL2;
          } else { // CORE165: remap inherited 74HC165 pins onto the resized 150-wide sim at drawn lead rows
            var half6 = eL.pins.length / 2, simH6 = 30 + half6 * 26, artH6 = Math.max(126, 32 + half6 * 16);
            eL.pins = eL.pins.map(function (pp, i2) { var left6 = pp.pos && pp.pos[0] < 85; var row6 = left6 ? i2 : eL.pins.length - 1 - i2; return P([pp.id, pp.name, pp.type, pp.desc, left6 ? pxL[0] : pxL[1], Math.round((18 + (row6 + 0.5) * (artH6 - 36) / half6) / artH6 * simH6)]); });
          }
          eL.voltage = voltLbl;
          eL.summary = chip[0] + ': ' + chip[1] + '. ' + voltLbl + '.';
          eL.datasheet = { label: chip[0] + ' datasheet search', url: dk(chip[0] + ' datasheet'), status: null, verified: null };
          eL.sim = { behavior: 'none', controls: [], w: 150, h: 30 + (nP2 / 2) * 26 };
          out.push(eL);
        });
      });
    });

    // Connectors: pin headers + JST-XH + USB with REAL pin loops, params, and non-resistor identity (CU connector audit)
    function connIdentity(e, summary, voltage, dkq) {
      e.summary = summary; e.voltage = voltage;
      e.aliases = (e.aliases || []).filter(function (a) { return a !== 'resistor' && a !== 'ohm'; });
      e.datasheet = { label: 'Connector datasheet search', url: dk(dkq), status: null, verified: null };
      return e;
    }
    [1, 2].forEach(function (rows) {
      for (var posN = 1; posN <= 12; posN++) {
        if (rows === 1 && posN === 1) continue; // 1x1 is a cut-to-length artifact, not a product (and has <2 pins)
        ['2.54mm', '2.00mm'].forEach(function (pitch) {
          ['Male', 'Female'].forEach(function (gen) {
            var pitchMm = pitch === '2.00mm' ? 2 : 2.54;
            var eC = famEntry('resistor', 'connector-header-' + rows + 'x' + posN + '-' + (pitch === '2.00mm' ? '200' : '254') + 'mm-' + gen.toLowerCase(),
              'Pin Header ' + rows + '×' + posN + ' ' + pitch + ' ' + gen, 'Passive Components',
              [['Positions', rows * posN + ' (' + rows + '×' + posN + ')'], ['Pitch', pitch], ['Gender', gen], ['Current', pitchMm === 2 ? '2 A/pin' : '3 A/pin']],
              { rows: rows, pos: posN, pitchMm: pitchMm, gender: gen.toLowerCase() });
            var simPitch = pitchMm === 2 ? 8.85 : 11.25, cpins = [];
            for (var rr = 0; rr < rows; rr++) for (var cc = 0; cc < posN; cc++) {
              var pn = rr * posN + cc + 1;
              cpins.push(P([String(pn), 'Pin ' + pn, 'signal', (pn === 1 ? (gen === 'Male' ? 'Square pin (pin 1 at chamfered wafer end)' : 'Socket (pin 1 at chamfered housing corner)') : (gen === 'Male' ? 'Gold square pin' : 'Socket contact')), Math.round(75 + (cc - (posN - 1) / 2) * simPitch), rows === 1 ? 40 : (rr === 0 ? 28 : 52)]));
            }
            eC.pins = cpins;
            eC.sim = { behavior: 'none', controls: [], w: 150, h: 80 };
            connIdentity(eC, 'Breakaway ' + pitch + ' pin header strip, ' + rows + 'x' + posN + ' ' + gen.toLowerCase() + ' — cut to length. Pin 1 at the chamfered end.', pitchMm === 2 ? '2 A/pin · 125 VAC' : '3 A/pin · 125 VAC', 'pin header ' + pitch + ' breakaway datasheet');
            out.push(eC);
          });
        });
      }
    });
    [2, 3, 4, 5, 6, 7, 8].forEach(function (np) {
      ['Plug', 'Top-entry receptacle', 'Side-entry receptacle'].forEach(function (v) {
        var eJ = famEntry('resistor', 'connector-jst-xh-' + np + 'p-' + v.toLowerCase().replace(/\s+/g, '-'),
          'JST-XH ' + np + '-pin ' + v + ' 2.50mm', 'Passive Components', [['Positions', np + 'p'], ['Pitch', '2.50mm'], ['Variant', v], ['Rating', '3 A · 250 VAC']],
          { np: np, variant: v });
        var jpins = [];
        for (var ji = 0; ji < np; ji++) jpins.push(P([String(ji + 1), 'Pin ' + (ji + 1), ji === 0 ? 'power' : 'signal', ji === 0 ? 'Pin 1 (red-wire side on plug)' : 'Position ' + (ji + 1), Math.round(75 + (ji - (np - 1) / 2) * 12), 40]));
        eJ.pins = jpins;
        eJ.sim = { behavior: 'none', controls: [], w: 150, h: 80 };
        connIdentity(eJ, 'JST-XH wire-to-board connector, ' + np + ' circuits, 2.50 mm pitch, friction lock. ' + v + '.', '3 A · 250 VAC', 'JST XH series datasheet');
        out.push(eJ);
      });
    });
    var usbPinSets = {
      'USB-A': [['VBUS','VBUS','power','+5 V',60], ['D-','D-','signal','USB data -',70], ['D+','D+','signal','USB data +',80], ['GND','GND','power','Ground',90]],
      'USB-B': [['VBUS','VBUS','power','+5 V',60], ['D-','D-','signal','USB data -',70], ['D+','D+','signal','USB data +',80], ['GND','GND','power','Ground',90]],
      'USB-C': [['VBUS','VBUS','power','5 V bus power',55], ['GND','GND','power','Ground',65], ['D+','D+','signal','USB 2.0 data +',75], ['D-','D-','signal','USB 2.0 data -',85], ['CC1','CC1','signal','Configuration channel 1',95], ['CC2','CC2','signal','Configuration channel 2',105]],
      'Micro-USB': [['VBUS','VBUS','power','+5 V',56], ['D-','D-','signal','USB data -',66], ['D+','D+','signal','USB data +',76], ['ID','ID','signal','ID (OTG sense)',86], ['GND','GND','power','Ground',96]],
      'Mini-USB': [['VBUS','VBUS','power','+5 V',56], ['D-','D-','signal','USB data -',66], ['D+','D+','signal','USB data +',76], ['ID','ID','signal','ID (OTG sense)',86], ['GND','GND','power','Ground',96]]
    };
    ['USB-A', 'USB-B', 'USB-C', 'Micro-USB', 'Mini-USB'].forEach(function (ty) {
      ['Panel mount', 'PCB SMD', 'Breakout'].forEach(function (mt) {
        ['Horizontal', 'Vertical'].forEach(function (ori) {
          var eU = famEntry('resistor', 'connector-' + ty.toLowerCase() + '-' + mt.split(' ')[0].toLowerCase() + '-' + ori.toLowerCase().slice(0, 4),
            ty + ' Connector ' + mt + ' ' + ori, 'Passive Components', [['Type', ty], ['Mounting', mt], ['Orientation', ori]], {});
          eU.pins = usbPinSets[ty].map(function (a) { return P([a[0], a[1], a[2], a[3], a[4], 40]); });
          eU.sim = { behavior: 'none', controls: [], w: 150, h: 80 };
          connIdentity(eU, ty + ' receptacle, ' + mt.toLowerCase() + ', ' + ori.toLowerCase() + ' orientation.', '5 V USB', ty + ' connector datasheet');
          out.push(eU);
        });
      });
    });

    // Relay variants: SPDT PCB sugar-cube modules only, by coil voltage (CU relay audit: DPDT/DIN/automotive
    // forms have different pins/art/ratings and must not inherit the 1ch module identity)
    ['3V', '5V', '12V', '24V'].forEach(function (cv) {
      var eR = famEntry('relay-1ch', 'relay-module-' + cv.toLowerCase() + '-spdt-pcb-sugar-cube',
        'Relay module ' + cv + ' coil SPDT', 'Power & Modules',
        [['Coil voltage', cv], ['Contacts', 'SPDT (Form C)'], ['Form', 'PCB sugar-cube module']], {});
      eR.specs = [['Coil voltage', cv], ['Contacts', 'SPDT · NO 10A/250VAC, NC 5A'], ['Form', 'PCB sugar-cube module'], ['Coil', cv + ' (71 mA at 5 V; scales with voltage)']];
      eR.familySlug = null;
      eR.summary = 'SPDT sugar-cube relay module with ' + cv + ' coil (Form C: COM/NO/NC), opto-isolated input, JD-VCC jumper.';
      eR.voltage = 'Coil ' + cv + ' · contacts 10A/250VAC (NO)';
      out.push(eR);
    });
    [[1, 'Li-ion', 3.7, 4.2], [2, 'Li-ion', 3.7, 4.2], [3, 'Li-ion', 3.7, 4.2], [4, 'Li-ion', 3.7, 4.2], [1, 'LiFePO4', 3.2, 3.65], [2, 'LiFePO4', 3.2, 3.65], [3, 'LiFePO4', 3.2, 3.65], [4, 'LiFePO4', 3.2, 3.65]].forEach(function (pk) {
      ['2000mAh', '2600mAh', '3400mAh'].forEach(function (cap) { // realistic 18650 capacities (5000mAh 1P does not exist)
        ['JST', 'XT30', 'Bare leads'].forEach(function (conn) {
          var connName = conn === 'JST' ? (pk[0] === 1 ? 'JST-PH' : 'JST-XH balance') : conn;
          var ep = famEntry('cell-18650', 'battery-pack-' + pk[0] + 's-' + pk[1].toLowerCase() + '-' + cap.toLowerCase() + '-' + L.slugify(conn),
            'Battery Pack ' + pk[0] + 'S ' + pk[1] + ' ' + cap + ' (' + conn + ')', 'Power & Modules',
            [['Configuration', pk[0] + 'S ' + pk[1]], ['Nominal voltage', (pk[0] * pk[2]).toFixed(1) + ' V'], ['Capacity', cap], ['Cell', '18650'], ['Parallel', '1P'], ['Connector', connName]],
            { vNom: pk[0] * pk[2] /* sim applies the 0.82 floor itself; pre-multiplying double-discounted packs (~0.67x nominal at 0%) */, vMax: pk[0] * pk[3] });
          // Pack terminals: BOTH output leads exit the same (east) end; + balance tap for >=2S. Never single-cell +/- at opposite ends.
          ep.pins = [P(['+', '+', 'power', 'Pack output + (east-end lead)', 182, 30]), P(['-', '−', 'power', 'Pack output − (east-end lead)', 182, 66])];
          if (pk[0] >= 2) ep.pins.push(P(['BAL', 'BAL', 'signal', 'Balance tap (JST-XH middle wire)', 182, 48]));
          out.push(ep);
        });
      });
    });
    /* Phone pouch batteries (BL-5C class): laminate pouch, top-edge gold strip contacts at the east end.
       Art branch battery-phone- in hardware-art.js (must pre-empt the cylinder fallthrough). */
    [['battery-phone-bl-5c', 'Nokia BL-5C Battery', 'BL-5C', '1020mAh', 1000, 'Phone batteries from the Nokia 3310 era; today the default 3.7V pouch test cell'],
     ['battery-phone-bl-5j', 'Nokia BL-5J Battery', 'BL-5J', '1320mAh', 1500, 'Slimmer Nokia pouch pack from the N-series era']].forEach(function (pb) {
      var epb = famEntry('cell-18650', pb[0], pb[1], 'Phones & Computers',
        [['Model', pb[2]], ['Chemistry', 'Li-ion pouch'], ['Nominal voltage', '3.7 V'], ['Capacity', pb[3]], ['Form', 'Pouch pack'], ['Terminals', 'Top-edge strip contacts (+ / − used here)'], ['Rechargeable', 'Yes']],
        { vNom: 3.7, vMax: 4.2 });
      epb.pins = [P(['+', '+', 'power', 'Cell + (top-edge gold contact)', 201, 36]), P(['-', '−', 'power', 'Cell − (top-edge gold contact)', 201, 68])];
      epb.sim = Object.assign({}, epb.sim, { w: 224, h: 104, controls: [
        { id: 'chargePct', label: 'Charge level', min: 0, max: 100, def: 80, unit: '%', step: 1 },
        { id: 'loadMa', label: 'Load', min: 0, max: pb[4], def: 150, unit: 'mA', step: 10 }], params: Object.assign({}, epb.sim.params, { chargePct: 80, loadMa: 150 }) });
      epb.aliases = epb.aliases.filter(function (a) { return a !== '18650' && a !== 'li-ion'; }).concat([pb[2].toLowerCase(), 'phone battery', 'pouch battery']);
      epb.familySlug = null;
      epb.datasheet = { label: 'Nokia ' + pb[2] + ' battery specification search', url: dk('Nokia ' + pb[2] + ' battery specifications'), status: null, verified: null };
      epb.summary = pb[1] + ': 3.7 V ' + pb[3] + ' lithium-ion pouch pack.';
      epb.lead = 'The **' + pb[2] + '** is a 3.7 V, ' + pb[3] + ' lithium-ion pouch battery — ' + pb[5].charAt(0).toLowerCase() + pb[5].slice(1) + '.';
      epb.voltage = '3.7V · ' + pb[3];
      out.push(epb);
    });
    /* Landmark phones 2000→today (verified spec tables): whole-device entries cloned from the ATX
       motherboard template, re-skinned to the gated phone-board behaviour (VBAT distinct-instance
       power). Specs are the phone's own; familySlug nulled so no motherboard specs leak in. */
    [
      ['phone-nokia-3310', 'Nokia 3310', '2000', 'TI MAD2WD1 (ARM7TDMI)', '128KB SRAM', '2MB NOR flash', '1.5in monochrome LCD, 84×48', 'Removable BMC-3 NiMH 900mAh / BLC-2 Li-ion 1000mAh', '2G GSM 900/1800', 'Proprietary Nokia charge jack (exact type unverified)', 'Nokia_3310', 'The best-selling phone of its era — Snake, composer ringtones, and legendary standby life.'],
      ['phone-motorola-razr-v3', 'Motorola RAZR V3', '2004', 'Motorola ARM7-class platform (exact chip unpublished)', 'Not separately published', '5.5MB internal', '2.2in TFT 176×220 + 96×80 external CSTN', 'Removable Li-ion 680mAh (BA700)', '2G GSM/GPRS/EDGE', 'mini-USB', 'Motorola_Razr', 'The clamshell that defined 2004 — 13.9mm thin when every rival was twice that.'],
      ['phone-nokia-n95', 'Nokia N95', '2007', 'TI OMAP2420 (dual ARM11, 332MHz)', '64MB', '160MB + microSD', '2.6in TFT 240×320', 'Removable BL-5F 950mAh', '2G + 3G HSDPA + Wi-Fi b/g', 'mini-USB + 3.5mm jack', 'Nokia_N95', 'The original superphone: GPS, 5MP Zeiss camera and HSDPA in one slider body.'],
      ['phone-iphone-2g', 'Apple iPhone (2G)', '2007', 'Samsung S5L8900', '128MB eDRAM (in-package)', '4/8/16GB flash', '3.5in LCD 320×480', 'Sealed 1400mAh, 3.7V', '2G GSM/GPRS/EDGE only', 'Apple 30-pin dock connector', 'IPhone_(1st_generation)', 'The original iPhone — glass slab, capacitive multitouch, no App Store yet.'],
      ['phone-htc-dream-g1', 'HTC Dream (T-Mobile G1)', '2008', 'Qualcomm MSM7201A 528MHz', '192MB', '256MB + microSD (to 16GB)', '3.2in TFT-LCD 320×480', 'Removable 1150mAh', '2G + 3G UMTS/HSPA', 'ExtUSB (mini-USB-compatible proprietary)', 'HTC_Dream', 'The first Android phone — slide-out QWERTY keyboard and a trackball.'],
      ['phone-iphone-4', 'Apple iPhone 4', '2010', 'Apple A4 (S5L8930)', '512MB LPDDR', '8/16/32GB flash', '3.5in IPS LCD 960×640 (Retina)', 'Sealed 1420mAh, 3.7V', '2G + 3G (GSM or CDMA variants)', 'Apple 30-pin dock connector', 'IPhone_4', 'Retina display and the antenna-band industrial design that defined a generation.'],
      ['phone-galaxy-s', 'Samsung Galaxy S (GT-I9000)', '2010', 'Samsung Exynos 3110 / Hummingbird S5PC110', '512MB', '8/16GB + microSDHC', '4.0in Super AMOLED 480×800', 'Removable 1500mAh', '2G + 3G HSPA', 'micro-USB 2.0', 'Samsung_Galaxy_S_(1st_generation)', 'Samsung’s first Galaxy S — the 1GHz Hummingbird humbled everything but the iPhone 4.'],
      ['phone-iphone-4s', 'Apple iPhone 4S', '2011', 'Apple A5 (S5L8940, 800MHz)', '512MB DDR2', '8/16/32/64GB flash', '3.5in IPS LCD 960×640 (Retina)', 'Sealed ~1430mAh, 3.7V', '2G + 3G world phone (no LTE)', 'Apple 30-pin dock connector', 'IPhone_4s', 'The last 30-pin iPhone — Siri’s debut and an 8MP camera.'],
      ['phone-iphone-5', 'Apple iPhone 5', '2012', 'Apple A6', '1GB LPDDR2-1066', '16/32/64GB flash', '4.0in IPS LCD 640×1136', 'Sealed 1440mAh', '2G + 3G + 4G LTE', 'Lightning (8-pin, introduced here)', 'IPhone_5', 'Lightning arrives, the 30-pin dock retires, and LTE comes to the iPhone.'],
      ['phone-galaxy-s-iii', 'Samsung Galaxy S III (GT-I9300)', '2012', 'Exynos 4 Quad 4412 (intl.) / Snapdragon S4 (US/LTE)', '1GB (2GB LTE versions)', '16/32/64GB + microSDXC', '4.8in HD Super AMOLED 720×1280', 'Removable 2100mAh', '2G + 3G (LTE on Snapdragon variants)', 'micro-USB 2.0', 'Samsung_Galaxy_S_III', 'The quad-core Exynos flagship that outsold the iPhone 4S in its launch quarter.'],
      ['phone-iphone-5s', 'Apple iPhone 5s', '2013', 'Apple A7', '1GB LPDDR3', '16/32/64GB flash', '4.0in IPS LCD 640×1136', 'Sealed 1560mAh', '2G + 3G + 4G LTE', 'Lightning', 'IPhone_5s', 'First 64-bit phone SoC and Touch ID — the A7 changed the performance race overnight.'],
      ['phone-galaxy-s4', 'Samsung Galaxy S4 (GT-I9500)', '2013', 'Exynos 5 Octa 5410 (intl.) / Snapdragon 600 (LTE)', '2GB LPDDR3', '16/32/64GB + microSDXC', '5.0in Super AMOLED 1080×1920', 'Removable 2600mAh', '2G + 3G (LTE on Snapdragon models)', 'micro-USB 2.0', 'Samsung_Galaxy_S4', 'The big-keynote Galaxy: air gestures, dual camera and a removable 2600mAh cell.'],
      ['phone-iphone-6', 'Apple iPhone 6', '2014', 'Apple A8', '1GB LPDDR3', '16/32/64/128GB flash', '4.7in IPS LCD 750×1334', 'Sealed 1810mAh', '2G + 3G + 4G LTE', 'Lightning', 'IPhone_6', 'The bigger iPhone — Apple finally chased the large-screen market.'],
      ['phone-galaxy-note-4', 'Samsung Galaxy Note 4', '2014', 'Exynos 7 Octa 5433 / Snapdragon 805', '3GB LPDDR3', '32GB + microSDXC', '5.7in Super AMOLED QHD 2560×1440', 'Removable 3220mAh', '2G + 3G + 4G LTE Cat 4/6', 'micro-USB 2.0 (MHL 3.0)', 'Galaxy_Note_4', 'QHD AMOLED and the Wacom S Pen made the Note the productivity phablet.'],
      ['phone-nexus-6', 'Google Nexus 6', '2014', 'Qualcomm Snapdragon 805', '3GB LPDDR3', '32/64GB flash', '5.96in QHD AMOLED PenTile 2560×1440', 'Sealed 3220mAh', '2G + 3G + 4G LTE', 'micro-USB', 'Nexus_6', 'Motorola-built Nexus phablet with front-firing speakers and the IMX214 camera.'],
      ['phone-iphone-7', 'Apple iPhone 7', '2016', 'Apple A10 Fusion', '2GB LPDDR4', '32/128/256GB flash', '4.7in IPS LCD 750×1334', 'Sealed 1960mAh', '2G + 3G + 4G LTE Advanced', 'Lightning (no 3.5mm jack)', 'IPhone_7', 'The jack-less iPhone — Lightning audio forced the wireless-headphone era.'],
      ['phone-galaxy-s7', 'Samsung Galaxy S7', '2016', 'Exynos 8890 (global) / Snapdragon 820 (US/CN)', '4GB LPDDR4', '32/64GB UFS 2.0 + microSD', '5.1in Super AMOLED 2560×1440', 'Sealed 3000mAh', '2G + 3G + 4G LTE', 'micro-USB 2.0', 'Samsung_Galaxy_S7', 'The refined Galaxy: IP68 sealing and a superb Dual Pixel camera.'],
      ['phone-pixel-1', 'Google Pixel (1st gen)', '2016', 'Qualcomm Snapdragon 821', '4GB LPDDR4', '32/128GB UFS 2.0', '5.0in FHD AMOLED 1920×1080', 'Sealed 2770mAh', '2G + 3G + 4G LTE', 'USB-C + 3.5mm jack', 'Pixel_(1st_generation)', 'Google’s first own-branded phone — unlimited Photos backup was the pitch.'],
      ['phone-iphone-x', 'Apple iPhone X', '2017', 'Apple A11 Bionic', '3GB LPDDR4X', '64/256GB flash', '5.85in Super Retina OLED 1125×2436', 'Sealed 2716mAh', '2G + 3G + 4G LTE Advanced', 'Lightning + Qi wireless charging debut', 'IPhone_X', 'Face ID, OLED and the notch — the template every phone copied next.'],
      ['phone-galaxy-s8', 'Samsung Galaxy S8', '2017', 'Exynos 8895 (global) / Snapdragon 835 (US/CA/CN)', '4GB LPDDR4X', '64GB UFS 2.1 + microSD', '5.8in Super AMOLED 2960×1440', 'Sealed 3000mAh', '2G + 3G + 4G LTE', 'USB-C', 'Samsung_Galaxy_S8', 'Infinity Display with minimal bezels — Samsung’s answer to the notch era.'],
      ['phone-iphone-11', 'Apple iPhone 11', '2019', 'Apple A13 Bionic', '4GB LPDDR4X', '64/128/256GB flash', '6.1in IPS LCD Liquid Retina 828×1792', 'Sealed 3110mAh', '2G + 3G + 4G LTE', 'Lightning + Qi wireless', 'IPhone_11', 'The dual-camera, all-day-battery iPhone that reset the value flagship bar.'],
      ['phone-galaxy-note-10', 'Samsung Galaxy Note 10', '2019', 'Exynos 9825 (intl.) / Snapdragon 855 (US/CA/CN)', '8GB LPDDR4X', '256GB UFS 3.0 (no microSD)', '6.3in Dynamic AMOLED FHD+ 2280×1080', 'Sealed 3500mAh', '2G + 3G + 4G LTE Cat 20 (5G on 5G model)', 'USB-C (DP video-out)', 'Galaxy_Note_10', 'Bluetooth S Pen with Air Actions; the jack and microSD slot retired.'],
      ['phone-oneplus-7-pro', 'OnePlus 7 Pro', '2019', 'Qualcomm Snapdragon 855', '6/8/12GB LPDDR4X', '128/256GB UFS 3.0', '6.67in Fluid AMOLED 1440×3120 90Hz', 'Sealed 4000mAh, 30W Warp Charge', '2G + 3G + 4G LTE', 'USB-C 3.1', 'OnePlus_7', '90Hz went mainstream and the pop-up selfie camera vanished.'],
      ['phone-xiaomi-mi-9', 'Xiaomi Mi 9', '2019', 'Qualcomm Snapdragon 855', '6/8GB LPDDR4', '64/128GB UFS 2.1', '6.39in Super AMOLED 1080×2340', 'Sealed 3300mAh, 27W wired + 20W wireless', '2G + 3G + 4G LTE', 'USB-C 2.0', 'Xiaomi_Mi_9', 'Flagship specs at half flagship price — Xiaomi’s global breakthrough.'],
      ['phone-iphone-12', 'Apple iPhone 12', '2020', 'Apple A14 Bionic', '4GB LPDDR4X', '64/128/256GB flash', '6.1in Super Retina XDR OLED 1170×2532', 'Sealed 2815mAh', '2G + 3G + 4G + 5G', 'Lightning + MagSafe wireless', 'IPhone_12', '5G and MagSafe arrive with the flat-edged ceramic-shield redesign.'],
      ['phone-galaxy-s20', 'Samsung Galaxy S20', '2020', 'Exynos 990 (global) / Snapdragon 865 (Americas/Asia)', '8/12GB LPDDR5', '128GB UFS 3.0 + microSD', '6.2in Dynamic AMOLED 2X 3200×1440 120Hz', 'Sealed 4000mAh', '2G + 3G + 4G + 5G', 'USB-C', 'Samsung_Galaxy_S20', '120Hz becomes the flagship baseline — and 5G goes mainstream.'],
      ['phone-pixel-6', 'Google Pixel 6', '2021', 'Google Tensor', '8GB LPDDR5', '128/256GB UFS 3.1', '6.4in FHD+ OLED 1080×2400 90Hz', 'Sealed 4614mAh', '2G + 3G + 4G + 5G (sub-6)', 'USB-C 3.1 Gen 1', 'Pixel_6', 'Tensor’s debut: Google’s own silicon with the 50MP camera.'],
      ['phone-iphone-14-pro', 'Apple iPhone 14 Pro', '2022', 'Apple A16 Bionic', '6GB LPDDR5', '128/256/512GB / 1TB flash', '6.1in LTPO Super Retina XDR OLED 2556×1179, 2000-nit peak', 'Sealed 3200mAh', '2G + 3G + 4G + 5G NR', 'Lightning (last Pro generation)', 'IPhone_14_Pro', 'Dynamic Island replaces the notch; 48MP ProRAW main camera lands.'],
      ['phone-iphone-15-pro', 'Apple iPhone 15 Pro', '2023', 'Apple A17 Pro', '8GB LPDDR5', '128/256/512GB / 1TB flash', '6.1in LTPO Super Retina XDR OLED 2556×1179', 'Sealed 3274mAh', '2G + 3G + 4G + 5G NR', 'USB-C (10Gb/s) — first USB-C iPhone', 'IPhone_15_Pro', 'Titanium body, USB-C at last, and console-class A17 Pro graphics.'],
      ['phone-galaxy-s23', 'Samsung Galaxy S23', '2023', 'Snapdragon 8 Gen 2 for Galaxy', '8GB LPDDR5X', '128/256/512GB UFS', '6.1in Dynamic AMOLED 2X 1080×2340 120Hz', 'Sealed 3900mAh', '2G + 3G + 4G + 5G', 'USB-C', 'Samsung_Galaxy_S23', 'The Snapdragon-everywhere Galaxy — efficient 8 Gen 2 in every region.'],
      ['phone-pixel-8', 'Google Pixel 8', '2023', 'Google Tensor G3', '8GB LPDDR5X', '128/256GB UFS 3.1', '6.2in OLED 2400×1080 60–120Hz', 'Sealed 4575mAh', '2G + 3G + 4G + 5G', 'USB-C', 'Pixel_8', 'Seven years of updates and Tensor G3’s computational photography.'],
      ['phone-iphone-16-pro', 'Apple iPhone 16 Pro', '2024', 'Apple A18 Pro', '8GB (third-party listings)', '128/256/512GB / 1TB flash', '6.3in LTPO Super Retina XDR OLED 1206×2622', 'Sealed 3582mAh (regulatory filings)', '2G + 3G + 4G + 5G', 'USB-C', 'IPhone_16_Pro', 'Camera Control button and a 48MP fusion camera system on A18 Pro.'],
      ['phone-galaxy-s24', 'Samsung Galaxy S24', '2024', 'Snapdragon 8 Gen 3 (US/CN) / Exynos 2400 (intl.)', '8/12GB LPDDR5X', '128/256/512GB UFS', '6.2in Dynamic LTPO AMOLED 2X 2600 nits', 'Sealed 4000mAh', '2G + 3G + 4G + 5G', 'USB-C', 'Samsung_Galaxy_S24', 'Galaxy AI debuts; the regional Exynos/Snapdragon split returns.'],
      ['phone-iphone-17', 'Apple iPhone 17', '2025', 'Apple A19', '8GB (third-party listings)', '256/512GB flash', '6.3in LTPO Super Retina XDR OLED 1206×2622', 'Sealed 3692mAh (third-party listings)', '2G + 3G + 4G + 5G', 'USB-C', 'IPhone_17', 'A19-powered base model with 120Hz LTPO across the line.'],
      ['phone-galaxy-s25', 'Samsung Galaxy S25', '2025', 'Snapdragon 8 Elite for Galaxy', '12GB', '128/256/512GB UFS', '6.2in Dynamic LTPO AMOLED 2X 2600 nits', 'Sealed 4000mAh', '2G + 3G + 4G + 5G', 'USB-C', 'Samsung_Galaxy_S25', 'Oryon-core Snapdragon 8 Elite goes global in the base Galaxy.'],
      ['phone-nokia-5110', 'Nokia 5110', '1998', 'TI MAD2 (ARM7TDMI, DCT3)', '64KB SRAM', 'No user storage', '1.4in monochrome LCD 84×48', 'Removable BMS-2S NiMH 900mAh (standard pack; market-dependent)', '2G GSM 900', 'Nokia 3.5mm charge jack', 'Nokia_5110', 'The GSM brick that made Snake a phenomenon.'],
      ['phone-nokia-8210', 'Nokia 8210', '1999', 'TI MAD2WD1 (ARM7TDMI, DCT3)', '256KB', 'No user storage', '1.25in monochrome LCD 84×48', 'Removable BLB-2 Li-ion 650mAh', '2G GSM 900/1800', 'Nokia 3.5mm charge jack', 'Nokia_8210', '79 grams — the featherweight DCT3 flagship of 1999.'],
      ['phone-nokia-1100', 'Nokia 1100', '2003', 'Nokia UPP2Mv1.0 (ARM7TDMI, DCT4)', '256KB SRAM', 'No user storage', '1.35in monochrome graphic LCD 96×65 (STN substrate unverified ⚠)', 'Removable BL-5C Li-ion 850mAh', '2G GSM 900/1800', 'Nokia 3.5mm charge jack', 'Nokia_1100', 'A Series 30 workhorse powered by the long-lived BL-5C pack.'],
      ['phone-nokia-5800', 'Nokia 5800 XpressMusic', '2008', 'BB5 RAPIDO (ARM11 369MHz at launch)', '128MB', '8GB + microSDHC', '3.2in TFT resistive touchscreen 360×640', 'Removable BL-5J Li-ion 1320mAh', '2G + 3G HSPA 900/2100', 'Nokia 2mm charge jack (micro-USB data-only)', 'Nokia_5800', 'A resistive-touch 3G XpressMusic phone; micro-USB was data-only, charging was the 2mm jack.'],
      ['phone-iphone-8', 'Apple iPhone 8', '2017', 'Apple A11 Bionic', '2GB LPDDR4X (iFixit teardown)', '64/256GB flash (128GB added later)', '4.7in Retina HD IPS LCD 1334×750, 3D Touch', 'Sealed 1821mAh 3.82V (Apple P/N 616-00361)', '2G + 3G + 4G LTE Advanced', 'Lightning + Qi wireless charging', 'IPhone_8', 'A11 Bionic, 3D Touch and Qi wireless charging — the bridge to the notch era.'],
      ['phone-iphone-se-2020', 'Apple iPhone SE (2nd gen)', '2020', 'Apple A13 Bionic', '3GB LPDDR4X (iFixit teardown)', '64/128/256GB flash', '4.7in Retina HD IPS LCD 1334×750, Haptic Touch', 'Sealed 1821mAh 3.82V (same capacity as iPhone 8; connector differs)', '2G + 3G + 4G LTE', 'Lightning + Qi wireless charging', 'IPhone_SE_(2nd_generation)', 'A13 Bionic in a 4.7in body with Qi charging and a single rear camera.'],
      ['phone-fairphone-5', 'Fairphone 5', '2023', 'Qualcomm QCM6490 (6nm)', '6/8GB', '128/256GB UFS 2.2 + microSDXC (to 2TB)', '6.46in OLED 1224×2700 90Hz (GSMArena)', 'Removable Li-ion 4200mAh', 'Cellular bands not extracted in verification pass ⚠', 'USB-C (USB 3.0/DP per GSMArena)', 'Fairphone_5', 'The modular repairable phone: swappable modules and battery, no 3.5mm jack. Display/USB details GSMArena-sourced.'],
      ['phone-galaxy-fold-2019', 'Samsung Galaxy Fold (2019)', '2019', 'Snapdragon 855 SM8150 7nm (GSMArena only)', '12GB (GSMArena only)', '512GB UFS 3.0, no microSD', '7.3in Foldable Dynamic AMOLED 1536×2152 + 4.6in cover Super AMOLED', 'Sealed Li-Po 4380mAh', '2G + 3G + 4G LTE (GSMArena)', 'USB-C 3.1', 'Samsung_Galaxy_Fold', 'The first mass foldable: book-style 7.3in OLED with a phone-sized cover screen. Specs GSMArena-sourced (Samsung live pages 404).'],
      ['phone-pixel-2', 'Google Pixel 2', '2017', 'Qualcomm Snapdragon 835', '4GB', '64/128GB', '5.0in AMOLED 1080×1920', 'Sealed 2700mAh', 'LTE class (bands not extracted ⚠)', 'USB-C 3.1', 'Pixel_2', 'Pixel generation two on Snapdragon 835 with a 2700mAh cell.'],
      ['phone-pixel-3', 'Google Pixel 3', '2018', 'Qualcomm Snapdragon 845', '4GB', '64/128GB', '5.5in P-OLED 1080×2160', 'Sealed 2915mAh', 'LTE class (bands not extracted ⚠)', 'USB-C 3.1', 'Pixel_3', 'Pixel generation three on Snapdragon 845.'],
      ['phone-pixel-4', 'Google Pixel 4', '2019', 'Qualcomm Snapdragon 855', '6GB', '64/128GB', '5.7in P-OLED 90Hz 1080×2280', 'Sealed 2800mAh', 'LTE class (bands not extracted ⚠)', 'USB-C 3.1', 'Pixel_4', 'Pixel generation four on Snapdragon 855 with a 90Hz display.'],
      ['phone-pixel-5', 'Google Pixel 5', '2020', 'Qualcomm Snapdragon 765G 5G', '8GB', '128GB', '6.0in OLED 90Hz 1080×2340', 'Sealed 4080mAh', '5G (765G)', 'USB-C 3.1', 'Pixel_5', 'Pixel generation five: 765G 5G with a 4080mAh cell.'],
      ['phone-pixel-7', 'Google Pixel 7', '2022', 'Google Tensor G2', '8GB', '128/256GB', '6.3in AMOLED 90Hz 1080×2400', 'Sealed 4355mAh', '5G (Tensor G2)', 'USB-C 3.2', 'Pixel_7', 'Tensor G2 generation with a 4355mAh cell and 90Hz AMOLED.'],
      ['phone-iphone-13', 'Apple iPhone 13', '2021', 'Apple A15 Bionic (4-core GPU)', '4GB (teardown/Xcode-sourced ⚠)', '128/256/512GB flash', '6.1in Super Retina XDR OLED 2532×1170 60Hz', 'Sealed 3227mAh ⚠ (3240 per GSMArena; 12.41Wh both)', 'Not extracted in verification ⚠', 'Lightning (USB-C cable in box)', 'IPhone_13', 'A15 Bionic with 4-core GPU; battery 3227mAh preferred over GSMArena 3240 (both 12.41Wh) — conflict flagged.'],
      ['phone-iphone-13-pro', 'Apple iPhone 13 Pro', '2021', 'Apple A15 Bionic (5-core GPU)', '6GB (teardown/Xcode-sourced ⚠)', '128/256/512GB/1TB flash', '6.1in Super Retina XDR OLED 2532×1170 adaptive 10–120Hz ⚠ (LTPO term not in Apple pages)', 'Sealed 3095mAh / 11.97Wh ⚠ (GSMArena prints 12.11Wh outlier)', 'Not extracted in verification ⚠', 'Lightning (USB-C cable in box)', 'IPhone_13_Pro', 'First iPhone with variable-refresh ProMotion (10–120Hz per Apple archived marketing); 3095mAh cell.'],
      ['phone-galaxy-s5', 'Samsung Galaxy S5', '2014', 'Snapdragon 801 MSM8974AC', '2GB', '16/32GB + microSDXC (dedicated)', '5.1in Super AMOLED 1080×1920', 'Removable 2800mAh', '2G + 3G + 4G LTE', 'microUSB 3.0 (MHL, OTG)', 'Samsung_Galaxy_S5', 'Galaxy S generation five on Snapdragon 801 with a removable 2800mAh cell.'],
      ['phone-galaxy-s9', 'Samsung Galaxy S9', '2018', 'Exynos 9810 (EMEA) / Snapdragon 845 (USA/LATAM/China)', '4GB', '64/128/256GB + microSDXC (shared SIM, dual-SIM only)', '5.8in Super AMOLED HDR10 1440×2960', 'Sealed 3000mAh', '2G + 3G + 4G LTE', 'USB-C 3.1', 'Samsung_Galaxy_S9', 'Galaxy S9 on Exynos 9810/Snapdragon 845 with a 3000mAh cell.'],
      ['phone-galaxy-s10', 'Samsung Galaxy S10', '2019', 'Exynos 9820 (EMEA/LATAM) / Snapdragon 855 (USA/China)', '6/8GB', '128/512GB + microSDXC (shared SIM, dual-SIM only)', '6.1in Dynamic AMOLED HDR10+ 1440×3040', 'Sealed 3400mAh', '2G + 3G + 4G LTE', 'USB-C 3.1 (OTG, DisplayPort)', 'Samsung_Galaxy_S10', 'Galaxy S10 generation with Dynamic AMOLED and a 3400mAh cell.'],
      ['phone-galaxy-s21', 'Samsung Galaxy S21 5G', '2021', 'Exynos 2100 (international) / Snapdragon 888 5G (USA/China)', '6/8GB', '128/256GB, no card slot', '6.2in Dynamic AMOLED 2X 120Hz HDR10+ 1080×2400', 'Sealed 4000mAh', '5G', 'USB-C 3.2 (OTG)', 'Samsung_Galaxy_S21_5G', 'Galaxy S21 generation: no card slot, 4000mAh cell.'],
      ['phone-galaxy-s22', 'Samsung Galaxy S22 5G', '2022', 'Exynos 2200 (Europe) / Snapdragon 8 Gen 1 (ROW)', '8GB', '128/256GB, no card slot', '6.1in Dynamic AMOLED 2X 120Hz HDR10+ 1080×2340', 'Sealed 3700mAh', '5G', 'USB-C 3.2 (OTG)', 'Samsung_Galaxy_S22_5G', 'Galaxy S22 generation: Exynos 2200 in Europe, Snapdragon 8 Gen 1 elsewhere.'],
      ['phone-blackberry-bold-9000', 'BlackBerry Bold 9000', '2008', '624MHz CPU (SoC name not listed ⚠)', '128MB', '1GB + microSDHC (dedicated)', '2.6in 480×320 65K colors', 'Removable 1500mAh Li-ion', '2G + 3G', 'miniUSB 2.0', 'BlackBerry_Bold_9000', 'The QWERTY flagship: 624MHz platform with 128MB RAM and microSDHC. SoC name unverified (GSMArena lists CPU only).'],
      ['phone-htc-one-m8', 'HTC One (M8)', '2014', 'Snapdragon 801 MSM8974AB 28nm', '2GB', '16/32GB + microSDXC (dedicated)', '5.0in Super LCD3 1080×1920', 'Sealed 2600mAh', '2G + 3G + 4G LTE', 'microUSB 2.0 (MHL, OTG)', 'HTC_One_(M8)', 'HTC One generation two on Snapdragon 801.'],
      ['phone-lg-g2', 'LG G2', '2013', 'Snapdragon 800 MSM8974 28nm', '2GB', '16/32GB, no card slot', '5.2in True HD-IPS+ LCD 1080×1920', 'Sealed 3000mAh', '2G + 3G + 4G LTE', 'microUSB 2.0 (SlimPort, OTG)', 'LG_G2', 'LG flagship generation on Snapdragon 800 with a 3000mAh cell.'],
      ['phone-lg-nexus-5', 'LG Nexus 5', '2013', 'Snapdragon 800 MSM8974 28nm', '2GB', '16/32GB, no card slot', '4.95in True HD IPS+ 1080×1920', 'Sealed 2300mAh', '2G + 3G + 4G LTE', 'microUSB 2.0 (SlimPort, OTG)', 'Nexus_5', 'Nexus generation five by LG on Snapdragon 800.'],
      ['phone-motorola-razr-2019', 'Motorola Razr (2019)', '2019 (ann. Nov 2019, rel. Feb 2020)', 'Snapdragon 710 SDM710 10nm', '6GB', '128GB, no card slot', '6.2in foldable P-OLED 876×2142 + 2.7in G-OLED cover 600×800', 'Sealed Li-Po 2510mAh, 15W wired', '2G + 3G + 4G LTE', 'USB-C 3.0', 'Motorola_Razr_(2019)', 'The flip-phone reboot: clamshell foldable P-OLED with cover screen. GSMArena-only specs (Motorola live pages unavailable).'],
      ['phone-nokia-lumia-920', 'Nokia Lumia 920', '2012', 'Snapdragon S4 Plus MSM8960 (dual-core 1.5GHz)', '1GB', '32GB, no card slot', '4.5in IPS LCD ClearBlack PureMotion HD+ 768×1280', 'Sealed BP-4GW 2000mAh, built-in Qi charging', '2G + 3G + 4G LTE', 'microUSB 2.0', 'Nokia_Lumia_920', 'Windows Phone flagship with PureMotion HD+ display and built-in Qi charging.'],
      ['phone-galaxy-s20-ultra', 'Samsung Galaxy S20 Ultra 5G', '2020', 'Exynos 990 (global) / Snapdragon 865 (USA)', '12/16GB', '128/256/512GB + microSDXC (shared SIM)', '6.9in Dynamic AMOLED 2X 120Hz HDR10+ 1440×3200', 'Sealed 5000mAh, 45W wired', '5G', 'USB-C 3.2', 'Samsung_Galaxy_S20', 'Galaxy S20 Ultra: Exynos 990 global / Snapdragon 865 US, 5000mAh cell.'],
      ['phone-galaxy-s22-ultra', 'Samsung Galaxy S22 Ultra 5G', '2022', 'Exynos 2200 (Europe) / Snapdragon 8 Gen 1 (ROW)', '8/12GB', '128/256/512GB/1TB, no card slot', '6.8in Dynamic AMOLED 2X 120Hz HDR10+ 1440×3088', 'Sealed 5000mAh, 45W wired', '5G', 'USB-C 3.2', 'Samsung_Galaxy_S22', 'Galaxy S22 Ultra: Exynos 2200 in Europe, Snapdragon 8 Gen 1 elsewhere.'],
      ['phone-galaxy-s24-ultra', 'Samsung Galaxy S24 Ultra', '2024', 'Snapdragon 8 Gen 3', '12GB', '256/512GB/1TB, no card slot, UFS 4.0', '6.8in Dynamic LTPO AMOLED 2X 120Hz 1440×3120', 'Sealed 5000mAh, 45W wired', '5G', 'USB-C 3.2 (DisplayPort 1.2)', 'Samsung_Galaxy_S24', 'Galaxy S24 Ultra on Snapdragon 8 Gen 3 with LTPO display.'],
      ['phone-iphone-6s', 'Apple iPhone 6s', '2015', 'Apple A9 (+M9 coprocessor)', '2GB LPDDR4 (teardown-sourced ⚠)', '16/64/128GB (launch); 32GB added Sep 2016', '4.7in Retina HD IPS LCD 1334×750 3D Touch', 'Sealed 1715mAh ⚠ teardown-sourced', '2G + 3G + 4G LTE', 'Lightning + 3.5mm jack', 'IPhone_6s', 'A9 generation with 3D Touch; RAM/battery teardown-sourced (Apple publishes neither).'],
      ['phone-iphone-7-plus', 'Apple iPhone 7 Plus', '2016', 'Apple A10 Fusion', '3GB LPDDR4 (teardown-sourced ⚠)', '32/128/256GB', '5.5in Retina HD IPS LCD 1920×1080 3D Touch', 'Sealed 2900mAh ⚠ teardown-sourced', '2G + 3G + 4G LTE Advanced', 'Lightning (no 3.5mm jack)', 'IPhone_7_Plus', 'Plus model on A10 Fusion; RAM/battery teardown-sourced (Apple publishes neither).'],
      ['phone-iphone-11-pro', 'Apple iPhone 11 Pro', '2019', 'Apple A13 Bionic', '4GB (TENAA-sourced ⚠)', '64/256/512GB', '5.8in Super Retina XDR OLED 2436×1125', 'Sealed 3046mAh ⚠ TENAA-sourced', '2G + 3G + 4G LTE Advanced', 'Lightning', 'IPhone_11_Pro', 'A13 Pro generation; RAM/battery regulatory-sourced (Apple publishes neither).'],
      ['phone-iphone-11-pro-max', 'Apple iPhone 11 Pro Max', '2019', 'Apple A13 Bionic', '4GB (TENAA/teardown ⚠)', '64/256/512GB', '6.5in Super Retina XDR OLED 2688×1242', 'Sealed 3969mAh / 15.04Wh ⚠ teardown+TENAA', '2G + 3G + 4G LTE Advanced', 'Lightning', 'IPhone_11_Pro', 'Max sibling on A13 with the 3969mAh teardown-read cell.'],
      ['phone-iphone-12-pro', 'Apple iPhone 12 Pro', '2020', 'Apple A14 Bionic', '6GB (Xcode/TENAA ⚠)', '128/256/512GB', '6.1in Super Retina XDR OLED 2532×1170', 'Sealed 2815mAh ⚠ teardown-video sourced', '2G + 3G + 4G + 5G', 'Lightning', 'IPhone_12_Pro', 'A14 Pro generation with 5G; RAM/battery third-party sourced (Apple publishes neither).'],
      ['phone-iphone-12-pro-max', 'Apple iPhone 12 Pro Max', '2020', 'Apple A14 Bionic', '6GB (Xcode/TENAA ⚠)', '128/256/512GB', '6.7in Super Retina XDR OLED 2778×1284', 'Sealed 3687mAh ⚠ TENAA (14.13Wh teardown)', '2G + 3G + 4G + 5G', 'Lightning', 'IPhone_12_Pro', 'Max sibling on A14; 3687mAh TENAA figure vs 14.13Wh teardown reading.'],
      ['phone-iphone-14', 'Apple iPhone 14', '2022', 'Apple A15 Bionic (5-core GPU)', '6GB ⚠ Xcode-sourced (type unasserted)', '128/256/512GB', '6.1in Super Retina XDR OLED 2532×1170 60Hz notch', 'Sealed 3279mAh ⚠ regulatory-sourced', '2G + 3G + 4G + 5G', 'Lightning', 'IPhone_14', 'A15 generation with notch display; battery regulatory-sourced.'],
      ['phone-iphone-14-plus', 'Apple iPhone 14 Plus', '2022', 'Apple A15 Bionic (5-core GPU)', '6GB ⚠ Xcode-sourced (type unasserted)', '128/256/512GB', '6.7in Super Retina XDR OLED 2778×1284 60Hz notch', 'Sealed 4325mAh ⚠ regulatory (4323 in Wiki table)', '2G + 3G + 4G + 5G', 'Lightning', 'IPhone_14', 'Plus sibling on A15; 4325mAh regulatory figure used over the 4323 table typo.'],
      ['phone-iphone-15', 'Apple iPhone 15', '2023', 'Apple A16 Bionic (5-core GPU)', '6GB ⚠ Xcode-sourced (type conflicting — unasserted)', '128/256/512GB', '6.1in Super Retina XDR OLED 2556×1179 Dynamic Island', 'Sealed 3349mAh ⚠ regulatory-sourced', '2G + 3G + 4G + 5G', 'USB-C (USB 2.0, 480Mb/s)', 'IPhone_15', 'A16 generation on USB-C — but USB 2 speeds only (10Gb/s is Pro-only).'],
      ['phone-iphone-15-plus', 'Apple iPhone 15 Plus', '2023', 'Apple A16 Bionic (5-core GPU)', '6GB ⚠ Xcode-sourced (type conflicting — unasserted)', '128/256/512GB', '6.7in Super Retina XDR OLED 2796×1290 Dynamic Island', 'Sealed 4383mAh ⚠ regulatory-sourced', '2G + 3G + 4G + 5G', 'USB-C (USB 2.0, 480Mb/s)', 'IPhone_15', 'Plus sibling on A16/USB-C at USB 2 speeds.'],
      ['phone-iphone-16', 'Apple iPhone 16', '2024', 'Apple A18 (6-core CPU, 5-core GPU)', '8GB LPDDR5X ⚠ teardown-verified', '128/256/512GB', '6.1in Super Retina XDR OLED 2556×1179 Dynamic Island', 'Sealed 3561mAh ⚠ Anatel-reported (13.84Wh derived)', '2G + 3G + 4G + 5G', 'USB-C (USB 2, 480Mb/s + DisplayPort)', 'IPhone_16', 'A18 generation; battery Anatel-reported (Apple publishes hours only).'],
      ['phone-iphone-16-plus', 'Apple iPhone 16 Plus', '2024', 'Apple A18 (6-core CPU, 5-core GPU)', '8GB ⚠ secondary claim only (no Plus teardown fetched)', '128/256/512GB', '6.7in Super Retina XDR OLED 2796×1290 Dynamic Island', 'Sealed 4674mAh ⚠ Anatel-reported (18.11Wh derived)', '2G + 3G + 4G + 5G', 'USB-C (USB 2, 480Mb/s + DisplayPort)', 'IPhone_16', 'Plus sibling on A18; RAM claim secondary-only, battery Anatel-reported.'],
      ['phone-galaxy-z-fold3', 'Samsung Galaxy Z Fold3 5G', '2021', 'Snapdragon 888 5G', '12GB', '256/512GB, no card slot', '7.6in Foldable Dynamic AMOLED 2X 120Hz 1768×2208 + 6.2in cover Dynamic AMOLED 2X 120Hz 832×2268', 'Sealed 4400mAh, 25W wired', '5G', 'USB-C 3.2', 'Samsung_Galaxy_Z_Fold_3', 'Foldable flagship generation three with 7.6in main display (GSMArena via proxy).'],
      ['phone-galaxy-z-flip3', 'Samsung Galaxy Z Flip3 5G', '2021', 'Snapdragon 888 5G', '8GB', '128/256GB, no card slot', '6.7in Foldable Dynamic AMOLED 120Hz 1080×2640 + 1.9in Super AMOLED cover 260×512', 'Sealed 3300mAh, 15W wired', '5G', 'USB-C 2.0', 'Samsung_Galaxy_Z_Flip_3', 'Clamshell foldable generation three with 1.9in cover screen.'],
      ['phone-galaxy-z-flip', 'Samsung Galaxy Z Flip', '2020', 'Snapdragon 855+', '8GB', '256GB, no card slot', '6.7in Foldable Dynamic AMOLED 1080×2636 + 1.1in Super AMOLED cover 112×300', 'Sealed 3300mAh', '2G + 3G + 4G LTE', 'USB-C 2.0', 'Samsung_Galaxy_Z_Flip', 'Original Z Flip (Feb 2020 per GSMArena, not 2019) with 1.1in cover display.'],
      ['phone-pixel-6-pro', 'Google Pixel 6 Pro', '2021', 'Google Tensor', '12GB', '128/256/512GB, no card slot', '6.7in LTPO AMOLED 120Hz 1440×3120', 'Sealed 5003mAh', '5G', 'USB-C 3.1', 'Pixel_6_Pro', 'Tensor Pro flagship with LTPO AMOLED (GSMArena via proxy).'],
      ['phone-pixel-8-pro', 'Google Pixel 8 Pro', '2023', 'Google Tensor G3', '12GB', '128/256/512GB/1TB, no card slot', '6.7in LTPO OLED 120Hz 1344×2992', 'Sealed 5050mAh', '5G', 'USB-C 3.2', 'Pixel_8_Pro', 'Tensor G3 Pro flagship with LTPO OLED.'],
      ['phone-pixel-9', 'Google Pixel 9', '2024', 'Google Tensor G4', '12GB', '128/256GB, no card slot', '6.3in OLED 120Hz 1080×2424 (no LTPO label per GSMArena)', 'Sealed 4700mAh', '5G', 'USB-C 3.2', 'Pixel_9', 'Tensor G4 base flagship — listed as plain OLED, not LTPO.'],
      ['phone-oneplus-8-pro', 'OnePlus 8 Pro', '2020', 'Snapdragon 865 5G', '8/12GB', '128/256GB, no card slot', '6.78in Fluid AMOLED 120Hz HDR10+ 1440×3168', 'Sealed 4510mAh, 30W wired', '5G', 'USB-C 3.1', 'OnePlus_8_Pro', 'Snapdragon 865 flagship with 120Hz Fluid AMOLED (GSMArena via proxy).'],
      ['phone-oneplus-12', 'OnePlus 12', '2023', 'Snapdragon 8 Gen 3', '12/16/24GB', '256/512GB/1TB, no card slot, UFS 4.0', '6.82in LTPO AMOLED 120Hz 1440×3168', 'Sealed 5400mAh, 100W intl / 80W USA ⚠ regional', '5G', 'USB-C 3.2', 'OnePlus_12', 'Snapdragon 8 Gen 3 flagship; charging wattage is regional (100W intl / 80W USA).'],
      ['phone-xiaomi-13', 'Xiaomi 13', '2022', 'Snapdragon 8 Gen 2', '8/12GB', '128/256/512GB, no card slot', '6.36in AMOLED 120Hz 1080×2400', 'Sealed 4500mAh, 67W wired', '5G', 'USB-C 2.0', 'Xiaomi_13', 'Snapdragon 8 Gen 2 compact flagship (Wayback GSMArena capture).'],
      ['phone-xiaomi-14', 'Xiaomi 14', '2023', 'Snapdragon 8 Gen 3', '8/12/16GB', '256/512GB/1TB, no card slot, UFS 4.0', '6.36in LTPO OLED 120Hz 1200×2670', 'Sealed 4610mAh, 90W wired', '5G', 'USB-C 3.2', 'Xiaomi_14', 'Snapdragon 8 Gen 3 compact flagship with LTPO OLED (Wayback capture).'],
      ['phone-rog-phone-6', 'ASUS ROG Phone 6', '2022', 'Snapdragon 8+ Gen 1', '8/12/16GB (by variant)', '128/256/512GB, no card slot', '6.78in AMOLED 165Hz HDR10+ 1080×2448', 'Sealed 6000mAh, 65W wired', '5G', 'USB-C 3.1 (side) + USB-C 2.0 (bottom) + 3.5mm jack', 'Asus_ROG_Phone_6', 'Gaming flagship on 8+ Gen 1 with dual USB-C ports (GSMArena via proxy).'],
      ['phone-nothing-1', 'Nothing Phone (1)', '2022', 'Snapdragon 778G+ 5G 6nm', '8/12GB (by variant)', '128/256GB, no card slot, UFS 3.1', '6.55in OLED 120Hz 1080×2400', 'Sealed 4500mAh, 33W wired', '5G', 'USB-C 2.0 (no 3.5mm jack)', 'Nothing_Phone_1', 'Glyph-interface debut on Snapdragon 778G+ (GSMArena via proxy).'],
      ['phone-nexus-6p', 'Huawei Nexus 6P', '2015', 'Snapdragon 810 MSM8994 20nm', '3GB', '32/64/128GB', '5.7in OLED 1440×2560', 'Sealed 3450mAh', '2G + 3G + 4G LTE', 'USB-C 2.0', 'Nexus_6P', 'Huawei-built Nexus flagship on Snapdragon 810 (Wayback GSMArena capture).'],
      ['phone-iphone-xr', 'Apple iPhone XR', '2018', 'Apple A12 Bionic', '3GB LPDDR4X (teardown ⚠)', '64/128/256GB (launch; 256 dropped later)', '6.1in Liquid Retina IPS LCD 1792×828', 'Sealed 2942mAh ⚠ regulatory (11.16 vs 11.21Wh conflict)', '2G + 3G + 4G LTE Advanced', 'Lightning', 'IPhone_XR', 'A12 LCD flagship; battery regulatory 2942mAh, Wh conflict flagged.'],
      ['phone-iphone-xs', 'Apple iPhone XS', '2018', 'Apple A12 Bionic', '4GB LPDDR4X (teardown ⚠)', '64/256/512GB', '5.8in Super Retina OLED 2436×1125', 'Sealed 2658mAh ⚠ regulatory (teardown label 2659)', '2G + 3G + 4G LTE Advanced', 'Lightning', 'IPhone_XS', 'A12 OLED generation; battery regulatory vs teardown ±1mAh flagged.'],
      ['phone-iphone-xs-max', 'Apple iPhone XS Max', '2018', 'Apple A12 Bionic', '4GB LPDDR4X (teardown ⚠)', '64/256/512GB', '6.5in Super Retina OLED 2688×1242', 'Sealed 3174mAh ⚠ regulatory (teardown label 3179)', '2G + 3G + 4G LTE Advanced', 'Lightning', 'IPhone_XS', 'Max sibling on A12; battery regulatory vs teardown ±5mAh flagged.']
    ].forEach(function (ph) {
      var eph = famEntry('atx-motherboard', ph[0], ph[1], 'Phones & Computers',
        [['Year', ph[2]], ['SoC', ph[3]], ['RAM', ph[4]], ['Storage', ph[5]], ['Display', ph[6]], ['Battery', ph[7]], ['Networks', ph[8]], ['Charge port', ph[9]]], {});
      eph.familySlug = null;
      var isChg = /jack/i.test(ph[9]) && !/mini-USB|USB|Lightning|30-pin|3\.5mm/.test(ph[9]);
      eph.pins = [
        P(['VBAT', 'VBAT (battery)', 'power', 'Battery connector + (cell rail, 3.0–4.2V class)', 158, 36]),
        P(['GND', 'GND', 'power', 'Ground (battery/port return)', 158, 52]),
        P([isChg ? 'CHG' : 'VBUS', isChg ? 'Charge jack' : 'VBUS (charge port)', 'power', ph[9] + ' — charge input', 85, 252]),
        P(['PWRBTN', 'Power button', 'signal', 'Side-key flex (momentary; board-level signal)', 12, 80])
      ];
      eph.sim = { behavior: 'phone-board', w: 170, h: 260, controls: [], params: {} };
      eph.aliases = [ph[1].toLowerCase(), ph[3].toLowerCase()];
      eph.datasheet = { label: ph[1] + ' — Wikipedia', url: 'https://en.wikipedia.org/wiki/' + ph[10], status: null, verified: null };
      eph.summary = ph[1] + ' (' + ph[2] + '): ' + ph[3] + ', ' + ph[4] + ' RAM, ' + ph[7] + '.';
      eph.lead = 'The **' + ph[1] + '** (' + ph[2] + ') pairs ' + ph[3] + ' with ' + ph[4] + ' of RAM and ' + ph[5] + ' of storage behind a ' + ph[6] + '. ' + ph[11];
      eph.how = 'Board-level pins shown are the battery rail, charge input, ground and power-key flex — the connectors a bench supply or battery pack actually meets. Battery capacity and RAM figures are teardown/spec-listing values (vendors rarely publish mAh); charging itself is managed by the phone against its ' + ph[9] + '.';
      eph.wiringNote = 'Powered state requires the battery rail (VBAT) wired from a battery or bench supply AND a ground return to another part. Charge port here: ' + ph[9] + '.';
      eph.voltage = 'VBAT 3.0–4.2V class · ' + ph[9];
      out.push(eph);
    });
    /* Op-amps/comparators: per-device pinouts + sim channel params (CU opamp audit — LM741/OP07 single,
       LM324/LM339 quad-14 with power pins 4/11 and 3/12, LM311 single comparator; duals share LM358 numbering) */
    function dipPinSet(names, simW, simH, typeFn, px) {
      var half2 = names.length / 2, out2 = [];
      names.forEach(function (nm, i) {
        var left = i < half2;
        var rowIdx = left ? i : names.length - 1 - i;
        var y = Math.round(18 + (rowIdx + 0.5) * (simH - 36) / half2); // icChip drawn lead rows (pitch-26 drift fixed)
        out2.push(P([String(i + 1), nm, typeFn(nm), nm + ' (pin ' + (i + 1) + ')', left ? px[0] : px[1], y])); // px = drawn lead centres (was 0/simW canvas edges)
      });
      return out2;
    }
    function opType(nm) { return /^(VCC|VDD|VSS|V\+|V-|GND)/.test(nm) ? 'power' : /^IN\+/.test(nm) ? 'analog-in' : /^IN-/.test(nm) ? 'analog-in' : 'signal'; }
    function setIdentity(e, summary, voltage, dkq) {
      e.summary = summary; e.voltage = voltage;
      e.datasheet = { label: 'Datasheet search', url: dk(dkq), status: null, verified: null };
      return e;
    }
    function cloneSim(tplSlug, w2, h2, params2) {
      var base = JSON.parse(JSON.stringify(bySlug[tplSlug].sim));
      base.w = w2; base.h = h2;
      base.params = Object.assign({}, base.params || {}, params2 || {});
      return base;
    }
    [['LM358', 'Dual low-power', 'DUAL8', '3\u201332V single supply (or \u00b11.5\u201316V)', {}],
     ['TL072', 'Dual JFET low-noise', 'DUAL8', '\u00b118V (4.5\u201340V total)', { headroom: 1.5 }],
     ['NE5532', 'Dual low-noise audio', 'DUAL8', '\u00b118V max', { headroom: 1.5 }],
     ['MCP6002', 'Dual rail-to-rail I/O', 'DUAL8', '1.8\u20135.5V supply ONLY', { headroom: 0.1 }],
     ['LM741', 'General purpose single', 'SINGLE8', '\u00b122V dual (5\u201330V single)', { channels: [['6', '3', '2']], vccPin: '7', gndPin: '4', headroom: 2 }],
     ['OP07', 'Precision single', 'SINGLE8', '\u00b118V dual supply', { channels: [['6', '3', '2']], vccPin: '7', gndPin: '4', headroom: 2 }],
     ['LM324', 'Quad', 'QUAD14', '3\u201332V single supply', { channels: [['1', '3', '2'], ['7', '5', '6'], ['8', '10', '9'], ['14', '12', '13']], vccPin: '4', gndPin: '11' }]].forEach(function (oa) {
      var isQuad = oa[2] === 'QUAD14', isSingle = oa[2] === 'SINGLE8';
      var pkgs2 = isQuad ? ['DIP-14', 'SOIC-14'] : ['DIP-8', 'SOIC-8'];
      var simH2 = isQuad ? 144 : 126;
      pkgs2.forEach(function (k) {
        var pxD = isQuad ? (/SOIC/.test(k) ? [34, 103] : [35, 101]) : (/SOIC/.test(k) ? [34, 103] : [21, 115]); // drawn lead centres on the 136-wide sim
        ['Commercial', 'Industrial'].forEach(function (gr) {
          var eO = famEntry('lm358', 'opamp-' + oa[0].toLowerCase() + '-' + k.toLowerCase().replace('-', '') + '-' + gr.toLowerCase(),
            'Op-Amp ' + oa[0] + ' \u2014 ' + oa[1] + ' (' + k + ')', 'Passive Components',
            [['Device', oa[0]], ['Class', oa[1]], ['Package', k], ['Grade', gr]], {});
          if (isSingle) eO.pins = dipPinSet(['OFFSET NULL', 'IN-', 'IN+', 'V-', oa[0] === 'OP07' ? 'NC' : 'OFFSET NULL', 'OUT', 'V+', oa[0] === 'OP07' ? 'OFFSET NULL' : 'NC'], 136, simH2, opType, pxD);
          else if (isQuad) eO.pins = dipPinSet(['OUT1', 'IN1-', 'IN1+', 'VCC+', 'IN2+', 'IN2-', 'OUT2', 'OUT3', 'IN3-', 'IN3+', 'VCC-', 'IN4+', 'IN4-', 'OUT4'], 136, simH2, opType, pxD);
          else eO.pins = dipPinSet(['OUT1', 'IN1-', 'IN1+', 'GND', 'IN2+', 'IN2-', 'OUT2', 'VCC'], 136, simH2, opType, pxD); // duals were inheriting LM358-core pins at x170 on a 136 sim
          eO.sim = cloneSim('lm358', 136, simH2, oa[4]);
          setIdentity(eO, oa[0] + ' op-amp (' + oa[1] + ').', oa[3], oa[0] + ' op amp datasheet');
          out.push(eO);
        });
      });
    });
    [['LM393', 'Dual comparator', 'DUAL8C', '2\u201336V supply', {}],
     ['LM339', 'Quad comparator', 'QUAD14C', '2\u201336V supply', { channels: [['7', '6', '1'], ['5', '4', '2'], ['9', '8', '14'], ['11', '10', '13']], gndPin: '12' }],
     ['LM311', 'Single fast comparator', 'SINGLE8C', '3.5\u201330V total supply', { channels: [['2', '3', '7']], gndPin: '4' }]].forEach(function (cp) {
      var isQuadC = cp[2] === 'QUAD14C', isSingleC = cp[2] === 'SINGLE8C';
      var pkgs3 = isQuadC ? ['DIP-14', 'SOIC-14'] : ['DIP-8', 'SOIC-8'];
      var simHC = isQuadC ? 144 : 126;
      pkgs3.forEach(function (k) {
        var pxD = isQuadC ? (/SOIC/.test(k) ? [34, 103] : [35, 101]) : (/SOIC/.test(k) ? [34, 103] : [21, 115]); // drawn lead centres on the 136-wide sim
        ['Commercial', 'Industrial'].forEach(function (gr) {
          var eC2 = famEntry('lm393', 'comparator-' + cp[0].toLowerCase() + '-' + k.toLowerCase().replace('-', '') + '-' + gr.toLowerCase(),
            'Comparator ' + cp[0] + ' \u2014 ' + cp[1] + ' (' + k + ')', 'Passive Components',
            [['Device', cp[0]], ['Class', cp[1]], ['Package', k], ['Grade', gr]], {});
          if (isQuadC) eC2.pins = dipPinSet(['OUT-A', 'OUT-B', 'VCC', 'IN-B-', 'IN-B+', 'IN-A-', 'IN-A+', 'IN3-', 'IN3+', 'IN4-', 'IN4+', 'GND', 'OUT4', 'OUT3'], 136, simHC, opType, pxD);
          else if (isSingleC) eC2.pins = dipPinSet(['EMIT OUT', 'IN+', 'IN-', 'VCC-', 'BALANCE', 'BAL/STROBE', 'COL OUT', 'VCC+'], 136, simHC, opType, pxD);
          else eC2.pins = dipPinSet(['OUT1', 'IN1-', 'IN1+', 'GND', 'IN2+', 'IN2-', 'OUT2', 'VCC'], 136, simHC, opType, pxD);
          eC2.sim = cloneSim('lm393', 136, simHC, cp[4]);
          setIdentity(eC2, cp[0] + ' comparator (' + cp[1] + ', open-collector outputs).', cp[3], cp[0] + ' comparator datasheet');
          out.push(eC2);
        });
      });
    });

    // Display variants 48 + motor variants 42 + LED strips 128
    /* Per-module interfaces only (no blanket I2C/SPI/Parallel triplication of nonexistent SKUs) */
    [['1.3 inch OLED SH1106', 'oled-ssd1306', ['I2C', 'SPI']], ['2.42 inch OLED', 'oled-ssd1306', ['I2C', 'SPI']], ['0.91 inch OLED', 'oled-ssd1306', ['I2C', 'SPI']],
     ['1.8 inch TFT ST7735', 'oled-ssd1306', ['SPI']], ['2.8 inch TFT ILI9341', 'ili9341-tft', ['SPI']],
     ['20x4 LCD I2C', 'lcd-16x2', ['I2C', 'Parallel']], ['1602 LCD blue backlight', 'lcd-16x2', ['I2C', 'Parallel']],
     ['8x8 LED matrix MAX7219', 'max7219', ['SPI']], ['7-segment 4-digit TM1637', 'tm1637', ['2-wire']]].forEach(function (dp) {
      dp[2].forEach(function (iface) {
        ['3.3V', '5V'].forEach(function (vs) {
          var ed = famEntry(dp[1], 'display-module-' + L.slugify(dp[0].replace('.', '')) + '-' + iface.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + vs.toLowerCase().replace('.', ''),
            dp[0] + ' (' + iface + ', ' + vs + ')', 'Actuators & Displays',
            [['Module', dp[0]], ['Interface', iface], ['Supply', vs]], {});
          if (/OLED/.test(dp[0])) { ed.sim = Object.assign({}, ed.sim, { w: 190, h: /0\.91/.test(dp[0]) ? 99 : 154 }); ed.specs = ed.specs.concat([['Controller', /SH1106/.test(dp[0]) ? 'SH1106' : /2\.42/.test(dp[0]) ? 'SSD1309' : 'SSD1306'], ['Resolution', /0\.91/.test(dp[0]) ? '128×32' : '128×64']]); } // per-size sim (strip 190x99 / wide 190x154) + true controller (was inherited SSD1306 128x64 specs)
          // TFTs have no core entry yet — override pins so poster/Studio don't inherit the OLED I2C row
          if (/ST7735/.test(dp[0])) { ed.sim = Object.assign({}, ed.sim, { w: 150, h: 235 }); ed.pins = [['VCC','VCC','power','3.3-5 V supply'],['GND','GND','power','Ground'],['CS','CS','spi','SPI chip select'],['RST','RST','digital','Reset'],['DC','DC','digital','Data/command'],['SDA','SDA','spi','SPI MOSI data'],['SCK','SCK','spi','SPI clock'],['LED','LED','power','Backlight enable']] /* real 1.8in module order W-E (was reversed, matching wrong silk) */.map(function (a, i) { return P([a[0], a[1], a[2], a[3], Math.round(ed.sim.w * (22 + i * 14) / 150), 7]); }); ed.familySlug = null; ed.aliases = ed.aliases.filter(function (a) { return !/oled|ssd1306|128x64/i.test(a); }).concat(['st7735']); ed.summary = '1.8 inch TFT colour LCD (ST7735, 128x160, SPI) — compact display for mini dashboards and handhelds.'; ed.voltage = '3.3V logic · SPI'; ed.datasheet = { label: 'ST7735 datasheet search', url: dk('ST7735 datasheet'), status: null, verified: null }; ed.specs = ed.specs.concat([['Controller', 'ST7735'], ['Resolution', '128×160'], ['Interface', 'SPI']]); } // own identity (was SSD1306 OLED template text/datasheet)
          if (/ILI9341/.test(dp[0])) ed.pins = [['VCC','VCC','power','3.3 V supply'],['GND','GND','power','Ground'],['CS','CS','spi','Display SPI CS'],['RST','RST','digital','Reset'],['DC','DC','digital','Data/command'],['MOSI','MOSI','spi','Display MOSI'],['SCK','SCK','spi','Display SCK'],['LED','LED','power','Backlight'],['MISO','MISO','spi','Display MISO'],['T_CLK','T_CLK','spi','Touch SCK'],['T_CS','T_CS','spi','Touch CS'],['T_DI','T_DI','spi','Touch MOSI'],['T_DO','T_DO','spi','Touch MISO'],['PEN','PEN','digital','Touch interrupt']].map(function (a, i) { return P([a[0], a[1], a[2], a[3], 11, Math.round(13 + i * 6.9)]); });
          if (iface === 'SPI' && /OLED/.test(dp[0])) ed.pins = [['GND','GND','power','Ground',24,15],['VCC','VCC','power','3.3-5 V supply',48,15],['SCK','SCK','spi','SPI clock',71,15],['SDA','SDA','spi','SPI MOSI data',95,15],['RES','RES','digital','Reset',119,15],['DC','DC','digital','Data/command',143,15],['CS','CS','spi','SPI chip select',167,15]] /* generic-module silk order GND VCC SCK SDA RES DC CS at art centres (was CS/DC/RES first) */.map(function (a) { return P(a); }); // 7-pin SPI form — never the inherited 4-pin I2C list
          if (iface === 'Parallel') ed.pins = ['VSS','VDD','V0','RS','RW','E','D0','D1','D2','D3','D4','D5','D6','D7','A','K'].map(function (id, i2) { return P([id, id, id === 'VSS' || id === 'VDD' || id === 'A' || id === 'K' ? 'power' : 'digital', 'HD44780 parallel pin ' + id, 24 + i2 * 8, /20x4/.test(dp[0]) ? 3 : 4]); }); // bare parallel LCD: 16-pin top header at art pitch (was drifting ~1 pitch by pin K)
          if (/MAX7219/.test(dp[0])) { ed.sim = Object.assign({}, ed.sim, { w: 156, h: 156 }); ed.pins = ed.pins.map(function (pp, pi) { var mp = [[7, 41], [7, 59], [7, 77], [7, 95], [7, 113], [150, 41]][pi]; return mp ? P([pp.id, pp.name, pp.type, pp.desc, mp[0], mp[1]]) : pp; }); } // matrix art header pads (core template fractions drifted ~1 pitch at CLK)
          out.push(ed);
        });
      });
    });
    [['MG996R servo', 'sg90-servo'], ['SG90 continuous 360 servo', 'sg90-servo'], ['130 toy DC motor', 'dc-motor'], ['RF-370 DC motor', 'dc-motor'], ['NEMA17 stepper motor', 'stepper-28byj48'], ['Coin vibration motor', 'dc-motor'], ['5015 blower fan', 'dc-motor']].forEach(function (mo) {
      ['5V', '12V'].forEach(function (vs) {
        ['Standard', 'High-torque', 'Low-noise'].forEach(function (v) {
          var em = famEntry(mo[1], 'motor-module-' + L.slugify(mo[0]) + '-' + vs.toLowerCase() + '-' + v.toLowerCase().replace('-', ''),
            mo[0] + ' — ' + vs + ' ' + v, 'Actuators & Displays',
            [['Motor', mo[0]], ['Supply', vs], ['Variant', v]], {});
          // NEMA17 is BIPOLAR (A+/A-/B+/B-) — never the 28BYJ unipolar ULN2003 pin set it inherited by template rotation
          if (/NEMA17/.test(mo[0])) em.pins = [['A+','A+','power','Coil A +',44,131],['A-','A-','power','Coil A −',40,141],['B+','B+','power','Coil B +',51,150],['B-','B-','power','Coil B −',58,156]].map(function (a) { return P(a); }); // contain-fit mapped wire tips (template sim 264x168 vs art 240x190)
          if (/coin/i.test(mo[0])) em.pins = em.pins.map(function (pp, pi) { return P([pp.id, pp.id === 'M+' ? '+' : pp.id === 'M-' ? '−' : pp.name, pp.type, pp.desc, pi === 0 ? 123 : 123, pi === 0 ? 33 : 57]); }); // coin leads exit EAST
          if (/5015/.test(mo[0])) em.pins = em.pins.map(function (pp, pi) { return P([pi === 0 ? '+' : '−', pp.name, pp.type, pp.desc, pi === 0 ? 60 : 66, 88]); }); // blower wire tips at south edge
          if (/130 toy/.test(mo[0])) em.pins = em.pins.map(function (pp, pi) { return P([pp.id, pp.name, pp.type, pp.desc, 13, pi === 0 ? 28 : 65]); }); // 130-motor rear lugs (canonical fractions)
          out.push(em);
        });
      });
    });
    /* Solar panels: real voltage×power sizes only (batch 23 catalog expansion) */
    [['5V', '0.5W', '110 × 70 mm'], ['5V', '1W', '135 × 90 mm'], ['6V', '1W', '140 × 95 mm'], ['6V', '2W', '160 × 110 mm'], ['6V', '3W', '200 × 130 mm'], ['12V', '2W', '200 × 140 mm'], ['12V', '5W', '250 × 170 mm'], ['18V', '10W', '350 × 230 mm']].forEach(function (sp) {
      out.push(famEntry('solar-panel', 'solar-panel-' + sp[0].toLowerCase() + '-' + sp[1].toLowerCase().replace('.', ''), 'Solar Panel ' + sp[0] + ' ' + sp[1], 'Power & Modules',
        [['Voltage', sp[0]], ['Power', sp[1]], ['Approx size', sp[2]], ['Cells', 'Monocrystalline']], { voltage: sp[0], watt: sp[1] }));
    });

    /* Addressable LED strips: allow-list only (CU LED audit). Mono-color addressable SKUs and 12V WS2812B
       do not exist; pixels are RGB (or RGBW). 3-wire input pins + ws2812 behavior, never discrete A/K LED pins. */
    function stripPins(supplyName, fourth) {
      // Positions match the drawn west-end pads on the 240x90 strip canvas (sim matched): GND(34,30) DIN(34,45) +5V(34,60)
      // top→bottom per art silk. (Batch 34: was 5V@99 — below the component box — DIN@74, GND@49, all off-pad.)
      var base = [
        P(['5V', supplyName, 'power', 'Strip input +' + supplyName.replace('+', '') + ' (pos at connector end)', 34, 60]),
        P(['DIN', 'DIN', 'digital', 'Data in (far end: DOUT to next strip)', 34, 45]),
        P(['GND', 'GND', 'power', 'Ground', 34, 30])
      ];
      if (fourth) base.push(P(['W', 'W', 'digital', 'White channel / backup data conductor (far-end out pad)', 232, 45]));
      return base;
    }
    [[30, 60, 144], ].forEach(function (densList) {
      densList.forEach(function (dens) {
        ['0.5m', '1m', '2m', '5m'].forEach(function (len) {
          var eS = famEntry('ws2812b', 'led-strip-ws2812b-rgb-' + len.replace('.', '') + '-' + dens + 'pxm-5v',
            'LED Strip WS2812B RGB ' + len + ' ' + dens + 'px/m 5V', 'Actuators & Displays',
            [['Chip', 'WS2812B (addressable RGB)'], ['Length', len], ['Density', dens + ' px/m'], ['Supply', '5V'], ['Cut', 'Every pixel']], {});
          eS.sim = Object.assign({}, eS.sim, { w: 240, h: 90 }); eS.pins = stripPins('+5V', false); // strips stay landscape (core ws2812b sim is now square 148)
          out.push(eS);
        });
      });
    });
    [[30, 60], ].forEach(function (densList) {
      densList.forEach(function (dens) {
        ['1m', '5m'].forEach(function (len) {
          var e5 = famEntry('ws2812b', 'led-strip-ws2811-rgb-' + len.replace('.', '') + '-' + dens + 'pxm-5v',
            'LED Strip WS2811 RGB ' + len + ' ' + dens + 'px/m 5V', 'Actuators & Displays',
            [['Chip', 'WS2811 (external driver per pixel)'], ['Length', len], ['Density', dens + ' px/m'], ['Supply', '5V'], ['Rate', '400 kbps default'], ['Cut', 'Every pixel']], {});
          e5.sim = Object.assign({}, e5.sim, { w: 240, h: 90 }); e5.pins = stripPins('+5V', false);
          e5.familySlug = null; e5.datasheet = { label: 'WS2811 datasheet search', url: dk('WS2811 datasheet'), status: null, verified: null }; // was inheriting WS2812B datasheet
          e5.summary = 'WS2811 addressable RGB strip (external driver IC per pixel, 400 kbps default). Cut every pixel; 3-wire JST-SM input.';
          e5.voltage = '5V · 400 kbps';
          e5.specs = [['Chip', 'WS2811 (external driver per pixel)'], ['Length', len], ['Density', dens + ' px/m'], ['Supply', '5V'], ['Rate', '400 kbps default (800 kHz mode available)'], ['Cut', 'Every pixel']];
          out.push(e5);
          var e12 = famEntry('ws2812b', 'led-strip-ws2811-rgb-' + len.replace('.', '') + '-' + dens * 3 + 'ledm-12v',
            'LED Strip WS2811 RGB ' + len + ' ' + dens * 3 + ' LED/m 12V (grouped-3)', 'Actuators & Displays',
            [['Chip', 'WS2811 (external driver per 3 LEDs)'], ['Length', len], ['Density', dens * 3 + ' LED/m = ' + dens + ' px/m'], ['Supply', '12V'], ['Rate', '400 kbps default'], ['Cut', 'Every 3 LEDs = 1 pixel']], {});
          e12.sim = Object.assign({}, e12.sim, { w: 240, h: 90 }); e12.pins = stripPins('+12V', false);
          e12.familySlug = null; e12.datasheet = { label: 'WS2811 datasheet search', url: dk('WS2811 datasheet'), status: null, verified: null };
          e12.summary = 'WS2811 addressable RGB strip, 12 V grouped-3 form (one driver per 3 LEDs). Cut every 3 LEDs; 400 kbps default.';
          e12.voltage = '12V · 400 kbps';
          e12.specs = [['Chip', 'WS2811 (external driver per 3 LEDs)'], ['Length', len], ['Density', dens * 3 + ' LED/m = ' + dens + ' px/m'], ['Supply', '12V'], ['Rate', '400 kbps default (800 kHz mode available)'], ['Cut', 'Every 3 LEDs = 1 pixel']];
          out.push(e12);
        });
      });
    });
    [[30, 60], ].forEach(function (densList) {
      densList.forEach(function (dens) {
        ['1m', '5m'].forEach(function (len) {
          var eW = famEntry('ws2812b', 'led-strip-sk6812-rgbw-' + len.replace('.', '') + '-' + dens + 'pxm-5v',
            'LED Strip SK6812 RGBW ' + len + ' ' + dens + 'px/m 5V', 'Actuators & Displays',
            [['Chip', 'SK6812 RGBW (addressable, 4-wire)'], ['Length', len], ['Density', dens + ' px/m'], ['Supply', '5V'], ['Cut', 'Every pixel']], {});
          eW.sim = Object.assign({}, eW.sim, { w: 240, h: 90 }); eW.pins = stripPins('+5V', true);
          out.push(eW);
        });
      });
    });

    _catalog = out;
    return out;
  }

  function bySlugAll(slug) {
    var c = generateCatalog();
    for (var i = 0; i < c.length; i++) if (c[i].slug === slug) return c[i];
    return null;
  }

  /* ---------------- Studio presets (Cluster S curriculum, mapped) ---------------- */
  var PRESETS = [
    { id: 'blink', title: '01 · Blink an LED', difficulty: '★☆☆☆☆', time: '20 min', node: 'arduino-uno',
      desc: 'D9 → 220 Ω resistor → LED anode; cathode → GND. The controller toggles D9 every 500 ms. Watch the resistor drop in the net voltages.',
      code: 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED, HIGH); delay(500);\n  digitalWrite(LED, LOW);  delay(500);\n}',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 80, params: { mode: 'blink' } },
        { k: 'r1', slug: 'resistor', x: 380, y: 120, params: { ohms: 220 } },
        { k: 'led1', slug: 'led-5mm', x: 560, y: 110, params: { vf: 2.0 } }],
      wires: [['uno', 'D9', 'r1', '1'], ['r1', '2', 'led1', 'A'], ['led1', 'K', 'uno', 'GND'], ['uno', '5V', 'uno', 'GND'].slice(0, 0)] },
    { id: 'traffic', title: '02 · Traffic light', difficulty: '★☆☆☆☆', time: '40 min', node: 'arduino-uno',
      desc: 'Three LEDs on D9 (red), D10 (yellow), D11 (green), each with its own 220 Ω resistor. Green 2 s → yellow 0.7 s → red 2 s, loop.',
      code: 'int pins[] = {11, 10, 9}; // G Y R\nfor (int i = 0; i < 3; i++) pinMode(pins[i], OUTPUT);\nvoid loop() {\n  setLight(0); delay(2000);\n  setLight(1); delay(700);\n  setLight(2); delay(2000);\n}',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 70, params: { mode: 'traffic' } },
        { k: 'rg', slug: 'resistor', x: 360, y: 50, params: { ohms: 220 } }, { k: 'ry', slug: 'resistor', x: 360, y: 140, params: { ohms: 220 } }, { k: 'rr', slug: 'resistor', x: 360, y: 230, params: { ohms: 220 } },
        { k: 'lg', slug: 'led-5mm', x: 540, y: 40, params: { vf: 2.2, colorHex: '#30d158' } }, { k: 'ly', slug: 'led-5mm', x: 540, y: 145, params: { vf: 2.1, colorHex: '#ffd60a' } }, { k: 'lr', slug: 'led-5mm', x: 540, y: 250, params: { vf: 2.0, colorHex: '#ff453a' } }],
      wires: [['uno', 'D11', 'rg', '1'], ['rg', '2', 'lg', 'A'], ['lg', 'K', 'uno', 'GND'],
              ['uno', 'D10', 'ry', '1'], ['ry', '2', 'ly', 'A'], ['ly', 'K', 'uno', 'GND'],
              ['uno', 'D9', 'rr', '1'], ['rr', '2', 'lr', 'A'], ['lr', 'K', 'uno', 'GND']] },
    { id: 'servo-pot', title: '03 · Servo from a potentiometer', difficulty: '★★☆☆☆', time: '45 min', node: 'arduino-uno',
      desc: 'Potentiometer across 5 V/GND, wiper into A0. The sketch maps A0 (0–1023) to 0–180° and writes it to the SG90 on D9 every 50 ms — drag the pot slider.',
      code: '#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); Serial.begin(9600); }\nvoid loop() {\n  int deg = map(analogRead(A0), 0, 1023, 0, 180);\n  s.write(deg);\n  Serial.println(deg);\n  delay(50);\n}',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 80, params: { mode: 'servoFollow' } },
        { k: 'pot', slug: 'potentiometer', x: 350, y: 90, params: { wiper: 50, totalOhms: 10000 } },
        { k: 'servo', slug: 'sg90-servo', x: 580, y: 110, params: { targetDeg: 90, angle: 90 } }],
      wires: [['uno', '5V', 'pot', '1'], ['pot', '3', 'uno', 'GND'], ['pot', '2', 'uno', 'A0'],
              ['uno', 'D9', 'servo', 'SIG'], ['uno', '5V', 'servo', 'VCC'], ['servo', 'GND', 'uno', 'GND']] },
    { id: 'temp-station', title: '04 · Temperature station (DHT22 + OLED)', difficulty: '★★☆☆☆', time: '60–90 min', node: 'arduino-uno',
      desc: 'DHT22 on D2 with its sliders, OLED on the I2C bus (A4/A5). The UNO reads the DHT22 every 2 s, logs to Serial and mirrors the values onto the OLED.',
      code: 'DHT dht(2, DHT22);\nvoid setup() { Serial.begin(9600); dht.begin(); }\nvoid loop() {\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  Serial.print(t); Serial.print(" C  ");\n  Serial.print(h); Serial.println(" %RH");\n  delay(2000);\n}',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 80, params: { mode: 'sensorLog' } },
        { k: 'dht', slug: 'dht22', x: 360, y: 80, params: { tempC: 24, humidity: 45 } },
        { k: 'oled', slug: 'oled-ssd1306', x: 570, y: 100, params: {} }],
      wires: [['uno', '5V', 'dht', 'VCC'], ['uno', 'D2', 'dht', 'DAT'], ['dht', 'GND', 'uno', 'GND'],
              ['uno', '5V', 'oled', 'VCC'], ['oled', 'GND', 'uno', 'GND'], ['uno', 'A4', 'oled', 'SDA'], ['uno', 'A5', 'oled', 'SCL']] },
    { id: 'ultrasonic', title: '05 · Ultrasonic parking sensor', difficulty: '★★☆☆☆', time: '60 min', node: 'arduino-uno',
      desc: 'HC-SR04 distance slider drives zone logic: >100 cm green (D5), 50–100 yellow (D6) + slow beep, <50 red (D7) + fast beep. Drag the distance slider.',
      code: 'long cm = pulseIn(ECHO_PIN, HIGH) * 0.0343 / 2;\nif (cm > 100)      green();\nelse if (cm > 50)  yellowBeep();\nelse                redAlarm();',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 30, y: 70, params: { mode: 'ultrasonic' } },
        { k: 'sonar', slug: 'hc-sr04', x: 330, y: 90, params: { distanceCm: 85 } },
        { k: 'rg', slug: 'resistor', x: 540, y: 30, params: { ohms: 220 } }, { k: 'ry', slug: 'resistor', x: 540, y: 120, params: { ohms: 220 } }, { k: 'rr', slug: 'resistor', x: 540, y: 210, params: { ohms: 220 } },
        { k: 'lg', slug: 'led-5mm', x: 700, y: 20, params: { vf: 2.2, colorHex: '#30d158' } }, { k: 'ly', slug: 'led-5mm', x: 700, y: 125, params: { vf: 2.1, colorHex: '#ffd60a' } }, { k: 'lr', slug: 'led-5mm', x: 700, y: 230, params: { vf: 2.0, colorHex: '#ff453a' } },
        { k: 'buzz', slug: 'buzzer-active', x: 700, y: 250, params: { pitchHz: 2000 } }],
      wires: [['uno', '5V', 'sonar', 'VCC'], ['uno', 'D9', 'sonar', 'TRIG'], ['sonar', 'ECHO', 'uno', 'D8'], ['sonar', 'GND', 'uno', 'GND'],
              ['uno', 'D5', 'rg', '1'], ['rg', '2', 'lg', 'A'], ['lg', 'K', 'uno', 'GND'],
              ['uno', 'D6', 'ry', '1'], ['ry', '2', 'ly', 'A'], ['ly', 'K', 'uno', 'GND'],
              ['uno', 'D7', 'rr', '1'], ['rr', '2', 'lr', 'A'], ['lr', 'K', 'uno', 'GND'],
              ['uno', 'D9', 'buzz', 'VCC'], ['buzz', 'GND', 'uno', 'GND']] },
    { id: 'ldr-dimmer', title: '06 · Light dimmer (LDR + PWM)', difficulty: '★★☆☆☆', time: '60 min', node: 'arduino-uno',
      desc: 'LDR + 10 kΩ divider into A0; the sketch inverts it — darkness raises PWM on D9, brightening the LED. Drag the lux slider and watch.',
      code: 'int raw = analogRead(A0);\nint pwm = map(raw, 0, 1023, 255, 0);\nanalogWrite(9, pwm);\nSerial.println(raw);',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 80, params: { mode: 'ldrDimmer' } },
        { k: 'ldr', slug: 'ldr', x: 350, y: 70, params: { lux: 300 } },
        { k: 'rdiv', slug: 'resistor', x: 350, y: 170, params: { ohms: 10000 } },
        { k: 'r1', slug: 'resistor', x: 580, y: 120, params: { ohms: 220 } },
        { k: 'led1', slug: 'led-5mm', x: 740, y: 110, params: { vf: 2.0 } }],
      wires: [['uno', '5V', 'ldr', '1'], ['ldr', '2', 'uno', 'A0'], ['ldr', '2', 'rdiv', '1'], ['rdiv', '2', 'uno', 'GND'],
              ['uno', 'D9', 'r1', '1'], ['r1', '2', 'led1', 'A'], ['led1', 'K', 'uno', 'GND']] },
    { id: 'rc555', title: '07 · 555 astable timer (no MCU!)', difficulty: '★★☆☆☆', time: '45 min', node: 'ne555',
      desc: 'Pure analog timing: RA/RB/C set f = 1.44/((RA+2RB)·C) ≈ 1.5 Hz. The 555 output blinks the LED — no code, just RC. Adjust RA/RB/C in the inspector.',
      code: '// No code — analog astable.\n// f  = 1.44 / ((RA + 2·RB) · C)\n// duty = (RA + RB) / (RA + 2·RB)\n// RA=1k, RB=47k, C=10µF → ~1.5 Hz',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 30, y: 300, params: { mode: 'blink' } },
        { k: 'ic', slug: 'ne555', x: 380, y: 80, params: { raOhms: 1000, rbOhms: 47000, cFarad: 1e-5 } },
        { k: 'ra', slug: 'resistor', x: 560, y: 30, params: { ohms: 1000 } },
        { k: 'rb', slug: 'resistor', x: 560, y: 120, params: { ohms: 47000 } },
        { k: 'cap', slug: 'capacitor', x: 560, y: 215, params: { chargeV: 3 } },
        { k: 'rled', slug: 'resistor', x: 560, y: 320, params: { ohms: 220 } },
        { k: 'led1', slug: 'led-5mm', x: 700, y: 315, params: { vf: 2.0 } }],
      wires: [['uno', '5V', 'ic', '8'], ['ic', '1', 'uno', 'GND'], ['uno', '5V', 'ra', '1'], ['ra', '2', 'ic', '7'], ['ic', '7', 'rb', '1'], ['rb', '2', 'ic', '6'],
              ['ic', '6', 'ic', '2'], ['ic', '6', 'cap', '+'], ['cap', '-', 'uno', 'GND'], ['ic', '5', 'cap', '+'].slice(0, 3).concat([]),
              ['ic', '3', 'rled', '1'], ['rled', '2', 'led1', 'A'], ['led1', 'K', 'uno', 'GND']] },
    { id: 'burglar', title: '08 · PIR burglar alarm', difficulty: '★★★☆☆', time: '90 min', node: 'arduino-uno',
      desc: 'PIR on D2 senses motion (toggle in the inspector). Motion triggers the buzzer and red LED until disarmed. Real PIRs also need 30–60 s warm-up — simulated away here.',
      code: 'if (digitalRead(2) == HIGH) {\n  tone(9, 2000); digitalWrite(8, HIGH);\n} else {\n  noTone(9); digitalWrite(8, LOW);\n}\ndelay(100);',
      build: [
        { k: 'uno', slug: 'arduino-uno', x: 40, y: 80, params: { mode: 'burglar' } },
        { k: 'pir', slug: 'pir-hc-sr501', x: 360, y: 90, params: { motion: 0 } },
        { k: 'r1', slug: 'resistor', x: 560, y: 90, params: { ohms: 220 } },
        { k: 'led1', slug: 'led-5mm', x: 700, y: 80, params: { vf: 2.0 } },
        { k: 'buzz', slug: 'buzzer-active', x: 700, y: 180, params: { pitchHz: 2500 } }],
      wires: [['uno', '5V', 'pir', 'VCC'], ['pir', 'OUT', 'uno', 'D2'], ['pir', 'GND', 'uno', 'GND'],
              ['uno', 'D8', 'r1', '1'], ['r1', '2', 'led1', 'A'], ['led1', 'K', 'uno', 'GND'],
              ['uno', 'D9', 'buzz', 'VCC'], ['buzz', 'GND', 'uno', 'GND']] }
  ];
  // fix rc555 preset CTRL wire (pin5 to GND via cap node is schematic-only; keep simple: tie pin5 to GND net through cap-)
  PRESETS.forEach(function (p) {
    if (p.id === 'rc555') {
      p.wires = p.wires.filter(function (w) { return !(w[0] === 'ic' && w[1] === '5'); });
      p.wires.push(['ic', '5', 'uno', 'GND']);
      p.wires.push(['ic', '4', 'uno', '5V']); // RESET tied high (555 article wiring note)
    }
    if (p.id === 'blink') p.wires = p.wires.filter(function (w) { return w[2] !== undefined; });
  });

  var PROJECTS = [
    { t: 'Blink LED', d: '★☆☆☆☆', time: '20 min', preset: 'blink', parts: ['arduino-uno', 'led-5mm', 'resistor'], blurb: 'Polarity, current-limiting resistor, and the digitalWrite loop.' },
    { t: 'Traffic Light', d: '★☆☆☆☆', time: '40 min', preset: 'traffic', parts: ['arduino-uno', 'led-5mm', 'resistor'], blurb: 'Three outputs sequenced in time; one resistor per LED.' },
    { t: 'Temperature Station', d: '★★☆☆☆', time: '60–90 min', preset: 'temp-station', parts: ['dht22', 'oled-ssd1306', 'arduino-uno'], blurb: '2 s sample limit, I2C display, pull-ups — in the simulator.' },
    { t: 'Ultrasonic Parking Sensor', d: '★★☆☆☆', time: '60 min', preset: 'ultrasonic', parts: ['hc-sr04', 'led-5mm', 'buzzer-active'], blurb: 'Echo-time → distance zones with escalating alerts.' },
    { t: 'Servo Radar', d: '★★★☆☆', time: '90 min', preset: '', parts: ['sg90-servo', 'hc-sr04', 'arduino-uno'], blurb: 'Sweep 15°→165°, ping at each angle, plot Serial.' },
    { t: '555 RC Timer', d: '★★☆☆☆', time: '45 min', preset: 'rc555', parts: ['ne555', 'capacitor', 'led-5mm'], blurb: 'MCU-free timing: f = 1.44/((RA+2RB)·C), proven by blinking.' },
    { t: 'Soil-Moisture Irrigation', d: '★★★☆☆', time: '90 min', preset: '', parts: ['soil-capacitive', 'relay-1ch', 'arduino-uno'], blurb: 'Hysteresis control + relay switching; calibrate dry/wet first.' },
    { t: 'Light Dimmer', d: '★★☆☆☆', time: '60 min', preset: 'ldr-dimmer', parts: ['ldr', 'led-5mm', 'potentiometer'], blurb: 'Voltage divider nonlinearity meets PWM brightness.' },
    { t: 'Weather Station', d: '★★★☆☆', time: '90–120 min', preset: 'temp-station', parts: ['bme280', 'oled-ssd1306'], blurb: 'Shared I2C bus (0x76 + 0x3C), pressure → altitude.' },
    { t: 'Bluetooth ESP32 Control', d: '★★★★☆', time: '2 h', preset: '', parts: ['esp32-devkit', 'hc-05', 'led-5mm'], blurb: 'Wireless command parsing — virtual BT terminal in sim.' },
    { t: 'Burglar Alarm PIR', d: '★★★☆☆', time: '90 min', preset: 'burglar', parts: ['pir-hc-sr501', 'buzzer-active', 'pushbutton'], blurb: 'Interrupts, arm/disarm state, alarm latch.' },
    { t: 'Plant Monitor (capstone)', d: '★★★★☆', time: '2–2.5 h', preset: '', parts: ['soil-capacitive', 'ldr', 'dht22', 'oled-ssd1306'], blurb: 'Multi-sensor fusion with priority logic — the full stack.' }
  ];

  var CATEGORIES = ['Microcontrollers', 'Sensors', 'Actuators & Displays', 'Passive Components', 'Power & Modules', 'Phones & Computers'];

  // bySlugCore: callable lookup fn(slug)->entry WITH the slug->entry map attached as properties,
  // so both DATA.bySlugCore(slug) and DATA.bySlugCore[slug] work (Learn.jsx crashed calling the plain map object).
  var bySlugCoreFn = function (slug) { return bySlug[slug]; };
  Object.keys(bySlug).forEach(function (k) { bySlugCoreFn[k] = bySlug[k]; });

  return {
    CORE: CORE, CORE_SLUGS: CORE_SLUGS, bySlugCore: bySlugCoreFn, generateCatalog: generateCatalog,
    bySlugAll: bySlugAll, PRESETS: PRESETS, PROJECTS: PROJECTS, CATEGORIES: CATEGORIES, dk: dk
  };
});

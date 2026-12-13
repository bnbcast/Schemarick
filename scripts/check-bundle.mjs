/* Bundle budget gate over dist/assets (BH/AN): fail if JS/CSS gzip budgets exceeded. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const FAIL = { jsGzip: 375000, cssGzip: 19500, totalRaw: 1373000 }; // +2026-12-13 MFRC522 SPI register/FIFO/card engine + honest MFRC522 library shim + same-tick CS/RST latch visibility in spiTransfer; +2026-12-13 BME280/BMP280 bus model (calibration registers + ADC synthesis inverting the Adafruit integer compensation, int8_t tokenizer types); +2026-12-13 SPI device wave (MAX31855/MCP3008/MAX31865 over new spiTransfer API + ROLES sck/miso/mosi/ss entries for Uno/Mega/ESP32/Pico/NodeMCU/Teensy/BluePill + CS-edge frame reset + MCP3008 HUD); +2026-12-13 I2C device wave v2 (PCF8574/MCP23017/PCA9685/DS3231/24C02 register models over findBusDevice + phase-1 output drivers + phase-2 state/HUD, demo-slider fallbacks); +2026-12-13 sketch casts/String/sizeof wave (C-style casts in parseUnary+castValue, sizeof types/exprs with raw decl type words, String()/F() with Arduino semantics, String methods, char-aware Serial printing; plus pre-existing fix: unary operator checks now require op tokens so string literals like "!" parse); +2026-12-13 instrument sink models (multimeter 10M / DSO138 1M / logic-analyzer D0-D7 dyn-edge sinks + gated state/HUD/art + inspector select control kind); +2026-12-13 A4988 STEP/DIR dyn-edge driver (evalDynEdges a4988 branch: MS microstepping, edge counting, coil steering, wired-NEMA rotation + HUD); +2026-12-13 converter sim wave (evalConverter buck/boost for LM2596/XL4015/MT3608 + trim controls + HUD pills); +2026-12-13 poster white-sheet chrome (sheetChrome helper in PinoutPoster: white rect + name header + tag legend in all 5 layouts, explicit pill ink); +2026-12-13 OLED per-size forms (0.91 strip/wide/SPI order) + mobile crop guard CSS; +2026-12-13 Studio multi-select (drag-rectangle selection, shift-toggle, Ctrl+A, bulk deleteInstances + inspector/ctx-bar branches); +2026-12-13 sketch parser wave: compound assignment (+=,-=,*=,/=,%=,&=,|=,^=,<<=,>>=) + float-division typing (tokenizer float flags, exprIsFloat classifier, applyBin); +batch 41: sketch API completion (Serial input methods, LEDC/gpio/WiFiClient factories, trig) + Learn quiz rework; +batch 38: Ctrl+click library source viewer (sketch.js librarySource + Studio modal + CSS); +batch 33: parity-audit art branches (AHT20/VEML7700/CH340/AS608/PAM8403/MAX485 dedicated art) + pin-position alignment block; +batch 29: 28 new core parts (Pico 2 W, Nano Every, SCD41, VL53L4CD, BH1750, MLX90614, AS5600, VS1838B, INA226/INA3221, MCP3008, MT3608, AMS1117-3.3 module, BSS138 level shifter + sim behavior, NRF24L01+, HC-12, A4988, ST-LINK/V2, CP2102, TP5100, GC9A01 round TFT, MAX31865, PN532, MAX98357A, INMP441, USB-C PD trigger, 2S BMS, XT60) with photo-style art branches; +batch 28: sketch library shims (Servo/Stepper/LCD/SSD1306/U8g2/DHT/EEPROM/Wire/SPI/SoftwareSerial/OneWire/IR/MFRC522/NeoPixel/FastLED/WiFi/MQTT/JSON/HID/BLE stubs) + board roles for all controllers; +batch 26: TFT rewrites (ST7735/ILI9341/ST7789 bezels/FPC), W5500 top-face RJ45, WS2812 strip ends, DFPlayer silver socket; +batch 23: 36 new non-passive core entries (ESP32-S3/micro:bit/CAM, 11 sensors, 3 displays, multimeter/scope/analyzer/tools) + 8 solar variants; +CU batches 17-18: per-variant pin overrides (boards/sensors), RP2040-Zero branch, actuator redraws (solenoid/blower/TB6612); +batch 21: passives/discretes redraws (TO-220/TO-92/SOT-23, tantalum, V-chip, diodes, LED, buzzer, switches) // raised 2026-12: Studio checkpoints & context menu + Projects Workbench + Learn Curriculum redesign; +CU wave: 5 new core boards (R4 WiFi/Minima, Mega, Pico W/2) with full correct pin arrays + poster proportional-dot rendering; +CU batches 2-7: dedicated art branches per module family (servo/stepper/relay/radios/displays/power/breadboard) + 12 more core entries (ESP-01, HC-06, Teensy, DFPlayer, LM2596, solar, MAX31855, flame, DS18B20-probe, RGB LED, passive buzzer); +CU batches 8-10: photo-style 3/4 redraws (servo/NEMA17/28BYJ), relay-2ch/4ch cores, per-device opamp/logic pin tables
function walk(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}
let files;
try { files = walk('dist'); } catch (e) { console.error('FAIL no dist/ — run build first'); process.exit(1); }
if (!files.some((f) => f.endsWith('.html'))) { console.error('FAIL no dist/index.html — run build first'); process.exit(1); }
let js = 0, css = 0, total = 0, fail = false, shellCount = 0;
for (const f of files) {
  const norm = f.replace(/\\/g, '/');
  // Generated per-route shells (gen-path-shells.mjs) are copies of index.html — count once, via index.
  if (/dist\/(c|concepts|studio|explore|learn|quiz|tools|projects)(\/.+)?\/index\.html$/.test(norm) || /dist\/404\.html$/.test(norm)) { shellCount++; continue; }
  const b = readFileSync(f); const g = gzipSync(b).length; total += b.length;
  let bad = false;
  if (/\.js$/.test(f)) { js += g; bad = g > FAIL.jsGzip; }
  if (/\.css$/.test(f)) { css += g; bad = g > FAIL.cssGzip; }
  console.log((bad ? 'OVER ' : '    ') + f + ' raw=' + b.length + ' gzip=' + g);
  fail = fail || bad;
}
console.log(`route shells excluded: ${shellCount}`);
console.log(`JS gzip=${js} CSS gzip=${css} total raw=${total}`);
if (js > FAIL.jsGzip || css > FAIL.cssGzip || total > FAIL.totalRaw) fail = true;
console.log(fail ? 'BUNDLE FAIL' : 'BUNDLE PASS');
process.exit(fail ? 1 : 0);

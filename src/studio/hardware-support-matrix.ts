// SPDX-License-Identifier: MIT
/* Simulated vs physical output indicator (0635), permission guidance (0636),
 * and platform support matrix (0650) extracted from hardware-bridge.ts (0091).
 */

export type OutputSourceKind = 'simulated' | 'serial' | 'bluetooth' | 'websocket' | 'gamepad' | 'midi' | 'clipboard';

export interface OutputSourceBadge {
  kind: OutputSourceKind;
  label: string;
  detail: string;
  tone: 'sim' | 'hardware';
  color: string;
  ariaLabel: string;
}

/** Visual indicator model separating simulated output from live physical hardware. */
export function describeOutputSource(kind: OutputSourceKind): OutputSourceBadge {
  const table: Record<OutputSourceKind, Omit<OutputSourceBadge, 'kind' | 'ariaLabel'>> = {
    simulated: { label: 'SIM', detail: 'Virtual sketch simulation', tone: 'sim', color: '#38bdf8' },
    serial: { label: 'USB', detail: 'Web Serial hardware', tone: 'hardware', color: '#f59e0b' },
    bluetooth: { label: 'BLE', detail: 'Web Bluetooth hardware', tone: 'hardware', color: '#f59e0b' },
    websocket: { label: 'NET', detail: 'WebSocket relay hardware', tone: 'hardware', color: '#a78bfa' },
    gamepad: { label: 'PAD', detail: 'Browser Gamepad input', tone: 'hardware', color: '#f59e0b' },
    midi: { label: 'MIDI', detail: 'Web MIDI hardware', tone: 'hardware', color: '#f59e0b' },
    clipboard: { label: 'CLIP', detail: 'Clipboard input', tone: 'sim', color: '#94a3b8' }
  };
  const resolvedKind: OutputSourceKind = kind in table ? kind : 'simulated';
  const entry = table[resolvedKind];
  return {
    kind: resolvedKind,
    ...entry,
    ariaLabel: `${entry.tone === 'hardware' ? 'Live hardware' : 'Simulated'}: ${entry.detail}`
  };
}

export type HardwareApi = 'serial' | 'usb' | 'bluetooth' | 'midi';

export interface PermissionGuidance {
  title: string;
  steps: string[];
  retryable: boolean;
}

/** Actionable instructions for denied/blocked WebSerial/WebUSB/WebBLE/WebMIDI prompts. */
export function hardwarePermissionGuidance(api: HardwareApi, error?: unknown): PermissionGuidance {
  const name = error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const apiLabel = api === 'serial' ? 'Web Serial' : api === 'usb' ? 'WebUSB' : api === 'bluetooth' ? 'Web Bluetooth' : 'Web MIDI';
  const common = [
    'Use a secure context: https:// or http://localhost (not plain http on a LAN address).',
    'Click the Connect button directly - browsers reject requests that are not from a user gesture.',
    'Open the site permissions (padlock icon in the address bar) and allow the device permission.'
  ];
  if (/NotFoundError|no device|No port selected/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel}: no device selected`,
      steps: ['Plug the board in with a data-capable USB cable (not charge-only).', `Press Connect and pick the board's serial port.`, ...common.slice(0, 2)],
      retryable: true
    };
  }
  if (/SecurityError/i.test(name)) {
    return {
      title: `${apiLabel} blocked by browser security policy`,
      steps: ['Make sure the page is served over HTTPS or localhost.', 'Exit private/incognito mode or allow the device there.', ...common],
      retryable: true
    };
  }
  if (/NotAllowedError|Permission denied|denied/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel} permission denied`,
      steps: [...common, 'If you dismissed the picker, press Connect again and choose the port.', 'On managed machines an administrator policy may block serial devices.'],
      retryable: true
    };
  }
  if (/NetworkError|busy|Failed to open|access denied/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel} port busy or inaccessible`,
      steps: ['Close the Arduino IDE, PlatformIO monitor, or any other terminal using this port.', 'Unplug and replug the board, then press Connect again.', 'Windows: install the USB-serial driver (CH340, CP210x or FTDI).', 'Linux: add your user to the dialout group and install a udev rule.'],
      retryable: true
    };
  }
  return {
    title: `${apiLabel}: ${message || 'request failed'}`,
    steps: common,
    retryable: true
  };
}

export interface McuSupportEntry {
  id: string;
  name: string;
  usbBridge: string;
  bootloader: string;
  webSerial: 'supported' | 'driver' | 'native';
  notes: string;
}

export const SUPPORTED_MCUS: ReadonlyArray<McuSupportEntry> = Object.freeze([
  { id: 'uno', name: 'Arduino Uno R3 (ATmega328P)', usbBridge: 'ATmega16U2 USB-serial', bootloader: 'Optiboot (115200)', webSerial: 'supported', notes: '5 V logic; 32 KB flash / 2 KB SRAM.' },
  { id: 'nano', name: 'Arduino Nano (ATmega328P)', usbBridge: 'FTDI or CH340 clone', bootloader: 'Optiboot (57600 on clones)', webSerial: 'driver', notes: 'Clones need the CH340 driver on Windows/macOS.' },
  { id: 'mega', name: 'Arduino Mega 2560', usbBridge: 'ATmega16U2 USB-serial', bootloader: 'STK500 (115200)', webSerial: 'supported', notes: '5 V logic; 256 KB flash / 8 KB SRAM.' },
  { id: 'esp32', name: 'ESP32 DevKit', usbBridge: 'CP210x / CH340 / native USB', bootloader: 'esptool ROM loader (DTR/RTS)', webSerial: 'driver', notes: '3.3 V logic; needs driver for CP210x/CH340 variants.' },
  { id: 'esp8266', name: 'ESP8266 NodeMCU', usbBridge: 'CH340', bootloader: 'esptool ROM loader', webSerial: 'driver', notes: '3.3 V logic; CH340 driver required.' },
  { id: 'rp2040', name: 'Raspberry Pi Pico (RP2040)', usbBridge: 'Native USB CDC (BOOTSEL UF2)', bootloader: 'BOOTSEL mass storage / UF2', webSerial: 'native', notes: '3.3 V logic; double-tap RESET for BOOTSEL.' },
  { id: 'stm32', name: 'STM32 Blue Pill (STM32F103C8)', usbBridge: 'STM32Cube CDC or ST-Link', bootloader: 'STM32 ROM DFU / ST-Link', webSerial: 'driver', notes: '3.3 V logic; ST-Link or DFU recommended.' }
]);

export interface BrowserSupportEntry {
  name: string;
  webSerial: boolean;
  webUsb: boolean;
  webBluetooth: boolean;
  webMidi: boolean;
  notes: string;
}

export const SUPPORTED_BROWSERS: ReadonlyArray<BrowserSupportEntry> = Object.freeze([
  { name: 'Chrome (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Best support; HTTPS or localhost required.' },
  { name: 'Edge (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Chromium-based; same flags as Chrome.' },
  { name: 'Opera (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Chromium-based.' },
  { name: 'Firefox (desktop)', webSerial: false, webUsb: false, webBluetooth: false, webMidi: true, notes: 'No Web Serial/WebUSB/WebBLE; MIDI only. Use the simulation or the WebSocket relay.' },
  { name: 'Safari (macOS/iOS)', webSerial: false, webUsb: false, webBluetooth: true, webMidi: false, notes: 'No Web Serial; Web Bluetooth on newer Safari. Simulation or relay recommended.' },
  { name: 'Chrome (Android)', webSerial: false, webUsb: true, webBluetooth: true, webMidi: false, notes: 'No Web Serial; WebUSB/WebBLE device-dependent.' }
]);

export interface UsbDriverEntry {
  chip: string;
  boards: string;
  driver: string;
  notes: string;
}

export const USB_DRIVERS: Readonly<Record<'windows' | 'macos' | 'linux', ReadonlyArray<UsbDriverEntry>>> = Object.freeze({
  windows: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'Built-in usbser (Windows 10+)', notes: 'No extra driver needed.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'WCH CH341SER', notes: 'Install from wch.cn; old drivers can cause yellow-bang devices.' },
    { chip: 'CP2102 / CP2104', boards: 'ESP32 DevKit, some RP2040 adapters', driver: 'Silicon Labs CP210x VCP', notes: 'Install from silabs.com.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'FTDI VCP', notes: 'Windows Update usually installs it.' },
    { chip: 'STM32 CDC', boards: 'Blue Pill with USB CDC', driver: 'STMicroelectronics VCP or usbser', notes: 'ST-Link is more reliable for flashing.' }
  ]),
  macos: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'Built-in', notes: 'No extra driver needed.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'WCH CH34x VCP', notes: 'Required on many macOS versions; needs kext approval.' },
    { chip: 'CP210x', boards: 'ESP32 DevKit', driver: 'Silicon Labs CP210x VCP', notes: 'Built-in on macOS 10.15+; older versions need the driver.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'Built-in', notes: 'Apple FTDI driver ships with macOS.' }
  ]),
  linux: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'cdc_acm (kernel)', notes: 'Usually appears as /dev/ttyACM0.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'ch341 (kernel)', notes: 'Add a udev rule or join dialout group.' },
    { chip: 'CP210x', boards: 'ESP32 DevKit', driver: 'cp210x (kernel)', notes: 'Appears as /dev/ttyUSB0.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'ftdi_sio (kernel)', notes: 'Appears as /dev/ttyUSB0.' }
  ])
});

/** Detect browser + hardware API support from a user-agent string. */
export function browserHardwareSupport(userAgent: string): { browser: string; webSerial: boolean; webUsb: boolean; webBluetooth: boolean; webMidi: boolean; notes: string } {
  const ua = String(userAgent || '');
  const entry = SUPPORTED_BROWSERS.find((b) => ua && ua.toLowerCase().includes((b.name.split(' ')[0] ?? '').toLowerCase()))
    ?? { name: 'Unknown browser', webSerial: false, webUsb: false, webBluetooth: false, webMidi: false, notes: 'Unrecognized user agent; feature detection at runtime decides.' };
  return { browser: entry.name, webSerial: entry.webSerial, webUsb: entry.webUsb, webBluetooth: entry.webBluetooth, webMidi: entry.webMidi, notes: entry.notes };
}

/** Render the supported-MCU/browser/driver matrix as Markdown (docs + in-app help). */
export function formatHardwareSupportDoc(): string {
  const lines = ['## Supported MCUs', '', '| Board | USB bridge | Bootloader | Web Serial | Notes |', '| --- | --- | --- | --- | --- |'];
  for (const m of SUPPORTED_MCUS) lines.push(`| ${m.name} | ${m.usbBridge} | ${m.bootloader} | ${m.webSerial} | ${m.notes} |`);
  lines.push('', '## Supported browsers', '', '| Browser | Serial | USB | BLE | MIDI | Notes |', '| --- | --- | --- | --- | --- | --- |');
  for (const b of SUPPORTED_BROWSERS) lines.push(`| ${b.name} | ${b.webSerial ? 'yes' : 'no'} | ${b.webUsb ? 'yes' : 'no'} | ${b.webBluetooth ? 'yes' : 'no'} | ${b.webMidi ? 'yes' : 'no'} | ${b.notes} |`);
  for (const os of ['windows', 'macos', 'linux'] as const) {
    lines.push('', `## ${os} drivers`, '', '| Chip | Boards | Driver | Notes |', '| --- | --- | --- | --- |');
    for (const d of USB_DRIVERS[os]) lines.push(`| ${d.chip} | ${d.boards} | ${d.driver} | ${d.notes} |`);
  }
  lines.push('', '## Known limitations', '', '- Web Serial/WebUSB/WebBLE require a Chromium desktop browser over HTTPS or localhost.', '- iOS and Android cannot use Web Serial; use the simulator or the WebSocket relay.', '- Flashing over the browser bridge is board-specific and may require the vendor bootloader port.', '- One physical port can be held by only one app at a time (close the Arduino IDE monitor).');
  return lines.join('\n');
}


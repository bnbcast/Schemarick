import '../src/core/logic.ts';
import '../src/core/data.ts';
const D = globalThis.SCHEMARICK_DATA;
const cat = D.generateCatalog().filter((c) => c.cat === 'Microcontrollers');
for (const slug of ['arduino-uno-r4-wifi', 'arduino-uno-r4-minima', 'seeed-wio-terminal', 'adafruit-metro-m4', 'arduino-nano-33-iot', 'arduino-due', 'arduino-mkr-wifi-1010', 'teensy-40', 'teensy-41', 'stm32f411-blackpill', 'bbc-microbit', 'ic-bl602', 'ic-bk7231n', 'ic-cc2642r', 'ic-cyw43439', 'ic-rtl8720dn', 'ic-atwinc1500', 'arduino-nano-33-ble-sense']) {
  const c = cat.find((x) => x.slug === slug);
  if (!c) continue;
  console.log('###', slug, '|', c.name, '| aliases:', (c.aliases || []).join(', '));
  console.log('   specs:', JSON.stringify((c.specs || []).slice(0, 12)));
}

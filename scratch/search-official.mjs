import fs from 'node:fs';
import zlib from 'node:zlib';
const all = [];
for (const f of ['000', '001', '002']) all.push(...JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/kicad-pack/catalog/kicad-official-${f}.json.gz`))));
const terms = ['BL602', 'RTL8720', 'CC2642', 'ATWINC1500', 'RA4M1', 'MIMXRT1062', 'i.MX RT1062', 'BK7231', 'CYW43439', 'RV3028', 'PCF8563', 'DS1307', 'RP2350', 'ESP32-H2', 'ESP32-C6', 'ESP32-C5', 'ESP32-P4', 'ESP32-C2', 'ESP32-H4', 'ESP32-H21', 'ESP32-E22', 'ESP32-S31', 'STM32F411'];
for (const t of terms) {
  const hits = all.filter((p) => p.name.toUpperCase().includes(t.toUpperCase()) || (p.summary || '').toUpperCase().includes(t.toUpperCase()));
  console.log(`\n## ${t} (${hits.length})`);
  for (const h of hits.slice(0, 8)) console.log(' ', h.cat, '|', h.name, '|', h.source);
}

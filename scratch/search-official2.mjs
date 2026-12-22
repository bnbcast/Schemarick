import fs from 'node:fs';
import zlib from 'node:zlib';
const all = [];
for (const f of ['000', '001', '002']) all.push(...JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/kicad-pack/catalog/kicad-official-${f}.json.gz`))));
for (const cat of ['rf', 'cpu', 'timer', 'fpga']) {
  const hits = all.filter((p) => p.cat === cat && /ESP|MIMXRT|RA4|RP2350|STM32|NRF/i.test(p.name));
  console.log(`\n## ${cat} (${hits.length})`);
  console.log(hits.map((h) => h.name).slice(0, 60).join(', '));
}
const rfCounts = {};
for (const p of all.filter((x) => x.cat === 'rf')) { const lib = p.source.split(':')[1].split('/')[0]; rfCounts[lib] = (rfCounts[lib] || 0) + 1; }
console.log('\nrf libs', rfCounts);
const cpuCounts = {};
for (const p of all.filter((x) => x.cat === 'cpu')) { const lib = p.source.split(':')[1].split('/')[0]; cpuCounts[lib] = (cpuCounts[lib] || 0) + 1; }
console.log('\ncpu libs', cpuCounts);

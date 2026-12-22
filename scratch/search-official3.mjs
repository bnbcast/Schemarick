import fs from 'node:fs';
import zlib from 'node:zlib';
const all = [];
for (const f of ['000', '001', '002']) all.push(...JSON.parse(zlib.gunzipSync(fs.readFileSync(`public/kicad-pack/catalog/kicad-official-${f}.json.gz`))));
const want = (p) => {
  const m = p.source.match(/^kicad-symbols:([^/]+)\//);
  const lib = m && m[1];
  return lib === 'CPU_NXP_IMX' || lib === 'Timer_RTC' || lib === 'RF_Module' || (lib && lib.startsWith('MCU_'));
};
const hits = all.filter(want);
const libs = {};
for (const p of hits) {
  const f = (p.specs.find((s) => s[0] === 'Footprint') || [])[1];
  if (f) libs[f.split(':')[0]] = (libs[f.split(':')[0]] || 0) + 1;
}
console.log('symbols', hits.length);
console.log(Object.entries(libs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join('\n'));
console.log('\nTimer_RTC:', hits.filter((p) => p.source.includes('Timer_RTC/')).map((p) => p.name).join(', '));
console.log('\nRF_Module ESP:', hits.filter((p) => p.source.includes('RF_Module/') && /ESP|STM32WB/.test(p.name)).map((p) => p.name).join(', '));
console.log('\nCPU_NXP_IMX:', hits.filter((p) => p.source.includes('CPU_NXP_IMX/')).map((p) => p.name).join(', '));

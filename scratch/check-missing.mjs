import fs from 'node:fs';
import path from 'node:path';
const OFF = 'scratch/kicad-mcu/official';
const libs = fs.readdirSync(path.join(OFF, 'kicad-symbols')).filter((x) => x.endsWith('.kicad_symdir'));
console.log('symbol dirs', libs.length);
console.log('MCU_Module:', fs.readdirSync(path.join(OFF, 'kicad-symbols', 'MCU_Module.kicad_symdir')).join(' '));
const shorts = {};
const data = JSON.parse(fs.readFileSync('scratch/kicad-mcu/manifest/official-mcu-symbols.json', 'utf8'));
const missingFp = [];
const missing3d = [];
for (const s of data) {
  if (s.footprintRef && !s.footprintFile) missingFp.push([s.symbol, s.footprintRef]);
  if (s.models.length && !s.models.some((m) => m.exists)) {
    const fpPath = path.join(OFF, 'kicad-footprints', s.footprintRef.split(':')[0] + '.pretty', s.footprintRef.split(':')[1] + '.kicad_mod');
    const refs = fs.readFileSync(fpPath, 'utf8');
    const ms = [...refs.matchAll(/\(\s*model\s+"([^"]+)"/g)].map((m) => m[1]);
    const key = ms.join(' ; ');
    shorts[key] = (shorts[key] || 0) + 1;
    missing3d.push([s.symbol, s.footprintRef, key]);
  }
}
console.log('missing fp count', missingFp.length, missingFp.slice(0, 10));
console.log('3d missing count', missing3d.length, missing3d.slice(0, 8));
const top = Object.entries(shorts).sort((a, b) => b[1] - a[1]).slice(0, 15);
console.log(top);

import fs from 'node:fs';
import path from 'node:path';

const root = 'scratch/kicad-mcu/official/kicad-footprints';
const libs = ['Package_QFP.pretty','Package_DFN_QFN.pretty','Package_BGA.pretty','Package_SO.pretty','Package_DIP.pretty','Package_CSP.pretty','Module.pretty','Package_TO_SOT_SMD.pretty','Package_LCC.pretty','Package_LGA.pretty','Package_SON.pretty','RF_Module.pretty'];
const dirs = new Set();
const models = [];
let noModel = 0;
for (const lib of libs) {
  const p = path.join(root, lib);
  if (!fs.existsSync(p)) { console.log('missing lib', lib); continue; }
  for (const f of fs.readdirSync(p).filter((x) => x.endsWith('.kicad_mod'))) {
    const t = fs.readFileSync(path.join(p, f), 'utf8');
    const ms = [...t.matchAll(/\(\s*model\s+"([^"]+)"/g)].map((m) => m[1]);
    if (!ms.length) noModel++;
    for (const m of ms) {
      const rel = m.replace(/^\$\{[^}]+\}\//, '').replace(/\\/g, '/');
      const d = rel.split('/')[0];
      if (d.endsWith('.3dshapes')) dirs.add(d);
      models.push([lib + '/' + f, rel]);
    }
  }
}
console.log('unique 3dshape dirs', dirs.size, [...dirs].sort().join(' '));
console.log('model refs', models.length, 'footprints w/o model', noModel);
fs.writeFileSync('scratch/kicad-mcu/official/needed-3d-dirs.txt', [...dirs].sort().join('\n') + '\n');
fs.writeFileSync('scratch/kicad-mcu/official/model-refs.json', JSON.stringify(models, null, 1));

import fs from 'node:fs';
const dir = 'scratch/kicad-mcu/official/kicad-symbols';
const libs = fs.readdirSync(dir).filter((d) => d.endsWith('.kicad_symdir'));
const all = [];
for (const l of libs) for (const f of fs.readdirSync(`${dir}/${l}`)) if (f.endsWith('.kicad_sym')) all.push(f.replace(/\.kicad_sym$/, ''));
for (const q of ['SAMD51', 'SAMD21', 'SAM3X', 'NRF52833', 'NRF52840', 'MIMXRT', 'STM32F411', 'RA4M1', 'R7FA4']) {
  console.log(`\n## ${q} (${all.filter((x) => x.toUpperCase().includes(q)).length})`);
  console.log(all.filter((x) => x.toUpperCase().includes(q)).slice(0, 25).join(', '));
}

import "../src/core/logic.ts";
import "../src/core/data.ts";
const D = globalThis.SCHEMARICK_DATA;
const cat = D.generateCatalog().filter(c => c.cat === "Microcontrollers");
console.log("TOTAL", cat.length);
for (const c of cat) console.log(`${c.slug}\t${c.name}`);

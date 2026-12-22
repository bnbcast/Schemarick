import "../src/core/logic.ts";
import "../src/core/data.ts";
const D = globalThis.SCHEMARICK_DATA;
const cat = D.generateCatalog().filter(c => c.cat === "Microcontrollers");
for (const slug of ["arduino-uno","esp32-wroom-32","esp32-s3-devkitc","ic-esp32s3","pi-pico","ic-rp2350","seeed-xiao-rp2040","stm32-bluepill","ic-stm32f103c8","esp32-c3-supermini","ic-esp32c6","teensy-40","esp32-pico-d4"]) {
  const c = cat.find(x=>x.slug===slug); if(!c) continue;
  console.log("###", slug, "|", c.name, "| aliases:", (c.aliases||[]).join(","));
  console.log("specs:", JSON.stringify((c.specs||[]).slice(0,14)));
}

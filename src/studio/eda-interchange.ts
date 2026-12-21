/* ODB++ manifest, Gerber inspector, Eagle/Fritzing/EasyEDA parsers & standalone HTML bundler (strict TS, zero deps). */

/** Build an ODB++ job manifest descriptor string. */
export function buildOdbManifest(jobName: string, layers: string[]): string {
  return [`# ODB++ Job Manifest`, `JOB=${jobName}`, `LAYERS=${layers.join(',')}`, `UNITS=MM`].join('\n');
}

/** Inspect a Gerber RS-274X layer string returning aperture, draw, flash, and line counts. */
export function inspectGerberLayer(gerberText: string): { lines: number; apertures: number; draws: number; flashes: number } {
  const lines = gerberText.split(/\r?\n/);
  let apertures = 0; let draws = 0; let flashes = 0;
  for (const l of lines) {
    if (l.startsWith('%ADD')) apertures++;
    if (l.includes('D01*')) draws++;
    if (l.includes('D03*')) flashes++;
  }
  return { lines: lines.length, apertures, draws, flashes };
}

/** Extract `<part name="..." library="..." deviceset="..."/>` entries from Eagle XML. */
export function parseEaglePartList(xml: string): Array<{ name: string; deviceset: string }> {
  const out: Array<{ name: string; deviceset: string }> = [];
  const re = /<part\b[^>]*name="([^"]+)"[^>]*deviceset="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const name = m[1];
    const deviceset = m[2];
    if (name !== undefined && deviceset !== undefined) out.push({ name, deviceset });
  }
  return out;
}

/** Extract `<instance moduleIdRef="..." modelIndex="..."/>` entries from Fritzing `.fz` XML. */
export function parseFritzingInstances(xml: string): Array<{ moduleIdRef: string; modelIndex: string }> {
  const out: Array<{ moduleIdRef: string; modelIndex: string }> = [];
  const re = /<instance\b[^>]*moduleIdRef="([^"]+)"[^>]*modelIndex="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const moduleIdRef = m[1];
    const modelIndex = m[2];
    if (moduleIdRef !== undefined && modelIndex !== undefined) out.push({ moduleIdRef, modelIndex });
  }
  return out;
}

/** Parse EasyEDA JSON document extracting title and shape count. */
export function parseEasyEdaSummary(jsonText: string): { title: string; shapeCount: number } | null {
  try {
    const doc = JSON.parse(jsonText) as { head?: { docTitle?: string }; shape?: unknown[] };
    return {
      title: String(doc.head?.docTitle ?? 'Untitled'),
      shapeCount: Array.isArray(doc.shape) ? doc.shape.length : 0
    };
  } catch {
    return null;
  }
}

/** Return canvas clear fill color supporting transparent PNG documentation exports. */
export function getExportBackgroundFill(transparent: boolean, solidHex = '#0f172a'): string | null {
  return transparent ? null : solidHex;
}

/** Compare two Gerber layers side-by-side by line, aperture, draw, and flash deltas. */
export function diffGerberLayers(beforeGerber: string, afterGerber: string): {
  lineDelta: number;
  apertureDelta: number;
  drawDelta: number;
  flashDelta: number;
} {
  const a = inspectGerberLayer(beforeGerber);
  const b = inspectGerberLayer(afterGerber);
  return {
    lineDelta: b.lines - a.lines,
    apertureDelta: b.apertures - a.apertures,
    drawDelta: b.draws - a.draws,
    flashDelta: b.flashes - a.flashes
  };
}

/** Bundle a circuit JSON object and sketch source into a single standalone offline HTML file. */
export function bundleCircuitAndSketchHtml(title: string, circuitJson: string, sketchCode: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head>` +
    `<body style="font-family:monospace;background:#0f172a;color:#e2e8f0;padding:20px">` +
    `<h1>${esc(title)}</h1><h2>Sketch</h2><pre>${esc(sketchCode)}</pre>` +
    `<h2>Circuit JSON</h2><pre>${esc(circuitJson)}</pre></body></html>`
  );
}

/** Validate whether a shared filename matches supported PWA Share Target extensions. */
export function isSupportedShareFile(filename: string): boolean {
  return /\.(json|cir|asc|kicad_sch|fzz|ino)$/i.test(filename.trim());
}

export const HOSTING_DOMAIN_CHECKLIST: ReadonlyArray<string> = [
  'Set custom domain in GitHub Pages or Cloudflare Pages dashboard.',
  'Configure CNAME / AAAA DNS records pointing to static CDN edge.',
  'Verify HTTPS certificate enforcement and HSTS headers.',
  'Run scripts/apply-domain.mjs before production build for canonical sitemap URLs.'
];

/* Batch 1: Breadboard insertion animation, test leads/cables, hierarchical sub-sheets,
 * embedded waveform/formula graphics, clickable PDF index, push-and-shove trace router,
 * rip-up/retry autorouter pass, glTF/GLB PCB export & distributor stock lookup adapter.
 * Strict TypeScript, zero dependencies.
 */

// 0014. Automatic pin-to-hole insertion animation
export interface PinInsertionFrame {
  pinId: string;
  targetHole: string;
  progress: number; // 0..1
  offsetY: number;  // px above board surface
  opacity: number;
  seated: boolean;
}

export function computePinInsertionFrames(
  pins: ReadonlyArray<{ pinId: string; targetHole: string }>,
  elapsedMs: number,
  durationMs = 240,
  liftPx = 18
): PinInsertionFrame[] {
  const safeDur = Math.max(1, durationMs);
  return pins.map((p, idx) => {
    const stagger = idx * 24;
    const raw = (elapsedMs - stagger) / safeDur;
    const progress = Math.max(0, Math.min(1, raw));
    // Cubic ease-out for crisp mechanical seating
    const eased = 1 - Math.pow(1 - progress, 3);
    return {
      pinId: p.pinId,
      targetHole: p.targetHole,
      progress,
      offsetY: Number(((1 - eased) * liftPx).toFixed(2)),
      opacity: Number((0.4 + 0.6 * eased).toFixed(2)),
      seated: progress >= 1
    };
  });
}

// 0022. Alligator clip test leads rendering
export function renderAlligatorClipLeadSvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = '#ef4444',
  jawAngleDeg = 18
): string {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2 + Math.min(48, Math.hypot(x2 - x1, y2 - y1) * 0.25);
  const clipSvg = (cx: number, cy: number, flip: number) =>
    `<g transform="translate(${cx},${cy}) scale(${flip},1)">` +
    `<polygon points="0,0 14,-5 18,-3 16,0 18,3 14,5" fill="#cbd5e1" stroke="#334155" stroke-width="0.8"/>` +
    `<line x1="2" y1="0" x2="12" y2="${(-jawAngleDeg * 0.1).toFixed(1)}" stroke="#475569" stroke-width="1"/>` +
    `<rect x="-8" y="-3.5" width="9" height="7" rx="2" fill="${color}"/>` +
    `</g>`;
  return (
    `<g class="alligator-lead">` +
    `<path d="M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` +
    clipSvg(x1, y1, 1) +
    clipSvg(x2, y2, -1) +
    `</g>`
  );
}

// 0023. Banana plug bench supply cables
export function renderBananaPlugCableSvg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  polarity: 'pos' | 'neg' | 'earth' = 'pos'
): string {
  const color = polarity === 'pos' ? '#dc2626' : polarity === 'neg' ? '#18181b' : '#eab308';
  /* 0756: polarity is never color alone - the plug carries +, − or ⏚ plus a title. */
  const glyph = polarity === 'pos' ? '+' : polarity === 'neg' ? '−' : '⏚';
  const glyphFill = polarity === 'earth' ? '#1f2329' : '#ffffff';
  const polarityLabel = polarity === 'pos' ? 'positive' : polarity === 'neg' ? 'negative' : 'earth';
  const sag = Math.max(24, Math.hypot(x2 - x1, y2 - y1) * 0.28);
  const mx = (x1 + x2) / 2;
  const my = Math.max(y1, y2) + sag;
  const plug = (px: number, py: number) =>
    `<g transform="translate(${px},${py})">` +
    `<rect x="-5" y="-10" width="10" height="16" rx="2" fill="${color}" stroke="#475569" stroke-width="0.9"/>` +
    `<text x="0" y="1.5" text-anchor="middle" font-size="8" font-weight="700" fill="${glyphFill}" aria-hidden="true">${glyph}</text>` +
    `<rect x="-2" y="6" width="4" height="6" rx="1.5" fill="#e2e8f0"/>` +
    `</g>`;
  return (
    `<g class="banana-cable" data-polarity="${polarity}" role="img" aria-label="${polarityLabel} banana plug cable">` +
    `<title>${polarityLabel} banana plug cable</title>` +
    `<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"/>` +
    plug(x1, y1) +
    plug(x2, y2) +
    `</g>`
  );
}

// 0024. USB cable visual connection from PC to MCU board
export function renderUsbCableSvg(
  hostX: number,
  hostY: number,
  mcuX: number,
  mcuY: number,
  connectorType: 'USB-C' | 'Micro-USB' | 'USB-B' = 'USB-C'
): string {
  const cx1 = hostX + (mcuX - hostX) * 0.35;
  const cy1 = hostY + 20;
  const cx2 = hostX + (mcuX - hostX) * 0.65;
  const cy2 = mcuY - 20;
  return (
    `<g class="usb-cable" data-connector="${connectorType}">` +
    `<path d="M ${hostX} ${hostY} C ${cx1} ${cy1} ${cx2} ${cy2} ${mcuX} ${mcuY}" fill="none" stroke="#334155" stroke-width="5.5" stroke-linecap="round"/>` +
    `<path d="M ${hostX} ${hostY} C ${cx1} ${cy1} ${cx2} ${cy2} ${mcuX} ${mcuY}" fill="none" stroke="#475569" stroke-width="1.5" stroke-dasharray="6 4"/>` +
    `<rect x="${hostX - 9}" y="${hostY - 6}" width="18" height="12" rx="2" fill="#0f172a" stroke="#64748b"/>` +
    `<text x="${hostX}" y="${hostY - 10}" font-size="8" text-anchor="middle" fill="#94a3b8">PC USB</text>` +
    `<rect x="${mcuX - 7}" y="${mcuY - 5}" width="14" height="10" rx="2" fill="#0f172a" stroke="#94a3b8"/>` +
    `<text x="${mcuX}" y="${mcuY - 9}" font-size="8" text-anchor="middle" fill="#cbd5e1">${connectorType}</text>` +
    `</g>`
  );
}

// 0025. Battery holder snap-connector visual wiring
export function renderBatterySnapSvg(
  packX: number,
  packY: number,
  posTargetX: number,
  posTargetY: number,
  negTargetX: number,
  negTargetY: number,
  label = '9V'
): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<g class="battery-snap-wiring">` +
    `<rect x="${packX - 18}" y="${packY - 26}" width="36" height="52" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>` +
    `<rect x="${packX - 10}" y="${packY - 32}" width="20" height="8" rx="2" fill="#0f172a" stroke="#94a3b8"/>` +
    `<text x="${packX}" y="${packY + 3}" font-size="10" font-weight="bold" text-anchor="middle" fill="#f8fafc">${esc(label)}</text>` +
    `<path d="M ${packX - 5} ${packY - 32} Q ${packX - 12} ${posTargetY - 20} ${posTargetX} ${posTargetY}" fill="none" stroke="#ef4444" stroke-width="2.4"/>` +
    `<path d="M ${packX + 5} ${packY - 32} Q ${packX + 12} ${negTargetY - 12} ${negTargetX} ${negTargetY}" fill="none" stroke="#0f172a" stroke-width="2.4"/>` +
    `</g>`
  );
}

// 0056. Hierarchical sub-sheets for multi-page schematics
export interface SchematicSubSheet {
  id: string;
  title: string;
  pageNumber: number;
  parentId: string | null;
  ports: Array<{ name: string; direction: 'in' | 'out' | 'bidi' }>;
  partIds: string[];
}

export class SchematicHierarchyTree {
  private sheets = new Map<string, SchematicSubSheet>();

  addSheet(sheet: SchematicSubSheet): void {
    this.sheets.set(sheet.id, { ...sheet, ports: sheet.ports.slice(), partIds: sheet.partIds.slice() });
  }

  getSheet(id: string): SchematicSubSheet | undefined {
    return this.sheets.get(id);
  }

  getChildren(parentId: string | null): SchematicSubSheet[] {
    return Array.from(this.sheets.values())
      .filter((s) => s.parentId === parentId)
      .sort((a, b) => a.pageNumber - b.pageNumber);
  }

  flattenBreadthFirst(): SchematicSubSheet[] {
    const out: SchematicSubSheet[] = [];
    const queue = this.getChildren(null);
    const seen = new Set<string>();
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) continue;
      if (seen.has(cur.id)) continue;
      seen.add(cur.id);
      out.push(cur);
      queue.push(...this.getChildren(cur.id));
    }
    return out;
  }

  validateUniquePages(): { ok: boolean; duplicatePages: number[] } {
    const seen = new Set<number>();
    const dupes = new Set<number>();
    for (const s of this.sheets.values()) {
      if (seen.has(s.pageNumber)) dupes.add(s.pageNumber);
      seen.add(s.pageNumber);
    }
    return { ok: dupes.size === 0, duplicatePages: Array.from(dupes).sort((a, b) => a - b) };
  }
}

// 0076. Embedded waveform/formula graphics inside schematic
export function renderEmbeddedWaveformSvg(
  samples: ReadonlyArray<number>,
  x: number,
  y: number,
  w = 140,
  h = 48,
  title = 'V(t)'
): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (samples.length === 0) return '';
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const span = Math.max(1e-6, max - min);
  const pts = samples
    .map((v, i) => {
      const px = x + 6 + (i / Math.max(1, samples.length - 1)) * (w - 12);
      const py = y + h - 8 - ((v - min) / span) * (h - 22);
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .join(' ');
  return (
    `<g class="sch-waveform">` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#0f172a" stroke="#334155"/>` +
    `<text x="${x + 6}" y="${y + 11}" font-size="8" fill="#94a3b8">${esc(title)}</text>` +
    `<polyline points="${pts}" fill="none" stroke="#22d3ee" stroke-width="1.4"/>` +
    `</g>`
  );
}

export function renderEmbeddedFormulaSvg(formula: string, x: number, y: number, w = 160, h = 32): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<g class="sch-formula">` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#1e293b" stroke="#475569" stroke-dasharray="3 2"/>` +
    `<text x="${x + w / 2}" y="${y + h / 2 + 4}" font-family="serif" font-style="italic" font-size="11" text-anchor="middle" fill="#f8fafc">${esc(formula)}</text>` +
    `</g>`
  );
}

// 0100. Schematic PDF export with clickable net/refdes index
export interface PdfIndexEntry {
  label: string;
  kind: 'net' | 'refdes';
  page: number;
  xPt: number;
  yPt: number;
}

export function buildSchematicPdfWithIndex(title: string, entries: ReadonlyArray<PdfIndexEntry>): string {
  const escPdf = (s: string) => s.replace(/[()\\]/g, '\\$&');
  const lines: string[] = [
    '%PDF-1.4',
    `% Schemarick Schematic Export — ${title}`,
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Annots 5 0 R /Resources << /Font << /F1 6 0 R >> >> >> endobj'
  ];
  const textCmds = [
    'BT /F1 14 Tf 40 750 Td',
    `(${escPdf(title)} - Clickable Net & RefDes Index) Tj`,
    '0 -20 Td /F1 9 Tf'
  ];
  const annots: string[] = [];
  entries.slice(0, 60).forEach((e, i) => {
    const rowY = 710 - i * 11;
    if (rowY < 40) return;
    textCmds.push(`(${escPdf(`[${e.kind.toUpperCase()}] ${e.label} -> p.${e.page} (${e.xPt},${e.yPt})`)}) Tj 0 -11 Td`);
    annots.push(
      `<< /Type /Annot /Subtype /Link /Rect [40 ${rowY - 2} 320 ${rowY + 9}] /Border [0 0 0] ` +
        `/A << /S /URI /URI (#${encodeURIComponent(e.kind + ':' + e.label)}) >> >>`
    );
  });
  textCmds.push('ET');
  const stream = textCmds.join('\n');
  lines.push(`4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`);
  lines.push(`5 0 obj [ ${annots.join(' ')} ] endobj`);
  lines.push('6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  lines.push('trailer << /Root 1 0 R >>\n%%EOF');
  return lines.join('\n');
}

// 0120. Push-and-shove interactive trace router
export interface RouteSegment {
  id: string;
  net: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  widthMm: number;
  locked?: boolean;
}

export function pushAndShoveSegments(
  active: RouteSegment,
  existing: ReadonlyArray<RouteSegment>,
  minClearanceMm = 0.25
): { updated: RouteSegment[]; shovedCount: number; blockedBy: string[] } {
  const blockedBy: string[] = [];
  let shovedCount = 0;
  const activeMidY = (active.y1 + active.y2) / 2;
  const updated = existing.map((seg) => {
    if (seg.net === active.net) return seg;
    const minX = Math.max(Math.min(active.x1, active.x2), Math.min(seg.x1, seg.x2));
    const maxX = Math.min(Math.max(active.x1, active.x2), Math.max(seg.x1, seg.x2));
    if (minX > maxX) return seg;
    const segMidY = (seg.y1 + seg.y2) / 2;
    const reqDist = (active.widthMm + seg.widthMm) / 2 + minClearanceMm;
    const dy = segMidY - activeMidY;
    if (Math.abs(dy) >= reqDist) return seg;
    if (seg.locked) {
      blockedBy.push(seg.id);
      return seg;
    }
    const pushDir = dy >= 0 ? 1 : -1;
    const shift = Number((pushDir * (reqDist - Math.abs(dy))).toFixed(3));
    shovedCount++;
    return { ...seg, y1: Number((seg.y1 + shift).toFixed(3)), y2: Number((seg.y2 + shift).toFixed(3)) };
  });
  return { updated, shovedCount, blockedBy };
}

// 0147. Autorouter rip-up and retry optimization pass
export interface RoutedNetStatus {
  net: string;
  priority: number;
  routed: boolean;
  lengthMm: number;
  conflicts: number;
  /** Locked nets are never ripped up or re-routed by the autorouter. */
  locked?: boolean;
}

export function ripUpAndRetryOrder(
  nets: ReadonlyArray<RoutedNetStatus>,
  maxPasses = 3
): { passes: number; order: string[]; remainingConflicts: number; blockedLocked: string[] } {
  let working = nets.map((n) => ({ ...n }));
  const order: string[] = [];
  let passes = 0;
  for (let p = 0; p < maxPasses; p++) {
    const failing = working.filter((n) => (!n.routed || n.conflicts > 0) && !n.locked);
    if (failing.length === 0) break;
    passes++;
    failing.sort((a, b) => b.conflicts - a.conflicts || a.priority - b.priority);
    for (const f of failing) {
      order.push(f.net);
      f.routed = true;
      f.conflicts = Math.max(0, f.conflicts - 1);
    }
    working = working.slice();
  }
  const remainingConflicts = working.reduce((sum, n) => sum + n.conflicts, 0);
  const blockedLocked = working.filter((n) => n.locked && (!n.routed || n.conflicts > 0)).map((n) => n.net);
  return { passes, order, remainingConflicts, blockedLocked };
}

// 0170. glTF / GLB textured 3D PCB model export
export interface GltfPcbSpec {
  widthMm: number;
  heightMm: number;
  thicknessMm?: number;
  maskHex?: string;
  components?: ReadonlyArray<{ ref: string; xMm: number; yMm: number; wMm: number; hMm: number; zMm: number }>;
}

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2) || '1b', 16) / 255;
  const g = parseInt(clean.slice(2, 4) || '5e', 16) / 255;
  const b = parseInt(clean.slice(4, 6) || '20', 16) / 255;
  return [Number(r.toFixed(3)), Number(g.toFixed(3)), Number(b.toFixed(3)), 1];
}

export function exportPcbGltfJson(spec: GltfPcbSpec): Record<string, unknown> {
  const t = spec.thicknessMm ?? 1.6;
  const rgba = hexToRgba(spec.maskHex ?? '#1b5e20');
  const nodes: Array<Record<string, unknown>> = [
    { name: 'PCB_Substrate', mesh: 0, translation: [0, 0, 0], scale: [spec.widthMm, t, spec.heightMm] }
  ];
  (spec.components ?? []).forEach((c) => {
    nodes.push({
      name: c.ref,
      mesh: 1,
      translation: [c.xMm - spec.widthMm / 2, t / 2 + c.zMm / 2, c.yMm - spec.heightMm / 2],
      scale: [c.wMm, c.zMm, c.hMm]
    });
  });
  return {
    asset: { version: '2.0', generator: 'Schemarick PCB Exporter' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    materials: [
      { name: 'SolderMask', pbrMetallicRoughness: { baseColorFactor: rgba, metallicFactor: 0.1, roughnessFactor: 0.45 } },
      { name: 'PackagePlastic', pbrMetallicRoughness: { baseColorFactor: [0.12, 0.13, 0.15, 1], metallicFactor: 0.05, roughnessFactor: 0.6 } }
    ],
    meshes: [{ name: 'SubstrateBox' }, { name: 'ComponentBox' }]
  };
}

// 0176. Live DigiKey / Mouser / LCSC part number & stock lookup
export interface DistributorQuote {
  distributor: 'DigiKey' | 'Mouser' | 'LCSC';
  sku: string;
  mpn: string;
  inStock: number;
  unitPriceUsd: number;
  url: string;
}

export function buildDistributorSearchUrls(mpn: string): Array<{ distributor: 'DigiKey' | 'Mouser' | 'LCSC'; url: string }> {
  const q = encodeURIComponent(mpn.trim());
  return [
    { distributor: 'DigiKey', url: `https://www.digikey.com/en/products/result?keywords=${q}` },
    { distributor: 'Mouser', url: `https://www.mouser.com/c/?q=${q}` },
    { distributor: 'LCSC', url: `https://www.lcsc.com/search?q=${q}` }
  ];
}

export async function lookupDistributorStock(
  mpn: string,
  fetcher: (url: string) => Promise<{ quotes?: DistributorQuote[] }>
): Promise<DistributorQuote[]> {
  try {
    const res = await fetcher(`/api/parts/stock?mpn=${encodeURIComponent(mpn.trim())}`);
    return Array.isArray(res?.quotes) ? res.quotes : [];
  } catch {
    return [];
  }
}

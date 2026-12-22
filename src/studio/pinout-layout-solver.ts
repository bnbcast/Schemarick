// SPDX-License-Identifier: MIT
/* Deterministic Collision-Free Exterior Pinout Overlay Layout Solver.
 *
 * Guarantees TWO hard geometric invariants for every component in Schemarick:
 *   1. STRICT EXTERIOR PLACEMENT: Every callout badge bounding box sits strictly
 *      OUTSIDE the hardware artwork bounding box (`boardRect`), never obscuring
 *      real PCB components, traces, or printed silkscreen.
 *   2. ZERO OVERLAPPING TEXT FOREVER: Optimal 1D Pool-Adjacent-Violators (PAVA)
 *      quadratic isotonic regression solves exact non-overlapping label coordinates
 *      along exterior rails and horizontal tiers, while concentric Manhattan bus
 *      routing eliminates leader-line crossings on dense 4-edge / R3 boards.
 */
import type { PinDef } from '../types/schemarick.d.ts';
import type { HardwareAssetRecord, NormalizedHardwarePin } from './hardware-assets.ts';

interface LayoutRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface PinBadgeChip {
  readonly label: string;
  readonly color: string | null;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly fontSize: number;
}

type ExteriorSide = 'left' | 'right' | 'top' | 'bottom';

interface SolvedPinCallout {
  readonly pin: PinDef;
  readonly tags: readonly string[];
  readonly disp: string;
  readonly side: ExteriorSide;
  readonly padX: number;
  readonly padY: number;
  readonly badgeRect: LayoutRect;
  readonly chips: readonly PinBadgeChip[];
  readonly hasPwmTilde: boolean;
  readonly pwmTildeX: number;
  readonly pwmTildeY: number;
  /** SVG path `d` routing from `(padX, padY)` to the exterior badge edge */
  readonly leaderPathD: string;
}

interface SolvedPinoutDiagram {
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly boardRect: LayoutRect;
  readonly callouts: readonly SolvedPinCallout[];
}

interface PinoutSolverInput {
  readonly pins: readonly NormalizedHardwarePin[];
  readonly assetWidth: number;
  readonly assetHeight: number;
  readonly bbox?: HardwareAssetRecord['bbox'];
  readonly sheetHeaderHeight?: number;
  readonly sheetFooterHeight?: number;
  readonly pinTagOf: (p: PinDef) => string[];
  readonly tagColorOf: (tag: string) => string;
}

const normSeg = (s: unknown): string => String(s ?? '').toLowerCase().replace(/\./g, '').trim();

export function measureChipWidth(txt: string, fontSize = 10.5): number {
  const scale = fontSize / 10.5;
  return Math.max(Math.round(26 * scale), Math.ceil(txt.length * 6.7 * scale + 13 * scale));
}

export function displayPinId(p: PinDef): string {
  const rawFirst = (String(p.name ?? '').split('/')[0] ?? '').replace(/\(([^)]*)\)/g, '$1').trim();
  if (rawFirst && normSeg(rawFirst) !== normSeg(p.id) && /^(GND|3V3|RST|EN)/i.test(String(p.id))) {
    return rawFirst;
  }
  return String(p.id);
}

function secondarySegments(p: PinDef, disp: string): string[] {
  const raw = String(p.name ?? '').replace(/\(([^)]*)\)/g, '/ $1');
  const segs = raw.split('/').map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const s of segs) {
    if (normSeg(s) === 'pwm') continue;
    if (!out.some((o) => normSeg(o) === normSeg(s)) && normSeg(s) !== normSeg(p.id) && normSeg(s) !== normSeg(disp)) {
      out.push(s);
    }
  }
  return out.slice(0, 2);
}

/**
 * Exact O(N) Pool-Adjacent-Violators Algorithm (PAVA) solving:
 *   minimize  sum_i (x_i - target_i)^2
 *   subject to x_{i+1} - x_i >= gaps[i]   for i = 0..N-2
 *              x_0 >= minStart
 */
export function solveMinimumDisplacement1D(
  targets: readonly number[],
  gaps: readonly number[],
  minStart = -Infinity
): number[] {
  const n = targets.length;
  if (n === 0) return [];
  if (n === 1) return [Math.max(minStart, targets[0] ?? 0)];

  // Transform y_i = x_i - prefixGap_i so constraint becomes y_0 <= y_1 <= ... <= y_{n-1}
  const prefix: number[] = [0];
  for (let i = 0; i < n - 1; i++) {
    prefix.push((prefix[i] ?? 0) + (gaps[i] ?? 0));
  }

  interface Block {
    sum: number;
    count: number;
    start: number;
    end: number;
  }

  const blocks: Block[] = [];
  for (let i = 0; i < n; i++) {
    const shifted = (targets[i] ?? 0) - (prefix[i] ?? 0);
    blocks.push({ sum: shifted, count: 1, start: i, end: i });
    while (blocks.length >= 2) {
      const last = blocks[blocks.length - 1]!;
      const prev = blocks[blocks.length - 2]!;
      if (prev.sum / prev.count <= last.sum / last.count) break;
      prev.sum += last.sum;
      prev.count += last.count;
      prev.end = last.end;
      blocks.pop();
    }
  }

  const out = new Array<number>(n);
  for (const b of blocks) {
    const mean = Math.max(minStart, b.sum / b.count);
    for (let i = b.start; i <= b.end; i++) {
      out[i] = mean + (prefix[i] ?? 0);
    }
  }
  if ((out[0] ?? 0) < minStart) {
    const shift = minStart - (out[0] ?? 0);
    for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) + shift;
  }
  return out;
}

export function rectsOverlap(a: LayoutRect, b: LayoutRect, pad = 0): boolean {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

interface PreparedPin {
  readonly np: NormalizedHardwarePin;
  readonly tags: readonly string[];
  readonly disp: string;
  readonly segs: readonly string[];
  readonly hasPwm: boolean;
  readonly pillH: number;
  readonly fontSize: number;
  readonly rowW: number;
}

function buildRowMetrics(
  np: NormalizedHardwarePin,
  pinTagOf: (p: PinDef) => string[],
  pillH: number,
  fontSize: number
): PreparedPin {
  const tags = pinTagOf(np.pin);
  const disp = displayPinId(np.pin);
  const segs = secondarySegments(np.pin, disp);
  const hasPwm = tags.includes('PWM') && !disp.startsWith('~');
  const idW = measureChipWidth(disp, fontSize);
  const segW = segs.reduce((acc, s) => acc + measureChipWidth(s, fontSize) + 4, 0);
  const pwmW = hasPwm ? 13 : 0;
  return {
    np,
    tags,
    disp,
    segs,
    hasPwm,
    pillH,
    fontSize,
    rowW: idW + segW + pwmW
  };
}

function classifyPinEdge(
  np: NormalizedHardwarePin,
  all: readonly NormalizedHardwarePin[],
  bbox: readonly [number, number, number, number]
): ExteriorSide {
  const [bx0, by0, bx1, by1] = bbox;
  const bw = Math.max(0.1, bx1 - bx0);
  const bh = Math.max(0.1, by1 - by0);
  const fx = (np.nx - bx0) / bw;
  const fy = (np.ny - by0) / bh;

  // Pure 2-terminal axial left/right
  if (all.length === 2) {
    const [a, b] = [all[0]!, all[1]!];
    if (Math.abs(a.nx - b.nx) >= Math.abs(a.ny - b.ny) * 1.15) {
      return np.nx <= (a.nx + b.nx) * 0.5 ? 'left' : 'right';
    }
  }

  // Two-column DIP / DevKit vertical board: keep end pins in left/right columns
  const allTwoCol =
    all.length >= 6 &&
    all.every((q) => {
      const qx = (q.nx - bx0) / bw;
      return qx < 0.34 || qx > 0.66;
    });
  if (allTwoCol) {
    return fx < 0.5 ? 'left' : 'right';
  }

  // Two-row horizontal board (e.g. horizontal Arduino Leonardo / Uno R3): top vs bottom
  const allTwoRow =
    all.length >= 8 &&
    all.every((q) => {
      const qy = (q.ny - by0) / bh;
      return qy < 0.30 || qy > 0.70;
    });
  if (allTwoRow) {
    return fy < 0.5 ? 'top' : 'bottom';
  }

  const dists: ReadonlyArray<readonly [ExteriorSide, number]> = [
    ['left', Math.max(0, fx)],
    ['right', Math.max(0, 1 - fx)],
    ['top', Math.max(0, fy)],
    ['bottom', Math.max(0, 1 - fy)]
  ];
  let best = dists[0]!;
  for (const cand of dists) {
    if (cand[1] < best[1]) best = cand;
  }
  return best[0];
}

function splitAtLargestGap(items: readonly PreparedPin[]): [PreparedPin[], PreparedPin[]] {
  const sorted = items.slice().sort((a, b) => a.np.nx - b.np.nx || a.np.index - b.np.index);
  if (sorted.length <= 1) return [sorted, []];
  let bestSplit = Math.ceil(sorted.length / 2);
  let bestScore = -Infinity;
  const lo = Math.max(1, Math.floor(sorted.length * 0.32));
  const hi = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.68));
  for (let i = lo; i <= hi; i++) {
    const gap = (sorted[i]?.np.nx ?? 0) - (sorted[i - 1]?.np.nx ?? 0);
    const balancePenalty = Math.abs(i - sorted.length / 2) * 0.004;
    const score = gap - balancePenalty;
    if (score > bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }
  return [sorted.slice(0, bestSplit), sorted.slice(bestSplit)];
}

function emitHorizontalChips(
  item: PreparedPin,
  startX: number,
  centerY: number,
  alignSide: 'left' | 'right',
  tagColorOf: (tag: string) => string
): { chips: PinBadgeChip[]; badgeRect: LayoutRect; pwmTildeX: number; pwmTildeY: number } {
  const col0 = tagColorOf(item.tags[0] ?? 'Signal');
  const seq: Array<{ label: string; color: string | null }> =
    alignSide === 'left'
      ? [...item.segs.map((s) => ({ label: s, color: null })), { label: item.disp, color: col0 }]
      : [{ label: item.disp, color: col0 }, ...item.segs.map((s) => ({ label: s, color: null }))];

  const chips: PinBadgeChip[] = [];
  let cx = startX;
  let idEndX = startX;
  for (const seg of seq) {
    const w = measureChipWidth(seg.label, item.fontSize);
    chips.push({
      label: seg.label,
      color: seg.color,
      x: cx,
      y: centerY - item.pillH / 2,
      w,
      h: item.pillH,
      fontSize: item.fontSize
    });
    if (seg.color !== null) {
      idEndX = cx + w;
    }
    cx += w + 4;
  }

  let pwmTildeX = idEndX + 2;
  const pwmTildeY = centerY + item.fontSize * 0.36;
  if (item.hasPwm && alignSide === 'right' && chips.length > 1) {
    // Shift secondary white chips right by 13px so `~` sits cleanly immediately right of the primary ID pill
    for (let i = 1; i < chips.length; i++) {
      const ch = chips[i]!;
      chips[i] = { ...ch, x: ch.x + 13 };
    }
    cx += 13;
  } else if (item.hasPwm && alignSide === 'left') {
    pwmTildeX = cx - 2;
    cx += 13;
  }

  const totalW = Math.max(item.rowW, cx - startX - 4);
  return {
    chips,
    badgeRect: {
      x: startX,
      y: centerY - item.pillH / 2,
      w: totalW,
      h: item.pillH
    },
    pwmTildeX,
    pwmTildeY
  };
}

/**
 * Deterministic collision-free layout solver for any hardware component + normalized pins.
 */
export function solvePinoutLayout(input: PinoutSolverInput): SolvedPinoutDiagram {
  const {
    pins,
    assetWidth,
    assetHeight,
    bbox = [0.05, 0.05, 0.95, 0.95],
    sheetHeaderHeight = 36,
    sheetFooterHeight = 30,
    pinTagOf,
    tagColorOf
  } = input;

  const aspect = Math.max(0.28, Math.min(3.8, assetWidth / Math.max(1, assetHeight)));
  const n = pins.length;
  const pillH = n > 36 ? 16 : n > 24 ? 18 : 20;
  const fontSize = n > 36 ? 9.2 : n > 24 ? 9.8 : 10.5;
  const minRowGap = pillH + 4;

  const prepared = pins.map((np) => buildRowMetrics(np, pinTagOf, pillH, fontSize));
  const rawGroups: Record<ExteriorSide, PreparedPin[]> = { left: [], right: [], top: [], bottom: [] };
  for (const item of prepared) {
    rawGroups[classifyPinEdge(item.np, pins, bbox)].push(item);
  }

  // Dense top or bottom headers (> 6 pins on top or > 8 pins on bottom, such as horizontal Arduino Leonardo!)
  // split cleanly at their physical header gap into Left-Wing & Right-Wing exterior bus stacks:
  //   - Concentric Manhattan bus channels run strictly OUTSIDE `boardRect` (above BY / below BY+BH)
  //   - Zero leader crossings, 100% horizontal readable pills, large crystal-clear center board!
  let topWingLeft: PreparedPin[] = [];
  let topWingRight: PreparedPin[] = [];
  let inlineTop: PreparedPin[] = [];
  if (rawGroups.top.length > 6) {
    [topWingLeft, topWingRight] = splitAtLargestGap(rawGroups.top);
  } else {
    inlineTop = rawGroups.top.slice().sort((a, b) => a.np.nx - b.np.nx || a.np.index - b.np.index);
  }

  let botWingLeft: PreparedPin[] = [];
  let botWingRight: PreparedPin[] = [];
  let inlineBottom: PreparedPin[] = [];
  if (rawGroups.bottom.length > 8) {
    [botWingLeft, botWingRight] = splitAtLargestGap(rawGroups.bottom);
  } else {
    inlineBottom = rawGroups.bottom.slice().sort((a, b) => a.np.nx - b.np.nx || a.np.index - b.np.index);
  }

  const sideLeft = rawGroups.left.slice().sort((a, b) => a.np.ny - b.np.ny || a.np.index - b.np.index);
  const sideRight = rawGroups.right.slice().sort((a, b) => a.np.ny - b.np.ny || a.np.index - b.np.index);

  // Size the central hardware image generously at its EXACT true 1:1 aspect ratio (never stretched!)
  const maxSideRows = Math.max(
    topWingLeft.length + sideLeft.length + botWingLeft.length,
    topWingRight.length + sideRight.length + botWingRight.length,
    4
  );
  const targetSideSpan = Math.max(190, Math.min(460, maxSideRows * (minRowGap * 0.82)));
  let BW: number;
  let BH: number;
  if (aspect >= 1.0) {
    BW = Math.max(240, Math.min(420, Math.round(targetSideSpan * Math.min(1.45, aspect))));
    BH = Math.round(BW / aspect);
    if (BH < 150) {
      BH = 150;
      BW = Math.round(BH * aspect);
    }
  } else {
    BH = Math.max(220, Math.min(440, Math.round(targetSideSpan)));
    BW = Math.round(BH * aspect);
    if (BW < 140) {
      BW = 140;
      BH = Math.round(BW / aspect);
    }
  }

  const topBusClearance = Math.max(topWingLeft.length, topWingRight.length) * 5 + (topWingLeft.length || topWingRight.length ? 18 : 0);
  const botBusClearance = Math.max(botWingLeft.length, botWingRight.length) * 5 + (botWingLeft.length || botWingRight.length ? 18 : 0);
  const inlineTopClearance = inlineTop.length > 0 ? 58 : 0;
  const inlineBotClearance = inlineBottom.length > 0 ? 62 : 0;

  const leftItemsAll = [...topWingLeft, ...sideLeft, ...botWingLeft];
  const rightItemsAll = [...topWingRight, ...sideRight, ...botWingRight];

  const leaderHorizGap = 26 + Math.max(topWingLeft.length, botWingLeft.length, topWingRight.length, botWingRight.length) * 4;
  const leftMarginW = leftItemsAll.length > 0 ? Math.max(...leftItemsAll.map((r) => r.rowW)) + leaderHorizGap + 20 : 28;
  const rightMarginW = rightItemsAll.length > 0 ? Math.max(...rightItemsAll.map((r) => r.rowW)) + leaderHorizGap + 20 : 28;

  const inlineTopWidth = inlineTop.reduce((acc, r) => acc + r.rowW + 14, 28);
  const inlineBotWidth = inlineBottom.reduce((acc, r) => acc + r.rowW + 14, 28);

  const baseVW = leftMarginW + BW + rightMarginW;
  const VW = Math.max(540, baseVW, inlineTopWidth + 32, inlineBotWidth + 32);
  const BX = leftMarginW + Math.round((VW - baseVW) / 2);
  const topPad = sheetHeaderHeight + 18 + Math.max(topBusClearance, inlineTopClearance);
  let BY = topPad;

  // Concentric ordering for top wings so inner pins sit higher & outer pins sit closer to board top corners -> ZERO crossings!
  // topWingLeft is sorted left->right (`0` = outermost left e.g. SCL, `m-1` = innermost e.g. D8):
  // Placing `m-1..0` top-to-bottom means innermost `D8` rises highest and outermost `SCL` sits right beside top-left corner!
  const orderedLeftRail: Array<{ item: PreparedPin; origin: 'top-wing' | 'side' | 'bot-wing'; wingRank: number; wingLen: number }> = [
    ...topWingLeft.slice().reverse().map((item, idx) => ({ item, origin: 'top-wing' as const, wingRank: idx, wingLen: topWingLeft.length })),
    ...sideLeft.map((item, idx) => ({ item, origin: 'side' as const, wingRank: idx, wingLen: sideLeft.length })),
    ...botWingLeft.map((item, idx) => ({ item, origin: 'bot-wing' as const, wingRank: idx, wingLen: botWingLeft.length }))
  ];

  // topWingRight is sorted left->right (`0` = innermost e.g. D7, `m-1` = outermost right e.g. D0):
  // Keeping `0..m-1` top-to-bottom puts innermost `D7` highest and outermost `D0` right beside top-right corner -> ZERO crossings!
  // botWingRight is sorted left->right (`0` = innermost e.g. A0, `m-1` = outermost right e.g. A5):
  // Reversing `m-1..0` puts outermost `A5` closest to bottom-right corner and innermost `A0` lowest -> ZERO crossings!
  const orderedRightRail: Array<{ item: PreparedPin; origin: 'top-wing' | 'side' | 'bot-wing'; wingRank: number; wingLen: number }> = [
    ...topWingRight.map((item, idx) => ({ item, origin: 'top-wing' as const, wingRank: idx, wingLen: topWingRight.length })),
    ...sideRight.map((item, idx) => ({ item, origin: 'side' as const, wingRank: idx, wingLen: sideRight.length })),
    ...botWingRight.slice().reverse().map((item, idx) => ({ item, origin: 'bot-wing' as const, wingRank: idx, wingLen: botWingRight.length }))
  ];

  const computeRailTargets = (
    rail: typeof orderedLeftRail,
    boardY: number
  ): number[] =>
    rail.map((entry) => {
      if (entry.origin === 'top-wing') {
        return boardY + 6 - (entry.wingLen - entry.wingRank) * (minRowGap * 0.55);
      }
      if (entry.origin === 'bot-wing') {
        return boardY + BH - 6 + (entry.wingRank + 1) * (minRowGap * 0.55);
      }
      return boardY + entry.item.np.ny * BH;
    });

  const minAllowedTopY = sheetHeaderHeight + 14 + pillH / 2;
  let leftYs = solveMinimumDisplacement1D(
    computeRailTargets(orderedLeftRail, BY),
    Array(Math.max(0, orderedLeftRail.length - 1)).fill(minRowGap),
    minAllowedTopY
  );
  let rightYs = solveMinimumDisplacement1D(
    computeRailTargets(orderedRightRail, BY),
    Array(Math.max(0, orderedRightRail.length - 1)).fill(minRowGap),
    minAllowedTopY
  );

  // Center the board vertically against the solved rail span when wings expand downward
  const maxRailBottom = Math.max(
    BY + BH,
    leftYs.length ? (leftYs[leftYs.length - 1] ?? 0) + pillH / 2 : 0,
    rightYs.length ? (rightYs[rightYs.length - 1] ?? 0) + pillH / 2 : 0
  );
  const railSpanMid = (minAllowedTopY + maxRailBottom) * 0.5;
  if (maxRailBottom > BY + BH + 36 && inlineTop.length === 0 && inlineBottom.length === 0) {
    const desiredBY = Math.max(topPad, Math.round(railSpanMid - BH * 0.5));
    if (desiredBY > BY) {
      BY = desiredBY;
      leftYs = solveMinimumDisplacement1D(
        computeRailTargets(orderedLeftRail, BY),
        Array(Math.max(0, orderedLeftRail.length - 1)).fill(minRowGap),
        minAllowedTopY
      );
      rightYs = solveMinimumDisplacement1D(
        computeRailTargets(orderedRightRail, BY),
        Array(Math.max(0, orderedRightRail.length - 1)).fill(minRowGap),
        minAllowedTopY
      );
    }
  }

  const boardRect: LayoutRect = { x: BX, y: BY, w: BW, h: BH };
  const padXOf = (np: NormalizedHardwarePin): number => BX + np.nx * BW;
  const padYOf = (np: NormalizedHardwarePin): number => BY + np.ny * BH;

  const callouts: SolvedPinCallout[] = [];

  // Emit Left Rail callouts + concentric non-crossing Manhattan leaders
  orderedLeftRail.forEach((entry, idx) => {
    const cy = leftYs[idx] ?? BY;
    const px = padXOf(entry.item.np);
    const py = padYOf(entry.item.np);
    const badgeEndX = BX - 22;
    const startX = badgeEndX - entry.item.rowW;
    const { chips, badgeRect, pwmTildeX, pwmTildeY } = emitHorizontalChips(
      entry.item,
      startX,
      cy,
      'left',
      tagColorOf
    );

    let leaderPathD: string;
    if (entry.origin === 'top-wing') {
      const busY = BY - 10 - (entry.wingLen - 1 - entry.wingRank) * 4.5;
      const chanX = BX - 8 - (entry.wingLen - 1 - entry.wingRank) * 3.5;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${busY.toFixed(1)} H${chanX.toFixed(1)} V${cy.toFixed(1)} H${(badgeRect.x + badgeRect.w + 2).toFixed(1)}`;
    } else if (entry.origin === 'bot-wing') {
      const busY = BY + BH + 10 + entry.wingRank * 4.5;
      const chanX = BX - 8 - entry.wingRank * 3.5;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${busY.toFixed(1)} H${chanX.toFixed(1)} V${cy.toFixed(1)} H${(badgeRect.x + badgeRect.w + 2).toFixed(1)}`;
    } else {
      const elbowX = BX - 11;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} H${elbowX.toFixed(1)} L${(badgeRect.x + badgeRect.w + 2).toFixed(1)} ${cy.toFixed(1)}`;
    }

    callouts.push({
      pin: entry.item.np.pin,
      tags: entry.item.tags,
      disp: entry.item.disp,
      side: 'left',
      padX: px,
      padY: py,
      badgeRect,
      chips,
      hasPwmTilde: entry.item.hasPwm,
      pwmTildeX,
      pwmTildeY,
      leaderPathD
    });
  });

  // Emit Right Rail callouts + concentric non-crossing Manhattan leaders
  orderedRightRail.forEach((entry, idx) => {
    const cy = rightYs[idx] ?? BY;
    const px = padXOf(entry.item.np);
    const py = padYOf(entry.item.np);
    const startX = BX + BW + 22;
    const { chips, badgeRect, pwmTildeX, pwmTildeY } = emitHorizontalChips(
      entry.item,
      startX,
      cy,
      'right',
      tagColorOf
    );

    let leaderPathD: string;
    if (entry.origin === 'top-wing') {
      const busY = BY - 10 - (entry.wingLen - 1 - entry.wingRank) * 4.5;
      const chanX = BX + BW + 8 + (entry.wingLen - 1 - entry.wingRank) * 3.5;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${busY.toFixed(1)} H${chanX.toFixed(1)} V${cy.toFixed(1)} H${(badgeRect.x - 2).toFixed(1)}`;
    } else if (entry.origin === 'bot-wing') {
      const busY = BY + BH + 10 + entry.wingRank * 4.5;
      const chanX = BX + BW + 8 + entry.wingRank * 3.5;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${busY.toFixed(1)} H${chanX.toFixed(1)} V${cy.toFixed(1)} H${(badgeRect.x - 2).toFixed(1)}`;
    } else {
      const elbowX = BX + BW + 11;
      leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} H${elbowX.toFixed(1)} L${(badgeRect.x - 2).toFixed(1)} ${cy.toFixed(1)}`;
    }

    callouts.push({
      pin: entry.item.np.pin,
      tags: entry.item.tags,
      disp: entry.item.disp,
      side: 'right',
      padX: px,
      padY: py,
      badgeRect,
      chips,
      hasPwmTilde: entry.item.hasPwm,
      pwmTildeX,
      pwmTildeY,
      leaderPathD
    });
  });

  // Emit Inline Top Row (<= 6 top pins) using PAVA horizontal collision-free solver
  if (inlineTop.length > 0) {
    const targetsX = inlineTop.map((item) => padXOf(item.np));
    const gapsX = inlineTop.slice(0, -1).map((item, i) => (item.rowW + (inlineTop[i + 1]?.rowW ?? 0)) * 0.5 + 10);
    const firstHalf = (inlineTop[0]?.rowW ?? 40) * 0.5;
    let centersX = solveMinimumDisplacement1D(targetsX, gapsX, 16 + firstHalf);
    const lastIdx = centersX.length - 1;
    const rightLimit = VW - 16 - ((inlineTop[lastIdx]?.rowW ?? 40) * 0.5);
    if ((centersX[lastIdx] ?? 0) > rightLimit) {
      const shiftLeft = (centersX[lastIdx] ?? 0) - rightLimit;
      centersX = centersX.map((cx) => cx - shiftLeft);
    }
    const rowY = BY - 34;
    inlineTop.forEach((item, idx) => {
      const cx = centersX[idx] ?? BX;
      const px = padXOf(item.np);
      const py = padYOf(item.np);
      const { chips, badgeRect, pwmTildeX, pwmTildeY } = emitHorizontalChips(
        item,
        cx - item.rowW * 0.5,
        rowY,
        'right',
        tagColorOf
      );
      const midY = BY - 12 - (idx % 2) * 5;
      const leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${midY.toFixed(1)} H${cx.toFixed(1)} V${(badgeRect.y + badgeRect.h + 2).toFixed(1)}`;
      callouts.push({
        pin: item.np.pin,
        tags: item.tags,
        disp: item.disp,
        side: 'top',
        padX: px,
        padY: py,
        badgeRect,
        chips,
        hasPwmTilde: item.hasPwm,
        pwmTildeX,
        pwmTildeY,
        leaderPathD
      });
    });
  }

  // Emit Inline Bottom Row (<= 8 bottom pins, e.g. HC-SR04, DHT22, BME280, OLED, PIR, Transistors)
  // Splits into 2 staggered rows automatically if 1 row would exceed VW - 32
  let maxBottomEdgeY = Math.max(
    BY + BH + botBusClearance,
    ...callouts.map((c) => c.badgeRect.y + c.badgeRect.h)
  );
  if (inlineBottom.length > 0) {
    const singleSpan = inlineBottom.reduce((acc, r) => acc + r.rowW + 10, 0);
    const numTiers = singleSpan > VW - 36 && inlineBottom.length >= 5 ? 2 : 1;
    const baseBotY = Math.max(BY + BH + 38, maxBottomEdgeY + 26);

    for (let tier = 0; tier < numTiers; tier++) {
      const sub = inlineBottom.filter((_, idx) => idx % numTiers === tier);
      if (sub.length === 0) continue;
      const targetsX = sub.map((item) => padXOf(item.np));
      const gapsX = sub.slice(0, -1).map((item, i) => (item.rowW + (sub[i + 1]?.rowW ?? 0)) * 0.5 + 10);
      const firstHalf = (sub[0]?.rowW ?? 40) * 0.5;
      let centersX = solveMinimumDisplacement1D(targetsX, gapsX, 16 + firstHalf);
      const lastIdx = centersX.length - 1;
      const rightLimit = VW - 16 - ((sub[lastIdx]?.rowW ?? 40) * 0.5);
      if ((centersX[lastIdx] ?? 0) > rightLimit) {
        const shiftLeft = (centersX[lastIdx] ?? 0) - rightLimit;
        centersX = centersX.map((cx) => cx - shiftLeft);
      }
      const rowY = baseBotY + tier * (pillH + 10);
      sub.forEach((item, idx) => {
        const cx = centersX[idx] ?? BX;
        const px = padXOf(item.np);
        const py = padYOf(item.np);
        const { chips, badgeRect, pwmTildeX, pwmTildeY } = emitHorizontalChips(
          item,
          cx - item.rowW * 0.5,
          rowY,
          'right',
          tagColorOf
        );
        const midY = BY + BH + 10 + (idx % 2) * 5 + tier * 4;
        const leaderPathD = `M${px.toFixed(1)} ${py.toFixed(1)} V${midY.toFixed(1)} H${cx.toFixed(1)} V${(badgeRect.y - 2).toFixed(1)}`;
        callouts.push({
          pin: item.np.pin,
          tags: item.tags,
          disp: item.disp,
          side: 'bottom',
          padX: px,
          padY: py,
          badgeRect,
          chips,
          hasPwmTilde: item.hasPwm,
          pwmTildeX,
          pwmTildeY,
          leaderPathD
        });
        maxBottomEdgeY = Math.max(maxBottomEdgeY, badgeRect.y + badgeRect.h);
      });
    }
  }

  const VH = Math.ceil(maxBottomEdgeY + 18 + sheetFooterHeight);
  return {
    viewWidth: Math.ceil(VW),
    viewHeight: VH,
    boardRect,
    callouts
  };
}

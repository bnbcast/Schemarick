import { reportCaughtError } from './studio/error-reporting.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HARDWARE_DEFS, renderHardwareInner, renderHardwareLayout, renderHardwareSvg, hardwareNativeSize } from './hardware-art.ts';
import { HtmlMarkup, SvgMarkup } from './studio/SafeMarkup.tsx';
import { Icon } from './icons.tsx';
import { useDialogA11y, useModalScrollLock } from './studio/dialog-a11y.ts';
import { safeImageSrc } from './studio/part-generators.ts';
import { SVG_MM_PER_PX, buildSvgExportDocument } from './studio/svg-art.ts';

function chipTextOn(hex: any) {
  if (!hex || hex[0] !== '#') return '#fff';
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((ch: any) => ch + ch).join('');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#14171D' : '#FFFFFF';
}

function tagW(txt: any) {
  return Math.max(28, Math.ceil(String(txt).length * 6.7 + 14));
}

const normSeg = (s: any) => String(s || '').toLowerCase().replace(/\./g, '').trim();

/* CU19 G1: display the silkscreen label, not the internal duplicate id (GND2, 3V3L, GNDR2, RST2...).
   Ids stay untouched for Studio wiring/keys; only the printed pill uses the silk name. */
function dispOf(p: any) {
  const rawFirst = (String(p.name || '').split('/')[0] ?? '').replace(/\(([^)]*)\)/g, '$1').trim();
  if (rawFirst && normSeg(rawFirst) !== normSeg(p.id) && /^(GND|3V3|RST|EN)/i.test(String(p.id))) return rawFirst;
  return String(p.id);
}

function nameSegs(p: any) {
  const raw = String(p.name || '').replace(/\(([^)]*)\)/g, '/ $1');
  const segs = raw.split('/').map((s: any) => s.trim()).filter(Boolean);
  const out: any[] = [];
  segs.forEach((s) => { if (!out.some((o) => normSeg(o) === normSeg(s))) out.push(s); });
  if (!out.some((o) => normSeg(o) === normSeg(p.id))) out.unshift(p.id);
  return out;
}

export interface PinoutPosterProps { c: any; fam: any; tipId: any; setTipId: (id: any) => void; photoInfo: any; baseNoslash: string; logic: any; }

export default function PinoutPoster({ c, fam, tipId, setTipId, photoInfo, baseNoslash, logic: L }: PinoutPosterProps) {
  const [busFilter, setBusFilter] = useState('All');
  const [viewMode, setViewMode] = useState('diagram'); // 'diagram' | 'compare'
  const [zoomOpen, setZoomOpen] = useState(false);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(lightboxRef, () => setZoomOpen(false), zoomOpen);
  useModalScrollLock(zoomOpen);
  const [photoErr, setPhotoErr] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const safePhotoSrc = safeImageSrc(photoInfo && photoInfo.src, { allowHttp: true }) || '';
  useEffect(() => {
    setPhotoErr(false); setPhotoLoaded(false);
    if (!safePhotoSrc) return;
    const warm = () => { try { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.decoding = 'async'; im.src = safePhotoSrc; } catch (e) { reportCaughtError('PinoutPoster', e); } };
    if (typeof requestIdleCallback === 'function') { const h = requestIdleCallback(warm, { timeout: 1200 }); return () => cancelIdleCallback(h); }
    const t = setTimeout(warm, 600); return () => clearTimeout(t);
  }, [safePhotoSrc]);

  const isBB = String(c.slug).startsWith('breadboard-');
  const pins: any[] = useMemo(() => c.pins || [], [c.pins]);
  const simW = (c.sim && c.sim.w) || 220;
  const simH = (c.sim && c.sim.h) || 150;
  const hasPos = pins.length > 0 && pins.every((p: any) => p.pos);

  const tagColor = (t: any) => (L && L.PIN_TAG_COLORS && L.PIN_TAG_COLORS[t]) || '#6E7685';

  const pinPos: any[] = useMemo(() => pins.map((p: any, i: number) => {
    let pos = p.pos;
    if (!pos) {
      const leftCount = Math.ceil(pins.length / 2);
      if (i < leftCount) pos = [0, (i + 1) * simH / (leftCount + 1)];
      else pos = [simW, (i - leftCount + 1) * simH / (pins.length - leftCount + 1)];
    }
    const tags = L && L.pinTagOf ? L.pinTagOf(p) : ['Signal'];
    const disp = dispOf(p);
    const segs = nameSegs(p).filter((s) => normSeg(s) !== normSeg(p.id) && normSeg(s) !== normSeg(disp)).slice(0, 2);
    const idW = tagW(disp);
    const rowW = idW + (tags.includes('PWM') ? 14 : 0) + segs.reduce((a, s) => a + tagW(s) + 4, 0);
    return { p, rx: pos[0], ry: pos[1], ix: i, tags, segs, idW, rowW, disp };
  }), [pins, simW, simH, L]);

  const legendTags: string[] = useMemo(() => {
    const order = ['Power', 'GND', 'EN', 'I2C', 'SPI', 'UART', 'ADC', 'DAC', 'Touch', 'PWM', 'GPIO', 'CTRL', 'ANALOG', 'Signal'];
    return order.filter((t) => pinPos.some((r: any) => r.tags.includes(t)));
  }, [pinPos]);

  let pinTier = 'own';
  if (c.generated) {
    if (/^(board|sensor-module|actuator-module|display-module|motor-module)-/.test(c.slug)) pinTier = 'rotating';
    else {
      const famPins = (fam && fam.pins) || [];
      const same = famPins.length === pins.length && famPins.every((fp: any, i2: number) => fp.id === pins[i2].id && fp.name === pins[i2].name);
      pinTier = same ? 'family' : 'override';
    }
  }

  const tip = pins.find((p: any) => p.id === tipId) || null;
  const hasRealPhoto = Boolean(safePhotoSrc && !photoErr);
  const smallSrc = hasRealPhoto ? safePhotoSrc.replace(/\/\d+px-/, '/320px-') : '';

  const exportSvg = () => {
    const svgEl = svgWrapRef.current && svgWrapRef.current.querySelector('svg');
    if (!svgEl) return;
    const viewBox = svgEl.getAttribute('viewBox') ?? '';
    const [, , vbW = '0', vbH = '0'] = viewBox.trim().split(/[\s,]+/);
    const toMm = (px: string) => Math.round(Number(px) * SVG_MM_PER_PX * 100) / 100;
    let xml: string;
    try {
      xml = buildSvgExportDocument(new XMLSerializer().serializeToString(svgEl), {
        ...(viewBox ? { viewBox } : {}),
        widthMm: toMm(vbW),
        heightMm: toMm(vbH),
        title: `${c.slug} pinout`
      }).svg;
    } catch (err) {
      reportCaughtError('pinout.svg-export', err);
      return;
    }
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${c.slug}-pinout.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  if (isBB) {
    return (
      <div className="pinout-wrap">
        <div className="glass pinout-poster">
          <div className="pinout-stage" style={{ padding: 18 }}>
            <HtmlMarkup html={renderHardwareSvg(c, { width: 520, height: 220, pad: 10 })} />
          </div>
          <div className="callout blue" style={{ margin: '0 14px 14px' }}>
            This is an 830-tie-point solderless breadboard. <a href={baseNoslash + '/studio?preset=blink'}>Open it in the Studio</a> and use <b>Hole wiring</b>: rows a–e and f–j are separate 5-hole terminal strips, and the red/blue power rails split at the center.
          </div>
        </div>
      </div>
    );
  }

  if (!pins.length) {
    return <p className="muted small">No pin data for this part.</p>;
  }

  const matchesFilter = (r: any) => busFilter === 'All' || r.tags.includes(busFilter);

  /* White-sheet chrome: every exported/poster SVG is a self-contained printed sheet —
     white background rect, component-name header, and a tag-colour legend row (when it fits).
     Layouts reserve SHEET_HDR/SHEET_FOOT vertical space so art/tags never sit under the chrome. */
  const SHEET_HDR = 36, SHEET_FOOT = 30;
  const sheetChrome = (VW: number, VH: number) => {
    const lw = legendTags.map((t) => Math.ceil(String(t).length * 6 + 22));
    const total = lw.reduce((a, b) => a + b, 0) + Math.max(0, legendTags.length - 1) * 8;
    const chips: any[] = [];
    if (legendTags.length > 1 && total <= VW - 28) {
      let lx = Math.max(14, (VW - total) / 2);
      legendTags.forEach((t, i) => {
        chips.push(
          <g key={'lg-' + t}>
            <rect x={lx} y={VH - 24} width="10" height="10" rx="2.5" fill={tagColor(t)} stroke="rgba(0,0,0,.3)" strokeWidth="0.7" />
            <text x={lx + 14} y={VH - 15} fill="#3A4250" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">{t}</text>
          </g>
        );
        lx += (lw[i] ?? 0) + 8;
      });
    }
    const maxChars = Math.max(10, Math.floor((VW - 200) / 7.4));
    const dispName = c.name.length > maxChars ? c.name.slice(0, maxChars - 1) + '…' : c.name;
    return (
      <g pointerEvents="none">
        <rect x="0.5" y="0.5" width={VW - 1} height={VH - 1} rx="10" fill="#FFFFFF" stroke="#D5DCE6" strokeWidth="1" />
        <text x="18" y="25" fill="#14171D" fontSize="13.5" fontWeight="800" fontFamily="sans-serif">{dispName}</text>
        <text x={VW - 18} y="25" textAnchor="end" fill="#7A8494" fontSize="10" fontWeight="700" fontFamily="sans-serif">{'PINOUT · ' + pins.length + ' PINS'}</text>
        <line x1="14" y1="33" x2={VW - 14} y2="33" stroke="#E3E8EF" strokeWidth="1" />
        {chips}
      </g>
    );
  };

  const renderPosterSvg = (isLightbox = false) => {
    const n = pinPos.length;
    const withPos = pinPos.filter((r: any) => r.p.pos);
    const slug = String(c.slug || '');
    const slugCore = slug.replace(/^(board|sensor-module|actuator-module|display-module|motor-module)-/, ''); // generated variants route like their core (was: anchored core regexes missed prefixed slugs -> wrong layouts)
    const tSlug = (re: RegExp) => re.test(slug) || re.test(slugCore);
    const beh = (c.sim && c.sim.behavior) || '';
    const isAxialPart = beh === 'resistor' || beh === 'battery' ||
      tSlug(/^(resistor|power-resistor-|diode-|zener-diode-|inductor|ldr|thermistor-ntc|ferrite-bead|varistor-mov|fuse-|flex-2p2|cell-18650|battery-)/);
    const isServoRight = beh === 'servo' || tSlug(/^(sg90-servo|mg996r)/);
    const isBottomHeaderPart = !isAxialPart && !isServoRight && (
      /^(dht22|dht11|bme280|hc-sr04|pir-hc-sr501|mpu6050|adxl345|mq-2|vl53l0x|ky040-rotary-encoder|ina219|max30102|tcs34725|ccs811|guva-s12sd-uv|a3144-hall|ds18b20|transistor-|lm7805|tl431|led-|capacitor|ceramic-cap-|electrolytic-cap-|film-cap-|tantalum-cap-|potentiometer|oled-ssd1306|rfid-rc522|sd-card-module|ft232r|hc-05|gps-neo6m|sw-420-vibration|fc-37-rain)/.test(slugCore) /* core-slug only: the sensor-module-/display-module- blanket forced side/top-header variants into bottom-tag Layout B */
    );
    let horiz = false, axial = isAxialPart && n === 2;
    // Same-edge radial parts (LDR/NTC/flex/varistor leads both exit one edge) are not axial:
    // Layout A would force their dots to opposite edges. Let pos-based layouts handle them.
    if (axial && withPos.length === 2) {
      const [ra, rb] = [withPos[0], withPos[1]];
      const sameEdge = (ra.rx < 0.35 * simW && rb.rx < 0.35 * simW) || (ra.rx > 0.65 * simW && rb.rx > 0.65 * simW)
        || (ra.ry > 0.8 * simH && rb.ry > 0.8 * simH) || (ra.ry < 0.2 * simH && rb.ry < 0.2 * simH);
      if (sameEdge) axial = false;
    }
    if (!axial && !isServoRight) {
      if (isBottomHeaderPart && n <= 8) {
        horiz = true;
      } else if (withPos.length) {
        const xs = withPos.map((r: any) => r.rx), ys = withPos.map((r: any) => r.ry);
        const rangeX = Math.max(...xs) - Math.min(...xs), rangeY = Math.max(...ys) - Math.min(...ys);
        const centreCount = withPos.filter((r: any) => r.rx > 0.25 * simW && r.rx < 0.75 * simW).length;
        horiz = centreCount >= Math.ceil(withPos.length / 2) || (rangeY <= Math.max(24, 0.25 * simH) && rangeX >= 0.3 * simW);
        if (horiz) { const tN = withPos.filter((r: any) => { const fy = r.ry / simH, fx = r.rx / simW; return fy < fx && fy < 1 - fx && fy < 1 - fy; }).length; if (tN > withPos.length / 2) horiz = false; } // top-edge parts (9V studs) must not take bottom-tag Layout B
        if (horiz && n === 2 && Math.min(...xs) < 0.15 * simW && Math.max(...xs) > 0.85 * simW) axial = true;
      } else {
        horiz = n <= 4;
      }
    }

    const renderTagPill = (x0: number, cy: number, label: any, color: any, dimmed: any, pillH = 20, fs = 10.5) => {
      const w = tagW(label);
      return (
        <g key={label + '@' + Math.round(x0)} opacity={dimmed ? 0.24 : 1} pointerEvents="none">
          <rect x={x0} y={cy - pillH / 2} width={w} height={pillH} rx="4" fill={color || '#E8ECF2'} stroke="rgba(0,0,0,.38)" strokeWidth="0.8" />
          <text x={x0 + w / 2} y={cy + fs * 0.38} textAnchor="middle" fill={color ? chipTextOn(color) : '#14171D'} fontSize={fs} fontFamily="monospace" fontWeight="700">{label}</text>
        </g>
      );
    };

    /* Centered label sweep: keep tag centres inside the pin span (forward-backward clamp) instead of a
       top-down sweep that drifts ever further from the pins on dense sides (ESP32-S3 DevKit: labels
       cascaded ~100px below their dots). If the span cannot fit minGap spacing, distribute evenly
       across the span so drift stays bounded by half the pitch everywhere. */
    const centeredTagYs = (ys: number[], minGap: number) => {
      const n = ys.length;
      if (n <= 1) return ys.slice();
      const first = ys[0] ?? 0;
      const last = ys[n - 1] ?? 0;
      const span = last - first;
      if (span < (n - 1) * minGap) return ys.map((_, i) => first + (span * i) / (n - 1));
      const out = ys.slice();
      for (let i = 1; i < n; i++) out[i] = Math.max(out[i] ?? 0, (out[i - 1] ?? 0) + minGap);
      if ((out[n - 1] ?? 0) > last) {
        out[n - 1] = last;
        for (let i = n - 2; i >= 0; i--) out[i] = Math.min(out[i] ?? 0, (out[i + 1] ?? 0) - minGap);
        if ((out[0] ?? 0) < first) { out[0] = first; for (let i = 1; i < n; i++) out[i] = Math.max(out[i] ?? 0, (out[i - 1] ?? 0) + minGap); }
      }
      return out;
    };

    const renderHorizontalRow = (r: any, padX: number, padY: number, tagStartX: number, tagY: number, side: string, pillOpt: any = {}) => {
      const col0 = tagColor(r.tags[0]);
      const dim = !matchesFilter(r);
      const active = tipId === r.p.id;
      const seq = side === 'left'
        ? r.segs.map((s: any) => ({ label: s, color: null })).concat([{ label: r.disp, color: col0 }])
        : [{ label: r.disp, color: col0 }].concat(r.segs.map((s: any) => ({ label: s, color: null })));
      let cx = tagStartX;
      const els = seq.map((ch: any) => { const el = renderTagPill(cx, tagY, ch.label, ch.color, dim, pillOpt.pillH, pillOpt.fs); cx += tagW(ch.label) + 4; return el; });
      const idX = side === 'left' ? tagStartX + r.rowW - r.idW - (r.tags.includes('PWM') ? 14 : 0) : tagStartX;
      const leaderEndX = side === 'left' ? tagStartX + r.rowW + 2 : tagStartX - 2;
      return (
        <g key={r.p.id} className={'pin-hit' + (active ? ' hl' : '')} tabIndex={0} role="button"
          aria-label={`Pin ${r.p.name} (${r.tags.join(', ')}): ${r.p.desc}`}
          onMouseEnter={() => setTipId(r.p.id)} onFocus={() => setTipId(r.p.id)} onClick={() => setTipId(r.p.id)}
          onKeyDown={(e: any) => { if (e.key === 'Enter' || e.key === ' ') { setTipId(r.p.id); e.preventDefault(); } }}>
          <title>{`Pin ${r.p.id} — ${r.p.name} · ${r.tags.join(' + ')}: ${r.p.desc}`}</title>
          <rect x={Math.min(padX, tagStartX) - 6} y={tagY - 14} width={Math.abs(padX - tagStartX) + r.rowW + 14} height="28" fill="transparent" />
          <line x1={padX} y1={padY} x2={leaderEndX} y2={tagY} stroke={active ? '#409CFF' : col0} strokeWidth={active ? 2.4 : 1.5} strokeOpacity={dim ? 0.18 : 0.85} pointerEvents="none" />
          <circle cx={padX} cy={padY} r={active ? 6.5 : 5.2} fill={col0} stroke="#0B0D12" strokeWidth="1.4" opacity={dim ? 0.25 : 1} pointerEvents="none" />
          <circle cx={padX} cy={padY} r="2" fill="#FFFFFF" opacity={dim ? 0.15 : 0.75} pointerEvents="none" />
          {els}
          {r.tags.includes('PWM') && <text x={idX + r.idW + 2} y={tagY + 4} fill="#14171D" opacity={dim ? 0.24 : 0.9} fontSize="12" fontWeight="800" pointerEvents="none">~</text>}
        </g>
      );
    };

    /* --- LAYOUT A: Axial 2-terminal components (Resistors, Diodes, Inductors, Fuses, LDR, NTC, Batteries) --- */
    if (axial) {
      const sorted = pinPos.slice().sort((a: any, b: any) => a.rx - b.rx || a.ix - b.ix);
      const nat = hardwareNativeSize(c);
      const HW = 270;
      const HH = Math.round(HW * (nat.h / nat.w));
      const LC = sorted[0].rowW + 42;
      const RC = sorted[1].rowW + 42;
      const baseVW = LC + HW + RC;
      const VW = Math.max(560, baseVW), VH = HH + 44 + SHEET_HDR + SHEET_FOOT;
      // Anchor board at LC (not sheet-centred): centring pushed right tags past VW when RC > LC.
      const BX = LC + (VW - baseVW) / 2, BY = 20 + SHEET_HDR;
      const leadY = BY + HH / 2;
      const artHtml = renderHardwareInner(c, { x: BX, y: BY, w: HW, h: HH, fit: 'contain' });
      // Dots at the pins' real pos fractions (lead tips / terminations), not fixed box insets —
      // ferrite-bead terminations sit at fx .21/.79, not at the canvas edges.
      const dotFor = (r: any) => r.p.pos ? [BX + (r.rx / simW) * HW, BY + (r.ry / simH) * HH] : null;
      const d0 = dotFor(sorted[0]) || [BX + 14, leadY], d1 = dotFor(sorted[1]) || [BX + HW - 14, leadY];
      return (
        <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: isLightbox ? 1040 : 780, margin: '0 auto', display: 'block' }}
          role="img" aria-label={'Hardware pinout diagram for ' + c.name} xmlns="http://www.w3.org/2000/svg">
          <SvgMarkup as="defs" html={HARDWARE_DEFS} />
          {sheetChrome(VW, VH)}
          <SvgMarkup filter="url(#hw-shadow)" html={artHtml} />
          {renderHorizontalRow(sorted[0], d0[0], d0[1], BX - 30 - sorted[0].rowW, d0[1], 'left')}
          {renderHorizontalRow(sorted[1], d1[0], d1[1], BX + HW + 30, d1[1], 'right')}
        </svg>
      );
    }

    /* --- LAYOUT S: Right-Harness Servo (SG90 / MG996R: Orange SIG, Red VCC, Brown GND on right wires) --- */
    if (isServoRight) {
      const sorted = pinPos.slice().sort((a: any, b: any) => a.ry - b.ry || a.ix - b.ix);
      const HW = 250, HH = 165;
      const RC = Math.max(...sorted.map((r: any) => r.rowW)) + 44;
      const BX = 28, BY = 18 + SHEET_HDR;
      const VW = BX + HW + RC;
      let VH = HH + 36 + SHEET_HDR + SHEET_FOOT;
      const layS = renderHardwareLayout(c, { x: BX, y: BY, w: HW, h: HH, fit: 'contain' });
      const wireYs = [BY + HH * 0.25, BY + HH * 0.5, BY + HH * 0.75];
      // Min-gap sweep: JR connector sockets sit ~7px apart at poster scale (SIG/VCC/GND pills stacked).
      const wyOf = sorted.map((r: any, i2: number) => r.p.pos ? layS.dy + (r.ry / simH) * layS.bh : (wireYs[i2] != null ? wireYs[i2] : BY + (i2 + 1) * HH / (sorted.length + 1)));
      const tagYS: number[] = [];
      { let prevS = -Infinity; wyOf.forEach((wy: number) => { const ty = Math.max(wy, prevS + 23); tagYS.push(ty); prevS = ty; }); }
      if (tagYS.length) { const maxTS = Math.max(...tagYS); if (maxTS + 10 + SHEET_FOOT + 8 > VH) VH = Math.ceil(maxTS + 10 + SHEET_FOOT + 8); }
      return (
        <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: isLightbox ? 1020 : 760, margin: '0 auto', display: 'block' }}
          role="img" aria-label={'Hardware pinout diagram for ' + c.name} xmlns="http://www.w3.org/2000/svg">
          <SvgMarkup as="defs" html={HARDWARE_DEFS} />
          {sheetChrome(VW, VH)}
          <SvgMarkup filter="url(#hw-shadow)" html={layS.svg} />
          {sorted.map((r: any, i2: number) => {
            // Dots on the drawn JR-connector sockets (pos fractions), not fixed right-edge heights.
            const wy = wyOf[i2] ?? 0;
            const wx = r.p.pos ? layS.dx + (r.rx / simW) * layS.bw : BX + HW - 8;
            return renderHorizontalRow(r, wx, wy, BX + HW + 28, tagYS[i2] ?? 0, 'right');
          })}
        </svg>
      );
    }

    /* --- LAYOUT M: Mixed-edge parts (pins on 3+ edges or interior: L298N, relay, TFmini, RC522) ---
       Dots land on the DRAWN pads via renderHardwareLayout's exact box; tags dispatch by nearest edge. */
    const edgeOf = (r: any) => {
      // Two-column DIP parts: end pins are SIDE pins, not top/bottom — nearest-edge misclassifies
      // rows near the ends and routes their tags across the chip. Classify by column instead.
      const fx0 = r.rx / simW;
      if ((fx0 < 0.4 || fx0 > 0.6) && pinPos.every((q: any) => { const qf = q.rx / simW; return qf < 0.4 || qf > 0.6; })) return fx0 < 0.5 ? 'left' : 'right';
      const d: Array<[string, number]> = [['left', r.rx / simW], ['right', 1 - r.rx / simW], ['top', r.ry / simH], ['bottom', 1 - r.ry / simH]];
      let best: [string, number] = d[0] ?? ['left', 0];
      for (const cand of d) if (cand[1] < best[1]) best = cand;
      return best[0];
    };
    const edgesUsed = withPos.length >= 4 ? new Set(withPos.map(edgeOf)) : new Set();
    const isDIPTwoColumn = withPos.length >= 8 && pinPos.every((q: any) => { const qf = q.rx / simW; return qf < 0.4 || qf > 0.6; }); // narrow-DIP lead columns must never take the horiz/B layouts (tags would cross the chip body)
    const isMixedEdgePart = !axial && !isServoRight && ((withPos.length >= 4 && (isDIPTwoColumn ||
      tSlug(/^(l298n-module|relay-1ch|relay-2ch|relay-4ch|relay-module-|tfmini-s|rfid-rc522|sensor-module-(tfmini|rfid)|oled-ssd1306|sh1106-oled|display-module-[^/]*oled|actuator-module-[^/]*oled|sensor-module-[^/]*oled|lcd-16x2|display-module-[^/]*lcd|actuator-module-[^/]*lcd|arduino-nano|arduino-nano-every|scd41-co2-sensor|bh1750-lux-sensor|mlx90614-ir-thermometer|as5600-rotary-encoder|vs1838b-ir-receiver|ina3221-power-monitor|mcp3008-adc|mt3608-boost-module|ams1117-33-module|bss138-level-shifter|nrf24l01-module|hc-12-module|a4988-stepper-driver|stlink-v2-programmer|cp2102-usb-ttl|tp5100-charger-module|gc9a01-round-tft|max31865-pt100|pn532-nfc-module|max98357a-amplifier|inmp441-i2s-mic|usb-c-pd-trigger|bms-2s-protection|xt60-connector|vl53l4cd|soil-capacitive|power-transformer|tb6612fng|fc-37-rain|ina219|ina226-power-monitor|gps-neo6m|sensor-module-gps|max31855|sensor-module-max31855|mq-135|mq-7|soil-resistive-module|jsn-sr04t|digital-multimeter|logic-analyzer-8ch|pcf8574-expander|mpu9250|ili9341-tft|st7789-tft|st7735|aht20|veml7700|ads1115|hx711|acs712|dso138-oscilloscope|xl4015-buck-module|ch340-usb-ttl|ds1302-rtc-module|as608-fingerprint|pam8403-amplifier|max485-module|irf520-mosfet-module)/) || edgesUsed.size >= 3))
      || (withPos.length >= 3 && tSlug(/^(a3144-hall|sw-420-vibration|sensor-module-(vibration|tilt)|soil-capacitive|ds18b20-(waterproof|probe))/)));
    if (isMixedEdgePart) {
      const nat = hardwareNativeSize(c);
      const scaleH = Math.min(230, Math.max(160, nat.h * 1.18));
      let HW = Math.min(340, Math.max(176, Math.round(scaleH * (nat.w / nat.h))));
      let HH = Math.max(120, Math.round(HW * nat.h / nat.w));
      const groups: Record<string, any[]> = { left: [], right: [], top: [], bottom: [] };
      pinPos.forEach((r) => { const g = groups[edgeOf(r)]; if (g) g.push(r); });
      Object.values(groups).forEach((g) => g.sort((a: any, b: any) => a.rx - b.rx || a.ry - b.ry || a.ix - b.ix));
      // Grow the board so dense sides reach ~17px pin pitch at poster scale (20px pills stacked at
      // ~11px pitch on ESP32-S3 DevKitC-1). Cap growth ×2.2; two-column stagger (below) covers the rest.
      {
        const gaps: number[] = [];
        Object.values(groups).forEach((g) => {
          const fr = g.map((r: any) => r.ry / Math.max(1, simH)).sort((a: any, b: any) => a - b);
          for (let i = 1; i < fr.length; i++) { const d = (fr[i] ?? 0) - (fr[i - 1] ?? 0); if (d > 0.001) gaps.push(d); }
        });
        const minGapF = gaps.length ? Math.min(...gaps) : 0.05;
        const growF = Math.max(1, Math.min(2.2, (17 / minGapF) / HH));
        HW = Math.min(340, Math.round(HW * growF));
        HH = Math.max(120, Math.round(HW * nat.h / nat.w));
      }
      const sideStats: Record<string, any> = {};
      ['left', 'right'].forEach((side) => {
        const rows = (groups[side] ?? []).slice().sort((a: any, b: any) => a.ry - b.ry || a.ix - b.ix);
        const fr = rows.map((r: any) => r.ry / Math.max(1, simH));
        const avgF = rows.length > 1 ? ((fr[fr.length - 1] ?? 0) - (fr[0] ?? 0)) / (rows.length - 1) : 1;
        const stagger = rows.length > 4 && avgF * HH < 17;
        const effPitch = avgF * HH * (stagger ? 2 : 1);
        sideStats[side] = { rows, stagger, pillH: Math.max(12, Math.min(20, effPitch * 0.92)), colW: rows.length ? Math.max(...rows.map((r: any) => r.rowW)) + 10 : 0 };
      });
      const leaderGap = 30;
      const gLeft = groups.left ?? [];
      const gRight = groups.right ?? [];
      const gTop = groups.top ?? [];
      const gBottom = groups.bottom ?? [];
      const LC = gLeft.length ? Math.max(...gLeft.map((r: any) => r.rowW)) + leaderGap + 14 + (sideStats.left.stagger ? sideStats.left.colW : 0) : 28;
      const RC = gRight.length ? Math.max(...gRight.map((r: any) => r.rowW)) + leaderGap + 14 + (sideStats.right.stagger ? sideStats.right.colW : 0) : 28;
      const topStep = gTop.length ? Math.max(56, Math.max(...gTop.map((r: any) => r.rowW)) + 12) : 0;
      const botStep = gBottom.length ? Math.max(56, Math.max(...gBottom.map((r: any) => r.rowW)) + 12) : 0;
      const baseVW = LC + HW + RC;
      const VW = Math.max(baseVW, gTop.length * topStep + 36, gBottom.length * botStep + 36);
      const BY = (gTop.length ? 66 : 18) + SHEET_HDR;
      let VH = BY + HH + 36 + (gBottom.length ? 52 : 0) + SHEET_FOOT;
      // Anchor board at LC + half the top/bottom-driven extra only. Centring the board in VW
      // (old max(LC,(VW-HW)/2)) shifted it right whenever RC > LC — right tags then broke
      // through the sheet's right edge by (RC-LC)/2.
      const BX = LC + (VW - baseVW) / 2;
      const lay = renderHardwareLayout(c, { x: BX, y: BY, w: HW, h: HH, fit: 'contain' });
      const padFor = (r: any) => [lay.dx + (r.rx / simW) * lay.bw, lay.dy + (r.ry / simH) * lay.bh];
      // Min-gap sweep for side tags (same dense-cluster collapse as Layout C): pad-proportional Y
      // can sit ~8px apart under 20px pills; enforce >=23px tag-centre spacing, grow VH if needed.
      const tagYAdj = new Map();
      ['left', 'right'].forEach((side) => {
        const info = sideStats[side];
        if (info.stagger) {
          [0, 1].forEach((par) => {
            const sub = info.rows.filter((_: any, i2: number) => i2 % 2 === par);
            const tys = centeredTagYs(sub.map((r: any) => padFor(r)[1]), 23);
            sub.forEach((r: any, i2: number) => { const ty = tys[i2]; if (ty !== undefined) tagYAdj.set(r, ty); });
          });
        } else {
          const tys = centeredTagYs(info.rows.map((r: any) => padFor(r)[1]), Math.max(23, info.pillH + 3));
          info.rows.forEach((r: any, i2: number) => { const ty = tys[i2]; if (ty !== undefined) tagYAdj.set(r, ty); });
        }
      });
      if (tagYAdj.size) { const maxTy = Math.max(...tagYAdj.values()); if (maxTy > VH - 16) VH = Math.ceil(maxTy + 16); }
      // Bottom-edge tags sit on a fixed row below the art; keep them clear of swept side tags (corner collisions).
      const botTagY = gBottom.length ? Math.max(BY + HH + 40, tagYAdj.size ? Math.max(...tagYAdj.values()) + 23 : 0) : BY + HH + 40;
      if (gBottom.length && botTagY + 10 + SHEET_FOOT + 8 > VH) VH = Math.ceil(botTagY + 10 + SHEET_FOOT + 8);
      const renderEdgeGroup = (rows: any[], isTop: boolean) => {
        if (!rows.length) return null;
        const step = isTop ? topStep : botStep;
        const tagY = isTop ? BY - 36 : botTagY;
        return rows.map((r: any, i2: number) => {
          const [padX, padY] = padFor(r);
          const col0 = tagColor(r.tags[0]);
          const dim = !matchesFilter(r);
          const active = tipId === r.p.id;
          const colCenterX = (VW - (rows.length - 1) * step) / 2 + i2 * step;
          const startX = colCenterX - r.rowW / 2;
          const midY = isTop ? padY - 14 - (i2 % 2) * 8 : padY + 14 + (i2 % 2) * 8;
          const seq = [{ label: r.disp, color: col0 }].concat(r.segs.map((s: any) => ({ label: s, color: null })));
          let cx = startX;
          const els = seq.map((ch: any) => { const el = renderTagPill(cx, tagY, ch.label, ch.color, dim); cx += tagW(ch.label) + 4; return el; });
          return (
            <g key={r.p.id} className={'pin-hit' + (active ? ' hl' : '')} tabIndex={0} role="button"
              aria-label={`Pin ${r.p.name} (${r.tags.join(', ')}): ${r.p.desc}`}
              onMouseEnter={() => setTipId(r.p.id)} onFocus={() => setTipId(r.p.id)} onClick={() => setTipId(r.p.id)}
              onKeyDown={(e: any) => { if (e.key === 'Enter' || e.key === ' ') { setTipId(r.p.id); e.preventDefault(); } }}>
              <title>{`Pin ${r.p.id} — ${r.p.name} · ${r.tags.join(' + ')}: ${r.p.desc}`}</title>
              <rect x={startX - 6} y={tagY - 16} width={r.rowW + 12} height="34" fill="transparent" />
              <path d={`M${padX.toFixed(1)} ${padY.toFixed(1)} V${midY.toFixed(1)} L${colCenterX.toFixed(1)} ${midY.toFixed(1)} V${isTop ? tagY + 11 : tagY - 11}`}
                fill="none" stroke={active ? '#409CFF' : col0} strokeWidth={active ? 2.4 : 1.5} strokeOpacity={dim ? 0.18 : 0.85} pointerEvents="none" />
              <circle cx={padX} cy={padY} r={active ? 6.5 : 5.2} fill={col0} stroke="#0B0D12" strokeWidth="1.4" opacity={dim ? 0.25 : 1} pointerEvents="none" />
              <circle cx={padX} cy={padY} r="2" fill="#FFFFFF" opacity={dim ? 0.15 : 0.75} pointerEvents="none" />
              {els}
            </g>
          );
        });
      };
      return (
        <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: isLightbox ? 1080 : Math.min(860, Math.round(VW * 1.4)), margin: '0 auto', display: 'block' }}
          role="img" aria-label={'Hardware pinout diagram for ' + c.name} xmlns="http://www.w3.org/2000/svg">
          <SvgMarkup as="defs" html={HARDWARE_DEFS} />
          {sheetChrome(VW, VH)}
          <SvgMarkup filter="url(#hw-shadow)" html={lay.svg} />
          {sideStats.left.rows.map((r: any, i2: number) => { const [px, py] = padFor(r); const stx = px - leaderGap - r.rowW - (sideStats.left.stagger && i2 % 2 === 1 ? sideStats.left.colW : 0); return renderHorizontalRow(r, px, py, stx, tagYAdj.get(r) != null ? tagYAdj.get(r) : py, 'left', { pillH: sideStats.left.pillH, fs: sideStats.left.pillH * 0.52 }); })}
          {sideStats.right.rows.map((r: any, i2: number) => { const [px, py] = padFor(r); const stx = px + leaderGap + (sideStats.right.stagger && i2 % 2 === 1 ? sideStats.right.colW : 0); return renderHorizontalRow(r, px, py, stx, tagYAdj.get(r) != null ? tagYAdj.get(r) : py, 'right', { pillH: sideStats.right.pillH, fs: sideStats.right.pillH * 0.52 }); })}
          {renderEdgeGroup(gTop, true)}
          {renderEdgeGroup(gBottom, false)}
        </svg>
      );
    }

    /* --- LAYOUT B: Horizontal / Bottom-Header Modules (HC-SR04, DHT22, BME280, OLED, LCD, PIR, Transistors, Pots, LED, Caps) --- */
    if (horiz) {
      const sorted = pinPos.slice().sort((a: any, b: any) => (a.rx - b.rx) || a.ix - b.ix); // tag columns follow pad x-order (esp-01 two-row, mpu6050 INT/AD0 pads) — no leader crossings
      const nat = hardwareNativeSize(c);
      const scaleH = Math.min(204, Math.max(156, nat.h * 1.18));
      const HW = Math.min(340, Math.max(176, Math.round(scaleH * (nat.w / nat.h))));
      const HH = Math.round(scaleH);
      const colStep = Math.max(112, Math.max(...sorted.map((r: any) => r.rowW)) + 16);
      // Two-row wrap for 9-16 pin bottom edges: tags split into two centred rows instead of one
      // ever-widening row (n<=8 unchanged; >16 keeps the single row to bound canvas height).
      const wrapRows = n > 8 && n <= 16 ? 2 : 1;
      const perRow = Math.ceil(n / wrapRows);
      const VW = Math.max(HW + 88, perRow * colStep + 36);
      const BY = 18 + SHEET_HDR;
      const padY = BY + HH - 6;
      const tagYBase = BY + HH + 56;
      const VH = tagYBase + (wrapRows - 1) * 34 + 34 + SHEET_FOOT;
      const BX = (VW - HW) / 2;
      // Exact contain-fit box (like Layout M): dots land on drawn pads via pos fractions, instead of
      // the HW-clamp box + fixed bottom-6 row that shifted dots off pads (batch 36 poster audit).
      const layB = renderHardwareLayout(c, { x: BX, y: BY, w: HW, h: HH, fit: 'contain' });
      const artHtml = layB.svg;
      return (
        <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: isLightbox ? 1040 : 780, margin: '0 auto', display: 'block' }}
          role="img" aria-label={'Hardware pinout diagram for ' + c.name} xmlns="http://www.w3.org/2000/svg">
          <SvgMarkup as="defs" html={HARDWARE_DEFS} />
          {sheetChrome(VW, VH)}
          <SvgMarkup filter="url(#hw-shadow)" html={artHtml} />
          {sorted.map((r: any, i2: number) => {
            const col0 = tagColor(r.tags[0]);
            const dim = !matchesFilter(r);
            const active = tipId === r.p.id;
            const spanRatio = n <= 2 ? 0.34 : n <= 4 ? 0.56 : 0.68;
            // CU4/CU19: when pins carry real pos, land the dot on the drawn header cluster (rx proportion),
            // not on an evenly-spread span that points at empty board (e.g. PIR centred 3-pin header).
            const padX = r.p.pos ? Math.min(layB.dx + layB.bw - 4, Math.max(layB.dx + 4, layB.dx + (r.rx / simW) * layB.bw))
              : (n === 1 ? BX + HW / 2 : BX + HW * (0.5 - spanRatio / 2) + (i2 / (n - 1)) * (HW * spanRatio));
            const padY2 = r.p.pos ? layB.dy + (r.ry / simH) * layB.bh : padY;
            const rw = Math.floor(i2 / perRow), ci = i2 % perRow, rc = Math.min(perRow, n - rw * perRow);
            const tagY = tagYBase + rw * 34;
            const colCenterX = (VW - (rc - 1) * colStep) / 2 + ci * colStep;
            const startX = colCenterX - r.rowW / 2;
            const midY = Math.min(tagY - 16, padY2 + 20 + (i2 % 2) * 8);
            const seq = [{ label: r.disp, color: col0 }].concat(r.segs.map((s: any) => ({ label: s, color: null })));
            let cx = startX;
            const els = seq.map((ch: any) => { const el = renderTagPill(cx, tagY, ch.label, ch.color, dim); cx += tagW(ch.label) + 4; return el; });
            return (
              <g key={r.p.id} className={'pin-hit' + (active ? ' hl' : '')} tabIndex={0} role="button"
                aria-label={`Pin ${r.p.name} (${r.tags.join(', ')}): ${r.p.desc}`}
                onMouseEnter={() => setTipId(r.p.id)} onFocus={() => setTipId(r.p.id)} onClick={() => setTipId(r.p.id)}
                onKeyDown={(e: any) => { if (e.key === 'Enter' || e.key === ' ') { setTipId(r.p.id); e.preventDefault(); } }}>
                <title>{`Pin ${r.p.id} — ${r.p.name} · ${r.tags.join(' + ')}: ${r.p.desc}`}</title>
                <rect x={startX - 6} y={tagY - 16} width={r.rowW + 12} height="34" fill="transparent" />
                <path d={`M${padX.toFixed(1)} ${padY2.toFixed(1)} V${midY} L${colCenterX.toFixed(1)} ${midY} V${tagY - 11}`}
                  fill="none" stroke={active ? '#409CFF' : col0} strokeWidth={active ? 2.4 : 1.5} strokeOpacity={dim ? 0.18 : 0.85} pointerEvents="none" />
                <circle cx={padX} cy={padY2} r={active ? 6.5 : 5.2} fill={col0} stroke="#0B0D12" strokeWidth="1.4" opacity={dim ? 0.25 : 1} pointerEvents="none" />
                <circle cx={padX} cy={padY2} r="2" fill="#FFFFFF" opacity={dim ? 0.15 : 0.75} pointerEvents="none" />
                {els}
              </g>
            );
          })}
        </svg>
      );
    }

    /* --- LAYOUT C: Dual-Edge Vertical Boards & DIP/SOIC ICs (Uno, ESP32, Pico, Nano, NodeMCU, Blue Pill, NE555, Logic ICs...) --- */
    const leftRows = pinPos.filter((r: any) => r.rx <= simW / 2).sort((a: any, b: any) => a.ry - b.ry || a.rx - b.rx || a.ix - b.ix);
    const rightRows = pinPos.filter((r: any) => r.rx > simW / 2).sort((a: any, b: any) => a.ry - b.ry || a.rx - b.rx || a.ix - b.ix);
    const rowsMax = Math.max(leftRows.length, rightRows.length, 1);
    const pitch = rowsMax <= 8 ? 30 : rowsMax <= 12 ? 27 : rowsMax <= 16 ? 25 : 23;
    const BH = Math.max(204, 58 + (rowsMax - 1) * pitch);
    const nat = hardwareNativeSize(c);
    const BW = Math.max(152, Math.min(242, Math.round(BH * (nat.w / nat.h))));
    const leaderGap = 30;
    const LC = leftRows.length ? Math.max(...leftRows.map((r: any) => r.rowW)) + leaderGap + 14 : 28;
    const RC = rightRows.length ? Math.max(...rightRows.map((r: any) => r.rowW)) + leaderGap + 14 : 28;
    const BX = LC, BY = 18 + SHEET_HDR;
    // CU19 G3: dots land at ry/simH proportion of board height — real gaps (Uno power|analog, D8|D7)
    // and cross-side row alignment survive, instead of each side being re-spaced evenly by count.
    // BUT dense clusters (Uno power header pins ~9-11 sim units apart) collapsed tag rows to ~8px
    // spacing under 20px pills (tags stacked unreadably). Min-gap sweep per side: tag centres keep
    // >=23px separation (leaders slant where a tag moved), canvas grows by the overflow.
    const padYOf = (r: any) => Math.min(BY + BH - 10, Math.max(BY + 10, BY + (r.ry / Math.max(1, simH)) * BH));
    const spacedY = new Map();
    const pillOf = new Map();
    let tagOverflow = 0;
    [leftRows, rightRows].forEach((rows, si) => {
      if (!rows || !rows.length) return;
      const ys = rows.map(padYOf);
      const avgPitch = rows.length > 1 ? ((ys[ys.length - 1] ?? 0) - (ys[0] ?? 0)) / (rows.length - 1) : 24;
      const pillH = Math.max(12, Math.min(20, avgPitch * 0.92));
      pillOf.set(si === 0 ? 'left' : 'right', pillH);
      const tys = centeredTagYs(ys, pillH + 3);
      rows.forEach((r: any, i2: number) => {
        const ty = tys[i2];
        if (ty === undefined) return;
        spacedY.set(r, ty);
        if (ty > BY + BH - 10) tagOverflow = Math.max(tagOverflow, ty - (BY + BH - 10));
      });
    });
    const VW = LC + BW + RC, VH = BH + 36 + SHEET_HDR + SHEET_FOOT + tagOverflow;
    const propsY = (r: any) => spacedY.get(r) != null ? spacedY.get(r) : padYOf(r);
    const artHtml = renderHardwareInner(c, { x: BX, y: BY, w: BW, h: BH, fit: 'stretch' });

    return (
      <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: isLightbox ? 1080 : Math.min(820, Math.round(VW * 1.45)), margin: '0 auto', display: 'block' }}
        role="img" aria-label={'Hardware pinout diagram for ' + c.name} xmlns="http://www.w3.org/2000/svg">
        <SvgMarkup as="defs" html={HARDWARE_DEFS} />
          {sheetChrome(VW, VH)}
        <SvgMarkup filter="url(#hw-shadow)" html={artHtml} />
        {leftRows.map((r: any) => {
          const y = propsY(r);
          const dotX = Math.min(BX + BW - 4, Math.max(BX + 4, BX + (r.rx / simW) * BW)); // honour pin x-fraction (DIP leads inset from canvas edges)
          return renderHorizontalRow(r, dotX, padYOf(r), BX - leaderGap - r.rowW, y, 'left', { pillH: pillOf.get('left'), fs: (pillOf.get('left') || 20) * 0.52 });
        })}
        {rightRows.map((r: any) => {
          const y = propsY(r);
          const dotX = Math.min(BX + BW - 4, Math.max(BX + 4, BX + (r.rx / simW) * BW));
          return renderHorizontalRow(r, dotX, padYOf(r), BX + BW + leaderGap, y, 'right', { pillH: pillOf.get('right'), fs: (pillOf.get('right') || 20) * 0.52 });
        })}
      </svg>
    );
  };

  return (
    <div className="pinout-wrap">
      <div className="glass pinout-poster">
        <div className="pinout-toolbar">
          <div className="pinout-seg" role="tablist" aria-label="Pinout view mode">
            <button role="tab" aria-selected={viewMode === 'diagram'} className={viewMode === 'diagram' ? 'on' : ''} onClick={() => setViewMode('diagram')}>
              Pinout Diagram
            </button>
            {hasRealPhoto && (
              <button role="tab" aria-selected={viewMode === 'compare'} className={viewMode === 'compare' ? 'on' : ''} onClick={() => setViewMode('compare')} onMouseEnter={() => { try { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = safePhotoSrc; } catch (e) { reportCaughtError('PinoutPoster', e); } }} onFocus={() => { try { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = safePhotoSrc; } catch (e) { reportCaughtError('PinoutPoster', e); } }}>
                Compare Real Photo
              </button>
            )}
          </div>
          <div className="pinout-tools-right">
            <button className="btn btn-sm" type="button" onClick={() => setZoomOpen(true)} title="Open fullscreen pinout inspector">
              <Icon name="maximize" size={13} /> Expand
            </button>
            <button className="btn btn-sm" type="button" onClick={exportSvg} title="Download standalone SVG pinout poster">
              <Icon name="download" size={13} /> SVG
            </button>
          </div>
        </div>

        {legendTags.length > 1 && (
          <div className="pinout-filters" role="group" aria-label="Highlight pins by bus or function">
            <button type="button" className={'pf-btn' + (busFilter === 'All' ? ' on' : '')} aria-pressed={busFilter === 'All'} onClick={() => setBusFilter('All')}>
              All ({pins.length})
            </button>
            {legendTags.map((t) => (
              <button key={t} type="button" className={'pf-btn' + (busFilter === t ? ' on' : '')} aria-pressed={busFilter === t}
                onClick={() => setBusFilter(busFilter === t ? 'All' : t)}>
                <span className="pf-dot" style={{ background: tagColor(t) }} aria-hidden="true" />
                {t}{t === 'PWM' ? ' ~' : ''}
              </button>
            ))}
          </div>
        )}

        <div className={'pinout-stage' + (viewMode === 'compare' && hasRealPhoto ? ' compare' : '')} ref={svgWrapRef}>
          <div className="pinout-svg-pane">
            {renderPosterSvg(false)}
          </div>
          {viewMode === 'compare' && hasRealPhoto && (
            <figure className="pinout-photo-pane">
              <img src={safePhotoSrc} srcSet={smallSrc && smallSrc !== safePhotoSrc ? `${smallSrc} 320w, ${safePhotoSrc} 640w` : undefined} sizes="(max-width:760px) 92vw, 560px" alt={`${c.name} — reference hardware photograph`} referrerPolicy="no-referrer" loading="lazy" decoding="async" className={photoLoaded ? 'loaded' : ''}
                onLoad={() => setPhotoLoaded(true)} onError={() => setPhotoErr(true)} />
              <figcaption className="small muted">
                Real reference hardware{c.imgCredit ? ` · ${c.imgCredit.replace(/^Photo:\s*/i, '')}` : photoInfo.artist ? ` · ${photoInfo.artist}` : ''}
              </figcaption>
            </figure>
          )}
        </div>

        <div className="pinout-inspector" aria-live="polite">
          {tip ? (
            <>
              <div className="pin-insp-head">
                <span className="pin-insp-id" style={{ background: tagColor((L.pinTagOf(tip) || [])[0]), color: chipTextOn(tagColor((L.pinTagOf(tip) || [])[0])) }}>{dispOf(tip)}</span>
                <strong>{tip.name}</strong>
                <span className="muted small">{L.pinTagOf(tip).join(' · ')}</span>
              </div>
              <p className="pin-insp-desc">{tip.desc}</p>
            </>
          ) : (
            <span className="muted small">Hover, tap, or press Tab on any pin pad to inspect voltage tolerance, bus role, and wiring notes. Use the function filters above to isolate Power, I2C, SPI, UART, or PWM pins.</span>
          )}
        </div>

        {(pinTier !== 'own' || !hasPos) && (
          <div className="pinout-foot">
            {pinTier === 'family' && <p className="small muted">Family pinout — {fam.name}. Identical physical terminals; value, tolerance, or package differs for this variant.</p>}
            {pinTier === 'rotating' && <p className="small" style={{ color: 'var(--orange)' }}>Template pinout — pins shown are from {fam.name} as a structural template; verify against the vendor datasheet before PCB layout.</p>}
            {pinTier === 'override' && <p className="small muted">Subgroup package pinout — geometry matches this component package class.</p>}
            {!hasPos && <p className="small muted">Pin order is schematic, not board order — verify against the vendor datasheet before wiring.</p>}
          </div>
        )}
      </div>

      {zoomOpen && (
        <div ref={lightboxRef} className="pinout-lightbox" role="dialog" aria-modal="true" aria-label={`${c.name} fullscreen pinout`} onClick={(e: any) => { if (e.target === e.currentTarget) setZoomOpen(false); }}>
          <div className="pinout-lightbox-card glass">
            <div className="pinout-lightbox-head">
              <strong>{c.name} — Hardware Pinout Reference</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-sm" type="button" onClick={exportSvg}><Icon name="download" size={13} /> Download SVG</button>
                <button className="btn btn-sm btn-primary" type="button" onClick={() => setZoomOpen(false)}><Icon name="x" size={13} /> Close</button>
              </div>
            </div>
            <div className="pinout-lightbox-body">
              {renderPosterSvg(true)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

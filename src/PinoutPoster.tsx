// SPDX-License-Identifier: MIT
import { reportCaughtError } from './studio/error-reporting.ts';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { HARDWARE_DEFS, renderHardwareLayout, renderHardwareSvg, hardwareNativeSize } from './hardware-art.ts';
import { HtmlMarkup, SvgMarkup } from './studio/SafeMarkup.tsx';
import { Icon } from './icons.tsx';
import { useDialogA11y, useModalScrollLock } from './studio/dialog-a11y.ts';
import { safeImageSrc } from './studio/part-generators.ts';
import { SVG_MM_PER_PX, buildSvgExportDocument } from './studio/svg-art.ts';
import { findVerifiedPhoto, getVerifiedPhotoSync, type VerifiedPhotoInfo } from './studio/eda-pack.ts';
import {
  findHardwareAsset,
  getHardwareAssetSync,
  resolveNormalizedPins,
  type HardwareAssetRecord
} from './studio/hardware-assets.ts';
import {
  findBoardArt,
  getBoardArtSync,
  isSafeBoardArtFile,
  remapPinsForArt,
  type BoardArtEntry
} from './studio/board-art.ts';
import { displayPinId, solvePinoutLayout } from './studio/pinout-layout-solver.ts';
import type { IndexedComponent } from './catalog.ts';
import type { PinDef } from './types/schemarick.d.ts';

function chipTextOn(hex: string | null | undefined): string {
  if (!hex || hex[0] !== '#') return '#fff';
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? '#14171D' : '#FFFFFF';
}

interface CommonsPhotoLike {
  src?: string;
  artist?: string;
  title?: string;
  page?: string;
  license?: string;
}

interface LogicPosterLike {
  pinTagOf?: (p: PinDef) => string[];
  PIN_TAG_COLORS?: Record<string, string>;
}

export interface PinoutPosterProps {
  c: IndexedComponent & { imgCredit?: string };
  fam: IndexedComponent;
  tipId: string | null;
  setTipId: (id: string | null) => void;
  photoInfo: CommonsPhotoLike | null;
  baseNoslash: string;
  logic: LogicPosterLike;
}

const SAFE_HW_PHOTO_REL = /^hardware-photos\/[a-z0-9-]+\.webp$/i;

export default function PinoutPoster({
  c,
  fam,
  tipId,
  setTipId,
  photoInfo,
  baseNoslash,
  logic: L
}: PinoutPosterProps) {
  const [busFilter, setBusFilter] = useState('All');
  const [viewMode, setViewMode] = useState<'diagram' | 'compare'>('diagram');
  const [zoomOpen, setZoomOpen] = useState(false);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(lightboxRef, () => setZoomOpen(false), zoomOpen);
  useModalScrollLock(zoomOpen);

  const [photoErr, setPhotoErr] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);
  const [hwAsset, setHwAsset] = useState<HardwareAssetRecord | null>(() =>
    getHardwareAssetSync(c.slug, c.familySlug)
  );
  const [verifiedCutout, setVerifiedCutout] = useState<VerifiedPhotoInfo | null>(() =>
    getVerifiedPhotoSync(c.slug, c.familySlug)
  );
  const [artEntry, setArtEntry] = useState<BoardArtEntry | null>(() => getBoardArtSync(c.slug, c.familySlug));
  const [artVariant, setArtVariant] = useState(false);

  useEffect(() => {
    let active = true;
    setHwAsset(getHardwareAssetSync(c.slug, c.familySlug));
    setVerifiedCutout(getVerifiedPhotoSync(c.slug, c.familySlug));
    setArtEntry(getBoardArtSync(c.slug, c.familySlug));
    setArtVariant(false);
    void findHardwareAsset(c.slug, c.familySlug).then((rec) => {
      if (active && rec) setHwAsset(rec);
    });
    void findVerifiedPhoto(c.slug, c.familySlug).then((vp) => {
      if (active && vp) setVerifiedCutout(vp);
    });
    void findBoardArt(c.slug, c.familySlug).then((entry) => {
      if (active) setArtEntry(entry);
    });
    return () => {
      active = false;
    };
  }, [c.slug, c.familySlug]);

  const svgWrapRef = useRef<HTMLDivElement | null>(null);
  const safePhotoSrc = safeImageSrc(photoInfo && photoInfo.src, { allowHttp: true }) || '';

  const studioCutoutFile =
    hwAsset && SAFE_HW_PHOTO_REL.test(hwAsset.file)
      ? hwAsset.file
      : verifiedCutout && SAFE_HW_PHOTO_REL.test(verifiedCutout.file)
        ? verifiedCutout.file
        : '';
  const studioBoardHref = studioCutoutFile ? `${baseNoslash}/${studioCutoutFile}` : '';
  const artAvailable = Boolean(artEntry && isSafeBoardArtFile(artEntry.file));
  const showArt = artVariant && artAvailable && Boolean(artEntry);
  const activeBoardHref = showArt && artEntry ? `${baseNoslash}/${artEntry.file}` : studioBoardHref;

  useEffect(() => {
    setPhotoErr(false);
    setPhotoLoaded(false);
    if (!safePhotoSrc) return;
    const warm = () => {
      try {
        const im = new Image();
        im.referrerPolicy = 'no-referrer';
        im.decoding = 'async';
        im.src = safePhotoSrc;
      } catch (e) {
        reportCaughtError('PinoutPoster', e);
      }
    };
    if (typeof requestIdleCallback === 'function') {
      const h = requestIdleCallback(warm, { timeout: 1200 });
      return () => cancelIdleCallback(h);
    }
    const t = setTimeout(warm, 600);
    return () => clearTimeout(t);
  }, [safePhotoSrc]);

  const isBB = String(c.slug).startsWith('breadboard-');
  const pins: PinDef[] = useMemo(() => c.pins || [], [c.pins]);
  const hasPos = Boolean(hwAsset) || (pins.length > 0 && pins.every((p) => Boolean(p.pos)));

  const pinTagOf = useMemo(
    () => (p: PinDef): string[] => (L && L.pinTagOf ? L.pinTagOf(p) : [p.type || 'Signal']),
    [L]
  );
  const tagColor = useMemo(
    () => (t: string): string => (L && L.PIN_TAG_COLORS && L.PIN_TAG_COLORS[t]) || '#6E7685',
    [L]
  );

  const normalizedPins = useMemo(() => resolveNormalizedPins(c, hwAsset), [c, hwAsset]);
  const artPins = useMemo(
    () => (showArt && artEntry ? remapPinsForArt(normalizedPins, hwAsset?.bbox, artEntry.artBbox) : normalizedPins),
    [showArt, artEntry, normalizedPins, hwAsset]
  );

  const legendTags = useMemo(() => {
    const order = [
      'Power', 'GND', 'EN', 'I2C', 'SPI', 'UART', 'ADC', 'DAC',
      'Touch', 'PWM', 'GPIO', 'CTRL', 'ANALOG', 'Signal'
    ];
    return order.filter((t) => pins.some((p) => pinTagOf(p).includes(t)));
  }, [pins, pinTagOf]);

  let pinTier: 'own' | 'family' | 'rotating' | 'override' = 'own';
  if (c.generated) {
    if (/^(board|sensor-module|actuator-module|display-module|motor-module)-/.test(c.slug)) {
      pinTier = 'rotating';
    } else {
      const famPins = (fam && fam.pins) || [];
      const same =
        famPins.length === pins.length &&
        famPins.every((fp, i2) => fp.id === pins[i2]?.id && fp.name === pins[i2]?.name);
      pinTier = same ? 'family' : 'override';
    }
  }

  const tip = pins.find((p) => p.id === tipId) || null;
  const comparePhotoSrc = activeBoardHref || safePhotoSrc;
  const hasRealPhoto = Boolean(comparePhotoSrc && !photoErr);
  const smallSrc = !activeBoardHref && hasRealPhoto ? safePhotoSrc.replace(/\/\d+px-/, '/320px-') : '';

  const exportSvg = async () => {
    const svgEl = svgWrapRef.current && svgWrapRef.current.querySelector('svg');
    if (!svgEl) return;
    const clone = svgEl.cloneNode(true) as SVGSVGElement;

    // Inline 1:1 hardware WebP asset as base64 data URI so the downloaded SVG is 100% standalone offline
    const imgNode = clone.querySelector('image');
    if (imgNode && activeBoardHref) {
      try {
        const res = await fetch(activeBoardHref);
        if (res.ok) {
          const buf = await res.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = '';
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i] ?? 0);
          imgNode.setAttribute('href', `data:image/webp;base64,${btoa(bin)}`);
        }
      } catch (e) {
        reportCaughtError('pinout.svg-inline-asset', e);
      }
    }

    const viewBox = clone.getAttribute('viewBox') ?? '';
    const [, , vbW = '0', vbH = '0'] = viewBox.trim().split(/[\s,]+/);
    const toMm = (px: string) => Math.round(Number(px) * SVG_MM_PER_PX * 100) / 100;
    let xml: string;
    try {
      xml = buildSvgExportDocument(new XMLSerializer().serializeToString(clone), {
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

  const SHEET_HDR = 36;
  const SHEET_FOOT = 30;

  const solved = useMemo(() => {
    if (isBB || !pins.length) {
      return { viewWidth: 520, viewHeight: 220, boardRect: { x: 0, y: 0, w: 520, h: 220 }, callouts: [] };
    }
    const nat = hardwareNativeSize(c);
    const assetW = showArt && artEntry ? artEntry.w : (hwAsset?.w ?? verifiedCutout?.w ?? nat.w ?? 240);
    const assetH = showArt && artEntry ? artEntry.h : (hwAsset?.h ?? verifiedCutout?.h ?? nat.h ?? 180);
    const bbox = showArt && artEntry ? artEntry.artBbox : hwAsset?.bbox;
    return solvePinoutLayout({
      pins: artPins,
      assetWidth: assetW,
      assetHeight: assetH,
      ...(bbox ? { bbox } : {}),
      sheetHeaderHeight: SHEET_HDR,
      sheetFooterHeight: SHEET_FOOT,
      pinTagOf,
      tagColorOf: tagColor
    });
  }, [isBB, pins.length, c, hwAsset, verifiedCutout, artPins, showArt, artEntry, pinTagOf, tagColor]);

  if (isBB) {
    return (
      <div className="pinout-wrap">
        <div className="glass pinout-poster">
          <div className="pinout-stage" style={{ padding: 18 }}>
            <HtmlMarkup html={renderHardwareSvg(c, { width: 520, height: 220, pad: 10 })} />
          </div>
          <div className="callout blue" style={{ margin: '0 14px 14px' }}>
            This is an 830-tie-point solderless breadboard.{' '}
            <a href={baseNoslash + '/studio?preset=blink'}>Open it in the Studio</a> and use <b>Hole wiring</b>: rows a–e and f–j are separate 5-hole terminal strips, and the red/blue power rails split at the center.
          </div>
        </div>
      </div>
    );
  }

  if (!pins.length) {
    return <p className="muted small">No pin data for this part.</p>;
  }

  const sheetChrome = (VW: number, VH: number) => {
    const lw = legendTags.map((t) => Math.ceil(t.length * 6 + 22));
    const total = lw.reduce((a, b) => a + b, 0) + Math.max(0, legendTags.length - 1) * 8;
    const chips: ReactNode[] = [];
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
    const maxChars = Math.max(10, Math.floor((VW - 230) / 7.4));
    const dispName = c.name.length > maxChars ? c.name.slice(0, maxChars - 1) + '…' : c.name;
    const dimsTxt = hwAsset?.dimsMm
      ? ` · ${hwAsset.dimsMm[0].toFixed(1)}×${hwAsset.dimsMm[1].toFixed(1)} mm`
      : '';
    return (
      <g pointerEvents="none">
        <rect x="0.5" y="0.5" width={VW - 1} height={VH - 1} rx="10" fill="#FFFFFF" stroke="#D5DCE6" strokeWidth="1" />
        <text x="18" y="25" fill="#14171D" fontSize="13.5" fontWeight="800" fontFamily="sans-serif">{dispName}</text>
        <text x={VW - 18} y="25" textAnchor="end" fill="#7A8494" fontSize="10" fontWeight="700" fontFamily="sans-serif">
          {`PINOUT · ${pins.length} PINS${dimsTxt}`}
        </text>
        <line x1="14" y1="33" x2={VW - 14} y2="33" stroke="#E3E8EF" strokeWidth="1" />
        {chips}
      </g>
    );
  };

  const renderPosterSvg = (isLightbox = false) => {
    const { viewWidth: VW, viewHeight: VH, boardRect, callouts } = solved;
    const fallbackVectorLayout = !activeBoardHref
      ? renderHardwareLayout(c, {
          x: boardRect.x,
          y: boardRect.y,
          w: boardRect.w,
          h: boardRect.h,
          fit: 'contain'
        })
      : null;

    return (
      <svg
        viewBox={`0 0 ${VW} ${VH}`}
        width="100%"
        style={{
          maxWidth: isLightbox ? 1120 : Math.min(880, Math.round(VW * 1.38)),
          margin: '0 auto',
          display: 'block'
        }}
        role="img"
        aria-label={'Hardware pinout diagram for ' + c.name}
        xmlns="http://www.w3.org/2000/svg"
      >
        <SvgMarkup as="defs" html={HARDWARE_DEFS} />
        {sheetChrome(VW, VH)}

        {activeBoardHref ? (
          <image
            href={activeBoardHref}
            x={boardRect.x}
            y={boardRect.y}
            width={boardRect.w}
            height={boardRect.h}
            preserveAspectRatio="xMidYMid meet"
            filter="url(#hw-shadow)"
          />
        ) : (
          fallbackVectorLayout && <SvgMarkup filter="url(#hw-shadow)" html={fallbackVectorLayout.svg} />
        )}

        {callouts.map((co) => {
          const col0 = tagColor(co.tags[0] ?? 'Signal');
          const dim = busFilter !== 'All' && !co.tags.includes(busFilter);
          const active = tipId === co.pin.id;
          return (
            <g
              key={co.pin.id}
              className={'pin-hit' + (active ? ' hl' : '')}
              tabIndex={0}
              role="button"
              aria-label={`Pin ${co.pin.name} (${co.tags.join(', ')}): ${co.pin.desc}`}
              onMouseEnter={() => setTipId(co.pin.id)}
              onFocus={() => setTipId(co.pin.id)}
              onClick={() => setTipId(co.pin.id)}
              onKeyDown={(e: KeyboardEvent<SVGGElement>) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  setTipId(co.pin.id);
                  e.preventDefault();
                }
              }}
            >
              <title>{`Pin ${co.pin.id} — ${co.pin.name} · ${co.tags.join(' + ')}: ${co.pin.desc}`}</title>
              <rect
                x={co.badgeRect.x - 4}
                y={co.badgeRect.y - 4}
                width={co.badgeRect.w + 8}
                height={co.badgeRect.h + 8}
                fill="transparent"
              />
              <path
                d={co.leaderPathD}
                fill="none"
                stroke={active ? '#409CFF' : col0}
                strokeWidth={active ? 2.4 : 1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeOpacity={dim ? 0.18 : 0.86}
                pointerEvents="none"
              />
              <circle
                cx={co.padX}
                cy={co.padY}
                r={active ? 6.2 : 4.8}
                fill={col0}
                stroke="#0B0D12"
                strokeWidth="1.35"
                opacity={dim ? 0.25 : 1}
                pointerEvents="none"
              />
              <circle
                cx={co.padX}
                cy={co.padY}
                r="1.9"
                fill="#FFFFFF"
                opacity={dim ? 0.15 : 0.82}
                pointerEvents="none"
              />
              {co.chips.map((ch, ci) => (
                <g key={`${co.pin.id}-c${ci}`} opacity={dim ? 0.24 : 1} pointerEvents="none">
                  <rect
                    x={ch.x}
                    y={ch.y}
                    width={ch.w}
                    height={ch.h}
                    rx="4"
                    fill={ch.color || '#E8ECF2'}
                    stroke="rgba(0,0,0,.38)"
                    strokeWidth="0.8"
                  />
                  <text
                    x={ch.x + ch.w / 2}
                    y={ch.y + ch.h / 2 + ch.fontSize * 0.36}
                    textAnchor="middle"
                    fill={ch.color ? chipTextOn(ch.color) : '#14171D'}
                    fontSize={ch.fontSize}
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {ch.label}
                  </text>
                </g>
              ))}
              {co.hasPwmTilde && (
                <text
                  x={co.pwmTildeX}
                  y={co.pwmTildeY}
                  fill="#14171D"
                  opacity={dim ? 0.24 : 0.92}
                  fontSize="12"
                  fontWeight="800"
                  pointerEvents="none"
                >
                  ~
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  };

  const activeTipTags = tip ? pinTagOf(tip) : [];
  const activeTipCol = tagColor(activeTipTags[0] ?? 'Signal');

  return (
    <div className="pinout-wrap">
      <div className="glass pinout-poster">
        <div className="pinout-toolbar">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="pinout-seg" role="tablist" aria-label="Pinout view mode">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'diagram'}
                className={viewMode === 'diagram' ? 'on' : ''}
                onClick={() => setViewMode('diagram')}
              >
                {activeBoardHref ? '1:1 Studio Pinout' : 'Pinout Diagram'}
              </button>
              {hasRealPhoto && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'compare'}
                  className={viewMode === 'compare' ? 'on' : ''}
                  onClick={() => setViewMode('compare')}
                >
                  Compare Unlabeled Board
                </button>
              )}
            </div>
            {artAvailable && (
              <div className="pinout-seg" role="group" aria-label="Board artwork source">
                <button
                  type="button"
                  aria-pressed={!showArt}
                  className={!showArt ? 'on' : ''}
                  onClick={() => setArtVariant(false)}
                  title="Canonical 1:1 studio hardware cutout"
                >
                  Studio Photo
                </button>
                <button
                  type="button"
                  aria-pressed={showArt}
                  className={showArt ? 'on' : ''}
                  onClick={() => setArtVariant(true)}
                  title="AI-CAD hybrid vector illustration (labelled additive variant)"
                >
                  AI Vector Art
                </button>
              </div>
            )}
          </div>
          <div className="pinout-tools-right">
            <button className="btn btn-sm" type="button" onClick={() => setZoomOpen(true)} title="Open fullscreen pinout inspector">
              <Icon name="maximize" size={13} /> Expand
            </button>
            <button className="btn btn-sm" type="button" onClick={() => void exportSvg()} title="Download standalone SVG pinout poster">
              <Icon name="download" size={13} /> SVG
            </button>
          </div>
        </div>

        {legendTags.length > 1 && (
          <div className="pinout-filters" role="group" aria-label="Highlight pins by bus or function">
            <button
              type="button"
              className={'pf-btn' + (busFilter === 'All' ? ' on' : '')}
              aria-pressed={busFilter === 'All'}
              onClick={() => setBusFilter('All')}
            >
              All ({pins.length})
            </button>
            {legendTags.map((t) => (
              <button
                key={t}
                type="button"
                className={'pf-btn' + (busFilter === t ? ' on' : '')}
                aria-pressed={busFilter === t}
                onClick={() => setBusFilter(busFilter === t ? 'All' : t)}
              >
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
              <img
                src={safeImageSrc(comparePhotoSrc, { allowHttp: true }) ?? ''}
                srcSet={smallSrc && smallSrc !== safePhotoSrc ? `${smallSrc} 320w, ${safePhotoSrc} 640w` : undefined}
                sizes="(max-width:760px) 92vw, 560px"
                alt={`${c.name} — reference hardware photograph`}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className={photoLoaded ? 'loaded' : ''}
                onLoad={() => setPhotoLoaded(true)}
                onError={() => setPhotoErr(true)}
              />
              <figcaption className="small muted">
                1:1 studio hardware reference
                {c.imgCredit ? ` · ${c.imgCredit.replace(/^Photo:\s*/i, '')}` : photoInfo?.artist ? ` · ${photoInfo.artist}` : ''}
              </figcaption>
            </figure>
          )}
        </div>

        <div className="pinout-inspector" aria-live="polite">
          {tip ? (
            <>
              <div className="pin-insp-head">
                <span className="pin-insp-id" style={{ background: activeTipCol, color: chipTextOn(activeTipCol) }}>
                  {displayPinId(tip)}
                </span>
                <strong>{tip.name}</strong>
                <span className="muted small">{activeTipTags.join(' · ')}</span>
              </div>
              <p className="pin-insp-desc">{tip.desc}</p>
            </>
          ) : (
            <span className="muted small">
              Hover, tap, or press Tab on any pin pad to inspect voltage tolerance, bus role, and wiring notes. Use the function filters above to isolate Power, I2C, SPI, UART, or PWM pins.
            </span>
          )}
        </div>

        {showArt && artEntry && (
          <div className="pinout-foot">
            <p className="small muted">
              AI vector art variant (<code>ai-cad-hybrid</code>) — Qwen-Image-Edit-2511 restyle of the KiCad 10 layout and 3D render, with deterministic KiCad silkscreen overlay. Source layout: {artEntry.repo || 'KiCad corpus'} ({artEntry.license || 'see repo'}). The canonical studio photo stays the default.
            </p>
          </div>
        )}

        {(pinTier !== 'own' || !hasPos) && (
          <div className="pinout-foot">
            {pinTier === 'family' && (
              <p className="small muted">
                Family pinout — {fam.name}. Identical physical terminals; value, tolerance, or package differs for this variant.
              </p>
            )}
            {pinTier === 'rotating' && (
              <p className="small" style={{ color: 'var(--orange)' }}>
                Template pinout — pins shown are from {fam.name} as a structural template; verify against the vendor datasheet before PCB layout.
              </p>
            )}
            {pinTier === 'override' && (
              <p className="small muted">Subgroup package pinout — geometry matches this component package class.</p>
            )}
            {!hasPos && (
              <p className="small muted">Pin order is schematic, not board order — verify against the vendor datasheet before wiring.</p>
            )}
          </div>
        )}
      </div>

      {zoomOpen && (
        <div
          ref={lightboxRef}
          className="pinout-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${c.name} fullscreen pinout`}
          onClick={(e: MouseEvent<HTMLDivElement>) => {
            if (e.target === e.currentTarget) setZoomOpen(false);
          }}
        >
          <div className="pinout-lightbox-card glass">
            <div className="pinout-lightbox-head">
              <strong>{c.name} — 1:1 Hardware Pinout Reference</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-sm" type="button" onClick={() => void exportSvg()}>
                  <Icon name="download" size={13} /> Download SVG
                </button>
                <button className="btn btn-sm btn-primary" type="button" onClick={() => setZoomOpen(false)}>
                  <Icon name="x" size={13} /> Close
                </button>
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

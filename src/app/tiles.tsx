/* Shared hardware art SVG cache and catalog card tiles. */
import React, { useEffect, useMemo, useState } from 'react';
import { renderHardwareSvg } from '../hardware-art.ts';
import { HtmlMarkup } from '../studio/SafeMarkup.tsx';
import { Icon, catMeta } from '../icons.tsx';
import { BASE_NOSLASH } from './routing.ts';
import type { IndexedComponent } from '../catalog.ts';
import { safeImageSrc } from '../studio/part-generators.ts';
import { loadVerifiedPhotos, getVerifiedPhotoSync, type VerifiedPhotoInfo } from '../studio/eda-pack.ts';

interface SvgArtOptions {
  width?: number;
  height?: number;
  pad?: number;
  live?: unknown;
  [key: string]: unknown;
}

const _svgArtCache = new Map<string, string>();
export function svgArt(c: IndexedComponent, opts?: SvgArtOptions): string {
  const o = opts || {};
  const w = o.width || 280;
  const h = o.height || 168;
  const pad = o.pad != null ? o.pad : 10;
  if (!o.live) {
    const key = `${c.slug}|${w}|${h}|${pad}`;
    const hit = _svgArtCache.get(key);
    if (hit) return hit;
    const svg: string = renderHardwareSvg(c, { width: w, height: h, pad }) || '';
    if (_svgArtCache.size > 320) {
      const oldest = _svgArtCache.keys().next().value;
      if (oldest !== undefined) _svgArtCache.delete(oldest);
    }
    _svgArtCache.set(key, svg);
    return svg;
  }
  return renderHardwareSvg(c, Object.assign({ width: 280, height: 168, pad: 10 }, o)) || '';
}

export const HardwareTile = React.memo(function HardwareTile({ c }: { c: IndexedComponent }) {
  const [photo, setPhoto] = useState<VerifiedPhotoInfo | null>(() => getVerifiedPhotoSync(c.slug, c.familySlug));
  useEffect(() => {
    const sync = getVerifiedPhotoSync(c.slug, c.familySlug);
    if (sync) { setPhoto(sync); return; }
    let active = true;
    void loadVerifiedPhotos().then((map) => {
      if (!active) return;
      const hit = map[c.slug] ?? (c.familySlug ? map[c.familySlug] : undefined) ?? null;
      if (hit) setPhoto(hit);
    });
    return () => { active = false; };
  }, [c.slug, c.familySlug]);
  const artHtml = useMemo(() => (photo ? '' : svgArt(c, { width: 240, height: 124, pad: 8 })), [c, photo]);
  const pinCnt = (c.pins || []).length;
  return (
    <a className="glass hw-card" href={BASE_NOSLASH + '/c/' + c.slug}>
      {photo ? (
        <div className="hw-card-stage" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 124, padding: 8 }}>
          <img
            src={safeImageSrc(`${BASE_NOSLASH}/${photo.file}`) ?? ''}
            alt={`${c.name} — 1:1 hardware photo`}
            loading="lazy"
            decoding="async"
            style={{ maxWidth: '100%', maxHeight: 108, objectFit: 'contain', filter: 'drop-shadow(0 6px 12px rgba(0,0,0,.35))' }}
          />
        </div>
      ) : (
        <HtmlMarkup className="hw-card-stage" html={artHtml} />
      )}
      <div className="hw-card-body">
        <div className="hw-card-meta">
          <span>{c._sub || c.cat}</span>
          {pinCnt > 0 && <span>{pinCnt} pins</span>}
        </div>
        <h4>{c.name}</h4>
        <p>{c.summary}</p>
      </div>
    </a>
  );
});

export const Tile = React.memo(function Tile({ c }: { c: IndexedComponent }) {
  const cm = catMeta(c.cat);
  return (
    <a className="glass tile" href={BASE_NOSLASH + '/c/' + c.slug}>
      <span className="tile-ic" style={{ background: cm.color }}><Icon name={cm.icon} size={17} /></span>
      <span><h4>{c.name}</h4><p>{c.summary}</p></span>
    </a>
  );
});

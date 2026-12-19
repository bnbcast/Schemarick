/* Shared hardware art SVG cache and catalog card tiles. */
import React, { useMemo } from 'react';
import { renderHardwareSvg } from '../hardware-art.js';
import { Icon, catMeta } from '../icons.jsx';
import { BASE_NOSLASH } from './routing.ts';

const _svgArtCache = new Map();
export function svgArt(c, opts) {
  const o = opts || {};
  const w = o.width || 280, h = o.height || 168, pad = o.pad != null ? o.pad : 10;
  if (!o.live) {
    const key = `${c.slug}|${w}|${h}|${pad}`;
    let hit = _svgArtCache.get(key);
    if (hit) return hit;
    hit = renderHardwareSvg(c, { width: w, height: h, pad });
    if (_svgArtCache.size > 320) _svgArtCache.delete(_svgArtCache.keys().next().value);
    _svgArtCache.set(key, hit);
    return hit;
  }
  return renderHardwareSvg(c, Object.assign({ width: 280, height: 168, pad: 10 }, o));
}

export const HardwareTile = React.memo(function HardwareTile({ c }) {
  const artHtml = useMemo(() => svgArt(c, { width: 240, height: 124, pad: 8 }), [c]);
  const pinCnt = (c.pins || []).length;
  return (
    <a className="glass hw-card" href={BASE_NOSLASH + '/c/' + c.slug}>
      <div className="hw-card-stage" dangerouslySetInnerHTML={{ __html: artHtml }} />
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

export const Tile = React.memo(function Tile({ c }) {
  const cm = catMeta(c.cat);
  return (
    <a className="glass tile" href={BASE_NOSLASH + '/c/' + c.slug}>
      <span className="tile-ic" style={{ background: cm.color }}><Icon name={cm.icon} size={17} /></span>
      <span><h4>{c.name}</h4><p>{c.summary}</p></span>
    </a>
  );
});

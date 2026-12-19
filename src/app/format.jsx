/* Small JSX text formatting helpers shared by App views. */
import React from 'react';
import { norm } from '../catalog.ts';

export function mdNodes(text) {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

export function hlNodes(text, q) {
  const t = norm(q).trim().split(/\s+/)[0]; if (!t) return text;
  const i = norm(text).indexOf(t); if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + t.length)}</mark>{text.slice(i + t.length)}</>;
}

/* CL: second-level facet labels for the two mega-buckets (keys computed in catalog.js). */
export const FACET_LABELS = {
  ceramic: 'Ceramic capacitors', electrolytic: 'Electrolytic capacitors', tantalum: 'Tantalum capacitors', film: 'Film capacitors',
  standard: 'Standard resistors', e96: 'E96 precision resistors', power: 'Power resistors', potentiometer: 'Potentiometers', fuse: 'Fuses'
};

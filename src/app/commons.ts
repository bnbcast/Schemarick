/* Real reference photos via Wikimedia Commons (CC-licensed product photos).
   Serial spaced queue (Commons 429s aggressively) + persistent localStorage cache. */
import { reportCaughtError } from '../studio/error-reporting.ts';
import { useEffect, useState } from 'react';
import type { CommonsImageInfo } from '../types/schemarick.d.ts';

interface PhotoCacheEntry {
  info: CommonsImageInfo | null;
  exp: number;
}

interface CommonsPage {
  index?: number;
  title?: string;
  imageinfo?: Array<{
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }>;
}

interface CommonsResponse {
  query?: {
    pages?: CommonsPage[];
  };
}

const commonsMem = new Map<string, CommonsImageInfo | null>();
let photoQueue: Promise<unknown> = Promise.resolve();
let lastPhotoFetch = 0;

function schedulePhoto<T>(task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const gap = 900 - (Date.now() - lastPhotoFetch);
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    lastPhotoFetch = Date.now();
    return task();
  };
  const next = photoQueue.then(run, run);
  photoQueue = next;
  return next;
}

function photoCacheGet(key: string): CommonsImageInfo | null | undefined {
  if (commonsMem.has(key)) return commonsMem.get(key);
  try {
    const raw = localStorage.getItem('schemarick:photos:v2');
    const store = (raw ? JSON.parse(raw) : {}) as Record<string, PhotoCacheEntry>;
    const ent = store[key];
    if (ent && ent.exp > Date.now()) {
      commonsMem.set(key, ent.info);
      return ent.info;
    }
  } catch (caught) { reportCaughtError('app-commons', caught); /* ignore storage errors */ }
  return undefined;
}

function photoCacheSet(key: string, info: CommonsImageInfo | null, ttlMs: number): void {
  commonsMem.set(key, info);
  try {
    const raw = localStorage.getItem('schemarick:photos:v2');
    const store = (raw ? JSON.parse(raw) : {}) as Record<string, PhotoCacheEntry>;
    store[key] = { info, exp: Date.now() + ttlMs };
    const keys = Object.keys(store);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((k) => delete store[k]);
    localStorage.setItem('schemarick:photos:v2', JSON.stringify(store));
  } catch (caught) { reportCaughtError('app-commons', caught); /* ignore storage errors */ }
}

function stripMeta(v: string | undefined): string {
  return String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function commonsAccept(p: CommonsPage, queryCore: string): CommonsImageInfo | null {
  const ii = p.imageinfo && p.imageinfo[0];
  if (!ii || !ii.thumburl) return null;
  if (ii.mime && ii.mime !== 'image/jpeg' && ii.mime !== 'image/png') return null;
  if (ii.width && ii.width < 400) return null;
  if (ii.height && ii.height < 400) return null;
  const em = ii.extmetadata || {};
  const lic = stripMeta(em.LicenseShortName && em.LicenseShortName.value);
  if (lic && !/^(CC0|Public domain|CC BY(-SA)? \d\.\d)$/.test(lic)) return null;
  const title = p.title || '';
  if (/pinout|schematic|block diagram|datasheet|logo|poster|cutaway|diagram/i.test(title)) return null;
  if (/peacock|lymph|micrograph|histolog|butterfly|insect|spider|frog|snake/i.test(title)) return null;
  if (queryCore) {
    const titleNorm = title.toLowerCase().replace(/[^a-z0-9]/g, ' ');
    const toks = queryCore.toLowerCase().match(/[a-z0-9][a-z0-9\-]*/g) || [];
    const distinctive = [...new Set(toks)].filter((t) => t.length >= 4 || /\d/.test(t));
    if (distinctive.length) {
      const matches = distinctive.filter((t) => titleNorm.split(' ').includes(t) || titleNorm.includes(t));
      if (!matches.length) return null;
      if (distinctive.length >= 3 && matches.length < 2) return null;
    }
  }
  const artist = stripMeta(em.Artist && em.Artist.value) || stripMeta(em.Credit && em.Credit.value);
  const attrReq = em.AttributionRequired && em.AttributionRequired.value === 'true';
  if (attrReq && !artist) return null;
  return {
    src: (ii.thumburl ?? '').split('?')[0] ?? '',
    title,
    page: (ii.descriptionurl || '').split('?')[0] ?? '',
    artist,
    license: lic,
    licenseUrl: (em.LicenseUrl && em.LicenseUrl.value) || ''
  };
}

async function commonsSearch(q: string, signal?: AbortSignal): Promise<CommonsResponse | null> {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrsearch=' +
    encodeURIComponent(q + ' filetype:bitmap') + '&gsrlimit=6&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=640&origin=*';
  const r = await fetch(url, signal ? { signal } : {});
  if (r.status === 429) {
    await new Promise((res) => setTimeout(res, 2000));
    const r2 = await fetch(url, signal ? { signal } : {});
    if (!r2.ok) return null;
    return (await r2.json()) as CommonsResponse;
  }
  if (!r.ok) return null;
  return (await r.json()) as CommonsResponse;
}

export function prewarmImg(src: string | null | undefined): void {
  if (!src || typeof Image === 'undefined') return;
  try {
    const im = new Image();
    im.referrerPolicy = 'no-referrer';
    im.decoding = 'async';
    im.src = src;
  } catch (caught) { reportCaughtError('app-commons', caught); /* ignore preload errors */ }
}

export function smallThumb(src: string | null | undefined): string | null | undefined {
  return src ? src.replace(/\/\d+px-/, '/320px-') : src;
}

export function useCommonsImage(queryName?: string | null, directUrl?: string | null): CommonsImageInfo | null {
  const [info, setInfo] = useState<CommonsImageInfo | null>(() => {
    if (directUrl) return { src: directUrl, title: '', artist: '', license: '', page: '' };
    const hit = queryName ? photoCacheGet(queryName) : undefined;
    return hit === undefined ? null : hit;
  });

  useEffect(() => {
    if (directUrl) {
      setInfo({ src: directUrl, title: '', artist: '', license: '', page: '' });
      return;
    }
    if (!queryName) return;
    const hit = photoCacheGet(queryName);
    if (hit !== undefined) {
      setInfo(hit);
      return;
    }
    let alive = true;
    const core = queryName.replace(/\([^)]*\)/g, ' ').replace(/\s[—–-]\s.*$/, '').replace(/\s+/g, ' ').trim();
    const bare = (core.match(/[A-Za-z0-9][A-Za-z0-9\-]*/g) || []).sort((a, b) => b.length - a.length)[0] || core;
    const ladder = [...new Set([core, bare].filter(Boolean))];
    void schedulePhoto(async () => {
      let sawResponse = false;
      for (const q of ladder) {
        try {
          const j = await commonsSearch(q);
          if (j && j.query) sawResponse = true;
          const pages = ((j && j.query && j.query.pages) || []).slice().sort((a, b) => (a.index || 99) - (b.index || 99));
          for (const p of pages) {
            const acc = commonsAccept(p, core);
            if (acc) {
              photoCacheSet(queryName, acc, 30 * 864e5);
              if (alive) setInfo(acc);
              return;
            }
          }
        } catch (caught) { reportCaughtError('app-commons', caught); /* next rung / negative cache below */ }
      }
      photoCacheSet(queryName, null, sawResponse ? 7 * 864e5 : 12 * 36e5);
      if (alive) setInfo(null);
    }).catch(() => {});
    return () => { alive = false; };
  }, [queryName, directUrl]);

  return info;
}

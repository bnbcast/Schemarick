/* Local Maker Profile, attached oscilloscope CSV captures, reference build photos, and achievements. */
import { reportCaughtError } from './error-reporting.ts';
import { idbSet } from './idb-store.ts';
import { safeExternalUrl } from './part-generators.ts';
import { retentionPolicyFor, splitRetention, type WebStorageLike } from './retention-storage.ts';

/** localStorage when available (never throws in private/blocked contexts). */
function browserStorage(): WebStorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (caught) {
    reportCaughtError('studio-profile-store', caught);
    return null;
  }
}

const PROFILE_KEY = 'schemarick:profile:v1';
const CAPTURES_KEY = 'schemarick:captures:v1';
const PHOTOS_KEY = 'schemarick:photos:v1';
const PINNED_KEY = 'schemarick:pinned:v1';

/** Keys owned by the maker profile; workspace-cache clearing must preserve them (0528). */
export const PROFILE_STORAGE_KEYS: readonly string[] = Object.freeze([PROFILE_KEY, CAPTURES_KEY, PHOTOS_KEY, PINNED_KEY]);

const WORKSPACE_CACHE_PREFIXES: readonly string[] = Object.freeze([
  'schemarick:projects',
  'schemarick:workspace-cache',
  'schemarick:project',
  'schemarick:autosave',
  'schemarick:recovery',
  'schemarick:trash',
  'schemarick:session',
  'project:',
  'recovery:',
  'trash:',
  'quarantine:',
  'asset:'
]);

export interface ClearableStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  removeItem(key: string): void;
}

export interface ClearCacheResult {
  cleared: string[];
  preserved: string[];
}

/**
 * Clear workspace/project caches while keeping profile preferences isolated
 * (0528). With key enumeration unavailable only the known project keys are
 * removed, and profile keys are never touched.
 */
export function clearWorkspaceProjectCache(storage: ClearableStorage | null | undefined): ClearCacheResult {
  const result: ClearCacheResult = { cleared: [], preserved: [] };
  if (!storage) return result;
  const preserved = new Set<string>(PROFILE_STORAGE_KEYS);
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key != null) keys.push(key);
    }
  } catch (caught) { reportCaughtError('studio-profile-store', caught); /* enumeration unavailable */ }
  for (const key of keys) {
    if (preserved.has(key)) {
      result.preserved.push(key);
      continue;
    }
    if (WORKSPACE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      try {
        storage.removeItem(key);
        result.cleared.push(key);
      } catch (caught) { reportCaughtError('studio-profile-store', caught); /* ignore */ }
    }
  }
  return result;
}

export interface MakerProfile {
  name: string;
  handle: string;
  bio: string;
  location: string;
  website: string;
  avatarColor: string;
  updatedAt: number;
}

export interface ScopeCaptureRecord {
  id: string;
  label: string;
  createdAt: number;
  samples: number;
  channels: string[];
  preview: number[];
  csv: string;
}

export interface BuildPhotoRecord {
  id: string;
  caption: string;
  projectTitle: string;
  createdAt: number;
  dataUrl: string;
}

interface ProfileBadge {
  id: string;
  title: string;
  desc: string;
  earned: boolean;
  color: string;
}

export const AVATAR_COLORS = ['#0A84FF', '#30D158', '#BF5AF2', '#FF9F0A', '#64D2FF', '#FF5F56'];

const DEFAULT_PROFILE: MakerProfile = {
  name: 'Maker Bench',
  handle: 'maker',
  bio: 'Building Arduino, ESP32, and analog circuits inside Schemarick.',
  location: 'Local Lab',
  website: '',
  avatarColor: '#0A84FF',
  updatedAt: 0
};

export function sanitizeProfileData(raw: Partial<MakerProfile> | null | undefined): MakerProfile {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cleanHandle = String(src.handle || DEFAULT_PROFILE.handle)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24) || 'maker';
  const color = AVATAR_COLORS.includes(String(src.avatarColor || ''))
    ? String(src.avatarColor)
    : DEFAULT_PROFILE.avatarColor;
  const rawUrl = String(src.website || '').trim();
  const safeWebsite = safeExternalUrl(rawUrl, { allowHttp: true, allowRelative: false, maxLength: 256 }) ?? '';
  return {
    name: String(src.name || DEFAULT_PROFILE.name).trim().slice(0, 48) || DEFAULT_PROFILE.name,
    handle: cleanHandle,
    bio: String(src.bio || '').trim().slice(0, 240),
    location: String(src.location || '').trim().slice(0, 48),
    website: safeWebsite,
    avatarColor: color,
    updatedAt: typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) ? src.updatedAt : Date.now()
  };
}

export function initialsOf(name: string): string {
  const words = String(name || 'M').trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return 'M';
  if (words.length === 1) return first.slice(0, 2).toUpperCase();
  const last = words[words.length - 1];
  return ((first[0] ?? '') + (last?.[0] ?? '')).toUpperCase();
}

export function computeProfileBadges(stats: {
  buildsDone: number;
  savedProjects: number;
  capturesCount: number;
  photosCount: number;
}): ProfileBadge[] {
  return [
    { id: 'first-build', title: 'First Spark', desc: 'Complete 1 guided build', earned: stats.buildsDone >= 1, color: '#30D158' },
    { id: 'five-builds', title: 'Bench Regular', desc: 'Complete 5 guided builds', earned: stats.buildsDone >= 5, color: '#0A84FF' },
    { id: 'all-builds', title: 'Curriculum Master', desc: 'Finish all 12 guided builds', earned: stats.buildsDone >= 12, color: '#BF5AF2' },
    { id: 'saved-circuit', title: 'Circuit Author', desc: 'Save 1 project in Studio', earned: stats.savedProjects >= 1, color: '#64D2FF' },
    { id: 'scope-capture', title: 'Lab Archivist', desc: 'Attach 1 scope CSV capture', earned: stats.capturesCount >= 1, color: '#FF9F0A' },
    { id: 'build-photo', title: 'Hardware Builder', desc: 'Attach 1 physical build photo', earned: stats.photosCount >= 1, color: '#FF5F56' }
  ];
}

export function loadProfile(): MakerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return sanitizeProfileData(JSON.parse(raw));
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: MakerProfile): MakerProfile {
  const clean = sanitizeProfileData({ ...profile, updatedAt: Date.now() });
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(clean)); } catch (caught) { reportCaughtError('studio-profile-store', caught); /* ignore */ }
  void idbSet(PROFILE_KEY, clean);
  return clean;
}

export function loadScopeCaptures(): ScopeCaptureRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CAPTURES_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveScopeCaptures(list: ScopeCaptureRecord[]): boolean {
  const storage = browserStorage();
  // 0998: the configured capture retention (age + entry cap) is applied on
  // every write; defaults preserve the previous 20-entry cap.
  const policy = retentionPolicyFor('captures', storage);
  const trimmed = splitRetention(list, policy, (capture) => capture.createdAt).keep;
  void idbSet(CAPTURES_KEY, trimmed);
  if (!storage) return false;
  try {
    storage.setItem(CAPTURES_KEY, JSON.stringify(trimmed));
    return true;
  } catch (caught) {
    reportCaughtError('studio-profile-store', caught);
    return false;
  }
}

export function attachScopeCapture(label: string, csv: string, preview: number[], channels: string[]): ScopeCaptureRecord {
  const rec: ScopeCaptureRecord = {
    id: 'cap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    label: label.trim().slice(0, 64) || 'Scope Capture',
    createdAt: Date.now(),
    samples: preview.length,
    channels: channels.slice(0, 8),
    preview: preview.slice(-60),
    csv
  };
  const next = [rec, ...loadScopeCaptures()];
  saveScopeCaptures(next);
  return rec;
}

export function loadBuildPhotos(): BuildPhotoRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PHOTOS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveBuildPhotos(list: BuildPhotoRecord[]): boolean {
  const trimmed = list.slice(0, 12);
  void idbSet(PHOTOS_KEY, trimmed);
  try {
    localStorage.setItem(PHOTOS_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function loadPinnedProjects(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(PINNED_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function savePinnedProjects(map: Record<string, boolean>): void {
  try { localStorage.setItem(PINNED_KEY, JSON.stringify(map)); } catch (caught) { reportCaughtError('studio-profile-store', caught); /* ignore */ }
}

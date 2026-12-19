/* Local Maker Profile, attached oscilloscope CSV captures, reference build photos, and achievements. */
import { idbSet } from './idb-store.ts';

export const PROFILE_KEY = 'schemarick:profile:v1';
export const CAPTURES_KEY = 'schemarick:captures:v1';
export const PHOTOS_KEY = 'schemarick:photos:v1';
export const PINNED_KEY = 'schemarick:pinned:v1';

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

export interface ProfileBadge {
  id: string;
  title: string;
  desc: string;
  earned: boolean;
  color: string;
}

export const AVATAR_COLORS = ['#0A84FF', '#30D158', '#BF5AF2', '#FF9F0A', '#64D2FF', '#FF5F56'];

export const DEFAULT_PROFILE: MakerProfile = {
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
  const safeWebsite = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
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
  if (!words.length) return 'M';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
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
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(clean)); } catch { /* ignore */ }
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
  const trimmed = list.slice(0, 20);
  void idbSet(CAPTURES_KEY, trimmed);
  try {
    localStorage.setItem(CAPTURES_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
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
  const next = [rec, ...loadScopeCaptures()].slice(0, 20);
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
  try { localStorage.setItem(PINNED_KEY, JSON.stringify(map)); } catch { /* ignore */ }
}

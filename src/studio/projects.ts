/* Local browser-saved circuit projects index (strict TypeScript, zero backend). */

export const PROJECTS_KEY = 'schemarick:projects:v1';
export const MAX_PROJECTS = 20;

export interface SavedProject {
  id: string;
  name: string;
  ts: number;
  count: number;
  json: string;
}

export function loadProjectsIndex(): SavedProject[] {
  try {
    const v = JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]');
    return Array.isArray(v) ? (v as SavedProject[]) : [];
  } catch {
    return [];
  }
}

export function saveProjectsIndex(list: SavedProject[], onError?: () => void): boolean {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
    return true;
  } catch {
    if (onError) onError();
    return false;
  }
}

export function createProjectEntry(name: string, count: number, json: string): SavedProject {
  const clean = String(name || '').trim() || 'Untitled circuit';
  return {
    id: 'p' + Date.now().toString(36),
    name: clean.slice(0, 60),
    ts: Date.now(),
    count,
    json
  };
}

export function renameProjectEntry(list: SavedProject[], id: string, name: string): SavedProject[] {
  const clean = String(name || '').trim().slice(0, 60);
  if (!clean) return list;
  return list.map((x) => (x.id === id ? { ...x, name: clean } : x));
}

export function removeProjectEntry(list: SavedProject[], id: string): SavedProject[] {
  return list.filter((x) => x.id !== id);
}

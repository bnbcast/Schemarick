// SPDX-License-Identifier: MIT
/* Plain-English change card builder for the Version History modal. */
import type { WorkspaceFileDiff } from './git-vcs.ts';

export interface SimpleChangeCard {
  key: string;
  badge: 'Added' | 'Updated' | 'Removed' | 'Wired' | 'Unwired';
  tone: 'green' | 'blue' | 'red';
  title: string;
  detail: string;
}

export function friendlyAreaName(diff: WorkspaceFileDiff): { title: string; subtitle: string; color: string } {
  if (diff.domain === 'board') return { title: 'Board & Wiring', subtitle: diff.summary, color: 'var(--orange)' };
  if (diff.domain === 'schematic') return { title: 'Schematic Sheet', subtitle: diff.summary, color: 'var(--accent-bright)' };
  if (diff.domain === 'pcb') return { title: 'PCB Layout', subtitle: diff.summary, color: 'var(--green)' };
  const file = diff.path.split('/').pop() || diff.path;
  return { title: `Code · ${file}`, subtitle: diff.summary, color: 'var(--purple)' };
}

function formatPartLabel(slug: string, id: string): string {
  const cleanSlug = slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return `${cleanSlug} (${id.toUpperCase()})`;
}

function extractReadableParams(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const bits: string[] = [];
    if (typeof parsed.ohms === 'number') bits.push(`${parsed.ohms} Ω`);
    if (typeof parsed.vf === 'number') bits.push(`${parsed.vf} V`);
    if (typeof parsed.value === 'string' && parsed.value) bits.push(parsed.value);
    if (typeof parsed.footprint === 'string' && parsed.footprint) bits.push(`Footprint ${parsed.footprint}`);
    if (typeof parsed.mainFile === 'string' && parsed.mainFile) bits.push(`Sketch ${parsed.mainFile}`);
    return bits.join(' · ');
  } catch {
    return '';
  }
}

export function buildSimpleChangeCards(diff: WorkspaceFileDiff): SimpleChangeCard[] {
  if (diff.domain === 'code') return [];
  const addedParts = new Map<string, { slug: string; pos: string; params: string }>();
  const removedParts = new Map<string, { slug: string; pos: string; params: string }>();
  const cards: SimpleChangeCard[] = [];

  for (let i = 0; i < diff.lines.length; i += 1) {
    const line = diff.lines[i];
    if (!line || line.kind === 'context') continue;
    const text = line.text.trim();

    const partMatch = text.match(/^PART\s+(\S+)\s+(\S+)\s+@\(([^)]+)\)(?:\s+rot=(-?\d+))?(?:\s+params=(\{.*\}))?/);
    if (partMatch) {
      const id = partMatch[1] ?? '';
      const slug = partMatch[2] ?? '';
      const pos = partMatch[3] ?? '';
      const params = partMatch[5] ? extractReadableParams(partMatch[5]) : '';
      if (line.kind === 'add') addedParts.set(id, { slug, pos, params });
      else removedParts.set(id, { slug, pos, params });
      continue;
    }

    const wireMatch = text.match(/^WIRE\s+\{"k":"([^"]+)","pin":"([^"]+)"\}\s*->\s*\{"k":"([^"]+)","pin":"([^"]+)"\}/);
    if (wireMatch) {
      const fromPart = (wireMatch[1] ?? '').toUpperCase();
      const fromPin = wireMatch[2] ?? '';
      const toPart = (wireMatch[3] ?? '').toUpperCase();
      const toPin = wireMatch[4] ?? '';
      cards.push({
        key: `w-${i}-${line.kind}`,
        badge: line.kind === 'add' ? 'Wired' : 'Unwired',
        tone: line.kind === 'add' ? 'green' : 'red',
        title: `${fromPart} (${fromPin}) → ${toPart} (${toPin})`,
        detail: line.kind === 'add' ? 'New wire connection added' : 'Wire connection removed'
      });
      continue;
    }

    if (text.length > 0 && !text.startsWith('{') && !text.startsWith('}')) {
      cards.push({
        key: `o-${i}-${line.kind}`,
        badge: line.kind === 'add' ? 'Added' : 'Removed',
        tone: line.kind === 'add' ? 'green' : 'red',
        title: text.length > 72 ? `${text.slice(0, 72)}…` : text,
        detail: line.kind === 'add' ? 'Added to layout' : 'Removed from layout'
      });
    }
  }

  for (const [id, addInfo] of addedParts.entries()) {
    const oldInfo = removedParts.get(id);
    if (oldInfo) {
      removedParts.delete(id);
      let detail = 'Component settings updated';
      if (oldInfo.params && addInfo.params && oldInfo.params !== addInfo.params) {
        detail = `${oldInfo.params} → ${addInfo.params}`;
      } else if (oldInfo.pos !== addInfo.pos) {
        detail = `Moved to (${addInfo.pos})`;
      } else if (addInfo.params) {
        detail = addInfo.params;
      }
      cards.unshift({
        key: `p-upd-${id}`,
        badge: 'Updated',
        tone: 'blue',
        title: formatPartLabel(addInfo.slug, id),
        detail
      });
    } else {
      cards.unshift({
        key: `p-add-${id}`,
        badge: 'Added',
        tone: 'green',
        title: formatPartLabel(addInfo.slug, id),
        detail: addInfo.params || 'Placed on workspace'
      });
    }
  }

  for (const [id, remInfo] of removedParts.entries()) {
    cards.push({
      key: `p-rem-${id}`,
      badge: 'Removed',
      tone: 'red',
      title: formatPartLabel(remInfo.slug, id),
      detail: remInfo.params || 'Removed from workspace'
    });
  }

  return cards;
}

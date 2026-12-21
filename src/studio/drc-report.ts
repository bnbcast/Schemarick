/* DRC report exporters: JSON, CSV, SARIF 2.1.0 and a dependency-free PDF.
 * Every export preserves coordinates, layer, nets and actual-vs-required values.
 */
import { escapeCsvCell } from './industrial-engine.ts';
import { getDrcRule, type DrcSeverity } from './drc-rules.ts';
import type { DrcReport } from './drc-checks.ts';

export type DrcReportFormat = 'json' | 'csv' | 'sarif' | 'pdf';

export interface DrcReportMeta {
  projectName?: string;
  toolVersion?: string;
  artifactUri?: string;
}

export interface DrcExport {
  format: DrcReportFormat;
  mimeType: string;
  extension: string;
  data: string | Uint8Array;
}

export function toJsonReport(report: DrcReport, meta: DrcReportMeta = {}): string {
  return JSON.stringify({
    schemaVersion: 'schemarick.drc-report/1',
    tool: { name: 'Schemarick Studio DRC', version: meta.toolVersion ?? '3.5.2' },
    ...(meta.projectName ? { projectName: meta.projectName } : {}),
    profileId: report.profileId,
    boardFingerprint: report.boardFingerprint,
    stats: report.stats,
    violations: report.violations,
    waived: report.waived,
    staleWaivers: report.staleWaivers
  }, null, 2);
}

export function toCsvReport(report: DrcReport): string {
  const header = ['ruleId', 'severity', 'category', 'layer', 'x_mm', 'y_mm', 'netA', 'netB', 'actual_mm', 'required_mm', 'itemA', 'itemB', 'message', 'fingerprint'];
  const rows = report.violations.map((v) => [
    v.ruleId, v.severity, v.category, v.layer ?? '', v.x, v.y,
    v.nets[0] ?? '', v.nets[1] ?? '',
    v.actualMm ?? '', v.requiredMm ?? '', v.itemA ?? '', v.itemB ?? '',
    v.message, v.fingerprint
  ]);
  return [header, ...rows].map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\n');
}

function sarifLevel(v: { severity: DrcSeverity }): 'error' | 'warning' | 'note' {
  if (v.severity === 'BLOCKER' || v.severity === 'ERROR') return 'error';
  if (v.severity === 'WARNING') return 'warning';
  return 'note';
}

export function toSarifReport(report: DrcReport, meta: DrcReportMeta = {}): string {
  const usedRules = [...new Set(report.violations.map((v) => v.ruleId))].map((id) => {
    const rule = getDrcRule(id);
    return {
      id: rule.id,
      name: rule.title.replace(/[^A-Za-z0-9]+/g, '_'),
      shortDescription: { text: rule.title },
      fullDescription: { text: `${rule.title}. ${rule.hint}${rule.ipcRef ? ` Reference: ${rule.ipcRef}.` : ''}` },
      defaultConfiguration: { level: sarifLevel({ severity: rule.severity }) },
      properties: { category: rule.category, ...(rule.ipcRef ? { ipcRef: rule.ipcRef } : {}), ...(rule.fabRef ? { fabRef: rule.fabRef } : {}) }
    };
  });
  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: {
        driver: {
          name: 'Schemarick Studio DRC',
          informationUri: 'https://schemarick.dev',
          version: meta.toolVersion ?? '3.5.2',
          rules: usedRules
        }
      },
      results: report.violations.map((v) => ({
        ruleId: v.ruleId,
        level: sarifLevel(v),
        message: { text: v.message },
        locations: [{
          physicalLocation: {
            artifactLocation: { uri: meta.artifactUri ?? 'board.json' },
            region: { startLine: 1, startColumn: 1 }
          }
        }],
        fingerprints: { 'schemarick/violation': v.fingerprint },
        properties: {
          layer: v.layer ?? null,
          nets: v.nets,
          actualMm: v.actualMm ?? null,
          requiredMm: v.requiredMm ?? null,
          itemA: v.itemA ?? null,
          itemB: v.itemB ?? null
        }
      }))
    }]
  };
  return JSON.stringify(sarif, null, 2);
}

function pdfEscape(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Minimal valid PDF 1.4 writer: Helvetica text, one page per ~54 lines, correct xref.
 * ASCII-only so string length equals byte length.
 */
export function toPdfReport(report: DrcReport, meta: DrcReportMeta = {}): Uint8Array {
  const title = `Schemarick DRC Report — ${meta.projectName ?? 'Untitled'}`;
  const header = [
    title,
    `Profile: ${report.profileId}   Board: ${report.boardFingerprint}`,
    `Violations: ${report.stats.total} (B:${report.stats.blockers} E:${report.stats.errors} W:${report.stats.warnings} I:${report.stats.infos})  Waived: ${report.stats.waived}  Stale waivers: ${report.stats.staleWaivers}`,
    ''
  ];
  const body = report.violations.map((v) =>
    `[${v.severity}] ${v.ruleId} @ (${v.x.toFixed(3)}, ${v.y.toFixed(3)}) ${v.layer ?? '-'} [${v.nets.join(', ') || '-'}] ${v.actualMm !== undefined ? `actual ${v.actualMm}` : ''}${v.requiredMm !== undefined ? ` / req ${v.requiredMm}` : ''} - ${v.message}`
  );
  const lines = [...header, ...(body.length > 0 ? body : ['No active violations.'])];
  const perPage = 54;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));

  const objects: string[] = [];
  const pageObjectNumbers = pages.map((_, i) => 4 + i * 2);
  const fontNumber = 3;
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[fontNumber] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((pageLines, index) => {
    const pageNumber = pageObjectNumbers[index];
    if (pageNumber === undefined) return;
    const contentNumber = pageNumber + 1;
    const content = [
      'BT',
      '/F1 9 Tf',
      '40 802 Td',
      ...pageLines.flatMap((line) => [`(${pdfEscape(line)}) Tj`, '0 -14 Td']),
      'ET'
    ].join('\n');
    objects[pageNumber] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontNumber} 0 R >> >> /Contents ${contentNumber} 0 R >>`;
    objects[contentNumber] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < objects.length; i++) {
    if (!objects[i]) continue;
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  const maxObject = objects.length - 1;
  pdf += `xref\n0 ${maxObject + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxObject; i++) {
    pdf += `${(offsets[i] ?? 0).toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxObject + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

export function exportDrcReport(report: DrcReport, format: DrcReportFormat, meta: DrcReportMeta = {}): DrcExport {
  switch (format) {
    case 'json':
      return { format, mimeType: 'application/json', extension: 'json', data: toJsonReport(report, meta) };
    case 'csv':
      return { format, mimeType: 'text/csv', extension: 'csv', data: toCsvReport(report) };
    case 'sarif':
      return { format, mimeType: 'application/sarif+json', extension: 'sarif', data: toSarifReport(report, meta) };
    case 'pdf':
      return { format, mimeType: 'application/pdf', extension: 'pdf', data: toPdfReport(report, meta) };
    default: {
      const never: never = format;
      throw new Error(`Unsupported DRC report format: ${String(never)}`);
    }
  }
}

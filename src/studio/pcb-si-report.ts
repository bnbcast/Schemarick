/* Structured SI / impedance / IR-drop report export for Schemarick Studio.
 *
 * Aggregates impedance cross-checks, IR-drop, crosstalk, byte-lane matching,
 * creepage, EMI and stub results into a single structured report that can be
 * exported as JSON or RFC-4180 CSV. `IndustrialConsole.tsx` is a UI file that
 * consumes `buildSiReport` / `siReportToJson` / `siReportToCsv`; this module
 * is pure data so it stays testable without a DOM.
 *
 * Strict TypeScript, zero dependencies.
 */
import { escapeCsvCell } from './industrial-engine.ts';
import type { ImpedanceCrossCheck } from './pcb-si-impedance.ts';
import type { CreepageResult, CrosstalkResult, EdgeEmiWarning, IrDropResult, StubWarning } from './pcb-si-integrity.ts';
import type { ByteLaneMatchResult } from './pcb-diff-pair.ts';

export type ReportValue = string | number | boolean | null;

export interface SiReportRow {
  item: string;
  fields: Record<string, ReportValue>;
}

export interface SiReportSection {
  id: string;
  title: string;
  rows: SiReportRow[];
}

export interface SiReport {
  title: string;
  projectName: string;
  generatedBy: 'Schemarick Studio';
  formatVersion: 1;
  sections: SiReportSection[];
  summary: { warnings: number; errors: number; pass: boolean };
}

export interface SiReportInput {
  projectName: string;
  impedance?: readonly ImpedanceCrossCheck[];
  irDrop?: ReadonlyArray<{ id: string; result: IrDropResult }>;
  crosstalk?: ReadonlyArray<{ id: string; result: CrosstalkResult }>;
  byteLanes?: ByteLaneMatchResult;
  creepage?: ReadonlyArray<{ id: string; result: CreepageResult }>;
  emi?: readonly EdgeEmiWarning[];
  stubWarnings?: readonly StubWarning[];
}

function section(id: string, title: string, rows: SiReportRow[]): SiReportSection {
  return { id, title, rows };
}

/**
 * Build the structured report from the analysis results of a board. Rows are
 * plain records so the same data serializes to JSON and CSV.
 */
export function buildSiReport(input: SiReportInput): SiReport {
  const sections: SiReportSection[] = [];
  if (input.impedance && input.impedance.length > 0) {
    sections.push(
      section(
        'impedance',
        'Impedance cross-checks',
        input.impedance.map((z, i) => ({
          item: `${z.kind}-${i + 1}`,
          fields: {
            kind: z.kind,
            ipc2141Ohm: z.ipc2141Ohm,
            waddellOhm: z.waddellOhm,
            deltaPct: z.deltaPct,
            tolerancePct: z.tolerancePct,
            withinTolerance: z.withinTolerance
          }
        }))
      )
    );
  }
  if (input.irDrop && input.irDrop.length > 0) {
    sections.push(
      section(
        'ir-drop',
        'DC IR drop',
        input.irDrop.map((e) => ({
          item: e.id,
          fields: {
            resistanceOhm: e.result.resistanceOhm,
            dropMv: e.result.dropMv,
            powerMw: e.result.powerMw,
            currentDensityAmm2: e.result.currentDensityAmm2
          }
        }))
      )
    );
  }
  if (input.crosstalk && input.crosstalk.length > 0) {
    sections.push(
      section(
        'crosstalk',
        'Crosstalk estimates',
        input.crosstalk.map((e) => ({
          item: e.id,
          fields: {
            nextPct: e.result.nextPct,
            fextPct: e.result.fextPct,
            coupledLengthMm: e.result.coupledLengthMm,
            riskLevel: e.result.riskLevel,
            exceedsThreshold: e.result.exceedsThreshold
          }
        }))
      )
    );
  }
  if (input.byteLanes) {
    sections.push(
      section(
        'length-matching',
        'Byte-lane delay matching',
        input.byteLanes.groups.flatMap((g) => [
          {
            item: `${g.id}:group`,
            fields: { targetMm: g.targetMm, skewPs: g.skewPs, withinBudget: g.withinBudget }
          },
          ...g.members.map((m) => ({
            item: `${g.id}:${m.net}`,
            fields: { lengthMm: m.lengthMm, deltaPs: m.deltaPs, suggestedMeanderMm: m.suggestedMeanderMm }
          }))
        ])
      )
    );
  }
  if (input.creepage && input.creepage.length > 0) {
    sections.push(
      section(
        'creepage',
        'High-voltage creepage',
        input.creepage.map((e) => ({
          item: e.id,
          fields: {
            voltageV: e.result.voltageV,
            requiredMm: e.result.requiredMm,
            coated: e.result.coated,
            pollutionDegree: e.result.pollutionDegree,
            basis: e.result.basis
          }
        }))
      )
    );
  }
  if (input.emi && input.emi.length > 0) {
    sections.push(
      section(
        'emi',
        'Board-edge EMI warnings',
        input.emi.map((e) => ({
          item: e.traceId,
          fields: {
            netId: e.netId,
            minEdgeDistanceMm: e.minEdgeDistanceMm,
            recommendedMm: e.recommendedMm,
            severity: e.severity,
            message: e.message
          }
        }))
      )
    );
  }
  if (input.stubWarnings && input.stubWarnings.length > 0) {
    sections.push(
      section(
        'stubs',
        'Stub-length warnings',
        input.stubWarnings.map((e) => ({
          item: e.netId,
          fields: { stubLengthMm: e.stubLengthMm, maxMm: e.maxMm, severity: e.severity, message: e.message }
        }))
      )
    );
  }
  let warnings = 0;
  let errors = 0;
  for (const s of sections) {
    for (const row of s.rows) {
      const sev = row.fields.severity;
      const risk = row.fields.riskLevel;
      const status = row.fields.withinTolerance ?? row.fields.withinBudget;
      if (sev === 'warn' || risk === 'medium' || status === false) warnings++;
      if (sev === 'error' || risk === 'high') errors++;
    }
  }
  return {
    title: 'Signal Integrity / IR-Drop Report',
    projectName: input.projectName,
    generatedBy: 'Schemarick Studio',
    formatVersion: 1,
    sections,
    summary: { warnings, errors, pass: errors === 0 }
  };
}

/** Stable JSON export (2-space indent, section/field insertion order). */
export function siReportToJson(report: SiReport): string {
  return JSON.stringify(report, null, 2);
}

/**
 * Long-format RFC-4180 CSV export: `section,item,field,value` per metric, so a
 * spreadsheet can pivot any section without schema churn.
 */
export function siReportToCsv(report: SiReport): string {
  const lines: string[] = ['section,item,field,value'];
  for (const s of report.sections) {
    for (const row of s.rows) {
      for (const [field, value] of Object.entries(row.fields)) {
        lines.push([escapeCsvCell(s.id), escapeCsvCell(row.item), escapeCsvCell(field), escapeCsvCell(value)].join(','));
      }
    }
  }
  return lines.join('\r\n');
}

/** Minimal CSV parser for the long-format export (used by tests/importers). */
export function parseSiReportCsv(csv: string): Array<{ section: string; item: string; field: string; value: string }> {
  const rows: Array<{ section: string; item: string; field: string; value: string }> = [];
  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const lines = csv.split(/\r?\n/).filter((l) => l.length > 0);
  for (let i = 1; i < lines.length; i++) {
    const [section = '', item = '', field = '', value = ''] = parseLine(lines[i] ?? '');
    rows.push({ section, item, field, value });
  }
  return rows;
}

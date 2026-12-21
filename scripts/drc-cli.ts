#!/usr/bin/env node
/* Headless DRC CLI for CI/CD gates.
 * Usage: node --experimental-strip-types scripts/drc-cli.ts --board board.json --profile jlcpcb --format sarif
 * Exit codes: 0 clean, 1 DRC violations at/above --fail-on, 2 usage/IO error, 3 stale waivers, 4 internal error.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseFabProfile, resolveFabProfile, type DrcSeverity } from '../src/studio/drc-rules.ts';
import { runDrc, type DrcBoardInput } from '../src/studio/drc-checks.ts';
import { WaiverRegistry, createWaiver, severityRank, type DrcWaiverInput } from '../src/studio/drc-waivers.ts';
import { exportDrcReport, type DrcReportFormat } from '../src/studio/drc-report.ts';

export const DRC_CLI_EXIT = {
  OK: 0,
  VIOLATIONS: 1,
  USAGE: 2,
  STALE_WAIVERS: 3,
  INTERNAL: 4
} as const;

export interface DrcCliIo {
  stdin?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  writeFile?: (path: string, data: string | Uint8Array) => void;
  readFile?: (path: string) => string;
}

const USAGE = `Schemarick DRC CLI
Usage: drc-cli [options]
  --board <path>        Board JSON file
  --stdin               Read board JSON from stdin
  --profile <id>        Fab profile: ${'jlcpcb, pcbway, oshpark, eurocircuits, ipc-class-2, ipc-class-3'}
  --profile-file <path> Custom fab profile JSON
  --format <fmt>        json | csv | sarif | pdf (default json)
  --out <path>          Write report to file (required for pdf)
  --waivers <path>      Waiver JSON array
  --fail-on <severity>  BLOCKER | ERROR | WARNING | INFO (default ERROR)
  -h, --help            Show this help
Exit codes: 0 clean, 1 violations, 2 usage/IO error, 3 stale waivers, 4 internal error.`;

const VALID_FORMATS: DrcReportFormat[] = ['json', 'csv', 'sarif', 'pdf'];
const VALID_SEVERITIES: DrcSeverity[] = ['BLOCKER', 'ERROR', 'WARNING', 'INFO'];

export function runDrcCli(argv: string[], io: DrcCliIo = {}): number {
  const stdout = io.stdout ?? ((text: string) => process.stdout.write(text));
  const stderr = io.stderr ?? ((text: string) => process.stderr.write(text));
  const readFile = io.readFile ?? ((path: string) => readFileSync(path, 'utf8'));
  const writeFile = io.writeFile ?? ((path: string, data: string | Uint8Array) => writeFileSync(path, data));
  try {
    let boardPath: string | undefined;
    let profileFile: string | undefined;
    let waiverPath: string | undefined;
    let outPath: string | undefined;
    let profileId = 'jlcpcb';
    let format: DrcReportFormat = 'json';
    let failOn: DrcSeverity = 'ERROR';
    let useStdin = false;

    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      const next = (): string | undefined => argv[++i];
      switch (arg) {
        case '-h':
        case '--help':
          stdout(USAGE);
          return DRC_CLI_EXIT.OK;
        case '--board':
          boardPath = next();
          break;
        case '--stdin':
          useStdin = true;
          break;
        case '--profile':
          profileId = next() ?? '';
          break;
        case '--profile-file':
          profileFile = next();
          break;
        case '--format':
          format = (next() ?? '') as DrcReportFormat;
          break;
        case '--out':
          outPath = next();
          break;
        case '--waivers':
          waiverPath = next();
          break;
        case '--fail-on':
          failOn = (next() ?? '') as DrcSeverity;
          break;
        default:
          stderr(`Unknown argument: ${arg}\n`);
          return DRC_CLI_EXIT.USAGE;
      }
    }

    if (!VALID_FORMATS.includes(format)) {
      stderr(`Invalid --format ${format}; expected ${VALID_FORMATS.join('|')}\n`);
      return DRC_CLI_EXIT.USAGE;
    }
    if (!VALID_SEVERITIES.includes(failOn)) {
      stderr(`Invalid --fail-on ${failOn}; expected ${VALID_SEVERITIES.join('|')}\n`);
      return DRC_CLI_EXIT.USAGE;
    }
    if (!useStdin && !boardPath) {
      stderr('Provide --board <path> or --stdin\n');
      return DRC_CLI_EXIT.USAGE;
    }

    const boardText = useStdin ? (io.stdin ?? '') : readFile(boardPath as string);
    let board: DrcBoardInput;
    try {
      board = JSON.parse(boardText) as DrcBoardInput;
    } catch {
      stderr('Board input is not valid JSON\n');
      return DRC_CLI_EXIT.USAGE;
    }
    if (typeof board.widthMm !== 'number' || typeof board.heightMm !== 'number') {
      stderr('Board JSON requires numeric widthMm and heightMm\n');
      return DRC_CLI_EXIT.USAGE;
    }

    const profile = profileFile ? parseFabProfile(readFile(profileFile)) : resolveFabProfile(profileId);
    const registry = new WaiverRegistry();
    if (waiverPath) {
      const waiverRaw = JSON.parse(readFile(waiverPath)) as DrcWaiverInput[];
      if (!Array.isArray(waiverRaw)) {
        stderr('Waiver file must be a JSON array\n');
        return DRC_CLI_EXIT.USAGE;
      }
      for (const waiver of waiverRaw) registry.add(createWaiver(waiver));
    }

    const report = runDrc(board, { profile, waiverRegistry: registry });
    const exported = exportDrcReport(report, format, { artifactUri: boardPath ?? 'stdin.json', toolVersion: '3.5.2' });
    if (outPath) {
      writeFile(outPath, exported.data);
      stdout(`Wrote ${format} DRC report to ${outPath}\n`);
    } else if (typeof exported.data === 'string') {
      stdout(exported.data);
    } else {
      stderr('PDF output requires --out <path>\n');
      return DRC_CLI_EXIT.USAGE;
    }

    if (report.staleWaivers.length > 0) return DRC_CLI_EXIT.STALE_WAIVERS;
    if (report.violations.some((v) => severityRank(v.severity) >= severityRank(failOn))) return DRC_CLI_EXIT.VIOLATIONS;
    return DRC_CLI_EXIT.OK;
  } catch (error) {
    stderr(`DRC CLI failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return DRC_CLI_EXIT.INTERNAL;
  }
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exit(runDrcCli(process.argv.slice(2)));
}

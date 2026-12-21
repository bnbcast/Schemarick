#!/usr/bin/env node
/*
 * Headless ERC runner for CI pipelines.
 *
 * Usage:
 *   node --experimental-strip-types scripts/erc-runner.ts <project.json> [--format json|sarif|text] [--profile strict-industrial|relaxed-prototyping] [--out report.json]
 *
 * The project snapshot is a JSON document with any of:
 *   { "title": "...", "instances": CircuitInstance[], "wires": CircuitWire[],
 *     "nets": [{ "id": 0, "pins": [{ "inst": "...", "pin": "..." }] }],
 *     "pins": [{ "instanceId": "...", "pin": "...", "net": "...", "direction": "out" }],
 *     "labels": [{ "name": "CLK", "attachedPins": 1 }],
 *     "values": [{ "ref": "R1", "value": "10k" }],
 *     "industrial": [{ "id": "...", "k": "R1", "meta": { "mpn": "...", "voltageRatingV": 50, "powerRatingW": 0.1 } }],
 *     "pwrFlagNets": ["5V"] }
 *
 * Exit codes: 0 = no errors, 1 = ERC errors found, 2 = usage/input failure.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import type { CircuitInstance, CircuitWire } from '../src/types/schemarick.d.ts';
import {
  ercReportJson,
  ercReportSarif,
  runHeadlessErc,
  type ErcProfileId,
  type HeadlessPin,
  type IndustrialInstanceMeta
} from '../src/studio/schematic-tools.ts';

interface ProjectSnapshot {
  title?: string;
  generatedAt?: string;
  instances?: CircuitInstance[];
  wires?: CircuitWire[];
  nets?: Array<{ id: number | string; pins: Array<{ inst: string; pin: string }>; labels?: string[] }>;
  pins?: HeadlessPin[];
  labels?: Array<{ name: string; attachedPins: number }>;
  values?: Array<{ ref: string; value: string }>;
  industrial?: IndustrialInstanceMeta[];
  pwrFlagNets?: string[];
}

const args = process.argv.slice(2);
let inputPath: string | undefined;
let formatArg = 'json';
let profileArg = 'strict-industrial';
let outArg: string | undefined;

function usage(message?: string): never {
  if (message) process.stderr.write(`erc-runner: ${message}\n`);
  process.stderr.write(
    'usage: node --experimental-strip-types scripts/erc-runner.ts <project.json> ' +
      '[--format json|sarif|text] [--profile strict-industrial|relaxed-prototyping] [--out report.json]\n'
  );
  process.exit(2);
}

for (let i = 0; i < args.length; i++) {
  const arg = args[i] ?? '';
  if (arg === '--format') { formatArg = String(args[++i] ?? '').toLowerCase(); continue; }
  if (arg === '--profile') { profileArg = String(args[++i] ?? ''); continue; }
  if (arg === '--out') { outArg = args[++i]; continue; }
  if (arg.startsWith('--')) usage(`unknown option "${arg}"`);
  if (!inputPath) inputPath = arg;
  else usage(`unexpected argument "${arg}"`);
}

function main(): void {
  const format = formatArg;
  if (!['json', 'sarif', 'text'].includes(format)) usage(`unknown --format "${format}"`);
  if (profileArg !== 'strict-industrial' && profileArg !== 'relaxed-prototyping') usage(`unknown --profile "${profileArg}"`);
  const profile = profileArg as ErcProfileId;
  if (!inputPath) usage('missing project JSON path');

  let snapshot: ProjectSnapshot;
  try {
    snapshot = JSON.parse(readFileSync(inputPath, 'utf8')) as ProjectSnapshot;
  } catch (error) {
    usage(`cannot read ${inputPath}: ${(error as Error).message}`);
  }
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.instances)) {
    usage('project snapshot must contain an "instances" array');
  }

  const nets = Array.isArray(snapshot.nets)
    ? snapshot.nets.map((net) => ({
        id: net.id,
        pins: (net.pins ?? []).map((pin) => `${pin.inst}.${pin.pin}`),
        ...(Array.isArray(net.labels) ? { labels: net.labels } : {})
      }))
    : undefined;

  const { issues, summary } = runHeadlessErc({
    instances: snapshot.instances as CircuitInstance[],
    ...(nets ? { nets } : {}),
    ...(Array.isArray(snapshot.wires) ? { wires: snapshot.wires.map((wire) => ({ a: String(wire.a?.inst ?? ''), b: String(wire.b?.inst ?? '') })) } : {}),
    ...(Array.isArray(snapshot.pins) ? { pins: snapshot.pins } : {}),
    ...(Array.isArray(snapshot.labels) ? { labels: snapshot.labels } : {}),
    ...(Array.isArray(snapshot.values) ? { values: snapshot.values } : {}),
    ...(Array.isArray(snapshot.industrial) ? { industrial: snapshot.industrial } : {}),
    ...(Array.isArray(snapshot.pwrFlagNets) ? { pwrFlagNets: snapshot.pwrFlagNets } : {}),
    profile
  });

  const meta = {
    project: snapshot.title ?? 'headless-project',
    generatedAt: snapshot.generatedAt ?? new Date().toISOString(),
    toolVersion: '3.5.2'
  };

  let output: string;
  if (format === 'sarif') {
    output = ercReportSarif(issues, meta) + '\n';
  } else if (format === 'text') {
    const lines = [
      `ERC ${meta.project}: ${summary.error} error(s), ${summary.warning} warning(s), ${summary.info} info`,
      ...issues.map((issue) => {
        const loc = issue.location
          ? [issue.location.sheet, issue.location.instanceId, issue.location.pin, issue.location.net].filter(Boolean).join('/')
          : '';
        return `${issue.severity.toUpperCase().padEnd(7)} ${issue.rule}${loc ? ` @ ${loc}` : ''}: ${issue.message}`;
      })
    ];
    output = lines.join('\n') + '\n';
  } else {
    output = ercReportJson(issues, meta) + '\n';
  }

  if (outArg) writeFileSync(outArg, output, 'utf8');
  else process.stdout.write(output);
  process.exit(summary.error > 0 ? 1 : 0);
}

main();

#!/usr/bin/env node
/* Batch format conversion CLI reusing the exact interop core engines.
 * Usage: node --experimental-strip-types scripts/interop-cli.ts convert --from kicad --to gerber --input board.kicad_pcb [--output board.gbr]
 * Supported pairs: kicad->dxf, kicad->gerber, kicad->json, dxf->json, gerber->json.
 * Exit codes: 0 success, 1 conversion/IO error, 2 usage error.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runConvertCli, type ConvertCliIo } from '../src/studio/interop-convert.ts';

export function runInteropCli(argv: readonly string[]): number {
  const io: ConvertCliIo = {
    readFile: (path) => readFileSync(path, 'utf8'),
    writeFile: (path, content) => writeFileSync(path, content, 'utf8'),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text)
  };
  return runConvertCli(argv, io);
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  process.exit(runInteropCli(process.argv.slice(2)));
}

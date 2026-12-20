/* Type definitions for src/sketch.js (Arduino C++ subset tokenizer, parser, runner, linter & #include resolver). */

export interface SketchToken {
  t: string;
  v: string | number;
  line?: number;
}

export interface SketchLintDiagnostic {
  line: number;
  severity: 'error' | 'warn' | 'warning' | 'info';
  code?: string;
  message: string;
}

export interface SketchRunner {
  step(budget?: number): unknown;
  reset?(): void;
  vars?: Record<string, unknown>;
  halted?: boolean;
  error?: string | null;
  [key: string]: unknown;
}

export interface SketchIncludeResult {
  code: string;
  missing: string[];
}

export interface SchemarickSketchApi {
  tokenize(source: string): SketchToken[];
  parse(source: string): Record<string, unknown>;
  createRunner(source: string, api?: Record<string, unknown>, opts?: Record<string, unknown>): SketchRunner;
  lint(source: string): SketchLintDiagnostic[];
  fmtVal(value: unknown, base?: string | number): string;
  librarySource(name: string): string | null;
  readonly LIBRARY_NAMES: readonly string[];
  resolveIncludes(source: string, files?: Record<string, string>, mainName?: string): SketchIncludeResult;
  combinedSource(mainName: string, files?: Record<string, string>): SketchIncludeResult;
}

declare const SchemarickSketch: SchemarickSketchApi;
export default SchemarickSketch;

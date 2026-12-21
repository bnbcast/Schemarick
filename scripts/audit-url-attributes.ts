#!/usr/bin/env node
/* URL attribute audit (hardening 0559).
 *
 * Every dynamic `href={...}` / `src={...}` in the app must either be an
 * internal route (BASE_NOSLASH / `*Href`), a literal, or wrapped in an
 * allowlist validator (safeExternalUrl / safeImageSrc / hrefFor). Expressions
 * validated indirectly can be justified with a `// url-attr-safe: <reason>`
 * comment on the same or previous line.
 *
 * Usage: node --experimental-strip-types scripts/audit-url-attributes.ts
 *          [--root .] [--json]
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export type UrlAttribute = 'href' | 'src';

export interface UrlAttributeFinding {
  file: string;
  line: number;
  attribute: UrlAttribute;
  expression: string;
  reason: string;
}

const OPEN_ATTR_RE = /\b(href|src)=\{/g;
const JUSTIFICATION_RE = /url-attr-safe:\s*(.+)$/;

interface ExtractedAttribute {
  attribute: UrlAttribute;
  expression: string;
  unterminated: boolean;
}

/** Brace-aware extraction of `href={...}` / `src={...}` on one line (ignores braces inside strings). */
function extractUrlAttributes(line: string): ExtractedAttribute[] {
  const out: ExtractedAttribute[] = [];
  OPEN_ATTR_RE.lastIndex = 0;
  for (let match = OPEN_ATTR_RE.exec(line); match; match = OPEN_ATTR_RE.exec(line)) {
    const start = match.index + match[0].length;
    let depth = 1;
    let quote = '';
    let i = start;
    for (; i < line.length; i++) {
      const ch = line[i] ?? '';
      if (quote) {
        if (ch === '\\') { i++; continue; }
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) break;
    }
    if (depth === 0) {
      out.push({ attribute: match[1] as UrlAttribute, expression: line.slice(start, i).trim(), unterminated: false });
      OPEN_ATTR_RE.lastIndex = i + 1;
    } else {
      out.push({ attribute: match[1] as UrlAttribute, expression: line.slice(start).trim(), unterminated: true });
      break;
    }
  }
  return out;
}

/** True when a URL expression is a literal, an internal route, or validator-wrapped. */
export function isSafeUrlExpression(expression: string): boolean {
  const expr = String(expression ?? '').trim();
  if (!expr) return false;
  // Quoted string literal.
  if (/^'(?:\\.|[^'\\])*'$/.test(expr) || /^"(?:\\.|[^"\\])*"$/.test(expr)) return true;
  // Template literal without interpolation.
  if (/^`(?:\\.|[^`\\$]|\$(?!\{))*`$/.test(expr)) return true;
  // Internal app routes are built from the deploy base.
  if (/^(?:BASE_NOSLASH|baseNoslash)\b/.test(expr)) return true;
  // Explicit allowlist validators.
  if (/\b(?:safeExternalUrl|safeImageSrc|safeUrl|hrefFor|sanitizeUrl)\s*\(/.test(expr)) return true;
  // Values already vetted into a `safe*` local (e.g. safeHref, safePhotoSrc).
  if (/\bsafe[A-Z]\w*\b/.test(expr)) return true;
  // Internal route builders follow the `*Href` naming convention.
  if (/^\w+Href$/.test(expr)) return true;
  return false;
}

/** Audit href/src expressions across a file map (path -> source text). */
export function auditUrlAttributes(files: Record<string, string>): UrlAttributeFinding[] {
  const findings: UrlAttributeFinding[] = [];
  for (const [file, content] of Object.entries(files)) {
    const lines = String(content ?? '').split(/\r?\n/);
    lines.forEach((line, index) => {
      const justified = JUSTIFICATION_RE.exec(line)?.[1] ?? JUSTIFICATION_RE.exec(lines[index - 1] ?? '')?.[1];
      for (const extracted of extractUrlAttributes(line)) {
        if (isSafeUrlExpression(extracted.expression)) continue;
        if (justified) continue;
        findings.push({
          file,
          line: index + 1,
          attribute: extracted.attribute,
          expression: extracted.expression.slice(0, 160),
          reason: extracted.unterminated
            ? 'URL expression spans multiple lines; keep href/src expressions on one line so the audit can inspect them'
            : 'dynamic URL is not validator-wrapped and has no url-attr-safe justification'
        });
      }
    });
  }
  return findings;
}

/** Collect JS/TS source files under `<root>/src`. */
export function collectSourceFiles(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (entry !== 'node_modules') walk(full);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/i.test(entry)) {
        out[relative(root, full).replace(/\\/g, '/')] = readFileSync(full, 'utf8');
      }
    }
  };
  walk(join(root, 'src'));
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const root = rootIdx >= 0 ? args[rootIdx + 1] ?? process.cwd() : process.cwd();
  const files = collectSourceFiles(root);
  const findings = auditUrlAttributes(files);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ root, scanned: Object.keys(files).length, findings }, null, 2));
  } else {
    console.log(`[url-attrs] scanned ${Object.keys(files).length} source file(s) under ${root}`);
    for (const f of findings) console.log(`  UNSAFE ${f.attribute}={${f.expression}} at ${f.file}:${f.line}`);
    console.log(findings.length === 0
      ? '[url-attrs] PASS: every dynamic href/src is internal, literal, or validator-wrapped'
      : `[url-attrs] FAIL: ${findings.length} unvalidated URL attribute(s)`);
  }
  if (findings.length > 0) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /audit-url-attributes\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();

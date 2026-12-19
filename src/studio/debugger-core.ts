/* Lightweight debugger primitives for conditional breakpoints, logpoints, hit counts, watches & memory view.
   Strict TypeScript, zero deps, no eval(). */

/** Evaluate simple conditional breakpoint expressions (`x == 42`, `i > 10`, `flag != 0`). */
export function evaluateBreakpointCondition(expr: string, vars: Record<string, number | boolean | string>): boolean {
  const m = expr.trim().match(/^([A-Za-z_]\w*)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
  if (!m) return Boolean(vars[expr.trim()]);
  const lhs = vars[m[1]];
  const rawRhs = m[3].trim();
  const rhs = rawRhs === 'true' ? true
    : rawRhs === 'false' ? false
      : /^["'].*["']$/.test(rawRhs) ? rawRhs.slice(1, -1)
        : Number.isFinite(Number(rawRhs)) ? Number(rawRhs)
          : vars[rawRhs];
  switch (m[2]) {
    case '==': return lhs === rhs;
    case '!=': return lhs !== rhs;
    case '<': return Number(lhs) < Number(rhs);
    case '>': return Number(lhs) > Number(rhs);
    case '<=': return Number(lhs) <= Number(rhs);
    case '>=': return Number(lhs) >= Number(rhs);
    default: return false;
  }
}

/** Interpolate `{varName}` placeholders in a logpoint message template without pausing execution. */
export function formatLogpoint(template: string, vars: Record<string, unknown>): string {
  return template.replace(/\{([A-Za-z_]\w*)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** Track hit counts for breakpoints (`pause on Nth iteration`). */
export class HitCountTracker {
  private counts = new Map<string, number>();

  hit(key: string, targetCount = 1): boolean {
    const next = (this.counts.get(key) || 0) + 1;
    this.counts.set(key, next);
    return next >= Math.max(1, Math.round(targetCount));
  }

  get(key: string): number { return this.counts.get(key) || 0; }
  reset(key?: string): void { if (key) this.counts.delete(key); else this.counts.clear(); }
}

/** Build a live watch variable snapshot for a list of variable names. */
export function evaluateWatches(names: string[], vars: Record<string, unknown>): Array<{ name: string; value: string }> {
  return names.map((name) => ({
    name,
    value: name in vars ? String(vars[name]) : '(undefined)'
  }));
}

/** Inspect a byte/number array as rows with index, hex value, decimal value, and printable ASCII char. */
export function inspectMemoryArray(values: ArrayLike<number>): Array<{ index: number; hex: string; dec: number; ascii: string }> {
  const rows: Array<{ index: number; hex: string; dec: number; ascii: string }> = [];
  for (let i = 0; i < values.length; i++) {
    const b = Math.trunc(values[i]) & 0xff;
    rows.push({
      index: i,
      hex: `0x${b.toString(16).padStart(2, '0').toUpperCase()}`,
      dec: values[i],
      ascii: b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'
    });
  }
  return rows;
}

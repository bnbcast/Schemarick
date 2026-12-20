/* Pure state helpers for PCB rulers and Design Manager (zero JSX/React deps for Node test runner). */

export interface RulerTick {
  mm: number;
  px: number;
  major: boolean;
}

export function buildRulerTicks(lengthPx: number, mmPerPx: number, zoom = 1): RulerTick[] {
  const safeZoom = Math.max(0.25, zoom);
  const pxPerMm = (1 / Math.max(1e-6, mmPerPx)) * safeZoom;
  const maxMm = Math.ceil(lengthPx / pxPerMm);
  const ticks: RulerTick[] = [];
  const stepMm = pxPerMm < 2 ? 25 : 5;
  for (let mm = 0; mm <= maxMm; mm += stepMm) {
    ticks.push({
      mm,
      px: Number((mm * pxPerMm).toFixed(1)),
      major: mm % (pxPerMm < 2 ? 50 : 25) === 0
    });
  }
  return ticks;
}

export function summarizeDesignManager(
  instances: ReadonlyArray<{ id: string; slug: string }>,
  nets: { list?: ReadonlyArray<{ name?: string; pins: ReadonlyArray<unknown> }> } | null | undefined,
  findings: ReadonlyArray<{ kind: string; source?: string; message: string }>
): { componentCount: number; netCount: number; drcErrorCount: number } {
  return {
    componentCount: instances.length,
    netCount: nets?.list?.length ?? 0,
    drcErrorCount: findings.filter((f) => f.kind === 'error').length
  };
}

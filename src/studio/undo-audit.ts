/* Exhaustive mutating-action → undo-transaction audit (hardening 0004).
 *
 * Studio funnels every document mutation through `pushUndo()` (one atomic
 * HistoryManager entry) or a begin/commit gesture pair (one entry for a whole
 * drag). This table names every such site, and `auditUndoTransactions` proves
 * that the table covers each `pushUndo(` / `beginUndoGesture(` call in the
 * source exactly once. Duplicate pushes for one action are deduped by
 * HistoryManager.pushIfChanged.
 */

export interface UndoRegion {
  /** Unique source text marking the region (must occur exactly once). */
  anchor: string;
  /** Lines before/after the anchor line that belong to the region. */
  before?: number;
  after?: number;
}

export interface UndoActionSpec {
  id: string;
  label: string;
  regions: readonly UndoRegion[];
  /** pushUndo call sites in the regions (mutually exclusive branches may have several). */
  pushes: number;
  /** beginUndoGesture call sites in the regions. */
  gestures?: number;
  /** Undo entries one invocation of the action produces. */
  transactions: 1;
}

export const UNDO_ACTIONS: readonly UndoActionSpec[] = [
  { id: 'rotate-part', label: 'Rotate part', regions: [{ anchor: 'function rotateInstance(id, dir) {', after: 12 }], pushes: 1, transactions: 1 },
  { id: 'resize-part', label: 'Resize part (buttons / slider / keys)', regions: [{ anchor: 'function setInstanceScale(inst, newScale, opts) {', after: 12 }, { anchor: 'function scaleSelection(factor) {', after: 6 }, { anchor: 'function commitScaleGesture() {', after: 8 }], pushes: 3, gestures: 1, transactions: 1 },
  { id: 'rename-instance', label: 'Rename reference', regions: [{ anchor: 'inst.k = nk;', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'add-wire-checkpoint', label: 'Add wire checkpoint', regions: [{ anchor: 'wps.splice(bestIdx, 0, pt);', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'remove-wire-checkpoint', label: 'Remove wire checkpoint', regions: [{ anchor: 'w.waypoints.splice(ci, 1);', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'clear-wire-checkpoints', label: 'Clear wire checkpoints', regions: [{ anchor: 'function resetWireRoute(wi) {', after: 5 }], pushes: 1, transactions: 1 },
  { id: 'delete-wire', label: 'Delete wire', regions: [{ anchor: "const performDelete = (dropOrphanCopper) => {", after: 3 }], pushes: 1, transactions: 1 },
  { id: 'delete-instance', label: 'Delete part', regions: [{ anchor: 'let keptWires = 0;', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'delete-instances', label: 'Delete multi-selection', regions: [{ anchor: 'pushUndo(); // exactly ONE snapshot', after: 0 }], pushes: 1, transactions: 1 },
  { id: 'duplicate-instance', label: 'Duplicate part by id', regions: [{ anchor: 'function duplicateInstanceById(id) {', after: 6 }], pushes: 1, transactions: 1 },
  { id: 'paste-selection', label: 'Paste selection', regions: [{ anchor: 'const idMap = {};', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'disconnect-part-wires', label: 'Disconnect all part wires', regions: [{ anchor: 'function disconnectPartWires(id) {', after: 8 }], pushes: 1, transactions: 1 },
  { id: 'disconnect-pin-wires', label: 'Disconnect pin wires', regions: [{ anchor: 'function disconnectPinWires(instId, pinId) {', after: 8 }], pushes: 1, transactions: 1 },
  { id: 'reconnect-free-end', label: 'Reconnect loose wire end', regions: [{ anchor: 'w[end] = { inst: instId, pin: pinId };', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'join-wires', label: 'Join two wires', regions: [{ anchor: 'const merged = {', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'add-wire-checkpoint-at', label: 'Add checkpoint on wire segment', regions: [{ anchor: 'if (!isDupWp) { twps.splice', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'connect-pins', label: 'Connect two pins', regions: [{ anchor: 'const wireObj: any = {', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'drag-wire-checkpoint', label: 'Drag wire checkpoint', regions: [{ anchor: 'beginUndoGesture(cpDragRef.current.snapshot);' }], pushes: 0, gestures: 1, transactions: 1 },
  { id: 'drag-free-end', label: 'Drag loose wire end', regions: [{ anchor: 'beginUndoGesture(freeDragRef.current.snapshot);' }], pushes: 0, gestures: 1, transactions: 1 },
  { id: 'drag-part', label: 'Drag part', regions: [{ anchor: 'beginUndoGesture(dragRef.current.snapshot);' }], pushes: 0, gestures: 1, transactions: 1 },
  { id: 'keyboard-nudge', label: 'Arrow-key nudge part', regions: [{ anchor: 'pushUndo(); // keyboard nudge', after: 0 }], pushes: 1, transactions: 1 },
  { id: 'add-part-centered', label: 'Add part at view centre', regions: [{ anchor: 'const inst = newInstance(c.slug', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'add-part-at-point', label: 'Add part at pointer', regions: [{ anchor: 'const inst = newInstance(slug', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'clear-canvas', label: 'New blank canvas', regions: [{ anchor: 'pushUndo(); stopSim();\n    const st2 = S.current;', after: 0 }], pushes: 1, transactions: 1 },
  { id: 'duplicate-selected', label: 'Duplicate selected part', regions: [{ anchor: 'const copy = newInstance(selInst.slug', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'sync-commit', label: 'Bidirectional tri-view sync mutation', regions: [{ anchor: 'function commitSyncState(next, undoLabel, skipUndo = false) {', after: 2 }], pushes: 1, transactions: 1 },
  { id: 'wire-color-inspector', label: 'Change wire colour (inspector)', regions: [{ anchor: "className={'wire-swatch' + ((selWireObj.color || '#30D158')", after: 2 }, { anchor: "className={'wire-swatch sm' + ((selWireObj.color || '#30D158')", after: 2 }], pushes: 2, transactions: 1 },
  { id: 'wire-style', label: 'Change wire style', regions: [{ anchor: 'onClick={() => { pushUndo(); selWireObj.style = stId;' }], pushes: 1, transactions: 1 },
  { id: 'wire-pattern', label: 'Change wire pattern', regions: [{ anchor: 'onClick={() => { pushUndo(); selWireObj.pattern = pat;' }], pushes: 1, transactions: 1 },
  { id: 'wire-width', label: 'Change wire width', regions: [{ anchor: 'onClick={() => { pushUndo(); selWireObj.width = wd;' }], pushes: 1, transactions: 1 },
  { id: 'param-toggle', label: 'Toggle part parameter', regions: [{ anchor: "if (ctl.kind === 'toggle') pushUndo();" }], pushes: 1, transactions: 1 },
  { id: 'param-slider', label: 'Slider parameter', regions: [{ anchor: 'beginUndoGesture(paramSnapRef.current);', after: 1 }], pushes: 1, gestures: 1, transactions: 1 },
  { id: 'param-number', label: 'Numeric parameter', regions: [{ anchor: 'const commitNum = (raw) =>', after: 2 }], pushes: 2, transactions: 1 },
  { id: 'param-select', label: 'Select parameter', regions: [{ anchor: 'pushUndo(); selInst.params[ctl.id] = e.target.value;' }], pushes: 1, transactions: 1 },
  { id: 'quick-resistor', label: 'Quick resistor value', regions: [{ anchor: 'pushUndo(); selInst.params.ohms = oh;' }], pushes: 1, transactions: 1 },
  { id: 'extra-number', label: 'Extra numeric field', regions: [{ anchor: 'const commitExtra = (raw) =>', after: 2 }], pushes: 2, transactions: 1 },
  { id: 'contact-no', label: 'Switch contact NO', regions: [{ anchor: "pushUndo(); selInst.params.contactMode = 'NO';" }], pushes: 1, transactions: 1 },
  { id: 'contact-nc', label: 'Switch contact NC', regions: [{ anchor: "pushUndo(); selInst.params.contactMode = 'NC';" }], pushes: 1, transactions: 1 },
  { id: 'swap-pins', label: 'Swap pin order', regions: [{ anchor: 'const p0 = selDef.pins[0].id;', after: 3 }], pushes: 1, transactions: 1 },
  { id: 'apply-wire-style', label: 'Apply wire style to all wires', regions: [{ anchor: 'pushUndo();\n              st.wires.forEach', after: 0 }], pushes: 1, transactions: 1 },
  { id: 'led-fix', label: 'Apply LED resistor fix', regions: [{ anchor: 'ledSug.series.params.ohms = ledSug.snapped;', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'menu-reset-preset', label: 'Reset to starter circuit (command palette)', regions: [{ anchor: "run: () => { pushUndo(); const p = D.PRESETS", after: 0 }], pushes: 1, transactions: 1 },
  { id: 'git-restore', label: 'Restore workspace from git snapshot', regions: [{ anchor: 'if (loadCircuitData(parsed, label)) {', before: 2 }], pushes: 1, transactions: 1 },
  { id: 'load-preset', label: 'Load preset by id', regions: [{ anchor: 'const loadPresetById = (pid) => {', after: 4 }], pushes: 1, transactions: 1 },
  { id: 'import-file', label: 'Import circuit file', regions: [{ anchor: "if (loadCircuitData(data, 'imported file'))", before: 2 }], pushes: 1, transactions: 1 },
  { id: 'preset-select', label: 'Preset picker', regions: [{ anchor: 'pushUndo(); stopSim(); loadPreset(p); tick(false); markLoaded(); onToast(p.title', after: 0 }], pushes: 1, transactions: 1 },
  { id: 'reset-circuit-toolbar', label: 'Reset circuit (toolbar)', regions: [{ anchor: 'onResetCircuit={() => {', after: 2 }], pushes: 1, transactions: 1 },
  { id: 'clear-all-wires-file-menu', label: 'Clear all wires (File menu)', regions: [{ anchor: "if (!S.current.wires.length) { onToast('No wires to clear.'); return; }", after: 2 }], pushes: 1, transactions: 1 },
  { id: 'wire-color-context', label: 'Change wire colour (context menu)', regions: [{ anchor: 'runCtx(() => { pushUndo(); w.color = sw.id;' }], pushes: 1, transactions: 1 },
  { id: 'clear-all-wires-context', label: 'Clear all wires (context menu)', regions: [{ anchor: 'role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => {\n                        pushUndo();', after: 1 }], pushes: 1, transactions: 1 },
  { id: 'layout-commit', label: 'Move/nudge/reset schematic or PCB layout', regions: [{ anchor: 'pushUndo(hasBefore ? { ...base, viewLayout: before } : base, label);' }], pushes: 1, transactions: 1 }
];

interface UndoSite { index: number; line: number; kind: 'push' | 'gesture' }

function lineOf(source: string, index: number): number {
  let line = 0;
  for (let i = 0; i < index; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
}

function findSites(source: string): UndoSite[] {
  const sites: UndoSite[] = [];
  const patterns: Array<{ re: RegExp; kind: 'push' | 'gesture' }> = [
    { re: /pushUndo\s*\(/g, kind: 'push' },
    { re: /beginUndoGesture\s*\(/g, kind: 'gesture' }
  ];
  for (const { re, kind } of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(source))) {
      const lineStart = source.lastIndexOf('\n', match.index) + 1;
      const lineText = source.slice(lineStart, source.indexOf('\n', match.index) < 0 ? source.length : source.indexOf('\n', match.index));
      if (/function\s+pushUndo\s*\(/.test(lineText) || /function\s+beginUndoGesture\s*\(/.test(lineText)) continue;
      sites.push({ index: match.index, line: lineOf(source, match.index), kind });
    }
  }
  return sites.sort((a, b) => a.index - b.index);
}

export interface UndoAuditResult {
  ok: boolean;
  problems: string[];
  pushSites: number;
  gestureSites: number;
  actions: number;
}

/** Prove the action table covers every undo push/gesture site exactly once. */
export function auditUndoTransactions(source: string, actions: readonly UndoActionSpec[] = UNDO_ACTIONS): UndoAuditResult {
  const problems: string[] = [];
  const sites = findSites(source);
  const claimed = new Map<number, string>();
  let declaredPushes = 0;
  let declaredGestures = 0;
  const ids = new Set<string>();

  for (const action of actions) {
    if (ids.has(action.id)) problems.push(`duplicate action id: ${action.id}`);
    ids.add(action.id);
    let actionPushes = 0;
    let actionGestures = 0;
    for (const region of action.regions) {
      const first = source.indexOf(region.anchor);
      if (first < 0) { problems.push(`${action.id}: anchor not found: ${region.anchor}`); continue; }
      if (source.indexOf(region.anchor, first + 1) >= 0) { problems.push(`${action.id}: anchor is not unique: ${region.anchor}`); continue; }
      const anchorLine = lineOf(source, first);
      const from = anchorLine - (region.before ?? 0);
      const to = anchorLine + (region.after ?? 0);
      for (const site of sites) {
        if (site.line < from || site.line > to) continue;
        const owner = claimed.get(site.index);
        if (owner) { problems.push(`undo site at line ${site.line + 1} claimed by both ${owner} and ${action.id}`); continue; }
        claimed.set(site.index, action.id);
        if (site.kind === 'push') actionPushes++; else actionGestures++;
      }
    }
    if (actionPushes !== action.pushes) problems.push(`${action.id}: expected ${action.pushes} push site(s), found ${actionPushes}`);
    if (actionGestures !== (action.gestures ?? 0)) problems.push(`${action.id}: expected ${action.gestures ?? 0} gesture site(s), found ${actionGestures}`);
    if (action.transactions !== 1) problems.push(`${action.id}: every action must be one atomic transaction`);
    declaredPushes += action.pushes;
    declaredGestures += action.gestures ?? 0;
  }

  for (const site of sites) {
    if (!claimed.has(site.index)) problems.push(`unclaimed ${site.kind} site at line ${site.line + 1}`);
  }
  if (declaredPushes !== sites.filter((s) => s.kind === 'push').length) problems.push(`table declares ${declaredPushes} push sites but source has ${sites.filter((s) => s.kind === 'push').length}`);
  if (declaredGestures !== sites.filter((s) => s.kind === 'gesture').length) problems.push(`table declares ${declaredGestures} gesture sites but source has ${sites.filter((s) => s.kind === 'gesture').length}`);

  return { ok: problems.length === 0, problems, pushSites: sites.filter((s) => s.kind === 'push').length, gestureSites: sites.filter((s) => s.kind === 'gesture').length, actions: actions.length };
}

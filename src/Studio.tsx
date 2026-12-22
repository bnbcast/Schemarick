// @ts-nocheck
import { reportCaughtError } from './studio/error-reporting.ts';
import './core/logic.ts';
import './core/data.ts';
import './core/learn.ts';
import './sketch.ts';
import './studio-sim.ts';
import React, { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { hardwareNativeSize, pcbFillOf } from './hardware-art.ts';
import { Icon } from './icons.tsx';
import { CATALOG, bySlug, norm, cmpCoreFirst, cmpNameAsc } from './catalog.ts';
import { PIN_COLORS, esc, fmtCtlValue, copyTextToClipboard } from './shared.ts';
import { safeExternalUrl } from './studio/part-generators.ts';
import { CAT_ICON, CAT_SHORT, ROLE_RAIL, QUICK_SLUGS, CTX_QUICK_SLUGS, WIRE_SWATCHES, defaultPresetWireColor, CODE_BY_MODE, PRESET_SIGNAL_PALETTE } from './studio/constants.ts';
import { parseEngValue, download, csvCell, codeHTML, quantizeStateKey, labelFontSize, paramsKey, mixNum, hashStr, studioLayers, sweepAxis, sweepRow } from './studio/helpers.ts';
import { isBreadboardSlug, SVG_DEFS, _compNodeCache, getStudioHardware, getPartThumb } from './studio/svg-art.ts';
import { setHtmlMarkup, setSvgMarkup } from './studio/dom-safe.ts';
import { CodeMarkup, HtmlMarkup } from './studio/SafeMarkup.tsx';
import { ProjectsModal, NewFileModal, LibraryViewModal, ExamplesModal, DiffModal } from './studio/StudioModals.tsx';
import { ConfirmDialog } from './studio/ConfirmDialog.tsx';
import { HardwareBridgePanel } from './studio/hardware-panel.tsx';
import { PartTile, SerialPane, PlotPane } from './studio/StudioPanes.tsx';
import { CameraHud } from './studio/StudioHud.tsx';
import { StudioToolbar, TutorBanner } from './studio/StudioToolbar.tsx';
import { exportSpiceNetlist, runErc, buildBomRows } from './studio/schematic.ts';
import { sanitizeFiles, sanitizeParams, encodeShareCode, decodeShareCode } from './studio/share.ts';
import { MAX_PROJECTS, loadProjectsIndex, saveProjectsIndex as persistProjectsIndex, createProjectEntry, renameProjectEntry, removeProjectEntry } from './studio/projects.ts';
import WorkspaceProjectPanel from './studio/WorkspaceProjectPanel.tsx';
import WorkspaceStartPage from './studio/WorkspaceStartPage.tsx';
import { LazyPaneFallback, lazyWithRetry } from './studio/LazyBoundary.tsx';
import type { GitVcsModalProps } from './studio/GitVcsModal.tsx';
import {
  checkoutCommit,
  computeWorkspaceDiff,
  createBranch,
  createGitCommit,
  deleteBranch,
  getAllCommitsNewestFirst,
  getHeadCommit,
  loadGitRepo,
  mergeBranchIntoCurrent,
  saveGitRepo,
  stageAllFiles,
  switchBranch,
  toggleStageFile,
  unstageAllFiles
} from './studio/git-vcs.ts';
import { explainIssue, computeLintFix } from './studio/lint-helper.ts';
import { moveLine, toggleLineComment, findMatchingBracket, quickOpenFiles, extractSymbolOutline, findMissingReturns, findUnreachableCode, findIsrWarnings, findTypeMismatches, findUninitializedLocals, formatBraceCode, autoClosePair, getBreadcrumbPath, estimateSketchMemory, explainCompilerError, CODE_SNIPPETS, getSignatureHint, EDITOR_THEMES, duplicateLine, SnippetLibrary, projectSearchReplace, groupDiagnosticsByFile, exportStandaloneHtml, applyIndentWidth, API_HOVER_DOCS, computeScopeDepths, findAllReferences, renameSymbolInFiles, findDefinition } from './studio/ide-helpers.ts';
import { findStickyEnclosingHeader, tokenizeSyntaxLine, buildMinimapMarkers, extractFunctionSignatures, benchmarkTickFn } from './studio/ide-platform-extras.ts';
import { buildDiagnosticBundle, logEvent } from './studio/diagnostics.ts';
import { initializeTelemetry } from './studio/observability-telemetry.ts';
import { noteAutosaveTimestamp } from './studio/retention-storage.ts';
import SystemHealthPanel from './studio/SystemHealthPanel.tsx';
import type { TelemetrySettingsPanelProps } from './studio/TelemetrySettingsPanel.tsx';
import { runStartupSelfCheck, summarizeStartupReport } from './studio/startup-self-check.ts';
import { detectBrowserCapabilities, describeCapabilities } from './studio/browser-capabilities.ts';
import { getWasmStatus } from './wasm/sim-core-loader.ts';
import { migrateProjectDocument } from './studio/project-schema.ts';
import { DialogStack } from './studio/dialog-stack.ts';
import { useDialogEntry, closeTopDialog } from './studio/use-dialog-stack.ts';
import { VIEW_W, VIEW_H, K_MIN, K_MAX, WORLD_MIN_X, WORLD_MAX_X, WORLD_MIN_Y, WORLD_MAX_Y, clampCamera, screenToWorld } from './studio/camera.ts';
import { cloneSnapshot, HistoryManager } from './studio/history.ts';
import { EMPTY_PCB_STATE, ProjectStore, projectDocumentsEqual, projectDocumentFacade, readLegacyProjectDocument, projectSelectors } from './studio/project-store.ts';
import type { PcbDocumentState, ProjectDocument } from './studio/project-store.ts';
import { buildGamepadPresetPcbSeed, planCircuitToPcbCopperSync, projectCircuitToPcbScene } from './studio/pcb-board-bridge.ts';
import {
  cmdAddFreePcbTrack,
  cmdAddPartFromAnyView,
  cmdConnectPinsBidirectional,
  cmdDeletePartsEverywhere,
  cmdDeletePcbTrack,
  cmdDuplicatePartsEverywhere,
  cmdSetPcbOutlinePreset,
  cmdTransformPcbParts,
  cmdUpdatePartEverywhere
} from './studio/studio-sync-commands.ts';
import StudioSplitStage, { type StudioSplitMode } from './studio/StudioSplitStage.tsx';
import StudioUnifiedInspector from './studio/StudioUnifiedInspector.tsx';
import { createAbortScope, abortable, isCancellation } from './studio/async-guard.ts';
import { clampContextMenu, clampPopupPosition, menuIndexForKey } from './studio/a11y-popup.ts';
import { LifecycleController, LifecycleRegistry } from './studio/lifecycle.ts';
import { runStartupSequence, summarizeStartupReport as summarizeStartupSequence } from './studio/startup-sequence.ts';
import { computeScopeWindow, computeCursorReadout, formatScopeCsv, parseZipStoredEntries, formatGitProjectText } from './studio/studio-wiring.ts';
import { attachScopeCapture } from './studio/profile-store.ts';
import { beginSession, endSession } from './studio/session-guard.ts';
import { createSaveStatusMachine } from './studio/persistence-recovery.ts';
import { idbPushRecoverySnapshot, idbRestoreLatestRecovery } from './studio/idb-store.ts';
import { parseSerialPlotLine, serialSamplesToCsv, formatHexDump, formatSerialTimestamp, DEFAULT_SERIAL_MACROS, sanitizeTerminalText } from './studio/serial-tools.ts';
import { saveFrame, saveBytes, startCanvasWebmRecorder } from './studio/sketch-data.ts';
import { recentSketches, completedExamples, exportExampleBundle, STARTER_EXAMPLES } from './studio/examples-catalog.ts';
import { DEFAULT_EDITOR_TYPOGRAPHY, findAllOccurrences, findNextOccurrence, suggestQuickFixes, PinnedTabsManager, reorderFiles, computeLineDiffGutter, renderVisibleWhitespace, applyMultiCursorInsert, ProjectFileManager, snapshotPinStates } from './studio/ide-extras.ts';
import { FormatOnSavePolicy, ZenModeState, exportExamplesBundleJson, OnboardingTourState, buildDiagnosticSquiggles, VimKeymapState } from './studio/ide-polish.ts';
import { evalSafeWatchExpr } from './studio/compiler-runtime.ts';
import { extractCppEnums, sizeofPrimitiveBytes, estimateProgmemSavings } from './studio/debugger-extras.ts';
import { scopeMathChannel, measurePwmSignal } from './studio/sim-analysis.ts';
import { describeNetlistForScreenReader, WorkspaceLayoutStore, ProjectReadmeStore } from './studio/collab-tools.ts';
import { COLORBLIND_WIRE_PALETTE } from './studio/collab-extras.ts';
import { PresentationModeState, buildEmbedMarkdownSnippet, LaserPointerTrail } from './studio/collab-sync-extras.ts';
import { ARDUINO_WIRE_COLORS, IEC_60446_COLORS, DIN_47100_COLORS } from './studio/wire-presets.ts';
import { evaluateWatches, inspectMemoryArray, evaluateBreakpointCondition, formatLogpoint, HitCountTracker, TimeTravelBuffer, detectCircularIncludes, findMissingVolatileInIsr, detectPinConflicts, BOARD_PROFILES } from './studio/debugger-core.ts';
import { TelemetryHudState, visibilityThrottleMultiplier, SpatialGridIndex, TrigramSearchIndex, CrashSafeAutosave } from './studio/perf-utils.ts';
import { buildZip, downloadBytes } from './studio/zip.ts';
import SchemPcbView from './studio/SchemPcbView.tsx';
import ErrorBoundary from './app/ErrorBoundary.tsx';
import { findUnusedIncludes, buildPinOwnershipMatrix, exportPlatformIoFiles, exportArduinoIdeFiles, exportCMakeLists, suggestIncludeForToken } from './studio/library-tools.ts';
import type { CircuitInstance, CircuitWire } from './types/schemarick.d.ts';

const BASE_NOSLASH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const L = window.SchemarickLogic;
const D = window.SCHEMARICK_DATA;
const SK = window.SchemarickSketch;
let _studioTrigramCache = null; // survives Studio remounts; the catalog haystacks are cached on the entries
const SIM = window.SchemarickStudioSim;
const LEARN = window.SCHEMARICK_LEARN || null;

/* 0732: the Git panel is code-split and only downloaded when opened (0733 retries a failed chunk). */
const GitVcsModal = lazyWithRetry<GitVcsModalProps>(() => import('./studio/GitVcsModal.tsx'), {
  label: 'Git panel',
  fallback: <LazyPaneFallback label="Git panel" />
});
const TelemetrySettingsPanel = lazyWithRetry<TelemetrySettingsPanelProps>(() => import('./studio/TelemetrySettingsPanel.tsx'), {
  label: 'Privacy settings',
  fallback: <LazyPaneFallback label="privacy settings" />
});

/* 0790: shared shell for every right-click menu: clamps to the canvas viewport,
 * takes roving focus, navigates with arrows/Home/End/PageUp/PageDown, closes on
 * Escape/Tab/outside click/window blur and restores the previous focus. */
function StudioContextMenu({ x, y, onClose, children }) {
  const ref = useRef(null);
  const restoreRef = useRef(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    restoreRef.current = document.activeElement;
    const parent = el.offsetParent || el.parentElement;
    const bounds = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    setPos(clampContextMenu(x, y, { width: el.offsetWidth, height: el.offsetHeight }, { width: bounds.width, height: bounds.height }));
    const first = el.querySelector('[role="menuitem"]:not([disabled])');
    if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (caught) { reportCaughtError('Studio', caught); } }
    return () => {
      const back = restoreRef.current;
      if (back && back.isConnected && back.focus && el.contains(document.activeElement)) {
        try { back.focus({ preventScroll: true }); } catch (caught) { reportCaughtError('Studio', caught); }
      }
    };
  }, [x, y]);
  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const onBlur = () => onClose();
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('blur', onBlur);
    return () => { document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('blur', onBlur); };
  }, [onClose]);
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key === 'Tab') { onClose(); return; } // menu pattern: Tab dismisses and moves on
    const el = ref.current;
    if (!el) return;
    const items = [...el.querySelectorAll('[role="menuitem"]:not([disabled])')].filter((node) => node.offsetParent !== null);
    if (!items.length) return;
    const next = menuIndexForKey(items.indexOf(document.activeElement), items.length, e.key);
    if (next == null) return;
    e.preventDefault();
    items[next].focus();
  };
  return (
    <div ref={ref} className="studio-ctx-menu" role="menu" style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

export default function Studio({ presetId, addSlug, shareState, tutor, concept, onToast, appChrome = null }) {
  const S = useRef({
    instances: [], wires: [], selected: null, selIds: new Set(), selWire: null, pendingPin: null, pendingWaypoints: [], pendingFree: null, breakpoints: new Set(), // selIds = multi-selection set (selected mirrors it when size===1); pendingFree = {wi,end} loose wire end awaiting a pin click; breakpoints = main-file line numbers
    running: false, simMs: 0, serial: [], plot: [], chPlot: { A0: [], A1: [], D9: [], D13: [] }, logicBuf: Array.from({ length: 16 }, () => []), counter: 0, autoscroll: true,
    timer: null, code: '', codeTitle: '', warnings: [], presetId: '', short: false, files: {}, activeFile: 'main.ino', mainFile: 'main.ino',
    nets: null, _topoVer: 0, _netsVer: -1, mouseXY: null, cam: { x: 0, y: 0, k: 1 }, snap: true, toolMode: 'select'
  });
  const svgRef = useRef(null);
  // Inject the static <defs>/world layers as real nodes before any paint runs
  // (callback refs fire during commit, ahead of layout effects).
  const attachSvgRoot = useCallback((el) => {
    svgRef.current = el;
    if (el && !el._defsInjected) { el._defsInjected = true; setSvgMarkup(el, SVG_DEFS); }
  }, []);
  const canvasWrapRef = useRef(null);
  const serialRef = useRef(null);
  const serialInputRef = useRef(null); // uncontrolled serial send box (no per-keystroke render)
  const sliderDirtyRef = useRef(false); // slider drag in progress -> commit setBump on release
  const paramSnapRef = useRef(null); // pre-drag circuit snapshot so slider commits are undoable
  const serialStickRef = useRef(true); // serial view pinned to bottom until the user scrolls up to read history
  const telemetryHudRef = useRef(new TelemetryHudState());
  const telemetryElRef = useRef(null);
  const hiddenSkipRef = useRef(0);
  const [serialView, setSerialView] = useState({ time: false, hex: false, ws: false }); // Serial pane display modes (wall-clock stamps / hex dump / visible whitespace)
  function serialDisplayText(raw) {
    const text = sanitizeTerminalText(raw || '');
    if (serialView.hex) return formatHexDump(new TextEncoder().encode(raw || ' '));
    if (serialView.ws) return renderVisibleWhitespace(text);
    if (serialView.time) return text.split('\n').map((ln) => formatSerialTimestamp(ln)).join('\n');
    return text;
  }
  function paintSerial() {
    const el = serialRef.current; if (!el) return;
    const raw = S.current.serial.join('\n') || '— waiting for output —\nPress ▶ Run. Sensor and controller events stream here.';
    el.textContent = serialDisplayText(raw);
    if (S.current.autoscroll !== false && serialStickRef.current) el.scrollTop = el.scrollHeight;
  }
  function exportSerialCsv() {
    const samples = S.current.serial
      .map((ln) => parseSerialPlotLine(String(ln).replace(/^\[[^\]]*\]\s*/, '')))
      .filter((row) => Object.keys(row).length);
    if (!samples.length) { onToast('No numeric values in the serial log yet.'); return; }
    download('serial-log.csv', serialSamplesToCsv(samples), 'text/csv');
    onToast('Serial CSV exported (' + samples.length + ' rows).');
  }
  const longPressRef = useRef(null); // pending touch long-press -> context menu
  const plotRef = useRef(null);
  const clockRef = useRef(null);
  const clockShortRef = useRef(null); // SHORT indicator slot: reserved width + hold hysteresis so it never flaps layout
  const warnRef = useRef(null);
  const pinsRef = useRef(null);
  const dragRef = useRef(null);
  const cpDragRef = useRef(null);
  const freeDragRef = useRef(null); // loose (free) wire-end drag: {wi,end,pointerId,moved,snapshot,orig,snap}
  const cpPlacedAtRef = useRef(0); // last pending-checkpoint placement time: guards dblclick-cancel from rapid checkpoint clicks
  const pointersRef = useRef(new Map());
  const panRef = useRef(null);
  const pinchRef = useRef(null);
  const selRectRef = useRef(null); // drag-select rectangle gesture state
  const selRectElRef = useRef(null); // its <rect> DOM node
  const spaceRef = useRef(false);
  const zoomLabelRef = useRef(null);
  const labelFsRef = useRef(null);
  const minimapRef = useRef(null);
  const mmVpRef = useRef(null); // cached #mm-viewport node (was querySelector per applyCam frame)
  const mmDragRef = useRef(null);
  const mmGrabRef = useRef(null); // minimap grab offset: viewport centre minus click point (no centre-snap jump)
  const camAnimRef = useRef(null);
  const worldRef = useRef(null);
  const wheelTargetRef = useRef(null);
  const wheelRafRef = useRef(null);
  const wheelLastTsRef = useRef(0);
  const camIdleTimerRef = useRef(null);
  const svgRectRef = useRef(null);
  const partsResizeRef = useRef(null);
  const rightResizeRef = useRef(null);
  const mountedRef = useRef(true);
  const abortScopeRef = useRef(null); // 0036: Studio-lifetime AbortScope for async continuations
  const lifecycleRef = useRef(null); // 0043: background-engine lifecycle registry
  const startupProgressRef = useRef(null); // 0049: latest startup progress (diagnostics)
  const [startupPhase, setStartupPhase] = useState(''); // exposed as data-startup on the shell for diagnostics/tests
  const [startupProgressUi, setStartupProgressUi] = useState(null); // 0783: live percent/label while restoring
  const [startupSlow, setStartupSlow] = useState(false); // 0783: only surface the bar after 500 ms
  const startupSlowTimerRef = useRef(null);
  const busyRef = useRef({ key: null, label: '' }); // 0782: re-entrancy guard for slow actions
  const [busyAction, setBusyAction] = useState(null);
  const confirmReqRef = useRef(null); // 0766: pending in-app confirmation (replaces window.confirm)
  const [confirmRequest, setConfirmRequest] = useState(null);
  const probeRef = useRef(null);
  const moveRafRef = useRef(null); // rAF-coalesced pointermove (was full handler per raw event, up to ~1kHz mice)
  const moveEvRef = useRef(null);
  const plotStatsRef = useRef(null);
  const [scopeYScale, setScopeYScale] = useState('5');
  const [scopeWindow, setScopeWindow] = useState(140);
  const [scopeTriggerV, setScopeTriggerV] = useState(null);
  const [scopeChannelsOn, setScopeChannelsOn] = useState({ A0: true, A1: true, D9: true, D13: true });
  const [scopeCursorsOn, setScopeCursorsOn] = useState(false);
  const [scopeMathOp, setScopeMathOp] = useState('off'); // math channel: off | sub | add | mul
  const [cursorA, setCursorA] = useState(0.25);
  const [cursorB, setCursorB] = useState(0.75);
  const [docsDrawerOpen, setDocsDrawerOpen] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);
  const presentationRef = useRef(new PresentationModeState());
  const laserRef = useRef(new LaserPointerTrail(24));
  const [laserPts, setLaserPts] = useState([]);
  const layoutStoreRef = useRef(new WorkspaceLayoutStore());
  const [layoutSaved, setLayoutSaved] = useState(false);
  const scopeYScaleRef = useRef('5');
  const scopeWindowRef = useRef(140);
  const scopeTriggerVRef = useRef(null);
  const scopeChannelsOnRef = useRef({ A0: true, A1: true, D9: true, D13: true });
  const scopeCursorsOnRef = useRef(false);
  const scopeMathOpRef = useRef('off');
  const cursorARef = useRef(0.25);
  const cursorBRef = useRef(0.75);

  /* Camera viewport & world bounds imported from src/studio/camera.ts */

  const [snapUi, setSnapUi] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1); // 0.5 | 1 | 2
  const [partsTab, setPartsTab] = useState('lib'); // 'project' | 'lib' | 'core' | 'bom'
  const [boardDocTab, setBoardDocTab] = useState<'board' | 'start'>('board');
  const [cadLeftSlotEl, setCadLeftSlotEl] = useState<HTMLDivElement | null>(null);
  const [cadRightSlotEl, setCadRightSlotEl] = useState<HTMLDivElement | null>(null);
  const [activeWireColor, setActiveWireColor] = useState('#30D158');
  const activeWireColorRef = useRef('#30D158');
  const [activeWireStyle, setActiveWireStyle] = useState<'ortho' | 'curved' | 'angled' | 'straight'>('ortho');
  const activeWireStyleRef = useRef<'ortho' | 'curved' | 'angled' | 'straight'>('ortho');
  const [activeWirePattern, setActiveWirePattern] = useState<'solid' | 'dashed' | 'striped' | 'glow'>('solid');
  const activeWirePatternRef = useRef<'solid' | 'dashed' | 'striped' | 'glow'>('solid');
  const [activeWireWidth, setActiveWireWidth] = useState<number>(3.2);
  const activeWireWidthRef = useRef<number>(3.2);
  const pickActiveWireColor = (hex) => {
    activeWireColorRef.current = hex;
    setActiveWireColor(hex);
    if (S.current.pendingPin) paintWires();
  };
  const pickActiveWireStyle = (style: 'ortho' | 'curved' | 'angled' | 'straight') => {
    activeWireStyleRef.current = style;
    setActiveWireStyle(style);
    if (S.current.pendingPin) paintWires();
  };
  const pickActiveWirePattern = (pattern: 'solid' | 'dashed' | 'striped' | 'glow') => {
    activeWirePatternRef.current = pattern;
    setActiveWirePattern(pattern);
    if (S.current.pendingPin) paintWires();
  };
  const pickActiveWireWidth = (width: number) => {
    activeWireWidthRef.current = width;
    setActiveWireWidth(width);
    if (S.current.pendingPin) paintWires();
  };
  const [selectedId, setSelectedId] = useState(null);
  const [viewMode, setViewMode] = useState('breadboard'); // 'breadboard' | 'schematic' | 'pcb'
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const viewFocusRef = useRef({}); // 0031: last focused control per view, restored after rapid mode switches
  function describeFocus() {
    const ae = document.activeElement;
    if (!ae || ae === document.body || !ae.getAttribute) return null;
    return { id: ae.id || '', aria: ae.getAttribute('aria-label') || '', testId: ae.getAttribute('data-testid') || '', tag: ae.tagName || '', text: (ae.textContent || '').trim().slice(0, 48) };
  }
  function findFocus(desc) {
    if (!desc) return null;
    try {
      if (desc.id) { const el = document.getElementById(desc.id); if (el) return el; }
      if (desc.testId) { const el = document.querySelector(`[data-testid="${desc.testId}"]`); if (el) return el; }
      if (desc.aria) { const el = document.querySelector(`[aria-label="${desc.aria.replace(/["\\]/g, '\\$&')}"]`); if (el) return el; }
      if (desc.text && desc.tag) {
        const el = [...document.querySelectorAll(desc.tag.toLowerCase())].find((node) => (node.textContent || '').trim().slice(0, 48) === desc.text);
        if (el) return el;
      }
    } catch (e) { reportCaughtError('Studio', e); }
    return null;
  }
  /* 0031: switching views never resets dirty state (autosave/save status live in refs outside the
     view tree); focus is remembered per view and restored when the user comes back. */
  function switchViewMode(next) {
    if (!next) return;
    if (splitMode !== 'off') setSplitMode('off');
    if (next === viewModeRef.current) return;
    viewFocusRef.current[viewModeRef.current] = describeFocus();
    viewModeRef.current = next; // rapid back-to-back switches see the newest mode immediately
    setViewMode(next);
  }
  useEffect(() => {
    const desc = viewFocusRef.current[viewMode];
    if (!desc) return;
    const raf = requestAnimationFrame(() => {
      const el = findFocus(desc);
      if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: true }); } catch (e) { reportCaughtError('Studio', e); } }
    });
    return () => cancelAnimationFrame(raf);
  }, [viewMode]);
  const [splitMode, setSplitMode] = useState<StudioSplitMode>('off');
  const [focusedPane, setFocusedPane] = useState<'primary' | 'secondary'>('primary');
  const [activeNet, setActiveNet] = useState(null);
  const [activePcbNetName, setActivePcbNetName] = useState<string | null>(null);
  const viewLayoutRef = useRef({ schPos: {}, pcbPos: {} });
  const pcbStateRef = useRef<PcbDocumentState>(EMPTY_PCB_STATE);
  const [viewLayoutUi, setViewLayoutUi] = useState(() => ({ schPos: {}, pcbPos: {} }));
  const [layoutRevision, setLayoutRevision] = useState(0);
  /* 0002: one project-document store feeds the Breadboard, Schematic, PCB and 3D views.
     S.current stays the mutable engine/compatibility layer; only this store's document is rendered. */
  const projectStoreRef = useRef<ProjectStore<ProjectDocument> | null>(null);
  if (!projectStoreRef.current) {
    projectStoreRef.current = new ProjectStore(readLegacyProjectDocument(S.current, viewLayoutRef.current, pcbStateRef.current), { equals: projectDocumentsEqual });
  }
  function syncProjectDocument(cause = 'sync') {
    const store = projectStoreRef.current;
    if (!store) return readLegacyProjectDocument(S.current, viewLayoutRef.current, pcbStateRef.current);
    store.commit(readLegacyProjectDocument(S.current, viewLayoutRef.current, pcbStateRef.current), cause);
    return store.current;
  }
  function viewState() {
    const store = projectStoreRef.current;
    if (!store) return S.current;
    syncProjectDocument('view-read');
    return projectDocumentFacade(S.current, store);
  }
  function publishViewLayout(layout, cause = 'layout') {
    viewLayoutRef.current = layout;
    setViewLayoutUi(layout);
    setLayoutRevision((r) => r + 1);
    syncProjectDocument(cause);
  }
  const [_selectedIds, setSelectedIds] = useState([]); // React mirror of S.selIds (re-render trigger; render derives count from S.current)
  const [runningUi, setRunningUi] = useState(false);
  const [rightTab, setRightTab] = useState('inspect'); // 'inspect' | 'code' | 'serial' | 'plot'
  const [partsOpen, setPartsOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 1060);
  const [partsWidth, setPartsWidth] = useState(() => {
    try { const v = parseInt(localStorage.getItem('schemarick:parts-w') || '', 10); if (isFinite(v) && v >= 190 && v <= 460) return v; } catch (e) { reportCaughtError('Studio', e); }
    return 252;
  });
  const [rightOpen, setRightOpen] = useState(() => typeof window === 'undefined' || window.innerWidth > 1080); // mobile: start closed so the canvas + bottom dock are usable on load
  const partsSheetRef = useRef(null), rightSheetRef = useRef(null);
  /* Mobile sheets: drag the Workbench tabs-bar to RESIZE (clamped 24%-88% of viewport height —
     never dismisses entirely; close via the ✕ button or topbar toggle). Parts header swipe-left still dismisses. */
  function startSheetDrag(e) {
    if (window.innerWidth > 1080) return;
    const el = rightSheetRef.current; if (!el) return;
    const sy = e.clientY; const baseH = el.getBoundingClientRect().height;
    el.style.transition = 'none';
    const mv = (ev) => {
      const dy = ev.clientY - sy;
      if (Math.abs(dy) < 6) return;
      const h = Math.min(window.innerHeight * 0.88, Math.max(window.innerHeight * 0.24, baseH - dy));
      el.style.setProperty('--sheet-h', h + 'px'); el.style.transform = '';
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      el.style.transition = ''; el.style.transform = ''; /* clamp holds the new size — sheet never closes from a drag */
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  function startPartsDrag(e) {
    if (window.innerWidth > 1080) return;
    const el = partsSheetRef.current; if (!el) return;
    const sx = e.clientX; let dx = 0;
    el.style.transition = 'none';
    const mv = (ev) => { dx = Math.min(0, ev.clientX - sx); if (dx < -6) el.style.transform = `translateX(${dx}px)`; };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      el.style.transition = '';
      if (dx < -80) setPartsOpen(false); else el.style.transform = '';
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  const [rightWidth, setRightWidth] = useState(() => {
    try { const v = parseInt(localStorage.getItem('schemarick:right-w') || '', 10); if (isFinite(v) && v >= 270 && v <= 680) return v; } catch (e) { reportCaughtError('Studio', e); }
    return 384;
  });
  const [minimapOpen, setMinimapOpen] = useState(true);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toolMode, setToolMode] = useState('select'); // 'select' | 'pan' | 'hole'
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  /* Local projects index helpers live in src/studio/projects.ts */
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projects, setProjects] = useState(() => loadProjectsIndex());
  const [gitOpen, setGitOpen] = useState(false);
  const [gitRepo, setGitRepo] = useState(() => {
    const first = D.PRESETS[0];
    return loadGitRepo({
      projectTitle: first ? first.title : 'Schemarick Workspace',
      presetId: first ? first.id : null,
      circuitJson: JSON.stringify({ schema: 'schemarick/circuit', version: 2, instances: [], wires: [], code: '' }),
      instancesCount: 0,
      wiresCount: 0,
      schLayoutJson: '{}',
      pcbLayoutJson: '{}',
      codeFiles: { 'main.ino': '' },
      mainFile: 'main.ino'
    });
  });
  const [projName, setProjName] = useState('');
  const [projRename, setProjRename] = useState(null);
  const [projRenameText, setProjRenameText] = useState('');
  const [projArmDelete, setProjArmDelete] = useState(null);
  const [shareCodeText, setShareCodeText] = useState('');
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState(null);
  const [plotPaused, setPlotPaused] = useState(false);
  const plotPausedRef = useRef(false);
  const clipRef = useRef(null); // parts clipboard {items:[{slug,x,y,rot,scale,params,k}], wires:[{ai,bi,aPin,bPin,color,waypoints}], w,h}
  const pasteCountRef = useRef(0);
  const scaleSnapRef = useRef(null); // pre-drag snapshot for one undo entry per resize gesture/key burst
  const showLabelsRef = useRef(true);
  const simSpeedRef = useRef(1);
  const [tutorStep, setTutorStep] = useState(0);
  const tutorRef = useRef({ step: 0, tcId: null, armedKey: null, baseline: null, done: new Set() });

  const [code, setCode] = useState('');
  const [codeTitle, setCodeTitle] = useState('main.ino');
  const [bump, setBump] = useState(0);
  const [sketchErr, setSketchErr] = useState('');
  const [sketchWarn, setSketchWarn] = useState(''); // non-blocking code-check findings (duplicates etc.) — sketch still runs
  const [termLines, setTermLines] = useState([]); // IDE-style terminal/build log (append-only; click a line to jump)
  const [caret, setCaret] = useState({ ln: 1, col: 1, off: 0 }); // editor status bar Ln/Col (+caret offset for completion)
  const [gotoOpen, setGotoOpen] = useState(false); // Ctrl+G go-to-line bar
  const [gotoVal, setGotoVal] = useState('');
  const [bps, setBps] = useState(() => new Set()); // mirror of S.current.breakpoints for gutter rendering
  const [bpPausedUi, setBpPausedUi] = useState(false);
  const [bpVars, setBpVars] = useState({}); // variable snapshot at the last breakpoint (watch/memory views)
  const [bpHit, setBpHit] = useState({ line: 0, count: 0 });
  const [bpPins, setBpPins] = useState([]); // pin state snapshot captured at the last breakpoint
  const [bpWatchNames, setBpWatchNames] = useState(() => { try { const v = JSON.parse(localStorage.getItem('schemarick:bp-watches') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } });
  const [bpWatchDraft, setBpWatchDraft] = useState('');
  const [bpCond, setBpCond] = useState('');
  const bpCondRef = useRef((() => { try { const v = JSON.parse(localStorage.getItem('schemarick:bp-conds') || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })());
  const bpHitRef = useRef(new HitCountTracker());
  const bpTimeRef = useRef(new TimeTravelBuffer(64));
  const [bpTimeInfo, setBpTimeInfo] = useState({ len: 0, cur: -1 });
  function persistBpWatches(next) { setBpWatchNames(next); try { localStorage.setItem('schemarick:bp-watches', JSON.stringify(next)); } catch (e) { reportCaughtError('Studio', e); } }
  function persistBpCond(next) { bpCondRef.current = next; try { localStorage.setItem('schemarick:bp-conds', JSON.stringify(next)); } catch (e) { reportCaughtError('Studio', e); } }
  const [compIdx, setCompIdx] = useState(0);
  const [compDismissWord, setCompDismissWord] = useState('');
  const [frOpen, setFrOpen] = useState(false); // Ctrl+H find & replace bar
  const [frFind, setFrFind] = useState('');
  const [frRepl, setFrRepl] = useState('');
  const [qpOpen, setQpOpen] = useState(false); // Ctrl+P quick-open / Ctrl+Shift+O symbol jump
  const [qpMode, setQpMode] = useState('file');
  const [qpQ, setQpQ] = useState('');
  const [qpIdx, setQpIdx] = useState(0);
  const [extraCursors, setExtraCursors] = useState([]); // Alt+Click additional caret offsets for multi-cursor insert
  const [vimOn, setVimOn] = useState(() => { try { return localStorage.getItem('schemarick:vim') === '1'; } catch (e) { return false; } });
  const [vimMode, setVimMode] = useState('normal');
  const vimStateRef = useRef(new VimKeymapState());
  const snippetLibRef = useRef(new SnippetLibrary(CODE_SNIPPETS));
  const [frProject, setFrProject] = useState(false);
  const [indentWidth, setIndentWidth] = useState(() => { try { return parseInt(localStorage.getItem('schemarick:indent') || '', 10) === 4 ? 4 : 2; } catch (e) { return 2; } });
  const [stickyHead, setStickyHead] = useState('');
  const stickyHeadRef = useRef('');
  const [hoverDoc, setHoverDoc] = useState(null); // API hover card {word,sig,doc,x,y}
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [qpRefs, setQpRefs] = useState([]); // symbol references shown by the quick-pick
  const [benchUs, setBenchUs] = useState(null); // last lint benchmark result (µs/call)
  const [codeMenuOpen, setCodeMenuOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const codeMenuRef = useRef(null);
  const squiggleRef = useRef(null);
  function toggleVim() {
    const next = !vimOn;
    setVimOn(next);
    try { localStorage.setItem('schemarick:vim', next ? '1' : '0'); } catch (e) { reportCaughtError('Studio', e); }
    vimStateRef.current = new VimKeymapState();
    setVimMode('normal');
  }
  const [editorTheme, setEditorTheme] = useState(() => { try { return localStorage.getItem('schemarick:editor-theme') || ''; } catch (e) { return ''; } });
  const [editorFontPx, setEditorFontPx] = useState(() => { try { const v = parseInt(localStorage.getItem('schemarick:editor-font') || '', 10); if (isFinite(v) && v >= 11 && v <= 18) return v; } catch (e) { reportCaughtError('Studio', e); } return DEFAULT_EDITOR_TYPOGRAPHY.fontSizePx; });
  const [charW, setCharW] = useState(editorFontPx * 0.6); // monospace advance width, measured from the real editor font
  useLayoutEffect(() => {
    const el = hlCodeRef.current;
    if (!el) { setCharW(editorFontPx * 0.6); return; }
    try {
      const c = document.createElement('canvas').getContext('2d');
      if (!c) return;
      c.font = getComputedStyle(el).font;
      setCharW(c.measureText('MMMMMMMMMM').width / 10);
    } catch (e) { setCharW(editorFontPx * 0.6); }
  }, [editorFontPx]);
  const [fmtOnSave, setFmtOnSave] = useState(true);
  const fmtOnSaveRef = useRef(new FormatOnSavePolicy());
  const zenStateRef = useRef(new ZenModeState());
  const [zenActive, setZenActive] = useState(false);
  const zenPrevRef = useRef({ parts: false, right: true, term: false });
  const [wirePalette, setWirePalette] = useState('default'); // wire color standard shown in the inspector swatch row
  const [tabOrder, setTabOrder] = useState(null); // drag-reordered file tabs (null = default order)
  const [pinnedTabs, setPinnedTabs] = useState([]);
  const [renamingFile, setRenamingFile] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const pinnedTabsMgrRef = useRef(new PinnedTabsManager());
  const dragTabRef = useRef(null);
  const [diffOpen, setDiffOpen] = useState(false);
  const tourRef = useRef(new OnboardingTourState(4));
  const [tourOpen, setTourOpen] = useState(() => { try { return localStorage.getItem('schemarick:tour-done') !== '1'; } catch (e) { return false; } });
  const [tourStep, setTourStep] = useState(0);
  function setEditorThemePersist(v) { setEditorTheme(v); try { localStorage.setItem('schemarick:editor-theme', v); } catch (e) { reportCaughtError('Studio', e); } }
  const [helperHiddenState, setHelperHiddenState] = useState(() => { try { return localStorage.getItem('schemarick:helper-hidden') === '1'; } catch (e) { return false; } }); // ✕ dismisses the Helper panel (persisted; reopen from code toolbar)
  const [wiringTipOpen, setWiringTipOpen] = useState(false);
  function setHelperHidden(v) { setHelperHiddenState(v); try { localStorage.setItem('schemarick:helper-hidden', v ? '1' : '0'); } catch (e) { reportCaughtError('Studio', e); } }
  function updCaret(ta) { if (!ta) return; const upto = ta.value.slice(0, ta.selectionStart); const ls = upto.split('\n'); setCaret({ ln: ls.length, col: ls[ls.length - 1].length + 1, off: ta.selectionStart }); }
  function toggleBreakpoint(line) {
    const st = S.current;
    const main = st.mainFile || 'main.ino';
    if ((st.activeFile || main) !== main) { onToast('Breakpoints are set on the main sketch file (' + main + ').'); return; }
    if (!st.breakpoints) st.breakpoints = new Set();
    if (st.breakpoints.has(line)) st.breakpoints.delete(line); else st.breakpoints.add(line);
    setBps(new Set(st.breakpoints));
    onToast(st.breakpoints.has(line) ? 'Breakpoint set at line ' + line + '.' : 'Breakpoint removed from line ' + line + '.');
  }
  function resumeBreakpoint() {
    const st = S.current;
    if (!st._bpPaused) return;
    st._bpPaused = false;
    st._bpSuppress = st._bpHitLine || 0;
    setBpPausedUi(false);
    termLog('info', '▶ Resumed from breakpoint.');
    if (!st.running) startSim(); else tick(true);
  }
  /* IDE-style diagnostic frame: original source line + caret under the offending column. */
  function sketchFrame(srcText, line, col) {
    if (!line) return '';
    const lines = String(srcText || '').split('\n');
    const text = lines[line - 1];
    if (text == null) return '';
    const gutter = String(line).length;
    return '\n' + line + ' | ' + text + '\n' + ' '.repeat(gutter + 3 + Math.max(0, (col || 1) - 1)) + '^';
  }
  function formatDiag(code, e, srcText) {
    const line = (e && e.line) || 0, col = (e && e.col) || 0;
    return 'error[' + code + ']: ' + (line ? 'line ' + line + (col ? ':' + col : '') + ': ' : '') + (e && e.message ? e.message : String(e)) + sketchFrame(srcText, line, col);
  }
  const [termOpen, setTermOpen] = useState(false);
  const termIdRef = useRef(0);
  const sketchErrLogRef = useRef(''); // last runtime sketch error already written to the terminal (dedupe)
  const prevStoppedRef = useRef(false); // sketchStopped transition tracker for guaranteed terminal stop lines
  const termBodyRef = useRef(null);
  function termLog(kind, text, line) {
    const id = ++termIdRef.current;
    const time = new Date().toLocaleTimeString([], { hour12: false });
    setTermLines((prev) => [...prev.slice(-249), { id, kind, text, line: line || 0, time }]);
    if (kind === 'err' || kind === 'warn') setTermOpen(true);
  }
  const [termDraft, setTermDraft] = useState(''); // terminal input line (sent to sketch Serial.read())
  const termHistRef = useRef({ list: [], idx: -1 });
  function submitTermInput() {
    const msg = termDraft;
    const cmd = msg.trim().toLowerCase();
    termLog('in', '> ' + msg);
    if (cmd === 'clear') { setTermLines([]); setTermDraft(''); return; }
    if ((cmd === 'continue' || cmd === 'c') && S.current._bpPaused) { resumeBreakpoint(); setTermDraft(''); return; }
    if (cmd === 'help') {
      termLog('info', 'Terminal input goes to your sketch via Serial.read()/available() (same queue as the Serial tab send box).');
      termLog('info', 'Commands: clear — wipe terminal · continue — resume from a breakpoint · help — this text. ArrowUp/Down recalls sent lines. Click gutter numbers to toggle breakpoints.');
      setTermDraft('');
      return;
    }
    if (msg.trim()) { termHistRef.current.list.push(msg); if (termHistRef.current.list.length > 100) termHistRef.current.list.shift(); }
    termHistRef.current.idx = -1;
    logSerial('> ' + msg);
    S.current._serialIn = (S.current._serialIn || '') + msg + '\n'; // queued for Serial.read/available in sketches (same path as Serial tab)
    setTermDraft('');
  }
  function termInputKey(e) {
    const h = termHistRef.current;
    if (e.key === 'ArrowUp') {
      if (!h.list.length) return;
      e.preventDefault();
      if (h.idx < 0) h.idx = h.list.length;
      h.idx = Math.max(0, h.idx - 1);
      setTermDraft(h.list[h.idx]);
    } else if (e.key === 'ArrowDown') {
      if (h.idx < 0) return;
      e.preventDefault();
      h.idx++;
      if (h.idx >= h.list.length) { h.idx = -1; setTermDraft(''); } else setTermDraft(h.list[h.idx]);
    }
  }
  useEffect(() => { const el = termBodyRef.current; if (el) el.scrollTop = el.scrollHeight; }, [termLines, termOpen]);
  function gotoTermLine(n) {
    const ta = taRef.current; if (!ta || !n) return;
    const lines = code.split('\n');
    let off = 0; for (let i = 1; i < n && i <= lines.length; i++) off += lines[i - 1].length + 1;
    ta.focus();
    try { ta.setSelectionRange(off, off); } catch (e) { reportCaughtError('Studio', e); }
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 17;
    ta.scrollTop = Math.max(0, (n - 3) * lh);
    if (hlCodeRef.current) hlCodeRef.current.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
    if (ghostCodeRef.current) ghostCodeRef.current.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
    if (numsInnerRef.current) numsInnerRef.current.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
    if (execBandRef.current) execBandRef.current.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
    setExecDom(n);
  }
  const [activeFile, setActiveFileState] = useState('main.ino'); // multifile sketch: mirrors S.current.activeFile for tab UI
  const [lintIssues, setLintIssues] = useState([]); // live IDE lint (instant): inline squiggles + gutter tints + status counts
  useEffect(() => {
    // Live lint only runs on sketch translation units (.ino/.cpp/.c) — never on .txt notes or
    // .h headers (headers get checked as part of the combined build on Run, not standalone).
    const activeName = activeFile || S.current.activeFile || S.current.mainFile || 'main.ino';
    const isSketchSrc = /\.(ino|cpp|cc|cxx|c)$/i.test(activeName);
    if (!code || !isSketchSrc) { setLintIssues([]); return; }
    const runLiveLint = () => {
      try {
        const base = SK.lint(code);
        const extra = [];
        for (const x of findMissingReturns(code)) extra.push({ line: x.line, kind: 'warn', message: 'Function "' + x.name + '" may not return a value on every path.' });
        for (const ln of findUnreachableCode(code)) extra.push({ line: ln, kind: 'warn', message: 'Unreachable code after return/break.' });
        for (const x of findIsrWarnings(code)) extra.push({ line: x.line, kind: 'warn', message: x.message });
        for (const x of findTypeMismatches(code)) extra.push({ line: x.line, kind: 'warn', message: x.message });
        for (const x of findUninitializedLocals(code)) extra.push({ line: x.line, kind: 'warn', message: 'Local "' + x.name + '" is used before it is assigned.' });
        for (const cyc of detectCircularIncludes(projectFiles())) extra.push({ line: 1, kind: 'error', message: 'Circular #include: ' + cyc.join(' → ') });
        for (const msg of findMissingVolatileInIsr(code)) extra.push({ line: 1, kind: 'warn', message: msg });
        const boardId = (() => {
          const ctrlInst = S.current.instances.find((i) => { const d = bySlug.get(i.slug); return d && d.sim && d.sim.behavior === 'controller'; });
          const slug = ctrlInst ? ctrlInst.slug : '';
          if (/esp32/.test(slug)) return 'esp32';
          if (/esp8266|nodemcu/.test(slug)) return 'esp8266';
          if (/pico|rp2040/.test(slug)) return 'rp2040';
          if (/mega/.test(slug)) return 'mega';
          if (/nano/.test(slug)) return 'nano';
          if (/stm32|blue-?pill/.test(slug)) return 'stm32';
          return 'uno';
        })();
        for (const msg of detectPinConflicts(code, boardId)) extra.push({ line: 1, kind: 'warn', message: BOARD_PROFILES[boardId].name + ': ' + msg });
        const seen = new Set();
        setLintIssues([...base, ...extra].filter((i) => {
          const k = (i.line || 0) + '|' + i.message;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        }));
      } catch (e) { setLintIssues([]); }
    };
    const t = setTimeout(runLiveLint, 90);
    return () => clearTimeout(t);
  }, [code, activeFile, rightTab]);
  const [serialDraft, setSerialDraft] = useState(''); // controlled serial send box: drafts survive tab switches
  const [libView, setLibView] = useState(null);
  const [libQuery, setLibQuery] = useState(''); // IDE-style library tree filter
  const [newFileOpen, setNewFileOpen] = useState(false); // New File modal (replaces window.prompt)
  const [examplesOpen, setExamplesOpen] = useState(false); // Examples browser modal
  const [hwOpen, setHwOpen] = useState(false); // Hardware bridge panel
  const [newFileName, setNewFileName] = useState('pins.h');
  const [newFileErr, setNewFileErr] = useState('');

  /* Centralized dialog stack (0035): every modal registers here, so Escape closes
     exactly the top-most dialog and background dialogs can never be closed by mistake. */
  const dialogStackRef = useRef(null);
  if (!dialogStackRef.current) dialogStackRef.current = new DialogStack();
  const dialogClosersRef = useRef({});
  useDialogEntry(dialogStackRef, dialogClosersRef, 'projects', projectsOpen, () => setProjectsOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'git', gitOpen, () => setGitOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'diff', diffOpen, () => setDiffOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'examples', examplesOpen, () => setExamplesOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'new-file', newFileOpen, () => setNewFileOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'hardware', hwOpen, () => setHwOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'health', healthOpen, () => setHealthOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'privacy', privacyOpen, () => setPrivacyOpen(false));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'library', libView !== null, () => setLibView(null));
  useDialogEntry(dialogStackRef, dialogClosersRef, 'shortcuts', shortcutsOpen, () => setShortcutsOpen(false));
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (closeTopDialog(dialogStackRef, dialogClosersRef)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  /* Ctrl/Cmd+click a library name in the editor → view its in-app source (batch 38). Resolves
     #include lines, library types/globals, declared object variables, and member calls (obj.method). */
  function libWordAt(text, pos) {
    let a = pos, b = pos;
    while (a > 0 && /[A-Za-z0-9_]/.test(text[a - 1])) a--;
    while (b < text.length && /[A-Za-z0-9_]/.test(text[b])) b++;
    return b > a ? text.slice(a, b) : '';
  }
  function resolveLibraryAt(text, pos) {
    const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
    const lineEnd = text.indexOf('\n', pos) < 0 ? text.length : text.indexOf('\n', pos);
    const line = text.slice(lineStart, lineEnd);
    const inc = line.match(/#\s*include\s*[<"]([^>"]+)[>"]/);
    if (inc && pos >= lineStart + line.indexOf(inc[1]) && pos <= lineStart + line.indexOf(inc[1]) + inc[1].length + 1) return inc[1].replace(/\.h$/, '');
    const word = libWordAt(text, pos);
    if (!word) return null;
    const varTypes = {};
    const declRe = /(?:^|\n)[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]+\**[ \t]*([A-Za-z_][A-Za-z0-9_]*)[ \t]*(?=[;(=\[])/g;
    let m;
    while ((m = declRe.exec(text))) varTypes[m[2]] = m[1];
    const before = text.slice(Math.max(0, pos - word.length - 48), pos - word.length);
    const mm = before.match(/([A-Za-z_][A-Za-z0-9_]*)[ \t]*\.[ \t]*$/);
    if (mm && varTypes[mm[1]]) return varTypes[mm[1]];
    if (varTypes[word]) return varTypes[word];
    if (word.indexOf('U8G2') === 0) return word;
    if (SK.LIBRARY_NAMES && SK.LIBRARY_NAMES.indexOf(word) !== -1) return word;
    return null;
  }
  function openLibraryAt(text, pos) {
    /* Ctrl+click a quoted project include → open that file (VSCode Go-to-Definition). */
    try {
      const ls = text.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
      const le = text.indexOf('\n', pos) < 0 ? text.length : text.indexOf('\n', pos);
      const line = text.slice(ls, le);
      const q = line.match(/#\s*include\s*"([^"]+)"/);
      if (q && pos >= ls + line.indexOf(q[1]) && pos <= ls + line.indexOf(q[1]) + q[1].length + 1) {
        const files = (typeof projectFiles === 'function') ? projectFiles() : (S.current.files || {});
        if (files[q[1]] != null) { switchActiveFile(q[1]); return true; }
        onToast('Project file "' + q[1] + '" not found — add it with + File.');
        return true;
      }
    } catch (e) { reportCaughtError('Studio', e); }
    const lib = resolveLibraryAt(text, pos);
    if (!lib || !SK.librarySource) return false;
    const info = SK.librarySource(lib);
    if (!info) return false;
    setLibView(info);
    return true;
  }
  /* Ctrl+Enter (and the Libraries button): open the FULL library browser — every library's
     source in the tree, not only the one under the cursor. Defaults to the library at the
     caret when there is one, else the first library. */
  function openLibraryBrowser() {
    if (!SK.librarySource || !SK.LIBRARY_NAMES || !SK.LIBRARY_NAMES.length) return;
    let info = null;
    try {
      const ta = taRef.current;
      if (ta) { const lib = resolveLibraryAt(ta.value, ta.selectionStart || 0); if (lib) info = SK.librarySource(lib); }
    } catch (e) { reportCaughtError('Studio', e); }
    if (!info) info = SK.librarySource(SK.LIBRARY_NAMES[0]);
    if (info) setLibView(info);
  }
  function createProjectFile() {
    const raw = String(newFileName || '').trim();
    const clean = raw.replace(/[^A-Za-z0-9_.-]/g, '');
    if (!clean || clean !== raw.replace(/\s+/g, '')) { setNewFileErr('Use letters, digits, dash, dot and underscore only.'); return; }
    if (!/\.(ino|h|hpp|cpp|c|txt)$/.test(clean)) { setNewFileErr('Use a .h, .cpp, .ino or .txt extension.'); return; }
    const files = projectFiles();
    if (files[clean] != null) {
      setNewFileOpen(false); switchActiveFile(clean);
      onToast('“' + clean + '” already exists — opened it.');
      return;
    }
    files[clean] = (clean.endsWith('.h') || clean.endsWith('.hpp')) ? ('#pragma once\n// ' + clean + '\n') : '';
    S.current.files = files; S.current.activeFile = clean;
    setActiveFileState(clean); setCode(files[clean]); S.current.code = files[clean];
    S.current.codeTitle = clean + ' — Schemarick sketch'; setCodeTitle(S.current.codeTitle); resetCodeHist(); markDirty();
    setNewFileOpen(false); setNewFileErr('');
    onToast('Created ' + clean + ' — include it from main.ino with #include "' + clean + '".');
  }
  const taRef = useRef(null), hlRef = useRef(null);
  const hlCodeRef = useRef(null), ghostCodeRef = useRef(null), numsInnerRef = useRef(null), composingRef = useRef(false);
  const execBandRef = useRef(null), execLineRef = useRef(0); // execution-trace highlight nodes (DOM-toggled, no per-tick React renders)
  const codeHistRef = useRef({ undo: [], redo: [], last: 0 });
  const deferredCode = useDeferredValue(code);
  const hlHTML = useMemo(() => codeHTML(deferredCode) + '\n', [deferredCode]);
  const codeLineCount = useMemo(() => code.split('\n').length, [code]);
  /* Execution trace: highlight the source line the sketch is suspended on. The sim reports it once
     per tick via hooks.onExecLine; pure DOM class/style toggles keep it off the React render path. */
  function setExecDom(line) {
    const prev = execLineRef.current; if (prev === line) return; execLineRef.current = line;
    const nums = numsInnerRef.current;
    if (nums) { if (prev > 0 && nums.children[prev - 1]) nums.children[prev - 1].classList.remove('sk-exec'); if (line > 0 && nums.children[line - 1]) nums.children[line - 1].classList.add('sk-exec'); }
    const band = execBandRef.current;
    if (band) { band.style.display = line > 0 ? 'block' : 'none'; if (line > 0) { band.style.top = (8 + (line - 1) * 19) + 'px'; const t = taRef.current; band.style.transform = 'translateY(' + (-(t ? t.scrollTop : 0)) + 'px)'; } }
  }
  /* Error/warning lines: tint gutter numbers from the error banner + live lint (red=error, amber=warning). */
  useEffect(() => {
    const nums = numsInnerRef.current; if (!nums) return;
    for (let i = 0; i < nums.children.length; i++) nums.children[i].classList.remove('sk-err', 'sk-warn');
    const errLines = new Set();
    const m = /^Line (\d+):/.exec(sketchErr || '');
    if (m) errLines.add(+m[1]);
    lintIssues.forEach((i) => { if (i.line > 0 && i.kind === 'error') errLines.add(i.line); });
    errLines.forEach((ln) => { if (nums.children[ln - 1]) nums.children[ln - 1].classList.add('sk-err'); });
    lintIssues.forEach((i) => { if (i.line > 0 && i.kind !== 'error' && nums.children[i.line - 1] && !errLines.has(i.line)) nums.children[i.line - 1].classList.add('sk-warn'); });
  }, [sketchErr, codeLineCount, lintIssues]);

  const [palFilter, setPalFilter] = useState('');
  const [palCat, setPalCat] = useState('');
  const [palSort, setPalSort] = useState('default');
  const partsSearchRef = useRef(null);
  const [palLimit, setPalLimit] = useState(96); // library tiles render in batches (hundreds of inline SVGs at once = tab-switch jank)
  const trigramIndexRef = useRef(null);
  useEffect(() => { // build the trigram index once, off the critical path
    if (_studioTrigramCache) { trigramIndexRef.current = _studioTrigramCache; return; }
    const build = () => {
      if (_studioTrigramCache) { trigramIndexRef.current = _studioTrigramCache; return; }
      const idx = new TrigramSearchIndex();
      for (const c of CATALOG) idx.add(c.slug, c._hay || (c._hay = norm(c.name + ' ' + c.slug + ' ' + (c.aliases || []).join(' '))));
      _studioTrigramCache = idx;
      trigramIndexRef.current = idx;
    };
    if (typeof requestIdleCallback === 'function') { const id = requestIdleCallback(build, { timeout: 5000 }); return () => cancelIdleCallback(id); }
    const t = setTimeout(build, 2000); return () => clearTimeout(t);
  }, []);
  useEffect(() => { setPalLimit(96); }, [palFilter, palCat]);
  const deferredPalQ = useDeferredValue(palFilter);
  const [wireFrom, setWireFrom] = useState('');
  const [wireTo, setWireTo] = useState('');
  const [holeFrom, setHoleFrom] = useState('a17');
  const [holeTo, setHoleTo] = useState('f17'); /* f-side: a17->b17 is the same strip and always rejects */
  const fileInputRef = useRef(null);

  const rightTabRef = useRef('inspect');
  useEffect(() => {
    rightTabRef.current = rightTab;
    scopeYScaleRef.current = scopeYScale;
    scopeWindowRef.current = scopeWindow;
    scopeTriggerVRef.current = scopeTriggerV;
    scopeChannelsOnRef.current = scopeChannelsOn;
    scopeCursorsOnRef.current = scopeCursorsOn;
    scopeMathOpRef.current = scopeMathOp;
    cursorARef.current = cursorA;
    cursorBRef.current = cursorB;
    if (rightTab === 'plot' && plotRef.current) drawPlot(plotRef.current);
    if (rightTab === 'serial') paintSerial();
    if (rightTab === 'inspect') paintInspectorPins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rightTab, selectedId, bump, scopeYScale, scopeWindow, scopeTriggerV, scopeChannelsOn, scopeCursorsOn, scopeMathOp, cursorA, cursorB]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (rightTab === 'serial') paintSerial(); }, [serialView]); /* repaint immediately when Time/Hex display modes flip */
  useEffect(() => { // dismiss the Code toolbar More menu on outside click / Escape
    if (!codeMenuOpen) return;
    const onDown = (e) => { if (codeMenuRef.current && !codeMenuRef.current.contains(e.target)) setCodeMenuOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setCodeMenuOpen(false); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey); };
  }, [codeMenuOpen]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (minimapOpen) { paintMinimap(); applyCam(); } }, [minimapOpen]); /* re-mounted minimap needs an immediate pre-paint first paint, not the next sim tick */

  /* Mobile keyboard: track visualViewport so the bottom sheet (code editor) lifts above the on-screen
     keyboard and keeps usable height instead of being covered/shrunk by dvh changes. */
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const upd = () => { const kb = Math.max(0, window.innerHeight - vv.height - (vv.offsetTop || 0)); document.documentElement.style.setProperty('--kb-h', kb + 'px'); };
    upd(); vv.addEventListener('resize', upd); vv.addEventListener('scroll', upd);
    return () => { vv.removeEventListener('resize', upd); vv.removeEventListener('scroll', upd); document.documentElement.style.removeProperty('--kb-h'); };
  }, []);
  const skTabsRef = useRef(null);
  useEffect(() => { /* keep the active sketch-file tab visible in the horizontally scrolling mobile tab strip */
    const c = skTabsRef.current; if (!c) return;
    const on = c.querySelector('.sk-file-tab-wrap.on'); if (!on) return;
    const r1 = c.getBoundingClientRect(), r2 = on.getBoundingClientRect();
    c.scrollTo({ left: Math.max(0, c.scrollLeft + (r2.left - r1.left) - 8), behavior: 'smooth' });
  }, [activeFile]);

  /* ---------- sketch editor undo/redo helpers ---------- */
  function resetCodeHist() {
    codeHistRef.current = { undo: [], redo: [], last: 0 };
  }
  function applyCodeHist(entry) {
    if (!entry) return;
    setCode(entry.v);
    S.current.code = entry.v; markDirty();
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (ta) {
        ta.focus();
        try { ta.setSelectionRange(entry.s, entry.e); } catch (e) { reportCaughtError('Studio', e); }
      }
    });
  }
  function commitCode(nextVal, selStart, selEnd) {
    const h = codeHistRef.current;
    const ta = taRef.current;
    h.undo.push({ v: S.current.code, s: ta ? ta.selectionStart : 0, e: ta ? ta.selectionEnd : 0 });
    if (h.undo.length > 100) h.undo.shift();
    h.redo = [];
    h.last = Date.now();
    setCode(nextVal);
    S.current.code = nextVal; markDirty();
    requestAnimationFrame(() => {
      if (taRef.current) {
        try { taRef.current.setSelectionRange(selStart, selEnd); } catch (e) { reportCaughtError('Studio', e); }
      }
    });
  }

  /* ---------- geometry / defs ---------- */
  function compDef(slug) { return SIM.compDef(slug); }
  /* Shared fit decision (batch 39): compVisual stretches board-like parts, contains everything else.
     pinLocal maps canonical pos fractions through the SAME box so dots + wire endpoints land on pads. */
  const _natCache = new Map();
  function natSizeFor(c) { let v = _natCache.get(c.slug); if (!v) { v = hardwareNativeSize(c); _natCache.set(c.slug, v); } return v; }
  function studioIsStretch(c) {
    const beh = (c.sim && c.sim.behavior) || '';
    return beh === 'controller' || beh === 'oled' || beh === 'lcd' || beh === 'relay' || beh === 'gps' ||
      /^(hc-sr04|pir-hc-sr501|bme280|mpu6050|adxl345|vl53l0x|ina219|max30102|tcs34725|ccs811|pms5003|mh-z19b|fc-37-rain|guva-s12sd-uv|sw-420-vibration|ky040-rotary-encoder|mq-2|l298n-module|tb6612fng|pca9685|max7219|tm1637|tp4056|hc-05|hc-06|tfmini-s|esp-01|rfid-rc522|ds3231|sx1278|sim800l|w5500|sd-card-module|ft232r|board-|sensor-module-|display-module-|relay-module-)/.test(c.slug);
  }
  function pinLocal(def, pinId) {
    if (!def._pinMap) { def._pinMap = new Map(); def._pinIdx = new Map(); def.pins.forEach((p, ix) => { if (!def._pinMap.has(p.id)) { def._pinMap.set(p.id, p); def._pinIdx.set(p.id, ix); } }); } // O(1) lookups: was find+findIndex per pin per paint (O(n²) on 100-pin parts, per wire endpoint too)
    const pin = def._pinMap.get(pinId);
    if (pin && pin.pos) {
      if (!studioIsStretch(def.c)) {
        const nat = natSizeFor(def.c);
        if (nat && nat.w && nat.h) {
          const sc = Math.min(def.w / nat.w, def.h / nat.h);
          const bw = nat.w * sc, bh = nat.h * sc;
          return [(def.w - bw) / 2 + (pin.pos[0] / def.w) * bw, (def.h - bh) / 2 + (pin.pos[1] / def.h) * bh];
        }
      }
      return pin.pos.slice();
    }
    const idx = Math.max(0, def._pinIdx.get(pinId) || 0);
    const leftCount = Math.ceil(def.pins.length / 2);
    if (idx < leftCount) return [0, (idx + 1) * def.h / (leftCount + 1)];
    const r = idx - leftCount;
    return [def.w, (r + 1) * def.h / (def.pins.length - leftCount + 1)];
  }
  function instScale(inst) {
    if (!inst || isBreadboardSlug(inst.slug)) return 1; // breadboard geometry is hole-anchored — never scaled
    const s = +inst.scale;
    return isFinite(s) ? L.clamp(s, 0.4, 2.5) : 1;
  }
  function effDims(inst) {
    const d = compDef(inst.slug), rot = (inst.rot || 0) % 360;
    const swapped = rot === 90 || rot === 270;
    const s = instScale(inst);
    const rawW = swapped ? d.h : d.w, rawH = swapped ? d.w : d.h;
    return { w: rawW * s, h: rawH * s, dw: d.w * s, dh: d.h * s, dw0: d.w, dh0: d.h, s };
  }
  function pinPosOf(inst, pinId) {
    const def = compDef(inst.slug);
    if (isBreadboardSlug(inst.slug)) {
      const hole = L.bbParseHole(pinId) ? pinId : L.bbLegacyPin(pinId);
      const p = hole && L.bbHolePos(hole);
      if (p) return [inst.x + p[0], inst.y + p[1]];
    }
    const { dw0, dh0, w, h, s } = effDims(inst);
    const [px, py] = pinLocal(def, pinId);
    const dx = (px - dw0 / 2) * s, dy = (py - dh0 / 2) * s, rot = (inst.rot || 0) % 360;
    const [rx, ry] = rot === 90 ? [-dy, dx] : rot === 180 ? [-dx, -dy] : rot === 270 ? [dy, -dx] : [dx, dy];
    return [inst.x + w / 2 + rx, inst.y + h / 2 + ry];
  }
  /* Wire endpoint position: connected endpoints track their pin; FREE endpoints (part deleted,
     wire left as-is) sit at their fixed world point {x,y}. */
  function epPosOf(ep) {
    const t = ep && ep.inst ? instById(ep.inst) : null;
    return t ? pinPosOf(t, ep.pin) : [ep.x || 0, ep.y || 0];
  }
  function epRefOf(ep) {
    const t = ep && ep.inst ? instById(ep.inst) : null;
    return t ? t.k + ':' + ep.pin : 'free end';
  }
  function compTransform(inst) {
    const { w, h, dw0, dh0, s } = effDims(inst);
    const sc = s !== 1 ? ` scale(${s.toFixed(3)})` : '';
    return `translate(${(inst.x + w / 2).toFixed(1)} ${(inst.y + h / 2).toFixed(1)}) rotate(${inst.rot || 0})${sc} translate(${-dw0 / 2} ${-dh0 / 2})`;
  }
  function instById(id) { return S.current.instances.find((i) => i.id === id); }
  function rotateInstance(id, dir) {
    const inst = instById(id); if (!inst || dragRef.current) return;
    if (isBreadboardSlug(inst.slug)) { onToast('The breadboard stays horizontal — drag it to reposition.'); return; }
    pushUndo();
    const o = effDims(inst), cx = inst.x + o.w / 2, cy = inst.y + o.h / 2;
    inst.rot = (((inst.rot || 0) + dir * 90) % 360 + 360) % 360;
    const n = effDims(inst);
    inst.x = L.clamp(Math.round(cx - n.w / 2), WORLD_MIN_X, WORLD_MAX_X);
    inst.y = L.clamp(Math.round(cy - n.h / 2), WORLD_MIN_Y, WORLD_MAX_Y);
    tick(false); onToast('Rotated to ' + inst.rot + '°');
  }
  /* Resize: per-instance uniform scale about its centre (pins/hit-box/minimap all derive from
     effDims, so wires stay glued). Breadboard excluded (hole-anchored). opts.snap = pre-gesture
     snapshot to push as the single undo entry; opts.quiet suppresses toast (slider drags). */
  function setInstanceScale(inst, newScale, opts) {
    if (!inst || isBreadboardSlug(inst.slug)) return false;
    const o = opts || {};
    const target = Math.round(L.clamp(+newScale || 1, 0.4, 2.5) * 100) / 100;
    const cur = instScale(inst);
    if (Math.abs(target - cur) < 0.005) return false;
    if (o.snap) pushUndo(o.snap);
    else if (!o.noUndo) pushUndo();
    const before = effDims(inst), cx = inst.x + before.w / 2, cy = inst.y + before.h / 2;
    inst.scale = target === 1 ? undefined : target;
    const after = effDims(inst);
    inst.x = L.clamp(Math.round(cx - after.w / 2), WORLD_MIN_X, WORLD_MAX_X);
    inst.y = L.clamp(Math.round(cy - after.h / 2), WORLD_MIN_Y, WORLD_MAX_Y);
    if (!o.quiet) onToast('Size ' + Math.round(target * 100) + '%');
    tick(false);
    return true;
  }
  function scaleSelection(factor) {
    const st = S.current;
    const ids = (st.selIds && st.selIds.size) ? [...st.selIds] : (st.selected ? [st.selected] : []);
    const targets = ids.map(instById).filter((i) => i && !isBreadboardSlug(i.slug));
    if (!targets.length) { onToast('Select a part to resize.'); return; }
    if (!scaleSnapRef.current) { scaleSnapRef.current = snapshotCircuit(); beginUndoGesture(scaleSnapRef.current); }
    targets.forEach((i) => setInstanceScale(i, instScale(i) * factor, { noUndo: true, quiet: true }));
    setBump((b) => b + 1);
  }
  function commitScaleGesture() {
    if (!scaleSnapRef.current) return;
    if (historyRef.current.gestureActive) commitUndoGesture();
    else pushUndo(scaleSnapRef.current);
    scaleSnapRef.current = null;
  }

  /* ---------- tutor step verification ---------- */
  function tutorCheckList(tc, idx) {
    const ch = tc && tc.checks && tc.checks[idx];
    if (!ch) return [];
    return Array.isArray(ch) ? ch : [ch];
  }
  function resolveTutorConcept() {
    if (!tutor || !LEARN) return null;
    if (concept) { const c = LEARN.byId(concept); if (c) return c; }
    const tr = tutorRef.current;
    if (tr.tcId) { const c2 = LEARN.byId(tr.tcId); if (c2) return c2; }
    return LEARN.forPreset(S.current.presetId || presetId);
  }
  function tutorInstByK(k) { return S.current.instances.find((i) => i.k === k) || null; }
  function tutorParseEp(ep) { const ix = String(ep).indexOf(':'); return ix < 0 ? null : { k: String(ep).slice(0, ix), pin: String(ep).slice(ix + 1) }; }
  function tutorWirePresent(aEp, bEp) {
    const st = S.current;
    const A = tutorParseEp(aEp), B = tutorParseEp(bEp);
    if (!A || !B) return false;
    const ia = tutorInstByK(A.k), ib = tutorInstByK(B.k);
    if (!ia || !ib) return false;
    const direct = st.wires.some((w) => (w.a.inst === ia.id && w.a.pin === A.pin && w.b.inst === ib.id && w.b.pin === B.pin) || (w.b.inst === ia.id && w.b.pin === A.pin && w.a.inst === ib.id && w.a.pin === B.pin));
    if (direct) return true;
    if (st.nets) { const na = st.nets.netOf(ia.id, A.pin), nb = st.nets.netOf(ib.id, B.pin); if (na >= 0 && na === nb) return true; }
    return false;
  }
  function tutorParamNow(partK, id) { const inst = tutorInstByK(partK); return inst ? inst.params[id] : undefined; }
  function tutorSnapshot(check) {
    if (!check) return null;
    if (check.type === 'wire') return { present: tutorWirePresent(check.a, check.b) };
    if (check.type === 'param') return { v: tutorParamNow(check.part, check.id) };
    if (check.type === 'running') return { t: S.current.simMs };
    return null;
  }
  function tutorEvalOne(check, base) {
    if (!check) return false;
    if (check.type === 'wire') {
      const now = tutorWirePresent(check.a, check.b);
      return check.mode === 'present' ? now : (now && !!base && !base.present);
    }
    if (check.type === 'param') {
      const v = tutorParamNow(check.part, check.id);
      if (v === undefined) return false;
      let ok = true;
      if (check.changed) ok = ok && !!base && typeof v === 'number' && typeof base.v === 'number' && Math.abs(v - base.v) > 1e-9;
      if (check.eq !== undefined) ok = ok && v === check.eq;
      if (check.gt !== undefined) ok = ok && v > check.gt;
      if (check.gte !== undefined) ok = ok && v >= check.gte;
      if (check.lt !== undefined) ok = ok && v < check.lt;
      if (check.lte !== undefined) ok = ok && v <= check.lte;
      return ok;
    }
    if (check.type === 'running') return S.current.running && S.current.simMs > (base ? base.t : 0) + (check.minMs || 0);
    return false;
  }
  function armTutorStep(tc, idx) {
    const tr = tutorRef.current;
    tr.tcId = tc.id; tr.step = idx;
    tr.armedKey = tc.id + ':' + idx;
    tr.baseline = tutorCheckList(tc, idx).map(tutorSnapshot);
  }
  function gotoTutorStep(n) {
    const tc = resolveTutorConcept(); if (!tc) return;
    const steps = tc.steps || [];
    const clamped = Math.max(0, Math.min(Math.max(0, steps.length - 1), n));
    setTutorStep(clamped);
    armTutorStep(tc, clamped);
  }
  function evaluateTutor() {
    if (!tutor || !LEARN) return;
    const tc = resolveTutorConcept(); if (!tc) return;
    const tr = tutorRef.current;
    const key = tc.id + ':' + tr.step;
    if (tr.armedKey !== key) { armTutorStep(tc, tr.step); return; }
    const checks = tutorCheckList(tc, tr.step);
    if (!checks.length) return;
    if (!checks.every((chk, i) => tutorEvalOne(chk, tr.baseline && tr.baseline[i]))) return;
    tr.done.add(key);
    onToast('✓ Step done — ' + tc.title);
    const steps = tc.steps || [];
    if (tr.step < steps.length - 1) gotoTutorStep(tr.step + 1);
    else setBump((b) => b + 1);
  }

  /* Friendly unique instance name: duplicate/paste of "led1" becomes "led2", never "led1_c1_0". */
  function uniqueK(base) {
    const used = new Set(S.current.instances.map((i) => i.k));
    const b = String(base || 'part');
    if (!used.has(b)) return b;
    const m = b.match(/(\d+)$/);
    const stem = ((m ? b.slice(0, -m[1].length) : b).replace(/_+$/, '')) || 'part';
    let n = m ? parseInt(m[1], 10) + 1 : 2;
    while (used.has(stem + n)) n++;
    return stem + n;
  }
  /* Rename a part (its variable/reference name): unique, non-empty, no ':' (pin-key separator). Undoable. */
  function renameInstance(inst, raw) {
    const st = S.current;
    const nk = String(raw || '').trim().replace(/:/g, '_').slice(0, 32);
    if (!nk) { onToast('Name cannot be empty.'); return false; }
    if (nk === inst.k) return true;
    if (st.instances.some((i) => i !== inst && i.k === nk)) { onToast('Name "' + nk + '" is already used — pick a unique name.'); return false; }
    pushUndo();
    inst.k = nk;
    tick(false); setBump((b) => b + 1);
    onToast('Renamed to ' + nk + '.');
    return true;
  }
  function newInstance(slug, x, y, params, k, rot, scale) {
    const def = compDef(slug);
    if (!def) return null;
    S.current.counter += 1;
    const p = {};
    const simParams = (def.c.sim && def.c.sim.params) || {};
    Object.keys(simParams).forEach((key) => { p[key] = simParams[key]; });
    if (def.c.params) Object.keys(def.c.params).forEach((key) => { p[key] = def.c.params[key]; });
    (def.c.sim.controls || []).forEach((ctl) => { if (p[ctl.id] == null) p[ctl.id] = ctl.def; });
    if (params) Object.keys(params).forEach((key) => { p[key] = params[key]; });
    const sc = (typeof scale === 'number' && isFinite(scale)) ? L.clamp(scale, 0.4, 2.5) : 1;
    const inst = { id: 'i' + S.current.counter, k: k || ('part' + S.current.counter), slug, x, y, rot: [0, 90, 180, 270].includes(rot) ? rot : 0, params: p, state: {} };
    if (sc !== 1 && !isBreadboardSlug(slug)) inst.scale = Math.round(sc * 100) / 100;
    S.current.instances.push(inst); SIM.invalidateTopology(S.current);
    return inst;
  }
  function loadPreset(preset) {
    const st = S.current;
    st.instances = []; st.wires = []; st.selected = null; st.selWire = null; st.selIds = new Set(); st.pendingPin = null; st.pendingFree = null; st.pendingWaypoints = []; SIM.invalidateTopology(st);
    st.serial = []; st._serDirty = false; st.plot = []; st.simMs = 0; st.presetId = preset.id; st.short = false;
    st._runner = null; st._runnerSrc = undefined; st._sketchErrShown = false; st._serBuf = ''; st.sketchStopped = false; st._sketchT0 = 0; st._prevPinVolts = null;
    const idmap = {};
    preset.build.forEach((b) => { const inst = newInstance(b.slug, b.x, b.y, b.params, b.k, b.rot || 0, b.scale); if (inst) idmap[b.k] = inst.id; });
    let tutorStrip = null;
    if (tutor && LEARN) {
      const tc = (concept && LEARN.byId(concept)) || LEARN.forPreset(preset.id);
      if (tc && tc.checks) {
        tutorStrip = new Set();
        tc.checks.forEach((ch) => {
          const list = Array.isArray(ch) ? ch : (ch ? [ch] : []);
          list.forEach((c1) => { if (c1.type === 'wire' && c1.mode !== 'present') tutorStrip.add([c1.a, c1.b].sort().join('|')); });
        });
        if (tutorStrip.size) tutorRef.current.tcId = tc.id;
      }
    }
    preset.wires.forEach((w, wi) => {
      if (!w || w.length < 4 || !idmap[w[0]] || !idmap[w[2]]) return;
      if (tutorStrip && tutorStrip.has([w[0] + ':' + w[1], w[2] + ':' + w[3]].sort().join('|'))) return;
      st.wires.push({ a: { inst: idmap[w[0]], pin: w[1] }, b: { inst: idmap[w[2]], pin: w[3] }, color: defaultPresetWireColor(w[1], w[3], wi) });
    });
    let savedSketch = null;
    try { savedSketch = localStorage.getItem('schemarick:sketch:' + preset.id); } catch (e) { reportCaughtError('Studio', e); }
    resetProject(savedSketch || preset.code);
    st.codeTitle = 'main.ino — ' + preset.title + (savedSketch ? ' (saved)' : '');
    setCodeTitle(st.codeTitle); setSketchErr(''); setSketchWarn(''); setLintIssues([]); resetCodeHist();
    setSelectedId(null);
    if (preset.id === 'gamepad-24g') {
      const seed = buildGamepadPresetPcbSeed();
      pcbStateRef.current = seed.pcb;
      publishViewLayout({ schPos: {}, pcbPos: seed.pcbPos }, 'preset-gamepad');
    } else {
      pcbStateRef.current = EMPTY_PCB_STATE;
      publishViewLayout({ schPos: {}, pcbPos: {} }, 'preset-load');
    }
    fitView(50, false);
    markLoaded();
  }
  /* sanitizeParams lives in src/studio/share.ts */
  function loadCircuitData(data, sourceLabel) {
    const st = S.current;
    const migrated = migrateProjectDocument(data);
    if (!migrated.ok) { onToast('Cannot open circuit (' + sourceLabel + '): ' + migrated.error + '.'); return false; }
    data = migrated.document;
    // A project switch tears down everything the previous project had in flight (0013).
    stopSim();
    cancelCamAnim();
    if (moveRafRef.current) { cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null; }
    moveEvRef.current = null;
    if (camIdleTimerRef.current) { clearTimeout(camIdleTimerRef.current); camIdleTimerRef.current = null; }
    if (autosaveRef.current.timer) { clearTimeout(autosaveRef.current.timer); autosaveRef.current.timer = null; }
    if (longPressRef.current) { clearTimeout(longPressRef.current.timer); longPressRef.current = null; }
    dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null;
    panRef.current = null; pinchRef.current = null; selRectRef.current = null;
    if (data.instances.length > 500 || (data.wires != null && !Array.isArray(data.wires)) || (Array.isArray(data.wires) && data.wires.length > 5000) || (typeof data.code === 'string' && data.code.length > 200000)) {
      onToast('Circuit file is too large or malformed (' + sourceLabel + ').');
      return false;
    }
    st.instances = []; st.wires = []; st.counter = 0; st.simMs = 0; st.serial = []; st._serDirty = false; st.plot = []; st.selWire = null; st.selIds = new Set(); st.pendingPin = null; st.pendingFree = null; st.pendingWaypoints = []; SIM.invalidateTopology(st);
    st.selected = null; st.nets = null; st.warnings = []; st.short = false;
    st._runner = null; st._runnerSrc = undefined; st._sketchErrShown = false; st._serBuf = ''; st.sketchStopped = false; st._sketchT0 = 0; st._prevPinVolts = null;
    setSketchErr(''); setSketchWarn('');
    const byK = Object.create(null); let skipped = 0;
    data.instances.forEach((it) => {
      if (!it || !bySlug.has(it.slug) || !isFinite(it.x) || !isFinite(it.y)) { skipped++; return; }
      const inst = newInstance(it.slug, L.clamp(+it.x, WORLD_MIN_X, WORLD_MAX_X), L.clamp(+it.y, WORLD_MIN_Y, WORLD_MAX_Y), sanitizeParams(it.params), (typeof it.k === 'string' && it.k && !byK[it.k]) ? it.k : undefined, isBreadboardSlug(it.slug) ? 0 : (it.rot || 0), isBreadboardSlug(it.slug) ? 1 : (isFinite(+it.scale) ? +it.scale : 1));
      if (inst) byK[inst.k] = inst.id;
    });
    (data.wires || []).forEach((w, wi) => {
      const a = w && w.a, b = w && w.b;
      if (!a || !b) return;
      const pinOK = (inst2, pid) => compDef(inst2.slug).pins.some((p) => p.id === pid) || (isBreadboardSlug(inst2.slug) && (L.bbParseHole(pid, L.bbSizeFor(inst2.slug).rows) || L.bbLegacyPin(pid)));
      const resolveEp = (ep) => { // connected {k,pin} or free {x,y}
        if (ep.k && byK[ep.k]) { const t = instById(byK[ep.k]); return t && pinOK(t, ep.pin) ? { inst: t.id, pin: ep.pin } : null; }
        if (isFinite(+ep.x) && isFinite(+ep.y)) return { inst: null, pin: null, x: Math.round(L.clamp(+ep.x, WORLD_MIN_X, WORLD_MAX_X)), y: Math.round(L.clamp(+ep.y, WORLD_MIN_Y, WORLD_MAX_Y)) };
        return null;
      };
      const ea = resolveEp(a), eb = resolveEp(b);
      if (!ea || !eb) return;
      if (!ea.inst && !eb.inst) return; // fully-floating wire carries no circuit — drop on load
      const wCol = (typeof w.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(w.color)) ? w.color : defaultPresetWireColor(a.pin || 'SIG', b.pin || 'SIG', wi);
      const wps = Array.isArray(w.waypoints)
        ? w.waypoints.filter((p) => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).slice(0, 32)
            .map((p) => [Math.round(L.clamp(+p[0], WORLD_MIN_X, WORLD_MAX_X)), Math.round(L.clamp(+p[1], WORLD_MIN_Y, WORLD_MAX_Y))])
        : [];
      const wireObj = { a: ea, b: eb, color: wCol };
      if (wps.length) wireObj.waypoints = wps;
      st.wires.push(wireObj); SIM.invalidateTopology(st);
    });
    let restoredSketch = null;
    try { restoredSketch = localStorage.getItem('schemarick:sketch:custom'); } catch (e) { reportCaughtError('Studio', e); }
    const importedFiles = sanitizeFiles(data.files);
    const mainCode = (typeof data.code === 'string' && data.code) ? data.code : (importedFiles['main.ino'] || restoredSketch || CODE_BY_MODE.blink);
    resetProject(mainCode, importedFiles);
    if (Object.keys(importedFiles).length > 1) {
      st.instances.forEach((i) => { if (compDef(i.slug).c.sim.behavior === 'controller') { i.params.files = Object.assign({}, st.files); i.params.mainFile = 'main.ino'; } });
    }
    st.codeTitle = 'main.ino — ' + sourceLabel;
    st.presetId = '';
    setCodeTitle(st.codeTitle); resetCodeHist();
    setSelectedId(null);
    if (data.pcb && typeof data.pcb === 'object') {
      pcbStateRef.current = {
        outlinePreset: typeof data.pcb.outlinePreset === 'string' ? data.pcb.outlinePreset : 'rect',
        widthMm: typeof data.pcb.widthMm === 'number' && isFinite(data.pcb.widthMm) ? data.pcb.widthMm : 100,
        heightMm: typeof data.pcb.heightMm === 'number' && isFinite(data.pcb.heightMm) ? data.pcb.heightMm : 65,
        tracks: Array.isArray(data.pcb.tracks) ? data.pcb.tracks : [],
        vias: Array.isArray(data.pcb.vias) ? data.pcb.vias : []
      };
    } else {
      pcbStateRef.current = EMPTY_PCB_STATE;
    }
    if (data.viewLayout && typeof data.viewLayout === 'object') {
      const pos = (raw) => (raw && typeof raw === 'object' ? raw : {});
      publishViewLayout({ schPos: pos(data.viewLayout.schPos), pcbPos: pos(data.viewLayout.pcbPos) }, 'load-layout');
    } else {
      publishViewLayout({ schPos: {}, pcbPos: {} }, 'load-layout-empty');
    }
    fitView(50, false);
    markLoaded();
    if (skipped) onToast('Imported with ' + skipped + ' invalid part(s) skipped.');
    return true;
  }
  /* ---------- multifile project helpers ---------- */
  function projectFiles(base) {
    const st = S.current;
    const files = Object.assign({}, st.files || {});
    const act = st.activeFile || 'main.ino';
    files[act] = typeof st.code === 'string' ? st.code : (files[act] || '');
    if (base) Object.assign(files, base);
    return files;
  }
  function resetProject(mainCode, extraFiles) {
    const st = S.current;
    st.files = Object.assign({ 'main.ino': mainCode || '' }, extraFiles || {});
    st.activeFile = 'main.ino'; st.mainFile = 'main.ino';
    setActiveFileState('main.ino');
    st.code = st.files['main.ino'];
    setCode(st.code);
  }
  function switchActiveFile(name) {
    const st = S.current;
    if (!name || name === st.activeFile) return;
    st.files = projectFiles();
    st.activeFile = name;
    const content = st.files[name] != null ? st.files[name] : '';
    st.code = content; st.codeTitle = name + ' — Schemarick sketch';
    setActiveFileState(name); setCode(content); setCodeTitle(st.codeTitle); resetCodeHist(); setSketchErr(''); setSketchWarn('');
    markDirty();
  }
  function renameProjectFile(oldName, newName) {
    const clean = (newName || '').trim();
    if (!clean || clean === oldName) return;
    const fm = new ProjectFileManager(projectFiles());
    if (!fm.rename(oldName, clean)) { onToast('Rename failed: “' + clean + '” already exists.'); return; }
    const files = projectFiles();
    files[clean] = files[oldName]; delete files[oldName];
    S.current.files = files;
    if ((S.current.activeFile || 'main.ino') === oldName) { S.current.activeFile = clean; setActiveFileState(clean); }
    if ((S.current.mainFile || 'main.ino') === oldName) S.current.mainFile = clean;
    setBump((b) => b + 1); markDirty(); onToast('Renamed ' + oldName + ' → ' + clean + '.');
  }
  function duplicateProjectFile(name) {
    const files = projectFiles();
    let copy = name.replace(/(\.[^.]+)?$/, (ext) => '-copy' + (ext || ''));
    let n = 2;
    while (files[copy]) { copy = name.replace(/(\.[^.]+)?$/, (ext) => '-copy' + n + (ext || '')); n++; }
    const fm = new ProjectFileManager(files);
    if (!fm.duplicate(name, copy)) return;
    files[copy] = files[name];
    S.current.files = files;
    setBump((b) => b + 1); markDirty(); onToast('Duplicated ' + name + ' → ' + copy + '.');
  }
  function combinedSketch() {
    const st = S.current;
    const files = projectFiles();
    st.files = files;
    if (SK.combinedSource) return SK.combinedSource(st.mainFile || 'main.ino', files);
    return { code: files[st.mainFile || 'main.ino'] || st.code || '', missing: [] };
  }
  /* Share-code codec & sanitizeFiles extracted to src/studio/share.ts */
  async function copyShareLink() {
    try {
      const code = await encodeShareCode(serializeCircuit());
      const url = location.origin + BASE_NOSLASH + '/studio?s=' + code;
      if (navigator.clipboard) { await copyWithFeedback(url, url.length > 1800 ? 'Share link copied (long — use Share Code or Export JSON for very large circuits).' : 'Share link copied!'); }
      else onToast('Share link: ' + url.slice(0, 60) + '…');
    } catch (e) { reportCaughtError('Studio', e); onToast('Could not create share link. Shorten the circuit or use Export JSON instead.'); }
  }
  async function copyShareCodeCurrent() {
    try {
      const code = await encodeShareCode(serializeCircuit());
      if (navigator.clipboard) { await copyWithFeedback(code, 'Share code copied (' + code.length + ' chars).'); }
      else { setShareCodeText(code); setProjectsOpen(true); onToast('Share code ready below.'); }
    } catch (e) { reportCaughtError('Studio', e); onToast('Could not encode share code. Use Export JSON to share this circuit.'); }
  }
  async function importShareCode() {
    try {
      const data = await decodeShareCode(shareCodeText);
      if (loadCircuitData(data, 'share code')) { setProjectsOpen(false); onToast('Shared circuit loaded.'); }
    } catch (e) { reportCaughtError('Studio', e); onToast('That share code could not be decoded. Paste the full S1.… code, or ask for the JSON export.'); }
  }

  /* ---------- Phase 1 local Projects panel (named saves in localStorage; no account/server) ---------- */
  function saveProjectsIndex(list) { return persistProjectsIndex(list, () => onToast('Storage full — delete a saved project or export JSON.')); }
  function saveNamedProject(name) {
    const payload = serializeCircuit();
    const json = JSON.stringify(payload);
    if (json.length > 400000) { onToast('Circuit too large for a named save (>400 KB) — use Export JSON instead.'); return false; }
    const entry = createProjectEntry(name, payload.instances.length, json);
    const list = loadProjectsIndex();
    list.unshift(entry);
    const trimmed = list.slice(0, MAX_PROJECTS);
    if (!saveProjectsIndex(trimmed)) return false;
    setProjects(trimmed); onToast('Saved “' + entry.name + '” locally.'); return true;
  }
  function openProject(pr) { try { if (loadCircuitData(JSON.parse(pr.json), 'project “' + pr.name + '”')) { setProjectsOpen(false); onToast('Opened “' + pr.name + '”.'); } } catch (e) { reportCaughtError('Studio', e); onToast('Saved project is damaged. Export a backup JSON from another copy if you have one, then re-save the project.'); } }
  function duplicateProject(pr) { const list = loadProjectsIndex(); list.unshift(createProjectEntry(pr.name + ' copy', pr.count, pr.json)); const tr = list.slice(0, MAX_PROJECTS); if (saveProjectsIndex(tr)) { setProjects(tr); onToast('Duplicated.'); } }
  function renameProject(id, name) { const nm = String(name || '').trim(); if (!nm) return; const list = renameProjectEntry(loadProjectsIndex(), id, nm); if (saveProjectsIndex(list)) { setProjects(list); setProjRename(null); } }
  function deleteProject(pr) {
    if (projArmDelete !== pr.id) { setProjArmDelete(pr.id); setTimeout(() => setProjArmDelete(null), 3000); return; }
    const list = removeProjectEntry(loadProjectsIndex(), pr.id);
    saveProjectsIndex(list); setProjects(list); setProjArmDelete(null); onToast('Deleted “' + pr.name + '”.');
  }
  function exportProject(pr) { download(pr.name.replace(/[^A-Za-z0-9-_]+/g, '-') + '.schemarick.json', pr.json, 'application/json'); }
  async function copyProjectCode(pr) { try { const code = await encodeShareCode(JSON.parse(pr.json)); await copyWithFeedback(code, 'Share code for “' + pr.name + '” copied.'); } catch (e) { reportCaughtError('Studio', e); onToast('Could not encode share code. Use Export JSON for this project instead.'); } }

  function serializeCircuit() {
    const st = S.current;
    const files = projectFiles();
    const mainCode = files[st.mainFile || 'main.ino'] != null ? files[st.mainFile || 'main.ino'] : st.code;
    return {
      schema: 'schemarick/circuit', version: 2,
      instances: st.instances.map((i) => {
        const isSketchCtrl = compDef(i.slug) && compDef(i.slug).c.sim.behavior === 'controller' && i.params.mode === 'sketch';
        const params = isSketchCtrl ? Object.assign({}, i.params, { sketchSource: mainCode }) : i.params;
        if (isSketchCtrl) delete params.files; // project files ride top-level (sanitizeParams would drop the object)
        return { k: i.k, slug: i.slug, x: i.x, y: i.y, rot: i.rot || 0, ...(instScale(i) !== 1 ? { scale: instScale(i) } : null), params };
      }),
      wires: st.wires.map((w) => {
        const serEp = (ep) => { const t = ep.inst ? instById(ep.inst) : null; return t ? { k: t.k, pin: ep.pin } : { x: Math.round(ep.x || 0), y: Math.round(ep.y || 0) }; }; // free ends persist as world points
        const out = { a: serEp(w.a), b: serEp(w.b), color: w.color };
        if (w.waypoints && w.waypoints.length) out.waypoints = w.waypoints.map((p) => [Math.round(p[0]), Math.round(p[1])]);
        return out;
      }),
      code: mainCode,
      ...(Object.keys(files).length > 1 ? { files } : null),
      ...(Object.keys(viewLayoutRef.current.schPos || {}).length || Object.keys(viewLayoutRef.current.pcbPos || {}).length ? { viewLayout: viewLayoutRef.current } : null),
      ...(pcbStateRef.current && (pcbStateRef.current.outlinePreset !== 'rect' || pcbStateRef.current.tracks.length > 0 || pcbStateRef.current.vias.length > 0) ? { pcb: pcbStateRef.current } : null)
    };
  }

  /* ---------- undo/redo + autosave ---------- */
  const historyRef = useRef(null);
  if (!historyRef.current) historyRef.current = new HistoryManager(40, 16 * 1024 * 1024, !!(import.meta.env && import.meta.env.DEV));
  const autosaveRef = useRef({ last: 0, timer: null, dirty: false });
  const autosaveBufRef = useRef(new CrashSafeAutosave()); // holds the pending payload until the localStorage write succeeds
  const sessionIdRef = useRef(typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'session-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8));
  const saveStatusRef = useRef(null);
  if (!saveStatusRef.current) saveStatusRef.current = createSaveStatusMachine();
  const [saveStatus, setSaveStatus] = useState(saveStatusRef.current.get());
  const publishSaveStatus = () => setSaveStatus(saveStatusRef.current.get());
  function snapshotCircuit() { return cloneSnapshot(serializeCircuit()); }
  /* 0036: async continuations check this before touching state/DOM after an await. */
  function isStudioLive() {
    const scope = abortScopeRef.current;
    return mountedRef.current && !(scope && scope.signal.aborted);
  }
  const lastUndoSnapRef = useRef(null); // 0004: last pushed "before" snapshot, so one action can never enqueue two identical entries
  function pushUndo(snap, label) {
    markDirty(); // structural-edit choke point: every pushUndo caller is an edit worth autosaving
    try {
      const h = historyRef.current;
      // 0005: while a gesture is open it owns the single undo entry for the whole drag.
      if (h.gestureActive) return;
      const next = snap || snapshotCircuit();
      // 0004: a second push of the same "before" state (double handler, render re-entry) is not a new transaction.
      if (h.pushIfChanged(next, label)) lastUndoSnapRef.current = cloneSnapshot(next);
    } catch (e) { console.error('Undo history push failed', e); }
    setBump((b) => b + 1);
  }
  /* 0005: gesture boundaries. A drag/slider opens one gesture and commits once at the end,
     so hundreds of intermediate updates coalesce into exactly one undo entry. */
  function beginUndoGesture(base) {
    const h = historyRef.current;
    if (h.gestureActive) return false;
    // 0789: name the gesture for the Undo/Redo tooltips from the interaction that opened it.
    const d = dragRef.current, c = cpDragRef.current, f = freeDragRef.current;
    const label = d ? 'Move ' + ((instById(d.id) || {}).k || 'part')
      : c ? 'Move wire checkpoint'
      : f ? 'Move wire end'
      : scaleSnapRef.current ? 'Resize part'
      : paramSnapRef.current ? 'Adjust part value'
      : undefined;
    try { h.beginGesture(base || snapshotCircuit(), label); return true; } catch (e) { reportCaughtError('Studio', e); return false; }
  }
  function commitUndoGesture() {
    const h = historyRef.current;
    if (!h.gestureActive) return false;
    let changed = false;
    try { changed = h.commitGesture(snapshotCircuit()); } catch (e) { reportCaughtError('Studio', e); try { h.cancelGesture(); } catch (e2) { reportCaughtError('Studio', e2); } }
    if (changed) { lastUndoSnapRef.current = null; markDirty(); setBump((b) => b + 1); }
    return changed;
  }
  function cancelUndoGesture() {
    const h = historyRef.current;
    if (!h.gestureActive) return null;
    try { return h.cancelGesture(); } catch (e) { reportCaughtError('Studio', e); return null; }
  }
  function markDirty() { autosaveRef.current.dirty = true; saveStatusRef.current.markDirty(); publishSaveStatus(); scheduleAutosave(false); }
  function scheduleAutosave(force) {
    const now = Date.now(), a = autosaveRef.current;
    if (!force && a.timer) return; // PERF: a write is already pending (it serializes latest state when it fires)
    if (a.timer) clearTimeout(a.timer);
    const delay = force ? 250 : Math.max(250, 5000 - (now - a.last)); // 5s throttle (was 900ms re-armed by every paint)
    a.timer = setTimeout(() => {
      a.timer = null; // audit R8: without this the pending-guard above blocked all future autosaves
      if (!a.dirty && !autosaveBufRef.current.hasRecovery()) { a.last = Date.now(); return; } // nothing edited since last write (running sim paints no longer serialize)
      a.last = Date.now();
      try {
        if (a.dirty) { autosaveBufRef.current.save(JSON.stringify(serializeCircuit())); a.dirty = false; }
        const recovery = autosaveBufRef.current.getRecovery();
        const payload = recovery ? recovery.data : '';
        if (!payload) return;
        if (S.current._loadSig && payload === S.current._loadSig) { autosaveBufRef.current.clear(); return; }
        if (payload.length < 900000) {
          saveStatusRef.current.startSave();
          publishSaveStatus();
          localStorage.setItem('schemarick:autosave', payload);
          noteAutosaveTimestamp(localStorage);
          S.current._loadSig = payload;
          autosaveBufRef.current.clear();
          saveStatusRef.current.saveSucceeded();
          publishSaveStatus();
          try { void idbPushRecoverySnapshot('studio', JSON.parse(payload)); } catch (e) { reportCaughtError('Studio', e); /* recovery ring buffer is best-effort */ }
        }
      } catch (e) { reportCaughtError('Studio', e); /* keep the buffered snapshot; the next autosave retries the write */
        saveStatusRef.current.saveFailed(e instanceof Error ? e.message : String(e));
        publishSaveStatus();
      }
    }, delay);
  }
  function markLoaded() {
    autosaveRef.current.dirty = false; // freshly loaded circuit is the clean baseline
    try { S.current._loadSig = JSON.stringify(serializeCircuit()); } catch (e) { S.current._loadSig = null; }
  }
  /* 0782: one slow action at a time. The flag flips synchronously so a double
     click can never start the same export/compile/save twice; the work is
     deferred one task so the disabled/loading state paints first. */
  function runBusy(key, label, task) {
    const b = busyRef.current;
    if (b.key) { onToast('Still working: ' + b.label + '…'); return; }
    b.key = key; b.label = label;
    setBusyAction(label);
    const finish = () => { b.key = null; b.label = ''; setBusyAction(null); };
    setTimeout(() => {
      try {
        const out = task();
        if (out && typeof out.then === 'function') void out.then(finish, (e) => { finish(); reportCaughtError('Studio', e); onToast(label + ' failed.'); });
        else finish();
      } catch (e) { finish(); reportCaughtError('Studio', e); onToast(label + ' failed.'); }
    }, 0);
  }
  /* 0782: single-flight entry point for the slow sketch compile/run action. */
  function runSketchBusy() {
    runBusy('sketch', 'Running sketch', compileAndRunSketch);
  }
  /* 0795: copy with explicit success feedback and a restricted-Clipboard fallback. */  function copyWithFeedback(text, success) {
    return copyTextToClipboard(text).then((res) => {
      if (res.ok) onToast(success || 'Copied.');
      else if (res.method === 'manual') onToast('Clipboard blocked — press Ctrl+C to copy' + (res.text ? ': ' + (res.text.length > 80 ? res.text.slice(0, 77) + '…' : res.text) : ''));
      else onToast('Copy failed.');
      return res;
    });
  }
  /* 0766: promise-based in-app confirmation; resolves false on Escape/backdrop/cancel. */
  function askConfirm(options) {
    return new Promise((resolve) => {
      const request = { ...options, resolve };
      confirmReqRef.current = request;
      setConfirmRequest(request);
    });
  }
  function settleConfirm(ok) {
    const request = confirmReqRef.current;
    confirmReqRef.current = null;
    setConfirmRequest(null);
    if (request) request.resolve(ok);
  }
  function applySnapshot(snap) {
    if (!snap) return false;
    stopSim();
    try { if (!loadCircuitData(snap, 'undo snapshot')) return false; } catch (e) { onToast('Could not restore snapshot.'); return false; }
    // 0008: undo/redo restores layout positions too, so the linked views stay on one revision.
    publishViewLayout(snap.viewLayout || { schPos: {}, pcbPos: {} }, 'undo-layout');
    tick(false); markDirty(); scheduleAutosave(true); setBump((b) => b + 1);
    return true;
  }
  function undo() {
    const snap = historyRef.current.undo(snapshotCircuit());
    lastUndoSnapRef.current = null;
    if (!snap) { onToast('Nothing to undo.'); return; }
    if (applySnapshot(snap)) onToast('Undone.');
  }
  function redo() {
    const snap = historyRef.current.redo(snapshotCircuit());
    lastUndoSnapRef.current = null;
    if (!snap) { onToast('Nothing to redo.'); return; }
    if (applySnapshot(snap)) onToast('Redone.');
  }
  // Keep the latest flush handler without re-subscribing listeners every render (stale-closure safe).
  const flushAutosaveRef = useRef(() => {});
  flushAutosaveRef.current = () => { try { scheduleAutosave(true); } catch (e) { reportCaughtError('Studio', e); /* autosave keeps the buffered snapshot for the next attempt */ } };
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (!autosaveRef.current.dirty) return;
      e.preventDefault();
      e.returnValue = ''; // browser shows its generic "unsaved changes" prompt
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flushAutosaveRef.current(); };
    const onPageHide = () => { flushAutosaveRef.current(); endSession(typeof localStorage !== 'undefined' ? localStorage : null, sessionIdRef.current); };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  /* ---------- nets + solver ---------- */
  function compileAndRunSketch() {
    const ctrl = S.current.instances.find((i) => compDef(i.slug).c.sim.behavior === 'controller');
    if (!ctrl) { onToast('Add a microcontroller (Uno / ESP32 / Pico…) to the canvas first.'); return; }
    S.current._sketchCtx = { inst: ctrl, setFixed2: () => {}, netVolts: () => null, rail: ctrl._rail || ROLE_RAIL[ctrl.slug] || ROLE_RAIL[((compDef(ctrl.slug) || {}).c || {}).familySlug] || 5 };
    const combined = combinedSketch();
    termLog('cmd', '$ schemarick build — check + run (' + ((S.current.files && S.current.mainFile) || 'main.ino') + ')');
    if (combined.missing && combined.missing.length) {
      termLog('err', 'error: Missing project file: ' + combined.missing.join(', '));
      S.current._runner = null; S.current._runnerSrc = undefined; S.current.sketchStopped = true;
      setExecDom(0); stopSim(); setSketchWarn('');
      setSketchErr('Missing project file: ' + combined.missing.join(', ') + ' — add it with “+ File” in the Code tab (quoted #include "..." refers to project files).');
      setRightOpen(true); setRightTab('code');
      onToast('Missing project file — see the Code tab.');
      return;
    }
    let codeWarns = [];
    try { const r = SK.createRunner(combined.code, SIM.sketchApi(S.current, ctrl, studioHooks())); r.compile(); codeWarns = r.warnings ? r.warnings() : []; }
    catch (e) { reportCaughtError('Studio', e); /* Halt coherently: a failed compile must not leave the PREVIOUS sketch running
         under the error banner (was the 'weird' stale-output behavior). */
      S.current._runner = null; S.current._runnerSrc = undefined; S.current.sketchStopped = true;
      setExecDom(0); stopSim(); setSketchWarn('');
      termLog('err', formatDiag('syntax', e, combined.code), e.line || 0);
      try { // caret-style squiggle line under the offending token, from normalized diagnostic spans
        const sq = buildDiagnosticSquiggles(combined.code, [{ line: e.line || 0, message: e.message || String(e) }])[0];
        if (sq && sq.line > 0) {
          const srcLine = combined.code.split(/\r?\n/)[sq.line - 1] || '';
          termLog('err', String(sq.line).padStart(3, ' ') + ' | ' + srcLine);
          termLog('err', '    | ' + ' '.repeat(Math.max(0, sq.startCol - 1)) + '^'.repeat(Math.max(1, sq.endCol - sq.startCol)) + ' ' + sq.message);
        }
      } catch (err) { reportCaughtError('Studio', err); /* diagnostics are best-effort */ }
      setSketchErr((e.line ? 'Line ' + e.line + ': ' : '') + e.message);
      setRightOpen(true); setRightTab('code');
      onToast('Sketch compile error — see the Code tab.');
      return;
    }
    setSketchErr(''); setSketchWarn('');
    try { // merge static lint findings (pinMode/delay/Serial/unknown/unused…) into the same warning log
      const seenW = new Set(codeWarns.map((w) => (w.line || 0) + ':' + w.message));
      (SK.lint(combined.code) || []).forEach((i) => { if (i.kind === 'warn' && !seenW.has((i.line || 0) + ':' + i.message)) codeWarns.push({ line: i.line || 0, col: i.col || 0, message: i.message }); });
    } catch (e) { reportCaughtError('Studio', e); }
    codeWarns.forEach((w) => termLog('warn', 'warning[lint]: ' + w.message + (w.line ? ' (line ' + w.line + ')' : '') + sketchFrame(combined.code, w.line || 0, w.col || 0), w.line || 0));
    termLog('ok', codeWarns.length ? '✓ check passed with ' + codeWarns.length + ' warning(s) — running anyway.' : '✓ check passed — no issues.');
    setSketchWarn(codeWarns.length ? 'Code check: ' + codeWarns[0].message + (codeWarns.length > 1 ? ' (+' + (codeWarns.length - 1) + ' more warning' + (codeWarns.length > 2 ? 's' : '') + ')' : '') + ' — running anyway.' : '');
    ctrl.params.mode = 'sketch'; ctrl.params.sketchSource = combined.code;
    if (Object.keys(S.current.files || {}).length > 1) { ctrl.params.files = Object.assign({}, S.current.files); ctrl.params.mainFile = S.current.mainFile || 'main.ino'; }
    else { delete ctrl.params.files; ctrl.params.mainFile = 'main.ino'; }
    S.current._runner = null; S.current._runnerSrc = undefined; S.current._sketchErrShown = false; S.current._serBuf = ''; S.current._serialIn = ''; S.current.sketchStopped = false; S.current._sketchT0 = S.current.simMs;
    ctrl._pinModes = {}; markDirty();
    try { localStorage.setItem('schemarick:sketch:' + (S.current.presetId || 'custom'), (S.current.files || {})[S.current.mainFile || 'main.ino'] || combined.code); } catch (e) { reportCaughtError('Studio', e); }
    selectInstance(ctrl.id);
    tick(false);
    if (!S.current.running) startSim();
    setBump((b) => b + 1);
    onToast(codeWarns.length ? 'Sketch running with ' + codeWarns.length + ' warning(s) — see the Code tab. · ⌘↵ recompiles.' : 'Sketch running on ' + ctrl.k + ' · ⌘↵ recompiles.');
  }
  const TOUR_STEPS = [
    { title: 'Parts library', text: 'Click or drag a part from the left drawer onto the canvas. Toggle it with the Parts button in the toolbar.' },
    { title: 'Wire & probe', text: 'Click a pin, then another pin to wire them. Hover any pin or wire to read live voltage; drag parts to rearrange.' },
    { title: 'Workbench', text: 'The right pane holds the Code editor, Serial monitor, Scope, Inspect and Debugger. Drag the divider to resize it.' },
    { title: 'Runs & history', text: 'Run or pause from the toolbar, undo with Ctrl+Z, open the File menu for exports, and press ? for shortcuts.' }
  ];
  function endTour() { setTourOpen(false); try { localStorage.setItem('schemarick:tour-done', '1'); } catch (e) { reportCaughtError('Studio', e); } }
  function skipTour() { tourRef.current.skip(); endTour(); }
  function nextTour() { tourRef.current.next(); if (tourRef.current.dismissed) endTour(); else setTourStep(tourRef.current.stepIndex); }
  function saveWorkspaceLayout() {
    layoutStoreRef.current.save({
      name: 'default',
      showCode: rightOpen && rightTab === 'code',
      showInspector: rightOpen && rightTab === 'inspect',
      showTerminal: termOpen,
      splitRatio: rightWidth
    });
    setLayoutSaved(true);
    onToast('Workspace layout saved.');
  }
  function restoreWorkspaceLayout() {
    const l = layoutStoreRef.current.load('default');
    if (!l) { onToast('No saved layout yet.'); return; }
    setRightWidth(l.splitRatio);
    if (l.showCode || l.showInspector) { setRightOpen(true); setRightTab(l.showCode ? 'code' : 'inspect'); }
    else setRightOpen(false);
    setTermOpen(l.showTerminal);
    onToast('Workspace layout restored.');
  }
  /* 0773: one-click escape hatch when panes were collapsed or dragged off-screen. */
  function resetWorkspacePanels() {
    setPartsOpen(true);
    setRightOpen(true);
    setRightTab('inspect');
    setTermOpen(false);
    setRightWidth(384);
    onToast('Default panels restored.');
  }
  function toggleZen() {    const active = zenStateRef.current.toggle();
    setZenActive(active);
    const vis = zenStateRef.current.getVisiblePanels();
    if (!vis.sidebar) {
      zenPrevRef.current = { parts: partsOpen, right: rightOpen, term: termOpen };
      setPartsOpen(false); setRightOpen(false); setTermOpen(false);
    } else {
      setPartsOpen(zenPrevRef.current.parts); setRightOpen(zenPrevRef.current.right); setTermOpen(zenPrevRef.current.term);
    }
    onToast(active ? 'Zen mode on — Esc exits.' : 'Zen mode off.');
  }
  const [recording, setRecording] = useState(false);
  const scopeRecRef = useRef(null);
  async function toggleScopeRecording() {
    if (scopeRecRef.current) { // stop and save
      const rec = scopeRecRef.current;
      scopeRecRef.current = null;
      setRecording(false);
      const blob = await rec.stop();
      if (blob && blob.size > 0) {
        saveBytes('scope-recording.webm', new Uint8Array(await blob.arrayBuffer()));
        onToast('Scope recording saved (webm).');
      } else onToast('Recording produced no frames.');
      return;
    }
    if (!plotRef.current) return;
    const rec = startCanvasWebmRecorder(plotRef.current, 30);
    if (!rec) { onToast('Canvas recording is not supported in this browser.'); return; }
    scopeRecRef.current = rec;
    setRecording(true);
    onToast('Recording the scope — press Rec again to stop.');
  }
  function stopSketch() { // terminal stop line emitted by the paintDynamic watcher (covers manual + auto stops)
    S.current._bpPaused = false; setBpPausedUi(false);
    bpHitRef.current.reset(); bpTimeRef.current = new TimeTravelBuffer(64); setBpTimeInfo({ len: 0, cur: -1 }); setBpHit({ line: 0, count: 0 });
    S.current._runner = null; S.current._runnerSrc = undefined; S.current._serBuf = ''; S.current._serialIn = ''; S.current.sketchStopped = true; setExecDom(0);
    tick(false); setBump((b) => b + 1);
    onToast('Sketch stopped.');
  }

  function tick(advance) {
    const teleT0 = performance.now();
    try { SIM.tick(S.current, advance, studioHooks()); } catch (e) {
      stopSim();
      termLog('err', 'error: Simulation error: ' + (e && e.message ? e.message : e));
      logSerial('⚠ Simulation error: ' + (e && e.message ? e.message : e));
      onToast('Simulation error — see Serial tab.');
      try { paintDynamic(); } catch (e2) { reportCaughtError('Studio', e2); }
    }
    if (advance && S.current.nets) {
      const st = S.current;
      if (!st.chPlot) st.chPlot = { A0: [], A1: [], D9: [], D13: [] };
      if (!st.logicBuf || st.logicBuf.length < 16) st.logicBuf = Array.from({ length: 16 }, () => []);
      const ctrlInst = st.instances.find((ins) => {
        const d = bySlug.get(ins.slug);
        return d && Array.isArray(d.pins) && d.pins.some((p) => p.id === 'D9' || p.id === 'D13' || p.id === 'A0');
      });
      const readPinV = (pinId) => {
        if (!ctrlInst) return 0;
        const ni = st.nets.netOf(ctrlInst.id, pinId);
        const v = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
        return typeof v === 'number' && Number.isFinite(v) ? v : 0;
      };
      const a0Fallback = st.plot.length ? st.plot[st.plot.length - 1] : 0;
      const a0Val = ctrlInst ? readPinV('A0') || a0Fallback : a0Fallback;
      ['A0', 'A1', 'D9', 'D13'].forEach((ch) => {
        const val = ch === 'A0' ? a0Val : readPinV(ch);
        const arr = st.chPlot[ch];
        arr.push(val);
        if (arr.length > 140) arr.shift();
      });
      for (let idx = 0; idx < 16; idx++) {
        const arr = st.logicBuf[idx];
        arr.push(readPinV('D' + idx) > 2.0 ? 1 : 0);
        if (arr.length > 140) arr.shift();
      }
      if (plotRef.current && rightTabRef.current === 'plot') drawPlot(plotRef.current);
    }
    const teleSnap = telemetryHudRef.current.recordFrame(performance.now(), performance.now() - teleT0, S.current.nets ? S.current.nets.list.length : 0);
    if (telemetryElRef.current) telemetryElRef.current.textContent = '⚡ ' + Math.round(teleSnap.fps) + ' fps · ' + teleSnap.tickMs.toFixed(1) + ' ms';
  }
  function logSerial(line) { const h = studioHooks(); SIM.logLine(S.current, line, h); SIM.flushSerial(S.current, h); } // out-of-tick callers flush immediately; in-tick logs coalesce per tick
  function studioHooks() {
    return {
      paint: () => paintDynamic(),
      onLog: (text) => {
        const el = serialRef.current;
        if (el) {
          el.textContent = text ? serialDisplayText(text) : '— waiting for output —';
          if (S.current.autoscroll !== false && serialStickRef.current) el.scrollTop = el.scrollHeight; // stick-to-bottom: reading history must not be yanked away
        }
      },
      onExecLine: (line) => setExecDom(line || 0),
      onBreakpoint: (line) => {
        const st = S.current;
        const vars = (st._runner && st._runner.vars) ? st._runner.vars() : {};
        bpHitRef.current.hit('L' + line);
        const count = bpHitRef.current.get('L' + line);
        const condRaw = String(bpCondRef.current[line] || '').trim();
        if (/^log\b/.test(condRaw)) { // logpoint: print interpolated values, never pause
          termLog('info', '◆ Logpoint L' + line + ': ' + formatLogpoint(condRaw.replace(/^log\s*/, ''), vars));
          st._bpPaused = false; st._bpSuppress = line;
          return;
        }
        const hitTarget = /^hit\s+(\d+)$/i.exec(condRaw);
        if (hitTarget && count !== Math.max(1, parseInt(hitTarget[1], 10))) { st._bpPaused = false; st._bpSuppress = line; return; }
        if (condRaw && !hitTarget && !evaluateBreakpointCondition(condRaw, vars)) { st._bpPaused = false; st._bpSuppress = line; return; }
        bpTimeRef.current.push({ line, vars, at: Date.now() });
        setBpTimeInfo((tt) => { const len = Math.min(64, tt.len + 1); return { len, cur: len - 1 }; });
        setBpVars(vars); setBpHit({ line, count }); setBpCond(bpCondRef.current[line] || '');
        try { // snapshot controller pin voltages/modes for breakpoint inspection
          const ctrlInst = st.instances.find((ins) => { const d = bySlug.get(ins.slug); return d && d.sim && d.sim.behavior === 'controller'; });
          if (ctrlInst && st.nets) {
            const def = bySlug.get(ctrlInst.slug);
            const pinV = {}; const modeMap = { 0: 'INPUT', 1: 'OUTPUT', 2: 'INPUT_PULLUP' };
            (def.pins || []).forEach((p) => {
              const ni = st.nets.netOf(ctrlInst.id, p.id);
              const volt = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
              pinV[p.id] = typeof volt === 'number' && isFinite(volt) ? volt : null;
            });
            const modes = {};
            Object.entries(ctrlInst._pinModes || {}).forEach(([k, m]) => { modes[k] = modeMap[m] || String(m); });
            setBpPins(snapshotPinStates(pinV, modes).slice(0, 24));
          }
        } catch (e) { setBpPins([]); }
        setBpPausedUi(true);
        termLog('info', '■ Breakpoint hit at line ' + line + ' (hit ' + count + '×) — press Resume (top bar) or type continue in the terminal.');
      },
      onSketchError: (m) => { setSketchErr(m); onToast('Sketch error — see the Code tab.'); }, // terminal line written by the paintDynamic watcher (single source, deduped)
      evaluateTutor: () => { try { evaluateTutor(); } catch (e) { reportCaughtError('Studio', e); } }
    };
  }
  function wireColor(volts, isShort) {
    if (isShort) return '#FF453A';
    if (volts == null) return '#FF6961';
    if (volts === 0) return '#8A8F98';
    if (volts >= 4.2) return '#FF9F0A';
    if (volts >= 2.8) return '#409CFF';
    if (volts > 0.3) return '#30D158';
    return '#A7ADB8';
  }
  /* Wire design: orthogonal routing with 45° chamfered bends (PCB-style) instead of sharp
     square elbows. Point lists are built first, corners chamfered (only near-90° corners,
     radius capped by adjacent segment lengths), then serialized. All callers (live wires,
     pending preview) get the same treatment. */
  function chamferWirePts(pts) {
    const clean = [];
    for (const p of pts || []) { const l = clean[clean.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.5) clean.push([p[0], p[1]]); }
    if (clean.length < 3) return clean;
    const out = [clean[0]];
    for (let i = 1; i < clean.length - 1; i++) {
      const [px, py] = clean[i - 1], [cx, cy] = clean[i], [nx, ny] = clean[i + 1];
      const d1 = Math.hypot(cx - px, cy - py), d2 = Math.hypot(nx - cx, ny - cy);
      if (d1 < 1 || d2 < 1) { out.push([cx, cy]); continue; }
      const u1 = [(cx - px) / d1, (cy - py) / d1], u2 = [(nx - cx) / d2, (ny - cy) / d2];
      if (Math.abs(u1[0] * u2[0] + u1[1] * u2[1]) > 0.35) { out.push([cx, cy]); continue; } // straight-through or shallow joint: keep the point
      const r = Math.min(11, d1 * 0.42, d2 * 0.42);
      if (r < 2) { out.push([cx, cy]); continue; }
      out.push([cx - u1[0] * r, cy - u1[1] * r], [cx + u2[0] * r, cy + u2[1] * r]);
    }
    out.push(clean[clean.length - 1]);
    return out;
  }
  function ptsToD(pts) {
    if (!pts || !pts.length) return '';
    return 'M ' + pts.map((p) => (Math.round(p[0] * 10) / 10) + ' ' + (Math.round(p[1] * 10) / 10)).join(' L ');
  }
  function manhattanPts(x1, y1, x2, y2, wi = 0) {
    if (Math.abs(x1 - x2) < 4) return [[x1, y1], [x1, y2]];
    if (Math.abs(y1 - y2) < 4) return [[x1, y1], [x2, y1]];
    const baseMx = Math.round((x1 + x2) / 2 / 10) * 10;
    const lane = ((wi % 5) - 2) * 6;
    const mx = Math.abs(x2 - x1) > 48 ? Math.round((baseMx + lane) / 2) * 2 : baseMx;
    return [[x1, y1], [mx, y1], [mx, y2], [x2, y2]];
  }
  function manhattan(x1, y1, x2, y2, wi = 0) {
    return ptsToD(chamferWirePts(manhattanPts(x1, y1, x2, y2, wi)));
  }
  function orthoPoints(pts, startDir = null) {
    if (!pts || pts.length < 2) return { d: '', lastDir: startDir, pts: [] };
    const out = [[pts[0][0], pts[0][1]]];
    let lastDir = startDir;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
      if (dx < 2 && dy < 2) continue;
      if (dx < 2) { out.push([x0, y1]); lastDir = 'V'; }
      else if (dy < 2) { out.push([x1, y0]); lastDir = 'H'; }
      else if (lastDir === 'H') { out.push([x0, y1], [x1, y1]); lastDir = 'H'; }
      else if (lastDir === 'V') { out.push([x1, y0], [x1, y1]); lastDir = 'V'; }
      else if (dx >= dy) { out.push([x1, y0], [x1, y1]); lastDir = 'V'; }
      else { out.push([x0, y1], [x1, y1]); lastDir = 'H'; }
    }
    return { d: ptsToD(chamferWirePts(out)), lastDir, pts: out };
  }
  function wirePath(pa, pb, waypoints, wi = 0, style = 'ortho') {
    if (style === 'straight') {
      const pts = waypoints && waypoints.length ? [pa, ...waypoints, pb] : [pa, pb];
      return ptsToD(pts);
    }
    if (style === 'curved') {
      const pts = waypoints && waypoints.length ? [pa, ...waypoints, pb] : [pa, pb];
      if (pts.length === 2) {
        const [x1, y1] = pa, [x2, y2] = pb;
        const dx = x2 - x1, dy = y2 - y1;
        const sag = Math.min(46, Math.max(18, Math.hypot(dx, dy) * 0.24)) * (wi % 2 === 0 ? 1 : -1);
        const c1x = Math.round((x1 + dx * 0.3) * 10) / 10;
        const c1y = Math.round((y1 + dy * 0.15 + sag) * 10) / 10;
        const c2x = Math.round((x1 + dx * 0.7) * 10) / 10;
        const c2y = Math.round((y1 + dy * 0.85 + sag) * 10) / 10;
        return `M ${Math.round(x1 * 10) / 10} ${Math.round(y1 * 10) / 10} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${Math.round(x2 * 10) / 10} ${Math.round(y2 * 10) / 10}`;
      }
      let d = `M ${Math.round(pts[0][0] * 10) / 10} ${Math.round(pts[0][1] * 10) / 10}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = Math.round(((pts[i][0] + pts[i + 1][0]) / 2) * 10) / 10;
        const my = Math.round(((pts[i][1] + pts[i + 1][1]) / 2) * 10) / 10;
        d += ` Q ${Math.round(pts[i][0] * 10) / 10} ${Math.round(pts[i][1] * 10) / 10}, ${mx} ${my}`;
      }
      const last = pts[pts.length - 1];
      return d + ` L ${Math.round(last[0] * 10) / 10} ${Math.round(last[1] * 10) / 10}`;
    }
    if (style === 'angled') {
      if (waypoints && waypoints.length) return ptsToD([pa, ...waypoints, pb]);
      const [x1, y1] = pa, [x2, y2] = pb;
      const dx = x2 - x1, dy = y2 - y1;
      const adx = Math.abs(dx), ady = Math.abs(dy);
      if (adx < 4 || ady < 4) return ptsToD([pa, pb]);
      const diag = Math.min(adx, ady);
      const mid = adx >= ady ? [x1 + Math.sign(dx) * diag, y2] : [x2, y1 + Math.sign(dy) * diag];
      return ptsToD([pa, mid, pb]);
    }
    if (!waypoints || !waypoints.length) return manhattan(pa[0], pa[1], pb[0], pb[1], wi);
    return orthoPoints([pa, ...waypoints, pb]).d;
  }
  function snapCheckpoint(rawPt, anchorA, anchorB) {
    const snap = S.current.snap;
    let x = snap ? Math.round(rawPt[0] / 10) * 10 : Math.round(rawPt[0]);
    let y = snap ? Math.round(rawPt[1] / 10) * 10 : Math.round(rawPt[1]);
    let alignedX = null, alignedY = null;
    const anchors = [anchorA, anchorB].filter(Boolean);
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      if (alignedX == null && Math.abs(rawPt[0] - a[0]) <= 12) { x = Math.round(a[0]); alignedX = a; }
      if (alignedY == null && Math.abs(rawPt[1] - a[1]) <= 12) { y = Math.round(a[1]); alignedY = a; }
    }
    return { pt: [L.clamp(x, WORLD_MIN_X, WORLD_MAX_X), L.clamp(y, WORLD_MIN_Y, WORLD_MAX_Y)], alignedX, alignedY };
  }
  function paintWires() {
    const svg = svgRef.current; if (!svg) return;
    const layers = studioLayers(svg);
    const layer = layers.wires; if (!layer) return;
    const hitLayer = layers.wiresHit; // hit targets stay UNDER components; visual wires render OVER them
    const uiLayer = layers.wireUi;
    const st = viewState(); const nets = st.nets;
    const activeNet = st.selWire != null && st.wires[st.selWire] && nets
      ? nets.netOf(st.wires[st.selWire].a.inst, st.wires[st.selWire].a.pin)
      : (st.pendingPin && nets ? nets.netOf(st.pendingPin.inst, st.pendingPin.pin)
        : (st.pendingFree && nets && st.wires[st.pendingFree.wi] ? nets.netOf(st.wires[st.pendingFree.wi][st.pendingFree.end].inst, st.wires[st.pendingFree.wi][st.pendingFree.end].pin) : -1));
    // PERF: numeric fingerprint (no giant join strings per tick); includes inst SCALE — the old
    // string sig omitted it, so resized parts left stale wire endpoints after a resize.
    let wh = 5381;
    wh = mixNum(wh, st.instances.length); wh = mixNum(wh, st.wires.length);
    wh = mixNum(wh, Math.round(worldPerPx() * 50)); // zoom: loose-end hit targets are screen-sized, so handles must repaint on zoom
    for (const i of st.instances) { wh = mixNum(wh, parseInt(String(i.id).slice(1), 10) || 0); wh = hashStr(i.slug, wh); wh = mixNum(wh, Math.round(i.x * 4)); wh = mixNum(wh, Math.round(i.y * 4)); wh = mixNum(wh, i.rot || 0); wh = mixNum(wh, Math.round(instScale(i) * 100)); }
    for (const w of st.wires) {
      wh = mixNum(wh, parseInt(String(w.a.inst).slice(1), 10) || 0); wh = hashStr(w.a.pin, wh);
      wh = mixNum(wh, parseInt(String(w.b.inst).slice(1), 10) || 0); wh = hashStr(w.b.pin, wh);
      if (!w.a.inst) { wh = mixNum(wh, Math.round(w.a.x || 0)); wh = mixNum(wh, Math.round(w.a.y || 0)); }
      if (!w.b.inst) { wh = mixNum(wh, Math.round(w.b.x || 0)); wh = mixNum(wh, Math.round(w.b.y || 0)); }
      wh = hashStr(w.color || '', wh);
      wh = hashStr((w.style || 'ortho') + ':' + (w.pattern || 'solid') + ':' + (w.width || 3.2), wh);
      if (w.waypoints) { wh = mixNum(wh, w.waypoints.length); for (const p of w.waypoints) { wh = mixNum(wh, Math.round(p[0])); wh = mixNum(wh, Math.round(p[1])); } }
      const ni2 = nets ? nets.netOf(w.a.inst, w.a.pin) : -1; const vv = ni2 >= 0 && nets.list[ni2] ? nets.list[ni2].volts : null;
      wh = mixNum(wh, vv != null && vv > 0.3 && st.running ? 7 : 0);
    }
    let pendHash = 0;
    if (st.pendingWaypoints) for (const p of st.pendingWaypoints) { pendHash = mixNum(pendHash, Math.round(p[0])); pendHash = mixNum(pendHash, Math.round(p[1])); }
    const wireSig = (st.running ? 1 : 0) + '|' + (st.selWire == null ? '' : st.selWire) + '|' + activeNet + '|' +
      (st.pendingPin ? st.pendingPin.inst + ':' + st.pendingPin.pin : '') + '|' + (st.pendingFree ? 'F' + st.pendingFree.wi + st.pendingFree.end : '') + '|' + (((st.pendingPin || st.pendingFree) && st.mouseXY) ? st.mouseXY.join(',') : '') + '|' + // mouse only matters for pending preview (was poisoning sig on every move)
      pendHash + '|' + (activeWireColorRef.current || '') + '|' + (activeWireStyleRef.current || '') + '|' + (activeWirePatternRef.current || '') + '|' + (activeWireWidthRef.current || 3.2) + '|' + wh;
    if (layer._sig === wireSig && (layer._lastHtml != null || layer._wireNodes)) return;
    layer._sig = wireSig;
    let uiHtml = '';
    const freeHitR = Math.max(15, Math.round(26 / worldPerPx())); // tappable loose-end targets on mobile (world units shrink at fit-view zoom)
    // Per-wire fragments cached on reused <g> nodes (perf step 2): a drag/repaint only re-parses the
    // subtrees whose fragment actually changed, instead of rebuilding every wire node every frame.
    const frags = st.wires.map((w, wi) => {
      const a = w.a.inst ? instById(w.a.inst) : null;
      const pa = epPosOf(w.a), pb = epPosOf(w.b); // free ends (part deleted) sit at fixed world points
      const ni = (a && nets) ? nets.netOf(w.a.inst, w.a.pin) : -1;
      const volts = ni >= 0 && nets.list[ni] ? nets.list[ni].volts : null;
      const wps = w.waypoints && w.waypoints.length ? w.waypoints : null;
      const wStyle = w.style || 'ortho';
      const wPattern = w.pattern || 'solid';
      const wWidth = Number(w.width) || 3.2;
      const d = wirePath(pa, pb, wps, wi, wStyle);
      const col = w.color || '#30D158';
      const isSel = st.selWire === wi;
      const sameNet = activeNet >= 0 && ni === activeNet;
      const flow = (volts != null && volts > 0.3 && st.running) ? `<path class="wire-flow" d="${d}"/>` : '';
      let cpStatic = '';
      if (wps) {
        if (isSel) {
          wps.forEach((pt, ci) => {
            uiHtml += `<g class="wire-cp-handle" data-cp-wire="${wi}" data-cp-idx="${ci}">` +
              `<circle class="wire-cp-hit" cx="${pt[0]}" cy="${pt[1]}" r="12" fill="transparent"/>` +
              `<circle class="wire-cp-halo" cx="${pt[0]}" cy="${pt[1]}" r="8.2" fill="${col}"/>` +
              `<circle class="wire-cp-ring" cx="${pt[0]}" cy="${pt[1]}" r="4.8" stroke="${col}"/>` +
              `<circle class="wire-cp-core" cx="${pt[0]}" cy="${pt[1]}" r="1.9" fill="${col}"/>` +
              `</g>`;
          });
        } else {
          wps.forEach((pt) => {
            cpStatic += `<circle class="wire-cp-dot" cx="${pt[0]}" cy="${pt[1]}" r="2.6" fill="${col}" pointer-events="none"/>`;
          });
        }
      }
      // Loose (free) ends get draggable reconnect handles in the UI layer.
      [['a', w.a, pa], ['b', w.b, pb]].forEach(([endKey, ep, pp]) => {
        if (ep && !ep.inst) {
          const isPend = st.pendingFree && st.pendingFree.wi === wi && st.pendingFree.end === endKey;
          const isDrag = freeDragRef.current && freeDragRef.current.wi === wi && freeDragRef.current.end === endKey;
          uiHtml += `<g class="wire-free-end${isPend ? ' pending' : ''}" data-free-wire="${wi}" data-free-end="${endKey}">` +
            `<circle class="wire-free-hit" cx="${pp[0]}" cy="${pp[1]}" r="${freeHitR}"/>` +
            `<circle class="wire-free-ring" cx="${pp[0]}" cy="${pp[1]}" r="${isDrag || isPend ? 8.4 : 6.8}" fill="${isDrag || isPend ? col : '#17181C'}" stroke="${col}"/>` +
            `<circle class="wire-free-core" cx="${pp[0]}" cy="${pp[1]}" r="2.2" fill="${col}" pointer-events="none"/>` +
            `<title>Loose wire end — drag onto a pin (or click, then click a pin) to reconnect</title>` +
            `</g>`;
        }
      });
      const hitAl = 'Wire ' + epRefOf(w.a) + ' to ' + epRefOf(w.b);
      const hitFrag = `<path class="wire-hit" data-wire="${wi}" d="${d}" stroke="transparent" stroke-width="20" fill="none" pointer-events="stroke" tabindex="0" role="button" aria-label="Wire ${esc(epRefOf(w.a))} to ${esc(epRefOf(w.b))}"/>`;
      const caseW = (wWidth + 2.2).toFixed(1);
      const dashAttr = wPattern === 'dashed' ? ' stroke-dasharray="8 5"' : '';
      const glowAttr = wPattern === 'glow' ? ` style="filter:drop-shadow(0 0 4px ${col})"` : '';
      const stripeOverlay = wPattern === 'striped'
        ? `<path d="${d}" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="${Math.max(1.4, wWidth * 0.55).toFixed(1)}" stroke-dasharray="5 6" stroke-linecap="butt" pointer-events="none"/>`
        : '';
      const termR = Math.max(2.6, Math.min(4.6, wWidth * 0.98)).toFixed(1);
      const frag = `<path class="wire-case${isSel ? ' sel' : ''}${sameNet ? ' net-hi' : ''}" d="${d}" stroke-width="${caseW}" pointer-events="none"/>` +
        `<path class="wire${isSel ? ' sel' : ''}${sameNet ? ' net-hi' : ''}" data-wire="${wi}" d="${d}" stroke="${col}" stroke-width="${wWidth}"${dashAttr}${glowAttr}/>` +
        stripeOverlay +
        `<path class="wire-sheen" d="${d}" pointer-events="none"/>` +
        `<circle class="wire-term" cx="${pa[0]}" cy="${pa[1]}" r="${termR}" fill="${col}" pointer-events="none"/>` +
        `<circle class="wire-term" cx="${pb[0]}" cy="${pb[1]}" r="${termR}" fill="${col}" pointer-events="none"/>` + cpStatic + flow;
      return { frag: frag, hitD: d, hitAl: hitAl, hitFrag: hitFrag };
    });
    let dotsHtml = '';
    st.wires.forEach((w) => {
      const col = w.color || '#30D158';
      [w.a, w.b].forEach((ep) => {
        const inst2 = instById(ep.inst);
        if (inst2 && isBreadboardSlug(inst2.slug) && (L.bbParseHole(ep.pin) || L.bbLegacyPin(ep.pin))) {
          const pp = pinPosOf(inst2, ep.pin);
          dotsHtml += `<circle cx="${pp[0]}" cy="${pp[1]}" r="4.4" fill="#17181C" stroke="${col}" stroke-width="2.1" pointer-events="none"/>`;
        }
      });
    });
    const holesLayer = svg.querySelector('#holes-layer');
    if (holesLayer && holesLayer._lastHtml !== dotsHtml) { setSvgMarkup(holesLayer, dotsHtml); holesLayer._lastHtml = dotsHtml; }
    let pfrag = ''; // pending-preview fragment in its own reused <g> (fast path: mouse moves only rewrite this subtree)
    if (st.pendingPin) {
      const inst = instById(st.pendingPin.inst);
      if (inst) {
        const p0 = pinPosOf(inst, st.pendingPin.pin);
        const wps = st.pendingWaypoints || [];
        const pCol = activeWireColorRef.current || '#30D158';
        let lastDir = null;
        if (wps.length) {
          const locked = orthoPoints([p0, ...wps]);
          lastDir = locked.lastDir;
          pfrag += `<path class="wire-case" d="${locked.d}" pointer-events="none"/>` +
            `<path class="wire" d="${locked.d}" stroke="${pCol}" pointer-events="none"/>` +
            `<path class="wire-sheen" d="${locked.d}" pointer-events="none"/>` +
            `<circle class="wire-term" cx="${p0[0]}" cy="${p0[1]}" r="3.4" fill="${pCol}" pointer-events="none"/>`;
          wps.forEach((pt, idx) => {
            const isLast = idx === wps.length - 1;
            uiHtml += `<g class="wire-cp-live${isLast ? ' last' : ''}" pointer-events="none">` +
              `<circle class="wire-cp-live-halo" cx="${pt[0]}" cy="${pt[1]}" r="${isLast ? 10.5 : 8}" fill="${pCol}"/>` +
              `<circle class="wire-cp-ring" cx="${pt[0]}" cy="${pt[1]}" r="${isLast ? 5.2 : 4.4}" stroke="${pCol}"/>` +
              `<circle cx="${pt[0]}" cy="${pt[1]}" r="2.1" fill="${pCol}"/>` +
              `</g>`;
          });
        }
        if (st.mouseXY) {
          const anchor = wps.length ? wps[wps.length - 1] : p0;
          const snapped = snapCheckpoint(st.mouseXY, anchor);
          const [mx, my] = snapped.pt;
          const dPrev = wps.length ? orthoPoints([anchor, [mx, my]], lastDir).d : manhattan(p0[0], p0[1], mx, my, st.wires.length);
          if (snapped.alignedX) uiHtml += `<line class="wire-align-guide" x1="${mx}" y1="${snapped.alignedX[1]}" x2="${mx}" y2="${my}" stroke="${pCol}" pointer-events="none"/>`;
          if (snapped.alignedY) uiHtml += `<line class="wire-align-guide" x1="${snapped.alignedY[0]}" y1="${my}" x2="${mx}" y2="${my}" stroke="${pCol}" pointer-events="none"/>`;
          uiHtml += `<path class="wire-case" d="${dPrev}" opacity="0.58" pointer-events="none"/>` +
            `<path d="${dPrev}" stroke="${pCol}" stroke-width="2.7" fill="none" stroke-dasharray="6 4" stroke-linejoin="miter" pointer-events="none"/>` +
            `<circle cx="${mx}" cy="${my}" r="7.5" fill="${pCol}" opacity="0.2" pointer-events="none"/>` +
            `<circle cx="${mx}" cy="${my}" r="4.2" fill="${pCol}" stroke="#fff" stroke-width="1.4" pointer-events="none"/>`;
        }
      }
    }
    if (st.pendingFree && !st.pendingPin && st.mouseXY && st.wires[st.pendingFree.wi]) {
      const fw = st.wires[st.pendingFree.wi];
      const fep = fw[st.pendingFree.end];
      if (fep && !fep.inst) {
        const anchor = epPosOf(fep);
        const pCol = fw.color || '#30D158';
        const dPrev = manhattan(anchor[0], anchor[1], st.mouseXY[0], st.mouseXY[1], st.wires.length);
        pfrag = `<path class="wire-case" d="${dPrev}" opacity="0.58" pointer-events="none"/>` +
          `<path d="${dPrev}" stroke="${pCol}" stroke-width="2.7" fill="none" stroke-dasharray="6 4" stroke-linejoin="miter" pointer-events="none"/>` +
          `<circle cx="${anchor[0]}" cy="${anchor[1]}" r="7.5" fill="${pCol}" opacity="0.2" pointer-events="none"/>`;
      }
    }
    // Node reuse: per-wire <g> subtrees + attribute-only hit-path updates; only changed fragments re-parse.
    const SVGNS = 'http://www.w3.org/2000/svg';
    if (hitLayer) {
      if (!layer._wireNodes) { layer._wireNodes = new Map(); layer._hitNodes = new Map(); }
      frags.forEach((fr, wi) => {
        let rec = layer._wireNodes.get(wi);
        if (!rec) { const g2 = document.createElementNS(SVGNS, 'g'); rec = { el: g2, frag: null }; layer._wireNodes.set(wi, rec); layer.appendChild(g2); }
        if (rec.frag !== fr.frag) { setSvgMarkup(rec.el, fr.frag); rec.frag = fr.frag; }
        let hr = layer._hitNodes.get(wi);
        if (!hr) {
          const hp = document.createElementNS(SVGNS, 'path');
          hp.setAttribute('class', 'wire-hit'); hp.setAttribute('stroke', 'transparent'); hp.setAttribute('stroke-width', '20'); hp.setAttribute('fill', 'none'); hp.setAttribute('pointer-events', 'stroke'); hp.setAttribute('tabindex', '0'); hp.setAttribute('role', 'button');
          hr = { el: hp, d: null, al: null }; layer._hitNodes.set(wi, hr); hitLayer.appendChild(hr.el);
        }
        if (hr.d !== fr.hitD) { hr.el.setAttribute('d', fr.hitD); hr.d = fr.hitD; }
        if (hr.al !== fr.hitAl) { hr.el.setAttribute('aria-label', fr.hitAl); hr.el.setAttribute('data-wire', wi); hr.al = fr.hitAl; }
      });
      layer._wireNodes.forEach((rec, wi) => { if (wi >= frags.length) { rec.el.remove(); layer._wireNodes.delete(wi); } });
      layer._hitNodes.forEach((hr, wi) => { if (wi >= frags.length) { hr.el.remove(); layer._hitNodes.delete(wi); } });
      if (st.pendingPin || st.pendingFree) {
        if (!layer._pendEl) { const pg = document.createElementNS(SVGNS, 'g'); pg.setAttribute('class', 'wire-pending'); layer._pendEl = pg; }
        layer.appendChild(layer._pendEl); // keep preview on top of committed wires
        if (layer._pendEl._frag !== pfrag) { setSvgMarkup(layer._pendEl, pfrag); layer._pendEl._frag = pfrag; }
      } else if (layer._pendEl) { layer._pendEl.remove(); layer._pendEl = null; }
      layer._lastHtml = 'reused'; // sig-guard sentinel for the node-reuse path (fallback path compares real strings)
    } else {
      const html = frags.map((f) => f.hitFrag || '').join('') + frags.map((f) => f.frag).join('') + pfrag;
      if (layer._lastHtml !== html) { setSvgMarkup(layer, html); layer._lastHtml = html; }
    }
    if (uiLayer && uiLayer._lastHtml !== uiHtml) { setSvgMarkup(uiLayer, uiHtml); uiLayer._lastHtml = uiHtml; }
  }

  /* HUD pill text for a part — mirrors the compVisual hud chain below (keep in sync).
     mutateAnimated uses this to update the pill in place on sim-state changes, so
     readouts (servo degrees, fan %, sensor cm…) track live without a click/rebuild. */
  function hudTextFor(inst) {
    const def = compDef(inst.slug), beh = def.c.sim.behavior;
    let hud = '';
    if (inst.state.danger) hud = '⚠ DANGER'; else if (beh === 'controller') hud = `mode: ${inst.params.mode || 'blink'}`;
    else if (beh === 'sensor-env') hud = inst.state.tempC == null ? 'no power' : `${(+inst.state.tempC).toFixed(1)}°C${inst.state.humidity != null ? ' ' + Math.round(inst.state.humidity) + '%' : ''}${inst.params.pressureHPa != null && inst.state.tempC != null ? ' ' + Math.round(inst.params.pressureHPa) + 'hPa' : ''}${inst.params.co2Ppm != null ? ' · ' + Math.round(inst.params.co2Ppm) + 'ppm' : ''}${inst.state.parasitic ? ' (parasitic)' : ''}`;
    else if (beh === 'sensor-distance') { const cm = inst.state.cm; const isToF = /vl53|tfmini|lidar/i.test(inst.slug); hud = cm == null ? (isToF ? 'no return' : 'no echo') : `${Math.round(cm)} cm${/tfmini/i.test(inst.slug) && inst.params.strengthPct != null ? ` · ${inst.params.strengthPct}%` : ''}`; }
    else if (beh === 'hx711') hud = inst.state.kg == null ? 'no power' : `${(+inst.state.kg).toFixed(2)} kg`;
    else if (beh === 'acs712') hud = inst.state.amps == null ? 'no power' : `${(+inst.state.amps).toFixed(1)} A`;
    else if (beh === 'ina226') hud = inst.state.busV == null ? 'no power' : `BUS ${(+inst.state.busV).toFixed(1)}V`;
    else if (beh === 'sensor-analog') hud = !inst.state.analogOn ? 'no power' : (inst.state.lux != null ? `${Math.round(inst.state.lux)} lx` : inst.state.gasPpm != null ? `${Math.round(inst.state.gasPpm)} ppm` : 'live');
    else if (beh === 'sensor-color') hud = inst.state.red == null ? 'no power' : `R${Math.round(inst.state.red)} G${Math.round(inst.state.green)} B${Math.round(inst.state.blue)} · ${Math.round(inst.state.clearLux || 0)}lx`;
    else if (beh === 'sensor-pulseox') hud = !inst.state.powered ? 'no power' : (inst.state.finger > 0.5 ? `${Math.round(inst.state.bpm || 0)} bpm · SpO2 ${Math.round(inst.state.spo2 || 0)}%` : 'no finger');
    else if (beh === 'sensor-air') hud = !inst.state.powered ? 'no power' : (inst.state.lux != null ? `${Math.round(inst.state.lux)} lx` : inst.state.pm25 != null ? `PM2.5 ${Math.round(inst.state.pm25)} µg/m³` : inst.state.tvocPpb != null ? `${Math.round(inst.state.co2Ppm || 0)}ppm eCO2 · ${Math.round(inst.state.tvocPpb)}ppb` : inst.state.co2Ppm != null ? `${Math.round(inst.state.co2Ppm)} ppm` : 'live');
    else if (beh === 'sensor-imu') hud = inst.state.tiltDeg == null ? 'no power' : `tilt ${Math.round(inst.state.tiltDeg)}° · ${Math.round(inst.state.spinDps || 0)}°/s`;
    else if (beh === 'sensor-power') hud = inst.state.busV == null ? 'no power' : `${(+inst.state.busV).toFixed(1)}V · ${(+inst.state.loadA || 0).toFixed(2)}A`;
    else if (beh === 'bluetooth') hud = inst.state.connected == null ? 'no power' : (inst.state.connected > 0.5 ? `SPP ${inst.state.baud || 9600}` : 'not connected');
    else if (beh === 'usb-uart') hud = inst.state.connected == null ? 'no power' : (inst.state.connected > 0.5 ? `bridge ${inst.state.baud || 115200}` : 'unplugged');
    else if (beh === 'charger') hud = inst.state.cellPct == null ? 'no power' : `cell ${Math.round(inst.state.cellPct)}%${inst.state.charging ? ' · charging' : ''}`;
    else if (beh === 'lora') hud = inst.state.sf == null ? 'no power' : `SF${inst.state.sf} · ${inst.state.txDbm}dBm · RSSI ${inst.state.rssi}`;
    else if (beh === 'gsm') hud = inst.state.registered == null ? 'no power' : (inst.state.registered > 0.5 ? `registered · CSQ ${inst.state.csq}` : 'not registered');
    else if (beh === 'ethernet') hud = inst.state.linkUp == null ? 'no power' : (inst.state.linkUp > 0.5 ? `link ${Math.round(inst.state.throughputMbps || 0)} Mb/s` : 'no link');
    else if (beh === 'sdcard') hud = inst.state.inserted == null ? 'no power' : (inst.state.inserted > 0.5 ? `SD ${Math.round(inst.state.usedPct || 0)}% used` : 'no card');
    else if (beh === 'sensor-motion') hud = inst.state.powered ? (((inst.params.motion != null ? inst.params.motion : (inst.params.vibration || 0)) > 0.5) ? 'MOTION' : 'IDLE') : 'no power';
    else if (beh === 'relay') hud = inst.state.powered === false ? 'no power' : (inst.state.on2 != null || inst.state.on3 != null || inst.state.on4 != null
      ? [1, 2, 3, 4].filter((i) => inst.state['on' + i] != null).map((i) => `CH${i}:${inst.state['on' + i] ? 'CLOSED' : 'OPEN'}`).join(' ')
      : (inst.state.on ? 'NO CLOSED' : 'OPEN'));
    else if (beh === 'buzzer') hud = inst.state.on ? '♪ ON' : '';
    else if (beh === 'servo') hud = inst.state.powered === false ? 'no power' : (inst.state.angle == null ? 'no signal' : Math.round(inst.state.angle) + '°');
    else if (beh === 'piezo') hud = inst.state.v == null ? 'open' : inst.state.v.toFixed(1) + 'V';
    else if (beh === 'gps') hud = inst.state.powered ? `${Math.round(inst.params.sats || 0)} sats` : 'no power';
    else if (beh === 'ne555' && inst.state.freq) hud = `${inst.state.freq.toFixed(2)} Hz`;
    else if (beh === 'opamp') { const f2 = (v) => v == null ? '—' : v.toFixed(1) + 'V'; hud = `A:${f2(inst.state.out1)} B:${f2(inst.state.out2)}`; }
    else if (beh === 'comparator') hud = `O1:${inst.state.on1 ? '▼' : '—'} O2:${inst.state.on2 ? '▼' : '—'}`;
    else if (beh === 'shunt-regulator') hud = `K ${inst.state.vk == null ? 'flt' : inst.state.vk.toFixed(2) + 'V'}`;
    else if (inst.slug === 'lm7805' || inst.slug === 'ams1117-33-module') hud = inst.state.outV == null ? 'in: flt' : `out ${inst.state.outV.toFixed(1)}V`;
    else if (beh === 'buck' || beh === 'boost') hud = inst.state.vin == null ? 'in: flt' : (!inst.state.powered ? `${(+inst.state.vin).toFixed(1)}V · standby` : `${(+inst.state.vin).toFixed(1)}→${(+inst.state.vout).toFixed(1)}V`);
    else if (beh === 'motor') hud = inst.state.out1V == null ? 'driver: flt' : `OUT1 ${inst.state.out1V.toFixed(1)}V`;
    else if (beh === 'a4988') hud = !inst.state.powered ? (inst.state.disabled ? 'outputs off' : (inst.state.vmLow ? 'VMOT < 7.5V' : 'no power')) : `${Math.round(inst.state.angle || 0)}° · ${inst.state.micro || 1}× micro`;
    else if (beh === 'shift' || beh === 'shift-in') hud = 'pattern ' + (inst.state.pattern != null ? String(inst.state.pattern) : 'flt');
    else if (beh === 'battery') hud = inst.state.v != null ? `${inst.state.pct}% · ${inst.state.v.toFixed(1)}V` : '';
    else if (beh === 'thermistor') hud = `${inst.params.tempC || 25}°C`;
    else if (beh === 'potentiometer') hud = `${Math.round(inst.params.wiper || 50)}%`;
    else if (beh === 'led') hud = (inst.state.brightness || 0) > 0.05 ? `${Math.round((inst.state.brightness || 0) * 100)}%` : '';
    else if (beh === 'ws2812') hud = !inst.state.powered ? 'no power' : (!inst.state.hasData ? 'no DIN signal' : `${Math.round((inst.state.bright || 0) * 100)}% · hue ${Math.round(inst.state.hue || 0)}`);
    else if (beh === 'multimeter') hud = inst.state.mode === 'OFF' ? 'OFF' : (inst.state.reading == null ? 'OL' : `${(+inst.state.reading).toFixed(2)}V${inst.state.mode === 'diode' ? ' ▶|' : ''}`);
    else if (beh === 'dso138') hud = !inst.state.powered ? 'no power' : (inst.state.vin == null ? 'IN flt' : `IN ${(+inst.state.vin).toFixed(2)}V${inst.state.vpp != null ? ` · Vpp ${(+inst.state.vpp).toFixed(1)}V` : ''}`);
    else if (beh === 'logic-analyzer') hud = !inst.state.powered ? 'no power' : (inst.state.bits || 0).toString(2).padStart(8, '0');
    else if (beh === 'pcf8574') hud = 'IO ' + (inst.state.bits || 0).toString(2).padStart(8, '0');
    else if (beh === 'io-expander') hud = `A:${(inst.state.gpioA || 0).toString(2).padStart(8, '0')} B:${(inst.state.gpioB || 0).toString(2).padStart(8, '0')}`;
    else if (beh === 'pca9685') hud = `CH0 ${Math.round((inst.state.duties && inst.state.duties[0] || 0) * 100)}% · MODE1 0x${(inst.state.mode1 || 0).toString(16).toUpperCase().padStart(2, '0')}`;
    else if (beh === 'rtc') hud = inst.state.time || '—';
    else if (beh === 'eeprom-24c02') hud = `mem[${Math.trunc(+inst.params.addr || 0) & 255}] = 0x${(inst.state.byte || 0).toString(16).toUpperCase().padStart(2, '0')}${inst.state.writes ? ` · ${inst.state.writes}B written` : ''}`;
    else if (inst.slug === 'mcp3008-adc') hud = !inst.state.poweredSpi ? 'no power' : (inst.state.code == null ? 'no sample' : `CH${inst.state.ch || 0} = ${inst.state.code}/1023`);
    else if (beh === 'rfid') hud = inst.state.poweredDown ? 'power-down' : (!inst.state.antennaOn ? 'antenna off' : (inst.state.uidHex ? 'UID ' + inst.state.uidHex : 'no card'));
    else if (beh === 'atx-psu') hud = !inst.state.on ? 'standby · +5VSB 5.0V' : '+12V 12.0V · +5V 5.0V · +3.3V 3.3V';
    else if (beh === 'phone-board' || beh === 'pc-board') hud = !inst.state.powered ? 'no power' : `${(+inst.state.vin).toFixed(1)}V · on`;
    else if (beh === 'pc-fan') hud = !inst.state.on ? 'fan stopped' : `${Math.round(inst.state.speedPct || 100)}% · ${Math.round(inst.state.rpm || 0)} rpm`;
    return hud;
  }

  function compVisual(inst) {
    const st = viewState();
    const def = compDef(inst.slug), c = def.c, beh = c.sim.behavior;
    const sel = st.selIds ? st.selIds.has(inst.id) : st.selected === inst.id;
    const selCls = sel ? ' selected' : '';
    const bodyRx = Math.max(5, Math.min(10, Math.min(def.w, def.h) * 0.06));
    const shadowAttr = beh === 'breadboard'
      ? (sel ? ' filter="url(#sel-glow)"' : '')
      : sel
        ? ' filter="url(#sel-glow)"'
        : (st.instances.length > 25 ? '' : ' filter="url(#part-shadow)"');
    const lblFs = labelFontSize(st.cam && st.cam.k);

    if (beh === 'breadboard') {
      const bbSymId = inst.slug === 'breadboard-400' ? 'bb400-static' : inst.slug === 'breadboard-170' ? 'bb170-static' : 'bb102-static';
      const bbInner = `<rect class="body-hit" x="2" y="2" width="${def.w - 4}" height="${def.h - 4}" rx="14" fill="transparent"/><use href="#${bbSymId}" width="${def.w}" height="${def.h}"/>`;
      return `<g class="comp-body${selCls}" data-inst="${inst.id}" transform="${compTransform(inst)}" tabindex="0" role="group" aria-roledescription="part" aria-label="${esc(c.name)}, reference ${esc(inst.k)}${sel ? ', selected' : ''}"${shadowAttr}>${bbInner}</g>`;
    }

    const isBoardLike = studioIsStretch(c);
    const fitMode = isBoardLike ? 'stretch' : 'contain';
    // CU8: servo/stepper/DC-motor pins sit on cables/board headers in the art — steel lead bridges to edge-default points look broken. Keep contain fit.
    const noBridges = beh === 'servo' || beh === 'stepper' || beh === 'motor-load';

    // Invisible drag hit area — NEVER draw a rectangular card or border over resistors, pins, or wires!
    // Selected components highlight cleanly via their real hardware silhouette (#sel-glow filter).
    const hitBody = `<rect class="body-hit" x="0" y="0" width="${def.w}" height="${def.h}" rx="${bodyRx.toFixed(1)}" fill="transparent" stroke="none"/>`;

    const hw = getStudioHardware(c, def.w, def.h, fitMode, {
      params: inst.params, state: inst.state, running: st.running, showReadout: false, studio: true
    });

    const pinCoords = def.pins.map((p) => ({ p, xy: pinLocal(def, p.id) }));
    const isAxial2 = pinCoords.length === 2 &&
      Math.abs(pinCoords[0].xy[1] - pinCoords[1].xy[1]) <= 6 &&
      Math.abs(pinCoords[0].xy[0] - pinCoords[1].xy[0]) >= def.w * 0.5;
    const hasBottomPins = pinCoords.some(({ xy }) => xy[1] >= def.h * 0.74);

    // Draw realistic tinned metallic lead bridges UNDER the hardware art whenever a pin sits outside/offset from the scaled art body
    // (guarantees zero floating or disconnected pins on resistors, caps, pots, pushbuttons, sensors, LEDs, transistors, etc.)
    const cxBody = hw.dx + hw.bw / 2;
    const cyBody = hw.dy + hw.bh / 2;
    const insetX = Math.min(10, hw.bw * 0.14);
    const insetY = Math.min(10, hw.bh * 0.14);
    const bx0 = hw.dx + insetX, bx1 = hw.dx + hw.bw - insetX;
    const by0 = hw.dy + insetY, by1 = hw.dy + hw.bh - insetY;
    let leadBridges = '';
    if (!isBoardLike && !noBridges) {
      pinCoords.forEach(({ xy }) => {
        const [px, py] = xy;
        const tx = L.clamp(px, bx0, bx1);
        const ty = L.clamp(py, by0, by1);
        const dist = Math.hypot(px - tx, py - ty);
        if (dist > 3) {
          // Crisp dual-stroke metallic lead connecting body cleanly to the exact pin solder pad
          const bendX = Math.abs(px - tx) > 6 && Math.abs(py - ty) > 6 ? px : tx;
          const bendY = Math.abs(px - tx) > 6 && Math.abs(py - ty) > 6 ? ty : py;
          const d = (bendX !== tx || bendY !== ty)
            ? `M${tx.toFixed(1)} ${ty.toFixed(1)} L${bendX.toFixed(1)} ${bendY.toFixed(1)} L${px.toFixed(1)} ${py.toFixed(1)}`
            : `M${tx.toFixed(1)} ${ty.toFixed(1)} L${px.toFixed(1)} ${py.toFixed(1)}`;
          leadBridges += `<path d="${d}" fill="none" stroke="#363D49" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>` +
            `<path d="${d}" fill="none" stroke="#CFD6E0" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
        } else if (isAxial2) {
          // Ensure axial parts always show solid metallic lead straight into pin center
          leadBridges += `<line x1="${cxBody.toFixed(1)}" y1="${cyBody.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#CFD6E0" stroke-width="2.8" stroke-linecap="round" pointer-events="none"/>`;
        }
      });
    }

    let inner = leadBridges + hw.svg;

    /* Live effect overlays (visual impact): sonar/ToF beams, buzzer rings, PIR cone, vibration bursts, fan spin.
       Gated on sim state (powered/on/cm) so unpowered parts stay inert; drawn in local coords through the
       art box (hw.dx/dy/bw/bh) so beams track the drawn hardware and inherit comp rotation. CSS-animated. */
    {
      const fxX = (f) => hw.dx + f * hw.bw, fxY = (f) => hw.dy + f * hw.bh;
      let fx = '';
      if (inst.state.danger) { // overstressed/shorted part: heat glow + rising smoke (dynamic paint layer only — cached static layer untouched)
        const sox = fxX(0.5), soy = fxY(0.45), srr = Math.max(12, hw.bw * 0.24);
        fx += `<ellipse cx="${sox.toFixed(1)}" cy="${soy.toFixed(1)}" rx="${srr.toFixed(1)}" ry="${(srr * 0.6).toFixed(1)}" fill="rgba(255,90,0,.16)" pointer-events="none"/><ellipse cx="${sox.toFixed(1)}" cy="${soy.toFixed(1)}" rx="${(srr * 0.55).toFixed(1)}" ry="${(srr * 0.34).toFixed(1)}" fill="rgba(255,60,0,.20)" pointer-events="none"/>`;
        [0, 1, 2].forEach((si) => { fx += `<circle class="fx-smoke" style="animation-delay:${(si * 0.65).toFixed(2)}s" cx="${(sox + (si - 1) * srr * 0.34).toFixed(1)}" cy="${soy.toFixed(1)}" r="${(srr * 0.30).toFixed(1)}" fill="rgba(125,130,140,.5)" pointer-events="none"/>`; });
      }
      if (beh === 'sensor-distance' && inst.state.powered) {
        const isToF = /vl53|tfmini|lidar/i.test(inst.slug);
        const isProbe = /jsn-sr04t|hc-sr05/.test(inst.slug);
        const ox = fxX(isProbe ? 0.185 : 0.5), oy = fxY(isProbe ? 0.5 : 0.42);
        const dxu = isProbe ? -1 : 0, dyu = isProbe ? 0 : -1;
        const pxu = -dyu, pyu = dxu;
        const cmv = inst.state.cm;
        const len = Math.max(36, Math.min(280, (cmv != null ? cmv * 1.15 : 110) * (hw.bw / 240)));
        const halfW = len * (isToF ? 0.30 : 0.42);
        const ex = ox + dxu * len, ey = oy + dyu * len;
        const col = isToF ? '#FF453A' : '#64D2FF';
        fx += `<polygon points="${(ox - pxu * 7).toFixed(1)},${(oy - pyu * 7).toFixed(1)} ${(ex + pxu * halfW).toFixed(1)},${(ey + pyu * halfW).toFixed(1)} ${(ex - pxu * halfW).toFixed(1)},${(ey - pyu * halfW).toFixed(1)} ${(ox + pxu * 7).toFixed(1)},${(oy + pyu * 7).toFixed(1)}" fill="${col}" opacity="0.10" pointer-events="none"/>`;
        [0.35, 0.65, 0.95].forEach((fr, ri) => {
          const cxp = ox + dxu * len * fr, cyp = oy + dyu * len * fr, rr = Math.max(6, halfW * fr * 0.92);
          fx += `<path class="fx-ping" style="animation-delay:${(ri * 0.45).toFixed(2)}s" d="M${(cxp - pxu * rr).toFixed(1)} ${(cyp - pyu * rr).toFixed(1)} A${rr.toFixed(1)} ${rr.toFixed(1)} 0 0 1 ${(cxp + pxu * rr).toFixed(1)} ${(cyp + pyu * rr).toFixed(1)}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" pointer-events="none"/>`;
        });
        if (cmv != null) {
          fx += `<line x1="${(ox + dxu * len * 0.12).toFixed(1)}" y1="${(oy + dyu * len * 0.12).toFixed(1)}" x2="${(ex - dxu * 6).toFixed(1)}" y2="${(ey - dyu * 6).toFixed(1)}" stroke="${col}" stroke-width="1.6" stroke-dasharray="5 4" opacity=".55" pointer-events="none"/>` +
            `<line x1="${(ex - pxu * halfW * 1.08).toFixed(1)}" y1="${(ey - pyu * halfW * 1.08).toFixed(1)}" x2="${(ex + pxu * halfW * 1.08).toFixed(1)}" y2="${(ey + pyu * halfW * 1.08).toFixed(1)}" stroke="${col}" stroke-width="2.6" stroke-linecap="round" pointer-events="none"/>`;
        }
      } else if (beh === 'buzzer' && inst.state.on) {
        const ox = fxX(0.5), oy = fxY(0.30);
        [10, 19, 28].forEach((rr, ri) => {
          fx += `<circle class="fx-ping" style="animation-delay:${(ri * 0.4).toFixed(2)}s" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="${(rr * (hw.bw / 240)).toFixed(1)}" fill="none" stroke="#FFD60A" stroke-width="2" pointer-events="none"/>`;
        });
      } else if (beh === 'sensor-motion' && inst.state.powered) {
        const mv = inst.params.motion != null ? inst.params.motion : (inst.params.vibration || 0);
        if (/sw-420|vibration/i.test(inst.slug) && mv > 0.5) {
          const ox = fxX(0.5), oy = fxY(0.42), rr = Math.max(10, hw.bw * 0.16);
          [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((sgn, si) => {
            fx += `<path class="fx-ping" style="animation-delay:${(si * 0.18).toFixed(2)}s" d="M${(ox + sgn[0] * rr * 0.7).toFixed(1)} ${(oy + sgn[1] * rr * 0.7).toFixed(1)} L${(ox + sgn[0] * rr * 1.25).toFixed(1)} ${(oy + sgn[1] * rr * 1.25).toFixed(1)}" stroke="#FF9F0A" stroke-width="2.4" stroke-linecap="round" fill="none" pointer-events="none"/>`;
          });
        } else if (mv > 0.5) {
          const ox = fxX(0.5), oy = fxY(0.30);
          const len = hw.bh * 0.95, halfW = len * 0.52, ex = ox, ey = oy - len;
          fx += `<polygon points="${(ox - 8).toFixed(1)},${oy.toFixed(1)} ${(ex + halfW).toFixed(1)},${ey.toFixed(1)} ${(ex - halfW).toFixed(1)},${ey.toFixed(1)} ${(ox + 8).toFixed(1)},${oy.toFixed(1)}" fill="#FF9F0A" opacity="0.12" pointer-events="none"/>` +
            `<circle class="fx-ping" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="${Math.max(8, hw.bw * 0.07).toFixed(1)}" fill="none" stroke="#FF9F0A" stroke-width="2" pointer-events="none"/>`;
        }
      } else if (beh === 'pc-fan' && inst.state.on) {
        const cxp = fxX(0.5), cyp = fxY(0.5), rr = Math.min(hw.bw, hw.bh) * 0.36;
        const dur = Math.min(2.4, Math.max(0.3, 90 / Math.max(1, inst.state.speedPct || 100))).toFixed(2);
        let blades = '';
        for (let bi = 0; bi < 7; bi++) {
          blades += `<path d="M${cxp.toFixed(1)} ${cyp.toFixed(1)} C ${(cxp + rr * 0.72).toFixed(1)} ${(cyp - rr * 0.55).toFixed(1)} ${(cxp + rr * 0.78).toFixed(1)} ${(cyp - rr * 0.08).toFixed(1)} ${(cxp + rr * 0.28).toFixed(1)} ${(cyp + rr * 0.04).toFixed(1)} Z" fill="rgba(20,24,32,.55)" transform="rotate(${(bi * 360 / 7).toFixed(1)} ${cxp.toFixed(1)} ${cyp.toFixed(1)})"/>`;
        }
        fx += `<g class="fx-spin" style="animation-duration:${dur}s" pointer-events="none">${blades}</g>`;
      }
      if (fx) inner += `<g class="comp-fx" pointer-events="none">${fx}</g>`;
    }

    // Live simulation telemetry pill tucked cleanly OUTSIDE component body so hardware art is 100% unobstructed
    let hud = '';
    if (inst.state.danger) hud = '⚠ DANGER'; else if (beh === 'controller') hud = `mode: ${inst.params.mode || 'blink'}`;
    else if (beh === 'sensor-env') hud = inst.state.tempC == null ? 'no power' : `${(+inst.state.tempC).toFixed(1)}°C${inst.state.humidity != null ? ' ' + Math.round(inst.state.humidity) + '%' : ''}${inst.params.pressureHPa != null && inst.state.tempC != null ? ' ' + Math.round(inst.params.pressureHPa) + 'hPa' : ''}${inst.params.co2Ppm != null ? ' · ' + Math.round(inst.params.co2Ppm) + 'ppm' : ''}${inst.state.parasitic ? ' (parasitic)' : ''}`; // gated state (was raw slider echo, lit unpowered)
    else if (beh === 'sensor-distance') { const cm = inst.state.cm; const isToF = /vl53|tfmini|lidar/i.test(inst.slug); hud = cm == null ? (isToF ? 'no return' : 'no echo') : `${Math.round(cm)} cm${/tfmini/i.test(inst.slug) && inst.params.strengthPct != null ? ` · ${inst.params.strengthPct}%` : ''}`; } // cm is power-gated in tick; no params fallback (was always-lit dead branch)
    else if (beh === 'hx711') hud = inst.state.kg == null ? 'no power' : `${(+inst.state.kg).toFixed(2)} kg`;
    else if (beh === 'acs712') hud = inst.state.amps == null ? 'no power' : `${(+inst.state.amps).toFixed(1)} A`;
    else if (beh === 'ina226') hud = inst.state.busV == null ? 'no power' : `BUS ${(+inst.state.busV).toFixed(1)}V`;
    else if (beh === 'sensor-analog') hud = !inst.state.analogOn ? 'no power' : (inst.state.lux != null ? `${Math.round(inst.state.lux)} lx` : inst.state.gasPpm != null ? `${Math.round(inst.state.gasPpm)} ppm` : 'live');
    else if (beh === 'sensor-color') hud = inst.state.red == null ? 'no power' : `R${Math.round(inst.state.red)} G${Math.round(inst.state.green)} B${Math.round(inst.state.blue)} · ${Math.round(inst.state.clearLux || 0)}lx`;
    else if (beh === 'sensor-pulseox') hud = !inst.state.powered ? 'no power' : (inst.state.finger > 0.5 ? `${Math.round(inst.state.bpm || 0)} bpm · SpO2 ${Math.round(inst.state.spo2 || 0)}%` : 'no finger');
    else if (beh === 'sensor-air') hud = !inst.state.powered ? 'no power' : (inst.state.lux != null ? `${Math.round(inst.state.lux)} lx` : inst.state.pm25 != null ? `PM2.5 ${Math.round(inst.state.pm25)} µg/m³` : inst.state.tvocPpb != null ? `${Math.round(inst.state.co2Ppm || 0)}ppm eCO2 · ${Math.round(inst.state.tvocPpb)}ppb` : inst.state.co2Ppm != null ? `${Math.round(inst.state.co2Ppm)} ppm` : 'live');
    else if (beh === 'sensor-imu') hud = inst.state.tiltDeg == null ? 'no power' : `tilt ${Math.round(inst.state.tiltDeg)}° · ${Math.round(inst.state.spinDps || 0)}°/s`;
    else if (beh === 'sensor-power') hud = inst.state.busV == null ? 'no power' : `${(+inst.state.busV).toFixed(1)}V · ${(+inst.state.loadA || 0).toFixed(2)}A`;
    else if (beh === 'bluetooth') hud = inst.state.connected == null ? 'no power' : (inst.state.connected > 0.5 ? `SPP ${inst.state.baud || 9600}` : 'not connected');
    else if (beh === 'usb-uart') hud = inst.state.connected == null ? 'no power' : (inst.state.connected > 0.5 ? `bridge ${inst.state.baud || 115200}` : 'unplugged');
    else if (beh === 'charger') hud = inst.state.cellPct == null ? 'no power' : `cell ${Math.round(inst.state.cellPct)}%${inst.state.charging ? ' · charging' : ''}`;
    else if (beh === 'lora') hud = inst.state.sf == null ? 'no power' : `SF${inst.state.sf} · ${inst.state.txDbm}dBm · RSSI ${inst.state.rssi}`;
    else if (beh === 'gsm') hud = inst.state.registered == null ? 'no power' : (inst.state.registered > 0.5 ? `registered · CSQ ${inst.state.csq}` : 'not registered');
    else if (beh === 'ethernet') hud = inst.state.linkUp == null ? 'no power' : (inst.state.linkUp > 0.5 ? `link ${Math.round(inst.state.throughputMbps || 0)} Mb/s` : 'no link');
    else if (beh === 'sdcard') hud = inst.state.inserted == null ? 'no power' : (inst.state.inserted > 0.5 ? `SD ${Math.round(inst.state.usedPct || 0)}% used` : 'no card');
    else if (beh === 'sensor-motion') hud = inst.state.powered ? (((inst.params.motion != null ? inst.params.motion : (inst.params.vibration || 0)) > 0.5) ? 'MOTION' : 'IDLE') : 'no power';
    else if (beh === 'relay') hud = inst.state.powered === false ? 'no power' : (inst.state.on2 != null || inst.state.on3 != null || inst.state.on4 != null
      ? [1, 2, 3, 4].filter((i) => inst.state['on' + i] != null).map((i) => `CH${i}:${inst.state['on' + i] ? 'CLOSED' : 'OPEN'}`).join(' ')
      : (inst.state.on ? 'NO CLOSED' : 'OPEN'));
    else if (beh === 'buzzer') hud = inst.state.on ? '♪ ON' : '';
    else if (beh === 'servo') hud = inst.state.powered === false ? 'no power' : (inst.state.angle == null ? 'no signal' : Math.round(inst.state.angle) + '°');
    else if (beh === 'piezo') hud = inst.state.v == null ? 'open' : inst.state.v.toFixed(1) + 'V';
    else if (beh === 'gps') hud = inst.state.powered ? `${Math.round(inst.params.sats || 0)} sats` : 'no power';
    else if (beh === 'ne555' && inst.state.freq) hud = `${inst.state.freq.toFixed(2)} Hz`;
    else if (beh === 'opamp') { const f2 = (v) => v == null ? '—' : v.toFixed(1) + 'V'; hud = `A:${f2(inst.state.out1)} B:${f2(inst.state.out2)}`; }
    else if (beh === 'comparator') hud = `O1:${inst.state.on1 ? '▼' : '—'} O2:${inst.state.on2 ? '▼' : '—'}`;
    else if (beh === 'shunt-regulator') hud = `K ${inst.state.vk == null ? 'flt' : inst.state.vk.toFixed(2) + 'V'}`;
    else if (inst.slug === 'lm7805' || inst.slug === 'ams1117-33-module') hud = inst.state.outV == null ? 'in: flt' : `out ${inst.state.outV.toFixed(1)}V`;
    else if (beh === 'buck' || beh === 'boost') hud = inst.state.vin == null ? 'in: flt' : (!inst.state.powered ? `${(+inst.state.vin).toFixed(1)}V · standby` : `${(+inst.state.vin).toFixed(1)}→${(+inst.state.vout).toFixed(1)}V`); // gated converter state (vin/vout from evalConverter, never the trim slider alone)
    else if (beh === 'motor') hud = inst.state.out1V == null ? 'driver: flt' : `OUT1 ${inst.state.out1V.toFixed(1)}V`;
    else if (beh === 'a4988') hud = !inst.state.powered ? (inst.state.disabled ? 'outputs off' : (inst.state.vmLow ? 'VMOT < 7.5V' : 'no power')) : `${Math.round(inst.state.angle || 0)}° · ${inst.state.micro || 1}× micro`;
    else if (beh === 'shift' || beh === 'shift-in') hud = 'pattern ' + (inst.state.pattern != null ? String(inst.state.pattern) : 'flt');
    else if (beh === 'battery') hud = inst.state.v != null ? `${inst.state.pct}% · ${inst.state.v.toFixed(1)}V` : ''; // state.v = actual injected rail per chemistry (was hardcoded 3.0-4.2V for 9V/CR2032/AA/packs too)
    else if (beh === 'thermistor') hud = `${inst.params.tempC || 25}°C`;
    else if (beh === 'potentiometer') hud = `${Math.round(inst.params.wiper || 50)}%`;
    else if (beh === 'led') hud = (inst.state.brightness || 0) > 0.05 ? `${Math.round((inst.state.brightness || 0) * 100)}%` : '';
    else if (beh === 'ws2812') hud = !inst.state.powered ? 'no power' : (!inst.state.hasData ? 'no DIN signal' : `${Math.round((inst.state.bright || 0) * 100)}% · hue ${Math.round(inst.state.hue || 0)}`);
    else if (beh === 'multimeter') hud = inst.state.mode === 'OFF' ? 'OFF' : (inst.state.reading == null ? 'OL' : `${(+inst.state.reading).toFixed(2)}V${inst.state.mode === 'diode' ? ' ▶|' : ''}`);
    else if (beh === 'dso138') hud = !inst.state.powered ? 'no power' : (inst.state.vin == null ? 'IN flt' : `IN ${(+inst.state.vin).toFixed(2)}V${inst.state.vpp != null ? ` · Vpp ${(+inst.state.vpp).toFixed(1)}V` : ''}`);
    else if (beh === 'logic-analyzer') hud = !inst.state.powered ? 'no power' : (inst.state.bits || 0).toString(2).padStart(8, '0');
    else if (beh === 'pcf8574') hud = 'IO ' + (inst.state.bits || 0).toString(2).padStart(8, '0');
    else if (beh === 'io-expander') hud = `A:${(inst.state.gpioA || 0).toString(2).padStart(8, '0')} B:${(inst.state.gpioB || 0).toString(2).padStart(8, '0')}`;
    else if (beh === 'pca9685') hud = `CH0 ${Math.round((inst.state.duties && inst.state.duties[0] || 0) * 100)}% · MODE1 0x${(inst.state.mode1 || 0).toString(16).toUpperCase().padStart(2, '0')}`;
    else if (beh === 'rtc') hud = inst.state.time || '—';
    else if (beh === 'eeprom-24c02') hud = `mem[${Math.trunc(+inst.params.addr || 0) & 255}] = 0x${(inst.state.byte || 0).toString(16).toUpperCase().padStart(2, '0')}${inst.state.writes ? ` · ${inst.state.writes}B written` : ''}`;
    else if (inst.slug === 'mcp3008-adc') hud = !inst.state.poweredSpi ? 'no power' : (inst.state.code == null ? 'no sample' : `CH${inst.state.ch || 0} = ${inst.state.code}/1023`);
    else if (beh === 'rfid') hud = inst.state.poweredDown ? 'power-down' : (!inst.state.antennaOn ? 'antenna off' : (inst.state.uidHex ? 'UID ' + inst.state.uidHex : 'no card'));
    else if (beh === 'atx-psu') hud = !inst.state.on ? 'standby · +5VSB 5.0V' : '+12V 12.0V · +5V 5.0V · +3.3V 3.3V'; // gated rail state from evalATXPSU, never params
    else if (beh === 'phone-board' || beh === 'pc-board') hud = !inst.state.powered ? 'no power' : `${(+inst.state.vin).toFixed(1)}V · on`;
    else if (beh === 'pc-fan') hud = !inst.state.on ? 'fan stopped' : `${Math.round(inst.state.speedPct || 100)}% · ${Math.round(inst.state.rpm || 0)} rpm`;

    const rotNorm = (((inst.rot || 0) % 360) + 360) % 360;
    if (hud || beh === 'led') {
      // beh==='led' always renders the HUD group (hidden when off) so blinking LEDs can update via
      // attribute mutation (batch 31) instead of rebuilding the node on every on/off toggle.
      const hudFs = Math.min(lblFs, 12);
      const hwW = Math.max(46, Math.min(def.w + 24, hud.length * hudFs * 0.62 + 14));
      const hudH = hudFs + 7;
      const hy = hasBottomPins ? -(hudH + 2) : def.h + 6;
      const hudCx = def.w / 2;
      const hudCy = hy + hudH / 2;
      const hudShift = (rotNorm === 90 || rotNorm === 270) ? ((hwW - hudH) / 2) * (hy < 0 ? -1 : 1) : 0;
      const hudXform = rotNorm ? ` transform="translate(0 ${hudShift.toFixed(1)}) rotate(${-rotNorm} ${hudCx.toFixed(1)} ${hudCy.toFixed(1)})"` : '';
      inner += `<g class="comp-hud" pointer-events="none" data-rot="${rotNorm}" data-hcx="${hudCx.toFixed(1)}" data-hcy="${hudCy.toFixed(1)}" data-hh="${hudH.toFixed(1)}" data-hy="${hy.toFixed(1)}"${hudXform}${hud ? '' : ' display="none"'}><rect class="comp-hud-rect" x="${((def.w - hwW) / 2).toFixed(1)}" y="${hy}" width="${hwW.toFixed(1)}" height="${hudH}" rx="5" fill="#0B0E14" fill-opacity="0.9" stroke="rgba(255,255,255,.18)" stroke-width="0.7"/>` +
        `<text class="comp-hud-text" x="${hudCx.toFixed(1)}" y="${hy + hudFs + 2.2}" text-anchor="middle" fill="#8CD6FF" font-family="monospace" font-size="${hudFs}" font-weight="700">${esc(hud)}</text></g>`;
    }

    /* Pin-label layout (verified against actual pin positions):
       1) Font is pitch-capped per component — label height never exceeds ~62% of the tightest
          same-side pin pitch, at ANY zoom (the old fixed 8-unit minimum made labels grow
          relative to pitch when zooming in, so they stacked worse the closer you looked).
       2) Side is classified from the pin's real coordinates; the label sits OUTSIDE (or inside,
          for board-like art) from the pad EDGE by a font-relative gap — never a fixed offset
          that ends up glued to the pad or floating far from it at some zoom.
       3) Column groups (L/R) get a vertical collision sweep and row groups a horizontal one,
          distributing overflow proportionally around the group centre so each label stays as
          close to its own pin as the geometry allows. */
    const twoCol = pinCoords.filter(({ xy }) => xy[0] < def.w * 0.4).length >= 3 && pinCoords.filter(({ xy }) => xy[0] > def.w * 0.6).length >= 3 && !pinCoords.some(({ xy }) => xy[0] > def.w * 0.4 && xy[0] < def.w * 0.6); // DIP-style dual columns only when NO pin sits in the middle band (else top/bottom headers exist)
    const pinSideOf = (xy) => { // nearest-edge wins (threshold cuts misclassified corner pins into the wrong sweep group); truly interior pins stay M
      if (isAxial2) return 'AX';
      if (twoCol) return xy[0] < def.w * 0.5 ? 'L' : 'R';
      const dl = xy[0] / def.w, dr = 1 - xy[0] / def.w, dt = xy[1] / def.h, db = 1 - xy[1] / def.h;
      const m = Math.min(dl, dr, dt, db);
      return m === dl ? 'L' : m === dr ? 'R' : m === dt ? 'T' : 'B'; // no interior bucket: M-group mega-row sweeps flung labels metres from pads (bq24190/DIP columns at 26%/74%)
    };
    const minPitchOf = (vals) => { const s = vals.slice().sort((a, b) => a - b); let m = Infinity; for (let i = 1; i < s.length; i++) m = Math.min(m, s[i] - s[i - 1]); return m; };
    const pitchL = minPitchOf(pinCoords.filter(({ xy }) => pinSideOf(xy) === 'L').map(({ xy }) => xy[1]));
    const pitchR = minPitchOf(pinCoords.filter(({ xy }) => pinSideOf(xy) === 'R').map(({ xy }) => xy[1]));
    const pitchRow = minPitchOf(pinCoords.filter(({ xy }) => { const sd = pinSideOf(xy); return sd === 'T' || sd === 'B' || sd === 'M' || sd === 'AX'; }).map(({ xy }) => xy[0]));
    const minPitch = Math.min(pitchL, pitchR, pitchRow);
    const fsEff = isFinite(minPitch) && minPitch > 0 ? L.clamp(lblFs, 5.2, Math.max(5.2, Math.min(30, minPitch * 0.62))) : (isFinite(minPitch) ? 5.2 : lblFs); // pitch 0 (grouped/duplicate coords): smallest sweepable size instead of forced-6.5 stacking
    const loEff = fsEff / 8.5;
    const padR = Math.max(4.6, Math.min(7.5, 4.6 * loEff));
    const labelGap = fsEff * 0.55; // clear space between pad edge and text start/end
    const lblPos = pinCoords.map(({ xy }) => {
      const side = pinSideOf(xy); const [px, py] = xy;
      let lx = px, ly = py, anchor = 'middle';
      if (side === 'L') { anchor = isBoardLike ? 'start' : 'end'; lx = isBoardLike ? px + padR + labelGap : px - padR - labelGap; ly = py + fsEff * 0.35; }
      else if (side === 'R') { anchor = isBoardLike ? 'end' : 'start'; lx = isBoardLike ? px - padR - labelGap : px + padR + labelGap; ly = py + fsEff * 0.35; }
      else if (side === 'B' || side === 'AX') { ly = py + padR + fsEff * 0.95; }
      else { ly = py - padR - fsEff * 0.35; } // T and interior (M) pins: above the pad
      return { lx, ly, anchor, side };
    });
    /* collision sweeps per group (indices into pinCoords) */
    ['L', 'R'].forEach((sd) => {
      const idxs = lblPos.map((lp, i) => (lp.side === sd ? i : -1)).filter((i) => i >= 0).sort((a, b) => lblPos[a].ly - lblPos[b].ly);
      if (idxs.length < 2) return;
      const swept = sweepAxis(idxs.map((i) => lblPos[i].ly), fsEff * 1.28);
      idxs.forEach((pi, k) => { lblPos[pi].ly = swept[k]; });
    });
    ['T', 'B', 'M', 'AX'].forEach((sd) => {
      const idxs = lblPos.map((lp, i) => (lp.side === sd ? i : -1)).filter((i) => i >= 0).sort((a, b) => lblPos[a].lx - lblPos[b].lx);
      if (idxs.length < 2) return;
      const halfs = idxs.map((i) => (String(pinCoords[i].p.id || '').length * fsEff * 0.62) / 2 + fsEff * 0.18);
      const swept = sweepRow(idxs.map((i) => lblPos[i].lx), halfs, fsEff * 0.45);
      idxs.forEach((pi, k) => { lblPos[pi].lx = swept[k]; });
    });
    { // cross-side corner relaxation: per-side sweeps cannot see L×B / B×R / M×R corner collisions — nudge overlapping label boxes apart along the smaller penetration axis (positions only, pads untouched)
      const lboxes = lblPos.map((L2, i2) => { const wdt = String(pinCoords[i2].p.id || '').length * fsEff * 0.62 + fsEff * 0.36; const x0 = L2.anchor === 'end' ? L2.lx - wdt : L2.anchor === 'start' ? L2.lx : L2.lx - wdt / 2; return { x0, x1: x0 + wdt, y0: L2.ly - fsEff * 0.8, y1: L2.ly + fsEff * 0.3 }; });
      for (let iter = 0; iter < 6; iter++) {
        let moved = false;
        for (let i2 = 0; i2 < lboxes.length; i2++) for (let j2 = i2 + 1; j2 < lboxes.length; j2++) {
          const A = lboxes[i2], B = lboxes[j2];
          const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (ox < oy) { const s2 = (lblPos[j2].lx >= lblPos[i2].lx ? 1 : -1) * ox * 0.55; lblPos[i2].lx -= s2; lblPos[j2].lx += s2; A.x0 -= s2; A.x1 -= s2; B.x0 += s2; B.x1 += s2; }
            else { const s2 = (lblPos[j2].ly >= lblPos[i2].ly ? 1 : -1) * oy * 0.55; lblPos[i2].ly -= s2; lblPos[j2].ly += s2; A.y0 -= s2; A.y1 -= s2; B.y0 += s2; B.y1 += s2; }
          }
        }
        if (!moved) break;
      }
    }
    const rotLbl = rotNorm === 90 || rotNorm === 270;
    const rotStagger = new Array(pinCoords.length).fill(0);
    if (rotLbl) {
      // At 90°/270°, L/R pin columns become horizontal rows: stagger alternating pins inward
      // along local X so upright horizontal (counter-rotated) labels don't collide.
      ['L', 'R'].forEach((sd) => {
        const idxs = pinCoords
          .map(({ xy }, i) => (pinSideOf(xy) === sd ? i : -1))
          .filter((i) => i >= 0)
          .sort((a, b) => pinCoords[a].xy[1] - pinCoords[b].xy[1]);
        if (idxs.length < 2) return;
        const dir = (sd === 'L') ? (isBoardLike ? 1 : -1) : (isBoardLike ? -1 : 1);
        let needsStagger = false;
        for (let k = 1; k < idxs.length; k++) {
          const prev = pinCoords[idxs[k - 1]], cur = pinCoords[idxs[k]];
          const needW = (String(prev.p.id || '').length + String(cur.p.id || '').length) * fsEff * 0.34 + fsEff * 0.35;
          if (Math.abs(cur.xy[1] - prev.xy[1]) < needW) { needsStagger = true; break; }
        }
        if (needsStagger) {
          idxs.forEach((pi, k) => {
            if (k % 2 === 1) rotStagger[pi] = dir * fsEff * 1.45;
          });
        }
      });
    }
    const pinsHtml = pinCoords.map(({ p, xy }, pi) => {
      const pend = st.pendingPin && st.pendingPin.inst === inst.id && st.pendingPin.pin === p.id ? ' pending' : '';
      const { lx, ly, anchor, side } = lblPos[pi];
      const pinFill = /^GND/i.test(p.id) ? PIN_COLORS.gnd : ((L.pinTagOf && L.PIN_TAG_COLORS[L.pinTagOf(p)[0]]) || PIN_COLORS[p.type] || '#888');
      let tx = lx, ty = ly, lblAnchor = anchor, lblXform = '', lblFs = fsEff;
      if (rotNorm === 180) {
        lblAnchor = anchor === 'start' ? 'end' : anchor === 'end' ? 'start' : 'middle';
        const lblCy = ly - fsEff * 0.35;
        lblXform = ` transform="rotate(180 ${lx.toFixed(1)} ${lblCy.toFixed(1)})"`;
      } else if (rotLbl) {
        lblFs = Math.min(fsEff, 8.6);
        if (side === 'L' || side === 'R') {
          const inward = (side === 'L') ? (isBoardLike ? 1 : -1) : (isBoardLike ? -1 : 1);
          tx = xy[0] + inward * (padR + lblFs * 0.95) + rotStagger[pi];
          ty = xy[1] + lblFs * 0.35;
          lblAnchor = 'middle';
        } else {
          // T/B rows become vertical columns: pick anchor so text extends clear of the pad in world space.
          const worldRight = (rotNorm === 90) ? (side === 'T') : (side === 'B');
          lblAnchor = worldRight ? 'start' : 'end';
          tx = xy[0];
          ty = xy[1] + (side === 'B' ? padR + lblFs * 0.9 : -(padR + lblFs * 0.55));
        }
        const lblCy = ty - lblFs * 0.35;
        lblXform = ` transform="rotate(${-rotNorm} ${tx.toFixed(1)} ${lblCy.toFixed(1)})"`;
      }
      const lblSvg = ((showLabelsRef.current && (!st.cam || st.cam.k >= 0.45)) || sel || pend) // zoom gate: below ~0.45x pin labels overlap into mush — hide unless selected/pending
        ? `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${lblAnchor}"${lblXform} fill="#F5F7FA" paint-order="stroke" stroke="#0B0E14" stroke-width="${Math.max(2, lblFs * 0.3).toFixed(1)}" stroke-linejoin="round" font-family="monospace" font-size="${lblFs}" font-weight="700" pointer-events="none">${esc(p.id)}</text>`
        : '';
      const driftX = tx - xy[0], driftY = ty - (xy[1] + lblFs * 0.35);
      const lead = (Math.abs(driftY) > lblFs * 1.3 || (side !== 'L' && side !== 'R' && Math.abs(driftX) > lblFs * 1.3) || rotStagger[pi] !== 0)
        ? `<line x1="${xy[0]}" y1="${xy[1]}" x2="${tx.toFixed(1)}" y2="${(ty - lblFs * 0.35).toFixed(1)}" stroke="rgba(245,247,250,.55)" stroke-width="${Math.max(1, lblFs * 0.14).toFixed(1)}" stroke-dasharray="3 2.4" pointer-events="none"/>`
        : ''; // swept labels far from their pad get a dashed leader so alignment reads intentional
      return `<g class="pin${pend}" data-pin-inst="${inst.id}" data-pin-id="${esc(p.id)}" tabindex="0" role="button" aria-pressed="${pend ? 'true' : 'false'}" aria-label="Pin ${esc(p.id)} ${esc(p.name)} on ${esc(inst.k)}">` +
        `<title>${esc(p.id)} · ${esc(p.name)}${p.desc ? ' — ' + esc(p.desc) : ''}</title>` +
        `<circle cx="${xy[0]}" cy="${xy[1]}" r="${(padR + 6.4).toFixed(1)}" fill="transparent" pointer-events="all"/>` +
        `<circle class="pin-pad" cx="${xy[0]}" cy="${xy[1]}" r="${padR.toFixed(1)}" fill="${pinFill}" stroke="#0B0D12" stroke-width="1.4"/>` +
        `<circle cx="${xy[0]}" cy="${xy[1]}" r="${Math.min(3.5, 1.5 * loEff).toFixed(1)}" fill="#FFF" fill-opacity="0.88" pointer-events="none"/>` +
        lead + lblSvg + `</g>`;
    }).join('');

    return `<g class="comp-body${selCls}" data-inst="${inst.id}" transform="${compTransform(inst)}" tabindex="0" role="group" aria-roledescription="part" aria-label="${esc(c.name)}, reference ${esc(inst.k)}${sel ? ', selected' : ''}"${shadowAttr}>${hitBody}${inner}${pinsHtml}</g>`;
  }

  /* Batch 31 perf: attribute-only animation mutation. Animated art carries hooks (hw-servo-rotor,
     hw-anim-facet*, hw-anim-stripe, hw-phase-*, hw-led-glow, [data-ledbase], comp-hud-*); when only the
     quantized sim-state bucket changed, paintDynamic mutates those attributes on the EXISTING node
     instead of rebuilding/reparsing the whole component SVG. Returns false (→ full rebuild) when the
     required hooks are absent or a structural change (HUD appear/disappear) is needed. */
  function collectAnimRefs(node) {
    const q = (s) => node.querySelector(s);
    const qa = (s) => Array.from(node.querySelectorAll(s));
    return {
      rotor: q('.hw-servo-rotor'), facet: q('.hw-anim-facet'), facet28: q('.hw-anim-facet28'),
      stripe: q('.hw-anim-stripe'), phaseLeds: qa('.hw-phase-led'), phaseHalos: qa('.hw-phase-halo'),
      glows: qa('.hw-led-glow'), ledFade: qa('[data-ledbase]'),
      hudText: q('.comp-hud-text'), hudRect: q('.comp-hud-rect'), hudGroup: q('.comp-hud')
    };
  }
  function mutateAnimated(refs, inst, st) {
    if (!refs) return false;
    const def = compDef(inst.slug); if (!def) return false;
    const beh = def.c.sim.behavior, state = inst.state || {};
    /* HUD pill text tracks sim state in place for EVERY behavior (was LED-only):
       servo degrees / fan % / sensor cm used to freeze at build-time text until a
       click forced a rebuild. Art-state behaviors still rebuild (see safe set below). */
    let hudMutated = false;
    if (refs.hudText && refs.hudGroup) {
      const hud = hudTextFor(inst);
      if (hud !== (refs.hudText.textContent || '')) {
        const hudFs = Math.min(labelFontSize(st.cam && st.cam.k), 12);
        const hwW = Math.max(46, Math.min(def.w + 24, hud.length * hudFs * 0.62 + 14));
        refs.hudText.textContent = hud;
        if (refs.hudRect) { refs.hudRect.setAttribute('x', ((def.w - hwW) / 2).toFixed(1)); refs.hudRect.setAttribute('width', hwW.toFixed(1)); }
        const hRot = parseFloat(refs.hudGroup.getAttribute('data-rot')) || 0;
        if (hRot === 90 || hRot === 270) {
          const hH = parseFloat(refs.hudGroup.getAttribute('data-hh')) || 19;
          const hY = parseFloat(refs.hudGroup.getAttribute('data-hy')) || 0;
          const hCx = parseFloat(refs.hudGroup.getAttribute('data-hcx')) || def.w / 2;
          const hCy = parseFloat(refs.hudGroup.getAttribute('data-hcy')) || 0;
          const hShift = ((hwW - hH) / 2) * (hY < 0 ? -1 : 1);
          refs.hudGroup.setAttribute('transform', `translate(0 ${hShift.toFixed(1)}) rotate(${-hRot} ${hCx.toFixed(1)} ${hCy.toFixed(1)})`);
        }
        if (hud) refs.hudGroup.removeAttribute('display'); else refs.hudGroup.setAttribute('display', 'none');
        hudMutated = true;
      }
    }
    if (beh === 'servo') {
      const r = refs.rotor; if (!r) return false;
      const cx = parseFloat(r.getAttribute('data-cx')), cy = parseFloat(r.getAttribute('data-cy'));
      const sy = parseFloat(r.getAttribute('data-sy')) || 0.522;
      const ang = state.angle != null ? state.angle : 90; // Studio parks the horn when unpowered/SIG floating (no slider pose)
      r.setAttribute('transform', `translate(${cx} ${cy}) scale(1 ${sy}) rotate(${(ang - 90).toFixed(1)}) scale(1 ${(1 / sy).toFixed(4)}) translate(${-cx} ${-cy})`);
      return true;
    }
    if (beh === 'stepper') {
      let done = false;
      const rot = state.rot || 0, rad = rot * Math.PI / 180;
      if (refs.facet) { const dx = 3.2 * Math.sin(rad); refs.facet.setAttribute('transform', `translate(${dx.toFixed(1)} ${(dx * 0.4).toFixed(1)})`); done = true; }
      if (refs.facet28) { const dx = 1.8 * Math.sin(rad); refs.facet28.setAttribute('transform', `translate(${dx.toFixed(1)} 0)`); done = true; }
      if (refs.phaseLeds.length) {
        const phase = st.running ? Math.abs(Math.floor(rot * 4096 / 360)) % 4 : -1;
        refs.phaseLeds.forEach((el) => el.setAttribute('fill', phase === +el.getAttribute('data-i') ? '#FF453A' : '#E8EDF2'));
        refs.phaseHalos.forEach((el) => el.setAttribute('opacity', phase === +el.getAttribute('data-i') ? '.3' : '0'));
        done = true;
      }
      return done;
    }
    if (beh === 'motor-load') {
      const s = refs.stripe; if (!s) return false;
      const base = parseFloat(s.getAttribute('data-base')) || 61;
      s.setAttribute('y', (base + 2 * Math.sin((state.rot || 0) * Math.PI / 180)).toFixed(1));
      return true;
    }
    if (beh === 'led') {
      if (!refs.glows.length && !refs.ledFade.length) return false;
      const b = state.brightness != null ? state.brightness : 0.65;
      refs.glows.forEach((el) => {
        const r0 = parseFloat(el.getAttribute('data-r0')) || 0, r1 = parseFloat(el.getAttribute('data-r1')) || 0, o = parseFloat(el.getAttribute('data-o')) || 0;
        el.setAttribute('r', Math.round(r0 + r1 * b)); el.setAttribute('opacity', (o * b).toFixed(2));
      });
      refs.ledFade.forEach((el) => {
        const base = parseFloat(el.getAttribute('data-ledbase')) || 0, slope = parseFloat(el.getAttribute('data-ledslope')) || 0;
        el.setAttribute('opacity', (base + slope * b).toFixed(2));
      });
      const hud = b > 0.05 ? `${Math.round(b * 100)}%` : '';
      if (refs.hudText && refs.hudGroup) {
        const hudFs = Math.min(labelFontSize(st.cam && st.cam.k), 12);
        const hwW = Math.max(46, Math.min(def.w + 24, hud.length * hudFs * 0.62 + 14));
        refs.hudText.textContent = hud;
        if (refs.hudRect) { refs.hudRect.setAttribute('x', ((def.w - hwW) / 2).toFixed(1)); refs.hudRect.setAttribute('width', hwW.toFixed(1)); }
        if (hud) refs.hudGroup.removeAttribute('display'); else refs.hudGroup.setAttribute('display', 'none');
      } else if (hud || refs.hudText) return false;
      return true;
    }
    /* Text-only mutation is safe only where the drawn art does not itself encode
       state (servo/stepper/motor/led mutate their art above; sensor-env/buck/boost
       art is state-independent in Studio). FX-bearing parts (sonar, buzzer, fan,
       PIR) deliberately rebuild so their overlays follow state. */
    return hudMutated && ['servo', 'stepper', 'motor-load', 'led', 'sensor-env', 'buck', 'boost'].includes(beh);
  }

  function paintDynamic() {
    const svg = svgRef.current; if (!svg) return;
    const st = viewState();
    const comps = studioLayers(svg).comps; // layer nodes are static for the svg's lifetime — querySelector per tick was pure waste
    const paintLblFs = labelFontSize(st.cam && st.cam.k); // hoisted: was recomputed per instance per tick
    const ae0 = document.activeElement;
    let focusPin = null, focusComp = null, focusWire = null;
    if (ae0 && svg.contains(ae0) && ae0.dataset) {
      if (ae0.dataset.pinInst) focusPin = { inst: ae0.dataset.pinInst, pin: ae0.dataset.pinId };
      else if (ae0.dataset.inst) focusComp = ae0.dataset.inst;
      else if (ae0.dataset.wire != null) focusWire = +ae0.dataset.wire;
    }
    if (comps) {
      // PERF: reuse DOM nodes per instance — only changed parts get rebuilt/replaced; unchanged SVG subtrees
      // are never torn down (the old full-layer innerHTML rebuild at 10-20 Hz was the main Studio lag).
      const orderSig = st.instances.map((i) => i.id).join(',') + '|' + [...(st.selIds || [])].sort().join(',');
      // _orderSrc guards against undo/redo: loadCircuitData rebuilds instances with the same ids,
      // so the id signature alone would keep painting stale pre-undo objects forever.
      if (!comps._orderArr || comps._orderSig !== orderSig || comps._orderSrc !== st.instances) { comps._orderArr = st.instances.slice().sort((a2, b2) => ((st.selIds && st.selIds.has(a2.id)) ? 1 : 0) - ((st.selIds && st.selIds.has(b2.id)) ? 1 : 0)); comps._orderSig = orderSig; comps._orderSrc = st.instances; }
      const sortedInst = comps._orderArr;
      const existing = new Map(); // from the node cache (no per-tick DOM query); fall back to one scan if cache is cold
      _compNodeCache.forEach((rec, id) => { if (rec.el && rec.el.isConnected) existing.set(id, rec.el); });
      if (!existing.size && comps.firstElementChild) comps.querySelectorAll('.comp-body').forEach((el) => existing.set(el.getAttribute('data-inst'), el));
      const seen = new Set();
      let cursor = comps.firstElementChild;
      const doc = comps.ownerDocument;
      const SVGNS = 'http://www.w3.org/2000/svg';
      for (const inst of sortedInst) {
        seen.add(inst.id);
        const akey = quantizeStateKey(inst.state);
        const skey = [inst.slug, inst.k, compTransform(inst), paramsKey(inst.params), st.running ? 1 : 0, (st.selIds && st.selIds.has(inst.id)) ? 1 : 0, st.instances.length > 25 ? 1 : 0, showLabelsRef.current ? 1 : 0, paintLblFs, st.pendingPin && st.pendingPin.inst === inst.id ? st.pendingPin.pin : ''].join('|');
        const key = skey + '|' + akey;
        const cached = _compNodeCache.get(inst.id);
        let el = existing.get(inst.id);
        // Batch 31: only the sim-state bucket changed → mutate animated attributes in place when possible.
        let mutated = false;
        if (el && cached && cached.skey === skey && cached.akey !== akey) {
          mutated = mutateAnimated(cached.refs, inst, st);
          if (mutated) { cached.akey = akey; cached.key = key; }
        }
        if (!mutated && (!el || !cached || cached.key !== key)) {
          const html = compVisual(inst);
          const holder = doc.createElementNS(SVGNS, 'g');
          setSvgMarkup(holder, html);
          const node = holder.firstElementChild;
          if (!node) { if (el && el === cursor) cursor = cursor.nextElementSibling; continue; }
          const wasCursor = el && el === cursor;
          if (el) el.replaceWith(node); else comps.appendChild(node);
          _compNodeCache.set(inst.id, { key, skey, akey, refs: collectAnimRefs(node), el: node });
          existing.set(inst.id, node);
          el = node;
          if (wasCursor) { cursor = el.nextElementSibling; continue; }
        }
        if (el === cursor) cursor = cursor.nextElementSibling;
        else comps.insertBefore(el, cursor);
      }
      existing.forEach((el, id) => { if (!seen.has(id)) { el.remove(); _compNodeCache.delete(id); } });
    }
    svg.dataset.wiring = (st.pendingPin || st.pendingFree || st.toolMode === 'hole') ? '1' : '';
    svg.dataset.tool = st.toolMode || 'select';
    paintWires();
    if (ae0 && !ae0.isConnected && comps) { // focus was destroyed by a node rebuild → restore it; intact focus costs zero DOM queries per tick
      if (focusPin) { const el = Array.from(comps.querySelectorAll('.pin')).find((n) => n.getAttribute('data-pin-inst') === focusPin.inst && n.getAttribute('data-pin-id') === focusPin.pin); if (el) el.focus({ preventScroll: true }); }
      else if (focusComp) { const el = comps.querySelector('.comp-body[data-inst="' + focusComp + '"]'); if (el) el.focus({ preventScroll: true }); }
      else if (focusWire != null) { const el = Array.from(svg.querySelectorAll('.wire-hit')).find((n) => +n.getAttribute('data-wire') === focusWire); if (el) el.focus({ preventScroll: true }); }
    }
    paintMinimap();
    if (warnRef.current) {
      const wmsg = (st.warnings && st.warnings.length) ? st.warnings.join(' ') : '';
      const wel = warnRef.current;
      const wnorm = wmsg.replace(/[\d.]+/g, '#');
      const wNow = Date.now();
      const wShapeSame = wmsg && wel._lastNorm === wnorm && wNow - (wel._lastWarnAt || 0) < 1500; // only digit wobble (voltage readouts): keep old text, no DOM churn/flap
      if (wel._lastWarn !== wmsg && !wShapeSame && (wmsg || wNow - (wel._lastWarnAt || 0) >= 800)) { /* DOM-safe: text/classes only change on message change — no per-tick churn, no layer rebuild; holds stop appear/disappear flap near thresholds */
        wel._lastWarn = wmsg; wel._lastWarnAt = wNow; wel._lastNorm = wnorm; wel.textContent = wmsg;
        if (wmsg) wel.classList.add('armed'); // reserve the bar's height forever after first show: layout never shifts again
        wel.classList.toggle('show', !!wmsg);
        wel.classList.toggle('danger', /Short circuit/.test(wmsg));
        wel.classList.toggle('stress', !/Short circuit/.test(wmsg) && /⚡/.test(wmsg));
      }
    }
    paintInspectorPins();
    { // Guaranteed terminal logging: ANY runtime sketch error / stop transition lands in the terminal exactly once,
      // regardless of which path stopped the sketch (hook, compile catch, transport stop, sim halt).
      const se = st.sketchError || '';
      if (se && se !== sketchErrLogRef.current) {
        sketchErrLogRef.current = se;
        const lm = /^Line (\d+):/.exec(se);
        termLog('err', 'error[runtime]: ' + se + sketchFrame(S.current.code || '', lm ? +lm[1] : 0, 0), lm ? +lm[1] : 0);
      } else if (!se) sketchErrLogRef.current = '';
      const stoppedNow = !!st.sketchStopped;
      if (stoppedNow && !prevStoppedRef.current && !se) termLog('info', '■ Sketch stopped.');
      prevStoppedRef.current = stoppedNow;
    }
    if (clockRef.current) {
      const ct = (st.simMs / 1000).toFixed(1) + ' s';
      if (clockRef.current._lastClock !== ct) { clockRef.current._lastClock = ct; clockRef.current.textContent = ct; }
    }
    const shortEl = clockShortRef.current;
    if (shortEl) {
      const nowMs = Date.now();
      if (st.short) { if (!shortEl.classList.contains('on')) { shortEl.classList.add('on'); shortEl._shortSince = nowMs; } }
      else if (shortEl.classList.contains('on') && nowMs - (shortEl._shortSince || 0) >= 1000) shortEl.classList.remove('on'); /* 1s hold: SHORT never strobes on/off near the detection threshold */
    }
    if (plotRef.current && rightTabRef.current === 'plot') drawPlot(plotRef.current);
  }

  function paintInspectorPins() {
    const el = pinsRef.current; if (!el) return;
    const st = viewState();
    const inst = instById(st.selected);
    if (!inst || !st.nets || (st.selIds && st.selIds.size > 1)) { if (el._lastHtml) { el.replaceChildren(); el._lastHtml = ''; el._inspSig = ''; } return; } // pin volts are single-part only
    const def = compDef(inst.slug);
    let rows;
    if (isBreadboardSlug(inst.slug)) {
      const seen = new Set(); rows = [];
      const bbRows = L.bbSizeFor(inst.slug).rows;
      S.current.wires.forEach((w) => { [w.a, w.b].forEach((ep) => { if (ep.inst === inst.id && L.bbParseHole(ep.pin, bbRows) && !seen.has(ep.pin)) { seen.add(ep.pin); const ni = st.nets.netOf(inst.id, ep.pin); rows.push({ label: ep.pin, sub: 'strip ' + L.bbStripKey(ep.pin), v: ni >= 0 ? st.nets.list[ni].volts : null }); } }); });
      if (!rows.length) {
        const empty = '<p class="small muted">No holes wired yet — tap a hole to start a wire from the breadboard.</p>';
        if (el._lastHtml !== empty) { setHtmlMarkup(el, empty); el._lastHtml = empty; el._inspSig = 'bb-empty'; }
        return;
      }
    } else {
      rows = def.pins.map((p) => { const ni = st.nets.netOf(inst.id, p.id); return { pin: p.id, label: p.id, sub: p.name, v: ni >= 0 ? st.nets.list[ni].volts : null }; });
    }
    // Cheap signature gate: identical pin voltages skip the full HTML rebuild (was built every paint just to compare).
    const sig = inst.id + '|' + rows.map((r) => (r.v == null ? 'f' : r.v.toFixed(2))).join(',');
    if (el._inspSig === sig && el._lastHtml) return;
    el._inspSig = sig;
    let pinsHtml;
    if (isBreadboardSlug(inst.slug)) {
      pinsHtml = rows.map((r) => `<div class="insp-pin"><span><b>${esc(r.label)}</b> ${esc(r.sub)}</span><span class="mono" style="color:${wireColor(r.v, false)}">${r.v == null ? 'float' : r.v.toFixed(2) + ' V'}</span></div>`).join('');
    } else {
      pinsHtml = rows.map((r) => {
        const pct = r.v == null ? 0 : Math.max(0, Math.min(100, (r.v / 5) * 100));
        const col = wireColor(r.v, false);
        /* Display-only readout (wave238): clicking a live-voltage row must NOT start wiring.
           Wiring starts from canvas pins/labels or the explicit pin context menu only. */
        return `<div class="insp-pin">` +
          `<span class="insp-pin-l"><b>${esc(r.label)}</b> <span class="muted">${esc(r.sub)}</span></span>` +
          `<span class="insp-pin-r"><span class="insp-vbar"><i style="width:${pct.toFixed(0)}%;background:${col}"></i></span>` +
          `<span class="mono" style="color:${col}">${r.v == null ? 'float' : r.v.toFixed(2) + ' V'}</span></span></div>`;
      }).join('');
    }
    setHtmlMarkup(el, pinsHtml);
    el._lastHtml = pinsHtml;
  }

  function drawPlot(pc) {
    if (plotPausedRef.current) return;
    const ctx = pc.getContext('2d'); const W = pc.width, H = pc.height;
    ctx.clearRect(0, 0, W, H);
    const padL = 34, padR = 12, padT = 18, padB = 18;
    const gW = W - padL - padR, gH = H - padT - padB;
    const pts = S.current.plot;
    const win = computeScopeWindow(pts, scopeWindowRef.current, scopeYScaleRef.current);
    const ySpan = Math.max(0.1, win.yMax - win.yMin);
    // Vertical time divisions
    ctx.strokeStyle = 'rgba(128,128,128,.12)'; ctx.lineWidth = 1;
    for (let x = 0; x <= 7; x++) {
      const px = padL + (x / 7) * gW;
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, H - padB); ctx.stroke();
    }
    // Horizontal voltage divisions scaled by selected range
    ctx.fillStyle = 'rgba(160,168,180,.88)'; ctx.font = '13px ui-monospace, monospace';
    win.ticks.forEach((tv, i) => {
      const y = H - padB - ((tv - win.yMin) / ySpan) * gH;
      ctx.strokeStyle = i === 0 ? 'rgba(160,168,180,.35)' : 'rgba(128,128,128,.18)';
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      const lbl = tv >= 10 ? tv.toFixed(0) + 'V' : (Number.isInteger(tv) ? tv + 'V' : tv.toFixed(1) + 'V');
      ctx.fillText(lbl, 3, y + 4);
    });
    const chOn = scopeChannelsOnRef.current || { A0: true, A1: true, D9: true, D13: true };
    const chColors = { A0: PRESET_SIGNAL_PALETTE[0], A1: PRESET_SIGNAL_PALETTE[4], D9: PRESET_SIGNAL_PALETTE[5], D13: PRESET_SIGNAL_PALETTE[3] };
    const chPlot = S.current.chPlot || {};
    const trigV = scopeTriggerVRef.current;
    // Trigger reference line if configured
    if (trigV != null && Number.isFinite(trigV)) {
      const ty = H - padB - ((Math.max(win.yMin, Math.min(win.yMax, trigV)) - win.yMin) / ySpan) * gH;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(255,214,10,.78)';
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(padL, ty); ctx.lineTo(W - padR, ty); ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,10,.92)'; ctx.font = '11px ui-monospace, monospace';
      ctx.fillText(`TRIG ${trigV.toFixed(1)}V`, padL + 6, Math.max(padT + 10, ty - 4));
      ctx.restore();
    }
    if (!win.slice.length) {
      ctx.fillStyle = '#9aa3b2'; ctx.font = '14px sans-serif';
      ctx.fillText('Press ▶ Run on an analog circuit (A0) to stream live trace.', padL + 12, H - padB - 16);
      if (plotStatsRef.current) setHtmlMarkup(plotStatsRef.current, '<span>NOW <b>—</b></span><span>MIN <b>—</b></span><span>MAX <b>—</b></span><span>AVG <b>—</b></span>');
      return;
    }
    let minV = 99, maxV = -99, sumV = 0;
    for (let i = 0; i < win.slice.length; i++) { const v = win.slice[i]; if (v < minV) minV = v; if (v > maxV) maxV = v; sumV += v; }
    const nowV = win.slice[win.slice.length - 1], avgV = sumV / win.slice.length;
    if (plotStatsRef.current) {
      const pwm = measurePwmSignal(chPlot.D9 || [], 10); // 10 Hz: one scope sample per 100 ms sim tick
      setHtmlMarkup(plotStatsRef.current,
        `<span>NOW <b style="color:#30D158">${nowV.toFixed(2)}V</b></span>` +
        `<span>MIN <b>${minV.toFixed(2)}V</b></span>` +
        `<span>MAX <b>${maxV.toFixed(2)}V</b></span>` +
        `<span>AVG <b>${avgV.toFixed(2)}V</b></span>` +
        `<span>ΔV <b>${(maxV - minV).toFixed(2)}V</b></span>` +
        (pwm.dutyPct ? `<span title="D9 duty estimated from 10 Hz scope sampling${pwm.freqHz ? ' · ~' + pwm.freqHz + ' Hz (aliased)' : ''}">D9 <b style="color:#FF9F0A">${pwm.dutyPct}%</b></span>` : ''));
    }
    const denom = Math.max(1, scopeWindowRef.current - 1);
    const drawTrace = (rawPts, color, fillGrad) => {
      if (!rawPts || !rawPts.length) return;
      const sl = rawPts.length > scopeWindowRef.current ? rawPts.slice(rawPts.length - scopeWindowRef.current) : rawPts;
      ctx.beginPath();
      let lx = padL, ly = H - padB;
      sl.forEach((v, i) => {
        const x = padL + (i / denom) * gW;
        const y = H - padB - ((Math.max(win.yMin, Math.min(win.yMax, v)) - win.yMin) / ySpan) * gH;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        lx = x; ly = y;
      });
      ctx.strokeStyle = color; ctx.lineWidth = fillGrad ? 2.2 : 1.7; ctx.stroke();
      if (fillGrad) {
        const grad = ctx.createLinearGradient(0, padT, 0, H - padB);
        grad.addColorStop(0, 'rgba(48,209,88,.28)');
        grad.addColorStop(1, 'rgba(48,209,88,.01)');
        ctx.lineTo(lx, H - padB); ctx.lineTo(padL, H - padB); ctx.closePath();
        ctx.fillStyle = grad; ctx.fill();
      }
      ctx.beginPath(); ctx.arc(lx, ly, fillGrad ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      if (fillGrad) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke(); }
    };
    if (chOn.A0 !== false) drawTrace(win.slice, chColors.A0, true);
    ['A1', 'D9', 'D13'].forEach((ch) => {
      if (chOn[ch]) drawTrace(chPlot[ch], chColors[ch], false);
    });
    const mathOp = scopeMathOpRef.current;
    if (mathOp && mathOp !== 'off') { // math channel over A0 and A1, aligned to the newest samples
      const a0 = win.slice, a1 = chPlot.A1 || [];
      const n = Math.min(a0.length, a1.length);
      if (n > 1) drawTrace(scopeMathChannel(a0.slice(a0.length - n), a1.slice(a1.length - n), mathOp), '#FF5F56', false);
    }
    if (scopeCursorsOnRef.current) {
      const cInfo = computeCursorReadout(win.slice, cursorARef.current, cursorBRef.current);
      if (cInfo) {
        const xOf = (idx) => padL + (idx / Math.max(1, win.slice.length - 1)) * gW;
        [[xOf(cInfo.idxA), '#64D2FF', `C1 ${cInfo.vA.toFixed(2)}V`], [xOf(cInfo.idxB), '#BF5AF2', `C2 ${cInfo.vB.toFixed(2)}V`]].forEach(([cx, col, lbl]) => {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();
          ctx.fillStyle = col; ctx.font = '10.5px ui-monospace, monospace';
          ctx.fillText(lbl, Math.min(W - padR - 58, Math.max(padL + 2, cx + 3)), padT + 12);
          ctx.restore();
        });
        if (plotStatsRef.current) {
          setHtmlMarkup(plotStatsRef.current,
            `<span>C1 <b style="color:#64D2FF">${cInfo.vA.toFixed(2)}V</b></span>` +
            `<span>C2 <b style="color:#BF5AF2">${cInfo.vB.toFixed(2)}V</b></span>` +
            `<span>ΔV <b>${cInfo.deltaV.toFixed(2)}V</b></span>` +
            `<span>Δt <b>${cInfo.deltaSamples}t</b></span>`);
        }
      }
    }
  }

  /* ---------- run controls ---------- */
  function stopSim() {
    const st = S.current;
    st.running = false;
    if (st.timer) { clearInterval(st.timer); st.timer = null; }
    setRunningUi(false);
    scheduleAutosave(true);
  }
  function startSim(speedOverride) {
    const st = S.current;
    const spd = speedOverride || simSpeedRef.current || 1;
    if (st.timer) { clearInterval(st.timer); st.timer = null; }
    st.running = true; setRunningUi(true);
    if (!st.serial.length) logSerial('Schemarick sim boot · nodal solver active · ' + spd + 'x');
    st.timer = setInterval(() => {
      if (document.hidden) { // background tab: conserve battery by advancing only every Nth tick
        hiddenSkipRef.current++;
        if (hiddenSkipRef.current % visibilityThrottleMultiplier(true) !== 0) return;
      } else hiddenSkipRef.current = 0;
      try { tick(true); } catch (e) { stopSim(); logSerial('⚠ Simulation error: ' + (e && e.message ? e.message : e)); onToast('Simulation error — see Serial tab.'); }
    }, Math.round(100 / spd));
  }
  function cycleSimSpeed() {
    const next = simSpeedRef.current === 1 ? 2 : simSpeedRef.current === 2 ? 0.5 : 1;
    simSpeedRef.current = next; setSimSpeed(next);
    if (S.current.running) startSim(next);
    onToast('Simulation speed: ' + next + '×');
  }
  function setSelection(ids) {
    const st = S.current;
    const u = [...new Set((ids || []).filter((id) => instById(id)))];
    st.selIds = new Set(u);
    st.selected = u.length === 1 ? u[0] : null; // legacy single readers no-op safely in multi mode
    if (u.length) st.selWire = null;
    setSelectedIds(u); setSelectedId(st.selected);
    paintDynamic();
  }
  function toggleSelection(id) { const s = new Set(S.current.selIds || []); if (s.has(id)) s.delete(id); else s.add(id); setSelection([...s]); }
  function clearSelection() { setSelection([]); }
  function selectInstance(id) { setSelection(id ? [id] : []); }
  function showSelRect(r) {
    const svg = svgRef.current; if (!svg) return;
    const layer = svg.querySelector('#sel-rect-layer'); if (!layer) return;
    let el = selRectElRef.current;
    if (!el || !layer.contains(el)) { el = document.createElementNS('http://www.w3.org/2000/svg', 'rect'); el.setAttribute('class', 'sel-rect'); selRectElRef.current = el; }
    el.setAttribute('x', r.x0); el.setAttribute('y', r.y0); el.setAttribute('width', Math.max(0, r.x1 - r.x0)); el.setAttribute('height', Math.max(0, r.y1 - r.y0));
    if (el.parentNode !== layer) layer.appendChild(el);
    el.style.display = '';
  }
  function hideSelRect() { if (selRectElRef.current) selRectElRef.current.style.display = 'none'; }

  /* ---------- silky 120fps GPU-composited camera ---------- */
  function markCamMoving() {
    const svg = svgRef.current; if (!svg) return;
    if (!svg.classList.contains('cam-moving')) svg.classList.add('cam-moving');
    if (camIdleTimerRef.current) clearTimeout(camIdleTimerRef.current);
    camIdleTimerRef.current = setTimeout(() => {
      if (svgRef.current) svgRef.current.classList.remove('cam-moving');
      camIdleTimerRef.current = null; // rect cache kept (invalidated by resize/scroll observers, not idle)
    }, 140);
  }
  function cancelCamAnim() {
    const hadAnim = camAnimRef.current || wheelRafRef.current;
    if (camAnimRef.current) { cancelAnimationFrame(camAnimRef.current); camAnimRef.current = null; }
    if (wheelRafRef.current) { cancelAnimationFrame(wheelRafRef.current); wheelRafRef.current = null; }
    wheelTargetRef.current = null;
    if (hadAnim) maybeRepaintLabels(); /* interrupted tweens must not strand labels at the pre-animation counter-scale */
  }
  function clampCam(c) { return clampCamera(c); }
  function maybeRepaintLabels() {
    const fs = labelFontSize(S.current.cam && S.current.cam.k);
    if (labelFsRef.current !== fs) { labelFsRef.current = fs; paintDynamic(); }
  }
  /* Keyboard camera pan (WASD/arrows): cancels in-flight tweens so the step is never overwritten. */
  function panCamKeys(dir, shift) {
    cancelCamAnim(); markCamMoving();
    const cam = S.current.cam;
    const step = VIEW_W / cam.k * 0.1 * (shift ? 5 : 1);
    if (dir === 'left' || dir === 'a') cam.x -= step;
    else if (dir === 'right' || dir === 'd') cam.x += step;
    else if (dir === 'up' || dir === 'w') cam.y -= step;
    else if (dir === 'down' || dir === 's') cam.y += step;
    else return;
    applyCam();
  }
  function applyCam() {
    const cam = S.current.cam; const svg = svgRef.current; if (!svg) return;
    const { vw, vh } = clampCam(cam);
    let world = worldRef.current;
    if (!world || !svg.contains(world)) { world = svg.querySelector('#cam-world'); worldRef.current = world; }
    if (world) {
      const tx = (-cam.x * cam.k).toFixed(2);
      const ty = (-cam.y * cam.k).toFixed(2);
      world.setAttribute('transform', `translate(${tx} ${ty}) scale(${cam.k.toFixed(5)})`);
    }
    let vp = mmVpRef.current;
    if (minimapRef.current && (!vp || !minimapRef.current.contains(vp))) { vp = minimapRef.current.querySelector('#mm-viewport'); mmVpRef.current = vp; }
    if (vp) { vp.setAttribute('x', cam.x.toFixed(1)); vp.setAttribute('y', cam.y.toFixed(1)); vp.setAttribute('width', vw.toFixed(1)); vp.setAttribute('height', vh.toFixed(1)); }
    if (zoomLabelRef.current) zoomLabelRef.current.textContent = Math.round(cam.k * 100) + '%';
  }
  function animateCamTo(target, animate = true) {
    cancelCamAnim();
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) {
      S.current.cam = { x: target.x, y: target.y, k: L.clamp(target.k, K_MIN, K_MAX) };
      applyCam();
      maybeRepaintLabels();
      return;
    }
    const start = { ...S.current.cam };
    const end = { x: target.x, y: target.y, k: L.clamp(target.k, K_MIN, K_MAX) };
    clampCam(end);
    const t0 = performance.now();
    const dur = 180;
    const step = (now) => {
      markCamMoving();
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      S.current.cam = {
        x: start.x + (end.x - start.x) * e,
        y: start.y + (end.y - start.y) * e,
        k: start.k + (end.k - start.k) * e
      };
      applyCam();
      if (p < 1) camAnimRef.current = requestAnimationFrame(step);
      else { camAnimRef.current = null; maybeRepaintLabels(); }
    };
    camAnimRef.current = requestAnimationFrame(step);
  }
  function getSvgRect(cached) {
    const el = svgRef.current; if (!el) return null;
    if (cached && svgRectRef.current) return svgRectRef.current;
    const r = el.getBoundingClientRect();
    svgRectRef.current = r;
    return r;
  }
  function clientToWorldWithCam(cx, cy, cam, r) {
    if (!r || !r.width || !r.height) return [0, 0];
    const s = Math.min(r.width / VIEW_W, r.height / VIEW_H) || 1;
    const vx = (cx - r.left - (r.width - VIEW_W * s) / 2) / s;
    const vy = (cy - r.top - (r.height - VIEW_H * s) / 2) / s;
    return screenToWorld(vx, vy, cam);
  }
  function pointToWorld(cx, cy, el) {
    if (el && el !== svgRef.current) {
      try { const m = el.getScreenCTM(); if (m) { const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; } } catch (e) { reportCaughtError('Studio', e); }
    }
    const r = getSvgRect(true); // cached rect (was fresh gBCR per pointermove -> forced layout on every move)
    return clientToWorldWithCam(cx, cy, S.current.cam, r);
  }
  function zoomAtWorld(wx, wy, factor) {
    cancelCamAnim();
    markCamMoving();
    const cam = S.current.cam, k2 = L.clamp(cam.k * factor, K_MIN, K_MAX), r = cam.k / k2;
    cam.x = wx - (wx - cam.x) * r; cam.y = wy - (wy - cam.y) * r; cam.k = k2; applyCam(); // label repaint deferred to pinch end (endDrag): per-move full paintDynamic on bucket flips
  }
  function zoomAtClient(cx, cy, f) { const [wx, wy] = pointToWorld(cx, cy); zoomAtWorld(wx, wy, f); }
  function smoothWheelZoom(cx, cy, factor) {
    if (camAnimRef.current) { cancelAnimationFrame(camAnimRef.current); camAnimRef.current = null; }
    const r = getSvgRect(true);
    const tgt = wheelTargetRef.current || { ...S.current.cam };
    const [wx, wy] = clientToWorldWithCam(cx, cy, tgt, r);
    const k2 = L.clamp(tgt.k * factor, K_MIN, K_MAX);
    const ratio = tgt.k / k2;
    tgt.x = wx - (wx - tgt.x) * ratio;
    tgt.y = wy - (wy - tgt.y) * ratio;
    tgt.k = k2;
    clampCam(tgt);
    wheelTargetRef.current = tgt;
    if (!wheelRafRef.current) {
      wheelLastTsRef.current = performance.now();
      const loop = (now) => {
        const target = wheelTargetRef.current;
        if (!target) { wheelRafRef.current = null; return; }
        markCamMoving();
        const dt = Math.min(0.05, Math.max(0.004, (now - wheelLastTsRef.current) / 1000));
        wheelLastTsRef.current = now;
        const alpha = 1 - Math.exp(-dt * 26);
        const cam = S.current.cam;
        cam.x += (target.x - cam.x) * alpha;
        cam.y += (target.y - cam.y) * alpha;
        cam.k += (target.k - cam.k) * alpha;
        const done = Math.abs(target.k - cam.k) < 0.0005 && Math.abs(target.x - cam.x) < 0.15 && Math.abs(target.y - cam.y) < 0.15;
        if (done) {
          cam.x = target.x; cam.y = target.y; cam.k = target.k;
          applyCam();
          wheelTargetRef.current = null;
          wheelRafRef.current = null;
          maybeRepaintLabels();
          paintMinimap(); /* refresh framing once the zoom settles (paused panning otherwise strands the rect) */
          return;
        }
        applyCam();
        wheelRafRef.current = requestAnimationFrame(loop);
      };
      wheelRafRef.current = requestAnimationFrame(loop);
    }
  }
  function worldPerPx() {
    const r = getSvgRect(true); if (!r) return 1;
    const cam = S.current.cam;
    return (Math.min(r.width / VIEW_W, r.height / VIEW_H) * cam.k) || 1;
  }
  function toggleSnap() { S.current.snap = !S.current.snap; setSnapUi(S.current.snap); onToast('Grid snap ' + (S.current.snap ? 'on' : 'off')); }
  function zoomCentre(f) {
    const cam = wheelTargetRef.current || S.current.cam;
    const cx = cam.x + VIEW_W / cam.k / 2, cy = cam.y + VIEW_H / cam.k / 2;
    const k2 = L.clamp(cam.k * f, K_MIN, K_MAX);
    animateCamTo({ k: k2, x: cx - VIEW_W / k2 / 2, y: cy - VIEW_H / k2 / 2 }, true);
  }
  function setZoomExact(k2) {
    const cam = S.current.cam;
    const cx = cam.x + VIEW_W / cam.k / 2, cy = cam.y + VIEW_H / cam.k / 2;
    animateCamTo({ k: k2, x: cx - VIEW_W / k2 / 2, y: cy - VIEW_H / k2 / 2 }, true);
  }
  function fitView(pad = 50, animate = true) {
    const insts = S.current.instances;
    if (!insts.length) { animateCamTo({ x: 0, y: 0, k: 1 }, animate); return; }
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    insts.forEach((i) => { const d = effDims(i); minX = Math.min(minX, i.x); minY = Math.min(minY, i.y); maxX = Math.max(maxX, i.x + d.w); maxY = Math.max(maxY, i.y + d.h); });
    const bw = Math.max(60, maxX - minX), bh = Math.max(60, maxY - minY);
    const k = L.clamp(Math.min(VIEW_W / (bw + 2 * pad), VIEW_H / (bh + 2 * pad)), K_MIN, 1.8);
    animateCamTo({ k, x: (minX + maxX) / 2 - VIEW_W / k / 2, y: (minY + maxY) / 2 - VIEW_H / k / 2 }, animate);
  }
  function centerOnInstance(inst) {
    if (!inst) { fitView(); return; }
    const d = effDims(inst);
    const k = Math.max(S.current.cam.k, 1.0);
    animateCamTo({ k, x: inst.x + d.w / 2 - VIEW_W / k / 2, y: inst.y + d.h / 2 - VIEW_H / k / 2 }, true);
  }
  function centreCamAt(wx, wy) { cancelCamAnim(); markCamMoving(); const cam = S.current.cam; cam.x = wx - VIEW_W / cam.k / 2; cam.y = wy - VIEW_H / cam.k / 2; applyCam(); }
  function onMmDown(e) {
    if (e.button > 0 || mmDragRef.current != null) return; // primary pointer only: a second touch must not steal the drag
    const [wx, wy] = pointToWorld(e.clientX, e.clientY, minimapRef.current);
    const cam = S.current.cam;
    mmGrabRef.current = { x: cam.x + VIEW_W / cam.k / 2 - wx, y: cam.y + VIEW_H / cam.k / 2 - wy };
    centreCamAt(wx + mmGrabRef.current.x, wy + mmGrabRef.current.y);
    mmDragRef.current = e.pointerId;
    try { minimapRef.current.setPointerCapture(e.pointerId); } catch (err) { reportCaughtError('Studio', err); }
  }
  function onMmMove(e) {
    if (mmDragRef.current !== e.pointerId) return;
    const [wx, wy] = pointToWorld(e.clientX, e.clientY, minimapRef.current);
    const g = mmGrabRef.current;
    centreCamAt(wx + (g ? g.x : 0), wy + (g ? g.y : 0));
  }
  function endMm(e) { if (mmDragRef.current === e.pointerId) { mmDragRef.current = null; mmGrabRef.current = null; paintMinimap(); } }
  function paintMinimap() {
    const mm = minimapRef.current; if (!mm) return;
    const st2 = viewState();
    try {
      const cam = st2.cam;
      let x0 = cam.x, y0 = cam.y, x1 = cam.x + VIEW_W / cam.k, y1 = cam.y + VIEW_H / cam.k;
      st2.instances.forEach((i) => { const d = effDims(i); x0 = Math.min(x0, i.x); y0 = Math.min(y0, i.y); x1 = Math.max(x1, i.x + d.w); y1 = Math.max(y1, i.y + d.h); });
      const padX = (x1 - x0) * 0.08 + 20, padY = (y1 - y0) * 0.08 + 20;
      const vb = `${(x0 - padX).toFixed(1)} ${(y0 - padY).toFixed(1)} ${(x1 - x0 + padX * 2).toFixed(1)} ${(y1 - y0 + padY * 2).toFixed(1)}`;
      if (!mmDragRef.current && mm._vb !== vb) { mm.setAttribute('viewBox', vb); mm._vb = vb; }
    } catch (e) { reportCaughtError('Studio', e); }
    if (!mm._mml) mm._mml = { comps: mm.querySelector('#mm-comps'), wires: mm.querySelector('#mm-wires') };
    const comps = mm._mml.comps; const wires = mm._mml.wires;
    // PERF: minimap geometry only changes with layout/selection — skip DOM rebuilds on plain sim ticks.
    // Numeric fingerprint incl. SCALE (old string sig omitted it → resized parts stale on minimap).
    let mh = 5381;
    mh = mixNum(mh, st2.instances.length); mh = mixNum(mh, st2.wires.length);
    if (st2.selIds) for (const sid of st2.selIds) mh = mixNum(mh, (parseInt(String(sid).slice(1), 10) || 0) + 3);
    else if (st2.selected) mh = mixNum(mh, parseInt(String(st2.selected).slice(1), 10) || 0);
    for (const i of st2.instances) { mh = mixNum(mh, parseInt(String(i.id).slice(1), 10) || 0); mh = hashStr(i.slug, mh); mh = mixNum(mh, Math.round(i.x * 4)); mh = mixNum(mh, Math.round(i.y * 4)); mh = mixNum(mh, i.rot || 0); mh = mixNum(mh, Math.round(instScale(i) * 100)); }
    for (const w of st2.wires) { mh = mixNum(mh, parseInt(String(w.a.inst).slice(1), 10) || 0); mh = hashStr(w.a.pin, mh); mh = mixNum(mh, parseInt(String(w.b.inst).slice(1), 10) || 0); mh = hashStr(w.b.pin, mh); mh = hashStr(w.color || '', mh); if (w.waypoints) for (const p of w.waypoints) { mh = mixNum(mh, Math.round(p[0])); mh = mixNum(mh, Math.round(p[1])); } }
    const mmSig = String(mh);
    if (mm._sig === mmSig && comps && wires) return;
    mm._sig = mmSig;
    if (comps) setSvgMarkup(comps, st2.instances.map((i) => {
      const d = effDims(i); const sel = st2.selIds ? st2.selIds.has(i.id) : st2.selected === i.id;
      const fill = pcbFillOf(bySlug.get(i.slug)) || 'var(--surface-2)';
      return `<rect x="${i.x}" y="${i.y}" width="${d.w}" height="${d.h}" rx="12" fill="${fill}" stroke="${sel ? '#fff' : 'rgba(255,255,255,.35)'}" stroke-width="1.5" vector-effect="non-scaling-stroke" opacity="0.92" pointer-events="none"/>`;
    }).join(''));
    if (wires) setSvgMarkup(wires, st2.wires.map((w) => {
      const pa = epPosOf(w.a), pb = epPosOf(w.b); // free ends OK (was pinPosOf(a,...) — crashes on null inst)
      if (w.waypoints && w.waypoints.length) {
        const pts = [pa, ...w.waypoints, pb].map((p) => `${p[0]},${p[1]}`).join(' ');
        return `<polyline points="${pts}" fill="none" stroke="${w.color || '#30D158'}" stroke-width="1.35" vector-effect="non-scaling-stroke" opacity="0.88" pointer-events="none"/>`;
      }
      return `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" stroke="${w.color || '#30D158'}" stroke-width="1.35" vector-effect="non-scaling-stroke" opacity="0.88" pointer-events="none"/>`;
    }).join(''));
  }

  function switchTool(next) {
    if (next === S.current.toolMode) return;
    // Clean reset of any in-progress interaction before the tool changes (0038).
    S.current.pendingPin = null; S.current.pendingFree = null; S.current.pendingWaypoints = [];
    hideSelRect(); selRectRef.current = null;
    dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null;
    panRef.current = null; pinchRef.current = null;
    if (moveRafRef.current) { cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null; }
    moveEvRef.current = null;
    if (longPressRef.current) { clearTimeout(longPressRef.current.timer); longPressRef.current = null; }
    setToolMode(next);
    S.current.toolMode = next;
    S.current.holeMode = next === 'hole';
    paintDynamic();
  }

  /* ---------- resizable left & right studio sidebars ---------- */
  function startPartsResize(e) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    partsResizeRef.current = { startX: e.clientX, startW: partsWidth };
    const onMove = (ev) => {
      if (!partsResizeRef.current) return;
      const next = Math.round(L.clamp(partsResizeRef.current.startW + (ev.clientX - partsResizeRef.current.startX), 190, 460));
      setPartsWidth(next);
      svgRectRef.current = null;
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      document.body.style.cursor = '';
      if (partsResizeRef.current) {
        setPartsWidth((w) => { try { localStorage.setItem('schemarick:parts-w', String(w)); } catch (err) { reportCaughtError('Studio', err); } return w; });
      }
      partsResizeRef.current = null;
      svgRectRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
  function startRightResize(e) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    rightResizeRef.current = { startX: e.clientX, startW: rightWidth };
    const onMove = (ev) => {
      if (!rightResizeRef.current) return;
      const next = Math.round(L.clamp(rightResizeRef.current.startW + (rightResizeRef.current.startX - ev.clientX), 270, 680));
      setRightWidth(next);
      svgRectRef.current = null;
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      document.body.style.cursor = '';
      if (rightResizeRef.current) {
        setRightWidth((w) => { try { localStorage.setItem('schemarick:right-w', String(w)); } catch (err) { reportCaughtError('Studio', err); } return w; });
      }
      rightResizeRef.current = null;
      svgRectRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  /* ---------- init ---------- */
  useEffect(() => {
    mountedRef.current = true;
    let autoTimer = null;
    // 0036: async continuations are tied to this Studio instance's lifetime.
    const abortScope = createAbortScope(undefined, 'Studio unmounted');
    abortScopeRef.current = abortScope;
    /* 0783: only surface the progress bar once startup is actually slow (>500 ms). */
    startupSlowTimerRef.current = setTimeout(() => { if (!abortScope.signal.aborted) setStartupSlow(true); }, 500);
    const finishStartupProgress = () => {
      if (startupSlowTimerRef.current) { clearTimeout(startupSlowTimerRef.current); startupSlowTimerRef.current = null; }
      setStartupSlow(false);
      setStartupProgressUi(null);
    };
    // 0043: background engines get explicit mount/suspend/resume/dispose hooks.
    const lifecycle = new LifecycleRegistry();
    lifecycleRef.current = lifecycle;
    let simSuspended = false;
    lifecycle.register(new LifecycleController('autosave', {
      suspend: () => flushAutosaveRef.current(),
      dispose: () => { const a = autosaveRef.current; if (a.timer) { clearTimeout(a.timer); a.timer = null; } }
    }));
    lifecycle.register(new LifecycleController('simulation-loop', {
      suspend: () => { simSuspended = !!S.current.running; if (S.current.timer) { clearInterval(S.current.timer); S.current.timer = null; } },
      resume: () => { if (simSuspended) startSim(); simSuspended = false; },
      dispose: () => { stopSim(); }
    }));
    lifecycle.register(new LifecycleController('camera-motion', {
      dispose: () => { cancelCamAnim(); if (camIdleTimerRef.current) { clearTimeout(camIdleTimerRef.current); camIdleTimerRef.current = null; } }
    }));
    void lifecycle.mountAll();
    const onLifecycleVisibility = () => { if (document.visibilityState === 'hidden') void lifecycle.suspendAll(); else void lifecycle.resumeAll(); };
    document.addEventListener('visibilitychange', onLifecycleVisibility);

    // 0049: deterministic startup sequence with explicit progress and timeout recovery.
    let restored = false;
    const startupSteps = [
      {
        id: 'telemetry', label: 'Telemetry', required: false,
        run: () => {
          try {
            initializeTelemetry({
              storage: typeof localStorage !== 'undefined' ? localStorage : null,
              endpoint: (import.meta.env && import.meta.env.VITE_TELEMETRY_ENDPOINT) || null
            });
          } catch (e) { logEvent('WARN', 'startup', 'Telemetry init failed: ' + (e && e.message ? e.message : String(e))); }
        }
      },
      {
        id: 'self-check', label: 'Startup self-check', required: false,
        run: () => {
          try {
            const savedProjects = loadProjectsIndex();
            let latestProjectSchema = null;
            if (savedProjects.length) {
              try { const parsed = JSON.parse(savedProjects[0].json); latestProjectSchema = parsed && typeof parsed.version === 'number' ? parsed.version : null; } catch (e) { latestProjectSchema = null; }
            }
            const wasmStatus = getWasmStatus();
            const capabilities = detectBrowserCapabilities();
            const startupReport = runStartupSelfCheck({
              catalogSize: CATALOG.length,
              storage: { localStorage: capabilities.capabilities['local-storage'].supported, indexedDb: capabilities.capabilities.indexeddb.supported },
              wasm: { loaded: wasmStatus.loaded, faultCount: wasmStatus.faultCount, disabledDueToFaults: wasmStatus.disabledDueToFaults },
              latestProjectSchema,
              supportedProjectSchema: 2 // serializeCircuit emits schema version 2
            });
            logEvent(startupReport.status === 'fail' ? 'ERROR' : startupReport.status === 'degraded' ? 'WARN' : 'INFO', 'startup', summarizeStartupReport(startupReport));
            if (capabilities.missing.length) logEvent('INFO', 'startup', describeCapabilities(capabilities));
          } catch (e) { reportCaughtError('Studio', e); /* self-check is diagnostic only and must never block startup */ }
        }
      },
      {
        id: 'restore-project', label: 'Restore project', timeoutMs: 20000,
        run: async ({ signal }) => {
          let ok = false;
          const hashM = /#p=([A-Za-z0-9._-]+)/.exec(location.hash || '');
          const shareCode = (hashM && hashM[1]) || shareState;
          if (shareCode) {
            try {
              const data = (shareCode.startsWith('S1.') || shareCode.startsWith('S0.'))
                ? await abortable(decodeShareCode(shareCode), signal)
                : JSON.parse(decodeURIComponent(escape(atob(shareCode.replace(/-/g, '+').replace(/_/g, '/')))));
              if (!signal?.aborted) {
                ok = loadCircuitData(data, 'shared link');
                if (ok) { onToast('Shared circuit loaded.'); if (hashM) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { reportCaughtError('Studio', e); } } }
              }
            } catch (e) { if (!isCancellation(e)) onToast('Could not decode shared circuit link.'); }
          }
          if (!ok && presetId) {
            const p = D.PRESETS.find((x) => x.id === presetId);
            if (p) { loadPreset(p); ok = true; }
          }
          if (!ok && addSlug && bySlug.has(addSlug)) {
            loadPreset(D.PRESETS[0]); ok = true;
            const inst = newInstance(addSlug, 620, 260, {});
            if (inst) { selectInstance(inst.id); onToast('Added ' + bySlug.get(addSlug).name + ' — click two pins to wire.'); }
          }
          if (!ok && !addSlug && !presetId) {
            try {
              const storage = typeof localStorage !== 'undefined' ? localStorage : null;
              const session = beginSession(storage, sessionIdRef.current);
              let saved = null;
              if (storage) {
                const raw = storage.getItem('schemarick:autosave');
                if (raw) { const parsed = JSON.parse(raw); if (parsed && Array.isArray(parsed.instances) && parsed.instances.length) saved = parsed; }
              }
              if (!saved && session.crashed) {
                const recovered = await abortable(idbRestoreLatestRecovery('studio'), signal);
                saved = typeof recovered === 'string' ? JSON.parse(recovered) : recovered;
              }
              if (signal?.aborted) return;
              if (saved) {
                const keep = !session.crashed || await askConfirm({
                  title: 'Recover unsaved work?',
                  message: 'Schemarick did not close cleanly last time.',
                  detail: 'Recover the autosaved circuit from the previous session, or discard it and start fresh.',
                  confirmLabel: 'Recover',
                  cancelLabel: 'Discard'
                });
                if (keep) {
                  ok = loadCircuitData(saved, session.crashed ? 'recovered circuit' : 'autosaved circuit');
                  if (ok) onToast(session.crashed ? 'Recovered unsaved work from the previous session.' : 'Restored your last circuit.');
                }
              }
            } catch (e) { if (!isCancellation(e)) reportCaughtError('Studio', e); /* crash recovery is best-effort and must never block startup */ }
          }
          if (!ok) loadPreset(D.PRESETS[0]);
          restored = true;
        }
      },
      {
        id: 'first-paint', label: 'Render workspace',
        run: () => {
          if (!mountedRef.current || abortScope.signal.aborted) return;
          tick(false);
          applyCam();
          if (presetId && !tutor && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            autoTimer = setTimeout(() => { if (mountedRef.current) startSim(); }, 350);
          }
        }
      }
    ];
    void runStartupSequence(startupSteps, {
      signal: abortScope.signal,
      defaultTimeoutMs: 15000,
      onProgress: (progress) => {
        startupProgressRef.current = progress;
        if (!abortScope.signal.aborted) {
          setStartupPhase(progress.phase + ':' + progress.percent);
          setStartupProgressUi({ percent: typeof progress.percent === 'number' ? progress.percent : null, label: progress.label || progress.stepId || progress.phase });
        }
        if (progress.phase === 'step-failed' || progress.phase === 'step-timeout') {
          logEvent('WARN', 'startup', (progress.label || progress.stepId || 'step') + ': ' + (progress.message || progress.status || 'failed'));
        }
      }
    }).then((report) => {
      finishStartupProgress();
      if (abortScope.signal.aborted) return;
      if (!report.ok) { // timeout recovery: never leave an empty shell
        if (!restored) { try { loadPreset(D.PRESETS[0]); } catch (e) { reportCaughtError('Studio', e); } }
        try { tick(false); applyCam(); } catch (e) { reportCaughtError('Studio', e); }
      }
      if (report.recovery.length) onToast('Startup: ' + report.recovery[0]);
      logEvent(report.ok ? 'INFO' : 'WARN', 'startup', summarizeStartupSequence(report));
    }).catch((e) => { finishStartupProgress(); reportCaughtError('Studio', e); });
    return () => {
      finishStartupProgress();
      mountedRef.current = false;
      abortScope.dispose();
      if (abortScopeRef.current === abortScope) abortScopeRef.current = null;
      document.removeEventListener('visibilitychange', onLifecycleVisibility);
      void lifecycle.disposeAll();
      if (lifecycleRef.current === lifecycle) lifecycleRef.current = null;
      cancelCamAnim(); if (camIdleTimerRef.current) clearTimeout(camIdleTimerRef.current); if (autoTimer) clearTimeout(autoTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* silky wheel zoom & trackpad pinch */
  useEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const onResize = () => { svgRectRef.current = null; };
    const h = (e) => {
      e.preventDefault();
      setCtxMenu(null);
      if (!e.ctrlKey && (S.current.toolMode || 'select') === 'select') { // Select mode: wheel/trackpad-scroll pans BOTH axes (Shift+wheel = sideways); Ctrl+wheel still zooms
        const dm = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
        let dx = e.deltaX, dy = e.deltaY;
        if (e.shiftKey) { dx += dy; dy = 0; }
        if (dx || dy) {
          cancelCamAnim(); markCamMoving();
          const wpp = worldPerPx();
          S.current.cam.x += L.clamp(dx, -240, 240) * dm / wpp;
          S.current.cam.y += L.clamp(dy, -240, 240) * dm / wpp;
          applyCam();
        }
        return;
      }
      if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > 2)) { // Shift+wheel / trackpad horizontal scroll pans sideways (non-Select tools)
        const dm = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
        const dPan = L.clamp(e.shiftKey ? e.deltaY + e.deltaX : e.deltaX, -240, 240) * dm;
        cancelCamAnim(); markCamMoving();
        S.current.cam.x += dPan / worldPerPx(); applyCam();
        return;
      }
      // Trackpad pinch sets ctrlKey=true with smaller deltaY; normalize smoothly
      const normF = e.ctrlKey ? 0.0085 : (e.deltaMode === 1 ? 0.045 : e.deltaMode === 2 ? 0.45 : 0.0018);
      const clampedDy = L.clamp(e.deltaY, -240, 240);
      smoothWheelZoom(e.clientX, e.clientY, Math.exp(-clampedDy * normF));
    };
    svg.addEventListener('wheel', h, { passive: false });
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, { capture: true }); // page scroll invalidates the cached svg rect
    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(onResize);
      ro.observe(svg);
    }
    return () => { svg.removeEventListener('wheel', h); window.removeEventListener('resize', onResize); window.removeEventListener('scroll', onResize, { capture: true }); if (ro) ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e) => {
      const ae0 = document.activeElement; const tag0 = (ae0 && ae0.tagName) || '';
      const typing0 = tag0 === 'INPUT' || tag0 === 'SELECT' || tag0 === 'TEXTAREA' || (ae0 && ae0.isContentEditable);
      // 0008: one shared undo history across linked views - Ctrl/Cmd+Z works from Breadboard, Schematic and PCB alike.
      if (!typing0 && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (!typing0 && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (viewModeRef.current !== 'breadboard') return;
      const ae = document.activeElement; const tag = (ae && ae.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (ae && ae.isContentEditable);
      if (e.key === 'Escape') {
        if (zenStateRef.current.active) { toggleZen(); return; }
        setFileMenuOpen(false); setZoomMenuOpen(false); setCtxMenu(null); setShortcutsOpen(false); setDocsDrawerOpen(false);
        if (dragRef.current || cpDragRef.current || freeDragRef.current) { cancelActiveDrags(); return; } // 0006: abort the drag, restore geometry, record nothing
        if (paramSnapRef.current) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); else { commitUndoGesture(); paramSnapRef.current = null; } return; } // in-flight slider edit: settle as one entry
        if (selRectRef.current) { selRectRef.current = null; hideSelRect(); return; } // cancel drag-select (selection untouched)
        if (S.current.pendingPin || S.current.pendingFree) { cancelWiring(); return; }
      }
      if (e.code === 'Space' && !typing && tag !== 'BUTTON' && !(ae && ae.classList && ae.classList.contains && (ae.classList.contains('pin') || ae.classList.contains('comp-body')))) {
        if (!e.repeat) { spaceRef.current = true; e.preventDefault(); if (svgRef.current) svgRef.current.classList.add('space-pan'); }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'g' || e.key === 'G') && rightTab === 'code') { e.preventDefault(); setGotoVal(String(caret.ln)); setGotoOpen(true); return; } // Ctrl+G: go to line (IDE)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setQpMode('actions'); setQpQ(''); setQpIdx(0); setQpOpen(true); return; } // Ctrl+Shift+P: action palette
      if (typing) return;
      if (e.key === '?') { e.preventDefault(); setShortcutsOpen((o) => !o); return; } // ? toggles the shortcut cheat-sheet
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelection(S.current.instances.map((i) => i.id)); return; } // select all parts (typing guard above keeps editor Ctrl+A native)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copySelection(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'x') { e.preventDefault(); cutSelection(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'v') { e.preventDefault(); pasteClipboard(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); return; } // VSCode-style duplicate line/part
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === 'Enter') { e.preventDefault(); setRightOpen(true); setRightTab('code'); openLibraryBrowser(); return; } // Ctrl+Enter = browse ALL library sources
      if (e.key === '[') { scaleSelection(0.9); return; }
      if (e.key === ']') { scaleSelection(1 / 0.9); return; }
      if (e.key === 'Escape' && scaleSnapRef.current) { commitScaleGesture(); } // settle the resize as one entry instead of dropping it
      if (e.key === 'v' || e.key === 'V') { switchTool('select'); return; }
      if (e.key === 'h' || e.key === 'H') { switchTool('pan'); return; }
      if (e.key === 'b' || e.key === 'B') { switchTool(S.current.toolMode === 'hole' ? 'select' : 'hole'); return; }
      if (e.key === 'r' || e.key === 'R') { if (S.current.selected) rotateInstance(S.current.selected, e.shiftKey ? -1 : 1); return; }
      if (e.key === 'g' || e.key === 'G') { toggleSnap(); return; }
      if (e.key === '+' || e.key === '=') { zoomCentre(1.25); return; }
      if (e.key === '-' || e.key === '_') { zoomCentre(1 / 1.25); return; }
      if (e.key === '0') { setZoomExact(1); return; }
      if (e.key === 'f' || e.key === 'F') { fitView(); return; }
      if (e.key === 'c' || e.key === 'C') { centerOnInstance(instById(S.current.selected)); return; }
      if (e.key === 'Home') { e.preventDefault(); fitView(); return; }
      if ('wasdWASD'.indexOf(e.key) >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) { panCamKeys(e.key.toLowerCase(), e.shiftKey); return; }
      if (e.key.indexOf('Arrow') === 0 && !e.ctrlKey && !e.metaKey && !e.altKey && ae !== svgRef.current && !(ae && ae.classList && ae.classList.contains && (ae.classList.contains('pin') || ae.classList.contains('comp-body') || ae.classList.contains('wire-hit')))) { panCamKeys(e.key.slice(5).toLowerCase(), e.shiftKey); e.preventDefault(); return; } // arrows pan everywhere except on a part/pin (there they nudge) or the canvas itself (handled locally)
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const st = S.current;
      if (e.key === 'Delete' && e.shiftKey && st.selected && !(st.selIds && st.selIds.size > 1)) { e.preventDefault(); deleteInstanceKeepWires(st.selected); return; } // Shift+Del: delete part, JOIN its wires
      if (st.pendingPin && e.key === 'Backspace') {
        e.preventDefault();
        if (st.pendingWaypoints.length) undoLastCheckpoint();
        else cancelWiring();
        return;
      }
      if (st.selIds && st.selIds.size > 1) {
        deleteInstances([...st.selIds]);
      } else if (st.selWire != null && st.wires[st.selWire]) {
        deleteWireByIdx(st.selWire);
      } else if (st.selected) {
        deleteInstanceById(st.selected);
      }
    };
    const onKeyUp = (e) => { if (e.code === 'Space') { spaceRef.current = false; if (svgRef.current) svgRef.current.classList.remove('space-pan'); } if (e.key === '[' || e.key === ']') commitScaleGesture(); };
    const onBlur = () => { spaceRef.current = false; if (svgRef.current) { svgRef.current.classList.remove('space-pan'); delete svgRef.current.dataset.drag; } if (longPressRef.current) { clearTimeout(longPressRef.current.timer); longPressRef.current = null; } pointersRef.current.clear(); pinchRef.current = null; panRef.current = null; cancelActiveDrags(); selRectRef.current = null; hideSelRect(); setCtxMenu(null); };
    const onWinPointerEnd = (e) => { pointersRef.current.delete(e.pointerId); if (mmDragRef.current === e.pointerId) mmDragRef.current = null; };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onWinPointerEnd);
    window.addEventListener('pointercancel', onWinPointerEnd);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onWinPointerEnd);
      window.removeEventListener('pointercancel', onWinPointerEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- wire checkpoint & studio action helpers ---------- */
  function cancelWiring(silent) {
    S.current.pendingPin = null;
    S.current.pendingFree = null;
    S.current.pendingWaypoints = [];
    paintDynamic();
    setBump((b) => b + 1);
    if (!silent) onToast('Wiring cancelled.');
  }
  function placePendingCheckpoint(rawPt) {
    const st = S.current;
    if (!st.pendingPin) return;
    const inst = instById(st.pendingPin.inst);
    if (!inst) return;
    const p0 = pinPosOf(inst, st.pendingPin.pin);
    const anchor = st.pendingWaypoints.length ? st.pendingWaypoints[st.pendingWaypoints.length - 1] : p0;
    const { pt } = snapCheckpoint(rawPt, anchor);
    if (Math.hypot(pt[0] - anchor[0], pt[1] - anchor[1]) < 6) return;
    if (st.pendingWaypoints.length >= 24) { onToast('Max 24 checkpoints per wire.'); return; }
    st.pendingWaypoints.push(pt);
    cpPlacedAtRef.current = Date.now();
    paintWires();
    setBump((b) => b + 1);
  }
  function undoLastCheckpoint() {
    const st = S.current;
    if (!st.pendingWaypoints.length) return;
    st.pendingWaypoints.pop();
    paintWires();
    setBump((b) => b + 1);
  }
  function addCheckpointToWire(wi, wx, wy) {
    const st = S.current;
    const w = st.wires[wi]; if (!w) return;
    const a = instById(w.a.inst), b = instById(w.b.inst); if (!a || !b) return;
    const pa = epPosOf(w.a), pb = epPosOf(w.b); // free ends OK (was pinPosOf(a,...) — crashes on null inst)
    const wps = w.waypoints ? w.waypoints.slice() : [];
    if (wps.length >= 24) { onToast('Max 24 checkpoints per wire.'); return; }
    const chain = [pa, ...wps, pb];
    let bestIdx = wps.length, bestDist = Infinity;
    for (let i = 0; i < chain.length - 1; i++) {
      const [x1, y1] = chain[i], [x2, y2] = chain[i + 1];
      const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
      const t = L.clamp(((wx - x1) * dx + (wy - y1) * dy) / len2, 0, 1);
      const dist = Math.hypot(wx - (x1 + t * dx), wy - (y1 + t * dy));
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    }
    const { pt } = snapCheckpoint([wx, wy], chain[bestIdx], chain[bestIdx + 1]);
    pushUndo();
    wps.splice(bestIdx, 0, pt);
    w.waypoints = wps;
    st.selWire = wi; st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]);
    paintDynamic(); paintMinimap(); markDirty(); setBump((b) => b + 1);
    onToast('Checkpoint added — drag handle to adjust.');
  }
  function removeWireCheckpoint(wi, ci) {
    const st = S.current;
    const w = st.wires[wi];
    if (!w || !w.waypoints || ci < 0 || ci >= w.waypoints.length) return;
    pushUndo();
    w.waypoints.splice(ci, 1);
    if (!w.waypoints.length) delete w.waypoints;
    paintDynamic(); paintMinimap(); markDirty(); setBump((b) => b + 1);
    onToast('Checkpoint removed.');
  }
  function resetWireRoute(wi) {
    const st = S.current;
    const w = st.wires[wi];
    if (!w || !w.waypoints || !w.waypoints.length) return;
    pushUndo();
    delete w.waypoints;
    paintDynamic(); paintMinimap(); markDirty(); setBump((b) => b + 1);
    onToast('Wire route reset to straight auto-path.');
  }
  function deleteWireByIdx(wi) {
    const st = S.current;
    if (wi == null || !st.wires[wi]) return;
    const nextWires = st.wires.filter((_, idx) => idx !== wi);
    const plan = planCircuitToPcbCopperSync(pcbStateRef.current, st.instances, nextWires, null, false);
    const performDelete = (dropOrphanCopper) => {
      pushUndo(undefined, 'Delete wire');
      st.wires.splice(wi, 1);
      if (dropOrphanCopper && plan.orphanNetIds.length > 0) {
        const orphanSet = new Set(plan.orphanNetIds);
        pcbStateRef.current = {
          ...pcbStateRef.current,
          tracks: pcbStateRef.current.tracks.filter((t) => !orphanSet.has(t.net)),
          vias: pcbStateRef.current.vias.filter((v) => !orphanSet.has(v.net))
        };
      }
      SIM.invalidateTopology(st);
      st.pendingFree = null;
      if (st.selWire === wi) st.selWire = null;
      else if (st.selWire != null && st.selWire > wi) st.selWire--;
      tick(false); setBump((b) => b + 1); onToast('Wire deleted across Board, Schematic & PCB — ⌘Z to undo.');
    };
    if (plan.requiresConfirmation) {
      void askConfirm({
        title: 'Synchronize PCB Copper Routing',
        message: 'Removing this wire leaves routed copper on the PCB. Remove the orphaned PCB copper tracks too?',
        detail: plan.summary,
        confirmLabel: 'Remove Wire & PCB Copper',
        cancelLabel: 'Cancel',
        danger: true
      }).then((ok) => {
        if (ok) performDelete(true);
      });
      return;
    }
    performDelete(false);
  }
  /* DEFAULT delete behavior: the part is removed but its WIRES STAY EXACTLY AS-IS — each wire
     endpoint that was on the part becomes a free-floating end fixed at that pin's world position
     (the wire keeps its drawn path/waypoints untouched; it just ends in mid-air where the part
     was). Free ends are electrically absent in the sim. A wire with BOTH ends on the deleted
     part (self-loop) is removed with it. One undo snapshot. */
  function deleteInstanceById(id) {
    const st = S.current;
    const inst = instById(id); if (!inst) return;
    pushUndo();
    let keptWires = 0;
    st.wires = st.wires.filter((w) => {
      const aHere = w.a.inst === id, bHere = w.b.inst === id;
      if (!aHere && !bHere) return true;
      if (aHere && bHere) return false; // self-loop on the deleted part only — nothing to leave behind
      if (aHere) { const pos = pinPosOf(inst, w.a.pin); w.a = { inst: null, pin: null, x: Math.round(pos[0]), y: Math.round(pos[1]) }; }
      if (bHere) { const pos = pinPosOf(inst, w.b.pin); w.b = { inst: null, pin: null, x: Math.round(pos[0]), y: Math.round(pos[1]) }; }
      keptWires++;
      return true;
    });
    st.instances = st.instances.filter((i) => i.id !== id);
    SIM.invalidateTopology(st);
    if (st.selected === id) { st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]); }
    if (st.pendingPin && st.pendingPin.inst === id) { st.pendingPin = null; st.pendingFree = null; st.pendingWaypoints = []; }
    st.selWire = null;
    tick(false); setBump((b) => b + 1);
    onToast(keptWires ? 'Part deleted — ' + keptWires + ' wire(s) left as-is. ⌘Z to undo.' : 'Part deleted — ⌘Z to undo.');
  }
  function deleteInstances(ids) {
    const st = S.current;
    const set = new Set((ids || []).filter((id) => instById(id)));
    if (!set.size) return;
    pushUndo(); // exactly ONE snapshot — one Ctrl+Z restores everything
    const gone = new Map(st.instances.filter((i) => set.has(i.id)).map((i) => [i.id, i]));
    let keptWires = 0, droppedWires = 0;
    st.wires = st.wires.filter((w) => {
      const aGone = set.has(w.a.inst), bGone = set.has(w.b.inst);
      if (!aGone && !bGone) return true;
      if (aGone && bGone) { droppedWires++; return false; } // wire wholly between deleted parts — nothing to leave behind
      if (aGone) { const pos = pinPosOf(gone.get(w.a.inst), w.a.pin); w.a = { inst: null, pin: null, x: Math.round(pos[0]), y: Math.round(pos[1]) }; }
      if (bGone) { const pos = pinPosOf(gone.get(w.b.inst), w.b.pin); w.b = { inst: null, pin: null, x: Math.round(pos[0]), y: Math.round(pos[1]) }; }
      keptWires++;
      return true;
    });
    st.instances = st.instances.filter((i) => !set.has(i.id));
    SIM.invalidateTopology(st);
    if (st.pendingPin && set.has(st.pendingPin.inst)) { st.pendingPin = null; st.pendingFree = null; st.pendingWaypoints = []; }
    st.pendingFree = null;
    st.selWire = null;
    clearSelection();
    tick(false); scheduleAutosave(true); setBump((b) => b + 1);
    onToast('Deleted ' + set.size + ' parts — ' + keptWires + ' wire(s) left loose' + (droppedWires ? ', ' + droppedWires + ' dropped' : '') + ' — ⌘Z to undo.');
  }
  /* Explicit keep-wires delete — now IDENTICAL to the default Delete (wires left as-is):
     kept as a named entry point for the inspector/menu buttons. */
  function deleteInstanceKeepWires(id) { deleteInstanceById(id); }
  function duplicateInstanceById(id) {
    const inst = instById(id); if (!inst) return;
    pushUndo();
    const copy = newInstance(inst.slug, inst.x + 36, inst.y + 36, JSON.parse(JSON.stringify(inst.params)), uniqueK(inst.k), inst.rot || 0, instScale(inst));
    if (copy) { selectInstance(copy.id); tick(false); onToast('Duplicated ' + inst.k + '.'); }
  }
  /* ---------- parts clipboard (Ctrl/Cmd+C/X/V/D) ---------- */
  function selectedIdList() {
    const st = S.current;
    if (st.selIds && st.selIds.size) return [...st.selIds].filter((id) => instById(id));
    return st.selected && instById(st.selected) ? [st.selected] : [];
  }
  function copySelection(silent) {
    const st = S.current;
    const ids = selectedIdList();
    if (!ids.length) { if (!silent) onToast('Select a part to copy (click it, or Shift-drag a box).'); return null; }
    const idSet = new Set(ids);
    const idxOf = {};
    const items = ids.map((id, ix) => {
      const i = instById(id); idxOf[id] = ix;
      return { slug: i.slug, x: i.x, y: i.y, rot: i.rot || 0, scale: instScale(i), params: JSON.parse(JSON.stringify(i.params || {})), k: i.k };
    });
    const wires = [];
    st.wires.forEach((w) => {
      if (idSet.has(w.a.inst) && idSet.has(w.b.inst)) wires.push({ ai: idxOf[w.a.inst], aPin: w.a.pin, bi: idxOf[w.b.inst], bPin: w.b.pin, color: w.color, waypoints: w.waypoints ? w.waypoints.map((p) => [p[0], p[1]]) : undefined });
    });
    const xs = items.map((i) => i.x), ys = items.map((i) => i.y);
    clipRef.current = { items, wires, minX: Math.min.apply(null, xs), minY: Math.min.apply(null, ys) };
    pasteCountRef.current = 0;
    if (!silent) onToast('Copied ' + items.length + ' part' + (items.length === 1 ? '' : 's') + (wires.length ? ' + ' + wires.length + ' wire' + (wires.length === 1 ? '' : 's') : '') + ' — Ctrl+V to paste.');
    return clipRef.current;
  }
  function pasteClipboard() {
    const clip = clipRef.current;
    if (!clip || !clip.items.length) { onToast('Clipboard empty — copy a part first (Ctrl+C).'); return; }
    const st = S.current;
    pasteCountRef.current += 1;
    const off = 28 + 18 * (pasteCountRef.current - 1);
    pushUndo();
    const idMap = {};
    const newIds = [];
    clip.items.forEach((it, ix) => {
      const inst = newInstance(it.slug, L.clamp(Math.round(it.x + off), WORLD_MIN_X, WORLD_MAX_X), L.clamp(Math.round(it.y + off), WORLD_MIN_Y, WORLD_MAX_Y), JSON.parse(JSON.stringify(it.params || {})), uniqueK(it.k), it.rot || 0, it.scale || 1);
      if (inst) { idMap[ix] = inst.id; newIds.push(inst.id); }
    });
    let wired = 0;
    (clip.wires || []).forEach((cw) => {
      if (!idMap[cw.ai] || !idMap[cw.bi]) return;
      const w = { a: { inst: idMap[cw.ai], pin: cw.aPin }, b: { inst: idMap[cw.bi], pin: cw.bPin }, color: cw.color || '#30D158' };
      if (cw.waypoints && cw.waypoints.length) w.waypoints = cw.waypoints.map((p) => [Math.round(p[0] + off), Math.round(p[1] + off)]);
      st.wires.push(w); wired++;
    });
    let autoN = 0;
    newIds.forEach((id) => { autoN += autoConnectToBreadboard(id); });
    if (autoN) SIM.invalidateTopology(st);
    if (newIds.length) setSelection(newIds);
    tick(false); setBump((b) => b + 1);
    onToast('Pasted ' + newIds.length + ' part' + (newIds.length === 1 ? '' : 's') + (wired ? ' + ' + wired + ' wire' + (wired === 1 ? '' : 's') : '') + (autoN ? ' + ' + autoN + ' leg(s) to breadboard' : '') + '.');
  }
  function cutSelection() {
    const ids = selectedIdList();
    if (!ids.length) { onToast('Select a part to cut.'); return; }
    if (!copySelection(true)) return;
    deleteInstances(ids); // deleteInstances pushes the single undo snapshot for the cut itself
    onToast('Cut — Ctrl+V to paste.');
  }
  function duplicateSelection() {
    const ids = selectedIdList();
    if (!ids.length) { if (selInst) duplicateInstanceById(selInst.id); else onToast('Select a part to duplicate.'); return; }
    if (!copySelection(true)) return;
    pasteClipboard();
  }
  function disconnectPartWires(id) {
    const st = S.current;
    const before = st.wires.length;
    const next = st.wires.filter((w) => w.a.inst !== id && w.b.inst !== id);
    if (next.length === before) { onToast('No wires attached to this part.'); return; }
    pushUndo();
    st.wires = next; st.selWire = null; SIM.invalidateTopology(st);
    tick(false); setBump((b) => b + 1);
    onToast(`Disconnected ${before - next.length} wire${before - next.length === 1 ? '' : 's'}.`);
  }
  function disconnectPinWires(instId, pinId) {
    const st = S.current;
    const before = st.wires.length;
    const next = st.wires.filter((w) => !((w.a.inst === instId && w.a.pin === pinId) || (w.b.inst === instId && w.b.pin === pinId)));
    if (next.length === before) return;
    pushUndo();
    st.wires = next; st.selWire = null; SIM.invalidateTopology(st);
    tick(false); setBump((b) => b + 1);
    onToast(`Removed ${before - next.length} wire${before - next.length === 1 ? '' : 's'} from pin.`);
  }
  function openContextMenuAt(clientX, clientY, hit) {
    const wrap = canvasWrapRef.current;
    const r = wrap ? wrap.getBoundingClientRect() : { left: 0, top: 0, width: 960, height: 600 };
    const menuW = hit.kind === 'canvas' ? 242 : 228;
    const menuH = hit.kind === 'canvas' ? 350 : hit.kind === 'comp' ? 310 : hit.kind === 'wire' ? 248 : 190;
    const x = L.clamp(Math.round(clientX - r.left), 8, Math.max(8, Math.round(r.width - menuW - 8)));
    const y = L.clamp(Math.round(clientY - r.top), 8, Math.max(8, Math.round(r.height - menuH - 8)));
    setFileMenuOpen(false); setZoomMenuOpen(false); setShortcutsOpen(false);
    setCtxMenu({ ...hit, x, y });
  }

  /* ---------- pointer interaction ---------- */
  function svgPoint(e) { return pointToWorld(e.clientX, e.clientY); }
  /* Drag-state cursor: dataset.drag drives CSS cursor rules that beat child-element cursors. */
  function syncDragCursor() {
    const svg = svgRef.current; if (!svg) return;
    const m = pinchRef.current ? 'pan' : dragRef.current ? 'comp' : cpDragRef.current ? 'cp' : freeDragRef.current ? 'grab' : panRef.current ? 'pan' : selRectRef.current ? 'sel' : '';
    if (m) svg.dataset.drag = m; else delete svg.dataset.drag;
  }
  /* Shared pointerdown hit classification (right-click menu + touch long-press). */
  function hitAt(e, st) {
    const pt = svgPoint(e);
    const cpEl = e.target.closest('.wire-cp-handle');
    const pinEl = !cpEl && e.target.closest('.pin');
    const wireEl = !cpEl && !pinEl && e.target.closest('.wire-hit, .wire');
    const compEl = !cpEl && !pinEl && !wireEl && e.target.closest('.comp-body');
    if (cpEl) return { kind: 'cp', wireIdx: +cpEl.getAttribute('data-cp-wire'), cpIdx: +cpEl.getAttribute('data-cp-idx'), wx: pt[0], wy: pt[1] };
    if (pinEl) return { kind: 'pin', instId: pinEl.getAttribute('data-pin-inst'), pinId: pinEl.getAttribute('data-pin-id'), wx: pt[0], wy: pt[1] };
    if (st.pendingPin) return { kind: 'wiring', wx: pt[0], wy: pt[1] };
    const freeEl = !cpEl && e.target.closest('.wire-free-end');
    if (freeEl) return { kind: 'wire', wireIdx: +freeEl.getAttribute('data-free-wire'), freeEnd: freeEl.getAttribute('data-free-end'), wx: pt[0], wy: pt[1] };
    if (wireEl) return { kind: 'wire', wireIdx: +wireEl.getAttribute('data-wire'), wx: pt[0], wy: pt[1] };
    if (compEl) return { kind: 'comp', instId: compEl.getAttribute('data-inst'), wx: pt[0], wy: pt[1] };
    return { kind: 'canvas', wx: pt[0], wy: pt[1] };
  }
  /* Insert a checkpoint at the wire's path midpoint via the normal (undoable, snapped) funnel. */
  function addCheckpointMid(wi) {
    const w = S.current.wires[wi]; if (!w) return;
    const pts = [epPosOf(w.a), ...(w.waypoints || []), epPosOf(w.b)];
    let tot = 0; const segs = [];
    for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(d); tot += d; }
    let half = tot / 2;
    for (let i = 0; i < segs.length; i++) {
      if (half <= segs[i]) { const t = segs[i] ? half / segs[i] : 0.5; addCheckpointToWire(wi, pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t); return; }
      half -= segs[i];
    }
  }
  /* Nearest pin (world) to a point — drop target for loose-end drags. Breadboard holes are
     covered by the click-click path (togglePin), not by this pin-ring scan. */
  function nearestPinAt(pt, exclude) {
    const st = S.current;
    const thresh = Math.max(18, 18 / worldPerPx());
    let best = null, bestD2 = thresh * thresh;
    for (const inst of st.instances) {
      const def = compDef(inst.slug);
      for (const p of def.pins) {
        if (exclude && exclude.inst === inst.id && exclude.pin === p.id) continue;
        const pp = pinPosOf(inst, p.id);
        const dx = pp[0] - pt[0], dy = pp[1] - pt[1], d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = { inst: inst.id, pin: p.id, pos: pp }; }
      }
    }
    return best;
  }
  /* Attach a loose (free) wire end to a pin. Returns null on success or a reason string.
     opts.undo=false when called from a drag (the drag snapshot is pushed once on drop). */
  function attachFreeEnd(wi, end, instId, pinId, opts) {
    const st = S.current;
    const w = st.wires[wi];
    if (!w || !w[end] || w[end].inst) return 'That wire end is no longer loose.';
    const other = w[end === 'a' ? 'b' : 'a'];
    if (other.inst === instId && other.pin === pinId) return 'That pin is already the other end of this wire.';
    const ia = instById(instId), ib = other.inst ? instById(other.inst) : null;
    if (ia && ib && isBreadboardSlug(ia.slug) && isBreadboardSlug(ib.slug) && ia.id === ib.id) {
      const sa = L.bbStripKey(pinId), sb = L.bbStripKey(other.pin);
      if (sa && sa === sb) return 'Those holes share the same strip — no wire needed.';
    }
    const dup = st.wires.some((x, xi) => xi !== wi && ((x.a.inst === instId && x.a.pin === pinId && x.b.inst === other.inst && x.b.pin === other.pin) || (x.b.inst === instId && x.b.pin === pinId && x.a.inst === other.inst && x.a.pin === other.pin)));
    if (dup) return 'Those pins are already wired.';
    if (!opts || opts.undo !== false) pushUndo();
    w[end] = { inst: instId, pin: pinId };
    SIM.invalidateTopology(st);
    return null;
  }
  /* Nearest loose (free) wire end to a point — drop target for end-to-end joins. */
  function nearestFreeEndAt(pt, exclude) {
    const st = S.current;
    const thresh = Math.max(18, 18 / worldPerPx());
    let best = null, bestD2 = thresh * thresh;
    st.wires.forEach((w, wi) => {
      [['a', w.a], ['b', w.b]].forEach(([end, ep]) => {
        if (!ep || ep.inst) return;
        if (exclude && exclude.wi === wi && exclude.end === end) return;
        const pp = epPosOf(ep);
        const dx = pp[0] - pt[0], dy = pp[1] - pt[1], d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = { wi, end, pos: pp }; }
      });
    });
    return best;
  }
  /* Nearest point on another wire’s logical path (endpoints + waypoints) — tap/junction target. */
  function nearestWireAt(pt, excludeWi, threshOverride) {
    const st = S.current;
    const thresh = threshOverride || Math.max(18, 18 / worldPerPx());
    let best = null, bestD2 = thresh * thresh;
    st.wires.forEach((w, wi) => {
      if (wi === excludeWi) return;
      const poly = [epPosOf(w.a), ...(w.waypoints || []), epPosOf(w.b)];
      for (let i = 0; i < poly.length - 1; i++) {
        const [x1, y1] = poly[i], [x2, y2] = poly[i + 1];
        const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
        const t = L.clamp(((pt[0] - x1) * dx + (pt[1] - y1) * dy) / len2, 0, 1);
        const qx = x1 + t * dx, qy = y1 + t * dy;
        const ddx = pt[0] - qx, ddy = pt[1] - qy, d2 = ddx * ddx + ddy * ddy;
        if (d2 < bestD2) { bestD2 = d2; best = { wi, segIdx: i, pt: [Math.round(qx), Math.round(qy)] }; }
      }
    });
    return best;
  }
  /* Join two loose ends into ONE wire (far endpoints become the merged endpoints).
     Returns null on success or a reason string. opts.undo=false: caller pushes its drag snapshot. */
  function mergeLooseEnds(wi1, end1, wi2, end2, opts) {
    const st = S.current;
    if (wi1 === wi2) return 'Those are the two ends of the same wire.';
    const w1 = st.wires[wi1], w2 = st.wires[wi2];
    if (!w1 || !w2 || !w1[end1] || !w2[end2] || w1[end1].inst || w2[end2].inst) return 'That wire end is no longer loose.';
    const far1 = end1 === 'a' ? 'b' : 'a', far2 = end2 === 'a' ? 'b' : 'a';
    const f1 = w1[far1], f2 = w2[far2];
    if (f1.inst && f2.inst && f1.inst === f2.inst && f1.pin === f2.pin) return 'Both far ends are already on that pin.';
    const chainOf = (w, farEnd) => {
      const wps = w.waypoints || [];
      const ordered = farEnd === 'a' ? wps : [...wps].reverse();
      return [epPosOf(w[farEnd]), ...ordered.map((p) => [p[0], p[1]]), epPosOf(w[farEnd === 'a' ? 'b' : 'a'])];
    };
    const c1 = chainOf(w1, far1), c2 = chainOf(w2, far2);
    const pts = [...c1, ...[...c2].reverse().slice(1)];
    const interior = [];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], q = interior[interior.length - 1];
      if (!q || Math.round(p[0]) !== Math.round(q[0]) || Math.round(p[1]) !== Math.round(q[1])) interior.push([Math.round(p[0]), Math.round(p[1])]);
    }
    if (interior.length > 48) return 'Joining those wires would exceed the checkpoint limit.';
    if (!opts || opts.undo !== false) pushUndo();
    const merged = {
      a: f1,
      b: f2,
      color: w1.color || w2.color || '#30D158',
      style: w1.style || w2.style || activeWireStyleRef.current || 'ortho',
      pattern: w1.pattern || w2.pattern || activeWirePatternRef.current || 'solid',
      width: w1.width || w2.width || activeWireWidthRef.current || 3.2,
    };
    if (interior.length) merged.waypoints = interior;
    const hi = Math.max(wi1, wi2), lo = Math.min(wi1, wi2);
    st.wires.splice(hi, 1);
    st.wires.splice(lo, 1, merged);
    SIM.invalidateTopology(st);
    return null;
  }
  /* Tap a loose end onto another wire: snap the end onto the target path and insert the exact
     point as a waypoint there, so the solver’s coincidence join connects them. */
  function junctionTap(wi, end, targetWi, pt, segIdx, opts) {
    const st = S.current;
    const w = st.wires[wi], tw = st.wires[targetWi];
    if (!w || !tw || !w[end] || w[end].inst) return 'That wire end is no longer loose.';
    const rp = [Math.round(pt[0]), Math.round(pt[1])];
    const twps = tw.waypoints ? tw.waypoints.slice() : [];
    const isDupWp = twps.some((p) => Math.round(p[0]) === rp[0] && Math.round(p[1]) === rp[1]);
    if (!isDupWp && twps.length >= 24) return 'That wire already has the max 24 checkpoints.';
    if (!opts || opts.undo !== false) pushUndo();
    if (!isDupWp) { twps.splice(L.clamp(segIdx, 0, twps.length), 0, rp); tw.waypoints = twps; }
    w[end] = { inst: null, pin: null, x: rp[0], y: rp[1] };
    SIM.invalidateTopology(st);
    return null;
  }
  /* Auto-connect a dropped part's legs to breadboard holes: each still-unwired pin whose
     position lands within tolerance of a free hole gets a wire to that hole. */
  function autoConnectToBreadboard(instId) {
    const st = S.current;
    const inst = instById(instId);
    if (!inst || isBreadboardSlug(inst.slug)) return 0;
    const bbs = st.instances.filter((i) => isBreadboardSlug(i.slug) && !i.rot);
    if (!bbs.length) return 0;
    let n = 0;
    for (const p of compDef(inst.slug).pins) {
      if (st.wires.some((w) => (w.a.inst === inst.id && w.a.pin === p.id) || (w.b.inst === inst.id && w.b.pin === p.id))) continue;
      const pp = pinPosOf(inst, p.id);
      for (const bb of bbs) {
        const hole = L.bbNearestHole(pp[0] - bb.x, pp[1] - bb.y, 12, L.bbSizeFor(bb.slug));
        if (!hole) continue;
        if (st.wires.some((w) => (w.a.inst === bb.id && w.a.pin === hole) || (w.b.inst === bb.id && w.b.pin === hole))) continue;
        if (st.wires.some((w) => (w.a.inst === inst.id && w.a.pin === p.id) || (w.b.inst === inst.id && w.b.pin === p.id))) break;
        st.wires.push({
          a: { inst: inst.id, pin: p.id },
          b: { inst: bb.id, pin: hole },
          color: activeWireColorRef.current || '#30D158',
          style: activeWireStyleRef.current || 'ortho',
          pattern: activeWirePatternRef.current || 'solid',
          width: activeWireWidthRef.current || 3.2,
        });
        n++;
        break;
      }
    }
    if (n) SIM.invalidateTopology(st);
    return n;
  }
  function tryAddWire(A, B, waypoints) {
    const st = S.current;
    if (A.inst === B.inst && A.pin === B.pin) return 'Pick two different pins.';
    const ia = instById(A.inst), ib = instById(B.inst);
    if (ia && ib && ia.id === ib.id && isBreadboardSlug(ia.slug)) {
      const sa = L.bbStripKey(A.pin), sb = L.bbStripKey(B.pin);
      if (sa && sa === sb) return 'Those holes share the same strip — no wire needed.';
    }
    const dup = st.wires.some((w) => (w.a.inst === A.inst && w.a.pin === A.pin && w.b.inst === B.inst && w.b.pin === B.pin) || (w.b.inst === A.inst && w.b.pin === A.pin && w.a.inst === B.inst && w.a.pin === B.pin));
    if (dup) return 'Those pins are already wired.';
    pushUndo();
    const wireObj: any = {
      a: A,
      b: B,
      color: activeWireColorRef.current || '#30D158',
      style: activeWireStyleRef.current || 'ortho',
      pattern: activeWirePatternRef.current || 'solid',
      width: activeWireWidthRef.current || 3.2,
    };
    if (waypoints && waypoints.length) wireObj.waypoints = waypoints.map((p) => [Math.round(p[0]), Math.round(p[1])]);
    st.wires.push(wireObj); SIM.invalidateTopology(st);
    try { evaluateTutor(); } catch (e) { reportCaughtError('Studio', e); }
    return null;
  }
  function togglePin(instId, pinId) {
    const st = S.current;
    if (st.pendingFree) { // click-click reconnect: a loose wire end is awaiting its pin
      const { wi, end } = st.pendingFree;
      const reason = attachFreeEnd(wi, end, instId, pinId);
      if (reason) { onToast(reason + ' Click a different pin to reconnect, or Esc to cancel.'); paintDynamic(); setBump((b) => b + 1); return; }
      const ib2 = instById(instId);
      st.pendingFree = null;
      tick(false);
      onToast('Reconnected loose wire end → ' + (ib2 ? ib2.k : instId) + ':' + pinId);
      paintDynamic(); setBump((b) => b + 1);
      return;
    }
    if (!st.pendingPin) {
      st.pendingPin = { inst: instId, pin: pinId };
      st.pendingWaypoints = [];
      st.selWire = null;
    } else {
      if (st.pendingPin.inst === instId && st.pendingPin.pin === pinId) {
        onToast('Wiring cancelled.');
      } else {
        const reason = tryAddWire(st.pendingPin, { inst: instId, pin: pinId }, st.pendingWaypoints);
        if (reason) { onToast(reason + ' Click a different pin to finish, or Esc to cancel.'); paintDynamic(); setBump((b) => b + 1); return; } /* keep pending + checkpoints: a rejected click must not destroy the route */
        const ia2 = instById(st.pendingPin.inst), ib2 = instById(instId);
        onToast('Wired ' + (ia2 ? ia2.k : st.pendingPin.inst) + ':' + st.pendingPin.pin + ' → ' + (ib2 ? ib2.k : instId) + ':' + pinId + (st.pendingWaypoints.length ? ' · ' + st.pendingWaypoints.length + (st.pendingWaypoints.length === 1 ? ' checkpoint' : ' checkpoints') : ''));
      }
      st.pendingPin = null;
      st.pendingWaypoints = [];
      tick(false);
    }
    paintDynamic();
    setBump((b) => b + 1);
  }
  function onSvgPointerDown(e) {
    const st = S.current;
    setFileMenuOpen(false); setZoomMenuOpen(false); setCtxMenu(null);
    cancelCamAnim();
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) { reportCaughtError('Studio', err); }
    const pts = [...pointersRef.current.values()];
    if (pts.length === 2) {
      if (longPressRef.current) { clearTimeout(longPressRef.current.timer); longPressRef.current = null; }
      if (dragRef.current || cpDragRef.current || freeDragRef.current) { // pinch starts: close the drag as ONE entry (or cancel it) before handing over to the pinch
        const anyMoved = [dragRef.current, cpDragRef.current, freeDragRef.current].some((d) => d && d.moved);
        if (anyMoved) commitUndoGesture(); else cancelUndoGesture();
      }
      dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null; panRef.current = null; selRectRef.current = null; hideSelRect();
      pinchRef.current = { prevD: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, prevMidX: (pts[0].x + pts[1].x) / 2, prevMidY: (pts[0].y + pts[1].y) / 2 };
      return;
    }
    if (pts.length > 2) return;
    // Right-click: open smart Studio context menu on tap, or pan smoothly on drag (>4px)
    if (e.button === 2) {
      panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, bg: false, rightClick: true, hit: hitAt(e, st) };
      return;
    }
    // Touch long-press opens the context menu (phones have no right-click); cancelled by motion, a 2nd finger, or pointerup
    if (e.pointerType === 'touch' && pts.length === 1 && e.button === 0) {
      const hit = hitAt(e, st);
      if (hit.kind !== 'pin') { /* pin taps toggle wiring on pointerdown already; a long-press there must not double-act */
        const lp = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, hit, timer: 0 };
        lp.timer = setTimeout(() => {
          if (!longPressRef.current || longPressRef.current.pointerId !== lp.pointerId) return;
          longPressRef.current = null;
          dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null; panRef.current = null; selRectRef.current = null; hideSelRect();
          if (hit.kind === 'comp') selectInstance(hit.instId);
          else if (hit.kind === 'wire' || hit.kind === 'cp') { S.current.selWire = hit.wireIdx; S.current.selected = null; S.current.selIds = new Set(); setSelectedId(null); setSelectedIds([]); paintDynamic(); setBump((b) => b + 1); }
          openContextMenuAt(lp.x, lp.y, hit);
        }, 450);
        longPressRef.current = lp;
      }
    }
    // Pan via Space-drag, middle-mouse, or Hand tool
    if (spaceRef.current || e.button === 1 || st.toolMode === 'pan') {
      if (e.button === 1) e.preventDefault(); /* no browser autoscroll alongside the pan drag */
      panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: true, bg: false };
      return;
    }
    // Drag existing wire checkpoint handle
    const cpEl = e.target.closest('.wire-cp-handle');
    if (cpEl) {
      const wi = +cpEl.getAttribute('data-cp-wire');
      const ci = +cpEl.getAttribute('data-cp-idx');
      if (st.wires[wi] && st.wires[wi].waypoints && st.wires[wi].waypoints[ci]) {
        cpDragRef.current = { wi, ci, pointerId: e.pointerId, moved: false, snapshot: snapshotCircuit(), orig: [...st.wires[wi].waypoints[ci]] };
        beginUndoGesture(cpDragRef.current.snapshot);
        return;
      }
    }
    // Loose (free) wire end: start a reconnect drag (click without moving arms click-click mode on release)
    const freeEl = e.target.closest('.wire-free-end');
    if (freeEl) {
      const wi = +freeEl.getAttribute('data-free-wire');
      const end = freeEl.getAttribute('data-free-end');
      const w = st.wires[wi];
      if (w && w[end] && !w[end].inst) {
        if (st.pendingPin) cancelWiring(true);
        const wasPending = !!(st.pendingFree && st.pendingFree.wi === wi && st.pendingFree.end === end);
        const prevPending = st.pendingFree && !(st.pendingFree.wi === wi && st.pendingFree.end === end) ? { ...st.pendingFree } : null;
        st.pendingFree = null; // drag (or click re-arm/disarm on release) supersedes any armed reconnect
        st.selWire = wi; st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]);
        freeDragRef.current = { wi, end, pointerId: e.pointerId, moved: false, sx: e.clientX, sy: e.clientY, snapshot: snapshotCircuit(), orig: { x: w[end].x || 0, y: w[end].y || 0 }, wasPending, prevPending };
        beginUndoGesture(freeDragRef.current.snapshot);
        paintDynamic(); setBump((b) => b + 1);
        return;
      }
    }
    const pinEl = e.target.closest('.pin');
    if (pinEl) { togglePin(pinEl.getAttribute('data-pin-inst'), pinEl.getAttribute('data-pin-id')); return; }
    if (st.pendingFree && !e.target.closest('.wire-hit, .wire')) {
      const compEl0 = e.target.closest('.comp-body');
      const compIsBB0 = compEl0 && isBreadboardSlug((instById(compEl0.getAttribute('data-inst')) || {}).slug);
      if (!compIsBB0) { st.pendingFree = null; paintDynamic(); setBump((b) => b + 1); } // clicked elsewhere: abandon reconnect (breadboard hole taps may still attach via togglePin on release)
    }
    // While wiring: allow breadboard hole completion, otherwise drop a clean midway checkpoint anywhere
    if (st.pendingPin) {
      const compElW = e.target.closest('.comp-body');
      if (compElW) {
        const id = compElW.getAttribute('data-inst'); const inst = instById(id);
        if (inst && isBreadboardSlug(inst.slug) && !inst.rot) {
          const pt0 = svgPoint(e);
          const hole = L.bbNearestHole(pt0[0] - inst.x, pt0[1] - inst.y, Math.max(8, 12 / worldPerPx()), L.bbSizeFor(inst.slug));
          if (hole) { selectInstance(id); togglePin(id, hole); return; }
        }
      }
      const rawPtW = svgPoint(e);
      placePendingCheckpoint(rawPtW); /* clicking anywhere while wiring = checkpoint (Esc / Cancel button abandon) — no far-click cancel: quick checkpoint runs clicked far ahead were being killed */
      return;
    }
    const wireEl = e.target.closest('.wire-hit, .wire');
    if (wireEl) {
      const twi = +wireEl.getAttribute('data-wire');
      if (st.pendingFree && twi !== st.pendingFree.wi) { // armed loose end: tap it into this wire
        const nearW = nearestWireAt(svgPoint(e), st.pendingFree.wi, Math.max(30, 30 / worldPerPx()));
        if (nearW && nearW.wi === twi) {
          const reason = junctionTap(st.pendingFree.wi, st.pendingFree.end, twi, nearW.pt, nearW.segIdx);
          if (!reason) { st.pendingFree = null; st.selWire = twi; tick(false); onToast('Tapped loose end into wire — ends joined.'); }
          else onToast(reason);
          paintDynamic(); setBump((b) => b + 1);
          return;
        }
      }
      st.selWire = twi; st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]); paintDynamic(); setBump((b) => b + 1); return;
    }
    const compEl = e.target.closest('.comp-body');
    if (compEl) {
      const id = compEl.getAttribute('data-inst'); const inst = instById(id);
      if (isBreadboardSlug(inst.slug) && !inst.rot) {
        const pt0 = svgPoint(e);
        const hole = L.bbNearestHole(pt0[0] - inst.x, pt0[1] - inst.y, Math.max(8, 12 / worldPerPx()), L.bbSizeFor(inst.slug));
        if (hole && (st.toolMode === 'hole' || e.altKey)) { selectInstance(id); togglePin(id, hole); return; }
      }
      if (e.shiftKey) { toggleSelection(id); return; } // shift-click toggles membership, no drag
      selectInstance(id);
      const pt = svgPoint(e);
      dragRef.current = { id, dx: pt[0] - inst.x, dy: pt[1] - inst.y, pointerId: e.pointerId, moved: false, startX: pt[0], startY: pt[1], ix: inst.x, iy: inst.y, snapshot: snapshotCircuit(), el: compEl, bbHole: isBreadboardSlug(inst.slug) && !inst.rot ? L.bbNearestHole(pt[0] - inst.x, pt[1] - inst.y, Math.max(12, 16 / worldPerPx()), L.bbSizeFor(inst.slug)) : null }; // cache node: was querySelector per move; ix/iy = pointercancel rollback point; bbHole arms tap-to-wire on breadboards
      beginUndoGesture(dragRef.current.snapshot); // 0005: the whole drag commits as one undo entry
      return;
    }
    if (st.toolMode === 'select') { // empty-canvas drag in Select mode: pans by default (touch + mouse + Alt); Shift+drag = rubber-band multi-select
      if (e.pointerType === 'touch' || e.altKey || !e.shiftKey) {
        panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, bg: true };
        return;
      }
      const wp0 = svgPoint(e);
      const sgi = new SpatialGridIndex(128); // marquee hit-testing index, built once per drag
      st.instances.forEach((i) => { const d = effDims(i); sgi.insert({ id: i.id, minX: i.x, minY: i.y, maxX: i.x + d.w, maxY: i.y + d.h }); });
      selRectRef.current = { pointerId: e.pointerId, x0: wp0[0], y0: wp0[1], sx: e.clientX, sy: e.clientY, additive: !!e.shiftKey, base: [...(st.selIds || [])], moved: false, index: sgi };
      showSelRect({ x0: wp0[0], y0: wp0[1], x1: wp0[0], y1: wp0[1] });
      return;
    }
    panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, bg: true };
  }
  function handleSvgPointerMove(e) {
    const st = S.current;
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    syncDragCursor();
    const lp0 = longPressRef.current;
    if (lp0 && e.pointerId === lp0.pointerId && Math.hypot(e.clientX - lp0.x, e.clientY - lp0.y) > 8) { clearTimeout(lp0.timer); longPressRef.current = null; }
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2, midY = (pts[0].y + pts[1].y) / 2;
      const wpp = worldPerPx();
      st.cam.x -= (midX - pinch.prevMidX) / wpp; st.cam.y -= (midY - pinch.prevMidY) / wpp;
      zoomAtClient(midX, midY, d / pinch.prevD);
      pinch.prevD = d; pinch.prevMidX = midX; pinch.prevMidY = midY;
      return;
    }
    st.mouseXY = svgPoint(e);
    const sr = selRectRef.current;
    if (sr && e.pointerId === sr.pointerId) {
      if (!sr.moved && Math.hypot(e.clientX - sr.sx, e.clientY - sr.sy) > 4) sr.moved = true;
      if (sr.moved) showSelRect({ x0: Math.min(sr.x0, st.mouseXY[0]), y0: Math.min(sr.y0, st.mouseXY[1]), x1: Math.max(sr.x0, st.mouseXY[0]), y1: Math.max(sr.y0, st.mouseXY[1]) });
      return;
    }
    const pan = panRef.current;
    if (pan && e.pointerId === pan.pointerId) {
      if (pan.rightClick && !pan.moved) {
        if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) <= 4) return;
        pan.moved = true;
        pan.lastX = e.clientX; pan.lastY = e.clientY;
      }
      markCamMoving();
      const wpp = worldPerPx();
      st.cam.x -= (e.clientX - pan.lastX) / wpp; st.cam.y -= (e.clientY - pan.lastY) / wpp;
      if (Math.hypot(e.clientX - pan.sx, e.clientY - pan.sy) > 3) pan.moved = true;
      pan.lastX = e.clientX; pan.lastY = e.clientY; applyCam();
      if (st.pendingPin) paintWires();
      return;
    }
    const cpd = cpDragRef.current;
    if (cpd && e.pointerId === cpd.pointerId) {
      const w = st.wires[cpd.wi];
      if (!w || !w.waypoints || !w.waypoints[cpd.ci]) return;
      const a = instById(w.a.inst), b = instById(w.b.inst);
      const prevPt = cpd.ci > 0 ? w.waypoints[cpd.ci - 1] : (a ? pinPosOf(a, w.a.pin) : null);
      const nextPt = cpd.ci < w.waypoints.length - 1 ? w.waypoints[cpd.ci + 1] : (b ? pinPosOf(b, w.b.pin) : null);
      const { pt } = snapCheckpoint(st.mouseXY, prevPt, nextPt);
      if (pt[0] !== w.waypoints[cpd.ci][0] || pt[1] !== w.waypoints[cpd.ci][1]) {
        cpd.moved = true;
        w.waypoints[cpd.ci] = pt;
        paintWires();
      }
      return;
    }
    const fd = freeDragRef.current;
    if (fd && e.pointerId === fd.pointerId) {
      const w = st.wires[fd.wi];
      if (!w || !w[fd.end] || w[fd.end].inst) return;
      if (!fd.moved && Math.hypot(e.clientX - fd.sx, e.clientY - fd.sy) > 4) fd.moved = true;
      if (fd.moved) {
        const other = w[fd.end === 'a' ? 'b' : 'a'];
        let near = nearestPinAt(st.mouseXY, other.inst ? { inst: other.inst, pin: other.pin } : null);
        let snapFree = null, snapWire = null;
        if (!near) snapFree = nearestFreeEndAt(st.mouseXY, { wi: fd.wi, end: fd.end });
        if (!near && !snapFree) snapWire = nearestWireAt(st.mouseXY, fd.wi);
        const tp = near ? near.pos : snapFree ? snapFree.pos : snapWire ? snapWire.pt : st.mouseXY;
        const snapF = st.snap ? (v) => Math.round(v / 5) * 5 : (v) => Math.round(v);
        w[fd.end].x = L.clamp(near || snapFree || snapWire ? Math.round(tp[0]) : snapF(tp[0]), WORLD_MIN_X, WORLD_MAX_X);
        w[fd.end].y = L.clamp(near || snapFree || snapWire ? Math.round(tp[1]) : snapF(tp[1]), WORLD_MIN_Y, WORLD_MAX_Y);
        fd.snap = near ? { type: 'pin', inst: near.inst, pin: near.pin } : snapFree ? { type: 'free', wi: snapFree.wi, end: snapFree.end } : snapWire ? { type: 'wire', wi: snapWire.wi, pt: snapWire.pt, segIdx: snapWire.segIdx } : null;
        paintWires();
      }
      return;
    }
    const drag = dragRef.current;
    if (drag && e.pointerId === drag.pointerId) {
      const inst = instById(drag.id); if (!inst) return;
      if (!drag.moved && Math.hypot(st.mouseXY[0] - drag.startX, st.mouseXY[1] - drag.startY) > 2) drag.moved = true;
      const snapF = st.snap ? (v) => Math.round(v / 5) * 5 : (v) => Math.round(v);
      const nx = L.clamp(snapF(st.mouseXY[0] - drag.dx), WORLD_MIN_X, WORLD_MAX_X), ny = L.clamp(snapF(st.mouseXY[1] - drag.dy), WORLD_MIN_Y, WORLD_MAX_Y);
      if (nx !== inst.x || ny !== inst.y) { // sub-snap moves are free (was: transform write + full paintWires every move)
        inst.x = nx; inst.y = ny;
        let g = drag.el;
        if (!g || !g.isConnected) { g = svgRef.current.querySelector(`[data-inst="${drag.id}"]`); drag.el = g; }
        if (g) g.setAttribute('transform', compTransform(inst));
        paintWires();
      }
      return;
    }
    if (st.pendingPin) paintWires();
    // Live zero-rerender voltage probe readout on pin or wire hover
    const pr = probeRef.current;
    if (pr) {
      const pinEl = e.target && e.target.closest ? e.target.closest('.pin') : null;
      const wireEl = !pinEl && e.target && e.target.closest ? e.target.closest('.wire-hit, .wire') : null;
      if (pinEl) {
        const iid = pinEl.getAttribute('data-pin-inst'), pid = pinEl.getAttribute('data-pin-id');
        const inst = instById(iid);
        const def = inst && compDef(inst.slug);
        const pObj = def && def.pins.find((p) => p.id === pid);
        const ni = st.nets ? st.nets.netOf(iid, pid) : -1;
        const v = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
        const col = wireColor(v, st.short);
        const pkey = 'p:' + iid + ':' + pid + ':' + (v == null ? 'f' : v.toFixed(2));
        if (pr._pk !== pkey) {
          pr._pk = pkey;
          setHtmlMarkup(pr, `<span class="probe-dot" style="background:${col}"></span><b>${esc(inst ? inst.k : iid)}:${esc(pid)}</b>` +
            (pObj && pObj.name && pObj.name !== pid ? ` <span class="probe-nm">${esc(pObj.name)}</span>` : '') +
            ` <span class="probe-v mono" style="color:${col}">${v == null ? 'float' : v.toFixed(2) + ' V'}</span>`);
        }
        pr.classList.add('show');
      } else if (wireEl) {
        const wi = +wireEl.getAttribute('data-wire');
        const w = st.wires[wi];
        if (w) {
          const ia = instById(w.a.inst), ib = instById(w.b.inst);
          const ni = st.nets ? st.nets.netOf(w.a.inst, w.a.pin) : -1;
          const v = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
          const col = wireColor(v, st.short);
          const wkey = 'w:' + wi + ':' + (v == null ? 'f' : v.toFixed(2));
          if (pr._pk !== wkey) {
            pr._pk = wkey;
            setHtmlMarkup(pr, `<span class="probe-dot" style="background:${col}"></span><b>${esc(ia ? ia.k : '?')}:${esc(w.a.pin)} → ${esc(ib ? ib.k : '?')}:${esc(w.b.pin)}</b> <span class="probe-v mono" style="color:${col}">${v == null ? 'float' : v.toFixed(2) + ' V'}</span>`);
          }
          pr.classList.add('show');
        }
      } else if (pr.classList.contains('show')) {
        pr.classList.remove('show');
      }
    }
  }
  function onSvgPointerMove(e) {
    // Pinch needs BOTH pointers' latest positions: update the map immediately (cheap), coalesce only handling.
    // (Single-slot event coalescing otherwise left the non-last finger stale and pinch zoom/pan froze on touch.)
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moveEvRef.current = e;
    if (moveRafRef.current) return;
    moveRafRef.current = requestAnimationFrame(() => { moveRafRef.current = null; const ev = moveEvRef.current; moveEvRef.current = null; if (ev) handleSvgPointerMove(ev); });
  }
  function flushPendingMove() {
    if (!moveRafRef.current) return;
    cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null;
    const ev = moveEvRef.current; moveEvRef.current = null;
    if (ev) handleSvgPointerMove(ev);
  }
  function endDrag(e) {
    flushPendingMove(); // settle the coalesced move before drop logic reads drag state
    const st = S.current;
    const cancelled = !!(e && e.type === 'pointercancel'); // OS interruption: abort the edit, never commit it
    if (longPressRef.current) { clearTimeout(longPressRef.current.timer); longPressRef.current = null; }
    queueMicrotask(() => syncDragCursor());
    if (e && e.pointerId != null) pointersRef.current.delete(e.pointerId);
    if (pinchRef.current && pointersRef.current.size >= 2) { // 3+ fingers down: re-seed from the surviving pair instead of jumping
      const pts2 = [...pointersRef.current.values()];
      pinchRef.current = { prevD: Math.hypot(pts2[0].x - pts2[1].x, pts2[0].y - pts2[1].y) || 1, prevMidX: (pts2[0].x + pts2[1].x) / 2, prevMidY: (pts2[0].y + pts2[1].y) / 2 };
      return;
    }
    if (pinchRef.current && pointersRef.current.size < 2) {
      pinchRef.current = null; dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null; selRectRef.current = null; hideSelRect();
      const survivor = [...pointersRef.current.entries()][0];
      panRef.current = survivor ? { pointerId: survivor[0], lastX: survivor[1].x, lastY: survivor[1].y, sx: survivor[1].x, sy: survivor[1].y, moved: true, bg: false } : null;
      maybeRepaintLabels(); paintWires(); return; // pinch ended: counter-scale labels once
    }
    const fd2 = freeDragRef.current;
    if (fd2 && (!e || e.pointerId == null || e.pointerId === fd2.pointerId)) {
      const w = st.wires[fd2.wi];
      freeDragRef.current = null;
      if (!w || !w[fd2.end] || w[fd2.end].inst) { cancelUndoGesture(); return; }
      if (cancelled) { w[fd2.end].x = fd2.orig.x; w[fd2.end].y = fd2.orig.y; cancelUndoGesture(); paintWires(); return; } /* abort: restore loose end, no undo entry */
      if (!fd2.moved) { // plain click: arm click-click reconnect — clicking ANOTHER loose end joins the two
        cancelUndoGesture(); // nothing moved: any merge below records its own single entry
        if (fd2.prevPending) {
          const reason = mergeLooseEnds(fd2.prevPending.wi, fd2.prevPending.end, fd2.wi, fd2.end);
          if (!reason) { st.selWire = null; tick(false); onToast('Loose wire ends joined into one wire.'); }
          else onToast(reason);
          paintDynamic(); setBump((b) => b + 1);
          return;
        }
        if (fd2.wasPending) st.pendingFree = null;
        else {
          st.pendingFree = { wi: fd2.wi, end: fd2.end };
          onToast('Loose wire end selected — click a pin, another loose end, or a wire to connect (Esc to cancel). Drag it instead.');
        }
        paintDynamic(); setBump((b) => b + 1);
        return;
      }
      const snap = fd2.snap;
      if (snap && snap.type === 'pin') {
        const reason = attachFreeEnd(fd2.wi, fd2.end, snap.inst, snap.pin, { undo: false });
        if (!reason) {
          commitUndoGesture();
          const ib2 = instById(snap.inst);
          tick(false);
          onToast('Reconnected loose wire end → ' + (ib2 ? ib2.k : snap.inst) + ':' + snap.pin);
          return;
        }
        onToast(reason);
      } else if (snap && snap.type === 'free' && snap.wi !== fd2.wi) {
        const reason = mergeLooseEnds(fd2.wi, fd2.end, snap.wi, snap.end, { undo: false });
        if (!reason) {
          commitUndoGesture();
          st.selWire = null;
          tick(false);
          onToast('Loose wire ends joined into one wire.');
          return;
        }
        onToast(reason);
      } else if (snap && snap.type === 'wire') {
        const reason = junctionTap(fd2.wi, fd2.end, snap.wi, snap.pt, snap.segIdx, { undo: false });
        if (!reason) {
          commitUndoGesture();
          tick(false);
          onToast('Tapped loose end into wire — ends joined.');
          return;
        }
        onToast(reason);
      }
      commitUndoGesture();
      paintMinimap(); markDirty(); paintWires();
      onToast('Loose wire end moved — drag it onto a pin to reconnect.');
      return;
    }
    const cpd = cpDragRef.current;
    if (cpd && (!e || e.pointerId == null || e.pointerId === cpd.pointerId)) {
      if (cancelled) { const w0 = st.wires[cpd.wi]; if (w0 && w0.waypoints && cpd.orig) { w0.waypoints[cpd.ci] = cpd.orig; paintWires(); } cancelUndoGesture(); } /* abort: restore checkpoint, no undo entry */
      else if (cpd.moved && cpd.snapshot) { commitUndoGesture(); paintMinimap(); markDirty(); }
      else cancelUndoGesture();
      cpDragRef.current = null; freeDragRef.current = null; return;
    }
    const sr2 = selRectRef.current;
    if (sr2 && (!e || e.pointerId == null || e.pointerId === sr2.pointerId)) {
      selRectRef.current = null; hideSelRect();
      if (cancelled) return; /* abort: selection untouched */
      if (sr2.moved) {
        const cur = st.mouseXY || [sr2.x0, sr2.y0];
        const rx0 = Math.min(sr2.x0, cur[0]), ry0 = Math.min(sr2.y0, cur[1]), rx1 = Math.max(sr2.x0, cur[0]), ry1 = Math.max(sr2.y0, cur[1]);
        const inRect = sr2.index
          ? sr2.index.query(rx0, ry0, rx1, ry1).map((b) => b.id)
          : st.instances.filter((i) => { const d = effDims(i); return i.x < rx1 && i.x + d.w > rx0 && i.y < ry1 && i.y + d.h > ry0; }).map((i) => i.id);
        setSelection(sr2.additive ? [...new Set([...sr2.base, ...inRect])] : inRect);
      } else if (!sr2.additive) clearSelection();
      return;
    }
    const pan = panRef.current;
    if (pan && (!e || e.pointerId == null || e.pointerId === pan.pointerId)) {
      if (!cancelled && pan.rightClick && !pan.moved) {
        const hit = pan.hit;
        if (hit.kind === 'comp') selectInstance(hit.instId);
        else if (hit.kind === 'wire' || hit.kind === 'cp') { st.selWire = hit.wireIdx; st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]); paintDynamic(); setBump((b) => b + 1); }
        openContextMenuAt(pan.sx, pan.sy, hit);
      } else if (!cancelled && pan.bg && !pan.moved) {
        st.selected = null; st.selIds = new Set(); st.selWire = null; setSelectedId(null); setSelectedIds([]); paintDynamic(); setBump((b) => b + 1);
      }
      if (!cancelled && pan.moved) paintMinimap(); /* refresh stale minimap framing after a pure camera pan */
      panRef.current = null; return;
    }
    if (dragRef.current && (!e || e.pointerId == null || e.pointerId === dragRef.current.pointerId)) {
      const drag = dragRef.current;
      if (cancelled) { const inst0 = instById(drag.id); if (inst0 && drag.ix != null) { inst0.x = drag.ix; inst0.y = drag.iy; let g0 = drag.el; if (!g0 || !g0.isConnected) g0 = svgRef.current.querySelector(`[data-inst="${drag.id}"]`); if (g0) g0.setAttribute('transform', compTransform(inst0)); paintWires(); } cancelUndoGesture(); } /* abort: restore part position, no undo entry */
      else if (drag.moved && drag.snapshot) { const na = autoConnectToBreadboard(drag.id); commitUndoGesture(); if (na) onToast('Connected ' + na + ' leg' + (na === 1 ? '' : 's') + ' to breadboard.'); }
      else if (!drag.moved && drag.bbHole) { const hid = drag.id, hole = drag.bbHole; dragRef.current = null; cancelUndoGesture(); togglePin(hid, hole); return; } /* tap a breadboard hole = start/complete a wire from it (no Alt/tool needed, touch-friendly) */
      else cancelUndoGesture();
      dragRef.current = null; tick(false);
    }
  }
  /* 0012: one-click pane recovery. Resets transient interaction state and repaints from the
     live project document (which is never touched), so an open project survives a pane crash. */
  function recoverPanes() {
    try {
      cancelActiveDrags();
      cancelUndoGesture();
      if (moveRafRef.current) { cancelAnimationFrame(moveRafRef.current); moveRafRef.current = null; moveEvRef.current = null; }
      paintDynamic(); paintWires();
    } catch (e) { reportCaughtError('Studio', e); }
  }
  /* 0006: Escape / window blur / pointercancel abort an in-flight drag without corrupting state:
     geometry is restored to its pre-drag value and the open undo gesture records nothing. */
  function cancelActiveDrags() {
    const st = S.current;
    const d = dragRef.current;
    if (d) {
      const inst = instById(d.id);
      if (inst && d.ix != null) {
        inst.x = d.ix; inst.y = d.iy;
        let g = d.el; if (!g || !g.isConnected) g = svgRef.current && svgRef.current.querySelector(`[data-inst="${d.id}"]`);
        if (g) g.setAttribute('transform', compTransform(inst));
      }
    }
    const c = cpDragRef.current;
    if (c) { const w = st.wires[c.wi]; if (w && w.waypoints && c.orig) w.waypoints[c.ci] = c.orig; }
    const f = freeDragRef.current;
    if (f) { const w = st.wires[f.wi]; if (w && w[f.end] && !w[f.end].inst) { w[f.end].x = f.orig.x; w[f.end].y = f.orig.y; } }
    const hadDrag = !!(d || c || f);
    dragRef.current = null; cpDragRef.current = null; freeDragRef.current = null;
    if (hadDrag) { cancelUndoGesture(); paintWires(); setBump((b) => b + 1); }
  }
  function onSvgDoubleClick(e) {
    const cpEl = e.target.closest('.wire-cp-handle');
    if (cpEl) { removeWireCheckpoint(+cpEl.getAttribute('data-cp-wire'), +cpEl.getAttribute('data-cp-idx')); return; }
    const wireEl = e.target.closest('.wire-hit, .wire');
    if (wireEl && !S.current.pendingPin) {
      const [wx, wy] = svgPoint(e);
      addCheckpointToWire(+wireEl.getAttribute('data-wire'), wx, wy);
      return;
    }
    if (S.current.pendingPin && Date.now() - cpPlacedAtRef.current < 600) return; /* rapid checkpoint clicks read as dblclick — never cancel wiring right after placing a checkpoint */
    if (S.current.pendingPin && !e.target.closest('.comp-body') && !e.target.closest('.pin') && !e.target.closest('.wire-hit, .wire')) { cancelWiring(); return; } /* double-click empty canvas = cancel in-progress wiring */
    if (!S.current.pendingPin && !e.target.closest('.comp-body') && !e.target.closest('.pin')) fitView();
  }
  function onSvgKeyDown(e) {
    const cam = S.current.cam;
    const pinEl = e.target.closest && e.target.closest('.pin');
    const wireEl = e.target.closest && e.target.closest('.wire-hit');
    const compEl = e.target.closest && e.target.closest('.comp-body');
    if (e.key === 'Enter' || e.key === ' ') {
      if (pinEl) { togglePin(pinEl.getAttribute('data-pin-inst'), pinEl.getAttribute('data-pin-id')); e.preventDefault(); return; }
      if (wireEl) { S.current.selWire = +wireEl.getAttribute('data-wire'); S.current.selected = null; S.current.selIds = new Set(); setSelectedId(null); setSelectedIds([]); paintWires(); setBump((b) => b + 1); e.preventDefault(); return; }
      if (compEl) { selectInstance(compEl.getAttribute('data-inst')); e.preventDefault(); return; }
    }
    const partId = pinEl ? pinEl.getAttribute('data-pin-inst') : compEl ? compEl.getAttribute('data-inst') : null;
    if (partId && e.key.indexOf('Arrow') === 0) {
      const inst = instById(S.current.selected || partId); if (!inst) return;
      pushUndo(); // keyboard nudge is a document mutation too: one entry per keypress
      const stepN = e.shiftKey ? 1 : (S.current.snap ? 5 : 1);
      if (e.key === 'ArrowLeft') inst.x -= stepN;
      else if (e.key === 'ArrowRight') inst.x += stepN;
      else if (e.key === 'ArrowUp') inst.y -= stepN;
      else if (e.key === 'ArrowDown') inst.y += stepN;
      const g = svgRef.current.querySelector('.comp-body[data-inst="' + inst.id + '"]');
      if (g) g.setAttribute('transform', compTransform(inst));
      paintWires(); markDirty(); e.preventDefault();
      return;
    }
    cancelCamAnim(); markCamMoving(); /* arrow pan must not fight a tween/wheel-smoothing in flight */
    const step = VIEW_W / cam.k * 0.1 * (e.shiftKey ? 5 : 1);
    if (e.key === 'ArrowLeft') { cam.x -= step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { cam.x += step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { cam.y -= step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { cam.y += step; applyCam(); e.preventDefault(); }
  }

  /* ---------- parts drawer search across ALL 13,365 components ---------- */
  const partsResults = useMemo(() => {
    const sortItems = (arr) => palSort === 'core' ? arr.slice().sort(cmpCoreFirst) : palSort === 'az' ? arr.slice().sort(cmpNameAsc) : arr;
    const coreTab = partsTab === 'core';
    const q = norm(deferredPalQ).trim();
    if (!q) {
      let list = palCat ? D.CORE.filter((c) => c.cat === palCat) : D.CORE;
      if (coreTab) list = list.filter((c) => c.core);
      const sorted = sortItems(list);
      return { items: sorted, total: sorted.length, isSearch: false };
    }
    const toks = q.split(/\s+/);
    let matchTotal = 0;
    const scored = [];
    const idx = trigramIndexRef.current;
    // Single-token queries of 3+ chars go through the trigram index; exact substring filtering below
    // keeps the results identical (an exact match shares every trigram, so it is always a candidate).
    const pool = (idx && toks.length === 1 && toks[0].length >= 3)
      ? idx.search(toks[0], CATALOG.length).map((slug) => bySlug.get(slug)).filter(Boolean)
      : CATALOG;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (palCat && c.cat !== palCat) continue;
      if (coreTab && !c.core) continue;
      // PERF (audit R5): reuse the shared precomputed haystack (App/catalog build c._hay on these same
      // objects); build once and cache on the entry instead of NFD-normalizing 12k entries per keystroke.
      const hay = c._hay || (c._hay = norm(c.name + ' ' + c.slug + ' ' + (c.aliases || []).join(' ')));
      if (!toks.every((t) => hay.includes(t))) continue;
      matchTotal++;
      // Relevance: core articles first, then exact/prefix/name matches, then shorter names.
      const nm = norm(c.name);
      let score = c.core ? 20 : 0;
      if (nm === q) score += 100;
      else if (nm.startsWith(toks[0])) score += 60;
      else if (nm.includes(toks[0])) score += 40;
      score -= Math.min(10, nm.length / 20);
      scored.push({ c, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return { items: sortItems(scored.map((x) => x.c)).slice(0, 80), total: matchTotal, isSearch: true };
  }, [deferredPalQ, palCat, palSort, partsTab]);

  function addPartAtViewportCenter(c) {
    const cam = S.current.cam;
    const def = compDef(c.slug);
    const n2 = S.current.instances.length;
    const cx = cam.x + VIEW_W / cam.k / 2;
    const cy = cam.y + VIEW_H / cam.k / 2;
    const ox = ((n2 % 5) - 2) * 24;
    const oy = (Math.floor(n2 / 5) % 3 - 1) * 24;
    const x = isBreadboardSlug(c.slug) ? Math.round(cx - (def ? def.w / 2 : 432)) : Math.round(cx - (def ? def.w / 2 : 70) + ox);
    const y = isBreadboardSlug(c.slug) ? Math.round(cy - (def ? def.h / 2 : 132)) : Math.round(cy - (def ? def.h / 2 : 50) + oy);
    pushUndo();
    const inst = newInstance(c.slug, L.clamp(x, WORLD_MIN_X, WORLD_MAX_X), L.clamp(y, WORLD_MIN_Y, WORLD_MAX_Y), {});
    if (inst) {
      selectInstance(inst.id);
      tick(false);
      onToast('Added ' + c.name + ' — click pins to wire.');
    }
  }
  const addPartLatestRef = useRef(null);
  useEffect(() => { addPartLatestRef.current = addPartAtViewportCenter; }); // keep ref fresh; stableAddPart below never changes identity (PartTile memo)
  const stableAddPart = useCallback((c) => { if (addPartLatestRef.current) addPartLatestRef.current(c); }, []);
  function addPartAtWorld(slug, wx, wy) {
    const c = bySlug.get(slug); if (!c) return;
    const def = compDef(slug);
    const snapF = S.current.snap ? (v) => Math.round(v / 5) * 5 : (v) => Math.round(v);
    const x = L.clamp(snapF(wx - (def ? def.w / 2 : 60)), WORLD_MIN_X, WORLD_MAX_X);
    const y = L.clamp(snapF(wy - (def ? def.h / 2 : 40)), WORLD_MIN_Y, WORLD_MAX_Y);
    pushUndo();
    const inst = newInstance(slug, x, y, {});
    if (inst) { const na = autoConnectToBreadboard(inst.id); selectInstance(inst.id); tick(false); onToast('Placed ' + c.name + '.' + (na ? ' Connected ' + na + ' leg(s) to breadboard.' : '')); }
  }
  function exportSvgSnapshot() {
    const svg = svgRef.current; if (!svg) return;
    const st2 = S.current;
    const clone = svg.cloneNode(true);
    /* Inline computed paint styles (wave240): the live canvas is styled by styles.css classes
       + CSS variables, none of which exist in a standalone file — a raw clone exports with
       default-black strokes/fills (blacked-out wire casing/text). Copy computed paint props
       onto every cloned node; the trees are parallel until nodes are removed below. */
    const PAINT = [['fill', 'fill'], ['fillOpacity', 'fill-opacity'], ['stroke', 'stroke'], ['strokeOpacity', 'stroke-opacity'], ['strokeWidth', 'stroke-width'], ['strokeDasharray', 'stroke-dasharray'], ['strokeLinecap', 'stroke-linecap'], ['strokeLinejoin', 'stroke-linejoin'], ['strokeMiterlimit', 'stroke-miterlimit'], ['opacity', 'opacity'], ['fontFamily', 'font-family'], ['fontSize', 'font-size'], ['fontWeight', 'font-weight'], ['letterSpacing', 'letter-spacing'], ['textAnchor', 'text-anchor'], ['stopColor', 'stop-color'], ['stopOpacity', 'stop-opacity'], ['color', 'color'], ['visibility', 'visibility']];
    const srcEls = svg.querySelectorAll('*'), dstEls = clone.querySelectorAll('*');
    for (let i = 0; i < srcEls.length && i < dstEls.length; i++) {
      const cs = getComputedStyle(srcEls[i]);
      let sty = '';
      PAINT.forEach(([camel, kebab]) => { const v = cs[camel]; if (v) sty += kebab + ':' + v + ';'; });
      if (sty) dstEls[i].setAttribute('style', sty);
    }
    /* Strip interactive-only layers + the pending-wire preview (not part of the circuit). */
    ['wires-hit-layer', 'wire-ui-layer', 'sel-rect-layer'].forEach((id) => { const el2 = clone.querySelector('#' + id); if (el2) el2.remove(); });
    clone.querySelectorAll('.wire-pending').forEach((el2) => el2.remove());
    /* Content bbox in world coords; the live pan/zoom transform is dropped, so frame the parts. */
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    st2.instances.forEach((inst) => { const d = effDims(inst); minX = Math.min(minX, inst.x); minY = Math.min(minY, inst.y); maxX = Math.max(maxX, inst.x + d.w); maxY = Math.max(maxY, inst.y + d.h); });
    (st2.wires || []).forEach((w) => { (w.waypoints || []).forEach((pt) => { if (pt) { minX = Math.min(minX, pt[0]); minY = Math.min(minY, pt[1]); maxX = Math.max(maxX, pt[0]); maxY = Math.max(maxY, pt[1]); } }); [w.a, w.b].forEach((ep) => { if (ep && ep.x != null) { minX = Math.min(minX, ep.x); minY = Math.min(minY, ep.y); maxX = Math.max(maxX, ep.x); maxY = Math.max(maxY, ep.y); } }); });
    const hasContent = maxX > minX && maxY > minY;
    const pad = 40;
    const bx = hasContent ? minX - pad : 0, by = hasContent ? minY - pad : 0;
    const bw = hasContent ? (maxX - minX) + pad * 2 : 980, bh = hasContent ? (maxY - minY) + pad * 2 : 620;
    const world = clone.querySelector('#cam-world');
    if (world) {
      world.removeAttribute('transform'); /* drop live camera pan/zoom */
      const gridRect = world.querySelector(':scope > rect');
      if (gridRect) { gridRect.setAttribute('x', bx); gridRect.setAttribute('y', by); gridRect.setAttribute('width', bw); gridRect.setAttribute('height', bh); }
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      const scs = getComputedStyle(svg).backgroundColor;
      bg.setAttribute('fill', scs && scs !== 'rgba(0, 0, 0, 0)' && scs !== 'transparent' ? scs : '#17181C');
      bg.setAttribute('x', bx); bg.setAttribute('y', by); bg.setAttribute('width', bw); bg.setAttribute('height', bh);
      world.insertBefore(bg, world.firstChild);
    }
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('viewBox', bx + ' ' + by + ' ' + bw + ' ' + bh);
    clone.setAttribute('width', Math.round(bw)); clone.setAttribute('height', Math.round(bh));
    clone.removeAttribute('id'); clone.removeAttribute('class'); clone.removeAttribute('tabindex');
    download('schemarick-circuit.svg', new XMLSerializer().serializeToString(clone), 'image/svg+xml');
    onToast('Exported SVG snapshot.');
  }
  function clearBlankCanvas() {
    pushUndo(); stopSim();
    const st2 = S.current;
    st2.instances = []; st2.wires = []; st2.selected = null; st2.selIds = new Set(); st2.selWire = null; st2.pendingPin = null; st2.pendingFree = null; st2.pendingWaypoints = []; SIM.invalidateTopology(st2);
    st2.serial = []; st2._serDirty = false; st2.plot = []; st2.simMs = 0; st2.warnings = []; st2.short = false;
    pcbStateRef.current = EMPTY_PCB_STATE;
    publishViewLayout({ schPos: {}, pcbPos: {} }, 'clear-blank');
    setSelectedId(null); tick(false); setBump((b) => b + 1);
    onToast('New blank canvas ready — drag parts from Library.');
  }

  /* ---------- Bidirectional Board <-> Schematic <-> PCB Sync Dispatcher ---------- */
  function currentSyncState() {
    return {
      instances: S.current.instances,
      wires: S.current.wires,
      viewLayout: viewLayoutRef.current,
      pcb: pcbStateRef.current
    };
  }
  function commitSyncState(next, undoLabel, skipUndo = false) {
    if (!skipUndo) pushUndo(undefined, undoLabel);
    const st2 = S.current;
    st2.instances = next.instances.slice();
    let maxNumericId = st2.counter || 0;
    st2.instances.forEach((inst) => {
      const m = /^i(\d+)$/.exec(inst.id);
      if (m && m[1]) maxNumericId = Math.max(maxNumericId, parseInt(m[1], 10));
    });
    st2.counter = maxNumericId;
    st2.wires = next.wires.slice();
    pcbStateRef.current = next.pcb;
    publishViewLayout(next.viewLayout, undoLabel || 'sync-commit');
    SIM.invalidateTopology(st2);
    tick(false);
    markDirty();
    setBump((b) => b + 1);
  }

  /* ---------- derived selection state ---------- */
  const st = S.current;
  // 0002: every view prop below is read from the project store, never from S.current directly.
  const viewDoc = syncProjectDocument('render');
  const livePcbScene = projectCircuitToPcbScene(
    projectSelectors.instances(viewDoc) as CircuitInstance[],
    projectSelectors.wires(viewDoc) as CircuitWire[],
    projectSelectors.nets(viewDoc),
    bySlug,
    projectSelectors.viewLayout(viewDoc),
    projectSelectors.pcb(viewDoc)
  );
  const selInst = selectedId ? instById(selectedId) : null;
  const selCount = st.selIds ? st.selIds.size : 0; const isMulti = selCount > 1;
  const selDef = selInst ? compDef(selInst.slug) : null;
  const selWireObj = st.selWire != null ? st.wires[st.selWire] : null;
  const selWireA = selWireObj ? instById(selWireObj.a.inst) : null;
  const selWireB = selWireObj ? instById(selWireObj.b.inst) : null;
  const selWireNet = selWireObj && st.nets ? st.nets.netOf(selWireObj.a.inst, selWireObj.a.pin) : -1;
  const selWireV = selWireNet >= 0 && st.nets.list[selWireNet] ? st.nets.list[selWireNet].volts : null;
  const pinOpts = [];
  st.instances.forEach((i2) => compDef(i2.slug).pins.forEach((p) => pinOpts.push({ inst: i2, pin: p })));
  st.instances.forEach((i2) => {
    if (isBreadboardSlug(i2.slug) && i2.id === selectedId)
      L.bbAllHoles(L.bbSizeFor(i2.slug)).forEach((h) => pinOpts.push({ inst: i2, pin: { id: h, name: 'hole · ' + L.bbStripKey(h), type: 'signal' } }));
  });
  void bump;

  function deleteSelectedPart() {
    if (S.current.selIds && S.current.selIds.size > 1) { deleteInstances([...S.current.selIds]); return; }
    if (!selInst) return;
    deleteInstanceById(selInst.id); // default delete leaves wires as-is (free ends)
  }
  function duplicateSelectedPart() {
    if (selectedIdList().length > 1 || (selInst && S.current.wires.some((w) => w.a.inst === selInst.id || w.b.inst === selInst.id))) { duplicateSelection(); return; }
    if (!selInst) return;
    pushUndo();
    const copy = newInstance(selInst.slug, selInst.x + 36, selInst.y + 36, JSON.parse(JSON.stringify(selInst.params)), uniqueK(selInst.k), selInst.rot || 0, instScale(selInst));
    if (copy) { selectInstance(copy.id); tick(false); onToast('Duplicated ' + selInst.k + '.'); }
  }
  function deleteSelectedWire() {
    if (st.selWire == null || !st.wires[st.selWire]) return;
    deleteWireByIdx(st.selWire);
  }

  /* ---------- right sidebar tab contents ---------- */
  const inspectorBody = (
    <div className="right-pane inspector">
      {isMulti ? (
        <div className="mac-insp-card">
          <h3>{selCount} parts selected</h3>
          <p className="small muted" style={{ margin: '4px 0 10px' }}>{st.instances.filter((i) => st.selIds.has(i.id)).map((i) => i.k).join(', ')}</p>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="btn btn-sm btn-danger" onClick={() => deleteInstances([...st.selIds])}><Icon name="trash" size={13} /> Delete all</button>
            <button className="btn btn-sm" onClick={clearSelection}>Clear</button>
          </div>
        </div>
      ) : selWireObj ? (
        <div className="mac-insp-card">
          <div className="insp-title-row">
            <h3>Selected Wire</h3>
            <span className="mono small" style={{ color: wireColor(selWireV, st.short), fontWeight: 700 }}>{selWireV == null ? 'floating' : selWireV.toFixed(2) + ' V'}</span>
          </div>
          <p className="small muted" style={{ margin: '4px 0 10px' }}>
            <span className="mono">{selWireA ? selWireA.k : '?'}:{selWireObj.a.pin}</span> → <span className="mono">{selWireB ? selWireB.k : '?'}:{selWireObj.b.pin}</span>
          </p>
          <div className="wire-swatch-label">Wire color (freely customizable)</div>
          <div className="wire-swatches" role="group" aria-label="Wire color">
            {WIRE_SWATCHES.map((sw) => (
              <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                className={'wire-swatch' + ((selWireObj.color || '#30D158').toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                style={{ background: sw.id }}
                onClick={() => { pushUndo(); selWireObj.color = sw.id; pickActiveWireColor(sw.id); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }} />
            ))}
            <label className="wire-swatch wire-swatch-custom" title="Pick any custom wire color" style={{ background: selWireObj.color || '#30D158' }}>
              <input type="color" aria-label="Custom wire color" value={selWireObj.color || '#30D158'}
                onChange={(e) => { selWireObj.color = e.target.value; pickActiveWireColor(e.target.value); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }} />
            </label>
          </div>
          <div className="wire-swatch-label" style={{ marginTop: 10 }}>Wire routing</div>
          <div className="insp-seg cols-4" role="group" aria-label="Selected wire design">
            {([['ortho', '90°'], ['curved', 'Curved'], ['angled', '45°'], ['straight', 'Straight']] as const).map(([stId, lbl]) => (
              <button key={stId} type="button"
                className={(selWireObj.style || 'ortho') === stId ? 'on' : ''}
                onClick={() => { pushUndo(); selWireObj.style = stId; pickActiveWireStyle(stId); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }}
              >{lbl}</button>
            ))}
          </div>
          <div className="wire-swatch-label" style={{ marginTop: 9 }}>Pattern &amp; gauge</div>
          <div className="insp-seg cols-4" style={{ marginBottom: 6 }} role="group" aria-label="Selected wire pattern">
            {([['solid', 'Solid'], ['dashed', 'Dashed'], ['striped', 'Striped'], ['glow', 'Glow']] as const).map(([pat, lbl]) => (
              <button key={pat} type="button"
                className={(selWireObj.pattern || 'solid') === pat ? 'on' : ''}
                onClick={() => { pushUndo(); selWireObj.pattern = pat; pickActiveWirePattern(pat); paintWires(); markDirty(); setBump((b) => b + 1); }}
              >{lbl}</button>
            ))}
          </div>
          <div className="insp-seg cols-3" role="group" aria-label="Selected wire thickness">
            {([[2.2, 'Thin'], [3.2, 'Normal'], [4.8, 'Thick']] as const).map(([wd, lbl]) => (
              <button key={lbl} type="button"
                className={(Number(selWireObj.width) || 3.2) === wd ? 'on' : ''}
                onClick={() => { pushUndo(); selWireObj.width = wd; pickActiveWireWidth(wd); paintWires(); markDirty(); setBump((b) => b + 1); }}
              >{lbl}</button>
            ))}
          </div>
          <div className="insp-btn-row" style={{ marginTop: 10 }}>
            {selWireObj.waypoints && selWireObj.waypoints.length > 0 && (
              <button className="btn btn-sm" onClick={() => resetWireRoute(st.selWire)}><Icon name="reset" size={12} /> Reset route ({selWireObj.waypoints.length})</button>
            )}
            <button className="btn btn-sm btn-danger" onClick={deleteSelectedWire}><Icon name="trash" size={12} /> Delete wire</button>
          </div>
        </div>
      ) : selInst && selDef ? (
        <>
          <div className="mac-insp-card">
            <div className="insp-part-head">
              <HtmlMarkup className="insp-thumb" html={getPartThumb(selDef.c)} />
              <div className="insp-part-meta">
                <div className="insp-title-row">
                  <h3>{selDef.c.name}</h3>
                  <a className="small" href={BASE_NOSLASH + '/c/' + selInst.slug}>Article ↗</a>
                </div>
                <div className="small muted insp-ref-row">
                  <label htmlFor="insp-name-input">Name</label>
                  <input id="insp-name-input" className="insp-name-input mono" key={selInst.id + ':' + selInst.k} defaultValue={selInst.k} maxLength={32} spellCheck={false} aria-label="Component name (variable) — type a unique name, Enter to save"
                    onBlur={(e) => { if (!renameInstance(selInst, e.currentTarget.value)) e.currentTarget.value = selInst.k; }}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = selInst.k; e.currentTarget.blur(); } }} />
                  <span>· {selDef.c.cat} · {selDef.pins.length} pins</span>
                </div>
              </div>
            </div>
            {selDef.c.sim.behavior === 'controller' && (
              <div className="ctl-row">
                <label>Firmware mode</label>
                <select value={selInst.params.mode || 'blink'} onChange={(e) => {
                  selInst.params.mode = e.target.value; markDirty();
                  S.current.sketchStopped = false;
                  S.current._runner = null; S.current._runnerSrc = undefined; S.current._serBuf = ''; S.current._sketchT0 = S.current.simMs;
                  selInst._pinModes = {};
                  if (e.target.value === 'sketch') { const cb = combinedSketch(); selInst.params.sketchSource = cb.code; if (Object.keys(S.current.files || {}).length > 1) { selInst.params.files = Object.assign({}, S.current.files); selInst.params.mainFile = S.current.mainFile || 'main.ino'; } }
                  const nc = CODE_BY_MODE[e.target.value] || code;
                  S.current.code = nc; S.current.codeTitle = 'main.ino — ' + e.target.value;
                  setCode(nc); setCodeTitle(S.current.codeTitle);
                  tick(false); setBump((b) => b + 1);
                  onToast('Firmware mode: ' + e.target.options[e.target.selectedIndex].text);
                }}>
                  {[['sketch', 'Custom Sketch (Code tab)'], ['blink', 'Blink LED (D9/D13)'], ['traffic', 'Traffic light (D9/D10/D11)'], ['servoFollow', 'Servo from A0'], ['sensorLog', 'Env sensor → Serial + OLED'], ['ultrasonic', 'Ultrasonic zones (D5/D6/D7)'], ['ldrDimmer', 'LDR → PWM dimmer'], ['burglar', 'PIR alarm (D2 in)'], ['analogLog', 'Analog logger (A0)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <button className="btn btn-sm btn-primary" style={{ marginTop: 6 }} onClick={() => setRightTab('code')}>Open Code Editor →</button>
              </div>
            )}
            {(selDef.c.sim.controls || []).map((ctl) => {
              const val = selInst.params[ctl.id];
              const effKind = ctl.kind || ((ctl.min > 0 && ctl.max / ctl.min >= 100) ? 'logselect' : 'range'); // wide linear ranges (e.g. pot totalOhms 100Ω–1MΩ) ride the log slider instead of jumping 100k→100s
              const applyParam = (e) => {
                if (ctl.kind === 'toggle') selInst.params[ctl.id] = e.target.checked ? 1 : 0;
                else if (ctl.kind === 'text') selInst.params[ctl.id] = e.target.value;
                else if (effKind === 'logselect') selInst.params[ctl.id] = L.logSliderValue(parseFloat(e.target.value) / 1000, ctl.min, ctl.max);
                else selInst.params[ctl.id] = parseFloat(e.target.value);
                tick(false); // live sim/tutor feedback during drag; React commit deferred for sliders
              };
              const onParam = (e) => { if (ctl.kind === 'toggle') pushUndo(); applyParam(e); markDirty(); setBump((b) => b + 1); };
              const onSlider = (e) => { if (!sliderDirtyRef.current) { paramSnapRef.current = snapshotCircuit(); beginUndoGesture(paramSnapRef.current); } applyParam(e); sliderDirtyRef.current = true; const t = e.currentTarget; t.style.setProperty('--fill', ((t.value - t.min) / (t.max - t.min) * 100) + '%'); const row = t.closest('.ctl-row'); if (row) { const fv = fmtCtlValue(ctl, selInst.params[ctl.id]); const o = row.querySelector('output'); if (o) o.textContent = fv; const num = row.querySelector('.ctl-num'); if (num) num.value = fv; } }; /* live readout+fill during drag: React commit stays deferred to release; inputs are UNCONTROLLED (defaultValue+key) so no re-render can snap the thumb back mid-hold */
              const commitSlider = () => { if (!sliderDirtyRef.current) return; sliderDirtyRef.current = false; if (paramSnapRef.current) { if (historyRef.current.gestureActive) commitUndoGesture(); else pushUndo(paramSnapRef.current); paramSnapRef.current = null; } markDirty(); setBump((b) => b + 1); };
              const commitNum = (raw) => { const n = parseEngValue(raw, ctl); if (n == null || !isFinite(n)) { setBump((b) => b + 1); return; } if (paramSnapRef.current) { if (historyRef.current.gestureActive) commitUndoGesture(); else pushUndo(paramSnapRef.current); paramSnapRef.current = null; } else pushUndo(); selInst.params[ctl.id] = Math.max(ctl.min, Math.min(ctl.max, n)); markDirty(); tick(false); setBump((b) => b + 1); };
              const liveNum = (e) => { const n = parseEngValue(e.currentTarget.value, ctl); if (n == null || !isFinite(n)) return; selInst.params[ctl.id] = Math.max(ctl.min, Math.min(ctl.max, n)); tick(false); const row = e.currentTarget.closest('.ctl-row'); const o = row && row.querySelector('output'); if (o) o.textContent = fmtCtlValue(ctl, selInst.params[ctl.id]); }; // live re-solve while typing: pin/wire voltages track every keystroke
              const numInput = (<input className="txt-in ctl-num" aria-label={ctl.label + ' value'} title="Type a value (e.g. 4k7, 10k, 1M, 100u) — applies live as you type, Enter/blur commits one undo step" key={String(val)} defaultValue={fmtCtlValue(ctl, val)} onFocus={() => { if (!paramSnapRef.current) paramSnapRef.current = snapshotCircuit(); }} onChange={liveNum} onBlur={(e) => commitNum(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { commitNum(e.target.value); e.currentTarget.blur(); } }} />);
              if (ctl.kind === 'toggle') return <div className="ctl-row" key={ctl.id}><label><input type="checkbox" checked={(val || 0) > 0.5} onChange={onParam} /> {ctl.label}</label></div>;
              if (ctl.kind === 'text') return <div className="ctl-row" key={ctl.id}><label>{ctl.label}</label><input className="txt-in" type="text" aria-label={ctl.label} value={val || ''} onChange={onParam} /></div>;
              if (ctl.kind === 'select') return <div className="ctl-row" key={ctl.id}><label>{ctl.label}</label><select className="txt-in" aria-label={ctl.label} value={val || ctl.def} onChange={(e) => { pushUndo(); selInst.params[ctl.id] = e.target.value; markDirty(); tick(false); setBump((b) => b + 1); }}>{(ctl.options || []).map((o) => <option key={o} value={o}>{o}</option>)}</select></div>;
              if (effKind === 'logselect') {
                const idx = Math.round(L.logSliderPos(Math.max(val || ctl.def, ctl.min), ctl.min, ctl.max) * 1000);
                return (
                  <div className="ctl-row" key={ctl.id}>
                    <div className="ctl-head"><label>{ctl.label}</label><output aria-live="polite">{fmtCtlValue(ctl, val)}</output>{numInput}</div>
                    <input key={'rnglog-' + ctl.id + ':' + idx} type="range" aria-label={ctl.label} min="0" max="1000" step="1" defaultValue={idx} style={{ '--fill': (idx / 10) + '%' }} onChange={onSlider} onPointerUp={commitSlider} onPointerCancel={commitSlider} onKeyUp={commitSlider} onBlur={commitSlider} />
                    {ctl.id === 'ohms' && (
                      <div className="quick-val-row">
                        {[220, 330, 1000, 4700, 10000, 100000].map((oh) => (
                          <button key={oh} type="button" className={'qv-btn' + (Math.abs((val || 0) - oh) < oh * 0.08 ? ' on' : '')}
                            onClick={() => { pushUndo(); selInst.params.ohms = oh; markDirty(); tick(false); setBump((b) => b + 1); }}>{L.fmtOhms(oh)}</button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <div className="ctl-row" key={ctl.id}>
                  <div className="ctl-head"><label>{ctl.label}</label><output aria-live="polite">{fmtCtlValue(ctl, val)}</output>{numInput}</div>
                  <input key={'rng-' + ctl.id + ':' + val} type="range" aria-label={ctl.label} min={ctl.min} max={ctl.max} step={ctl.step || (ctl.max - ctl.min) / 100} defaultValue={val} style={{ '--fill': ((val - ctl.min) / (ctl.max - ctl.min) * 100) + '%' }} onChange={onSlider} onPointerUp={commitSlider} onPointerCancel={commitSlider} onKeyUp={commitSlider} onBlur={commitSlider} />
                </div>
              );
            })}
            {[{ id: 'farad', label: 'Capacitance', fmt: (v) => L.fmtFarad(v), min: 1e-12, max: 10 },
              { id: 'r0', label: 'R₀ @25°C', fmt: (v) => L.fmtOhms(Math.round(v)), min: 1, max: 1e6 },
              { id: 'beta', label: 'Beta (K)', fmt: (v) => String(Math.round(v)), min: 0, max: 10000 }]
              .filter((f) => selInst.params[f.id] != null && !(selDef.c.sim.controls || []).some((c) => c.id === f.id))
              .map((f) => { const v = selInst.params[f.id]; const commitExtra = (raw) => { const n = parseEngValue(raw, f); if (n == null || !isFinite(n)) { setBump((b) => b + 1); return; } if (paramSnapRef.current) { if (historyRef.current.gestureActive) commitUndoGesture(); else pushUndo(paramSnapRef.current); paramSnapRef.current = null; } else pushUndo(); selInst.params[f.id] = Math.max(f.min, Math.min(f.max, n)); markDirty(); tick(false); setBump((b) => b + 1); };
                const liveExtra = (e) => { const n = parseEngValue(e.currentTarget.value, f); if (n == null || !isFinite(n)) return; selInst.params[f.id] = Math.max(f.min, Math.min(f.max, n)); tick(false); const o = e.currentTarget.closest('.ctl-row') && e.currentTarget.closest('.ctl-row').querySelector('output'); if (o) o.textContent = f.fmt(selInst.params[f.id]); };
                return (<div className="ctl-row" key={f.id}><div className="ctl-head"><label>{f.label}</label><output aria-live="polite">{f.fmt(v)}</output><input className="txt-in ctl-num" aria-label={f.label + ' value'} title="Type a value (e.g. 100u, 4k7) — applies live as you type" key={String(v)} defaultValue={f.fmt(v)} onFocus={() => { if (!paramSnapRef.current) paramSnapRef.current = snapshotCircuit(); }} onChange={liveExtra} onBlur={(e) => commitExtra(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { commitExtra(e.target.value); e.currentTarget.blur(); } }} /></div></div>); })}
            {(selDef.c.sim.behavior === 'button' || selDef.c.sim.behavior === 'switch') && (
              <div className="ctl-row" key="contact-mode">
                <div className="ctl-head">
                  <label>Contact type</label>
                  <output className="mono">{selInst.params.contactMode === 'NC' || selInst.params.nc > 0.5 ? 'NC (Normally Closed)' : 'NO (Normally Open)'}</output>
                </div>
                <div className="segmented" role="group" aria-label="Switch contact type" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                  <button type="button" className={selInst.params.contactMode !== 'NC' && !(selInst.params.nc > 0.5) ? 'active' : ''}
                    onClick={() => { pushUndo(); selInst.params.contactMode = 'NO'; selInst.params.nc = 0; markDirty(); tick(false); setBump((b) => b + 1); }}>
                    NO (Open)
                  </button>
                  <button type="button" className={selInst.params.contactMode === 'NC' || selInst.params.nc > 0.5 ? 'active' : ''}
                    onClick={() => { pushUndo(); selInst.params.contactMode = 'NC'; selInst.params.nc = 1; markDirty(); tick(false); setBump((b) => b + 1); }}>
                    NC (Closed)
                  </button>
                </div>
              </div>
            )}
            <div className="insp-btn-row">
              <button className="btn btn-sm" onClick={() => rotateInstance(selInst.id, 1)}><Icon name="rotate" size={13} /> Rotate</button>
              {['resistor', 'capacitor', 'inductor', 'button', 'switch'].includes(selDef.c.sim.behavior) && (selDef.pins || []).length >= 2 && (
                <button type="button" className="btn btn-sm" title="Swap wire connections between leads 1 and 2" onClick={() => {
                  const p0 = selDef.pins[0].id;
                  const p1 = selDef.pins[1].id;
                  let swapped = 0;
                  pushUndo();
                  S.current.wires.forEach((w) => {
                    ['a', 'b'].forEach((end) => {
                      const ep = w[end];
                      if (ep && ep.inst === selInst.id) {
                        if (ep.pin === p0) { ep.pin = p1; swapped++; }
                        else if (ep.pin === p1) { ep.pin = p0; swapped++; }
                      }
                    });
                  });
                  SIM.invalidateTopology(S.current);
                  markDirty(); tick(false); setBump((b) => b + 1);
                  onToast(swapped ? `Swapped ${p0} ↔ ${p1} on ${swapped} connection${swapped === 1 ? '' : 's'}.` : 'No wires attached to swap.');
                }}>Swap Pins</button>
              )}
              <button className="btn btn-sm" onClick={duplicateSelectedPart} title="Duplicate (Ctrl+D)"><Icon name="copy" size={13} /> Duplicate</button>
              <button className="btn btn-sm" onClick={() => copySelection()} title="Copy (Ctrl+C)"><Icon name="copy" size={13} /> Copy</button>
              <button className="btn btn-sm btn-danger" onClick={deleteSelectedPart} title="Delete part — its wires stay exactly as-is (Del)"><Icon name="trash" size={13} /> Delete</button>
            </div>
            {!isBreadboardSlug(selInst.slug) && (
              <div className="ctl-row" style={{ marginTop: 8 }}>
                <div className="ctl-head"><label>Size</label><output aria-live="polite">{Math.round(instScale(selInst) * 100)}%</output></div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <button type="button" className="btn btn-sm" title="Smaller ([)" onClick={() => { if (!scaleSnapRef.current) scaleSnapRef.current = snapshotCircuit(); setInstanceScale(selInst, instScale(selInst) * 0.85, { noUndo: true, quiet: true }); commitScaleGesture(); setBump((b) => b + 1); }}>−</button>
                  <input key={'size-' + selInst.id + ':' + Math.round(instScale(selInst) * 100)} type="range" aria-label="Part size" min={40} max={250} step={1} defaultValue={Math.round(instScale(selInst) * 100)} style={{ flex: 1, '--fill': ((instScale(selInst) * 100 - 40) / 210 * 100) + '%' }}
                    onPointerDown={() => { if (!scaleSnapRef.current) scaleSnapRef.current = snapshotCircuit(); }}
                    onChange={(e) => { const t = e.currentTarget; t.style.setProperty('--fill', ((t.value - 40) / 210 * 100) + '%'); const o = t.closest('.ctl-row') && t.closest('.ctl-row').querySelector('output'); if (o) o.textContent = t.value + '%'; setInstanceScale(selInst, parseFloat(t.value) / 100, { noUndo: true, quiet: true }); paintDynamic(); }}
                    onPointerUp={commitScaleGesture} onPointerCancel={commitScaleGesture} onKeyUp={commitScaleGesture} onBlur={commitScaleGesture} />
                  <button type="button" className="btn btn-sm" title="Larger (])" onClick={() => { if (!scaleSnapRef.current) scaleSnapRef.current = snapshotCircuit(); setInstanceScale(selInst, instScale(selInst) * 1.18, { noUndo: true, quiet: true }); commitScaleGesture(); setBump((b) => b + 1); }}>+</button>
                  <button type="button" className="btn btn-sm" title="Reset size to 100%" onClick={() => { if (!scaleSnapRef.current) scaleSnapRef.current = snapshotCircuit(); setInstanceScale(selInst, 1, { noUndo: true, quiet: true }); commitScaleGesture(); setBump((b) => b + 1); }}>100%</button>
                </div>
                <p className="small muted" style={{ margin: '4px 0 0' }}>Centre stays fixed when resizing; wires follow the pins. Shortcuts: [ ] resize · Ctrl+C/X/V copy/cut/paste · Ctrl+D duplicate · Del removes the part, wires stay</p>
              </div>
            )}
          </div>
          {isBreadboardSlug(selInst.slug) && (
            <div className="mac-insp-card">
              <h4>Breadboard Jumper</h4>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 6 }}>
                <input className="txt-in mono" list="bb-hole-list" aria-label="Hole A" placeholder="a17" value={holeFrom} onChange={(e) => setHoleFrom(e.target.value.trim().toLowerCase())} />
                <input className="txt-in mono" list="bb-hole-list" aria-label="Hole B" placeholder="f17" value={holeTo} onChange={(e) => setHoleTo(e.target.value.trim().toLowerCase())} />
              </div>
              <button className="btn btn-sm btn-primary" style={{ width: '100%' }} onClick={() => {
                if (!L.bbParseHole(holeFrom, L.bbSizeFor(selInst.slug).rows) || !L.bbParseHole(holeTo, L.bbSizeFor(selInst.slug).rows)) { onToast('Hole names look like a17, e17, tpa1.'); return; }
                const reason = tryAddWire({ inst: selInst.id, pin: holeFrom }, { inst: selInst.id, pin: holeTo });
                if (reason) { onToast(reason); return; }
                tick(false); setBump((b) => b + 1); onToast('Wired ' + holeFrom + ' → ' + holeTo);
              }}>Connect Holes</button>
            </div>
          )}
          <div className="mac-insp-card">
            <div className="insp-title-row">
              <h4>Live Pin Voltages</h4>
            </div>
            <div ref={pinsRef} />
          </div>
        </>
      ) : (
        <div className="mac-insp-card insp-overview" data-testid="board-inspect-overview">
          <div className="insp-title-row">
            <div className="insp-title-lead">
              <h3>Circuit Overview</h3>
              <span className={'insp-status' + (st.short ? ' err' : runningUi ? ' live' : '')}>
                <span className="insp-status-dot" aria-hidden="true" />
                {st.short ? 'Short' : runningUi ? 'Live' : 'Ready'}
              </span>
            </div>
            <span className="insp-title-actions">
              <button type="button" className="btn btn-sm" onClick={() => setRightTab('code')} title="Open the code editor">Code →</button>
              <button type="button" className="btn btn-sm" onClick={() => fitView()} title="Fit the circuit to the canvas">Fit</button>
            </span>
          </div>
          {(() => {
            const netCount = st.nets ? st.nets.list.length : 0;
            const joinedCount = st.nets ? st.nets.list.filter((n) => (n.pins || []).length > 1).length : 0;
            return (
              <div className="insp-kpi-grid">
                <div title="Parts placed on the canvas"><b>{st.instances.length}</b><span>Parts</span></div>
                <div title="Wires drawn between pins"><b>{st.wires.length}</b><span>Wires</span></div>
                <div title={`${netCount} electrical nets (${joinedCount} joined by wires)`}>
                  <b>{netCount}</b>
                  <span>Nets<em className="kpi-joined"> · {joinedCount} joined</em></span>
                </div>
              </div>
            );
          })()}

          <div className="wire-swatch-label">
            <span>Wire Defaults</span>
            <span className="mono insp-wire-meta">{activeWireStyle} · {activeWirePattern} · {activeWireWidth}px</span>
          </div>
          <div className="insp-wire-preview" aria-hidden="true">
            <svg width="100%" height="12" viewBox="0 0 180 12" preserveAspectRatio="none">
              <line
                x1="2"
                y1="6"
                x2="178"
                y2="6"
                stroke={activeWireColor}
                strokeWidth={Math.min(5, activeWireWidth)}
                strokeLinecap="round"
                strokeDasharray={activeWirePattern === 'dashed' ? '8 5' : activeWirePattern === 'striped' ? '4 4' : undefined}
              />
            </svg>
          </div>
          <select className="txt-in" style={{ width: '100%', height: 28, fontSize: 12, marginBottom: 8 }} aria-label="Wire color standard" title="Load a standard wire color convention"
            value={wirePalette} onChange={(e) => setWirePalette(e.target.value)}>
            <option value="default">Studio defaults</option>
            <option value="arduino">Arduino convention</option>
            <option value="iec">IEC 60446 (AC mains)</option>
            <option value="din">DIN 47100 (multicore)</option>
            <option value="colorblind">Colorblind-safe</option>
          </select>
          <div className="wire-swatches" role="group" aria-label="Default wire color">
            {wirePalette === 'default'
              ? WIRE_SWATCHES.map((sw) => (
                  <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                    className={'wire-swatch' + (activeWireColor.toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                    style={{ background: sw.id }}
                    onClick={() => pickActiveWireColor(sw.id)} />
                ))
              : (wirePalette === 'arduino' ? ARDUINO_WIRE_COLORS : wirePalette === 'iec' ? IEC_60446_COLORS : wirePalette === 'din' ? DIN_47100_COLORS : COLORBLIND_WIRE_PALETTE).map((p) => (
                  <button key={p.name} type="button" title={p.name} aria-label={p.name}
                    className={'wire-swatch' + (activeWireColor.toLowerCase() === p.hex.toLowerCase() ? ' on' : '')}
                    style={{ background: p.hex }}
                    onClick={() => pickActiveWireColor(p.hex)} />
                ))}
            <label className="wire-swatch wire-swatch-custom" title="Pick any custom wire color" style={{ background: activeWireColor }}>
              <input type="color" aria-label="Custom wire color" value={activeWireColor} onChange={(e) => pickActiveWireColor(e.target.value)} />
            </label>
          </div>

          <div className="wire-swatch-label" style={{ marginTop: 10 }}>Routing</div>
          <div className="insp-seg cols-4" role="group" aria-label="Default wire design">
            {([['ortho', '90°'], ['curved', 'Curved'], ['angled', '45°'], ['straight', 'Straight']] as const).map(([stId, lbl]) => (
              <button key={stId} type="button" className={activeWireStyle === stId ? 'on' : ''} onClick={() => pickActiveWireStyle(stId)}>
                {lbl}
              </button>
            ))}
          </div>

          <div className="wire-swatch-label" style={{ marginTop: 9 }}>Pattern &amp; Gauge</div>
          <div className="insp-seg cols-4" style={{ marginBottom: 6 }} role="group" aria-label="Default wire pattern">
            {([['solid', 'Solid'], ['dashed', 'Dashed'], ['striped', 'Striped'], ['glow', 'Glow']] as const).map(([pat, lbl]) => (
              <button key={pat} type="button" className={activeWirePattern === pat ? 'on' : ''} onClick={() => pickActiveWirePattern(pat)}>
                {lbl}
              </button>
            ))}
          </div>
          <div className="insp-seg cols-3" style={{ marginBottom: 10 }} role="group" aria-label="Default wire thickness">
            {([[2.2, 'Thin'], [3.2, 'Normal'], [4.8, 'Thick']] as const).map(([wd, lbl]) => (
              <button key={lbl} type="button" className={activeWireWidth === wd ? 'on' : ''} onClick={() => pickActiveWireWidth(wd)}>
                {lbl}
              </button>
            ))}
          </div>
          {st.wires.length > 0 && (
            <button type="button" className="btn btn-sm" style={{ width: '100%' }} onClick={() => {
              pushUndo();
              st.wires.forEach((w) => {
                w.style = activeWireStyleRef.current;
                w.pattern = activeWirePatternRef.current;
                w.width = activeWireWidthRef.current;
              });
              paintWires();
              markDirty();
              setBump((b) => b + 1);
              onToast(`Applied ${activeWireStyle} / ${activeWirePattern} style to all ${st.wires.length} wires.`);
            }}>
              Apply style to all {st.wires.length} wires
            </button>
          )}
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {describeNetlistForScreenReader(Object.fromEntries((st.nets ? st.nets.list : []).map((n, i) => ['N' + i, (n.pins || []).map((p) => { const inst = st.instances.find((x) => x.id === p.inst); return (inst ? inst.k : p.inst) + '.' + p.pin; })])))}
      </div>

      <div className="mac-insp-card">
        <h4>Quick Wire Connection</h4>
        <div className="insp-qwire-grid">
          <select className="insp-qw-from" aria-label="From pin" value={wireFrom} onChange={(e) => setWireFrom(e.target.value)}>
            <option value="">From pin…</option>
            {pinOpts.map((o) => { const key = o.inst.id + '::' + o.pin.id; return <option key={key} value={key}>{o.inst.k} · {o.pin.id} ({o.pin.name})</option>; })}
          </select>
          <button
            type="button"
            className="btn btn-sm insp-qw-swap"
            aria-label="Swap From and To pins"
            title="Swap From and To"
            onClick={() => { const a = wireFrom; setWireFrom(wireTo); setWireTo(a); }}
          >
            ⇄
          </button>
          <select className="insp-qw-to" aria-label="To pin" value={wireTo} onChange={(e) => setWireTo(e.target.value)}>
            <option value="">To pin…</option>
            {pinOpts.map((o) => { const key = o.inst.id + '::' + o.pin.id; return <option key={key} value={key}>{o.inst.k} · {o.pin.id} ({o.pin.name})</option>; })}
          </select>
        </div>
        <button
          type="button"
          className="btn btn-sm btn-primary"
          style={{ width: '100%' }}
          disabled={!wireFrom || !wireTo || wireFrom === wireTo}
          onClick={() => {
            const a = pinOpts.find((o) => o.inst.id + '::' + o.pin.id === wireFrom);
            const b = pinOpts.find((o) => o.inst.id + '::' + o.pin.id === wireTo);
            if (!a || !b) { onToast('Pick two different pins.'); return; }
            const reason = tryAddWire({ inst: a.inst.id, pin: a.pin.id }, { inst: b.inst.id, pin: b.pin.id });
            if (reason) { onToast(reason); return; }
            tick(false); onToast('Wired ' + a.inst.k + ':' + a.pin.id + ' → ' + b.inst.k + ':' + b.pin.id);
          }}
        >
          Connect Pins
        </button>
      </div>

      <div className="mac-insp-card">
        <h4>Pin Ownership (active sketch)</h4>
        {(() => {
          const matrix = buildPinOwnershipMatrix(code);
          const pins = Object.keys(matrix);
          if (!pins.length) return <p className="small muted" style={{ margin: 0 }}>No pinMode / analogWrite / Servo.attach calls in the active sketch.</p>;
          return (
            <div className="pin-own-table">
              {pins.map((pin) => (
                <div key={pin} className="pin-own-row" title={matrix[pin].join(' · ')}>
                  <b className="mono">{pin}</b>
                  <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{matrix[pin].join(' · ')}</span>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </div>
  );

  const userSymbols = useMemo(() => {
    const out = new Set();
    let m;
    const reF = /(?:^|\n)\s*(?:void|int|float|double|bool|char|byte|long|String|uint8_t|uint16_t|uint32_t|size_t|auto|boolean)\s+([A-Za-z_]\w*)\s*\(/g;
    while ((m = reF.exec(code))) out.add(m[1]);
    const reV = /(?:^|\n)\s*(?:const\s+)?(?:int|float|double|bool|char|byte|long|String|uint8_t|uint16_t|uint32_t|size_t|boolean)\s+([A-Za-z_]\w*)/g;
    while ((m = reV.exec(code))) out.add(m[1]);
    S.current.instances.forEach((i) => out.add(i.k));
    return [...out];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, bump]);
  const caretOff = Math.max(0, Math.min(code.length, caret.off || 0));
  const acWord = (() => { const m = code.slice(0, caretOff).match(/(#[A-Za-z_]\w*|[A-Za-z_]\w*)$/); return m ? m[1] : ''; })();
  const AC_PP = ['#include', '#define', '#ifdef', '#ifndef', '#endif', '#else', '#elif', '#pragma'];
  const AC_POOL = ['void', 'int', 'float', 'double', 'bool', 'boolean', 'char', 'byte', 'long', 'const', 'static', 'unsigned', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return', 'sizeof', 'true', 'false', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'pinMode', 'digitalWrite', 'digitalRead', 'analogWrite', 'analogRead', 'delay', 'delayMicroseconds', 'millis', 'micros', 'map', 'constrain', 'min', 'max', 'abs', 'sq', 'sqrt', 'pow', 'tone', 'noTone', 'pulseIn', 'shiftIn', 'shiftOut', 'Serial', 'String', 'print', 'println', 'begin', 'read', 'write', 'available', 'setup', 'loop', ...(SK.LIBRARY_NAMES || [])];
  const compPool = acWord.startsWith('#') ? AC_PP : [...userSymbols, ...AC_POOL];
  const compList = (acWord.length >= 2 && acWord !== compDismissWord && !gotoOpen && !frOpen)
    ? [...new Set(compPool.filter((x) => x.toLowerCase().startsWith(acWord.toLowerCase()) && x !== acWord))]
        .sort((a, b) => ((userSymbols.includes(a) ? 0 : 1) - (userSymbols.includes(b) ? 0 : 1)) || a.length - b.length || a.localeCompare(b)).slice(0, 8)
    : [];
  const compSel = Math.min(compIdx, Math.max(0, compList.length - 1));
  const ghostMatch = compList.length ? compList[compSel] : '';
  const ghostLineEnd = code.indexOf('\n', caretOff);
  const ghostTail = code.slice(caretOff, ghostLineEnd < 0 ? code.length : ghostLineEnd);
  const ghostSuffix = (ghostMatch && ghostTail.trim() === '') ? ghostMatch.slice(acWord.length) : '';
  useEffect(() => { setCompIdx(0); }, [acWord]);
  function acceptComp(name) {
    const start = caretOff - acWord.length;
    commitCode(code.slice(0, start) + name + code.slice(caretOff), start + name.length, start + name.length);
  }
  /* Minimal Vim normal-mode commands (hjkl, 0 $ w b x o O G g, i/v/Esc handled by VimKeymapState). */
  function vimCommand(e) {
    const t = taRef.current;
    if (!t) return;
    const v = t.value, pos = t.selectionStart;
    const rows = v.split('\n');
    const ln = v.slice(0, pos).split('\n').length - 1;
    const ls = v.lastIndexOf('\n', pos - 1) + 1;
    const col = pos - ls;
    const lineStart = (idx) => { let off = 0; for (let i = 0; i < idx; i++) off += rows[i].length + 1; return off; };
    const k = e.key;
    let next = null;
    if (k === 'h') next = Math.max(0, pos - 1);
    else if (k === 'l') next = Math.min(v.length, pos + 1);
    else if (k === 'j' || k === 'k') { const tl = Math.max(0, Math.min(rows.length - 1, ln + (k === 'j' ? 1 : -1))); next = lineStart(tl) + Math.min(col, rows[tl].length); }
    else if (k === '0') next = ls;
    else if (k === '$') next = ls + Math.max(0, rows[ln].length - (rows[ln].length ? 1 : 0));
    else if (k === 'w') { const re = /[^\s]+\s*/g; re.lastIndex = pos; const hit = re.exec(v); next = hit ? re.lastIndex : pos; }
    else if (k === 'b') { const head = v.slice(0, pos); const hit = head.match(/[^\s]+$/); next = hit ? pos - hit[0].length : pos; }
    else if (k === 'G') next = v.length;
    else if (k === 'g') next = 0;
    else if (k === 'x') { commitCode(v.slice(0, pos) + v.slice(pos + 1), pos, pos); return; }
    else if (k === 'o' || k === 'O') {
      const at = k === 'o' ? ls + rows[ln].length : ls;
      commitCode(v.slice(0, at) + '\n' + v.slice(at), at + 1, at + 1);
      vimStateRef.current.mode = 'insert';
      setVimMode('insert');
      return;
    }
    if (next != null) { t.setSelectionRange(next, next); updCaret(t); }
  }
  /* explainIssue and computeLintFix live in src/studio/lint-helper.ts */
  function applyLintFix(iss) {
    const res = computeLintFix(code, iss);
    if (!res) return;
    if (res.code !== code) commitCode(res.code, 0, 0);
    onToast(res.toast);
  }
  const ledSug = (() => {
    const st2 = S.current;
    const leds = st2.instances.filter((i) => /led/i.test(i.slug));
    const target = selInst && /led/i.test(selInst.slug) ? selInst : leds[0];
    if (!target) return null;
    const vf = target.params.vf || 2.0;
    let series = null, seriesPin = null;
    for (const w of st2.wires) {
      const ends = [w.a, w.b];
      for (let ei = 0; ei < 2; ei++) {
        const ep = ends[ei], other = ends[1 - ei];
        if (ep.inst === target.id && ep.pin === 'A' && other.inst) { const oi = instById(other.inst); if (oi && compDef(oi.slug).c.sim.behavior === 'resistor') { series = oi; seriesPin = other.pin; } }
      }
    }
    let supply = 5;
    const niOf = (id, pin) => { const ni = st2.nets ? st2.nets.netOf(id, pin) : -1; return ni >= 0 && st2.nets.list[ni] ? st2.nets.list[ni].volts : null; };
    if (series && seriesPin) { const v = niOf(series.id, seriesPin); if (v != null && v > vf) supply = v; }
    else { const v = niOf(target.id, 'A'); if (v != null && v > vf) supply = v; }
    const ideal = Math.max(10, (supply - vf) / 0.01);
    const snapped = L.nearestE24 ? L.nearestE24(ideal) : Math.round(ideal / 10) * 10;
    return { led: target, vf, supply, ideal: Math.round(ideal), snapped, series };
  })();
  function applyLedFix() {
    if (!ledSug || !ledSug.series) return;
    pushUndo();
    ledSug.series.params.ohms = ledSug.snapped;
    markDirty(); tick(false); setBump((b) => b + 1);
    onToast('Set ' + ledSug.series.k + ' to ' + L.fmtOhms(ledSug.snapped) + ' (~10 mA LED current).');
  }
  const sketchRunning = !!(S.current.running && !S.current.sketchStopped);
  const liveLintErr = lintIssues.find((i) => i.kind === 'error') || null;
  const selCtxLead = selInst && selDef ? String((selDef.c && selDef.c.lead) || '').replace(/\*\*|__/g, '').replace(/`/g, '').trim() : '';
  const lintErrN = lintIssues.filter((i) => i.kind === 'error').length + (sketchErr && !liveLintErr ? 1 : 0);
  const lintWarnN = lintIssues.filter((i) => i.kind !== 'error').length;
  /* Projects modal lives at top level (wave239): it must mount from any tab/pane state,
     not only inside codeBody (rightOpen && rightTab === 'code'). */
  const projectsModal = projectsOpen ? (
    <ProjectsModal
      onClose={() => setProjectsOpen(false)}
      projName={projName} setProjName={setProjName}
      projects={projects} projRename={projRename} setProjRename={setProjRename}
      projRenameText={projRenameText} setProjRenameText={setProjRenameText}
      projArmDelete={projArmDelete}
      shareCodeText={shareCodeText} setShareCodeText={setShareCodeText}
      saveNamedProject={saveNamedProject} renameProject={renameProject}
      openProject={openProject} duplicateProject={duplicateProject}
      exportProject={exportProject} copyProjectCode={copyProjectCode}
      deleteProject={deleteProject}
      copyShareCodeCurrent={copyShareCodeCurrent} importShareCode={importShareCode}
      onExportAllZip={() => {
        const list = loadProjectsIndex();
        const entries = list.length
          ? list.map((pr, idx) => ({
            name: `${String(pr.name || 'project-' + (idx + 1)).replace(/[^A-Za-z0-9-_]+/g, '-').toLowerCase()}.json`,
            content: pr.json || '{}'
          }))
          : [{ name: 'current-circuit.json', content: JSON.stringify(serializeCircuit(), null, 2) }];
        const zipBytes = buildZip(entries);
        downloadBytes('schemarick-projects-backup.zip', zipBytes);
        onToast(`Exported ${entries.length} project${entries.length === 1 ? '' : 's'} to backup ZIP.`);
      }}
      onImportZipFile={(file) => {
        void file.arrayBuffer().then((buf) => {
          if (!isStudioLive()) return; // 0036: Studio unmounted while the file was being read
          const entries = parseZipStoredEntries(new Uint8Array(buf));
          const jsonEntries = entries.filter((en) => /\.json$/i.test(en.name));
          if (!jsonEntries.length) { onToast('No .json project files found in ZIP.'); return; }
          const list = loadProjectsIndex();
          let imported = 0;
          jsonEntries.forEach((en) => {
            try {
              const data = JSON.parse(en.content);
              if (data && Array.isArray(data.instances)) {
                const nm = en.name.replace(/\.json$/i, '').replace(/[-_]+/g, ' ');
                list.unshift(createProjectEntry(nm, data.instances.length, en.content));
                imported++;
              }
            } catch (caught) { reportCaughtError('Studio', caught); /* skip invalid entry */ }
          });
          if (!imported) { onToast('ZIP contained no valid Schemarick projects.'); return; }
          const trimmed = list.slice(0, MAX_PROJECTS);
          if (saveProjectsIndex(trimmed)) {
            setProjects(trimmed);
            onToast(`Imported ${imported} project${imported === 1 ? '' : 's'} from ZIP.`);
          }
        }).catch(() => onToast('Failed to read ZIP archive.'));
      }}
      onExportGitText={() => {
        const stCur = S.current;
        const txt = formatGitProjectText(
          projName.trim() || stCur.presetId || 'Schemarick Circuit',
          stCur.instances,
          stCur.wires,
          stCur.files || { [stCur.activeFile || 'main.ino']: stCur.code || code }
        );
        download('schemarick-project.txt', txt, 'text/plain');
        onToast('Downloaded diff-friendly Git text project (.txt).');
      }}
      onExportReadme={(pr) => {
        const store = new ProjectReadmeStore();
        store.set('# ' + pr.name + '\n');
        store.append('Saved ' + new Date(pr.ts).toLocaleDateString() + ' · ' + pr.count + ' parts');
        store.append('Open in Schemarick Circuit Studio to edit and re-export.');
        download(pr.name.replace(/[^A-Za-z0-9-_]+/g, '-') + '-README.md', store.markdown, 'text/markdown');
        onToast('README exported for “' + pr.name + '”.');
      }}
    />
  ) : null;


  /* Quick-open / symbol-jump picker (Ctrl+P / Ctrl+Shift+O) */
  const sketchMem = estimateSketchMemory(code);
  const sigHint = getSignatureHint(code, caret.off);
  const edTheme = editorTheme ? EDITOR_THEMES[editorTheme] : null;
  const editorThemeStyle = edTheme ? {
    background: edTheme.bg, color: edTheme.fg,
    '--text-1': edTheme.fg, '--text-3': edTheme.comment,
    '--purple': edTheme.keyword, '--green': edTheme.string, '--orange': edTheme.number,
    '--teal': edTheme.keyword, '--accent-bright': edTheme.string, '--yellow': edTheme.number
  } : undefined;
  const STUDIO_ACTIONS = [
    { id: 'run', label: runningUi ? 'Pause simulation' : 'Run simulation', hint: 'transport', run: () => { if (runningUi) { stopSim(); onToast('Paused'); } else { startSim(); onToast('Simulation running'); } } },
    { id: 'sketch', label: 'Run sketch (compile)', hint: 'transport', run: () => runSketchBusy() },
    { id: 'step', label: 'Step one tick', hint: 'transport', run: () => { tick(true); setBump((b) => b + 1); } },
    { id: 'stop', label: 'Stop sketch', hint: 'transport', run: () => stopSketch() },
    { id: 'reset', label: 'Reset to starter circuit', hint: 'circuit', run: () => { pushUndo(); const p = D.PRESETS.find((x) => x.id === S.current.presetId) || D.PRESETS[0]; stopSim(); loadPreset(p); tick(false); onToast('Reset to starter circuit (⌘Z undoes)'); } },
    { id: 'undo', label: 'Undo', hint: 'history', run: () => undo() },
    { id: 'redo', label: 'Redo', hint: 'history', run: () => redo() },
    { id: 'parts', label: 'Toggle parts drawer', hint: 'layout', run: () => setPartsOpen((o) => !o) },
    { id: 'workbench', label: 'Toggle workbench panel', hint: 'layout', run: () => setRightOpen((o) => !o) },
    { id: 'terminal', label: 'Toggle terminal', hint: 'layout', run: () => setTermOpen((o) => !o) },
    { id: 'zen', label: 'Toggle zen mode', hint: 'layout', run: () => toggleZen() },
    { id: 'tab-code', label: 'Show Code editor', hint: 'panel', run: () => { setRightOpen(true); setRightTab('code'); } },
    { id: 'tab-serial', label: 'Show Serial monitor', hint: 'panel', run: () => { setRightOpen(true); setRightTab('serial'); } },
    { id: 'tab-plot', label: 'Show Scope', hint: 'panel', run: () => { setRightOpen(true); setRightTab('plot'); } },
    { id: 'tab-inspect', label: 'Show Inspector', hint: 'panel', run: () => { setRightOpen(true); setRightTab('inspect'); } },
    { id: 'examples', label: 'Browse examples', hint: 'library', run: () => setExamplesOpen(true) },
    { id: 'projects', label: 'Open saved projects', hint: 'library', run: () => { setProjects(loadProjectsIndex()); setProjectsOpen(true); } },
    { id: 'hardware', label: 'Hardware bridge', hint: 'connect', run: () => setHwOpen(true) },
    { id: 'format', label: 'Format code', hint: 'editor', run: () => { const formatted = formatBraceCode(applyIndentWidth(code, indentWidth), indentWidth); if (formatted !== code) commitCode(formatted, 0, 0); onToast('Formatted.'); } },
    { id: 'vim', label: 'Toggle Vim keys', hint: 'editor', run: () => toggleVim() },
    { id: 'diff', label: 'Compare with last run', hint: 'editor', run: () => setDiffOpen(true) },
    /* 0781: settings and view commands live in the same palette as tools and parts. */
    { id: 'view-breadboard', label: 'Switch to Breadboard view', hint: 'view', run: () => switchViewMode('breadboard') },
    { id: 'view-schematic', label: 'Switch to Schematic view', hint: 'view', run: () => switchViewMode('schematic') },
    { id: 'view-pcb', label: 'Switch to PCB view', hint: 'view', run: () => switchViewMode('pcb') },
    { id: 'tool-select', label: 'Select tool', hint: 'tool', run: () => switchTool('select') },
    { id: 'tool-pan', label: 'Pan tool', hint: 'tool', run: () => switchTool('pan') },
    { id: 'tool-hole', label: 'Hole tool', hint: 'tool', run: () => switchTool('hole') },
    { id: 'setting-grid-snap', label: 'Toggle grid snap', hint: 'setting', run: () => toggleSnap() },
    { id: 'setting-shortcuts', label: 'Keyboard shortcuts cheat-sheet', hint: 'setting', run: () => setShortcutsOpen(true) },
    { id: 'setting-health', label: 'System health', hint: 'setting', run: () => setHealthOpen(true) },
    { id: 'setting-privacy', label: 'Telemetry & privacy', hint: 'setting', run: () => setPrivacyOpen(true) },
    { id: 'part-add', label: 'Add a part from the library', hint: 'parts', run: () => { setPartsOpen(true); setTimeout(() => partsSearchRef.current?.focus(), 40); } }
  ];
  const qpItems = !qpOpen ? [] : qpMode === 'file'
    ? quickOpenFiles(Object.keys(projectFiles()), qpQ).map((name) => ({
        id: 'f:' + name, label: name,
        hint: name === (S.current.mainFile || 'main.ino') ? 'main' : 'project file',
        run: () => switchActiveFile(name)
      }))
    : qpMode === 'actions'
      ? STUDIO_ACTIONS
          .filter((a) => !qpQ.trim() || (a.label + ' ' + a.hint).toLowerCase().includes(qpQ.trim().toLowerCase()))
          .map((a) => ({ id: 'a:' + a.id, label: a.label, hint: a.hint, run: a.run }))
      : qpMode === 'refs'
      ? qpRefs
          .filter((r) => !qpQ.trim() || (r.file + ':' + r.line).toLowerCase().includes(qpQ.trim().toLowerCase()))
          .map((r) => ({
            id: 'r:' + r.file + ':' + r.line + ':' + r.col, label: r.file + ':' + r.line, hint: 'col ' + r.col,
            run: () => { switchActiveFile(r.file); setTimeout(() => gotoTermLine(r.line), 80); }
          }))
      : [...extractSymbolOutline(code)
          .filter((sym) => !qpQ.trim() || sym.name.toLowerCase().includes(qpQ.trim().toLowerCase()))
          .map((sym) => ({
            id: 's:' + sym.line + ':' + sym.name, label: sym.name,
            hint: sym.kind + ' · line ' + sym.line,
            run: () => gotoTermLine(sym.line)
          })),
        ...extractCppEnums(code)
          .filter((name) => !qpQ.trim() || name.toLowerCase().includes(qpQ.trim().toLowerCase()))
          .map((name) => {
            const m = new RegExp('\\benum(?:\\s+class)?\\s+' + name + '\\b').exec(code);
            const line = m ? code.slice(0, m.index).split('\n').length : 1;
            return { id: 'e:' + name, label: name, hint: 'enum · line ' + line, run: () => gotoTermLine(line) };
          })];
  function runQuickPick(it) {
    const pick = it || qpItems[Math.min(qpIdx, Math.max(0, qpItems.length - 1))];
    if (!pick) return;
    setQpOpen(false);
    pick.run();
  }

  const baseTabs = (() => {
    const names = Object.keys(projectFiles());
    const main = S.current.mainFile || 'main.ino';
    const sorted = names.sort((a, b) => (a === main ? -1 : b === main ? 1 : a.localeCompare(b)));
    if (tabOrder && tabOrder.length === names.length && tabOrder.every((n) => names.includes(n))) return tabOrder;
    return sorted;
  })();
  const orderedFileTabs = pinnedTabsMgrRef.current.sortTabs(baseTabs);
  const diffByLine = new Map((S.current._runnerSrc ? computeLineDiffGutter(S.current._runnerSrc, code) : []).map((m) => [m.line, m]));
  const scopeDepths = computeScopeDepths(code);
  const lineHeightPx = Math.round(editorFontPx * 1.52);
  const squiggleMarks = useMemo(() => { // inline error/warning underlines & messages directly inside code lines (including line-0 errors like missing loop())
    const diags = [];
    if (sketchErr) {
      const em = /^Line (\d+):\s*(.*)$/.exec(sketchErr);
      if (em) diags.push({ line: parseInt(em[1], 10), severity: 'error', message: em[2] });
      else diags.push({ line: 1, severity: 'error', message: sketchErr.replace(/^⚠\s*/, '') });
    }
    if (sketchWarn) {
      diags.push({ line: 1, severity: 'warning', message: sketchWarn.replace(/^⚠\s*/, '') });
    }
    lintIssues.forEach((i) => {
      diags.push({ line: i.line > 0 ? i.line : 1, severity: i.kind === 'error' ? 'error' : 'warning', message: i.message });
    });
    try { return buildDiagnosticSquiggles(code, diags).slice(0, 80); } catch (e) { return []; }
  }, [code, sketchErr, sketchWarn, lintIssues]);
  const mmStep = Math.max(1, Math.ceil(codeLineCount / 240));
  const mmLines = useMemo(() => {
    const rows = code.split('\n');
    const out = [];
    for (let i = 0; i < rows.length; i += mmStep) {
      const line = rows[i] || '';
      const toks = tokenizeSyntaxLine(line);
      const lead = toks.find((tk) => tk.kind === 'keyword') || toks.find((tk) => tk.kind === 'number') || toks.find((tk) => tk.kind === 'ident');
      out.push({ i, w: Math.min(100, (line.trim().length / 60) * 100), k: lead ? lead.kind : 'symbol' });
    }
    return out;
  }, [code, mmStep]);
  const mmMarkers = useMemo(
    () => buildMinimapMarkers(codeLineCount, lintIssues.map((x) => ({ line: x.line || 0, severity: x.kind === 'error' ? 'error' : 'warning' }))),
    [codeLineCount, lintIssues]
  );

  const codeBody = (
    <div className="right-pane right-pane-code">
      <div className="code-toolbar code-toolbar-v2">
        <button type="button" className={'btn btn-sm code-tb-btn' + (docsDrawerOpen ? ' btn-active-soft' : '')} title="Toggle side-by-side Reference Docs drawer" onClick={() => setDocsDrawerOpen((v) => !v)}><Icon name="help" size={13} /> Docs</button>
        <button type="button" className={'btn btn-sm code-tb-btn' + (hwOpen ? ' btn-active-soft' : '')} title="Connect hardware: Web Serial (USB), BLE UART, WebSocket Relay" aria-expanded={hwOpen} onClick={() => setHwOpen((v) => !v)}><Icon name="power" size={13} /> Hardware</button>
        {(() => {
          const unused = findUnusedIncludes(code);
          if (!unused.length) return null;
          return (
            <button type="button" className="btn btn-sm code-tb-btn" style={{ color: 'var(--orange)' }} title={'Unused includes: ' + unused.join(', ') + ' — click to remove'}
              onClick={() => {
                const next = code.replace(/^[ \t]*#\s*include\s*<([^>]+)>[ \t]*\r?\n?/gm, (line, header) => (unused.includes(header) ? '' : line));
                commitCode(next, 0, 0);
                onToast('Removed ' + unused.length + ' unused include' + (unused.length === 1 ? '' : 's') + '.');
              }}><Icon name="alert" size={13} /> {unused.length} unused include{unused.length === 1 ? '' : 's'}</button>
          );
        })()}
        <div className="code-more-wrap" ref={codeMenuRef}>
          <button type="button" className={'btn btn-sm code-tb-btn' + (codeMenuOpen ? ' btn-active-soft' : '')} aria-expanded={codeMenuOpen} aria-haspopup="menu" title="More editor tools & settings" onClick={() => setCodeMenuOpen((v) => !v)}><Icon name="chevronDown" size={13} /> More</button>
          {codeMenuOpen && (
            <div className="code-more-menu" role="menu">
              <div className="menu-lbl">Sketch</div>
              <label className="code-more-item" role="menuitem" style={{ cursor: 'pointer' }} title="Open sketch/header files into the project">Open file…<input type="file" accept=".ino,.cpp,.h,.hpp,.txt" multiple hidden onChange={(e) => {
                const fl = Array.from(e.target.files || []); if (!fl.length) return;
                void Promise.all(fl.map((f) => f.text().then((txt) => [f.name, txt], () => null))).then((pairs) => {
                  if (!isStudioLive()) return; // 0036: files finished reading after the Studio unmounted
                  const ok = pairs.filter(Boolean);
                  if (!ok.length) { onToast('Could not read file.'); return; }
                  const files = projectFiles();
                  ok.forEach(([name, txt]) => { files[name] = txt; });
                  S.current.files = files;
                  const first = ok[0][0];
                  if (first === 'main.ino' || !files[S.current.activeFile]) switchActiveFile(first);
                  else { setCode(files[S.current.activeFile] || ''); S.current.code = files[S.current.activeFile] || ''; }
                  resetCodeHist(); setSketchErr(''); setSketchWarn(''); setBump((b) => b + 1); markDirty();
                  onToast('Loaded ' + ok.map((p) => p[0]).join(', ') + (ok.length > 1 ? ' as project files.' : '.'));
                });
                e.target.value = '';
              }} /></label>
              <button type="button" role="menuitem" onClick={() => { setExamplesOpen(true); setCodeMenuOpen(false); }}>Examples…</button>
              <div className="menu-div" />
              <div className="menu-lbl">File</div>
              <button type="button" role="menuitem" onClick={() => { void copyWithFeedback(S.current.code || code, 'Copied ' + (S.current.activeFile || 'main.ino') + '.'); setCodeMenuOpen(false); }}>Copy active file</button>
              <button type="button" role="menuitem" onClick={() => { download(S.current.activeFile || 'main.ino', S.current.code || code, 'text/plain'); setCodeMenuOpen(false); }}>Download active file</button>
              <div className="menu-div" />
              <div className="menu-lbl">Editor</div>
              <button type="button" role="menuitem" onClick={() => { const formatted = formatBraceCode(applyIndentWidth(code, indentWidth), indentWidth); if (formatted !== code) commitCode(formatted, 0, 0); setCodeMenuOpen(false); }}>Format code</button>
              <button type="button" role="menuitem" disabled={!/^[A-Za-z_]\w*$/.test(acWord)} onClick={() => { setRenameVal(acWord); setRenameOpen(true); setCodeMenuOpen(false); }}>Rename “{acWord || '…'}”…</button>
              <button type="button" role="menuitem" onClick={() => { const next = !fmtOnSave; fmtOnSaveRef.current.enabled = next; setFmtOnSave(next); }}>Format on save: {fmtOnSave ? 'On' : 'Off'}</button>
              <button type="button" role="menuitem" onClick={() => toggleVim()}>Vim keys: {vimOn ? 'On' : 'Off'}</button>
              <button type="button" role="menuitem" disabled={!S.current._runnerSrc} onClick={() => { setDiffOpen(true); setCodeMenuOpen(false); }}>Diff with last run</button>
              <div className="menu-div" />
              <div className="menu-lbl">Diagnostics</div>
              <button type="button" role="menuitem" onClick={() => { setHealthOpen(true); setCodeMenuOpen(false); }}>System health…</button>
              <button type="button" role="menuitem" onClick={() => { setPrivacyOpen(true); setCodeMenuOpen(false); }}>Telemetry &amp; privacy…</button>
              <div className="menu-div" />
              <div className="menu-lbl">Appearance</div>
              <label className="code-more-row"><span>Theme</span>
                <select className="code-more-sel" aria-label="Editor color theme" value={editorTheme} onChange={(e) => setEditorThemePersist(e.target.value)}>
                  <option value="">default</option>
                  {Object.values(EDITOR_THEMES).map((t) => <option key={t.id} value={t.id}>{t.id}</option>)}
                </select>
              </label>
              <label className="code-more-row"><span>Font size</span>
                <select className="code-more-sel" aria-label="Editor font size" value={editorFontPx} onChange={(e) => { const v = parseInt(e.target.value, 10); setEditorFontPx(v); try { localStorage.setItem('schemarick:editor-font', String(v)); } catch (err) { reportCaughtError('Studio', err); } }}>
                  {[11, 12, 13, 15, 17].map((n) => <option key={n} value={n}>{n}px</option>)}
                </select>
              </label>
              <label className="code-more-row"><span>Indent</span>
                <select className="code-more-sel" aria-label="Format indent width" value={indentWidth} onChange={(e) => { const v = parseInt(e.target.value, 10) === 4 ? 4 : 2; setIndentWidth(v); try { localStorage.setItem('schemarick:indent', String(v)); } catch (err) { reportCaughtError('Studio', err); } }}>
                  <option value={2}>2 spaces</option>
                  <option value={4}>4 spaces</option>
                </select>
              </label>
            </div>
          )}
        </div>
      </div>
      <div className="sk-file-tabs" ref={skTabsRef} role="tablist" aria-label="Sketch files">
        {orderedFileTabs.map((name, tabIdx) => {
          const pinned = pinnedTabs.includes(name);
          const isMain = name === (S.current.mainFile || 'main.ino');
          return (
            <span key={name} draggable className={'sk-file-tab-wrap' + (name === activeFile ? ' on' : '') + (pinned ? ' pinned' : '')}
              onDragStart={(e) => { dragTabRef.current = tabIdx; e.dataTransfer.effectAllowed = 'move'; }}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
              onDrop={(e) => { e.preventDefault(); const from = dragTabRef.current; dragTabRef.current = null; if (from == null || from === tabIdx) return; setTabOrder(reorderFiles(orderedFileTabs, from, tabIdx)); }}>
              <button type="button" role="tab" aria-selected={name === activeFile} className="sk-file-tab mono" title={name + (isMain ? ' (main)' : '') + ' — drag to reorder, double-click to rename'} onClick={() => switchActiveFile(name)} onDoubleClick={() => { setRenamingFile(name); setRenameDraft(name); }}>
                {renamingFile === name ? (
                  <input className="sk-file-rename mono" autoFocus value={renameDraft} aria-label={'Rename ' + name}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); renameProjectFile(name, renameDraft); setRenamingFile(null); }
                      else if (e.key === 'Escape') { e.stopPropagation(); setRenamingFile(null); }
                    }}
                    onBlur={() => setRenamingFile(null)} />
                ) : name}
              </button>
              {name === activeFile && (
                <button type="button" className="sk-file-pin" title={'Duplicate ' + name} aria-label={'Duplicate ' + name} onClick={() => duplicateProjectFile(name)}>⧉</button>
              )}
              <button type="button" className="sk-file-pin" title={pinned ? 'Unpin ' + name : 'Pin ' + name} aria-label={pinned ? 'Unpin ' + name : 'Pin ' + name} aria-pressed={pinned}
                onClick={() => { pinnedTabsMgrRef.current.toggle(name); setPinnedTabs((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name])); }}>{pinned ? '★' : '☆'}</button>
              {!isMain && (
                <button type="button" className="sk-file-x" title={'Delete ' + name} aria-label={'Delete ' + name} onClick={() => {
                  const files = projectFiles(); delete files[name]; S.current.files = files;
                  if (S.current.activeFile === name) switchActiveFile(S.current.mainFile || 'main.ino');
                  setBump((b) => b + 1); markDirty(); onToast('Deleted ' + name + '.');
                }}>×</button>
              )}
            </span>
          );
        })}
        <button type="button" className="sk-file-new" title="New project file — reference it with #include &quot;pins.h&quot;" onClick={() => { setNewFileName('pins.h'); setNewFileErr(''); setNewFileOpen(true); }}>+ File</button>
      </div>
      <div className="sk-breadcrumb mono" aria-label="Editor location">
        {getBreadcrumbPath(S.current.activeFile || 'main.ino', code, caret.ln).map((seg, i, arr) => (
          <span key={i} className={i === arr.length - 1 ? 'on' : undefined}>{seg}{i < arr.length - 1 ? ' › ' : ''}</span>
        ))}
        <span className="sk-breadcrumb-pos">Ln {caret.ln}:{caret.col}</span>
        {extraCursors.length > 0 && <span className="sk-breadcrumb-cursors" title="Additional carets from Alt+Click">{extraCursors.length + 1} cursors · Esc clears</span>}
        {vimOn && <span className={'sk-breadcrumb-vim ' + vimMode}>{vimMode.toUpperCase()}</span>}
        {sigHint && <span className="sk-breadcrumb-sig">{sigHint}</span>}
        {(() => {
          const sug = suggestIncludeForToken(acWord);
          if (!sug) return null;
          const hdr = /<([^>]+)>/.exec(sug);
          if (hdr && code.includes('#include <' + hdr[1] + '>')) return null;
          return <button type="button" className="sk-breadcrumb-inc mono" title="Insert this #include at the top of the file" onClick={() => { commitCode(sug + '\n' + code, 0, 0); onToast('Added ' + sug); }}>＋ {sug}</button>;
        })()}
        {/^[A-Za-z_]\w*$/.test(acWord) && (
          <button type="button" className="sk-breadcrumb-rename mono" title={'Change every occurrence of “' + acWord + '” across project files (F2)'}
            onClick={() => { setRenameVal(acWord); setRenameOpen(true); }}>✎ {acWord}</button>
        )}
      </div>
      {compList.length > 0 && (
        <span className="sr-only" aria-live="polite">Suggestion: {ghostMatch} ({compSel + 1} of {compList.length}). Press Tab to accept.</span>
      )}
      {frOpen && (
        <form className="sk-find mono" onSubmit={(e) => {
          e.preventDefault();
          if (!frFind) return;
          if (frProject) {
            const res = projectSearchReplace(projectFiles(), frFind, frRepl);
            if (!res.count) { onToast('Not found in project: ' + frFind); return; }
            S.current.files = res.files;
            const act = S.current.activeFile || S.current.mainFile || 'main.ino';
            S.current.code = res.files[act] || ''; setCode(S.current.code);
            resetCodeHist(); setBump((b) => b + 1); markDirty();
            onToast('Replaced ' + res.count + ' occurrence' + (res.count === 1 ? '' : 's') + ' across ' + Object.keys(res.files).length + ' files.');
            return;
          }
          const parts = code.split(frFind); const n = parts.length - 1;
          if (!n) { onToast('Not found: ' + frFind); return; }
          commitCode(parts.join(frRepl), 0, 0);
          onToast('Replaced ' + n + ' occurrence' + (n === 1 ? '' : 's') + '.');
        }}>
          <input className="sk-find-input" type="text" placeholder="Find" aria-label="Find text" autoFocus value={frFind} onChange={(e) => setFrFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setFrOpen(false); if (taRef.current) taRef.current.focus(); } }} />
          <span className="small muted mono" title="Matches in the active file">{findAllOccurrences(code, frFind).length}</span>
          <button type="button" className="btn btn-sm" disabled={!frFind} onClick={() => { const from = taRef.current ? taRef.current.selectionEnd : 0; const idx = findNextOccurrence(code, frFind, from); if (idx < 0 || !taRef.current) return; taRef.current.focus(); taRef.current.setSelectionRange(idx, idx + frFind.length); updCaret(taRef.current); }}>Next</button>
          <input className="sk-find-input" type="text" placeholder="Replace with" aria-label="Replace with" value={frRepl} onChange={(e) => setFrRepl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setFrOpen(false); if (taRef.current) taRef.current.focus(); } }} />
          <button type="submit" className="btn btn-sm btn-green">Replace All{frFind ? ' (' + Math.max(0, code.split(frFind).length - 1) + ')' : ''}</button>
          <label className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }} title="Apply the replacement to every project file"><input type="checkbox" checked={frProject} onChange={(e) => setFrProject(e.target.checked)} /> all files</label>
          <button type="button" className="btn btn-sm" onClick={() => { setFrOpen(false); if (taRef.current) taRef.current.focus(); }}>✕</button>
        </form>
      )}
      {gotoOpen && (
        <form className="sk-goto mono" onSubmit={(e) => { e.preventDefault(); const n = Math.max(1, Math.min(codeLineCount, parseInt(gotoVal, 10) || 1)); setGotoOpen(false); gotoTermLine(n); }}>
          <label htmlFor="sk-goto-input">Go to line:</label>
          <input id="sk-goto-input" className="sk-goto-input mono" inputMode="numeric" autoFocus value={gotoVal} onChange={(e) => setGotoVal(e.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Escape') { setGotoOpen(false); if (taRef.current) taRef.current.focus(); } }} />
          <button type="submit" className="btn btn-sm btn-green">Go</button>
          <button type="button" className="btn btn-sm" onClick={() => { setGotoOpen(false); if (taRef.current) taRef.current.focus(); }}>✕</button>
        </form>
      )}
      {renameOpen && (
        <form className="sk-goto mono" onSubmit={(e) => {
          e.preventDefault();
          const newName = renameVal.trim();
          if (!acWord || !newName || newName === acWord) { setRenameOpen(false); return; }
          const res = renameSymbolInFiles(projectFiles(), acWord, newName);
          if (!res.count) { onToast('No references to “' + acWord + '”.'); setRenameOpen(false); return; }
          S.current.files = res.files;
          const act = S.current.activeFile || S.current.mainFile || 'main.ino';
          S.current.code = res.files[act] || ''; setCode(S.current.code);
          resetCodeHist(); setBump((b) => b + 1); markDirty(); setRenameOpen(false);
          onToast('Renamed ' + acWord + ' → ' + newName + ' (' + res.count + ' occurrence' + (res.count === 1 ? '' : 's') + ').');
        }}>
          <label htmlFor="sk-rename-input">Rename “{acWord}” to:</label>
          <input id="sk-rename-input" className="sk-goto-input mono" autoFocus value={renameVal}
            onChange={(e) => setRenameVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { setRenameOpen(false); if (taRef.current) taRef.current.focus(); } }} />
          <button type="submit" className="btn btn-sm btn-green">Rename</button>
          <button type="button" className="btn btn-sm" onClick={() => { setRenameOpen(false); if (taRef.current) taRef.current.focus(); }}>✕</button>
        </form>
      )}
      {qpOpen && (
        <div className="sk-quickpick mono">
          <input className="sk-find-input" type="text" autoFocus spellCheck={false}
            placeholder={qpMode === 'file' ? 'Quick open file…' : qpMode === 'actions' ? 'Run a Studio action…' : qpMode === 'refs' ? 'Jump to reference…' : 'Go to symbol…'}
            aria-label={qpMode === 'file' ? 'Quick open file' : qpMode === 'actions' ? 'Studio actions' : qpMode === 'refs' ? 'Symbol references' : 'Go to symbol'} value={qpQ}
            onChange={(e) => { setQpQ(e.target.value); setQpIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setQpOpen(false); if (taRef.current) taRef.current.focus(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setQpIdx((i) => Math.min(Math.max(0, qpItems.length - 1), i + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setQpIdx((i) => Math.max(0, i - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); runQuickPick(qpItems[qpIdx]); }
            }} />
          <div className="sk-qp-list" role="listbox" aria-label="Matches">
            {qpItems.slice(0, 12).map((it, i) => (
              <button key={it.id} type="button" role="option" aria-selected={i === qpIdx} className={'sk-qp-item' + (i === qpIdx ? ' on' : '')}
                onMouseEnter={() => setQpIdx(i)} onClick={() => runQuickPick(it)}>
                <span className="sk-qp-label">{it.label}</span>
                <span className="sk-qp-hint">{it.hint}</span>
              </button>
            ))}
            {!qpItems.length && <div className="sk-qp-empty">No matches.</div>}
          </div>
        </div>
      )}
      <div className="sketch-editor sketch-editor-full" style={{ ...(editorThemeStyle || {}), '--sk-font': editorFontPx + 'px', '--sk-lh': Math.round(editorFontPx * 1.52) + 'px' }}>
        {stickyHead && <div className="sk-sticky-head mono" aria-hidden="true">{stickyHead}</div>}
        <div className="sk-nums" aria-hidden="true"><div className="sk-nums-inner" ref={numsInnerRef}>{Array.from({ length: codeLineCount }, (_, i) => { const ln = i + 1; const iss = lintIssues.filter((x) => x.line === ln); const errHere = sketchErr && (+((/^Line (\d+):/.exec(sketchErr) || [])[1]) === ln) ? sketchErr : ''; const tip = [...(errHere ? ['Error: ' + errHere.replace(/^Line \d+:\s*/, '')] : []), ...iss.map((x) => (x.kind === 'error' ? 'Error: ' : 'Warning: ') + x.message), 'Line ' + ln + ' — click to toggle breakpoint (F9)'].join('\n'); return <div key={i} aria-hidden="true" className={[bps.has(ln) ? 'bkpt' : '', diffByLine.has(ln) ? 'sk-diff' : ''].join(' ').trim() || undefined} title={tip + (diffByLine.has(ln) ? '\n' + diffByLine.get(ln).kind + ' since last run' : '')} onClick={() => toggleBreakpoint(ln)}><span className="sk-scope-guides" style={{ width: Math.min(4, scopeDepths[i] || 0) * 5 }} aria-hidden="true" />{ln}</div>; })}</div></div>
        <div className="sk-wrap">
          <div className="sk-exec-band" ref={execBandRef} style={{ display: 'none' }} aria-hidden="true" />
          <pre ref={hlRef} className="sk-hl" aria-hidden="true"><CodeMarkup html={hlHTML} hostRef={hlCodeRef} /></pre>
          <div className="sk-squiggles" ref={squiggleRef} aria-hidden="true">
            {squiggleMarks.map((sq, i) => (
              <span key={'u' + i} className={'sk-squiggle ' + sq.severity}
                style={{ top: 8 + (sq.line - 1) * lineHeightPx + lineHeightPx - 3, left: 12 + (sq.startCol - 1) * charW, width: Math.max(6, (sq.endCol - sq.startCol) * charW) }} />
            ))}
            {(() => {
              const seen = new Set();
              const codeLines = code.split('\n');
              return squiggleMarks.filter((sq) => { if (seen.has(sq.line)) return false; seen.add(sq.line); return true; }).map((sq, i) => {
                const lineText = codeLines[sq.line - 1] || '';
                const nextLineText = codeLines[sq.line];
                const lineLen = lineText.length;
                const placeBelow = lineLen > 18 && (nextLineText === undefined || nextLineText.trim() === '');
                const topPx = placeBelow ? 8 + sq.line * lineHeightPx + 1 : 8 + (sq.line - 1) * lineHeightPx + 1;
                const leftPx = placeBelow ? 12 : 12 + Math.max(sq.endCol, lineLen) * charW + 12;
                return (
                  <span key={'l' + i} className={'sk-inline-diag ' + sq.severity}
                    style={{ top: topPx, left: leftPx }}>
                    {placeBelow ? '↳ ' : ''}{sq.severity === 'error' ? '⛔' : '⚠'} {sq.message}
                  </span>
                );
              });
            })()}
          </div>
          {ghostSuffix && (
            <pre className="sk-hl sk-ghost-layer" aria-hidden="true">
              <code ref={ghostCodeRef} style={{ transform: taRef.current ? 'translate(' + (-taRef.current.scrollLeft) + 'px,' + (-taRef.current.scrollTop) + 'px)' : undefined }}>
                <span className="sk-ghost-pre">{code.slice(0, caretOff)}</span>
                <span className="sk-ghost-txt">{ghostSuffix}</span>
                <span className="sk-ghost-kbd">{compList.length > 1 ? `Tab · ${compSel + 1}/${compList.length}` : 'Tab'}</span>
              </code>
            </pre>
          )}
          <textarea ref={taRef} className="sk-input" value={code} spellCheck={false} aria-label="Arduino sketch editor"
            onFocus={() => { if (window.innerWidth <= 1080 && rightSheetRef.current) rightSheetRef.current.style.setProperty('--sheet-h', '88dvh'); }} /* mobile: give the code editor maximum height above the keyboard */
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onMouseDown={(e) => {
              if (!(e.ctrlKey || e.metaKey)) return;
              const t = e.currentTarget;
              let opened = false;
              try { const cp = document.caretPositionFromPoint && document.caretPositionFromPoint(e.clientX, e.clientY); if (cp && cp.offsetNode === t && typeof cp.offset === 'number') opened = openLibraryAt(t.value, cp.offset); } catch (_) { reportCaughtError('Studio', _); /* fall through to click */ }
              if (opened) e.preventDefault();
            }}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey) openLibraryAt(e.currentTarget.value, e.currentTarget.selectionStart);
              else if (e.altKey) setExtraCursors((c) => Array.from(new Set([...c, e.currentTarget.selectionStart])));
            }}
            onMouseMove={(e) => { // API hover documentation card
              const t = e.currentTarget;
              try {
                const cp = document.caretPositionFromPoint ? document.caretPositionFromPoint(e.clientX, e.clientY) : null;
                if (!cp || cp.offsetNode !== t) { if (hoverDoc) setHoverDoc(null); return; }
                const before = t.value.slice(0, cp.offset), after = t.value.slice(cp.offset);
                const word = ((before.match(/[A-Za-z_]\w*$/) || [''])[0]) + ((after.match(/^\w+/) || [''])[0]);
                const info = API_HOVER_DOCS[word];
                if (!info) { if (hoverDoc) setHoverDoc(null); return; }
                if (!hoverDoc || hoverDoc.word !== word) {
                  const rect = t.getBoundingClientRect();
                  setHoverDoc({ word, sig: info.sig, doc: info.doc, x: e.clientX - rect.left, y: e.clientY - rect.top });
                }
              } catch (err) { reportCaughtError('Studio', err); /* hover docs are best-effort */ }
            }}
            onMouseLeave={() => { if (hoverDoc) setHoverDoc(null); }}
            onSelect={(e) => updCaret(e.currentTarget)}
            onChange={(e) => {
              const h = codeHistRef.current;
              h.redo = [];
              if (Date.now() - h.last > 800) { h.undo.push({ v: S.current.code, s: e.target.selectionStart, e: e.target.selectionEnd }); if (h.undo.length > 100) h.undo.shift(); h.last = Date.now(); }
              setCode(e.target.value); S.current.code = e.target.value; markDirty(); setExecDom(0); if (sketchErr) setSketchErr(''); setSketchWarn(''); updCaret(e.currentTarget); /* editing invalidates the running snapshot's trace and the now-stale error */
            }}
            onScroll={(e) => { const t = e.currentTarget; const tf = 'translate(' + (-t.scrollLeft) + 'px,' + (-t.scrollTop) + 'px)'; if (hlCodeRef.current) hlCodeRef.current.style.transform = tf; if (ghostCodeRef.current) ghostCodeRef.current.style.transform = tf; if (squiggleRef.current) squiggleRef.current.style.transform = tf; if (numsInnerRef.current) numsInnerRef.current.style.transform = 'translateY(' + (-t.scrollTop) + 'px)'; if (execBandRef.current) execBandRef.current.style.transform = 'translateY(' + (-t.scrollTop) + 'px)'; const lh = Math.round(editorFontPx * 1.52); const sh = findStickyEnclosingHeader(code, Math.floor(t.scrollTop / Math.max(1, lh)) + 1) || ''; if (sh !== stickyHeadRef.current) { stickyHeadRef.current = sh; setStickyHead(sh); } }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || composingRef.current) return;
              const t = e.currentTarget, v = t.value, s = t.selectionStart, en = t.selectionEnd;
              if (e.key === 'F9') { e.preventDefault(); toggleBreakpoint(v.slice(0, s).split('\n').length); return; } // 0762: keyboard path for the breakpoint gutter
              const mod = e.metaKey || e.ctrlKey;
              if (vimOn && (e.key.length === 1 || e.key === 'Escape')) { // opt-in Vim modal editing
                const vs = vimStateRef.current;
                const wasInsert = vs.mode === 'insert';
                vs.handleKey(e.key);
                if (vs.mode !== 'insert') {
                  setVimMode(vs.mode);
                  e.preventDefault();
                  if (e.key !== 'Escape') vimCommand(e);
                  return;
                }
                if (!wasInsert) { setVimMode('insert'); e.preventDefault(); return; } // consumed the 'i' that entered insert mode
                if (e.key === 'Escape') { setVimMode('normal'); e.preventDefault(); return; }
              }
              if (extraCursors.length && !mod && !e.altKey && e.key.length === 1) { // multi-cursor: type once, insert at every Alt+Click caret
                e.preventDefault();
                const next = applyMultiCursorInsert(v, [s, ...extraCursors], e.key);
                const caretNext = s + 1 + extraCursors.filter((o) => o < s).length;
                commitCode(next, caretNext, caretNext);
                setExtraCursors([]);
                return;
              }
              if (e.key === 'Escape' && extraCursors.length) { e.stopPropagation(); setExtraCursors([]); return; }
              if (e.key === 'Escape' && compList.length) { e.preventDefault(); e.stopPropagation(); setCompDismissWord(acWord); return; }
              if (compList.length && e.key === 'ArrowDown') { e.preventDefault(); setCompIdx((i) => (i + 1) % compList.length); return; }
              if (compList.length && e.key === 'ArrowUp') { e.preventDefault(); setCompIdx((i) => (i - 1 + compList.length) % compList.length); return; }
              if (e.key === 'Tab') {
                e.preventDefault();
                if (compList.length) { acceptComp(compList[compSel]); return; } // Tab accepts completion first, else indents
                const trig = (v.slice(0, s).match(/[A-Za-z_]\w*$/) || [''])[0];
                const snippet = snippetLibRef.current.get(trig);
                if (!e.shiftKey && snippet) { // Tab expands snippets from the library (for, setup, millis, debounce)
                  const body = snippet;
                  commitCode(v.slice(0, s - trig.length) + body + v.slice(en), s - trig.length + body.length, s - trig.length + body.length);
                  return;
                }
                const ls = v.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
                let endPos = en; if (endPos > s && v[endPos - 1] === '\n') endPos--;
                let le = v.indexOf('\n', endPos); if (le < 0) le = v.length;
                const block = v.slice(ls, le);
                if (block.indexOf('\n') === -1 && !e.shiftKey) { commitCode(v.slice(0, s) + '  ' + v.slice(en), s + 2, s + 2); return; }
                const linesArr = block.split('\n');
                let dFirst = 0, dTot = 0;
                const newLines = linesArr.map((ln, li) => {
                  if (e.shiftKey) { const rem = ln.startsWith('  ') ? 2 : (ln.startsWith(' ') || ln.startsWith('\t')) ? 1 : 0; if (li === 0) dFirst = -rem; dTot -= rem; return ln.slice(rem); }
                  dTot += 2; if (li === 0) dFirst = 2; return '  ' + ln;
                });
                commitCode(v.slice(0, ls) + newLines.join('\n') + v.slice(le), Math.max(ls, s + dFirst), en + dTot);
                return;
              }
              if (mod && !e.altKey && e.key.toLowerCase() === 'd' && !e.shiftKey) { // Ctrl+D: duplicate touched line(s) below
                e.preventDefault();
                if (s === en) { const lineIdx = v.slice(0, s).split('\n').length - 1; commitCode(duplicateLine(v, lineIdx), s, en); return; }
                const ls = v.lastIndexOf('\n', Math.max(0, s - 1)) + 1;
                let endPos = en; if (endPos > s && v[endPos - 1] === '\n') endPos--;
                let le = v.indexOf('\n', endPos); if (le < 0) le = v.length;
                commitCode(v.slice(0, le) + '\n' + v.slice(ls, le) + v.slice(le), s, en);
                return;
              }
              if (e.altKey && !mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { // Alt+Up/Down: move line
                e.preventDefault();
                const lineIdx = v.slice(0, s).split('\n').length - 1;
                const res = moveLine(v, lineIdx, e.key === 'ArrowUp' ? -1 : 1);
                if (res.text !== v) {
                  const lineStart = (txt, idx) => { const rows = txt.split('\n'); let off = 0; for (let i = 0; i < idx; i++) off += rows[i].length + 1; return off; };
                  const oldStart = lineStart(v, lineIdx);
                  const ns = lineStart(res.text, res.lineIdx) + (s - oldStart);
                  commitCode(res.text, ns, ns + (en - s));
                }
                return;
              }
              if (e.altKey && e.shiftKey && !mod && e.key.toLowerCase() === 'f') { // Shift+Alt+F: format braces & indentation
                e.preventDefault();
                const formatted = formatBraceCode(applyIndentWidth(v, indentWidth), indentWidth);
                if (formatted !== v) commitCode(formatted, 0, 0);
                return;
              }
              if (mod && !e.altKey && e.key === '/') { // Ctrl+/: toggle line comment
                e.preventDefault();
                const sLn = v.slice(0, s).split('\n').length - 1;
                const eLn = v.slice(0, en).split('\n').length - 1;
                const next = toggleLineComment(v, sLn, eLn);
                if (next !== v) {
                  const oldRows = v.split('\n'), newRows = next.split('\n');
                  let before = 0, total = 0;
                  for (let li = 0; li < oldRows.length; li++) {
                    const d = (newRows[li] || '').length - oldRows[li].length;
                    if (li < sLn) before += d; else if (li <= eLn) total += d;
                  }
                  const lineD = (newRows[sLn] || '').length - oldRows[sLn].length;
                  commitCode(next, Math.max(0, s + before + lineD), Math.max(0, en + before + total));
                }
                return;
              }
              if (mod && e.shiftKey && (e.key === '\\' || e.key === '|')) { // Ctrl+Shift+\: jump to matching bracket
                e.preventDefault();
                const m = findMatchingBracket(v, s);
                if (m >= 0) { t.setSelectionRange(m, m); updCaret(t); }
                return;
              }
              if (mod && !e.altKey && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); setQpMode('symbol'); setQpQ(''); setQpIdx(0); setQpOpen(true); return; } // Ctrl+Shift+O: symbol outline
              if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); setQpMode('file'); setQpQ(''); setQpIdx(0); setQpOpen(true); return; } // Ctrl+P: quick open file
              if (e.key === 'F12') { // F12 definition · Shift+F12 references
                e.preventDefault();
                if (!acWord) { onToast('Put the caret on a symbol first.'); return; }
                if (e.shiftKey) {
                  const refs = findAllReferences(projectFiles(), acWord);
                  if (!refs.length) { onToast('No references to “' + acWord + '”.'); return; }
                  setQpRefs(refs); setQpMode('refs'); setQpQ(''); setQpIdx(0); setQpOpen(true);
                } else {
                  const def = findDefinition(projectFiles(), acWord);
                  if (!def) { onToast('Definition not found for “' + acWord + '”.'); return; }
                  switchActiveFile(def.file);
                  setTimeout(() => gotoTermLine(def.line), 80);
                }
                return;
              }
              if (e.key === 'F2') { // F2 rename symbol across project files
                e.preventDefault();
                if (!acWord) { onToast('Put the caret on a symbol first.'); return; }
                setRenameVal(acWord); setRenameOpen(true);
                return;
              }
              if (mod && !e.altKey && e.key.toLowerCase() === 's') { // Ctrl+S: format (when enabled) and autosave
                e.preventDefault();
                const ext = (S.current.activeFile || 'main.ino').split('.').pop() || 'ino';
                if (fmtOnSaveRef.current.shouldFormat(ext)) {
                  const formatted = formatBraceCode(applyIndentWidth(v, indentWidth), indentWidth);
                  if (formatted !== v) { commitCode(formatted, s, en); onToast('Formatted & autosaved.'); return; }
                }
                onToast('Autosaved locally.');
                return;
              }
              if (mod && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); setFrOpen(true); return; } // Ctrl+F: find
              if (mod && !e.altKey && e.key.toLowerCase() === 'h') { e.preventDefault(); setFrOpen(true); return; } // Ctrl+H: find & replace
              if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                const h = codeHistRef.current;
                if (e.shiftKey) { const nx = h.redo.pop(); if (nx) { h.undo.push({ v: S.current.code, s, e: en }); applyCodeHist(nx); } }
                else { const pv = h.undo.pop(); if (pv) { h.redo.push({ v: S.current.code, s, e: en }); applyCodeHist(pv); } }
                return;
              }
              if (mod && !e.altKey && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                const h = codeHistRef.current;
                const nx = h.redo.pop(); if (nx) { h.undo.push({ v: S.current.code, s, e: en }); applyCodeHist(nx); }
                return;
              }
              if (!mod && !e.altKey && (e.key === '(' || e.key === '[' || e.key === '{')) { // auto-close brackets; wrap a selection
                e.preventDefault();
                if (s !== en) { const ins = autoClosePair(e.key, v.slice(s, en)); commitCode(v.slice(0, s) + ins + v.slice(en), s + 1, en + 1); }
                else { const ins = autoClosePair(e.key); commitCode(v.slice(0, s) + ins + v.slice(en), s + 1, s + 1); }
                return;
              }
              if (!mod && !e.altKey && (e.key === '"' || e.key === "'") && s === en && !/[\w]/.test(v[s] || '') && !/[\w]/.test(v[s - 1] || '')) { // auto-close quotes
                e.preventDefault();
                commitCode(v.slice(0, s) + e.key + e.key + v.slice(en), s + 1, s + 1);
                return;
              }
              if (!mod && !e.altKey && s === en && (e.key === ')' || e.key === ']' || e.key === '}' || e.key === '"' || e.key === "'") && v[s] === e.key) { // step over an auto-inserted closer
                e.preventDefault();
                t.setSelectionRange(s + 1, s + 1); updCaret(t);
                return;
              }
              if (mod && e.key === 'Enter') { e.preventDefault(); openLibraryBrowser(); } // Ctrl/Cmd+Enter = browse ALL library sources (Run button still runs the sketch)
              else if (e.key === 'Escape') { e.stopPropagation(); t.blur(); }
              else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const before = v.slice(0, s);
                const ls = before.lastIndexOf('\n') + 1;
                const indent = (before.slice(ls).match(/^\s*/) || [''])[0];
                const after = v.slice(s);
                let ins, caretOff;
                if (before.trimEnd().endsWith('{') && after.trimStart().startsWith('}')) { ins = '\n' + indent + '  \n' + indent; caretOff = ins.length - indent.length; }
                else if (after.trimStart().startsWith('}')) { const ded = indent.endsWith('\t') ? indent.slice(0, -1) : indent.replace(/ {1,2}$/, ''); ins = '\n' + ded; caretOff = ins.length; }
                else { const extra = before.trimEnd().endsWith('{') ? '  ' : ''; ins = '\n' + indent + extra; caretOff = ins.length; }
                commitCode(v.slice(0, s) + ins + v.slice(en), s + caretOff, s + caretOff);
              }
              else if (e.key === '}' && !mod && s === en) {
                const ls2 = v.lastIndexOf('\n', s - 1) + 1;
                const pre = v.slice(ls2, s);
                if (/^[ \t]+$/.test(pre)) {
                  e.preventDefault();
                  const cut = pre.endsWith('\t') ? 1 : Math.min(2, pre.length);
                  commitCode(v.slice(0, s - cut) + '}' + v.slice(s), s - cut + 1, s - cut + 1);
                }
              }
              else if (e.key === 'Tab') {
                e.preventDefault();
                const ls3 = v.lastIndexOf('\n', s - 1) + 1;
                const aEnd = (en > s && v[en - 1] === '\n') ? en - 1 : en;
                const nlIdx = v.indexOf('\n', aEnd); const segEnd = nlIdx < 0 ? v.length : nlIdx;
                const lines = v.slice(ls3, segEnd).split('\n');
                if (e.shiftKey) {
                  const removed = lines.map((l) => (l.match(/^\t|^ {1,2}/) || [''])[0].length);
                  const newLines = lines.map((l, li) => l.slice(removed[li]));
                  const removedBefore = (pos2) => {
                    const upto = v.slice(ls3, pos2).split('\n');
                    let acc = 0;
                    for (let li = 0; li < upto.length - 1; li++) acc += removed[li] || 0;
                    acc += Math.min(removed[upto.length - 1] || 0, upto[upto.length - 1].length);
                    return acc;
                  };
                  const ns = Math.max(ls3, s - removedBefore(s));
                  const ne2 = Math.max(ns, en - removedBefore(en));
                  commitCode(v.slice(0, ls3) + newLines.join('\n') + v.slice(segEnd), ns, ne2);
                } else if (s === en) {
                  commitCode(v.slice(0, s) + '  ' + v.slice(en), s + 2, s + 2);
                } else {
                  const newLines2 = lines.map((l) => '  ' + l);
                  const ns2 = s === ls3 ? ls3 : s + 2;
                  commitCode(v.slice(0, ls3) + newLines2.join('\n') + v.slice(segEnd), ns2, en + 2 * lines.length);
                }
              }
            }} />
          {hoverDoc && (() => {
            /* 0787: hover docs flip and clamp inside the editor instead of running off the edge. */
            const rect = taRef.current ? taRef.current.getBoundingClientRect() : null;
            const place = clampPopupPosition(
              { left: hoverDoc.x, top: hoverDoc.y, width: 0, height: 0 },
              { width: 280, height: 64 },
              { width: rect ? rect.width : window.innerWidth, height: rect ? rect.height : window.innerHeight },
              { preferred: 'bottom' }
            );
            return (
              <div className="sk-hover-doc mono" role="tooltip" style={{ left: place.left, top: place.top, maxWidth: place.maxWidth }}>
                <div className="sk-hover-sig">{hoverDoc.sig}</div>
                <div className="sk-hover-txt">{hoverDoc.doc}</div>
              </div>
            );
          })()}
        </div>
        <div className="sk-minimap" aria-hidden="true" title="Minimap — click to scroll"
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const ratio = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))); if (taRef.current) taRef.current.scrollTop = ratio * (taRef.current.scrollHeight - taRef.current.clientHeight); }}>
          {mmLines.map((r) => <span key={r.i} className={'mm-line mm-' + r.k} style={{ width: Math.max(3, r.w) + '%' }} />)}
          {mmMarkers.map((mk, i) => <span key={'mk' + i} className={'mm-marker ' + mk.severity} style={{ top: (mk.ratio01 * 100).toFixed(2) + '%' }} />)}
        </div>
      </div>
      {/* Inline code diagnostics now render directly inside the code editor lines (no bottom banner box) */}
      {(!helperHiddenState && (lintIssues.length > 0 || ledSug || selInst)) && (
        <div className="helper-panel" aria-label="Built-in helper — plain-language explanations and one-click fixes">
          <div className="helper-head"><span className="helper-title">💡 Helper</span><button type="button" className="helper-close" onClick={() => setHelperHidden(true)} aria-label="Hide helper panel" title="Hide helper — reopen anytime from the code toolbar">✕</button></div>
          <div className="helper-body">
            {lintIssues.slice(0, 6).map((iss, ii) => { const ex = explainIssue(iss); return (
              <div key={ii} className={'helper-issue ' + (iss.kind === 'error' ? 'err' : 'warn')}>
                <button type="button" className="helper-issue-main" onClick={() => { if (iss.line > 0) gotoTermLine(iss.line); }} title={iss.line > 0 ? 'Go to line ' + iss.line : undefined}>
                  <span className="helper-badge">{iss.kind === 'error' ? 'Error' : 'Warning'}{iss.line > 0 ? ' · line ' + iss.line : ''}</span>
                  <span className="helper-explain">{ex.text}</span>
                </button>
                {iss.fix && <button type="button" className="btn btn-sm btn-green helper-fix" onClick={() => applyLintFix(iss)} title="Apply this fix (undoable with Ctrl+Z)">Fix: {ex.fixLabel || 'Apply fix'}</button>}
              </div>); })}
            {lintIssues.length > 6 && <div className="helper-more">+{lintIssues.length - 6} more — open the Terminal below for the full list.</div>}
            {ledSug && (
              <div className="helper-issue led">
                <span className="helper-issue-main static" title="Series-resistor sizing for this LED">
                  <span className="helper-badge">LED</span>
                  <span className="helper-explain">{ledSug.led.k}: Vf≈{ledSug.vf} V on a ~{ledSug.supply.toFixed(1)} V supply needs ≈{L.fmtOhms(ledSug.ideal)} → E24 {L.fmtOhms(ledSug.snapped)} for ~10 mA.{ledSug.series ? '' : ' Wire a resistor in series with the anode (A) to apply it.'}</span>
                </span>
                {ledSug.series && <button type="button" className="btn btn-sm btn-green helper-fix" onClick={applyLedFix} title="Set the series resistor to the E24 value (undoable)">Use {L.fmtOhms(ledSug.snapped)} on {ledSug.series.k}</button>}
              </div>
            )}
            {selInst && selDef && (
              <div className="helper-ctx">
                <span className="helper-badge ctx">Part</span>
                <span className="helper-ctx-text"><b>{selDef.c.name}</b> ({selInst.k}) · {selDef.pins.length} pins{selCtxLead ? ' — ' + selCtxLead.slice(0, 170) + (selCtxLead.length > 170 ? '…' : '') : ''}{(selDef.c.specs || []).slice(0, 3).map((s) => ' · ' + s[0] + ': ' + s[1]).join('')}</span>
                <span className="helper-ctx-links">
                  <a href={BASE_NOSLASH + '/c/' + selInst.slug} target="_blank" rel="noopener noreferrer" title="Full encyclopedia page — pinout, specs, wiring">Article ↗</a>
                  {selDef.c.datasheet && selDef.c.datasheet.url && <a href={safeExternalUrl(selDef.c.datasheet.url, { allowHttp: true }) ?? '#'} target="_blank" rel="noopener noreferrer" title="Catalog datasheet link for this part">{selDef.c.datasheet.label || 'Datasheet'} ↗</a>}
                  {selDef.c.wiringNote && <button type="button" className="helper-tip-btn" aria-expanded={wiringTipOpen} onClick={() => setWiringTipOpen((o) => !o)}>Wiring tip ⓘ</button>}
                </span>
                {selDef.c.wiringNote && wiringTipOpen && <div className="helper-tip-note" role="note"><b>Wiring:</b> {selDef.c.wiringNote}</div>}
              </div>
            )}
          </div>
        </div>
      )}
      {(bpPausedUi || bpWatchNames.length > 0 || bpTimeInfo.len > 0) && (
        <div className="dbg-panel" aria-label="Debugger">
          <div className="dbg-head">
            <b>Debugger</b>
            {bpPausedUi
              ? <span className="dbg-pill on">paused L{bpHit.line} · hit {bpHit.count}×</span>
              : <span className="dbg-pill">idle</span>}
            <span className="dbg-tt">
              <button type="button" className="dbg-tt-btn" disabled={bpTimeInfo.cur <= 0} aria-label="Previous debugger snapshot"
                onClick={() => { const f = bpTimeRef.current.stepBack(); if (f) { setBpVars(f.vars); setBpHit((h) => ({ ...h, line: f.line })); setBpTimeInfo((tt) => ({ ...tt, cur: tt.cur - 1 })); } }}>◀</button>
              <span className="mono" title="Time-travel snapshots">{bpTimeInfo.cur + 1}/{bpTimeInfo.len}</span>
              <button type="button" className="dbg-tt-btn" disabled={bpTimeInfo.cur >= bpTimeInfo.len - 1} aria-label="Next debugger snapshot"
                onClick={() => { const f = bpTimeRef.current.stepForward(); if (f) { setBpVars(f.vars); setBpHit((h) => ({ ...h, line: f.line })); setBpTimeInfo((tt) => ({ ...tt, cur: tt.cur + 1 })); } }}>▶</button>
            </span>
          </div>
          <form className="dbg-row" onSubmit={(e) => { e.preventDefault(); const n = bpWatchDraft.trim(); if (!n) return; persistBpWatches(bpWatchNames.includes(n) ? bpWatchNames : [...bpWatchNames, n].slice(0, 24)); setBpWatchDraft(''); }}>
            <input className="sk-find-input mono" value={bpWatchDraft} onChange={(e) => setBpWatchDraft(e.target.value)} placeholder="Watch variable…" aria-label="Add watch variable" />
            <button className="btn btn-sm" type="submit">+ Watch</button>
          </form>
          <div className="dbg-watches">
            {evaluateWatches(bpWatchNames, bpVars).map((w) => {
              const numericVars = Object.fromEntries(Object.entries(bpVars).filter(([, val]) => typeof val === 'number'));
              const exprVal = evalSafeWatchExpr(w.name, numericVars);
              return (
                <div key={w.name} className="dbg-watch mono">
                  <span className="dbg-watch-name">{w.name}</span>
                  <span className={'dbg-watch-val' + (w.value === '(undefined)' && exprVal == null ? ' undef' : '')}>{exprVal != null ? exprVal : w.value}</span>
                  <button type="button" className="dbg-watch-x" aria-label={'Remove watch ' + w.name} onClick={() => persistBpWatches(bpWatchNames.filter((x) => x !== w.name))}>×</button>
                </div>
              );
            })}
            {!bpWatchNames.length && <div className="dbg-empty">Add a variable name to watch it while paused at a breakpoint.</div>}
          </div>
          <div className="dbg-row dbg-cond">
            <label htmlFor="dbg-cond-input" className="dbg-cond-lbl">Break when{bpHit.line ? ' (L' + bpHit.line + ')' : ''}:</label>
            <input id="dbg-cond-input" className="sk-find-input mono" value={bpCond} placeholder="i == 5 · hit 5 · log i={i}" disabled={!bpHit.line}
              onChange={(e) => { setBpCond(e.target.value); if (bpHit.line) persistBpCond({ ...bpCondRef.current, [bpHit.line]: e.target.value }); }} />
          </div>
          <div className="dbg-row">
            <button type="button" className="btn btn-sm" title="Measure lint time for the current sketch" onClick={() => setBenchUs(benchmarkTickFn(() => { try { SK.lint(code); } catch (e) { reportCaughtError('Studio', e); } }, 20))}>Bench lint</button>
            {benchUs != null && <span className="small muted mono">{benchUs} µs/call</span>}
          </div>
          {(() => { for (const [k, val] of Object.entries(bpVars)) { if (Array.isArray(val) && val.length) return (
            <div className="dbg-mem">
              <div className="dbg-mem-title mono">{k}[] · {val.length} shown</div>
              <div className="dbg-mem-grid">
                {inspectMemoryArray(val).slice(0, 64).map((r) => <span key={r.index} className="mono" title={'[' + r.index + '] dec ' + r.dec}>{r.hex}</span>)}
              </div>
            </div>); } return null; })()}
          {bpPins.length > 0 && (
            <div className="dbg-mem">
              <div className="dbg-mem-title mono">Pin snapshot</div>
              <div className="dbg-pins">
                {bpPins.map((p) => (
                  <span key={p.pin} className={'dbg-pin ' + p.logic.toLowerCase()} title={p.mode + ' · ' + (p.voltageV == null ? 'floating' : p.voltageV.toFixed(2) + ' V')}>{p.pin} {p.logic}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <div className={'term-panel' + (termOpen ? ' open' : '')}>
        <div className="term-head">
          <button type="button" className="term-toggle" onClick={() => setTermOpen((o) => !o)} aria-expanded={termOpen} title={'Toggle terminal · ' + codeTitle}>
            <span>{termOpen ? '▾' : '▸'} Terminal</span>
            {termLines.some((l) => l.kind === 'err') && <span className="term-badge err">{termLines.filter((l) => l.kind === 'err').length}✕</span>}
            {termLines.some((l) => l.kind === 'warn') && <span className="term-badge warn">{termLines.filter((l) => l.kind === 'warn').length}⚠</span>}
          </button>
          {termOpen && <button type="button" className="term-clear" title="Copy terminal output" onClick={() => { void copyWithFeedback(termLines.map((l) => l.text).join('\n'), 'Terminal output copied.'); }}>Copy</button>}
          {termOpen && <button type="button" className="term-clear" title="Clear terminal" onClick={() => setTermLines([])}>Clear</button>}
        </div>
        {termOpen && (
          <div className="term-body" ref={termBodyRef} role="log" aria-label="Terminal output">
            {termLines.length === 0 ? <div className="term-empty">No output yet — press Sketch (top bar) to compile &amp; check.</div> :
              termLines.map((l) => (
                <button type="button" key={l.id} className={'term-line ' + l.kind} disabled={!l.line} onClick={() => gotoTermLine(l.line)} title={l.line ? 'Go to line ' + l.line : undefined}>
                  <span className="term-time">{l.time}</span>
                  <span className="term-text">{l.text}</span>
                  {l.line > 0 && <span className="term-loc">line {l.line}</span>}
                </button>
              ))}
          </div>
        )}
        {termOpen && (
          <div className="term-status mono">
            <span>Ln {caret.ln}, Col {caret.col}</span>
            <span className="term-status-mem" title={'Estimated Uno usage — Flash ' + sketchMem.flashBytes + ' / 32,256 B · SRAM ' + sketchMem.sramBytes + ' / 2,048 B · F() strings ' + estimateProgmemSavings(code).fStringCount + ' (~' + estimateProgmemSavings(code).sramSavedBytes + ' B SRAM saved)'}>⚡ {sketchMem.flashPct}% · {sketchMem.sramPct}%</span>
            <button type="button" className="term-status-problems" onClick={() => {
              if (!lintIssues.length) { termLog('info', 'No problems in the active file.'); return; }
              const grouped = groupDiagnosticsByFile(lintIssues.map((i) => ({ file: S.current.activeFile || 'main.ino', line: i.line || 0, severity: i.kind === 'error' ? 'error' : 'warning', message: i.message })));
              Object.entries(grouped).forEach(([file, list]) => {
                termLog('info', '── ' + file + ' (' + list.length + ')');
                list.slice(0, 20).forEach((d) => termLog(d.severity === 'error' ? 'err' : 'warn', (d.line ? 'L' + d.line + ': ' : '') + d.message));
              });
            }} title={lintIssues.length ? lintIssues.slice(0, 6).map((i) => (i.kind === 'error' ? 'Error' : 'Warning') + ' (line ' + i.line + '): ' + i.message).join('\n') + (lintIssues.length > 6 ? '\n… +' + (lintIssues.length - 6) + ' more' : '') : 'No problems — click for details'}>{lintErrN} err · {lintWarnN} warn</button>
            <span className={'term-status-run' + (sketchRunning ? ' on' : '')}>{sketchRunning ? '● running' : '○ stopped'}</span>
            <span className="term-status-tele" ref={telemetryElRef} title="Simulation frame rate and tick time" />
          </div>
        )}
        {termOpen && (
          <form className="term-input-row" onSubmit={(e) => { e.preventDefault(); submitTermInput(); }}>
            <span className="term-prompt" aria-hidden="true">❯</span>
            <input className="term-input mono" type="text" value={termDraft} onChange={(e) => setTermDraft(e.target.value)} onKeyDown={termInputKey}
              placeholder="Send to Serial.read() — Enter ↵ · clear / help" aria-label="Terminal input — sends a line to the sketch serial input" />
            <button type="submit" className="term-send" title="Send line to sketch"><Icon name="send" size={12} /> Send</button>
          </form>
        )}
      </div>
      {newFileOpen && (
        <ErrorBoundary label="New File Dialog" onReset={recoverPanes}>
        <NewFileModal
          newFileName={newFileName} setNewFileName={setNewFileName}
          newFileErr={newFileErr} setNewFileErr={setNewFileErr}
          onCreate={createProjectFile} onClose={() => setNewFileOpen(false)}
        />
        </ErrorBoundary>
      )}
      {examplesOpen && (
        <ErrorBoundary label="Examples Dialog" onReset={recoverPanes}>
        <ExamplesModal
          onClose={() => setExamplesOpen(false)}
          onLoad={(ex) => {
            recentSketches.push(ex.id); completedExamples.push(ex.id);
            resetProject(ex.code);
            S.current.codeTitle = 'main.ino — ' + ex.title; setCodeTitle(S.current.codeTitle);
            resetCodeHist(); setSketchErr(''); setSketchWarn(''); setExamplesOpen(false);
            onToast('Loaded example: ' + ex.title);
          }}
          onInsert={(snippet) => {
            commitCode(code.slice(0, caret.off) + snippet + code.slice(caret.off), caret.off + snippet.length, caret.off + snippet.length);
            setExamplesOpen(false); setRightTab('code');
          }}
          onExport={(ex) => {
            downloadBytes(ex.id + '.zip', buildZip(exportExampleBundle(ex).map((f) => ({ name: f.name, content: f.content }))));
            onToast('Example bundle downloaded (' + ex.id + '.zip).');
          }}
          onExportBundle={() => {
            download('schemarick-examples.json', exportExamplesBundleJson(STARTER_EXAMPLES.map((e) => ({ id: e.id, title: e.title, code: e.code }))), 'application/json');
            onToast('Examples bundle exported.');
          }}
          onToast={onToast}
        />
        </ErrorBoundary>
      )}
      {diffOpen && <ErrorBoundary label="Diff Dialog" onReset={recoverPanes}><DiffModal left={S.current._runnerSrc || ''} right={code} leftLabel="Last run" rightLabel="Editor" onClose={() => setDiffOpen(false)} /></ErrorBoundary>}
      {hwOpen && <HardwareBridgePanel onClose={() => setHwOpen(false)} onSerialLine={(line) => logSerial('[HW] ' + line)} />}
      {libView && (
        <ErrorBoundary label="Library Browser Dialog" onReset={recoverPanes}>
        <LibraryViewModal
          libView={libView} setLibView={setLibView}
          libQuery={libQuery} setLibQuery={setLibQuery}
          SK={SK} projectFiles={projectFiles} mainFile={S.current.mainFile}
          switchActiveFile={switchActiveFile} onToast={onToast}
          onInsertInclude={(header) => {
            const files = projectFiles();
            const act = S.current.activeFile || 'main.ino';
            const inc = '#include <' + header + '>\n';
            if ((files[act] || '').indexOf('<' + header + '>') === -1) files[act] = inc + (files[act] || '');
            S.current.files = files; S.current.code = files[act];
            setCode(files[act]); resetCodeHist(); markDirty(); setLibView(null);
            onToast('Inserted #include <' + header + '> into ' + act + '.');
          }}
        />
        </ErrorBoundary>
      )}
    </div>
  );

  const serialBody = (
    <SerialPane
      autoscroll={st.autoscroll}
      onToggleAutoscroll={(checked) => { S.current.autoscroll = checked; setBump((b) => b + 1); }}
      serialRef={serialRef}
      serialStickRef={serialStickRef}
      serialInputRef={serialInputRef}
      serialDraft={serialDraft}
      setSerialDraft={setSerialDraft}
      onCopy={() => { void copyWithFeedback(S.current.serial.join('\n'), 'Serial log copied.'); }}
      onClear={() => { S.current.serial = []; S.current._serDirty = false; if (serialRef.current) serialRef.current.textContent = '- cleared -'; }}
      timeOn={serialView.time}
      hexOn={serialView.hex}
      wsOn={serialView.ws}
      onToggleTime={() => setSerialView((v) => ({ ...v, time: !v.time }))}
      onToggleHex={() => setSerialView((v) => ({ ...v, hex: !v.hex }))}
      onToggleWs={() => setSerialView((v) => ({ ...v, ws: !v.ws }))}
      onExportCsv={exportSerialCsv}
      macros={DEFAULT_SERIAL_MACROS}
      onMacro={(cmd) => { setSerialDraft(String(cmd).replace(/\r?\n$/, '')); if (serialInputRef.current) serialInputRef.current.focus(); }}
      onSend={(e) => {
        e.preventDefault();
        const msg = serialDraft; /* no trim: leading/trailing spaces and blank lines are data */
        logSerial('> ' + msg);
        S.current._serialIn = (S.current._serialIn || '') + msg + '\n'; // queued for Serial.read/available in sketches
        setSerialDraft('');
        if (serialInputRef.current) serialInputRef.current.focus();
      }}
    />
  );

  const plotBody = (
    <PlotPane
      plotPaused={plotPaused}
      onTogglePause={() => { plotPausedRef.current = !plotPaused; setPlotPaused((p) => !p); }}
      onClear={() => {
        S.current.plot = [];
        S.current.chPlot = { A0: [], A1: [], D9: [], D13: [] };
        S.current.logicBuf = Array.from({ length: 16 }, () => []);
        if (plotRef.current) drawPlot(plotRef.current);
      }}
      plotStatsRef={plotStatsRef}
      plotRef={plotRef}
      scopeYScale={scopeYScale}
      onScopeYScaleChange={(v) => { scopeYScaleRef.current = v; setScopeYScale(v); if (plotRef.current) drawPlot(plotRef.current); }}
      scopeWindow={scopeWindow}
      onScopeWindowChange={(v) => { scopeWindowRef.current = v; setScopeWindow(v); if (plotRef.current) drawPlot(plotRef.current); }}
      scopeTriggerV={scopeTriggerV}
      onScopeTriggerChange={(v) => { scopeTriggerVRef.current = v; setScopeTriggerV(v); if (plotRef.current) drawPlot(plotRef.current); }}
      scopeChannelsOn={scopeChannelsOn}
      scopeMathOp={scopeMathOp}
      onScopeMathOpChange={(v) => { scopeMathOpRef.current = v; setScopeMathOp(v); if (plotRef.current) drawPlot(plotRef.current); }}
      onToggleScopeChannel={(ch) => {
        setScopeChannelsOn((prev) => {
          const next = { ...prev, [ch]: !prev[ch] };
          scopeChannelsOnRef.current = next;
          if (plotRef.current) drawPlot(plotRef.current);
          return next;
        });
      }}
      scopeCursorsOn={scopeCursorsOn}
      onToggleScopeCursors={() => {
        setScopeCursorsOn((v) => {
          scopeCursorsOnRef.current = !v;
          if (plotRef.current) drawPlot(plotRef.current);
          return !v;
        });
      }}
      cursorA={cursorA}
      cursorB={cursorB}
      onCursorAChange={(v) => { cursorARef.current = v; setCursorA(v); if (plotRef.current) drawPlot(plotRef.current); }}
      onCursorBChange={(v) => { cursorBRef.current = v; setCursorB(v); if (plotRef.current) drawPlot(plotRef.current); }}
      onExportCsv={() => {
        const ch = S.current.chPlot || {};
        const csv = formatScopeCsv({
          A0: (ch.A0 && ch.A0.length) ? ch.A0 : S.current.plot,
          A1: ch.A1 || [],
          D9: ch.D9 || [],
          D13: ch.D13 || []
        });
        download('schemarick-scope.csv', csv, 'text/csv');
        onToast('Oscilloscope CSV exported.');
      }}
      onExportPng={() => {
        if (!plotRef.current) return;
        saveFrame(plotRef.current, 'scope-' + Date.now() + '.png');
        onToast('Oscilloscope PNG exported.');
      }}
      recording={recording}
      onToggleRecording={toggleScopeRecording}
      onAttachCsv={() => {
        const ch = S.current.chPlot || {};
        const a0 = (ch.A0 && ch.A0.length) ? ch.A0 : S.current.plot;
        const payload = { A0: a0, A1: ch.A1 || [], D9: ch.D9 || [], D13: ch.D13 || [] };
        const csv = formatScopeCsv(payload);
        attachScopeCapture(S.current.presetId || 'Studio Capture', csv, a0, ['A0', 'A1', 'D9', 'D13']);
        onToast('Attached CSV capture to Maker Profile.');
      }}
      getLogicLanes={(count = 8) => {
        const buf = S.current.logicBuf || [];
        if (count === 16) {
          return {
            names: Array.from({ length: 16 }, (_, i) => `D${i}`),
            lanes: Array.from({ length: 16 }, (_, i) => buf[i] || [])
          };
        }
        return {
          names: ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9'],
          lanes: Array.from({ length: 8 }, (_, i) => buf[i + 2] || [])
        };
      }}
    />
  );

  const activePresetObj = D.PRESETS.find((x) => x.id === st.presetId) || D.PRESETS[0];
  const activeProjectTitle = activePresetObj ? activePresetObj.title : 'Custom Circuit';
  const activeBoardFileName = `*${activeProjectTitle.replace(/\s+/g, '_')}.brd`;
  const startPresetItems = useMemo(
    () => D.PRESETS.map((p) => ({
      id: p.id,
      title: p.title,
      partsCount: Array.isArray(p.parts) ? p.parts.length : undefined,
      wiresCount: Array.isArray(p.wires) ? p.wires.length : undefined
    })),
    []
  );

  const buildWorkspaceSnapshot = () => {
    const payload = serializeCircuit();
    const filesMap = projectFiles();
    return {
      projectTitle: activeProjectTitle,
      presetId: S.current.presetId || null,
      circuitJson: JSON.stringify(payload),
      instancesCount: S.current.instances.length,
      wiresCount: S.current.wires.length,
      schLayoutJson: JSON.stringify(viewLayoutRef.current.schPos || {}),
      pcbLayoutJson: JSON.stringify(viewLayoutRef.current.pcbPos || {}),
      codeFiles: { ...filesMap },
      mainFile: S.current.mainFile || 'main.ino'
    };
  };

  const currentGitSnapshot = buildWorkspaceSnapshot();
  const gitHeadCommit = getHeadCommit(gitRepo);
  const gitWorkingDiffs = computeWorkspaceDiff(gitHeadCommit ? gitHeadCommit.snapshot : null, currentGitSnapshot);
  const gitRecentCommits = getAllCommitsNewestFirst(gitRepo);
  const gitDirtyCount = gitWorkingDiffs.length;

  const updateGitRepo = (next) => {
    setGitRepo(next);
    saveGitRepo(next);
  };

  const restoreWorkspaceFromGitSnapshot = (snap, label) => {
    try {
      const parsed = JSON.parse(snap.circuitJson);
      pushUndo();
      stopSim();
      if (loadCircuitData(parsed, label)) {
        if (snap.presetId) S.current.presetId = snap.presetId;
        if (snap.codeFiles && Object.keys(snap.codeFiles).length) {
          S.current.files = { ...snap.codeFiles };
          const mainName = snap.mainFile || Object.keys(snap.codeFiles)[0] || 'main.ino';
          S.current.mainFile = mainName;
          const mainTxt = snap.codeFiles[mainName] ?? '';
          S.current.code = mainTxt;
          setCode(mainTxt);
          setActiveFile(mainName);
        }
        try {
          publishViewLayout({
            schPos: JSON.parse(snap.schLayoutJson || '{}'),
            pcbPos: JSON.parse(snap.pcbLayoutJson || '{}')
          }, 'git-layout');
        } catch (e) { reportCaughtError('Studio', e); }
        tick(false);
        markDirty();
        scheduleAutosave(true);
        setBump((b) => b + 1);
      }
    } catch (e) {
      onToast('Could not restore Git snapshot.');
    }
  };

  const loadPresetById = (pid) => {
    const p = D.PRESETS.find((x) => x.id === pid);
    if (!p) return;
    pushUndo(); stopSim(); loadPreset(p); tick(false); markLoaded();
    onToast(p.title + ' loaded (⌘Z undoes)');
  };

  return (
    <div className="studio-shell" data-projector={projectorMode ? 'on' : 'off'} data-startup={startupPhase || undefined}>
      {startupSlow && startupProgressUi && (
        <div className="startup-progress" role="status" aria-live="polite" aria-busy="true" data-testid="startup-progress">
          <span className="startup-progress-label">
            {startupProgressUi.label || 'Restoring workspace'}{startupProgressUi.percent != null ? ` · ${startupProgressUi.percent}%` : '…'}
          </span>
          <div className="startup-progress-track" role="progressbar" aria-label="Workspace startup progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={startupProgressUi.percent ?? undefined}>
            <div className="startup-progress-fill" style={{ width: `${startupProgressUi.percent ?? 35}%` }} />
          </div>
          <button type="button" className="btn btn-sm" onClick={() => {
            abortScopeRef.current?.abort('Startup cancelled by user');
            setStartupSlow(false);
            setStartupProgressUi(null);
            onToast('Startup cancelled.');
          }}>Cancel</button>
        </div>
      )}
      {gitOpen && (<GitVcsModal
        open={gitOpen}
        repo={gitRepo}
        currentSnapshot={currentGitSnapshot}
        onClose={() => setGitOpen(false)}
        onToggleStage={(filePath) => updateGitRepo(toggleStageFile(gitRepo, filePath))}
        onStageAll={(diffs) => updateGitRepo(stageAllFiles(gitRepo, diffs))}
        onUnstageAll={() => updateGitRepo(unstageAllFiles(gitRepo))}
        onCommit={(msg) => {
          const { repo: nextRepo, commit } = createGitCommit(gitRepo, currentGitSnapshot, msg);
          updateGitRepo(nextRepo);
          onToast(`Committed ${commit.id} to ${nextRepo.currentBranch}`);
        }}
        onCreateBranch={(name) => {
          const nextRepo = createBranch(gitRepo, name, true);
          updateGitRepo(nextRepo);
          onToast(`Switched to new branch "${nextRepo.currentBranch}"`);
        }}
        onSwitchBranch={(name) => {
          const { repo: nextRepo, snapshot } = switchBranch(gitRepo, name);
          updateGitRepo(nextRepo);
          restoreWorkspaceFromGitSnapshot(snapshot, `branch ${name}`);
          onToast(`Checked out branch "${name}"`);
        }}
        onMergeBranch={(source) => {
          const { repo: nextRepo, commit, snapshot } = mergeBranchIntoCurrent(gitRepo, source);
          updateGitRepo(nextRepo);
          restoreWorkspaceFromGitSnapshot(snapshot, `merge ${source}`);
          onToast(`Merged "${source}" into ${nextRepo.currentBranch} (${commit.id})`);
        }}
        onDeleteBranch={async (name) => {
          try {
            const nextRepo = deleteBranch(gitRepo, name);
            updateGitRepo(nextRepo);
            onToast(`Deleted branch "${name}"`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (/not merged/.test(msg) && await askConfirm({
              title: 'Delete unmerged branch?',
              message: `Branch "${name}" has commits that are not merged anywhere else.`,
              detail: msg,
              confirmLabel: 'Delete anyway',
              danger: true
            })) {
              updateGitRepo(deleteBranch(gitRepo, name, { force: true }));
              onToast(`Force-deleted branch "${name}".`);
            } else if (!/not merged/.test(msg)) {
              onToast(msg);
            }
          }
        }}
        onCheckoutCommit={(commitId) => {
          const { repo: nextRepo, snapshot } = checkoutCommit(gitRepo, commitId);
          updateGitRepo(nextRepo);
          restoreWorkspaceFromGitSnapshot(snapshot, `commit ${commitId}`);
          onToast(`Restored synchronized snapshot ${commitId}`);
        }}
        onDiscardChanges={() => {
          if (!gitHeadCommit) return;
          restoreWorkspaceFromGitSnapshot(gitHeadCommit.snapshot, 'HEAD');
          updateGitRepo(unstageAllFiles(gitRepo));
          onToast(`Restored workspace to HEAD (${gitHeadCommit.id})`);
        }}
        onDownloadBundle={(filename, content) => {
          download(filename, content, 'application/json');
          onToast('Exported Git repository bundle.');
        }}
      />)}
      {tourOpen && viewMode === 'breadboard' && (
        <div className="studio-tour" role="dialog" aria-label="Studio tour">
          <div className="studio-tour-top">
            <span className="studio-tour-badge">Tour {tourStep + 1}/{TOUR_STEPS.length}</span>
            <button type="button" className="studio-tour-x" aria-label="Skip tour" onClick={skipTour}>×</button>
          </div>
          <h4>{TOUR_STEPS[tourStep].title}</h4>
          <p>{TOUR_STEPS[tourStep].text}</p>
          <div className="studio-tour-actions">
            <button type="button" className="btn btn-sm" onClick={skipTour}>Skip</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={nextTour}>{tourStep === TOUR_STEPS.length - 1 ? 'Got it' : 'Next'}</button>
          </div>
        </div>
      )}
      {docsDrawerOpen && (
        <aside aria-label="Reference Docs Drawer" style={{
          position: 'fixed', top: 108, right: 378, width: 276, maxHeight: 'calc(100vh - 140px)',
          overflowY: 'auto', zIndex: 80, padding: 14, borderRadius: 12,
          background: 'var(--surface-1)', color: 'var(--text-1)',
          border: '1px solid var(--stroke-strong)', boxShadow: 'var(--shadow-pop)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <b style={{ fontSize: 13.5 }}>Reference Docs</b>
            <button type="button" className="btn btn-sm" onClick={() => setDocsDrawerOpen(false)} aria-label="Close reference docs">×</button>
          </div>
          <div className="small muted" style={{ marginBottom: 8 }}>Quick Formulas</div>
          <div className="mono small" style={{ background: 'var(--surface-2)', padding: 8, borderRadius: 8, marginBottom: 10, lineHeight: 1.65 }}>
            V = I × R<br />
            R_led = (Vs − Vf) / If<br />
            fc = 1 / (2π · R · C)<br />
            f_555 = 1.44 / ((RA + 2RB)·C)
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>Arduino Quick Pins</div>
          <div className="mono small" style={{ background: 'var(--surface-2)', padding: 8, borderRadius: 8, marginBottom: 10, lineHeight: 1.65 }}>
            PWM: D3, D5, D6, D9, D10, D11<br />
            I2C: A4 (SDA), A5 (SCL)<br />
            SPI: D10–D13 · UART: D0/D1
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>Functions in this sketch</div>
          <div className="mono small" style={{ background: 'var(--surface-2)', padding: 8, borderRadius: 8, marginBottom: 10, lineHeight: 1.65, maxHeight: 110, overflowY: 'auto' }}>
            {(() => { const sigs = extractFunctionSignatures(code); return sigs.length ? sigs.slice(0, 14).map((sg, i) => <div key={i}>{sg}</div>) : <span className="muted">None detected.</span>; })()}
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>Type sizes (AVR / 32-bit)</div>
          <div className="mono small" style={{ background: 'var(--surface-2)', padding: 8, borderRadius: 8, marginBottom: 10, lineHeight: 1.65 }}>
            {['int', 'long', 'float', 'double'].map((t) => t + ' ' + sizeofPrimitiveBytes(t, 'avr') + '/' + sizeofPrimitiveBytes(t, '32bit') + ' B').join(' · ')}
          </div>
          <div className="small muted" style={{ marginBottom: 6 }}>Active Circuit Guides</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {Array.from(new Set(S.current.instances.map((i) => i.slug))).map((sl) => {
              const d = bySlug.get(sl);
              return (
                <a key={sl} href={BASE_NOSLASH + '/c/' + sl} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ justifyContent: 'space-between' }}>
                  <span>{d ? d.name.split('(')[0].trim() : sl}</span>
                  <Icon name="external" size={11} />
                </a>
              );
            })}
          </div>
        </aside>
      )}
      <ErrorBoundary label="Project Dialogs" onReset={recoverPanes}>{projectsModal}</ErrorBoundary>
      <datalist id="bb-hole-list">{L.bbAllHoles().map((h) => <option key={h} value={h} />)}</datalist>
      <input ref={fileInputRef} type="file" accept=".json" hidden onChange={(e) => {
        const f = e.target.files[0]; if (!f) return;
        void f.text().then((txt) => {
          if (!isStudioLive()) return; // 0036: import finished after the Studio unmounted
          try {
            const data = JSON.parse(txt);
            pushUndo();
            if (loadCircuitData(data, 'imported file')) { stopSim(); tick(false); setBump((b) => b + 1); onToast('Imported circuit — ⌘Z to undo.'); }
          } catch (err) { onToast('Import failed: invalid circuit JSON.'); }
        });
        e.target.value = '';
      }} />

      {/* ---------- Unified Persistent Studio Top Chrome (All Modes + Split View) ---------- */}
      <StudioToolbar
        appChrome={appChrome}
        partsOpen={partsOpen}
        onToggleParts={() => setPartsOpen((o) => !o)}
        presetId={st.presetId}
        presets={D.PRESETS}
        onSelectPreset={(e) => {
          const p = D.PRESETS.find((x) => x.id === e.target.value);
          if (!p) return;
          pushUndo(); stopSim(); loadPreset(p); tick(false); markLoaded(); onToast(p.title + ' loaded (⌘Z undoes)');
        }}
        onResetCircuit={() => {
          pushUndo(); const p = D.PRESETS.find((x) => x.id === S.current.presetId) || D.PRESETS[0];
          stopSim(); loadPreset(p); tick(false); onToast('Reset to starter circuit (⌘Z undoes)');
        }}
        viewMode={viewMode}
        setViewMode={switchViewMode}
        splitMode={splitMode}
        onChangeSplitMode={(nextSplit) => {
          setSplitMode(nextSplit);
          if (nextSplit === 'board-pcb' || nextSplit === 'board-schematic') {
            viewModeRef.current = 'breadboard';
            setViewMode('breadboard');
          } else if (nextSplit === 'schematic-pcb') {
            viewModeRef.current = 'schematic';
            setViewMode('schematic');
          } else if (nextSplit === 'pcb-3d') {
            viewModeRef.current = 'pcb';
            setViewMode('pcb');
          }
        }}
        onExportSpice={() => {
          setFileMenuOpen(false);
          const cir = exportSpiceNetlist(S.current.instances, S.current.nets, bySlug);
          download('schemarick-circuit.cir', cir, 'text/plain');
          onToast('SPICE netlist (.cir) downloaded.');
        }}
        onRunErc={() => {
          setFileMenuOpen(false);
          const findings = runErc(S.current.instances, S.current.wires, S.current.nets, bySlug);
          if (!findings.length) { onToast('ERC passed — 0 issues found.'); return; }
          const first = findings[0];
          onToast(`ERC: ${findings.length} finding${findings.length === 1 ? '' : 's'} — ${first.message}`);
        }}
        runningUi={runningUi}
        simMs={S.current.simMs}
        onToggleRun={() => {
          if (runningUi) { stopSim(); onToast('Paused at ' + (S.current.simMs / 1000).toFixed(1) + ' s'); }
          else { startSim(); onToast('Simulation running'); }
        }}
        bpPausedUi={bpPausedUi}
        sketchRunning={sketchRunning}
        onResumeBp={resumeBreakpoint}
        onStopSketch={stopSketch}
        onRunSketch={runSketchBusy}
        onStep={() => { tick(true); setBump((b) => b + 1); }}
        simSpeed={simSpeed}
        onCycleSpeed={cycleSimSpeed}
        clockRef={clockRef}
        clockShortRef={clockShortRef}
        onResetTimer={() => { S.current.simMs = 0; S.current._sketchT0 = 0; tick(false); onToast('Timer reset to 0.0 s.'); }}
        toolMode={toolMode}
        switchTool={switchTool}
        canUndo={historyRef.current.canUndo}
        canRedo={historyRef.current.canRedo}
        undoLabel={historyRef.current.undoLabel}
        redoLabel={historyRef.current.redoLabel}
        busyAction={busyAction}
        onUndo={undo}
        onRedo={redo}
        fileMenuOpen={fileMenuOpen}
        setFileMenuOpen={setFileMenuOpen}
        onNewBlank={() => { setFileMenuOpen(false); clearBlankCanvas(); }}
        onExportJson={() => { setFileMenuOpen(false); runBusy('export-json', 'Exporting JSON', () => { const payload = serializeCircuit(); download('schemarick-circuit.json', JSON.stringify(payload, null, 2), 'application/json'); onToast('Exported JSON (' + payload.instances.length + ' parts)'); }); }}
        onImportJson={() => { setFileMenuOpen(false); if (fileInputRef.current) fileInputRef.current.click(); }}
        onExportSvg={() => { setFileMenuOpen(false); exportSvgSnapshot(); }}
        onCopyShareLink={() => { setFileMenuOpen(false); void copyShareLink(); }}
        onCopyShareCode={() => { setFileMenuOpen(false); void copyShareCodeCurrent(); }}
        onCopyEmbed={() => {
          setFileMenuOpen(false);
          const md = buildEmbedMarkdownSnippet(S.current.codeTitle || 'Schemarick Circuit', location.origin + BASE_NOSLASH + '/studio');
          if (navigator.clipboard) void copyWithFeedback(md, 'Embed Markdown copied.');
        }}
        onSaveLayout={() => { setFileMenuOpen(false); saveWorkspaceLayout(); }}
        onRestoreLayout={() => { setFileMenuOpen(false); restoreWorkspaceLayout(); }}
        onResetPanels={resetWorkspacePanels}
        layoutSaved={layoutSaved}
        onOpenProjects={() => { setFileMenuOpen(false); setProjects(loadProjectsIndex()); setProjectsOpen(true); }}
        onExportBom={() => {
          setFileMenuOpen(false);
          runBusy('export-bom', 'Exporting BOM', () => {
            const rows = buildBomRows(S.current.instances, bySlug, L);
            if (!rows.length) { onToast('Nothing to export.'); return; }
            const csv = [['Part', 'Value', 'Qty', 'Refs', 'Footprint', 'Slug'].join(',')]
              .concat(rows.map((r) => [r.part, r.value, r.qty, r.refs.join(' '), r.footprint, r.slug].map(csvCell).join(',')))
              .join('\n');
            download('bom.csv', csv, 'text/csv');
            onToast('BOM CSV downloaded (' + rows.length + ' grouped rows).');
          });
        }}
        onExportPlatformIo={() => {
          setFileMenuOpen(false);
          runBusy('export-platformio', 'Exporting PlatformIO project', () => {
            const files = exportPlatformIoFiles(code);
            downloadBytes('schemarick-platformio.zip', buildZip(files.map((f) => ({ name: f.name, content: f.content }))));
            onToast('PlatformIO project exported (platformio.ini + src/main.cpp).');
          });
        }}
        onExportArduinoIde={() => {
          setFileMenuOpen(false);
          runBusy('export-arduino', 'Exporting Arduino sketch', () => {
            const name = (S.current.codeTitle || 'sketch').replace(/\.[^.]+.*$/, '').trim() || 'sketch';
            const files = exportArduinoIdeFiles(name, code);
            downloadBytes(name + '.zip', buildZip(files.map((f) => ({ name: f.name, content: f.content }))));
            onToast('Arduino IDE sketch folder exported.');
          });
        }}
        onExportCMake={() => {
          setFileMenuOpen(false);
          runBusy('export-cmake', 'Exporting CMake project', () => {
            download('CMakeLists.txt', exportCMakeLists('schemarick_app'), 'text/plain');
            onToast('CMakeLists.txt downloaded.');
          });
        }}
        onExportStandaloneHtml={() => {
          setFileMenuOpen(false);
          runBusy('export-html', 'Exporting standalone HTML', () => {
            const jsBody = 'const pre=document.createElement("pre");pre.style.cssText="padding:16px;white-space:pre-wrap;font:12px ui-monospace,monospace";pre.textContent=' + JSON.stringify(code) + ';document.body.appendChild(pre);';
            download('schemarick-sketch.html', exportStandaloneHtml(S.current.codeTitle || 'Schemarick Sketch', jsBody), 'text/html');
            onToast('Standalone HTML exported.');
          });
        }}
        onExportDiagnostics={() => {
          setFileMenuOpen(false);
          runBusy('export-diagnostics', 'Building diagnostics bundle', () => {
            const bundle = buildDiagnosticBundle(S.current.instances, S.current.wires, termLines.filter((l) => l.kind === 'err').map((l) => l.text));
            download('schemarick-diagnostics.json', JSON.stringify(bundle, null, 2), 'application/json');
            onToast('Diagnostic bundle downloaded.');
          });
        }}
        onClearWires={() => {
          setFileMenuOpen(false);
          if (!S.current.wires.length) { onToast('No wires to clear.'); return; }
          pushUndo(); S.current.wires = []; S.current.selWire = null; SIM.invalidateTopology(S.current); S.current.pendingPin = null; S.current.pendingFree = null; S.current.pendingWaypoints = [];
          tick(false); setBump((b) => b + 1); onToast('All wires cleared — ⌘Z to undo.');
        }}
        rightOpen={rightOpen}
        onToggleRight={() => setRightOpen((o) => !o)}
        zenActive={zenActive}
        onToggleZen={toggleZen}
        projectorMode={projectorMode}
        onToggleProjector={() => { setFileMenuOpen(false); setProjectorMode(presentationRef.current.toggle()); }}
        gitBranch={gitRepo.detachedHeadId ? `detached@${gitRepo.detachedHeadId}` : gitRepo.currentBranch}
        gitDirtyCount={gitDirtyCount}
        onOpenGit={() => setGitOpen(true)}
      />

      {/* ---------- Guided Tutor Banner (if active) ---------- */}
      {tutor && LEARN && (() => {
        const tc = (concept && LEARN.byId(concept)) || LEARN.forPreset(presetId);
        if (!tc) return null;
        const steps = tc.steps && tc.steps.length ? tc.steps : [tc.blurb];
        const curStep = Math.min(tutorStep, steps.length - 1);
        const stepDone = tutorRef.current.done.has(tc.id + ':' + curStep);
        return (
          <TutorBanner
            tc={tc}
            tutorStep={tutorStep}
            stepDone={stepDone}
            quizHref={BASE_NOSLASH + '/quiz?concept=' + tc.id}
            onPrev={() => gotoTutorStep(tutorRef.current.step - 1)}
            onRun={() => startSim()}
            onNext={() => gotoTutorStep(tutorRef.current.step + 1)}
          />
        );
      })()}

      <div className="warn-bar" ref={warnRef} role="alert" />

      {/* ---------- Main Full-Viewport 3-Zone Workbench (Single Left Sidebar | Canvas | Single Right Sidebar) ---------- */}
      <div className="studio-workbench">
        {partsOpen && splitMode === 'off' && viewMode === 'pcb' && (
          <div ref={setCadLeftSlotEl} className="studio-cad-left-slot" />
        )}
        {partsOpen && !(splitMode === 'off' && viewMode === 'pcb') && (
          <>
            <ErrorBoundary label="Component Library" onReset={recoverPanes}>
            <aside ref={partsSheetRef} className="studio-parts" style={{ width: partsWidth, flexBasis: partsWidth }} aria-label="Component Library"
              onKeyDown={(e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); if (partsSearchRef.current) partsSearchRef.current.focus(); } }}>
            <div className="parts-top-tabs" onPointerDown={startPartsDrag}>
              <div
                className="segmented parts-mode-seg"
                role="tablist"
                aria-label="Parts view"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', width: '100%', gap: 2 }}
              >
                <button type="button" role="tab" aria-selected={partsTab === 'project'} className={partsTab === 'project' ? 'active' : ''} onClick={() => setPartsTab('project')} style={{ padding: '4px 2px', fontSize: 11, whiteSpace: 'nowrap' }}>Project</button>
                <button type="button" role="tab" aria-selected={partsTab === 'lib'} className={partsTab === 'lib' ? 'active' : ''} onClick={() => setPartsTab('lib')} style={{ padding: '4px 2px', fontSize: 11, whiteSpace: 'nowrap' }}>Library</button>
                <button type="button" role="tab" aria-selected={partsTab === 'core'} className={partsTab === 'core' ? 'active' : ''} onClick={() => setPartsTab('core')} style={{ padding: '4px 2px', fontSize: 11, whiteSpace: 'nowrap' }}>Core</button>
                <button type="button" role="tab" aria-selected={partsTab === 'bom'} className={partsTab === 'bom' ? 'active' : ''} onClick={() => setPartsTab('bom')} style={{ padding: '4px 2px', fontSize: 11, whiteSpace: 'nowrap' }}>Used ({st.instances.length})</button>
              </div>
            </div>
            {partsTab === 'project' ? (
              <WorkspaceProjectPanel
                activeFile="board"
                boardFileName={activeBoardFileName}
                codeTitle={S.current.codeTitle || 'main.ino'}
                savedProjects={projects}
                saveStatus={saveStatus}
                testId="board-project-sidebar"
                onOpenBoard={() => setBoardDocTab('board')}
                onOpenSchematic={() => switchViewMode('schematic')}
                onOpenPcb={() => switchViewMode('pcb')}
                onOpenCode={() => { setRightOpen(true); setRightTab('code'); }}
                onOpenSavedProject={(pr) => { openProject(pr); setBoardDocTab('board'); }}
                onNewBlank={() => { clearBlankCanvas(); setBoardDocTab('board'); }}
                onManageProjects={() => { setProjects(loadProjectsIndex()); setProjectsOpen(true); }}
                gitBranch={gitRepo.detachedHeadId ? `detached@${gitRepo.detachedHeadId}` : gitRepo.currentBranch}
                gitDirtyCount={gitDirtyCount}
                onOpenGit={() => setGitOpen(true)}
              />
            ) : partsTab !== 'bom' ? (
              <>
                <div className="parts-search-box">
                  <label className="search-field" style={{ flex: 'none', display: 'flex', padding: '6px 10px' }}>
                    <Icon name="search" size={14} />
                    <input ref={partsSearchRef} type="search" placeholder={`Search ${partsTab === 'core' ? D.CORE.length + ' core articles' : CATALOG.length.toLocaleString() + ' parts'}…`} aria-label="Search parts" value={palFilter} onChange={(e) => setPalFilter(e.target.value)} />
                    {palFilter && <button type="button" className="parts-search-x" aria-label="Clear search" onClick={() => setPalFilter('')}>×</button>}
                  </label>
                  <div className="parts-cats" role="tablist" aria-label="Filter category">
                    {CAT_SHORT.map(([val, lbl]) => (
                      <button key={lbl} type="button" role="tab" aria-selected={palCat === val} className={palCat === val ? 'on' : ''} onClick={() => setPalCat(val)}>{lbl}</button>
                    ))}
                  </div>
                  <select className="txt-in mono" aria-label="Sort parts" title="Sort the parts list" value={palSort} onChange={(e) => setPalSort(e.target.value)} style={{ height: 28, padding: '0 8px', lineHeight: '26px', fontSize: 11.5 }}>
                    <option value="default">Sort: catalog order</option>
                    <option value="core">Core articles first</option>
                    <option value="az">Name A–Z</option>
                  </select>
                  <div className="parts-meta">
                    {partsResults.isSearch
                      ? `${partsResults.total.toLocaleString()} matches · drag or click to place`
                      : `Drag onto canvas or click to add`}
                  </div>
                </div>
                <div className="parts-list">
                  {partsTab === 'lib' && !palFilter && !palCat && (
                    <div className="parts-quick">
                      <div className="parts-sec-lbl">Quick Essentials</div>
                      <div className="parts-grid">
                        {QUICK_SLUGS.map((s) => bySlug.get(s)).filter(Boolean).map((c) => (
                          <PartTile key={'q-' + c.slug} c={c} onAdd={stableAddPart} />
                        ))}
                      </div>
                      <div className="parts-sec-lbl" style={{ marginTop: 10 }}>All Core Parts</div>
                    </div>
                  )}
                  {partsTab === 'core' && (
                    <div className="parts-sec-lbl">Core deep-dive articles · {D.CORE.length}</div>
                  )}
                  <div className="parts-grid">
                    {partsResults.items.slice(0, palLimit).map((c) => (
                      <PartTile key={c.slug} c={c} onAdd={stableAddPart} showPins />
                    ))}
                  </div>
                  {partsResults.items.length > palLimit && (
                    <button type="button" className="btn btn-sm" style={{ margin: '10px auto', display: 'block' }} onClick={() => setPalLimit((n) => n + 144)}>Show more parts ({partsResults.items.length - palLimit} more)</button>
                  )}
                  {!partsResults.items.length && <p className="small muted" style={{ padding: 14, textAlign: 'center' }}>No matching parts.</p>}
                </div>
              </>
            ) : (
              <div className="parts-list">
                {st.instances.map((inst) => {
                  const c = bySlug.get(inst.slug);
                  const active = selectedId === inst.id;
                  return (
                    <button key={inst.id} type="button" className={'bom-row' + (active ? ' active' : '')}
                      onClick={() => { selectInstance(inst.id); centerOnInstance(inst); }}>
                      <HtmlMarkup className="bom-thumb" html={getPartThumb(c)} />
                      <div className="bom-info">
                        <b>{c ? c.name.split('(')[0].trim() : inst.slug}</b>
                        <span className="mono">{inst.k} · {compDef(inst.slug).pins.length} pins</span>
                      </div>
                    </button>
                  );
                })}
                {!st.instances.length && <p className="small muted" style={{ padding: 14, textAlign: 'center' }}>Canvas is empty — switch to Library to add components.</p>}
              </div>
            )}
            </aside>
            </ErrorBoundary>
            <div className="studio-resizer studio-resizer-left" role="separator" aria-orientation="vertical" aria-label="Resize parts sidebar" onPointerDown={startPartsResize} />
          </>
        )}

        {/* ---------- Interactive Multi-View & Split-Screen Canvas Stage ---------- */}
        <section className="studio-stage" aria-label="Circuit Canvas">
          {(() => {
            const renderSyncedCadView = (cadMode: 'schematic' | 'pcb', initialTab: 'pcb' | 'view3d' = 'pcb', inSplit = false) => (
              <ErrorBoundary label="Schematic / PCB / 3D View" onReset={recoverPanes}>
                <SchemPcbView
                  viewMode={cadMode}
                  setViewMode={switchViewMode}
                  embeddedInSplit={inSplit}
                  initialDocTab={initialTab}
                  instances={projectSelectors.instances(viewDoc) as CircuitInstance[]}
                  wires={projectSelectors.wires(viewDoc) as CircuitWire[]}
                  nets={projectSelectors.nets(viewDoc)}
                  pcb={projectSelectors.pcb(viewDoc)}
                  pcbScene={livePcbScene}
                  bySlug={bySlug}
                  L={L}
                  download={download}
                  onToast={onToast}
                  selectedInstId={selectedId}
                  onSelectInstId={(id) => selectInstance(id)}
                  activeNet={activeNet}
                  setActiveNet={setActiveNet}
                  activePcbNetName={activePcbNetName}
                  onSelectPcbNetName={setActivePcbNetName}
                  canUndo={historyRef.current.canUndo}
                  canRedo={historyRef.current.canRedo}
                  onUndo={undo}
                  onRedo={redo}
                  onBeginUndoGesture={(lbl) => {
                    try { historyRef.current.beginGesture(snapshotCircuit(), lbl); } catch (e) { reportCaughtError('Studio', e); }
                  }}
                  onCommitUndoGesture={() => { commitUndoGesture(); }}
                  onLayoutChange={(lay) => { viewLayoutRef.current = lay; }}
                  layout={projectSelectors.viewLayout(viewDoc)}
                  layoutRevision={layoutRevision}
                  onLayoutCommit={(before, after, label) => {
                    try {
                      const { viewLayout: _currentLayout, ...base } = serializeCircuit();
                      const hasBefore = Object.keys(before.schPos || {}).length > 0 || Object.keys(before.pcbPos || {}).length > 0;
                      pushUndo(hasBefore ? { ...base, viewLayout: before } : base, label);
                      publishViewLayout(after, 'layout-commit');
                      markDirty();
                      onToast(label + ' (⌘Z undoes)');
                    } catch (e) { reportCaughtError('Studio', e); }
                  }}
                  onAddPart={(input) => {
                    const { next, added } = cmdAddPartFromAnyView(currentSyncState(), input, bySlug);
                    commitSyncState(next, 'Add ' + added.k);
                    selectInstance(added.id);
                    onToast('Added ' + added.k + ' across Board, Schematic & PCB.');
                  }}
                  onDeleteParts={(targets) => {
                    const { next, removed } = cmdDeletePartsEverywhere(currentSyncState(), targets);
                    if (!removed.length) return;
                    const lbl = removed.length === 1 ? removed[0].k : removed.length + ' parts';
                    commitSyncState(next, 'Delete ' + lbl);
                    clearSelection();
                    onToast('Deleted ' + lbl + ' across Board, Schematic & PCB (⌘Z undoes).');
                  }}
                  onDuplicateParts={(targets) => {
                    const { next, duplicated } = cmdDuplicatePartsEverywhere(currentSyncState(), targets);
                    if (!duplicated.length) return;
                    commitSyncState(next, 'Duplicate ' + duplicated[0].k);
                    selectInstance(duplicated[0].id);
                    onToast('Duplicated ' + duplicated.map((d) => d.k).join(', ') + ' across all views.');
                  }}
                  onPatchPart={(idOrRef, patch) => {
                    const { next, updated, error } = cmdUpdatePartEverywhere(currentSyncState(), idOrRef, patch);
                    if (error) { onToast(error); return; }
                    if (updated) commitSyncState(next, 'Update ' + updated.k);
                  }}
                  onMovePcbParts={(refs, dxMm, dyMm) => {
                    const posMap = new Map(livePcbScene.components.map((c) => [c.id, { x: c.xMm, y: c.yMm }]));
                    const next = cmdTransformPcbParts(currentSyncState(), refs, { kind: 'move', dxMm, dyMm, currentPositions: posMap });
                    commitSyncState(next, 'Move PCB footprint', historyRef.current.gestureActive);
                  }}
                  onRotatePcbParts={(refs, deltaDeg) => {
                    const posMap = new Map(livePcbScene.components.map((c) => [c.id, { x: c.xMm, y: c.yMm, rot: c.rotationDeg }]));
                    const next = cmdTransformPcbParts(currentSyncState(), refs, { kind: 'rotate', deltaDeg, currentPositions: posMap });
                    commitSyncState(next, 'Rotate ' + (refs[0] || 'part'));
                  }}
                  onFlipPcbParts={(refs) => {
                    const posMap = new Map(livePcbScene.components.map((c) => [c.id, { x: c.xMm, y: c.yMm, layer: c.layer === 'BottomLayer' ? 'BottomLayer' : 'TopLayer' }]));
                    const next = cmdTransformPcbParts(currentSyncState(), refs, { kind: 'flip', currentPositions: posMap });
                    commitSyncState(next, 'Flip ' + (refs[0] || 'part') + ' layer');
                  }}
                  onConnectPins={(from, to, pcbTrack) => {
                    const { next, wireAdded, trackAdded } = cmdConnectPinsBidirectional(
                      currentSyncState(),
                      from,
                      to,
                      pcbTrack ? { pcbTrack } : {}
                    );
                    commitSyncState(next, trackAdded ? 'Route PCB track' : 'Connect pins');
                    if (trackAdded && wireAdded) onToast('Routed PCB copper track & auto-connected Board wire!');
                    else if (trackAdded) onToast('Routed PCB copper track.');
                    else if (wireAdded) onToast('Connected wire across Schematic, Board & PCB.');
                  }}
                  onAddFreeTrack={(tr) => {
                    const rec = { id: 'trk_' + Date.now().toString(36), layer: tr.layer, net: tr.net, widthMm: tr.widthMm, points: tr.points };
                    commitSyncState(cmdAddFreePcbTrack(currentSyncState(), rec), 'Route copper track');
                    onToast('Added ' + (tr.layer === 'TopLayer' ? 'F.Cu' : 'B.Cu') + ' copper track.');
                  }}
                  onDeleteTrack={(trackId, disconnectWire) => {
                    const { next, removedTrack, removedWireCount } = cmdDeletePcbTrack(currentSyncState(), trackId, { disconnectWire });
                    if (!removedTrack) return;
                    commitSyncState(next, disconnectWire ? 'Disconnect track & wire' : 'Delete copper track');
                    onToast(removedWireCount > 0 ? 'Removed copper track & disconnected Board wire (⌘Z undoes).' : 'Removed copper track (⌘Z undoes).');
                  }}
                  onDeleteWireIdx={(wi) => deleteWireByIdx(wi)}
                  onChangeOutlinePreset={(preset) => {
                    commitSyncState(cmdSetPcbOutlinePreset(currentSyncState(), preset), 'Change PCB outline');
                    onToast('PCB outline updated to ' + preset + '.');
                  }}
                  boardFileName={activeBoardFileName}
                  projectTitle={activeProjectTitle}
                  codeTitle={S.current.codeTitle || 'main.ino'}
                  codeFileCount={Object.keys(projectFiles()).length}
                  activePresetId={st.presetId}
                  presets={startPresetItems}
                  savedProjects={projects}
                  onOpenSavedProject={(pr) => { openProject(pr); }}
                  onNewBlank={() => { clearBlankCanvas(); }}
                  onImportJson={() => { if (fileInputRef.current) fileInputRef.current.click(); }}
                  onLoadPreset={loadPresetById}
                  onManageProjects={() => { setProjects(loadProjectsIndex()); setProjectsOpen(true); }}
                  onOpenCode={() => { setRightOpen(true); setRightTab('code'); }}
                  gitBranch={gitRepo.detachedHeadId ? `detached@${gitRepo.detachedHeadId}` : gitRepo.currentBranch}
                  gitDirtyCount={gitDirtyCount}
                  recentCommits={gitRecentCommits}
                  onOpenGit={() => setGitOpen(true)}
                  leftSidebarSlot={!inSplit && cadMode === 'pcb' && partsOpen ? cadLeftSlotEl : null}
                  rightInspectorSlot={!inSplit && rightOpen && rightTab === 'inspect' ? cadRightSlotEl : null}
                  onEnsureLeftSidebarOpen={() => setPartsOpen(true)}
                  onEnsureRightSidebarOpen={() => { setRightOpen(true); setRightTab('inspect'); }}
                  onCloseRightSidebar={() => setRightOpen(false)}
                />
              </ErrorBoundary>
            );

            const showBoardInPrimary =
              splitMode === 'board-pcb' ||
              splitMode === 'board-schematic' ||
              (splitMode === 'off' && viewMode === 'breadboard');

            const curPreset = D.PRESETS.find((x) => x.id === st.presetId) || D.PRESETS[0];
            const boardFileLabel = `*${(curPreset ? curPreset.title : 'Circuit_1').replace(/\s+/g, '_')}.brd`;

            const primaryLabel =
              splitMode === 'schematic-pcb' ? 'Schematic'
              : splitMode === 'pcb-3d' ? '2D PCB Editor'
              : viewMode === 'schematic' && splitMode === 'off' ? 'Schematic'
              : viewMode === 'pcb' && splitMode === 'off' ? 'PCB Editor'
              : 'Board (Build)';

            const secondaryLabel =
              splitMode === 'board-pcb' || splitMode === 'schematic-pcb' ? 'Live PCB Editor'
              : splitMode === 'board-schematic' ? 'Interactive Schematic'
              : splitMode === 'pcb-3d' ? '3D Orbit Assembly'
              : '';

            const secondaryNode =
              splitMode === 'board-pcb' || splitMode === 'schematic-pcb' ? renderSyncedCadView('pcb', 'pcb', true)
              : splitMode === 'board-schematic' ? renderSyncedCadView('schematic', 'pcb', true)
              : splitMode === 'pcb-3d' ? renderSyncedCadView('pcb', 'view3d', true)
              : undefined;

            return (
              <StudioSplitStage
                viewMode={viewMode}
                splitMode={splitMode}
                focusedPane={focusedPane}
                onFocusPane={setFocusedPane}
                onCloseSplit={() => setSplitMode('off')}
                onPromoteSecondary={() => {
                  const target = splitMode === 'board-schematic' ? 'schematic' : 'pcb';
                  setSplitMode('off');
                  switchViewMode(target);
                }}
                primaryLabel={primaryLabel}
                secondaryLabel={secondaryLabel}
                secondaryContent={secondaryNode}
                primaryContent={(
                  <>
                    {showBoardInPrimary && splitMode === 'off' && (() => {
                      const isDirty = boardFileLabel.startsWith('*');
                      const extMatch = boardFileLabel.match(/(\.[a-z0-9]+)$/i);
                      const ext = extMatch ? extMatch[1] : '.brd';
                      const cleanTitle = boardFileLabel.replace(/^\*/, '').replace(/\.[a-z0-9]+$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
                      return (
                        <div
                          data-testid="board-doc-tabs"
                          role="tablist"
                          aria-label="Board Documents"
                          className="mac-doc-tabs"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={boardDocTab === 'start'}
                            data-testid="board-tab-start"
                            className={`mac-doc-tab${boardDocTab === 'start' ? ' active' : ''}`}
                            onClick={() => setBoardDocTab('start')}
                          >
                            <svg width="12.5" height="12.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M3.5 9.5L10 3.8l6.5 5.7" />
                              <path d="M5.5 8.5v7.2a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8.5" />
                            </svg>
                            <span>Start</span>
                          </button>
                          <span className="mac-doc-sep" aria-hidden="true" />
                          <button
                            type="button"
                            role="tab"
                            aria-selected={boardDocTab === 'board'}
                            data-testid="board-tab-current"
                            className={`mac-doc-tab${boardDocTab === 'board' ? ' active' : ''}`}
                            onClick={() => setBoardDocTab('board')}
                          >
                            <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="var(--orange)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <rect x="4" y="4" width="12" height="12" rx="2" />
                              <path d="M8 8h4v4H8z" />
                            </svg>
                            <span className="mac-doc-tab-name">{cleanTitle}</span>
                            <span className="mac-doc-ext">{ext}</span>
                            {isDirty && <span className="mac-doc-dirty" title="Unsaved changes" aria-hidden="true" />}
                          </button>
                        </div>
                      );
                    })()}

                    {showBoardInPrimary && splitMode === 'off' && boardDocTab === 'start' && (
                      <WorkspaceStartPage
                        activeView="board"
                        testId="board-start-page"
                        projectTitle={activeProjectTitle}
                        boardFileName={activeBoardFileName}
                        codeTitle={S.current.codeTitle || 'main.ino'}
                        codeFileCount={Object.keys(projectFiles()).length}
                        partsCount={st.instances.length}
                        wiresCount={st.wires.length}
                        netsCount={st.nets ? st.nets.list.length : 0}
                        ercFindingsCount={runErc(st.instances, st.wires, st.nets, bySlug).length}
                        activePresetId={st.presetId}
                        presets={startPresetItems}
                        savedProjects={projects}
                        gitBranch={gitRepo.detachedHeadId ? `detached@${gitRepo.detachedHeadId}` : gitRepo.currentBranch}
                        gitDirtyCount={gitDirtyCount}
                        recentCommits={gitRecentCommits}
                        onResumeActive={() => setBoardDocTab('board')}
                        onOpenBoard={() => setBoardDocTab('board')}
                        onOpenSchematic={() => switchViewMode('schematic')}
                        onOpenPcb={() => switchViewMode('pcb')}
                        onOpenCode={() => { setBoardDocTab('board'); setRightOpen(true); setRightTab('code'); }}
                        onNewBlank={() => { clearBlankCanvas(); setBoardDocTab('board'); }}
                        onImportJson={() => { if (fileInputRef.current) fileInputRef.current.click(); }}
                        onLoadPreset={(pid) => { loadPresetById(pid); setBoardDocTab('board'); }}
                        onOpenSavedProject={(pr) => { openProject(pr); setBoardDocTab('board'); }}
                        onManageProjects={() => { setProjects(loadProjectsIndex()); setProjectsOpen(true); }}
                        onOpenGit={() => setGitOpen(true)}
                      />
                    )}

                    {!showBoardInPrimary && (
                      splitMode === 'schematic-pcb'
                        ? renderSyncedCadView('schematic', 'pcb', true)
                        : splitMode === 'pcb-3d'
                          ? renderSyncedCadView('pcb', 'pcb', true)
                          : renderSyncedCadView(viewMode === 'schematic' ? 'schematic' : 'pcb', 'pcb', false)
                    )}

                    <ErrorBoundary label="Circuit Canvas" onReset={recoverPanes}>
                    <div
                      className="canvas-wrap"
                      ref={canvasWrapRef}
                      style={!showBoardInPrimary || (splitMode === 'off' && boardDocTab === 'start') ? { display: 'none' } : undefined}
            onPointerMove={(e) => {
              if (!projectorMode) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pts = laserRef.current.getPoints();
              const last = pts[pts.length - 1];
              const x = e.clientX - rect.left, y = e.clientY - rect.top;
              if (last && Math.hypot(last.x - x, last.y - y) < 6) return;
              laserRef.current.add(x, y);
              setLaserPts(laserRef.current.getPoints().slice());
            }}
            onPointerLeave={() => { if (projectorMode) { laserRef.current.clear(); setLaserPts([]); } }}
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
            onDrop={(e) => {
              e.preventDefault();
              const slug = e.dataTransfer.getData('text/plain');
              if (slug && bySlug.has(slug)) {
                const [wx, wy] = pointToWorld(e.clientX, e.clientY);
                addPartAtWorld(slug, wx, wy);
              }
            }}>
            <svg id="studio-svg" ref={attachSvgRoot} viewBox="0 0 980 620" tabIndex={0} role="group"
              aria-label="Circuit canvas — drag parts, click pins to wire, click canvas for checkpoints, right-click or long-press for menu, in Select mode drag empty canvas or scroll to pan both ways (Ctrl+scroll zooms), Shift+drag empty canvas to multi-select parts"
              onPointerDown={onSvgPointerDown} onPointerMove={onSvgPointerMove}
              onPointerLeave={() => { if (probeRef.current) probeRef.current.classList.remove('show'); }}
              onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
              onDoubleClick={onSvgDoubleClick} onKeyDown={onSvgKeyDown} onContextMenu={(e) => e.preventDefault()} />

            {/* Live Hover Voltage Probe HUD */}
            <div className="studio-probe" ref={probeRef} aria-hidden="true" />

            {/* Presenter laser trail (projector mode) */}
            {projectorMode && laserPts.length > 1 && (
              <svg className="laser-trail" aria-hidden="true">
                {laserPts.map((p, i) => (
                  <circle key={p.ts + ':' + i} cx={p.x} cy={p.y} r={3 + (i / laserPts.length) * 6} fill="#ff453a" opacity={((i + 1) / laserPts.length) * 0.75} />
                ))}
              </svg>
            )}

            {/* Floating Top-Center Context Action Bar */}
            {st.pendingPin ? (() => {
              const pi = instById(st.pendingPin.inst);
              const cpCount = st.pendingWaypoints.length;
              return (
                <div className="studio-ctx-bar wiring" role="status">
                  <span className="ctx-wire-msg">
                    Wiring <b className="mono">{pi ? pi.k : st.pendingPin.inst}:{st.pendingPin.pin}</b>
                    {cpCount > 0
                      ? <span className="ctx-cp-meta mono"> · {cpCount} {cpCount === 1 ? 'checkpoint' : 'checkpoints'}</span>
                      : <span className="ctx-cp-hint"> · Click canvas for checkpoint</span>}
                  </span>
                  {cpCount > 0 && (
                    <>
                      <span className="ctx-div" aria-hidden="true" />
                      <button className="ctx-btn" title="Undo last checkpoint (Backspace)" onClick={undoLastCheckpoint}><Icon name="undo" size={12} /> Undo Point</button>
                    </>
                  )}
                  <span className="ctx-div" aria-hidden="true" />
                  <div className="ctx-swatches" role="group" aria-label="Wire color">
                    {WIRE_SWATCHES.slice(0, 7).map((sw) => (
                      <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                        className={'wire-swatch sm' + (activeWireColor.toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                        style={{ background: sw.id }}
                        onClick={() => pickActiveWireColor(sw.id)} />
                    ))}
                    <label className="wire-swatch sm wire-swatch-custom" title="Custom color" style={{ background: activeWireColor }}>
                      <input type="color" aria-label="Custom wire color" value={activeWireColor} onChange={(e) => pickActiveWireColor(e.target.value)} />
                    </label>
                  </div>
                  <span className="ctx-div" aria-hidden="true" />
                  <button className="ctx-btn danger" onClick={() => cancelWiring(true)}>Cancel</button>
                </div>
              );
            })() : st.pendingFree ? (
              <div className="studio-ctx-bar wiring" role="status">
                <span className="ctx-wire-msg">
                  Reconnecting loose wire end <span className="ctx-cp-hint">· Click a pin, another loose end, or a wire · or drag the ring onto a target</span>
                </span>
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn danger" onClick={() => cancelWiring(true)}>Cancel</button>
              </div>
            ) : isMulti ? (
              <div className="studio-ctx-bar" role="toolbar" aria-label="Multiple parts selected">
                <span className="ctx-title">{selCount} parts</span>
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn" title="Copy (Ctrl+C)" onClick={() => copySelection()}><Icon name="copy" size={12} /> Copy</button>
                <button className="ctx-btn" title="Duplicate with wires (Ctrl+D)" onClick={() => duplicateSelection()}><Icon name="copy" size={12} /> Duplicate</button>
                <button className="ctx-btn" title="Smaller ([)" onClick={() => { scaleSelection(0.9); commitScaleGesture(); }}>− Size</button>
                <button className="ctx-btn" title="Larger (])" onClick={() => { scaleSelection(1 / 0.9); commitScaleGesture(); }}>+ Size</button>
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn danger" title="Delete all selected (Del)" onClick={() => deleteInstances([...st.selIds])}><Icon name="trash" size={12} /> Delete all</button>
                <button className="ctx-btn" onClick={clearSelection}>Clear</button>
              </div>
            ) : selInst && selDef ? (
              <div className="studio-ctx-bar" role="toolbar" aria-label="Selected part actions">
                <span className="ctx-title">{selDef.c.name}</span>
                <span className="ctx-ref mono">{selInst.k}</span>
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn" title="Rotate 90° (R)" onClick={() => rotateInstance(selInst.id, 1)}><Icon name="rotate" size={12} /> Rotate</button>
                {!isBreadboardSlug(selInst.slug) && <button className="ctx-btn" title="Smaller ([)" onClick={() => { scaleSelection(0.9); commitScaleGesture(); }}>−</button>}
                {!isBreadboardSlug(selInst.slug) && <button className="ctx-btn" title={'Size ' + Math.round(instScale(selInst) * 100) + '% — larger (])'} onClick={() => { scaleSelection(1 / 0.9); commitScaleGesture(); }}>{Math.round(instScale(selInst) * 100)}% +</button>}
                <button className="ctx-btn" title="Duplicate (Ctrl+D)" onClick={duplicateSelectedPart}><Icon name="copy" size={12} /> Duplicate</button>
                <button className="ctx-btn" title="Copy (Ctrl+C), paste with Ctrl+V" onClick={() => copySelection()}><Icon name="copy" size={12} /> Copy</button>
                <button className="ctx-btn" title="Center camera (C)" onClick={() => centerOnInstance(selInst)}><Icon name="target" size={12} /> Center</button>
                {selDef.c.sim.behavior === 'controller' && (
                  <button className="ctx-btn accent" onClick={() => { setRightOpen(true); setRightTab('code'); }}><Icon name="code" size={12} /> Code</button>
                )}
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn danger" title="Delete (Del)" onClick={deleteSelectedPart}><Icon name="trash" size={12} /> Delete</button>
              </div>
            ) : selWireObj ? (
              <div className="studio-ctx-bar" role="toolbar" aria-label="Selected wire actions">
                <span className="ctx-title mono">{epRefOf(selWireObj.a)} → {epRefOf(selWireObj.b)}</span>
                <span className="ctx-volt mono" style={{ color: wireColor(selWireV, st.short) }}>{selWireV == null ? 'float' : selWireV.toFixed(2) + ' V'}</span>
                <span className="ctx-div" aria-hidden="true" />
                <div className="ctx-swatches" role="group" aria-label="Change wire color">
                  {WIRE_SWATCHES.slice(0, 7).map((sw) => (
                    <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                      className={'wire-swatch sm' + ((selWireObj.color || '#30D158').toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                      style={{ background: sw.id }}
                      onClick={() => { pushUndo(); selWireObj.color = sw.id; pickActiveWireColor(sw.id); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }} />
                  ))}
                  <label className="wire-swatch sm wire-swatch-custom" title="Custom wire color" style={{ background: selWireObj.color || '#30D158' }}>
                    <input type="color" aria-label="Custom wire color" value={selWireObj.color || '#30D158'}
                      onChange={(e) => { selWireObj.color = e.target.value; pickActiveWireColor(e.target.value); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }} />
                  </label>
                </div>
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn" title="Add a checkpoint at the wire midpoint (or double-click the wire)" onClick={() => addCheckpointMid(st.selWire)}><Icon name="plus" size={12} /> Checkpoint</button>
                {(!selWireObj.a.inst || !selWireObj.b.inst) && (
                  <>
                    <span className="ctx-div" aria-hidden="true" />
                    <button className="ctx-btn" title="Arm the loose end, then click a pin, another loose end, or a wire to connect" onClick={() => { st.pendingFree = { wi: st.selWire, end: !selWireObj.a.inst ? 'a' : 'b' }; onToast('Loose end armed — click a pin, another loose end, or a wire to connect.'); paintDynamic(); setBump((b) => b + 1); }}><Icon name="studio" size={12} /> Reconnect loose end</button>
                  </>
                )}
                {selWireObj.waypoints && selWireObj.waypoints.length > 0 && (
                  <>
                    <span className="ctx-div" aria-hidden="true" />
                    <button className="ctx-btn" title="Reset wire to straight auto-route" onClick={() => resetWireRoute(st.selWire)}><Icon name="reset" size={12} /> Reset Route</button>
                  </>
                )}
                <span className="ctx-div" aria-hidden="true" />
                <button className="ctx-btn danger" onClick={deleteSelectedWire}><Icon name="trash" size={12} /> Delete</button>
              </div>
            ) : null}

            {/* Context-Aware Right-Click Menu */}
            {ctxMenu && (() => {
              const closeCtx = () => setCtxMenu(null);
              const runCtx = (fn) => { closeCtx(); fn(); };
              if (ctxMenu.kind === 'comp') {
                const inst = instById(ctxMenu.instId);
                const def = inst && compDef(inst.slug);
                if (!inst || !def) return null;
                const wireCnt = st.wires.filter((w) => w.a.inst === inst.id || w.b.inst === inst.id).length;
                return (
                  <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                    <div className="ctx-menu-head">
                      <span>{def.c.name.split('(')[0].trim()}</span>
                      <span className="mono">{inst.k}</span>
                    </div>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => rotateInstance(inst.id, 1))}>
                      <Icon name="rotate" size={13} /><span>Rotate 90° CW</span><kbd>R</kbd>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => rotateInstance(inst.id, -1))}>
                      <Icon name="reset" size={13} /><span>Rotate 90° CCW</span><kbd>⇧R</kbd>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => duplicateInstanceById(inst.id))}>
                      <Icon name="copy" size={13} /><span>Duplicate Part</span><kbd>Ctrl+D</kbd>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); copySelection(); })}>
                      <Icon name="copy" size={13} /><span>Copy Part</span><kbd>Ctrl+C</kbd>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); cutSelection(); })}>
                      <Icon name="x" size={13} /><span>Cut Part</span><kbd>Ctrl+X</kbd>
                    </button>
                    {!isBreadboardSlug(inst.slug) && (
                      <>
                        <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); scaleSelection(1 / 0.9); commitScaleGesture(); })}>
                          <Icon name="plus" size={13} /><span>Grow Part ({Math.round(instScale(inst) * 100)}%)</span><kbd>]</kbd>
                        </button>
                        <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); scaleSelection(0.9); commitScaleGesture(); })}>
                          <Icon name="reset" size={13} /><span>Shrink Part</span><kbd>[</kbd>
                        </button>
                      </>
                    )}
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); setRightOpen(true); setRightTab('inspect'); })}>
                      <Icon name="sliders" size={13} /><span>Inspect Parameters</span>
                    </button>
                    {def.c.sim.behavior === 'controller' && (
                      <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { selectInstance(inst.id); setRightOpen(true); setRightTab('code'); })}>
                        <Icon name="code" size={13} /><span>Open Code Editor</span>
                      </button>
                    )}
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => centerOnInstance(inst))}>
                      <Icon name="target" size={13} /><span>Center in View</span><kbd>C</kbd>
                    </button>
                    <a role="menuitem" className="ctx-menu-item" href={BASE_NOSLASH + '/c/' + inst.slug} onClick={closeCtx}>
                      <Icon name="external" size={13} /><span>Open Reference Page</span>
                    </a>
                    <div className="ctx-menu-div" />
                    {wireCnt > 0 && (
                      <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => disconnectPartWires(inst.id))}>
                        <Icon name="x" size={13} /><span>Disconnect {wireCnt} Wire{wireCnt === 1 ? '' : 's'}</span>
                      </button>
                    )}
                    <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => deleteInstanceById(inst.id))}>
                      <Icon name="trash" size={13} /><span>Delete Part</span><kbd>Del</kbd>
                    </button>
                  </StudioContextMenu>
                );
              }
              if (ctxMenu.kind === 'wire') {
                const w = st.wires[ctxMenu.wireIdx];
                if (!w) return null;
                const ia = instById(w.a.inst), ib = instById(w.b.inst);
                const ni = st.nets ? st.nets.netOf(w.a.inst, w.a.pin) : -1;
                const v = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
                const wpCnt = (w.waypoints && w.waypoints.length) || 0;
                return (
                  <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                    <div className="ctx-menu-head">
                      <span className="mono">{ia ? ia.k : '?'}:{w.a.pin} → {ib ? ib.k : '?'}:{w.b.pin}</span>
                      <span className="mono" style={{ color: wireColor(v, st.short) }}>{v == null ? 'float' : v.toFixed(1) + 'V'}</span>
                    </div>
                    <div className="ctx-menu-swatches" role="group" aria-label="Wire color">
                      {WIRE_SWATCHES.slice(0, 7).map((sw) => (
                        <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                          className={'wire-swatch sm' + ((w.color || '#30D158').toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                          style={{ background: sw.id }}
                          onClick={() => runCtx(() => { pushUndo(); w.color = sw.id; pickActiveWireColor(sw.id); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); })} />
                      ))}
                      <label className="wire-swatch sm wire-swatch-custom" title="Custom color" style={{ background: w.color || '#30D158' }}>
                        <input type="color" aria-label="Custom wire color" value={w.color || '#30D158'}
                          onChange={(e) => { w.color = e.target.value; pickActiveWireColor(e.target.value); paintWires(); paintMinimap(); markDirty(); setBump((b) => b + 1); }} />
                      </label>
                    </div>
                    <div className="ctx-menu-div" />
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => addCheckpointToWire(ctxMenu.wireIdx, ctxMenu.wx, ctxMenu.wy))}>
                      <Icon name="plus" size={13} /><span>Add Checkpoint Here</span>
                    </button>
                    {wpCnt > 0 && (
                      <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => resetWireRoute(ctxMenu.wireIdx))}>
                        <Icon name="reset" size={13} /><span>Reset Route ({wpCnt})</span>
                      </button>
                    )}
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { st.selWire = ctxMenu.wireIdx; st.selected = null; st.selIds = new Set(); setSelectedId(null); setSelectedIds([]); setRightOpen(true); setRightTab('inspect'); paintDynamic(); setBump((b) => b + 1); })}>
                      <Icon name="sliders" size={13} /><span>Inspect Wire</span>
                    </button>
                    <div className="ctx-menu-div" />
                    <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => deleteWireByIdx(ctxMenu.wireIdx))}>
                      <Icon name="trash" size={13} /><span>Delete Wire</span><kbd>Del</kbd>
                    </button>
                  </StudioContextMenu>
                );
              }
              if (ctxMenu.kind === 'cp') {
                return (
                  <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                    <div className="ctx-menu-head">
                      <span>Wire Checkpoint</span>
                      <span className="mono">#{ctxMenu.cpIdx + 1}</span>
                    </div>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => removeWireCheckpoint(ctxMenu.wireIdx, ctxMenu.cpIdx))}>
                      <Icon name="x" size={13} /><span>Remove Checkpoint</span><kbd>2×Click</kbd>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => resetWireRoute(ctxMenu.wireIdx))}>
                      <Icon name="reset" size={13} /><span>Reset Wire Route</span>
                    </button>
                    <div className="ctx-menu-div" />
                    <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => deleteWireByIdx(ctxMenu.wireIdx))}>
                      <Icon name="trash" size={13} /><span>Delete Wire</span><kbd>Del</kbd>
                    </button>
                  </StudioContextMenu>
                );
              }
              if (ctxMenu.kind === 'pin') {
                const inst = instById(ctxMenu.instId);
                if (!inst) return null;
                const pinTag = `${inst.k}:${ctxMenu.pinId}`;
                const ni = st.nets ? st.nets.netOf(ctxMenu.instId, ctxMenu.pinId) : -1;
                const v = ni >= 0 && st.nets.list[ni] ? st.nets.list[ni].volts : null;
                const pinWireCnt = st.wires.filter((w) => (w.a.inst === ctxMenu.instId && w.a.pin === ctxMenu.pinId) || (w.b.inst === ctxMenu.instId && w.b.pin === ctxMenu.pinId)).length;
                const isSamePending = st.pendingPin && st.pendingPin.inst === ctxMenu.instId && st.pendingPin.pin === ctxMenu.pinId;
                return (
                  <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                    <div className="ctx-menu-head">
                      <span className="mono">{pinTag}</span>
                      <span className="mono" style={{ color: wireColor(v, st.short) }}>{v == null ? 'float' : v.toFixed(2) + 'V'}</span>
                    </div>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => togglePin(ctxMenu.instId, ctxMenu.pinId))}>
                      <Icon name="studio" size={13} /><span>{st.pendingPin ? (isSamePending ? 'Cancel Wiring' : 'Connect Wire Here') : 'Start Wire From Pin'}</span>
                    </button>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { void copyWithFeedback(pinTag, 'Copied ' + pinTag); })}>
                      <Icon name="copy" size={13} /><span>Copy Pin Reference</span>
                    </button>
                    {pinWireCnt > 0 && (
                      <>
                        <div className="ctx-menu-div" />
                        <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => disconnectPinWires(ctxMenu.instId, ctxMenu.pinId))}>
                          <Icon name="trash" size={13} /><span>Remove Pin Wires ({pinWireCnt})</span>
                        </button>
                      </>
                    )}
                  </StudioContextMenu>
                );
              }
              if (ctxMenu.kind === 'wiring') {
                const pi = st.pendingPin ? instById(st.pendingPin.inst) : null;
                const cpCnt = st.pendingWaypoints.length;
                return (
                  <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                    <div className="ctx-menu-head">
                      <span className="mono">Wiring {pi ? pi.k : '?'}:{st.pendingPin ? st.pendingPin.pin : ''}</span>
                      <span className="mono">{cpCnt} pt{cpCnt === 1 ? '' : 's'}</span>
                    </div>
                    <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => placePendingCheckpoint([ctxMenu.wx, ctxMenu.wy]))}>
                      <Icon name="plus" size={13} /><span>Place Checkpoint Here</span>
                    </button>
                    {cpCnt > 0 && (
                      <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(undoLastCheckpoint)}>
                        <Icon name="undo" size={13} /><span>Undo Last Checkpoint</span><kbd>⌫</kbd>
                      </button>
                    )}
                    <div className="ctx-menu-div" />
                    <div className="ctx-menu-swatches" role="group" aria-label="Wire color">
                      {WIRE_SWATCHES.slice(0, 7).map((sw) => (
                        <button key={sw.id} type="button" title={sw.label} aria-label={sw.label}
                          className={'wire-swatch sm' + (activeWireColor.toLowerCase() === sw.id.toLowerCase() ? ' on' : '')}
                          style={{ background: sw.id }}
                          onClick={() => runCtx(() => pickActiveWireColor(sw.id))} />
                      ))}
                      <label className="wire-swatch sm wire-swatch-custom" title="Custom color" style={{ background: activeWireColor }}>
                        <input type="color" aria-label="Custom wire color" value={activeWireColor} onChange={(e) => pickActiveWireColor(e.target.value)} />
                      </label>
                    </div>
                    <div className="ctx-menu-div" />
                    <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => cancelWiring())}>
                      <Icon name="x" size={13} /><span>Cancel Wiring</span><kbd>Esc</kbd>
                    </button>
                  </StudioContextMenu>
                );
              }
              return (
                <StudioContextMenu x={ctxMenu.x} y={ctxMenu.y} onClose={closeCtx}>
                  <div className="ctx-menu-head">
                    <span>Quick Add Here</span>
                    <span className="mono">{Math.round(ctxMenu.wx)}, {Math.round(ctxMenu.wy)}</span>
                  </div>
                  <div className="ctx-menu-quick">
                    {CTX_QUICK_SLUGS.map((slug) => bySlug.get(slug)).filter(Boolean).map((c) => (
                      <button key={c.slug} type="button" role="menuitem" className="ctx-quick-btn"
                        onClick={() => runCtx(() => addPartAtWorld(c.slug, ctxMenu.wx, ctxMenu.wy))}>
                        {c.name.split('(')[0].replace('Arduino Uno R3', 'Uno R3').replace('Solderless Breadboard', 'Breadboard').trim()}
                      </button>
                    ))}
                  </div>
                  <div className="ctx-menu-div" />
                  <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { if (runningUi) stopSim(); else startSim(); })}>
                    <Icon name={runningUi ? 'pause' : 'play'} size={13} /><span>{runningUi ? 'Pause Simulation' : 'Run Simulation'}</span>
                  </button>
                  <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => fitView())}>
                    <Icon name="maximize" size={13} /><span>Fit All Parts</span><kbd>F</kbd>
                  </button>
                  <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => setZoomExact(1))}>
                    <Icon name="target" size={13} /><span>Reset Zoom (100%)</span><kbd>0</kbd>
                  </button>
                  <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(toggleSnap)}>
                    <Icon name="grid" size={13} /><span>Grid Snap</span>{snapUi && <Icon name="check" size={12} />}
                  </button>
                  <button type="button" role="menuitem" className="ctx-menu-item" onClick={() => runCtx(() => { showLabelsRef.current = !showLabels; setShowLabels((v) => !v); paintDynamic(); })}>
                    <Icon name="tag" size={13} /><span>Pin Labels</span>{showLabels && <Icon name="check" size={12} />}
                  </button>
                  <div className="ctx-menu-div" />
                  <button type="button" role="menuitem" className="ctx-menu-item" disabled={!historyRef.current.canUndo} onClick={() => runCtx(undo)}>
                    <Icon name="undo" size={13} /><span>Undo</span><kbd>⌘Z</kbd>
                  </button>
                  <button type="button" role="menuitem" className="ctx-menu-item" disabled={!historyRef.current.canRedo} onClick={() => runCtx(redo)}>
                    <Icon name="redo" size={13} /><span>Redo</span><kbd>⌘⇧Z</kbd>
                  </button>
                  {st.wires.length > 0 && (
                    <>
                      <div className="ctx-menu-div" />
                      <button type="button" role="menuitem" className="ctx-menu-item danger" onClick={() => runCtx(() => {
                        pushUndo(); S.current.wires = []; S.current.selWire = null; SIM.invalidateTopology(S.current); S.current.pendingPin = null; S.current.pendingFree = null; S.current.pendingWaypoints = [];
                        tick(false); setBump((b) => b + 1); onToast('All wires cleared — ⌘Z to undo.');
                      })}>
                        <Icon name="trash" size={13} /><span>Clear All Wires ({st.wires.length})</span>
                      </button>
                    </>
                  )}
                </StudioContextMenu>
              );
            })()}

            {/* Floating Bottom-Left Collapsible Minimap */}
            {minimapOpen && (
              <svg ref={minimapRef} className="minimap" viewBox="-160 -100 1360 860" role="img" tabIndex={0} aria-label="Circuit overview minimap"
                onPointerDown={onMmDown} onPointerMove={onMmMove} onPointerUp={endMm} onPointerCancel={endMm} onLostPointerCapture={endMm}>
                <g id="mm-wires" /><g id="mm-comps" />
                <rect id="mm-viewport" fill="rgba(10,132,255,.16)" stroke="#0a84ff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
              </svg>
            )}

            {/* Floating Bottom-Right Modern macOS Camera HUD */}
            <CameraHud
              zoomLabelRef={zoomLabelRef}
              zoomMenuOpen={zoomMenuOpen} setZoomMenuOpen={setZoomMenuOpen}
              zoomCentre={zoomCentre} setZoomExact={setZoomExact}
              fitView={fitView} snapUi={snapUi} toggleSnap={toggleSnap}
              showLabels={showLabels}
              onToggleLabels={() => { showLabelsRef.current = !showLabels; setShowLabels((v) => !v); paintDynamic(); }}
              minimapOpen={minimapOpen} setMinimapOpen={setMinimapOpen}
              shortcutsOpen={shortcutsOpen} setShortcutsOpen={setShortcutsOpen}
            />

            {st.instances.length === 0 && showBoardInPrimary && (
              <div className="canvas-empty" aria-live="polite">
                Drag any component from the Parts Library, right-click the canvas to quick-add, or pick a starter circuit above.
              </div>
            )}
          </div>
          </ErrorBoundary>
                  </>
                )}
              />
            );
          })()}
        </section>

        {/* ---------- Persistent Right Tabbed Workbench (Unified Tri-View Inspector | Code | Serial | Plot) ---------- */}
        {rightOpen && (
          <>
            <div className="studio-resizer studio-resizer-right" role="separator" aria-orientation="vertical" aria-label="Resize workbench sidebar" onPointerDown={startRightResize} />
            <aside ref={rightSheetRef} className="studio-right" style={{ width: rightWidth, flexBasis: rightWidth }} aria-label="Studio Workbench Panel">
              <div className="right-tabs-bar" onPointerDown={startSheetDrag}>
                <button type="button" className="sheet-close-m" aria-label="Close workbench panel" onClick={() => setRightOpen(false)}>✕</button>
                <div className="segmented right-tabs" role="tablist" aria-label="Workbench tabs">
                  {[['inspect', 'sliders', 'Inspect'], ['code', 'code', 'Code'], ['serial', 'terminal', 'Serial'], ['plot', 'activity', 'Plot']].map(([id, icName, label]) => (
                    <button key={id} type="button" role="tab" aria-selected={rightTab === id} className={rightTab === id ? 'active' : ''} onClick={() => setRightTab(id)}>
                      <Icon name={icName} size={12} /> <span>{label}</span>{(id === 'code' || id === 'serial') && sketchErr && <i className="rtab-dot" aria-label="error" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="right-body">
                {rightTab === 'inspect' && (
                  <ErrorBoundary label="Inspector Pane" onReset={recoverPanes}>
                    {splitMode === 'off' && (viewMode === 'pcb' || viewMode === 'schematic') ? (
                      <div ref={setCadRightSlotEl} className="studio-cad-right-slot" />
                    ) : (
                      <>
                        <StudioUnifiedInspector
                          instances={projectSelectors.instances(viewDoc) as CircuitInstance[]}
                          wiresCount={projectSelectors.wires(viewDoc).length}
                          nets={projectSelectors.nets(viewDoc)}
                          bySlug={bySlug}
                          pcbScene={livePcbScene}
                          selectedInst={selInst}
                          activeNetIndex={activeNet}
                          activeNetName={activePcbNetName}
                          onSelectNet={(ni, nName) => { setActiveNet(ni); setActivePcbNetName(nName); }}
                          onSelectInstance={(instId) => selectInstance(instId)}
                          onPatchComponent={(idOrRef, patch) => {
                            const { next, updated, error } = cmdUpdatePartEverywhere(currentSyncState(), idOrRef, patch);
                            if (error) { onToast(error); return; }
                            if (updated) commitSyncState(next, 'Update ' + updated.k);
                          }}
                          onRotatePcb={(idOrRef, deltaDeg) => {
                            const posMap = new Map(livePcbScene.components.map((c) => [c.id, { x: c.xMm, y: c.yMm, rot: c.rotationDeg }]));
                            commitSyncState(cmdTransformPcbParts(currentSyncState(), [idOrRef], { kind: 'rotate', deltaDeg, currentPositions: posMap }), 'Rotate PCB part');
                          }}
                          onFlipPcbLayer={(idOrRef) => {
                            const posMap = new Map(livePcbScene.components.map((c) => [c.id, { x: c.xMm, y: c.yMm, layer: c.layer === 'BottomLayer' ? 'BottomLayer' : 'TopLayer' }]));
                            commitSyncState(cmdTransformPcbParts(currentSyncState(), [idOrRef], { kind: 'flip', currentPositions: posMap }), 'Flip PCB layer');
                          }}
                          onDuplicatePart={(idOrRef) => {
                            const { next, duplicated } = cmdDuplicatePartsEverywhere(currentSyncState(), [idOrRef]);
                            if (duplicated[0]) { commitSyncState(next, 'Duplicate ' + duplicated[0].k); selectInstance(duplicated[0].id); }
                          }}
                          onDeletePart={(idOrRef) => {
                            const { next, removed } = cmdDeletePartsEverywhere(currentSyncState(), [idOrRef]);
                            if (removed.length) { commitSyncState(next, 'Delete ' + removed[0].k); clearSelection(); }
                          }}
                          onChangeOutlinePreset={(preset) => {
                            commitSyncState(cmdSetPcbOutlinePreset(currentSyncState(), preset), 'Change PCB outline');
                          }}
                        />
                        {inspectorBody}
                      </>
                    )}
                  </ErrorBoundary>
                )}
                {rightTab === 'code' && <ErrorBoundary label="Code Editor Pane" onReset={recoverPanes}>{codeBody}</ErrorBoundary>}
                {rightTab === 'serial' && <ErrorBoundary label="Serial Monitor Pane" onReset={recoverPanes}>{serialBody}</ErrorBoundary>}
                {rightTab === 'plot' && <ErrorBoundary label="Plot Pane" onReset={recoverPanes}>{plotBody}</ErrorBoundary>}
              </div>
            </aside>
          </>
        )}
      </div>
      {healthOpen && <SystemHealthPanel open={healthOpen} onClose={() => setHealthOpen(false)} />}
      {privacyOpen && <TelemetrySettingsPanel open={privacyOpen} onClose={() => setPrivacyOpen(false)} />}
      <ConfirmDialog
        open={!!confirmRequest}
        title={confirmRequest?.title || 'Confirm'}
        message={confirmRequest?.message || ''}
        detail={confirmRequest?.detail}
        confirmLabel={confirmRequest?.confirmLabel}
        cancelLabel={confirmRequest?.cancelLabel}
        danger={!!confirmRequest?.danger}
        onConfirm={() => settleConfirm(true)}
        onCancel={() => settleConfirm(false)}
      />
    </div>
  );
}

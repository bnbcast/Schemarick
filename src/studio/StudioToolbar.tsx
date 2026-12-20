/* Extracted top toolbar and guided tutor banner for Studio. */
import { useEffect, useRef } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Icon } from '../icons.tsx';

interface StudioPresetSummary {
  id: string;
  title: string;
}

interface StudioToolbarProps {
  partsOpen: boolean;
  onToggleParts: () => void;
  presetId: string | null;
  presets: StudioPresetSummary[];
  onSelectPreset: (e: { target: { value: string } }) => void;
  onResetCircuit: () => void;
  viewMode: 'breadboard' | 'schematic' | 'pcb';
  setViewMode: (m: 'breadboard' | 'schematic' | 'pcb') => void;
  onExportSpice: () => void;
  onRunErc: () => void;
  runningUi: boolean;
  simMs: number;
  onToggleRun: () => void;
  bpPausedUi: boolean;
  sketchRunning: boolean;
  onResumeBp: () => void;
  onStopSketch: () => void;
  onRunSketch: () => void;
  onStep: () => void;
  simSpeed: number;
  onCycleSpeed: () => void;
  clockRef: RefObject<HTMLSpanElement>;
  clockShortRef: RefObject<HTMLSpanElement>;
  onResetTimer: () => void;
  toolMode: 'select' | 'pan' | 'hole';
  switchTool: (tool: 'select' | 'pan' | 'hole') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  fileMenuOpen: boolean;
  setFileMenuOpen: Dispatch<SetStateAction<boolean>>;
  onNewBlank: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onExportSvg: () => void;
  onCopyShareLink: () => void;
  onCopyShareCode: () => void;
  onCopyEmbed: () => void;
  onSaveLayout: () => void;
  onRestoreLayout: () => void;
  layoutSaved: boolean;
  onOpenProjects: () => void;
  onExportBom: () => void;
  onExportPlatformIo: () => void;
  onExportArduinoIde: () => void;
  onExportCMake: () => void;
  onExportStandaloneHtml: () => void;
  onExportDiagnostics: () => void;
  onClearWires: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
  zenActive?: boolean;
  onToggleZen?: () => void;
  projectorMode?: boolean;
  onToggleProjector?: () => void;
}

export function StudioToolbar({
  partsOpen, onToggleParts, presetId, presets, onSelectPreset, onResetCircuit,
  viewMode, setViewMode, onExportSpice, onRunErc,
  runningUi, simMs, onToggleRun, bpPausedUi, sketchRunning, onResumeBp, onStopSketch, onRunSketch,
  onStep, simSpeed, onCycleSpeed, clockRef, clockShortRef, onResetTimer,
  toolMode, switchTool, canUndo, canRedo, onUndo, onRedo,
  fileMenuOpen, setFileMenuOpen, onNewBlank, onExportJson, onImportJson, onExportSvg,
  onCopyShareLink, onCopyShareCode, onCopyEmbed, onSaveLayout, onRestoreLayout, layoutSaved, onOpenProjects, onExportBom, onExportPlatformIo, onExportArduinoIde, onExportCMake, onExportStandaloneHtml, onExportDiagnostics, onClearWires,
  rightOpen, onToggleRight, zenActive, onToggleZen, projectorMode, onToggleProjector
}: StudioToolbarProps) {
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const fileBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activePreset = presets.find((p) => p.id === (presetId || presets[0]?.id)) || presets[0];

  useEffect(() => {
    if (!fileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setFileMenuOpen(false);
      }
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFileMenuOpen(false);
        fileBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [fileMenuOpen, setFileMenuOpen]);

  const onMenuKeyDown = (e: { key: string; preventDefault: () => void }) => {
    const items = menuRef.current ? Array.from(menuRef.current.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')) : [];
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  };

  const onFileBtnKeyDown = (e: { key: string; preventDefault: () => void }) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFileMenuOpen(true);
      requestAnimationFrame(() => {
        menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
      });
    }
  };

  return (
    <header className="studio-topbar" role="toolbar" aria-label="Studio toolbar">
      <div className="stb-group stb-left">
        <button type="button" className={'btn btn-sm stb-lbl-btn' + (partsOpen ? ' btn-active-soft' : '')} aria-pressed={partsOpen} aria-label="Parts library" title="Toggle Parts Library" onClick={onToggleParts}><Icon name="panelLeft" size={14} /><span className="stb-txt">Parts</span></button>
        <select id="preset-sel" className="stb-preset" aria-label="Starter circuit" title={activePreset ? 'Starter circuit: ' + activePreset.title : 'Starter circuit'} value={activePreset?.id || ''} onChange={onSelectPreset}>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <button type="button" className="btn btn-sm btn-ic-only" title="Reset circuit (⌘Z undoes)" aria-label="Reset circuit" onClick={onResetCircuit}><Icon name="reset" size={13} /></button>
        <div className="segmented stb-views" role="group" aria-label="Studio view mode">
          <button type="button" className={viewMode === 'breadboard' ? 'active' : ''} aria-pressed={viewMode === 'breadboard'} title="Breadboard / Physical view" onClick={() => setViewMode('breadboard')}>Board</button>
          <button type="button" className={viewMode === 'schematic' ? 'active' : ''} aria-pressed={viewMode === 'schematic'} title="IEEE/IEC Schematic view" onClick={() => setViewMode('schematic')}>Schematic</button>
          <button type="button" className={viewMode === 'pcb' ? 'active' : ''} aria-pressed={viewMode === 'pcb'} title="2-layer PCB preview" onClick={() => setViewMode('pcb')}>PCB</button>
        </div>
      </div>

      <div className="stb-group stb-mid">
        <div className="stb-transport" role="group" aria-label="Simulation controls">
          <button type="button" className={'btn btn-sm stb-run ' + (runningUi ? 'btn-pause' : 'btn-green')} aria-pressed={runningUi} title={runningUi ? 'Pause simulation' : 'Run simulation'} onClick={onToggleRun}>
            <Icon name={runningUi ? 'pause' : 'play'} size={12} /><span>{runningUi ? 'Pause' : 'Run'}</span>
          </button>
          {bpPausedUi
            ? <button type="button" className="btn btn-sm btn-green stb-sketch" onClick={onResumeBp} aria-label="Resume from breakpoint" title="Resume from breakpoint"><Icon name="play" size={12} /><span>Resume</span></button>
            : sketchRunning
              ? <button type="button" className="btn btn-sm btn-danger stb-sketch" onClick={onStopSketch} aria-label="Stop sketch" title="Stop sketch"><Icon name="stop" size={12} /><span>Stop</span></button>
              : <button type="button" className="btn btn-sm btn-soft-green stb-sketch" onClick={onRunSketch} aria-label="Check code and run sketch" title="Check code, then run sketch"><Icon name="play" size={12} /><span>Sketch</span></button>}
          <button type="button" className="btn btn-sm stb-step" title="Advance one simulation tick" aria-label="Step simulation" onClick={onStep}><Icon name="step" size={13} /><span className="stb-txt">Step</span></button>
          <button type="button" className="btn btn-sm mono stb-speed" title="Cycle simulation speed (0.5× / 1× / 2×)" aria-label={'Simulation speed ' + simSpeed + '× — activate to cycle 0.5×, 1×, 2×'} onClick={onCycleSpeed}>{simSpeed}×</button>
          <span className={'stb-clock' + (runningUi ? ' live' : '')} title={runningUi ? 'Simulation running' : 'Simulation paused'}>
            <i className="stb-dot" aria-hidden="true" />
            <span ref={clockRef}>{(simMs / 1000).toFixed(1)} s</span>
            <span className="clock-short" ref={clockShortRef}>SHORT</span>
          </span>
          <button type="button" className="btn btn-sm btn-ic-only stb-treset" title="Reset timer" aria-label="Reset timer" onClick={onResetTimer}><Icon name="reset" size={12} /></button>
        </div>

        <span className="stb-sep" aria-hidden="true" />

        <div className="segmented stb-tools" role="group" aria-label="Canvas tool">
          <button type="button" className={toolMode === 'select' ? 'active' : ''} aria-pressed={toolMode === 'select'} aria-label="Select and wire tool (V)" title="Select & wire (V) — drag empty canvas to pan · Shift+drag to multi-select" onClick={() => switchTool('select')}><Icon name="pointer" size={13} /><span className="stb-tool-txt">Select</span></button>
          <button type="button" className={toolMode === 'pan' ? 'active' : ''} aria-pressed={toolMode === 'pan'} aria-label="Pan camera tool (H)" title="Hand / Pan camera (H or Space-drag)" onClick={() => switchTool('pan')}><Icon name="hand" size={13} /><span className="stb-tool-txt">Pan</span></button>
          <button type="button" className={toolMode === 'hole' ? 'active' : ''} aria-pressed={toolMode === 'hole'} aria-label="Breadboard hole wiring tool (B)" title="Breadboard hole wiring (B) — click holes to wire jumpers" onClick={() => switchTool(toolMode === 'hole' ? 'select' : 'hole')}><Icon name="holes" size={13} /><span className="stb-tool-txt">Holes</span></button>
        </div>

        <span className="stb-sep" aria-hidden="true" />

        <div className="stb-history" role="group" aria-label="History">
          <button type="button" className="btn btn-sm btn-ic-only" disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo" onClick={onUndo}><Icon name="undo" size={13} /></button>
          <button type="button" className="btn btn-sm btn-ic-only" disabled={!canRedo} title="Redo (⌘⇧Z)" aria-label="Redo" onClick={onRedo}><Icon name="redo" size={13} /></button>
        </div>
      </div>

      <div className="stb-group stb-right">
        <button type="button" className={'btn btn-sm btn-ic-only' + (zenActive ? ' btn-active-soft' : '')} title="Zen mode (hide side panels)" aria-pressed={zenActive} aria-label="Zen mode" onClick={onToggleZen}><Icon name="maximize" size={13} /></button>
        <div className="stb-menu-wrap" ref={menuWrapRef}>
          <button ref={fileBtnRef} type="button" className={'btn btn-sm stb-file-btn' + (fileMenuOpen ? ' btn-active-soft' : '')} aria-expanded={fileMenuOpen} aria-haspopup="menu" onClick={() => setFileMenuOpen((o) => !o)} onKeyDown={onFileBtnKeyDown}><Icon name="file" size={13} /><span>File</span><Icon name="chevronDown" size={11} /></button>
          {fileMenuOpen && (
            <div ref={menuRef} className="studio-file-menu" role="menu" onKeyDown={onMenuKeyDown}>
              <div className="menu-lbl">Project</div>
              <button type="button" role="menuitem" onClick={onNewBlank}><Icon name="plus" size={13} /> New Blank Circuit</button>
              <button type="button" role="menuitem" onClick={onOpenProjects}><Icon name="file" size={13} /> Saved Projects…</button>
              <button type="button" role="menuitem" onClick={onImportJson}><Icon name="upload" size={13} /> Import Circuit JSON…</button>
              <div className="menu-div" />
              <div className="menu-lbl">Export &amp; Check</div>
              <button type="button" role="menuitem" onClick={onRunErc}><Icon name="check" size={13} /> Run ERC / DRC</button>
              <div className="menu-grid">
                <button type="button" role="menuitem" onClick={onExportJson}><Icon name="download" size={13} /> Circuit JSON</button>
                <button type="button" role="menuitem" onClick={onExportSvg}><Icon name="file" size={13} /> SVG Snapshot</button>
                <button type="button" role="menuitem" onClick={onExportSpice}><Icon name="code" size={13} /> SPICE (.cir)</button>
                <button type="button" role="menuitem" onClick={onExportBom}><Icon name="layers" size={13} /> BOM (CSV)</button>
                <button type="button" role="menuitem" onClick={onExportPlatformIo}><Icon name="code" size={13} /> PlatformIO</button>
                <button type="button" role="menuitem" onClick={onExportArduinoIde}><Icon name="file" size={13} /> Arduino IDE</button>
                <button type="button" role="menuitem" onClick={onExportCMake}><Icon name="layers" size={13} /> CMakeLists</button>
                <button type="button" role="menuitem" onClick={onExportStandaloneHtml}><Icon name="share" size={13} /> Standalone HTML</button>
                <button type="button" role="menuitem" onClick={onExportDiagnostics}><Icon name="alert" size={13} /> Diagnostic Bundle</button>
              </div>
              <div className="menu-div" />
              <div className="menu-lbl">Share &amp; Display</div>
              <button type="button" role="menuitem" onClick={onCopyShareLink}><Icon name="share" size={13} /> Copy Share Link</button>
              <button type="button" role="menuitem" onClick={onCopyShareCode}><Icon name="copy" size={13} /> Copy Share Code</button>
              <button type="button" role="menuitem" onClick={onCopyEmbed}><Icon name="share" size={13} /> Copy Embed Markdown</button>
              {onToggleProjector && (
                <button type="button" role="menuitem" onClick={onToggleProjector}>
                  <Icon name="sun" size={13} /> Projector Mode: {projectorMode ? 'On' : 'Off'}
                </button>
              )}
              <div className="menu-div" />
              <div className="menu-lbl">Workspace</div>
              <button type="button" role="menuitem" onClick={onSaveLayout}><Icon name="layers" size={13} /> Save Layout</button>
              <button type="button" role="menuitem" onClick={onRestoreLayout} disabled={!layoutSaved}><Icon name="layers" size={13} /> Restore Layout</button>
              <div className="menu-div" />
              <button type="button" role="menuitem" className="danger" onClick={onClearWires}><Icon name="trash" size={13} /> Clear All Wires</button>
              <div className="menu-foot">Autosaves locally in your browser</div>
            </div>
          )}
        </div>
        <button type="button" className={'btn btn-sm stb-lbl-btn' + (rightOpen ? ' btn-active-soft' : '')} aria-pressed={rightOpen} aria-label="Workbench panel" title="Toggle Workbench Panel" onClick={onToggleRight}>
          <Icon name="panelRight" size={14} /><span className="stb-txt">Workbench</span>
        </button>
      </div>
    </header>
  );
}

interface TutorBannerProps {
  tc: { title: string; blurb: string; steps?: string[] };
  tutorStep: number;
  stepDone: boolean;
  quizHref: string;
  onPrev: () => void;
  onRun: () => void;
  onNext: () => void;
}

export function TutorBanner({ tc, tutorStep, stepDone, quizHref, onPrev, onRun, onNext }: TutorBannerProps) {
  const steps = tc.steps && tc.steps.length ? tc.steps : [tc.blurb];
  const curStep = Math.min(tutorStep, steps.length - 1);
  return (
    <div className="wire-hint" role="status" style={{ background: 'rgba(191,90,242,.13)', color: 'var(--purple)', borderBottomColor: 'rgba(191,90,242,.35)' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <Icon name="learn" size={15} /> <b>{tc.title}</b> — step {curStep + 1}/{steps.length}{stepDone && <Icon name="check" size={13} />}: {steps[curStep]}
      </span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
        <button className="btn btn-sm" disabled={tutorStep === 0} onClick={onPrev}><Icon name="arrowLeft" size={13} /> Prev</button>
        <button className="btn btn-sm btn-green" onClick={onRun}><Icon name="play" size={12} /> Run</button>
        {tutorStep < steps.length - 1
          ? <button className="btn btn-sm btn-primary" onClick={onNext}>Next <Icon name="arrowRight" size={13} /></button>
          : <a className="btn btn-sm btn-primary" href={quizHref}>Take Quiz</a>}
      </span>
    </div>
  );
}

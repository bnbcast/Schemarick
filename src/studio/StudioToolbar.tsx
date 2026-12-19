/* Extracted top toolbar and guided tutor banner for Studio. */
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Icon } from '../icons.jsx';

export interface StudioPresetSummary {
  id: string;
  title: string;
}

export interface StudioToolbarProps {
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
  onOpenProjects: () => void;
  onExportBom: () => void;
  onClearWires: () => void;
  rightOpen: boolean;
  onToggleRight: () => void;
}

export function StudioToolbar({
  partsOpen, onToggleParts, presetId, presets, onSelectPreset, onResetCircuit,
  viewMode, setViewMode, onExportSpice, onRunErc,
  runningUi, simMs, onToggleRun, bpPausedUi, sketchRunning, onResumeBp, onStopSketch, onRunSketch,
  onStep, simSpeed, onCycleSpeed, clockRef, clockShortRef, onResetTimer,
  toolMode, switchTool, canUndo, canRedo, onUndo, onRedo,
  fileMenuOpen, setFileMenuOpen, onNewBlank, onExportJson, onImportJson, onExportSvg,
  onCopyShareLink, onCopyShareCode, onOpenProjects, onExportBom, onClearWires,
  rightOpen, onToggleRight
}: StudioToolbarProps) {
  return (
    <header className="studio-topbar">
      <div className="stb-group">
        <button className={'btn btn-sm' + (partsOpen ? ' btn-active-soft' : '')} aria-pressed={partsOpen} title="Toggle Parts Library" onClick={onToggleParts}><Icon name="panelLeft" size={14} /> Parts</button>
        <select id="preset-sel" className="stb-preset" aria-label="Starter circuit" value={presetId || presets[0].id} onChange={onSelectPreset}>
          {presets.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <button className="btn btn-sm btn-ic-only" title="Reset circuit (⌘Z undoes)" aria-label="Reset circuit" onClick={onResetCircuit}><Icon name="reset" size={14} /></button>
        <div className="segmented stb-views" role="group" aria-label="Studio view mode">
          <button type="button" className={viewMode === 'breadboard' ? 'active' : ''} aria-pressed={viewMode === 'breadboard'} title="Breadboard / Physical view" onClick={() => setViewMode('breadboard')}>Board</button>
          <button type="button" className={viewMode === 'schematic' ? 'active' : ''} aria-pressed={viewMode === 'schematic'} title="IEEE/IEC Schematic view" onClick={() => setViewMode('schematic')}>Schematic</button>
          <button type="button" className={viewMode === 'pcb' ? 'active' : ''} aria-pressed={viewMode === 'pcb'} title="2-layer PCB preview" onClick={() => setViewMode('pcb')}>PCB</button>
        </div>
      </div>

      <div className="stb-group stb-transport">
        <button className={'btn btn-sm ' + (runningUi ? 'btn-pause' : 'btn-green')} onClick={onToggleRun}>
          <Icon name={runningUi ? 'pause' : 'play'} size={12} /> {runningUi ? 'Pause' : 'Run'}
        </button>
        {bpPausedUi
          ? <button type="button" className="btn btn-sm btn-green" onClick={onResumeBp} title="Resume from breakpoint"><Icon name="play" size={12} /> Resume</button>
          : sketchRunning
            ? <button type="button" className="btn btn-sm btn-danger" onClick={onStopSketch} title="Stop sketch"><Icon name="stop" size={12} /> Stop Sketch</button>
            : <button type="button" className="btn btn-sm btn-green" onClick={onRunSketch} title="Check code, then run sketch"><Icon name="play" size={12} /> Sketch</button>}
        <button className="btn btn-sm" title="Advance one simulation tick" onClick={onStep}><Icon name="step" size={13} /> Step</button>
        <button className="btn btn-sm mono" title="Cycle simulation speed (0.5× / 1× / 2×)" aria-label={'Simulation speed ' + simSpeed + '× — activate to cycle 0.5×, 1×, 2×'} onClick={onCycleSpeed}>{simSpeed}×</button>
        <span className={'stb-clock' + (runningUi ? ' live' : '')}><span ref={clockRef}>{(simMs / 1000).toFixed(1)} s</span><span className="clock-short" ref={clockShortRef}> · SHORT</span></span>
        <button type="button" className="btn btn-sm btn-ic-only" title="Reset timer" aria-label="Reset timer" onClick={onResetTimer}><Icon name="reset" size={13} /></button>
        <div className="stb-sep" aria-hidden="true" />
        <div className="segmented stb-tools" role="group" aria-label="Canvas tool">
          <button type="button" className={toolMode === 'select' ? 'active' : ''} aria-pressed={toolMode === 'select'} title="Select & wire (V) — drag empty canvas to pan · Shift+drag to multi-select · wheel pans too" onClick={() => switchTool('select')}><Icon name="pointer" size={13} /> Select</button>
          <button type="button" className={toolMode === 'pan' ? 'active' : ''} aria-pressed={toolMode === 'pan'} title="Hand / Pan camera (H or Space-drag)" onClick={() => switchTool('pan')}><Icon name="hand" size={13} /> Pan</button>
          <button type="button" className={toolMode === 'hole' ? 'active' : ''} aria-pressed={toolMode === 'hole'} title="Breadboard hole wiring (B) — click holes to wire jumpers" onClick={() => switchTool(toolMode === 'hole' ? 'select' : 'hole')}><Icon name="holes" size={13} /> Holes</button>
        </div>
        <div className="stb-sep" aria-hidden="true" />
        <button className="btn btn-sm btn-ic-only" disabled={!canUndo} title="Undo (⌘Z)" aria-label="Undo" onClick={onUndo}><Icon name="undo" size={14} /></button>
        <button className="btn btn-sm btn-ic-only" disabled={!canRedo} title="Redo (⌘⇧Z)" aria-label="Redo" onClick={onRedo}><Icon name="redo" size={14} /></button>
      </div>

      <div className="stb-group stb-right">
        <div className="stb-menu-wrap">
          <button className="btn btn-sm" aria-expanded={fileMenuOpen} aria-haspopup="menu" onClick={() => setFileMenuOpen((o) => !o)}><Icon name="file" size={13} /> File <Icon name="chevronDown" size={12} /></button>
          {fileMenuOpen && (
            <div className="studio-file-menu" role="menu">
              <button role="menuitem" onClick={onNewBlank}><Icon name="plus" size={13} /> New Blank Circuit</button>
              <div className="menu-div" />
              <button role="menuitem" onClick={onExportJson}><Icon name="download" size={13} /> Export Circuit JSON</button>
              <button role="menuitem" onClick={onImportJson}><Icon name="upload" size={13} /> Import Circuit JSON…</button>
              <button role="menuitem" onClick={onExportSvg}><Icon name="file" size={13} /> Export SVG Snapshot</button>
              <button role="menuitem" onClick={onExportSpice}><Icon name="code" size={13} /> Export SPICE Netlist (.cir)</button>
              <button role="menuitem" onClick={onRunErc}><Icon name="check" size={13} /> Run Electrical Rules Check</button>
              <button role="menuitem" onClick={onCopyShareLink}><Icon name="share" size={13} /> Copy Share Link</button>
              <button role="menuitem" onClick={onCopyShareCode}><Icon name="copy" size={13} /> Copy Share Code</button>
              <button role="menuitem" onClick={onOpenProjects}><Icon name="file" size={13} /> Projects…</button>
              <button role="menuitem" onClick={onExportBom}><Icon name="layers" size={13} /> Export BOM (CSV)</button>
              <div className="menu-div" />
              <button role="menuitem" className="danger" onClick={onClearWires}><Icon name="trash" size={13} /> Clear All Wires</button>
              <div className="small muted" style={{ padding: '6px 10px 4px' }}>Circuits autosave locally in your browser.</div>
            </div>
          )}
        </div>
        <button className={'btn btn-sm' + (rightOpen ? ' btn-active-soft' : '')} aria-pressed={rightOpen} title="Toggle Workbench Panel" onClick={onToggleRight}>
          <Icon name="panelRight" size={14} /> Workbench
        </button>
      </div>
    </header>
  );
}

export interface TutorBannerProps {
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

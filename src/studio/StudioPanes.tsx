/* Extracted side-pane and palette tile components for Studio. */
import { memo } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import { Icon } from '../icons.tsx';
import { getPartThumb } from './svg-art.ts';
import type { ComponentDef } from '../types/schemarick.d.ts';

export interface PartTileProps {
  c: ComponentDef;
  onAdd: (c: ComponentDef) => void;
  showPins?: boolean;
}

/* Memoized drawer tile: skips re-diffing unchanged SVG tiles across Studio state updates. */
export const PartTile = memo(function PartTile({ c, onAdd, showPins }: PartTileProps) {
  return (
    <button type="button" className="part-tile" draggable
      onDragStart={(e: any) => { e.dataTransfer.setData('text/plain', c.slug); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={() => onAdd(c)} title={'Add or drag ' + c.name}>
      <div className="part-tile-svg" dangerouslySetInnerHTML={{ __html: getPartThumb(c) }} />
      <span className="part-tile-nm">{c.name.split('(')[0].trim()}</span>
      {showPins && <span className="part-tile-pins">{(c.pins || []).length}p</span>}
    </button>
  );
});

export interface SerialPaneProps {
  autoscroll: boolean;
  onToggleAutoscroll: (v: boolean) => void;
  serialRef: RefObject<HTMLPreElement>;
  serialStickRef: MutableRefObject<boolean>;
  serialInputRef: RefObject<HTMLInputElement>;
  serialDraft: string;
  setSerialDraft: (v: string) => void;
  onCopy: () => void;
  onClear: () => void;
  onSend: (e: any) => void;
}

export function SerialPane({
  autoscroll, onToggleAutoscroll, serialRef, serialStickRef,
  serialInputRef, serialDraft, setSerialDraft, onCopy, onClear, onSend
}: SerialPaneProps) {
  return (
    <div className="right-pane right-pane-serial">
      <div className="code-toolbar">
        <label className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <input type="checkbox" checked={autoscroll !== false} onChange={(e: any) => onToggleAutoscroll(e.target.checked)} /> Autoscroll
        </label>
        <span className="small muted mono" style={{ marginLeft: 'auto' }} title="Line rate is set by Serial.begin(baud) in your sketch">Serial monitor</span>
        <button className="btn btn-sm" onClick={onCopy}>Copy</button>
        <button className="btn btn-sm" onClick={onClear}>Clear</button>
      </div>
      <pre className="serial-view serial-pane-box" ref={serialRef} role="log" aria-live="polite" aria-label="Serial monitor" tabIndex={0} onScroll={(e: any) => { const el = e.currentTarget; serialStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}>— waiting for output —</pre>
      <form className="serial-send-row" onSubmit={onSend}>
        <input className="txt-in mono" type="text" placeholder="Send line to Serial.read()…" aria-label="Serial transmit input" ref={serialInputRef} value={serialDraft} onChange={(e: any) => setSerialDraft(e.target.value)} />
        <button type="submit" className="btn btn-sm btn-primary"><Icon name="send" size={12} /> Send</button>
      </form>
    </div>
  );
}

export interface PlotPaneProps {
  plotPaused: boolean;
  onTogglePause: () => void;
  onClear: () => void;
  plotStatsRef: RefObject<HTMLDivElement>;
  plotRef: RefObject<HTMLCanvasElement>;
}

export function PlotPane({ plotPaused, onTogglePause, onClear, plotStatsRef, plotRef }: PlotPaneProps) {
  return (
    <div className="right-pane">
      <div className="mac-insp-card">
        <div className="insp-title-row">
          <h3>Oscilloscope · A0</h3>
          <div style={{ display: 'flex', gap: 5 }}>
            <button type="button" className={'btn btn-sm' + (plotPaused ? ' btn-active-soft' : '')} onClick={onTogglePause}>
              {plotPaused ? 'Resume' : 'Hold'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onClear}>Clear</button>
          </div>
        </div>
        <div className="scope-stats mono" ref={plotStatsRef}>
          <span>NOW <b>—</b></span><span>MIN <b>—</b></span><span>MAX <b>—</b></span><span>AVG <b>—</b></span>
        </div>
        <canvas ref={plotRef} width="640" height="260" className="plot-canvas" role="img" aria-label="Analog input oscilloscope" />
        <p className="small muted" style={{ marginTop: 8 }}>Samples analog pin A0 on the first controller every simulation tick (0–5 V full scale).</p>
      </div>
    </div>
  );
}

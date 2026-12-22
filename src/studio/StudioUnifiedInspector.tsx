// SPDX-License-Identifier: MIT
/* Unified Multi-View Property Inspector & Live Tri-View Sync Card.
 * Appears in the persistent right dock across Board, Schematic, PCB, and Split View.
 * Editing a component's designator, electrical value, PCB footprint, layer, or position
 * immediately updates Board simulation, Schematic symbols, 2D PCB copper/pads, and 3D View.
 */
import { useEffect, useState } from 'react';
import { Icon } from '../icons.tsx';
import type { CircuitInstance, ComponentDef, Netlist } from '../types/schemarick.d.ts';
import type { PcbLiveScene } from './pcb-board-bridge.ts';
import { PCB_OUTLINE_PRESETS, type PcbOutlinePresetId } from './pcb-custom-shapes.ts';
import { formatInstanceValue, SUPPORTED_PCB_FOOTPRINTS } from './pcb-footprint-mapper.ts';
import type { ComponentPatchInput } from './studio-sync-commands.ts';

interface StudioUnifiedInspectorProps {
  readonly instances: readonly CircuitInstance[];
  readonly wiresCount: number;
  readonly nets: Netlist | null | undefined;
  readonly bySlug: ReadonlyMap<string, ComponentDef>;
  readonly pcbScene: PcbLiveScene;
  readonly selectedInst: CircuitInstance | null;
  readonly activeNetIndex: number | null;
  readonly activeNetName: string | null;
  readonly onSelectNet: (netIndex: number | null, netName: string | null) => void;
  readonly onSelectInstance: (instId: string) => void;
  readonly onPatchComponent: (idOrRef: string, patch: ComponentPatchInput) => void;
  readonly onRotatePcb: (idOrRef: string, deltaDeg: number) => void;
  readonly onFlipPcbLayer: (idOrRef: string) => void;
  readonly onDuplicatePart: (idOrRef: string) => void;
  readonly onDeletePart: (idOrRef: string) => void;
  readonly onChangeOutlinePreset: (preset: PcbOutlinePresetId) => void;
}

export default function StudioUnifiedInspector({
  instances,
  wiresCount,
  nets,
  bySlug,
  pcbScene,
  selectedInst,
  activeNetIndex,
  activeNetName,
  onSelectNet,
  onSelectInstance,
  onPatchComponent,
  onRotatePcb,
  onFlipPcbLayer,
  onDuplicatePart,
  onDeletePart,
  onChangeOutlinePreset
}: StudioUnifiedInspectorProps) {
  const selectedPcbComp = selectedInst
    ? pcbScene.components.find((c) => c.id === selectedInst.k) ?? null
    : null;
  const selectedDef = selectedInst ? bySlug.get(selectedInst.slug) : undefined;

  const [kDraft, setKDraft] = useState('');
  const [valDraft, setValDraft] = useState('');

  useEffect(() => {
    if (selectedInst) {
      setKDraft(selectedInst.k);
      setValDraft(selectedPcbComp?.value ?? formatInstanceValue(selectedInst, selectedDef));
    }
  }, [selectedInst, selectedPcbComp?.value, selectedDef]);

  return (
    <section className="sw-unified-card" aria-label="Tri-View Sync Inspector">
      <div className="sw-u-head">
        <span className="sw-u-title">
          <Icon name="sliders" size={13} />
          <span>{selectedInst ? `Synced Part · ${selectedInst.k}` : 'Live Tri-View Sync'}</span>
        </span>
        <span className="sw-sync-pill" title="Board, Schematic, PCB, and 3D share one live circuit document">
          <i className="sw-sync-dot" aria-hidden="true" />
          <span>Synced</span>
        </span>
      </div>

      <div className="sw-u-stats">
        <span className="sw-stat-chip">{pcbScene.components.length} PCB parts</span>
        <span className="sw-stat-chip">{wiresCount} wires</span>
        <span className="sw-stat-chip">{pcbScene.tracks.length} Cu tracks</span>
        <span className="sw-stat-chip">{pcbScene.ratsnest.length} airwires</span>
      </div>

      {selectedInst && selectedPcbComp ? (
        <>
          <div className="sw-u-grid">
            <label className="sw-u-lbl" htmlFor="sw-sync-ref">Designator</label>
            <input
              id="sw-sync-ref"
              className="sw-u-in"
              aria-label="Component designator"
              value={kDraft}
              onChange={(e: { target: { value: string } }) => setKDraft(e.target.value)}
              onBlur={() => {
                if (kDraft.trim() && kDraft.trim() !== selectedInst.k) {
                  onPatchComponent(selectedInst.id, { k: kDraft.trim() });
                }
              }}
              onKeyDown={(e: { key: string }) => {
                if (e.key === 'Enter' && kDraft.trim() && kDraft.trim() !== selectedInst.k) {
                  onPatchComponent(selectedInst.id, { k: kDraft.trim() });
                }
              }}
            />

            <label className="sw-u-lbl" htmlFor="sw-sync-val">Value / Spec</label>
            <input
              id="sw-sync-val"
              className="sw-u-in"
              aria-label="Component value"
              value={valDraft}
              placeholder="e.g. 470Ω, 10k, 100nF"
              onChange={(e: { target: { value: string } }) => setValDraft(e.target.value)}
              onBlur={() => {
                const trimmed = valDraft.trim();
                if (trimmed && trimmed !== selectedPcbComp.value) {
                  onPatchComponent(selectedInst.id, { value: trimmed });
                }
              }}
              onKeyDown={(e: { key: string }) => {
                if (e.key === 'Enter') {
                  const trimmed = valDraft.trim();
                  if (trimmed && trimmed !== selectedPcbComp.value) {
                    onPatchComponent(selectedInst.id, { value: trimmed });
                  }
                }
              }}
            />

            <label className="sw-u-lbl" htmlFor="sw-sync-fp">PCB Package</label>
            <select
              id="sw-sync-fp"
              className="sw-u-in"
              aria-label="PCB footprint package"
              value={selectedPcbComp.footprint}
              onChange={(e: { target: { value: string } }) => onPatchComponent(selectedInst.id, { footprint: e.target.value })}
            >
              {!SUPPORTED_PCB_FOOTPRINTS.includes(selectedPcbComp.footprint) && (
                <option value={selectedPcbComp.footprint}>{selectedPcbComp.footprint}</option>
              )}
              {SUPPORTED_PCB_FOOTPRINTS.map((fp) => (
                <option key={fp} value={fp}>{fp}</option>
              ))}
            </select>

            <label className="sw-u-lbl" htmlFor="sw-sync-layer">PCB Layer</label>
            <select
              id="sw-sync-layer"
              className="sw-u-in"
              aria-label="PCB copper layer"
              value={selectedPcbComp.layer === 'BottomLayer' ? 'BottomLayer' : 'TopLayer'}
              onChange={(e: { target: { value: string } }) => onPatchComponent(selectedInst.id, { layer: e.target.value as 'TopLayer' | 'BottomLayer' })}
            >
              <option value="TopLayer">TopLayer (F.Cu)</option>
              <option value="BottomLayer">BottomLayer (B.Cu)</option>
            </select>

            <span className="sw-u-lbl">PCB Pos (mm)</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              <input
                type="number"
                step="0.5"
                className="sw-u-in"
                aria-label="PCB X position mm"
                value={selectedPcbComp.xMm}
                onChange={(e: { target: { value: string } }) => {
                  const v = Number.parseFloat(e.target.value);
                  if (Number.isFinite(v)) onPatchComponent(selectedInst.id, { xMm: v });
                }}
              />
              <input
                type="number"
                step="0.5"
                className="sw-u-in"
                aria-label="PCB Y position mm"
                value={selectedPcbComp.yMm}
                onChange={(e: { target: { value: string } }) => {
                  const v = Number.parseFloat(e.target.value);
                  if (Number.isFinite(v)) onPatchComponent(selectedInst.id, { yMm: v });
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            <button type="button" className="sw-btn subtle" style={{ height: 24, fontSize: 11 }} onClick={() => onRotatePcb(selectedInst.id, 90)} title="Rotate PCB footprint 90°">
              <Icon name="rotate" size={12} /><span>Rotate PCB</span>
            </button>
            <button type="button" className="sw-btn subtle" style={{ height: 24, fontSize: 11 }} onClick={() => onFlipPcbLayer(selectedInst.id)} title="Flip Top / Bottom PCB layer">
              <span>Flip Layer</span>
            </button>
            <button type="button" className="sw-btn subtle" style={{ height: 24, fontSize: 11 }} onClick={() => onDuplicatePart(selectedInst.id)} title="Duplicate across Board, Schematic & PCB">
              <Icon name="copy" size={12} /><span>Duplicate</span>
            </button>
            <button type="button" className="sw-btn danger" style={{ height: 24, fontSize: 11 }} onClick={() => onDeletePart(selectedInst.id)} title="Delete from Board, Schematic & PCB">
              <Icon name="trash" size={12} /><span>Delete</span>
            </button>
          </div>

          {selectedPcbComp.pins.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 116, overflowY: 'auto' }}>
              <span className="sw-u-lbl" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Pin ↔ Net Bindings
              </span>
              {selectedPcbComp.pins.map((p) => {
                const ni = nets ? nets.netOf(selectedInst.id, p.pin) : -1;
                const active = (activeNetName && p.net === activeNetName) || (activeNetIndex != null && ni >= 0 && ni === activeNetIndex);
                return (
                  <button
                    key={p.pin}
                    type="button"
                    className={`sw-net-pill${active ? ' active' : ''}`}
                    onClick={() => {
                      if (p.net === 'NC' && ni < 0) return;
                      onSelectNet(active ? null : (ni >= 0 ? ni : null), active ? null : (p.net !== 'NC' ? p.net : null));
                    }}
                  >
                    <span>{selectedInst.k}:{p.pin}</span>
                    <span style={{ color: p.net === 'NC' ? 'var(--text-3)' : 'var(--accent-bright)' }}>{p.net}</span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="sw-u-grid">
          <label className="sw-u-lbl" htmlFor="sw-outline-preset">PCB Outline</label>
          <select
            id="sw-outline-preset"
            className="sw-u-in"
            aria-label="PCB board outline preset"
            value={pcbScene.outline.id}
            onChange={(e: { target: { value: string } }) => onChangeOutlinePreset(e.target.value as PcbOutlinePresetId)}
          >
            {PCB_OUTLINE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label} ({p.id === pcbScene.outline.id ? `${pcbScene.outline.widthMm}×${pcbScene.outline.heightMm}mm` : `${p.widthMm}×${p.heightMm}mm`})</option>
            ))}
          </select>

          <label className="sw-u-lbl" htmlFor="sw-jump-part">Jump to Part</label>
          <select
            id="sw-jump-part"
            className="sw-u-in"
            aria-label="Select synced component"
            value=""
            onChange={(e: { target: { value: string } }) => { if (e.target.value) onSelectInstance(e.target.value); }}
          >
            <option value="">Select component ({instances.length})…</option>
            {instances.map((inst) => (
              <option key={inst.id} value={inst.id}>{inst.k} · {bySlug.get(inst.slug)?.name.split('(')[0]?.trim() ?? inst.slug}</option>
            ))}
          </select>
        </div>
      )}
    </section>
  );
}

/* Compact EasyEDA-style top menu bar inside SchemPcbView:
 * File | Edit | Place | Format | View | Design | Route | Tools | Fabrication | Help
 */
import { useEffect, useRef, useState } from 'react';

export interface PcbTopMenuBarProps {
  viewMode: 'schematic' | 'pcb';
  onUndo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggle3d: () => void;
  onToggleMeasure: () => void;
  onToggleTopTrace: () => void;
  onToggleBottomTrace: () => void;
  onToggleDesignManager: () => void;
  onOpenLibrary: () => void;
  onOpenIndustrial: () => void;
  onExportGerberZip: () => void;
  onExportBom: () => void;
  onExportCpl: () => void;
  onImportLogo: () => void;
  onResetLayout: () => void;
}

type MenuKey = 'file' | 'edit' | 'place' | 'view' | 'design' | 'route' | 'tools' | 'fab' | 'help';

export default function PcbTopMenuBar(props: PcbTopMenuBarProps) {
  const [open, setOpen] = useState<MenuKey | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const menus: Array<{ id: MenuKey; label: string; items: Array<{ label: string; hint?: string; action: () => void }> }> = [
    {
      id: 'file', label: 'File',
      items: [
        { label: 'Export Fabrication ZIP', hint: 'Gerber+BOM+CPL', action: props.onExportGerberZip },
        { label: 'Export BOM (CSV)', action: props.onExportBom },
        { label: 'Export Pick & Place (CPL)', action: props.onExportCpl }
      ]
    },
    {
      id: 'edit', label: 'Edit',
      items: [
        { label: 'Undo Layout Move', hint: 'Ctrl+Z', action: props.onUndo },
        { label: 'Measure Distance', hint: 'M', action: props.onToggleMeasure },
        { label: 'Reset Auto-Layout', action: props.onResetLayout }
      ]
    },
    {
      id: 'place', label: 'Place',
      items: [
        { label: 'Component Library…', hint: 'Shift+F', action: props.onOpenLibrary },
        { label: 'Top Copper Track', hint: 'W', action: props.onToggleTopTrace },
        { label: 'Bottom Copper Track', hint: 'V', action: props.onToggleBottomTrace },
        { label: 'Silkscreen Image / Logo…', action: props.onImportLogo }
      ]
    },
    {
      id: 'view', label: 'View',
      items: [
        { label: 'Zoom In', hint: '+', action: props.onZoomIn },
        { label: 'Zoom Out', hint: '−', action: props.onZoomOut },
        { label: 'Reset Zoom (100%)', hint: '0', action: props.onZoomReset },
        { label: 'Toggle 2D / 3D PCB', action: props.onToggle3d },
        { label: 'Toggle Design Manager', action: props.onToggleDesignManager }
      ]
    },
    {
      id: 'design', label: 'Design',
      items: [
        { label: 'Check DRC / ERC Gate…', action: props.onOpenIndustrial },
        { label: 'Design Rules & Net Classes…', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'route', label: 'Route',
      items: [
        { label: 'Route Top Layer (F.Cu)', action: props.onToggleTopTrace },
        { label: 'Route Bottom Layer (B.Cu)', action: props.onToggleBottomTrace },
        { label: 'Signal Integrity / Diff Pair…', action: props.onOpenIndustrial }
      ]
    },
    {
      id: 'tools', label: 'Tools',
      items: [
        { label: 'Design Manager Tree', action: props.onToggleDesignManager },
        { label: 'Thermal Derating Monitor…', action: props.onOpenIndustrial },
        { label: 'Component Library Browser…', action: props.onOpenLibrary }
      ]
    },
    {
      id: 'fab', label: 'Fabrication',
      items: [
        { label: 'PCB Fabrication File (Gerber ZIP)', action: props.onExportGerberZip },
        { label: 'Bill of Materials (BOM CSV)', action: props.onExportBom },
        { label: 'Pick and Place File (CPL CSV)', action: props.onExportCpl }
      ]
    },
    {
      id: 'help', label: 'Help',
      items: [
        { label: 'Engineering Console & Docs', action: props.onOpenIndustrial },
        { label: 'Component Library Browser', action: props.onOpenLibrary }
      ]
    }
  ];

  return (
    <div
      ref={ref}
      role="menubar"
      style={{
        display: 'flex', alignItems: 'center', gap: 2, padding: '1px 8px', height: 24,
        borderBottom: '1px solid var(--stroke, rgba(15,23,42,.12))',
        background: 'var(--bg-window, #f8fafc)', color: 'var(--ink, #0f172a)',
        fontSize: 11.5, position: 'relative', zIndex: 32, flexShrink: 0
      }}
    >
      {menus.map((m) => (
        <div key={m.id} style={{ position: 'relative' }}>
          <button
            type="button"
            role="menuitem"
            aria-expanded={open === m.id}
            onClick={() => setOpen(open === m.id ? null : m.id)}
            style={{
              padding: '2px 7px', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11.5,
              background: open === m.id ? 'rgba(37,99,235,.14)' : 'transparent',
              color: open === m.id ? '#2563eb' : 'inherit'
            }}
          >
            {m.label}
          </button>
          {open === m.id && (
            <div style={{
              position: 'absolute', top: '100%', left: 0, minWidth: 210, padding: 4,
              background: 'var(--bg-window, #fff)', color: 'var(--ink, #0f172a)',
              border: '1px solid var(--stroke, rgba(15,23,42,.18))', borderRadius: 6,
              boxShadow: '0 10px 26px rgba(0,0,0,.22)', zIndex: 40
            }}>
              {m.items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => { setOpen(null); item.action(); }}
                  style={{
                    width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    gap: 12, padding: '5px 8px', border: 'none', borderRadius: 4,
                    background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 11.5, textAlign: 'left'
                  }}
                >
                  <span>{item.label}</span>
                  {item.hint && <span className="mono muted" style={{ fontSize: 10 }}>{item.hint}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

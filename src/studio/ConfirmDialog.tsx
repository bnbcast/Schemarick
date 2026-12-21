/* Accessible in-app confirmation dialog (0766): replaces native window.confirm/prompt
 * so destructive and release-gate questions are styled, keyboard-trapped, announced
 * as an alertdialog and return focus to the opener when settled. */
import React, { useRef } from 'react';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { STUDIO_MESSAGES } from './i18n-messages.ts';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  /** Extra context lines (warnings, reasons). Rendered as a list, never as a raw stack trace. */
  detail?: string | readonly string[] | undefined;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  /** Style the confirm button as destructive. */
  danger?: boolean | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  detail,
  confirmLabel = STUDIO_MESSAGES['confirm.confirm'],
  cancelLabel = STUDIO_MESSAGES['confirm.cancel'],
  danger = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogA11y(cardRef, onCancel, open);
  useModalScrollLock(open);
  if (!open) return null;
  const details = detail == null ? [] : Array.isArray(detail) ? detail : [detail as string];
  return (
    <div
      className="confirm-back"
      style={{ position: 'fixed', inset: 0, zIndex: 1400, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onMouseDown={(e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div
        ref={cardRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        tabIndex={-1}
        className="confirm-card"
        style={{ width: 'min(420px, calc(100vw - 24px))', maxHeight: 'calc(100dvh - 32px)', overflow: 'auto', background: 'var(--surface-1, #1c1c1e)', color: 'var(--text-1, #f2f2f7)', border: '1px solid var(--stroke, #3a3a3c)', borderRadius: 10, boxShadow: 'var(--shadow-pop, 0 20px 56px rgba(0,0,0,.42))' }}
      >
        <h3 id="confirm-title" style={{ margin: 0, padding: '14px 16px 4px', fontSize: 14 }}>{title}</h3>
        <div id="confirm-message" style={{ padding: '0 16px 10px', fontSize: 12.5, lineHeight: 1.5 }}>{message}</div>
        {details.length > 0 && (
          <ul style={{ margin: '0 16px 12px', padding: '8px 8px 8px 24px', maxHeight: 180, overflow: 'auto', background: 'var(--surface-2, #2c2c2e)', borderRadius: 6, fontSize: 12 }}>
            {details.map((line, i) => <li key={i} className="mono">{line}</li>)}
          </ul>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '10px 16px', borderTop: '1px solid var(--stroke, #3a3a3c)' }}>
          <button type="button" className="btn btn-sm" onClick={onCancel}>{cancelLabel}</button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onConfirm}
            style={danger ? { background: '#b00020', borderColor: '#b00020', color: '#fff' } : undefined}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

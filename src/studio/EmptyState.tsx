/* Shared empty-state block (0767): every panel that can have "nothing here"
 * renders a title, a next-step hint and an optional action instead of a blank box. */
import React from 'react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  hint: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  icon?: ReactNode;
}

export function EmptyState({ title, hint, actionLabel, onAction, icon }: EmptyStateProps) {
  return (
    <div className="empty-state" role="status">
      {icon ? <div className="empty-state-icon" aria-hidden="true">{icon}</div> : null}
      <div className="empty-state-title">{title}</div>
      <p className="empty-state-hint">{hint}</p>
      {actionLabel && onAction ? <button type="button" className="btn btn-sm" onClick={onAction}>{actionLabel}</button> : null}
    </div>
  );
}

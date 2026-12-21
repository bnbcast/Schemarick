/* Stacked toast host (0769): renders the ToastQueue's items with tone-specific
 * live regions, a dismiss button, and hover/focus pause. Errors use role="alert"
 * so screen readers interrupt; everything else is a polite status. The queue
 * itself lives in ux-resilience.ts so its timing rules stay unit-testable. */
import React from 'react';
import type { ToastItem } from './ux-resilience.ts';
import { STUDIO_MESSAGES } from './i18n-messages.ts';

interface ToastStackProps {
  items: ReadonlyArray<ToastItem>;
  onDismiss: (id: string) => void;
  onPause: () => void;
  onResume: () => void;
}

export function ToastStack({ items, onDismiss, onPause, onResume }: ToastStackProps) {
  if (!items.length) return null;
  return (
    <div
      className="toast-stack"
      data-testid="toast-stack"
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={'toast show toast-' + item.tone + (item.critical ? ' toast-critical' : '')}
          role={item.tone === 'error' ? 'alert' : 'status'}
          aria-live={item.tone === 'error' ? 'assertive' : 'polite'}
          aria-atomic="true"
        >
          <span className="toast-msg">{item.message}</span>
          <button type="button" className="toast-close" aria-label={STUDIO_MESSAGES['toast.dismiss']} onClick={() => onDismiss(item.id)}>×</button>
        </div>
      ))}
    </div>
  );
}

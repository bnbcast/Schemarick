/* React wrappers around the DOM-safe markup helpers (hardening 0556).
 *
 * These components render the same host element the old
 * `dangerouslySetInnerHTML` call sites used, then import the parsed markup as
 * real DOM nodes in a layout effect (before paint). Content is only re-parsed
 * when the markup string actually changes.
 */
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { setHtmlMarkup, setSvgMarkup } from './dom-safe.ts';

interface MarkupProps {
  html: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

/** A <div> whose children are the sanitized nodes parsed from `html`. */
export function HtmlMarkup({ html, ...rest }: MarkupProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (ref.current) setHtmlMarkup(ref.current, html);
  }, [html]);
  return <div ref={ref} {...rest} />;
}

interface CodeMarkupProps {
  html: string;
  /** Optional host ref owned by the caller (kept in sync with the <code> element). */
  hostRef?: { current: HTMLElement | null };
}

/** A <code> element that injects its markup on mount and whenever `html` changes. */
export function CodeMarkup({ html, hostRef }: CodeMarkupProps) {
  const fallbackRef = useRef<HTMLElement | null>(null);
  const ref = hostRef ?? fallbackRef;
  useLayoutEffect(() => {
    if (ref.current) setHtmlMarkup(ref.current, html);
  }, [html, ref]);
  return <code ref={ref} />;
}

interface SvgMarkupProps extends MarkupProps {
  as?: 'g' | 'defs';
  filter?: string;
}

/** A <g> or <defs> whose children are the sanitized SVG nodes parsed from `html`. */
export function SvgMarkup({ html, as = 'g', ...rest }: SvgMarkupProps) {
  const gRef = useRef<SVGGElement | null>(null);
  const defsRef = useRef<SVGDefsElement | null>(null);
  useLayoutEffect(() => {
    const el = as === 'defs' ? defsRef.current : gRef.current;
    if (el) setSvgMarkup(el, html);
  }, [html, as]);
  return as === 'defs' ? <defs ref={defsRef} {...rest} /> : <g ref={gRef} {...rest} />;
}

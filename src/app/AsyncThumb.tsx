/* 0739: render project-card artwork after the first paint.
 * The SVG thumbnail is generated in an idle callback and swapped in when
 * ready; the card never blocks on it. */
import { useEffect, useRef, useState } from 'react';
import { HtmlMarkup } from '../studio/SafeMarkup.tsx';
import { ThumbnailQueue, createIdleScheduler } from '../studio/perf-thumbnails.ts';

const sharedThumbnailQueue = new ThumbnailQueue(createIdleScheduler());

interface AsyncThumbProps {
  /** Stable identity of the artwork; a change re-queues the thumbnail. */
  cacheKey: string;
  generate: () => string;
  className?: string;
  title?: string;
  width?: number;
  height?: number;
}

export function AsyncThumb({ cacheKey, generate, className, title, width = 40, height = 24 }: AsyncThumbProps) {
  const generateRef = useRef(generate);
  generateRef.current = generate;
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    sharedThumbnailQueue.schedule(cacheKey, () => generateRef.current(), (value) => {
      if (alive) setHtml(value);
    });
    return () => {
      alive = false;
    };
  }, [cacheKey]);

  if (html === null) {
    return (
      <span
        className={className}
        aria-hidden="true"
        style={{ display: 'inline-block', width, height, borderRadius: 4, background: 'currentColor', opacity: 0.18 }}
      />
    );
  }
  return <HtmlMarkup html={html} {...(className !== undefined ? { className } : {})} {...(title !== undefined ? { title } : {})} />;
}

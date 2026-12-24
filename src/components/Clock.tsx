import { useEffect, useRef } from 'react';
import { formatTime } from '../lib/format';

/** Current time, written straight to the page so ticking doesn't re-render the app. */
export function Clock({ getTime, playing, className }: { getTime: () => number; playing: boolean; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (el.current) el.current.textContent = formatTime(getTime());
  });

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (el.current) el.current.textContent = formatTime(getTime());
    }, 100);
    return () => window.clearInterval(id);
  }, [playing, getTime]);

  return <span ref={el} className={className} />;
}

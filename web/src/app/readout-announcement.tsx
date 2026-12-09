import { useEffect, useRef, useState } from 'react';

/** A persistent live region that coalesces fast-changing readouts into one announcement per second. */
export function ReadoutAnnouncement({ text }: { text: string }) {
  const latest = useRef(text);
  latest.current = text;
  const [announced, setAnnounced] = useState('');
  const pending = text !== announced;
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setAnnounced(latest.current), 1000);
    return () => window.clearTimeout(timer);
  }, [announced, pending]);
  return <span className="sr-only" aria-live="polite" aria-atomic="true" data-testid="readout-announcement">{announced}</span>;
}


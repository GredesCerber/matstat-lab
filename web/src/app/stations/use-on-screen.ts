import { useEffect, useState, type RefObject } from 'react';

/**
 * #293: whether an element is worth animating: it is in the viewport (IntersectionObserver) and the tab is visible.
 * A figure's loop runs only while this is true, so a figure scrolled away or a hidden tab costs nothing. Before the
 * observer reports, the element counts as on screen; without IntersectionObserver only the tab's visibility counts.
 */
export function useOnScreen(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(true);
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    const el = ref.current;
    const io = el && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => setInView(entries[entries.length - 1].isIntersecting))
      : null;
    if (el && io) io.observe(el);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      io?.disconnect();
    };
  }, [ref]);
  return inView && visible;
}

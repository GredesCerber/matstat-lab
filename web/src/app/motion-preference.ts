import { useSyncExternalStore } from 'react';

const query = '(prefers-reduced-motion: reduce)';
// One list for the page: every chart's glide asks on each render, and matchMedia builds a new list per call.
let media: MediaQueryList | null = null;
const list = () => (media ??= window.matchMedia(query));
function subscribe(onChange: () => void) {
  const m = list();
  m.addEventListener('change', onChange);
  return () => m.removeEventListener('change', onChange);
}
const snapshot = () => list().matches;
export function useStationReducedMotion() {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}

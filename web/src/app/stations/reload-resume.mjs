// The last result survives a reload (#231). A station's run lives in its address (`#station/<id>?seed=…&n=…`), and a
// run is a pure function of its station, parameters and seed, so the address alone reproduces it. What a reload must
// not do is start the station playing again: autoplay would grow a fresh sample and draw new seeds, and the result on
// screen before the reload would be gone. So the station that was open when the page was reloaded opens stopped on the
// run its address holds; a station opened later (a lecture link, the scene, the address bar) plays as before.

/** How the page was loaded: 'navigate', 'reload', 'back_forward', 'prerender', or 'navigate' when the browser cannot tell. */
export function navigationType(perf = globalThis.performance) {
  try {
    const entry = perf?.getEntriesByType?.('navigation')?.[0];
    if (entry && typeof entry.type === 'string') return entry.type;
    if (perf?.navigation?.type === 1) return 'reload';
  } catch {
    /* no timing API: an ordinary navigation */
  }
  return 'navigate';
}

/** The page load as the app saw it when it started: how it was loaded and the address it was loaded at. */
export function readPageLoad(perf = globalThis.performance, loc = globalThis.location) {
  return { type: navigationType(perf), hash: typeof loc?.hash === 'string' ? loc.hash : '' };
}

/**
 * Whether station `id` opens stopped: the page was reloaded at that station's address, and no station has opened since.
 * `stationOf` reads the station id out of an address (route.ts `parseRoute(hash).station`).
 */
export function opensStopped(load, id, opened, stationOf) {
  return !opened && load?.type === 'reload' && typeof id === 'string' && stationOf(load.hash ?? '') === id;
}

// Read once, when this module is first evaluated: app.tsx imports it at start-up, before any station opens.
const load = readPageLoad();
let opened = false;
/** The page load read at start-up. */
export const pageLoad = () => load;
/** Whether station `id`, opening now, is the one the reload was at (see opensStopped). */
export const reloadedAt = (id, stationOf) => opensStopped(load, id, opened, stationOf);
/** A station has opened: later stations play as usual. */
export const markStationOpened = () => {
  opened = true;
};

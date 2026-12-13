/**
 * #290: the preview cache in the browser. One versioned localStorage entry (`statum-lab:previews:v1`) holds at most one
 * snapshot per station; it is parsed once, re-read when another tab changes it, and written only when a run completes
 * (preview-snapshot.mjs `createPreviewWriter`) or a demo arrives. Records that fail the checks on read are dropped,
 * and the next write leaves them out.
 */
import { useSyncExternalStore } from 'react';
import {
  PREVIEW_STORAGE_KEY,
  parsePreviewCache,
  serializePreviewCache,
  storeSnapshot,
  type PreviewCache,
  type PreviewSnapshot,
} from './preview-snapshot.mjs';

let cache: PreviewCache | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load(): PreviewCache {
  if (cache) return cache;
  try {
    cache = parsePreviewCache(window.localStorage.getItem(PREVIEW_STORAGE_KEY));
  } catch {
    cache = {}; // storage blocked: previews live in memory for this visit
  }
  return cache;
}

/** Stores a snapshot for its station (a demo never replaces the user's own run) and tells the cards. */
export function savePreview(snap: PreviewSnapshot) {
  const before = load();
  const next = storeSnapshot(before, snap);
  if (next === before) return;
  cache = next;
  try {
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, serializePreviewCache(next));
  } catch {
    /* storage full or blocked: the snapshot stays in memory */
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', onStorage);
  };
}
function onStorage(e: StorageEvent) {
  if (e.key !== null && e.key !== PREVIEW_STORAGE_KEY) return;
  cache = null;
  emit();
}

/** The snapshot a station's card shows, or undefined; the card re-renders when it changes. */
export function usePreview(stationId: string): PreviewSnapshot | undefined {
  return useSyncExternalStore(subscribe, () => load()[stationId], () => undefined);
}

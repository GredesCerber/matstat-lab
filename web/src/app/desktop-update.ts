// Decision logic for the desktop update prompt (#534).
// Nothing here touches the network or the Tauri runtime, and nothing here imports Tauri code: the web build loads this
// module, while the dialog that talks to the updater (desktop-update.tsx) is a lazy chunk loaded only in the desktop app.

export type Version = readonly [number, number, number];
export type UpdateOffer = 'offer' | 'none';

const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Parses "1.2.3" or "v1.2.3". Returns null for anything else (malformed input is never offered). */
export function parseVersion(text: string): Version | null {
  const match = SEMVER.exec(text);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** -1 when a is older, 0 when equal, 1 when newer; null when either version is malformed. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) return null;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}

/**
 * Tracks the "Later" choice for one app session: a version the user postponed
 * is not offered again until the app restarts.
 */
export interface UpdateSession {
  decide(current: string, latest: string): UpdateOffer;
  postpone(latest: string): void;
}

/** Canonical form, so "1.0.1" and "v1.0.1" are the same release. */
function canonical(version: Version): string {
  return version.join('.');
}

export function createUpdateSession(): UpdateSession {
  const postponed = new Set<string>();
  return {
    decide(current, latest) {
      const order = compareVersions(latest, current);
      if (order !== 1) return 'none';
      const release = parseVersion(latest);
      if (!release) return 'none';
      return postponed.has(canonical(release)) ? 'none' : 'offer';
    },
    postpone(latest) {
      const release = parseVersion(latest);
      if (release) postponed.add(canonical(release));
    },
  };
}

/** True inside the Tauri webview (the desktop app), false in a browser. Tauri injects `__TAURI_INTERNALS__` before any page script. */
export function isDesktopApp(win: unknown = typeof window === 'undefined' ? undefined : window): boolean {
  return typeof win === 'object' && win !== null && (win as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ != null;
}

/** The first `count` non-empty lines of the release notes, with leading markdown marks (#, -, *, >) stripped. */
export function notesPreview(notes: string | undefined, count = 3): string[] {
  if (!notes) return [];
  return notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:#{1,6}|[-*+>])\s+/, '').trim())
    .filter((line) => line.length > 0)
    .slice(0, count);
}

/** Whole percent downloaded, capped at 100; null while the total size is unknown. */
export function downloadPercent(received: number, total: number | undefined): number | null {
  if (!total || total <= 0) return null;
  return Math.min(100, Math.floor((received / total) * 100));
}

// Decision logic for the desktop update prompt (#534).
// The updater itself is not wired yet: it stays off until the captain adds the signing public key.
// Nothing here touches the network or the Tauri runtime; the prompt code calls these functions later.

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

/**
 * The theory companion of a station (#292): the lookup the station view reads.
 * Data: companion-data.ts, generated from docs/research/scientific-companion-map.json.
 * This module has no imports beyond that data, so `node --test` can load it directly (Node strips the types).
 */
import { COMPANION, COMPANION_EXAMPLES, type CompanionEntry, type CompanionExample, type CompanionWhen } from './companion-data.ts';

/** The explanation of a station, or undefined for a station the map does not describe. */
export function companionFor(station: string): CompanionEntry | undefined {
  return Object.hasOwn(COMPANION, station) ? COMPANION[station] : undefined;
}

/** The fixed-input worked examples that name this station. */
export function companionExamples(station: string): CompanionExample[] {
  return COMPANION_EXAMPLES.filter((e) => e.stations.includes(station));
}

/**
 * Whether the primary formula qualifies for the live parameters. A condition on a key the current mode does not
 * have (the parameter is hidden in this view) does not constrain it; an array is an OR of condition objects.
 */
export function formulaApplies(when: CompanionWhen | undefined, params: Record<string, number>): boolean {
  if (!when) return true;
  const options = Array.isArray(when) ? when : [when];
  return options.some((cond) => Object.entries(cond).every(([key, values]) => !(key in params) || values.includes(params[key])));
}

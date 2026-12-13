/**
 * The bold lead-in of each interpretation paragraph of a companion, keyed by the interpretation key the map uses
 * (docs/research/scientific-companion-map.json). Each value is [English, Russian]. The unit test
 * tests/unit/companion.test.mjs checks that every key the map uses has a label here.
 */
export const INTERPRETATION_LABELS: Record<string, [string, string]> = {
  singleRun: ['One run', 'Один прогон'],
  repeatedSampling: ['Repeated sampling', 'Повторные выборки'],
};

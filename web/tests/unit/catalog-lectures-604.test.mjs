// #604: the cards of the Statistics orbit name the lectures that open their stations, as a step's experiment or as its live figure.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { FIGURES, figureParams } from '../../src/app/lectures/figures/specs.mjs';
import { stations } from '../../src/app/stations/catalog.ts';

const folder = new URL('../../src/app/content/lectures/', import.meta.url);
const scripts = readdirSync(folder).filter((f) => /^L\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(new URL(f, folder), 'utf8')));

/** Station id → the lectures that open it. */
const openedBy = {};
for (const { lecture, steps } of scripts) {
  for (const { experiment, figure } of steps) {
    const shown = figure && FIGURES[figure.id].station(figureParams(figure.id, figure.params), figure.beat);
    for (const id of [experiment?.station, shown?.station]) if (id) (openedBy[id] ??= new Set()).add(lecture);
  }
}

test('#604: every card of the Statistics orbit names exactly the lectures that open its station', () => {
  const cards = stations.filter((s) => s.orbit === 'statistics' && !s.hidden);
  assert.deepEqual(cards.map((s) => s.id).sort(), ['confidence', 'estimation', 'fit', 'homogeneity', 'sample', 'testing']);
  for (const card of cards) assert.deepEqual((card.lectures.match(/\d+/g) ?? []).map(Number), [...(openedBy[card.id] ?? [])], card.id);
});

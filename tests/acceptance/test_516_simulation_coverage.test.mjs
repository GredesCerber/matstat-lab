import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// #516 AC1: every distinct public simulation (visible station and lecture figure) is mapped to an existing visual
// model or to a focused crew delivery task. The map is the "Coverage map (#516)" table of the inventory.
const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

const catalog = read('web/src/app/stations/catalog.ts');
const visibleStations = catalog
  .split('\n')
  .filter((line) => /^\s*\{ kind: '(kernel|legacy)', id: '/.test(line) && !/hidden: true/.test(line))
  .map((line) => /id: '([a-z0-9-]+)'/.exec(line)[1]);

const { FIGURES } = await import(new URL('web/src/app/lectures/figures/specs.mjs', root));

const inventory = read('docs/research/live-simulation-inventory.md');
const section = inventory.slice(inventory.indexOf('## Coverage map (#516)'));
const mapRows = section
  .slice(0, section.indexOf('\n\n', section.indexOf('| --- |')))
  .split('\n')
  .filter((line) => line.startsWith('| ') && !line.startsWith('| ---') && !line.startsWith('| Simulation'))
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));

test('the catalogue still has the 23 public stations the inventory describes', () => {
  assert.equal(visibleStations.length, 23, visibleStations.join(', '));
});

test('every public station has at least one row in the coverage map', () => {
  assert.ok(section.startsWith('## Coverage map (#516)'), 'coverage map section is missing');
  for (const id of visibleStations) {
    assert.ok(mapRows.some(([sim]) => sim.startsWith(`\`${id}\``)), `station ${id} is not in the coverage map`);
  }
});

test('every row maps to an existing model or to a filed delivery task with a reference link', () => {
  assert.ok(mapRows.length > 0);
  for (const [sim, model] of mapRows) {
    const task = /^\[#(\d+)\] \S/.exec(model);
    assert.ok(model.startsWith('Existing:') || task, `${sim}: "${model}" is neither an existing model nor a task`);
    if (task) assert.match(inventory, new RegExp(`^\\[#${task[1]}\\]: https://github\\.com/GredesCerber/matstat-lab/issues/${task[1]}$`, 'm'));
  }
});

test('every lecture figure is listed in the inventory with the station it expands into', () => {
  const figures = Object.keys(FIGURES);
  assert.equal(figures.length, 10);
  assert.ok(mapRows.some(([sim, model]) => /lecture figures/i.test(sim) && model.startsWith('Existing:')));
  for (const id of figures) assert.match(inventory, new RegExp(`^\\| \`${id}\` \\|.*#station/`, 'm'), `figure ${id}`);
});

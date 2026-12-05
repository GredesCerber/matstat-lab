import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { miniatureMarks, MINIATURE_BOX, MINIATURE_IDS } from '../../src/app/stations/miniature-math.mjs';

// #289: every lecture station shown on an orbit has a mathematical miniature on its card. The stations are read from
// the catalogue source: its TypeScript imports do not load under node --test.
const catalog = readFileSync(new URL('../../src/app/stations/catalog.ts', import.meta.url), 'utf8');
const shown = [...catalog.matchAll(/\{ kind: 'kernel', id: '([\w-]+)'[^\n]*/g)]
  .filter(([line]) => !/hidden: true/.test(line))
  .map(([, id]) => id);

test('#289: every kernel station on an orbit has a miniature', () => {
  assert.ok(shown.length >= 20, `found ${shown.length} stations in the catalogue`);
  for (const id of shown) assert.ok(MINIATURE_IDS.includes(id), `${id} has no miniature`);
});

test('#289: miniatures are finite paths inside their box', () => {
  for (const id of MINIATURE_IDS) {
    const marks = miniatureMarks(id);
    assert.ok(marks && marks.length > 0, id);
    for (const { d } of marks) {
      assert.match(d, /^M/, `${id}: ${d.slice(0, 20)}`);
      assert.ok(d.match(/-?\d+(\.\d+)?/g).map(Number).every(Number.isFinite), id);
      // absolute points (M, L) stay inside the box, with a margin for stroke caps
      for (const [, x, y] of d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
        assert.ok(+x >= -1 && +x <= MINIATURE_BOX.width + 1, `${id}: x ${x}`);
        assert.ok(+y >= -1 && +y <= MINIATURE_BOX.height + 1, `${id}: y ${y}`);
      }
    }
  }
});

test('#289: a miniature is the same on every visit (fixed seeds, no Math.random)', () => {
  for (const id of MINIATURE_IDS) assert.deepEqual(miniatureMarks(id), miniatureMarks(id), id);
  assert.doesNotMatch(readFileSync(new URL('../../src/app/stations/miniature-math.mjs', import.meta.url), 'utf8'), /Math\.random/);
  assert.equal(miniatureMarks('no-such-station'), null);
});

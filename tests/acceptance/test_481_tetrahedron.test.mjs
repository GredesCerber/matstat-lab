import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from '../../web/src/app/kernels/lecture-conditional-bayes/kernel.mjs';

test('each reported final face is the same trial included in every event count', () => {
  const fixtures = [
    [6, 'A', [36, 18, 21, 25]], [2, 'B', [27, 22, 24, 27]],
    [4, 'C', [21, 27, 28, 24]], [1, 'ABC', [28, 18, 26, 28]],
  ];
  for (const [seed, face, [a, b, c, abc]] of fixtures) {
    const output = run({ view: 2, model: 1, n: 100 }, { seed, station: 'bayes' });
    assert.deepEqual(output.tetrahedron, { face, trial: 100, total: 100 });
    assert.deepEqual(output.tetrahedron, run({ view: 2, model: 1, n: 100 }, { seed, station: 'bayes' }).tetrahedron);
    const counts = Object.fromEntries(output.readouts.map((r) => [r.key, r.count]));
    assert.deepEqual(['pA', 'pB', 'pC', 'pAB', 'pAC', 'pBC', 'pABC'].map((k) => counts[k]),
      [a + abc, b + abc, c + abc, abc, abc, abc, abc]);
    assert.equal(output.readouts.find((r) => r.key === 'pABC').theory, 1 / 4);
  }
});

test('the other model does not produce a Bernstein tetrahedron', () => {
  assert.equal(run({ view: 2, model: 2, n: 100 }, { seed: 1 }).tetrahedron, undefined);
  assert.equal(run({ view: 1, model: 1, n: 100 }, { seed: 1 }).tetrahedron, undefined);
});

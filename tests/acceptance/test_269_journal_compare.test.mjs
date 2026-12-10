import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRuns, newestFirst } from '../../web/src/app/stations/journal-compare.mjs';
const run = (id, seed, station = 'distribution') => ({ id, station, seed, kernelVersion: 'distribution-v1', params: { n: 100, law: 0 }, summary: {}, savedAt: `2026-01-0${seed}T00:00:00Z`, note: id });
test('journal lists newest first', () => assert.deepEqual(newestFirst([run('a', 1), run('b', 2)]).map(x => x.id), ['b', 'a']));
test('replayed explorer runs share exact histogram edges and expose theory and differences', () => {
 const c = compareRuns(run('a', 1), run('b', 2));
 assert.deepEqual(c.a.edges, c.b.edges); assert.equal(c.a.counts.reduce((a,b)=>a+b,0), 100); assert.equal(c.b.counts.reduce((a,b)=>a+b,0), 100);
 assert.ok(c.rows.some(r => r.theory != null && r.difference != null));
});
test('different stations cannot be compared', () => assert.throws(() => compareRuns(run('a', 1), run('b', 2, 'clt')), /station/i));
test('unknown historic kernel versions are not silently replayed', () => assert.throws(() => compareRuns({...run('a', 1), kernelVersion:'old'}, run('b', 2)), /historical/i));
test('equal timestamps retain newest insertion first', () => { const a=run('a',1), b={...run('b',2), savedAt:a.savedAt}; assert.deepEqual(newestFirst([a,b]).map(r=>r.id),['b','a']); });

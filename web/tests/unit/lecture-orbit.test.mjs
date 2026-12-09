// #390: a lecture opened directly shows the orbit that lists it, not the stored or default orbit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orbitOfLecture, orbits } from '../../src/app/stations/catalog.ts';

test('lecture 1 belongs to I Probability, lecture 11 to IV Statistics', () => {
  assert.equal(orbitOfLecture(1), 'probability');
  assert.equal(orbitOfLecture(11), 'statistics');
});

test('every lecture 1-12 maps to an orbit whose label lists it', () => {
  for (let n = 1; n <= 12; n++) {
    const id = orbitOfLecture(n);
    assert.ok(id, `lecture ${n} has an orbit`);
    const orbit = orbits.find((o) => o.id === id);
    // The label reads "L1–L3" (English) or "Лекции 1–3" (Russian): the first and last lecture of the orbit.
    const [, first, last] = orbit.lectures.match(/(\d+)\D+(\d+)/);
    assert.ok(n >= Number(first) && n <= Number(last), `lecture ${n} inside ${orbit.lectures}`);
  }
});

test('lecture 6 is listed by two orbits: the preferred one is kept, otherwise the first one', () => {
  assert.equal(orbitOfLecture(6), 'variables');
  assert.equal(orbitOfLecture(6, 'limits'), 'limits');
  assert.equal(orbitOfLecture(6, 'statistics'), 'variables');
});

test('a lecture the preferred orbit already lists keeps that orbit', () => {
  assert.equal(orbitOfLecture(2, 'probability'), 'probability');
  assert.equal(orbitOfLecture(2, 'statistics'), 'probability');
});

test('lectures outside the course have no orbit', () => {
  assert.equal(orbitOfLecture(0), null);
  assert.equal(orbitOfLecture(13), null);
});

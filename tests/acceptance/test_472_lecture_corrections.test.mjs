import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalCdf } from '../../web/src/app/kernels/lecture-special-functions/special.mjs';
import { run as urn } from '../../web/src/app/kernels/lecture-combinatorics/kernel.mjs';

const root = new URL('../../web/src/app/content/', import.meta.url);
const json = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const lecture = n => json(`lectures/L${n}.json`);
const ru = n => json(`i18n/ru/lectures/L${n}.json`);

test('L08 revised English source resolves its Russian translation', () => {
  const idea = lecture('08').steps.find(s => s.idea.includes('The more skewed the term')).idea;
  assert.ok(!idea.includes('The skewer the term'));
  assert.match(ru('08')[idea], /Чем асимметричнее/);
});

test('L03 identifies rounded textbook z-scores and precise station approximations', () => {
  const step = lecture('03').steps.find(s => s.title === 'Around the most probable number');
  assert.match(step.notes, /rounded z-scores/i);
  assert.match(step.notes, /full.precision/i);
  for (const value of ['0.8444', '0.8638', '0.8448', '0.8644']) assert.ok(step.notes.includes(value));
  assert.ok(ru('03')[step.notes]);
  const approx = z => (2 * normalCdf(z) - 1).toFixed(4);
  assert.equal(approx(1.42), '0.8444');
  assert.equal(approx(1.49), '0.8638');
  assert.equal(approx(10 / Math.sqrt(49.5)), '0.8448');
  assert.equal(approx(10.5 / Math.sqrt(49.5)), '0.8644');
});

test('L11 uses original observations and rounds the interval only at the end', () => {
  const values = [0,1,2,3,3,3,3,3,4,4,5,7,8,9,12];
  const mean = values.reduce((a,b) => a+b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a,b) => a + (b-mean)**2, 0) / (values.length-1));
  const half = 2.145 * sd / Math.sqrt(values.length);
  assert.equal((mean-half).toFixed(2), '2.68');
  assert.equal((mean+half).toFixed(2), '6.25');
  const notes = lecture('11').steps.at(-1).notes;
  assert.match(notes, /2\.68 < a < 6\.25/);
  assert.match(notes, /full.precision/i);
  assert.ok(ru('11')[notes]);
});

test('Russian decimal formatting retains valid source keys and urn witness', () => {
  const r1 = ru('01');
  const key = Object.keys(r1).find(k => k.includes('frequency 0.3405'));
  assert.match(r1[key], /0,3405/);
  const same = urn({ view: 1, scheme: 3, n: 3, k: 2, R: 2000 }, { seed: 101 }).readouts.find(r => r.key === 'same');
  assert.equal(same.observed, 0.3405);
  for (const [key, value] of [['a coin with $p = 0.3$', '0{,}3'], ['a rare coin, $p = 0.05$', '0{,}05'], ['a rare coin, $p = 0.02$', '0{,}02']]) assert.ok(ru('08')[key].includes(value));
  for (const value of ['0.80', '0.99']) assert.ok(ru('11')[`$\\gamma = ${value}$`].includes(value.replace('.', '{,}')));
});

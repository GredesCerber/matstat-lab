// #391: the notes drawer is reference text, so its header label and its text must say so.
// The label is "About the lab" (EN) / "О лаборатории" (RU); the text defines F(x) and n - 1 and names only
// elements that the lab really shows.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const shell = readFileSync(fileURLToPath(new URL('../../src/app/lab-shell.tsx', import.meta.url)), 'utf8');
const app = readFileSync(fileURLToPath(new URL('../../src/app/app.tsx', import.meta.url)), 'utf8');

test('the header label and drawer title name what the panel is (EN and RU)', () => {
  assert.ok(shell.includes("t('About the lab', 'О лаборатории')"), 'header link label');
  assert.ok(app.includes("t('About the lab', 'О лаборатории')"), 'drawer title');
  assert.ok(!shell.includes("t('Lab notes', 'Заметки')"), 'old "Lab notes" label is gone from the header');
  assert.ok(!app.includes("t('Lab notes', 'Заметки')"), 'old "Lab notes" title is gone from the drawer');
});

test('the text names no element that is absent from the screen', () => {
  for (const phrase of ['ASCII satellites', 'yellow cross-section', 'inspected draw', 'draw readout']) {
    assert.ok(!shell.includes(phrase), `phrase still present: ${phrase}`);
  }
});

test('F(x) and n - 1 are each defined in one short sentence (EN and RU)', () => {
  assert.match(shell, /distribution function[^']*probability[^']*at most x/, 'EN F(x) definition');
  assert.match(shell, /number of observations minus one/, 'EN n - 1 definition');
  assert.match(shell, /функци\S* распределения[^']*не больше x/, 'RU F(x) definition');
  assert.match(shell, /число наблюдений без единицы|число наблюдений минус один/, 'RU n - 1 definition');
});

test('the drawer has a Russian text for every English paragraph of the panel', () => {
  const pairs = [...shell.matchAll(/t\(\s*'([^']*)',\s*'([^']*)',?\s*\)/g)];
  assert.ok(pairs.length >= 6, `expected several bilingual strings, found ${pairs.length}`);
  for (const [, en, ru] of pairs) {
    assert.notEqual(en, ru, `Russian text equals English: ${en}`);
    assert.match(ru, /[А-Яа-яЁё]/, `no Cyrillic in: ${ru}`);
  }
});

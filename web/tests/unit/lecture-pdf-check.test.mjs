import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Lectures 4-12 were compared with their PDFs (docs/research/lecture-pdf-check.md).
const script = (n) => JSON.parse(readFileSync(new URL(`../../src/app/content/lectures/L${String(n).padStart(2, '0')}.json`, import.meta.url), 'utf8'));
const russian = (n) => JSON.parse(readFileSync(new URL(`../../src/app/content/i18n/ru/lectures/L${String(n).padStart(2, '0')}.json`, import.meta.url), 'utf8'));
const step = (n, i) => script(n).steps[i - 1];

test('only lecture 6, which covers a part of its PDF, is a draft', () => {
  const drafts = Array.from({ length: 12 }, (_, i) => i + 1).filter((n) => script(n).status !== 'ready');
  assert.deepEqual(drafts, [6]);
});

test('the results added from the PDFs are stated in both languages', () => {
  const stated = [
    [4, 1, 'definition', 'probability space', 'вероятностным пространством'],
    [5, 2, 'details', 'The Poisson law', 'Закон Пуассона'],
    [5, 3, 'details', 'Normal law', 'Нормальный закон'],
    [7, 3, 'definition', 'Theorem (Markov)', 'Теорема (Маркова)'],
    [10, 7, 'definition', 'Theorem (Kolmogorov)', 'Теорема (Колмогорова)'],
    [11, 8, 'definition', '$n - 1$ degrees of freedom', '$n - 1$ степенями свободы'],
    [12, 4, 'details', '$k = n - 1$ degrees of freedom', '$k = n - 1$ степенями свободы'],
    [12, 8, 'details', 'Goodness of fit', 'Критерии согласия'],
  ];
  for (const [lecture, i, layer, en, ru] of stated) {
    const text = step(lecture, i).layers[layer];
    assert.ok(text.includes(en), `L${lecture} step ${i}: ${en}`);
    assert.ok(russian(lecture)[text]?.includes(ru), `L${lecture} step ${i}: ${ru}`);
  }
});

test('the numbers printed in the changed examples follow from the printed operands', () => {
  // L11 step 1: the sample variance uses the exact mean 67/15.
  assert.equal((445 / 15 - (67 / 15) ** 2).toFixed(2), '9.72');
  assert.ok(step(11, 1).example.includes('\\left(\\dfrac{67}{15}\\right)^2 \\approx 9.72'));
  // L11 step 7 and L12 step 2: z from the rounded values on the page.
  assert.equal((0.0733 / 0.0318).toFixed(2), '2.31');
  assert.ok(step(11, 7).example.includes('\\dfrac{0.0733}{0.0318} \\approx 2.31'));
  assert.equal(((0.2233 - 0.2) / Math.sqrt((0.2 * 0.8) / 300)).toFixed(2), '1.01');
  assert.ok(step(12, 2).example.includes('\\dfrac{0.2233 - 0.2}{\\sqrt{0.2 \\cdot 0.8/300}} \\approx 1.01'));
  // L10 step 7: 1 - K(0.9) with Kolmogorov's function K.
  let K = 1;
  for (let k = 1; k <= 50; k += 1) K += 2 * (-1) ** k * Math.exp(-2 * k * k * 0.81);
  assert.equal((1 - K).toFixed(2), '0.39');
  assert.ok(step(10, 7).layers.definition.includes('1 - K(0.9) \\approx 0.39'));
});

test('lecture 8 problem 4: the Poisson sum tends to one half', () => {
  const sum = (n) => {
    let total = 0;
    for (let k = 0, log = -n; k <= n; k += 1, log += Math.log(n / k)) total += Math.exp(log);
    return total;
  };
  assert.ok(Math.abs(sum(10000) - 0.5) < 0.004 && sum(10000) < sum(100));
  assert.ok(step(8, 9).example.includes('4. Prove that'));
  assert.ok(step(8, 9).notes.includes(' 4: '));
});

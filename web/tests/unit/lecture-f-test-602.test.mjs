// #602: the F-test rule of lecture 12, step "Comparing variances", agrees with the Testing station. The ratio has the
// F law only in a fixed order; larger over smaller goes with α/2, and with α its type I error is 2α.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fPower } from '../../src/app/kernels/lecture-hypothesis-tests/kernel.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../src/app/content/${p}`, import.meta.url), 'utf8'));
const step = read('lectures/L12.json').steps.find((s) => s.title === 'Comparing variances');
const russian = read('i18n/ru/lectures/L12.json')[step.idea];

test('#602: the variance-ratio rule states the order of the ratio, α for one side and α/2 for two sides', () => {
  assert.ok(russian, 'the step has its Russian text');
  for (const [name, text, oneSided, twoSided] of [['EN', step.idea, 'One-sided', 'Two-sided'], ['RU', russian, 'Односторонняя', 'Двусторонняя']]) {
    const [theorem, rules] = text.split(oneSided);
    assert.ok(rules, `${name}: the one-sided rule is given`);
    assert.ok(theorem.includes('$s_1^2 / s_2^2$'), `${name}: the theorem is about s₁²/s₂² in this order`);
    assert.doesNotMatch(theorem, /larger over the smaller|большей к меньшей/, `${name}: not about the larger over the smaller`);
    const [one, two] = rules.split(twoSided);
    assert.ok(one.includes('F_{\\mathrm{cr}}(\\alpha; k_1, k_2)'), `${name}: one-sided uses α`);
    assert.ok(two?.includes('F_{\\mathrm{cr}}(\\alpha/2)'), `${name}: two-sided uses α/2`);
  }
});

test('#602: the station kernel gives these rules the size α, and larger over smaller with α the size 2α', () => {
  for (const alpha of [0.05, 0.01]) {
    for (const tail of ['right', 'two']) assert.ok(Math.abs(fPower(1, 12, 9, alpha, tail) - alpha) < 1e-6, `${tail}, α = ${alpha}`);
    assert.ok(Math.abs(fPower(1, 12, 9, alpha, 'right', { lectureRule: true }) - 2 * alpha) < 1e-6, `larger over smaller, α = ${alpha}`);
  }
});

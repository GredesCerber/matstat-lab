// #379: lecture text marks key terms with `**bold**` (and `*italic*`). Both lecture renderers show them as
// emphasis, never as literal asterisks. The renderers call splitEmphasis for every plain piece of text.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mathToPlain, splitEmphasis, splitMath } from '../../src/app/math-text.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('splitEmphasis turns **bold** into strong parts and keeps the rest as text', () => {
  assert.deepEqual(splitEmphasis('plain'), [{ kind: 'text', value: 'plain' }]);
  assert.deepEqual(splitEmphasis('a **trial** is a set'), [
    { kind: 'text', value: 'a ' }, { kind: 'strong', value: 'trial' }, { kind: 'text', value: ' is a set' },
  ]);
  assert.deepEqual(splitEmphasis('**испытание** — это **событие**'), [
    { kind: 'strong', value: 'испытание' }, { kind: 'text', value: ' — это ' }, { kind: 'strong', value: 'событие' },
  ]);
});

test('splitEmphasis reads *italic* and leaves unmatched or spaced asterisks alone', () => {
  assert.deepEqual(splitEmphasis('Latin *combinare*, to join'), [
    { kind: 'text', value: 'Latin ' }, { kind: 'em', value: 'combinare' }, { kind: 'text', value: ', to join' },
  ]);
  assert.deepEqual(splitEmphasis('a lone ** star'), [{ kind: 'text', value: 'a lone ** star' }]);
  assert.deepEqual(splitEmphasis('2 * 3 * 4'), [{ kind: 'text', value: '2 * 3 * 4' }]);
});

test('splitEmphasis keeps the words of a bold term intact across lines', () => {
  assert.deepEqual(splitEmphasis('**Классическое\nопределение**'), [{ kind: 'strong', value: 'Классическое\nопределение' }]);
});

test('mathToPlain removes emphasis markers from aria labels and titles', () => {
  assert.equal(mathToPlain('**Probability** is $\\lambda$ for *n*'), 'Probability is λ for n');
  assert.equal(mathToPlain('no markers'), 'no markers');
});

// Every lecture script (English and Russian) that reaches the renderers: no bold or italic marker may survive as a
// literal asterisk in the text. TeX (formulas, live-figure lines) is typeset by KaTeX and is not checked here.
const TEX_KEYS = new Set(['formula', 'live', 'tex', 'label-tex']);
function textsOf(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((x) => textsOf(x, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) if (!TEX_KEYS.has(k)) textsOf(v, out);
  }
  return out;
}
const scripts = [
  ...readdirSync(root + 'src/app/content/lectures').filter((f) => /^L\d+\.json$/.test(f)).map((f) => 'src/app/content/lectures/' + f),
  ...readdirSync(root + 'src/app/content/i18n/ru/lectures').filter((f) => /^L\d+\.json$/.test(f)).map((f) => 'src/app/content/i18n/ru/lectures/' + f),
];

test('no lecture script text leaves a literal asterisk after emphasis is rendered', () => {
  let bold = 0;
  for (const file of scripts) {
    const texts = textsOf(JSON.parse(readFileSync(root + file, 'utf8')));
    for (const s of texts) {
      if (!s.includes('*')) continue;
      bold += (s.match(/\*\*[^*]+\*\*/g) ?? []).length;
      for (const part of splitMath(s)) {
        if (part.math) continue;
        for (const p of splitEmphasis(part.value)) {
          assert.ok(!p.value.includes('*'), `${file}: literal asterisk in "${p.value.slice(0, 60)}"`);
        }
      }
    }
  }
  assert.ok(bold > 100, `expected the bold terms of the lectures, found ${bold}`);
});

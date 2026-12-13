// #293: number formatters are built once and reused (src/app/number-format.mjs), and the app formats numbers only
// through them: `toLocaleString(locale, options)` builds a new Intl.NumberFormat on every call, on every glide step.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MAX_FORMATTERS, cachedFormatters, formatNumber, numberFormat } from '../../src/app/number-format.mjs';

test('a formatter is built once per locale and options, then reused', () => {
  const a = numberFormat('en-US', { maximumSignificantDigits: 5 });
  const b = numberFormat('en-US', { maximumSignificantDigits: 5 });
  assert.equal(a, b);
  assert.notEqual(numberFormat('ru-RU', { maximumSignificantDigits: 5 }), a);
  assert.notEqual(numberFormat('en-US', { maximumSignificantDigits: 4 }), a);
  assert.equal(numberFormat('en-US'), numberFormat('en-US'));
  assert.notEqual(numberFormat('en-US'), numberFormat('en-US', {}));
});

test('the text is exactly what toLocaleString gives, for both languages and every option the app uses', () => {
  const values = [0, -0, 1, -1, 0.5, -0.125, 3.14159265, 1234567.891, -98765.4321, 1e-7, 2.5e12, 4294967295, NaN, Infinity, -Infinity];
  const options = [
    undefined,
    { maximumFractionDigits: 6 },
    { maximumSignificantDigits: 5 },
    { maximumSignificantDigits: 4, useGrouping: false },
    { maximumSignificantDigits: 2, useGrouping: false },
    ...[0, 1, 2, 3, 6].flatMap((d) => [true, false].map((g) => ({ minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: g }))),
  ];
  for (const locale of ['en-US', 'ru-RU']) {
    for (const o of options) {
      for (const v of values) assert.equal(formatNumber(v, locale, o), v.toLocaleString(locale, o), `${v} in ${locale} with ${JSON.stringify(o)}`);
    }
  }
});

test('the cache is bounded', () => {
  for (let digits = 0; digits <= 20; digits += 1) {
    for (const locale of ['en-US', 'ru-RU', 'de-DE', 'fr-FR']) numberFormat(locale, { maximumFractionDigits: digits });
  }
  assert.ok(cachedFormatters() <= MAX_FORMATTERS, `${cachedFormatters()} formatters cached`);
  assert.equal(formatNumber(1.5, 'en-US', { maximumFractionDigits: 1 }), '1.5', 'a formatter still works after the cache was cleared');
});

test('the app formats numbers only through the reused formatters', () => {
  const app = fileURLToPath(new URL('../../src/app/', import.meta.url));
  const offenders = [];
  const visit = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) visit(path);
      else if (/\.(tsx?|mjs)$/.test(name) && !/\.test\./.test(name) && name !== 'number-format.mjs') {
        readFileSync(path, 'utf8').split('\n').forEach((line, i) => {
          if (/\.toLocaleString\(|new Intl\.NumberFormat\(/.test(line)) offenders.push(`${path.slice(app.length)}:${i + 1}`);
        });
      }
    }
  };
  visit(app);
  assert.deepEqual(offenders, [], 'use formatNumber from src/app/number-format.mjs');
});

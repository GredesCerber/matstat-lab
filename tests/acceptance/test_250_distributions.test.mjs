// Crew acceptance runner imports the focused suite so `crew check` executes T8 criteria.
import '../../web/tests/unit/statistics/distributions.test.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('#250 bundled web fixtures preserve the independent research reference values', () => {
  const reference = JSON.parse(readFileSync(new URL('../../docs/research/study-reference-fixtures.json', import.meta.url), 'utf8'));
  const bundled = JSON.parse(readFileSync(new URL('../../web/tests/unit/statistics/fixtures/distributions.json', import.meta.url), 'utf8'));
  assert.deepEqual(bundled.distributions, reference.distributions);
});

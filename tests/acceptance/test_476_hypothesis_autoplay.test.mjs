import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const spec = read('web/tests/e2e/hypothesis-testing.spec.mjs');
const config = read('web/playwright.config.ts');

/** The source of the first test whose title matches `title`, up to the next top-level test. */
const body = (title) => {
  const start = spec.indexOf(title);
  assert.ok(start >= 0, `missing test: ${title}`);
  const next = spec.indexOf('\ntest(', start);
  return spec.slice(start, next < 0 ? undefined : next);
};

test('the autoplay assertion no longer accepts only draws 2 to 9', () => {
  assert.ok(!spec.includes('draw [2-9]'), 'the single-digit draw pattern is gone');
});

test('the autoplay assertion parses the draw number and accepts any value above 1', () => {
  const live = body('tests repeated samples live');
  assert.match(spec, /draw \(\\d\+\)/, 'the draw number is parsed from the status text');
  assert.match(live, /expect\.poll\(\(\) => drawOf\(dock\)[^)]*\)\.toBeGreaterThan\(1\)/);
  assert.doesNotMatch(live, /\.click\(/, 'autoplay is never started by a click');
});

test('a pause and resume test proves the counter holds still and then advances', () => {
  const pause = body('pausing the autoplay freezes the draw counter');
  assert.match(pause, /Stop the experiment/);
  assert.match(pause, /Play the experiment/);
  assert.match(pause, /toBe\(frozen\)/);
  assert.match(pause, /toBeGreaterThan\(frozen\)/);
});

test('the spec does not skip, retry or stretch timeouts', () => {
  assert.doesNotMatch(spec, /test\.(skip|fixme|slow)\b|\.skip\(|test\.setTimeout|test\.describe\.configure|retries/);
  const windows = [...spec.matchAll(/timeout: (\d[\d_]*)/g)].map((m) => Number(m[1].replace(/_/g, '')));
  assert.ok(windows.length > 0 && Math.max(...windows) <= 20000, 'no wait is longer than 20 s');
});

test('the Playwright config sets neither retries nor workers', () => {
  assert.doesNotMatch(config, /^\s*retries\s*:/m);
  assert.doesNotMatch(config, /^\s*workers\s*:/m);
});

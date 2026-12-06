import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Every kernel station uses the instrument layout, so the layout must not be limited to one station id.
const source = readFileSync(fileURLToPath(new URL('../../src/app/stations/kernel-station.tsx', import.meta.url)), 'utf8');

test('instrument layout is not restricted to the distribution station', () => {
  assert.equal(source.includes("new Set(['distribution'])"), false);
  assert.equal(source.includes('INSTRUMENT'), false);
});

test('kernel stations always take the instrument layout', () => {
  assert.match(source, /const instrument = true;/);
});

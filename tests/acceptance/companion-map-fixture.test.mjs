// #292: web/tests/fixtures holds a copy of the companion map, because web/ must not import outside itself.
// This test keeps that copy identical to the source in docs/research.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../../docs/research/scientific-companion-map.json', import.meta.url));
const copy = fileURLToPath(new URL('../../web/tests/fixtures/scientific-companion-map.json', import.meta.url));

test('the web test fixture is a byte-identical copy of the companion map in docs/research', () => {
  assert.equal(readFileSync(copy, 'utf8'), readFileSync(source, 'utf8'));
});

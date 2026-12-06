import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

// The acceptance runner imports this focused suite so sampler replay criteria are exercised by crew check.
import '../../web/tests/unit/simulation/sampler-replay.test.mjs';

// Keep the historical v1 pin here as an independent acceptance contract. If a future sampler
// changes, it must append a new version entry rather than rewriting the original vectors.
const ORIGINAL_V1 = 'fixture-mix32-inverse-cdf-v1';
const ORIGINAL_V1_SHA256 = 'cff28fe55b19e29d0e1630eabafe05f443dc970cea04f9461167d67c5db41860';

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

test('acceptance keeps the original v1 sampler vectors frozen across future fixture edits', async () => {
  const fixtureUrl = new URL('../../web/tests/unit/simulation/fixtures/sampler-versions.json', import.meta.url);
  const registry = JSON.parse(await readFile(fixtureUrl, 'utf8'));
  const original = registry.versions[ORIGINAL_V1];
  assert.ok(original, `version registry retains ${ORIGINAL_V1}`);
  const digest = createHash('sha256').update(canonicalJson(original)).digest('hex');
  assert.equal(digest, ORIGINAL_V1_SHA256, 'historical v1 vectors are pinned independently of unit assertions');
});

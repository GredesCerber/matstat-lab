import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { create, SAMPLER_VERSION } from '../../../src/functional/statistics/distributions.mjs';

const registry = JSON.parse(await readFile(new URL('./fixtures/sampler-versions.json', import.meta.url), 'utf8'));
const ORIGINAL_V1 = 'fixture-mix32-inverse-cdf-v1';
const ORIGINAL_V1_SHA256 = 'cff28fe55b19e29d0e1630eabafe05f443dc970cea04f9461167d67c5db41860';

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
const sha256 = (value) => createHash('sha256').update(canonicalJson(value)).digest('hex');

function sampleInChunks(distribution, seed, size, chunkSize) {
  const output = new Float64Array(size);
  for (let startIndex = 0; startIndex < size; startIndex += chunkSize) {
    const length = Math.min(chunkSize, size - startIndex);
    output.set(distribution.sampleMany(seed, length, { startIndex }), startIndex);
  }
  return output;
}

test('seed 7 sample prefixes match stored vectors and continue exactly from n=20 to n=2000 for all families', () => {
  assert.equal(registry.currentVersion, SAMPLER_VERSION);
  const entry = registry.versions[SAMPLER_VERSION];
  assert.ok(entry, `registry contains sampler ${SAMPLER_VERSION}`);
  assert.equal(entry.samplerVersion, SAMPLER_VERSION);
  assert.equal(entry.seed, 7);
  for (const [family, { parameters, first20 }] of Object.entries(entry.cases)) {
    const distribution = create(family, parameters);
    const short = distribution.sampleMany(7, 20);
    const long = distribution.sampleMany(7, 2_000);
    assert.deepEqual(Array.from(short), first20, `${family} golden first 20`);
    assert.deepEqual(Array.from(long.slice(0, 20)), Array.from(short), `${family} n=20 is a prefix of n=2000`);
  }
  assert.deepEqual(Object.keys(entry.cases).sort(), ['bernoulli', 'binomial', 'exponential', 'normal', 'poisson', 'uniform']);
});

test('chunk sizes 1, 64 and 4096 concatenate to the identical indexed sequence', () => {
  const entry = registry.versions[SAMPLER_VERSION];
  for (const [family, { parameters }] of Object.entries(entry.cases)) {
    const distribution = create(family, parameters);
    const direct = distribution.sampleMany(7, 8_192);
    for (const chunkSize of [1, 64, 4_096]) {
      assert.deepEqual(sampleInChunks(distribution, 7, 8_192, chunkSize), direct, `${family}, chunks ${chunkSize}`);
    }
  }
});

test('sampler version changes require a new registry entry while the v1 vectors stay pinned', () => {
  assert.equal(sha256(registry.versions[ORIGINAL_V1]), ORIGINAL_V1_SHA256, 'the original v1 registry entry is immutable');
  assert.ok(registry.versions[SAMPLER_VERSION], `current sampler ${SAMPLER_VERSION} has a versioned vector entry`);
});

test('uint32 seed and final-index boundaries replay, including degenerate distributions', () => {
  const normal = create('normal', { mu: 0, sigma: 1 });
  for (const seed of [0, 0xffff_ffff]) {
    const last = normal.sample(seed, 0xffff_ffff);
    assert.equal(normal.sampleMany(seed, 1, { startIndex: 0xffff_ffff })[0], last);
    assert.throws(() => normal.sampleMany(seed, 2, { startIndex: 0xffff_ffff }), { code: 'INVALID_INDEX' });
  }
  for (const [family, parameters, point] of [
    ['bernoulli', { p: 0 }, 0],
    ['bernoulli', { p: 1 }, 1],
    ['binomial', { n: 0, p: 0.4 }, 0],
    ['poisson', { rate: 0 }, 0],
  ]) assert.deepEqual(create(family, parameters).sampleMany(7, 12), new Float64Array(12).fill(point));
});

test('the stored v1 checksum is a literal pinned contract, not a hash rewritten from current vectors', () => {
  assert.match(ORIGINAL_V1_SHA256, /^[a-f0-9]{64}$/);
  assert.equal(registry.versions[ORIGINAL_V1].samplerVersion, ORIGINAL_V1);
});

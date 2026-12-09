import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const slugs = ['bernoulli-jacob', 'lyapunov', 'fisher'];

test('#347: the lecture pilot ships a local archival WebP for each scientist', () => {
  for (const slug of slugs) {
    const image = readFileSync(new URL(`../../web/public/portraits/${slug}.webp`, import.meta.url));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', slug);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', slug);
  }
});

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const folder = new URL('../../web/public/portraits/', import.meta.url);
const rosterPath = new URL('../../web/src/app/content/lectures/scientists.json', import.meta.url);
const { scientists } = JSON.parse(readFileSync(rosterPath, 'utf8'));
const gaps = JSON.parse(readFileSync(new URL('archive-gaps.json', folder), 'utf8'));

test('#499 accounts for every lecture scientist with an archival file or a documented source gap', () => {
  assert.equal(scientists.length, 34);
  const files = [];
  for (const { slug, portrait } of scientists) {
    if (!portrait) {
      assert.ok(gaps[slug]?.reason, slug);
      assert.equal(new URL(gaps[slug].source).protocol, 'https:', slug);
      continue;
    }
    assert.equal(gaps[slug], undefined, slug);
    assert.equal(portrait.file, `${slug}.webp`);
    assert.ok(portrait.author && portrait.date && portrait.license, slug);
    assert.equal(new URL(portrait.source).protocol, 'https:', slug);
    if (portrait.license.startsWith('CC BY-SA')) {
      assert.equal(new URL(portrait.licenseUrl).hostname, 'creativecommons.org', slug);
      assert.ok(portrait.changes, slug);
    }
    const image = readFileSync(new URL(portrait.file, folder));
    assert.equal(image.toString('ascii', 0, 4), 'RIFF', slug);
    assert.equal(image.toString('ascii', 8, 12), 'WEBP', slug);
    files.push(portrait.file);
  }
  assert.equal(files.length + Object.keys(gaps).length, 34);
  assert.deepEqual(readdirSync(folder).filter((file) => file.endsWith('.webp')).sort(), files.sort());
  assert.ok(files.length >= 28);
});

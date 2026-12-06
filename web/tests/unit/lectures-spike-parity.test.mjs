// #343: the lecture scripts served from web/ are the ones rewritten in the spike by #327, step by step, in en and ru.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// The spike is read as data only, never imported: web/ stays self-contained (#228 AC2). If the spike is ever removed
// from the repository, these tests are skipped instead of failing.
const webRoot = fileURLToPath(new URL('../../', import.meta.url));
const web = join(webRoot, 'src/app/content') + '/';
const spike = join(webRoot, '..', 'spikes', 'visual-foundation') + '/';
const skip = existsSync(spike) ? false : 'the spike sources are not in this checkout';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const names = Array.from({ length: 12 }, (_, i) => `L${String(i + 1).padStart(2, '0')}.json`);

test('every English script in web/ equals its spike source, step by step', { skip }, () => {
  for (const f of names) {
    const ours = read(web + 'lectures/' + f);
    const theirs = read(spike + 'lectures/' + f);
    assert.equal(ours.title, theirs.title, `${f}: title`);
    assert.equal(ours.steps.length, theirs.steps.length, `${f}: number of steps`);
    theirs.steps.forEach((step, i) => assert.deepEqual(ours.steps[i], step, `${f}: step ${i + 1} (${step.title})`));
    assert.deepEqual(ours, theirs, `${f}: whole script`);
  }
});

test('every Russian script in web/ equals its spike source, string by string', { skip }, () => {
  for (const f of names) {
    // The ru file maps each English string of the script to its Russian text.
    const ours = read(web + 'i18n/ru/lectures/' + f);
    const theirs = read(spike + 'i18n/ru/lectures/' + f);
    assert.deepEqual(Object.keys(ours), Object.keys(theirs), `${f}: the same English strings, in order`);
    for (const [en, ru] of Object.entries(theirs)) assert.equal(ours[en], ru, `${f}: ${en.slice(0, 60)}`);
    // Every translated step title of the English script is present.
    for (const step of read(web + 'lectures/' + f).steps) assert.ok(step.title in ours, `${f}: ru title for ${step.title}`);
  }
});

test('the scientist roster and its translation equal the spike', { skip }, () => {
  // The spike predates the archive portrait records (#98): compare everything but the portrait field.
  const withoutPortraits = (r) => ({ ...r, scientists: r.scientists.map(({ portrait, ...s }) => s) });
  assert.deepEqual(withoutPortraits(read(web + 'lectures/scientists.json')), withoutPortraits(read(spike + 'lectures/scientists.json')));
  assert.deepEqual(read(web + 'i18n/ru/scientists.json'), read(spike + 'i18n/ru/scientists.json'));
});

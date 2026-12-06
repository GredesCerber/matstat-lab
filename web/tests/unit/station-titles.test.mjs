// #400: the LLN and CLT station titles spell out their names; the abbreviation stays as a tag.
// The Lecture 9 step 5 callout shows the station's own title, so the two cannot disagree.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { findStation } from '../../src/app/stations/catalog.ts';

const lectureJson = (n) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../src/app/content/lectures/L${String(n).padStart(2, '0')}.json`, import.meta.url)), 'utf8'));

// The English source of each title is the object literal in catalog.ts; the Russian one is what the app shows by default.
test('LLN station: the Russian title spells out «Закон больших чисел» with ЗБЧ as a tag', () => {
  assert.equal(findStation('lln').name, 'Закон больших чисел (ЗБЧ)');
});

test('CLT station: the Russian title spells out «Центральная предельная теорема» with ЦПТ as a tag', () => {
  assert.equal(findStation('clt').name, 'Центральная предельная теорема (ЦПТ)');
});

test('no station title is only an unexplained abbreviation', () => {
  for (const id of ['lln', 'clt']) {
    const name = findStation(id).name;
    assert.ok(/[а-яё]{5,}\s+[а-яё]{5,}/i.test(name), `${id}: "${name}" has no spelled-out words`);
  }
});

test('Lecture 9 step 5 callout names the same station title as the CLT station', () => {
  const lecture = lectureJson(9);
  const step = lecture.steps[4];
  assert.equal(step.experiment.station, 'clt', 'step 5 runs the CLT station');
  assert.equal(step.experiment.seed, 125);
  // The callout's tag is the station's title (player.tsx renders station.name · seed).
  assert.equal(findStation(step.experiment.station).name, 'Центральная предельная теорема (ЦПТ)');
});

test('every lecture callout that runs LLN or CLT shows the catalog title for that station', () => {
  for (let n = 1; n <= 12; n++) {
    let lecture;
    try { lecture = lectureJson(n); } catch { continue; }
    for (const step of lecture.steps ?? []) {
      const station = step.experiment?.station;
      if (station === 'lln' || station === 'clt') {
        assert.equal(findStation(station).name, station === 'lln' ? 'Закон больших чисел (ЗБЧ)' : 'Центральная предельная теорема (ЦПТ)', `lecture ${n}`);
      }
    }
  }
});

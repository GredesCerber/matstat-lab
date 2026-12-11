import { expect, test } from '@playwright/test';

// #281: the lecture scripts, the Russian dictionaries and KaTeX are not part of the entry; they load where they are used,
// and the text on screen is Russian (the default language) as soon as it shows.
const lectureScripts = /\/content\/lectures\/L\d\d\.json/;
const lectureDicts = /\/content\/i18n\/ru\/(lectures\/|scientists\.json)/;
const kernelDicts = /\/content\/i18n\/ru\/kernels\//;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('statum-lab:lang', 'ru'); } catch { /* none */ } });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

function track(page) {
  const urls = [];
  page.on('request', (r) => urls.push(new URL(r.url()).pathname));
  return { list: () => urls, has: (re) => urls.some((u) => re.test(u)) };
}

test('the home loads no lecture script and no Russian dictionary; a station and a lecture load theirs', async ({ page }) => {
  const seen = track(page);
  await page.goto('/#orbit/probability');
  await expect(page.locator('.orbital-lab .orbit-node').first()).toBeVisible();
  // app.tsx warms the station chunk 2.5 s after `load` when the thread is idle: wait past that window, so a warm-up
  // that pulled a dictionary in would be seen here.
  await page.waitForLoadState('load');
  await page.waitForTimeout(4500);
  expect(seen.list().filter((u) => lectureScripts.test(u))).toEqual([]);
  expect(seen.has(lectureDicts)).toBe(false);
  expect(seen.has(kernelDicts)).toBe(false);

  await page.goto('/#station/sample?seed=193');
  const station = page.getByTestId('station-dock');
  await expect(station).toBeVisible();
  await expect(station).toContainText(/[а-яё]/i);
  await expect.poll(() => seen.has(kernelDicts)).toBe(true);

  await page.goto('/#lecture/1/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toBeVisible();
  await expect(dock.locator('h2, h1').first()).toContainText('Основные понятия теории вероятностей');
  await expect.poll(() => seen.has(lectureScripts)).toBe(true);
  await expect.poll(() => seen.has(lectureDicts)).toBe(true);
});

test('a lecture opened directly shows its Russian title and a typeset formula', async ({ page }) => {
  await page.goto('/#lecture/1/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toContainText('Основные понятия теории вероятностей');
  await expect(dock.locator('.katex').first()).toBeVisible();
});

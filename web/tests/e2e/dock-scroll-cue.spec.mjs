// #414: station panels clip their content at 1440x900 with no scroll cue. An overflowing panel shows a cue at its
// bottom edge; the CLT axis title and the Homogeneity decision row are whole on first view, or the cue says more follows.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

async function openStation(page, id, lang = 'en') {
  if (lang !== 'en') await page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/#station/${id}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock).toBeVisible();
  const body = dock.locator('.scene-dock-body');
  // The station may still be swapping in; wait until its content has been laid out.
  await expect.poll(() => body.evaluate((el) => el.scrollHeight)).toBeGreaterThan(0);
  return { dock, body };
}

async function overflows(body) {
  return body.evaluate((el) => el.scrollHeight - el.clientHeight > 4);
}

test('an overflowing station panel shows a scroll cue at its bottom edge', async ({ page }) => {
  const { dock, body } = await openStation(page, 'fit');
  await expect.poll(() => overflows(body)).toBe(true);
  const cue = dock.getByTestId('scene-dock-cue');
  await expect(cue).toBeVisible();
  await expect(cue).toHaveText(/Scroll down for more/);
  const cueBox = await cue.boundingBox();
  const bodyBox = await body.boundingBox();
  // #497: the cue is a footer that begins at or below the bottom of the scrolling body, so it covers none of it.
  expect(cueBox.y).toBeGreaterThanOrEqual(bodyBox.y + bodyBox.height - 0.5);
  expect(cueBox.height).toBeLessThanOrEqual(48);
  // Reaching the end of the content retires the cue.
  // Retry: the station may still be growing under a loaded machine, so each try scrolls to the current end.
  await expect(async () => {
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(cue).toBeHidden({ timeout: 500 });
  }).toPass();
});

test('the scroll cue is in Russian in the Russian lab', async ({ page }) => {
  const { dock, body } = await openStation(page, 'fit', 'ru');
  await expect.poll(() => overflows(body)).toBe(true);
  await expect(dock.getByTestId('scene-dock-cue')).toHaveText(/Прокрутите вниз/);
});

test('the CLT x-axis title is fully visible at 1440x900 without scrolling', async ({ page }) => {
  const { body } = await openStation(page, 'clt');
  await expect(body.locator('.chart svg .chart-title').first()).toBeAttached();
  // The x-axis title is the lowest chart title of the chart.
  const bottoms = await body.locator('.chart svg .chart-title').evaluateAll((titles) => titles.map((t) => t.getBoundingClientRect()));
  const body0 = await body.evaluate((el) => el.getBoundingClientRect().toJSON());
  const axis = bottoms.reduce((lowest, r) => (r.bottom > lowest.bottom ? r : lowest));
  expect(axis.top).toBeGreaterThanOrEqual(body0.top);
  expect(axis.bottom).toBeLessThanOrEqual(body0.bottom);
});

test('the Homogeneity decision row is whole at 1440x900, or a scroll cue shows that it continues', async ({ page }) => {
  const { dock, body } = await openStation(page, 'homogeneity');
  const row = dock.getByRole('row', { name: /Decision at/ }).last();
  await expect(row).toBeAttached();
  const bodyBox = await body.boundingBox();
  const rowBox = await row.boundingBox();
  const whole = rowBox.y + rowBox.height <= bodyBox.y + bodyBox.height + 0.5;
  if (whole) return;
  const cue = dock.getByTestId('scene-dock-cue');
  await expect(cue).toBeVisible();
  await expect(async () => {
    // #583: the single-draw model of #559 now closes the output, so the row is no longer within one screen of the body's end;
    // the cue promises the row is reachable by scrolling, so scroll to the row itself.
    await row.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    await expect(row).toBeInViewport({ timeout: 500 });
  }).toPass();
});

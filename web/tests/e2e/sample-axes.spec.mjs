// #413: lecture 10 step 9 at 1440x900. Each of the four panels names its x- and y-axis, and the highlight caption
// names the four panels it affects.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

const PANELS = ['draw', 'sort', 'hist', 'ecdf'];

test('L10 step 9: every panel of the linked figure has an x-axis and a y-axis caption', async ({ page }) => {
  await page.goto('/#lecture/10/9');
  await expect(page.getByTestId('story-beat')).toHaveText('One sample, four portraits');
  const figure = page.locator('.figure--sample');
  for (const panel of PANELS)
    for (const axis of ['x', 'y']) {
      const caption = figure.locator(`.sample-axis--${panel}-${axis}`);
      await expect(caption, `${panel} ${axis}-axis caption`).toHaveCount(1);
      await expect(caption).not.toHaveText('');
      await expect(caption).toBeVisible();
    }
});

test('L10 step 9: the highlight caption names the four panels it affects', async ({ page }) => {
  await page.goto('/#lecture/10/9');
  await expect(page.getByTestId('story-beat')).toHaveText('One sample, four portraits');
  const hint = page.locator('.figure--sample .sample-hint');
  await expect(hint).toHaveCount(1);
  await expect(hint).toContainText('four portraits');
  for (const name of ['sample', 'variation series', 'histogram', 'F']) await expect(hint).toContainText(name);
});

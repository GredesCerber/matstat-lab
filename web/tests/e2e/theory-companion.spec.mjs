// #292: the theory beside the experiment reads the same live state as the station (params, seed, draw, readouts).
import { expect, test } from '@playwright/test';

const station = page => page.getByTestId('station-dock');
const companion = page => station(page).getByRole('region', { name: 'Theory beside the experiment', exact: true });
async function pause(page) {
  const stop = page.getByRole('button', { name: 'Stop the experiment', exact: true });
  if (await stop.isVisible()) await stop.click();
}

test('the distribution station explains its live experiment: idea, typeset formula, assumptions and a fold of details', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=17&n=256');
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  await pause(page);
  const theory = companion(page);
  await expect(theory).toBeVisible();
  await expect(theory.locator('.companion-idea')).not.toBeEmpty();
  // the primary formula is typeset with KaTeX, and its assumptions sit beside it
  await expect(theory.locator('.companion-formula .katex').first()).toBeVisible();
  await expect(theory.getByRole('heading', { name: 'Assumptions', exact: true })).toBeVisible();
  await expect(theory.getByRole('heading', { name: 'Limits', exact: true })).toBeVisible();
  // the details and the lecture sources are folded: not open until asked
  const fold = theory.locator('details');
  await expect(fold).not.toHaveAttribute('open', '');
  await fold.locator('summary').click();
  await expect(theory.getByRole('link', { name: /L5\.3/ })).toHaveAttribute('href', '#lecture/5/3');
});

test('the companion shows the same seed, draw and readouts as the table on screen, and follows a change', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=17&n=256');
  const table = station(page).getByRole('table', { name: 'Readouts' });
  await expect(table).toBeVisible();
  await pause(page);
  const live = companion(page).locator('.companion-live');
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const check = async () => {
    // exact, anchored match: "0.5" must not pass against "0.55"; a companion value may only add its theory part after " · theory "
    const values = (await table.locator('tbody tr td:nth-child(2)').allTextContents()).map(x => x.trim()).filter(Boolean);
    const dds = (await live.locator('dd').allTextContents()).map(x => x.trim());
    expect(values.length).toBeGreaterThan(0);
    for (const v of values) {
      const re = new RegExp(`^${escapeRe(v)}(?: · theory .+)?$`);
      expect(dds.some(d => re.test(d)), `companion has no value exactly "${v}"`).toBe(true);
    }
    expect(dds[0]).toBe('17');
  };
  await check();
  const size = station(page).getByRole('textbox', { name: /Sample size.*typed value/i });
  await size.fill('512');
  await size.press('Enter');
  await expect(page).toHaveURL(/n=512/);
  await expect.poll(() => table.locator('tbody tr td:nth-child(2)').allTextContents()).not.toEqual([]);
  await check();
});

test('a lecture link of the companion opens its real step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/distribution?seed=17&n=256');
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  await pause(page);
  await companion(page).locator('details summary').click();
  await companion(page).getByRole('link', { name: /L5\.3/ }).click();
  await expect(page).toHaveURL(/#lecture\/5\/3$/);
  await expect(page.getByText('Density: probability as area', { exact: false }).first()).toBeVisible();
});

test('the primary formula is marked as belonging to its own view when the station shows another one', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/urn?seed=8&view=2');
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  await pause(page);
  const formula = companion(page).locator('.companion-formula');
  await expect(formula).not.toHaveAttribute('data-off', /.*/);
  await page.goto('/#station/urn?seed=8&view=1');
  await expect(station(page).getByRole('table', { name: 'Readouts' })).toBeVisible();
  await pause(page);
  await expect(formula).toHaveAttribute('data-off', 'true');
  await expect(formula.locator('.companion-qualifier b')).toContainText(/own formula|another view/);
});

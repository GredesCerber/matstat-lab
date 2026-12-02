import { expect, test } from '@playwright/test';

// #89: build your own urn and draw from it live; feed observations to the Bayes tree and watch it reweight.
test('Urn: typed colours are drawn live, with and without replacement, beside the exact law', async ({ page }) => {
  await page.goto('/#station/urn?seed=5&view=4&c1=5&c2=3&c3=2&draws=5&replace=0&R=2000');
  const dock = page.getByTestId('station-dock');
  const urn = dock.getByRole('region', { name: 'Your urn' });
  await expect(urn.locator('.urn-ball')).toHaveCount(10);
  // The first sample leaves the urn ball by ball: five balls land in the tray and leave five holes.
  await expect(urn.locator('.urn-drawn')).toHaveCount(5);
  await expect(urn.locator('.urn-ball[data-out]')).toHaveCount(5);
  await expect(urn.locator('.urn-samples li')).toHaveCount(8);
  const formula = dock.getByRole('group', { name: 'Live formula' });
  await expect(formula).toContainText('100'); // C(5,2)·C(5,3) = 100 of C(10,5) = 252

  // A sixth colour typed in: the urn grows and the legend lists it.
  const c6 = dock.getByLabel(/Balls of colour 6 m₆, typed value/);
  await c6.fill('4');
  await c6.press('Enter');
  await expect(urn.locator('.urn-ball')).toHaveCount(14);
  await expect(urn.locator('.urn-chip')).toHaveCount(4);
  await expect(page).toHaveURL(/c6=4/, { timeout: 5000 });

  // With replacement the urn stays whole: no holes, and the law becomes binomial.
  await dock.getByRole('radio', { name: 'with replacement' }).click();
  await expect(urn).toHaveAttribute('data-replace', 'true');
  await expect(urn.locator('.urn-drawn')).toHaveCount(5);
  await expect(urn.locator('.urn-ball[data-out]')).toHaveCount(0);
  await expect(dock.getByRole('table', { name: 'Readouts' })).toContainText('binomial');
});

test('Urn: the same inputs and seed give the same draws after a reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const url = '/#station/urn?seed=11&view=4&c1=4&c2=4&c3=4&draws=6&replace=0&R=1000';
  const colours = async () => page.getByTestId('station-dock').locator('.urn-samples').evaluate((ol) =>
    [...ol.querySelectorAll('li')].map((li) => [...li.querySelectorAll('i')].map((i) => i.style.background).join('|')).join('/'));
  // Reduced motion starts the station stopped, so the seed stays where the address puts it.
  await page.goto(url);
  await expect(page.getByTestId('station-dock').locator('.urn-samples li')).toHaveCount(8);
  const first = await colours();
  await page.goto('about:blank');
  await page.goto(url);
  await expect(page.getByTestId('station-dock').locator('.urn-samples li')).toHaveCount(8);
  expect(await colours()).toBe(first);
});

test('Bayes: observations arrive and the tree reweights to the Bayes posterior', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bayes?seed=4&view=3&q1=0.5&q2=0.3&q3=0.2&l1=0.2&l2=0.5&l3=0.9&truth=3&obs=6&n=4000');
  const dock = page.getByTestId('station-dock');
  const tree = dock.getByRole('region', { name: 'Bayes tree' });
  const obs = tree.getByRole('list', { name: /Observations/ });
  await expect(obs.locator('li')).toHaveCount(6);
  await expect(obs.locator('li[data-seen]')).toHaveCount(6);
  // The total-probability and Bayes formulas carry the typed numbers.
  const formula = dock.getByRole('group', { name: 'Live formula' });
  await expect(formula).toContainText('0.43');
  await expect(formula).toContainText('0.4186');
  // The branch widths are the beliefs after the last observation, computed here independently.
  const seq = await obs.locator('li').evaluateAll((li) => li.map((x) => (x.hasAttribute('data-a') ? 1 : 0)));
  let b = [0.5, 0.3, 0.2];
  const lik = [0.2, 0.5, 0.9];
  for (const o of seq) {
    const w = b.map((q, i) => q * (o ? lik[i] : 1 - lik[i]));
    const s = w.reduce((m, v) => m + v, 0);
    b = w.map((v) => v / s);
  }
  const width = async (id) => Number(await tree.locator(`[data-edge="${id}"]`).evaluate((e) => parseFloat(getComputedStyle(e).strokeWidth)));
  for (let k = 0; k < 3; k++) expect(await width(`e-root-H${k}`)).toBeCloseTo(Math.max(1, 44 * b[k]), 0);
  await expect(tree).toContainText('B'); // L2's Bayes view names its hypotheses B_k
});

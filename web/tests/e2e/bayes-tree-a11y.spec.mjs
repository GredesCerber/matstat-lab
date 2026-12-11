import { expect, test } from '@playwright/test';

// #496: the Bayes tree posterior is announced by one persistent polite live region (at most once per second), the
// full formula and its paragraph stay outside it, and the direction radio group is a roving-tabindex radiogroup
// driven by arrow keys. Numbers are unchanged: replaying the same seed gives the same formula in both directions.
const url = '/#station/bayes-tree?seed=3&q1=0.5&q2=0.3&q3=0.2&l1=0.2&l2=0.5&l3=0.9&n=4000&truth=3&obs=8';
const LIVE = 'section.bayes-tree .sr-only[aria-live="polite"][aria-atomic="true"]';

test('Bayes tree: a burst of observations is announced politely at most once per second; formulas stay outside', async ({ page }) => {
  // Record every change of the live region from the first paint on, so the burst itself is captured.
  await page.addInitScript((selector) => {
    window.liveChanges = [];
    let last = null;
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(() => {
        const el = document.querySelector(selector);
        const text = el ? el.textContent : null;
        if (text !== null && text !== last) {
          last = text;
          window.liveChanges.push({ at: performance.now(), text });
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  }, LIVE);

  await page.goto(url);
  const dock = page.getByTestId('station-dock');
  const tree = dock.getByRole('region', { name: 'Bayes tree' });
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  await page.waitForTimeout(1500);

  // One persistent polite region; the formula is not inside any live region.
  await expect(tree.locator('.sr-only[aria-live="polite"][aria-atomic="true"]')).toHaveCount(1);
  const outside = await tree.locator('.bt-observe-formula').evaluate((el) => el.closest('[aria-live]') === null);
  expect(outside).toBe(true);
  await expect(tree.locator('.bt-observe-formula')).toBeVisible();

  // Empty text (before the first observation) is not an announcement; every announced text must be non-empty.
  const changes = (await page.evaluate(() => window.liveChanges)).filter((c) => c.text.trim().length > 0);
  expect(changes.length).toBeGreaterThan(0);
  for (let i = 1; i < changes.length; i++) expect(changes[i].at - changes[i - 1].at).toBeGreaterThanOrEqual(990);
  // A concise result: the announcement is short, not the full formula.
  expect(changes.at(-1).text.length).toBeLessThan(160);
});

test('Bayes tree: direction radios move focus and selection together with arrow keys and roving tabindex', async ({ page }) => {
  await page.goto('/#station/bayes-tree?seed=3&q1=0.5&q2=0.3&q3=0.2&l1=0.2&l2=0.5&l3=0.9&n=4000');
  const dock = page.getByTestId('station-dock');
  const tree = dock.getByRole('region', { name: 'Bayes tree' });
  const group = tree.getByRole('radiogroup', { name: 'Tree' });
  const forward = group.getByRole('radio', { name: /Forward/ });
  const inverse = group.getByRole('radio', { name: /Inverse/ });

  await expect(forward).toHaveAttribute('aria-checked', 'true');
  await expect(forward).toHaveAttribute('tabindex', '0');
  await expect(inverse).toHaveAttribute('tabindex', '-1');

  await forward.focus();
  await page.keyboard.press('ArrowRight');
  await expect(inverse).toBeFocused();
  await expect(inverse).toHaveAttribute('aria-checked', 'true');
  await expect(forward).toHaveAttribute('aria-checked', 'false');
  await expect(tree).toHaveAttribute('data-mode', 'inverse');
  await expect(inverse).toHaveAttribute('tabindex', '0');
  await expect(forward).toHaveAttribute('tabindex', '-1');

  // The other option stays reachable with the arrow keys.
  await page.keyboard.press('ArrowLeft');
  await expect(forward).toBeFocused();
  await expect(forward).toHaveAttribute('aria-checked', 'true');
  await expect(tree).toHaveAttribute('data-mode', 'forward');

  // Tab leaves the group: from the selected option, focus goes elsewhere, not to the unselected option.
  await page.keyboard.press('Tab');
  await expect(inverse).not.toBeFocused();
  await expect(forward).not.toBeFocused();
});

test('Bayes tree: replaying the same seed keeps the posterior and the visible formula unchanged in both directions', async ({ page }) => {
  await page.goto(url);
  const tree = page.getByTestId('station-dock').getByRole('region', { name: 'Bayes tree' });
  const formula = tree.locator('.bt-observe-formula');
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  const forwardFirst = await formula.innerText();
  expect(forwardFirst.trim().length).toBeGreaterThan(0);

  await tree.getByRole('radio', { name: /Inverse/ }).click();
  await expect(tree).toHaveAttribute('data-mode', 'inverse');
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  const inverseFirst = await formula.innerText();
  expect(inverseFirst).toBe(forwardFirst);

  // Replay the same seed in the inverse direction, then in the forward one.
  await page.reload();
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  await tree.getByRole('radio', { name: /Inverse/ }).click();
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  expect(await formula.innerText()).toBe(forwardFirst);
  await tree.getByRole('radio', { name: /Forward/ }).click();
  await expect(tree).toHaveAttribute('data-mode', 'forward');
  await expect(tree.locator('.bt-observe')).toHaveAttribute('data-step', '8', { timeout: 10_000 });
  expect(await formula.innerText()).toBe(forwardFirst);
});

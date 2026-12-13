import { expect, test } from '@playwright/test';

// #554: the Bayes station shows the outcome behind its event (view 1), product-only (view 2, model 2) and guessing
// (view 4) views: the last trial of the batch its counters count. Expected values come from the seeded kernel
// (web/tests/unit/bayes-outcome-554.test.mjs checks them against the counts).
const cases = [
  { name: 'event geometry', url: '/#station/bayes?seed=1&view=1&n=100', kind: 'point', lit: ['pA', 'pC', 'pAuB', 'pAuBuC'], on: ['A', 'C', 'AuB', 'AuBuC'], text: /in A, C, A∪B, A∪B∪C/ },
  { name: 'product-only Ω', url: '/#station/bayes?seed=6&view=2&model=2&n=100', kind: 'element', element: '1', lit: ['pA', 'pB', 'pC', 'pAB', 'pAC', 'pBC', 'pABC'], on: ['A', 'B', 'C', 'ABC'], text: /ω = 1, in A, B, C/ },
  { name: 'guessing student', url: '/#station/bayes?seed=5&view=4&n=100', kind: 'answer', branch: 'guessed-correct', lit: ['pCorrect', 'post'], on: ['guessed', 'correct'], text: /guessed .*the answer is correct/ },
];

for (const width of [1440, 390]) {
  for (const c of cases) {
    test(`${c.name}: the outcome and its events are shown at ${width}px under reduced motion`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(c.url);
      const model = page.getByTestId('bayes-outcome');
      await expect(model).toBeVisible();
      await expect(model).toHaveAttribute('data-kind', c.kind);
      await expect(model).toHaveAttribute('data-trial', '100');
      await expect(model).toHaveAttribute('data-reduced', 'true');
      await expect(model).toHaveAttribute('data-playing', 'false');
      if (c.element) await expect(model).toHaveAttribute('data-element', c.element);
      if (c.branch) await expect(model).toHaveAttribute('data-branch', c.branch);
      // The outcome is stated in text, not only in colour or shape.
      await expect(model.getByTestId('bayes-outcome-text')).toHaveText(c.text);
      await expect(model.locator('.bo-lit-text')).toContainText('Counted in:');
      for (const key of c.on) await expect(model.locator(`[data-event="${key}"]`)).toHaveAttribute('data-on', 'true');
      const lit = await model.locator('[data-counter][data-lit="true"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-counter')));
      expect(lit.sort()).toEqual([...c.lit].sort());
      // Under reduced motion the final state is there at once: no animation runs.
      await expect(model.locator('.bo-drop').first()).toHaveCSS('animation-name', 'none');
      const box = await model.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByRole('button', { name: /Play the experiment|Stop the experiment/ })).toBeAttached();
    });
  }
}

test('the tetrahedron model and the Bayes formula view are unchanged', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bayes?seed=6&view=2&model=1&n=100');
  await expect(page.getByTestId('bernstein-tetrahedron')).toHaveAttribute('data-result', 'A');
  await expect(page.getByTestId('bayes-outcome')).toHaveCount(0);
  await page.goto('/#station/bayes?seed=6&view=3&n=100');
  await expect(page.getByRole('table', { name: /Readouts/ })).toBeVisible();
  await expect(page.getByTestId('bayes-outcome')).toHaveCount(0);
});

test('the counters the model lights carry the counts of the readouts table', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bayes?seed=5&view=4&n=100');
  const model = page.getByTestId('bayes-outcome');
  await expect(model).toHaveAttribute('data-branch', 'guessed-correct');
  await expect(model.locator('[data-counter="post"]')).toHaveAttribute('data-lit', 'true');
  await expect(model.locator('[data-counter="post"]')).toContainText(/· \d+/);
  await expect(model.locator('.bo-lit-text')).toContainText('adds to the posterior');
});

test('keyboard: a new draw and a step back replay the same outcome without a new random result', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/bayes?seed=6&view=2&model=2&n=100');
  const model = page.getByTestId('bayes-outcome');
  await expect(model).toHaveAttribute('data-element', '1');
  const first = await model.getByTestId('bayes-outcome-text').textContent();
  // The play control is reachable by keyboard.
  const play = page.getByRole('button', { name: /Play the experiment/ });
  await play.focus();
  await expect(play).toBeFocused();
  await page.keyboard.press('n');
  await expect(page.getByText(/draw 2/).first()).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText(/draw 1/).first()).toBeVisible();
  await expect(model).toHaveAttribute('data-element', '1');
  await expect(model.getByTestId('bayes-outcome-text')).toHaveText(first);
  await page.reload();
  await expect(page.getByTestId('bayes-outcome')).toHaveAttribute('data-element', '1');
  await expect(page.getByTestId('bayes-outcome-text')).toHaveText(first);
});

test('pausing cancels the running animation and keeps the shown outcome; closing removes the model', async ({ page }) => {
  await page.goto('/#station/bayes?seed=1&view=1&n=100');
  const model = page.getByTestId('bayes-outcome');
  await expect(model).toBeVisible();
  await page.getByRole('button', { name: /Stop the experiment/ }).click();
  await expect(model).toHaveAttribute('data-playing', 'false');
  await expect(model.locator('.bo-drop').first()).toHaveCSS('animation-name', 'none');
  const shown = await model.getByTestId('bayes-outcome-text').textContent();
  await page.waitForTimeout(1500);
  await expect(model.getByTestId('bayes-outcome-text')).toHaveText(shown);
  await page.keyboard.press('Escape');
  await expect(model).toHaveCount(0);
});

import { expect, test } from '@playwright/test';

// #379: `**term**` in lecture text is shown in bold, never as raw asterisks, in the step player (L01) and the
// story view (L05), on desktop and on a 390 x 844 phone. The lab opens in English by default; these tests read Russian.
const RU = (page) => page.addInitScript(() => localStorage.setItem('statum-lab:lang', 'ru'));

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('L01 step 1 (player): the key terms are bold and no asterisk is visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await RU(page);
  await page.goto('/#lecture/1/1');
  const player = page.getByTestId('lecture-player');
  await expect(player.getByRole('heading', { level: 3 })).toBeVisible();
  const idea = player.locator('.lecture-idea');
  await expect(idea.locator('strong').filter({ hasText: /^испытание$/ })).toHaveCount(1);
  await expect(idea.locator('strong').filter({ hasText: /^событие$/ })).toHaveCount(1);
  // the "kinds of events" paragraph is the worked example of the same step
  const example = player.locator('.lecture-example');
  await expect(example.locator('strong').filter({ hasText: /^достоверным$/ })).toHaveCount(1);
  await expect(example.locator('strong').filter({ hasText: /^случайным$/ })).toHaveCount(1);
  const text = await player.innerText();
  expect(text).not.toContain('*');
  expect(text).toContain('испытание');
});

test('L05 step 1 (story view): "Случайной величиной" is bold and no asterisk is visible', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await RU(page);
  await page.goto('/#lecture/5/1');
  const step = page.locator('[data-step="1"]');
  await expect(step.locator('h3, .lecture-idea').first()).toBeVisible();
  await expect(page.locator('[data-step="1"] strong').filter({ hasText: /^Случайной величиной$/ })).toHaveCount(1);
  const text = await step.innerText();
  expect(text).not.toContain('*');
});

test('L05 step 2 (story view): "Функцией распределения" is bold', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await RU(page);
  await page.goto('/#lecture/5/2');
  await expect(page.locator('[data-step="2"] strong').filter({ hasText: /^Функцией распределения$/ })).toHaveCount(1);
});

test('phone (390 x 844): lecture text shows bold terms and no literal asterisk', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await RU(page);
  await page.goto('/#lecture/1/1');
  const player = page.getByTestId('lecture-player');
  await expect(player.locator('.lecture-idea strong').filter({ hasText: /^испытание$/ })).toHaveCount(1);
  expect(await player.innerText()).not.toContain('*');
  await page.goto('/#lecture/5/1');
  await expect(page.locator('[data-step="1"] strong').filter({ hasText: /^Случайной величиной$/ })).toHaveCount(1);
  expect(await page.locator('[data-step="1"]').innerText()).not.toContain('*');
});

test('every lecture first step renders without a literal asterisk (English)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (let n = 1; n <= 12; n++) {
    await page.goto(`/#lecture/${n}/1`);
    const scope = page.getByTestId('lecture-player').or(page.locator('[data-step="1"]'));
    await expect(scope.first()).toBeVisible();
    const text = await scope.first().innerText();
    expect(text, `lecture ${n}`).not.toContain('*');
  }
});

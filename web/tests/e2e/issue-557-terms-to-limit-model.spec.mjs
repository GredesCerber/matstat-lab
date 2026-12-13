import { expect, test } from '@playwright/test';

// #557: the terms behind a sum or mean on the Convolution, LLN and CLT stations. The model shows one existing
// replicate from the kernel's result, states it in text, and never draws a random value of its own. Reduced motion
// opens it in its final state, so most specs need no clock.

const model = (page) => page.getByTestId('station-dock').getByTestId('terms-model');
const readouts = (page) => page.getByRole('table', { name: /Readouts|Показания/ });
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const width of [1440, 390]) {
  test(`convolution: the terms of one replicate add up to the value whose bin is highlighted at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/convolution?seed=7&m=3&R=5000');
    const tm = model(page);
    await expect(tm).toBeVisible();
    await expect(tm).toHaveAttribute('data-kind', 'sum');
    await expect(tm).toHaveAttribute('data-reduced', 'true');
    await expect(tm).toHaveAttribute('data-final', 'true');
    const values = JSON.parse(await tm.getAttribute('data-values'));
    const value = Number(await tm.getAttribute('data-value'));
    expect(values).toHaveLength(3);
    expect(Math.abs(values.reduce((a, b) => a + b, 0) - value)).toBeLessThan(1e-12);
    // The bin is a bar of the drawn histogram, marked in colour and named in the text.
    const bin = Number(await tm.getAttribute('data-bin'));
    expect(Math.floor(value / 0.1)).toBe(bin);
    await expect(tm.locator('.tm-bar[data-on="true"]')).toHaveCount(1);
    await expect(tm.locator('.tm-outcome')).toContainText(new RegExp(`(bar|столбец) ${bin + 1} (of|из) 60`));
    await expect(tm.locator('.tm-term[data-on="true"]')).toHaveCount(4); // three terms and the sum
    const box = await tm.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await noOverflow(page)).toBe(true);
    await readouts(page).scrollIntoViewIfNeeded();
    await expect(readouts(page)).toBeVisible();
  });

  test(`clt: the standardized mean of the traced replicate lands in the highlighted bin at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#station/clt?seed=7&law=1&n=5&R=4000&view=0'); // exponential terms: μ = σ = 1
    const tm = model(page);
    await expect(tm).toHaveAttribute('data-kind', 'standardized');
    await expect(tm).toHaveAttribute('data-final', 'true');
    const values = JSON.parse(await tm.getAttribute('data-values'));
    const value = Number(await tm.getAttribute('data-value'));
    expect(values).toHaveLength(5);
    const mean = values.reduce((a, b) => a + b, 0) / 5;
    expect(Math.abs((mean - 1) * Math.sqrt(5) - value)).toBeLessThan(1e-9);
    const bin = await tm.getAttribute('data-bin');
    if (bin !== '') {
      expect(Math.floor((value + 4) / 0.2)).toBe(Number(bin));
      await expect(tm.locator('.tm-bar[data-on="true"]')).toHaveCount(1);
    }
    await expect(tm.locator('.tm-outcome')).toContainText('(x̄ − μ)·√n/σ');
    expect(await noOverflow(page)).toBe(true);
  });
}

test('lln: stepping by keyboard shows the observation and the previous mean that give the new mean', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/lln?seed=4&law=1&view=0&N=2000');
  const tm = model(page);
  await expect(tm).toHaveAttribute('data-kind', 'mean');
  await expect(tm).toHaveAttribute('data-step', '2000'); // the last step opens first: the running-mean readout
  await expect(tm).toHaveAttribute('data-mu', '0.5');
  const steps = tm.getByRole('group', { name: /Step n|Шаг n/ }).getByRole('button');
  await expect(steps).toHaveCount(11);
  await steps.nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(steps.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(tm).toHaveAttribute('data-step', '1');
  await expect(tm).toHaveAttribute('data-prev', '');
  await page.keyboard.press('Tab');
  await expect(steps.nth(1)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(tm).toHaveAttribute('data-step', '2');
  for (const i of [1, 6, 10]) {
    await steps.nth(i).focus();
    await page.keyboard.press('Enter');
    const n = Number(await tm.getAttribute('data-step'));
    const [x, prev, mean] = await Promise.all(['data-x', 'data-prev', 'data-mean'].map(async (a) => Number(await tm.getAttribute(a))));
    expect(Math.abs(((n - 1) * prev + x) / n - mean)).toBeLessThan(1e-9);
    await expect(tm.locator('.tm-outcome')).toContainText(`n = ${n}`);
  }
  await expect(tm.locator('.tm-mu')).toHaveCount(1);
  expect(await noOverflow(page)).toBe(true);
});

test('lln Cauchy: no population mean is drawn, and the corridor names the path outside and the share', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/lln?seed=7&law=4&view=0&N=2000');
  const tm = model(page);
  await expect(tm).toHaveAttribute('data-mu', 'none');
  await expect(tm.locator('.tm-mu')).toHaveCount(0);
  await expect(tm.locator('.tm-note')).toContainText(/no population mean|нет математического ожидания/);
  await page.goto('/#station/lln?seed=7&law=4&view=2&N=2000&M=200&eps=0.2');
  const corridor = model(page).locator('.tm-corridor');
  await expect(corridor).toBeVisible();
  await expect(corridor).not.toHaveAttribute('data-leaver', 'none');
  await expect(corridor.locator('.tm-outcome')).toContainText(/paths are outside|Вне коридора/);
  await expect(corridor.locator('.tm-outcome')).toContainText(/ of 200 | из 200 /);
});

test('clt distance view: the chosen n is tied to its distance', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/clt?seed=7&law=1&n=7&R=4000&view=1');
  const tm = model(page);
  await expect(tm).toHaveAttribute('data-kind', 'distance');
  await expect(tm).toHaveAttribute('data-n', '7');
  await expect(tm).toHaveAttribute('data-on-grid', 'false');
  const d = Number(await tm.getAttribute('data-distance'));
  expect(d).toBeGreaterThan(0);
  await expect(tm.locator('.tm-outcome')).toContainText(/n = 7/);
  await page.goto('/#station/clt?seed=7&law=1&n=8&R=4000&view=1');
  await expect(model(page)).toHaveAttribute('data-on-grid', 'true');
});

test('a seed replay shows the same outcome; the views without a model show none', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#station/convolution?seed=11&m=4&R=5000');
  const tm = model(page);
  await expect(tm).toHaveAttribute('data-final', 'true');
  const value = await tm.getAttribute('data-value');
  const text = await tm.locator('.tm-outcome').textContent();
  await page.reload();
  await expect(tm).toHaveAttribute('data-value', value);
  await expect(tm.locator('.tm-outcome')).toHaveText(text);
  await page.goto('/#station/clt?seed=7&law=1&n=5&view=2');
  await expect(page.getByRole('table', { name: /Readouts|Показания/ })).toBeVisible();
  await expect(model(page)).toHaveCount(0);
});

test('pausing ends the reveal at the current result, and closing removes it', async ({ page }) => {
  await page.goto('/#station/clt?seed=3&law=0&n=40&R=2000&view=0');
  const tm = model(page);
  await expect(tm).toBeVisible();
  await page.getByRole('button', { name: /Stop the experiment|Остановить эксперимент/ }).click();
  await expect(tm).toHaveAttribute('data-playing', 'false');
  await expect(tm).toHaveAttribute('data-final', 'true');
  // Once paused, the model holds the result on screen and does not move on.
  const value = await tm.getAttribute('data-value');
  await page.waitForTimeout(1500);
  await expect(tm).toHaveAttribute('data-value', value);
  await expect(tm.locator('.tm-result')).toHaveAttribute('data-on', 'true');
  await page.keyboard.press('Escape');
  await expect(tm).toHaveCount(0);
});

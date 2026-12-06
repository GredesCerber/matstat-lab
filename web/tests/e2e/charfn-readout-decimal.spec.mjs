import { expect, test } from '@playwright/test';

// #423: the characteristic-function live readout uses the same number style as the rest of the UI:
// a decimal comma in Russian (t = 3,140), a decimal point in English (t = 3.140). Kernel numbers are unchanged.
const station = 'seed=2&law=0&motion=1&t=3.14&n=300&p=0.3';

test('Characteristic function readout: Russian uses a decimal comma everywhere in the live line', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/?lang=ru#station/charfn?${station}`);
  const ph = page.getByTestId('station-dock').getByRole('region', { name: 'Характеристическая функция на комплексной плоскости' });
  await expect(ph.locator('.ph-t')).toHaveAttribute('data-t', '3.140');
  await expect(ph.locator('.ph-t')).toHaveText('t = 3,140');
  // Bernoulli(0.3) at t = π: φ = 1 − 2p = 0.4; the imaginary part is 0 and prints as 0.
  await expect(ph.locator('.ph-exact')).toHaveText('φ(t) = 0,400 + 0i');
  await expect(ph.locator('.ph-emp')).toHaveText(/^выборочная φ\(t\) = \d+(,\d+)? [+−] \d+(,\d+)?i$/);
  const head = await ph.locator('.ph-head').innerText();
  expect(head).not.toMatch(/\d\.\d/);
});

test('Characteristic function readout: English keeps the decimal point', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/?lang=en#station/charfn?${station}`);
  const ph = page.getByTestId('station-dock').getByRole('region', { name: 'Characteristic function on the complex plane' });
  await expect(ph.locator('.ph-t')).toHaveText('t = 3.140');
  await expect(ph.locator('.ph-exact')).toHaveText('φ(t) = 0.400 + 0i');
  await expect(ph.locator('.ph-emp')).toHaveText(/^sample φ\(t\) = \d+(\.\d+)? [+−] \d+(\.\d+)?i$/);
  const head = await ph.locator('.ph-head').innerText();
  expect(head).not.toMatch(/\d,\d/);
});

import { expect, test } from '@playwright/test';

const targetViewport = [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 844 }],
];
const observed = dock => dock.getByRole('table', { name: 'Readouts' }).locator('tbody tr td:nth-child(2)');
const stop = dock => dock.getByRole('button', { name: 'Stop the experiment', exact: true });
const play = dock => dock.getByRole('button', { name: 'Play the experiment', exact: true });
const disclosure = (dock, name) => dock.locator('summary').filter({ hasText: name });
const sampleSize = dock => dock.getByRole('textbox', { name: /Sample size.*typed value/i });
const readoutReady = dock => expect(observed(dock).first()).toHaveText(/\d/);

async function openDistribution(page, activate) {
  await page.goto('/');
  const orbits = page.getByRole('navigation', { name: 'Lecture orbits' });
  const variables = orbits.locator('a[href="#orbit/variables"]');
  await activate(variables);
  const card = page.locator('a[data-station-id="distribution"]');
  await activate(card);
  const dock = page.getByTestId('station-dock');
  await readoutReady(dock);
  return { card, dock };
}

async function assertNoOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

function recordErrors(page) {
  const errors = [];
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', error => errors.push(error.message));
  return errors;
}

for (const [device, viewport] of targetViewport) {
  test(`#294 ${device}: home through model, pause, comparison, theory and return`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    const errors = recordErrors(page);
    const { card, dock } = await openDistribution(page, async (link) => {
      await assertNoOverflow(page);
      if (await link.getAttribute('data-station-id') === 'distribution') {
        await testInfo.attach(`current-home-${device}`, { body: await page.screenshot(), contentType: 'image/png' });
      }
      await link.click();
    });
    await stop(dock).click();
    await expect(play(dock)).toHaveAttribute('aria-pressed', 'true');
    await testInfo.attach(`current-explorer-${device}`, { body: await page.screenshot(), contentType: 'image/png' });
    const law = dock.getByRole('radio', { name: 'exponential', exact: true });
    await law.click();
    await expect(law).toHaveAttribute('aria-checked', 'true');
    const size = sampleSize(dock);
    await size.fill('256');
    await size.press('Enter');
    await expect(page).toHaveURL(/[?&]n=256(?:&|$)/);

    await disclosure(dock, 'Reproducibility & tools').click();
    const snap = dock.getByRole('button', { name: 'Take a snapshot of this draw' });
    await snap.click();
    await size.fill('512');
    await size.press('Enter');
    await expect(page).toHaveURL(/[?&]n=512(?:&|$)/);
    const overlay = dock.getByRole('button', { name: 'Snapshot A on the chart' });
    await expect(overlay).toHaveAttribute('aria-pressed', 'true');
    await overlay.click();
    await expect(overlay).toHaveAttribute('aria-pressed', 'false');
    await overlay.click();
    await expect(overlay).toHaveAttribute('aria-pressed', 'true');
    await disclosure(dock, 'Why this happens').click();
    await expect(dock.locator('details[open] .katex').last()).toBeVisible();
    await assertNoOverflow(page);

    await page.keyboard.press('Escape');
    await expect(dock).toBeHidden();
    await expect(card).toBeFocused();
    await assertNoOverflow(page);
    expect(errors).toEqual([]);
  });
}

async function tabTo(page, locator) {
  for (let step = 0; step < 80; step++) {
    if (await locator.evaluate(node => node.matches(':focus'))) {
      expect(await locator.evaluate(node => node.matches(':focus-visible'))).toBe(true);
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab order did not reach ${locator}`);
}

test('#294 keyboard: focus, native disclosures and return', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { card, dock } = await openDistribution(page, async link => {
    await tabTo(page, link);
    await page.keyboard.press('Enter');
  });
  await tabTo(page, play(dock));
  await page.keyboard.press('Space');
  await expect(stop(dock)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(play(dock)).toHaveAttribute('aria-pressed', 'true');

  const selectedLaw = dock.getByRole('radio', { checked: true }).first();
  await tabTo(page, selectedLaw);
  await page.keyboard.press('2');
  await expect(dock.getByRole('radio', { name: 'exponential', exact: true })).toBeFocused();
  const size = sampleSize(dock);
  await tabTo(page, size);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('512');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/[?&]n=512(?:&|$)/);

  const why = disclosure(dock, 'Why this happens');
  const details = dock.locator('details').filter({ has: page.locator('summary').filter({ hasText: 'Why this happens' }) });
  await expect(details).not.toHaveAttribute('open', '');
  await tabTo(page, why);
  expect(await why.evaluate(node => parseFloat(getComputedStyle(node).outlineWidth))).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect(details).toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(details).not.toHaveAttribute('open', '');
  await page.keyboard.press('Escape');
  await expect(dock).toBeHidden();
  await expect(card).toBeFocused();
  expect(await card.evaluate(node => node.matches(':focus-visible'))).toBe(true);
});

test('#294 reduced motion and 4× CPU: deterministic replay and paused lifecycle', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const cdp = await page.context().newCDPSession(page);
  const errors = recordErrors(page);
  const readSeed = async () => new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('seed');
  const run = async (rate) => {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const started = performance.now();
    await page.goto('/#station/distribution?seed=17&law=2&n=512');
    const dock = page.getByTestId('station-dock');
    await readoutReady(dock);
    const readyMs = Math.round(performance.now() - started);
    await expect(play(dock)).toHaveAttribute('aria-pressed', 'true');
    const values = await observed(dock).allTextContents();
    await expect.poll(readSeed).toBe('17');
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1000)));
    expect(await readSeed()).toBe('17');
    expect(await observed(dock).allTextContents()).toEqual(values);
    return { rate, readyMs, seedStayedPaused: true, values };
  };
  try {
    const baseline = await run(1);
    await page.goto('about:blank');
    const throttled = await run(4);
    expect(throttled.values).toEqual(baseline.values);
    await testInfo.attach('responsiveness-and-lifecycle', {
      body: JSON.stringify({ baseline, throttled, consoleErrors: errors }, null, 2),
      contentType: 'application/json',
    });
    expect(errors).toEqual([]);
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
});

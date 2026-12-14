import { expect, test } from '@playwright/test';

test('the globe always turns on a full-screen stage with no pause or mode buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#orbit/statistics');
  await expect(page.getByRole('heading', { name: 'Orbital laboratory' })).toBeVisible();
  const globe = page.getByRole('img', { name: /Earth point cloud/ });
  await expect(globe).toBeVisible();
  const frame = () => globe.evaluate((node) => node.toDataURL());
  const first = await frame();
  await expect.poll(frame).not.toBe(first);
  const tintedPixels = await globe.evaluate((canvas) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let tinted = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 0 && (Math.abs(data[i] - data[i + 1]) > 2 || Math.abs(data[i + 1] - data[i + 2]) > 2))
        tinted++;
    }
    return tinted;
  });
  expect(tintedPixels).toBe(0);
  await expect(page.locator('.orbit-link-trace')).toHaveCount(6);
  await expect(page.locator('.orbit-link-focal')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Globe controls' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /motion|Wireframe/ })).toHaveCount(0);
  // The scene fills the viewport; the station cards and the HUD float over it.
  const stage = await page.locator('.orbital-field').boundingBox();
  expect(stage).toEqual({ x: 0, y: 0, width: 1600, height: 900 });
  // The globe is the scene's centre and fills about two thirds of the height (a third of the viewport height is its
  // radius). Its box is the diameter; the plate canvas around it is 2.8 radii square, so the glow is never cut.
  const disc = await page.locator('.orbital-disc').boundingBox();
  expect(Math.abs(disc.width - 0.66 * 900)).toBeLessThan(2);
  expect(Math.abs(disc.x + disc.width / 2 - 800)).toBeLessThan(2);
  expect(Math.abs(disc.y + disc.height / 2 - 450)).toBeLessThan(2);
  const plate = await page.locator('.orbital-disc .plate-canvas').boundingBox();
  expect(Math.abs(plate.width - disc.width * 1.4)).toBeLessThan(2);
  // A drag nudges the Earth and it keeps turning on its own afterwards.
  await page.mouse.move(800, 450);
  await page.mouse.down();
  await page.mouse.move(860, 450, { steps: 4 });
  await page.mouse.up();
  const after = await frame();
  await expect.poll(frame).not.toBe(after);
  // An open station sits over the live scene, and the Earth keeps turning behind it.
  await page.locator('.orbital-nodes a').first().click();
  const dock = await page.getByTestId('station-dock').boundingBox();
  expect(dock.width).toBeGreaterThan(1400);
  const behind = await frame();
  await expect.poll(frame).not.toBe(behind);
});

test('all six orbital windows are direct entry links and preserve the last opened channel', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const [orbit, name] of [
    ['II Random variables', 'Distribution Explorer'],
    ['III Limit theorems', 'Convergence'],
  ]) {
    await page.getByRole('navigation', { name: 'Lecture orbits' }).getByRole('link', { name: orbit }).click();
    const node = page.locator('.orbital-nodes').getByRole('link', { name: new RegExp('^' + name + '(?! Laboratory)') });
    await node.focus();
    await expect(node).toHaveAttribute('data-active', 'true');
    await node.press('Enter');
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(node).toBeFocused();
    // Only the legacy prototype windows keep a saved preview and a "Last opened" mark (the Explorer is a kernel station since #91).
    if (name === 'Convergence') await expect(node).toHaveAccessibleName(/Last opened/);
  }
  await page.reload();
  await expect(page.locator('[data-module="convergence"]')).toHaveAccessibleName(/Last opened/);
});

test('narrow screens keep all connected windows and immediate static previews', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const globe = page.getByRole('img', { name: /Earth point cloud/ });
  await expect(globe).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = await globe.evaluate((node) => node.toDataURL());
  await page.waitForTimeout(210);
  expect(await globe.evaluate((node) => node.toDataURL())).toBe(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(page.locator('.orbit-link-trace')).toHaveCount(6); // one trace per station of the second orbit (six since #131, #132)
  // Orbit II has no legacy preview window since #91 (the Explorer is a kernel station); nothing there animates.
  await expect(page.locator('.orbit-preview[data-motion="true"]')).toHaveCount(0);
  await page.getByRole('link', { name: /^Distribution Explorer/ }).click();
  await expect(page.getByRole('button', { name: /(Play|Stop) the experiment/ })).toBeVisible();
});

test('the active sample updates unvisited examples', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Model', { exact: true }).selectOption('uniform');
  await page.getByRole('button', { name: 'Resample' }).click();
  await expect(page.locator('.orbit-console .session-source')).toContainText('2049');
  await page.getByRole('link', { name: 'III Limit theorems' }).click();
  const convergence = page.locator('[data-module="convergence"]');
  await expect(convergence).toHaveAccessibleName(/\bDemo\b.*Uniform, seed 2049/);
  await convergence.click();
  await expect(page.locator('.method-desk .session-source')).toContainText('seed 2049');
});

test('static preference changes live and the notes drawer restores focus', async ({ page }) => {
  await page.goto('/');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.orbital-field')).toHaveAttribute('data-playing', 'false');
  await page.getByRole('link', { name: 'About the lab' }).click();
  await expect(page.getByRole('heading', { name: 'About the lab', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'About the lab' })).toBeFocused();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('.orbital-field')).toHaveAttribute('data-playing', 'true');
});

test('the secondary trefoil study retains a working fallback and CDF readout', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === 'webgl2' ? null : getContext.call(this, kind, ...args);
    };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#record');
  await expect(page.getByText('Geometric study · Trefoil')).toBeVisible();
  const probe = page.getByRole('button', { name: 'Inspect next draw' });
  await expect(probe).toContainText('F(x) = 0.735');
  await probe.click();
  await expect(probe).toContainText('F(x) = 0.913');
  await expect(page.getByRole('img', { name: /Trefoil knot/ })).toBeVisible();
});

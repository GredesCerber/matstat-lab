import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const width of [360, 390, 768, 1440]) {
  test(`archival portrait opens, enlarges and returns to the lecture at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#lecture/6/3');
    const trigger = page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' });
    await expect(trigger).toBeEnabled();
    const slot = await trigger.boundingBox();
    await trigger.click();
    const viewer = page.getByRole('dialog', { name: 'Carl Friedrich Gauss', exact: true });
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('img')).toBeVisible();
    await expect(viewer.getByRole('link', { name: 'Wikimedia Commons' })).toBeVisible();
    await expect(viewer.getByRole('button', { name: 'Close portrait' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('p');
    await expect(page).toHaveURL(/#lecture\/6\/3$/);
    await expect(page.locator('html')).not.toHaveAttribute('data-present', '');
    const zoom = viewer.getByRole('button', { name: 'Enlarge portrait' });
    await zoom.click();
    await expect(zoom).toHaveAttribute('aria-pressed', 'true');
    await expect(viewer.locator('.portrait-viewer-image')).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
    const stage = viewer.locator('.portrait-viewer-stage');
    await expect.poll(() => stage.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await stage.evaluate((el) => { el.scrollTop = 100; el.scrollLeft = 100; });
    expect(await stage.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await viewer.getByRole('button', { name: 'Fit portrait' }).click();
    await expect(stage).toHaveJSProperty('scrollTop', 0);
    const bounds = await viewer.locator('.portrait-viewer-panel').boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(900);
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('Tab');
      expect(await viewer.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    if (width === 1440) {
      const audit = await new AxeBuilder({ page }).include('.portrait-viewer').analyze();
      expect(audit.violations).toEqual([]);
    }
    await page.keyboard.press('Escape');
    await expect(viewer).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(page.getByTestId('lecture-player')).toBeVisible();
    expect(await trigger.boundingBox()).toEqual(slot);
    await trigger.press('Enter');
    await expect(viewer).toBeVisible();
    await viewer.getByRole('button', { name: 'Close portrait' }).click();
    await expect(viewer).not.toBeVisible();
  });
}

test('a missing or unverified likeness never fetches or renders generated ASCII art', async ({ page }) => {
  const textRequests = [];
  page.on('request', (r) => { if (/\/portraits\/.*\.txt/.test(r.url())) textRequests.push(r.url()); });
  await page.route('**/portraits/*.txt', (route) => route.fulfill({ contentType: 'text/plain', body: 'FAKE GENERATED PORTRAIT' }));
  await page.route('**/portraits/gauss.webp', (route) => route.fulfill({ status: 404 }));
  for (const [step, slug] of [['6/3', 'gauss'], ['1/15', 'kerrich']]) {
    await page.goto(`/#lecture/${step}`);
    const portrait = page.locator(`.portrait[data-slug="${slug}"]`);
    await expect(portrait).toHaveAttribute('data-state', 'placeholder');
    await expect(portrait.locator('.portrait-placeholder')).toBeVisible();
    await expect(portrait.locator('button')).toHaveCount(0);
    await expect(portrait).not.toContainText('.txt');
    await expect(portrait.locator('pre')).toHaveCount(0);
  }
  expect(textRequests).toEqual([]);
});

test('the brief signal reveal settles without moving the slot and reduced motion removes the glitch', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/#lecture/6/3');
  const trigger = page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' });
  await expect(trigger).toBeEnabled();
  const result = await trigger.evaluate(async (button) => {
    const image = button.querySelector('img');
    const sample = [];
    button.dataset.ready = 'false';
    void button.offsetWidth;
    button.dataset.ready = 'true';
    const start = performance.now();
    const animations = button.getAnimations({ subtree: true });
    const names = animations.map((animation) => animation.animationName);
    while (performance.now() - start < 450) {
      const rect = button.getBoundingClientRect();
      sample.push([rect.width, rect.height]);
      await new Promise(requestAnimationFrame);
    }
    return { names, sizes: new Set(sample.map(String)).size, running: button.getAnimations({ subtree: true }).length,
      opacity: getComputedStyle(image).opacity };
  });
  expect(result.names).toContain('portrait-signal-slice');
  expect(result.sizes).toBe(1);
  expect(result.running).toBe(0);
  expect(result.opacity).toBe('1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await trigger.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test('backdrop, rapid close and hash navigation leave no modal or scroll lock behind', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  const trigger = page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await page.mouse.click(4, 4);
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
  await trigger.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
  await trigger.click();
  await page.evaluate(() => { location.hash = '#lecture/6/4'; });
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('a tap opens the viewer, scrolls the zoomed image and the backdrop tap closes it', async ({ page }) => {
    await page.goto('/#lecture/6/3');
    const trigger = page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' });
    await expect(trigger).toBeEnabled();
    const box = await trigger.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await trigger.tap();
    const viewer = page.getByRole('dialog', { name: 'Carl Friedrich Gauss', exact: true });
    await expect(viewer).toBeVisible();
    await viewer.getByRole('button', { name: 'Enlarge portrait' }).tap();
    const stage = viewer.locator('.portrait-viewer-stage');
    await expect.poll(() => stage.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.touchscreen.tap(3, 3);
    await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

test('the portrait button keeps the exact size of the placeholder slot', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const step of ['6/3', '3/6']) {
    await page.unroute('**/portraits/*.webp');
    await page.goto(`/#lecture/${step}`);
    const portrait = page.locator('.portrait').first();
    const trigger = portrait.locator('.portrait-trigger');
    await expect(trigger).toBeVisible();
    const withImage = await trigger.boundingBox();
    const key = await portrait.getAttribute('data-slug');
    await page.route('**/portraits/*.webp', (route) => route.fulfill({ status: 404 }));
    await page.reload();
    const placeholder = page.locator(`.portrait[data-slug="${key}"] .portrait-placeholder`);
    await expect(placeholder).toBeVisible();
    const stub = await placeholder.boundingBox();
    expect([withImage.width, withImage.height]).toEqual([stub.width, stub.height]);
  }
});

test('selecting caption text and releasing on the backdrop does not close the viewer', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  const trigger = page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const viewer = page.locator('dialog.portrait-viewer');
  await expect(viewer).toBeVisible();
  const caption = await viewer.locator('.portrait-viewer-caption p').first().boundingBox();
  await page.mouse.move(caption.x + 4, caption.y + caption.height / 2);
  await page.mouse.down();
  await page.mouse.move(4, 4, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(viewer).toHaveCount(1);
  await expect(viewer).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(viewer).toHaveCount(0);
});

test('a portrait that fails to load while the viewer is open leaves no stuck dialog', async ({ page }) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/portraits/gauss.webp', async (route) => { await gate; await route.abort(); });
  await page.goto('/#lecture/6/3');
  await page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' }).click();
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(1);
  release();
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
  await expect(page.locator('.portrait[data-slug="gauss"]')).toHaveAttribute('data-state', 'placeholder');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#lecture\/6\/4$/);
});

test('Escape in the viewer closes only the portrait and keeps the lecture step', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  await page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(0);
  await expect(page).toHaveURL(/#lecture\/6\/3$/);
  await expect(page.getByTestId('lecture-player')).toBeVisible();
});

test('page scroll and the lecture step stay put while the viewer is open', async ({ page }) => {
  await page.goto('/#lecture/6/3');
  await page.getByRole('button', { name: 'View portrait: Carl Friedrich Gauss' }).click();
  const before = await page.evaluate(() => [scrollY, ...[...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => e.scrollTop)]);
  await page.mouse.move(40, 400);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  await expect(page.locator('dialog.portrait-viewer')).toHaveCount(1);
  await expect(page).toHaveURL(/#lecture\/6\/3$/);
  const after = await page.evaluate(() => [scrollY, ...[...document.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => e.scrollTop)]);
  expect(after).toEqual(before);
});

test('a disputed likeness is labelled as such and cites its source', async ({ page }) => {
  await page.goto('/#lecture/2/6');
  await page.getByRole('button', { name: 'View portrait: Thomas Bayes' }).click();
  const viewer = page.getByRole('dialog', { name: 'Thomas Bayes', exact: true });
  await expect(viewer).toContainText('Identity disputed');
  await expect(viewer).toContainText('Rights not verified');
  await expect(viewer.getByRole('link', { name: /MacTutor/ })).toBeVisible();
});

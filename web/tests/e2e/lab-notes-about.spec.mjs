// #391: the notes drawer is reference text ("About the lab"); it must open, be labelled in both languages,
// and stay readable without horizontal scrolling on a phone and a tablet.
import { expect, test } from '@playwright/test';

const EN_LABEL = 'About the lab';
const RU_LABEL = 'О лаборатории';

async function openAbout(page) {
  await page.goto('/');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // #336: on a narrow screen the link sits in the header's overflow menu.
  const link = page.getByRole('link', { name: EN_LABEL });
  if (!(await link.isVisible())) await page.locator('.lab-bar .lab-more').click();
  await link.click();
  const drawer = page.locator('[data-testid="drawer-notes"]');
  await expect(page.getByRole('heading', { name: EN_LABEL, exact: true })).toBeVisible();
  return drawer;
}

test('the header label opens a panel titled "About the lab" in English', async ({ page }) => {
  await openAbout(page);
  await expect(page.getByText('Geometric studies')).toBeVisible();
  await expect(page.getByText('Reading the sample')).toBeVisible();
  // The panel no longer offers a text field: it is reference text.
  await expect(page.locator('[data-testid="drawer-notes"] textarea, [data-testid="drawer-notes"] input')).toHaveCount(0);
});

test('the panel names no element that is missing from the scene, and defines F(x) and n - 1', async ({ page }) => {
  const drawer = await openAbout(page);
  const text = await drawer.innerText();
  expect(text).not.toContain('ASCII satellites');
  expect(text).not.toContain('yellow cross-section');
  expect(text).toContain('distribution function');
  expect(text).toContain('number of observations minus one');
});

test('the same panel is labelled and written in Russian', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('statum-lab:lang', 'ru'));
  await page.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('link', { name: RU_LABEL }).click();
  await expect(page.getByRole('heading', { name: RU_LABEL, exact: true })).toBeVisible();
  const text = await page.locator('[data-testid="drawer-notes"]').innerText();
  expect(text).toMatch(/[А-Яа-яЁё]/);
  expect(text).not.toContain('ASCII satellites');
});

for (const [name, width, height] of [['phone 390x844', 390, 844], ['tablet 768x1024', 768, 1024]]) {
  test(`the panel reads without horizontal scrolling at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openAbout(page);
    const metrics = await page.locator('[data-testid="drawer-notes"]').evaluate((el) => {
      const body = el.querySelector('.lab-notes-body') ?? el;
      return { panel: el.scrollWidth - el.clientWidth, body: body.scrollWidth - body.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(metrics.panel).toBeLessThanOrEqual(1);
    expect(metrics.body).toBeLessThanOrEqual(1);
    expect(metrics.page).toBeLessThanOrEqual(1);
  });
}

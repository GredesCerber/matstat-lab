import { expect, test } from '@playwright/test';

// #380: one status vocabulary. A station's "Demonstration" state (its kernel exists) and a lecture's draft state
// (its script is marked draft) come from different sources and carry different labels, and a draft lecture explains
// itself to a first-time student in the lecture index and in the lecture header.

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function setLanguage(page, lang) {
  await page.addInitScript((value) => localStorage.setItem('statum-lab:lang', value), lang);
}

test('(en) the station card of lecture 5 does not claim "Ready" while lecture 5 is a draft', async ({ page }) => {
  await page.goto('/#orbit/variables');
  const card = page.locator('[data-station-id="distribution"]');
  await expect(card).toBeVisible();
  const label = await card.getAttribute('aria-label');
  expect(label).not.toMatch(/Ready/);
  expect(label).toContain('Demonstration available.');
  // The visible station tag names the experiment, not the lecture: it never reads as a lecture status.
  await expect(card.locator('.orbit-preview-provenance')).toContainText('Demonstration');
  await expect(card.locator('.orbit-preview-provenance')).not.toContainText(/draft|Ready/i);
});

test('(ru) the station card does not say "Готова" for lecture 5', async ({ page }) => {
  await setLanguage(page, 'ru');
  await page.goto('/#orbit/variables');
  const card = page.locator('[data-station-id="distribution"]');
  await expect(card).toBeVisible();
  const label = await card.getAttribute('aria-label');
  expect(label).not.toContain('Готова');
  expect(label).toContain('Демонстрация доступна.');
  await expect(card.locator('.orbit-preview-provenance')).not.toContainText('черновик');
});

test('(en) a draft lecture in the index has a one-line explanation of the draft tag', async ({ page }) => {
  await page.goto('/#lectures');
  const drawer = page.getByTestId('drawer-lectures');
  await expect(drawer).toBeVisible();
  const l05 = drawer.getByRole('link', { name: /L05/ });
  await expect(l05.locator('.lecture-list-meta')).toContainText('draft');
  await expect(l05.locator('.lecture-list-draft-note')).toHaveText('Being revised; the text may change.');
  // A ready lecture has the tag neither way.
  const l03 = drawer.getByRole('link', { name: /L03/ });
  await expect(l03.locator('.lecture-list-draft-note')).toHaveCount(0);
});

test('(ru) the lecture index explains the draft tag in Russian', async ({ page }) => {
  await setLanguage(page, 'ru');
  await page.goto('/#lectures');
  const drawer = page.getByTestId('drawer-lectures');
  await expect(drawer).toBeVisible();
  const l05 = drawer.getByRole('link', { name: /Л05/ });
  await expect(l05.locator('.lecture-list-meta')).toContainText('черновик');
  await expect(l05.locator('.lecture-list-draft-note')).toHaveText('Лекция дорабатывается, текст может измениться.');
});

test('(en) the header of lecture 5 explains the draft and no longer says "DRAFT SCRIPT" alone', async ({ page }) => {
  await page.goto('/#lecture/5/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toBeVisible();
  await expect(dock).toContainText('DRAFT');
  await expect(dock).not.toContainText('DRAFT SCRIPT');
  await expect(dock.locator('.scene-dock-lead')).toHaveText('Draft: this lecture is being revised, so its text may change.');
});

test('(ru) the header of lecture 5 explains the draft in Russian', async ({ page }) => {
  await setLanguage(page, 'ru');
  await page.goto('/#lecture/5/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toBeVisible();
  await expect(dock).not.toContainText('СЦЕНАРИЯ');
  await expect(dock.locator('.scene-dock-lead')).toHaveText('Черновик: лекция дорабатывается, текст может измениться.');
});

test('(en) a ready lecture shows no draft explanation in its header', async ({ page }) => {
  await page.goto('/#lecture/3/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toBeVisible();
  await expect(dock).not.toContainText('DRAFT');
  await expect(dock.locator('.scene-dock-lead')).toHaveCount(0);
});

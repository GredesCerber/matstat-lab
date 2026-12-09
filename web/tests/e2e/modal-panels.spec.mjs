import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { stations } from '../../src/app/stations/catalog.ts';

// #335: an open station or lecture is a modal dialog for the keyboard and for assistive technology.
const byId = (id) => stations.find((s) => s.id === id);
const orbitOf = (id) => byId(id).orbit;

async function openFromCard(page, id) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/#orbit/${orbitOf(id)}`);
  const card = page.locator(`.orbit-node[data-orbit-id="${id}"] a`).first();
  await expect(card).toBeVisible();
  await card.click();
  return card;
}

test('a station opened from a home card is a modal dialog named by its title, with the page behind it inert', async ({ page }) => {
  await openFromCard(page, 'clt');
  const dock = page.getByTestId('station-dock');
  await expect(dock).toBeVisible();
  await expect(dock).toHaveAttribute('role', 'dialog');
  await expect(dock).toHaveAttribute('aria-modal', 'true');
  const title = (await dock.locator('h2#dock-title').innerText()).trim();
  await expect(page.getByRole('dialog', { name: title, exact: true })).toBeVisible();
  const open = await page.evaluate(() => [...document.querySelectorAll('body *')]
    .filter((el) => el.matches('a[href], button, input, select, textarea') && !el.closest('.scene-dock, .lab-bar'))
    .filter((el) => !el.closest('[inert]')).length);
  expect(open).toBe(0);
});

test('a lecture is a modal dialog too', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#lecture/1/1');
  const dock = page.getByTestId('lecture-dock');
  await expect(dock).toHaveAttribute('role', 'dialog');
  await expect(dock).toHaveAttribute('aria-modal', 'true');
  const title = (await dock.locator('h2#dock-title').innerText()).trim();
  await expect(page.getByRole('dialog', { name: title, exact: true })).toBeVisible();
});

for (const [kind, hash] of [['station', '#station/clt'], ['lecture', '#lecture/1/1']]) {
  test(`Tab and Shift+Tab never leave an open ${kind}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`/${hash}`);
    const dock = page.getByTestId(`${kind}-dock`);
    await expect(dock).toBeVisible();
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 60; i++) {
        const prev = await page.evaluate(() => { const e = document.activeElement; return `${e?.tagName}.${e?.className}|${(e?.textContent || '').slice(0, 30)}|${e?.getAttribute('aria-label')}`; });
        await page.keyboard.press(key);
        const where = await page.evaluate(() => {
          const el = document.activeElement;
          return el?.closest('.scene-dock') ? null : `${el?.tagName}.${el?.className} #${el?.id}`;
        });
        expect(where, `${key} #${i + 1}: focus left the panel (was on ${prev})`).toBeNull();
      }
    }
  });
}

test('Escape closes a station and focus returns to the card that opened it', async ({ page }) => {
  const card = await openFromCard(page, 'clt');
  await expect(page.getByTestId('station-dock')).toBeVisible();
  await page.locator('h2#dock-title').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('station-dock')).toHaveCount(0);
  await expect(card).toBeFocused();
});

for (const [name, viewport] of [['1366x768', { width: 1366, height: 768 }], ['390x844', { width: 390, height: 844 }]]) {
  for (const id of ['distribution', 'clt', 'darts']) {
    test(`${id} at ${name} has no serious or critical axe violations`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await page.goto(`/#station/${id}`);
      const dock = page.getByTestId('station-dock');
      await expect(dock).toBeVisible();
      await expect(dock.locator('.readouts, .method-value').first()).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }
}

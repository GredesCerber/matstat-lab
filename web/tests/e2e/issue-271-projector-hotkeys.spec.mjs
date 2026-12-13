import { expect, test } from '@playwright/test';

// #271: an instructor runs a lab from the keyboard. Space starts or pauses, R starts over, ↑ and ↓ move n one step on
// its 1-2-5 scale, B opens the comparison with the last saved run and ? lists the keys (Escape closes the list and
// focus goes back). R, ↑, ↓ and B need keyboard focus in the lab; with focus on the page they keep their usual meaning
// (↑ and ↓ scroll). In a text or number field the same keys type into the field and do not control the lab.
const URL = '/#station/distribution?seed=4&law=0&n=500';

async function openStation(page, url = URL) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('.readouts, .method-value').first()).toBeVisible();
  return dock;
}

async function openTools(dock) {
  const fold = dock.locator('details.instrument-disclosure').filter({ hasText: /Reproducibility & tools|Воспроизводимость и инструменты/ });
  await expect(async () => {
    await fold.evaluate((d) => { d.open = true; });
    await expect(fold.locator('.instrument-disclosure-body')).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test('#271 AC1: Space starts and pauses, R starts over, ↑ and ↓ move n one step on its scale', async ({ page }) => {
  const dock = await openStation(page);
  const status = dock.locator('.autoplay-status');
  await expect(status).toContainText('Stopped');
  await page.locator('body').focus();

  await page.keyboard.press('Space');
  await expect(status).not.toContainText('Stopped');
  await page.keyboard.press('Space');
  await expect(status).toContainText('Stopped');

  const n = dock.locator('#p-n');
  await expect(n).toHaveValue('500');
  // keyboard focus in the lab: on one of its buttons
  await dock.getByRole('button', { name: 'Play the experiment' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(n).toHaveValue('1000');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(n).toHaveValue('200');
  await expect(page).toHaveURL(/n=200/);

  // R: a fresh experiment on the next seed, from its first draw, playing.
  await page.keyboard.press('r');
  await expect(status).not.toContainText('Stopped');
  await page.keyboard.press('Space');
  await expect(page).not.toHaveURL(/seed=4&/);
});

test('#271 AC1: with focus outside the lab, ↑ ↓ R and B keep their usual meaning; ? still lists the keys', async ({ page }) => {
  const dock = await openStation(page);
  const status = dock.locator('.autoplay-status');
  await page.evaluate(() => {
    document.activeElement?.blur();
    // added after the lab's own listener, so it sees what the lab did with the key
    window.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') window.__arrowDown = e.defaultPrevented; });
  });
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => page.evaluate(() => window.__arrowDown)).toBe(false); // the page scrolls as usual
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('r');
  await page.keyboard.press('b');
  await expect(dock.locator('#p-n')).toHaveValue('500');
  await expect(status).toContainText('Stopped');
  await expect(page.getByTestId('run-journal')).toHaveCount(0);
  await page.keyboard.press('?');
  await expect(page.getByTestId('lab-keys')).toBeVisible();
});

test('#271 AC1: the keys also work while a lab button has focus', async ({ page }) => {
  const dock = await openStation(page);
  await dock.getByRole('button', { name: 'Play the experiment' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(dock.locator('#p-n')).toHaveValue('1000');
  await page.keyboard.press('?');
  await expect(page.getByTestId('lab-keys')).toBeVisible();
});

test('#271 AC1: B opens the comparison of the run on screen with the last saved run', async ({ page }) => {
  const dock = await openStation(page);
  const play = dock.getByRole('button', { name: /Play the experiment|Stop the experiment/ });
  await play.focus();
  await page.keyboard.press('b');
  const journal = page.getByTestId('run-journal');
  await expect(journal).toBeVisible();
  await expect(journal).toContainText('No saved run of this station yet');
  await page.keyboard.press('Escape');
  await expect(journal).toHaveCount(0);

  await openTools(dock);
  await dock.getByRole('button', { name: 'Save to journal' }).click();
  await expect(dock.getByRole('status').filter({ hasText: 'Saved to the journal: seed 4.' })).toBeVisible();
  await page.locator('body').focus();
  await page.keyboard.press('n'); // one more draw: seed 5
  await expect(dock.locator('.autoplay-status')).toContainText('seed 5');
  await play.focus();
  await page.keyboard.press('b');
  const view = page.getByTestId('journal-compare');
  await expect(view).toBeVisible();
  await expect(view.locator('.chart-key.tone-ghost-a')).toContainText('A · seed 4');
  await expect(view.locator('.chart-key.tone-ghost-b')).toContainText('B · this run · seed 5');
  await expect(view.getByRole('table', { name: 'A/B readouts' })).toBeVisible();
});

test('#271 AC2: in a text or number field the keys type into the field and do not control the lab', async ({ page }) => {
  const dock = await openStation(page);
  const status = dock.locator('.autoplay-status');
  const typed = dock.getByLabel('Sample size n, typed value');
  await typed.focus();
  // ↑ in the number box is the box's own step (500 → 501), not the lab's scale (500 → 1000).
  await page.keyboard.press('ArrowUp');
  await expect(dock.locator('#p-n')).toHaveValue('501');
  await typed.fill('');
  await typed.pressSequentially('7 rb?');
  await expect(typed).toHaveValue('7 rb?');
  await expect(status).toContainText('Stopped');
  await expect(page.getByTestId('lab-keys')).toHaveCount(0);
  await expect(page.getByTestId('run-journal')).toHaveCount(0);

  await openTools(dock);
  const seed = dock.locator('#station-seed');
  await seed.fill('');
  await seed.pressSequentially('rb?');
  await expect(seed).toHaveValue('rb?');
  await expect(status).toContainText('Stopped');
  await expect(page.getByTestId('lab-keys')).toHaveCount(0);
});

for (const station of ['distribution', 'moments', 'convergence']) {
  test(`#271 AC3: ? lists every key in ${station}; Escape closes the list and focus returns`, async ({ page }) => {
    const dock = await openStation(page, `/#station/${station}`);
    const play = dock.getByRole('button', { name: /Play the experiment|Stop the experiment/ }).first();
    await play.focus();
    await page.keyboard.press('?');
    const keys = page.getByTestId('lab-keys');
    await expect(keys.getByRole('heading', { name: 'Keyboard keys' })).toBeVisible();
    const kbd = (k) => keys.locator('kbd').filter({ hasText: new RegExp(`^${k.replace(/[?]/g, '\\?')}$`) });
    for (const k of ['Space', 'N', 'R', '?', 'Esc']) await expect(kbd(k)).toHaveCount(1);
    if (station !== 'convergence') for (const k of ['↑', '↓', 'B', 'S', '←', '→']) await expect(kbd(k)).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(keys).toHaveCount(0);
    await expect(play).toBeFocused();
    await expect(page.getByTestId('station-dock')).toBeVisible(); // Escape closed the list, not the station
  });
}

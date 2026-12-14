import { expect, test } from '@playwright/test';

// #579 review: a person's own draw (N, ←, →) lands at once and is exactly one draw, also right after an autoplay tick
// or while a tick is still pending; pausing never lets a pending tick add a draw.
const URL = '/#station/distribution?seed=40&law=0&n=500';

const seedOf = (page) => page.evaluate(() => Number(document.querySelector('#station-seed')?.value));

async function open(page, reduced) {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.goto(URL);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('.readouts, .method-value').first()).toBeVisible();
  await page.locator('body').focus();
  return dock;
}

test('#579 stopped: ← then → is one draw back and one forward, each landing at once and deterministic', async ({ page }) => {
  const dock = await open(page, true);
  await expect(dock.locator('.autoplay-status')).toContainText('Stopped');
  const s0 = await seedOf(page);
  await page.keyboard.press('n');
  await expect.poll(() => seedOf(page)).toBe(s0 + 1);
  await page.keyboard.press('n');
  await expect.poll(() => seedOf(page)).toBe(s0 + 2);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => seedOf(page)).toBe(s0 + 1);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => seedOf(page)).toBe(s0 + 2);
  await page.waitForTimeout(1500);
  expect(await seedOf(page), 'no extra draw appears by itself').toBe(s0 + 2);
  await expect(dock.locator('.autoplay-status')).toContainText('Stopped');
});

test('#579 playing: N stops and is exactly one draw; no tick follows it', async ({ page }) => {
  const dock = await open(page, false);
  await expect(dock.locator('.autoplay[data-playing]').first()).toHaveAttribute('data-playing', 'true');
  for (let i = 0; i < 3; i++) {
    await dock.locator('.autoplay[data-playing]').first().waitFor();
    if ((await dock.locator('.autoplay[data-playing]').first().getAttribute('data-playing')) !== 'true') await page.keyboard.press('Space');
    await page.waitForTimeout(300 + i * 450); // a different moment of the tick cycle each round
    await page.keyboard.press('n');
    await expect(dock.locator('.autoplay[data-playing]').first()).toHaveAttribute('data-playing', 'false');
    const after = await seedOf(page);
    await page.waitForTimeout(1800);
    expect(await seedOf(page), `round ${i}: nothing draws after N`).toBe(after);
  }
});

test('#579 playing: pausing never lets a pending tick add a draw', async ({ page }) => {
  const dock = await open(page, false);
  const bar = dock.locator('.autoplay[data-playing]').first();
  await expect(bar).toHaveAttribute('data-playing', 'true');
  for (let i = 0; i < 4; i++) {
    if ((await bar.getAttribute('data-playing')) !== 'true') await page.keyboard.press('Space');
    await page.waitForTimeout(200 + i * 330);
    await page.keyboard.press('Space');
    await expect(bar).toHaveAttribute('data-playing', 'false');
    const after = await seedOf(page);
    await page.waitForTimeout(1800);
    expect(await seedOf(page), `round ${i}: nothing draws after Space`).toBe(after);
  }
});

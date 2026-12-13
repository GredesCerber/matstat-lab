import { test, expect } from '@playwright/test';
import { run } from '../../src/app/kernels/lecture-estimation-intervals/kernel.mjs';

// #262: 95 percent belongs to the procedure. The Confidence station's ladder draws 100 intervals against a vertical
// line at the true value, the misses in the signal colour and counted; under it the running coverage meets the nominal
// level and its binomial band; coverage reads hits/R with its error; a violated assumption is named beside the result.
test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: 'reduce' }); });

const table = (dock) => dock.getByRole('table', { name: 'Readouts' });

test('100 intervals against the true value, misses highlighted and counted', async ({ page }) => {
  const seed = 262, params = { n: 8, gamma: 0.9, target: 0, law: 0, R: 1000, view: 1, method: 1 };
  await page.goto(`/#station/confidence?${Object.entries({ seed, ...params }).map(([k, v]) => `${k}=${v}`).join('&')}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  const out = run(params, { seed, station: 'confidence' });
  const misses = out.series.find((s) => s.id === 'missed').x.length;
  const ladder = dock.locator('figure.chart').first();
  await expect(ladder.locator('.chart-series--segment line')).toHaveCount(100, { timeout: 15000 });
  await expect(ladder.locator('.chart-series--segment.tone-accent line')).toHaveCount(misses);
  await expect(ladder.locator('.chart-series--rule line')).toHaveCount(1);
  await expect(ladder.locator('figcaption')).toContainText(`misses (${misses} of 100)`);
  // A miss is drawn in another colour than a covering interval
  if (misses > 0) {
    const [hit, miss] = await Promise.all([
      ladder.locator('.chart-series--segment.tone-muted line').first().evaluate((el) => getComputedStyle(el).stroke),
      ladder.locator('.chart-series--segment.tone-accent line').first().evaluate((el) => getComputedStyle(el).stroke),
    ]);
    expect(miss).not.toBe(hit);
  }
});

test('the running coverage shows the nominal level and its binomial band; coverage reads hits/R with its error', async ({ page }) => {
  const seed = 2620, params = { n: 10, gamma: 0.95, target: 0, law: 0, R: 2000, view: 1, method: 1 };
  await page.goto(`/#station/confidence?${Object.entries({ seed, ...params }).map(([k, v]) => `${k}=${v}`).join('&')}`);
  const dock = page.getByTestId('station-dock');
  await expect(dock.locator('#station-seed')).toHaveValue(String(seed));
  const running = dock.locator('figure.chart').nth(1);
  await expect(running.locator('.chart-series--band')).toHaveCount(1, { timeout: 15000 });
  await expect(running.locator('figcaption')).toContainText('binomial band');
  await expect(running.locator('figcaption')).toContainText('running coverage');
  const out = run(params, { seed, station: 'confidence' });
  const ladder = out.readouts.find((r) => r.key === 'coverage-ladder');
  const hits = /^(\d+)\/2000 hits ± (0\.\d{3})/.exec(ladder.convention);
  const row = table(dock).getByRole('row', { name: /^Coverage, hits/ });
  await expect(row).toContainText(`${hits[1]}/2000 hits ± ${hits[2]} (Monte Carlo SE)`);
  await expect(row).toContainText('Wilson 95% interval');
});

test('a method whose assumption fails says so next to its result', async ({ page }) => {
  await page.goto('/#station/confidence?seed=262&n=30&gamma=0.95&target=1&law=1&R=1000&view=1&method=1');
  const dock = page.getByTestId('station-dock');
  const row = table(dock).getByRole('row', { name: /^Coverage, hits/ });
  await expect(row).toContainText('assumption violated: normality (the law is skewed)', { timeout: 15000 });
});

import { expect, test } from '@playwright/test';

test('Chart observes width across empty/data transitions and resizes', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 700 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });
  await page.goto('/');

  await page.evaluate(async () => {
    const ReactModule = await import('/node_modules/.vite/deps/react.js');
    const React = ReactModule.default;
    const ReactDOM = await import('/node_modules/.vite/deps/react-dom_client.js');
    const { Chart } = await import('/src/app/stations/chart.tsx');
    const container = document.createElement('div');
    container.dataset.chartHarness = '';
    container.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;width:300px;background:#111;padding:8px';
    document.body.append(container);
    const root = ReactDOM.default.createRoot(container);
    const render = (series) => root.render(React.createElement(Chart, { series, width: 680 }));
    window.__chartWidthHarness = { container, root, render };
    render([]);
  });
  await expect(page.locator('[data-chart-harness] .chart-empty')).toBeVisible();

  await page.evaluate(() => window.__chartWidthHarness.render([
    { id: 'sample', kind: 'line', x: [0, 1, 2], y: [0, 1, 0], label: 'sample' },
  ]));
  const svg = page.locator('[data-chart-harness] figure.chart > svg');
  await expect(svg).toBeVisible();
  await page.waitForFunction(() => document.querySelector('[data-chart-harness] figure.chart > svg')?.viewBox.baseVal.width <= 300);
  const narrowWidth = await svg.evaluate((node) => node.viewBox.baseVal.width);
  expect(narrowWidth).toBeGreaterThan(0);

  await page.locator('[data-chart-harness]').evaluate((container) => { container.style.width = '600px'; });
  await page.waitForFunction((previousWidth) => {
    const current = document.querySelector('[data-chart-harness] figure.chart > svg')?.viewBox.baseVal.width;
    return current > previousWidth && current <= 600;
  }, narrowWidth);
  const wideWidth = await svg.evaluate((node) => node.viewBox.baseVal.width);
  expect(wideWidth).toBeGreaterThan(narrowWidth);

  await page.locator('[data-chart-harness]').evaluate((container) => { container.style.width = '900px'; });
  await page.waitForFunction(() =>
    document.querySelector('[data-chart-harness] figure.chart > svg')?.viewBox.baseVal.width === 680);
  expect(await svg.evaluate((node) => node.viewBox.baseVal.width)).toBe(680);

  await page.evaluate(() => window.__chartWidthHarness.render([]));
  await expect(page.locator('[data-chart-harness] .chart-empty')).toBeVisible();
  await page.locator('[data-chart-harness]').evaluate((container) => { container.style.width = '240px'; });
  await page.evaluate(() => window.__chartWidthHarness.render([
    { id: 'sample', kind: 'line', x: [0, 1, 2], y: [0, 1, 0], label: 'sample' },
  ]));
  await page.waitForFunction(() => {
    const current = document.querySelector('[data-chart-harness] figure.chart > svg')?.viewBox.baseVal.width;
    return current > 0 && current <= 240;
  });
  const reattachedWidth = await svg.evaluate((node) => node.viewBox.baseVal.width);
  expect(reattachedWidth).toBeLessThan(wideWidth);

  await page.evaluate(() => window.__chartWidthHarness.root.unmount());
  expect(await page.locator('[data-chart-harness] figure.chart').count()).toBe(0);
  expect(pageErrors).toEqual([]);
});

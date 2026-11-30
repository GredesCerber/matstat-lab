import { chromium } from '@playwright/test';

const [before, after] = process.argv.slice(2);
if (!before || !after) {
  console.error('Usage: node tests/mobile-performance.mjs <baseline-url> <changed-url>');
  process.exit(1);
}

const viewport = { width: 390, height: 844 };
const path = '/#station/sample?seed=193';
const rate = 4;
const captureMs = 4000;
const browser = await chromium.launch({ channel: 'chrome' });

async function measure(label, url) {
  const context = await browser.newContext({
    viewport, isMobile: true, hasTouch: true, reducedMotion: 'no-preference',
  });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    await cdp.send('Performance.enable');
    await page.goto(new URL(path, url).href);
    const dock = page.getByTestId('station-dock');
    await dock.getByRole('table', { name: /Readouts|Показания/ }).waitFor();
    await dock.getByRole('button', { name: /Stop the experiment|Остановить эксперимент/ }).waitFor();
    await page.waitForTimeout(1500);
    const metric = async () => Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
    );
    const initial = await metric();
    const gaps = await page.evaluate((duration) => new Promise((resolve) => {
      const values = [];
      let start;
      let previous;
      function frame(now) {
        start ??= now;
        if (previous !== undefined) values.push(now - previous);
        previous = now;
        if (now - start < duration) requestAnimationFrame(frame);
        else resolve(values.sort((a, b) => a - b));
      }
      requestAnimationFrame(frame);
    }), captureMs);
    const final = await metric();
    const middle = Math.floor(gaps.length / 2);
    const median = gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2;
    return {
      label, frameGaps: gaps.length, medianFrameMs: median,
      scriptMs: 1000 * (final.ScriptDuration - initial.ScriptDuration),
      layoutMs: 1000 * (final.LayoutDuration - initial.LayoutDuration),
    };
  } finally {
    await context.close();
  }
}

try {
  const runs = [];
  for (const [label, url] of [['before', before], ['after', after], ['after', after], ['before', before]]) {
    runs.push(await measure(label, url));
  }
  console.log(JSON.stringify({ browser: browser.version(), viewport, path, rate, captureMs, runs }, null, 2));
} finally {
  await browser.close();
}

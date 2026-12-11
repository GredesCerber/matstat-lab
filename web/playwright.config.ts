import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4175);
const mobileSpec = '**/mobile-layout.spec.mjs';
// #399: lecture chart labels; the spec opens its own 360 and 390 px contexts, so the two phone projects run it
// (the desktop project already runs every spec except mobileSpec).
const phoneLabelSpec = '**/lecture-chart-labels.spec.mjs';
const phoneProjects = ['phone-360', 'phone-390'];
// #524: tests that slow the page CPU (Emulation.setCPUThrottlingRate) miss their time limits while other
// workers load the machine. They run only in the 'cpu-throttled' project: one worker, after every other project.
// tests/unit/e2e-cpu-throttled-project.test.mjs fails if a spec throttles the CPU in a test not listed here.
export const cpuThrottledTests = [
  '#294 reduced motion and 4× CPU: deterministic replay and paused lifecycle',
  'AC3 reduced motion and 4x CPU throttling show the same readouts and record time to first readout',
];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const cpuThrottledGrep = new RegExp(cpuThrottledTests.map(escapeRegExp).join('|'));
// The empty 'e2e-start' project is a dependency of every other project, and 'cpu-throttled' is its teardown.
// Playwright runs a teardown after the setup project and every project that depends on it have finished,
// even when some of their tests failed, and `--project=desktop` pulls the teardown in with the dependency.
const startProject = 'e2e-start';
const throttledProject = 'cpu-throttled';
const touchViewports = [
  ['phone-360', 360, 800],
  ['phone-390', 390, 844],
  ['tablet-portrait', 768, 1024],
  ['tablet-landscape', 1024, 768],
];

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '*.spec.mjs',
  // The dev server compiles a station's modules on first use; with parallel workers that can take longer
  // than the 5 s default, so assertions wait up to 15 s.
  expect: { timeout: 15_000 },
  projects: [
    { name: startProject, testMatch: [], teardown: throttledProject },
    { name: 'desktop', testIgnore: mobileSpec, grepInvert: cpuThrottledGrep, dependencies: [startProject] },
    ...touchViewports.map(([name, width, height]) => ({
      name,
      testMatch: phoneProjects.includes(name) ? [mobileSpec, phoneLabelSpec] : mobileSpec,
      grepInvert: cpuThrottledGrep,
      dependencies: [startProject],
      use: { viewport: { width, height }, isMobile: true, hasTouch: true },
    })),
    { name: throttledProject, testIgnore: mobileSpec, grep: cpuThrottledGrep, workers: 1 },
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    ...devices['Desktop Chrome'],
    channel: process.env.PW_CHROMIUM ? undefined : 'chrome',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : undefined,
    // The lab opens in Russian; the specs read the English UI (tests/i18n.spec.mjs covers Russian and the switch).
    storageState: { cookies: [], origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'statum-lab:lang', value: 'en' }] }] },
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: true,
  },
});

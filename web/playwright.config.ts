import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4175);
const mobileSpec = '**/mobile-layout.spec.mjs';
// #399: lecture chart labels; the spec opens its own 360 and 390 px contexts, so the two phone projects run it
// (the desktop project already runs every spec except mobileSpec).
const phoneLabelSpec = '**/lecture-chart-labels.spec.mjs';
const phoneProjects = ['phone-360', 'phone-390'];
// #524: timing-sensitive tests miss their time limits while other workers load the machine, so they run only
// in the 'timing-sensitive' project: one worker, after every other project. That covers every test that slows
// the page CPU (Emulation.setCPUThrottlingRate) and the tests listed in otherTimingSensitiveTests.
// tests/unit/e2e-cpu-throttled-project.test.mjs fails if a spec throttles the CPU in a test not listed here.
export const cpuThrottledTests = [
  '#294 reduced motion and 4× CPU: deterministic replay and paused lifecycle',
  'AC3 reduced motion and 4x CPU throttling show the same readouts and record time to first readout',
];
// Not CPU-throttled, but fails under parallel load and passes alone (#269, #524).
export const otherTimingSensitiveTests = [
  'AC4 captures home and the explorer at 1440x900 and 390x844, and the primary results are visible',
];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const timingSensitiveGrep = new RegExp(
  [...cpuThrottledTests, ...otherTimingSensitiveTests].map(escapeRegExp).join('|'),
);
// The empty 'e2e-start' project is a dependency of every other project, and 'timing-sensitive' is its teardown.
// Playwright runs a teardown after the setup project and every project that depends on it have finished,
// even when some of their tests failed, and `--project=desktop` pulls the teardown in with the dependency.
const startProject = 'e2e-start';
const timingProject = 'timing-sensitive';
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
    { name: startProject, testMatch: [], teardown: timingProject },
    { name: 'desktop', testIgnore: mobileSpec, grepInvert: timingSensitiveGrep, dependencies: [startProject] },
    ...touchViewports.map(([name, width, height]) => ({
      name,
      testMatch: phoneProjects.includes(name) ? [mobileSpec, phoneLabelSpec] : mobileSpec,
      grepInvert: timingSensitiveGrep,
      dependencies: [startProject],
      use: { viewport: { width, height }, isMobile: true, hasTouch: true },
    })),
    { name: timingProject, testIgnore: mobileSpec, grep: timingSensitiveGrep, workers: 1 },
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

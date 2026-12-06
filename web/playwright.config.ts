import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4175);
const mobileSpec = '**/mobile-layout.spec.mjs';
// #399: lecture chart labels at phone widths; sets its own viewports, so it also runs on the desktop project.
const phoneLabelSpec = '**/lecture-chart-labels.spec.mjs';
// Timing and frame-rate specs: they measure fps, frame counts and animation sweeps, and miss their budgets
// when the suite shares the CPU. They run apart, one worker, with `npm run e2e:timing`; `npm run e2e`
// (crew check) runs everything else. Stabilising them is a separate task.
const timingSpecs = [
  '**/station-loops.spec.mjs',
  '**/figure-loops.spec.mjs',
  '**/globe-dock.spec.mjs',
  '**/charfn.spec.mjs',
  '**/clt-ridge.spec.mjs',
  '**/bernoulli-field.spec.mjs',
];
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
  // than the 5 s default, so assertions wait up to 15 s. Speed itself is checked by the timing project.
  expect: { timeout: 15_000 },
  projects: [
    { name: 'desktop', testIgnore: [mobileSpec, ...timingSpecs] },
    { name: 'timing', testMatch: timingSpecs },
    ...touchViewports.map(([name, width, height]) => ({
      name,
      testMatch: [mobileSpec, phoneLabelSpec],
      use: { viewport: { width, height }, isMobile: true, hasTouch: true },
    })),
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

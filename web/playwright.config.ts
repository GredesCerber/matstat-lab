import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 4175);
const mobileSpec = '**/mobile-layout.spec.mjs';
// #411: the orbit home grid must fit both phone widths.
const orbitHomeSpec = '**/orbit-home-grid.spec.mjs';
// #399: lecture chart labels; the spec opens its own 360 and 390 px contexts, so the two phone projects run it
// (the desktop project already runs every spec except mobileSpec).
const phoneLabelSpec = '**/lecture-chart-labels.spec.mjs';
const phoneProjects = ['phone-360', 'phone-390'];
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
    { name: 'desktop', testIgnore: [mobileSpec, orbitHomeSpec] },
    ...touchViewports.map(([name, width, height]) => ({
      name,
      testMatch: phoneProjects.includes(name) ? [mobileSpec, phoneLabelSpec, orbitHomeSpec] : mobileSpec,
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

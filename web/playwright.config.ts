import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { resolveE2ePort } from './tests/e2e/support/e2e-port.mjs';

// #522: each worktree gets its own stable port (see tests/e2e/support/e2e-port.mjs and README.md); PORT overrides it.
// Chosen here, not in a wrapper script, so every way of starting Playwright (npm run e2e, the #337 acceptance test)
// uses the same port. Exported as PORT so the worker processes, and the specs that open their own contexts from
// process.env.PORT, follow it.
const port = resolveE2ePort({ webDir: fileURLToPath(new URL('.', import.meta.url)) });
process.env.PORT = String(port);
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
  '#197 production build at 6x CPU: low has no worse p90 frame gap and long-task time than high',
  // #94: the frame budget (tests/e2e/performance-budget.spec.mjs).
  '#94 budget: Earth turning and the Distribution Explorer autoplaying for 10 s under CPU 4x',
  // #293: the frame report with the responsible renderer (tests/e2e/motion-budget.spec.mjs).
  '#293 frame report: the scene and the Distribution Explorer under CPU 4x against the #94 budgets',
];
// Not CPU-throttled, but fails under parallel load and passes alone (#269, #524).
export const otherTimingSensitiveTests = [
  'AC4 captures home and the explorer at 1440x900 and 390x844, and the primary results are visible',
  // #94: the long-task and production budgets measure real time (tests/e2e/performance-budget.spec.mjs).
  '#94 budget: a 10^6-draw kernel run leaves no main-thread task over 50 ms',
  '#94 budget: the production build has at most 400 kB of initial JS and is interactive within 2 s',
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
    // #197: the specs run at a fixed device quality level (high: the frame rates and resolutions they were written
    // for), so the test machine's cores, memory or a slow moment under the parallel run cannot change what they count.
    // tests/e2e/quality-profile.spec.mjs clears it where it checks detection and the step-down.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'statum-lab:lang', value: 'en' }, { name: 'statum-lab:quality', value: 'high' }] }],
    },
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    // Never reuse a server already on the port: it may be another worktree's code. Playwright then stops with
    // "http://127.0.0.1:<port> is already used"; stop that server or set another PORT.
    reuseExistingServer: false,
  },
});

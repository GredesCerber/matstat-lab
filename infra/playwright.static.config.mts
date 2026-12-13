// #234: run web/'s Playwright specs against the built app (web/dist) on the plain static server
// (infra/static-server.mjs) instead of the Vite dev server. Everything else (projects, port, baseURL, browser,
// storageState) comes from web/playwright.config.ts unchanged, so `npm run e2e` keeps its own behaviour.
//
// From web/, after `npm run build`:
//   npx playwright test --config ../infra/playwright.static.config.mts --project=desktop --no-deps tests/e2e/smoke.spec.mjs
// (--no-deps: the desktop project otherwise pulls in the timing-sensitive teardown project and its tests).
// PORT picks the port as in web/playwright.config.ts; STATIC_DIR overrides the served directory (default web/dist).
import { fileURLToPath } from 'node:url';
import base from '../web/playwright.config.ts';

const webDir = fileURLToPath(new URL('../web/', import.meta.url));
const server = fileURLToPath(new URL('./static-server.mjs', import.meta.url));
const staticDir = process.env.STATIC_DIR || fileURLToPath(new URL('../web/dist/', import.meta.url));
// web/playwright.config.ts has already resolved the port and exported it as PORT when it was imported above.
const port = Number(process.env.PORT);

export default {
  ...base,
  // Paths in the web config are relative to web/; this file lives in infra/, so pin them to web/.
  testDir: `${webDir}tests/e2e`,
  outputDir: `${webDir}test-results`,
  webServer: {
    command: `"${process.execPath}" "${server}" "${staticDir}" ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
};

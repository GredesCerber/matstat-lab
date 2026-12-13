import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #95: run the rendered fullscreen checks at 1366x768, 1920x1080 and 3840x2160 (no scrollbars, a scene that fills the
// viewport, no frame around it, no cut text, the two-line home-card summaries kept whole in their names and stations),
// the Earth's auto-rotation over 3 s, and the screenshot baselines (skipped until the Linux baselines are committed:
// see the comment at the top of the spec and `npm run e2e:baseline`).
// node --test runs acceptance files at the same time, and Playwright refuses a server already on the worktree port
// (#522), so this run takes a free port of its own. --no-deps leaves out the timing-sensitive teardown project.
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test('#95: fullscreen layout, Earth auto-rotation and screenshot baselines', { timeout: 870_000 }, async () => {
  const web = fileURLToPath(new URL('../../web/', import.meta.url));
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/e2e/fullscreen-visual.spec.mjs', '--project=desktop', '--no-deps', '--workers=2'], {
    cwd: web,
    env: { ...process.env, PORT: String(await freePort()) },
    encoding: 'utf8',
    timeout: 860_000,
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

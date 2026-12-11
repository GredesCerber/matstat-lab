import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #497: run the rendered checks (scroll cue as a dock footer on a station and a lecture, whole display formulas at
// 1366x768, 1920x1080 and 3840x2160, two-line home-card summaries with the full text kept) rather than read CSS literals.
// node --test runs acceptance files at the same time, and Playwright refuses a server already on the worktree port
// (#522), so this run takes a free port of its own instead of racing the #337 test for the shared one.
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test('#497: the dock scroll cue sits below the body and fullscreen formulas are whole', { timeout: 600_000 }, async () => {
  const web = fileURLToPath(new URL('../../web/', import.meta.url));
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/e2e/dock-cue-footer.spec.mjs', 'tests/e2e/dock-scroll-cue.spec.mjs', '--project=desktop', '--workers=1'], {
    cwd: web,
    env: { ...process.env, PORT: String(await freePort()) },
    encoding: 'utf8',
    timeout: 590_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

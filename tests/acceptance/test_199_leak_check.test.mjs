import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #199: run the leak check in Chrome: every station of each orbit and one lecture per orbit are opened and closed,
// and afterwards no requestAnimationFrame loop, interval, worker or WebGL context is left above the at-rest baseline;
// ten rounds of the limits orbit grow the heap by less than 10% from round 2 to round 10.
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

test('#199: closed stations and lectures leave nothing running and the heap does not grow', { timeout: 2_400_000 }, async () => {
  const web = fileURLToPath(new URL('../../web/', import.meta.url));
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/e2e/leak-check.spec.mjs', '--project=desktop', '--workers=1'], {
    cwd: web,
    env: { ...process.env, PORT: String(await freePort()) },
    encoding: 'utf8',
    timeout: 2_390_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

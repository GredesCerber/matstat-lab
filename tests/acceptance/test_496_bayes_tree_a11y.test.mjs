import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #496: run the rendered checks (one persistent polite live region for the Bayes tree posterior, at most once per
// second, formula outside it; roving tabindex with arrow keys on the direction radios; replays keep the numbers)
// rather than read source text. A free port of its own keeps this run from racing other Playwright runs.
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test('#496: the Bayes tree announces the posterior politely and the direction radios are keyboard accessible', { timeout: 600_000 }, async () => {
  const web = fileURLToPath(new URL('../../web/', import.meta.url));
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/e2e/bayes-tree-a11y.spec.mjs', 'tests/e2e/bayes-tree.spec.mjs', '--project=desktop', '--workers=1'], {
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

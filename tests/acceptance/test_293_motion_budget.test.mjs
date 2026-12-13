import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #293: motion and rendering budget. The frame report and its renderer attribution, the reused number formatters and
// the trials machine's timer are checked by node tests (no browser); the rendered checks (the frame report under
// CPU 4x, loops stopping in a hidden tab, off screen and when stopped, open/close cycles, reduced motion, React renders
// per frame) run in Chrome (web/tests/e2e/motion-budget.spec.mjs), on a free port of their own. The CPU-throttled
// frame report runs in the single-worker 'timing-sensitive' project, the rest in 'desktop'.
const web = fileURLToPath(new URL('../../web/', import.meta.url));
const run = (args, env = process.env) => spawnSync(process.execPath, args, {
  cwd: web, env, encoding: 'utf8', timeout: 1_190_000, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
});
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

test('#293: the frame report names the budget and the responsible renderer; formatters and timers are reused or stopped', { timeout: 300_000 }, () => {
  const result = run(['--test', 'tests/unit/renderer-probe.test.mjs', 'tests/unit/perf-budget.test.mjs', 'tests/unit/number-format.test.mjs',
    'tests/unit/trials-machine-math.test.mjs', 'tests/unit/leak-probe.test.mjs']);
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('#293: frames under CPU 4x, loops of hidden, off-screen, stopped and closed figures, reduced motion and React renders', { timeout: 1_200_000 }, async () => {
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = run([cli, 'test', 'tests/e2e/motion-budget.spec.mjs', '--project=desktop', '--project=timing-sensitive', '--workers=1'],
    { ...process.env, PORT: String(await freePort()) });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

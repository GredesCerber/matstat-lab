import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// #94: the performance budgets. The budget arithmetic and the production bundle's initial JS are checked by node tests
// (no browser); the frame, long-task and interactive budgets run in Chrome (web/tests/e2e/performance-budget.spec.mjs),
// in the single-worker 'timing-sensitive' project like every CPU-throttled test, on a free port of their own.
const web = fileURLToPath(new URL('../../web/', import.meta.url));
const run = (args, env = process.env, timeout = 590_000) => spawnSync(process.execPath, args, {
  cwd: web, env, encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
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

test('#94: the budgets are judged by name and the production build is within the initial JS budget', { timeout: 600_000 }, () => {
  const result = run(['--test', 'tests/unit/perf-budget.test.mjs', 'tests/unit/initial-js-budget.test.mjs']);
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('#94: frame time under CPU 4x, long tasks of a 10^6-draw run and time to interactive are within budget', { timeout: 600_000 }, async () => {
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = run([cli, 'test', 'tests/e2e/performance-budget.spec.mjs', '--project=timing-sensitive', '--workers=1'],
    { ...process.env, PORT: String(await freePort()) });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

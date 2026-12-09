import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// Run the actual rendered acceptance measurements, rather than infer readability from CSS literals.
test('#337: rendered laptop text and responsive chart ticks meet the readability floor', { timeout: 300_000 }, () => {
  const web = fileURLToPath(new URL('../../web/', import.meta.url));
  const cli = fileURLToPath(new URL('../../web/node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/e2e/readable-text-floor.spec.mjs', '--project=desktop', '--workers=1'], {
    cwd: web,
    env: process.env,
    encoding: 'utf8',
    timeout: 290_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

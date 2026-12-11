// #522: every worktree runs e2e against its own dev server on its own port.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { E2E_PORT_MAX, E2E_PORT_MIN, e2ePortFor, resolveE2ePort } from '../e2e/support/e2e-port.mjs';

const web = fileURLToPath(new URL('../../', import.meta.url));
const cli = fileURLToPath(new URL('../../node_modules/@playwright/test/cli.js', import.meta.url));
const span = E2E_PORT_MAX - E2E_PORT_MIN + 1;
const inRange = (port) => Number.isInteger(port) && port >= E2E_PORT_MIN && port <= E2E_PORT_MAX;

test('the e2e port range is documented in README.md and leaves out the dev port 4175', async () => {
  assert.ok(E2E_PORT_MIN > 4175 || E2E_PORT_MAX < 4175, 'the range does not include 4175');
  // The root README documents the rule (#522); read as a file, it is not a module import from outside web/.
  const readme = await readFile(join(web, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes(`${E2E_PORT_MIN}`) && readme.includes(`${E2E_PORT_MAX}`), 'README names the range');
  assert.match(readme, /PORT=/, 'README says how to set the port by hand');
});

test('a worktree gets the same port every time, inside the range', () => {
  for (const dir of [web, 'C:\\dev\\matstat-lab\\web', '/home/dev/matstat-lab/web', 'C:\\dev\\matstat-lab.worktrees\\522\\web']) {
    const first = e2ePortFor(dir);
    assert.ok(inRange(first), `${dir} -> ${first}`);
    assert.equal(e2ePortFor(dir), first, `stable for ${dir}`);
  }
  assert.equal(resolveE2ePort({ env: {}, webDir: web }), resolveE2ePort({ env: {}, webDir: web }));
});

test('on Windows the letter case and slash style do not change the port', () => {
  if (process.platform !== 'win32') return;
  assert.equal(e2ePortFor('C:\\Dev\\Matstat-Lab\\web'), e2ePortFor('c:/dev/matstat-lab/web/'));
});

test('crew task worktrees on one machine get different ports', () => {
  const ports = new Set();
  for (let id = 1; id <= span; id++) ports.add(e2ePortFor(`C:\\dev\\matstat-lab.worktrees\\${id}\\web`));
  assert.equal(ports.size, span, 'one port per task number within one range span');
  assert.notEqual(e2ePortFor('C:\\dev\\matstat-lab.worktrees\\520\\web'), e2ePortFor('C:\\dev\\matstat-lab.worktrees\\522\\web'));
  assert.notEqual(e2ePortFor('C:\\dev\\matstat-lab\\web'), e2ePortFor('C:\\dev\\matstat-lab.worktrees\\522\\web'));
});

test('an explicit PORT wins', () => {
  assert.equal(resolveE2ePort({ env: { PORT: '4275' }, webDir: web }), 4275);
  assert.equal(resolveE2ePort({ env: { PORT: '' }, webDir: web }), e2ePortFor(web), 'an empty PORT is ignored');
  assert.throws(() => resolveE2ePort({ env: { PORT: 'abc' }, webDir: web }), /PORT/);
});

/** Hold `port` with a plain listener, as a dev server from another worktree would. */
const occupy = (port) =>
  new Promise((resolve, reject) => {
    const server = createServer((socket) => socket.end('HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nok'));
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });

/**
 * Start one e2e spec the way the #337 acceptance test does (same config, inherited env), with PORT set or removed.
 * Asynchronous spawn: spawnSync would block the event loop that serves the occupying listener.
 */
const runPlaywright = (port) =>
  new Promise((resolve) => {
    const env = { ...process.env };
    if (port === undefined) delete env.PORT;
    else env.PORT = String(port);
    const child = spawn(process.execPath, [cli, 'test', 'tests/e2e/smoke.spec.mjs', '--project=desktop', '--workers=1'], {
      cwd: web,
      env,
      windowsHide: true,
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), 120_000);
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, out });
    });
  });

test('Playwright refuses a server already listening on the worktree port and names the port', { timeout: 150_000 }, async () => {
  const port = e2ePortFor(web);
  const server = await occupy(port);
  try {
    const { status, out } = await runPlaywright(undefined);
    assert.notEqual(status, 0, 'the run does not reuse the foreign server');
    assert.match(out, new RegExp(`127\\.0\\.0\\.1:${port}\\b`), out);
    assert.match(out, /already used/i, out);
  } finally {
    server.close();
  }
});

test('Playwright uses an explicit PORT', { timeout: 150_000 }, async () => {
  // A port the OS hands out, not a fixed 4275, so the same test running in several worktrees never collides.
  const server = await occupy(0);
  const { port } = server.address();
  try {
    const { status, out } = await runPlaywright(port);
    assert.notEqual(status, 0);
    assert.match(out, new RegExp(`127\\.0\\.0\\.1:${port}\\b`), out);
  } finally {
    server.close();
  }
});

test('playwright.config.ts takes its port from the helper and never reuses a server', async () => {
  const config = await readFile(new URL('../../playwright.config.ts', import.meta.url), 'utf8');
  assert.match(config, /from '\.\/tests\/e2e\/support\/e2e-port\.mjs'/);
  assert.match(config, /reuseExistingServer:\s*false/);
  // Specs such as lecture9-story read process.env.PORT for their own contexts; the workers inherit it from here.
  assert.match(config, /process\.env\.PORT = String\(port\)/);
  assert.doesNotMatch(config, /4175/);
});

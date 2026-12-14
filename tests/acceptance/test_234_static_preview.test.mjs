// Acceptance tests for #234: a static preview build of web/ for every merge to main.
// AC1 (artifact attached to the run) is a GitHub Actions behaviour, so the workflow definition is checked
// statically. AC2 (the demo-path smoke test passes on a plain static server) is checked in three layers:
// the static server itself on a temp dir (no build needed), the built web/dist when it exists (every asset
// index.html references loads), and the smoke spec in a browser on that server (needs Chrome and web/dist).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WORKFLOW = join(root, '.github/workflows/static-preview.yml');
const SERVER = join(root, 'infra/static-server.mjs');
const STATIC_CONFIG = join(root, 'infra/playwright.static.config.mts');
const DIST = join(root, 'web/dist');

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

// Raw HTTP so that `..` reaches the server unnormalised (fetch would fold it away).
const get = (port, path, method = 'GET') =>
  new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });

/** Start `node infra/static-server.mjs <dir> <port>` and wait until it answers. */
async function serve(dir) {
  const port = await freePort();
  const child = spawn(process.execPath, [SERVER, dir, String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error(`static server exited (${child.exitCode}): ${output}`);
    try {
      await get(port, '/');
      return { port, stop: () => new Promise((r) => { child.once('exit', r); child.kill(); }) };
    } catch {
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  child.kill();
  throw new Error(`static server did not start: ${output}`);
}

test('AC1: a push to main builds web/ and attaches statum-lab-web-<short-sha> for 14 days, then smoke-tests it', () => {
  assert.ok(existsSync(WORKFLOW), '.github/workflows/static-preview.yml exists');
  const yaml = readFileSync(WORKFLOW, 'utf8').replace(/\r\n/g, '\n');
  // Triggers: push to main, and by hand.
  const on = /^on:\n((?: .*\n|\n)*)/m.exec(yaml);
  assert.ok(on, 'workflow has an `on:` block');
  assert.match(on[1], /^ {2}push:\n {4}branches:\s*\[\s*main\s*\]/m, 'runs on push to main');
  assert.match(on[1], /^ {2}workflow_dispatch:/m, 'can be run by hand');
  // Crew sweep merges use GITHUB_TOKEN and start no push run: the workflow also follows the crew run.
  assert.match(on[1], /^ {2}workflow_run:\n {4}workflows:\s*\[\s*crew\s*\]/m, 'follows the crew sweep');
  // The build is web/'s production build, at the checked-out SHA.
  assert.match(yaml, /APP_DIR:\s*web\b/);
  assert.match(yaml, /npm ci\b/);
  assert.match(yaml, /npm run build\b/);
  assert.match(yaml, /git rev-parse HEAD/);
  // Artifact: named after the short SHA, from web/dist, 14-day retention.
  assert.match(yaml, /short="\$\{sha::7\}"/, 'the short SHA is the first 7 characters');
  assert.match(yaml, /name="statum-lab-web-\$\{short\}"/);
  const upload = /uses: actions\/upload-artifact@v\d+\n(\s+)with:\n((?:\1 {2}.*\n)+)/.exec(yaml);
  assert.ok(upload, 'an upload-artifact step');
  assert.match(upload[2], /name:\s*\$\{\{\s*steps\.meta\.outputs\.name\s*\}\}/);
  assert.match(upload[2], /path:\s*\$\{\{\s*env\.APP_DIR\s*\}\}\/dist/);
  assert.match(upload[2], /retention-days:\s*14\b/);
  assert.match(upload[2], /if-no-files-found:\s*error/);
  // Artifact only: nothing deployed.
  assert.doesNotMatch(yaml, /deploy-pages|upload-pages-artifact|pages:\s*write/);
  // Smoke test: the existing smoke spec, on the static server config, after the browser is installed.
  assert.match(yaml, /npx playwright install --with-deps chromium/);
  assert.match(yaml, /PW_CHROMIUM=/);
  assert.match(yaml, /playwright test --config \.\.\/infra\/playwright\.static\.config\.mts --project=desktop --no-deps tests\/e2e\/smoke\.spec\.mjs/);
  assert.ok(yaml.indexOf('npm run build') < yaml.indexOf('playwright test'), 'smoke test runs after the build');
  // The static config serves the build with infra/static-server.mjs, not the dev server.
  const config = readFileSync(STATIC_CONFIG, 'utf8');
  assert.match(config, /static-server\.mjs/);
  assert.match(config, /web\/dist/);
  assert.doesNotMatch(config, /npm run dev|vite/);
});

test('AC2: the plain static server serves files with MIME types, index.html for /, 404 and refuses traversal', async () => {
  const base = mkdtempSync(join(tmpdir(), 'statum234-'));
  const site = join(base, 'site');
  mkdirSync(join(site, 'assets'), { recursive: true });
  mkdirSync(join(site, 'docs'));
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>preview</title>');
  writeFileSync(join(site, 'assets/app.js'), 'export const x = 1;');
  writeFileSync(join(site, 'assets/app.css'), 'body{}');
  writeFileSync(join(site, 'assets/font.woff2'), 'x');
  writeFileSync(join(site, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  writeFileSync(join(site, 'docs/index.html'), 'docs');
  writeFileSync(join(base, 'secret.txt'), 'outside');
  let linked = true;
  try { symlinkSync(join(base, 'secret.txt'), join(site, 'link.txt')); } catch { linked = false; }
  const { port, stop } = await serve(site);
  try {
    const home = await get(port, '/');
    assert.equal(home.status, 200);
    assert.match(home.type, /^text\/html/);
    assert.match(home.body, /preview/);
    assert.equal((await get(port, '/index.html')).status, 200);
    assert.equal((await get(port, '/?q=1')).status, 200, 'a query string is ignored');
    assert.equal((await get(port, '/docs/')).body, 'docs', 'a directory serves its index.html');
    for (const [path, type] of [
      ['/assets/app.js', /^text\/javascript/],
      ['/assets/app.css', /^text\/css/],
      ['/assets/font.woff2', /^font\/woff2$/],
      ['/icon.svg', /^image\/svg\+xml$/],
    ]) {
      const res = await get(port, path);
      assert.equal(res.status, 200, path);
      assert.match(res.type, type, path);
    }
    const head = await get(port, '/assets/app.js', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body, '');
    assert.equal((await get(port, '/assets/app.js', 'POST')).status, 405);
    // Missing files are 404: no SPA fallback to index.html.
    const missing = await get(port, '/missing.js');
    assert.equal(missing.status, 404);
    assert.doesNotMatch(missing.body, /preview/);
    assert.equal((await get(port, '/assets/nope/deeper.css')).status, 404);
    // Traversal is refused and never shows the file outside the served directory.
    for (const path of ['/../secret.txt', '/assets/../../secret.txt', '/%2e%2e/secret.txt', '/assets/%2E%2E/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt']) {
      const res = await get(port, path);
      assert.ok([400, 403, 404].includes(res.status), `${path} -> ${res.status}`);
      assert.doesNotMatch(res.body, /outside/, path);
    }
    if (linked) {
      const res = await get(port, '/link.txt');
      assert.equal(res.status, 403, 'a symlink out of the directory is refused');
      assert.doesNotMatch(res.body, /outside/);
    }
  } finally {
    await stop();
    rmSync(base, { recursive: true, force: true });
  }
});

test('AC2: the built web/dist on the static server serves index.html and every asset it references', { skip: !existsSync(join(DIST, 'index.html')) && 'web/dist is not built (run npm run build in web/)' }, async () => {
  const { port, stop } = await serve(DIST);
  try {
    const home = await get(port, '/');
    assert.equal(home.status, 200);
    assert.match(home.type, /^text\/html/);
    assert.match(home.body, /<div id="root">/);
    const refs = [...home.body.matchAll(/<(?:script[^>]*\bsrc|link[^>]*\bhref)="([^"]+)"/g)].map((m) => m[1]);
    const scripts = refs.filter((r) => /\.js$/.test(r));
    assert.ok(scripts.length > 0, 'index.html loads a script');
    assert.ok(refs.some((r) => /\.css$/.test(r)), 'index.html loads a stylesheet');
    for (const ref of refs) {
      if (/^[a-z]+:/i.test(ref)) continue; // absolute URLs (none expected)
      const path = new URL(ref, `http://127.0.0.1:${port}/`).pathname;
      const res = await get(port, path);
      assert.equal(res.status, 200, `${ref} -> ${res.status}`);
      if (/\.js$/.test(ref)) assert.match(res.type, /^text\/javascript/, ref);
      if (/\.css$/.test(ref)) assert.match(res.type, /^text\/css/, ref);
      if (/\.svg$/.test(ref)) assert.match(res.type, /^image\/svg\+xml/, ref);
    }
  } finally {
    await stop();
  }
});

// The real AC2: the demo-path smoke spec in a browser against web/dist on the static server. Needs Chrome
// (or PW_CHROMIUM) and a build; CI runs the same command in .github/workflows/static-preview.yml.
test('AC2: the demo-path smoke spec passes against web/dist on the plain static server', { skip: !existsSync(join(DIST, 'index.html')) && 'web/dist is not built (run npm run build in web/)', timeout: 300_000 }, async () => {
  const web = join(root, 'web');
  const cli = join(web, 'node_modules/@playwright/test/cli.js');
  const result = spawnSync(process.execPath, [cli, 'test', '--config', '../infra/playwright.static.config.mts', '--project=desktop', '--no-deps', 'tests/e2e/smoke.spec.mjs', '--workers=1'], {
    cwd: web,
    env: { ...process.env, PORT: String(await freePort()) },
    encoding: 'utf8',
    timeout: 290_000,
    windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

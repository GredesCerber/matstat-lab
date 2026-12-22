// #598: the release workflow pins outside actions and signs in a protected environment.
// The workflows only run on GitHub Actions, so their shell steps are extracted between markers and run here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

const RELEASE = '.github/workflows/release.yml';
const BUILD = '.github/workflows/desktop-build.yml';
const CONF = 'desktop/src-tauri/tauri.conf.json';

function script(yaml, marker) {
  const m = new RegExp(`# ${marker}:begin\\n([\\s\\S]*?)\\n\\s*# ${marker}:end`).exec(yaml);
  assert.ok(m, `the workflow has a marked ${marker} script`);
  return m[1].split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n');
}

/** A temp dir holding what the steps read: the Tauri config, and out/ with the given files. */
function workdir(out = {}, conf = null) {
  const dir = mkdtempSync(join(tmpdir(), 'crew598-'));
  mkdirSync(join(dir, 'desktop/src-tauri'), { recursive: true });
  mkdirSync(join(dir, 'out'));
  if (conf) writeFileSync(join(dir, CONF), JSON.stringify(conf));
  else copyFileSync(join(root, CONF), join(dir, CONF));
  for (const [name, text] of Object.entries(out)) writeFileSync(join(dir, 'out', name), text);
  return dir;
}

function run(code, cwd, env = {}) {
  try {
    const out = execFileSync('bash', ['-c', code], { cwd, env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout}${e.stderr}` };
  }
}

test('AC1: actions from outside actions/ are pinned to a commit, with the version in a comment', () => {
  const used = [RELEASE, BUILD].flatMap((p) => [...read(p).matchAll(/^\s*(?:-\s+)?uses:\s*(.+)$/gm)].map((m) => m[1]));
  const outside = used.filter((u) => !u.startsWith('actions/') && !u.startsWith('./'));
  assert.ok(outside.length >= 3, `found ${outside.length} outside actions`);
  for (const u of outside) assert.match(u, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}\s+#\s*v\d/, u);
  // A commit of dtolnay/rust-toolchain does not imply a toolchain, so it has to be named.
  assert.match(read(BUILD), /uses:\s*dtolnay\/rust-toolchain@[0-9a-f]{40}[^\n]*\n\s+with:\n\s+toolchain:\s*stable\n/);
});

test('AC2: a signed build runs in the release-signing environment without the Rust cache; an unsigned one uses none', () => {
  const build = read(BUILD);
  assert.match(build, /^ {4}environment:\s*\$\{\{\s*inputs\.sign && 'release-signing' \|\| ''\s*\}\}$/m);
  assert.match(build, /if:\s*\$\{\{\s*!inputs\.sign\s*\}\}\n\s+uses:\s*swatinem\/rust-cache@/);
});

test('AC3: a signed build without the key fails; an unsigned build does not need it', () => {
  const code = script(read(BUILD), 'signing-decision');
  const decide = (SIGN, HAS_KEY) => {
    const dir = workdir();
    writeFileSync(join(dir, 'env'), '');
    const result = run(code, dir, { SIGN, HAS_KEY, GITHUB_ENV: 'env' });
    return { ...result, env: readFileSync(join(dir, 'env'), 'utf8') };
  };
  const missing = decide('true', 'false');
  assert.notEqual(missing.code, 0, missing.out);
  assert.match(missing.out, /release-signing/);
  assert.match(decide('true', 'true').env, /SIGNED=true/);
  const pr = decide('', 'false');
  assert.equal(pr.code, 0, pr.out);
  assert.match(pr.env, /SIGNED=false/);
});

// The layout Tauri writes: a base64 minisign file whose second line is base64(algorithm, 8-byte key id, ...).
const minisign = (id, length) => Buffer.from(`untrusted comment: test\n${Buffer.concat([Buffer.from('ED'), Buffer.from(id, 'hex'), Buffer.alloc(length)]).toString('base64')}\n`).toString('base64');

test('AC4: a signature from another key than the one in tauri.conf.json fails the build', () => {
  const build = read(BUILD);
  const code = script(build, 'key-check');
  const conf = { plugins: { updater: { pubkey: minisign('0102030405060708', 32) } } };
  const good = minisign('0102030405060708', 64);
  const other = minisign('1111111111111111', 64);
  const check = (out) => run(code, workdir(out, conf));
  assert.equal(check({ 'a.exe.sig': good, 'a.exe': 'x' }).code, 0);
  assert.notEqual(check({ 'a.exe.sig': good, 'b.tar.gz.sig': other }).code, 0);
  assert.notEqual(check({ 'a.exe.sig': 'not a signature' }).code, 0);
  assert.notEqual(check({ 'a.exe': 'x' }).code, 0, 'a signed build with no signature');
  assert.match(build, /if:\s*\$\{\{\s*inputs\.sign\s*\}\}\n\s+shell:\s*bash\n\s+run:\s*\|\n\s+# key-check:begin/);
  // Before the files leave the job.
  assert.ok(build.indexOf('# key-check:end') < build.indexOf('actions/upload-artifact@'));
  // The publish job refuses unsigned files too.
  assert.doesNotMatch(read(RELEASE), /exit 0/);
});

test('AC5: docs/release.md names the environment and how to publish again safely', () => {
  const docs = read('docs/release.md');
  for (const needle of ['release-signing', 'Environment secrets', 'Use workflow from: main']) assert.ok(docs.includes(needle), needle);
});

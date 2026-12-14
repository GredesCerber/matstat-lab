// Acceptance tests for #533: desktop release workflow with signed updates and permanent download links.
// The workflows only run on GitHub Actions, so these tests check their definitions statically;
// the real build is verified by the desktop-build run on the pull request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');

const RELEASE = '.github/workflows/release.yml';
const BUILD = '.github/workflows/desktop-build.yml';
const ASSETS = [
  'StatumLab-windows-x64-setup.exe',
  'StatumLab-macos-universal.dmg',
  'StatumLab-linux-x86_64.AppImage',
  'StatumLab-linux-amd64.deb',
];

// Top-level keys of the `on:` block, without a YAML dependency.
function triggers(yaml) {
  const lines = yaml.split('\n');
  const start = lines.findIndex((l) => /^on:\s*$/.test(l));
  assert.ok(start >= 0, 'workflow has an `on:` block');
  const keys = [];
  for (const l of lines.slice(start + 1)) {
    if (/^\S/.test(l)) break;
    const m = /^ {2}([a-z_]+):/.exec(l);
    if (m) keys.push(m[1]);
  }
  return keys;
}

test('AC1: release.yml runs on v* tags and builds Windows, macOS universal and Linux with tauri-action', () => {
  const release = read(RELEASE);
  const build = read(BUILD);
  assert.match(release, /tags:\s*\[\s*'v\*'\s*\]/);
  assert.match(release, /uses:\s*\.\/\.github\/workflows\/desktop-build\.yml/);
  assert.match(build, /uses:\s*tauri-apps\/tauri-action@/);
  assert.match(build, /windows-latest/);
  assert.match(build, /macos-latest/);
  assert.match(build, /ubuntu-22\.04/);
  assert.match(build, /universal-apple-darwin/);
  assert.doesNotMatch(build, /windows-gnu/, 'Windows builds with MSVC, not the GNU target');
  assert.match(release, /gh release (create|upload)/);
  assert.match(release, /--title\s+"\$TAG"/, 'the release is named after the tag');
});

test('AC2: a tag that differs from tauri.conf.json fails before building, naming both versions', () => {
  const release = read(RELEASE);
  const m = /# version-check:begin\n([\s\S]*?)\n\s*# version-check:end/.exec(release);
  assert.ok(m, 'release.yml has a marked version-check script');
  const script = m[1].split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n');
  // The verify job runs before the build job.
  assert.match(release, /build:\n\s+needs:\s*verify/);

  const dir = mkdtempSync(join(tmpdir(), 'crew533-'));
  const conf = join(dir, 'tauri.conf.json');
  writeFileSync(conf, JSON.stringify({ version: '1.0.0' }));
  const run = (tag) => {
    try {
      const out = execFileSync('bash', ['-c', script], { env: { ...process.env, TAG: tag, CONF: conf }, encoding: 'utf8', stdio: 'pipe' });
      return { code: 0, out };
    } catch (e) {
      return { code: e.status, out: `${e.stdout}${e.stderr}` };
    }
  };
  const bad = run('v1.2.3');
  assert.notEqual(bad.code, 0);
  assert.match(bad.out, /1\.2\.3/);
  assert.match(bad.out, /1\.0\.0/);
  assert.equal(run('v1.0.0').code, 0);
});

test('AC3: updater artifacts are signed from repo secrets and the public key slot is in tauri.conf.json', () => {
  const conf = JSON.parse(read('desktop/src-tauri/tauri.conf.json'));
  assert.equal(conf.bundle.createUpdaterArtifacts, true);
  assert.equal(conf.bundle.windows.webviewInstallMode.type, 'embedBootstrapper');
  const updater = conf.plugins?.updater;
  assert.ok(updater, 'plugins.updater is configured');
  assert.equal(typeof updater.pubkey, 'string');
  assert.ok(updater.pubkey.length > 0);
  assert.deepEqual(updater.endpoints, ['https://github.com/GredesCerber/matstat-lab/releases/latest/download/latest.json']);

  const build = read(BUILD);
  assert.match(build, /secrets\.TAURI_SIGNING_PRIVATE_KEY\b/);
  assert.match(build, /secrets\.TAURI_SIGNING_PRIVATE_KEY_PASSWORD\b/);
  const release = read(RELEASE);
  assert.match(release, /latest\.json/);
  assert.match(release, /secrets:\s*inherit/);
  for (const p of ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64', 'linux-x86_64']) {
    assert.match(release, new RegExp(p), `latest.json covers ${p}`);
  }
});

test('AC4: assets get fixed names that work under releases/latest/download and are listed in docs/release.md', () => {
  const build = read(BUILD);
  const docs = read('docs/release.md');
  for (const name of ASSETS) {
    assert.ok(build.includes(name), `${BUILD} produces ${name}`);
    assert.ok(docs.includes(`https://github.com/GredesCerber/matstat-lab/releases/latest/download/${name}`), `docs link ${name}`);
  }
  assert.doesNotMatch(build, /\$\{\{\s*[^}]*version[^}]*\}\}[^\n]*StatumLab-/i, 'asset names carry no version');
});

test('AC5: pull requests never run the release workflow, and it never touches Pages', () => {
  const release = read(RELEASE);
  assert.deepEqual(triggers(release).sort(), ['push', 'workflow_dispatch']);
  assert.doesNotMatch(release, /pull_request/);
  const pages = /actions\/(configure|upload|deploy)-pages|pages-artifact|pages:\s*write|github-pages/i;
  assert.doesNotMatch(release, pages);
  assert.doesNotMatch(read(BUILD), pages);
  // The PR build check builds but has no write access and cannot publish.
  const build = read(BUILD);
  assert.match(build, /permissions:\s*\n\s+contents:\s*read/);
  assert.doesNotMatch(build, /gh release|releaseId|tagName/);
});

test('AC6: docs/release.md covers cutting a release, signing secrets and unsigned-app warnings', () => {
  assert.ok(existsSync(join(root, 'docs/release.md')));
  const docs = read('docs/release.md');
  for (const needle of ['tauri.conf.json', 'git tag', 'git push', 'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', 'tauri signer generate', 'SmartScreen', 'More info', 'Run anyway', 'Open']) {
    assert.ok(docs.includes(needle), `docs/release.md mentions ${needle}`);
  }
});

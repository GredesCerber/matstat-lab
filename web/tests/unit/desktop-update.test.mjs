import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVersion, compareVersions, createUpdateSession } from '../../src/app/desktop-update.ts';

test('versions parse with or without a leading v and reject malformed text', () => {
  assert.deepEqual(parseVersion('1.0.1'), [1, 0, 1]);
  assert.deepEqual(parseVersion('v2.10.0'), [2, 10, 0]);
  assert.equal(parseVersion('1.0'), null);
  assert.equal(parseVersion('1.0.0-beta'), null);
  assert.equal(parseVersion('01.0.0'), null);
  assert.equal(parseVersion(''), null);
});

test('newer, same and older versions compare numerically, not as text', () => {
  assert.equal(compareVersions('1.0.1', '1.0.0'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareVersions('1.0.0', '1.0.1'), -1);
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1);
});

test('malformed versions never compare', () => {
  assert.equal(compareVersions('nope', '1.0.0'), null);
  assert.equal(compareVersions('1.0.0', ''), null);
});

test('a newer release is offered; same, older or malformed are not', () => {
  const session = createUpdateSession();
  assert.equal(session.decide('1.0.0', '1.0.1'), 'offer');
  assert.equal(session.decide('1.0.0', '1.0.0'), 'none');
  assert.equal(session.decide('1.0.1', '1.0.0'), 'none');
  assert.equal(session.decide('1.0.0', 'garbage'), 'none');
});

test('Later is remembered for this session only', () => {
  const session = createUpdateSession();
  session.postpone('v1.0.1');
  assert.equal(session.decide('1.0.0', '1.0.1'), 'none');
  assert.equal(session.decide('1.0.0', '1.0.2'), 'offer');
  const nextStart = createUpdateSession();
  assert.equal(nextStart.decide('1.0.0', '1.0.1'), 'offer');
});

test('the v prefix does not change which release was postponed', () => {
  const session = createUpdateSession();
  session.postpone('1.0.1');
  assert.equal(session.decide('1.0.0', 'v1.0.1'), 'none');
  const other = createUpdateSession();
  other.postpone('v1.0.1');
  assert.equal(other.decide('1.0.0', '1.0.1'), 'none');
});

test('surrounding spaces are malformed, not trimmed', () => {
  assert.equal(parseVersion(' 1.0.1 '), null);
});

test('postponing a malformed version changes nothing', () => {
  const session = createUpdateSession();
  session.postpone('garbage');
  assert.equal(session.decide('1.0.0', '1.0.1'), 'offer');
});

// #534: the pieces the update dialog is built from.
import { isDesktopApp, notesPreview, downloadPercent } from '../../src/app/desktop-update.ts';

test('only the Tauri webview counts as the desktop app', () => {
  assert.equal(isDesktopApp({ __TAURI_INTERNALS__: {} }), true);
  assert.equal(isDesktopApp({}), false);
  assert.equal(isDesktopApp(undefined), false);
  assert.equal(isDesktopApp({ __TAURI_INTERNALS__: undefined }), false);
});

test('the dialog shows the first non-empty lines of the release notes, without markdown marks', () => {
  const notes = '## What is new\n\n- Faster lectures\r\n* New station\n\nThird paragraph\nFourth line';
  assert.deepEqual(notesPreview(notes), ['What is new', 'Faster lectures', 'New station']);
  assert.deepEqual(notesPreview(notes, 5), ['What is new', 'Faster lectures', 'New station', 'Third paragraph', 'Fourth line']);
  assert.deepEqual(notesPreview(undefined), []);
  assert.deepEqual(notesPreview('   \n\n'), []);
});

test('download progress is a whole percent, or null while the size is unknown', () => {
  assert.equal(downloadPercent(0, 1000), 0);
  assert.equal(downloadPercent(333, 1000), 33);
  assert.equal(downloadPercent(1000, 1000), 100);
  assert.equal(downloadPercent(1500, 1000), 100);
  assert.equal(downloadPercent(10, undefined), null);
  assert.equal(downloadPercent(10, 0), null);
});

test('the web build reaches the updater only through a dynamic import behind the desktop check', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (file) => readFileSync(new URL(`../../src/app/${file}`, import.meta.url), 'utf8');
  const staticTauri = /^\s*import\s[^;]*['"]@tauri-apps\//m;
  // The entry imports app.tsx and the decision module statically: neither may pull in Tauri code.
  assert.doesNotMatch(read('app.tsx'), staticTauri);
  assert.doesNotMatch(read('desktop-update.ts'), staticTauri);
  assert.doesNotMatch(read('app.tsx'), /^\s*import\s[^;]*['"]\.\/desktop-update\.tsx['"]/m);
  assert.match(read('app.tsx'), /import\(['"]\.\/desktop-update\.tsx['"]\)/);
  assert.match(read('app.tsx'), /desktopApp && /);
});

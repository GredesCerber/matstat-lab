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

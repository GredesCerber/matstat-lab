// #522: the port the e2e dev server listens on, chosen per worktree.
//
// Several agent sessions on one machine run e2e at the same time, each from its own worktree. With one shared port
// a run could reuse, or lose, another worktree's dev server and test code that is not the branch under test.
// So every worktree gets its own port, stable across runs, in E2E_PORT_MIN..E2E_PORT_MAX (the local dev port 4175
// is outside it). An explicit PORT in the environment still wins.
import { resolve } from 'node:path';

export const E2E_PORT_MIN = 4400;
export const E2E_PORT_MAX = 4999;
const SPAN = E2E_PORT_MAX - E2E_PORT_MIN + 1;

/** Normalise a path so the same folder always gives the same key (Windows paths ignore case and slash style). */
const keyOf = (dir) => {
  const windows = /^[a-zA-Z]:[\\/]/.test(dir) || dir.includes('\\');
  let key = (windows ? dir : resolve(dir)).replace(/\\/g, '/').replace(/\/+$/, '');
  if (windows) key = key.toLowerCase();
  return key;
};

/** 32-bit FNV-1a: a small stable hash, the same on every machine and Node version. */
const fnv1a = (text) => {
  let hash = 0x811c9dc5;
  for (const char of text) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
};

/**
 * The e2e port of the worktree whose `web/` folder is `webDir`.
 * A crew task worktree (`<repo>.worktrees/<issue>/web`) gets E2E_PORT_MIN + issue mod span, so concurrent task
 * worktrees never share a port; any other checkout gets a port from a hash of its path.
 */
export function e2ePortFor(webDir) {
  const parts = keyOf(webDir).split('/');
  if (parts.at(-1) === 'web') parts.pop();
  const [name, parent] = [parts.at(-1) ?? '', parts.at(-2) ?? ''];
  if (/^\d+$/.test(name) && parent.endsWith('.worktrees')) return E2E_PORT_MIN + (Number(name) % SPAN);
  return E2E_PORT_MIN + (fnv1a(parts.join('/')) % SPAN);
}

/** The port to use: a non-empty PORT from `env`, otherwise the worktree's own port. */
export function resolveE2ePort({ env = process.env, webDir }) {
  const raw = env.PORT?.trim();
  if (!raw) return e2ePortFor(webDir);
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT must be a TCP port number, got "${env.PORT}"`);
  return port;
}

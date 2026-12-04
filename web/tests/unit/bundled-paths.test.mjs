import assert from 'node:assert/strict';
import { globSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// #282: after the move into web/, import.meta.glob patterns still pointed at the old spike folders.
// Vite resolves an unmatched glob to an empty object, so the lecture catalog and the Russian
// dictionaries were silently empty in the app while node tests (which read the files directly) passed.
// This test resolves every glob in web/src the way Vite does, relative to the file that declares it.
const src = fileURLToPath(new URL('../../src/', import.meta.url));

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|mts|mjs|js)$/.test(name) ? [path] : [];
  });
}

const globs = sourceFiles(src).flatMap((file) =>
  [...readFileSync(file, 'utf8').matchAll(/import\.meta\.glob[^(]*\(\s*'([^']+)'/g)].map((m) => {
    const matches = globSync(m[1], { cwd: dirname(file) }).map((p) => p.replaceAll('\\', '/'));
    return { file: relative(src, file).replaceAll('\\', '/'), pattern: m[1], matches };
  }),
);

test('every import.meta.glob in web/src matches at least one file', () => {
  assert.ok(globs.length > 0, 'the scan found the globs');
  for (const g of globs) assert.ok(g.matches.length > 0, `${g.file}: '${g.pattern}' matches nothing`);
});

test('the lecture catalog glob bundles all 12 lectures', () => {
  const g = globs.find((x) => x.file === 'app/lectures/catalog.ts');
  assert.ok(g, 'catalog.ts declares a glob');
  assert.equal(g.matches.length, 12);
});

test('the Russian dictionaries are looked up by the keys their globs produce', () => {
  const i18n = readFileSync(join(src, 'app/i18n.ts'), 'utf8');
  const lectures = globs.find((x) => x.file === 'app/i18n.ts' && x.pattern.includes('/lectures/'));
  const kernels = globs.find((x) => x.file === 'app/i18n.ts' && x.pattern.includes('/kernels/'));
  assert.equal(lectures?.matches.length, 12);
  assert.ok(kernels?.matches.length > 0);
  // Vite keys a glob result by the path as written in the pattern ('./x' stays './x', '../x' stays '../x').
  const prefix = (pattern) => pattern.slice(0, pattern.lastIndexOf('/') + 1);
  assert.ok(i18n.includes('`' + prefix(lectures.pattern) + 'L${'), `lectureText looks up keys under ${prefix(lectures.pattern)}`);
  assert.ok(i18n.includes('`' + prefix(kernels.pattern) + '${kernel}.json`'), `kernelText looks up keys under ${prefix(kernels.pattern)}`);
});

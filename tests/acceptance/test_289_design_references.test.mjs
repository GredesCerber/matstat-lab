import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const directory = new URL('../../design/scientific-instrument/references/', import.meta.url);
test('#289: all seven user-provided references are intact and mapped to execution tasks', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8'));
  assert.equal(manifest.references.length, 7);
  assert.equal(new Set(manifest.references.map(r => r.id)).size, 7);
  for (const r of manifest.references) {
    assert.ok(r.file.endsWith('.png') && !r.file.includes('..'));
    const bytes = readFileSync(new URL(r.file, directory));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), r.sha256);
    assert.ok(r.use.length > 0 && r.avoid.length > 0);
    assert.ok(r.tasks.includes(289));
  }
});

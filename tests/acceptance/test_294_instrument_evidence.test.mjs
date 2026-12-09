import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const evidence = new URL('../../design/scientific-instrument/evidence/289/', import.meta.url);

test('#294: the pilot includes comparable before/after screenshots and clean reflow evidence', async () => {
  for (const device of ['desktop', 'phone']) {
    for (const screen of ['home', 'explorer']) {
      const sizes = [];
      for (const phase of ['before', 'after']) {
        const png = await readFile(new URL(`${phase}-${screen}-${device}.png`, evidence));
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        sizes.push([png.readUInt32BE(16), png.readUInt32BE(20)]);
      }
      assert.deepEqual(sizes[0], sizes[1], `${screen}/${device} uses the same framing`);
    }
  }
  const after = JSON.parse(await readFile(new URL('after.json', evidence), 'utf8'));
  for (const device of ['desktop', 'phone']) {
    const { home, explorer, consoleErrors } = after.views[device];
    assert.equal(home.overflowX, 0);
    assert.equal(explorer.overflowX, 0);
    assert.equal(home.clippedCards, 0);
    assert.deepEqual(consoleErrors, []);
  }
});

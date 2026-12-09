import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import test from 'node:test';
import * as clt from '../../../src/functional/simulation/clt.mjs';
import * as lln from '../../../src/functional/simulation/lln.mjs';

const simulationDirectory = new URL('../../../src/functional/simulation/', import.meta.url);
const seed = 2048;
const kernels = {
  'clt.mjs': {
    law: clt.exponentialLaw(1.5),
    input: { n: 17, repetitions: 19, standardize: true },
    run: clt.simulateClt,
    uninterrupted: clt.simulateClt,
  },
  'lln.mjs': {
    law: lln.uniform01Law,
    input: { paths: 3, maxK: 101 },
    run: lln.simulateLLN,
    uninterrupted: lln.runLLN,
  },
};

test('every public simulation module has pause and reset coverage', async () => {
  const modules = await readdir(simulationDirectory, { recursive: true });
  const kernelFiles = modules.filter(path => path.endsWith('.mjs') && path !== '_wait-for-resume.mjs');
  assert.deepEqual(kernelFiles.sort(), Object.keys(kernels).sort());
});

for (const [name, { input, law, run, uninterrupted }] of Object.entries(kernels)) {
  const specification = { ...input, law, seed };
  const options = { chunkSize: 13 };
  const positions = [13, 65, 247];

  test(`${name}: pause at three draw offsets and resume with an exact replay`, { timeout: 5000 }, async () => {
    const expected = await uninterrupted(specification);
    let draws = 0;
    const instrumented = { ...law, sample: (...args) => { draws++; return law.sample(...args); } };
    const pausedAt = new Set();
    const actual = await run({ ...specification, law: instrumented }, {
      ...options,
      async waitWhilePaused({ processed }) {
        if (!positions.includes(processed)) return;
        pausedAt.add(processed);
        assert.equal(draws, processed);
        await new Promise(resolve => setTimeout(resolve, 10));
        assert.equal(draws, processed, 'no draws occur while paused');
      },
    });
    assert.deepEqual([...pausedAt], positions);
    assert.deepEqual(actual, expected);
  });

  test(`${name}: reset a paused run and replay its seed from scratch`, { timeout: 5000 }, async () => {
    const controller = new AbortController();
    const paused = Promise.withResolvers();
    const running = run(specification, {
      ...options,
      signal: controller.signal,
      waitWhilePaused({ processed }) {
        if (processed !== positions[1]) return;
        const resume = Promise.withResolvers();
        paused.resolve(resume.resolve);
        return resume.promise;
      },
    });
    const resume = await Promise.race([
      paused.promise,
      running.then(() => assert.fail('run completed before the reset checkpoint')),
    ]);
    controller.abort();
    try {
      await assert.rejects(running, { name: 'AbortError' });
      const restarted = await run(specification, options);
      const fresh = await uninterrupted(specification);
      assert.deepEqual(restarted, fresh);
    } finally {
      resume();
    }
  });
}

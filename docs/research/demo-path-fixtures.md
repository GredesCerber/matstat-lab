# Demo-path numerical reference fixtures — #233

## Acceptance protocol (written before reference generation)

The reference document is `demo-path-fixtures.json` beside this report. It must record each input, independently calculated expected values, absolute/relative tolerances, units, and generation method. The generator must not import a project kernel or call an application random source. The consumer imports kernels only as systems under test. It fails on a missing fixture, missing export, nonfinite value, wrong array length, or tolerance breach.

The reproducible consumer below is documentation, not product code. Save the fenced JavaScript as `.crew/check-demo-fixtures.mjs` in this checkout and run it with Node. Its default fixture path is relative to the checkout root. `KERNEL_ROOT` must explicitly select the directory containing the kernel folders; this avoids silently testing frozen Discovery code while claiming product verification. `NEGATIVE_CONTROL=1` deliberately corrupts the first expected mean and must fail.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
assert.ok(process.env.KERNEL_ROOT, 'Set KERNEL_ROOT explicitly');
const data = JSON.parse(await readFile('docs/research/demo-path-fixtures.json', 'utf8'));
assert.equal(data.schema, 'statum-demo-reference/v1');
assert.ok(data.cases.length >= 20);
if (process.env.NEGATIVE_CONTROL === '1') data.cases[0].expected.mean += 0.1;
let compared = 0;
function compare(actual, expected, tolerance, path) {
  if (typeof expected === 'number') {
    assert.ok(Number.isFinite(actual), path + ': nonfinite/missing actual');
    const error = Math.abs(actual - expected);
    const limit = tolerance.absolute + tolerance.relative * Math.abs(expected);
    assert.ok(error <= limit, `${path}: ${actual} != ${expected}; error ${error} > ${limit}`);
    compared++;
  } else if (Array.isArray(expected)) {
    const values = Array.from(actual);
    assert.equal(values.length, expected.length, path + ': array length');
    expected.forEach((value, i) => compare(values[i], value, tolerance, `${path}[${i}]`));
  } else {
    assert.ok(actual && typeof actual === 'object', path + ': missing object');
    for (const [key, value] of Object.entries(expected)) compare(actual[key], value, tolerance, path + '.' + key);
  }
}
const modules = new Map();
for (const c of data.cases) {
  assert.ok(c.method && c.units && c.tolerance);
  assert.ok(c.tolerance.absolute >= 0 && c.tolerance.relative >= 0);
  assert.match(c.kernel, /^[a-z0-9-]+$/);
  if (!modules.has(c.kernel)) modules.set(c.kernel, await import(pathToFileURL(resolve(process.env.KERNEL_ROOT, c.kernel, 'kernel.mjs'))));
  const k = modules.get(c.kernel);
  let result;
  if (c.adapter === 'law') {
    const law = k.lawFor(c.input.params);
    result = { mean: law.mean, variance: law.variance,
      cdf: c.input.x.map(x => law.cdf(x)), pdf: c.input.x.map(x => law.pdf(x)) };
  } else if (c.adapter === 'prefix') {
    result = k.runningMeans({ draw: (_seed, _stream, i) => c.input.draws[i - 1] }, c.input.draws.length, 7, 1);
  } else if (c.adapter === 'ridge') {
    result = k.ridgeSums({ mean: 0, sd: 1, draw: (_seed, _stream, i) => i + 1 }, c.input.n, c.input.R, 7);
  } else {
    assert.equal(c.adapter, 'call');
    assert.equal(typeof k[c.fn], 'function', c.id + ': missing export');
    result = k[c.fn](...c.input.args);
  }
  compare(result, c.expected, c.tolerance, c.id);
}
console.log(JSON.stringify({ cases: data.cases.length, compared, kernels: [...modules.keys()], node: process.version }));
```

## Results

Pending offline generation and the explicitly selected kernel-baseline run. The initial acceptance invocation must fail before the fixture document exists. Product integration will be distinguished from a frozen-spike baseline; #228 has not yet supplied `web/`.

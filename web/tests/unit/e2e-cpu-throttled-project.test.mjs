// #524: timing-sensitive e2e tests, among them every test that slows the page CPU, run only in the
// single-worker 'timing-sensitive' project, after every other project. This test fails when a spec throttles
// the CPU in a test that project does not select.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const web = fileURLToPath(new URL('../../', import.meta.url));
const e2eDir = join(web, 'tests', 'e2e');
const config = readFileSync(join(web, 'playwright.config.ts'), 'utf8');
const specs = readdirSync(e2eDir).filter(name => name.endsWith('.spec.mjs'));

function listed(name) {
  const block = config.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\];`));
  assert.ok(block, `playwright.config.ts exports ${name}`);
  return [...block[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map(m => m[1].replace(/\\(.)/g, '$1'));
}
const cpuThrottled = listed('cpuThrottledTests');
const timingSensitive = [...cpuThrottled, ...listed('otherTimingSensitiveTests')];

// The same escaping as the config, so the test checks the regular expression Playwright receives.
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const timingGrep = new RegExp(timingSensitive.map(escapeRegExp).join('|'));

const testStart = /(?:^|[^\w.])test(?:\.(?:only|skip|fixme|fail|slow))?\(\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g;
const testsIn = source => [...source.matchAll(testStart)].map(m => ({ index: m.index, quote: m[1], title: m[2] }));

// Every call of Emulation.setCPUThrottlingRate in a spec, with the test that contains it.
function throttlingCalls() {
  const calls = [];
  for (const file of specs) {
    const source = readFileSync(join(e2eDir, file), 'utf8');
    const starts = testsIn(source);
    for (const call of source.matchAll(/setCPUThrottlingRate/g)) {
      const owner = starts.filter(start => start.index < call.index).at(-1);
      const line = source.slice(0, call.index).split('\n').length;
      calls.push({ where: `${file}:${line}`, owner });
    }
  }
  return calls;
}

test('every test that throttles the CPU is listed and selected by the timing-sensitive project', () => {
  const calls = throttlingCalls();
  assert.ok(calls.length > 0, 'the specs still throttle the CPU somewhere');
  for (const { where, owner } of calls) {
    assert.ok(owner, `${where}: setCPUThrottlingRate outside a test(); call it inside a test listed in cpuThrottledTests`);
    assert.notEqual(owner.quote, '`',
      `${where}: a test with a template-literal title throttles the CPU; give it a fixed title and list it in cpuThrottledTests`);
    assert.ok(
      cpuThrottled.includes(owner.title) && timingGrep.test(owner.title),
      `${where}: test "${owner.title}" calls setCPUThrottlingRate but is not in cpuThrottledTests (web/playwright.config.ts)`,
    );
  }
});

test('the grep selects exactly the listed tests, each of them once', () => {
  const titles = specs.flatMap(file => testsIn(readFileSync(join(e2eDir, file), 'utf8')).map(t => t.title));
  for (const title of timingSensitive) {
    assert.equal(titles.filter(t => t === title).length, 1, `"${title}" names exactly one e2e test`);
  }
  assert.equal(titles.filter(title => timingGrep.test(title)).length, timingSensitive.length,
    'the grep selects no other test');
});

test('the timing-sensitive project runs on one worker, after the others, and they skip its tests', () => {
  assert.match(config, /const timingProject = 'timing-sensitive';/);
  assert.match(config, /\[\.\.\.cpuThrottledTests, \.\.\.otherTimingSensitiveTests\]\.map\(escapeRegExp\)/);
  assert.match(config, /\{ name: timingProject, [^}]*grep: timingSensitiveGrep, workers: 1 \}/);
  assert.match(config, /\{ name: startProject, testMatch: \[\], teardown: timingProject \}/);
  const projects = config.slice(config.indexOf('projects: ['));
  const others = [...projects.matchAll(/\{ name: 'desktop'[^}]*\}|testMatch: phoneProjects[\s\S]*?use:/g)];
  assert.equal(others.length, 2, 'desktop and the touch viewport projects are found');
  for (const [block] of others) {
    assert.match(block, /grepInvert: timingSensitiveGrep/);
    assert.match(block, /dependencies: \[startProject\]/);
  }
});

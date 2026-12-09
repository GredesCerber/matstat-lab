import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { loadScenarioSchema, validateScenario } from '../../contracts/scenario.mjs';

const root = new URL('../../', import.meta.url);
const schema = JSON.parse(await readFile(new URL('contracts/scenario.schema.json', root), 'utf8'));

const exampleNames = (await readdir(new URL('contracts/scenarios/', root))).filter((f) => f.endsWith('.json')).sort();
const examples = await Promise.all(exampleNames.map(async (f) => [f, JSON.parse(await readFile(new URL(`contracts/scenarios/${f}`, root), 'utf8'))]));

// Visible kernel stations of the catalog (catalog.ts is TypeScript, so it is read as text).
const catalogSource = await readFile(new URL('web/src/app/stations/catalog.ts', root), 'utf8');
const catalogStations = new Map();
for (const m of catalogSource.matchAll(/\{ kind: 'kernel', id: '([^']+)'([^\r\n]*)/g)) {
  const kernel = /kernel: '([^']+)'/.exec(m[2])?.[1];
  catalogStations.set(m[1], { kernel, hidden: /hidden: true/.test(m[2]) });
}
const kernels = new Map();
async function loadKernel(id) {
  if (!kernels.has(id)) {
    const mod = await import(new URL(`web/src/app/kernels/${id}/kernel.mjs`, root));
    kernels.set(id, mod.default ?? mod);
  }
  return kernels.get(id);
}
/** The params a lab runs with: the station override, else meta.params (contracts/kernel.md, `Kernel`). */
const labParams = (kernel, lab) => kernel.stations?.[lab]?.params ?? kernel.meta.params;

const clone = (o) => structuredClone(o);
const base = () => clone(examples.find(([f]) => f.startsWith('confidence'))[1]);
const messages = (result) => result.errors.map((e) => e.message);

test('#263 ships 2 to 4 example scenarios across different labs', () => {
  assert.ok(examples.length >= 2 && examples.length <= 4, `found ${examples.length} examples`);
  assert.equal(new Set(examples.map(([, s]) => s.lab)).size, examples.length);
});

test('#263 every example scenario in contracts/scenarios passes the schema', () => {
  for (const [file, scenario] of examples) {
    const result = validateScenario(scenario);
    assert.deepEqual(result.errors, [], file);
    assert.equal(result.valid, true, file);
  }
});

test('#263 the validator reads contracts/scenario.schema.json, not a copy', () => {
  assert.deepEqual(loadScenarioSchema(), schema);
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.ok(schema.$id);
  assert.deepEqual(schema.required, ['lab', 'seed', 'model', 'params', 'n', 'R', 'question']);
  // A schema handed in changes the verdict, and a keyword outside the supported subset is refused.
  const tight = { type: 'object', required: ['question'], properties: { question: { type: 'string', maxLength: 3 } } };
  assert.equal(validateScenario(base(), tight).valid, false);
  assert.throws(() => validateScenario({}, { oneOf: [] }), /Unsupported schema keyword 'oneOf'/);
  const names = new Set();
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) { names.add(k); walk(v); }
  })(schema);
  assert.ok(names.has('if') && names.has('then') && names.has('enum'));
});

test('#263 a scenario without a lab fails with a message naming lab', () => {
  const s = base();
  delete s.lab;
  const result = validateScenario(s);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.field === 'lab' && e.path === '/lab' && /missing required field 'lab'/.test(e.message)), messages(result).join('; '));
});

test('#263 a scenario without a seed fails with a message naming seed', () => {
  const s = base();
  delete s.seed;
  const result = validateScenario(s);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.field === 'seed' && /missing required field 'seed'/.test(e.message)), messages(result).join('; '));
});

test('#263 every required field is reported by name when missing', () => {
  for (const field of schema.required) {
    const s = base();
    delete s[field];
    const result = validateScenario(s);
    assert.equal(result.valid, false, field);
    assert.ok(result.errors.some((e) => e.field === field && e.message.includes(`'${field}'`)), `${field}: ${messages(result)}`);
  }
});

test('#263 other invalid scenarios fail with messages that name the field', () => {
  const cases = [
    ['unknown model', (s) => { s.model = 'lecture-nonsense'; }, 'model'],
    ['model of another kernel', (s) => { s.model = 'lecture-limit-theorems'; }, 'model'],
    ['unknown lab', (s) => { s.lab = 'nowhere'; }, 'lab'],
    ['unknown param key', (s) => { s.params.bogus = 1; }, 'params.bogus'],
    ['param key of another lab', (s) => { s.params.sigmaKnown = 1; }, 'params.sigmaKnown'],
    ['n inside params', (s) => { s.params.n = 10; }, 'params.n'],
    ['param above max', (s) => { s.params.gamma = 0.999; }, 'params.gamma'],
    ['param of wrong type', (s) => { s.params.gamma = '0.95'; }, 'params.gamma'],
    ['seed above uint32', (s) => { s.seed = 4294967296; }, 'seed'],
    ['negative seed', (s) => { s.seed = -1; }, 'seed'],
    ['fractional seed', (s) => { s.seed = 1.5; }, 'seed'],
    ['string seed', (s) => { s.seed = '7'; }, 'seed'],
    ['n below the kernel minimum', (s) => { s.n = 1; }, 'n'],
    ['n null where the lab declares n', (s) => { s.n = null; }, 'n'],
    ['R above the kernel maximum', (s) => { s.R = 4000000; }, 'R'],
    ['R set where the lab declares no R', () => {}, 'R', 'lln'],
    ['empty question', (s) => { s.question = ''; }, 'question'],
    ['unknown top-level field', (s) => { s.extra = true; }, 'extra'],
    ['unsupported version', (s) => { s.version = 2; }, 'version'],
    ['prediction with one answer', (s) => { s.prediction.answers = ['only']; }, 'prediction.answers'],
    ['prediction without question', (s) => { delete s.prediction.question; }, 'prediction.question'],
    ['after of wrong type', (s) => { s.after = 5; }, 'after'],
    ['scenario is not an object', () => {}, '', 'array'],
  ];
  for (const [label, mutate, field, variant] of cases) {
    let s = base();
    if (variant === 'lln') { s = clone(examples.find(([f]) => f.startsWith('lln'))[1]); s.R = 1000; }
    else if (variant === 'array') s = [];
    else mutate(s);
    const result = validateScenario(s);
    assert.equal(result.valid, false, label);
    if (field) assert.ok(result.errors.some((e) => e.message.includes(`'${field}'`)), `${label}: ${messages(result)}`);
  }
  // A shifted seed and R of 0 or the uint32 bounds are fine where the ranges allow them.
  for (const seed of [0, 4294967295]) { const s = base(); s.seed = seed; assert.equal(validateScenario(s).valid, true, `seed ${seed}`); }
});

test('#263 names in scenario.md and the schema are the kernel contract names', async () => {
  const doc = await readFile(new URL('contracts/scenario.md', root), 'utf8');
  assert.match(doc, /contracts\/kernel\.md/);

  const branches = schema.allOf;
  assert.ok(branches.length > 0);
  const schemaLabs = branches.map((b) => b.if.properties.lab.const);
  assert.deepEqual(schemaLabs, schema.properties.lab.enum, 'one if/then branch per lab enum value');
  const schemaModels = new Set();
  for (const b of branches) {
    const lab = b.if.properties.lab.const;
    const station = catalogStations.get(lab);
    assert.ok(station, `lab ${lab} is a kernel station in catalog.ts`);
    assert.equal(station.hidden, false, `lab ${lab} is visible`);
    const model = b.then.properties.model.const;
    schemaModels.add(model);
    assert.equal(model, station.kernel, `lab ${lab} runs on its catalog kernel`);
    assert.ok(schema.properties.model.enum.includes(model));
    const kernel = await loadKernel(model);
    assert.equal(kernel.meta.id, model, 'model is KernelMeta.id');
    const declared = new Map(labParams(kernel, lab).map((p) => [p.key, p]));
    const props = b.then.properties.params.properties;
    assert.equal(b.then.properties.params.additionalProperties, false);
    for (const [key, rule] of Object.entries(props)) {
      const p = declared.get(key);
      assert.ok(p, `${lab}: param ${key} is declared by ${model}`);
      assert.notEqual(key, 'n'); assert.notEqual(key, 'R');
      assert.equal(rule.minimum, p.min, `${lab}.${key} min`);
      assert.equal(rule.maximum, p.max, `${lab}.${key} max`);
    }
    // Every declared param except n and R is expressible, so the schema cannot drift from the kernel.
    assert.deepEqual(Object.keys(props).sort(), [...declared.keys()].filter((k) => k !== 'n' && k !== 'R').sort(), `${lab} params`);
    for (const top of ['n', 'R']) {
      const rule = b.then.properties[top];
      const p = declared.get(top);
      if (p) { assert.equal(rule.type, 'integer'); assert.equal(rule.minimum, p.min); assert.equal(rule.maximum, p.max); }
      else assert.equal(rule.type, 'null', `${lab} declares no ${top}`);
    }
  }
  assert.deepEqual([...schemaModels].sort(), [...schema.properties.model.enum].sort());
});

test('#263 every example uses real kernel names, in-range values and a station of its model', async () => {
  for (const [file, s] of examples) {
    const station = catalogStations.get(s.lab);
    assert.ok(station && !station.hidden, `${file}: lab ${s.lab} is a visible catalog station`);
    assert.equal(station.kernel, s.model, `${file}: lab ${s.lab} runs on ${s.model}`);
    const kernel = await loadKernel(s.model);
    const declared = new Map(labParams(kernel, s.lab).map((p) => [p.key, p]));
    for (const [key, value] of Object.entries(s.params)) {
      const p = declared.get(key);
      assert.ok(p, `${file}: ${key} is declared by ${s.model} for ${s.lab}`);
      assert.ok(value >= p.min && value <= p.max, `${file}: ${key}=${value} within ${p.min}..${p.max}`);
      assert.ok(Math.abs(Math.round((value - p.min) / p.step) * p.step + p.min - value) < 1e-9, `${file}: ${key} lies on the step grid`);
    }
    for (const top of ['n', 'R']) {
      const p = declared.get(top);
      if (p) {
        assert.ok(Number.isInteger(s[top]) && s[top] >= p.min && s[top] <= p.max, `${file}: ${top} within ${p.min}..${p.max}`);
        assert.equal((s[top] - p.min) % p.step, 0, `${file}: ${top} lies on the step grid`);
      } else assert.equal(s[top], null, `${file}: ${s.lab} declares no ${top}`);
    }
    assert.ok(Number.isInteger(s.seed) && s.seed >= 0 && s.seed <= 4294967295);
  }
});

test('#263 every example replays: the kernel runs it and the same seed gives the same result', async () => {
  for (const [file, s] of examples) {
    const kernel = await loadKernel(s.model);
    const params = { ...s.params, ...(s.n === null ? {} : { n: s.n }), ...(s.R === null ? {} : { R: s.R }) };
    const first = kernel.run(params, { seed: s.seed, station: s.lab });
    const second = kernel.run(params, { seed: s.seed, station: s.lab });
    assert.ok(Array.isArray(first.readouts), `${file}: result has readouts`);
    assert.deepEqual(first, second, `${file}: seeded run is repeatable`);
  }
});

test('#263 scenario.md documents every field, the n/R rule, the seed range and versioning', async () => {
  const doc = await readFile(new URL('contracts/scenario.md', root), 'utf8');
  for (const field of Object.keys(schema.properties)) assert.ok(doc.includes(`\`${field}\``), `field ${field} is documented`);
  for (const lab of schema.properties.lab.enum) assert.ok(doc.includes(`\`${lab}\``), `lab ${lab} is listed`);
  for (const model of schema.properties.model.enum) assert.ok(doc.includes(`\`${model}\``), `model ${model} is listed`);
  assert.match(doc, /4294967295|4,294,967,295/);
  assert.match(doc, /scenario\.schema\.json/);
  assert.match(doc, /scenario\.mjs/);
  for (const [file] of examples) assert.ok(doc.includes(file), `example ${file} is listed`);
});

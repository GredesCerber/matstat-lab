// Dependency-free validator for contracts/scenario.schema.json (JSON Schema draft 2020-12 subset).
// Supported keywords: type, enum, const, required, properties, additionalProperties (false or schema),
// minimum, maximum, minLength, maxLength, pattern, items, minItems, maxItems, allOf, if/then.
// Annotation keywords ($schema, $id, title, description) are ignored; any other keyword throws,
// so the schema cannot silently use something this validator does not check.
import { readFileSync } from 'node:fs';

export const schemaUrl = new URL('./scenario.schema.json', import.meta.url);
const ANNOTATIONS = new Set(['$schema', '$id', 'title', 'description']);
const SUPPORTED = new Set([
  'type', 'enum', 'const', 'required', 'properties', 'additionalProperties', 'minimum', 'maximum',
  'minLength', 'maxLength', 'pattern', 'items', 'minItems', 'maxItems', 'allOf', 'if', 'then',
]);

let cached;
/** Reads and parses contracts/scenario.schema.json (cached). */
export function loadScenarioSchema() {
  cached ??= JSON.parse(readFileSync(schemaUrl, 'utf8'));
  return cached;
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) => (t === 'number' ? typeof v === 'number' && Number.isFinite(v) : t === 'integer' ? Number.isInteger(v) : typeOf(v) === t);
const show = (v) => (typeof v === 'string' ? JSON.stringify(v.length > 40 ? `${v.slice(0, 37)}...` : v) : JSON.stringify(v));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function pointer(path) {
  return path.length ? `/${path.join('/')}` : '';
}
function describe(path) {
  return path.length ? `'${path.join('.')}'` : 'scenario';
}

function check(schema, value, path, errors) {
  for (const key of Object.keys(schema)) {
    if (!ANNOTATIONS.has(key) && !SUPPORTED.has(key)) throw new Error(`Unsupported schema keyword '${key}' at ${pointer(path) || '/'}`);
  }
  const at = (message) => errors.push({ path: pointer(path), field: path.length ? String(path[path.length - 1]) : '', message });
  const name = describe(path);

  if (schema.type !== undefined) {
    const types = [].concat(schema.type);
    if (!types.some((t) => isType(value, t))) {
      at(`field ${name} must be ${types.join(' or ')}, got ${typeOf(value)}`);
      return;
    }
  }
  if (schema.const !== undefined && !sameJson(value, schema.const)) at(`field ${name} must be ${show(schema.const)}, got ${show(value)}`);
  if (schema.enum && !schema.enum.some((e) => sameJson(e, value))) {
    at(`field ${name} must be one of ${schema.enum.map(show).join(', ')}, got ${show(value)}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) at(`field ${name} must be at least ${schema.minimum}, got ${value}`);
    if (schema.maximum !== undefined && value > schema.maximum) at(`field ${name} must be at most ${schema.maximum}, got ${value}`);
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) at(`field ${name} must have at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) at(`field ${name} must have at most ${schema.maxLength} characters, got ${value.length}`);
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) at(`field ${name} must match ${schema.pattern}, got ${show(value)}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) at(`field ${name} must have at least ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) at(`field ${name} must have at most ${schema.maxItems} items`);
    if (schema.items) value.forEach((item, i) => check(schema.items, item, [...path, i], errors));
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) {
        errors.push({ path: pointer([...path, key]), field: key, message: `missing required field '${[...path, key].join('.')}'` });
      }
    }
    const props = schema.properties ?? {};
    for (const [key, sub] of Object.entries(props)) if (Object.hasOwn(value, key)) check(sub, value[key], [...path, key], errors);
    if (schema.additionalProperties !== undefined) {
      for (const key of Object.keys(value)) {
        if (Object.hasOwn(props, key)) continue;
        if (schema.additionalProperties === false) {
          errors.push({ path: pointer([...path, key]), field: key, message: `unknown field '${[...path, key].join('.')}'` });
        } else check(schema.additionalProperties, value[key], [...path, key], errors);
      }
    }
  }
  for (const sub of schema.allOf ?? []) check(sub, value, path, errors);
  if (schema.if) {
    const probe = [];
    check(schema.if, value, path, probe);
    if (probe.length === 0 && schema.then) check(schema.then, value, path, errors);
  }
}

/** Validates a scenario object; returns `{ valid, errors: [{ path, field, message }] }`. */
export function validateScenario(scenario, schema = loadScenarioSchema()) {
  const errors = [];
  check(schema, scenario, [], errors);
  return { valid: errors.length === 0, errors };
}

// schema-check.js — tiny JSON Schema validator (draft-2020-12 subset) used by tests
// and ingest gates. Supports: type, required, properties, additionalProperties,
// items, min/maxItems, enum, const, minimum/maximum, $ref (local #/definitions or #/$defs).
// Format keywords are noted but not enforced (URI etc. are only annotations here).

function isObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function resolveRef(root, ref) {
  if (typeof ref !== 'string') return null;
  if (ref.startsWith('#/')) {
    const parts = ref.slice(2).split('/');
    let cur = root;
    for (const p of parts) {
      const key = p.replace(/~1/g, '/').replace(/~0/g, '~');
      if (!isObject(cur)) return null;
      cur = cur[key];
    }
    return cur;
  }
  return null;
}

function typeMatches(v, t) {
  switch (t) {
    case 'object': return isObject(v);
    case 'array': return Array.isArray(v);
    case 'string': return typeof v === 'string';
    case 'number': return typeof v === 'number';
    case 'integer': return typeof v === 'number' && Number.isInteger(v);
    case 'boolean': return typeof v === 'boolean';
    case 'null': return v === null;
    default: return true;
  }
}

function validate(root, schema, data, path = '') {
  const errors = [];
  if (!isObject(schema) && typeof schema !== 'boolean') return errors;
  if (schema === true) return errors;
  if (schema === false) { errors.push({ path, message: 'value not allowed' }); return errors; }

  if (schema.$ref) {
    const target = resolveRef(root, schema.$ref);
    if (!target) { errors.push({ path, message: `cannot resolve ${schema.$ref}` }); return errors; }
    return validate(root, target, data, path);
  }

  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some(t => typeMatches(data, t))) {
      errors.push({ path, message: `expected type ${types.join('|')}, got ${Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data}` });
    }
  }

  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(data)) {
    errors.push({ path, message: `expected const ${JSON.stringify(schema.const)}` });
  }

  if (Array.isArray(schema.enum) && !schema.enum.some(e => JSON.stringify(e) === JSON.stringify(data))) {
    errors.push({ path, message: `expected one of ${JSON.stringify(schema.enum)}` });
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) errors.push({ path, message: `minimum ${schema.minimum}` });
    if (schema.maximum !== undefined && data > schema.maximum) errors.push({ path, message: `maximum ${schema.maximum}` });
  }

  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) errors.push({ path, message: `minItems ${schema.minItems}` });
    if (schema.maxItems !== undefined && data.length > schema.maxItems) errors.push({ path, message: `maxItems ${schema.maxItems}` });
    if (schema.items) {
      data.forEach((item, i) => errors.push(...validate(root, schema.items, item, `${path}[${i}]`)));
    }
  }

  if (isObject(data)) {
    if (Array.isArray(schema.required)) {
      for (const k of schema.required) {
        if (!(k in data)) errors.push({ path, message: `missing required property "${k}"` });
      }
    }
    if (isObject(schema.properties)) {
      for (const k in data) {
        if (k in schema.properties) {
          errors.push(...validate(root, schema.properties[k], data[k], `${path}.${k}`));
        } else if (schema.additionalProperties === false) {
          errors.push({ path: `${path}.${k}`, message: 'additional property not allowed' });
        } else if (isObject(schema.additionalProperties)) {
          errors.push(...validate(root, schema.additionalProperties, data[k], `${path}.${k}`));
        }
      }
    }
  }

  return errors;
}

module.exports = function check(schema, data) {
  const errors = validate(schema, schema, data, '$');
  return { valid: errors.length === 0, errors };
};

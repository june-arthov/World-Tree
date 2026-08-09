// signature.js — a declared input/output contract for a free-text LLM call, ported from one real
// idea in stanfordnlp/dspy (a Python-only framework, so the library itself can't be installed here):
// DSPy's Signature ("location, mood -> haiku") + its text-field-marker Adapter (the fallback path
// DSPy itself uses for models with no native JSON mode). alethia-triage.js already reinvented a
// crude version of that adapter by hand ("DOER: <id>\nWHY: <reason>", parsed with one-off regexes,
// silently falling back to the registry on any parse miss). This formalizes it into one small,
// testable module instead of leaving every future LLM call to reinvent its own regex.
//
// NOT a port of DSPy itself — no optimizers, no few-shot bootstrapping, no Python. Just the piece
// that was worth having in plain JS: declare the fields once, get the prompt AND the parser from
// the same declaration, and know exactly which fields a parse actually captured.
'use strict';

function defineSignature(spec) {
  const inputs = spec.inputs || [];
  const outputs = spec.outputs || [];
  if (!outputs.length) throw new Error('signature needs at least one output field');

  // The instruction block every field-marker adapter needs: one line per output field, in order,
  // so a model that ignores formatting still tends to emit them in the declared sequence.
  function fieldBlock(fields) {
    return fields.map((f) => f.name.toUpperCase() + ': ' + (f.desc || '<' + (f.type || 'text') + '>')).join('\n');
  }

  function prompt(values) {
    const inputText = inputs.map((f) => f.name.toUpperCase() + ': ' + String((values || {})[f.name] == null ? '' : values[f.name])).join('\n');
    const instructions = spec.instructions ? spec.instructions.trim() + '\n\n' : '';
    return instructions + (inputText ? inputText + '\n\n' : '') +
      'Reply in EXACTLY this shape, one field per line, nothing before or after:\n' + fieldBlock(outputs);
  }

  // Tolerant of markdown emphasis around the field name (**DOER:**), extra blank lines, and a
  // field appearing anywhere in the reply rather than strictly in order — models drift from the
  // requested shape constantly; a parser that only accepts the exact shape is not a parser.
  function parse(raw) {
    const text = String(raw || '');
    const fields = {};
    const missing = [];
    for (const f of outputs) {
      const rx = new RegExp('\\*{0,2}' + f.name + '\\*{0,2}\\s*:\\*{0,2}\\s*(.+)', 'i');
      const m = text.match(rx);
      if (m) {
        let v = m[1].trim().replace(/\*+$/, '').trim();
        if (f.type === 'bool') v = /^(true|yes|1)$/i.test(v);
        else if (f.type === 'number') { const n = Number(v); v = isNaN(n) ? v : n; }
        fields[f.name] = v;
      } else {
        missing.push(f.name);
      }
    }
    return { fields, missing, ok: missing.length === 0, raw: text };
  }

  return { name: spec.name || 'signature', inputs, outputs, prompt, parse };
}

module.exports = { defineSignature };

// ── node self-test (`node server/lib/signature.js`) ──
if (require.main === module) {
  const assert = require('assert');
  const sig = defineSignature({
    name: 'route-wish',
    inputs: [{ name: 'wish' }, { name: 'roster' }],
    outputs: [{ name: 'doer' }, { name: 'why' }],
    instructions: 'Route this wish to exactly one doer.',
  });

  const p = sig.prompt({ wish: 'fix the shader freeze', roster: 'drxr — render/perf' });
  assert.ok(p.indexOf('WISH: fix the shader freeze') > -1, 'prompt includes the input field');
  assert.ok(p.indexOf('DOER: <text>') > -1, 'prompt asks for the DOER field');

  const clean = sig.parse('DOER: drxr\nWHY: it is a render/perf bug');
  assert.strictEqual(clean.fields.doer, 'drxr', 'plain field parses');
  assert.strictEqual(clean.ok, true, 'no missing fields');

  const markdown = sig.parse('**DOER:** drxr\n**WHY:** shader freeze');
  assert.strictEqual(markdown.fields.doer, 'drxr', 'markdown-emphasized field still parses');

  const partial = sig.parse('DOER: drxr\n(no reason given)');
  assert.deepStrictEqual(partial.missing, ['why'], 'a missing field is reported, not silently blank');
  assert.strictEqual(partial.ok, false, 'ok is false when a field is missing');

  const typed = defineSignature({ outputs: [{ name: 'urgent', type: 'bool' }, { name: 'count', type: 'number' }] });
  const t = typed.parse('URGENT: yes\nCOUNT: 3');
  assert.strictEqual(t.fields.urgent, true, 'bool field coerces');
  assert.strictEqual(t.fields.count, 3, 'number field coerces');

  console.log('signature.js self-test: 7/7 OK');
}

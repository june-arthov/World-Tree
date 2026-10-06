// test-aetherscript.js — the foundry's gate: parsing, lint law, geometry sanity
const A = require('/root/dashboard_v3/public/aetherscript/glyph-compiler.js');
const assert = require('assert');
let pass = 0;

// 1. the three canonical phrases compile
for (const [k, p] of Object.entries(A.PHRASES)) {
  const r = A.compile(p);
  assert.ok(r.ok, `${k} (${p}) must compile: ${r.error}`);
  assert.ok(r.geometry.stems.length >= 1, `${k} needs stems`);
  pass++;
}

// 2. straight-line lint: every segment legal (the Curves-Forbidden law)
for (const [k, p] of Object.entries(A.PHRASES)) {
  const r = A.compile(p);
  const segs = r.geometry.stems.flatMap(s => s.segments).concat(r.geometry.detGeom.segments || []);
  const lint = A.lint(segs);
  assert.ok(lint.ok, `${k} lint fail: ${JSON.stringify(lint.violations.slice(0,2))}`);
  pass++;
}

// 3. ligature parses
const lig = A.parse('K+RA -VOID');
assert.ok(lig.ok && lig.stems[0].some(t => t.ligature === 'R'), 'K+R ligature parsed');
pass++;

// 4. mirror stem parses
const mir = A.parse('SI·KI | KAR·FI -GRAVE');
assert.ok(mir.ok && mir.stems.length === 2 && mir.stems[1].length === 2, 'mirror stem parsed');
pass++;

// 5. the honesty law: garbage compiles to broken filament + DREAM
const bad = A.compile('HELLO WORLD');
assert.ok(bad.ok === false && bad.geometry.det === 'DREAM' && bad.geometry.filaments[0].broken, 'garbage -> broken filament');
pass++;

// 6. tag validation
assert.ok(A.parse('KO -NOPE').error, 'unknown tag rejected');
assert.ok(A.parse('KO|X|Y').error, 'two mirrors rejected');
pass++;

console.log(`AETHER-SCRIPT COMPILER: ${pass}/6 test groups PASS`);
console.log('phrases:', Object.values(A.PHRASES).join(' · '));
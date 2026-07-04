// foldergraph.test.js — locks the canonical Folder-VR OS node model (plan 45, L0).
// The wishing tree and the folder graph are ONE substrate: a wish is a proto-folder; the decision LENS
// (why/what/who/when/howMuch) is both the promotion path and the node's quality metadata. These tests
// pin the schema, the wish→node projection, promotion/transition guards, and the unify merge so the
// foundation every later layer (server/2D/CRDT/3D/VR/AI) composes on can't drift.
const test = require('node:test');
const assert = require('node:assert');
const FG = require('../public/farmforge/lib/foldergraph-core.js');

test('quality score = lens completeness (0..1)', () => {
  assert.strictEqual(FG.qualityScore({}), 0);
  assert.strictEqual(FG.qualityScore({ why: 'a', what: 'b' }), 0.4);
  assert.strictEqual(FG.qualityScore({ why: 'a', what: 'b', who: 'c', when: 'd', howMuch: 'e' }), 1);
  assert.strictEqual(FG.qualityScore({ why: '   ' }), 0, 'whitespace does not count as filled');
});

test('wishToNode: a wish is a proto-folder (WHY = the wish text)', () => {
  const n = FG.wishToNode({ id: 'w1', text: 'open a door', realm: 'wayfare', agent: 'mark', heat: 3 });
  assert.strictEqual(n.state, 'wish');
  assert.strictEqual(n.realm, 'wayfare');
  assert.strictEqual(n.quality.why, 'open a door');
  assert.strictEqual(n.contents.length, 0);
  assert.strictEqual(FG.wishToNode({ text: 'x', realm: 'not-a-realm' }).realm, 'sifu', 'unknown realm → sifu');
});

test('promote: wish → folder requires the FULL lens', () => {
  const w = FG.wishToNode({ id: 'w1', text: 'open a door', realm: 'wayfare' });
  const partial = FG.promote(w, { what: 'a portal' });
  assert.strictEqual(partial.ok, false);
  assert.match(partial.error, /incomplete/);
  const full = FG.promote(w, { what: 'a portal', who: 'mark', when: 'F1', howMuch: 'small' });
  assert.strictEqual(full.ok, true);
  assert.strictEqual(full.node.state, 'folder');
  assert.strictEqual(full.node.quality.score, 1);
  assert.strictEqual(w.state, 'wish', 'promote is pure — original node unchanged');
});

test('transition guards: only legal lifecycle steps', () => {
  assert.ok(FG.canAdvance('wish', 'folder'));
  assert.ok(FG.canAdvance('folder', 'built'));
  assert.ok(FG.canAdvance('built', 'learned'));
  assert.ok(!FG.canAdvance('wish', 'built'), 'cannot skip folder');
  assert.ok(!FG.canAdvance('folder', 'learned'), 'must be built before learned');
  const folder = FG.promote(FG.wishToNode({ id: 'w', text: 't', realm: 'forge' }), { what: 'a', who: 'b', when: 'c', howMuch: 'd' }).node;
  assert.strictEqual(FG.promote(folder, {}).ok, false, 'cannot re-promote a folder');
  assert.strictEqual(FG.advance(folder, 'built').ok, true);
});

test('validateNode catches bad nodes', () => {
  assert.ok(FG.validateNode(FG.wishToNode({ id: 'w', text: 't', realm: 'sifu' })).ok);
  const bad = FG.validateNode({ id: '', state: 'nope', realm: 'nope', contents: 'x' });
  assert.strictEqual(bad.ok, false);
  assert.ok(bad.errors.length >= 3);
});

test('unify: 7 realm roots + wishes parented to their realm', () => {
  const g = FG.unify({
    wishes: [{ id: 'w1', text: 'a tool', realm: 'forge' }],
    knowledge: [{ id: 'k1', label: 'Recall note', realm: 'sifu', desc: 'x' }],
  });
  assert.strictEqual(g.nodes.filter((n) => n.id.startsWith('realm:')).length, 7, '7 realm roots');
  assert.ok(g.nodes.find((n) => n.id === 'w1' && n.state === 'wish'));
  assert.ok(g.nodes.find((n) => n.id === 'k1' && n.state === 'learned'));
  assert.ok(g.links.find((l) => l[0] === 'w1' && l[1] === 'realm:forge'), 'wish → its realm root');
  // dedup: a folder with an existing id doesn't duplicate
  const g2 = FG.unify({ wishes: [{ id: 'dup', text: 'a', realm: 'sifu' }], folders: [{ id: 'dup', label: 'B', realm: 'sifu' }] });
  assert.strictEqual(g2.nodes.filter((n) => n.id === 'dup').length, 1, 'no duplicate ids');
});

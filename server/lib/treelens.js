'use strict';
/* treelens.js — 🌳 THE TREE ONTOLOGY (plan 66): every entity in the system located on the
 * World-Tree's ANATOMY, as one DIMENSION among many. The tree is not a metaphor bolted on —
 * the code already lives it (the overflow law "sheds un-granted LEAVES", granted wishes are
 * RINGS, votes are WATERS, skills are FRUIT you can pick and replant). This module names the
 * whole body and registers the LENSES so every surface (2D/3D graphs, wells, boards) classifies
 * identically.
 *
 * ANATOMY (where an entity lives on the tree):
 *   roots       — what draws from the soil, unseen: ledgers, event logs, stores, infra
 *   trunk       — the load-bearing spine sap flows through: World API, protocol twins,
 *                 kinded store, the council brains, the audio bus
 *   canopy      — the living surface where dreamers dwell: the scapes and their UIs
 *   leaves      — living wishes: they catch light (attention); un-granted leaves shed on
 *                 overflow (the law already in wishlist.js)
 *   seeds       — brand-new intention: fresh unwatered wishes, remixable graphs, castable
 *                 skill copies (a cast is a seed replanted)
 *   fruits      — ripened builds: granted wishes that carry a memory of what they BECAME,
 *                 and skills kept in the library
 *   rings       — the permanent memory: every granted wish, forever (never shed)
 *   tributaries — the value flows watering it all: attention (waters), care (kind hands),
 *                 craft (skill casts), presence (quest presses) — the toroidal streams
 *
 * DIMS (the multi-dimensional lens registry — classifications, qualities, data-structure):
 *   anatomy · realm (BOOP's 7+) · arms (A/R/M/S) · state (seed→pending→dispatched→done) ·
 *   evidence (recall's contract) · provenance (K6 {source,by}) · tributary (value flow) ·
 *   element (nine-elements — DECLARED, wiring future)
 *
 * Pure + node-tested: `node server/lib/treelens.js`.
 */

const ANATOMY = {
  roots: { glyph: '🕸', name: 'Roots', law: 'unseen, feeds everything — ledgers, logs, stores' },
  trunk: { glyph: '🪵', name: 'Trunk', law: 'one spine, no side doors — the governed lanes' },
  canopy: { glyph: '☁️', name: 'Canopy', law: 'where dreamers live — the scapes' },
  leaves: { glyph: '🍃', name: 'Leaves', law: 'living wishes catch attention; un-granted leaves shed on overflow' },
  seeds: { glyph: '🌰', name: 'Seeds', law: 'fresh intention — unwatered, unproven, precious' },
  fruits: { glyph: '🍎', name: 'Fruits', law: 'ripened builds — carry their memory, can be picked and replanted' },
  rings: { glyph: '💍', name: 'Rings', law: 'the tree never forgets a granted wish' },
  tributaries: { glyph: '🌊', name: 'Tributaries', law: 'value flows, never hoards — attention, care, craft, presence' },
};

// SL3 — the ONE realm taxonomy. classify.js derives its rich REALMS keys from here, and the
// client foldergraph-core.js mirrors this exact order. Change it HERE, not in three places.
const REALM_KEYS = ['cartograph', 'wayfare', 'fellowship', 'forge', 'dreamfield', 'sifu', 'foundation'];

const DIMS = [
  { key: 'anatomy', name: 'Tree Anatomy', values: Object.keys(ANATOMY), of: 'where on the tree body' },
  { key: 'realm', name: 'Realm', values: REALM_KEYS, of: 'which mythos department (BOOP)' },
  { key: 'arms', name: 'ARMS Layer', values: ['applications', 'routines', 'memory', 'skills'], of: 'agentic OS layer (/api/brainmap)' },
  { key: 'state', name: 'Lifecycle', values: ['seed', 'pending', 'dispatched', 'done', 'granted'], of: 'wish lifecycle' },
  { key: 'evidence', name: 'Evidence', values: ['exact_title', 'heading_hit', 'title_partial', 'keyword_match', 'weak_match'], of: 'why retrieval matched (recall contract)' },
  { key: 'provenance', name: 'Provenance', values: ['upload', 'forge', 'world-api', 'skill-cast', 'agent', 'human'], of: 'who/what made it (K6)' },
  { key: 'tributary', name: 'Tributary', values: ['attention', 'care', 'craft', 'presence', 'intention'], of: 'which value stream feeds it (toroidal)' },
  { key: 'element', name: 'Element', values: ['earth', 'water', 'air', 'fire', 'aether', 'tree', 'metal', 'electrical', 'plasma'], of: 'nine-elements nature (declared — wiring is a future stone)' },
  { key: 'sceneType', name: 'Scene Type', values: ['sandbox', 'scape', 'dreamball'], of: 'Scene Ledger classification (scene-manifest meta.type)' },
  { key: 'sceneStatus', name: 'Scene Lifecycle', values: ['started', 'doing', 'done', 'published'], of: 'Scene Ledger lifecycle (scene-manifest meta.status)' },
];

// pure: where does a WISH live on the tree right now? (the seed→leaf→ring→fruit lifecycle)
function anatomyOfWish(w, now) {
  if (!w) return 'seeds';
  const granted = w.status === 'done' || w.status === 'granted';
  if (granted) return (w.memory || w.skill) ? 'fruits' : 'rings';
  const created = w.time || w.created;
  const ageH = created ? Math.max(0, ((now || Date.now()) - new Date(created).getTime()) / 3.6e6) : 999;
  if ((Number(w.votes) || 0) === 0 && ageH < 48) return 'seeds';   // fresh + unwatered = still a seed
  return 'leaves';
}

// pure: which tributaries feed this wish (the value streams that touched it)
function tributariesOf(w) {
  if (!w) return [];
  const t = [];
  if ((Number(w.votes) || 0) > 0) t.push('attention');
  if (w.helper) t.push('care');
  if (w.context && (w.context.origin === 'skill-cast' || w.context.origin === 'world-api')) t.push('craft');
  if (w.context && w.context.by) t.push('intention');
  return t;
}

module.exports = { ANATOMY, DIMS, REALM_KEYS, anatomyOfWish, tributariesOf };

// self-test: node server/lib/treelens.js
if (require.main === module) {
  const assert = require('assert');
  const now = Date.parse('2026-07-09T12:00:00Z');
  assert.strictEqual(anatomyOfWish({ status: 'granted', memory: 'it became real' }), 'fruits', 'granted+memory = fruit');
  assert.strictEqual(anatomyOfWish({ status: 'done' }), 'rings', 'granted plain = ring');
  assert.strictEqual(anatomyOfWish({ status: 'pending', votes: 0, time: '2026-07-09T10:00:00Z' }, now), 'seeds', 'fresh unwatered = seed');
  assert.strictEqual(anatomyOfWish({ status: 'pending', votes: 3, time: '2026-07-09T10:00:00Z' }, now), 'leaves', 'watered = leaf');
  assert.strictEqual(anatomyOfWish({ status: 'pending', votes: 0, time: '2026-07-01T10:00:00Z' }, now), 'leaves', 'aged past 48h = leaf');
  assert.deepStrictEqual(tributariesOf({ votes: 2, helper: 'Mark', context: { by: 'June' } }).sort(), ['attention', 'care', 'intention'], 'streams named');
  assert.deepStrictEqual(tributariesOf(null), [], 'safe on null');
  assert.strictEqual(Object.keys(ANATOMY).length, 8, 'eight anatomy stations');
  assert.ok(DIMS.find((d) => d.key === 'element').of.includes('future'), 'element dim honest about its state');
  assert.strictEqual(REALM_KEYS.length, 7, 'seven realms, one taxonomy');
  assert.strictEqual(REALM_KEYS[0], 'cartograph', 'canonical order — cartograph first (BOOP)');
  assert.deepStrictEqual(DIMS.find((d) => d.key === 'realm').values, REALM_KEYS, 'realm dim derives from the single source');
  console.log('treelens self-test: 12/12 OK');
}

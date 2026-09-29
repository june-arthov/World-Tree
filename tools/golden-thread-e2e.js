// golden-thread-e2e.js — the whole thread, COMPOSED: GPS → field → reach → mycelia → survey →
// hero → invite. Each module has its own self-test; this proves the SEAMS — that they compose into
// one coherent flow without re-deriving each other's work.
'use strict';
const assert = require('assert');
const FieldSpatial = require('../public/dreamfield1/field-spatial.js');
const FieldResolve = require('../public/dreamfield1/field-resolve.js');
const FieldMycelia = require('../public/dreamfield1/field-mycelia.js');
const FieldSurvey = require('../public/dreamfield1/field-survey.js');
const FieldScapeInvite = require('../public/dreamfield1/field-scape-invite.js');
const HeroArc = require('../public/lib/hero-arc.js');

// field-survey reads root.FieldSpatial/FieldMycelia (browser-gated) — expose them in node
globalThis.FieldSpatial = FieldSpatial;
globalThis.FieldMycelia = FieldMycelia;

// 1. a traveler at a GPS point resolves to a field position (the ADDRESS + SCALE contracts)
const me = FieldSpatial.gpsToField(51.5074, -0.1278, 0);      // London
const friend = FieldSpatial.gpsToField(48.8566, 2.3522, 0);   // Paris
assert.ok(me.y > 0 && friend.y > 0, 'London and Paris are northern hemisphere');
assert.ok(FieldSpatial.haversineKm(51.5074, -0.1278, 48.8566, 2.3522) > 300, 'they are ~344 km apart');

// 2. the atlas reach (what /api/places/near computes): who's within 1000 km
const places = [
  { id: 'paris-scape', label: 'Paris Scape', lat: 48.8566, lon: 2.3522, kind: 'scape' },
  { id: 'berlin-scape', label: 'Berlin Scape', lat: 52.52, lon: 13.405, kind: 'scape' },
  { id: 'oslo-landmark', label: 'Oslo Landmark', lat: 59.9139, lon: 10.7522, kind: 'landmark' }
];
const near = FieldSpatial.nearest(places, 51.5074, -0.1278, 1000);
const mix = FieldSpatial.mixture(places, 51.5074, -0.1278, 1000, (p) => p.kind || 'gps');
assert.strictEqual(near.length, 2, 'Paris + Berlin in reach; Oslo is >1000 km');
assert.strictEqual(near[0].place.id, 'paris-scape', 'nearest first (Paris)');
assert.strictEqual(mix.classes.scape.count, 2, 'mixture: 2 scapes (the landmark is out of reach)');

// 3. resolve the reach to field positions (the field-resolve bridge, same data /api/places/near serves)
const resolved = near.map((r) => Object.assign({}, r.place, { field: FieldResolve.resolvePosition(r.place, { gpsToField: FieldSpatial.gpsToField }), km: r.km }));
assert.ok(resolved.every((p) => p.field && typeof p.field.x === 'number'), 'every place resolves to a field position');

// 4. the mycelia: self + reach → typed strands (the visualization's input)
const nodes = [{ id: 'self', label: 'you', x: me.x, y: me.y, z: me.z }].concat(resolved.map((p) => ({ id: p.id, label: p.label, kind: p.kind, x: p.field.x, y: p.field.y, z: p.field.z })));
const edges = resolved.map((p) => ({ from: 'self', to: p.id, type: FieldSurvey.KIND_EDGE[p.kind] || 'comms' }));
const strands = FieldMycelia.myceliaGraph(nodes, edges).strands;
assert.strictEqual(strands.length, 2, 'two strands');
assert.ok(strands.every((s) => s.metrics.distance > 0), 'each strand carries a measured distance');
assert.strictEqual(strands[0].type, 'door', 'a scape strand is a door');

// 5. the hero arc + the survey (who am I + who's near + what's next)
const scores = { trust: 5, cohesion: 2, will: 7, wisdom: 3, craft: 4, reach: 6 };
const hero = HeroArc.heroProfile({ arcana: 'The Threshold' }, scores);
const survey = FieldSurvey.survey({ lat: 51.5074, lon: -0.1278 }, resolved, { heroArc: hero });
assert.strictEqual(survey.hero.stage, 'Guardian', 'the arc lands on Guardian');
assert.strictEqual(survey.hero.next.key, 'cohesion', 'the ground to grow is cohesion');
assert.strictEqual(survey.mycelia.length, 2, 'the survey composes the mycelia');
assert.ok(survey.line.indexOf('level 27') >= 0 && survey.line.indexOf('2 place(s)') >= 0, 'the line names level + reach');

// 6. the invite grant closes the loop: a friend enters on a scape grant
const grants = [{ principal: 'me', agent: 'friend', scope: 'scape', status: 'active' }];
assert.strictEqual(FieldScapeInvite.granted(grants, 'friend', 'me'), true, 'the friend holds the grant');
assert.strictEqual(FieldScapeInvite.granted(grants, 'stranger', 'me'), false, 'a stranger does not');

console.log('🟢 golden-thread-e2e PASS — GPS → field → reach → mycelia → survey → hero → invite, one composition');

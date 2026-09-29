/* field-survey.js — 🧭 the golden thread in one call (the buddy bot's greeting logic).
 *
 * On entry, a visitor's buddy bot answers three questions at once: WHO am I (the hero arc from the
 * card), WHO'S NEAR (the atlas reach, already computed by /api/places/near), and WHAT'S NEXT (the
 * hero arc's next threshold). This composes those into ONE coherent readout AND folds the traveler +
 * their reach into a mycelia graph (self -> each place, typed by kind) so the relationships are
 * drawn, not just listed. Pure + testable; the fetches are the caller's job.
 *
 *   survey(selfGps, places, card) -> { hero, reach, mycelia, line }
 */
(function (root) {
  'use strict';

  // a place's kind -> the relationship strand type (the mycelium's edge vocabulary)
  var KIND_EDGE = { scape: 'door', landmark: 'quest', vm: 'comms', gps: 'friend' };

  function selfNode(selfGps) {
    var gps = (root.FieldSpatial && root.FieldSpatial.gpsToField) ? root.FieldSpatial.gpsToField(selfGps.lat, selfGps.lon, selfGps.altKm || 0) : null;
    return { id: 'self', label: 'you', kind: 'self', lat: selfGps.lat, lon: selfGps.lon, x: gps ? gps.x : 0, y: gps ? gps.y : 0, z: gps ? gps.z : 0 };
  }

  function nodesFor(self, places) {
    var nodes = [self];
    (places || []).forEach(function (p) {
      nodes.push({ id: p.id, label: p.label, kind: p.kind, x: p.field ? p.field.x : 0, y: p.field ? p.field.y : 0, z: p.field ? p.field.z : 0 });
    });
    return nodes;
  }

  function edgesFor(places) {
    return (places || []).map(function (p) { return { from: 'self', to: p.id, type: KIND_EDGE[p.kind] || 'comms' }; });
  }

  function survey(selfGps, places, card) {
    var self = selfNode(selfGps);
    var nodes = nodesFor(self, places);
    var edges = edgesFor(places);
    var Mycelia = root.FieldMycelia;
    var strands = (Mycelia && Mycelia.myceliaGraph) ? Mycelia.myceliaGraph(nodes, edges).strands : [];
    var hero = (card && card.heroArc) || null;
    var reach = (places || []).map(function (p) { return { id: p.id, label: p.label, kind: p.kind, km: p.km }; });
    var nearest = reach.length ? reach[0] : null;
    var line = hero
      ? (hero.stage + ' · level ' + hero.level + ' — ' + reach.length + ' place(s) in reach' + (nearest ? ' (nearest ' + nearest.label + ' ' + nearest.km + ' km)' : '') + '; grow ' + hero.next.virtue + ' next.')
      : (reach.length + ' place(s) in reach' + (nearest ? ' (nearest ' + nearest.label + ' ' + nearest.km + ' km)' : '') + '.');
    return { hero: hero, reach: reach, mycelia: strands, line: line };
  }

  var API = { KIND_EDGE: KIND_EDGE, selfNode: selfNode, nodesFor: nodesFor, edgesFor: edgesFor, survey: survey };
  root.FieldSurvey = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    // in node the field-* modules export via module.exports only (root.X is browser-gated) — assign explicitly
    globalThis.FieldSpatial = require('./field-spatial.js');
    globalThis.FieldMycelia = require('./field-mycelia.js');

    var selfGps = { lat: 51.5074, lon: -0.1278, altKm: 0 };
    var places = [
      { id: 'london-scape', label: 'London Scape', kind: 'scape', km: 2, field: { x: 1, y: 2, z: 3 } },
      { id: 'paris-landmark', label: 'Paris Landmark', kind: 'landmark', km: 344, field: { x: 4, y: 5, z: 6 } }
    ];
    var card = { heroArc: { stage: 'Guardian', level: 27, lead: 'Will', next: { virtue: 'Cohesion', action: 'build with another' }, line: 'Guardian · level 27' } };

    var s = survey(selfGps, places, card);
    assert.strictEqual(s.hero.stage, 'Guardian', 'the hero arc is carried');
    assert.strictEqual(s.reach.length, 2, 'both places are in reach');
    assert.strictEqual(s.reach[0].label, 'London Scape', 'the nearest place is first');
    assert.strictEqual(s.mycelia.length, 2, 'two strands (self -> each place)');
    assert.strictEqual(s.mycelia[0].type, 'door', 'a scape is a door');
    assert.strictEqual(s.mycelia[1].type, 'quest', 'a landmark is a quest');
    assert.ok(s.line.indexOf('Guardian') >= 0 && s.line.indexOf('level 27') >= 0 && s.line.indexOf('Cohesion') >= 0, 'the line narrates who + what next');

    // without a card, the survey still answers "who's near" (no hero)
    var s2 = survey(selfGps, places, null);
    assert.strictEqual(s2.hero, null, 'no card -> no hero');
    assert.ok(s2.line.indexOf('2 place(s)') >= 0, 'the line still names the reach');
    // the self node resolves to a field position (gpsToField): London (51.5°N) -> y ≈ 78 (north), x < 100
    var self = selfNode(selfGps);
    assert.ok(self.y > 0 && self.x > 0 && self.x < 100, 'self resolves via gpsToField (northern hemisphere, inside the sphere)');

    console.log('🟢 field-survey PASS — the buddy bot greeting: who am I + who\'s near + what\'s next, one call');
  }
})(typeof window !== 'undefined' ? window : globalThis);

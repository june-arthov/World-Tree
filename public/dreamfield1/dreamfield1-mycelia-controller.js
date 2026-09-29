/* dreamfield1-mycelia-controller.js — 🍄 the mycelia view, wired into the field (the "visualise it" toggle).
 *
 * Feeds the mycelium renderer REAL data: the traveler + their atlas reach → a graph → typed strands
 * in the scene, plus the survey greeting. This is what makes gt-mycelia / gt-greet playable: a
 * devterm mounts it into the dreamfield1 scene and calls load(gps, reach) with /api/places/near's
 * answer. Pure core (graphFromReach) + thin THREE mount (draw/toggle/load).
 *
 *   var m = Dreamfield1Mycelia.mount(THREE, scene);
 *   var greeting = m.load({ lat, lon }, reachFromAtlas);   // draws the strands + returns the survey
 *   m.toggle();                                             // the special-view on/off
 */
(function (root) {
  'use strict';

  // a place's kind -> the relationship strand type (the mycelium's edge vocabulary)
  var KIND_EDGE = { scape: 'door', landmark: 'quest', vm: 'comms', gps: 'friend' };

  // pure: the traveler + their atlas reach → a mycelia graph (nodes carry field positions; edges typed by kind)
  function graphFromReach(selfGps, places) {
    var Spatial = root.FieldSpatial, Resolve = root.FieldResolve;
    var selfField = (Spatial && Spatial.gpsToField) ? Spatial.gpsToField(selfGps.lat, selfGps.lon, selfGps.altKm || 0) : null;
    var nodes = [{ id: 'self', label: 'you', x: selfField ? selfField.x : 0, y: selfField ? selfField.y : 0, z: selfField ? selfField.z : 0 }];
    var edges = [];
    (places || []).forEach(function (p) {
      var f = p.field || ((Resolve && Resolve.resolvePosition) ? Resolve.resolvePosition(p, { gpsToField: Spatial && Spatial.gpsToField }) : null);
      if (!f) return;   // an unresolvable place is skipped (its strand is never drawn)
      nodes.push({ id: p.id, label: p.label, kind: p.kind, x: f.x, y: f.y, z: f.z });
      edges.push({ from: 'self', to: p.id, type: KIND_EDGE[p.kind] || 'comms' });
    });
    return { nodes: nodes, edges: edges };
  }

  // browser: mount the mycelia + a toggle; load() draws the reach and returns the survey greeting
  function mount(THREE, scene, opts) {
    var Render = root.FieldMyceliaRender, Survey = root.FieldSurvey;
    if (!THREE || !scene || !Render || !Render.mount) return null;
    var render = Render.mount(THREE, scene, opts);
    function load(selfGps, places) {
      var g = graphFromReach(selfGps, places);
      render.draw(g);
      return (Survey && Survey.survey) ? Survey.survey(selfGps, places) : null;
    }
    return { render: render, load: load, toggle: render.toggle, setVisible: render.setVisible, count: render.count, graphFromReach: graphFromReach };
  }

  var API = { KIND_EDGE: KIND_EDGE, graphFromReach: graphFromReach, mount: mount };
  root.Dreamfield1Mycelia = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    globalThis.FieldSpatial = require('./field-spatial.js');
    globalThis.FieldResolve = require('./field-resolve.js');
    globalThis.FieldMycelia = require('./field-mycelia.js');
    globalThis.FieldMyceliaRender = require('./field-mycelia-render.js');
    globalThis.FieldSurvey = require('./field-survey.js');

    // pure: the reach -> a graph with a self node + typed edges
    var selfGps = { lat: 51.5074, lon: -0.1278, altKm: 0 };
    var reach = [
      { id: 'paris-scape', label: 'Paris Scape', kind: 'scape', lat: 48.8566, lon: 2.3522 },
      { id: 'oslo-landmark', label: 'Oslo Landmark', kind: 'landmark', lat: 59.9139, lon: 10.7522 }
    ];
    var g = graphFromReach(selfGps, reach);
    assert.strictEqual(g.nodes.length, 3, 'self + 2 places');
    assert.strictEqual(g.nodes[0].id, 'self', 'the traveler is the self node');
    assert.ok(g.nodes[0].y > 0, 'self resolves via gpsToField (northern)');
    assert.strictEqual(g.edges.length, 2, 'two edges');
    assert.strictEqual(g.edges[0].type, 'door', 'a scape is a door');
    assert.strictEqual(g.edges[1].type, 'quest', 'a landmark is a quest');
    // an unresolvable place (no lat/lon, no field) is skipped
    assert.strictEqual(graphFromReach(selfGps, [{ id: 'ghost', kind: 'scape' }]).edges.length, 0, 'a ghost place is skipped');

    // mount: a thin THREE stub — draw + toggle + the survey greeting
    var Vec3 = function (x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; };
    var Group = function () { this.children = []; this.visible = true; this.position = new Vec3(); };
    Group.prototype.add = function (c) { this.children.push(c); };
    Group.prototype.remove = function (c) { var i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); };
    var THREE = { Group: Group, Vector3: Vec3 };
    var m = mount(THREE, new Group());
    assert.ok(m, 'mounts');
    var survey = m.load(selfGps, reach.map(function (p) { return Object.assign({}, p, { km: 1, field: globalThis.FieldSpatial.gpsToField(p.lat, p.lon, 0) }); }));
    assert.strictEqual(m.count(), 2, 'two strands drawn');
    assert.ok(survey && survey.line.indexOf('2 place(s)') >= 0, 'the survey greeting is returned');
    assert.ok(m.toggle() === false && m.toggle() === true, 'the toggle flips');

    console.log('🟢 dreamfield1-mycelia-controller PASS — the mycelia view wired: atlas reach → strands → toggle → greeting');
  }
})(typeof window !== 'undefined' ? window : globalThis);

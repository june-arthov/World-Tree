/* field-shrines.js — 🚪 THE SCALE-RELAY DOOR (field side): forge components as persistent shrines
 *
 * Listens on the field-crew socket (window.__crewSend's ws) for kind:'fieldcomp'
 * room-object-sync adds/removes + claim/move verbs, and renders each planted forge
 * component as a SHRINE: a small pedestal + the component rebuilt at true field scale
 * (miniature, with an honest ratio banner — a 2-unit forge cube ≈ 1.3 km at field scale;
 * the banner TELLS you). Claims show the claimer's colored ring; moves lerp.
 *
 * Consistency: ALL relay traffic is standard room-object-sync / claim traffic for the
 * world-tree-field room — the field crew page already replays it on join (handler.js)
 * and the CA10 claim gate applies server-side. This module only RENDERS.
 *
 * Rebuild rules (deterministic, no blobs):
 *   prim + color/emis  → THREE primitive mesh
 *   media.k = splat    → SplatLayer.load(url) if available (r128 points mode) — else placeholder
 *   media.k = image    → textured plane
 *   media.k = model    → GLB via GLTFLoader (url reference — same URL every client)
 * plus a door plaque (click = open the forge pocket at that geo, ?embed=1).
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  var SHRINES = {};                     // compId → { group, comp, claimColor }
  var PENDING = [];                     // fieldcomps seen before boot
  var booted = false, T, scene, R;

  var GEO_RX_OK = function (g) { return g && typeof g.lat === 'number' && typeof g.lon === 'number' && Math.abs(g.lat) <= 90 && Math.abs(g.lon) <= 180; };

  function geoToField(lat, lon, alt, rBase) {
    var la = lat * Math.PI / 180, lo = -lon * Math.PI / 180;
    var r = (rBase || R) + (alt || 0);
    return new T.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo));
  }

  /* ── deterministic rebuild from the ser() payload ── */
  function buildObject(comp, onDone) {
    var od = comp.od || {};
    var prm = od.prim || 'cube';
    var geoms = {
      cube: function () { return new T.BoxGeometry(1, 1, 1); },
      sphere: function () { return new T.SphereGeometry(0.62, 12, 10); },
      cone: function () { return new T.ConeGeometry(0.6, 1.2, 4); },
      cylinder: function () { return new T.CylinderGeometry(0.5, 0.5, 1, 10); },
      torus: function () { return new T.TorusGeometry(0.55, 0.2, 6, 16); },
    };
    function finish(o) {
      var m = null; o.traverse(function (n) { if (!m && n.material && n.material.color) m = n.material; });
      if (m) {
        if (od.color) m.color = new T.Color(od.color);
        if (od.emis && m.emissive) { m.emissive = new T.Color(od.emis); if (m.emissiveIntensity != null && od.emisI != null) m.emissiveIntensity = od.emisI; }
      }
      if (od.p) o.position.set(od.p[0], od.p[1], od.p[2]);
      if (od.r) o.rotation.set(od.r[0], od.r[1], od.r[2]);
      if (od.s) o.scale.setScalar((od.s[0] + od.s[1] + od.s[2]) / 3);   // uniform miniature
      onDone(o);
    }
    if (od.media && od.media.k === 'image' && od.media.url) {
      new T.TextureLoader().load(od.media.url, function (tex) {
        var o = new T.Mesh(new T.PlaneGeometry(1.4, 1.4 * ((tex.image && tex.image.height) || 1) / ((tex.image && tex.image.width) || 1), 1, 1), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
        finish(o);
      }, undefined, function () { finish(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x888888 }))); });
      return;
    }
    if (od.media && od.media.k === 'model' && od.media.url && window.GLTFLoader) {
      try {
        new GLTFLoader().load(od.media.url, function (gltf) { finish(gltf.scene || gltf.scenes[0]); }, undefined, function () { finish(new T.Mesh(new T.BoxGeometry(1, 1, 1))); });
        return;
      } catch (e) { /* fall through to primitive */ }
    }
    if (od.media && od.media.k === 'splat' && od.media.url && window.SplatLayer) {
      SplatLayer.load(T, od.media.url, { name: od.name || 'shrine' }).then(function (r) { finish(r.object); }).catch(function () { finish(primitive(prm)); });
      return;
    }
    finish(primitive(prm));
    function primitive(p) { return new T.Mesh(geoms[p] ? geoms[p]() : geoms.cube(), new T.MeshStandardMaterial({ color: 0xd6d9de })); }
  }

  function plaqueText(comp) {
    var od = comp.od || {};
    var scaleNote = '(miniature — ' + (od.s ? od.s[0].toFixed(1) : '1.0') + ' field-units ≈ ' + (od.s ? (od.s[0] * 63.71).toFixed(0) : '64') + ' km tall)';
    return '🚪 ' + (od.name || 'component') + '\nplanted by ' + (od.by || 'a builder') + '\n' + scaleNote + '\n— click to enter the forge pocket';
  }

  function addShrine(comp) {
    if (!booted) { PENDING.push({ t: 'add', comp: comp }); return; }
    if (SHRINES[comp.id]) return;
    if (!GEO_RX_OK(comp.geo)) return;
    var g = new T.Group();
    var pos = geoToField(comp.geo.lat, comp.geo.lon, comp.geo.alt || 0);
    /* orient: y-up toward the sky at this geo point */
    g.position.copy(pos);
    var up = pos.clone().normalize();
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up);
    /* pedestal: a small bevel block (the stemline of architecture) */
    var ped = new T.Mesh(new T.BoxGeometry(2.2, 0.9, 2.2), new T.MeshStandardMaterial({ color: 0x1a1d22, emissive: 0x0d1014, roughness: 0.7 }));
    ped.position.y = 0.45;
    g.add(ped);
    /* the beam of truth: a thin vertical filament where the component floats (Aether law) */
    var beam = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 3.4, 4), new T.MeshBasicMaterial({ color: 0xe8d44d, transparent: true, opacity: 0.5 }));
    beam.position.y = 2.4;
    g.add(beam);
    /* the component miniature, floating above the pedestal */
    var holder = new T.Group(); holder.position.y = 3.2; g.add(holder);
    buildObject(comp, function (o) { holder.add(o); });
    /* the plaque */
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    var c2 = cv.getContext('2d');
    c2.fillStyle = 'rgba(8,10,12,0.92)'; c2.fillRect(0, 0, 512, 160);
    c2.strokeStyle = '#e8d44d'; c2.lineWidth = 4; c2.strokeRect(4, 4, 504, 152);
    c2.fillStyle = '#e8d44d'; c2.font = '600 26px monospace';
    var lines = plaqueText(comp).split('\n');
    lines.forEach(function (ln, i) { c2.fillStyle = i === 0 ? '#e8d44d' : (i === 2 ? '#7fd8ff' : '#9aa0aa'); c2.fillText(ln.slice(0, 46), 18, 42 + i * 36); });
    var tex = new T.CanvasTexture(cv);
    var plaque = new T.Mesh(new T.PlaneGeometry(3.4, 1.06), new T.MeshBasicMaterial({ map: tex, transparent: true }));
    plaque.position.y = 5.4;
    g.add(plaque);
    /* the pocket door: click → forge at this geo, embedded */
    var door = new T.Mesh(new T.BoxGeometry(1.1, 2.2, 0.1), new T.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.65 }));
    door.position.set(0, 1.6, 1.3);
    door.userData.shrineClick = comp.id;
    g.add(door);
    g.userData.isShrine = true;
    (window.__earthRoot || scene).add(g);
    SHRINES[comp.id] = { group: g, comp: comp, holder: holder };
  }

  function removeShrine(id) {
    var s = SHRINES[id]; if (!s) return;
    (window.__earthRoot || scene).remove(s.group);
    delete SHRINES[id];
  }

  /* ── public: mount(THREE, {scene?, R?, send?}) + the ws-message entry the crew bridge feeds ── */
  window.FieldShrines = {
    mount: function (THREE, opts) {
      T = THREE; R = (opts && opts.R) || 100;
      scene = (opts && opts.scene) || window.__dfScene || window.__scene;
      booted = true;
      /* late pending */
      var p; while ((p = PENDING.shift())) { if (p.t === 'add') addShrine(p.comp); else removeShrine(p.id); }
      return window.FieldShrines;
    },
    /* returns true if the message was a shrine matter (crew bridge stops routing it) */
    handle: function (d) {
      if (!d || d.type !== 'room-object-sync') return false;
      var od = d.objectData; if (!od || od.kind !== 'fieldcomp') return false;
      if (d.action === 'add') { if (od.comp) addShrine(od.comp); return true; }
      if (d.action === 'remove') { removeShrine(od.id); return true; }
      if (d.action === 'update' && SHRINES[od.id]) {
        var s = SHRINES[od.id];
        if (od.moveP) { s.target = od.moveP; }        // mover lerps in own tick
        else if (od.p) { s.holder.position.set(od.p[0], od.p[1], od.p[2]); }   // shrine-level re-seat (v2)
        return true;
      }
      return false;
    },
    count: function () { return Object.keys(SHRINES).length; },
    list: function () { return Object.keys(SHRINES).map(function (k) { return { id: k, name: SHRINES[k].comp.od && SHRINES[k].comp.od.name }; }); },
  };
})();
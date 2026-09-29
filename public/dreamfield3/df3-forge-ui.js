/* df3-forge-ui.js — Plan 22 P3: the localized forge UI in the field.
 *
 * When a traveler is inside the forge pocket (near the planted forge marker), a spatial
 * forge HUD mounts — the core forge verbs, live in the field. When they leave, it unmounts.
 *
 * The honest architecture: the FULL forge (/forge/) is a 7,980-line desktop tool whose DOM
 * is inseparable from its own scene/camera/room — it cannot be "mounted" into a globe. So
 * this module gives the field a FORGE-LITE control surface that does the REAL work through
 * the SAME endpoints the forge uses (/api/inventory, /api/world/act), plus a door to the
 * full forge. The forge pocket is a metre-scale island (like df3-inventory's shelf) so the
 * objects you add keep their native scale.
 *
 *   DF3ForgeUI.init(scene, R, { getAnchor, getCamera, getPlanted, toast })  -> { tick, dispose }
 *
 * Verbs:
 *   ＋ cube / sphere / cylinder / cone  — spawn a primitive into the pocket
 *   🔮 save ball                        — serialize the pocket into a dreamball → /api/inventory
 *   📦 inventory                        — list your balls (via Dreamfield1Gate.crossInventory)
 *   ⚒️ full forge                       — open /forge/ in a new tab
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var POCKET_RADIUS_KM = 4000;   // same as the plant radius — the forge's local reach
  var PRIMS = { cube: 1, sphere: 1, cylinder: 1, cone: 1 };

  function init(scene, R, opts) {
    opts = opts || {};
    R = R || 6371;
    var getAnchor = opts.getAnchor || function() { return null; };
    var getCamera = opts.getCamera || function() { return null; };
    var getPlanted = opts.getPlanted || function() { return false; };
    var toast = opts.toast || function() {};
    var send = opts.send || function() {};          // (action, objectData) -> room-object-sync broadcast
    var selfId = opts.selfId || function() { return 'me'; };

    // ── the forge pocket: a metre-scale island at the anchor ──
    var pocket = new T.Group(); pocket.name = 'dreamforge-pocket';
    scene.add(pocket);
    var pocketObjects = [];   // { mesh, prim, name, id }
    var byId = {};           // id -> pocketObjects entry (for remote sync)

    function placePocket() {
      var anchor = getAnchor();
      if (!anchor) return;
      pocket.position.copy(anchor);
      // face the Earth so the pocket reads as "floating above the surface"
      pocket.lookAt(new T.Vector3(0, 0, 0));
    }

    function primGeometry(prim) {
      switch (prim) {
        case 'sphere': return new T.SphereGeometry(0.5, 24, 16);
        case 'cylinder': return new T.CylinderGeometry(0.5, 0.5, 1, 24);
        case 'cone': return new T.ConeGeometry(0.5, 1, 24);
        case 'cube': default: return new T.BoxGeometry(1, 1, 1);
      }
    }

    function addPrimitive(prim) {
      var mesh = new T.Mesh(primGeometry(prim), new T.MeshStandardMaterial({ color: 0xff8fb0, roughness: 0.5, metalness: 0.2 }));
      // place in a loose grid so multiple objects don't stack
      var n = pocketObjects.length;
      mesh.position.set((n % 4) * 1.4 - 2, 0.6, Math.floor(n / 4) * 1.4);
      var id = 'forge-' + selfId() + '-' + Date.now().toString(36);
      pocket.add(mesh);
      var rec = { mesh: mesh, prim: prim, name: prim + '-' + (n + 1), id: id };
      pocketObjects.push(rec); byId[id] = rec;
      // broadcast to the room so peers see it (kind:'forgeobj' is guest-allowed + persists)
      try { send('add', { id: id, kind: 'forgeobj', prim: prim, scape: 'forge-pocket',
        p: [+mesh.position.x.toFixed(3), +mesh.position.y.toFixed(3), +mesh.position.z.toFixed(3)],
        color: '#ff8fb0' }); } catch(e) {}
      toast('＋ ' + prim + ' added to the forge');
      return mesh;
    }

    // a remote peer added an object — materialize it locally (no re-broadcast)
    function onRemoteAdd(od) {
      if (!od || !od.id || byId[od.id]) return;
      var prim = PRIMS[od.prim] ? od.prim : 'cube';
      var mesh = new T.Mesh(primGeometry(prim), new T.MeshStandardMaterial({ color: od.color || 0xff8fb0, roughness: 0.5, metalness: 0.2 }));
      if (od.p) mesh.position.set(od.p[0], od.p[1], od.p[2]);
      pocket.add(mesh);
      var rec = { mesh: mesh, prim: prim, name: od.id, id: od.id };
      pocketObjects.push(rec); byId[od.id] = rec;
    }
    function onRemoteRemove(od) {
      if (!od || !od.id) return;
      var rec = byId[od.id]; if (!rec) return;
      pocket.remove(rec.mesh); delete byId[od.id];
      pocketObjects = pocketObjects.filter(function(r) { return r.id !== od.id; });
    }

    function saveBall() {
      if (!pocketObjects.length) { toast('nothing to save — add something first'); return; }
      if (!root.Identikey || !root.Identikey.sign) { toast('🔑 identity unavailable'); return; }
      var objs = pocketObjects.map(function(o) {
        return { prim: o.prim, name: o.name,
          p: [+o.mesh.position.x.toFixed(3), +o.mesh.position.y.toFixed(3), +o.mesh.position.z.toFixed(3)],
          r: [+o.mesh.rotation.x.toFixed(3), +o.mesh.rotation.y.toFixed(3), +o.mesh.rotation.z.toFixed(3)],
          s: [+o.mesh.scale.x.toFixed(3), +o.mesh.scale.y.toFixed(3), +o.mesh.scale.z.toFixed(3)],
          color: '#ff8fb0' };
      });
      var ball = { format: 'dreamball/v1', name: 'forge-in-space', layers: { scene: { objects: objs }, world: {}, time: { clips: [] }, interact: { blueprints: [] } } };
      root.Identikey.mine().then(function(me) {
        if (!me) { toast('🔑 could not mint your key'); return; }
        return root.Identikey.sign('inventory-save').then(function(sg) {
          if (!sg) { toast('🔑 sign failed'); return; }
          return fetch('/api/inventory', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pub: sg.pub, name: sg.name, ts: sg.ts, sig: sg.sig, ball: ball }) }).then(function(r) { return r.json(); });
        });
      }).then(function(j) {
        if (j && j.success) toast('🔮 "forge-in-space" is in your catalogue');
        else if (j) toast('save failed: ' + (j.error || '?'));
      }).catch(function() { toast('save failed (network)'); });
    }

    function openInventory() {
      if (root.Dreamfield1Gate && root.Dreamfield1Gate.crossInventory) {
        root.Dreamfield1Gate.crossInventory().then(function(res) {
          if (!res || !res.ok) { toast('inventory unavailable'); return; }
          var balls = (res.items || []).filter(function(it) { return it.kind === 'dreamball' || it.source === 'dreamball'; });
          toast('🎒 ' + balls.length + ' dreamball' + (balls.length === 1 ? '' : 's') + ' in your catalogue');
        });
      } else { toast('inventory unavailable'); }
    }

    // ── the HUD overlay ──
    var hud = document.createElement('div');
    hud.id = 'df3-forge-hud';
    hud.style.cssText = 'position:fixed;bottom:140px;left:50%;transform:translateX(-50%);z-index:9;display:none;' +
      'background:rgba(6,10,18,.9);border:1px solid #ff8fb088;border-radius:14px;padding:8px;' +
      'font:12px system-ui;color:#bfe9f5;backdrop-filter:blur(8px);pointer-events:auto;user-select:none;' +
      'box-shadow:0 8px 30px rgba(0,0,0,.6),0 0 20px rgba(255,143,176,.15) inset';
    document.body.appendChild(hud);

    function buildHud() {
      hud.innerHTML = '<div style="font-size:9px;letter-spacing:1px;color:#ff8fb0;text-transform:uppercase;margin-bottom:6px;text-align:center">⚒️ the forge</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">' +
        '<button data-v="cube" style="min-width:44px;min-height:44px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:16px">▣</button>' +
        '<button data-v="sphere" style="min-width:44px;min-height:44px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:16px">●</button>' +
        '<button data-v="cylinder" style="min-width:44px;min-height:44px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:16px">▮</button>' +
        '<button data-v="cone" style="min-width:44px;min-height:44px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:16px">▲</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;margin-top:6px">' +
        '<button data-a="save" style="flex:1;min-height:40px;background:#ff8fb022;border:1px solid #ff8fb066;border-radius:8px;color:#ffb3c8;cursor:pointer;font-size:12px">🔮 save ball</button>' +
        '<button data-a="inv" style="flex:1;min-height:40px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:12px">📦 inventory</button>' +
        '<button data-a="full" style="flex:1;min-height:40px;background:#1a2130;border:1px solid #3a465c;border-radius:8px;color:#cfe9ff;cursor:pointer;font-size:12px">⚒️ full forge</button>' +
        '</div>';
      hud.querySelectorAll('[data-v]').forEach(function(b) {
        b.addEventListener('click', function() { addPrimitive(b.getAttribute('data-v')); });
      });
      hud.querySelectorAll('[data-a]').forEach(function(b) {
        b.addEventListener('click', function() {
          var a = b.getAttribute('data-a');
          if (a === 'save') saveBall();
          else if (a === 'inv') openInventory();
          else if (a === 'full') window.open('/forge/', '_blank');
        });
      });
    }
    buildHud();

    var lastInPocket = false;
    function tick() {
      var cam = getCamera(), anchor = getAnchor();
      var inPocket = false;
      if (cam && anchor && getPlanted()) {
        var d = cam.getWorldPosition(new T.Vector3()).distanceTo(anchor);
        inPocket = d <= POCKET_RADIUS_KM;
      }
      if (inPocket !== lastInPocket) {
        lastInPocket = inPocket;
        hud.style.display = inPocket ? 'block' : 'none';
        if (inPocket) placePocket();
      }
    }

    var api = {
      tick: tick,
      pocket: pocket,
      addPrimitive: addPrimitive,
      saveBall: saveBall,
      onObject: function(m) {   // handle room-object-sync for forge-pocket objects
        if (!m || !m.objectData) return false;
        var od = m.objectData;
        if (od.kind !== 'forgeobj' || od.scape !== 'forge-pocket') return false;
        if (m.action === 'add') onRemoteAdd(od);
        else if (m.action === 'remove' || m.action === 'delete') onRemoteRemove(od);
        return true;   // consumed
      },
      dispose: function() { try { hud.remove(); } catch(e) {} }
    };
    root.__df3ForgeUI = api;
    return api;
  }

  root.DF3ForgeUI = { init: init, POCKET_RADIUS_KM: POCKET_RADIUS_KM };
})(window);

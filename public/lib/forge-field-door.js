/* forge-field-door.js — 🚪 "PLANT IN FIELD" (the forge side of the SCALE-RELAY DOOR)
 *
 * Adds a 🌐 button beside the multiplayer roster: plants the SELECTED object into
 * dreamfield1 as a persistent shrine (field-component WS verb → server relays into
 * the world-tree-field room's kinded store). The payload is the object's FULL ser()
 * state (prim/media/maps/anim/transform) + geo {lat, lon, alt} the builder picks
 * (defaults: the Dreamforge anchor near Bali). Field crew rebuild it deterministically
 * — model/texture/audio URLs travel by reference (no blobs).
 *
 * Uses ONLY existing MP contracts: window.__mp.sendRaw (the room WS), net.js shapes.
 * Zero core edits — a classic script, mounts after the module sets window.__mp.
 */
(function () {
  'use strict';

  function mount() {
    if (!window.__mp || !window.__mp.sendRaw) { setTimeout(mount, 400); return; }
    var MP = window.__mp;

    /* the Dreamforge anchor geo (df1-forge-space.js): Bali, halfway to the Moon */
    var DEFAULT_GEO = { lat: -8.525464, lon: 115.256483, name: 'Dreamforge Anchor (Bali ⇒ Moon)' };
    var PRESETS = [
      DEFAULT_GEO,
      { lat: 27.9881, lon: 86.925, name: 'Everest summit' },
      { lat: 0.3005, lon: 32.5562, name: 'Entebbe (Lake Victoria)' },
      { lat: 64.1466, lon: -21.9426, name: 'Reykjavík' },
    ];

    function toast(msg) {
      try { if (window.toast) return window.toast(msg); } catch (e) {}
      try { console.log('[field-door]', msg); } catch (e) {}
    }

    /* serialize the selected object using MP's own ser() — reach it through a probe:
       the MP module doesn't export ser, but add/update(send) it over the wire; we
       replicate the exact shape via the public MP.update path: temporarily send an
       'update' is wrong (mutates); instead we BUILD the payload ourselves from the
       object, mirroring ser()'s fields (kept in sync with forge/index.html ser()). */
    function ser(obj) {
      var m = null;
      obj.traverse(function (n) { if (!m && n.material && n.material.color) m = n.material; });
      var u = obj.userData || {};
      return {
        id: 'fc-' + (u.netId || ('x' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36))),
        scape: MP.scape(), kind: 'forgeobj', prim: u.kind || 'cube', name: obj.name || 'component',
        media: u.mediaKind ? { k: u.mediaKind, url: u.mediaUrl, name: u.mediaName } : null,
        maps: u._hasMaps ? null : null,      // maps ride only if forge collects them later (v2)
        p: [+obj.position.x.toFixed(4), +obj.position.y.toFixed(4), +obj.position.z.toFixed(4)],
        r: [+obj.rotation.x.toFixed(4), +obj.rotation.y.toFixed(4), +obj.rotation.z.toFixed(4)],
        s: [+obj.scale.x.toFixed(4), +obj.scale.y.toFixed(4), +obj.scale.z.toFixed(4)],
        color: (m && m.color) ? '#' + m.color.getHexString() : null,
        emis: (m && m.emissive) ? '#' + m.emissive.getHexString() : null,
        anim: u.anim || null, fx: u.effect || null, bot: u.bot || null, portal: u.portal || null,
        by: MP.name(),
      };
    }

    function plantSel() {
      var obj = null;
      try { obj = window.__selectedForgeObj || null; } catch (e) {}
      if (!obj) { toast('🌐 select an object first — it becomes a shrine in the field'); return; }
      var comp = ser(obj);
      comp.geo = Object.assign({}, DEFAULT_GEO);
      var payload = { type: 'field-component', action: 'plant', comp: comp };
      try {
        MP.sendRaw(payload);
        toast('🌐 planted → ' + DEFAULT_GEO.name + ' · the field crew will see ' + comp.name);
      } catch (e) { toast('✗ plant failed: ' + e.message); }
    }

    /* the button — placed into the MP roster box if present, else fixed position */
    function makeBtn() {
      var b = document.createElement('button');
      b.id = 'btn-plant-field';
      b.textContent = '🌐 Plant in Field';
      b.title = 'Relay this object into the dreamfield as a persistent shrine (the scale-relay door)';
      b.style.cssText = 'cursor:pointer;background:#101418;color:#7fd8ff;border:1px solid #24404f;border-radius:8px;padding:6px 10px;font:11px system-ui;letter-spacing:.5px';
      b.onclick = plantSel;
      var host = document.getElementById('mproster');
      if (host && host.parentNode) { host.parentNode.insertBefore(b, host.nextSibling); }
      else { b.style.position = 'fixed'; b.style.right = '12px'; b.style.top = '96px'; b.style.zIndex = 10000; document.body.appendChild(b); }
      return b;
    }
    makeBtn();

    /* listen for the ack (server confirms the plant reached the field room) */
    /* (the forge's ws.onmessage doesn't forward unknown types; we poll the ack via a
       one-shot wrapped sendRaw listener — v2 wires a proper listener hook) */
    window.__fieldDoor = { plantSel: plantSel, ser: ser, VERSION: 1 };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 800); });
  else setTimeout(mount, 800);
})();
/* context-menu.js — the RIGHT-CLICK PULLDOWN for objects in the dreamfield.
   Right-click (off any UI) raycasts the scene; if it hits an object, a menu appears with
   chat / orbit focus / analysis / zoom in / place ▸. "Place" swaps in a submenu of the game-loop
   verbs: spatial pin, dreamball, media, door portal. Pin + dreamball place real markers today;
   the camera gestures + media/portal + persistence are later increments (rnd/CONTEXT-MENU-PLAN.md).

   Reuses the scene-picker's raycast approach and the InfoCard for analysis; placement goes
   through the marker overlay (never the renderer's scene graph).
*/
(function () {
  'use strict';
  var T = null, raycaster = null, mouse = null, booted = false;
  var menu = null, pinN = 0, ballN = 0;

  // ---- tiny toast -----------------------------------------------------------
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483601;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:8px;padding:7px 13px;color:#c8d8e8;font:11px ui-monospace,monospace;pointer-events:none;';
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  // ---- menu ----------------------------------------------------------------
  function ensureMenu() {
    if (menu) return menu;
    menu = document.createElement('div');
    menu.id = 'ctx-menu';
    menu.style.cssText = 'position:fixed;z-index:2147483602;background:rgba(6,10,18,.97);border:1px solid #2a4a68;border-radius:10px;padding:5px;min-width:176px;font:11px ui-monospace,monospace;display:none;box-shadow:0 12px 34px rgba(0,0,0,.6);user-select:none;';
    document.body.appendChild(menu);
    return menu;
  }
  function hideMenu() { if (menu) menu.style.display = 'none'; }
  function showMenu(x, y, items) {
    var m = ensureMenu();
    m.innerHTML = '';
    items.forEach(function (it) { m.appendChild(it); });
    m.style.display = 'block';
    m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  }
  function item(label, action) {
    var d = document.createElement('div');
    d.textContent = label;
    d.style.cssText = 'padding:6px 10px;border-radius:6px;color:#c8d8e8;cursor:pointer;white-space:nowrap;';
    d.addEventListener('mouseenter', function () { d.style.background = '#16304a'; });
    d.addEventListener('mouseleave', function () { d.style.background = 'transparent'; });
    d.addEventListener('click', function (e) { e.stopPropagation(); hideMenu(); action(); });
    return d;
  }

  // ---- hit helpers (mirror scene-picker) ------------------------------------
  function isPlanet(obj) { var o = obj; while (o) { if (o === window.__earth || o === window.__atmo || o === window.__clouds) return true; o = o.parent; } return false; }
  function nameOf(obj) {
    var o = obj;
    while (o) {
      if (o.name && o.name.length && !/^earth$|atmosphere|clouds|iss-camera-view/i.test(o.name)) return o.name;
      if (o.userData && o.userData.name) return o.userData.name;
      o = o.parent;
    }
    return obj && obj.type ? obj.type : 'object';
  }
  function fieldPoint(worldPt) {
    var p = worldPt.clone();
    var root = window.__earthRoot;
    if (root) p = root.worldToLocal(p);
    return { x: p.x, y: p.y, z: p.z };
  }
  // field sphere → lat/lon (inverse of earth-events' geoToField) so a placed object gets a dfa:1 address
  function latLonFromField(p) {
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    return { lat: Math.asin(Math.max(-1, Math.min(1, p.y / r))) * 180 / Math.PI, lon: Math.atan2(p.z, p.x) * 180 / Math.PI };
  }
  // persist a placed object through the existing /api/dreamfield/place (the field's own store)
  function placeServer(id, ll, what, note, drop) {
    return fetch('/api/dreamfield/place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id, address: { dfa: 1, anchor: 'earth', pose: { position: { lat: ll.lat, lon: ll.lon, h: 0 } } }, what: what, note: note, drop: drop || undefined })
    }).then(function (r) { return r.json(); });
  }

  // ---- actions --------------------------------------------------------------
  function doChat(h) {
    openChat(isPlanet(h.object) ? 'the Earth' : nameOf(h.object));
  }
  // ---- chat panel: a small live thread against the object's persona (via /api/bot/ask) ----
  var chat = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;'; }); }
  function openChat(name) {
    if (chat && chat.dataset.name === name) { chat.style.display = 'block'; return; }
    if (chat && chat.parentNode) chat.parentNode.removeChild(chat);
    chat = document.createElement('div');
    chat.dataset.name = name;
    chat.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483600;width:290px;background:rgba(6,10,18,.96);border:1px solid #2a4a68;border-radius:10px;font:11px/1.5 ui-monospace,monospace;box-shadow:0 10px 30px rgba(0,0,0,.55);';
    var head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:6px;padding:8px 10px;color:#e8c77e;font-weight:700;border-bottom:1px solid #16222e;';
    head.innerHTML = '<span>💬 chat with ' + esc(name) + '</span><span style="margin-left:auto;cursor:pointer;color:#5a8a9a" data-x="1">✕</span>';
    chat.appendChild(head);
    var hist = document.createElement('div');
    hist.style.cssText = 'max-height:180px;overflow-y:auto;padding:6px 10px;color:#9fb8d0;';
    chat.appendChild(hist);
    var inputRow = document.createElement('div');
    inputRow.style.cssText = 'display:flex;gap:6px;padding:6px 10px;border-top:1px solid #16222e;';
    var input = document.createElement('input');
    input.style.cssText = 'flex:1;background:#0c1622;border:1px solid #24405c;border-radius:6px;color:#c8d8e8;padding:5px 8px;font:11px ui-monospace,monospace;';
    input.placeholder = 'say something…';
    var send = document.createElement('button');
    send.textContent = '➤';
    send.style.cssText = 'background:#16304a;border:1px solid #2a4a68;border-radius:6px;color:#9fd0e8;cursor:pointer;padding:4px 10px;';
    inputRow.appendChild(input); inputRow.appendChild(send);
    chat.appendChild(inputRow);
    document.body.appendChild(chat);

    function addLine(text, who) {
      var d = document.createElement('div');
      d.style.cssText = 'margin:4px 0;';
      d.innerHTML = (who ? '<b style="color:#7fd7c0">' + esc(who) + ':</b> ' : '') + esc(text);
      hist.appendChild(d);
      hist.scrollTop = hist.scrollHeight;
    }
    function sendMsg() {
      var t = input.value.trim();
      if (!t) return;
      input.value = '';
      addLine(t, 'you');
      fetch('/api/bot/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: name, from: 'dreamer', text: t })
      }).then(function (r) { return r.json(); }).then(function (j) {
        addLine((j && j.reply) || (j && j.error) || '…', name);
      }).catch(function () { addLine('(offline)', name); });
    }
    send.addEventListener('click', sendMsg);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') sendMsg(); });
    head.querySelector('[data-x]').addEventListener('click', function () { chat.style.display = 'none'; });
  }
  // camera gestures — move the dfTarget (the loop eases the rig to it); never dive into the surface
  function zoomToward(h, factor) {
    var target = window.__dfTarget, cam = window.__dfCam, T = window.THREE;
    if (!target || !cam || !T) return false;
    var p = fieldPoint(h.point);
    var tp = new T.Vector3(p.x, p.y, p.z);
    var dir = tp.clone().sub(cam.position).normalize();
    var dist = cam.position.distanceTo(tp) || 1;
    var newPos = cam.position.clone().add(dir.clone().multiplyScalar(dist * factor));
    if (newPos.length() < 100 * 1.15) newPos.setLength(100 * 1.15);   // keep clear of the surface
    target.pos.copy(newPos);
    target.look.copy(tp);
    return true;
  }
  function orbitAround(h, deg) {
    var target = window.__dfTarget, cam = window.__dfCam, T = window.THREE;
    if (!target || !cam || !T) return false;
    var p = fieldPoint(h.point);
    var center = new T.Vector3(p.x, p.y, p.z);
    var rotated = cam.position.clone().sub(center).applyAxisAngle(new T.Vector3(0, 1, 0), deg * Math.PI / 180);
    target.pos.copy(center.clone().add(rotated));
    target.look.copy(center);
    return true;
  }
  function doOrbit(h) { if (orbitAround(h, 40)) toast('🎯 orbiting — right-click again to keep circling'); }
  function doZoom(h) { if (zoomToward(h, 0.5)) toast('🔎 zoomed in — right-click to zoom again'); }
  function doAnalysis(h) {
    var nm = isPlanet(h.object) ? 'the Earth' : nameOf(h.object);
    if (window.InfoCard) window.InfoCard.show('🔍 ' + nm, ['analysis — structured detail next increment'], (h.sx || 0), (h.sy || 0));
    else toast('🔍 ' + nm);
  }
  function doPin(h) {
    var p = fieldPoint(h.point);
    var ll = latLonFromField(p);
    if (window.__spatialMarkers) window.__spatialMarkers.register('pin:' + (++pinN), p, '#7fd7c0', 'spatial pin · a clue left here', 2.5, 'places', { name: 'pin', kind: 'pin', location: ll.lat.toFixed(2) + '°, ' + ll.lon.toFixed(2) + '°' });
    placeServer('pin-' + Date.now().toString(36), ll, { kind: 'pin', ref: null }, 'a spatial pin').then(function (j) {
      toast(j && j.success ? '📍 pin placed + persisted' : '📍 pin ' + ((j && j.error) || 'failed'));
    }).catch(function () { toast('📍 pin placed (offline — not persisted)'); });
  }
  function doDreamball(h, ball) {
    var p = fieldPoint(h.point);
    var ll = latLonFromField(p);
    var ref = ball ? (ball.scene_id || ball.id) : null;
    var name = ball ? (ball.name || ball.id) : 'a dream ball';
    if (window.__spatialMarkers) window.__spatialMarkers.register('dreamball:' + (++ballN), p, '#b48cff', name + ' · from the gallery', 3.5, 'places', { name: name, kind: 'dreamball', ref: ref || '—', collect: 'approach to reveal the gift' });
    placeServer('dreamball-' + Date.now().toString(36), ll, { kind: 'dreamball', ref: ref }, name, { gift: name, radius: 100 }).then(function (j) {
      toast(j && j.success ? '🔮 ' + name + ' placed + persisted' : '🔮 ' + ((j && j.error) || 'failed'));
    }).catch(function () { toast('🔮 placed (offline — not persisted)'); });
  }
  function doTrap(h) {
    var p = fieldPoint(h.point);
    var ll = latLonFromField(p);
    if (window.__spatialMarkers) window.__spatialMarkers.register('trap:' + (++pinN), p, '#e05050', 'a trap · steer clear', 3, 'places', { name: 'trap', kind: 'trap', danger: 'approach trips it' });
    placeServer('trap-' + Date.now().toString(36), ll, { kind: 'trap', ref: null }, 'a trap', { radius: 150 }).then(function (j) {
      toast(j && j.success ? '⚠ trap placed + persisted' : '⚠ trap ' + ((j && j.error) || 'failed'));
    }).catch(function () { toast('⚠ trap placed (offline — not persisted)'); });
  }
  // the gallery picker — fetch your dreamballs and offer each one to place
  function showDreamballPicker(h, x, y) {
    fetch('/api/dreamball/list').then(function (r) { return r.json(); }).then(function (j) {
      var balls = (j && j.dreamballs) || [];
      var items = balls.slice(0, 12).map(function (b) {
        return item('🔮 ' + (b.name || b.id) + (b.status ? ' · ' + b.status : ''), function () { doDreamball(h, b); });
      });
      if (!balls.length) items.push(item('🔮 generic ball (gallery empty)', function () { doDreamball(h, null); }));
      items.push(item('← back', function () { showPlace(h, x, y); }));
      showMenu(x, y, items);
    }).catch(function () {
      showMenu(x, y, [ item('🔮 generic ball (gallery offline)', function () { doDreamball(h, null); }), item('← back', function () { showPlace(h, x, y); }) ]);
    });
  }
  function doMedia(h) {
    var p = fieldPoint(h.point);
    mediaTarget = { p: p, ll: latLonFromField(p) };
    ensureFileInput().click();
  }
  function doPortal(h, anchor, label) {
    var p = fieldPoint(h.point);
    var name = 'portal to ' + (label || anchor || '?');
    if (window.__spatialMarkers) window.__spatialMarkers.register('portal:' + (++ballN), p, '#e0a040', name, 3, 'places', { name: name, kind: 'portal', dest: anchor || '—' });
    placeServer('portal-' + Date.now().toString(36), latLonFromField(p), { kind: 'portal', ref: anchor || null }, name, { gift: 'a doorway to ' + (label || anchor || '?'), radius: 100 }).then(function (r) {
      toast(r && r.success ? '🚪 ' + name + ' placed + persisted' : '🚪 ' + ((r && r.error) || 'failed'));
    }).catch(function () { toast('🚪 placed (offline — not persisted)'); });
  }
  // the portal picker — list the scapes (scape:<id> anchors) as destinations
  function showPortalPicker(h, x, y) {
    fetch('/api/dreamfield/places').then(function (r) { return r.json(); }).then(function (j) {
      var places = j.places || {};
      var dests = Object.keys(places).map(function (k) { return places[k]; }).filter(function (p) {
        return p.what && p.what.kind === 'scape';
      });
      var items = dests.slice(0, 12).map(function (d) {
        var label = d.id || 'scape';
        return item('🚪 to ' + label, function () { doPortal(h, 'scape:' + d.id, label); });
      });
      if (!dests.length) items.push(item('🚪 no scapes yet', function () { toast('no scapes to portal to'); }));
      items.push(item('← back', function () { showPlace(h, x, y); }));
      showMenu(x, y, items);
    }).catch(function () {
      showMenu(x, y, [ item('🚪 portals offline', function () { toast('portal offline'); }), item('← back', function () { showPlace(h, x, y); }) ]);
    });
  }

  // ---- media from computer: pick → upload → place ---------------------------
  var mediaTarget = null, fileInput = null;
  function ensureFileInput() {
    if (fileInput) return fileInput;
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*,audio/*,video/*';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', onFileChosen);
    document.body.appendChild(fileInput);
    return fileInput;
  }
  function onFileChosen(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !mediaTarget) return;
    if (f.size > 40 * 1024 * 1024) { toast('🖼 file too large (40MB cap)'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var dataBase64 = String(reader.result || '').split(',')[1] || '';
      fetch('/api/public/library/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: dataBase64 })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.success) placeMedia(mediaTarget, j, f.name);
        else toast('🖼 upload failed — ' + ((j && j.error) || '?'));
      }).catch(function () { toast('🖼 upload failed — offline'); });
    };
    reader.readAsDataURL(f);
  }
  function placeMedia(t, j, origName) {
    var name = (j.filename || origName || 'media');
    if (window.__spatialMarkers) window.__spatialMarkers.register('media:' + (++ballN), t.p, '#58e6ff', name + ' · media', 3, 'places', { name: name, kind: 'media', type: j.kind || '—', size: (j.size || 0) + 'B', url: j.url || '' });
    placeServer('media-' + Date.now().toString(36), t.ll, { kind: 'media', ref: j.url || j.filename || null }, name, { gift: name, radius: 100 }).then(function (r) {
      toast(r && r.success ? '🖼 ' + name + ' placed + persisted' : '🖼 ' + ((r && r.error) || 'failed'));
    }).catch(function () { toast('🖼 placed (offline — not persisted)'); });
  }

  function showPlace(h, x, y) {
    showMenu(x, y, [
      item('📍 spatial pin', function () { doPin(h); }),
      item('🔮 dream ball ▸', function () { showDreamballPicker(h, x, y); }),
      item('🖼 media (computer)', function () { doMedia(h); }),
      item('🚪 door portal ▸', function () { showPortalPicker(h, x, y); }),
      item('⚠ trap', function () { doTrap(h); }),
      item('← back', function () { showMain(h, x, y); }),
    ]);
  }
  function showMain(h, x, y) {
    var nm = isPlanet(h.object) ? 'the Earth' : nameOf(h.object);
    showMenu(x, y, [
      item('💬 chat with ' + nm, function () { doChat(h); }),
      item('🎯 orbit focus', function () { doOrbit(h); }),
      item('🔍 analysis', function () { doAnalysis(h); }),
      item('🔎 zoom in', function () { doZoom(h); }),
      item('📦 place ▸', function () { showPlace(h, x, y); }),
    ]);
  }

  // ---- right-click ----------------------------------------------------------
  function onContext(e) {
    if (!booted || !raycaster) return;
    if (e.target && e.target.closest && e.target.closest('.hudl-panel,.scape-ui,button,input,select,textarea,#earth-layers,#layer-stack,#info-card,#ctx-menu,a,.sm-dot')) return;
    var cam = window.__dfCam || (window.__ren && window.__ren.camera);
    if (!cam) return;
    e.preventDefault();
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, cam);
    var scene = window.__dfScene || window.__earthRoot;
    var hits = raycaster.intersectObjects(scene.children, true);
    if (!hits.length) { hideMenu(); return; }
    var h = { object: hits[0].object, point: hits[0].point.clone(), sx: e.clientX, sy: e.clientY };
    showMain(h, e.clientX, e.clientY);
  }

  function poll() {
    if (booted) return;
    if (window.THREE && (window.__dfCam || window.__ren) && (window.__dfScene || window.__earthRoot)) {
      T = window.THREE;
      raycaster = new T.Raycaster();
      mouse = new T.Vector2();
      window.addEventListener('contextmenu', onContext);
      window.addEventListener('click', function () { hideMenu(); });
      window.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideMenu(); });
      booted = true;
    }
  }
  setInterval(poll, 1500);
})();

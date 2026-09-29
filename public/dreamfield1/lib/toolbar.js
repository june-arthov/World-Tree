/* toolbar.js — the DREAMFIELD TOOLBAR: the place verbs + panel toggles as VISIBLE buttons.
   The right-click menu is powerful but hidden; this surfaces the same verbs as a persistent bar
   (bottom-center) so a new user sees the tools at a glance. Place verbs act at the view centre —
   the subsatellite point under the camera — so you place where you're looking, one click, no menu.

   Pin/ball/portal/media place through the same /api/dreamfield/place store (persist + re-place on
   load); 👁 and 🜨 toggle the layer panels. The full gallery/scape pickers stay on the right-click
   menu; the toolbar's ball/portal use a quick first-choice + toast.
*/
(function () {
  'use strict';
  var COLORS = { pin: '#7fd7c0', dreamball: '#b48cff', media: '#58e6ff', portal: '#e0a040', trap: '#e05050' };
  var n = 0;

  function viewCenter() {
    var t = window.__dfTarget;
    if (!t || !t.pos) return null;
    var p = t.pos;
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    return { lat: Math.asin(Math.max(-1, Math.min(1, p.y / r))) * 180 / Math.PI, lon: Math.atan2(p.z, p.x) * 180 / Math.PI, field: { x: p.x, y: p.y, z: p.z } };
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:2147483601;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:8px;padding:7px 13px;color:#c8d8e8;font:11px ui-monospace,monospace;pointer-events:none;';
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  function placeAtCenter(kind, ref, note, drop) {
    var vc = viewCenter();
    if (!vc) { toast('no view target — look at the Earth first'); return; }
    if (window.__spatialMarkers) window.__spatialMarkers.register(kind + ':' + (++n), vc.field, COLORS[kind] || '#d4af37', note, 3, 'places', { name: note, kind: kind });
    fetch('/api/dreamfield/place', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: kind + '-' + Date.now().toString(36), address: { dfa: 1, anchor: 'earth', pose: { position: { lat: vc.lat, lon: vc.lon, h: 0 } } }, what: { kind: kind, ref: ref || null }, note: note, drop: drop || undefined })
    }).then(function (r) { return r.json(); }).then(function (j) {
      toast(j && j.success ? note + ' · placed' : ((j && j.error) || 'failed'));
    }).catch(function () {});
  }

  function btn(label, title, action) {
    var b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.style.cssText = 'background:#0c1622;border:1px solid #24405c;border-radius:8px;color:#9fd0e8;cursor:pointer;padding:7px 11px;font:13px/1 ui-monospace,monospace;';
    b.addEventListener('mouseenter', function () { b.style.background = '#16304a'; });
    b.addEventListener('mouseleave', function () { b.style.background = '#0c1622'; });
    b.addEventListener('click', action);
    return b;
  }
  function togglePanel(id) {
    var p = document.getElementById(id);
    if (p) p.style.display = p.style.display === 'none' ? '' : 'none';
  }

  function build() {
    if (document.getElementById('df-toolbar')) return;
    var bar = document.createElement('div');
    bar.id = 'df-toolbar';
    bar.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483500;display:flex;gap:6px;background:rgba(6,10,18,.92);border:1px solid #24405c;border-radius:12px;padding:6px;';
    bar.appendChild(btn('📍', 'place a pin here', function () { placeAtCenter('pin', null, 'a spatial pin'); }));
    bar.appendChild(btn('🔮', 'place a dream ball here', function () { openBallPicker(); }));
    bar.appendChild(btn('🖼', 'place media here', function () { openMediaPicker(); }));
    bar.appendChild(btn('🚪', 'place a portal here', function () { openPortalPicker(); }));
    bar.appendChild(btn('⚠', 'place a trap here', function () { placeAtCenter('trap', null, 'a trap', { radius: 150 }); }));
    var sep = document.createElement('span');
    sep.style.cssText = 'width:1px;background:#24405c;margin:2px 2px;';
    bar.appendChild(sep);
    bar.appendChild(btn('👁', 'toggle layers', function () { togglePanel('layer-stack'); }));
    bar.appendChild(btn('🜨', 'toggle earth layers', function () { togglePanel('earth-layers'); }));
    bar.appendChild(btn('🛸', 'your gallery', function () { if (window.DreamfieldGallery) window.DreamfieldGallery.open(); }));
    bar.appendChild(btn('🗺', 'quests', function () { if (window.DreamfieldQuest) window.DreamfieldQuest.open(); }));
    bar.appendChild(btn('✨', 'splat objects', function () { if (window.DreamfieldSplatsPanel) window.DreamfieldSplatsPanel.open(); }));
    document.body.appendChild(bar);
  }

  function openBallPicker() {
    fetch('/api/dreamball/list').then(function (r) { return r.json(); }).then(function (j) {
      var balls = (j && j.dreamballs) || [];
      var b = balls[0];
      var name = b ? (b.name || b.id) : 'a dream ball';
      var ref = b ? (b.scene_id || b.id) : null;
      placeAtCenter('dreamball', ref, name, { gift: name, radius: 100 });
    }).catch(function () { placeAtCenter('dreamball', null, 'a dream ball', { gift: 'a dream ball', radius: 100 }); });
  }
  function openPortalPicker() {
    fetch('/api/dreamfield/places').then(function (r) { return r.json(); }).then(function (j) {
      var dests = Object.values((j && j.places) || {}).filter(function (p) { return p.what && p.what.kind === 'scape'; });
      var d = dests[0];
      var label = d ? d.id : 'world-tree';
      placeAtCenter('portal', d ? ('scape:' + d.id) : 'scape:world-tree', 'portal to ' + label);
    }).catch(function () { placeAtCenter('portal', 'scape:world-tree', 'portal to world-tree'); });
  }
  var mediaInput = null;
  function openMediaPicker() {
    if (!mediaInput) {
      mediaInput = document.createElement('input');
      mediaInput.type = 'file';
      mediaInput.accept = 'image/*,audio/*,video/*';
      mediaInput.style.display = 'none';
      mediaInput.addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        if (f.size > 40 * 1024 * 1024) { toast('🖼 file too large'); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var dataBase64 = String(reader.result || '').split(',')[1] || '';
          fetch('/api/public/library/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: dataBase64 }) })
            .then(function (r) { return r.json(); }).then(function (j) {
              if (j && j.success) placeAtCenter('media', j.url || j.filename || null, j.filename || f.name);
              else toast('🖼 upload failed');
            }).catch(function () {});
        };
        reader.readAsDataURL(f);
      });
      document.body.appendChild(mediaInput);
    }
    mediaInput.click();
  }

  function boot() { build(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

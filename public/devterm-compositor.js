/* devterm-compositor.js — the DEVTERM // COMPOSITOR inside the terminal page.
 * Master: "a module i can see to display these layers and properties in this devterm page."
 * The /layers/ page's OBS-style layer system, mounted as a devterm HUD module: a 🎚 pod
 * button opens the LAYER STACK panel (per layer: name · 👁 · opacity · blend · ▲▼ z · ✕;
 * ⇪ upload media / 🜃 add web layer), and the layers COMPOSITE over the live terminal in a
 * pointer-transparent stage (visuals never steal your keystrokes). Shares the SAME
 * localStorage state as /layers/ (devterm_compositor_v1) — build a stack there, see it
 * here, and vice-versa (storage events = live cross-tab sync). Injected via the nginx
 * sub_filter list like every devterm-*.js module.
 *
 * Pure helpers normLayer / moveIdx are node-testable: `node devterm-compositor.js`.
 */
(function (root) {
  'use strict';

  var BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'difference'];
  var LS = 'devterm_compositor_v1';

  // pure: sanitize a stored layer record (bad/missing fields → safe defaults; null if unusable)
  function normLayer(l) {
    if (!l || typeof l.url !== 'string' || !l.url) return null;
    return {
      id: String(l.id || 'L' + Math.floor(Math.random() * 1e6)),
      name: String(l.name || 'layer').slice(0, 40),
      type: (l.type === 'video' || l.type === 'web') ? l.type : 'image',
      url: l.url,
      opacity: (typeof l.opacity === 'number' && l.opacity >= 0 && l.opacity <= 1) ? l.opacity : 1,
      blend: BLENDS.indexOf(l.blend) >= 0 ? l.blend : 'normal',
      visible: l.visible !== false
    };
  }
  // pure: move array index i by dir (+1 up / -1 down), clamped; returns new index
  function moveIdx(len, i, dir) { var j = i + dir; return (j < 0 || j >= len) ? i : j; }

  if (typeof document === 'undefined') {
    var API0 = { normLayer: normLayer, moveIdx: moveIdx, BLENDS: BLENDS };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(normLayer(null), null);
      assert.strictEqual(normLayer({}), null);
      var n = normLayer({ url: 'x.png', blend: 'bogus', opacity: 7, type: 'nope' });
      assert.strictEqual(n.blend, 'normal'); assert.strictEqual(n.opacity, 1); assert.strictEqual(n.type, 'image');
      assert.strictEqual(normLayer({ url: 'a', type: 'web', opacity: 0.5, blend: 'screen' }).blend, 'screen');
      assert.strictEqual(moveIdx(3, 0, -1), 0);
      assert.strictEqual(moveIdx(3, 2, 1), 2);
      assert.strictEqual(moveIdx(3, 1, 1), 2);
      console.log('devterm-compositor self-test: 7/7 OK');
    }
    return;
  }

  if (root.__dtCompositor) return;
  root.__dtCompositor = true;

  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    var layers = [];
    function load() { try { var j = JSON.parse(localStorage.getItem(LS) || '[]'); layers = (Array.isArray(j) ? j : []).map(normLayer).filter(Boolean); } catch (e) { layers = []; } }
    function save() { try { localStorage.setItem(LS, JSON.stringify(layers)); } catch (e) {} }

    var css = document.createElement('style');
    css.textContent = [
      // stage: composites OVER the terminal, but never eats a keystroke/click
      '#dtc-stage{position:fixed;inset:0;z-index:2147483630;pointer-events:none;display:none;}',
      '#dtc-stage.on{display:block;}',
      '#dtc-stage .dtc-layer{position:absolute;inset:0;}',
      '#dtc-stage img,#dtc-stage video{width:100%;height:100%;object-fit:contain;display:block;}',
      '#dtc-stage iframe{width:100%;height:100%;border:0;background:transparent;}',
      // panel: neon-green terminal skin, draggable, above the stage
      '#dtc-panel{position:fixed;top:64px;left:14px;z-index:2147483646;display:none;flex-direction:column;gap:7px;',
        'width:min(92vw,300px);max-height:74vh;overflow-y:auto;background:rgba(5,10,7,.95);',
        'border:1px solid #39ff88;border-radius:10px;padding:10px;color:#b9ffd6;',
        'font:12px/1.5 ui-monospace,Menlo,monospace;box-shadow:0 0 22px rgba(57,255,136,.3);}',
      '#dtc-panel.dtc-show{display:flex;}',
      '#dtc-panel h4{margin:0;font-size:11px;letter-spacing:2px;color:#39ff88;display:flex;align-items:center;gap:7px;cursor:grab;}',
      '#dtc-panel h4 .x{margin-left:auto;cursor:pointer;color:#2f8f57;font-weight:900;}',
      '#dtc-panel .dtc-add{display:flex;gap:6px;}',
      '#dtc-panel button{cursor:pointer;background:#0c1710;border:1px solid #1a7a44;color:#39ff88;border-radius:4px;',
        'padding:5px 8px;font:700 11px ui-monospace,monospace;}',
      '#dtc-panel button:hover{box-shadow:0 0 8px rgba(57,255,136,.5);}',
      '#dtc-panel .dtc-add button{flex:1;}',
      '#dtc-panel .lrow{border:1px solid #16351f;border-radius:6px;padding:6px;background:#07110b;}',
      '#dtc-panel .lrow.off{opacity:.45;}',
      '#dtc-panel .lrow .r{display:flex;align-items:center;gap:5px;margin-top:4px;font-size:10px;color:#57c98a;}',
      '#dtc-panel .lrow .r:first-child{margin-top:0;}',
      '#dtc-panel .lrow input[type=text]{flex:1;min-width:0;background:#050d08;border:1px solid #16351f;border-radius:3px;color:#b9ffd6;font:11px ui-monospace,monospace;padding:3px 5px;}',
      '#dtc-panel .lrow input[type=range]{flex:1;accent-color:#39ff88;height:12px;}',
      '#dtc-panel .lrow select{background:#050d08;border:1px solid #16351f;border-radius:3px;color:#b9ffd6;font:10px ui-monospace,monospace;padding:2px;}',
      '#dtc-panel .lrow .tag{font-size:8px;color:#57c98a;border:1px solid #16351f;border-radius:3px;padding:0 4px;}',
      '#dtc-panel .lrow .del{border-color:#5c1f2e;color:#ff6d8a;}',
      '#dtc-panel .dtc-empty{color:#2f8f57;font-size:11px;text-align:center;padding:8px 0;}',
      '#dtc-panel .dtc-foot{display:flex;gap:6px;font-size:9px;color:#2f8f57;align-items:center;}',
      '#dtc-panel .dtc-foot a{color:#39ff88;text-decoration:none;}'
    ].join('');
    document.head.appendChild(css);

    var stage = document.createElement('div'); stage.id = 'dtc-stage'; document.body.appendChild(stage);
    var panel = document.createElement('div'); panel.id = 'dtc-panel';
    panel.innerHTML =
      '<h4 id="dtc-grip">🎚 LAYER STACK <span style="font-weight:400;color:#2f8f57" id="dtc-n"></span><span class="x" title="close">✕</span></h4>' +
      '<div class="dtc-add"><button id="dtc-up" title="image / video / gif">⇪ MEDIA</button><button id="dtc-web" title="embed a live site">🜃 WEB</button><button id="dtc-stagetog" title="show/hide the composite over the terminal">👁 STAGE</button></div>' +
      '<div id="dtc-rows"></div>' +
      '<div class="dtc-foot"><span>same stack as</span><a href="/layers/" target="_blank">/layers/</a><span>· blends composite over the live terminal</span></div>';
    document.body.appendChild(panel);

    function toast(m) { // reuse the devterm toast if present, else console
      var t = document.getElementById('dt-toast');
      if (t) { t.textContent = m; t.classList.add('dt-show'); clearTimeout(t._cx); t._cx = setTimeout(function () { t.classList.remove('dt-show'); }, 2200); }
      else console.log('[compositor] ' + m);
    }

    function contentEl(l) {
      if (l.type === 'image') { var i = document.createElement('img'); i.src = l.url; i.alt = l.name; return i; }
      if (l.type === 'video') { var v = document.createElement('video'); v.src = l.url; v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true; return v; }
      var f = document.createElement('iframe'); f.src = l.url; f.sandbox = 'allow-scripts allow-same-origin allow-forms allow-presentation'; f.loading = 'lazy'; return f;
    }
    function renderStage() {
      stage.innerHTML = '';
      layers.forEach(function (l, i) {
        var d = document.createElement('div'); d.className = 'dtc-layer'; d.dataset.id = l.id;
        d.style.zIndex = String(i + 1); d.style.opacity = String(l.opacity);
        d.style.mixBlendMode = l.blend; d.style.display = l.visible ? '' : 'none';
        d.appendChild(contentEl(l)); stage.appendChild(d);
      });
    }
    function refreshStyles() {
      layers.forEach(function (l, i) {
        var d = stage.querySelector('.dtc-layer[data-id="' + l.id + '"]'); if (!d) return;
        d.style.zIndex = String(i + 1); d.style.opacity = String(l.opacity);
        d.style.mixBlendMode = l.blend; d.style.display = l.visible ? '' : 'none';
      });
    }
    function renderStack() {
      var rows = document.getElementById('dtc-rows'); rows.innerHTML = '';
      document.getElementById('dtc-n').textContent = layers.length ? '· ' + layers.length : '';
      if (!layers.length) { rows.innerHTML = '<div class="dtc-empty">no layers — ⇪ media or 🜃 web to begin</div>'; save(); return; }
      for (var i = layers.length - 1; i >= 0; i--) rows.appendChild(row(layers[i], i)); // top layer first
      save();
    }
    function row(l, idx) {
      var d = document.createElement('div'); d.className = 'lrow' + (l.visible ? '' : ' off');
      var tag = { image: 'IMG', video: 'VID', web: 'WEB' }[l.type];
      d.innerHTML =
        '<div class="r"><button class="eye" title="visibility">' + (l.visible ? '👁' : '—') + '</button>' +
          '<input type="text" value="' + String(l.name).replace(/"/g, '&quot;') + '" /><span class="tag">' + tag + '</span></div>' +
        '<div class="r">α<input type="range" min="0" max="100" value="' + Math.round(l.opacity * 100) + '" />' +
          '<select>' + BLENDS.map(function (b) { return '<option' + (b === l.blend ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>' +
        '<div class="r" style="justify-content:flex-end"><button class="up" title="raise">▲</button><button class="dn" title="lower">▼</button><button class="del" title="delete">✕</button></div>';
      d.querySelector('.eye').onclick = function () { l.visible = !l.visible; renderStack(); refreshStyles(); };
      d.querySelector('input[type=text]').onchange = function () { l.name = this.value.slice(0, 40); save(); };
      d.querySelector('input[type=range]').oninput = function () { l.opacity = this.value / 100; refreshStyles(); };
      d.querySelector('input[type=range]').onchange = save;
      d.querySelector('select').onchange = function () { l.blend = this.value; refreshStyles(); save(); };
      d.querySelector('.up').onclick = function () { var j = moveIdx(layers.length, idx, 1); if (j !== idx) { layers.splice(idx, 1); layers.splice(j, 0, l); renderStack(); refreshStyles(); } };
      d.querySelector('.dn').onclick = function () { var j = moveIdx(layers.length, idx, -1); if (j !== idx) { layers.splice(idx, 1); layers.splice(j, 0, l); renderStack(); refreshStyles(); } };
      d.querySelector('.del').onclick = function () { layers.splice(idx, 1); renderStack(); renderStage(); };
      return d;
    }
    function addLayer(type, url, name) {
      var l = normLayer({ id: 'L' + Date.now() % 1e7, name: name || type, type: type, url: url });
      if (!l) return;
      layers.push(l); renderStack(); renderStage(); stage.classList.add('on');
      toast('+ layer: ' + l.name);
    }

    // ⇪ media → the proven public uploader (persistent /uploads URL, same as /layers/)
    document.getElementById('dtc-up').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*,.gif';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 80 * 1024 * 1024) { toast('too big (max 80MB)'); return; }
        toast('uploading ' + f.name + '…');
        var r = new FileReader();
        r.onload = function () {
          var b64 = String(r.result).split(',')[1];
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: b64 }) })
            .then(function (x) { return x.json(); })
            .then(function (j) { if (j && j.url) addLayer(/^video\//.test(f.type) ? 'video' : 'image', j.url, f.name.slice(0, 32)); else toast('upload failed'); })
            .catch(function () { toast('upload error'); });
        };
        r.readAsDataURL(f);
      };
      inp.click();
    };
    // 🜃 web layer
    document.getElementById('dtc-web').onclick = function () {
      var u = prompt('🜃 embed a website / stream URL as a layer:'); if (!u) return;
      u = u.trim(); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      try { new URL(u); } catch (e) { toast('not a valid URL'); return; }
      addLayer('web', u, u.replace(/^https?:\/\//, '').slice(0, 32));
    };
    // 👁 stage on/off (visuals over the terminal)
    document.getElementById('dtc-stagetog').onclick = function () {
      var on = stage.classList.toggle('on');
      try { localStorage.setItem('dtc_stage_on', on ? '1' : '0'); } catch (e) {}
      toast(on ? '🎚 composite ON over the terminal' : '🎚 composite hidden');
    };
    panel.querySelector('.x').onclick = function () { panel.classList.remove('dtc-show'); };

    // cross-tab live sync with /layers/ (same key) — edit there, see it here
    window.addEventListener('storage', function (e) {
      if (e.key !== LS) return;
      load(); renderStack(); renderStage();
    });

    // 🎚 launcher into the pod (same adoption pattern as the 💓 heartbeat button)
    var btn = document.createElement('button'); btn.id = 'dt-compositor'; btn.textContent = '🎚';
    btn.title = 'LAYER STACK — composite media + live sites over the terminal';
    function place(tries) {
      var pod = document.getElementById('dt-pod');
      if (pod) { var tog = document.getElementById('dt-pod-tog'); pod.insertBefore(btn, tog || null); }
      else if ((tries || 0) < 30) { setTimeout(function () { place((tries || 0) + 1); }, 250); }
      else { btn.style.cssText = 'position:fixed;left:14px;top:14px;z-index:2147483646;cursor:pointer;background:#07110b;color:#39ff88;border:2px solid #1a7a44;border-radius:11px;font-size:15px;padding:7px 10px;'; document.body.appendChild(btn); }
    }
    place(0);
    btn.addEventListener('click', function () {
      var show = !panel.classList.contains('dtc-show');
      panel.classList.toggle('dtc-show', show);
      if (show) { load(); renderStack(); renderStage(); if (layers.length) stage.classList.add('on'); }
    });

    // drag the panel by its header (shared helper from devterm-mobile if present)
    if (root.__dtDrag) { try { root.__dtDrag(panel, panel.querySelector('#dtc-grip'), 'dtc_panel_pos'); } catch (e) {} }

    // boot: restore stack + stage state (stage only auto-shows if it was on before)
    load(); renderStage();
    try { if (localStorage.getItem('dtc_stage_on') === '1' && layers.length) stage.classList.add('on'); } catch (e) {}

    root.DevtermCompositor = { addLayer: addLayer, layers: function () { return layers; }, normLayer: normLayer, moveIdx: moveIdx };
  });
})(typeof window !== 'undefined' ? window : globalThis);

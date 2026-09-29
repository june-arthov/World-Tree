/* dreamfield1-percy-hub.js — THE PERCY HUB: one layered panel for Percy's perception.
 *
 * The same one-frame treatment XELA got: consolidates Percy's scattered UI (the HUD readout,
 * the 🐝 see/inspect vision buttons, the perceive panels, the "ask Percy" copilot) into ONE
 * layered panel — 👁 Sight · 🐝 See · 🔍 Inspect · 💬 Ask. Headset-first (pointer buttons),
 * HUDL `.hudl-panel`, a floating 🐝 launcher, and it aggregates the existing APIs
 * (__percyApi.perceive + Dreamfield1Percy.report) + the live vision lanes (/api/dreamfield/see
 * + /api/percy/inspect, persona:'percy').
 *
 *   window.Dreamfield1PercyHub.mount()  → build + show
 *   window.__percyHub.show()/hide()/layer('see')
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1PercyHub = { mount: function () { return null; } };
    return;
  }

  var _el = null;
  var _layer = 'sight';
  var _lastSight = null;
  var _lastPalette = null;
  var _chat = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + esc(m) + '</b>'; } catch (e) {} }
  function cam() { return window.__dfCam || window.__cam || null; }
  function scene() { return window.__dfScene || window.__scene || null; }
  function renderer() { return window.__ren || null; }

  function capture() {
    var r = renderer(); if (!r) return null;
    try { r.render(scene(), cam()); } catch (e) {}
    try { return String(r.domElement.toDataURL('image/jpeg', 0.55).split(',')[1] || ''); } catch (e) { return null; }
  }

  function LAYERS() {
    return [
      ['sight', '👁 Sight', sightHTML],
      ['see', '🐝 See', seeHTML],
      ['inspect', '🔍 Inspect', inspectHTML],
      ['ask', '💬 Ask', askHTML],
    ];
  }

  // ── 👁 Sight — Percy's live readout (the see/scan/perceive grammar) ──
  function sightHTML() {
    var line = '👁 no perception yet';
    try {
      var api = root.__percyApi;
      if (api && api.perceive) {
        var p = api.perceive();
        if (p && (p.summary || p.sight)) line = p.summary || ('👁 ' + p.sight);
      } else if (root.Dreamfield1Percy && root.Dreamfield1Percy.report) {
        line = root.Dreamfield1Percy.report(null);
      }
    } catch (e) { line = '👁 ' + (e.message || 'perceive threw'); }
    return '<button data-phub="sight-now" style="width:100%;padding:12px;border:1px solid #ffc83d;border-radius:10px;background:rgba(255,200,61,.1);color:#ffc83d;font:700 13px system-ui;cursor:pointer">👁 perceive now</button>' +
      '<div style="margin-top:8px;padding:6px 8px;background:rgba(255,200,61,.06);border-left:2px solid #ffc83d;border-radius:4px;color:#bfe9f5;font-size:11px">' + esc(line) + '</div>';
  }

  // ── 🐝 See — pixel-truth eye (palette + shape, local) ──
  function seeHTML() {
    var pal = _lastPalette ? _lastPalette.slice(0, 6).map(function (c) {
      return '<div style="margin:2px 0"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:' + c.hex + ';border:1px solid #ffffff33;margin-right:6px;vertical-align:middle"></span>' + c.hex + ' ' + Math.round(c.pct) + '%</div>';
    }).join('') : '';
    return '<button data-phub="see-now" style="width:100%;padding:12px;border:1px solid #ff9a3c44;border-radius:10px;background:rgba(255,154,60,.1);color:#ffc078;font:700 13px system-ui;cursor:pointer">🐝 see now</button>' +
      '<div style="margin-top:8px;color:#7fa8c8;font-size:10px">pixel-truth · exact palette · no model</div>' +
      (pal ? '<div style="margin-top:8px">' + pal + '</div>' : '');
  }

  // ── 🔍 Inspect — full loop (camera → vision → wishes) ──
  function inspectHTML() {
    return '<button data-phub="inspect-now" style="width:100%;padding:12px;border:1px solid #ff78b444;border-radius:10px;background:rgba(255,120,180,.12);color:#ffa0c8;font:700 13px system-ui;cursor:pointer">🔍 inspect now</button>' +
      '<div style="margin-top:8px;color:#7fa8c8;font-size:10px">camera → both vision lanes → wishes on the tree</div>' +
      (_lastSight ? ('<div style="margin-top:8px;padding:6px 8px;background:rgba(255,200,61,.06);border-left:2px solid #ffc83d;border-radius:4px;color:#bfe9f5;font-size:11px">' + esc(_lastSight) + '</div>') : '');
  }

  // ── 💬 Ask — the Percy copilot ──
  function askHTML() {
    return '<div style="display:flex;gap:6px;margin-bottom:8px">' +
      '<input id="phub-ask-input" placeholder="ask Percy…" style="flex:1;background:#0d1520;border:1px solid #24405c;border-radius:8px;color:#bfe9f5;padding:8px 10px;font-size:12px;outline:none">' +
      '<button data-phub="ask-send" style="padding:8px 14px;border:1px solid #ffc83d44;border-radius:8px;background:rgba(255,200,61,.1);color:#ffc83d;font:700 11px system-ui;cursor:pointer">ask</button></div>' +
      '<div id="phub-ask-log" style="max-height:160px;overflow:auto;padding:4px 6px;background:rgba(10,20,30,.35);border:1px solid #24405c33;border-radius:8px;font:11px/1.5 system-ui">' +
      _chat.slice(-30).map(function (l) { return l[0] === 'you' ? '<div style="margin-bottom:5px"><span style="color:#9effa0;font-weight:600">you:</span> ' + esc(l[1]) + '</div>' : '<div style="margin-bottom:5px"><span style="color:#ffc83d;font-weight:600">🐝 Percy:</span> ' + esc(l[1]) + '</div>'; }).join('') +
      '</div>';
  }

  function headerHTML() {
    return '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #24405c55">' +
      '<span style="font-size:20px">🐝</span>' +
      '<div style="flex:1"><div style="color:#ffc83d;font-weight:700;font-size:12px;letter-spacing:.05em">PERCY</div>' +
      '<div style="color:#7fa8c8;font-size:10px">the eyes · one panel, layered</div></div>' +
      '<span style="color:#445566;cursor:pointer;font-size:16px" data-phub="close">×</span></div>';
  }

  function tabsHTML() {
    return '<div style="display:flex;gap:2px;padding:6px 8px;border-bottom:1px solid #24405c55;flex-wrap:wrap">' +
      LAYERS().map(function (t) {
        var on = t[0] === _layer;
        return '<button data-phub="layer:' + t[0] + '" style="flex:1;padding:6px 3px;border:1px solid ' + (on ? '#ffc83d66' : '#24405c44') +
          ';border-radius:8px;background:' + (on ? 'rgba(255,200,61,.14)' : 'rgba(10,20,30,.5)') +
          ';color:' + (on ? '#ffc83d' : '#7fa8c8') + ';font:700 10px system-ui;cursor:pointer">' + t[1] + '</button>';
      }).join('') + '</div>';
  }

  function build() {
    if (_el) return;
    _el = document.createElement('div');
    _el.id = 'percy-hub';
    _el.className = 'hudl-panel';
    _el.style.cssText = 'position:fixed;left:14px;top:64px;z-index:9000;width:300px;' +
      'background:rgba(6,10,18,.94);border:1px solid #ffc83d44;border-radius:14px;color:#bfe9f5;' +
      'font:12px/1.5 system-ui;backdrop-filter:blur(12px);pointer-events:auto;box-shadow:0 6px 28px rgba(255,200,61,.12)';
    _el.innerHTML = headerHTML() + tabsHTML() + '<div id="percy-hub-body" style="padding:10px 12px;max-height:50vh;overflow:auto"></div>';
    document.body.appendChild(_el);
    wire();
    render();
  }

  function render() {
    var body = document.getElementById('percy-hub-body');
    if (!body) return;
    var t = (LAYERS().find(function (l) { return l[0] === _layer; }) || LAYERS()[0]);
    body.innerHTML = t[2]();
    _el.querySelectorAll('[data-phub^="layer:"]').forEach(function (b) {
      b.onclick = function () { setLayer(b.getAttribute('data-phub').split(':')[1]); };
    });
  }

  function setLayer(l) { _layer = l; _el.innerHTML = headerHTML() + tabsHTML() + '<div id="percy-hub-body" style="padding:10px 12px;max-height:50vh;overflow:auto"></div>'; wire(); render(); }

  function wire() {
    if (!_el) return;
    _el.querySelectorAll('[data-phub]').forEach(function (b) {
      var a = b.getAttribute('data-phub');
      if (a === 'close') { b.onclick = hide; return; }
      if (a.indexOf('layer:') === 0) return;
      if (a === 'ask-send') {
        b.onclick = function () {
          var inp = document.getElementById('phub-ask-input');
          var t = inp ? inp.value.trim() : ''; if (!t) return; inp.value = '';
          askPercy(t);
        };
        return;
      }
      b.onclick = function () { act(a); };
    });
    var inp = document.getElementById('phub-ask-input');
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var s = _el.querySelector('[data-phub="ask-send"]'); if (s) s.click(); } });
  }

  function act(a) {
    if (a === 'sight-now') { render(); toast('👁 Percy perceives'); return; }
    if (a === 'see-now') { percySee(); return; }
    if (a === 'inspect-now') { percyInspect(); return; }
  }

  async function percySee() {
    var b64 = capture(); if (!b64) { toast('🐝 no renderer'); return; }
    toast('🐝 Percy sees…');
    try {
      var r = await fetch('/api/dreamfield/see', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: b64 }) });
      var j = await r.json();
      if (j && j.ok && j.palette) { _lastPalette = j.palette; if (_layer === 'see') render(); }
      else toast('🐝 ' + (j.error || 'the eye rests'));
    } catch (e) { toast('🐝 eye unreachable'); }
  }

  async function percyInspect() {
    var b64 = capture(); if (!b64) { toast('🔍 no renderer'); return; }
    toast('🔍 Percy inspects…');
    try {
      var r = await fetch('/api/percy/inspect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: b64, room: 'dreamfield1', persona: 'percy' }) });
      var j = await r.json();
      if (j && j.ok && j.spatial) {
        _lastSight = (j.spatial.target ? 'I see ' + j.spatial.target + '. ' : '') + ((j.wishes || []).length ? (j.wishes.length + ' wish(es) filed.') : 'clean — nothing broken.');
        if (_layer === 'inspect') render();
      } else toast('🔍 ' + (j.error || 'inspect failed'));
    } catch (e) { toast('🔍 inspect unreachable'); }
  }

  async function askPercy(t) {
    _chat.push(['you', t]); render();
    try {
      var r = await fetch('/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persona: 'percy', text: t, maxTokens: 200 }) });
      var j = await r.json();
      _chat.push(['percy', String(j.text || j.error || '(no reply)')]); render();
    } catch (e) { _chat.push(['percy', '(unreachable)']); render(); }
  }

  function show() { if (!_el) build(); _el.style.display = 'block'; }
  function hide() { if (_el) _el.style.display = 'none'; }

  function mount() {
    build();
    var launcher = document.createElement('div');
    launcher.id = 'percy-hub-launcher';
    launcher.style.cssText = 'position:fixed;bottom:96px;left:14px;z-index:8999;width:46px;height:46px;border:1px solid #ffc83d44;border-radius:50%;background:rgba(6,10,18,.88);color:#ffc83d;font-size:22px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 12px rgba(0,0,0,.4)';
    launcher.textContent = '🐝';
    launcher.title = 'Percy hub';
    launcher.onclick = function () { show(); };
    document.body.appendChild(launcher);
    show();
    return { show: show, hide: hide, layer: setLayer };
  }

  root.Dreamfield1PercyHub = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);

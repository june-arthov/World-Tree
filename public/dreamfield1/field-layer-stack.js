/* field-layer-stack.js — ▦ the UI LAYER STACK dev panel (placements / layerings).
 *
 * The field's UI is a sprawl of floating panels with scattered z-indexes and no registry — panels
 * get silently hidden (field-mobile, tidyField) with no way to see or recover them. This is the fix:
 * a registry that CLASSIFIES every visual layer by TIER + z-index (the layout charter's tiers), and a
 * dev UI to see/toggle/recover them. Pure core (TIERS + tierForZ) + a browser mount that scans the
 * live DOM, groups by tier, and lets you toggle visibility + refresh.
 *
 *   tierForZ(z)      -> the tier a z-index belongs to (scene/overlay/hud/control/dock/modal)
 *   mount(root)      -> the dev panel (scans + renders + toggles), itself a HUDL panel
 */
(function (root) {
  'use strict';

  // the layout charter's tiers (rnd index.html "LAYOUT CHARTER"): 3-7 overlay · 8-15 HUD · 40-49 control · 50 dock · 60+ modal
  var TIERS = [
    { id: 'scene',   name: 'Scene',   z: 0  },
    { id: 'overlay', name: 'Overlay', z: 4  },
    { id: 'hud',     name: 'HUD',     z: 10 },
    { id: 'control', name: 'Control', z: 45 },
    { id: 'dock',    name: 'Dock',    z: 50 },
    { id: 'modal',   name: 'Modal',   z: 60 }
  ];

  function tierForZ(z) {
    z = z || 0;
    if (z >= 60) return 'modal';
    if (z >= 50) return 'dock';
    if (z >= 40) return 'control';
    if (z >= 8)  return 'hud';
    if (z >= 3)  return 'overlay';
    return 'scene';
  }

  function classify(el) {
    if (!el) return null;
    var z = 0;
    try { z = parseInt(getComputedStyle(el).zIndex) || 0; } catch (e) {}
    var id = el.id || (el.dataset && el.dataset.hudlTitle) || (el.className && String(el.className).split(' ')[0]) || el.tagName.toLowerCase();
    return { el: el, id: id, z: z, tier: (el.tagName === 'CANVAS' ? 'scene' : tierForZ(z)) };
  }

  // scan the live DOM: the canvas(es), the visor/veil, and every HUDL panel + known id
  function scan(root) {
    var doc = root.document;
    var out = [];
    var seen = [];
    function add(el) {
      if (!el || seen.indexOf(el) >= 0) return;
      seen.push(el);
      var c = classify(el);
      if (c) out.push(c);
    }
    doc.querySelectorAll('canvas').forEach(add);
    ['visor', 'hudl-toast', 'hudl-master', 'hudl-field', 'hudl-reveal'].forEach(function (id) { add(doc.getElementById(id)); });
    doc.querySelectorAll('.hudl-panel, .hudl-p, [data-hudl-title]').forEach(add);
    ['hud', 'sky', 'stats', 'attrib', 'cockpit', 'orrery'].forEach(function (id) { add(doc.getElementById(id)); });
    return out;
  }

  function mount(root) {
    var doc = root.document;
    var panel = doc.createElement('div');
    panel.id = 'ui-layer-stack';
    panel.className = 'hudl-panel';
    panel.dataset.hudlTitle = 'Layer Stack';
    panel.style.cssText =
      'position:fixed;left:16px;top:50%;transform:translateY(-50%);z-index:52;' +
      'background:rgba(5,7,12,.92);border:1px solid rgba(255,255,255,.1);border-radius:12px;' +
      'padding:10px;width:240px;max-height:72vh;overflow:auto;font-family:ui-monospace,monospace;pointer-events:auto';

    var head = doc.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:8px;';
    var title = doc.createElement('span');
    title.textContent = '▦ LAYER STACK';
    title.style.cssText = 'color:#d4af37;font-size:10px;letter-spacing:1px;flex:1;';
    var refresh = doc.createElement('button');
    refresh.textContent = '↻';
    refresh.style.cssText = 'background:none;border:1px solid rgba(255,255,255,.15);color:#c8ccd0;border-radius:4px;cursor:pointer;font-size:10px;padding:1px 6px;';
    var wish = doc.createElement('button');
    wish.textContent = '✦';
    wish.title = 'wish an improvement → the real wishing tree';
    wish.style.cssText = 'background:none;border:1px solid rgba(57,255,20,.4);color:#39ff14;border-radius:4px;cursor:pointer;font-size:10px;padding:1px 6px;';
    wish.addEventListener('click', function () {
      var mode = (root.__fieldMode && root.__fieldMode.mode) ? root.__fieldMode.mode() : 'dev';
      var W = root.FieldWish;
      if (!W || !W.wishToTree) { console.warn('[wish] FieldWish not loaded'); return; }
      W.wishToTree('improve the dreamfield1 UI (' + mode + ' mode)', { source: 'hudl', tags: [mode], context: { panel: 'field' } })
        .then(function (res) {
          var ok = res && (res.ok === true || res.success === true);
          if (root.HUDL && root.HUDL.toast) root.HUDL.toast(ok ? '✦ wished to the tree' : '✦ wish failed', '#39ff14');
          else console.log('[wish]', res);
        });
    });
    head.appendChild(title); head.appendChild(wish); head.appendChild(refresh);
    panel.appendChild(head);

    var body = doc.createElement('div');
    panel.appendChild(body);

    var hidden = {};   // id -> true when the user toggled it off (persists across re-renders)
    var zOverride = {};  // id -> z-index the user set (persists across reloads)
    var modeOverride = {};  // id -> mode the user assigned (persists across reloads)
    var KEY = 'uiLayerStack.v1';
    function load() { try { var s = JSON.parse(localStorage.getItem(KEY) || '{}'); hidden = s.hidden || {}; zOverride = s.z || {}; modeOverride = s.mode || {}; } catch (e) {} }
    function save() { try { localStorage.setItem(KEY, JSON.stringify({ hidden: hidden, z: zOverride, mode: modeOverride })); } catch (e) {} }
    load();

    // the mode ladder (delegates to FieldMode; fallback local copy so the panel works standalone)
    var MODE_ORDER = ['cinema', 'game', 'build', 'dev'];
    var MODE_GLYPH = { cinema: '🎬', game: '🕹', build: '🛠', dev: '🔧' };
    function modeOf(el) { return (root.FieldMode && root.FieldMode.modeFor) ? root.FieldMode.modeFor(el) : 'game'; }
    function cycleMode(el) {
      var cur = modeOf(el);
      var next = MODE_ORDER[(MODE_ORDER.indexOf(cur) + 1) % MODE_ORDER.length];
      el.dataset.mode = next;
      modeOverride[el.id || el.className] = next;
      save();
      if (root.__fieldMode && root.__fieldMode.apply) { try { root.__fieldMode.apply(root.__fieldMode.mode()); } catch (e) {} }
      render();
    }

    // bump an element's z-index by delta (clamped), persist, then re-scan so tiers regroup
    function nudge(l, delta) {
      var z = Math.max(0, Math.min(100, (zOverride[l.id] != null ? zOverride[l.id] : l.z) + delta));
      zOverride[l.id] = z;
      try { l.el.style.zIndex = String(z); } catch (e) {}
      save();
      render();
    }

    function render() {
      body.innerHTML = '';
      var layers = scan(root);
      TIERS.forEach(function (tier) {
        var group = layers.filter(function (l) { return l.tier === tier.id; });
        if (!group.length) return;
        var th = doc.createElement('div');
        th.textContent = tier.name.toUpperCase() + ' · ' + group.length;
        th.style.cssText = 'color:#8fb6c6;font-size:9px;letter-spacing:1px;margin:9px 0 3px;border-bottom:1px solid rgba(255,255,255,.06);padding-bottom:2px;';
        body.appendChild(th);
        group.forEach(function (l) {
          // re-apply persisted z-index + mode + hidden state (survives reload)
          if (zOverride[l.id] != null) { try { l.el.style.zIndex = String(zOverride[l.id]); } catch (e) {} l.z = zOverride[l.id]; l.tier = tierForZ(l.z); }
          if (modeOverride[l.id] != null) { try { l.el.dataset.mode = modeOverride[l.id]; } catch (e) {} }
          if (hidden[l.id]) { try { l.el.style.display = 'none'; } catch (e) {} }
          var row = doc.createElement('div');
          row.style.cssText = 'display:flex;align-items:center;gap:5px;padding:3px 0;';
          var eye = doc.createElement('button');
          var visible = !hidden[l.id];
          eye.textContent = visible ? '👁' : '—';
          eye.style.cssText = 'background:none;border:none;cursor:pointer;font-size:10px;padding:0;';
          var name = doc.createElement('span');
          name.textContent = String(l.id || '?').slice(0, 16);
          name.style.cssText = 'color:#c8ccd0;font-size:10px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:default;';
          var mode = doc.createElement('button');
          var m = modeOf(l.el);
          mode.textContent = MODE_GLYPH[m] || '🕹';
          mode.title = 'mode: ' + m + ' — click to cycle';
          mode.style.cssText = 'background:none;border:none;cursor:pointer;font-size:9px;padding:0;';
          var z = doc.createElement('span');
          z.textContent = 'z' + l.z;
          z.style.cssText = 'color:#667;font-size:9px;';
          var up = doc.createElement('button');
          up.textContent = '▲'; up.title = 'raise z-index';
          up.style.cssText = 'background:none;border:none;cursor:pointer;font-size:8px;padding:0;color:#8fb6c6;';
          var dn = doc.createElement('button');
          dn.textContent = '▼'; dn.title = 'lower z-index';
          dn.style.cssText = 'background:none;border:none;cursor:pointer;font-size:8px;padding:0;color:#8fb6c6;';
          eye.addEventListener('click', function () {
            hidden[l.id] = !hidden[l.id];
            var v = !hidden[l.id];
            l.el.style.display = v ? '' : 'none';
            save();
            render();
          });
          mode.addEventListener('click', function () { cycleMode(l.el); });
          up.addEventListener('click', function () { nudge(l, +1); });
          dn.addEventListener('click', function () { nudge(l, -1); });
          row.appendChild(eye); row.appendChild(name); row.appendChild(mode); row.appendChild(z); row.appendChild(up); row.appendChild(dn);
          body.appendChild(row);
        });
      });
    }

    refresh.addEventListener('click', render);
    render();
    doc.body.appendChild(panel);
    if (root.HUDL && root.HUDL.mount) { try { root.HUDL.mount({ panels: [panel] }); } catch (e) {} }
    return { panel: panel, render: render, refresh: render, scan: function () { return scan(root); } };
  }

  var API = { TIERS: TIERS, tierForZ: tierForZ, classify: classify, scan: scan, mount: mount };
  root.FieldLayerStack = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // self-boot (dev tool): mount once the body is ready, then lightly poll for late-mounted panels
  if (typeof document !== 'undefined') {
    (function boot() {
      if (!root.document || !root.document.body) return setTimeout(boot, 200);
      if (!root.__uiLayerStack) root.__uiLayerStack = mount(root);
      if (!boot._poll) boot._poll = setInterval(function () { try { if (root.__uiLayerStack) root.__uiLayerStack.render(); } catch (e) {} }, 3000);
    })();
  }

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(tierForZ(0), 'scene', '0 = scene');
    assert.strictEqual(tierForZ(4), 'overlay', '4 = overlay');
    assert.strictEqual(tierForZ(10), 'hud', '10 = HUD');
    assert.strictEqual(tierForZ(45), 'control', '45 = control');
    assert.strictEqual(tierForZ(50), 'dock', '50 = dock');
    assert.strictEqual(tierForZ(60), 'modal', '60 = modal');
    assert.strictEqual(tierForZ(999), 'modal', 'overshoot = modal');
    assert.strictEqual(tierForZ(7), 'overlay', '7 is the overlay ceiling');
    assert.strictEqual(tierForZ(8), 'hud', '8 is the HUD floor');
    assert.strictEqual(TIERS.length, 6, 'six tiers');
    console.log('🟢 field-layer-stack PASS — the UI layer registry: z-index → tier classification (scene/overlay/hud/control/dock/modal)');
  }
})(typeof window !== 'undefined' ? window : globalThis);

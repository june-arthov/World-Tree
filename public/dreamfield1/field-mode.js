/* field-mode.js — 🎬 the MODE system: classify every UI panel by which mode it belongs to, and a
 * switcher that reveals panels by mode level. The "button to enter full edit builder mode" is the
 * Build/Dev stage of the same ladder.
 *
 *   cinema (0)  — the world only: no chrome, just the planet + the cinematic fade
 *   game   (1)  — the player: HUD, controls, quests, chat, scouts
 *   build  (2)  — the builder: forge, placement, composition, gizmos
 *   dev    (3)  — the developer: layer stack, inspectors, scale cards, every tool
 *
 * A panel is visible when its mode level ≤ the current level (a reveal ladder, not a disjoint filter).
 * Pure core (MODES + modeFor + visibleIn) + a browser mount (mode bar + filter + persistence).
 */
(function (root) {
  'use strict';

  var MODES = [
    { id: 'cinema', name: 'Cinema', g: '🎬', lvl: 0 },
    { id: 'game',   name: 'Game',   g: '🕹', lvl: 1 },
    { id: 'build',  name: 'Build',  g: '🛠', lvl: 2 },
    { id: 'dev',    name: 'Dev',    g: '🔧', lvl: 3 }
  ];

  // id/class keyword → mode (inferred; an explicit data-mode attribute wins)
  var KEYWORDS = {
    cinema: ['cinema', 'cinematic', 'story', 'visor'],
    game: ['hud', 'sky', 'stats', 'cockpit', 'orrery', 'crew', 'chat', 'mic', 'ff-pad', 'ff-assist', 'ff-gp', 'pilot', 'seat', 'quest', 'guide', 'beacon', 'scout', 'warp', 'flight', 'fld-', 'attrib'],
    build: ['forge', 'compose', 'gizmo', 'beam', 'anchor', 'orbit', 'formation', 'spawn', 'inventory', 'scale-lever', 'field-compose', 'drydock'],
    dev: ['layer-stack', 'scale-card', 'scale-probe', 'scenegraph', 'console', 'inspect', 'percept', 'mycelia', 'spatial', 'field-lens', 'council', 'fcon-', 'editor']
  };

  function modeFor(el) {
    if (!el) return 'game';
    if (el.dataset && el.dataset.mode) return el.dataset.mode;
    var id = ((el.id || '') + ' ' + (el.className || '')).toString().toLowerCase();
    for (var m in KEYWORDS) {
      for (var i = 0; i < KEYWORDS[m].length; i++) {
        if (id.indexOf(KEYWORDS[m][i]) >= 0) return m;
      }
    }
    return 'game';
  }

  function modeLevel(mode) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === mode) return MODES[i].lvl;
    return 1;
  }

  function visibleIn(panelMode, currentMode) {
    return modeLevel(panelMode) <= modeLevel(currentMode);
  }

  function mount(root) {
    var doc = root.document;
    var bar = doc.createElement('div');
    bar.id = 'field-mode';
    bar.className = 'hudl-panel';
    bar.dataset.hudlTitle = 'Mode';
    bar.style.cssText =
      'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:49;' +
      'display:flex;gap:4px;background:rgba(5,7,12,.92);border:1px solid rgba(255,255,255,.12);border-radius:999px;' +
      'padding:4px 6px;font:11px system-ui;pointer-events:auto';

    var current = 'dev';   // builder-first default — switch to game/cinema for the clean player view
    try { current = localStorage.getItem('fieldMode') || 'dev'; } catch (e) {}
    if (!MODES.some(function (m) { return m.id === current; })) current = 'dev';

    var buttons = {};
    MODES.forEach(function (M) {
      var b = doc.createElement('button');
      b.textContent = M.g + ' ' + M.name;
      b.title = M.name + ' — ' + (M.id === 'dev' ? 'full edit/builder mode (every panel)' : 'reveal this tier');
      b.style.cssText =
        'background:none;border:1px solid transparent;color:#9aa0ab;border-radius:999px;cursor:pointer;padding:4px 10px;font:inherit;letter-spacing:.04em;';
      b.addEventListener('click', function () { apply(M.id); });
      buttons[M.id] = b;
      bar.appendChild(b);
    });

    function apply(mode) {
      current = mode;
      try { localStorage.setItem('fieldMode', mode); } catch (e) {}
      MODES.forEach(function (M) {
        var b = buttons[M.id];
        b.style.color = (M.id === mode) ? '#9fe6dc' : '#9aa0ab';
        b.style.borderColor = (M.id === mode) ? 'rgba(159,230,220,.6)' : 'transparent';
        b.style.background = (M.id === mode) ? 'rgba(159,230,220,.12)' : 'none';
      });
      // reveal ladder: hide panels whose mode level exceeds the current level
      var els = doc.querySelectorAll('.hudl-panel, .hudl-p, [data-hudl-title], #hud, #sky, #stats, #attrib, #cockpit, #orrery, #visor');
      Array.prototype.forEach.call(els, function (el) {
        if (el === bar) return;                       // the switcher itself is always visible (it's the exit)
        var m = modeFor(el);
        el.style.display = visibleIn(m, mode) ? '' : 'none';
      });
      if (root.__uiLayerStack && root.__uiLayerStack.render) { try { root.__uiLayerStack.render(); } catch (e) {} }
    }

    doc.body.appendChild(bar);
    if (root.HUDL && root.HUDL.mount) { try { root.HUDL.mount({ panels: [bar] }); } catch (e) {} }
    apply(current);
    return { bar: bar, apply: apply, mode: function () { return current; } };
  }

  var API = { MODES: MODES, modeFor: modeFor, modeLevel: modeLevel, visibleIn: visibleIn, mount: mount };
  root.FieldMode = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // self-boot: mount the mode bar + re-apply the filter after the field's panels finish mounting
  if (typeof document !== 'undefined') {
    function boot() {
      if (!root.document || !root.document.body) return setTimeout(boot, 200);
      if (!root.__fieldMode) root.__fieldMode = mount(root);
      [3000, 8000].forEach(function (ms) {
        setTimeout(function () { try { root.__fieldMode.apply(root.__fieldMode.mode()); } catch (e) {} }, ms);
      });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    // keyword classification (an element stand-in: {id, className, dataset})
    function el(id) { return { id: id, className: '', dataset: {} }; }
    assert.strictEqual(modeFor(el('cockpit')), 'game', 'cockpit is game');
    assert.strictEqual(modeFor(el('layer-stack')), 'dev', 'layer-stack is dev');
    assert.strictEqual(modeFor(el('field-gizmo')), 'build', 'gizmo is build');
    assert.strictEqual(modeFor(el('visor')), 'cinema', 'the visor lens stays in cinema');
    assert.strictEqual(modeFor(el('attrib')), 'game', 'the footer credit is game, not cinema');
    assert.strictEqual(modeFor(el('ui-layer-stack')), 'dev', 'ui-layer-stack is dev');
    assert.strictEqual(modeFor(el('mycelia-panel')), 'dev', 'mycelia is dev');
    assert.strictEqual(modeFor(el('unknown-thing')), 'game', 'unknown defaults to game');
    // explicit data-mode override wins
    var e = el('cockpit'); e.dataset = { mode: 'dev' };
    assert.strictEqual(modeFor(e), 'dev', 'an explicit data-mode wins');
    // the reveal ladder
    assert.strictEqual(visibleIn('cinema', 'cinema'), true, 'cinema shows in cinema');
    assert.strictEqual(visibleIn('game', 'cinema'), false, 'game is hidden in cinema');
    assert.strictEqual(visibleIn('dev', 'game'), false, 'dev is hidden in game');
    assert.strictEqual(visibleIn('dev', 'dev'), true, 'dev shows in dev');
    assert.strictEqual(visibleIn('build', 'dev'), true, 'build shows in dev (ladder)');
    assert.strictEqual(MODES.length, 4, 'four modes');
    console.log('🟢 field-mode PASS — the mode ladder: cinema < game < build < dev, keyword + data-mode classification');
  }
})(typeof window !== 'undefined' ? window : globalThis);

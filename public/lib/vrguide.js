/* vrguide.js — "what can I do in here?" for VR. Two jobs in one small module:
 *   1. CONTROL LEGEND — on VR entry, shows the user what each button does, adapted to whether
 *      they're holding controllers or using bare hands. (Users kept entering VR and seeing an
 *      empty world because nothing TOLD them the controls.)
 *   2. SLOP CHECK — a self-test that reports which interaction tools are actually mounted in this
 *      scape (laser / select / menu / move / hands) and flags what's MISSING. In the forge today
 *      it would have said "⚠ no laser — nothing to point with", naming the empty-VR bug instantly.
 *
 *   VRGuide.mount({ renderer, tools, toast });
 *     tools: { laser:bool|fn, select:bool|fn, menu:bool|fn, move:bool|fn }  (what THIS scape wired)
 *   auto-shows on sessionstart; VRGuide.toggle()/show()/hide(); VRGuide.report() → the slop check.
 *
 * Needs the DOM overlay to be visible IN a headset: the scape's XR session must request the
 * 'dom-overlay' optional feature (else the legend shows only on flatscreen). Pure helpers
 * (toolReport / legendLines) are node-tested: `node vrguide.js`.
 */
(function (root) {
  'use strict';

  var TOOL_NAMES = ['laser', 'select', 'menu', 'move'];
  function resolve(v) { try { return typeof v === 'function' ? !!v() : !!v; } catch (e) { return false; } }

  // slop check: which tools are present vs missing → { present, missing, ok, line }
  function toolReport(tools) {
    tools = tools || {};
    var present = [], missing = [];
    for (var i = 0; i < TOOL_NAMES.length; i++) {
      var n = TOOL_NAMES[i];
      (resolve(tools[n]) ? present : missing).push(n);
    }
    var line = TOOL_NAMES.map(function (n) { return n + (present.indexOf(n) >= 0 ? ' ✓' : ' —'); }).join(' · ');
    return { present: present, missing: missing, ok: present.indexOf('laser') >= 0 || present.indexOf('select') >= 0, line: line };
  }

  // control legend for the PRESENT tools, worded for controllers vs hands
  function legendLines(tools, hasHand) {
    tools = tools || {};
    var L = [];
    L.push({ key: hasHand ? 'Point your hand' : 'Aim the controller', act: 'a blue laser shows what you\'re targeting' });
    if (resolve(tools.select) || resolve(tools.laser)) L.push({ key: hasHand ? 'Pinch' : 'Trigger', act: 'select / activate what the laser points at' });
    if (resolve(tools.menu)) L.push({ key: hasHand ? 'Make a fist' : 'Grip', act: 'open the menu' });
    if (resolve(tools.move)) L.push({ key: 'Thumbstick', act: 'move around' });
    return L;
  }

  if (typeof document === 'undefined') {   // node self-test
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var rep = toolReport({ laser: true, select: true, menu: false, move: function () { return true; } });
    A(rep.present.join() === 'laser,select,move' && rep.missing.join() === 'menu', 'report present/missing');
    A(rep.ok === true, 'ok when laser present');
    A(/laser ✓/.test(rep.line) && /menu —/.test(rep.line), 'line marks ✓/—');
    A(toolReport({}).ok === false, 'not ok with no tools');
    var lc = legendLines({ select: true, menu: true, move: true }, false);
    A(lc[0].key === 'Aim the controller' && lc.some(function (x) { return x.key === 'Trigger'; }) && lc.some(function (x) { return x.key === 'Grip'; }), 'controller legend');
    var lh = legendLines({ select: true }, true);
    A(lh[0].key === 'Point your hand' && lh.some(function (x) { return x.key === 'Pinch'; }) && !lh.some(function (x) { return x.key === 'Grip'; }), 'hand legend, no menu when absent');
    console.log(ok ? '🟢 VRGuide core PASS' : '🔴 VRGuide core FAIL');
    module.exports = { toolReport: toolReport, legendLines: legendLines };
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var renderer = opts.renderer, tools = opts.tools || {}, toast = opts.toast || function () {};
    if (!renderer || !renderer.xr) return null;

    var panel = document.createElement('div'); panel.className = 'vrguide';
    panel.style.cssText = 'position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:60;max-width:min(92vw,420px);' +
      'padding:16px 18px;border-radius:16px;background:rgba(13,17,23,.94);border:1px solid #30363d;color:#e6edf3;' +
      'font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 40px rgba(0,0,0,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
      'opacity:0;pointer-events:none;transition:opacity .3s';
    (document.body || document.documentElement).appendChild(panel);
    var hideTimer = null, shown = false;

    function caps() {
      try {
        var s = renderer.xr.getSession && renderer.xr.getSession();
        var HT = root.HandTest;
        if (s && HT) { var c = HT.capabilities(s.inputSources || []); return { hasHand: c.handTracking, summary: HT.summary(c), presenting: true }; }
        return { hasHand: false, summary: '', presenting: !!(renderer.xr && renderer.xr.isPresenting) };
      } catch (e) { return { hasHand: false, summary: '', presenting: false }; }
    }
    function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

    function render() {
      var c = caps(), rep = toolReport(tools), lines = legendLines(tools, c.hasHand);
      var badge = c.presenting ? (c.hasHand ? '🖐 Hands' : '🎮 Controllers') : '🖱 Desktop';
      var rows = lines.map(function (l) {
        return '<div style="display:flex;gap:10px;align-items:baseline;margin:6px 0">' +
          '<span style="flex:0 0 auto;min-width:120px;padding:2px 9px;border-radius:8px;background:#1f6feb22;border:1px solid #1f6feb55;color:#79c0ff;font-weight:600">' + esc(l.key) + '</span>' +
          '<span style="opacity:.9">' + esc(l.act) + '</span></div>';
      }).join('');
      var check = TOOL_NAMES.map(function (n) {
        var on = rep.present.indexOf(n) >= 0;
        return '<span style="padding:1px 7px;border-radius:6px;margin-right:5px;font-size:12px;' +
          (on ? 'background:#238636aa;color:#e6ffec' : 'background:#30363d;color:#8b949e') + '">' + n + (on ? ' ✓' : ' —') + '</span>';
      }).join('');
      var warn = rep.ok ? '' : '<div style="margin-top:10px;color:#f0883e;font-size:12.5px">⚠ no laser/select mounted here — there\'s nothing to point with yet.</div>';
      panel.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">' +
          '<b style="font-size:15px">🥽 VR Controls</b><span style="font-size:12.5px;opacity:.85">' + esc(badge) + '</span></div>' +
        rows +
        '<div style="margin-top:12px;padding-top:10px;border-top:1px solid #30363d;font-size:12px;opacity:.9">tools: ' + check + '</div>' +
        warn +
        '<div style="margin-top:10px;font-size:11.5px;opacity:.6">tap / trigger anywhere to dismiss</div>';
    }
    function show(sticky) {
      render(); shown = true; panel.style.opacity = '1'; panel.style.pointerEvents = 'auto';
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
      if (!sticky) hideTimer = setTimeout(hide, 7000);
    }
    function hide() { shown = false; panel.style.opacity = '0'; panel.style.pointerEvents = 'none'; if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; } }
    function toggle() { shown ? hide() : show(true); }
    panel.addEventListener('click', hide);

    // auto-show the legend the moment a VR/AR session starts
    try {
      renderer.xr.addEventListener('sessionstart', function () { setTimeout(function () { show(false); }, 400); });
      renderer.xr.addEventListener('sessionend', hide);
    } catch (e) {}

    return { show: show, hide: hide, toggle: toggle, report: function () { return toolReport(tools); }, refresh: render, el: panel };
  }

  var API = { mount: mount, toolReport: toolReport, legendLines: legendLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.VRGuide = API;
})(typeof window !== 'undefined' ? window : globalThis);

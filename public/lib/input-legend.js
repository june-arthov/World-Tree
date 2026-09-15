/* input-legend.js — the control legend + manual switcher (Unified Input I3). Renders, in a scape-shell
 * panel: the ACTIVE modality's binding table (what each action maps to right now) + chips to manually
 * switch modality mid-session (auto · 🎮 · 🖐 · 🕹 · 🖱 · 📱). Reads input.js; reuses scape-shell.panel().
 *   InputLegend.mount({ shell, input })   // shell = ScapeShell instance, input = Input instance
 * Pure rows() is node-testable.
 */
(function (root) {
  'use strict';
  var LABEL = { 'vr-hand': 'VR hands', 'vr-ctrl': 'VR controllers', pad: 'gamepad', touch: 'touch', mouse: 'mouse+kbd' };
  var GLYPH = { 'vr-hand': '🖐', 'vr-ctrl': '🎮', pad: '🕹', touch: '📱', mouse: '🖱' };
  // pure: the binding table as ordered [action, native] rows
  function rows(bindings) { return Object.keys(bindings || {}).map(function (a) { return [a, bindings[a]]; }); }

  function mount(opts) {
    opts = opts || {};
    var shell = opts.shell, input = opts.input;
    if (typeof document === 'undefined' || !shell || !shell.panel || !input) return null;
    var p = shell.panel('Controls', { right: 14, top: 58 });
    var modes = (input.MODES || ['vr-ctrl', 'vr-hand', 'pad', 'touch', 'mouse']);

    function draw() {
      var m = input.mode(), auto = !input.isManual();
      var html = '<div style="font-size:.6rem;letter-spacing:1px;color:#8fb0cc;margin-bottom:7px">MODE ' + (GLYPH[m] || '') + ' <b style="color:#dff2ff">' + (LABEL[m] || m) + '</b>' + (auto ? ' <span style="color:#5f88a8">· auto</span>' : ' <span style="color:#ffd86a">· manual</span>') + '</div>';
      // switch chips
      html += '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:9px">';
      html += '<span class="il-sw" data-m="auto" style="cursor:pointer;font-size:.6rem;padding:3px 8px;border-radius:11px;border:1px solid rgba(111,216,255,.3);' + (auto ? 'background:linear-gradient(#6fd8ff,#3aa0c8);color:#0a1520;font-weight:800' : 'color:#9fc4dc') + '">auto</span>';
      modes.forEach(function (md) { var on = (input.isManual() && md === m); html += '<span class="il-sw" data-m="' + md + '" title="' + (LABEL[md] || md) + '" style="cursor:pointer;font-size:.72rem;padding:3px 8px;border-radius:11px;border:1px solid rgba(111,216,255,.3);' + (on ? 'background:linear-gradient(#ffd86a,#e0a83c);color:#1a1204' : 'color:#9fc4dc') + '">' + (GLYPH[md] || md) + '</span>'; });
      html += '</div>';
      // binding table for the active mode
      html += '<div style="display:flex;flex-direction:column;gap:2px;font-size:11px">';
      rows(input.bindingsFor(m)).forEach(function (r) { html += '<div style="display:flex;gap:8px"><span style="color:#7fa0bc;min-width:74px">' + r[0].toLowerCase() + '</span><span style="color:#cfe2f5;font-family:var(--font-mono,monospace)">' + r[1] + '</span></div>'; });
      html += '</div>';
      p.body.innerHTML = html;
      Array.prototype.forEach.call(p.body.querySelectorAll('.il-sw'), function (el) { el.onclick = function () { input.setMode(el.getAttribute('data-m')); draw(); }; });
    }
    input.onMode(function () { draw(); });
    draw();
    return { el: p.el, redraw: draw };
  }

  var API = { mount: mount, rows: rows };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.InputLegend = API;

  // ── self-test (node) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var a = require('assert');
    var r = rows({ SELECT: 'trigger', GRAB: 'grip' });
    a.deepStrictEqual(r, [['SELECT', 'trigger'], ['GRAB', 'grip']]);
    a.strictEqual(rows(null).length, 0);
    a.strictEqual(mount(), null, 'no document/shell/input -> null');
    console.log('input-legend self-test: 3/3 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);

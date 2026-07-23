/* field-invite.js — the "how do I use this / how do I bring a friend" panel for the Dreamfield.
 * Master's ask made concrete: a friend lands in the field and has no idea how to fly, talk, or
 * meet up — and no way to invite anyone. This is the one affordance the field lacked.
 *
 * A single glassy ❔ GUIDE button (top-centre, .scape-ui so it follows the field HUD gate) opens a
 * small panel that: (1) explains the gestures — fly / talk / find crew / VR — and (2) offers a big
 * 📋 COPY INVITE LINK button. The link is this exact page; everyone who opens it joins the SAME
 * room + coordinate scale ('world-tree-field'), so /field/ and /dreamfield/ visitors all meet.
 *
 *   FieldInvite.mount({ lines:[...], toast })   -> { open, close, dispose }
 *
 * Self-contained: no engine access, no per-frame work, node-safe (headless stub + self-test).
 * Reuses window.__fieldFUI.decode() for the alien-glyph title reveal when the FUI skin is present.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldInvite = { mount: function () { return { open: function () {}, close: function () {}, dispose: function () {} }; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldInvite;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
      assert.ok(module.exports.mount({}).dispose, 'headless stub');
      console.log('field-invite self-test: 2/2 OK');
    }
    return;
  }

  var DEFAULT_LINES = [
    '🕹 <b>Fly</b> — drag to look; thrust pad (bottom-right) or WASD/gamepad to move through space',
    '🎙 <b>Talk</b> — tap Voice (top-right); crew nearby hear you in 3D, faded by distance',
    '🧭 <b>Find crew</b> — the roster (left) lists everyone; click a name to swing your gaze to them',
    '🥽 <b>VR</b> — the 🥽 button (bottom-right) appears on headsets; spectral hands + thumbstick flight',
    '📋 <b>Bring a friend</b> — copy the link below and send it; you\'ll land in the same field together'
  ];

  function mount(opts) {
    opts = opts || {};
    var lines = (opts.lines && opts.lines.length) ? opts.lines : DEFAULT_LINES;
    var toast = opts.toast || function (m) { try { var el = document.getElementById('stats'); if (el) el.innerHTML = '<b>' + m + '</b>'; } catch (e) {} };

    if (!document.getElementById('field-invite-css')) {
      var st = document.createElement('style'); st.id = 'field-invite-css';
      st.textContent =
        '#fi-btn{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9;cursor:pointer;background:rgba(6,12,22,.82);'
        + 'border:1px solid #58e6ff55;border-radius:10px;padding:7px 14px;font:11px system-ui;letter-spacing:.4px;color:#8fd7e8;'
        + 'backdrop-filter:blur(6px);user-select:none;box-shadow:0 4px 18px #0007}#fi-btn:hover{border-color:#58e6ffaa;color:#cdeffb}'
        + '#fi-panel{position:fixed;left:50%;top:52px;transform:translateX(-50%);z-index:10;width:min(92vw,360px);'
        + 'background:rgba(6,11,20,.95);border:1px solid #2b4b5a;border-radius:14px;padding:15px 16px;font:12.5px/1.7 system-ui;'
        + 'color:#cfe9f2;box-shadow:0 16px 48px #000c;backdrop-filter:blur(9px);display:none}'
        + '#fi-panel h4{margin:0 0 9px;font-size:11px;letter-spacing:.8px;color:#7fd8ff;text-transform:uppercase}'
        + '#fi-panel .ln{padding:3px 0;color:#bcd9e4}#fi-panel .ln b{color:#e6f6fd;font-weight:600}'
        + '#fi-copy{width:100%;margin-top:12px;background:linear-gradient(180deg,#134b5e,#0c2f3c);border:1px solid #58e6ff66;'
        + 'border-radius:9px;color:#d6f4ff;padding:10px;cursor:pointer;font:600 12px system-ui;letter-spacing:.5px}'
        + '#fi-copy:hover{border-color:#58e6ff;box-shadow:0 0 14px #58e6ff44}'
        + '#fi-panel .x{position:absolute;top:9px;right:13px;cursor:pointer;color:#5f8296;font-weight:900}';
      document.head.appendChild(st);
    }

    var btn = document.createElement('div'); btn.id = 'fi-btn'; btn.className = 'scape-ui hudl-panel'; btn.textContent = '❔ guide · invite';
    var panel = document.createElement('div'); panel.id = 'fi-panel'; panel.className = 'scape-ui hudl-panel'; panel.style.display = 'none';
    panel.innerHTML = '<span class="x">✕</span><h4>🌍 the dreamfield — how to roam & meet</h4>'
      + lines.map(function (l) { return '<div class="ln">' + l + '</div>'; }).join('')
      + '<button id="fi-copy">📋 copy invite link</button>';
    document.body.appendChild(btn); document.body.appendChild(panel);

    function open() { panel.style.display = 'block'; try { var t = root.__fieldFUI; if (t && t.decode) t.decode(panel.querySelector('h4')); } catch (e) {} }
    function close() { panel.style.display = 'none'; }
    btn.onclick = function () { panel.style.display === 'block' ? close() : open(); };
    panel.querySelector('.x').onclick = close;

    var link = location.origin + location.pathname;   // this exact page → same room + scale → you meet
    panel.querySelector('#fi-copy').onclick = function () {
      var ok = function () { toast('🔗 link copied — send it to a friend; you\'ll meet in the same field'); };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(link).then(ok, fallback); }
        else fallback();
      } catch (e) { fallback(); }
      function fallback() {
        try {
          var ta = document.createElement('textarea'); ta.value = link; ta.style.cssText = 'position:fixed;opacity:0;top:0';
          document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok();
        } catch (x) { toast('🔗 ' + link); }   // last resort: show the link so it can be copied by hand
      }
    };

    var api = { open: open, close: close, dispose: function () { try { btn.remove(); panel.remove(); } catch (e) {} } };
    root.__fieldInvite = api; return api;
  }

  root.FieldInvite = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldInvite;
})(typeof window !== 'undefined' ? window : this);

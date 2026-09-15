/* modes.js — TWO MODES (plan 41): free entry vs signed-in, blended back into every scape.
 *   👁 GUEST  — free entry: look · hear · learn (move, voice, chat, read wishes, watch the wall,
 *               react, make a wish). Cannot BUILD the shared structure.
 *   🔧 MEMBER — signed in (a vps_token is present): the dev tools unlock.
 *
 * This is the UX capability layer — it shows the mode, gates the build tools, and nudges guests to
 * sign in. The AUTHORITATIVE boundary is the server's guest allow-list (plan 41 WS hardening); this
 * layer makes the two modes VISIBLE and friendly so a guest is welcomed to look/hear/learn, not
 * walled out. A crafted client can't be trusted — but the felt experience + the server gate together
 * are the real two-mode security.
 *
 *   var modes = Modes.mount({ toast, loginUrl });
 *   modes.mode            // 'guest' | 'member'
 *   modes.isMember()      // bool
 *   modes.can(action)     // guest: only look/hear/learn actions; member: everything
 *   modes.gateTools(container, ['node','seed',…])   // lock build buttons for guests + nudge
 *   modes.lockIds(['wt-portal-b'])                   // lock arbitrary build affordances by id
 *
 * Pure helpers modeFromToken / guestCan / isBuildTool are node-testable: `node modes.js`.
 */
(function (root) {
  'use strict';

  // signed-in iff a session token is present (same signal the scapes already use)
  function modeFromToken(token) { return token ? 'member' : 'guest'; }
  // what a GUEST may still do — the look/hear/learn + light-participation set
  var GUEST_ACTIONS = { look: 1, hear: 1, learn: 1, read: 1, listen: 1, move: 1, chat: 1, voice: 1, emote: 1, react: 1, travel: 1, wish: 1, view: 1 };
  function guestCan(action) { return !!GUEST_ACTIONS[action]; }
  function isBuildTool(t, set) { return !!(set && set[t]); }

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function (m) { try { console.log('[modes]', m); } catch (e) {} };
    var loginUrl = opts.loginUrl || '/';
    if (typeof document === 'undefined') return null;
    var token = null; try { token = localStorage.getItem('vps_token'); } catch (e) {}
    var mode = modeFromToken(token);

    // ── styles: the badge + the locked-tool look ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-mode{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483646;cursor:pointer;',
        'font:600 12px system-ui,sans-serif;padding:6px 13px;border-radius:999px;display:flex;align-items:center;gap:7px;',
        'box-shadow:0 4px 18px rgba(0,0,0,.45);user-select:none;transition:.12s;}',
      '#wt-mode.guest{background:linear-gradient(180deg,#1a2436,#0e1626);border:1px solid #3a4a63;color:#bcd6ee;}',
      '#wt-mode.member{background:linear-gradient(180deg,#123a2a,#0c2620);border:1px solid #3fb87e;color:#9effa0;}',
      '#wt-mode:hover{transform:translateX(-50%) translateY(1px);}',
      '#wt-mode .sub{opacity:.7;font-weight:400;}',
      '.wt-locked{opacity:.42 !important;filter:grayscale(.6);position:relative;}',
      '.wt-locked::after{content:"🔒";position:absolute;top:-6px;right:-4px;font-size:11px;filter:none;}'
    ].join('');
    document.head.appendChild(css);

    var badge = document.createElement('div'); badge.id = 'wt-mode'; badge.className = mode;
    badge.innerHTML = (mode === 'member')
      ? '🔧 Member <span class="sub">· dev tools on</span>'
      : '👁 Guest <span class="sub">· look · hear · learn</span>';
    document.body.appendChild(badge);
    function nudge() {
      if (mode === 'member') return;
      toast('🔑 free to look, hear & learn — sign in on the home page to unlock the dev tools');
      try { window.open(loginUrl, '_blank', 'noopener'); } catch (e) {}
    }
    badge.addEventListener('click', nudge);

    function can(action) { return mode === 'member' ? true : guestCan(action); }

    // lock the BUILD buttons in a tool bar for guests (look/hear/learn stay open); nudge on click
    function gateTools(container, buildList) {
      if (!container || mode === 'member') return;
      var set = {}; (buildList || []).forEach(function (t) { set[t] = 1; });
      Array.prototype.forEach.call(container.querySelectorAll('[data-t]'), function (b) {
        if (set[b.dataset.t]) { b.classList.add('wt-locked'); b.setAttribute('title', '🔒 sign in to build'); }
      });
      container.addEventListener('click', function (e) {
        var b = e.target.closest('[data-t]'); if (b && set[b.dataset.t]) { e.stopPropagation(); e.preventDefault(); nudge(); }
      }, true);   // capture: intercept before the scape's own handler
    }
    // lock arbitrary build affordances by element id (e.g. the portal-place button)
    function lockIds(ids) {
      if (mode === 'member') return;
      (ids || []).forEach(function (id) {
        var el = document.getElementById(id); if (!el) return;
        el.classList.add('wt-locked'); el.setAttribute('title', '🔒 sign in to build');
        el.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); nudge(); }, true);
      });
    }

    return { mode: mode, isMember: function () { return mode === 'member'; }, can: can, gateTools: gateTools, lockIds: lockIds, nudge: nudge, badge: badge };
  }

  var API = { mount: mount, modeFromToken: modeFromToken, guestCan: guestCan, isBuildTool: isBuildTool, GUEST_ACTIONS: GUEST_ACTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Modes = API;

  // ── self-test (node): `node modes.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(modeFromToken('abc'), 'member');
    assert.strictEqual(modeFromToken(''), 'guest');
    assert.strictEqual(modeFromToken(null), 'guest');
    assert.strictEqual(guestCan('look'), true);
    assert.strictEqual(guestCan('hear'), true);
    assert.strictEqual(guestCan('react'), true);
    assert.strictEqual(guestCan('wish'), true);       // guests may still make a wish (participation)
    assert.strictEqual(guestCan('build'), false);     // …but not build structure
    assert.strictEqual(guestCan('place'), false);
    assert.strictEqual(guestCan('drive'), false);     // never the terminal
    assert.strictEqual(isBuildTool('seed', { seed: 1 }), true);
    assert.strictEqual(isBuildTool('voice', { seed: 1 }), false);
    assert.strictEqual(mount({}), null);              // headless -> null
    console.log('modes self-test: 13/13 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);

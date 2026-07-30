/* avatar-passport.js — AV6b: your look follows your identity (bd dashboard_v3-34t).
 *
 * The main app stores the avatar in localStorage 'worldtree_avatar' (module-scoped avatarConfig). This
 * bridge signs it with your IdentiKey and syncs it to your PASSPORT (POST /api/passport → merged into
 * card.avatar server-side), and on a NEW device restores it back — so your look travels, not just lives
 * in one browser. Lib-only: it rides the localStorage contract + Identikey, touching no app.js internals.
 *
 * SAVE: polls localStorage; when the Studio changes the avatar, debounce → Identikey.sign → POST.
 * RESTORE: on boot, if THIS device has no local avatar yet, adopt the passport's (then one guarded
 *   reload so the freshly-restored look applies — app.js reads localStorage only at parse time).
 * Key + signing stay client-side (Identikey); the server only ever sees the public key + signature.
 *
 *   AvatarPassport.mount()  ->  { save, restore, get }   (idempotent, self-mounts)
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    root.AvatarPassport = { mount: function () { return null; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.AvatarPassport;
    return;
  }
  var LS = 'worldtree_avatar';
  function get() { try { return JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return null; } }
  function set(o) { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {} }
  function empty(c) { return !c || (!c.displayName && !c.bodyColor && !c.modelUrl && !c.outfit && !c.accessory); }

  // the passport only projects a card once the key has ANNOUNCED (server needs the identikey record).
  // Announce once (cached), so save/restore always have a card to write/read.
  var _announced = null;
  function ensureAnnounced() {
    if (!_announced && root.Identikey && root.Identikey.announce) _announced = root.Identikey.announce().catch(function () { return null; });
    return _announced || Promise.resolve(null);
  }

  async function save(config) {
    if (!root.Identikey || !root.Identikey.sign || !config) return false;
    try {
      await ensureAnnounced();
      var statement = JSON.stringify({ displayName: (config.displayName || '').trim() || undefined, avatar: config });
      var sig = await root.Identikey.sign(statement); if (!sig) return false;
      var r = await fetch('/api/passport', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sig) });
      var j = await r.json(); return !!(j && (j.success || j.ok));
    } catch (e) { return false; }
  }

  async function restore() {
    if (!root.Identikey || !root.Identikey.mine) return null;
    try {
      await ensureAnnounced();
      var me = await root.Identikey.mine(); if (!me || !me.name) return null;
      var r = await fetch('/api/passport/' + encodeURIComponent(me.name)); if (!r.ok) return { restored: false, name: me.name };
      var j = await r.json(); var card = j && (j.card || j); var av = card && card.avatar; var pf = (card && card.profile) || {};
      // personalization phase 1: a fresh device restores the 3D look (av) AND the rest of the
      // signed profile (role/bio/portrait/handle/hidden) — previously only `avatar` came back,
      // so role/portrait/hidden silently reset on every new device.
      var profileBack = {};
      if (pf.role) profileBack.role = pf.role;
      if (pf.bio) profileBack.bio = pf.bio;
      if (pf.portrait) profileBack.portrait = pf.portrait;
      if (pf.handle) profileBack.handle = pf.handle;
      if (typeof card.hidden === 'boolean') profileBack.hidden = card.hidden;
      var back = Object.assign({}, av && typeof av === 'object' ? av : {}, profileBack);
      if (Object.keys(back).length) {
        if (empty(get())) { set(Object.assign({}, get() || {}, back)); return { restored: true, name: me.name }; }
        return { restored: false, hasRemote: true, name: me.name };   // local edits win on this device; save syncs up
      }
      return { restored: false, name: me.name };
    } catch (e) { return null; }
  }

  var _last = null, _dt = null;
  function watch() {
    _last = JSON.stringify(get() || {});
    setInterval(function () {
      var cur = JSON.stringify(get() || {});
      if (cur !== _last) { _last = cur; if (_dt) clearTimeout(_dt); _dt = setTimeout(function () { var c = get(); if (c) save(c); }, 1500); }
    }, 3000);
  }

  function mount() {
    if (root.__avatarPassport) return root.__avatarPassport;
    var api = { save: save, restore: restore, get: get };
    root.__avatarPassport = api;
    // restore first (adopt the passport look on a fresh device), then start syncing up
    try {
      restore().then(function (res) {
        if (res && res.restored && !sessionStorage.getItem('ap_reloaded')) {
          try { sessionStorage.setItem('ap_reloaded', '1'); } catch (e) {}
          location.reload();   // one-time: app.js reads localStorage at parse time, so a reload applies the restored look
        }
      });
    } catch (e) {}
    watch();
    return api;
  }

  root.AvatarPassport = { mount: mount, save: save, restore: restore };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AvatarPassport;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 800); });
  else setTimeout(mount, 800);
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/avatar-passport.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  var AP = module.exports;
  assert.ok(AP && typeof AP.mount === 'function', 'exports.mount');
  assert.strictEqual(AP.mount(), null, 'headless (no document) → null, no throw');
  console.log('avatar-passport self-test: 2/2 OK');
}

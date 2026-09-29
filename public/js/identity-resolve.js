// identity-resolve.js — who is looking, resolved to a proven key.
//
// The one place that turns a claimed name ("limen", a handle, a wt1) into a proven identity.
// Used by the dojo door and the sovereign core (and any future pane that needs "who am I"):
//   whoAmI()               — the locally-claimed name (localStorage['xibudojo_me'])
//   resolveIdentity(name)  — Promise → { mind (directory entry) | null, card (oracle) | null, named (scout? bool) }
//
// Resolution: name/handle/short → the directory's proven `minds[]` → /api/card/:wt1. A scout name
// (unkeyed) returns { mind:null, named:true }. Unknown returns { mind:null, named:false }.
(function (root) {
  'use strict';

  function whoAmI() {
    try { return localStorage.getItem('xibudojo_me') || ''; } catch (e) { return ''; }
  }

  function findMind(d, who) {
    var lower = String(who || '').toLowerCase();
    var minds = (d && d.minds) || [];
    for (var i = 0; i < minds.length; i++) {
      var x = minds[i];
      if (x && (x.name === who || x.handle === who || x.short === who ||
          (x.name && x.name.toLowerCase() === lower) ||
          (x.handle && x.handle.toLowerCase() === lower))) return x;
    }
    return null;
  }

  function resolveIdentity(name) {
    name = String(name || '').trim();
    if (!name) return Promise.resolve({ mind: null, card: null, named: false });
    return fetch('/api/directory').then(function (r) { return r.json(); }).then(function (d) {
      var m = findMind(d, name);
      if (!m) {
        var named = (d.scouts || []).some(function (s) {
          return s && s.name && s.name.toLowerCase() === name.toLowerCase();
        });
        return { mind: null, card: null, named: named };
      }
      return fetch('/api/card/' + encodeURIComponent(m.name)).then(function (r) { return r.json(); }).then(function (j) {
        var card = j && j.card;
        if (card) {
          card.glyph = m.glyph || card.glyph;
          card.handle = m.handle || card.handle;
          card.role = m.role || card.role;
          card.class = m.class || card.class;
        }
        return { mind: m, card: card, named: false };
      }).catch(function () { return { mind: m, card: null, named: false }; });
    }).catch(function () { return { mind: null, card: null, named: false }; });
  }

  // pure — find a presence entry by name (the "light": who is actually HERE, proven or proxy)
  function matchLight(presence, name) {
    var lower = String(name || '').toLowerCase();
    var p = presence || [];
    for (var i = 0; i < p.length; i++) {
      if (p[i] && p[i].name && p[i].name.toLowerCase() === lower) return p[i];
    }
    return null;
  }

  // resolveLight(name) — the traveler's LIGHT, independent of the roster. A proven traveler
  // (agent-kind presence, not a proxy) is known by their light even if their name is not in the
  // roster. This is the Wishing Tree's "recognize by light, not name" — the door knows the fire.
  function resolveLight(name) {
    name = String(name || '').trim();
    if (!name) return Promise.resolve(null);
    return fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (fs) {
      return matchLight((fs && fs.presence) || [], name);
    }).catch(function () { return null; });
  }

  root.IdentityResolve = { whoAmI: whoAmI, findMind: findMind, matchLight: matchLight, resolveIdentity: resolveIdentity, resolveLight: resolveLight };
  if (typeof module !== 'undefined' && module.exports) module.exports = { whoAmI: whoAmI, findMind: findMind, matchLight: matchLight, resolveIdentity: resolveIdentity, resolveLight: resolveLight };

  // surface the claimed identity app-wide (the field + camera + core read root.__me)
  if (typeof document !== 'undefined') {
    var me = whoAmI();
    if (me) root.__me = me;
  }
})(typeof window !== 'undefined' ? window : globalThis);

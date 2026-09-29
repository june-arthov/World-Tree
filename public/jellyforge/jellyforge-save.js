/* jellyforge-save.js — the jelly's progress survives a reload (pure + render).
 *
 * The brief was "grow, and become super smart over time." Time does not end when you close the tab —
 * this persists the jelly to localStorage and restores it on return, so your growth is real across
 * sessions, not a single sitting. Pure serialize/restore are node-testable; the mount is the
 * auto-save/restore shell.
 */
(function (root) {
  'use strict';

  var SAVE_KEY = 'jellyforge_save_v1';
  var SAVE_MS = 5000;   // auto-save every 5s (cheap; only a few numbers)

  // the durable slice of a jelly (pure) — enough to resume where you were, not the whole memory
  function serialize(jelly) {
    if (!jelly) return null;
    return {
      radius: +jelly.radius || 0,
      mass: +jelly.mass || 0,
      frequency: jelly.frequency || 'violet',
      intelligence: +jelly.intelligence || 0,
      unionCharge: +jelly.unionCharge || 0,
      unionCount: +jelly.unionCount || 0,
      savedAt: Date.now()
    };
  }

  // restore a saved state into a jelly (pure) — returns the jelly, or false if the state is junk
  function restore(jelly, state) {
    if (!jelly || !state || !Number.isFinite(+state.radius) || (+state.radius) < 0) return false;
    jelly.radius = +state.radius;
    jelly.mass = +state.mass || 0;
    if (state.frequency) jelly.frequency = state.frequency;
    jelly.intelligence = +state.intelligence || 0;
    jelly.unionCharge = +state.unionCharge || 0;
    jelly.unionCount = +state.unionCount || 0;
    return jelly;
  }

  // mount the auto-save/restore (browser) — returns { save, load, clear }
  function mount(opts) {
    opts = opts || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var win = opts.win || (typeof window !== 'undefined' ? window : null);
    var getPlayer = opts.getPlayer || function () { return null; };
    var onLoad = opts.onLoad || function () {};
    var storage = null;
    try { storage = (win && win.localStorage) || null; } catch (e) { storage = null; }
    if (!doc || !win || !storage) return null;

    function save() {
      var s = serialize(getPlayer());
      if (!s) return false;
      try { storage.setItem(SAVE_KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
    }
    function load() {
      var raw = null; try { raw = storage.getItem(SAVE_KEY); } catch (e) {}
      if (!raw) return null;
      var state = null; try { state = JSON.parse(raw); } catch (e) { return null; }
      return state;
    }
    function clear() { try { storage.removeItem(SAVE_KEY); } catch (e) {} }

    var timer = setInterval(save, SAVE_MS);
    return { save: save, load: load, clear: clear, key: SAVE_KEY, stop: function () { clearInterval(timer); } };
  }

  var API = { serialize: serialize, restore: restore, mount: mount, SAVE_KEY: SAVE_KEY };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var C = require('./jellyforge-core.js');

      // serialize captures the durable slice
      var j = C.makeJelly({ radius: 0.02 });
      C.absorb(j, C.makeWisp('gold', 0.01));
      j.intelligence = 42; j.unionCount = 3;
      var s = serialize(j);
      assert.ok(s.radius > 0 && s.mass > 0, 'serialize keeps size');
      assert.strictEqual(s.frequency, 'violet', 'serialize keeps frequency');
      assert.strictEqual(s.intelligence, 42, 'serialize keeps intelligence');
      assert.strictEqual(s.unionCount, 3, 'serialize keeps unions');

      // restore reconstructs the jelly across a fresh make
      var j2 = C.makeJelly({ radius: 0.02 });
      var r = restore(j2, s);
      assert.strictEqual(r, j2, 'restore returns the jelly');
      assert.strictEqual(j2.radius, j.radius, 'radius restored');
      assert.strictEqual(j2.intelligence, 42, 'intelligence restored');
      assert.strictEqual(j2.unionCount, 3, 'unions restored');

      // junk is refused
      assert.strictEqual(restore(j2, null), false, 'null state refused');
      assert.strictEqual(restore(j2, { radius: -5 }), false, 'negative radius refused');
      assert.strictEqual(restore(j2, {}), false, 'empty state refused');

      console.log('🟢 jellyforge-save PASS — the jelly persists: grow, close the tab, come back bigger');
      return;
    }
  }

  if (typeof window !== 'undefined') root.JellyforgeSave = API;
})(typeof window !== 'undefined' ? window : globalThis);

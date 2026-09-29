/* dreamfield1-camera-rig.js — the single camera-owner registry (Phase 1 of
 * rnd/CAMERA-SYSTEM-RND.md).
 *
 * One camera, one owner per frame. Modules claim/release; the registry keeps an
 * owner stack and re-defines the two legacy flags (__onionCamOverride, __aboardXela)
 * as accessors backed by that stack — so every existing module keeps writing
 * `window.__aboardXela = true` unchanged, but the truth now lives in ONE place.
 *
 *   CameraRig.claim('aboard')     // push a named claim
 *   CameraRig.release('aboard')   // pop it
 *   CameraRig.owner()             // top of stack, 'follow' when empty
 *   CameraRig.stack()             // full stack, for the debug HUD
 *
 * Legacy flag routing:
 *   window.__onionCamOverride = v  ⇄  claim/release('camOverride')
 *   window.__aboardXela       = v  ⇄  claim/release('aboard')
 *
 * A build-tier HUD ("🎥 owner: …") shows who owns the camera at any moment — the
 * live answer to "why is my camera moving / not moving".
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-camera-rig.js`
 */
(function (root) {
  'use strict';

  var _stack = [];            // named claims, in acquisition order
  var _since = Date.now();

  function has(name) { return _stack.indexOf(name) >= 0; }
  function top() { return _stack.length ? _stack[_stack.length - 1] : 'follow'; }
  function stack() { return _stack.slice(); }

  function claim(name) {
    name = name || 'follow';
    if (name === 'follow') { _stack.length = 0; }   // 'follow' is the sentinel — clears all
    else if (_stack.indexOf(name) < 0) _stack.push(name);
    _since = Date.now();
    apply();
    return top();
  }
  function release(name) {
    name = name || 'follow';
    var i = _stack.indexOf(name);
    if (i >= 0) _stack.splice(i, 1);
    _since = Date.now();
    apply();
    return top();
  }

  function apply() {
    root.__camOwner = { name: top(), stack: _stack.slice(), since: _since };
  }

  // ── legacy flags as registry-backed accessors (single source of truth) ──
  try {
    Object.defineProperty(root, '__onionCamOverride', {
      configurable: true,
      get: function () { return has('camOverride'); },
      set: function (v) { if (v) claim('camOverride'); else release('camOverride'); }
    });
    Object.defineProperty(root, '__aboardXela', {
      configurable: true,
      get: function () { return has('aboard'); },
      set: function (v) { if (v) claim('aboard'); else release('aboard'); }
    });
  } catch (e) { /* property already frozen/defined elsewhere — degrade to plain bools */ }

  apply();

  var API = { claim: claim, release: release, owner: top, stack: stack, has: has, top: top };

  // ── debug HUD (build tier): the live owner + stack ──
  if (typeof document !== 'undefined') {
    var _el = null;
    function render() {
      if (!_el) return;
      var o = root.__camOwner || { name: 'follow', stack: [] };
      _el.innerHTML = '🎥 owner: <b style="color:#58e6ff">' + o.name + '</b>' +
        (o.stack && o.stack.length ? ' <span style="color:#445566">[' + o.stack.join(' › ') + ']</span>' : '');
    }
    function mountHud() {
      if (_el) return;
      _el = document.createElement('div');
      _el.id = 'df1-cam-owner';
      _el.className = 'hudl-panel';
      _el.setAttribute('data-tier', 'build');
      _el.style.cssText = 'position:fixed;left:10px;top:64px;z-index:46;background:rgba(6,10,18,.85);border:1px solid #24405c;border-radius:8px;padding:4px 8px;color:#7fa8c8;font:9px ui-monospace,monospace;pointer-events:none';
      document.body.appendChild(_el);
      setInterval(render, 250);
      render();
    }
    if (document.readyState === 'complete') mountHud();
    else root.addEventListener('load', mountHud);
  }

  root.CameraRig = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── node self-test ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    // start clean
    _stack.length = 0;
    assert.strictEqual(API.owner(), 'follow', 'empty stack → follow');
    assert.strictEqual(root.__aboardXela, false, 'aboard false initially');
    assert.strictEqual(root.__onionCamOverride, false, 'override false initially');

    root.__aboardXela = true;
    assert.strictEqual(root.__aboardXela, true, 'write routes to claim');
    assert.strictEqual(API.owner(), 'aboard', 'aboard owns after claim');

    root.__onionCamOverride = true;
    assert.strictEqual(API.owner(), 'camOverride', 'override tops the stack');
    assert.deepStrictEqual(API.stack(), ['aboard', 'camOverride'], 'stack is [aboard, camOverride]');

    root.__onionCamOverride = false;
    root.__aboardXela = false;
    assert.strictEqual(API.owner(), 'follow', 'release returns to follow');
    assert.deepStrictEqual(API.stack(), [], 'stack cleared');

    console.log('🟢 dreamfield1-camera-rig PASS — 8/8');
  }
})(typeof window !== 'undefined' ? window : globalThis);

/* df3-forge-game.js — Plan 22 P5: THE GAME — "how to make a game of making the most awesome game ever."
 *
 * The capstone that turns the Dreamforge-in-space from a place into a GAME. The forge is a
 * contested, portable prize: the pinkey (a Dream Seed, MP 10) is the thing you carry, and
 * planting it at the anchor is the win. This module is the objective layer — it tells the
 * traveler what to do, guides them to the ray, and celebrates the moment the forge materializes.
 *
 *   DF3ForgeGame.init({ getAnchor, getCamera, getPlanted, onPlant, toast })  -> { tick, dispose }
 *
 * GAME STATES:
 *   seek    — the forge is unplanted; find the ray, fly to the anchor
 *   near    — you're close; plant the pinkey (press P)
 *   planted — the forge lives here now; enter the pocket to build
 *
 * The objective HUD is a persistent, honest readout — it never invents a number, it only
 * reports real distance to the real anchor (same ethos as the Compass's UNFORGED state).
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var NEAR_KM = 4000;   // matches the plant radius

  function init(opts) {
    opts = opts || {};
    var getAnchor = opts.getAnchor || function() { return null; };
    var getCamera = opts.getCamera || function() { return null; };
    var getPlanted = opts.getPlanted || function() { return false; };
    var onPlant = opts.onPlant || function() {};
    var toast = opts.toast || function() {};

    // ── the objective HUD ──
    var hud = document.createElement('div');
    hud.id = 'df3-forge-game';
    hud.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:9;' +
      'background:rgba(6,10,18,.85);border:1px solid #ff8fb088;border-radius:999px;padding:8px 16px;' +
      'font:12px system-ui;color:#bfe9f5;backdrop-filter:blur(8px);pointer-events:none;user-select:none;' +
      'white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,.5)';
    document.body.appendChild(hud);

    var state = 'seek';
    var lastState = '';

    function fmtKm(u) { var km = u; return km >= 1e6 ? (km/1e6).toFixed(2)+'M km' : km >= 1000 ? (km/1000).toFixed(0)+'k km' : km.toFixed(0)+' km'; }

    function render() {
      var anchor = getAnchor(), cam = getCamera();
      var planted = getPlanted();

      if (planted) {
        state = 'planted';
        hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> the forge lives here — enter the pocket to build';
        hud.style.borderColor = '#ff8fb088';
      } else if (anchor && cam) {
        var d = cam.getWorldPosition(new T.Vector3()).distanceTo(anchor);
        if (d <= NEAR_KM) {
          state = 'near';
          hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> you\'re at the anchor — press <b style="color:#ffb3c8">P</b> to plant the pinkey';
          hud.style.borderColor = '#ff8fb0';
        } else {
          state = 'seek';
          hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> find the pink ray over Bali — the forge is <b style="color:#ffb3c8">' + fmtKm(d) + '</b> away';
          hud.style.borderColor = '#ff8fb088';
        }
      } else {
        state = 'seek';
        hud.innerHTML = '<span style="color:#ff8fb0">⚒️</span> find the pink ray over Bali — the forge awaits';
      }

      if (state !== lastState) {
        lastState = state;
        if (state === 'near') { try { toast('⚒️ you\'re at the anchor — press P to plant the pinkey'); } catch(e) {} }
      }
    }

    var raf = 0;
    (function loop() { raf = requestAnimationFrame(loop); try { render(); } catch(e) {} })();

    var api = {
      tick: render,
      getState: function() { return state; },
      dispose: function() { try { cancelAnimationFrame(raf); hud.remove(); } catch(e) {} }
    };
    root.__df3ForgeGame = api;
    return api;
  }

  root.DF3ForgeGame = { init: init, NEAR_KM: NEAR_KM };
})(window);

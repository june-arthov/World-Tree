/* touch.js — on-screen thumb controls for touch devices (mobile/tablet).
 * Auto-detects a touch device and mounts a cartoony virtual joystick (move) + fly
 * buttons (up/down) + boost. It DRIVES THE SCAPE'S EXISTING MOVEMENT KEYS (the same
 * keys map fly() already reads: w/a/s/d + space=up + c=down + shift=boost) — so every
 * scape gets mobile controls with one Touch.mount({keys}) and zero fly() changes.
 * Look is already handled by the canvas drag (one finger on the right). Default-on for
 * any new multiplayer VR scape. Pure mapping (stickToKeys) is node-tested.
 */
(function (root) {
  'use strict';

  // pure: normalized stick vector (nx,ny in -1..1, y down=+) -> which move keys are pressed
  function stickToKeys(nx, ny, dz){
    dz = dz == null ? 0.28 : dz;
    return {
      w: ny < -dz,   // push up = forward
      s: ny >  dz,   // pull down = back
      a: nx < -dz,   // left = strafe left
      d: nx >  dz    // right = strafe right
    };
  }
  function isTouch(caps){
    if (caps && typeof caps.touch === 'boolean') return caps.touch;
    // touch-capable AND coarse primary pointer — a touchscreen laptop (fine pointer) should NOT get the thumb pad
    return (typeof window !== 'undefined') && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)) && (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    if (!isTouch(opts.caps)) return null;          // desktop: no thumb pad
    var keys = opts.keys; if (!keys) return null;
    var toast = opts.toast || function(){};
    var UP = opts.up || ' ', DOWN = opts.down || 'c', BOOST = opts.boost || 'shift';

    var css = document.createElement('style');
    css.textContent = [
      '#wt-stick{position:fixed;left:24px;bottom:calc(28px + var(--dt-bar-h,0px));z-index:20;width:132px;height:132px;border-radius:50%;',
        'background:radial-gradient(circle at 50% 38%,rgba(111,216,255,.16),rgba(10,16,28,.55));',
        'border:3px solid rgba(111,216,255,.45);box-shadow:0 0 18px rgba(111,216,255,.25),inset 0 0 22px rgba(111,216,255,.12);',
        'touch-action:none;-webkit-user-select:none;user-select:none;}',
      '#wt-knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;',
        'background:radial-gradient(circle at 40% 35%,#bdefff,#3aa8e0 65%,#1c6fa0);border:2px solid #d8f5ff;',
        'box-shadow:0 4px 12px rgba(0,0,0,.5),0 0 14px rgba(111,216,255,.6);transition:transform .04s;pointer-events:none;}',
      '#wt-stick .wt-ar{position:absolute;color:rgba(207,233,255,.55);font-size:13px;font-weight:900;pointer-events:none;}',
      '#wt-stick .wt-up{top:5px;left:50%;transform:translateX(-50%);}#wt-stick .wt-dn{bottom:5px;left:50%;transform:translateX(-50%);}',
      '#wt-stick .wt-lf{left:6px;top:50%;transform:translateY(-50%);}#wt-stick .wt-rt{right:6px;top:50%;transform:translateY(-50%);}',
      '.wt-fly{position:fixed;right:22px;z-index:20;width:66px;height:66px;border-radius:50%;font-size:26px;font-weight:900;color:#eaf6ff;',
        'background:linear-gradient(#2a3344,#161c28);border:3px solid #4a586c;box-shadow:0 4px 0 #0b0f18,0 0 12px rgba(0,0,0,.4);',
        'display:flex;align-items:center;justify-content:center;touch-action:none;-webkit-user-select:none;user-select:none;}',
      '.wt-fly:active,.wt-fly.on{transform:translateY(3px);box-shadow:0 1px 0 #0b0f18;background:linear-gradient(#6fd8ff,#2b9fd0);color:#042634;}',
      '#wt-up{bottom:calc(196px + var(--dt-bar-h,0px));}#wt-dn{bottom:calc(124px + var(--dt-bar-h,0px));}',
      '#wt-boost{right:26px;bottom:calc(96px + var(--dt-bar-h,0px));width:54px;height:54px;font-size:20px;}'
    ].join('');
    document.head.appendChild(css);

    var stick = document.createElement('div'); stick.id = 'wt-stick';
    stick.innerHTML = '<span class="wt-ar wt-up">▲</span><span class="wt-ar wt-dn">▼</span><span class="wt-ar wt-lf">◀</span><span class="wt-ar wt-rt">▶</span><div id="wt-knob"></div>';
    var up = document.createElement('div'); up.className = 'wt-fly'; up.id = 'wt-up'; up.textContent = '▲';
    var dn = document.createElement('div'); dn.className = 'wt-fly'; dn.id = 'wt-dn'; dn.textContent = '▼';
    var boost = document.createElement('div'); boost.className = 'wt-fly'; boost.id = 'wt-boost'; boost.textContent = '🏃';
    [stick, up, dn, boost].forEach(function(el){ document.body.appendChild(el); });
    var knob = stick.querySelector('#wt-knob');

    // ── joystick → keys (tracks its own touch id so a second finger can still look) ──
    var activeId = null, R = 50, held = { w:false, s:false, a:false, d:false };
    function setMove(m){ ['w','s','a','d'].forEach(function(k){ if (m[k] !== held[k]){ keys[k] = m[k]; held[k] = m[k]; } }); }
    function clearMove(){ setMove({ w:false, s:false, a:false, d:false }); knob.style.transform = 'translate(0px,0px)'; }
    function center(){ var r = stick.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; }
    stick.addEventListener('touchstart', function(e){
      if (activeId !== null) return; var t = e.changedTouches[0]; activeId = t.identifier; move(t); e.preventDefault();
    }, { passive:false });
    function move(t){
      var c = center(), dx = t.clientX - c.x, dy = t.clientY - c.y, d = Math.hypot(dx, dy);
      if (d > R){ dx = dx / d * R; dy = dy / d * R; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      setMove(stickToKeys(dx / R, dy / R));
    }
    window.addEventListener('touchmove', function(e){
      if (activeId === null) return;
      for (var i = 0; i < e.changedTouches.length; i++){ if (e.changedTouches[i].identifier === activeId){ move(e.changedTouches[i]); e.preventDefault(); break; } }
    }, { passive:false });
    function end(e){ if (activeId === null) return; for (var i = 0; i < e.changedTouches.length; i++){ if (e.changedTouches[i].identifier === activeId){ activeId = null; clearMove(); break; } } }
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);

    // ── fly up/down (hold) ──
    function holdBtn(el, key){
      el.addEventListener('touchstart', function(e){ keys[key] = true; el.classList.add('on'); e.preventDefault(); }, { passive:false });
      function release(e){ keys[key] = false; el.classList.remove('on'); if (e) e.preventDefault(); }
      el.addEventListener('touchend', release); el.addEventListener('touchcancel', release);
    }
    holdBtn(up, UP); holdBtn(dn, DOWN);
    // ── boost (toggle) ──
    boost.addEventListener('touchstart', function(e){ var on = !keys[BOOST]; keys[BOOST] = on; boost.classList.toggle('on', on); e.preventDefault(); }, { passive:false });

    toast('📱 mobile controls on — left stick to move, ▲▼ to fly');
    function dispose(){ [stick, up, dn, boost].forEach(function(el){ if (el.parentNode) el.remove(); }); }
    return { dispose: dispose, stick: stick };
  }

  var API = { mount: mount, stickToKeys: stickToKeys, isTouch: isTouch };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Touch = API;

  // self-test (node): `node touch.js`
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var fwd = stickToKeys(0, -1); assert.ok(fwd.w && !fwd.s && !fwd.a && !fwd.d, 'push up = forward');
    var back = stickToKeys(0, 1); assert.ok(back.s && !back.w, 'pull down = back');
    var left = stickToKeys(-1, 0); assert.ok(left.a && !left.d, 'left = strafe left');
    var diag = stickToKeys(-1, -1); assert.ok(diag.w && diag.a, 'up-left = forward+left');
    var dead = stickToKeys(0.1, 0.1); assert.ok(!dead.w && !dead.s && !dead.a && !dead.d, 'deadzone = no move');
    console.log('touch self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);

/* dreamfield1-face.js — the face layer: webcam → head (the living skin on the skull).
 *
 * Wires lib/facecam.js (sovereign getUserMedia + client-side ML, consent-only)
 * into dreamfield1: mounts Facecam and maps its CanvasTexture onto a small face-plane at
 * the head, so the avatar's helmet wears your face. This is layer 4 of the head-craft
 * stack (rnd/HEAD-CRAFT-FUNDAMENTALS.md) — the one layer that was missing in dreamfield1.
 *
 * Camera is OFF by default; the face-plane is hidden until the player consents.
 *   face.start('med') → Promise<boolean>
 *   face.stop()
 *   face.toggle()    → Promise<boolean> (new state)
 *   face.step()      → refresh the texture — call from the central render loop
 *   face.texture()   → the live THREE.CanvasTexture (or null when off)
 *
 * A small 📷 toggle button is mounted bottom-right so the player can consent from the HUD.
 * The face-plane is parented to the head-rig's bodyRig (so it rides the head/avatar);
 * fallback is the scene. Position/size are configurable for visual tuning.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var T = root.THREE;
  var _scene = null, _facecam = null, _plane = null, _mat = null, _on = false;
  var _parent = null, _btn = null;
  var _opts = { size: 0.16, y: 0.13, z: 0.09 };

  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(m) + '</b>'; } catch (e) {} }

  function ensureFacecam() {
    if (_facecam || !root.Facecam) return _facecam;
    try { _facecam = root.Facecam.mount(T, { toast: toast, onStop: function () { _on = false; syncPlane(); syncButton(); } }); } catch (e) { _facecam = null; }
    return _facecam;
  }

  function resolveParent() {
    if (!_parent) {
      _parent = (root.__headRig && root.__headRig.getRig && root.__headRig.getRig() && root.__headRig.getRig().bodyRig) || _scene;
    }
    return _parent;
  }

  function ensurePlane() {
    if (_plane || !T) return;
    var parent = resolveParent();
    if (!parent) return;
    var geo = new T.PlaneGeometry(_opts.size, _opts.size * 0.75);
    _mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: T.DoubleSide, depthWrite: false });
    _plane = new T.Mesh(geo, _mat);
    _plane.name = 'xela-face';
    _plane.position.set(0, _opts.y, _opts.z);
    _plane.visible = false;
    parent.add(_plane);
  }

  function syncPlane() {
    if (!_plane) return;
    var tex = _facecam && _on ? _facecam.texture() : null;
    if (tex) { _mat.map = tex; _mat.needsUpdate = true; _plane.visible = true; }
    else { _mat.map = null; _plane.visible = false; }
  }

  function syncButton() {
    if (!_btn) return;
    _btn.textContent = _on ? '🔴' : '📷';
    _btn.title = 'face camera (' + (_on ? 'on' : 'off') + ')';
    _btn.style.color = _on ? '#ff8aa0' : '#7fd7c0';
  }

  function start(quality) {
    if (_on) return Promise.resolve(true);
    var fc = ensureFacecam();
    if (!fc) { toast('📷 facecam unavailable'); return Promise.resolve(false); }
    ensurePlane();
    return fc.start(quality || 'med').then(function (ok) {
      _on = !!ok;
      syncPlane();
      syncButton();
      if (ok) toast('📷 face live on the helmet');
      return ok;
    });
  }

  function stop() {
    _on = false;
    if (_facecam) { try { _facecam.stop(); } catch (e) {} }
    syncPlane();
    syncButton();
  }

  function toggle() {
    if (_on) { stop(); return Promise.resolve(false); }
    return start();
  }

  function step() {
    if (_facecam && _on) { try { _facecam.update(); } catch (e) {} }
  }

  function mountButton() {
    if (_btn) return;
    _btn = document.createElement('button');
    _btn.id = 'df1-face-btn';
    _btn.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:12;width:42px;height:42px;border-radius:50%;background:rgba(6,10,18,.85);border:1px solid #23405588;color:#7fd7c0;font-size:18px;cursor:pointer;backdrop-filter:blur(8px);transition:color .2s';
    _btn.addEventListener('click', function () {
      toggle().then(function (on) { if (_btn) _btn.style.color = on ? '#ff8aa0' : '#7fd7c0'; });
    });
    document.body.appendChild(_btn);
    syncButton();
  }

  function mount(opts) {
    opts = opts || {};
    T = opts.THREE || root.THREE;
    _scene = opts.scene || root.__earthRoot || root.__dfScene;
    if (opts.size) _opts.size = opts.size;
    if (opts.y !== undefined) _opts.y = opts.y;
    if (opts.z !== undefined) _opts.z = opts.z;
    // parent to the head-rig bodyRig when present, else the scene (resolved lazily)
    _parent = opts.parent || null;
    if (!T || !_scene) return null;
    ensurePlane();
    mountButton();   // 📷 HUD toggle (consent without console)
    root.__face = {
      start: start, stop: stop, toggle: toggle, step: step,
      texture: function () { return _facecam ? _facecam.texture() : null; },
      isOn: function () { return _on; }
    };
    return root.__face;
  }

  root.Dreamfield1Face = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);

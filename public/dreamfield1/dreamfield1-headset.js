/* dreamfield1-headset.js — the OpenXR headset layer (the "headset" fundamental).
 *
 * Consolidates the XR glue that was scattered across index.html into ONE module:
 *   - enables the renderer's XR shell
 *   - on sessionstart: grounds the dolly, mounts FlyMode (thumbstick locomotion),
 *     controller + hand indicators, and CLAIMS the camera as owner 'xr'
 *   - on sessionend: releases the camera
 *   - render(dt): draws the XR frame (composer is incompatible inside XR); returns
 *     true when it rendered so the caller skips the flat follow-cam path
 *
 * The headset pose is just another owner of the SAME camera — no second camera, no
 * fork. It plays by the same rule as every other owner: claim/release via CameraRig.
 *
 * Mount: Dreamfield1Headset.mount({ renderer, camera, scene, dolly, THREE })
 */
(function (root) {
  'use strict';

  var T, _renderer, _camera, _scene, _dolly;

  function onSessionStart() {
    // ground the dolly at the headset's current pose, offset down to floor height
    try {
      _camera.getWorldPosition(_dolly.position);
      _dolly.position.y -= 1.6;
    } catch (e) {}
    // thumbstick locomotion — the same FlyMode the Forge uses
    try {
      if (root.FlyMode && !root.__dfFlyMode) {
        root.__dfFlyMode = FlyMode.mount(T, { renderer: _renderer, camera: _camera, dolly: _dolly });
      }
    } catch (e) {}
    // VR controller indicators (Plan 19 P1)
    try {
      if (root.ControllerIndicators && !root.__dfCtrlI) {
        root.__dfCtrlI = ControllerIndicators.mount(T, { renderer: _renderer, toast: function () {} });
      }
    } catch (e) {}
    // VR hand indicators
    try {
      if (root.HandIndicators && !root.__dfHandI) {
        var hi = root.__handinput || null;
        root.__dfHandI = HandIndicators.mount(T, { renderer: _renderer, handinput: hi, camera: function () { return _camera; } });
      }
    } catch (e) {}
    // the headset owns the camera while presenting
    if (root.CameraRig) root.CameraRig.claim('xr');
  }

  function onSessionEnd() {
    if (root.CameraRig) root.CameraRig.release('xr');
  }

  var api = {
    mount: function (opts) {
      opts = opts || {};
      T = opts.THREE || root.THREE;
      _renderer = opts.renderer;
      _camera = opts.camera;
      _scene = opts.scene;
      _dolly = opts.dolly;
      if (!_renderer || !_camera || !_scene || !_dolly) return null;
      if (_renderer.xr) {
        _renderer.xr.enabled = true;
        _renderer.xr.addEventListener('sessionstart', onSessionStart);
        _renderer.xr.addEventListener('sessionend', onSessionEnd);
      }
      root.__headset = api;
      return api;
    },
    isPresenting: function () { return !!(_renderer && _renderer.xr && _renderer.xr.isPresenting); },
    // Draw the XR frame. Returns true when it rendered, so the caller skips the flat path.
    render: function (dt) {
      if (!_renderer || !_renderer.xr || !_renderer.xr.isPresenting) return false;
      if (root.__dfFlyMode) { try { root.__dfFlyMode.update(dt); } catch (e) {} }
      _renderer.render(_scene, _camera);   // composer is incompatible inside an XR session
      return true;
    }
  };

  root.Dreamfield1Headset = { mount: api.mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: api.mount };
})(typeof window !== 'undefined' ? window : globalThis);

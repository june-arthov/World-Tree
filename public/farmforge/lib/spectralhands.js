/* spectralhands.js v2 — the power blue spectral hand for WebXR, in BOTH input modes.
 * v1 only dressed hand-TRACKING joints (renderer.xr.getHand(i)), so controller users saw nothing
 * but the bare ray. v2 always shows blue hands:
 *   • hand-tracking → a glowing blue sphere on every one of the ~25 joints (a living spectral hand).
 *   • controllers   → a blue spectral "glove" (palm + 5 fingertips + wrist) riding each controller.
 * It detects the live mode each frame, shows the right hands, hides the other, and announces the
 * switch ("🖐 hand-tracking" / "🎮 controllers") so a dreamer always knows their hands are on (the
 * Percy-perception layer). Mount once; call update() each frame.
 *   SpectralHands.mount(THREE, { renderer, parent, toast }) -> { update(), hands, mode() }
 *     parent = the dolly/rig the controllers are added to (so hands move with the player)
 * Pure helper modeFromSources(inputSources) is node-testable: `node spectralhands.js`.
 */
(function (root) {
  'use strict';
  var BLUE = 0x6fd8ff, TIP = 0xbdefff;
  var TIPS = { 'thumb-tip':1,'index-finger-tip':1,'middle-finger-tip':1,'ring-finger-tip':1,'pinky-finger-tip':1 };

  // pure: which input mode is live, from the session's inputSources + GestureBus
  // x10 (Barehands): 'webcam' is a fourth mode — webcam hand-tracking runs without WebXR,
  // so modeFromSources checks GestureBus.source first (highest priority, no headset needed).
  function modeFromSources(sources){
    if (root.GestureBus && root.GestureBus.source === root.GestureBus.SOURCES.WEBCAM) return 'webcam';
    if (!sources || !sources.length) return 'none';
    var hand = false, ctrl = false;
    for (var i = 0; i < sources.length; i++){ var s = sources[i];
      if (s && s.hand) hand = true;
      else if (s && (s.gamepad || s.targetRayMode === 'tracked-pointer')) ctrl = true;
    }
    return hand ? 'hand' : (ctrl ? 'controller' : 'none');
  }

  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE) return null;
    var renderer = opts.renderer, parent = opts.parent;
    var toast = opts.toast || function(){};
    if (!renderer || !renderer.xr || !parent) return null;

    var jgeo = new THREE.SphereGeometry(0.009, 8, 8);
    var jmat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    var tmat = new THREE.MeshBasicMaterial({ color: TIP, transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false });
    var gmat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });

    // hand-tracking hands
    var hands = [];
    for (var i = 0; i < 2; i++){ var h = renderer.xr.getHand(i); parent.add(h); hands.push(h); }

    // controller "gloves" — a spectral hand shape riding each controller
    function buildGlove(){
      var g = new THREE.Group();
      var palm = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), gmat); g.add(palm);
      var wrist = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), gmat); wrist.position.set(0, -0.01, 0.045); g.add(wrist);
      var tips = [[-0.022,0.012,-0.05],[-0.008,0.022,-0.07],[0.006,0.024,-0.075],[0.02,0.018,-0.07],[0.032,0.004,-0.05]];
      for (var t = 0; t < tips.length; t++){ var s = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), tmat); s.position.set(tips[t][0], tips[t][1], tips[t][2]); g.add(s); }
      return g;
    }
    var gloves = [];
    for (var c = 0; c < 2; c++){ var ctrl = renderer.xr.getController(c); var gl = buildGlove(); gl.visible = false; ctrl.add(gl); gloves.push(gl); }

    function dress(hand){
      var j = hand.joints; if (!j) return;
      for (var name in j){ var node = j[name];
        if (node && !node._spectral){ var isTip = !!TIPS[name]; var s = new THREE.Mesh(jgeo, isTip ? tmat : jmat); if (isTip) s.scale.setScalar(1.6); node.add(s); node._spectral = s; }
      }
    }

    var lastMode = null;
    function mode(){ var s = renderer.xr.getSession && renderer.xr.getSession(); return modeFromSources(s && s.inputSources); }
    function update(){
      if (!renderer.xr.isPresenting) return;
      var m = mode();
      if (m !== lastMode){ lastMode = m;
        if (m === 'hand') toast('🖐 hand-tracking — spectral hands on');
        else if (m === 'controller') toast('🎮 controllers — blue gloves on');
        else if (m === 'webcam') toast('📷 webcam hand-tracking — barehands on');
      }
      var handMode = (m === 'hand');
      var showGloves = !handMode && (m !== 'none') && (m !== 'webcam');
      for (var i = 0; i < hands.length; i++) dress(hands[i]);        // joints only populate in hand mode
      for (var g = 0; g < gloves.length; g++) gloves[g].visible = showGloves;
    }
    return { update: update, hands: hands, gloves: gloves, mode: mode };
  }

  var API = { mount: mount, modeFromSources: modeFromSources };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SpectralHands = API;

  // ── self-test (node): `node spectralhands.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(modeFromSources([{hand:{}}]), 'hand');
    assert.strictEqual(modeFromSources([{gamepad:{}}]), 'controller');
    assert.strictEqual(modeFromSources([{targetRayMode:'tracked-pointer'}]), 'controller');
    assert.strictEqual(modeFromSources([{hand:{}},{gamepad:{}}]), 'hand');   // hand wins if present
    assert.strictEqual(modeFromSources([]), 'none');
    assert.strictEqual(modeFromSources(null), 'none');
    // webcam mode: GestureBus.source = WEBCAM takes priority over XR sources
    var gb = { GestureBus: { source: 'webcam', SOURCES: { WEBCAM: 'webcam', NONE: 'none' } } };
    var savedGlobal = typeof globalThis !== 'undefined' ? globalThis.GestureBus : undefined;
    if (typeof globalThis !== 'undefined') globalThis.GestureBus = gb.GestureBus;
    assert.strictEqual(modeFromSources([{hand:{}}]), 'webcam', 'webcam beats hand-tracking');
    assert.strictEqual(modeFromSources([]), 'webcam', 'webcam with no XR sources');
    if (typeof globalThis !== 'undefined') { if (savedGlobal) globalThis.GestureBus = savedGlobal; else delete globalThis.GestureBus; }
    assert.strictEqual(modeFromSources([{hand:{}}]), 'hand', 'hand wins again after GestureBus cleared');
    console.log('spectralhands self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);

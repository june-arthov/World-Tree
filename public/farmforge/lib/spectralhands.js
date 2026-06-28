/* spectralhands.js — the power blue spectral hand for WebXR hand-tracking.
 * When a headset reports hand-tracking, renderer.xr.getHand(i) exposes ~25 joint Object3Ds
 * that three keeps positioned each frame. We ride them: attach a glowing blue sphere to every
 * joint (and bright fingertips) — a living spectral hand. Controllers (no joints) just render
 * the scape's own ray, so this is purely additive. Mount once; call update() each frame.
 *   SpectralHands.mount(THREE, { renderer, parent }) -> { update(), hands }
 *     parent = the dolly/rig the controllers are added to (so hands move with the player)
 */
(function (root) {
  'use strict';
  var BLUE = 0x6fd8ff, TIP = 0xbdefff;
  var TIPS = { 'thumb-tip':1,'index-finger-tip':1,'middle-finger-tip':1,'ring-finger-tip':1,'pinky-finger-tip':1 };

  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE) return null;
    var renderer = opts.renderer, parent = opts.parent;
    if (!renderer || !renderer.xr || !parent) return null;

    var jgeo = new THREE.SphereGeometry(0.009, 8, 8);
    var jmat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    var tmat = new THREE.MeshBasicMaterial({ color: TIP, transparent: true, opacity: 1.0, blending: THREE.AdditiveBlending, depthWrite: false });

    var hands = [];
    for (var i = 0; i < 2; i++){ var h = renderer.xr.getHand(i); parent.add(h); hands.push(h); }

    // attach a spectral sphere to each joint as three reveals them (hand-tracking only)
    function dress(hand){
      var j = hand.joints; if (!j) return;
      for (var name in j){ var node = j[name];
        if (node && !node._spectral){
          var isTip = !!TIPS[name];
          var s = new THREE.Mesh(jgeo, isTip ? tmat : jmat);
          if (isTip) s.scale.setScalar(1.6);
          node.add(s); node._spectral = s;
        }
      }
    }
    function update(){
      if (!renderer.xr.isPresenting) return;
      for (var i = 0; i < hands.length; i++) dress(hands[i]);
    }
    return { update: update, hands: hands };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SpectralHands = API;
})(typeof window !== 'undefined' ? window : globalThis);

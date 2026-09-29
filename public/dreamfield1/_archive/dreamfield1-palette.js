/* dreamfield1-palette.js — Plan 18 Phase 8: shared material palette for low/mid-tier devices.
 * Reusing a small pool of materials reduces draw-call churn and memory pressure.
 * Depends on THREE.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof THREE === 'undefined') {
    root.Dreamfield1Palette = { get: function () { return null; } };
    return;
  }

  var _palette = null;

  function build() {
    return {
      wire: new THREE.MeshBasicMaterial({ color: 0x58e6ff, wireframe: true, transparent: true, opacity: 0.12 }),
      hull: new THREE.MeshStandardMaterial({ color: 0xf2eae0, metalness: 0.35, roughness: 0.35 }),
      dome: new THREE.MeshStandardMaterial({ color: 0xaee6ff, transparent: true, opacity: 0.5, emissive: 0x58e6ff, emissiveIntensity: 0.7 }),
      engine: new THREE.MeshBasicMaterial({ color: 0xbc8cff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }),
      halo: new THREE.MeshBasicMaterial({ color: 0xffd77e, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }),
      marker: new THREE.MeshBasicMaterial({ color: 0x7aa0ff }),
      markerGlow: new THREE.MeshBasicMaterial({ color: 0x9ec2ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
      star: new THREE.MeshBasicMaterial({ color: 0xffffff })
    };
  }

  root.Dreamfield1Palette = {
    get: function () { return _palette || (_palette = build()); },
    reset: function () { _palette = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

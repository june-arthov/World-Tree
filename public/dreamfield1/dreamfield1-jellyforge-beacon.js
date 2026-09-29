/* dreamfield1-jellyforge-beacon.js — the Jellyforge seed world as a place in the field (pure + render).
 *
 * Jellyforge is not a link in a badge; it is a SEED WORLD you can fly to and enter. A glowing round
 * dreamball drifts in a low orbit near Earth; fly close and it offers "enter the plasmatic amoeba" —
 * which plays the seed beat and carries you to /jellyforge/. The pure part (spec + proximity) is
 * testable; the render part (mesh + prompt + tick) is the browser half.
 */
(function (root) {
  'use strict';

  // the seed world's spec (pure) — a low "seed" orbit, reached by flying close
  function spec(opts) {
    opts = opts || {};
    return {
      name: 'Jellyforge',
      glyph: '🪼',
      href: '/jellyforge/',
      beat: 'jellyforge',
      altUnits: opts.altUnits != null ? +opts.altUnits : 12,     // 12 field-units above the surface (a low seed orbit)
      radiusUnits: opts.radiusUnits != null ? +opts.radiusUnits : 2.2,  // the beacon's visual radius
      reachUnits: opts.reachUnits != null ? +opts.reachUnits : 7       // how close you must fly to be offered entry
    };
  }

  // proximity: are you close enough to be offered entry? (pure)
  function isNear(distUnits, reachUnits) { return distUnits <= reachUnits; }

  function mount(opts) {
    opts = opts || {};
    var T = opts.THREE, scene = opts.scene, camera = opts.camera;
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var onEnter = opts.onEnter || null;
    if (!T || !scene || !camera || !doc) return null;
    var sp = spec(opts);
    var earthCenter = opts.earthCenter || function () { return new T.Vector3(0, 0, 0); };

    // the beacon: a glowing violet seed + a golden ring (a dreamball in miniature)
    var group = new T.Group();
    var ball = new T.Mesh(new T.SphereGeometry(sp.radiusUnits, 32, 32),
      new T.MeshBasicMaterial({ color: 0x9b59b6, transparent: true, opacity: 0.9 }));
    group.add(ball);
    var ring = new T.Mesh(new T.TorusGeometry(sp.radiusUnits * 1.55, sp.radiusUnits * 0.12, 16, 48),
      new T.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.75 }));
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    var halo = new T.Mesh(new T.SphereGeometry(sp.radiusUnits * 2.6, 24, 24),
      new T.MeshBasicMaterial({ color: 0x9b59b6, transparent: true, opacity: 0.14, depthWrite: false }));
    group.add(halo);
    // seed orbit: Earth center (0,0,0) + (R=100 + altUnits) along +Z
    group.position.set(0, 0, 100 + sp.altUnits);
    scene.add(group);

    // the entry prompt — appears when you fly close
    var prompt = doc.createElement('div');
    prompt.id = 'df1-jellyforge-beacon';
    prompt.setAttribute('data-tier-keep', '1');
    prompt.style.cssText = 'position:fixed;bottom:120px;left:50%;transform:translateX(-50%);z-index:52;display:none;' +
      'background:rgba(13,26,42,.92);border:1px solid #9b59b6;border-radius:14px;padding:10px 16px;' +
      'color:#bfe9f5;font:12px ui-monospace,monospace;pointer-events:auto;box-shadow:0 8px 32px rgba(155,89,182,.3)';
    prompt.innerHTML = '<div style="display:flex;align-items:center;gap:10px">' +
      '<span style="font-size:22px">🪼</span>' +
      '<span><b style="color:#ffd700">Jellyforge</b> — the plasmatic amoeba<br><span style="font-size:10px;color:#8ab4d8">a seed world to train in</span></span>' +
      '<button id="df1-jellyforge-enter" style="margin-left:6px;padding:8px 14px;border:1px solid #9b59b6;border-radius:9px;background:rgba(155,89,182,.15);color:#d9b3ff;cursor:pointer;font:700 12px ui-monospace,monospace">enter</button></div>';
    doc.body.appendChild(prompt);
    var enterBtn = prompt.querySelector('#df1-jellyforge-enter');
    enterBtn.addEventListener('click', function () {
      try {
        if (onEnter) onEnter(sp);
        else if (root.__df1Cinema) root.__df1Cinema.play(sp.beat);
        setTimeout(function () { try { location.href = sp.href; } catch (e) {} }, 700);
      } catch (e) { try { location.href = sp.href; } catch (e2) {} }
    });

    function tick() {
      try {
        var cp = new T.Vector3(); camera.getWorldPosition(cp);
        var ec = earthCenter();
        var altUnits = cp.distanceTo(ec) - 100;               // altitude above surface, in field units
        var off = Math.abs(altUnits - sp.altUnits);           // how far from the seed's orbit band
        prompt.style.display = isNear(off, sp.reachUnits) ? 'block' : 'none';
        ring.rotation.z += 0.012;                              // the seed slowly turns
        halo.scale.setScalar(1 + Math.sin(Date.now() * 0.002) * 0.06);
      } catch (e) {}
    }

    return { tick: tick, spec: sp, group: group, prompt: prompt };
  }

  var API = { spec: spec, isNear: isNear, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var s = spec();
      assert.strictEqual(s.name, 'Jellyforge');
      assert.strictEqual(s.href, '/jellyforge/');
      assert.strictEqual(s.beat, 'jellyforge');
      assert.ok(s.altUnits > 0 && s.radiusUnits > 0 && s.reachUnits > 0, 'the seed has a place and a reach');
      assert.strictEqual(isNear(5, 7), true, 'within reach is offered entry');
      assert.strictEqual(isNear(20, 7), false, 'too far is not offered');
      console.log('🟢 dreamfield1-jellyforge-beacon PASS — the seed world: a place to fly to, a beat, and an entry');
      return;
    }
  }

  if (typeof window !== 'undefined') root.Dreamfield1JellyforgeBeacon = API;
})(typeof window !== 'undefined' ? window : globalThis);

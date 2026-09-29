/* field-trinocular.js — THE COCKPIT'S THIRD AND FIRST EYES.

   Master's ask (2026-08-09): "give urself a cockpit camera, trinocular is best, and there we can
   interact." This is that camera, and the choice of what the three eyes SEE is the whole design.

   WHY THREE EYES SHOW THREE SCALES, not three angles.
   A trinocular microscope has two eyepieces and a third port — the third one exists so somebody ELSE
   can see what you are looking at. That is the useful meaning here. This repo's long-running claim is
   that "space scale is the language of the universe" (rnd/WORLDSCALE.md, field-lexicon.js), and the
   honest trouble with a single camera is that it shows you ONE rung of the ladder and hides the fact
   that a ladder exists. So:

       ◂ IN     one rung finer than where you are   — the detail you are inside of
       ● HERE   your actual view, framed              — where the camera really is
       OUT ▸    one rung coarser                      — the context you are lost in

   You are always somewhere on `field-lexicon.js`'s derived ladder (forge · observer · local · body ·
   system · galaxy). The trinocular makes that position VISIBLE instead of implied — which is the same
   principle as the Compass's provenance marks: the thing the system already knows should be on screen,
   not inferred.

   NOT A PANEL. There are already 31 floating panels on this page covering 84% of the viewport
   (measured by tools/uxcheck.mjs), so adding a 32nd would be indefensible. These are scissored
   viewports drawn INTO the existing canvas — zero DOM, zero panel count, and they cannot leak onto
   another page because they only exist while this canvas renders.

   COST, MEASURED — NOT ESTIMATED. Each eye is another render of the same scene, so the eyes are drawn
   SMALL and ROUND-ROBIN: one eye per frame, making the amortised cost +1 scene render per frame rather
   than +3. What that actually costs, from three.js's own counters on this box:

       draw calls / sample     OFF ~1-8        ON ~40
       frames in 4 s           OFF 30          ON 32

   So an eye is a full extra scene pass (~40 draw calls) — noticeably more than the composited main
   pass, which is cheap in call count. My first estimate of "+1 render, therefore small" was true in
   renders and misleading in work, which is why the number is written down here instead.

   AND WHAT THAT MEASUREMENT CANNOT TELL YOU: this box renders at ~7.5 fps in software (2 cores, no
   GPU). The frame count did not drop, but that is not evidence it is free on real hardware — a
   software renderer this slow hides costs a real GPU would show. The honest claim is: it is one extra
   scene pass per frame, and nobody has yet measured it on a machine that could feel it.

   That is why it is OFF by default and opt-in from the Helm's SCALE face. A feature that silently
   costs someone their frame rate is not a gift.

   Node self-test: `node public/dreamfield1/field-trinocular.js` */
(function (root) {
  'use strict';

  // The three eyes, in the order they are drawn on screen (left to right).
  var EYES = [
    { key: 'in',   label: '◂ IN',   step: -1 },
    { key: 'here', label: '● HERE', step: 0 },
    { key: 'out',  label: 'OUT ▸',  step: +1 }
  ];

  var PANE_W = 168, PANE_H = 104, GAP = 8, MARGIN = 14;

  // How far the camera pulls back for a given rung step. Derived from the lexicon's own ladder rather
  // than picked: one step out is the ratio between adjacent rungs, clamped so a 6-order-of-magnitude
  // jump (observer → local is ~15x, system → galaxy is ~600,000x) still yields a readable frame.
  function distanceFor(baseDist, step, rungs, idx, kmPerUnit) {
    if (!step) return baseDist;
    var j = Math.max(0, Math.min(rungs.length - 1, idx + step));
    if (j === idx) return baseDist * (step > 0 ? 4 : 0.25);   // already at the end of the ladder
    var ratio = kmPerUnit(rungs[j]) / kmPerUnit(rungs[idx]);
    // A raw ratio of 600,000 puts the Earth under a pixel. Compress it: the eye is for ORIENTATION,
    // and an eye showing nothing orients nobody.
    // LOGARITHMIC, not a fractional power. My first attempt was ratio^0.35 and the self-test caught it
    // at 240x for system→galaxy — still far past the point where the subject vanishes. The rungs span
    // ~5e4 to ~6e5 in ratio, so only a log flattens them into one readable band: every step out now
    // lands between ~3x and ~14x, whatever part of the ladder you are standing on.
    var soft = 1 + Math.log10(Math.abs(ratio)) * 2.2;
    return step > 0 ? baseDist * Math.max(2.2, soft) : baseDist / Math.max(2.2, soft);
  }

  // Which rung a camera distance sits on, and the neighbours either side.
  function framing(distUnits) {
    var L = root.FieldLexicon;
    if (!L) return null;
    var km = distUnits * L.kmPerUnit('observer');
    var rung = L.rungFor(km);
    var idx = L.RUNGS.indexOf(rung);
    if (idx < 0) idx = 0;
    return {
      km: km, rung: rung, index: idx,
      inward: L.RUNGS[Math.max(0, idx - 1)],
      outward: L.RUNGS[Math.min(L.RUNGS.length - 1, idx + 1)],
      spoken: L.speak(km)
    };
  }

  var API = { EYES: EYES, PANE_W: PANE_W, PANE_H: PANE_H, distanceFor: distanceFor, framing: framing,
    enabled: false };

  // ── the browser half ────────────────────────────────────────────────────────────────────────────
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    var eyeCam = null, rr = 0, wired = false, lastFrame = null;

    // The page declares `ren`, `scene`, `cam` with let/const at the top level of a classic script.
    // Those live in the GLOBAL LEXICAL scope and are NOT properties of window — so `root.ren` is
    // undefined and `window.ren` never appears. They must be read as bare identifiers, which is what
    // field-crew.js's header says in as many words ("reaches the page's global lexical bindings") and
    // which I ignored on the first pass. The live probe caught it: wired=false, three eyes rendering
    // nothing while the labels sat there looking correct.
    // Each guard is `typeof x !== 'undefined' && x` — never typeof alone, because typeof null is
    // 'object' and these engine globals are null until the scene loads (CLAUDE.md, the #1 bug here).
    function scene3() { try { return (window.__earthRoot || (typeof scene !== 'undefined' && scene)) || null; } catch (e) { return null; } }
    function renderer() { try { return (typeof ren !== 'undefined' && ren) ? ren : null; } catch (e) { return null; } }
    function mainCam() { try { return (typeof cam !== 'undefined' && cam) ? cam : null; } catch (e) { return null; } }
    function three() { try { return (typeof THREE !== 'undefined' && THREE) ? THREE : null; } catch (e) { return null; } }
    function pageLoop() { try { return (typeof loop === 'function') ? loop : null; } catch (e) { return null; } }

    function draw() {
      if (!API.enabled) return;
      var ren = renderer(), sc = scene3(), c = mainCam(), T3 = three();
      if (!ren || !sc || !c || !T3) return;                       // engine globals are null until load

      if (!eyeCam) eyeCam = new T3.PerspectiveCamera(c.fov, PANE_W / PANE_H, c.near, c.far);

      var L = root.FieldLexicon;
      var base = c.position.length();
      var f = L ? framing(base) : null;
      if (!f) return;
      lastFrame = f;

      // ROUND-ROBIN: one eye per frame. Three eyes at 60fps would be three extra scene renders every
      // frame; this makes it one, and the panes update at 20fps each, which is plenty for orientation.
      var i = (rr++) % EYES.length;
      var eye = EYES[i];
      var d = distanceFor(base, eye.step, L.RUNGS, f.index, L.kmPerUnit);

      // Same look direction as the pilot's eye — these are the SAME view at different remove, which is
      // the point. A different angle would make them three cameras; the same angle makes them a ladder.
      var dir = c.position.clone().normalize();
      eyeCam.position.copy(dir.multiplyScalar(d));
      eyeCam.up.copy(c.up);
      eyeCam.lookAt(0, 0, 0);
      eyeCam.aspect = PANE_W / PANE_H;
      eyeCam.updateProjectionMatrix();

      var dpr = ren.getPixelRatio ? ren.getPixelRatio() : 1;
      var x = MARGIN + i * (PANE_W + GAP);
      var y = MARGIN;                                            // bottom-left origin in GL coords
      var prevAuto = ren.autoClear;
      ren.autoClear = false;
      ren.setScissorTest(true);
      ren.setViewport(x * dpr, y * dpr, PANE_W * dpr, PANE_H * dpr);
      ren.setScissor(x * dpr, y * dpr, PANE_W * dpr, PANE_H * dpr);
      try { ren.render(sc, eyeCam); } catch (e) { API.enabled = false; }   // never wedge the main loop
      ren.setScissorTest(false);
      ren.setViewport(0, 0, ren.domElement.width, ren.domElement.height);
      ren.autoClear = prevAuto;
    }

    // Labels are DOM, not canvas — one absolutely-positioned strip, so the text stays crisp and
    // selectable and does not cost a texture upload. It is a single element, not three panels.
    function labels() {
      var el = document.getElementById('df1-tri');
      if (!el) {
        el = document.createElement('div');
        el.id = 'df1-tri';
        el.style.cssText = 'position:fixed;left:' + MARGIN + 'px;bottom:' + (MARGIN + PANE_H + 2)
          + 'px;z-index:6;display:flex;gap:' + GAP + 'px;pointer-events:none;font:9px ui-monospace,'
          + 'monospace;letter-spacing:.08em;color:#58e6ff;text-shadow:0 1px 3px #000';
        document.body.appendChild(el);
      }
      if (!API.enabled) { el.style.display = 'none'; return; }
      el.style.display = 'flex';
      var f = lastFrame;
      el.innerHTML = EYES.map(function (e) {
        var name = !f ? '' : e.step < 0 ? f.inward : e.step > 0 ? f.outward : f.rung;
        return '<div style="width:' + PANE_W + 'px">' + e.label
          + ' <span style="color:#8ab4d8">' + name + '</span></div>';
      }).join('');
    }

    API.toggle = function (on) {
      API.enabled = (on === undefined) ? !API.enabled : !!on;
      if (API.enabled) wire();
      labels();
      return API.enabled;
    };
    API.status = function () {
      return { enabled: API.enabled, wired: wired, frame: lastFrame,
        rung: lastFrame ? lastFrame.rung : null };
    };

    // Additive wiring, the field-crew.js pattern: wrap the page's own loop rather than edit it.
    function wire() {
      if (wired) return;
      var ren = renderer(), base = pageLoop();
      if (!ren || !base) return;                                  // page not up yet — try again later
      ren.setAnimationLoop(function () { base(); draw(); });
      wired = true;
    }

    // The page builds its renderer inside a script that runs before this one only sometimes, so poll
    // briefly rather than assume. Gives up after 20s instead of spinning forever.
    var tries = 0;
    var iv = setInterval(function () {
      if (wired || ++tries > 40) { clearInterval(iv); return; }
      if (API.enabled) wire();
    }, 500);

    setInterval(function () { if (API.enabled) labels(); }, 500);
    root.FieldTrinocular = API;
  }

  // ── node self-test ──────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var L = require('./field-lexicon.js');

      assert.strictEqual(EYES.length, 3, 'trinocular means three eyes');
      assert.deepStrictEqual(EYES.map(function (e) { return e.step; }), [-1, 0, 1],
        'the eyes are one rung in, here, and one rung out — a ladder, not three angles');

      // HERE must be exactly the pilot's distance. If the middle eye lies, all three do.
      for (var d = 1; d < 1e9; d *= 37) {
        assert.strictEqual(distanceFor(d, 0, L.RUNGS, 2, L.kmPerUnit), d,
          'the HERE eye is the pilot\'s own distance, unmodified');
      }

      // IN is always nearer and OUT always further — the ordering that makes it a ladder at all.
      for (var i = 0; i < L.RUNGS.length; i++) {
        var base = 500;
        var din = distanceFor(base, -1, L.RUNGS, i, L.kmPerUnit);
        var dout = distanceFor(base, +1, L.RUNGS, i, L.kmPerUnit);
        assert.ok(din < base, 'IN is nearer at rung ' + L.RUNGS[i] + ' (' + din + ')');
        assert.ok(dout > base, 'OUT is further at rung ' + L.RUNGS[i] + ' (' + dout + ')');
        assert.ok(isFinite(din) && isFinite(dout) && din > 0, 'both stay finite and positive');
      }

      // THE COMPRESSION TEST — the reason `soft` exists. system→galaxy is a ratio of ~600,000; drawn
      // raw, the OUT eye would frame nothing at all. Assert it stays inside a range a person can read.
      var sysIdx = L.RUNGS.indexOf('system');
      var raw = L.kmPerUnit('galaxy') / L.kmPerUnit('system');
      assert.ok(raw > 1e5, 'system→galaxy really is a huge jump, ' + raw.toExponential(2));

      // EVERY rung must land in one readable band — not just the worst one. This assertion is the
      // reason the first implementation was thrown away: ratio^0.35 gave 240x here and 48x at forge,
      // i.e. an eye framing nothing, while still passing a loose single-rung check.
      for (var q = 0; q < L.RUNGS.length; q++) {
        var out = distanceFor(100, +1, L.RUNGS, q, L.kmPerUnit) / 100;
        var inn = 100 / distanceFor(100, -1, L.RUNGS, q, L.kmPerUnit);
        assert.ok(out >= 2 && out <= 30, 'OUT at ' + L.RUNGS[q] + ' pulls ' + out.toFixed(1)
          + 'x — outside the 2-30x band a person can actually read');
        assert.ok(inn >= 2 && inn <= 30, 'IN at ' + L.RUNGS[q] + ' pushes ' + inn.toFixed(1) + 'x');
      }

      // the ends of the ladder must not fall off it
      var last = L.RUNGS.length - 1;
      assert.ok(distanceFor(100, +1, L.RUNGS, last, L.kmPerUnit) > 100, 'past galaxy, OUT still zooms out');
      assert.ok(distanceFor(100, -1, L.RUNGS, 0, L.kmPerUnit) < 100, 'below forge, IN still zooms in');

      console.log('🟢 field-trinocular PASS — three eyes are one ladder not three angles, HERE never '
        + 'lies, IN/OUT ordered at every rung, and a 6e5 scale jump compresses to '
        + (distanceFor(100, +1, L.RUNGS, sysIdx, L.kmPerUnit) / 100).toFixed(1)
        + 'x so the eye still shows something');
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);

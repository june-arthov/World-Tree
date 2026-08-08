/* field-wobble.js — polar motion as a READOUT, never a visual. Phase 5 of the scale work.

   From the corliss-anomalies library: AGB1 "Variations in Latitude" — the Chandler Wobble.
     Data Evaluation:    "supported by many thousands of latitude measurements the world over. Rating: 1."
     Anomaly Evaluation: Rating 3 — Corliss himself writes "a low anomaly rating seems in order".
   So: certainly real, and not mysterious. Exactly the combination the skill says is worth using.

   WHY IT IS NOT DRAWN. The whole excursion is well under an arcsecond — a metre-scale wander of the pole
   across the Earth's surface. At any dreamfield zoom that is far below one pixel. Rendering it would be
   false precision: a wobble nobody could see, implying an accuracy the model does not have. It is shown as
   a NUMBER, in an instrument, where a small quantity can be read honestly.

   WHAT THIS MODEL IS, STATED PLAINLY. Real polar motion is measured, not predicted: the IERS publishes
   x/y pole coordinates in Bulletin A, and the Chandler component's amplitude and phase drift unpredictably
   — it is excited by ocean-bottom pressure and atmospheric loading, and it has faded and regrown within
   living memory. This file therefore models the SHAPE of the phenomenon — a ~433-day Chandler term beating
   against a ~365.25-day annual term — with representative amplitudes. It is illustrative, and the readout
   says "illustrative" rather than implying it is the pole's true position today.
   Anything needing the real pole must fetch IERS data. This does not, and does not pretend to.

   Node self-test: `node public/dreamfield1/field-wobble.js` */
(function (root) {
  'use strict';

  var CHANDLER_DAYS = 433;         // the free nutation period; the classic figure
  var ANNUAL_DAYS = 365.25;
  var CHANDLER_AS = 0.14;          // representative amplitude, arcseconds
  var ANNUAL_AS = 0.09;
  var EARTH_R_M = 6378137;         // metres, for turning arcseconds into a distance on the ground
  var AS2RAD = Math.PI / (180 * 3600);
  var MJD_UNIX = 40587;            // MJD of 1970-01-01

  function mjd(when) { return when.getTime() / 86400000 + MJD_UNIX; }

  // x toward the Greenwich meridian, y toward 90°W — the IERS sign convention.
  function poleAt(when) {
    var t = mjd(when || new Date());
    var pc = 2 * Math.PI * t / CHANDLER_DAYS;
    var pa = 2 * Math.PI * t / ANNUAL_DAYS;
    var x = CHANDLER_AS * Math.cos(pc) + ANNUAL_AS * Math.cos(pa);
    var y = CHANDLER_AS * Math.sin(pc) + ANNUAL_AS * Math.sin(pa);
    var r = Math.hypot(x, y);
    return {
      xArcsec: x, yArcsec: y, radiusArcsec: r,
      metres: r * AS2RAD * EARTH_R_M,
      chandlerPhaseDeg: (pc * 180 / Math.PI) % 360,
      illustrative: true,
      source: 'AGB1 Variations in Latitude — Corliss, data rating 1, anomaly rating 3',
      caveat: 'illustrative two-term model, not IERS Bulletin A — the real Chandler amplitude and phase '
        + 'drift unpredictably and must be measured'
    };
  }

  // The beat period between the two terms — about 6.4 years, and the reason the wobble waxes and wanes.
  function beatYears() {
    var f1 = 1 / CHANDLER_DAYS, f2 = 1 / ANNUAL_DAYS;
    return 1 / Math.abs(f1 - f2) / 365.25;
  }

  // Is this quantity visible at a given scale? The question that decides readout vs render.
  function pixelsAt(metresOnGround, kmPerUnit, unitsPerPixel) {
    var km = metresOnGround / 1000;
    var units = km / (kmPerUnit || 63.71);
    return units / (unitsPerPixel || 1);
  }

  var API = { CHANDLER_DAYS: CHANDLER_DAYS, ANNUAL_DAYS: ANNUAL_DAYS,
    CHANDLER_AS: CHANDLER_AS, ANNUAL_AS: ANNUAL_AS,
    mjd: mjd, poleAt: poleAt, beatYears: beatYears, pixelsAt: pixelsAt };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the excursion must stay inside the real observed envelope — never more than the sum of terms
      var maxR = 0, minR = 99;
      for (var d = 0; d < 4000; d += 3) {
        var p = poleAt(new Date(Date.UTC(2020, 0, 1) + d * 86400000));
        assert.ok(isFinite(p.xArcsec) && isFinite(p.yArcsec), 'finite at every date');
        maxR = Math.max(maxR, p.radiusArcsec); minR = Math.min(minR, p.radiusArcsec);
      }
      assert.ok(maxR <= CHANDLER_AS + ANNUAL_AS + 1e-12, 'never exceeds the sum of the two amplitudes');
      assert.ok(maxR > 0.2, 'but does reach a real excursion, got ' + maxR.toFixed(3) + '"');
      assert.ok(minR < 0.06, 'and nearly cancels at the beat minimum, got ' + minR.toFixed(3) + '"');

      // THE BEAT — the reason the wobble waxes and wanes over years
      var by = beatYears();
      assert.ok(by > 6.0 && by < 6.9, 'the Chandler/annual beat is about 6.4 years, got ' + by.toFixed(2));

      // the ground distance: an arcsecond at Earth's radius is about 31 metres
      var oneAs = 1 * AS2RAD * EARTH_R_M;
      assert.ok(Math.abs(oneAs - 30.9) < 0.5, 'one arcsecond is ~30.9 m on the ground, got ' + oneAs.toFixed(1));
      var now = poleAt(new Date(Date.UTC(2026, 0, 1)));
      assert.ok(now.metres > 0 && now.metres < 10, 'the pole wanders metres, not kilometres');

      // ── THE DECIDING TEST: it is invisible, which is WHY this is a readout ──────────────────────
      // At the dreamfield's 63.71 km per unit, with Earth drawn at 100 units across ~500 pixels,
      // one scene unit is about 5 pixels. A 9-metre wander must come out FAR below one pixel.
      var px = pixelsAt(9, 63.71, 1 / 5);
      assert.ok(px < 0.01, 'a 9 m polar wander is under a hundredth of a pixel — got ' + px.toExponential(2)
        + '. This is the number that says: report it, do not draw it.');

      // the model must ADMIT what it is
      assert.strictEqual(now.illustrative, true, 'the model flags itself illustrative');
      assert.ok(/IERS/.test(now.caveat), 'and names what would be needed for the real pole');
      assert.ok(/rating 1/.test(now.source), 'and carries its Corliss provenance');

      console.log('🟢 field-wobble PASS — excursion inside the real envelope, 6.4-year beat, '
        + 'one arcsecond is 30.9 m on the ground, and a 9 m wander is 1e-3 of a pixel — '
        + 'which is exactly why it is a readout and not a render');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldWobble = API;
})(typeof window !== 'undefined' ? window : globalThis);

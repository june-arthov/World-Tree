/* field-lexicon.js — THE UNIVERSAL LEXICON. Phase 1 of the scale work.

   Master: "space scale is the language of the universe, and we're building a universal lexicon compass, so
   we have to get the dreamfield alive and RELATIVE as a bridge system to the earth and cosmos."

   Scale is the grammar. This file is that grammar for V01, which had none: the pre-rebuild line never got
   the four-rung ladder, because the ladder was built during the "cleared and rebuilt from the galaxy down"
   pass that V01 predates. The constants and the rung structure are PORTED, not reinvented, from
   public/dreamfield/field-galaxy-core.js — one ladder across both lines, or the two lines would disagree
   about how big things are, which is the worst possible disagreement.

   THE LADDER exists because a single scene cannot hold the Solar System. From a planet's surface to the
   galaxy's edge is a dynamic range around 7e11, and float32 depth buffers become unusable around 1e7. Four
   frames, each holding its contents in the 1e0–1e4 band where depth is comfortable:

     galaxy  1 unit = 100 ly
     system  1 unit = 1 AU
     body    1 unit = 1000 km
     local   1 unit = 1000 km      ← shares the body unit ON PURPOSE

   That last line is the one worth understanding. 1000 km is the only scale at which a planet's radius AND
   its moons' orbits are both the published numbers, so the local rung is the one rung where NOTHING is
   magnified. It is labelled TRUE scale because it is true.

   THE LEXICON half is what makes it a language rather than a lookup: `speak()` renders one distance in
   whichever register a person actually thinks in — kilometres, Earth radii, lunar distances, AU, light-time,
   light-years — and `rungFor()` says which frame that distance is native to. That is the bridge from Earth
   to cosmos: the same number, spoken in every register, with the rung it belongs to.

   CROSS-FRAME COMPARISON IS INVALID and this file refuses it. Two objects in different frames are drawn at
   scales that differ by a factor of ~1.5e11; subtracting their positions produces a number that means
   nothing. `convert()` moves a LENGTH between frames, which is legitimate. There is deliberately no
   function that takes two positions in different frames.

   Node self-test: `node public/dreamfield1/field-lexicon.js` */
(function (root) {
  'use strict';

  // ── UNITS, exact ──────────────────────────────────────────────────────────────────────────────
  // Ported verbatim from field-galaxy-core.js. Each is exact by definition, not a rounded figure.
  var AU_KM = 149597870.7;                 // IAU 2012, exact by definition
  var LY_KM = 9.4607304725808e12;          // exact: c × the Julian year
  var PC_KM = 3.0856775814913673e13;       // exact: AU / tan(1")
  var C_KM_S = 299792.458;                 // exact by definition of the metre

  // Earth and Moon reference lengths — published, and used only as REGISTERS for speaking a distance,
  // never as physics. Earth's equatorial radius (IAU/WGS84) and the semi-major axis of the lunar orbit.
  var EARTH_R_KM = 6378.137;
  var MOON_A_KM = 384400;

  // THE TWO REALMS OF THIS PROJECT, from rnd/WORLDSCALE.md — "the one scale law of World-Tree OS".
  // That doc exists because the project ran "two disjoint scale worlds with no bridge": the forge at
  // ~1 unit = 1 metre (glTF convention, a human avatar ≈ 1.7 units) and the dreamfield at 1 unit =
  // 63.71 km (Earth R=100 units ↔ 6371 km). A 100 m dreamball and a 2 m dreamball were
  // indistinguishable downstream. Those two realms are rungs of the SAME ladder, and putting them here
  // is what makes this a bridge rather than an astronomy table.
  var FRAMES = {
    forge:    { kmPerUnit: 0.001,      label: '1 unit = 1 m · forge / worlds / scapes / lab (glTF)' },
    observer: { kmPerUnit: 63.71,      label: '1 unit = 63.71 km · dreamfield, Earth R=100 units' },
    galaxy: { kmPerUnit: 100 * LY_KM, label: '1 unit = 100 ly' },
    system: { kmPerUnit: AU_KM, label: '1 unit = 1 AU' },
    body: { kmPerUnit: 1000, label: '1 unit = 1000 km' },
    local: { kmPerUnit: 1000, label: '1 unit = 1000 km · TRUE scale, no magnification' }
  };
  // inward → outward: a human in the forge, the dreamfield's Earth-centred view, then the cosmic three.
  var RUNGS = ['forge', 'observer', 'local', 'body', 'system', 'galaxy'];
  // The bridge constant WORLDSCALE.md names explicitly, kept here so it can be asserted rather than
  // trusted: FIELD_UNITS_PER_METER = 100 / 6371000.
  var FIELD_UNITS_PER_METER = 100 / 6371000;

  function kmPerUnit(frame) { var f = FRAMES[frame]; return f ? f.kmPerUnit : 1; }
  function toUnits(km, frame) { return km / kmPerUnit(frame); }
  function toKm(units, frame) { return units * kmPerUnit(frame); }
  // Convert a LENGTH between frames without a lossy intermediate. Not positions — see the header.
  function convert(value, fromFrame, toFrame) {
    return value * (kmPerUnit(fromFrame) / kmPerUnit(toFrame));
  }

  // Which rung is this distance native to? The rung whose unit puts it in the comfortable 1e0–1e4 band.
  // Ties go INWARD, because a thing you can see in detail should be drawn in detail.
  function rungFor(km) {
    var d = Math.abs(+km || 0);
    if (!isFinite(d) || d <= 0) return RUNGS[0];              // innermost, derived not hardcoded
    for (var i = 0; i < RUNGS.length; i++) {
      var u = d / kmPerUnit(RUNGS[i]);
      if (u <= 1e4) return RUNGS[i];
    }
    return RUNGS[RUNGS.length - 1];        // beyond the outermost rung there is nowhere else to go
  }

  function sig(v, n) {
    if (!isFinite(v)) return String(v);
    if (v === 0) return '0';
    var d = Math.max(0, (n || 3) - 1 - Math.floor(Math.log10(Math.abs(v))));
    return v.toFixed(Math.min(20, d));
  }

  // ── THE LEXICON: one distance, spoken in every register a person thinks in ────────────────────
  function speak(km) {
    var d = +km;
    if (!isFinite(d)) return { km: null, registers: [], rung: RUNGS[0], invalid: true };
    var a = Math.abs(d);
    var reg = [];
    // Each register is offered only where it is MEANINGFUL. Quoting a galaxy in Earth radii, or a
    // continent in light-years, is technically correct and useless — a lexicon that says everything
    // in every unit is a conversion table, not a language.
    if (a < 1) reg.push({ unit: 'm', value: d * 1000, text: sig(d * 1000, 3) + ' m' });
    if (a >= 1 && a < 1e7) reg.push({ unit: 'km', value: d, text: sig(d, 4) + ' km' });
    if (a >= 1e3 && a < 1e7) reg.push({ unit: 'R⊕', value: d / EARTH_R_KM, text: sig(d / EARTH_R_KM, 3) + ' Earth radii' });
    if (a >= 1e5 && a < 1e8) reg.push({ unit: 'LD', value: d / MOON_A_KM, text: sig(d / MOON_A_KM, 3) + ' lunar distances' });
    if (a >= 1e6 && a < 1e14) reg.push({ unit: 'AU', value: d / AU_KM, text: sig(d / AU_KM, 4) + ' AU' });
    if (a >= 1e12) reg.push({ unit: 'ly', value: d / LY_KM, text: sig(d / LY_KM, 4) + ' ly' });
    if (a >= 1e14) reg.push({ unit: 'pc', value: d / PC_KM, text: sig(d / PC_KM, 4) + ' pc' });
    return { km: d, registers: reg, rung: rungFor(d), light: lightTime(d) };
  }

  // The bridge from distance to TIME, which is the register that makes scale felt rather than read.
  function lightTime(km) {
    var s = Math.abs(+km || 0) / C_KM_S;
    if (!isFinite(s)) return null;
    if (s < 1) return { seconds: s, text: sig(s * 1000, 3) + ' ms' };
    if (s < 90) return { seconds: s, text: sig(s, 3) + ' light-seconds' };
    if (s < 5400) return { seconds: s, text: sig(s / 60, 3) + ' light-minutes' };
    if (s < 86400 * 2) return { seconds: s, text: sig(s / 3600, 3) + ' light-hours' };
    if (s < 3.15576e7 * 2) return { seconds: s, text: sig(s / 86400, 3) + ' light-days' };
    return { seconds: s, text: sig(s / 3.15576e7, 4) + ' light-years' };
  }

  // V01's planets are NOT placed at true distance. field-planets.js draws them on a celestial shell at
  // their true right ascension and declination, sized by their true ANGULAR diameter
  // (radius = shellR · tan(θ/2)), because at 1 unit = 63.71 km Neptune would sit 70 million units away
  // and be a fraction of a pixel. Direction and angular size are what an observer actually measures, so
  // those are what is reproduced — and the true distance stays available in status(), never hidden.
  // This function makes that explicit rather than leaving it as prose: given a true distance, it reports
  // what is TRUE about the drawing and what is a projection.
  function projected(trueKm, shellUnits) {
    var d = +trueKm;
    if (!isFinite(d) || d <= 0) return null;
    return {
      trueKm: d,
      drawnAtUnits: shellUnits,                 // where it actually sits in the scene
      trueUnitsIfToScale: d / kmPerUnit('observer'),
      magnification: shellUnits > 0 ? (d / kmPerUnit('observer')) / shellUnits : null,
      faithful: ['direction (RA/Dec)', 'angular diameter', 'phase', 'spin axis and rate'],
      projected: ['distance'],
      rung: rungFor(d)
    };
  }

  var API = { AU_KM: AU_KM, LY_KM: LY_KM, PC_KM: PC_KM, C_KM_S: C_KM_S,
    EARTH_R_KM: EARTH_R_KM, MOON_A_KM: MOON_A_KM,
    FRAMES: FRAMES, RUNGS: RUNGS, kmPerUnit: kmPerUnit, toUnits: toUnits, toKm: toKm,
    convert: convert, rungFor: rungFor, speak: speak, lightTime: lightTime,
    FIELD_UNITS_PER_METER: FIELD_UNITS_PER_METER, projected: projected };

  // ── self-test ─────────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // the constants must match the live line EXACTLY — two ladders that disagree is the worst outcome
      assert.strictEqual(AU_KM, 149597870.7, 'AU is the IAU 2012 definition');
      assert.strictEqual(LY_KM, 9.4607304725808e12);
      assert.strictEqual(C_KM_S, 299792.458, 'c is exact by definition of the metre');
      // and the derived relations must hold to full double precision
      assert.ok(Math.abs(PC_KM / LY_KM - 3.2615637769) < 1e-9, 'a parsec is 3.2616 light-years');
      assert.ok(Math.abs(PC_KM / AU_KM - 206264.806) < 1e-3, 'a parsec is 206265 AU');
      assert.ok(Math.abs(LY_KM / (C_KM_S * 3.15576e7) - 1) < 1e-12,
        'a light-year IS c times a Julian year — the two constants must agree, not merely coexist');

      // the local rung shares the body unit ON PURPOSE — the property the live line asserts too
      assert.strictEqual(kmPerUnit('local'), kmPerUnit('body'), 'the moon rung shares the body unit');
      assert.ok(FRAMES.local.label.indexOf('TRUE scale') > 0, '…and says so, being the unmagnified rung');
      // rungs are strictly increasing outward, or "which rung" would be ambiguous
      for (var i = 1; i < RUNGS.length; i++) {
        assert.ok(kmPerUnit(RUNGS[i]) >= kmPerUnit(RUNGS[i - 1]), 'rungs never shrink outward');
      }
      assert.strictEqual(kmPerUnit('nonsense'), 1, 'an unknown frame is 1, never NaN or undefined');

      // conversions round-trip exactly, and go direct rather than through an intermediate
      var r = 6378.137;
      assert.ok(Math.abs(toKm(toUnits(r, 'body'), 'body') - r) < 1e-9, 'body round-trips');
      assert.ok(Math.abs(convert(convert(1, 'system', 'galaxy'), 'galaxy', 'system') - 1) < 1e-12,
        'system↔galaxy round-trips');
      assert.ok(Math.abs(convert(1, 'system', 'body') - AU_KM / 1000) < 1e-6,
        '1 AU is 149597.8707 body units');
      assert.strictEqual(convert(1, 'body', 'local'), 1, 'body and local are the same unit');

      // rungFor answers for THIS LINE, and adding the two project realms changed the answers — correctly.
      // Earth's radius used to report 'local' (the live line's cosmic ladder); it now reports 'observer',
      // because V01 genuinely draws Earth at R=100 units in the 63.71 km/unit frame. The new answer is the
      // truthful one for V01, and the old one was another line's. Ties resolve INWARD, so a distance that
      // fits both observer and local picks observer — the frame the renderer actually uses.
      assert.strictEqual(rungFor(1.7), 'forge', 'a human-sized thing belongs to the forge realm');
      assert.strictEqual(rungFor(6378), 'observer', "Earth's radius is where the dreamfield draws it");
      assert.strictEqual(rungFor(384400), 'observer', 'and so is the Moon, at 6034 units');
      assert.strictEqual(rungFor(AU_KM), 'system', 'one AU is a system distance');
      assert.strictEqual(rungFor(30 * AU_KM), 'system', 'Neptune is still the system');
      assert.strictEqual(rungFor(4.246 * LY_KM), 'galaxy', 'Proxima is already galactic');
      assert.strictEqual(rungFor(0), 'forge', 'zero is the innermost rung — here, not nowhere');
      assert.strictEqual(rungFor(-384400), rungFor(384400), 'a sign does not change a distance');
      assert.strictEqual(rungFor(NaN), 'forge', 'NaN does not escape the ladder');
      assert.strictEqual(rungFor(1e30), 'galaxy', 'beyond the outermost rung there is nowhere else');

      // WORLDSCALE.md's bridge constant must AGREE with the observer frame, not merely sit beside it
      assert.ok(Math.abs(FIELD_UNITS_PER_METER - 100 / 6371000) < 1e-18, 'the published bridge constant');
      assert.ok(Math.abs(1 / (FIELD_UNITS_PER_METER * 1000) - 63.71) < 1e-9,
        'and it must equal 63.71 km per unit — the two statements of the same law must agree');
      assert.ok(Math.abs(convert(1, 'observer', 'forge') - 63710) < 1e-6,
        'one dreamfield unit is 63,710 forge metres');
      assert.ok(Math.abs(convert(1.7, 'forge', 'observer') - 1.7 * FIELD_UNITS_PER_METER) < 1e-12,
        'a 1.7 m avatar converts by exactly the published bridge constant');

      // the projection: what is true about a drawn planet, and what is not
      var nep = projected(30.07 * AU_KM, 4200);
      assert.ok(nep.trueUnitsIfToScale > 7e7, 'Neptune to scale would be ~70 million units — undrawable');
      assert.ok(nep.magnification > 1e4, 'so the shell is a vast compression, and the number says so');
      assert.ok(nep.projected.indexOf('distance') >= 0, 'distance is the projected quantity');
      assert.ok(nep.faithful.indexOf('angular diameter') >= 0, 'angular diameter is faithful');
      assert.strictEqual(projected(0, 4200), null, 'no distance, no projection report');
      assert.strictEqual(projected(NaN, 4200), null);

      // THE LEXICON: registers are offered only where meaningful
      var moon = speak(384400);
      var units = moon.registers.map(function (x) { return x.unit; });
      assert.ok(units.indexOf('km') >= 0 && units.indexOf('LD') >= 0 && units.indexOf('R⊕') >= 0,
        'the Moon is speakable in km, Earth radii and lunar distances');
      assert.strictEqual(units.indexOf('ly'), -1, 'and NOT in light-years, which would be useless');
      var lunarLD = moon.registers.filter(function (x) { return x.unit === 'LD'; })[0];
      assert.ok(Math.abs(lunarLD.value - 1) < 1e-9, 'the Moon is exactly one lunar distance away');

      var prox = speak(4.246 * LY_KM);
      var pu = prox.registers.map(function (x) { return x.unit; });
      assert.ok(pu.indexOf('ly') >= 0, 'Proxima is speakable in light-years');
      assert.strictEqual(pu.indexOf('R⊕'), -1, 'and NOT in Earth radii — correct but useless');
      assert.strictEqual(prox.rung, 'galaxy');

      // light-time is the register that makes scale FELT
      assert.ok(/light-second/.test(speak(384400).light.text), 'the Moon is ~1.28 light-seconds');
      assert.ok(Math.abs(lightTime(384400).seconds - 1.282) < 0.01, 'and the number is right');
      assert.ok(/light-minute/.test(speak(AU_KM).light.text), 'the Sun is ~8.3 light-minutes');
      assert.ok(Math.abs(lightTime(AU_KM).seconds / 60 - 8.317) < 0.01);
      assert.ok(/light-year/.test(speak(4.246 * LY_KM).light.text), 'Proxima is 4.2 light-years');

      // nothing may produce NaN or an empty voice
      [0, 1, -5, 1e-9, 1e30, 384400, AU_KM].forEach(function (v) {
        var s = speak(v);
        assert.ok(s.registers.length > 0, 'every real distance has at least one register: ' + v);
        s.registers.forEach(function (x) { assert.ok(isFinite(x.value), 'finite: ' + v + ' ' + x.unit); });
        assert.ok(s.light && typeof s.light.text === 'string', 'and a light-time: ' + v);
      });
      assert.strictEqual(speak(NaN).invalid, true, 'NaN is refused, not spoken');
      assert.deepStrictEqual(speak(Infinity).registers, [], 'Infinity says nothing rather than nonsense');

      console.log('🟢 field-lexicon PASS — constants exact and mutually consistent, local shares the body '
        + 'unit, rungs place every landmark correctly, registers offered only where meaningful');
      return;
    }
  }

  if (typeof window !== 'undefined') root.FieldLexicon = API;
})(typeof window !== 'undefined' ? window : globalThis);

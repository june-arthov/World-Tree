/* field-rings.js — 💍 THE RING LADDER v1 (rnd/UI-MASTER-PLAN.md §2 exposure ladder)
 *
 * Sequential exposure: a new soul meets the UI in RINGS — each ring's tools only
 * materialize after the previous ring's checklist has been USED (not read):
 *
 *   RING 0 GHOST   (born here): the SKY (fly/look) + the ROSTER + the DIAL (listen).
 *                  4 elements. The quest: wavecast one hail.
 *   RING 1 DREAMER: + VOICE (the mic) + CONSOLE (visuals) + BEACONS (find crew).
 *                  Unlocks after: 1 wavecast logged (the press is the proof).
 *   RING 2 BUILDER: + the VAULT (bury) + DREAMBALLS + SPLATS access.
 *                  Unlocks after: speak once on B3 (the mic press).
 *   RING 3 EDITOR:  + the SHINE (plant/pluck shrines) + the POCKET admin (doors).
 *                  Unlocks after: one chest dug (a transfer taken).
 *
 * Mechanics: ring state persists (localStorage ring_v1); fogged tool stubs SIT VISIBLE
 * in the fog (the longing is the hook — limen psychology: you can SEE the deeper rungs);
 * each ring-crossing files a quest-done + a chime + a Copilot line.
 *
 * Public: root.FieldRings = { mount, ring(), unlock(n), FOG (the class) }
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var KEY = 'ring_v1';
  var RINGS = [
    { n: 0, name: 'GHOST',   ui: ['#aether-dial', '#fld-mic'],                 quest: 'wavecast one hail into the dark' },
    { n: 1, name: 'DREAMER', ui: ['#fld-mic', '#fd-const'],                    quest: 'speak once on B3 — the crew hears you' },
    { n: 2, name: 'BUILDER', ui: ['#btn-vault'],                               quest: 'bury a treasure — the wave remembers coordinates' },
    { n: 3, name: 'EDITOR',  ui: [],                                           quest: 'dig a chest someone buried — salvage rights' },
  ];

  var R = { ring: 0, _watch: null };

  function load() { try { return parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { return 0; } }
  function save() { try { localStorage.setItem(KEY, String(R.ring)); } catch (e) {} }

  /* the fog: tools above my ring get the veil class (visible, inert — the longing) */
  var FOG_CSS = 'opacity:.28;pointer-events:none;filter:saturate(.4);transition:opacity 1.2s,filter 1.2s';
  function applyFog() {
    RINGS.forEach(function (r, i) {
      r.ui.forEach(function (sel) {
        try {
          var els = document.querySelectorAll(sel);
          els.forEach(function (el) {
            if (i <= R.ring) { el.style.opacity = ''; el.style.pointerEvents = ''; el.style.filter = ''; }
            else { el.style.cssText += ';' + FOG_CSS; }
          });
        } catch (e) {}
      });
    });
    var chip = document.getElementById('ring-chip');
    if (chip) chip.textContent = '💍 RING ' + R.ring + ' · ' + RINGS[R.ring].name + ' — next: ' + (RINGS[R.ring + 1] ? RINGS[R.ring + 1].quest : 'you seed worlds');
  }

  function crossingChime() {
    var c = root.__aetherCtx && root.__aetherCtx();
    if (c) {
      var t0 = c.currentTime;
      [392, 523, 659].forEach(function (f, k) {
        var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        var g = c.createGain(); g.gain.setValueAtTime(0.0001, t0 + k * 0.1);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + k * 0.1 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.1 + 0.45);
        o.connect(g); g.connect(c.destination); o.start(t0 + k * 0.1); o.stop(t0 + k * 0.1 + 0.5);
      });
    }
  }

  function advance() {
    R.ring = Math.min(RINGS.length - 1, R.ring + 1);
    save(); crossingChime(); applyFog();
    var line = 'the ring turns — you are ' + RINGS[R.ring].name + ' now. ' + (RINGS[R.ring] ? RINGS[R.ring].quest : 'seed worlds.');
    if (root.Copilot) { try { root.Copilot.speak(line, 3); } catch (e) {} }
    console.log('[rings] → RING ' + R.ring + ' ' + RINGS[R.ring].name);
  }

  /* the usage watch: ring 0→1 on first wavecast, 1→2 on first mic press, 2→3 on a chest taken */
  function watch() {
    if (R.ring === 0 && root.FieldSignal && (root.FieldSignal.casts || []).some(function (c) { return !c.mine; })) advance();
    if (R.ring === 1 && root.__voice && root.__voice.isOn()) advance();
    if (R.ring === 2 && root.FieldCache && root.FieldCache._horns > 0) advance();
  }

  R.mount = function () {
    R.ring = load();
    /* the chip */
    if (!document.getElementById('ring-chip')) {
      var c = document.createElement('div');
      c.id = 'ring-chip';
      c.style.cssText = 'position:fixed;top:64px;left:16px;z-index:39;color:#565b64;font:10px ui-monospace,monospace;letter-spacing:1px;pointer-events:none';
      document.body.appendChild(c);
    }
    applyFog();
    R._watch = setInterval(watch, 3000);
    console.log('[rings] ring ' + R.ring + ' ' + RINGS[R.ring].name + ' — the ladder waits above the fog');
    return R;
  };

  R.ringNow = function () { return { ring: R.ring, name: RINGS[R.ring].name }; };
  R.unlock = advance;
  R.FOG = FOG_CSS;
  R.RINGS = RINGS;

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
  root.FieldRings = R;
})(typeof window !== 'undefined' ? window : this);
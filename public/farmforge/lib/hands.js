'use strict';
/* hands.js — ✋ STONE 5 of the Four Pillars (bible /poems/bible/): THE CAPABILITY LADDER,
 * one mount line per scape, exactly the voice.js move. Three rungs, not thirty:
 *
 *   0 👁 GHOST   — no key. Sees, hears, moves, chats, travels, reacts. Gentle presence,
 *                  no hands: cannot author the shared structure. Safe for any child.
 *   1 🗝 DREAMER — holds an IdentiKey (one free tap — the claim ceremony; sovereign,
 *                  no email, no password, the key IS the identity). Hands grow: plant,
 *                  gift, build, seal.
 *   2 ⚒️ BUILDER — a dreamer with WITNESSED making (sealed balls in the catalogue —
 *                  deeds, not points). Scapes may hang their power tools here.
 *
 * LAWS (research-verified, see bible Phase 5): the ladder runs on process legitimacy —
 * an earned rung is never unilaterally erased by this lib (rung 2 only ever climbs in a
 * session); observation is free; effect is earned; the climb is one warm tap, never a wall.
 * This is the UX layer — the server's guest allow-list stays the authoritative boundary.
 *
 *   var hands = Hands.mount({ toast });           // one line
 *   hands.rung()            // 0 | 1 | 2
 *   hands.name()            // identikey name | null
 *   hands.is(min)           // rung >= min
 *   hands.gate(el, min, why)// lock a button below `min` — click nudges + offers the climb
 *   hands.claim(then)       // the ceremony: mint/load the key -> rung 1
 *   hands.refresh()         // re-evaluate (async witnessed-check for rung 2)
 *   hands.onChange(fn)      // fn(rung) on every rung change
 *
 * Pure helpers rungFor / RUNGS are node-testable: `node hands.js`.
 */
(function (root) {

  var LS_KEY = 'wt_identikey_v1';   // identikey.js's store — presence = dreamer (never mint to detect)
  var RUNGS = [
    { rung: 0, glyph: '👁', name: 'ghost',   line: 'seeing and hearing — hands not yet grown' },
    { rung: 1, glyph: '🗝', name: 'dreamer', line: 'keyed and sovereign — hands that plant and gift' },
    { rung: 2, glyph: '⚒️', name: 'builder', line: 'witnessed maker — the power tools answer' }
  ];

  // pure: (hasKey, witnessedCount) -> rung
  function rungFor(hasKey, witnessed) {
    if (!hasKey) return 0;
    return (Number(witnessed) || 0) > 0 ? 2 : 1;
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function () {};
    var listeners = [];
    var state = { rung: 0, name: null, witnessed: 0 };

    function hasKey() { try { return !!localStorage.getItem(LS_KEY); } catch (e) { return false; } }

    var css = document.createElement('style');
    css.textContent = '.hands-locked{opacity:.45 !important;filter:grayscale(.55);position:relative}' +
      '.hands-locked::after{content:"🔒";position:absolute;top:-6px;right:-4px;font-size:11px;filter:none}';
    document.head.appendChild(css);

    function setRung(r, name) {
      var was = state.rung;
      // an earned rung never falls in-session (process legitimacy; refresh can only climb)
      if (r < was) return;
      state.rung = r; if (name) state.name = name;
      if (r !== was) { listeners.forEach(function (fn) { try { fn(r); } catch (e) {} }); regate(); }
    }

    // lazy identikey (same pattern as ballspawn's catalogue)
    function needIdentikey() {
      return new Promise(function (res) {
        if (root.Identikey) return res();
        var t = document.createElement('script');
        t.src = '/farmforge/lib/identikey.js?v=1'; t.onload = res; t.onerror = res;
        document.head.appendChild(t);
      });
    }

    // ✋ the ceremony: one tap, a sovereign key, hands grow
    function claim(then) {
      needIdentikey().then(function () {
        if (!root.Identikey) { toast('🗝 identity unavailable here'); return; }
        root.Identikey.mine().then(function (me) {
          if (!me) { toast('🗝 could not grow your key'); return; }
          setRung(1, me.name);
          toast('🗝 you are ' + (me.short || me.name.slice(0, 12)) + ' — your hands have grown');
          refresh();   // maybe already witnessed
          if (then) try { then(state.rung); } catch (e) {}
        });
      });
    }

    // rung 2 = witnessed making: sealed balls in the server catalogue (deeds, not points).
    // Scapes with richer witness signals (quest belts via ranks.js) can pass opts.witness()
    // -> Promise<count> to extend what counts. Climbs only; never demotes.
    function refresh() {
      if (!hasKey()) return;   // ghost until claimed
      needIdentikey().then(function () {
        if (!root.Identikey) return;
        root.Identikey.mine().then(function (me) {
          if (!me) return;
          setRung(1, me.name);
          var extra = opts.witness ? opts.witness() : null;
          var cat = fetch('/api/inventory/' + encodeURIComponent(me.name))
            .then(function (r) { return r.json(); })
            .then(function (j) { return ((j && j.balls) || []).length; })
            .catch(function () { return 0; });
          Promise.all([cat, Promise.resolve(extra).catch(function () { return 0; })])
            .then(function (w) {
              state.witnessed = (w[0] || 0) + (w[1] || 0);
              setRung(rungFor(true, state.witnessed), me.name);
            });
        });
      });
    }

    // gate a DOM element below `min`: locked look + a warm nudge instead of a wall
    var gates = [];
    function nudge(why) {
      if (state.rung === 0) {
        toast('👁 a gentle ghost may watch — claim your key to ' + (why || 'do this'));
        setTimeout(function () { claim(); }, 900);   // the climb is one tap away, offered not forced
      } else {
        toast('⚒️ this tool answers witnessed builders — seal a creation in the forge first');
      }
    }
    function regate() {
      gates.forEach(function (g) {
        var locked = state.rung < g.min;
        g.el.classList.toggle('hands-locked', locked);
      });
    }
    function gate(el, min, why) {
      if (!el) return;
      gates.push({ el: el, min: min, why: why });
      el.addEventListener('click', function (ev) {
        if (state.rung < min) { ev.stopImmediatePropagation(); ev.preventDefault(); nudge(why); }
      }, true);   // capture: the lock speaks before the tool
      regate();
    }

    // first light: passive detection (no minting), then the async witnessed climb
    if (hasKey()) refresh();

    return {
      rung: function () { return state.rung; },
      name: function () { return state.name; },
      is: function (min) { return state.rung >= (min || 0); },
      glyph: function () { return RUNGS[state.rung].glyph; },
      line: function () { return RUNGS[state.rung].line; },
      gate: gate, claim: claim, refresh: refresh, nudge: nudge,
      onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
    };
  }

  var API = { mount: mount, rungFor: rungFor, RUNGS: RUNGS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Hands = API;

  // self-test: node hands.js
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(rungFor(false, 0), 0, 'no key = ghost');
    assert.strictEqual(rungFor(false, 99), 0, 'witness without key still ghost');
    assert.strictEqual(rungFor(true, 0), 1, 'key = dreamer');
    assert.strictEqual(rungFor(true, 1), 2, 'key + one witnessed deed = builder');
    assert.strictEqual(rungFor(true, '3'), 2, 'string counts coerce');
    assert.strictEqual(rungFor(true, NaN), 1, 'NaN witnessed = dreamer');
    assert.strictEqual(RUNGS.length, 3, 'three rungs, not thirty');
    assert.ok(RUNGS[0].glyph === '👁' && RUNGS[1].glyph === '🗝' && RUNGS[2].glyph === '⚒️', 'glyphs stand');
    console.log('hands self-test: 8/8 OK — the ladder holds');
  }
})(typeof window !== 'undefined' ? window : globalThis);

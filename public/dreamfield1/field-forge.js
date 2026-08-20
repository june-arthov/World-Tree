/* field-forge.js — THE FORGE'S ANSWERS, INSIDE THE FIELD, BEHIND THE COG.
 *
 * Master's ask: put the best features of the Forge into the build UI, hidden behind a cog.
 *
 * The cog already exists. field-lens.js is an organ registry with a bottom-left cog and a note
 * that says "panels = Kimi lane, wish planted", and index.html already sorts panels into three
 * named places — CINEMA · PLAY · BUILD — with an explicit warning attached:
 *   "Built here rather than in a new module because a fifth panel framework is the disease this
 *    plan exists to avoid."
 * So this adds NO panel, NO cog and NO framework. It registers organs into the one that exists.
 *
 * ─── WHAT "THE BEST OF THE FORGE" TURNS OUT TO MEAN ──────────────────────────────
 * Not a second Forge inside the field — 44 field modules already mount here, and this repo has
 * four camera systems from exactly that instinct. The Forge's value is not its buttons, it is
 * the QUESTIONS it can answer about a thing before you commit to it, and those live in endpoints
 * that already work:
 *
 *   /api/assets/index    what is here at all               257 assets, 4 pools
 *   /api/assets/inspect  what is inside, what it costs     triangles, draw calls, transmission
 *   /api/assets/shell    can it be inhabited, and where    seat / eyes / facing, per rig KIND
 *   /api/assets/duplicates  which of these are the same    34 groups, 254.9 MB
 *   /api/dreamfield/spawn   who entered space, and how     verified vs claimed
 *
 * An organ is therefore a QUESTION with a live answer, not a tool with state. Every stat() is a
 * real measurement or the word "—". None of them invents a number while loading.
 *
 * ─── THE ONE RULE I HOLD HERE ────────────────────────────────────────────────────
 * A stat must never read as a verdict it has not earned. `drawCallsActual` is reported instead of
 * the manifest estimate, because one transmission material makes three.js render a second
 * full-scene pass — xela_v3's manifest says 1,357 and the GPU issues 2,712. A build panel that
 * quotes the smaller number is lying to whoever is deciding what to spawn.
 */
(function (root) {
  'use strict';

  // ── pure helpers, node-testable: `node public/dreamfield1/field-forge.js` ───────────────
  function bytes(n) {
    n = Number(n) || 0;
    if (n >= 1073741824) return (n / 1073741824).toFixed(1) + ' GB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }
  // a cost band judged on what the GPU will actually issue, never on the manifest
  function band(actual) {
    actual = Number(actual) || 0;
    return actual <= 100 ? 'comfortable' : actual <= 300 ? 'watch it'
      : actual <= 800 ? 'merge first' : 'very heavy';
  }
  function pretty(name) {
    return String(name || '').replace(/^\d+-/, '').replace(/\.[a-z0-9]+$/i, '').slice(0, 30);
  }

  if (typeof document === 'undefined') {
    var API0 = { bytes: bytes, band: band, pretty: pretty };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (root) root.FieldForge = API0;
    return;
  }

  var CACHE = {};                       // endpoint -> last payload; a cog should not re-fetch on every repaint
  var TTL = 60000;

  function get(url) {
    var c = CACHE[url];
    if (c && Date.now() - c.at < TTL) return Promise.resolve(c.v);
    return fetch(url, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { CACHE[url] = { at: Date.now(), v: v }; return v; })
      .catch(function () { return null; });
  }

  // warm quietly so the first cog press shows numbers rather than dashes
  var LIB = null, DUP = null, ROLL = null;
  function warm() {
    get('/api/assets/index').then(function (j) { LIB = j; });
    get('/api/assets/duplicates').then(function (j) { DUP = j; });
    get('/api/dreamfield/spawn').then(function (j) { ROLL = j; });
  }

  function say(msg) {
    // speak through whatever the field already has; never invent a toast system
    try {
      if (root.FieldConsole && root.FieldConsole.log) return root.FieldConsole.log(msg);
      if (root.Hud && root.Hud.say) return root.Hud.say(msg);
    } catch (e) { /* fall through */ }
    console.log('[forge] ' + msg);
  }

  function mount() {
    if (!root.FieldLens || typeof root.FieldLens.register !== 'function') return false;

    /* ORGAN 1 — THE LIBRARY. What is here at all. */
    root.FieldLens.register({
      id: 'forge-library', icon: '📦', name: 'Library',
      stat: function () {
        if (!LIB) return '—';
        var n = (LIB.items || []).length;
        var b = (LIB.items || []).reduce(function (s, i) { return s + (i.size || 0); }, 0);
        return n + ' assets · ' + bytes(b);
      },
      verbs: [
        { label: 'open inventory', run: function () { root.open('/inventoryv2/', '_blank'); } },
        { label: 'refresh', run: function () { CACHE = {}; warm(); say('library re-read'); } },
      ],
    });

    /* ORGAN 2 — COST. The number that decides whether a thing can be spawned here. */
    root.FieldLens.register({
      id: 'forge-cost', icon: '⚡', name: 'Cost to draw',
      stat: function () {
        if (!LIB) return '—';
        var models = (LIB.items || []).filter(function (i) { return i.kind === 'model'; });
        return models.length + ' models · press to weigh one';
      },
      verbs: [
        { label: 'weigh the heaviest', run: function () {
          if (!LIB) return say('library not read yet');
          var models = (LIB.items || []).filter(function (i) { return /\.glb$/i.test(i.name); })
            .sort(function (a, b) { return (b.size || 0) - (a.size || 0); });
          if (!models.length) return say('no GLB models found');
          var m = models[0];
          get('/api/assets/inspect?pool=' + encodeURIComponent(m.pool)
            + '&name=' + encodeURIComponent(m.name)).then(function (j) {
            if (!j || !j.budget) return say(pretty(m.name) + ': could not inspect');
            var b = j.budget;
            // the ACTUAL number, and the doubling named when it applies
            say(pretty(m.name) + ' — ' + j.triangles.toLocaleString() + ' tris · '
              + b.drawCallsActual + ' draw calls (' + band(b.drawCallsActual) + ')'
              + (b.transmission && b.transmission.doublesScene
                ? ' · DOUBLED by ' + b.transmission.materials + ' transmission material(s): the '
                  + 'manifest implies ' + b.drawCallsEstimated + ', the GPU issues '
                  + b.drawCallsActual : ''));
          });
        } },
      ],
    });

    /* ORGAN 3 — VESSELS. Can it be inhabited, and by which KIND of rig. */
    root.FieldLens.register({
      id: 'forge-vessels', icon: '🪑', name: 'Vessels',
      stat: function () { return LIB ? 'press to read a rig' : '—'; },
      verbs: [
        { label: 'is the ship flyable?', run: function () {
          if (!LIB) return say('library not read yet');
          var ship = (LIB.items || []).filter(function (i) { return /xela.*\.glb$/i.test(i.name); })[0]
            || (LIB.items || []).filter(function (i) { return /\.glb$/i.test(i.name); })[0];
          if (!ship) return say('no ship found');
          get('/api/assets/shell?pool=' + encodeURIComponent(ship.pool)
            + '&name=' + encodeURIComponent(ship.name)).then(function (j) {
            if (!j || j.error) return say(pretty(ship.name) + ': ' + ((j && j.error) || 'no rig data'));
            // absence is reported as absence — a guessed seat puts a pilot inside the hull
            say(pretty(ship.name) + ' — ' + (j.rigged
              ? 'PILOTABLE: seat authored, eye ' + j.eyeAboveSeat + ' above it'
                + (j.facing ? ', facing inferred' : ', facing UNKNOWN')
              : 'not pilotable — no seat authored'
                + ((j.rigKinds || []).length ? ', but rigged for ' + j.rigKinds.join(' + ') : ', no rig of any kind')));
          });
        } },
      ],
    });

    /* ORGAN 4 — THE SAME THING TWICE. Reports; never deletes. */
    root.FieldLens.register({
      id: 'forge-dupes', icon: '⧉', name: 'Duplicates',
      stat: function () {
        if (!DUP) return '—';
        return (DUP.groups || []).length + ' groups · ' + bytes(DUP.wastedBytes) + ' recoverable';
      },
      verbs: [
        { label: 'name the biggest', run: function () {
          if (!DUP || !(DUP.groups || []).length) return say('no duplicate groups');
          var g = DUP.groups[0];
          say('x' + g.count + ' · ' + bytes(g.wasted) + ' — '
            + g.files.map(function (f) { return f.split('/').pop(); }).join(' | ').slice(0, 110)
            + ' (reported only; nothing is deleted from here)');
        } },
      ],
    });

    /* ORGAN 5 — THE ROLL. Who entered space, and whether it was PROVED or merely claimed. */
    root.FieldLens.register({
      id: 'forge-roll', icon: '⎈', name: 'Arrivals',
      stat: function () {
        if (!ROLL) return '—';
        return (ROLL.count || 0) + ' marks · ' + (ROLL.verified || 0) + ' verified, '
          + (ROLL.claimed || 0) + ' claimed';
      },
      verbs: [
        { label: 'the threshold', run: function () { root.open('/arrive/', '_blank'); } },
      ],
    });

    say('forge organs registered — behind the cog, BUILD tier');
    return true;
  }

  /* The lens may not have booted yet. Retry briefly, then give up quietly: a missing cog is a
   * reason to be absent, not a reason to build a second one. */
  function tryMount(tries) {
    if (mount()) { warm(); return; }
    if (tries <= 0) return;
    setTimeout(function () { tryMount(tries - 1); }, 700);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { tryMount(12); });
  } else { tryMount(12); }

  root.FieldForge = { bytes: bytes, band: band, pretty: pretty, mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);

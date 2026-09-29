/* dreamfield1-percy-hud.js — Percy in the dreamfield1 UX: the eye gets a face.
 *
 * A HUD panel that surfaces Percy's perception (the see/scan/perceive grammar) as a live readout,
 * a "perceive now" action (re-runs the fleet sight), the attention list (what needs you), and an
 * "ask Percy" copilot (posts to the brain). This is the UI/UX half of "build Percy up in the field":
 * the body + sight already boot (dreamfield1-percy.js); this is the panel a dreamer reads.
 *
 *   readout(p)        -> pure: a perception -> one display line
 *   fleetList(fleet)  -> pure: fleet rows -> a bulleted list
 *   mount(opts)       -> the DOM panel (🐝 header, sight readout, perceive btn, ask input)
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-percy-hud.js`
 */
(function (root) {
  'use strict';
  var Percy = root.Dreamfield1Percy || (typeof require !== 'undefined' ? require('./dreamfield1-percy') : null);

  // pure: one perception -> one display line
  function readout(p) {
    if (!p) return '👁 no perception yet';
    return p.summary || (p.sight ? ('👁 ' + p.sight) : '👁 nothing in sight');
  }

  // pure: fleet rows -> a bulleted list (what every scout sees)
  function fleetList(fleet) {
    if (!fleet || !fleet.rows || !fleet.rows.length) return ['no scouts perceiving'];
    return fleet.rows.map(function (r) {
      return r.scout + (r.sight ? (' — sees ' + r.sight + (r.sightDist != null ? ' at ' + r.sightDist + 'u' : '')) : ' — nothing in sight');
    });
  }

  // SpatialBot P3 — the SITUATION readout: one spatial line, COMPUTED from the graticule + the camera
  // model (not captioned by a vision model). "where am I, and how big does Earth look" — the answer
  // is geometry: the altitude band, the angular size of Earth (2·atan(R/d)), and the Earth-radii count.
  function situation(r, angSize) {
    if (!r) return '🜨 no situation — still reading altitude';
    var parts = ['🜨 ' + r.name + ' · ' + (r.altKm >= 1000 ? (r.altKm / 1000).toFixed(1) + 'k km' : Math.round(r.altKm) + ' km') + ' up'];
    if (angSize && r.distFromCenterKm) {
      var a = angSize(2 * 6371, r.distFromCenterKm);   // Earth's angular diameter (units cancel)
      parts.push('Earth fills ' + a.deg.toFixed(1) + '°');
    }
    if (r.earthRadii != null) parts.push(r.earthRadii + ' R⊕');
    if (r.note) parts.push(r.note);
    return parts.join(' · ');
  }

  // spacexr P3: the live swarm's differential presence as one display line (via the presence module's
  // presenceText when present, else a local fallback — band: dominant class + share)
  function presenceLine(presence) {
    if (!presence || !presence.bandKeys || !presence.bandKeys.length) return '🧬 fleet presence — scouts still waking';
    var Pres = root.Dreamfield1Presence;
    if (Pres && Pres.presenceText) return '🧬 ' + Pres.presenceText(presence);
    return '🧬 ' + presence.bandKeys.map(function (k) {
      var b = presence.bands[k]; var keys = Object.keys(b.classes);
      if (!keys.length) return k + ': —';
      var top = keys.sort(function (a, x) { return b.classes[x].count - b.classes[a].count; })[0];
      return k + ':' + top + ' ' + Math.round(b.classes[top].share * 100) + '%';
    }).join(' · ');
  }

  function mount(opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var getPerceive = opts.getPerceive || (function () { return root.__percyApi && root.__percyApi.perceive; });
    var onPerceive = opts.onPerceive || function () {};
    var getSituation = opts.getSituation || (function () { return null; });
    var getPresence = opts.getPresence || (function () { try { return root.__vmScouts && root.__vmScouts.fleetPresence ? root.__vmScouts.fleetPresence() : null; } catch (e) { return null; } });
    var angSize = opts.angularSize || (root.FieldCamera && root.FieldCamera.angularSize) || null;
    var ask = opts.ask || (function (text, cb) {
      try {
        fetch('/api/brain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text, persona: 'percy', maxTokens: 200 }) })
          .then(function (r) { return r.json(); }).then(function (j) { cb(null, j && j.text); }).catch(function (e) { cb(e); });
      } catch (e) { cb(e); }
    });

    var el = document.createElement('div');
    el.id = 'percy-hud';
    el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9990;width:250px;background:rgba(8,12,20,.82);border:1px solid rgba(255,200,61,.35);border-radius:10px;padding:10px;font:12px/1.45 ui-monospace,monospace;color:#e8e6d9;backdrop-filter:blur(6px);';
    el.innerHTML =
      '<div style="font-weight:700;color:#ffc83d;">🐝 Percy — the eye</div>' +
      '<div id="percy-situation" style="margin-top:4px;color:#7fd7c0;font-size:11px;"></div>' +
      '<div id="percy-presence" style="margin-top:3px;color:#b388ff;font-size:11px;"></div>' +
      '<div id="percy-sight" style="margin-top:6px;color:#bdefff;">👁 perceiving…</div>' +
      '<div id="percy-list" style="margin-top:6px;color:#9aa0a6;"></div>' +
      '<div style="margin-top:8px;display:flex;gap:6px;">' +
      '  <button id="percy-perceive" style="flex:1;background:#1a2230;border:1px solid #ffc83d;color:#ffc83d;border-radius:6px;padding:4px;cursor:pointer;">👁 perceive</button>' +
      '</div>' +
      '<input id="percy-ask" placeholder="ask Percy…" style="margin-top:6px;width:100%;box-sizing:border-box;background:#10151f;border:1px solid #2a3440;color:#e8e6d9;border-radius:6px;padding:5px;font:inherit;">';

    document.body.appendChild(el);

    function setSight(line) { var s = document.getElementById('percy-sight'); if (s) s.textContent = line; }
    function setList(items) { var l = document.getElementById('percy-list'); if (l) l.innerHTML = items.map(function (i) { return '<div>· ' + i + '</div>'; }).join(''); }
    function setSituation(readout) { var s = document.getElementById('percy-situation'); if (s) s.textContent = situation(readout, angSize); }
    function setPresence(p) { var s = document.getElementById('percy-presence'); if (s) s.textContent = presenceLine(p); }
    // seed the situation readout once, and on request (the graticule feeds it as the pilot climbs)
    setSituation(getSituation());
    // seed the fleet presence once (the swarm fills in as the VM tensor loads)
    setPresence(getPresence());

    var btn = document.getElementById('percy-perceive');
    btn.onclick = function () {
      setSight('👁 looking…');
      var fn = getPerceive();
      if (!fn) { setSight('👁 no live sight — the body is still loading'); return; }
      try {
        var p = fn([{ name: 'earth', pos: { x: 0, y: 0, z: -200 } }, { name: 'scout', pos: { x: 0, y: 0, z: -40 } }], 300, null);
        setSight(readout(p));
        if (onPerceive) onPerceive(p);   // the sight feeds the Council banter
      } catch (e) { setSight('👁 perceive threw: ' + (e.message || 'unknown')); }
    };

    var input = document.getElementById('percy-ask');
    input.onkeydown = function (ev) {
      if (ev.key !== 'Enter' || !input.value.trim()) return;
      var q = input.value.trim(); input.value = '';
      setSight('🤔 asking…');
      ask(q, function (err, ans) { setSight(err ? ('⚠ ' + (err.message || 'ask failed')) : ('🐝 ' + (ans || '(no answer)'))); });
    };

    return { el: el, setSight: setSight, setList: setList, setSituation: setSituation, setPresence: setPresence, readout: readout, fleetList: fleetList };
  }

  var API = { readout: readout, fleetList: fleetList, situation: situation, presenceLine: presenceLine, mount: mount };
  root.Dreamfield1PercyHud = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(readout(null), '👁 no perception yet', 'null → no perception');
    assert.strictEqual(readout({ summary: '👁 scout at 40u · 2 near' }), '👁 scout at 40u · 2 near', 'summary shown');
    assert.strictEqual(readout({ sight: 'earth' }), '👁 earth', 'sight fallback');
    var rows = fleetList({ rows: [{ scout: 's1', sight: 'scout', sightDist: 40 }, { scout: 's2', sight: null }] });
    assert.strictEqual(rows.length, 2, 'two rows');
    assert.strictEqual(rows[0], 's1 — sees scout at 40u', 'sees formatted');
    assert.strictEqual(rows[1], 's2 — nothing in sight', 'blind scout honest');
    assert.deepStrictEqual(fleetList(null), ['no scouts perceiving'], 'null fleet');
    // SpatialBot P3 — the situation readout: computed geometry, not a caption
    assert.strictEqual(situation(null), '🜨 no situation — still reading altitude', 'null → still reading');
    var Grat = require('./dreamfield1-graticule.js');
    var FC = require('./field-camera.js');
    var sit = situation(Grat.readout(6371), FC.angularSize);   // marble band, 2R from centre
    assert.ok(sit.indexOf('marble') >= 0, 'situation names the band');
    assert.ok(sit.indexOf('Earth fills 53.1°') >= 0, 'Earth fills 53.1° from the marble band (2·atan 0.5)');
    assert.ok(sit.indexOf('2 R⊕') >= 0, 'situation carries Earth-radii');
    assert.ok(sit.indexOf('G3') >= 0, 'situation carries the home tone');
    // spacexr P3 — the fleet presence line (fallback path when the presence module isn't loaded)
    assert.strictEqual(presenceLine(null), '🧬 fleet presence — scouts still waking', 'null → still waking');
    var pl = presenceLine({ bandKeys: ['orbit', 'marble'], bands: { orbit: { classes: { sentinel: { count: 2, share: 1 } } }, marble: { classes: { warden: { count: 1, share: 1 } } } } });
    assert.ok(pl.indexOf('orbit:sentinel') >= 0 && pl.indexOf('marble:warden') >= 0, 'presence line names band + class');
    console.log('🟢 dreamfield1-percy-hud PASS — readout + fleet list + the situation + fleet-presence readouts for the HUD');
  }
})(typeof window !== 'undefined' ? window : globalThis);

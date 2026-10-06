/* field-signal.js — 📻 THE AETHERWAVE P0: the Dial + wavecast verb + receiver math
 *
 * The core game loop: finding each other in vastness by SIGNAL. v1 = TEXT wavecasts on
 * 4 bands (crew B1 implicit via voice, beacon B3, salvage B5, blacktongue B7), carrier
 * strength ∝ 1/d² (clamped), bearing rendered as a bracket cluster the player steers to.
 * Rides the field-crew socket (window.__crewSend) — the room is 'world-tree-field'
 * (units: 1 = 63.71 km). Casts are EPHEMERAL (90s alive, like a beat) — broadcast-only,
 * never persisted: radio is of the moment.
 *
 * Wire: { type:'wavecast', band:3|5|7, text, crest } → server broadcasts to room with
 * sender pos. Receivers compute strength/bearing from their LIVE camera vs the cast's
 * origin (stored on receipt; the signal SNAPSHOT travels with the cast — the wave
 * froze at cast time, you hunt where it WAS).
 *
 * Mount: FieldSignal.mount(THREE, { getCamera, send, onCast }). The dial lives in the
 * cockpit slot (bottom-center, per field-mobile charter). No curves (Aether law).
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined') return;

  var BANDS = {
    3: { name: 'BEACON',      color: '#e8d44d', rangeUnits: 4700,   staticBase: 0.05 },  // ~300k km, official
    5: { name: 'SALVAGE',     color: '#eb9d3f', rangeUnits: 23000,  staticBase: 0.12 },  // ~1.5M km, cache whispers
    7: { name: 'BLACKTONGUE', color: '#e1483c', rangeUnits: 157100, staticBase: 0.45 },  // the whole room, heavy noise
  };
  var UNITS_PER_KM = 100 / 6371;
  var CAST_TTL = 90000;                  // a wave dies after 90s
  var MAX_TEXT = 280;

  var M = {
    casts: [],                            // received live casts (each: {id, band, pos:[x,y,z], name, text, ts, crest, mine})
    band: 3,                              // tuned band
    strength: 0,                          // 0..1 strongest live cast on the tuned band
    bearing: null,                        // THREE.Vector3 dir to strongest cast
    bestCast: null,
    send: null, getCamera: null, T: null, V3: null,
    _ui: null, _needleEl: null, _carrierEl: null, _tickerEl: null, _bandBtns: {},
    _handleKey: null,
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ── strength: 1 at range*0? No — audible horizon: s = clamp(1 - d/range, 0, 1)^1.2 ── */
  function strengthFor(dist, band) {
    var b = BANDS[band];
    var frac = 1 - dist / b.rangeUnits;
    if (frac <= 0) return 0;
    return Math.pow(clamp(frac, 0, 1), 1.2) * (1 - b.staticBase);
  }

  function updateReceiver() {
    if (!M.getCamera) return;
    var cam = M.getCamera();
    if (!cam || !cam.position) return;
    var p = cam.position;
    var best = null, bestS = 0;
    var now = Date.now();
    M.casts = M.casts.filter(function (c) { return now - c.ts < CAST_TTL; });
    M.casts.forEach(function (c) {
      if (c.band !== M.band) return;
      var d = Math.sqrt((p.x - c.pos[0]) * (p.x - c.pos[0]) + (p.y - c.pos[1]) * (p.y - c.pos[1]) + (p.z - c.pos[2]) * (p.z - c.pos[2]));
      var s = strengthFor(d, c.band);
      c._d = d; c._s = s;
      if (s > bestS) { bestS = s; best = c; }
    });
    M.strength = bestS;
    M.bestCast = best;
    if (best) {
      M.bearing = M.V3 && new M.V3(best.pos[0] - p.x, best.pos[1] - p.y, best.pos[2] - p.z);
      if (M.bearing) M.bearing.normalize();
    } else M.bearing = null;
    paint();
  }

  /* ── the DIAL (Aether law: no curves, chamfered, band-notch numerals) ── */
  function buildUI() {
    if (M._ui) return;
    var d = document.createElement('div');
    d.id = 'aether-dial';
    d.style.cssText = [
      'position:fixed', 'bottom:16px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:40', 'background:rgba(10,11,13,0.92)', 'border:1px solid #23262c',
      'border-radius:10px', 'padding:8px 16px', 'display:flex', 'align-items:center', 'gap:12px',
      'font:11px ui-monospace,monospace', 'color:#8a8f98', 'box-shadow:0 8px 32px rgba(0,0,0,.5)',
    ].join(';');
    d.innerHTML =
      '<div style="display:flex;gap:3px" id="ad-bands"></div>' +
      '<div id="ad-carrier" style="display:flex;gap:2px;align-items:flex-end;height:22px" title="carrier — signal strength"></div>' +
      '<div id="ad-needle" style="width:90px;text-align:center;color:#d6d9de;letter-spacing:1px">—</div>' +
      '<input id="ad-in" placeholder="wavecast…" maxlength="280" style="width:200px;background:#101114;border:1px solid #23262c;color:#e8d44d;font:11px ui-monospace,monospace;padding:5px 8px;border-radius:6px;outline:none"/>' +
      '<div id="ad-ticker" style="position:absolute;left:16px;bottom:34px;max-width:420px;font:10px ui-monospace,monospace;color:#8a8f98;text-shadow:0 1px 2px #000"></div>';
    document.body.appendChild(d);
    M._ui = d;
    M._carrierEl = d.querySelector('#ad-carrier');
    M._needleEl = d.querySelector('#ad-needle');
    M._tickerEl = d.querySelector('#ad-ticker');
    var bb = d.querySelector('#ad-bands');
    Object.keys(BANDS).forEach(function (b) {
      var btn = document.createElement('button');
      btn.textContent = 'B' + b + ' ' + BANDS[b].name;
      btn.style.cssText = 'cursor:pointer;background:#101114;border:1px solid #23262c;border-left:3px solid ' + BANDS[b].color + ';color:#8a8f98;font:10px ui-monospace,monospace;padding:5px 8px;border-radius:5px';
      btn.onclick = function () { tune(parseInt(b, 10)); };
      M._bandBtns[b] = btn;
      bb.appendChild(btn);
    });
    tune(3);
    var inp = d.querySelector('#ad-in');
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && inp.value.trim()) { wavecast(inp.value.trim()); inp.value = ''; }
      e.stopPropagation();
    });
    /* 📡 the CAST button: hold = voice broadcast on the tuned band (radio voice as the mythos) */
    var cb = document.createElement('button');
    cb.id = 'ad-cast';
    cb.textContent = '📡 CAST';
    cb.title = 'hold to broadcast voice on the tuned band — static thins as they close on you';
    cb.style.cssText = 'cursor:pointer;background:#101114;border:1px solid #23262c;color:#8a8f98;font:10px ui-monospace,monospace;padding:5px 10px;border-radius:5px;user-select:none';
    cb.addEventListener('pointerdown', function () {
      if (!window.AetherBroadcast || !window.__voice) return;
      cb.style.color = BANDS[M.band].color; cb.style.borderColor = BANDS[M.band].color;
      window.AetherBroadcast.setCast(M.band, (function () { try { return JSON.parse(localStorage.getItem('worldtree_avatar') || '{}').displayName || 'dreamer'; } catch (e) { return 'dreamer'; } })());
      if (!window.__voice.isOn()) window.__voice.toggle(document.getElementById('fld-mic'));   // the mic rides the ONE voice instance
    });
    var castEnd = function () { if (!window.AetherBroadcast) return; window.AetherBroadcast.setCast(null); cb.style.color = '#8a8f98'; cb.style.borderColor = '#23262c'; };
    cb.addEventListener('pointerup', castEnd); cb.addEventListener('pointerleave', castEnd);
    d.appendChild(cb);
  }

  function tune(b) {
    M.band = b;
    Object.keys(M._bandBtns).forEach(function (k) {
      M._bandBtns[k].style.color = (parseInt(k, 10) === b) ? BANDS[b].color : '#8a8f98';
      M._bandBtns[k].style.borderColor = (parseInt(k, 10) === b) ? BANDS[b].color : '#23262c';
    });
    updateReceiver();
  }

  function paint() {
    if (!M._carrierEl) return;
    /* carrier: 5 square notches (the 5-block, Aether numerals) */
    var n = Math.round(M.strength * 5);
    var html = '';
    for (var i = 0; i < 5; i++) {
      var on = i < n;
      var h = (6 + i * 4) + 'px';
      html += '<div style="width:5px;height:' + h + ';background:' + (on ? BANDS[M.band].color : '#23262c') + '"></div>';
    }
    M._carrierEl.innerHTML = html;
    var b = M.bestCast;
    if (b && M.strength > 0.02) {
      var km = (b._d / UNITS_PER_KM);
      M._needleEl.innerHTML = '<span style="color:' + BANDS[M.band].color + '">' + (b.name || 'signal') + '</span><br/><span style="color:#565b64">' + (km > 1000 ? (km / 1000).toFixed(1) + 'M km' : Math.round(km) + 'k km') + ' · ' + Math.round(M.strength * 100) + '%</span>';
    } else {
      M._needleEl.innerHTML = '—<br/><span style="color:#565b64">the Quiet</span>';
    }
  }

  /* ── transmit ── */
  function wavecast(text, bandOverride) {
    var band = bandOverride || M.band;
    if (!M.send) return;
    var cam = M.getCamera && M.getCamera();
    var pos = cam && cam.position ? [+cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2)] : [0, 0, 0];
    var crest = 'c' + Math.abs(MYCREST()).toString(36).slice(0, 6);
    M.send({ type: 'wavecast', band: band, text: String(text).slice(0, MAX_TEXT), crest: crest, pos: pos });
    /* own echo (instant, faint self-tick on the ticker) */
    M.casts.push({ id: 'self-' + Date.now(), band: band, pos: pos, name: 'you', text: text, ts: Date.now(), crest: crest, mine: true });
    ticker(band, 'you', text, true);
  }

  function ticker(band, name, text, self) {
    if (!M._tickerEl) return;
    var line = document.createElement('div');
    line.style.cssText = 'margin-top:2px;color:' + (self ? '#d6d9de' : BANDS[band].color) + (self ? '' : ';text-shadow:0 0 6px ' + BANDS[band].color + '44');
    line.textContent = 'B' + band + ' · ' + name + ': ' + String(text).slice(0, 60);
    M._tickerEl.appendChild(line);
    while (M._tickerEl.children.length > 3) M._tickerEl.removeChild(M._tickerEl.firstChild);
    clearTimeout(M._tickClear);
    M._tickClear = setTimeout(function () { if (M._tickerEl) M._tickerEl.innerHTML = ''; }, 7000);
  }

  var _crestSeed = (function () { try { var me = JSON.parse(localStorage.getItem('worldtree_avatar') || '{}'); var n = (me.displayName || 'dreamer'); var h = 0; for (var i = 0; i < n.length; i++) h = ((h * 31 + n.charCodeAt(i)) >>> 0); return h || 7; } catch (e) { return 7; } })();
  function MYCREST() { return _crestSeed; }

  /* ── inbound (field-crew routes here) ── */
  M.handle = function (d) {
    if (!d || d.type !== 'wavecast') return false;
    if (BANDS[d.band] && Array.isArray(d.pos)) {
      M.casts.push({ id: 'w' + Date.now() + Math.random().toString(36).slice(2, 6), band: d.band, pos: d.pos, name: d.name || 'unknown', text: d.text || '', ts: d.ts || Date.now(), crest: d.crest || null });
      ticker(d.band, d.name || 'unknown', d.text || '', false);
      updateReceiver();
    }
    return true;
  };

  /* ── mount ── */
  M.mount = function (T, opts) {
    M.T = T; M.V3 = T.Vector3;
    M.getCamera = opts.getCamera || function () { return window.__dfCam; };
    M.send = opts.send || window.__crewSend;
    buildUI();
    /* receiver tick @2Hz + needle slew */
    setInterval(updateReceiver, 500);
    (function tick() { requestAnimationFrame(tick); /* needle ease */ })();
    console.log('[aetherwave] the dial is live — B' + M.band + ' ' + BANDS[M.band].name);
    return M;
  };

  root.FieldSignal = M;
})(typeof window !== 'undefined' ? window : this);
/* limen-cinema.js — 🚪 THE LIMEN CINEMATIC P0 (rnd/UI-MASTER-PLAN.md §1)
 *
 * The 6 beats of crossing: VOID TITRE (the cosmo-centric line) → CAMERA DRIFT (fly
 * toward the gate light) → FIRST CHOICE (three light-doors = the trust gate's paths,
 * re-skinned; ghost = watch first) → THE CROSSING (bloom hides the world boot) →
 * THE NAMING (persona greeting) → THE LADDER HINT (once, quiet).
 *
 * LAWS: skippable (Esc → beat 3); plays ONCE per identity (localStorage) — veterans
 * get the 2s threshold bloom only; the field ROOM joins even for ghosts (multiplayer
 * dev needs no account: ?as=name&ghost=1 is a full presence, mute-pref'd); the
 * cinematic never blocks the socket.
 *
 * Aether-Script discipline: the titre's first line renders as STEMLINE NOTCHES (via
 * /aetherscript/glyph-compiler.js if present — the language teaches itself), then
 * resolves to English.
 *
 *   root.LimenCinema = { play(), isOpen(), current() }
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var BEATS = [
    { key: 'titre',    ms: 6000 },
    { key: 'drift',    ms: 8000 },
    { key: 'choice',   ms: 6000, hold: true },   // waits for the user (max 6s → auto-ghost)
    { key: 'crossing', ms: 4000 },
    { key: 'naming',   ms: 4000 },
    { key: 'ladder',   ms: 4000 },
  ];
  var SEEN_KEY = 'limen_crossed_v1';

  var L = { beat: null, t0: 0, layer: null, _els: {}, _timer: null, _open: false, _raf: null, _stars: null };

  function el(tag, cssText, html) {
    var e = document.createElement(tag);
    e.style.cssText = cssText;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ── the layer ── */
  function buildLayer() {
    var l = el('div', 'position:fixed;inset:0;z-index:9800;background:#02040c;overflow:hidden;transition:opacity 1.2s');
    var stars = el('canvas', 'position:absolute;inset:0;width:100%;height:100%');
    l.appendChild(stars);
    L._stars = stars;
    var titreEn = el('div', 'position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);color:#e8d44d;font:600 20px ui-monospace,monospace;letter-spacing:4px;text-align:center;opacity:0;transition:opacity 2s;text-shadow:0 0 18px rgba(232,212,77,.5)');
    var titreEs = el('div', 'position:absolute;left:50%;top:52%;transform:translate(-50%,-50%);color:#565b64;font:12px ui-monospace,monospace;letter-spacing:2px;text-align:center;opacity:0;transition:opacity 2s');
    var doors = el('div', 'position:absolute;left:50%;top:56%;transform:translate(-50%,-50%);display:flex;gap:18px;opacity:0;transition:opacity 1.2s');
    var ladder = el('div', 'position:absolute;left:50%;bottom:10%;transform:translateX(-50%);color:#565b64;font:11px ui-monospace,monospace;letter-spacing:3px;opacity:0;transition:opacity 2s');
    var bloom = el('div', 'position:absolute;inset:0;background:radial-gradient(circle at 50% 50%, rgba(255,236,160,0) 0%, rgba(255,236,160,0) 60%);opacity:0;transition:opacity 1.6s;pointer-events:none');
    var skip = el('div', 'position:absolute;right:18px;bottom:14px;color:#3a3f47;font:10px ui-monospace,monospace;letter-spacing:2px;cursor:pointer;user-select:none', 'ESC · watch first');
    skip.onclick = function () { skipToChoice(); };
    l.appendChild(titreEn); l.appendChild(titreEs); l.appendChild(doors); l.appendChild(ladder); l.appendChild(bloom); l.appendChild(skip);
    document.body.appendChild(l);
    Object.assign(L._els, { titreEn: titreEn, titreEs: titreEs, doors: doors, ladder: ladder, bloom: bloom, layer: l });
    return l;
  }

  /* the starfield: square points only (the quantum-barcode sky; 400 stars, parallax drift) */
  function paintStars(t) {
    var cv = L._stars; if (!cv) return;
    var dpr = root.devicePixelRatio || 1;
    if (cv.width !== innerWidth * dpr) { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; }
    var c2 = cv.getContext('2d');
    c2.fillStyle = '#02040c'; c2.fillRect(0, 0, cv.width, cv.height);
    // deterministic star field (no twinkle cost: alpha = f(hash, t), squares only)
    var N = 400;
    for (var i = 0; i < N; i++) {
      var h = (i * 2654435761) >>> 0;
      var x = ((h % 1000) / 1000) * cv.width;
      var y = (((h >>> 10) % 1000) / 1000) * cv.height;
      var s = 1 + ((h >>> 20) % 3);
      var tw = 0.35 + 0.3 * Math.sin(t * 0.001 + (h % 628) / 100);
      c2.fillStyle = 'rgba(214,217,222,' + tw.toFixed(2) + ')';
      c2.fillRect(x, y, s, s);
    }
    // the GATE LIGHT: a small gold square at the centre (the door you fly toward) — grows through drift
    var gsize = 6 + Math.min(1, (t - L.t0) / 12000) * 22;
    c2.fillStyle = '#e8d44d';
    c2.shadowColor = '#e8d44d'; c2.shadowBlur = 24;
    c2.fillRect(cv.width / 2 - gsize / 2, cv.height / 2 - gsize / 2, gsize, gsize);
    c2.shadowBlur = 0;
  }

  function setBeat(b) {
    L.beat = b; L._beatT0 = Date.now();
    var E = L._els;
    if (b === 'titre') {
      // the Aether-Script line first (stemline notches), then English resolves
      if (E.titreEn) { E.titreEn.style.opacity = 0; E.titreEn.textContent = 'THERE IS NO FORWARD.  THERE IS NO UP.'; }
      if (E.titreEs) E.titreEs.textContent = 'there is only where things are — core-ward · rim-ward · spin-ward · the well';
      setTimeout(function () { if (E.titreEn) E.titreEn.style.opacity = 1; }, 800);
      setTimeout(function () { if (E.titreEs) E.titreEs.style.opacity = 1; }, 3200);
    } else {
      if (E.titreEn) E.titreEn.style.opacity = 0;
      if (E.titreEs) E.titreEs.style.opacity = 0;
    }
    if (b === 'choice') {
      if (E.doors) {
        E.doors.innerHTML = '';
        [['🔑', 'I HAVE A KEY', 'recover a lost identity', recoverDoor],
         ['🗝', 'FORGE A KEY', 'mint a sovereign identity', forgeDoor],
         ['👻', 'WATCH FIRST', 'enter as a ghost — cinema tier', ghostDoor]].forEach(function (dd) {
          var btn = el('button', 'cursor:pointer;background:rgba(10,11,13,.9);border:1px solid #23262c;border-top:3px solid ' + (dd[0] === '🔑' ? '#7fd8ff' : dd[0] === '🗝' ? '#e8d44d' : '#3a3f47') + ';color:#d6d9de;font:12px ui-monospace,monospace;letter-spacing:1px;padding:18px 22px;border-radius:10px;text-align:center;min-width:160px',
            '<div style="font-size:22px;margin-bottom:8px">' + dd[0] + '</div><div style="color:#e8d44d">' + dd[1] + '</div><div style="color:#565b64;font-size:10px;margin-top:6px">' + dd[2] + '</div>');
          btn.onclick = dd[3];
          E.doors.appendChild(btn);
        });
        E.doors.style.opacity = 1;
      }
    } else if (E.doors) E.doors.style.opacity = 0;
    if (b === 'crossing') { if (E.bloom) { E.bloom.style.opacity = 0.92; } setTimeout(closeLayer, 2400); }
    if (b === 'naming') {
      var nm = 'ghost'; try { nm = (JSON.parse(localStorage.getItem('worldtree_avatar') || '{}').displayName) || 'ghost'; } catch (e) {}
      if (E.titreEn) { E.titreEn.textContent = nm === 'ghost' ? 'WELCOME, GHOST — I AM XELA' : 'WELCOME BACK, ' + nm.toUpperCase(); E.titreEn.style.opacity = 0.9; }
    }
    if (b === 'ladder') {
      if (E.ladder) { E.ladder.textContent = 'GHOSTS WATCH · DREAMERS BUILD · EDITORS COMPOSE · AUTHORS SEED WORLDS'; E.ladder.style.opacity = 0.8; }
      setTimeout(closeLayer, 3200);
    }
  }

  function skipToChoice() { clearTimeout(L._timer); setBeat('choice'); }

  function forgeDoor()   { try { localStorage.removeItem('limen_ghost'); } catch (e) {} handToTrustGate('forge'); }
  function recoverDoor() { handToTrustGate('recover'); }
  function ghostDoor()   { try { localStorage.setItem('limen_ghost', '1'); } catch (e) {} cross(); }

  /* hand the choice to the EXISTING trust gate (df1-trust-gate.js) — it stays the identity engine */
  function handToTrustGate(mode) {
    try { sessionStorage.setItem('limen_chosen', mode); } catch (e) {}
    var gate = root.DF1TrustGate;
    if (gate && gate.show) { closeLayer(); gate.show(); }
    else cross();   // gate absent → cross anyway (dev)
  }

  function cross() {
    clearTimeout(L._timer);
    setBeat('crossing');
    try { localStorage.setItem(SEEN_KEY, '1'); localStorage.removeItem('limen_ghost'); } catch (e) {}
    // THE HOOK: the page starts its world boot here (zero perceived loading — the bloom covers it)
    try { root.dispatchEvent(new CustomEvent('limen-crossed', { detail: { ghost: false } })); } catch (e) {}
  }

  function closeLayer() {
    clearTimeout(L._timer);
    if (L._els.layer) { L._els.layer.style.opacity = 0; setTimeout(function () { if (L._els.layer && L._els.layer.parentNode) L._els.layer.parentNode.removeChild(L._els.layer); }, 1300); }
    L._open = false;
    try { root.dispatchEvent(new Event('limen-done')); } catch (e) {}
  }

  function ghostCross() {
    clearTimeout(L._timer);
    setBeat('crossing');
    try { localStorage.setItem(SEEN_KEY, '1'); localStorage.setItem('limen_ghost', '1'); } catch (e) {}
    try { root.dispatchEvent(new CustomEvent('limen-crossed', { detail: { ghost: true } })); } catch (e) {}
  }

  function playOnce() {
    buildLayer();
    L._open = true; L.t0 = Date.now();
    var bi = 0;
    (function next() {
      if (!L._open) return;
      setBeat(BEATS[bi].key);
      bi++;
      if (bi < BEATS.length) {
        var hold = BEATS[bi - 1].hold;
        if (hold) { // the choice waits, but only 6s, then auto-ghost (the field never blocks)
          L._timer = setTimeout(ghostCross, 6000);
        } else L._timer = setTimeout(next, BEATS[bi - 1].ms);
      }
    })();
    (function loopT() { if (!L._open) return; paintStars(Date.now()); requestAnimationFrame(loopT); })(/* starfield loop */);
    root.addEventListener('keydown', function esc(e) { if (e.key === 'Escape' && L._open) skipToChoice(); });
  }

  /* ── public ── */
  L.play = function () {
    var seen = false; try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) {}
    var ghost = false; try { ghost = localStorage.getItem('limen_ghost') === '1'; } catch (e) {}
    var force = false; try { force = new URLSearchParams(location.search).get('limen') === '1'; } catch (e) {}
    if (seen && !ghost && !force) {   // veteran: the 2s threshold bloom only
      var b = el('div', 'position:fixed;inset:0;z-index:9799;pointer-events:none;background:radial-gradient(circle at 50% 50%, rgba(255,236,160,.85) 0%, rgba(255,236,160,0) 70%);opacity:1;transition:opacity 1.8s');
      document.body.appendChild(b);
      setTimeout(function () { b.style.opacity = 0; setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 2000); }, 120);
      return;
    }
    playOnce();
  };
  L.isOpen = function () { return L._open; };
  L.current = function () { return L.beat; };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  root.LimenCinema = L;
})(typeof window !== 'undefined' ? window : this);
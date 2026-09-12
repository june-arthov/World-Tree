// dojo-door.js — the front door that knows you.
//
// A threshold element for the dojo home: the door ring glows GOLD when a PROVEN traveler is
// recognized (their name resolves to a keyed wt1 in /api/directory/minds) and it becomes a MIRROR —
// glyph + name + role + the six scores + the oracle reading + links inward (card / myscape).
// This is the reflection ceremony: who-you-are surfaces AT the threshold, not after you cross it.
//
// Perseus' wish — "the door should glow gold when a traveler is recognized" — the apex of the
// identity arc: name → key → recognition → reflection. Three states: known (proven, gold mirror),
// named (a scout or handle with no key yet, dim but addressed), ghost (quiet).
(function (root) {
  'use strict';

  var UiKit = root.UiKit;
  var esc = UiKit.esc;

  var SCORE_KEYS = ['trust', 'cohesion', 'will', 'wisdom', 'craft', 'reach'];

  var CSS =
    '.door-host{text-align:center;padding:2px 16px 18px;}' +
    '.door-ring{width:64px;height:64px;margin:0 auto 10px;border-radius:50%;border:2px solid #3a3d44;' +
    'display:flex;align-items:center;justify-content:center;font-size:26px;transition:border-color .6s,box-shadow .6s;}' +
    '.door-ring.known{border-color:var(--gold,#d4af37);box-shadow:0 0 24px rgba(212,175,55,.5);animation:doorpulse 2.6s ease-in-out infinite;}' +
    '@keyframes doorpulse{0%,100%{box-shadow:0 0 14px rgba(212,175,55,.3);}50%{box-shadow:0 0 34px rgba(212,175,55,.7);}}' +
    '.door-status{color:var(--dim,#666);font-size:11px;line-height:1.55;margin-bottom:9px;min-height:34px;}' +
    '.door-status b{color:var(--gold,#d4af37);}.door-status i{color:var(--ink,#c8ccd0);font-size:10px;font-style:normal;}' +
    '.r-name{color:var(--gold,#d4af37);font-size:17px;letter-spacing:1px;margin-top:2px;}' +
    '.r-role{color:var(--dim,#666);font-size:10px;margin-top:2px;}' +
    '.r-read{color:var(--ink,#c8ccd0);font-size:11px;line-height:1.5;margin-top:8px;max-width:440px;margin-left:auto;margin-right:auto;}' +
    '.r-scores{display:flex;flex-wrap:wrap;gap:3px 10px;justify-content:center;margin-top:10px;}' +
    '.sc{display:inline-flex;align-items:center;gap:4px;font-size:9px;color:var(--dim,#666);}' +
    '.sc .sck{letter-spacing:1px;}' +
    '.sc .scb{width:36px;height:4px;background:#1a1d24;border-radius:2px;overflow:hidden;}' +
    '.sc .scb i{display:block;height:100%;background:var(--gold,#d4af37);border-radius:2px;}' +
    '.sc .scv{color:var(--ink,#c8ccd0);}' +
    '.r-links{margin-top:10px;font-size:10px;}' +
    '.r-links a{color:var(--violet,#7170ff);text-decoration:none;margin:0 5px;}' +
    '.r-name,.r-role,.r-read,.r-scores,.r-links{opacity:0;animation:doorreveal .8s ease forwards;}' +
    '.r-name{animation-delay:.05s;}.r-role{animation-delay:.18s;}.r-read{animation-delay:.32s;}.r-scores{animation-delay:.48s;}.r-links{animation-delay:.64s;}' +
    '@keyframes doorreveal{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:translateY(0);}}' +
    '.door-me{display:flex;gap:6px;justify-content:center;max-width:320px;margin:0 auto;}' +
    '.door-me input{flex:1;min-width:0;background:#0c0f16;border:1px solid rgba(255,255,255,.08);color:var(--ink,#c8ccd0);border-radius:8px;padding:8px;font-family:monospace;font-size:11px;}' +
    '.door-me button{background:var(--gold,#d4af37);color:#111;border:none;border-radius:8px;padding:8px 12px;font-family:monospace;cursor:pointer;}';

  function mount(opts) {
    opts = opts || {};
    var host = typeof opts.host === 'string' ? document.querySelector(opts.host) : opts.host;
    if (!host) host = document.getElementById('door');
    if (!host) return null;
    UiKit.css('dojo-door-style', CSS);
    host.className = 'door-host';
    host.innerHTML =
      '<div class="door-ring" id="door-ring"><span>🚪</span></div>' +
      '<div class="door-status" id="door-status">the door is quiet — sign in to be known</div>' +
      '<div class="door-me"><input id="door-me-input" type="text" placeholder="I am …" autocomplete="off" autocapitalize="off" spellcheck="false"><button id="door-me-btn">enter</button><button id="door-scan-btn" title="scan face · eye · retina · QR · marker">📷</button></div>';

    var ring = host.querySelector('#door-ring');
    var status = host.querySelector('#door-status');
    var input = host.querySelector('#door-me-input');
    var btn = host.querySelector('#door-me-btn');

    function setKnown(m, card) {
      ring.classList.add('known');
      var glyph = m.glyph || '🔑';
      var name = m.handle || m.short || m.name;
      var role = m.role || '';
      var reading = card && (typeof card.reading === 'string' ? card.reading : null);
      if (reading && reading.length > 200) reading = reading.slice(0, 197) + '…';
      var scoresHtml = '';
      if (card && card.scores) {
        SCORE_KEYS.forEach(function (k) {
          var v = card.scores[k] || 0;
          scoresHtml += '<span class="sc"><span class="sck">' + k + '</span>' +
            '<span class="scb"><i style="width:' + Math.min(100, v * 10) + '%"></i></span>' +
            '<span class="scv">' + v + '</span></span>';
        });
      }
      ring.innerHTML = '<span>' + esc(glyph) + '</span>';
      status.innerHTML =
        '<div class="r-name">' + esc(name) + '</div>' +
        (role ? '<div class="r-role">' + esc(role) + '</div>' : '') +
        (reading ? '<div class="r-read">' + esc(reading) + '</div>' : '') +
        (scoresHtml ? '<div class="r-scores">' + scoresHtml + '</div>' : '') +
        '<div class="r-links"><a href="/card/?name=' + encodeURIComponent(name) + '">card</a> · <a href="/myscape/?name=' + encodeURIComponent(name) + '">myscape</a></div>';
    }
    function setNamed(name) {
      ring.classList.remove('known');
      ring.innerHTML = '<span>🚪</span>';
      status.innerHTML = 'the door sees <b>' + esc(name) + '</b> — a name, not yet a key';
    }
    // setLight — recognized by LIGHT, not name: a proven traveler (agent-kind presence) whose name
    // is not in the roster. The door knows the fire even when it cannot read the name.
    function setLight(name, light) {
      ring.classList.add('known');
      ring.innerHTML = '<span>🕯️</span>';
      var realm = (light && light.realm) || 'the field';
      var pos = (light && light.pos && light.pos.length) ? light.pos.join(', ') : '';
      status.innerHTML =
        '<div class="r-name">a light, unnamed</div>' +
        '<div class="r-read">the door knows your light — <b>' + esc(name) + '</b>, a proven traveler in ' + esc(realm) +
        (pos ? ' at ' + esc(pos) : '') + '. not yet in the roster, but known.</div>';
    }
    function setGhost() {
      ring.classList.remove('known');
      ring.innerHTML = '<span>🚪</span>';
      status.innerHTML = 'the door is quiet — sign in to be known';
    }

    var _speakNext = false;
    function recognize(name) {
      name = String(name || '').trim();
      if (!name) { setGhost(); return; }
      var R = root.IdentityResolve;
      if (!R || !R.resolveIdentity) { setNamed(name); return; }
      R.resolveIdentity(name).then(function (res) {
        if (res.mind) {
          setKnown(res.mind, res.card);
          if (_speakNext && root.Voice && root.Voice.speak) {
            var reading = res.card && (typeof res.card.reading === 'string' ? res.card.reading : null);
            if (reading) root.Voice.speak(reading, 0.92);
          }
        } else if (res.named) setNamed(name);
        else {
          // not in the roster — fall back to the LIGHT: a proven presence is still known
          if (R.resolveLight) {
            R.resolveLight(name).then(function (light) {
              if (light && light.kind === 'agent') setLight(name, light);
              else setGhost();
            });
          } else setGhost();
        }
        _speakNext = false;
      }).catch(function () { setNamed(name); _speakNext = false; });
    }

    function claim() {
      var v = input.value.trim();
      if (!v) return;
      try { localStorage.setItem('xibudojo_me', v); } catch (e) {}
      _speakNext = true;      // the door SPEAKS the reading when you name yourself — not on auto-load
      recognize(v);
    }

    btn.addEventListener('click', claim);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') claim(); });

    // the SCIFI scan — capture a frame, let the eye recognize it, and glow the door for what it saw
    var scan = host.querySelector('#door-scan-btn');
    function extractName(s) {
      var m = String(s).match(/['"]([A-Za-z0-9_-]{2,24})['"]/);   // a quoted name (a QR/marker content)
      return m ? m[1] : null;
    }
    if (scan) scan.addEventListener('click', function () {
      if (!root.VisionDoor) { status.innerHTML = 'the eye is not yet awake — wait, then try again'; return; }
      status.innerHTML = 'the door is watching — present a face, eye, retina, QR, or marker…';
      ring.innerHTML = '<span>📷</span>';
      root.VisionDoor.capture().then(function (b64) {
        return root.VisionDoor.see(b64).then(function (seen) {
          return { b64: b64, palette: (seen && seen.ok && seen.palette) ? seen.palette : null };
        });
      }).then(function (s) {
        // the LIGHT first — a returning traveler is known by the colors they carry
        if (s.palette && root.LightSignature) {
          var light = root.LightSignature.recognize(s.palette);
          if (light) { recognize(light.name); return; }
        }
        return root.VisionDoor.recognize(s.b64).then(function (res) {
          var a = res && res.annotation;
          if (res && res.ok && a) {
            var name = extractName((a.target || '') + ' ' + (a.say || ''));
            if (name) {
              if (s.palette && root.LightSignature) root.LightSignature.store(name, s.palette);
              recognize(name);
            } else {
              ring.classList.remove('known');
              ring.innerHTML = '<span>📷</span>';
              status.innerHTML = 'the door saw <b>' + esc(String(a.target || '').slice(0, 60)) + '</b> — ' + esc(String(a.say || '').slice(0, 140));
            }
          } else {
            ring.classList.remove('known');
            ring.innerHTML = '<span>🚪</span>';
            status.innerHTML = 'the eye saw nothing clear — try again';
          }
        });
      }).catch(function () {
        ring.classList.remove('known');
        ring.innerHTML = '<span>🚪</span>';
        status.innerHTML = 'the camera stayed closed — name yourself instead';
      });
    });

    // boot: ?name= wins, else the stored "I am"
    var q = null;
    try { q = new URLSearchParams(location.search).get('name'); } catch (e) {}
    var me = null; try { me = localStorage.getItem('xibudojo_me'); } catch (e) {}
    var who = q || me || '';
    if (who) { input.value = who; recognize(who); }

    return { recognize: recognize, claim: claim };
  }

  root.DojoDoor = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  // self-boot into #door when the page is ready (matches the dojo-nav pattern — the inline script
  // runs BEFORE a `defer` module, so a hand-mounted call there finds DojoDoor undefined)
  if (typeof document !== 'undefined') {
    UiKit.boot(
      function () { return document.getElementById('door') && !root.__door; },
      function () { root.__door = mount({ host: document.getElementById('door') }); }
    );
  }
})(typeof window !== 'undefined' ? window : globalThis);

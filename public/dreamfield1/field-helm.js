/* field-helm.js — THE HELM. One panel where the camera enters space.

   Master's ask: the voyage helmet, the cockpit camera readout, the shell radar and the current shell all
   compose into ONE layer classification, as the entry point of camera into space — and the node you spawn
   at is recorded against your IdentiKey.

   This CONSOLIDATES rather than adds. field-onion-layer.js already mounts seven separate panels
   (df-onion-shell / radar / tele / cam / radio / layers / satlas) and field-voyage.js mounts #voyage-helm
   on top of them. That sprawl is exactly what CLAUDE.md's roadmap item D names as the problem: "~33 modules
   each mount their own panel". The Helm is one surface reading the others' public APIs — it does not
   reimplement a radar, a camera or a shell table, and it does not scrape anyone's DOM. Where an API was
   missing (the current shell) the owning module got a proper getter instead.

   FOUR FACES, one panel, because they are four views of a single question — where is the camera:
     HELM    bearing, pitch, range, mode, and the shell you are inside
     RADAR   the shell stack seen edge-on, with your position in it
     VOYAGE  what field-voyage.js is doing, if anything
     MARK    your spawn node, recorded against the IdentiKey — see below

   THE SPAWN MARK is real and local. On first entry the Helm records where you came in: shell, bearing,
   pitch, range, and the wt1 name derived from your sovereign key. It is written to localStorage under the
   key's own name, so two identities on one browser do not overwrite each other, and it is NOT sent
   anywhere — there is no endpoint for it yet and inventing one would be a lie about where your data lives.

   VR: the panel reports whether this browser can offer an immersive session (navigator.xr), and says so
   plainly either way. It does NOT claim to be a stereo HUD — a DOM panel is monoscopic by nature. Making
   the helm render in-world for dual-binocular VR is a separate build, and the readout says which is which.

   Node self-test: `node public/dreamfield1/field-helm.js` */
(function (root) {
  'use strict';

  // ── pure helpers, testable without a browser ──────────────────────────────────────────────────

  function degOf(rad) { var d = (rad || 0) * 180 / Math.PI; d %= 360; return d < 0 ? d + 360 : d; }

  // Compass letters from a bearing. 16 points, so a reading is legible rather than merely numeric.
  var POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  function pointOf(deg) {
    var d = ((+deg || 0) % 360 + 360) % 360;
    return POINTS[Math.round(d / 22.5) % 16];
  }

  var MODES = ['ORBIT', 'CHASE', 'FREE'];
  function modeName(m) { return MODES[m] || ('MODE' + m); }

  // A spawn mark is only valid if it knows WHO and WHERE. A mark without an identity is not a mark,
  // it is a guess, and it must not be written as though someone chose it.
  function makeMark(spec) {
    spec = spec || {};
    if (!spec.wt1) return null;
    var n = function (v, d) { return typeof v === 'number' && isFinite(v) ? v : d; };
    return {
      wt1: String(spec.wt1),
      shell: spec.shell == null ? null : String(spec.shell),
      shellIndex: n(spec.shellIndex, -1),
      bearing: Math.round(((n(spec.bearing, 0) % 360) + 360) % 360),
      pitch: Math.round(n(spec.pitch, 0)),
      range: Math.round(n(spec.range, 0)),
      at: spec.at || null
    };
  }

  function markKey(wt1) { return 'df1-helm-mark:' + String(wt1 || 'anon'); }

  var API = { degOf: degOf, pointOf: pointOf, modeName: modeName, makeMark: makeMark,
    markKey: markKey, POINTS: POINTS, MODES: MODES };

  // ── self-test ─────────────────────────────────────────────────────────────────────────────────
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // bearings wrap and never go negative
      assert.strictEqual(Math.round(degOf(Math.PI)), 180);
      assert.ok(degOf(-Math.PI / 2) > 0, 'a negative angle still reads as a positive bearing');
      assert.ok(degOf(9 * Math.PI) >= 0 && degOf(9 * Math.PI) < 360, 'many turns still land in range');

      // the compass points: cardinals exact, and the wrap at 360 lands back on N rather than crashing
      assert.strictEqual(pointOf(0), 'N');
      assert.strictEqual(pointOf(90), 'E');
      assert.strictEqual(pointOf(180), 'S');
      assert.strictEqual(pointOf(270), 'W');
      assert.strictEqual(pointOf(359.9), 'N', '359.9 rounds to N, not off the end of the array');
      assert.strictEqual(pointOf(360), 'N');
      assert.strictEqual(pointOf(-45), 'NW', 'negative bearings still name a point');
      for (var d = 0; d < 720; d += 3.7) {
        assert.ok(POINTS.indexOf(pointOf(d)) >= 0, 'every bearing names a real point: ' + d);
      }

      assert.strictEqual(modeName(0), 'ORBIT');
      assert.strictEqual(modeName(2), 'FREE');
      assert.ok(/MODE9/.test(modeName(9)), 'an unknown mode is named, not undefined');

      // THE MARK RULE: no identity, no mark.
      assert.strictEqual(makeMark({ shell: 'D LAYER' }), null, 'a mark without a wt1 is not a mark');
      assert.strictEqual(makeMark(null), null);
      assert.strictEqual(makeMark({}), null);
      var m = makeMark({ wt1: 'wt1abc', shell: 'F2 LAYER', shellIndex: 3,
        bearing: 725, pitch: 12.7, range: 180.4, at: '2026-08-08T00:00:00Z' });
      assert.strictEqual(m.bearing, 5, 'bearing wraps into 0..359');
      assert.strictEqual(m.pitch, 13, 'pitch rounds');
      assert.strictEqual(m.range, 180);
      assert.strictEqual(m.shellIndex, 3);
      var bad = makeMark({ wt1: 'w', bearing: NaN, pitch: 'x', range: Infinity });
      assert.strictEqual(bad.bearing, 0, 'NaN bearing reads 0, never NaN');
      assert.strictEqual(bad.pitch, 0);
      assert.strictEqual(bad.range, 0, 'Infinity range reads 0');
      assert.strictEqual(makeMark({ wt1: 'w' }).shell, null, 'an unknown shell is null, not "undefined"');

      // two identities on one browser must not collide
      assert.notStrictEqual(markKey('wt1aaa'), markKey('wt1bbb'), 'marks are keyed per identity');
      assert.ok(/wt1aaa/.test(markKey('wt1aaa')));

      console.log('🟢 field-helm core PASS — bearings wrap and always name a point, '
        + 'a mark without an identity is refused, marks keyed per wt1');
      return;
    }
  }

  if (typeof window === 'undefined') return;
  root.FieldHelm = API;

  // ── browser ───────────────────────────────────────────────────────────────────────────────────
  var $ = function (id) { return document.getElementById(id); };
  var face = 'helm', panel = null, timer = 0, mark = null, me = null, mounted = false;

  function css() {
    if ($('df1-helm-css')) return;
    var s = document.createElement('style');
    s.id = 'df1-helm-css';
    s.textContent = [
      '#df1-helm{position:fixed;left:12px;bottom:150px;z-index:46;width:min(84vw,268px);',
      '  background:rgba(6,10,18,.88);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);',
      '  border:1px solid #1d2740;border-radius:12px;color:#8fdccd;',
      '  font:11px/1.5 ui-monospace,Menlo,monospace;overflow:hidden}',
      '#df1-helm .hd{display:flex;gap:2px;padding:4px;border-bottom:1px solid #1d2740}',
      '#df1-helm .hd button{flex:1;min-height:44px!important;height:44px;background:none;',
'  border:1px solid transparent;',
      '  border-radius:8px;color:#5e6b8a;font:inherit;font-size:9px;letter-spacing:.12em;cursor:pointer}',
      '#df1-helm .hd button.on{color:#06101a;background:#8fdccd;border-color:#8fdccd}',
      /* Another module repositions floating panels with INLINE top/left (measured: this panel asked for
         left:12 bottom:150 and was placed at left 104, top-anchored, so opening it grew DOWNWARD to
         y=970 in a 900px viewport). Fighting for coordinates against an auto-arranger is a fight you
         lose on the next layout pass, so the panel is instead made to FIT WHEREVER IT IS PUT: capped
         to the viewport and scrolled internally. Placement-independent beats placement-correct. */
      '#df1-helm{max-height:calc(100vh - 24px);display:flex;flex-direction:column}',
      '#df1-helm .bd{padding:8px 10px;min-height:96px;overflow-y:auto;flex:1 1 auto;min-height:0}',
      '#df1-helm.shut .bd{display:none}',
      '#df1-helm.shut{width:auto}',
      '#df1-helm.shut .hd button[data-face]{display:none}',
      '#df1-helm #df1-helm-toggle{flex:0 0 auto;min-width:44px;min-height:44px;font-size:15px;color:#ffd970}',
      /* field-mobile.js stands down every panel outside its thumb-set whitelist with an inline
         display:none, which collapsed this header row to ZERO height on a phone while its computed
         min-height still read 38px — the rect was 0 and the computed style looked fine. Re-admitted
         with the archive's own mechanism: a stylesheet !important beats an inline declaration. */
      'body.df-phone #df1-helm,body.df-phone #df1-helm .hd{display:flex!important}',
      'body.df-phone #df1-helm .hd button{display:block!important}',
      'body.df-phone #df1-helm.shut .hd button[data-face]{display:none!important}',
      'body.df-phone #df1-helm .bd{display:block!important}',
      'body.df-phone #df1-helm.shut .bd{display:none!important}',
      '#df1-helm .kv{display:flex;justify-content:space-between;gap:8px;line-height:1.85}',
      '#df1-helm .kv b{color:#5e6b8a;font-weight:400;letter-spacing:.08em}',
      '#df1-helm .kv span{color:#c9f5ea;font-variant-numeric:tabular-nums}',
      '#df1-helm .big{font-size:19px;color:#ffd970;letter-spacing:.1em;margin:2px 0 5px}',
      '#df1-helm .note{color:#5e6b8a;font-size:9.5px;line-height:1.65;margin-top:6px}',
      // Travel controls. 44px from WCAG 2.5.5 / Apple HIG — the rung ladder is the primary way to move
      // through the field now, so it cannot be the smallest thing on the panel.
      '#df1-helm .df1-goes{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}',
      '#df1-helm .df1-go{min-height:44px;padding:0 9px;border:1px solid #24405c;border-radius:8px;'
        + 'background:#0d1626;color:#7fa8c8;font:600 10px ui-monospace,monospace;cursor:pointer;'
        + 'letter-spacing:.06em}',
      '#df1-helm .df1-go.on{background:#123048;border-color:#58e6ff;color:#58e6ff}',
      '#df1-helm .df1-hud-btn{min-height:44px;padding:0 9px;border:1px solid #24405c;border-radius:8px;'
        + 'background:#0d1626;color:#c9f5ea;font:600 10px ui-monospace,monospace;cursor:pointer;'
        + 'letter-spacing:.06em;margin-top:4px;width:100%}',
      '#df1-helm .df1-hud-btn:disabled{opacity:.5;cursor:not-allowed}',
      '#df1-helm .invite-row{display:flex;gap:4px;margin:4px 0}',
      '#df1-helm .invite-row input{flex:1;background:#0d1626;border:1px solid #24405c;border-radius:6px;'
        + 'color:#c9f5ea;padding:6px;font:inherit}',
      '#df1-helm .invite-row button{min-height:36px;padding:0 10px;background:#0d1626;border:1px solid #24405c;'
        + 'border-radius:6px;color:#7fa8c8;cursor:pointer}',
      '#df1-helm .rr2{font-size:8.5px;color:#3b465e;margin:-2px 0 4px;text-align:right}',
      '#df1-helm canvas{display:block;margin:2px auto 4px;border-radius:8px}',
      '#df1-helm .warn{color:#ffb37a}',
      '@media (max-width:600px){#df1-helm{left:8px;right:8px;width:auto;bottom:96px;',
'  max-height:calc(100vh - 120px)}',
'  @media (max-width:600px){#df1-helm.shut{right:auto;width:auto;max-width:64px}}'
    ].join('');
    document.head.appendChild(s);
  }

  function build() {
    css();
    panel = document.createElement('div');
    panel.id = 'df1-helm';
    panel.className = 'scape-ui';          // the repo's room-UI class, so the gate hides it outside a room
    panel.innerHTML = '<div class="hd">'
      + '<button id="df1-helm-toggle" title="open / close the Helm (H)">⎈</button>'
      + ['helm', 'harness', 'travel', 'radar', 'shells', 'scale', 'voyage', 'scouts', 'mark'].map(function (f) {
        return '<button data-face="' + f + '"' + (f === face ? ' class="on"' : '') + '>'
          + f.toUpperCase() + '</button>';
      }).join('') + '</div><div class="bd" id="df1-helm-bd"></div>';
    document.body.appendChild(panel);
    panel.dataset.open = '0';
    panel.classList.add('shut');
    addEventListener('keydown', function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
      if (e.key === 'h' || e.key === 'H') API.open();
    });
    panel.querySelector('.hd').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'df1-helm-toggle') { API.open(); return; }
      face = b.getAttribute('data-face');
      panel.querySelectorAll('.hd button').forEach(function (x) {
        x.classList.toggle('on', x.getAttribute('data-face') === face); });
      draw();
    });
  }

  // The camera API is window.__fieldCam, NOT FieldOnionLayer. field-onion-layer.js exports two
  // different objects: FieldOnionLayer is {mount,unmount,update,goTo,setCamMode,CAM_MODES} while the
  // live camera state — and the shell getter added for this panel — live on __fieldCam. Reading the
  // wrong one returned no state at all and the helm reported "not mounted yet" forever, which looked
  // like a timing problem and was not.
  function onion() { return root.__fieldCam || null; }

  function esc(x) { return String(x == null ? '' : x)
    .replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function kv(k, v, cls) {
    return '<div class="kv"><b>' + k + '</b><span' + (cls ? ' class="' + cls + '"' : '') + '>'
      + v + '</span></div>';
  }

  // ◆ Scout face button helper — inline-styled button calling a vmScouts API
  function helmBtn(label, color, onclick) {
    return '<button onclick="' + onclick + '" style="padding:7px;border:1px solid ' + color + '44;border-radius:10px;background:' + color + '11;color:' + color + ';font:700 9px system-ui;cursor:pointer;text-transform:uppercase;letter-spacing:.04em;transition:.15s" onmouseover="this.style.borderColor=\'' + color + 'aa\'" onmouseout="this.style.borderColor=\'' + color + '44\'">' + label + '</button>';
  }

  function drawRadar(sh, shells, st) {
    var c = $('df1-helm-radar');
    if (!c) return;
    var g = c.getContext('2d'); if (!g) return;
    var W = c.width, H = c.height, cx = W / 2, cy = H / 2;
    g.clearRect(0, 0, W, H);
    if (!shells || !shells.length) return;
    var maxR = shells[shells.length - 1].r || 1;
    shells.forEach(function (S) {
      var rr = (S.r / maxR) * (Math.min(W, H) / 2 - 6);
      g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2);
      var on = sh && S.index === sh.index;
      g.strokeStyle = '#' + ('000000' + (S.color >>> 0).toString(16)).slice(-6);
      g.globalAlpha = on ? 0.95 : 0.22;
      g.lineWidth = on ? 2 : 1;
      g.stroke();
    });
    g.globalAlpha = 1;
    // where the camera is: bearing from the onion's own yaw, radius from its range
    if (st) {
      var a = (st.yaw || 0);
      var rr2 = Math.min(Math.min(W, H) / 2 - 6, ((st.dist || 0) / (maxR * 12)) * (Math.min(W, H) / 2 - 6));
      var px = cx + Math.sin(a) * rr2, py = cy - Math.cos(a) * rr2;
      g.beginPath(); g.arc(px, py, 3.2, 0, Math.PI * 2);
      g.fillStyle = '#ffd970'; g.fill();
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(px, py);
      g.strokeStyle = '#ffd97055'; g.lineWidth = 1; g.stroke();
    }
  }

  function draw() {
    var bd = $('df1-helm-bd'); if (!bd) return;
    var O = onion();
    var st = O && O.state ? O.state() : null;
    var sh = O && O.shell ? O.shell() : null;

    if (face === 'helm') {
      if (!st) { bd.innerHTML = '<div class="note">the onion layer has not mounted yet — no camera to report</div>'; return; }
      var bearing = degOf(st.yaw);
      bd.innerHTML = '<div class="big">' + pointOf(bearing) + ' ' + bearing.toFixed(0) + '°</div>'
        + kv('pitch', (st.pitch * 180 / Math.PI).toFixed(1) + '°')
        + kv('range', Math.round(st.dist))
        + kv('mode', modeName(st.mode))
        + kv('shell', sh ? sh.name : '—')
        + (sh ? kv('tone', sh.note + ' · ' + sh.freq + ' Hz') : '')
        + (sh && sh.deep ? '<div class="note">beyond Earth — a deep shell</div>' : '');
          // who else is in the field right now — from the presence service, not invented
      var whoLine = '';
      if (_hereAt && Date.now() - _hereAt < 60000) {
        whoLine = _here.length
          ? '<div class="kv"><b>here now</b><span>' + _here.map(function (h) {
              return esc(h.who); }).join(', ') + '</span></div>'
          : '<div class="kv"><b>here now</b><span style="color:#4a6a8a">only you</span></div>';
      }
      bd.innerHTML = whoLine + bd.innerHTML;
        } else if (face === 'harness') {
      // Plan 18 — personal layer: profile, spawn address, inventory, friends, invites.
      (async function () {
      var G = root.Dreamfield1Gate;
      if (!G) { bd.innerHTML = '<div class="note">Dreamfield1Gate module is not loaded</div>'; return; }
      var state = G.state ? G.state() : null;
      if (!state || !state.spawn) {
        bd.innerHTML = '<div class="note">No Gate record yet. Enter the Gate to receive a signed '
          + 'spatial address and a personal harness.</div>'
          + '<button class="df1-hud-btn" id="df1-helm-enter">Enter the Gate</button>';
        var bEnter = document.getElementById('df1-helm-enter');
        if (bEnter) bEnter.onclick = function () { G.enter().then(function () { API.face('harness'); }); };
        return;
      }
      var harness = G._harness || {};
      var profile = harness.profile || {};
      var social = harness.social || {};
      var items = (harness.inventory && harness.inventory.items) || [];
      // Phase 7: if we have a cached harness, try to merge the cross-pool inventory.
      if (G.crossInventory) {
        try {
          var cross = await G.crossInventory();
          if (cross && cross.ok && Array.isArray(cross.items)) items = cross.items;
        } catch (e) {}
      }
      var friends = (social.friends || []).slice(0, 12);
      var invites = (social.invites || []).slice(0, 6);
      var html = '<div class="big">' + esc(profile.displayName || state.name.slice(0, 16)) + '</div>'
        + kv('wt1', esc(state.name))
        + kv('address', esc(state.spawn.address))
        + kv('inventory', items.length + ' item(s)')
        + kv('friends', friends.length)
        + (friends.length ? '<div class="note">' + friends.map(esc).join(', ') + '</div>' : '');
      if (invites.length) {
        html += '<div class="note" style="margin-top:6px">Active invites:</div>'
          + invites.map(function (inv) { return '<div class="kv"><b>' + esc(inv.id.slice(0, 16)) + '…</b>'
            + '<span>uses ' + inv.uses + '/' + inv.maxUses + '</span></div>'; }).join('');
      }
      html += '<div class="note" style="margin-top:6px">Inventory (' + items.length + '):</div>'
        + items.map(function (it) {
          return '<div class="kv">'
            + '<b>' + esc(it.kind) + '</b>'
            + '<span><a href="' + esc(it.url) + '" target="_blank" style="color:#8fdccd">' + esc(it.name) + '</a> '
            + (it.source ? '<small style="color:#5a6a7a">(' + esc(it.source) + ')</small>' : '')
            + '</span>'
            + (friends.length ? '<button class="df1-hud-btn" style="padding:2px 6px;font-size:9px;min-height:auto" onclick="Dreamfield1Helm.giveItem(\'' + esc(it.id) + '\')">give</button>' : '')
            + '</div>';
        }).join('')
        + (friends.length ? '<div class="note" style="margin-top:4px">Select friend: '
          + '<select id="df1-helm-give-friend">' + friends.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join('') + '</select>'
          + '</div>' : '')
        + '<button class="df1-hud-btn" id="df1-helm-cert">Export birth cert</button>'
        + '<div class="invite-row"><input id="df1-helm-cert-paste" placeholder="paste foreign cert json" />'
        + '<button id="df1-helm-federate">federate</button></div>'
        + '<button class="df1-hud-btn" id="df1-helm-spawn">Return to Gate spawn</button>'
        + '<button class="df1-hud-btn" id="df1-helm-invite">Mint friend invite</button>'
        + '<div class="invite-row"><input id="df1-helm-invite-id" placeholder="paste invite id" />'
        + '<button id="df1-helm-accept">accept</button></div>'
        // ── Plan 24: IDENTITY RECOVERY ──
        + '<hr style="border:0;border-top:1px solid #1a2a3a;margin:10px 0">'
        + '<div class="note" style="margin-bottom:4px;color:#8a7a4a">⚠ Your key is your identity — export a recovery blob or you cannot be recovered.</div>'
        + '<button class="df1-hud-btn" id="df1-helm-export-key">⬇ Export recovery key</button>'
        + '<button class="df1-hud-btn" id="df1-helm-import-key">⬆ Import recovery key</button>'
        + '<div id="df1-helm-import-area" style="display:none;margin-top:6px">'
        + '<textarea id="df1-helm-import-blob" placeholder="paste recovery blob JSON..." '
        + 'style="width:100%;height:60px;background:rgba(0,0,0,.3);border:1px solid #2a4a6a;border-radius:6px;color:#bfe9f5;font:9px monospace;padding:6px;resize:vertical"></textarea>'
        + '<button class="df1-hud-btn" id="df1-helm-restore" style="margin-top:4px">Restore identity</button>'
        + '</div>';
      bd.innerHTML = html;
      var bSpawn = document.getElementById('df1-helm-spawn');
      if (bSpawn) bSpawn.onclick = function () { G.spawn(); };
      var bInvite = document.getElementById('df1-helm-invite');
      if (bInvite) bInvite.onclick = function () { bInvite.disabled = true; G.invite().finally(function () { bInvite.disabled = false; API.face('harness'); }); };
      var bAccept = document.getElementById('df1-helm-accept');
      var inId = document.getElementById('df1-helm-invite-id');
      if (bAccept && inId) bAccept.onclick = function () {
        var id = inId.value.trim(); if (!id) return;
        bAccept.disabled = true; G.acceptInvite(id).finally(function () { bAccept.disabled = false; inId.value = ''; API.face('harness'); });
      };
      var bCert = document.getElementById('df1-helm-cert');
      if (bCert) bCert.onclick = function () {
        bCert.disabled = true;
        G.exportCert().then(function (cert) {
          bCert.disabled = false;
          if (!cert) return;
          try { navigator.clipboard.writeText(JSON.stringify(cert)); toast('📋 birth cert copied'); } catch (e) { toast(cert.statement); }
        }).catch(function () { bCert.disabled = false; });
      };
      var bFed = document.getElementById('df1-helm-federate');
      var inCert = document.getElementById('df1-helm-cert-paste');
      if (bFed && inCert) bFed.onclick = function () {
        var txt = inCert.value.trim(); if (!txt) return;
        var parsed = null;
        try { parsed = JSON.parse(txt); } catch (e) { toast('invalid cert JSON'); return; }
        if (!parsed || !parsed.cert || !parsed.sig) { toast('cert needs .cert and .sig (certSig)'); return; }
        bFed.disabled = true;
        G.federate(parsed.cert, parsed.sig).finally(function () { bFed.disabled = false; inCert.value = ''; API.face('harness'); });
      };
      // Refresh harness data in background so the panel is not stale.
      G.loadHarness().then(function (h) { if (h && h.ok) API.face('harness'); });

      // ── Plan 24: identity recovery handlers ──
      var bExport = document.getElementById('df1-helm-export-key');
      if (bExport) bExport.onclick = async function () {
        bExport.disabled = true;
        try {
          if (!root.Identikey || !root.Identikey.exportKey) { toast('IdentiKey module missing'); return; }
          var blob = await root.Identikey.exportKey();
          if (!blob) { toast('export failed'); return; }
          // trigger download
          var json = JSON.stringify(blob, null, 2);
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
          a.download = 'dreamfield-recovery-' + (blob.name || 'key') + '.json';
          document.body.appendChild(a); a.click(); a.remove();
          toast('⬇ recovery key downloaded — store it safely');
        } catch (e) { toast('export error: ' + (e.message || e)); }
        finally { bExport.disabled = false; }
      };

      var bImport = document.getElementById('df1-helm-import-key');
      var importArea = document.getElementById('df1-helm-import-area');
      if (bImport && importArea) bImport.onclick = function () {
        importArea.style.display = importArea.style.display === 'none' ? 'block' : 'none';
      };

      var bRestore = document.getElementById('df1-helm-restore');
      var importBlob = document.getElementById('df1-helm-import-blob');
      if (bRestore && importBlob) bRestore.onclick = async function () {
        var txt = importBlob.value.trim(); if (!txt) { toast('paste a recovery blob first'); return; }
        bRestore.disabled = true;
        try {
          var blob = JSON.parse(txt);
          var result = await root.Identikey.restore(blob, { confirm: true });
          if (!result || !result.ok) { toast('restore failed: ' + (result && result.why || 'unknown')); return; }
          toast('🔑 identity restored: ' + result.short + ' — re-entering gate...');
          var state = await G.enter();
          if (state) API.face('harness');
        } catch (e) { toast('invalid blob: ' + (e.message || e)); }
        finally { bRestore.disabled = false; }
      };

      return;
      })();
    } else if (face === 'travel') {
      // ── WHERE AM I, AND HOW DO I LEAVE ────────────────────────────────────────────────────────
      // This face absorbs field-cockpit.js. That panel was never a readout — it was the TRAVEL console
      // (NIGHT frames the night side, CLOSE/WIDE set camera distance, SPIN toggles the drift), sitting
      // as a 2nd panel on a page already carrying 31. Master's framing is the right one: translation of
      // space, positioning, direction, and modes of travelling belong together with the address you are
      // travelling FROM.
      //
      // The rung buttons are the part that only exists because field-lexicon does: the ladder is
      // derived, so "go to the body rung" is a real destination rather than a magic number. Travelling
      // BY SCALE is the move this project has been describing for months and never offered as a control.
      var C = root.__fieldCam;
      if (!C) { bd.innerHTML = '<div class="note">the camera has not mounted yet</div>'; return; }
      var st = C.state ? C.state() : null;
      var L = root.FieldLexicon;
      var dist = st && st.dist ? st.dist : 0;
      var km = L ? dist * L.kmPerUnit('observer') : 0;
      var spoken = (L && km > 0) ? L.speak(km) : null;
      var shell = (C.shell && C.shell()) || null;

      // WHAT ARE YOU FLYING WITH? On a Quest this is the difference between offering a thumbstick and
      // offering a mouse cursor. InputCheck reads XR input sources for hands/controllers — they do NOT
      // appear in getGamepads() inside a session — and says WHY it chose, so a wrong guess is arguable
      // rather than mysterious.
      var IC = root.InputCheck;
      var sn = IC ? IC.snapshot() : null;
      var sch = (IC && sn) ? IC.scheme(sn) : null;
      var inputLine = sch
        ? '<div class="kv"><b>flying with</b><span>' + esc(sch.label) + '</span></div>'
          + '<div class="kv"><b>move</b><span>' + esc(sch.move) + '</span></div>'
          + (sn.gamepads && !sn.gamepads.trustworthy && sn.gamepads.count === 0 && !(sn.xr && sn.xr.active)
              ? '<div class="note">no controller seen yet — browsers hide gamepads until a button is '
                + 'pressed, so press one and this will change</div>' : '')
        : '';

      var addr = inputLine
        + '<div class="kv"><b>rung</b><span>' + (spoken ? esc(spoken.rung) : '—') + '</span></div>'
        + '<div class="kv"><b>range</b><span>' + (spoken && spoken.registers[0]
            ? esc(spoken.registers[0].text) : Math.round(dist) + ' units') + '</span></div>'
        + '<div class="kv"><b>inside</b><span>' + (shell ? esc(shell.name) : 'open space') + '</span></div>'
        + (spoken && spoken.light ? '<div class="kv"><b>light</b><span>' + esc(spoken.light.text)
            + '</span></div>' : '');

      // travel by rung — each button goes to a distance that actually lands on that rung
      var rungs = L ? L.RUNGS : [];
      var ladder = rungs.map(function (r) {
        var on = spoken && spoken.rung === r;
        return '<button class="df1-go' + (on ? ' on' : '') + '" data-rung="' + esc(r) + '">'
          + esc(r) + '</button>';
      }).join('');

      bd.innerHTML = addr
        + '<div class="note" style="margin-top:6px">travel by scale — each rung is a real place on the '
        + 'ladder, not a zoom preset</div>'
        + '<div class="df1-goes">' + ladder + '</div>'
        + '<div class="df1-goes" style="margin-top:6px">'
        + '<button class="df1-go" data-cam="close">close</button>'
        + '<button class="df1-go" data-cam="wide">wide</button>'
        + '<button class="df1-go" data-cam="night">night side</button>'
        + '<button class="df1-go' + (st && st.autoSpin ? ' on' : '') + '" data-cam="spin">drift</button>'
        + '</div>';

      Array.prototype.forEach.call(bd.querySelectorAll('[data-rung]'), function (b) {
        b.onclick = function () {
          var r = b.getAttribute('data-rung');
          if (!L || !C.look) return;
          // Land in the MIDDLE of the rung rather than at its edge, so arriving does not immediately
          // read as the next rung along.
          var kmTarget = L.kmPerUnit(r) * 300;
          C.look(null, null, kmTarget / L.kmPerUnit('observer'));
          setTimeout(function () { API.face('travel'); }, 700);
        };
      });
      Array.prototype.forEach.call(bd.querySelectorAll('[data-cam]'), function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-cam');
          if (k === 'close' && C.look) C.look(null, null, 130);
          if (k === 'wide' && C.look) C.look(null, null, 520);
          if (k === 'night') { var sun = root.__fieldSuntrack; if (sun && sun.frameNightSide) sun.frameNightSide(); }
          if (k === 'spin' && C.setAutoSpin) C.setAutoSpin(!(C.state() || {}).autoSpin);
          setTimeout(function () { API.face('travel'); }, 400);
        };
      });
      return;
} else if (face === 'radar') {
      if (!bd.querySelector('canvas')) {
        bd.innerHTML = '<canvas id="df1-helm-radar" width="150" height="150"></canvas>'
          + '<div class="kv"><b>shell</b><span id="df1-helm-rs">—</span></div>'
          + '<div class="kv"><b>of</b><span id="df1-helm-rn">—</span></div>';
      }
      drawRadar(sh, O && O.shells ? O.shells() : [], st);
      var a = $('df1-helm-rs'), b = $('df1-helm-rn');
      if (a) a.textContent = sh ? sh.name : '—';
      if (b) b.textContent = sh ? (sh.index + 1) + ' / ' + sh.count : '—';
    } else if (face === 'shells') {
      // Replaces df-onion-layers. The Helm may only stand a panel down if it OFFERS that panel's
      // function — consolidating something whose job nothing else does is removing a feature, which
      // roadmap D explicitly forbids. This face is what earns the right to hide the layers panel.
      var sh2 = O && O.shells ? O.shells() : [];
      if (!sh2.length) { bd.innerHTML = '<div class="note">the shell stack has not mounted yet</div>'; return; }
      var cur = O && O.shell ? O.shell() : null;
      bd.innerHTML = sh2.map(function (L) {
        var on = cur && L.index === cur.index;
        return '<div class="kv"' + (on ? ' style="color:#ffd970"' : '') + '><b>'
          + (on ? '▸ ' : '&nbsp;&nbsp;') + esc(L.name) + '</b><span>'
          + Math.round(L.r) + (L.deep ? ' · deep' : '') + '</span></div>';
      }).join('')
        + '<div class="note">' + sh2.length + ' shells, innermost first. Highlighted is the one the '
        + 'camera is inside. Radii are in scene units.</div>';
    } else if (face === 'scale') {
      // The trinocular is a SCALE instrument, so its switch lives with the scale readout rather than
      // becoming a 32nd floating panel. Off by default: it costs one extra scene render per frame.
      var T = root.FieldTrinocular;
      if (T) {
        bd.innerHTML = '<div class="kv"><b>trinocular</b><span id="df1-tri-btn" style="cursor:pointer;'
          + 'color:' + (T.enabled ? '#ffd970' : '#4a6a8a') + '">' + (T.enabled ? 'ON — three eyes' : 'OFF — tap to open')
          + '</span></div>'
          + '<div class="note">Three views of the same look direction, one rung apart: what you are '
          + 'inside of, where you are, and what you are lost in. Costs one extra render per frame.</div>';
        var tb = document.getElementById('df1-tri-btn');
        if (tb) tb.onclick = function () { T.toggle(); API.face('scale'); };
        return;
      }
      // THE LEXICON COMPASS. Master: "space scale is the language of the universe… a bridge system to
      // the earth and cosmos." This face shows the ladder and speaks landmarks in every register that
      // is meaningful for them. It does NOT pretend the renderer uses the rungs yet — that is phase 2,
      // and claiming otherwise would make the readout a decoration.
      var LX = root.FieldLexicon;
      if (!LX) { bd.innerHTML = '<div class="note">field-lexicon.js is not loaded</div>'; return; }
      var marks = [
        ['Earth radius', LX.EARTH_R_KM],
        ['the Moon', LX.MOON_A_KM],
        ['the Sun', LX.AU_KM],
        ['Neptune', 30.07 * LX.AU_KM],
        ['Proxima', 4.246 * LX.LY_KM]
      ];
      var rows = LX.RUNGS.map(function (rg) {
        return kv(rg, LX.FRAMES[rg].label.replace('1 unit = ', ''),
          rg === 'local' ? 'big' : '');
      }).join('');
      var spoken = marks.map(function (m) {
        var sp = LX.speak(m[1]);
        var best = sp.registers[sp.registers.length - 1];
        return '<div class="kv"><b>' + m[0] + '</b><span>' + (best ? best.text : '—')
          + ' · ' + sp.light.text + '</span></div>'
          + '<div class="rr2">rung: ' + sp.rung + '</div>';
      }).join('');
      bd.innerHTML = '<div class="note" style="margin:0 0 6px">THE LADDER — four frames, so a scene never '
        + 'spans the 7e11 range where float32 depth dies</div>' + rows
        + '<div class="note" style="margin:8px 0 4px">SPOKEN</div>' + spoken
        + (function () {
          var out = '';
          var M = root.FieldMoon;
          if (M && M.status && M.status()) {
            var ms = M.status();
            out += '<div class="note" style="margin:8px 0 4px">THE MOON — true scale, nothing magnified</div>'
              + kv('distance', Math.round(ms.distanceKm).toLocaleString() + ' km')
              + kv('drawn at', Math.round(ms.distanceUnits) + ' units, r ' + ms.radiusUnits.toFixed(2))
              + kv('apparent', (ms.angularDiameterDeg * 60).toFixed(1) + '′')
              + kv('libration', ms.librationLonDeg.toFixed(1) + '° / ' + ms.librationLatDeg.toFixed(1) + '°')
              + kv('lit', Math.round(ms.illuminated * 100) + '%')
              + (M.visibleSites ? kv('sites seen', M.visibleSites().length + ' of '
                  + (root.FieldMoonSites ? root.FieldMoonSites.SITES.length : '?')) : '');
          }
          var W = root.FieldWobble;
          if (W && W.poleAt) {
            var pw = W.poleAt(new Date());
            out += '<div class="note" style="margin:8px 0 4px">POLAR MOTION — AGB1, data rating 1</div>'
              + kv('pole offset', pw.radiusArcsec.toFixed(3) + '″')
              + kv('on the ground', pw.metres.toFixed(1) + ' m')
              + '<div class="note">Real and measured — Corliss rates the DATA 1 and the anomaly 3. '
              + 'It is a readout because it is <b>invisible</b>: that wander is under a hundredth of a '
              + 'pixel here, so drawing it would be false precision. Illustrative two-term model, not '
              + 'IERS Bulletin A.</div>';
          }
          return out;
        })()
        + '<div class="note">The local rung shares the body unit deliberately: 1000 km is the only scale '
        + 'at which a planet\'s radius AND its moons\' orbits are both the published numbers. '
        + '<b>V01\'s renderer does not use these rungs yet</b> — that is the next phase.</div>';
    } else if (face === 'voyage') {
      var V = root.Voyage;
      if (!V) { bd.innerHTML = '<div class="note">field-voyage.js is not loaded on this page</div>'; return; }
      var pos = null;
      try { pos = V.pos && V.pos(); } catch (e) { pos = null; }
      var helm = document.getElementById('voyage-helm');
      bd.innerHTML = kv('module', 'Voyage')
        + kv('helm panel', helm ? 'mounted' : 'not mounted')
        + (pos && typeof pos === 'object'
          ? kv('position', [pos.x, pos.y, pos.z].map(function (v) {
            return typeof v === 'number' ? v.toFixed(1) : '—'; }).join(', '))
          : kv('position', pos == null ? 'idle' : String(pos).slice(0, 22)))
        + '<div class="note">The voyage helmet keeps its own panel. This face reports it rather than '
        + 'replacing it — consolidating a surface should not delete a working one.</div>';
    } else if (face === 'scouts') {
      var S = root.__vmScouts;
      if (!S) { bd.innerHTML = '<div class="note">VM Scouts module not loaded. dreamfield1-vm-scouts.js required.</div>'; return; }
      var flocking = S.isFlocking();
      var warp = S.getWarp ? S.getWarp() : 'cruise';
      var comms = S.getComms ? S.getComms() : 'all';
      var speed = S.getSpeed ? S.getSpeed() : 1.0;
      var radius = S.getFlockRadius();
      var scouts = S.getScouts();
      var scoutCount = Object.keys(scouts).length;
      var running = 0, pending = 0, failed = 0;
      Object.values(scouts).forEach(function (sc) {
        var st = (sc.data && sc.data.state) || 'unknown';
        if (st === 'running') running++;
        else if (st === 'pending') pending++;
        else if (st === 'failed') failed++;
      });

      // ── Scout summary ──
      var html = kv('scouts', scoutCount + ' active')
        + kv('running', '<span style="color:#3ddc5c">' + running + '</span>')
        + kv('pending', '<span style="color:#f5c518">' + pending + '</span>')
        + kv('failed', '<span style="color:#e5484d">' + failed + '</span>')
        + kv('flock', flocking ? '<span style="color:#00d4ff">● summoned</span>' : '<span style="color:#445566">○ orbiting</span>')
        + kv('travel', warp)
        + kv('comms', comms)
        + kv('formation', S.getFormation ? S.getFormation() : 'sphere');

      // ── Warden alerts ──
      var alerts = S.getAlerts ? S.getAlerts() : [];
      if (alerts.length > 0) {
        html += '<div style="margin:6px 0;padding:6px;border:1px solid #e5484d33;border-radius:8px;background:rgba(229,72,77,.06)">';
        html += '<div style="font-size:9px;color:#e5484d;font-weight:700;margin-bottom:3px">⚠ WARDEN ALERTS (' + alerts.length + ')</div>';
        alerts.slice(0, 3).forEach(function (a) {
          html += '<div style="font-size:9px;color:#e5484d">' + a.message + '</div>';
        });
        html += '</div>';
      }

      // ── Main action buttons ──
      html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:10px 0">';
      html += helmBtn(flocking ? '🪽 Disperse' : '🪽 Summon', flocking ? '#445566' : '#00d4ff', 'S.' + (flocking ? 'disperse' : 'summon') + '()');
      html += helmBtn('✦ Teleport', '#f5a050', 'S.teleportScouts()');
      html += helmBtn('📍 Rally', '#00d4ff', 'S.rallyScouts()');
      html += helmBtn('📡 Broadcast', '#3ddc5c', 'S.broadcast()');
      html += '</div>';

      // ── Formation presets (Phase F) ──
      html += '<div style="font-size:9px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:8px 0 4px">Formation</div>';
      html += '<div style="display:flex;gap:4px">';
      ['sphere', 'line', 'wedge', 'ring'].forEach(function (f) {
        var active = (S.getFormation ? S.getFormation() : 'sphere') === f;
        html += '<button onclick="window.__vmScouts.setFormation(\'' + f + '\')" style="flex:1;padding:4px;border:1px solid ' + (active ? '#00d4ff88' : '#24405c') + ';border-radius:6px;background:' + (active ? 'rgba(0,212,255,.15)' : 'rgba(10,20,30,.6)') + ';color:' + (active ? '#00d4ff' : '#7fa8c8') + ';font:600 8px system-ui;cursor:pointer">' + f + '</button>';
      });
      html += '</div>';

      // ── Travel mode ──
      html += '<div style="font-size:9px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:8px 0 4px">Travel Mode</div>';
      html += '<div style="display:flex;gap:4px">';
      ['cruise', 'warp', 'teleport'].forEach(function (mode) {
        var icons = { cruise: '🚀', warp: '⚡', teleport: '✦' };
        var active = warp === mode;
        html += '<button onclick="window.__vmScouts.setWarp(\'' + mode + '\')" style="flex:1;padding:5px;border:1px solid ' + (active ? '#f5a05088' : '#24405c') + ';border-radius:8px;background:' + (active ? 'rgba(245,160,80,.15)' : 'rgba(10,20,30,.6)') + ';color:' + (active ? '#f5a050' : '#7fa8c8') + ';font:600 9px system-ui;cursor:pointer">' + icons[mode] + ' ' + mode + '</button>';
      });
      html += '</div>';

      // ── Comms channel ──
      html += '<div style="font-size:9px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:8px 0 4px">Comms Channel</div>';
      html += '<div style="display:flex;gap:3px;flex-wrap:wrap">';
      ['all', 'percy', 'drxr', 'xibu', 'merlin'].forEach(function (ch) {
        var active = comms === ch;
        html += '<button onclick="window.__vmScouts.setComms(\'' + ch + '\')" style="flex:1;padding:4px;border:1px solid ' + (active ? '#b388ff88' : '#24405c') + ';border-radius:6px;background:' + (active ? 'rgba(179,136,255,.15)' : 'rgba(10,20,30,.6)') + ';color:' + (active ? '#b388ff' : '#7fa8c8') + ';font:600 8px system-ui;cursor:pointer;min-width:36px">' + ch + '</button>';
      });
      html += '</div>';

      // ── Sliders ──
      html += '<div style="margin:8px 0"><div style="font-size:9px;color:#5a8a9a;margin-bottom:3px">Flock Speed</div>';
      html += '<div style="display:flex;align-items:center;gap:6px"><input type="range" min="0.1" max="5" step="0.1" value="' + speed + '" style="flex:1;accent-color:#00d4ff" onchange="window.__vmScouts.setSpeed(this.value)"><span style="color:#bfe9f5;font-size:9px;width:28px">' + speed.toFixed(1) + 'x</span></div></div>';

      html += '<div style="margin:4px 0"><div style="font-size:9px;color:#5a8a9a;margin-bottom:3px">Flock Spread</div>';
      html += '<div style="display:flex;align-items:center;gap:6px"><input type="range" min="3" max="30" step="1" value="' + radius + '" style="flex:1;accent-color:#00d4ff" onchange="window.__vmScouts.setFlockRadius(this.value)"><span style="color:#bfe9f5;font-size:9px;width:28px">' + radius + 'u</span></div></div>';

      // ── Scout list ──
      html += '<div style="font-size:9px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:10px 0 4px">Scout Registry</div>';
      html += '<div style="max-height:140px;overflow:auto;border:1px solid #24405c;border-radius:8px;padding:4px">';
      Object.values(scouts).slice(0, 12).forEach(function (sc) {
        var id = (sc.data && sc.data.vm_id) || sc.id || '?';
        var st = (sc.data && sc.data.state) || 'unknown';
        var ip = (sc.data && sc.data.guest_ip) || '—';
        var col = st === 'running' ? '#3ddc5c' : st === 'failed' ? '#e5484d' : '#f5c518';
        var role = S.getRole ? S.getRole(id) : 'sentinel';
        var roles = S.getRoles ? S.getRoles() : {};
        var ri = roles[role] ? roles[role].icon : '●';
        var rc = roles[role] ? '#' + roles[role].color.toString(16).padStart(6, '0') : '#00d4ff';
        var pulse = S.getHeartbeatPulse ? S.getHeartbeatPulse(id) : 1;
        var pulseIcon = pulse === 1 ? '●' : pulse === 0.5 ? '◐' : '○';
        html += '<div style="display:flex;align-items:center;gap:5px;padding:2px 0;font-size:9px;border-bottom:1px solid #1c2a3a22">';
        html += '<span style="color:' + col + '">' + pulseIcon + '</span>';
        html += '<span style="color:' + rc + '" title="' + role + '">' + ri + '</span>';
        html += '<span style="color:#bfe9f5;font-weight:600">' + id.slice(0, 8) + '</span>';
        html += '<span style="color:#445566;font-size:8px">' + ip + '</span>';
        html += '<span style="flex:1"></span>';
        // Role selector dropdown
        html += '<select onchange="window.__vmScouts.setRole(\'' + id + '\',this.value)" style="font-size:7px;background:#0d1520;border:1px solid #24405c;border-radius:4px;color:#7fa8c8;padding:1px 2px;cursor:pointer">';
        Object.keys(roles).forEach(function (rk) {
          html += '<option value="' + rk + '"' + (role === rk ? ' selected' : '') + '>' + roles[rk].label + '</option>';
        });
        html += '</select> ';
        html += '<button onclick="window.__vmScouts.orbitScout(\'' + id + '\')" style="padding:1px 5px;border:1px solid #00d4ff22;border-radius:4px;background:rgba(0,212,255,.08);color:#00d4ff;font:600 8px system-ui;cursor:pointer">orbit</button>';
        html += '</div>';
      });
      if (scoutCount > 12) html += '<div style="color:#445566;font-size:8px;text-align:center;padding:4px">+' + (scoutCount - 12) + ' more</div>';
      html += '</div>';

      // ── U1: Perception grid — scout-eye thumbnails ──
      if (S.hasPerception && S.hasPerception()) {
        var thumbHtml = '';
        var gotThumb = false;
        Object.keys(scouts).slice(0, 8).forEach(function (id) {
          var t = S.getPerceptionThumb(id);
          if (!t) return;
          gotThumb = true;
          thumbHtml +=
            '<div style="text-align:center">' +
              '<img src="' + t + '" onclick="window.__vmScouts.viewScoutEyes(\'' + id + '\')" ' +
              'style="width:56px;height:56px;object-fit:cover;border:1px solid #00d4ff33;border-radius:6px;cursor:pointer;background:#000" ' +
              'title="👁 ' + id.slice(0, 8) + ' eyes">' +
              '<div style="font-size:7px;color:#7fa8c8;margin-top:2px">' + id.slice(0, 8) + '</div>' +
            '</div>';
        });
        if (gotThumb) {
          html += '<div style="font-size:9px;color:#5a8a9a;text-transform:uppercase;letter-spacing:.4px;margin:10px 0 4px">👁 Perception Grid</div>';
          html += '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">' + thumbHtml + '</div>';
          html += '<div style="font-size:7px;color:#445566;margin-top:3px">tap a scout to see through its eyes (5s)</div>';
        }
      }

      // ── Refresh button ──
      html += '<button onclick="window.__vmScouts.fetchTensor()" style="width:100%;padding:6px;margin-top:6px;border:1px solid #24405c;border-radius:8px;background:rgba(10,20,30,.6);color:#7fa8c8;font:600 9px system-ui;cursor:pointer">⟳ Refresh Scout Registry</button>';

      bd.innerHTML = html;

    } else {
      // MARK
      var xr = (navigator.xr && typeof navigator.xr.isSessionSupported === 'function');
      bd.innerHTML = (mark
        ? kv('wt1', mark.wt1.slice(0, 16) + '…')
          + kv('spawned in', mark.shell || '—')
          + kv('bearing', mark.bearing + '° ' + pointOf(mark.bearing))
          + kv('pitch', mark.pitch + '°')
          + kv('range', mark.range)
          + kv('at', (mark.at || '').replace('T', ' ').slice(0, 16))
        : '<div class="note">No spawn mark yet. It is written once the sovereign key and the shell '
          + 'stack are both available — a mark without an identity is a guess, not a mark.</div>')
        + '<div class="note">' + (xr ? 'This browser can offer an immersive session (navigator.xr). '
          : 'No navigator.xr here — no immersive session available. ')
        + 'This panel is DOM, therefore monoscopic; a dual-binocular helm has to be drawn in-world, '
        + 'which is a separate build.</div>'
        + '<div class="note warn">Stored locally under your key only. Nothing is sent — there is no '
        + 'endpoint for spawn marks yet.</div>';
    }
  }

  // Record where this identity entered space. Once per key: a mark is the FIRST entry, and overwriting
  // it on every reload would turn a memory into a live position readout, which is what HELM already is.
  async function stamp() {
    if (mark) return mark;
    var O = onion(); if (!O || !O.shell) return null;
    var sh = O.shell(); var st = O.state ? O.state() : null;
    if (!sh || !st) return null;                       // not mounted yet — try again on the next tick
    if (!me) {
      var ik = root.Identikey;
      if (!ik || !ik.mine) return null;
      try { me = await ik.mine(); } catch (e) { me = null; }
      if (!me || !me.name) return null;                // no key, no mark. Never a placeholder identity.
    }
    var key = markKey(me.name);
    try {
      var saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.wt1) { mark = saved; draw(); return mark; }
    } catch (e) { /* unreadable stored mark — fall through and write a fresh one */ }
    mark = makeMark({ wt1: me.name, shell: sh.name, shellIndex: sh.index,
      bearing: degOf(st.yaw), pitch: st.pitch * 180 / Math.PI, range: st.dist,
      at: new Date().toISOString() });
    if (mark) { try { localStorage.setItem(key, JSON.stringify(mark)); } catch (e) { /* private mode */ } }
    draw();
    return mark;
  }

  // ── CONSOLIDATION — the part that makes this a Helm rather than a 27th panel ──────────────────
  // Measured on desktop: every candidate seat for a 268x170 panel is already occupied — left-upper by
  // df-onion-shell/df-note/df-onion-radar, left-mid by df-onion-radio/df-cr-freq, bottom-centre by the
  // cockpit and orrery, right-lower by cockpit/ff-pad/ff-assist. There is no free space, and adding a
  // floating panel to a page whose problem IS floating panels was the wrong move.
  // So the Helm STANDS DOWN the panels it consolidates while it is open, and restores them exactly when
  // it closes. Consolidation, reversible, losing no feature — which is what roadmap D asks for.
  // Only panels whose function the Helm ACTUALLY OFFERS. Consolidating a panel whose job nothing
  // else does is removing a feature, not tidying — roadmap D says tidy "without removing features".
  //   shell/radar/tele → the HELM and RADAR faces
  //   radio            → telemetry, folded into HELM
  //   layers           → the SHELLS face, added for exactly this reason
  //   cam              → the HELM face already reports mode, bearing, pitch and range
  // NOT consolidated: df-onion-satlas (the satellite atlas — the Helm offers nothing equivalent, so
  // hiding it would cost a feature) and df-onion-flash (transient, not a panel).
  // ── WHO IS HERE ─────────────────────────────────────────────────────────────────────────────────
  // server/services/field-presence.js has been running since Phase C with NO consumer on this page:
  // POST {who,pos,state} heartbeat, GET ?me= returns everyone seen in the last 30s. It is ephemeral and
  // in-memory by design — "no tracking stored, pure now". This reads it. No new panel, no second avatar
  // system (field-crew.js already owns WS avatars); just a line on a face that already exists.
  var _here = [], _hereAt = 0;
  function pollPresence() {
    if (typeof fetch !== 'function') return;
    var me = 'df1-' + (root.__df1Me || 'viewer');
    fetch('/api/dreamfield/presence?me=' + encodeURIComponent(me))
      .then(function (r) { return r.json(); })
      .then(function (j) { _here = (j && j.here) || []; _hereAt = Date.now(); })
      .catch(function () { _here = []; });
  }
  function beat() {
    if (typeof fetch !== 'function') return;
    var c = root.__fieldCam && root.__fieldCam.state ? root.__fieldCam.state() : null;
    var p = (c && c.pos) ? c.pos : [0, 0, 0];
    fetch('/api/dreamfield/presence', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who: 'df1-' + (root.__df1Me || 'viewer'), pos: p, state: 'dreamfield1' })
    }).catch(function () {});
  }

  var CONSOLIDATES = ['df-onion-shell', 'df-onion-radar', 'df-onion-tele', 'df-onion-radio',
    'df-onion-layers', 'df-onion-cam',
    // field-cockpit.js's panel. Its travel controls (night/close/wide/spin) are the TRAVEL face now,
    // so standing it down removes a panel without removing a capability — the rule this list follows.
    'cockpit'];
  var stood = [];

  function standDown() {
    if (stood.length) return;
    CONSOLIDATES.forEach(function (id) {
      var el = $(id);
      if (!el) return;                                   // absent is fine — never assume a panel exists
      var cs = getComputedStyle(el);
      if (cs.display === 'none') return;                 // already hidden by someone else; leave it be
      stood.push({ el: el, prev: el.style.display || '' });
      el.style.display = 'none';
    });
  }
  function standUp() {
    stood.forEach(function (r) { r.el.style.display = r.prev; });
    stood = [];
  }
  API.consolidated = function () { return stood.length; };

  // The auto-arranger owns placement, so the Helm does not argue with it — it accepts the seat and then
  // CLAMPS itself into view if opening would push it off an edge. Measured: placed at top 768 in a 900px
  // viewport, opening grew the panel to 970 and the bottom 70px were unreachable. Clamping after the
  // layout settles is the only point at which the real height is known.
  function clampIntoView() {
    if (!panel) return;
    var r = panel.getBoundingClientRect();
    var M = 8;
    if (r.height > 0 && r.bottom > innerHeight - M) {
      var top = Math.max(M, innerHeight - M - r.height);
      panel.style.top = top + 'px';
      panel.style.bottom = 'auto';
    }
    r = panel.getBoundingClientRect();
    if (r.right > innerWidth - M) {
      panel.style.left = Math.max(M, innerWidth - M - r.width) + 'px';
      panel.style.right = 'auto';
    }
    if (r.left < 0) { panel.style.left = M + 'px'; panel.style.right = 'auto'; }
    if (panel.getBoundingClientRect().top < 0) { panel.style.top = M + 'px'; panel.style.bottom = 'auto'; }
  }
  API.clampIntoView = clampIntoView;

  API.open = function (on) {
    if (!panel) return API;
    var want = on === undefined ? panel.dataset.open !== '1' : !!on;
    panel.dataset.open = want ? '1' : '0';
    panel.classList.toggle('shut', !want);
    if (want) standDown(); else standUp();
    // after the body is shown the height is real; clamp on the next frame, not before
    requestAnimationFrame(function () { requestAnimationFrame(clampIntoView); });
    var t = $('df1-helm-toggle'); if (t) t.textContent = want ? '⎈' : '⎈';
    if (t) t.title = want ? 'close the Helm and restore the separate panels (H)'
      : 'open the Helm — the panels it replaces stand down (H)';
    draw();
    return API;
  };

  API.mount = function () {
    if (mounted) return API;
    mounted = true;
    build();
    draw();
    // The arranger re-applies its inline top AFTER open, so a one-shot clamp gets overwritten —
    // measured: clamped to bottom 892, and the panel was back at bottom 970 a moment later. Clamping
    // in the tick means whoever moves it last, the panel still ends up reachable.
    var _pt = 0;
    timer = setInterval(function () {
      draw();
      if (!mark) stamp();
      if (panel && panel.dataset.open === '1') clampIntoView();
      // Presence rides the tick that already exists rather than starting a third timer. Every 10s:
      // TTL is 30s, so three beats cover it, and a page left open does not hammer the endpoint.
      if (Date.now() - _pt > 10000) { _pt = Date.now(); beat(); pollPresence(); }
    }, 500);
    addEventListener('resize', clampIntoView, { passive: true });
    stamp();
    return API;
  };
  API.unmount = function () {
    clearInterval(timer); timer = 0;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; mounted = false;
  };
  API.face = function (f) { if (f) { face = f; draw(); } return face; };
  API.mark = function () { return mark; };
  API.stamp = stamp;
  API.isMounted = function () { return mounted; };
  API.giveItem = async function (itemId) {
    var sel = document.getElementById('df1-helm-give-friend');
    var to = sel ? sel.value : null;
    if (!to || !root.Dreamfield1Gate || !root.Dreamfield1Gate.give) return;
    await root.Dreamfield1Gate.give(itemId, to);
    API.face('harness');
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { API.mount(); });
  } else { API.mount(); }
})(typeof window !== 'undefined' ? window : globalThis);

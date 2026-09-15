/* passport.js — 🪪 PP2: the DOJO HERO CARD. Sifu Xibu's dojo of superhero ninja-wizards, rendered
 * cartoony + bright for kids (Disney×Naruto). Reads the projected card from PP1
 * (/api/passport/:name) and shows it as a ninja-registration scroll: a big hero portrait, your
 * BELT sash (white→yellow→orange→red→black — our rank ladder IS a martial-arts belt), your ninja
 * title, elemental medallions, and playful stat counters. EDIT MODE is owner-only — the card is
 * signed by your IdentiKey (identikey.js), so only you can seal your own scroll.
 *
 *   var pp = Passport.mount({ toast });
 *   pp.openMine()      // your own card (mints/uses your IdentiKey)
 *   pp.open(name)      // any dreamer's card by wt1 name (read-only unless it's yours)
 * Pure helper ninjaTitle(belt) is node-testable: `node passport.js`.
 */
(function (root) {
  'use strict';

  // belt (from ranks.js) -> the dojo title + sash color
  var BELTS = {
    white:  { title: 'White-Belt Cub',       sash: '#eef2f7', ink: '#2a3550' },
    yellow: { title: 'Yellow-Belt Scout',     sash: '#ffd23f', ink: '#5a4600' },
    orange: { title: 'Orange-Belt Guardian',  sash: '#ff8a34', ink: '#5a2600' },
    red:    { title: 'Red-Belt Captain',      sash: '#e6483d', ink: '#fff' },
    black:  { title: 'Black-Belt Sifu',       sash: '#2a2f3d', ink: '#ffd23f' },
  };
  function ninjaTitle(belt) { return (BELTS[belt] || BELTS.white).title; }
  var HERO_EMOJI = ['🥷','🧙','🐉','🦸','🦊','🐺','🐱','🦉','🐢','⚡','🔥','🌊','🍃','✨','🌟','🗡','🛡','🧝'];

  var API = { ninjaTitle: ninjaTitle, BELTS: BELTS };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(ninjaTitle('black'), 'Black-Belt Sifu');
      assert.strictEqual(ninjaTitle('white'), 'White-Belt Cub');
      assert.strictEqual(ninjaTitle('nope'), 'White-Belt Cub', 'unknown belt -> Cub default');
      assert.ok(HERO_EMOJI.length >= 12, 'a gallery to pick a hero look');
      console.log('passport self-test: 4/4 OK');
    }
    return;
  }

  function css() {
    if (document.getElementById('wt-pp-css')) return;
    var s = document.createElement('style'); s.id = 'wt-pp-css';
    s.textContent =
      '.pp-veil{position:fixed;inset:0;z-index:2147481400;background:radial-gradient(1200px 800px at 50% 30%,rgba(30,20,60,.7),rgba(4,8,16,.86));display:flex;align-items:center;justify-content:center;padding:16px;}' +
      '.pp-card{position:relative;width:min(94vw,360px);border-radius:26px;padding:0 0 16px;color:#20263a;overflow:hidden;' +
      'background:linear-gradient(180deg,#fff7e6,#ffe9c7 60%,#ffd9a8);border:5px solid #2a2f3d;box-shadow:0 18px 60px rgba(0,0,0,.6),inset 0 0 0 3px #ffd23f;font-family:"Baloo 2",system-ui,sans-serif;}' +
      '.pp-crest{position:absolute;top:10px;left:14px;font-size:26px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3));}' +
      '.pp-x{position:absolute;top:12px;right:16px;cursor:pointer;font-weight:900;color:#2a2f3d;font-size:20px;}' +
      '.pp-sash{text-align:center;font:900 13px system-ui;letter-spacing:2px;padding:10px 0 8px;text-transform:uppercase;}' +
      '.pp-portrait{width:132px;height:132px;margin:6px auto 4px;border-radius:50%;border:5px solid #2a2f3d;background:radial-gradient(circle at 50% 35%,#bfe0ff,#7aa8e0);display:flex;align-items:center;justify-content:center;font-size:74px;overflow:hidden;box-shadow:0 6px 0 rgba(0,0,0,.15);}' +
      '.pp-portrait img{width:100%;height:100%;object-fit:cover;}' +
      '.pp-name{text-align:center;font:900 24px "Baloo 2",system-ui;margin-top:2px;color:#1a1f2b;}' +
      '.pp-title{text-align:center;font:800 13px system-ui;color:#7a4a12;margin-bottom:2px;}' +
      '.pp-handle{text-align:center;font:600 10px ui-monospace,monospace;color:#9a7a4a;opacity:.8;margin-bottom:8px;}' +
      '.pp-bio{text-align:center;font:600 12px system-ui;color:#3a4258;padding:0 20px 8px;font-style:italic;}' +
      '.pp-meds{text-align:center;font-size:20px;min-height:26px;letter-spacing:3px;}' +
      '.pp-stats{display:flex;justify-content:center;gap:6px;flex-wrap:wrap;padding:8px 14px 4px;}' +
      '.pp-stat{background:rgba(42,47,61,.9);color:#ffe9c7;border-radius:12px;padding:6px 10px;font:800 12px system-ui;text-align:center;min-width:52px;}' +
      '.pp-stat b{display:block;font-size:16px;color:#ffd23f;}' +
      '.pp-edit{margin:8px 16px 0;display:none;flex-direction:column;gap:6px;}' +
      '.pp-keywarn{font-size:11px;line-height:1.5;color:#ffd08a;background:rgba(90,60,0,.28);'
        + 'border:1px solid #6b4a12;border-radius:10px;padding:9px 11px;margin-bottom:8px}' +
      '.pp-keymsg{font-size:11px;color:#9fd8ff;min-height:14px;margin-top:6px;text-align:center}' +
      '#pp-key{display:none}' +
      // My own new controls measured 39px on a phone — under the 44px I have been enforcing all day.
      // WCAG 2.5.5 / Apple HIG. Caught by measuring my own work rather than assuming it complied.
      '#pp-keytoggle,#pp-keysave,#pp-key label.pp-btn,.pp-ally-btn{min-height:44px;display:flex;'
        + 'align-items:center;justify-content:center;}' +
      '.pp-ally-explain{margin:8px 16px 0;display:none;}' +
      '.pp-ally-section{margin:10px 16px 0;padding-top:8px;border-top:2px dashed rgba(42,47,61,.25);}' +
      '.pp-ally-label{font:800 10px system-ui;text-transform:uppercase;letter-spacing:1px;color:#7a4a12;margin-bottom:4px;}' +
      '.pp-ally-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font:600 12px system-ui;color:#2a2f3d;padding:6px 0;}' +
      '.pp-ally-row .pp-ally-btn{margin:0;width:auto;padding:8px 12px;font-size:11px;}' +
      '.pp-ally-pending{margin:10px 16px 0;text-align:center;font:700 12px system-ui;color:#7a4a12;}' +
      '.pp-ally-hint{margin:10px 16px 0;text-align:center;font:600 11px system-ui;color:#7a4a12;opacity:.8;}' +
      '.pp-edit.on{display:flex;}' +
      '.pp-edit input,.pp-edit textarea{width:100%;box-sizing:border-box;border:2px solid #caa46a;border-radius:10px;padding:7px 9px;font:600 13px system-ui;background:#fffdf5;color:#20263a;}' +
      '.pp-gal{display:flex;flex-wrap:wrap;gap:4px;justify-content:center;}' +
      '.pp-gal span{cursor:pointer;font-size:24px;line-height:1.2;padding:2px 4px;border-radius:8px;}' +
      '.pp-gal span:hover{background:rgba(42,47,61,.15);}' +
      '.pp-btn{margin:10px 16px 0;display:block;width:calc(100% - 32px);padding:11px;border-radius:14px;border:0;font:900 14px "Baloo 2",system-ui;cursor:pointer;background:linear-gradient(180deg,#ffd23f,#ff9a2e);color:#3a2600;box-shadow:0 4px 0 #b8791f;}' +
      '.pp-btn.ghost{background:rgba(42,47,61,.12);color:#2a2f3d;box-shadow:0 3px 0 rgba(0,0,0,.15);}' +
      '@media (prefers-color-scheme: dark){ .pp-card{color:#20263a;} }';
    document.head.appendChild(s);
  }

  function isEmoji(s) { return s && s.length <= 4 && !/^https?:|^\//.test(s); }

  // PP-peer (dashboard_v3-cijd): opening a peer's card from INSIDE a room (peer-card.js) is a new
  // reachability the veil never had to survive before — it used to be dashboard-only, so leaving a
  // room via tab-nav never tore it down. room-ui-gate.js's generic sweep only hides gated elements
  // while `body.room-open` is absent, then UN-hides everything on the next room entry — so a stale
  // veil (possibly some OTHER peer's identity) would resurrect over a brand-new room. One module-
  // level veil + observer, shared by every mount() call, closes it the moment the room is left —
  // same idiom peer-card.js already uses for its own card.
  var _openVeil = null, _openedInRoom = false, _roomTeardownWired = false;
  function _closeOpenVeil() { if (_openVeil) { try { _openVeil.remove(); } catch (e) {} _openVeil = null; } }
  function _wireRoomTeardown() {
    if (_roomTeardownWired || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    _roomTeardownWired = true;
    // Only auto-close on a room-open -> absent TRANSITION (leaving a room), never on an unrelated
    // body-class change — a card opened from the dashboard (never in a room) must not be closed by
    // some other module toggling an unrelated class on body.
    new MutationObserver(function () { if (_openedInRoom && !document.body.classList.contains('room-open')) _closeOpenVeil(); })
      .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function () {};
    css();

    function render(card, mine, openedInRoom, myName, allyInfo) {
      var belt = (card.rank && card.rank.belt) || 'white';
      var meta = BELTS[belt] || BELTS.white;
      var pf = card.profile || {};
      var portrait = pf.portrait || '🥷';
      var meds = (card.medallions || []).map(function (m) { return m.glyph; }).join(' ') || '';
      var st = card.stats || {};
      var allyHTML = buildAllyHTML(allyInfo, myName);
      _closeOpenVeil();   // never stack two veils — also drops any stale reference before making a new one
      var v = document.createElement('div'); v.className = 'pp-veil';
      v.innerHTML =
        '<div class="pp-card">' +
          '<div class="pp-crest" title="Sifu Xibu\'s Dojo">🐕</div><span class="pp-x">✕</span>' +
          '<div class="pp-sash" style="background:' + meta.sash + ';color:' + meta.ink + '">🥋 ' + esc(ninjaTitle(belt)) + '</div>' +
          '<div class="pp-portrait" id="pp-por">' + (isEmoji(portrait) ? esc(portrait) : '<img src="' + esc(portrait) + '" alt="">') + '</div>' +
          '<div class="pp-name">' + esc(pf.displayName || card.short) + '</div>' +
          '<div class="pp-title">' + esc(pf.role || 'a dreamer of the World-Tree') + '</div>' +
          '<div class="pp-handle">' + esc(card.short) + '… · ' + (card.presences || 0) + ' arrivals</div>' +
          (pf.bio ? '<div class="pp-bio">“' + esc(pf.bio) + '”</div>' : '') +
          '<div class="pp-meds" title="realms mastered">' + meds + '</div>' +
          '<div class="pp-stats">' +
            stat('🌱', st.wishesPlanted, 'wishes') + stat('💍', st.ringsGranted, 'rings') +
            stat('🎯', st.questsWalked, 'quests') + stat('🔨', st.skillsCast, 'casts') +
          '</div>' +
          (mine ?
            '<button class="pp-btn ghost" id="pp-toggle">✎ edit your scroll</button>' +
            '<div class="pp-edit" id="pp-edit">' +
              '<input id="pp-dn" maxlength="40" placeholder="hero name" value="' + esc(pf.displayName || '') + '">' +
              '<input id="pp-role" maxlength="80" placeholder="your powers (role)" value="' + esc(pf.role || '') + '">' +
              '<textarea id="pp-bio" maxlength="200" rows="2" placeholder="your ninja creed (bio)">' + esc(pf.bio || '') + '</textarea>' +
              '<div class="pp-gal" id="pp-gal">' + HERO_EMOJI.map(function (e) { return '<span data-e="' + e + '">' + e + '</span>'; }).join('') + '</div>' +
              '<label class="pp-btn ghost" style="text-align:center;cursor:pointer;">📷 upload your own art<input id="pp-file" type="file" accept="image/*" style="display:none"></label>' +
              '<input id="pp-por-url" maxlength="400" placeholder="…or paste a portrait image URL" value="' + (isEmoji(portrait) ? '' : esc(portrait)) + '">' +
              '<label class="pp-btn ghost" style="display:flex;align-items:center;gap:8px;cursor:pointer;"><input id="pp-hidden" type="checkbox"' + (card.hidden ? ' checked' : '') + '> 🔒 private (hide from the roll)</label>' +
              '<button class="pp-btn" id="pp-seal">🥋 seal it into the dojo</button>' +
            '</div>' +
            // ── CARRY YOUR KEY ────────────────────────────────────────────────────────────────
            // The card is signed by your IdentiKey, and until now that key lived in exactly one
            // browser. avatar-passport.js promises "your look travels, not just lives in one
            // browser" — but it only travels WITHIN one key. On a new device you were a new
            // person, and everything the old key owned in the inventory was orphaned for good.
            // This is the missing half, in the card's own vocabulary: the key IS the scroll.
            '<button class="pp-btn ghost" id="pp-keytoggle">🗝 carry your key to another device</button>' +
            '<div class="pp-edit" id="pp-key">' +
              '<div class="pp-keywarn">Your key <b>is</b> your identity — not a password. Anyone who ' +
                'has it can seal scrolls as you, and <b>nobody can revoke it for you</b>. Save it ' +
                'somewhere only you can reach.</div>' +
              '<button class="pp-btn ghost" id="pp-keysave">⬇ save my key</button>' +
              '<label class="pp-btn ghost" style="text-align:center;cursor:pointer">↩ restore a key' +
                '<input type="file" id="pp-keyfile" accept="application/json" hidden></label>' +
              '<div class="pp-keymsg" id="pp-keymsg"></div>' +
            '</div>'
          : '') +
          allyHTML +
        '</div>';
      v.addEventListener('click', function (e) { if (e.target === v || e.target.className === 'pp-x') { v.remove(); if (_openVeil === v) _openVeil = null; } });
      document.body.appendChild(v);
      _openVeil = v; _openedInRoom = !!openedInRoom; _wireRoomTeardown();
      if (mine) { wireEdit(v, card); wireKey(v); }
      wireAlly(v, card, myName);
      return v;
    }
    function stat(g, n, lbl) { return '<div class="pp-stat">' + g + '<b>' + (n || 0) + '</b>' + lbl + '</div>'; }
    function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

    // Alliance→identity UI. myName===null means the viewer has no key at all — request/accept both
    // require signing, so there is nothing to offer but a hint. myName truthy but no rel/incoming/
    // active means a stranger — the request button, unfired, is the ONLY case that gets an
    // explanation panel before it can act: per [[mirror-ux-needs-guidance]], never a bare button
    // for a relationship action, always lead with what it means first.
    function buildAllyHTML(allyInfo, myName) {
      if (!allyInfo) return myName ? '' : '<div class="pp-ally-hint">🔑 mint your own key to connect with others</div>';
      if (allyInfo.mode === 'mine') {
        var incoming = allyInfo.incoming.map(function (a) {
          var other = a.members.find(function (m) { return m !== myName; });
          return '<div class="pp-ally-row"><span>' + esc(shortOf(other)) + '… wants an alliance</span>'
            + '<button class="pp-btn ghost pp-ally-btn" data-act="accept" data-id="' + esc(a.id) + '">✅ accept</button>'
            + '<button class="pp-btn ghost pp-ally-btn" data-act="dissolve" data-id="' + esc(a.id) + '">decline</button></div>';
        }).join('');
        var active = allyInfo.active.map(function (a) {
          var other = a.members.find(function (m) { return m !== myName; });
          return '<div class="pp-ally-row"><span>🤝 allied with ' + esc(shortOf(other)) + '…</span>'
            + '<button class="pp-btn ghost pp-ally-btn" data-act="dissolve" data-id="' + esc(a.id) + '">dissolve</button></div>';
        }).join('');
        if (!incoming && !active) return '';
        return '<div class="pp-ally-section">'
          + (incoming ? '<div class="pp-ally-label">pending requests</div>' + incoming : '')
          + (active ? '<div class="pp-ally-label">your allies</div>' + active : '')
          + '</div>';
      }
      // mode === 'other' — viewing someone else's card
      var rel = allyInfo.rel;
      if (!rel) {
        return '<button class="pp-btn ghost pp-ally-btn" data-act="explain">🤝 request alliance</button>'
          + '<div class="pp-ally-explain" id="pp-ally-explain">'
          + '<div class="pp-keywarn">An alliance is mutual-consent — it shows on both your public profiles, '
          + 'and either of you can dissolve it anytime. This does not create it yet; they still have to accept.</div>'
          + '<button class="pp-btn pp-ally-btn" data-act="request">🤝 yes, send the request</button>'
          + '</div>';
      }
      if (rel.status === 'active') {
        return '<div class="pp-ally-row"><span>🤝 allied</span>'
          + '<button class="pp-btn ghost pp-ally-btn" data-act="dissolve" data-id="' + esc(rel.id) + '">dissolve</button></div>';
      }
      if (rel.status === 'requested' && rel.requestedBy === myName) {
        return '<div class="pp-ally-pending">⏳ alliance requested — waiting on them</div>'
          + '<button class="pp-btn ghost pp-ally-btn" data-act="dissolve" data-id="' + esc(rel.id) + '">cancel request</button>';
      }
      return '<div class="pp-ally-row"><span>✋ they want an alliance</span>'
        + '<button class="pp-btn ghost pp-ally-btn" data-act="accept" data-id="' + esc(rel.id) + '">✅ accept</button>'
        + '<button class="pp-btn ghost pp-ally-btn" data-act="dissolve" data-id="' + esc(rel.id) + '">decline</button></div>';
    }
    function wireAlly(v, card, myName) {
      var btns = v.querySelectorAll('.pp-ally-btn');
      if (!btns.length) return;
      // reload() re-opens the SAME veil's card fresh — but only if this exact veil is still the
      // live one (`_openVeil === v`). A signed action's fetch can outlive the veil: the room-open
      // teardown observer may have already closed it (user left the room mid-flight), or the user
      // may have just clicked elsewhere. Reopening in either case would spawn an untracked new
      // veil tagged with whatever room state is true NOW (not when the click happened), stuck on
      // screen forever since nothing would ever tear it down — exactly the resurrection bug class
      // this file's teardown observer exists to prevent, just reached through a new door.
      var reload = function () { if (_openVeil === v) open(card.name); };
      // Guards against a fast double-click firing two independent sign+POST cycles before the
      // first resolves and disables the buttons — the server has its own duplicate check, but a
      // client-side guard closes the common, non-adversarial case (impatient tap) for free.
      var busy = false;
      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var act = btn.getAttribute('data-act');
          if (act === 'explain') {
            var box = v.querySelector('#pp-ally-explain');
            if (box) box.style.display = box.style.display === 'block' ? 'none' : 'block';
            return;
          }
          if (act === 'dissolve' && !root.confirm('Dissolve this alliance? Either of you can re-request it later.')) return;
          if (busy) return;
          if (!root.Identikey || !root.Identikey.sign) { toast('🔑 no IdentiKey on this device'); return; }
          busy = true;
          btns.forEach(function (b) { b.disabled = true; });
          // Only re-enable on a path that does NOT reload — a successful reload either replaces
          // this veil (fresh buttons) or is a no-op because the veil's already gone; either way
          // there is nothing here left to re-enable.
          var unbusy = function () { busy = false; btns.forEach(function (b) { b.disabled = false; }); };
          var id = btn.getAttribute('data-id');
          var statement = (act === 'request') ? JSON.stringify({ to: card.name }) : JSON.stringify({ id: id });
          var endpoint = '/api/alliance/' + act;
          var okMsg = { request: '🤝 alliance requested', accept: '🤝 alliance formed', dissolve: '🤝 alliance dissolved' }[act];
          var failMsg = { request: 'could not send the request', accept: 'could not accept', dissolve: 'could not dissolve' }[act];
          root.Identikey.sign(statement).then(function (signed) {
            if (!signed) { toast('🔑 sign failed'); unbusy(); return; }
            return fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) }).then(function (r) { return r.json(); });
          }).then(function (res) {
            if (!res) return;
            if (res.success) { toast(okMsg); reload(); }
            else { toast('🤝 ' + (res.error || failMsg)); unbusy(); }
          }).catch(function () { toast('🤝 the dojo is unreachable'); unbusy(); });
        });
      });
    }

    // Owner-only. Deliberately NOT wired to anything automatic: no auto-download, no auto-restore,
    // no network. exportKey() hands back a blob and this writes the file the user asked for;
    // restore() runs with confirm:true only after the user picked a file themselves. identikey.js
    // does the real validation, including sign-verifying that the two halves of the pair match.
    function wireKey(v) {
      var tog = v.querySelector('#pp-keytoggle'), box = v.querySelector('#pp-key');
      var msg = v.querySelector('#pp-keymsg');
      if (!tog || !box) return;
      tog.onclick = function () { box.style.display = box.style.display === 'block' ? 'none' : 'block'; };

      var save = v.querySelector('#pp-keysave');
      if (save) save.onclick = async function () {
        if (!root.Identikey || !root.Identikey.exportKey) { msg.textContent = 'no key module here'; return; }
        var blob = await root.Identikey.exportKey();
        if (!blob) { msg.textContent = 'no key to save yet'; return; }
        var url = URL.createObjectURL(new Blob([JSON.stringify(blob, null, 2)], { type: 'application/json' }));
        var a = document.createElement('a');
        a.href = url; a.download = 'identikey-' + (blob.name || 'me') + '.json'; a.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        msg.textContent = 'saved — keep it somewhere only you can reach';
      };

      var file = v.querySelector('#pp-keyfile');
      if (file) file.onchange = function () {
        var f = file.files && file.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = async function () {
          var blob = null;
          try { blob = JSON.parse(rd.result); } catch (e) { msg.textContent = 'that file is not a key'; return; }
          // Validate BEFORE prompting, so nobody is asked to trade their identity for rubbish.
          var chk = root.Identikey.checkRecovery(blob);
          if (!chk.ok) { msg.textContent = 'not a usable key: ' + chk.why; return; }
          var me = await root.Identikey.mine();
          if (me && blob.name === me.name) { msg.textContent = 'that is already the key on this device'; return; }
          var okGo = root.confirm('Replace this device\'s identity with ' + (blob.name || 'that key') + '?'
            + '\n\nThe current one (' + (me ? me.name : '\u2014') + ') will be gone from this browser '
            + 'unless you saved it first.');
          if (!okGo) { msg.textContent = 'kept the key you had'; return; }
          var r = await root.Identikey.restore(blob, { confirm: true });
          msg.textContent = r.ok ? 'restored — you are ' + r.name + ' here now' : 'refused: ' + r.why;
        };
        rd.readAsText(f);
      };
    }

    function wireEdit(v, card) {
      var picked = card.profile && card.profile.portrait || '';
      v.querySelector('#pp-toggle').onclick = function () { v.querySelector('#pp-edit').classList.toggle('on'); };
      v.querySelector('#pp-gal').addEventListener('click', function (e) {
        var s = e.target.closest('span'); if (!s) return; picked = s.dataset.e;
        v.querySelector('#pp-por').innerHTML = picked; v.querySelector('#pp-por-url').value = '';
      });
      var fileIn = v.querySelector('#pp-file');
      if (fileIn) fileIn.onchange = function () {
        var f = fileIn.files && fileIn.files[0]; if (!f) return;
        toast('📷 shrinking your art…');
        var rd = new FileReader();
        rd.onload = function () {
          var img = new Image();
          img.onload = function () {
            // cover-draw to a 256² canvas -> small jpeg (keeps the upload tiny)
            var S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; var cx = cv.getContext('2d');
            var sc = Math.max(S / img.width, S / img.height), w = img.width * sc, h = img.height * sc;
            cx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
            var dataUrl = cv.toDataURL('image/jpeg', 0.85);
            if (!root.Identikey) { toast('🔑 no key to sign'); return; }
            root.Identikey.sign('portrait-upload').then(function (sg) {
              if (!sg) { toast('🔑 sign failed'); return; }
              return fetch('/api/passport/portrait', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pub: sg.pub, name: sg.name, ts: sg.ts, sig: sg.sig, image: dataUrl }) }).then(function (r) { return r.json(); });
            }).then(function (res) {
              if (res && res.success) { picked = res.url; v.querySelector('#pp-por-url').value = res.url;
                v.querySelector('#pp-por').innerHTML = '<img src="' + res.url + '?t=' + Date.now() + '" alt="">'; toast('📷 your art is on your scroll'); }
              else toast('📷 ' + ((res && res.error) || 'upload failed'));
            });
          };
          img.src = rd.result;
        };
        rd.readAsDataURL(f);
      };
      v.querySelector('#pp-seal').onclick = function () {
        var url = v.querySelector('#pp-por-url').value.trim();
        var portrait = url || picked || '🥷';
        var profile = { displayName: v.querySelector('#pp-dn').value.trim(), role: v.querySelector('#pp-role').value.trim(),
          bio: v.querySelector('#pp-bio').value.trim(), portrait: portrait, handle: (card.profile && card.profile.handle) || '',
          hidden: v.querySelector('#pp-hidden').checked };
        if (!root.Identikey) { toast('🔑 no IdentiKey — cannot sign the scroll'); return; }
        root.Identikey.sign(JSON.stringify(profile)).then(function (signed) {
          if (!signed) { toast('🔑 sign failed'); return; }
          return fetch('/api/passport', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) }).then(function (r) { return r.json(); });
        }).then(function (res) {
          if (res && res.success) { toast('🥋 your scroll is sealed into the dojo'); v.remove(); open(res.card.name); }
          else toast('🥋 ' + ((res && res.error) || 'could not seal'));
        });
      };
    }

    function open(name) {
      // PP-peer (dashboard_v3-cijd): capture room-open state HERE, before the async fetch/mine()
      // chain below — not inside render() after they resolve. A user can leave the room while
      // either is in flight; tagging the veil by state-at-invocation (not state-at-render) is what
      // lets the room-open->absent teardown observer fire for every veil actually opened FROM a
      // room, regardless of how slow the network/key-import was.
      var openedInRoom = (typeof document !== 'undefined') && document.body.classList.contains('room-open');
      fetch('/api/passport/' + encodeURIComponent(name)).then(function (r) { return r.json(); }).then(function (d) {
        if (!d || !d.card) { toast('🪪 no scroll for that ninja yet'); return; }
        try {
          if (root.Identikey) {
            root.Identikey.mine().then(function (me) {
              var myName = me && me.name, isMine = myName === d.card.name;
              fetchAllyInfo(myName, d.card.name).then(function (allyInfo) {
                render(d.card, isMine, openedInRoom, myName, allyInfo);
              });
            });
            return;
          }
        } catch (e) {}
        render(d.card, false, openedInRoom, null, null);
      }).catch(function () { toast('🪪 the dojo scroll is unreachable'); });
    }

    // Alliance→identity (learning to build a UX for "address a key to another user, see what
    // they've got" — master, 2026-08-13): the server side has been live all session
    // (/api/alliance/request|accept|dissolve, alliance.js) with ZERO UI anywhere calling it. This
    // is the front door. Read-only, public, no signature needed — same trust bar as reading the
    // passport card itself.
    function fetchAllyInfo(myName, cardName) {
      if (!myName) return Promise.resolve(null);
      return fetch('/api/alliance/' + encodeURIComponent(myName)).then(function (r) { return r.json(); }).then(function (d) {
        var all = (d && d.alliances) || [];
        if (myName === cardName) {
          // viewing MY OWN card: split into "needs my accept" vs "already allied"
          var incoming = all.filter(function (a) { return a.status === 'requested' && a.requestedBy !== myName; });
          var active = all.filter(function (a) { return a.status === 'active'; });
          return { mode: 'mine', incoming: incoming, active: active };
        }
        // viewing SOMEONE ELSE's card: there is at most one live relationship between us
        var rel = all.filter(function (a) { return a.status !== 'dissolved'; }).find(function (a) { return a.members.indexOf(cardName) !== -1; });
        return { mode: 'other', rel: rel || null };
      }).catch(function () { return null; });
    }
    // the short display handle — mirrors identikey.js's shortName(), kept local (pure, one line)
    // rather than a cross-file dependency for a single string-slice.
    function shortOf(n) { return 'wt1' + String(n || '').replace(/^wt1/, '').slice(0, 9); }
    function openMine() {
      if (!root.Identikey) { toast('🔑 no IdentiKey on this device'); return; }
      root.Identikey.mine().then(function (me) {
        if (!me) { toast('🔑 could not mint your key'); return; }
        // ensure the key has announced (a passport only exists after announce)
        root.Identikey.announce('opening my dojo scroll').then(function () { open(me.name); });
      });
    }
    return { open: open, openMine: openMine };
  }

  // draw the hero card onto a canvas (for the /my-skroll 3D texture). Returns the canvas.
  // Emoji portraits draw immediately; a URL portrait loads async and calls onReady() to redraw.
  function toCanvas(card, opts) {
    opts = opts || {}; var W = 512, H = 768;
    var cv = (typeof document !== 'undefined') ? document.createElement('canvas') : null; if (!cv) return null;
    cv.width = W; cv.height = H; var x = cv.getContext('2d');
    var belt = (card.rank && card.rank.belt) || 'white', meta = BELTS[belt] || BELTS.white, pf = card.profile || {};
    function rr(a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
    // parchment body + gold inner + dark border
    x.fillStyle = '#2a2f3d'; rr(0, 0, W, H, 40); x.fill();
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff7e6'); g.addColorStop(.6, '#ffe9c7'); g.addColorStop(1, '#ffd9a8');
    x.fillStyle = g; rr(14, 14, W - 28, H - 28, 30); x.fill();
    x.strokeStyle = '#ffd23f'; x.lineWidth = 4; rr(22, 22, W - 44, H - 44, 24); x.stroke();
    // crest + belt sash
    x.font = '34px system-ui'; x.textAlign = 'left'; x.fillText('🐕', 34, 66);
    x.fillStyle = meta.sash; rr(40, 84, W - 80, 44, 12); x.fill();
    x.fillStyle = meta.ink; x.font = '900 22px system-ui'; x.textAlign = 'center'; x.fillText('🥋 ' + ninjaTitle(belt).toUpperCase(), W / 2, 114);
    // portrait circle
    var cx = W / 2, cy = 250, r = 92;
    var pg = x.createRadialGradient(cx, cy - 30, 10, cx, cy, r); pg.addColorStop(0, '#bfe0ff'); pg.addColorStop(1, '#7aa8e0');
    x.fillStyle = pg; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.lineWidth = 6; x.strokeStyle = '#2a2f3d'; x.stroke();
    var portrait = pf.portrait || '🥷';
    if (isEmoji(portrait)) { x.font = '120px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(portrait, cx, cy + 6); x.textBaseline = 'alphabetic'; }
    else { var img = new Image(); img.crossOrigin = 'anonymous'; img.onload = function () { x.save(); x.beginPath(); x.arc(cx, cy, r - 3, 0, 7); x.clip(); x.drawImage(img, cx - r, cy - r, r * 2, r * 2); x.restore(); if (opts.onReady) opts.onReady(cv); }; img.src = portrait; }
    // name / title / handle / bio
    x.fillStyle = '#1a1f2b'; x.font = '900 34px system-ui'; x.textAlign = 'center'; x.fillText((pf.displayName || card.short).slice(0, 18), cx, 388);
    x.fillStyle = '#7a4a12'; x.font = '800 18px system-ui'; x.fillText((pf.role || 'a dreamer of the World-Tree').slice(0, 34), cx, 416);
    x.fillStyle = '#9a7a4a'; x.font = '14px ui-monospace,monospace'; x.fillText(card.short + '… · ' + (card.presences || 0) + ' arrivals', cx, 440);
    if (pf.bio) { x.fillStyle = '#3a4258'; x.font = 'italic 16px system-ui'; x.fillText('“' + pf.bio.slice(0, 40) + '”', cx, 470); }
    // medallions
    var meds = (card.medallions || []).map(function (m) { return m.glyph; }).join(' ');
    if (meds) { x.font = '28px system-ui'; x.fillText(meds, cx, 512); }
    // stats row
    var st = card.stats || {}; var items = [['🌱', st.wishesPlanted, 'wishes'], ['💍', st.ringsGranted, 'rings'], ['🎯', st.questsWalked, 'quests'], ['🔨', st.skillsCast, 'casts']];
    var bw = 108, gap = 12, total = items.length * bw + (items.length - 1) * gap, sx = (W - total) / 2, sy = 560;
    items.forEach(function (it, i) { var bx = sx + i * (bw + gap);
      x.fillStyle = 'rgba(42,47,61,.92)'; rr(bx, sy, bw, 96, 14); x.fill();
      x.fillStyle = '#ffe9c7'; x.font = '30px system-ui'; x.textAlign = 'center'; x.fillText(it[0], bx + bw / 2, sy + 38);
      x.fillStyle = '#ffd23f'; x.font = '900 26px system-ui'; x.fillText(String(it[1] || 0), bx + bw / 2, sy + 70);
      x.fillStyle = '#ffe9c7'; x.font = '600 13px system-ui'; x.fillText(it[2], bx + bw / 2, sy + 90); });
    return cv;
  }

  API.mount = mount;
  API.toCanvas = toCanvas;
  root.Passport = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);

/* field-salvage-ui.js — ⚱ AETHERWAVE P2-UI: the VAULT (bury media) + the DIG (G key)
 *
 * The player-facing loop controls, living beside the dial:
 *   ⚱ VAULT button   → opens the bury panel: media from /api/assets/index (images/
 *     splats/audio url-refs — the Golden Thread lane), a hint field, BURIED → wavecast
 *     on B5 "a cache was buried near <distance>… come dig" (the invitation IS the fun).
 *   G key            → FieldCache.dig() when within reach (a chest nearby shows the
 *     ⚱ dig prompt on the dial's ticker).
 *
 * Additive UI only; all persistence/wire is FieldCache's (already proven 6/6).
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var S = { panel: null, items: null, open: false };
  var PICKABLE = /\.(png|jpe?g|gif|webp|mp3|wav|ogg|splat|ply)$/i;

  function buildPanel() {
    var p = document.createElement('div');
    p.id = 'salvage-vault';
    p.style.cssText = 'position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:41;width:min(560px,92vw);max-height:52vh;display:none;flex-direction:column;background:rgba(10,11,13,0.96);border:1px solid #23262c;border-top:3px solid #eb9d3f;border-radius:10px;font:11px ui-monospace,monospace;color:#8a8f98;overflow:hidden';
    p.innerHTML =
      '<div style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #17191d">' +
      '  <b style="color:#eb9d3f;letter-spacing:2px">⚱ THE SALVAGE VAULT — bury a treasure</b>' +
      '  <span id="sv-x" style="cursor:pointer;color:#565b64">✕</span></div>' +
      '<div style="padding:8px 14px;display:flex;gap:8px;align-items:center">' +
      '  <input id="sv-hint" placeholder="hint (shown to diggers)…" maxlength="80" style="flex:1;background:#101114;border:1px solid #23262c;color:#d6d9de;font:inherit;padding:6px 9px;border-radius:6px;outline:none"/>' +
      '  <button id="sv-tune" style="cursor:pointer;background:#101114;border:1px solid #23262c;color:#eb9d3f;font:10px ui-monospace;border-radius:6px;padding:6px 10px">open B5</button></div>' +
      '<div id="sv-list" style="flex:1;overflow:auto;padding:6px 10px 10px"></div>';
    document.body.appendChild(p);
    S.panel = p;
    p.querySelector('#sv-x').onclick = toggle;
    p.querySelector('#sv-tune').onclick = function () { if (root.FieldSignal) { root.FieldSignal.tune && root.FieldSignal.tune(5); } };
    fill(p.querySelector('#sv-list'));
    return p;
  }

  async function fill(list) {
    list.innerHTML = '<div style="padding:10px;color:#565b64">opening the vault…</div>';
    try {
      const r = await fetch('/api/assets/index'); const d = await r.json();
      const items = (d.items || []).filter(x => PICKABLE.test(String(x.url || ''))).slice(0, 120);
      S.items = items;
      list.innerHTML = '';
      items.forEach(function (x) {
        var row = document.createElement('button');
        var nm = String(x.name || x.url).replace(/^.*\//, '');
        var isImg = /\.(png|jpe?g|gif|webp)$/i.test(x.url);
        row.style.cssText = 'display:flex;gap:8px;align-items:center;width:100%;text-align:left;background:transparent;border:none;border-bottom:1px solid #17191d;color:#d6d9de;font:11px ui-monospace;cursor:pointer;padding:6px 4px';
        row.innerHTML = (isImg && x.url ? '<img src="' + x.url + '" style="width:34px;height:34px;object-fit:cover;border-radius:4px;border:1px solid #23262c"/>' : '<div style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:#101114;border-radius:4px;border:1px solid #23262c">' + (/\.(mp3|wav|ogg)$/i.test(x.url) ? '🎵' : '🌀') + '</div>') +
          '<div style="flex:1;overflow:hidden"><div style="color:#e8d44d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + nm.slice(0, 42) + '</div><div style="color:#565b64;font-size:10px">' + String(x.url).slice(0, 48) + '</div></div>';
        row.onclick = function () { bury(x, document.getElementById('sv-hint').value.trim()); };
        list.appendChild(row);
      });
      if (!items.length) list.innerHTML = '<div style="padding:10px;color:#565b64">the vault is empty — upload media in the forge first</div>';
    } catch (e) { list.innerHTML = '<div style="padding:10px;color:#e1483c">the vault would not open: ' + (e.message || e) + '</div>'; }
  }

  function bury(item, hint) {
    if (!root.FieldCache) return;
    var k = /\.(splat|ply)$/i.test(item.url) ? 'splat' : /\.(mp3|wav|ogg)$/i.test(item.url) ? 'audio' : 'image';
    var c = root.FieldCache.bury({ k: k, url: item.url, name: (item.name || 'media').replace(/^.*\//, '') }, hint);
    if (c) {
      // the burial broadcast: an invitation on B5 (the fun is in the wording)
      var inv = [hint ? '"' + hint + '"' : 'a treasure sleeps where the carrier rings', '— ' + (c.crest || 'crested') + ' · come dig'];
      if (root.FieldSignal) root.FieldSignal.handle({ type: 'wavecast', band: 5, name: '⚱ buried', text: inv.join(' '), crest: c.crest, pos: c.pos, ts: Date.now() });
      if (root.__crewSend) { try { root.__crewSend({ type: 'wavecast', band: 5, text: inv.join(' '), crest: c.crest, pos: c.pos }); } catch (e) {} }
      toggle();   // close the vault — the deed is done
    }
  }

  function toggle() {
    if (!S.panel) buildPanel();
    S.open = !S.open;
    S.panel.style.display = S.open ? 'flex' : 'none';
  }

  /* the mount: the ⚱ button on the dial + the G dig binding + the reach prompt */
  S.mount = function () {
    var dial = document.getElementById('aether-dial');
    if (dial && !document.getElementById('btn-vault')) {
      var b = document.createElement('button');
      b.id = 'btn-vault';
      b.textContent = '⚱ VAULT';
      b.title = 'bury media as a cache at your position — the treasure economy';
      b.style.cssText = 'cursor:pointer;background:#101114;border:1px solid #23262c;border-left:3px solid #eb9d3f;color:#8a8f98;font:10px ui-monospace,monospace;padding:5px 9px;border-radius:5px';
      b.onclick = toggle;
      dial.appendChild(b);
    }
    root.addEventListener('keydown', function (e) {
      if (e.key !== 'g' && e.key !== 'G') return;
      var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (!root.FieldCache) return;
      var near = root.FieldCache.near && root.FieldCache.near();
      if (near) { var got = root.FieldCache.dig(); if (got) console.log('[salvage] digging ' + got + ' — the transfer arbitrates'); }
    });
    /* the reach prompt on the ticker (the dig affordance) */
    setInterval(function () {
      if (!root.FieldSignal || !root.Signal_tickerPrompted) {
        root.Signal_tickerPrompted = true;
      }
      var near = root.FieldCache && root.FieldCache.near && root.FieldCache.near();
      if (near && root.FieldSignal && root.FieldSignal.handle) {
        root.FieldSignal.handle({ type: 'wavecast', band: 3, name: '⚱ AT YOUR FEET', text: 'a chest sleeps beside you — press G to dig', crest: 'reach', pos: [0, 0, 0], ts: Date.now() });
      }
    }, 4000);
    console.log('[salvage-ui] the vault is mounted — ⚱ to bury, G to dig');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = S;
  root.SalvageUI = S;
})(typeof window !== 'undefined' ? window : this);
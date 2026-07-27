/* scene-ledger-ui.js — the Scene Ledger surfaced in the Forge (bd 31k UI half).
 *
 * A collapsible 📜 panel over the Scene Ledger API I built server-side (all owner-gated, signed by
 * your IdentiKey where it matters): classify (type/status/name), checkpoint, publish, contributor
 * readout, and a version list with one-click restore (POST /api/scene/:room/rollback). Self-contained
 * lib (DOM + fetch + window.__forge + Identikey) — no forge-core edit; one <script> tag. Keys the
 * ledger on the scene id from ?scene= (falls back to 'lobby' = the open sandbox).
 *
 *   SceneLedgerUI.mount()  (idempotent, self-mounts)
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') { root.SceneLedgerUI = { mount: function () { return null; } }; if (typeof module !== 'undefined' && module.exports) module.exports = root.SceneLedgerUI; return; }
  function slug() { try { return new URLSearchParams(location.search).get('scene') || 'lobby'; } catch (e) { return 'lobby'; } }
  function toast(m) { try { (root.__forgeToast || function () {})(m); } catch (e) {} }
  var _by = null;
  async function whoami() { if (_by) return _by; try { if (root.Identikey && root.Identikey.mine) { var me = await root.Identikey.mine(); _by = me && me.name; } } catch (e) {} return _by || ''; }
  function j(url, opts) { return fetch(url, opts).then(function (r) { return r.json(); }).catch(function () { return null; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }

  function css() {
    if (document.getElementById('slu-css')) return; var s = document.createElement('style'); s.id = 'slu-css';
    s.textContent = '#scene-ledger{position:static;width:auto;background:transparent;border:0;border-radius:0;padding:0;font:12px system-ui;color:#d7dde6;box-shadow:none}'
      + '#slu-head{cursor:pointer;font-size:11px;letter-spacing:1px;color:#8b949e;text-transform:uppercase;user-select:none;margin-bottom:6px}'
      + '#scene-ledger select,#scene-ledger input{width:100%;background:#0b0f18;border:1px solid #2b3444;border-radius:6px;padding:6px;color:#d7dde6;font:11px system-ui;margin:3px 0}'
      + '#scene-ledger button{background:#0b0f18;border:1px solid #2b3444;border-radius:6px;padding:6px;color:#d7dde6;cursor:pointer;font:11px system-ui;margin:2px 0}'
      + '#scene-ledger button:hover{background:#1f6feb33;border-color:#58a6ff}#scene-ledger .row{display:flex;gap:5px}#scene-ledger .row>*{flex:1}'
      + '#slu-pub{background:#3a2d05;border-color:#f5b301;color:#ffd76a}#slu-cps .cp{display:flex;justify-content:space-between;gap:4px;padding:3px 0;border-top:1px solid #232c39;font-size:10.5px}'
      + '#slu-cps .cp a{color:#58e6ff;cursor:pointer}#scene-ledger h5{margin:8px 0 2px;font-size:10px;color:#6e7681;text-transform:uppercase}';
    document.head.appendChild(s);
  }

  async function refresh() {
    var m = await j('/api/scene/' + encodeURIComponent(slug()) + '/manifest'); if (!m || !m.manifest) return;
    var mf = m.manifest;
    var t = document.getElementById('slu-type'); if (t) t.value = mf.type;
    var st = document.getElementById('slu-status'); if (st) st.value = mf.status;
    var nm = document.getElementById('slu-name'); if (nm && document.activeElement !== nm) nm.value = mf.name || '';
    var o = document.getElementById('slu-owner'); if (o) o.textContent = 'owner: ' + (mf.owner ? mf.owner.slice(0, 12) + '…' : '(unclaimed)') + (mf.sceneVersion ? ' · v' + mf.sceneVersion : '');
    // checkpoints + restore
    var cps = document.getElementById('slu-cps');
    if (cps) { var list = (mf.checkpoints || []).slice(-8).reverse();
      cps.innerHTML = list.length ? list.map(function (c) { return '<div class="cp"><span>🏁 ' + esc(c.label) + '</span><a data-cp="' + esc(c.label) + '">↩ restore</a></div>'; }).join('') : '<div style="color:#6e7681;font-size:10px">no checkpoints yet</div>'; }
    var co = await j('/api/scene/' + encodeURIComponent(slug()) + '/contributors');
    var ce = document.getElementById('slu-contribs');
    if (ce && co && co.contributors) ce.innerHTML = co.contributors.length ? co.contributors.slice(0, 6).map(function (c) { return '<div style="font-size:10px;color:#adbac7">' + esc((c.by || '?').slice(0, 12)) + ' · ' + c.edits + ' edits</div>'; }).join('') : '<div style="color:#6e7681;font-size:10px">—</div>';
  }

  function openPanel(on) { var b = document.getElementById('slu-body'), h = document.getElementById('slu-head'); if (!b) return; var open = (on == null) ? (b.style.display === 'none') : !!on; b.style.display = open ? '' : 'none'; if (h) h.textContent = (open ? '▾' : '▸') + ' 📜 Scene Ledger'; }

  var _ret = 0;
  function mount() {
    if (root.__sceneLedgerUI) return root.__sceneLedgerUI;
    if (!root.__forge) { if (_ret++ < 60) return setTimeout(mount, 600) && null; return null; }
    css();
    var el = document.createElement('div'); el.id = 'scene-ledger'; el.className = 'forge-tech';
    el.innerHTML = '<div id="slu-head">▾ 📜 Scene Ledger</div><div id="slu-body">'
      + '<div id="slu-owner" style="font-size:10px;color:#6e7681;margin-bottom:4px"></div>'
      + '<div class="row"><select id="slu-type"><option value="sandbox">sandbox</option><option value="scape">scape</option><option value="ship">ship</option><option value="dreamball">dreamball</option></select>'
      + '<select id="slu-status"><option value="started">started</option><option value="doing">doing</option><option value="done">done</option><option value="published">published</option></select></div>'
      + '<input id="slu-name" placeholder="scene name" maxlength="80">'
      + '<button id="slu-save" class="full">💾 Save classification</button>'
      + '<div class="row"><input id="slu-cplabel" placeholder="checkpoint label"><button id="slu-cp">🏁</button></div>'
      + '<button id="slu-pub" class="full">🚀 Publish (needs "done")</button>'
      + '<h5>versions</h5><div id="slu-cps"></div>'
      + '<h5>contributors</h5><div id="slu-contribs"></div>'
      + '</div>';
    var host = document.getElementById('ledger-host');            // 📜 Properties > Ledger tab
    if (!host) { if (_ret++ < 60) return setTimeout(mount, 600) && null; console.warn('[scene-ledger] #ledger-host missing - not mounting'); return null; }
    host.appendChild(el);
    document.getElementById('slu-head').addEventListener('click', function () { openPanel(); });
    var S = slug();
    document.getElementById('slu-save').addEventListener('click', async function () {
      var by = await whoami();
      var r = await j('/api/scene/' + encodeURIComponent(S) + '/manifest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ by: by, type: document.getElementById('slu-type').value, status: document.getElementById('slu-status').value, name: document.getElementById('slu-name').value }) });
      toast(r && r.ok ? '💾 classification saved' : 'save: ' + ((r && r.error) || 'failed')); refresh();
    });
    document.getElementById('slu-cp').addEventListener('click', async function () {
      var by = await whoami(); var label = document.getElementById('slu-cplabel').value.trim(); if (!label) { toast('checkpoint needs a label'); return; }
      var r = await j('/api/scene/' + encodeURIComponent(S) + '/checkpoint', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ by: by, label: label }) });
      toast(r && r.ok ? '🏁 checkpoint "' + label + '"' : 'failed'); document.getElementById('slu-cplabel').value = ''; refresh();
    });
    document.getElementById('slu-pub').addEventListener('click', async function () {
      var by = await whoami();
      var r = await j('/api/scene/' + encodeURIComponent(S) + '/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ by: by }) });
      toast(r && r.ok ? '🚀 published v' + r.version : 'publish: ' + ((r && r.error) || 'set status to done first')); refresh();
    });
    document.getElementById('slu-cps').addEventListener('click', async function (e) {
      var a = e.target.closest ? e.target.closest('a[data-cp]') : null; if (!a) return;
      if (!confirm('Restore the scene to checkpoint "' + a.getAttribute('data-cp') + '"? (non-destructive — you can roll forward again)')) return;
      var by = await whoami();
      var r = await j('/api/scene/' + encodeURIComponent(S) + '/rollback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ by: by, to: a.getAttribute('data-cp') }) });
      toast(r && r.ok ? '↩ restored — reload the scene to see it (living ' + r.livingBefore + '→' + r.livingAfter + ')' : 'restore: ' + ((r && r.error) || 'failed'));
    });
    refresh();
    var api = { refresh: refresh, openPanel: openPanel, teardown: function () { try { el.remove(); } catch (e) {} root.__sceneLedgerUI = null; } };
    root.__sceneLedgerUI = api; return api;
  }

  root.SceneLedgerUI = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.SceneLedgerUI;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 600); });
  else setTimeout(mount, 600);
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/scene-ledger-ui.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.strictEqual(module.exports.mount(), null, 'headless → null, no throw');
  console.log('scene-ledger-ui self-test: 2/2 OK');
}

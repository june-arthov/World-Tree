/* devterm-ingest.js — Masterful Media Ingest, stone 1 (plan 60). Drop media anywhere on the devterm page (or
 * right-click → Load media / Load folder) → it uploads to the bounded deploy-lane AND asks Percy 🐝 (the
 * perception-bot) to TASTE it: what it is + where it should go. Percy's read + the auto-classified kind become
 * the item's provenance. Browser-sandbox only (File System Access API for folders; no silent disk). Safe types
 * + size caps (deploy-lane enforces). Larger-than-4MB routes to /api/assets (noted). Injected via nginx.
 *
 * Pure helpers kindOf / routeHint / fmtSize are node-testable: `node devterm-ingest.js`.
 */
(function (root) {
  'use strict';

  var KIND = {
    image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'tiff', 'tif', 'avif', 'tga', 'ai', 'eps', 'psd'], hdri: ['hdr', 'exr'],
    model: ['glb', 'gltf'], convert3d: ['fbx', 'obj', 'stl', 'usd', 'usdz', 'usda', 'dae', 'blend', 'mtl'],
    splat: ['ply', 'splat', 'ksplat'],
    audio: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'opus', 'aiff'], video: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv'],
    text: ['txt', 'md', 'json', 'csv', 'xml', 'yaml', 'yml', 'srt', 'vtt'], code: ['js', 'mjs', 'css', 'html'],
    archive: ['zip'], doc: ['pdf', 'epub'], font: ['ttf', 'otf', 'woff', 'woff2']
  };
  function extOf(name) { var m = /\.([A-Za-z0-9]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function kindOf(name) { var e = extOf(name); for (var k in KIND) if (KIND[k].indexOf(e) !== -1) return k; return e ? 'other' : 'unknown'; }
  function routeHint(kind) {
    return ({ image: 'media wall / asset (or a skydome layer)', hdri: 'the skydome / env layer',
      model: '/var/www/scenes → walkable in /gallery', splat: 'the splat pipeline', audio: 'the room jukebox',
      video: 'a skydome video layer / watch-party', text: 'World-Tree Recall (or raise a wish)', code: 'a proposal (gated review)', archive: 'unpacked into /dropzone/<name>/ (server-side, bounded)', doc: "Xibu's library (a book for the palace)", convert3d: 'the CONVERT lane — Blender(docker) -> GLB -> walkable in /worlds + /forge', font: 'the type shelf' }[kind]) || 'staged for review';
  }
  function fmtSize(b) { b = +b || 0; return b < 1024 ? b + 'B' : b < 1048576 ? (b / 1024).toFixed(0) + 'KB' : (b / 1048576).toFixed(1) + 'MB'; }

  var API = { kindOf: kindOf, routeHint: routeHint, fmtSize: fmtSize, extOf: extOf };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(kindOf('scene.glb'), 'model');
      assert.strictEqual(kindOf('sky.hdr'), 'hdri');
      assert.strictEqual(kindOf('song.MP3'), 'audio');
      assert.strictEqual(kindOf('notes.md'), 'text');
      assert.strictEqual(kindOf('cloud.ply'), 'splat');
      assert.strictEqual(kindOf('weird.xyz'), 'other');
      assert.strictEqual(kindOf('noext'), 'unknown');
      assert.strictEqual(kindOf('pack.ZIP'), 'archive');
      assert.strictEqual(kindOf('book.pdf'), 'doc');
      assert.strictEqual(kindOf('rig.FBX'), 'convert3d');
      assert.strictEqual(kindOf('scan.tiff'), 'image');
      assert.ok(/CONVERT/.test(routeHint('convert3d')));
      assert.ok(/library/.test(routeHint('doc')));
      assert.ok(/unpacked/.test(routeHint('archive')));
      assert.ok(/gallery/.test(routeHint('model')));
      assert.strictEqual(fmtSize(2097152), '2.0MB');
      assert.strictEqual(fmtSize(500), '500B');
      console.log('devterm-ingest self-test: 17/17 OK');
    }
    return;
  }

  var MAX_DROP = 25 * 1024 * 1024;  // deploy-lane cap (books welcome)
  function HANDLE() { try { return localStorage.getItem('ff_name') || 'mark'; } catch (e) { return 'mark'; } }

  function mount() {
    if (document.getElementById('ingest-veil')) return;
    var css = document.createElement('style');
    css.textContent = [
      '#ingest-veil{position:fixed;inset:0;z-index:2147482000;display:none;align-items:center;justify-content:center;',
        'background:rgba(10,20,14,.72);border:3px dashed #6fffbf;color:#bfffe0;font:900 22px system-ui;text-align:center;pointer-events:none;}',
      '#ingest-veil.on{display:flex;}',
      '#ingest-toast{position:fixed;right:10px;bottom:10px;z-index:2147483100;max-width:min(92vw,380px);display:flex;flex-direction:column;gap:6px;}',
      '#ingest-toast .t{background:rgba(6,14,10,.96);border:1px solid #37e06a;border-radius:10px;padding:8px 11px;color:#dfffe8;font:12px/1.4 system-ui;box-shadow:0 8px 24px rgba(0,0,0,.6);}',
      '#ingest-toast .t b{color:#6fffbf;}',
      '#ingest-menu{position:fixed;z-index:2147483200;display:none;background:rgba(6,14,10,.98);border:1px solid #37e06a;border-radius:9px;padding:5px;font:13px system-ui;color:#dfffe8;box-shadow:0 10px 30px rgba(0,0,0,.7);}',
      '#ingest-menu.on{display:block;} #ingest-menu div{padding:7px 12px;cursor:pointer;border-radius:6px;white-space:nowrap;} #ingest-menu div:hover{background:#123a26;}',
      '#ingest-queue{position:fixed;left:10px;bottom:10px;z-index:2147483050;width:min(92vw,360px);max-height:46vh;display:none;flex-direction:column;background:rgba(6,14,10,.97);border:1px solid #37e06a;border-radius:12px;font:12px/1.4 system-ui;color:#dfffe8;box-shadow:0 10px 30px rgba(0,0,0,.7);}',
      '#ingest-queue.on{display:flex;}',
      '#ingest-queue header{display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid #1c4a30;font-weight:900;color:#6fffbf;}',
      '#ingest-queue header .sp{flex:1;} #ingest-queue header span{cursor:pointer;}',
      '#ingest-queue .rows{overflow-y:auto;padding:4px 6px;}',
      '#ingest-queue .row{padding:3px 4px;border-radius:6px;}',
      '#ingest-queue .row .rmain{display:flex;align-items:center;gap:6px;}',
      '#ingest-queue .row .bar{height:3px;background:#0d2418;border-radius:2px;margin-top:2px;overflow:hidden;transition:opacity .6s;}',
      '#ingest-queue .row .bar i{display:block;height:100%;width:2%;background:#6fd8ff;border-radius:2px;transition:width .25s;}',
      '#ingest-queue .row .tm{cursor:pointer;opacity:.75;} #ingest-queue .row .tm:hover{opacity:1;}',
      '#ingest-queue .row:hover{background:#0d2418;}',
      '#ingest-queue .row .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '#ingest-queue .row .st{color:#8fd8b0;font-size:11px;white-space:nowrap;}',
      '#ingest-queue .row .cp{cursor:pointer;opacity:.7;} #ingest-queue .row .cp:hover{opacity:1;}',
      '#ingest-queue .row.sub{padding-left:18px;font-size:11px;color:#bfe8d0;}'
    ].join('');
    document.head.appendChild(css);
    var veil = el('div', 'ingest-veil', '🐝 drop it — Percy will taste it'); document.body.appendChild(veil);
    var toasts = el('div', 'ingest-toast', ''); document.body.appendChild(toasts);
    var menu = document.createElement('div'); menu.id = 'ingest-menu';
    menu.innerHTML = '<div data-a="media">📂 Load media…</div><div data-a="folder">🗂 Load folder…</div><div data-a="percy">🐝 Ask Percy to sort a file</div>';
    document.body.appendChild(menu);
    var queue = document.createElement('div'); queue.id = 'ingest-queue';
    queue.innerHTML = '<header>📥 UPLOADS <span class="sp"></span><span id="iq-term" title="paste ALL landed paths into the terminal prompt">⏎ terminal</span> <span id="iq-copy" title="copy all landed paths">📋</span> <span id="iq-x">✕</span></header><div class="rows"></div>';
    document.body.appendChild(queue);
    var qRows = queue.querySelector('.rows'), landed = [];
    queue.querySelector('#iq-x').onclick = function () { queue.classList.remove('on'); };
    queue.querySelector('#iq-term').onclick = function () { if (landed.length) toTerminal(landed.join(' ')); else toast('nothing landed yet'); };
    queue.querySelector('#iq-copy').onclick = function () {
      var txt = landed.join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('📋 ' + landed.length + ' path(s) copied — paste into the terminal'); })
        .catch(function () { prompt('copy the landed paths:', txt); });
    };
    function qAdd(name, size, sub) {
      queue.classList.add('on');
      var r = document.createElement('div'); r.className = 'row' + (sub ? ' sub' : '');
      r.innerHTML = '<div class="rmain"><span class="nm">' + esc(name) + '</span><span class="st">⏳ ' + fmtSize(size) + '</span><span class="tm" title="paste path into terminal">⏎</span><span class="cp" title="copy path">📋</span></div><div class="bar"><i></i></div>';
      r.querySelector('.cp').style.display = 'none'; r.querySelector('.tm').style.display = 'none';
      var barI = r.querySelector('.bar i');
      qRows.appendChild(r); qRows.scrollTop = qRows.scrollHeight;
      return { prog: function (pct) { barI.style.width = Math.max(2, Math.min(100, pct)) + '%'; },
        done: function (stTxt, url) { r.querySelector('.st').textContent = stTxt; barI.style.width = '100%'; barI.style.background = '#37e06a'; setTimeout(function () { r.querySelector('.bar').style.opacity = '0'; }, 1200);
          if (url) { landed.push(url);
            var cp = r.querySelector('.cp'); cp.style.display = ''; cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).catch(function () { prompt('path:', url); }); toast('📋 ' + esc(url)); };
            var tm = r.querySelector('.tm'); tm.style.display = ''; tm.onclick = function () { toTerminal(url + ' '); }; } },
        fail: function (msg) { r.querySelector('.st').textContent = '❌ ' + msg; r.querySelector('.st').style.color = '#ff8a8a'; barI.style.background = '#ff5a7e'; barI.style.width = '100%'; } };
    }

    function el(t, id, html) { var e = document.createElement(t); if (id) e.id = id; if (html) e.innerHTML = html; return e; }
    // paste into the ttyd terminal prompt (no auto-submit — you type around it, then hit enter yourself)
    function toTerminal(text) { var t = window.term; if (!t || typeof t.paste !== 'function') { toast('terminal not reachable — copied instead'); try { navigator.clipboard.writeText(text); } catch (e) {} return false; } try { t.paste(text); toast('⏎ pasted into the terminal prompt'); return true; } catch (e) { return false; } }
    function toast(html, ms) { var t = el('div', '', html); t.className = 't'; toasts.appendChild(t); setTimeout(function () { t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 400); }, ms || 6000); return t; }

    // drag-and-drop
    var dc = 0;
    window.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.some.call(e.dataTransfer.types || [], function (t) { return t === 'Files'; })) { dc++; veil.classList.add('on'); } });
    window.addEventListener('dragover', function (e) { if (veil.classList.contains('on')) e.preventDefault(); });
    window.addEventListener('dragleave', function () { dc = Math.max(0, dc - 1); if (!dc) veil.classList.remove('on'); });
    window.addEventListener('drop', function (e) {
      e.preventDefault(); dc = 0; veil.classList.remove('on');
      var items = e.dataTransfer && e.dataTransfer.items;
      // FOLDER drag support: walk directory entries recursively (webkitGetAsEntry), bounded to 200
      // files per drop; plain files fall through to the same lane
      if (items && items.length && items[0].webkitGetAsEntry) {
        var got = [], pending = 0, CAP = 200, capped = false;
        var finish = function () { if (pending === 0) { if (capped) toast('⚠ folder drop capped at ' + CAP + ' files — zip the rest'); if (got.length) ingestFiles(got); } };
        var walk = function (entry) {
          if (got.length >= CAP) { capped = true; return; }
          if (entry.isFile) { pending++; entry.file(function (f) { if (got.length < CAP) got.push(f); pending--; finish(); }, function () { pending--; finish(); }); }
          else if (entry.isDirectory) { pending++; var rd = entry.createReader();
            (function readAll() { rd.readEntries(function (es) { if (!es.length) { pending--; finish(); return; } es.forEach(walk); readAll(); }, function () { pending--; finish(); }); })(); }
        };
        for (var i = 0; i < items.length; i++) { var en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry(); if (en) walk(en); }
        if (pending === 0 && !got.length) { var fs0 = e.dataTransfer.files; if (fs0 && fs0.length) ingestFiles(fs0); }
        return;
      }
      var fs = e.dataTransfer && e.dataTransfer.files; if (fs && fs.length) ingestFiles(fs);
    });

    // right-click menu
    window.addEventListener('contextmenu', function (e) { if (e.shiftKey) return; e.preventDefault(); menu.style.left = Math.min(e.clientX, innerWidth - 200) + 'px'; menu.style.top = Math.min(e.clientY, innerHeight - 120) + 'px'; menu.classList.add('on'); });
    window.addEventListener('click', function () { menu.classList.remove('on'); });
    menu.addEventListener('click', function (e) { var a = e.target.getAttribute('data-a'); if (a === 'media' || a === 'percy') pickFiles(); else if (a === 'folder') pickFolder(); });

    function pickFiles() { var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.onchange = function () { if (inp.files.length) ingestFiles(inp.files); }; inp.click(); }
    function pickFolder() {
      if (!window.showDirectoryPicker) { toast('🗂 folder picker needs a Chromium browser (File System Access API)'); return; }
      window.showDirectoryPicker().then(function (dir) { var got = []; (function walk(d) { return d.values ? (async function () { for await (var h of d.values()) if (h.kind === 'file') { got.push(await h.getFile()); } })() : null; })(dir).then(function () { if (got.length) ingestFiles(got); toast('🗂 folder: ' + got.length + ' files'); }); }).catch(function () {});
    }

    function ingestFiles(files) {
      var batch = Array.prototype.slice.call(files);
      // FRESH BATCH = fresh panel (Juna's cache fix): each new drop clears the previous batch's
      // rows + landed paths, so ⏎/📋 always carry THIS drop, never last session's haul
      qRows.innerHTML = ''; landed.length = 0;
      if (batch.length > 1) toast('📥 batch: <b>' + batch.length + '</b> files — watch the UPLOADS panel');
      batch.forEach(function (f) {
        var kind = kindOf(f.name);
        if (kind === 'archive') { ingestZip(f); return; }
        var row = qAdd(f.name, f.size);
        if (f.size > MAX_DROP) { row.fail('over 25MB — zip it and drop the zip'); askPercy(f.name, kind, f.size, true); return; }
        var r = new FileReader();
        r.onprogress = function (e) { if (e.lengthComputable) row.prog(e.loaded / e.total * 40); };
        r.onload = function () {
          row.prog(60);
          var b64 = String(r.result).split(',')[1] || '';
          fetch('/api/deploy/incoming', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, content: b64, encoding: 'base64', by: HANDLE(), kind: kind, where: 'devterm' }) })
            .then(function (x) { return x.json(); })
            .then(function (j) { if (j.ok) { row.done('🟢 ' + kind + ' · staged', 'game-workspace/incoming/' + f.name); askPercy(f.name, kind, f.size, false); } else row.fail(j.error || 'rejected'); })
            .catch(function () { row.fail('upload failed'); });
        };
        r.readAsDataURL(f);
      });
    }
    // ZIP: many files at once — server unpacks (bounded), classifies + ledgers each entry
    function ingestZip(f) {
      var row = qAdd('🗜 ' + f.name, f.size);
      new Promise(function (resolve, reject) {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/deploy/zip?name=' + encodeURIComponent(f.name) + '&by=' + encodeURIComponent(HANDLE()));
        xhr.setRequestHeader('Content-Type', 'application/zip');
        xhr.upload.onprogress = function (e) { if (e.lengthComputable) row.prog(e.loaded / e.total * 92); };   // last 8% = server unpack
        xhr.onload = function () { try { resolve(JSON.parse(xhr.responseText)); } catch (e) { reject(e); } };
        xhr.onerror = function () { reject(new Error('network')); };
        xhr.send(f);
      })
        .then(function (j) {
          if (!j.ok) { row.fail(j.error || 'unzip failed'); return; }
          var kept = j.entries.filter(function (x) { return !x.skipped; }), skipped = j.entries.length - kept.length;
          row.done('🟢 ' + kept.length + ' files → ' + j.dir + (skipped ? ' (' + skipped + ' skipped)' : ''), j.dir);
          var kinds = {};
          kept.forEach(function (x) { kinds[kindOf(x.name)] = (kinds[kindOf(x.name)] || 0) + 1;
            qAdd(x.name, x.size, true).done(kindOf(x.name), x.url); });
          var summary = Object.keys(kinds).map(function (k) { return kinds[k] + ' ' + k; }).join(', ');
          fetch('/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persona: 'percy', text: 'An archive "' + f.name + '" was unpacked into ' + j.dir + ' — contents: ' + (summary || 'nothing kept') + '. In ONE short line: taste the haul, where should it flow?' }) })
            .then(function (x) { return x.json(); }).then(function (jj) { if (jj && jj.text) toast('🐝 <b>Percy:</b> ' + esc(jj.text).slice(0, 240)); }).catch(function () {});
        })
        .catch(function () { row.fail('zip upload failed'); });
    }
    function askPercy(name, kind, size, noted) {
      fetch('/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persona: 'percy', text: 'A file was just dropped into the ingest: name="' + name + '", kind=' + kind + ', size=' + fmtSize(size) + (noted ? ' (too big to stage)' : '') + '. In ONE short line: what is it, and where should it go?' }) })
        .then(function (x) { return x.json(); }).then(function (j) { if (j && j.text) toast('🐝 <b>Percy:</b> ' + esc(j.text).slice(0, 240)); }).catch(function () {});
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }
    toast('📥 media ingest ready — <b>drop files or whole ZIPs</b> (many at once) or right-click → Load. Percy tastes the haul.', 8000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.DevtermIngest = { mount: mount, kindOf: kindOf, routeHint: routeHint, fmtSize: fmtSize };
})(typeof window !== 'undefined' ? window : globalThis);

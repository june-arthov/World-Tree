/* ══════════════════════════════════════════════════════════════
   field-hdri.js — 🌅 HDRI ENVIRONMENTS: upload one, light the field with it.

   Master: "I want to be able to upload HDRI files there."

   WHAT ALREADY EXISTED, and is therefore NOT rebuilt here. Checking first turned this from a server job
   into a client one:
     POST /api/public/upload      already accepts .hdr/.exr — the code says so in its own comment,
                                  "HDRI equirect env maps (mime is often octet-stream)". 80 MB, rate-limited,
                                  written to game-workspace/uploads/, served at /uploads/<file>.
     GET  /api/public/env-library already lists every uploaded environment PLUS seven curated on-box skies
                                  (Tree, Blue Nebulae, Nebula 2k + four backdrops), with kind and source.
                                  Its header records why it exists: "Uploaded HDRIs/skies were write-only."
     RGBELoader                   already vendored at farmforge/lib/vendor/ as a PLAIN GLOBAL SCRIPT, the
                                  same form this page already loads GLTFLoader and meshopt from.
   So there is no new endpoint, no new storage, and no new loader. This module is the client half that was
   missing: a picker, and the code that turns a chosen file into light.

   VERIFIED IN r128 BEFORE ANY UI WAS WRITTEN — three.js 128 has PMREMGenerator and DataTextureLoader in
   core, the vendored loader sets THREE.RGBELoader, and a real .hdr written by hand and pushed through the
   real endpoint loaded at 64×32 with EquirectangularReflectionMapping and generated a PMREM texture.

   WHAT AN HDRI IS FOR HERE. XELA's materials are PBR with clearcoat, transmission, ior and specular — they
   are designed to be lit by an environment and were getting a DirectionalLight and a little ambient. An
   HDRI as scene.environment is image-based lighting: it is the thing that makes her hull look like metal
   instead of like paint. That is the default use.
   USING ONE AS THE SKY IS SEPARATE, AND OFF BY DEFAULT. This field's sky is a real star catalogue — 9,096
   catalogued stars at their published coordinates. Replacing it with a photograph is a legitimate thing to
   want and a lie about where the stars are, so it is a deliberate switch that says what it does.

   HONEST LIMIT: .exr UPLOADS but cannot be shown. The only EXRLoader on the box is an ES module, which
   cannot be used alongside the r128 global build without vendoring a global copy. The picker says so on the
   row rather than failing silently when tapped.

   Exposes window.__fieldHdri. Node self-test: `node public/dreamfield/field-hdri.js`
   ══════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';

  var UPLOAD_URL = '/api/public/upload';
  var LIBRARY_URL = '/api/public/env-library';
  var MAX_UPLOAD = 80 * 1024 * 1024;          // the server's own cap, checked here so a 90 MB pick fails fast
  var STORE_KEY = 'df_hdri_v1';
  var PICKER_MAX = 40;                        // there are already 105 uploads; a picker is not an archive

  // ── pure helpers (node-tested) ────────────────────────────────────────────────────────────────
  function envKindOf(name) {
    var n = String(name || '').toLowerCase();
    if (/\.hdr$/.test(n)) return 'hdr';
    if (/\.exr$/.test(n)) return 'exr';
    if (/\.(jpg|jpeg|png|webp)$/.test(n)) return 'image';
    if (/\.(mp4|webm|mov)$/.test(n)) return 'video';
    return null;
  }
  // What THIS page can actually decode. .exr and video are listed by the server but cannot be turned into
  // an environment here, and saying so up front is better than a dead row.
  function canDecode(kind) { return kind === 'hdr' || kind === 'image'; }
  function whyNot(kind) {
    if (kind === 'exr') return 'EXR needs a loader this page does not carry';
    if (kind === 'video') return 'video skies are not wired here';
    return null;
  }
  // Decoded byte length of a base64 payload, so an oversized file is refused before it is sent.
  function base64Bytes(b64) {
    var s = String(b64 || '');
    if (!s.length) return 0;
    var pad = s.charCodeAt(s.length - 1) === 61 ? (s.charCodeAt(s.length - 2) === 61 ? 2 : 1) : 0;
    return Math.floor(s.length * 3 / 4) - pad;
  }
  function withinCap(bytes, cap) { return bytes > 0 && bytes <= (cap || MAX_UPLOAD); }
  function clampIntensity(v) {
    var n = +v;
    if (!isFinite(n)) return 1;
    return Math.max(0, Math.min(8, n));
  }
  // A library row's kind comes from its NAME or, failing that, its URL. The distinction is not academic:
  // the curated skies are called "Nebula 2k" and "Tree (default)" — friendly names with NO extension — so
  // reading the name alone returned null and every curated sky was silently dropped from the picker. The
  // self-test caught it before the UI was ever opened.
  function kindOfItem(i) {
    if (!i) return null;
    return envKindOf(i.name) || envKindOf(i.url);
  }
  // The picker's order: what you can use, curated skies ahead of the pile of uploads, most recent first —
  // and capped, because 105 rows is not a chooser.
  function rankEnvItems(items, max) {
    var list = (items || []).filter(function (i) { return i && i.url && kindOfItem(i); });
    var usable = list.filter(function (i) { return canDecode(kindOfItem(i)); });
    var rest = list.filter(function (i) { return !canDecode(kindOfItem(i)); });
    var score = function (i) {
      var s = 0;
      if (i.source === 'library') s += 1000;                       // curated first
      if (kindOfItem(i) === 'hdr') s += 500;                       // true HDR before a jpg backdrop
      return s;
    };
    usable.sort(function (a, b) { return score(b) - score(a) || (b.at || 0) - (a.at || 0); });
    return usable.concat(rest).slice(0, max || PICKER_MAX);
  }
  function prettyBytes(n) {
    if (!(n > 0)) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  // ── node self-test ────────────────────────────────────────────────────────────────────────────
  if (typeof window === 'undefined') {
    var bad = 0;
    var A = function (ok, m) { if (!ok) { console.log('FAIL ' + m); bad++; } };
    A(envKindOf('sky.hdr') === 'hdr' && envKindOf('SKY.HDR') === 'hdr', 'hdr, either case');
    A(envKindOf('a.exr') === 'exr', 'exr is recognised even though it cannot be shown');
    A(envKindOf('bg.jpg') === 'image' && envKindOf('b.webp') === 'image', 'equirect stills');
    A(envKindOf('clip.mp4') === 'video', 'video is recognised');
    A(envKindOf('notes.txt') === null && envKindOf('') === null && envKindOf(null) === null,
      'anything else is not an environment');
    A(envKindOf('/uploads/1785791383034-test-env.hdr') === 'hdr', 'a full URL works too');
    A(canDecode('hdr') && canDecode('image'), 'hdr and stills can be decoded here');
    A(!canDecode('exr') && !canDecode('video'), 'exr and video cannot, and the picker must say so');
    A(whyNot('exr') && whyNot('video') && whyNot('hdr') === null, 'and each refusal has a reason');

    // the size guard, which must agree with real base64
    var payload = Buffer.from('hello world, this is a test payload').toString('base64');
    A(base64Bytes(payload) === 35, 'base64 length decodes to the real byte count (' + base64Bytes(payload) + ')');
    A(base64Bytes(Buffer.from('a').toString('base64')) === 1, 'one byte, two pad chars');
    A(base64Bytes(Buffer.from('ab').toString('base64')) === 2, 'two bytes, one pad char');
    A(base64Bytes(Buffer.from('abc').toString('base64')) === 3, 'three bytes, no padding');
    A(base64Bytes('') === 0 && base64Bytes(null) === 0, 'an empty payload is zero, not NaN');
    A(withinCap(1024) && !withinCap(0) && !withinCap(90 * 1024 * 1024),
      'the 80 MB cap is enforced before anything is sent');
    A(withinCap(80 * 1024 * 1024) && !withinCap(80 * 1024 * 1024 + 1), 'and the boundary is exact');

    A(clampIntensity(1) === 1 && clampIntensity(0) === 0, 'intensity passes through in range');
    A(clampIntensity(-3) === 0 && clampIntensity(999) === 8, 'and is clamped at both ends');
    A(clampIntensity('x') === 1 && clampIntensity(undefined) === 1, 'garbage falls back to 1, not NaN');

    // the picker's ordering — the property that matters is that a usable row is never buried
    var items = [
      { name: 'old.jpg', url: '/u/a.jpg', source: 'upload', at: 1 },
      { name: 'broken.exr', url: '/u/b.exr', source: 'upload', at: 9 },
      { name: 'Nebula 2k', url: '/l/n.hdr', source: 'library' },
      { name: 'mine.hdr', url: '/u/c.hdr', source: 'upload', at: 5 },
      { name: 'notes.txt', url: '/u/d.txt', source: 'upload', at: 8 }
    ];
    // the exact fault: a curated row named without an extension must still be recognised
    A(kindOfItem({ name: 'Nebula 2k', url: '/l/n.hdr' }) === 'hdr',
      'a curated sky named "Nebula 2k" is found by its URL — reading the name alone dropped every one');
    A(kindOfItem({ name: 'mine.hdr', url: '/u/c.hdr' }) === 'hdr', 'and a real filename still works');
    A(kindOfItem({ name: 'Tree (default)', url: '/x/test tree 3.hdr' }) === 'hdr',
      'even with spaces and brackets, as the on-box curated list actually has');
    A(kindOfItem({ name: 'notes', url: '/u/d.txt' }) === null, 'and a non-environment is still rejected');
    A(kindOfItem(null) === null, 'a missing row is not a kind');

    var ranked = rankEnvItems(items, 10);
    A(ranked.length === 4, 'the .txt is dropped entirely, the other four remain');
    A(ranked[0].name === 'Nebula 2k', 'a curated HDR sorts first');
    A(ranked[1].name === 'mine.hdr', 'then an uploaded HDR, ahead of a jpg');
    A(ranked[2].name === 'old.jpg', 'then the still');
    A(ranked[3].name === 'broken.exr',
      'and the one that cannot be decoded sinks to the bottom rather than being hidden or leading');
    A(rankEnvItems(items, 2).length === 2, 'the cap is honoured — 105 uploads is not a chooser');
    A(rankEnvItems(null, 5).length === 0 && rankEnvItems([], 5).length === 0, 'no items, no rows');
    A(rankEnvItems([{ name: 'x.hdr' }], 5).length === 0, 'a row with no url is not offerable');

    A(prettyBytes(512) === '512 B' && prettyBytes(2048) === '2 KB' && prettyBytes(3145728) === '3.0 MB',
      'sizes read as sizes');
    A(prettyBytes(0) === '' && prettyBytes(-1) === '', 'and nothing is printed for nothing');

    console.log(bad ? '🔴 field-hdri core FAIL' : '🟢 field-hdri core PASS');
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { envKindOf: envKindOf, kindOfItem: kindOfItem, canDecode: canDecode, whyNot: whyNot,
        base64Bytes: base64Bytes, withinCap: withinCap, clampIntensity: clampIntensity,
        rankEnvItems: rankEnvItems, prettyBytes: prettyBytes, MAX_UPLOAD: MAX_UPLOAD };
    }
    if (bad) process.exitCode = 1;
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────
  var T = null, tries = 0, panel = null, loaderReady = false;
  var state = { applied: null, kind: null, lighting: true, asSky: false, intensity: 1,
    pmremMs: null, sourceSize: null, error: null };
  var current = { pmrem: null, raw: null };

  function saved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ url: state.applied, kind: state.kind,
        lighting: state.lighting, asSky: state.asSky, intensity: state.intensity }));
    } catch (e) { /* private mode: the choice simply does not persist */ }
  }

  // The vendored loader is a plain global script, fetched only when an HDR is actually chosen — no reason
  // to spend it on every page load.
  function ensureLoader() {
    if (loaderReady || root.THREE.RGBELoader) { loaderReady = true; return Promise.resolve(true); }
    return new Promise(function (res) {
      var s = document.createElement('script');
      s.src = '/farmforge/lib/vendor/RGBELoader.js?v=1';
      s.onload = function () { loaderReady = !!root.THREE.RGBELoader; res(loaderReady); };
      s.onerror = function () { res(false); };
      document.head.appendChild(s);
    });
  }

  // ── APPLY ONE ────────────────────────────────────────────────────────────────────────────────
  // PMREM (prefiltered mipmapped radiance environment map) is what turns an equirect image into something
  // a PBR material can be lit by. It is generated ONCE per choice, not per frame.
  function apply(url, kindHint) {
    var kind = kindHint || envKindOf(url);
    state.error = null;
    if (!canDecode(kind)) {
      state.error = whyNot(kind) || 'unsupported';
      render();
      return Promise.resolve(false);
    }
    var scene = root.__dfScene, ren = root.__dfRenderer || root.__dfRen;
    if (!scene || !ren) { state.error = 'no renderer'; return Promise.resolve(false); }

    var loadIt = (kind === 'hdr')
      ? ensureLoader().then(function (ok) {
          if (!ok) throw new Error('RGBELoader failed to load');
          return new Promise(function (res, rej) { new T.RGBELoader().load(url, res, undefined, rej); });
        })
      : new Promise(function (res, rej) {
          new T.TextureLoader().load(url, function (tx) {
            tx.mapping = T.EquirectangularReflectionMapping;
            res(tx);
          }, undefined, rej);
        });

    return loadIt.then(function (tex) {
      var t0 = (root.performance && root.performance.now) ? root.performance.now() : 0;
      var pm = new T.PMREMGenerator(ren);
      pm.compileEquirectangularShader();
      var rt = pm.fromEquirectangular(tex);
      pm.dispose();
      var t1 = (root.performance && root.performance.now) ? root.performance.now() : 0;
      // release whatever was mounted before, or every choice leaks a render target
      if (current.pmrem) { try { current.pmrem.dispose(); } catch (e) {} }
      if (current.raw) { try { current.raw.dispose(); } catch (e) {} }
      current.pmrem = rt; current.raw = tex;
      state.applied = url; state.kind = kind;
      state.pmremMs = +(t1 - t0).toFixed(1);
      mount();
      save(); render();
      return true;
    }).catch(function (e) {
      state.error = String((e && e.message) || e);
      render();
      return false;
    });
  }

  function mount() {
    var scene = root.__dfScene;
    if (!scene) return;
    scene.environment = (state.lighting && current.pmrem) ? current.pmrem.texture : null;
    // THE SKY IS A REAL STAR CATALOGUE. Replacing it is opt-in, and when it is on the catalogue is stood
    // down rather than left fighting the backdrop for the same pixels.
    scene.background = (state.asSky && current.pmrem) ? current.pmrem.texture : null;
    try {
      if (root.__fieldStars && root.__fieldStars.points) {
        var pts = root.__fieldStars.points();
        if (pts) pts.visible = !state.asSky;
      }
    } catch (e) { /* the dome is not load-bearing here */ }
    applyIntensity();
  }

  // envMapIntensity is per-material in r128 — there is no scene-wide exposure for the environment — so the
  // craft's materials are walked. Only the craft: the planets are lit by the real Sun and must stay that way.
  function applyIntensity() {
    var k = clampIntensity(state.intensity);
    ['__fieldXela', '__fieldJelbean'].forEach(function (mod) {
      try {
        var m = root[mod] && root[mod].model && root[mod].model();
        if (!m) return;
        m.traverse(function (o) {
          if (o.isMesh && o.material && 'envMapIntensity' in o.material) {
            o.material.envMapIntensity = k;
            o.material.needsUpdate = true;
          }
        });
      } catch (e) { /* a craft that is not loaded has nothing to light */ }
    });
  }

  function clear() {
    var scene = root.__dfScene;
    if (scene) { scene.environment = null; scene.background = null; }
    try {
      if (root.__fieldStars && root.__fieldStars.points()) root.__fieldStars.points().visible = true;
    } catch (e) {}
    if (current.pmrem) { try { current.pmrem.dispose(); } catch (e) {} current.pmrem = null; }
    if (current.raw) { try { current.raw.dispose(); } catch (e) {} current.raw = null; }
    state.applied = null; state.kind = null; state.error = null;
    save(); render();
  }

  // ── UPLOAD ───────────────────────────────────────────────────────────────────────────────────
  function upload(file) {
    if (!file) return Promise.resolve(null);
    var kind = envKindOf(file.name);
    if (!kind) { state.error = 'not an environment file'; render(); return Promise.resolve(null); }
    if (file.size > MAX_UPLOAD) {
      state.error = 'too big: ' + prettyBytes(file.size) + ' (cap ' + prettyBytes(MAX_UPLOAD) + ')';
      render(); return Promise.resolve(null);
    }
    state.error = null; state.uploading = file.name; render();
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = function () { rej(new Error('could not read the file')); };
      fr.readAsDataURL(file);
    }).then(function (b64) {
      // the cap is checked again on the DECODED length, because that is what the server will store
      if (!withinCap(base64Bytes(b64))) throw new Error('too big once decoded');
      return fetch(UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, mime: file.type || 'application/octet-stream',
          dataBase64: b64 }) }).then(function (r) { return r.json(); });
    }).then(function (j) {
      state.uploading = null;
      if (!j || !j.url) throw new Error((j && j.error) || 'upload refused');
      state.sourceSize = j.size;
      return refreshLibrary().then(function () { return apply(j.url, envKindOf(j.url)); })
        .then(function () { return j; });
    }).catch(function (e) {
      state.uploading = null;
      state.error = String((e && e.message) || e);
      render();
      return null;
    });
  }

  var library = [];
  function refreshLibrary() {
    return fetch(LIBRARY_URL).then(function (r) { return r.json(); }).then(function (j) {
      library = rankEnvItems((j && j.items) || [], PICKER_MAX);
      render();
      return library;
    }).catch(function () { library = []; return []; });
  }

  // ── THE PANEL ────────────────────────────────────────────────────────────────────────────────
  function css() {
    return '#df-hdri{position:fixed;z-index:62;right:16px;top:calc(env(safe-area-inset-top,0px) + 172px);'
      + 'width:min(330px,calc(100vw - 32px));max-height:min(62vh,540px);overflow-y:auto;display:none;'
      + 'background:rgba(5,10,13,.96);border:1px solid var(--hair);border-radius:12px;padding:12px;'
      + 'box-shadow:0 24px 60px rgba(0,0,0,.65);backdrop-filter:blur(8px);font-size:10px}'
      + '#df-hdri.on{display:block}'
      + 'body.df-phone #df-hdri{right:8px;left:8px;width:auto;top:auto;'
      + '  bottom:calc(env(safe-area-inset-bottom,0px) + 120px);max-height:52vh}'
      + '#df-hdri h4{margin:0 0 8px;font-size:9px;letter-spacing:.2em;color:var(--dim);font-weight:400}'
      + '#df-hdri .df-drop{border:1px dashed var(--hair);border-radius:9px;padding:14px 10px;'
      + '  text-align:center;color:var(--dim);cursor:pointer;transition:border-color .18s,color .18s}'
      + '#df-hdri .df-drop:hover,#df-hdri .df-drop.hot{border-color:var(--ink);color:var(--ink)}'
      + '#df-hdri .df-row{display:flex;align-items:center;gap:7px;padding:7px 6px;border-radius:7px;'
      + '  cursor:pointer;min-height:38px}'
      + '#df-hdri .df-row:hover{background:rgba(94,230,216,.09)}'
      + '#df-hdri .df-row.on{background:rgba(94,230,216,.17);color:var(--ink)}'
      + '#df-hdri .df-row.dim{opacity:.42;cursor:not-allowed}'
      + '#df-hdri .df-tag{font-size:7.5px;letter-spacing:.14em;color:var(--dim);flex:0 0 auto}'
      + '#df-hdri .df-nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '#df-hdri label{display:flex;align-items:center;gap:7px;padding:7px 2px;cursor:pointer;'
      + '  min-height:36px}'
      + '#df-hdri input[type=range]{width:100%;accent-color:var(--ink)}'
      + '#df-hdri .df-err{color:#ff9f9f;padding:6px 2px;line-height:1.5}'
      + '#df-hdri .df-note{color:var(--dim);opacity:.8;line-height:1.55;padding:4px 2px}';
  }

  function render() {
    if (!panel) return;
    var rows = library.map(function (i) {
      var k = kindOfItem(i);
      var ok = canDecode(k);
      var on = (i.url === state.applied);
      return '<div class="df-row' + (on ? ' on' : '') + (ok ? '' : ' dim') + '" data-url="'
        + encodeURI(i.url) + '" data-kind="' + k + '"'
        + (ok ? '' : ' title="' + whyNot(k) + '"') + '>'
        + '<span class="df-tag">' + (i.source === 'library' ? '◈' : '↑') + ' ' + k.toUpperCase() + '</span>'
        + '<span class="df-nm">' + String(i.name || i.url).replace(/[<>&]/g, '') + '</span>'
        + '<span class="df-tag">' + (ok ? prettyBytes(i.size) : 'n/a') + '</span></div>';
    }).join('');
    panel.innerHTML =
      '<h4>ENVIRONMENT · HDRI</h4>'
      + '<div class="df-drop" id="df-hdri-drop">'
      + (state.uploading ? 'uploading ' + state.uploading + '…'
          : 'drop a <b>.hdr</b> here, or tap to choose<br><span class="df-tag">up to '
            + prettyBytes(MAX_UPLOAD) + '</span>')
      + '</div>'
      + '<input type="file" id="df-hdri-file" accept=".hdr,.exr,.jpg,.jpeg,.png,.webp" style="display:none">'
      + (state.error ? '<div class="df-err">⚠ ' + String(state.error).replace(/[<>&]/g, '') + '</div>' : '')
      + '<h4 style="margin-top:12px">LIGHT THE CRAFT WITH IT</h4>'
      + '<label><input type="checkbox" id="df-hdri-ibl"' + (state.lighting ? ' checked' : '') + '>'
      + '<span>image-based lighting <span class="df-tag">PBR hulls</span></span></label>'
      + '<label><input type="checkbox" id="df-hdri-sky"' + (state.asSky ? ' checked' : '') + '>'
      + '<span>replace the sky <span class="df-tag">hides 9,096 real stars</span></span></label>'
      + '<div class="df-note">intensity ' + clampIntensity(state.intensity).toFixed(2) + '</div>'
      + '<input type="range" id="df-hdri-int" min="0" max="4" step="0.05" value="'
      + clampIntensity(state.intensity) + '">'
      + (state.applied
          ? '<div class="df-note">on: ' + String(state.applied).split('/').pop().replace(/[<>&]/g, '')
            + (state.pmremMs != null ? ' · PMREM ' + state.pmremMs + ' ms' : '') + '</div>'
            + '<div class="df-row" id="df-hdri-clear" style="justify-content:center">✕ remove</div>'
          : '')
      + '<h4 style="margin-top:10px">ON THE BOX</h4>' + (rows || '<div class="df-note">nothing yet</div>');

    var f = panel.querySelector('#df-hdri-file');
    panel.querySelector('#df-hdri-drop').onclick = function () { f.click(); };
    f.onchange = function () { if (f.files && f.files[0]) upload(f.files[0]); };
    panel.querySelector('#df-hdri-ibl').onchange = function () {
      state.lighting = this.checked; mount(); save();
    };
    panel.querySelector('#df-hdri-sky').onchange = function () {
      state.asSky = this.checked; mount(); save();
    };
    panel.querySelector('#df-hdri-int').oninput = function () {
      state.intensity = clampIntensity(this.value); applyIntensity();
      var n = panel.querySelector('.df-note'); if (n) n.textContent = 'intensity ' + state.intensity.toFixed(2);
      save();
    };
    var cl = panel.querySelector('#df-hdri-clear');
    if (cl) cl.onclick = clear;
    [].forEach.call(panel.querySelectorAll('.df-row[data-url]'), function (r) {
      r.onclick = function () {
        var k = r.getAttribute('data-kind');
        if (!canDecode(k)) { state.error = whyNot(k); render(); return; }
        apply(decodeURI(r.getAttribute('data-url')), k);
      };
    });
  }

  function build() {
    var st = document.createElement('style'); st.textContent = css(); document.head.appendChild(st);
    panel = document.createElement('div'); panel.id = 'df-hdri';
    document.body.appendChild(panel);
    // drag and drop onto the panel, because dragging a 40 MB sky onto a page is the natural gesture
    ['dragenter', 'dragover'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) {
        e.preventDefault(); var d = panel.querySelector('#df-hdri-drop'); if (d) d.classList.add('hot');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      panel.addEventListener(ev, function (e) {
        e.preventDefault(); var d = panel.querySelector('#df-hdri-drop'); if (d) d.classList.remove('hot');
      });
    });
    panel.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]);
    });
    render();
  }

  function boot() {
    T = root.THREE;
    if (!T || !root.__dfScene) { if (tries++ < 300) setTimeout(boot, 120); return; }
    build();
    refreshLibrary();

    root.__fieldHdri = {
      open: function (want) {
        var on = (want == null) ? !panel.classList.contains('on') : !!want;
        panel.classList.toggle('on', on);
        if (on) refreshLibrary();
        var b = document.getElementById('btn-hdri');
        if (b) b.classList.toggle('on', on);
        return on;
      },
      isOpen: function () { return !!(panel && panel.classList.contains('on')); },
      apply: apply,
      clear: clear,
      upload: upload,
      library: function () { return library.slice(); },
      refresh: refreshLibrary,
      setLighting: function (v) { state.lighting = v !== false; mount(); save(); return state.lighting; },
      setAsSky: function (v) { state.asSky = !!v; mount(); save(); return state.asSky; },
      setIntensity: function (v) {
        state.intensity = clampIntensity(v); applyIntensity(); save(); render();
        return state.intensity;
      },
      state: function () {
        var scene = root.__dfScene;
        return { applied: state.applied, kind: state.kind, lighting: state.lighting, asSky: state.asSky,
          intensity: clampIntensity(state.intensity), pmremMs: state.pmremMs, error: state.error,
          sceneEnvironmentSet: !!(scene && scene.environment),
          sceneBackgroundSet: !!(scene && scene.background),
          starDomeVisible: (function () {
            try { var p = root.__fieldStars && root.__fieldStars.points(); return p ? p.visible : null; }
            catch (e) { return null; }
          })(),
          libraryCount: library.length };
      }
    };

    // restore the last choice, so a sky survives a reload
    var s = saved();
    if (s && s.url) {
      state.lighting = s.lighting !== false;
      state.asSky = !!s.asSky;
      state.intensity = clampIntensity(s.intensity);
      apply(s.url, s.kind);
    }
    console.log('[field-hdri] ready — upload or pick an HDRI to light the field');
  }

  boot();
})(typeof window !== 'undefined' ? window : globalThis);

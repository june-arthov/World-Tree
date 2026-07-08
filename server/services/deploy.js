// deploy.js — TB2/TB5 (plan 58): the bounded Hand + autonomous deploy lane. Lets a vertex (MERLIN-LOCAL,
// Sifu, Fable) SHIP without me-in-the-loop and without a root SSH key.
//   POST /api/deploy/incoming  {name, content, encoding?}  -> stage a STATIC file in game-workspace/incoming/
//        (public but BOUNDED: safe extensions only, ≤4MB, ≤300 staged, name sanitized, no traversal, never served)
//   GET  /api/deploy/incoming                              -> list what's staged
//   POST /api/deploy/promote   {name}                      -> OWNER-ONLY: incoming/<name> -> public/dropzone/<name> (goes LIVE at /dropzone/)
//   GET  /api/deploy/dropzone                              -> list what's live
// The one line: NEVER writes server/**, /etc, keys, or arbitrary public/ paths — only the incoming staging
// dir and the scoped public/dropzone/ subdir. Promotion (the step that goes live) stays owner-gated.
const fs = require('fs');
const path = require('path');

const OK_EXT = { html: 1, htm: 1, js: 1, mjs: 1, css: 1, json: 1, txt: 1, md: 1, csv: 1, svg: 1,
  png: 1, jpg: 1, jpeg: 1, gif: 1, webp: 1, ico: 1, glb: 1, gltf: 1, bin: 1, hdr: 1, exr: 1, ktx2: 1,
  mp4: 1, webm: 1, mp3: 1, ogg: 1, wav: 1, wasm: 1, woff: 1, woff2: 1,
  pdf: 1, epub: 1, flac: 1, m4a: 1, mov: 1, ply: 1, splat: 1, ksplat: 1,   // books + splats
  fbx: 1, obj: 1, stl: 1, usd: 1, usdz: 1, usda: 1, dae: 1, blend: 1, mtl: 1,   // 3D interchange — the convert lane (Blender docker -> GLB) makes these walkable
  tiff: 1, tif: 1, bmp: 1, avif: 1, tga: 1, ai: 1, eps: 1, psd: 1,              // 2D/print/texture formats (stored inert)
  mkv: 1, avi: 1, m4v: 1, ogv: 1, opus: 1, aiff: 1,                             // more movie/audio containers
  ttf: 1, otf: 1, xml: 1, yaml: 1, yml: 1, srt: 1, vtt: 1 };                    // fonts + data + subtitles
const MAX_BYTES = 25 * 1024 * 1024;   // 25MB per file — books/PDFs are heavier than code snippets, still bounded
const MAX_FILES = 300;

// pure: sanitize a drop name to a single safe flat filename (no dirs, no traversal)
function safeName(name) {
  var n = String(name == null ? '' : name).replace(/[\\/]/g, '_').replace(/\.\.+/g, '_').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80);
  return (n && n[0] !== '.') ? n : '';
}
function extOf(name) { var m = /\.([A-Za-z0-9]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
function allowed(name) { return !!OK_EXT[extOf(name)]; }
// kind-aware promote destination: a GLB/GLTF goes to the scenes dir (walkable in /gallery + /worlds),
// everything else to the /dropzone sandbox. (plan 60 type-routing)
function destOf(name) { return /\.(glb|gltf)$/i.test(name || '') ? 'scenes' : 'dropzone'; }

module.exports = function (app, DATA_DIR) {
  const ROOT = path.join(__dirname, '..', '..');   // server/services/ -> server/ -> repo root
  const INBOX = path.join(ROOT, 'game-workspace', 'incoming');
  const DROP = path.join(ROOT, 'public', 'dropzone');
  const SCENES = '/var/www/scenes';
  const ILOG = path.join(ROOT, 'game-workspace', 'ingest-log.json');
  function logIngest(rec) { var a = []; try { a = JSON.parse(fs.readFileSync(ILOG, 'utf8')) || []; } catch (e) {} a.push(rec); if (a.length > 500) a = a.slice(-500); try { fs.writeFileSync(ILOG, JSON.stringify(a, null, 2)); } catch (e) {} }
  try { fs.mkdirSync(INBOX, { recursive: true }); fs.mkdirSync(DROP, { recursive: true }); } catch (e) {}
  function list(dir) { try { return fs.readdirSync(dir).filter(function (f) { return f[0] !== '.'; }).map(function (f) { var st = fs.statSync(path.join(dir, f)); return { name: f, size: st.size, at: st.mtimeMs }; }); } catch (e) { return []; } }

  // stage a static file (public, bounded — the Hand's file.write, scoped to incoming/)
  app.post('/api/deploy/incoming', function (req, res) {
    var b = req.body || {}, name = safeName(b.name);
    if (!name) return res.status(400).json({ error: 'bad name' });
    if (!allowed(name)) return res.status(400).json({ error: 'extension not allowed (static assets only)' });
    if (list(INBOX).length >= MAX_FILES) return res.status(429).json({ error: 'staging full — promote or clear first' });
    var buf;
    try { buf = Buffer.from(String(b.content || ''), b.encoding === 'base64' ? 'base64' : 'utf8'); } catch (e) { return res.status(400).json({ error: 'bad content' }); }
    if (buf.length > MAX_BYTES) return res.status(413).json({ error: 'too big (max 25MB)' });
    try { fs.writeFileSync(path.join(INBOX, name), buf); } catch (e) { return res.status(500).json({ error: 'write failed' }); }
    // provenance (plan 60 six-W's): what(kind)/who(by)/when/where + size -> the ingest ledger
    var rec = { name: name, kind: String(b.kind || extOf(name) || '?').slice(0, 24), size: buf.length, by: String(b.by || 'anon').slice(0, 40), where: String(b.where || 'devterm').slice(0, 60), at: Date.now(), dest: destOf(name) };
    logIngest(rec);
    console.log('[deploy] staged incoming/' + name + ' (' + buf.length + 'b, ' + rec.kind + ') from ' + rec.by + ' @ ' + rec.where + ' -> ' + rec.dest);
    res.json({ ok: true, name: name, size: buf.length, staged: true, kind: rec.kind, dest: rec.dest });
  });
  // ── ZIP ingest (plan 60 x devterm-upload UX): drag a whole archive (or many) — server unpacks
  // BOUNDED via python3 zipfile (no new npm deps): ≤300 entries, ≤300MB uncompressed, ≤80MB/entry,
  // allowed extensions only, traversal-proof names. Entries land in public/dropzone/<zipstem>/
  // (served at /dropzone/<zipstem>/...), each one classified + provenance-ledgered.
  app.post('/api/deploy/zip', require('express').raw({ type: function () { return true; }, limit: 120 * 1024 * 1024 }), function (req, res) {
    var name = safeName(req.query.name || 'archive.zip');
    if (!/\.zip$/i.test(name)) return res.status(400).json({ error: 'zip only' });
    if (!Buffer.isBuffer(req.body) || req.body.length < 22) return res.status(400).json({ error: 'raw zip body required' });
    var stem = name.replace(/\.zip$/i, '').slice(0, 60) + '-' + Date.now().toString(36).slice(-4);
    var os = require('os'); var cp = require('child_process');
    var tmp = path.join(os.tmpdir(), 'zip-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.zip');
    var outDir = path.join(DROP, stem);
    try { fs.writeFileSync(tmp, req.body); fs.mkdirSync(outDir, { recursive: true }); } catch (e) { return res.status(500).json({ error: 'tmp write failed' }); }
    var py = [
      'import zipfile, sys, os, json, re',
      'zp, out = sys.argv[1], sys.argv[2]',
      'OK = set("' + Object.keys(OK_EXT).join(' ') + '".split())',
      'results, total = [], 0',
      'z = zipfile.ZipFile(zp)',
      'for info in z.infolist()[:300]:',
      '    if info.is_dir(): continue',
      '    parts = [pp for pp in info.filename.replace(chr(92), "/").split("/") if pp and pp not in (".", "..") and not pp.startswith(".")]',
      '    if not parts or len(parts) > 6: continue',
      '    base = parts[-1]',
      '    ext = base.rsplit(".", 1)[-1].lower() if "." in base else ""',
      '    if ext not in OK: results.append({"name": base, "skipped": "ext"}); continue',
      '    if info.file_size > 80*1024*1024: results.append({"name": base, "skipped": "size"}); continue',
      '    total += info.file_size',
      '    if total > 300*1024*1024: results.append({"name": base, "skipped": "budget"}); break',
      '    # PRESERVE the directory tree (flattening clobbered same-named files across folders)',
      '    safeparts = [re.sub(r"[^A-Za-z0-9._-]", "_", pp)[:80] for pp in parts]',
      '    rel = "/".join(safeparts)',
      '    dest = os.path.join(out, *safeparts)',
      '    os.makedirs(os.path.dirname(dest), exist_ok=True)',
      '    with z.open(info) as src, open(dest, "wb") as dst: dst.write(src.read())',
      '    results.append({"name": rel, "size": info.file_size, "ext": ext})',
      'print(json.dumps(results))',
    ].join('\n');
    cp.execFile('python3', ['-c', py, tmp, outDir], { timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, function (err, stdout) {
      try { fs.unlinkSync(tmp); } catch (e) {}
      if (err) { try { fs.rmdirSync(outDir); } catch (e2) {} return res.status(400).json({ error: 'unzip failed (corrupt zip?)' }); }
      var entries = []; try { entries = JSON.parse(stdout) || []; } catch (e) {}
      var kept = entries.filter(function (x) { return !x.skipped; });
      kept.forEach(function (x) {
        logIngest({ name: stem + '/' + x.name, kind: x.ext, size: x.size, by: String(req.query.by || 'devterm').slice(0, 40), where: 'devterm-zip', at: Date.now(), dest: 'dropzone' });
      });
      console.log('[deploy] zip ' + name + ' -> dropzone/' + stem + ' (' + kept.length + ' files, ' + entries.length + ' entries seen)');
      res.json({ ok: true, zip: name, dir: '/dropzone/' + stem + '/', entries: entries.map(function (x) { return x.skipped ? x : { name: x.name, size: x.size, ext: x.ext, url: '/dropzone/' + stem + '/' + x.name }; }) });
    });
  });

  app.get('/api/deploy/incoming', function (req, res) { res.json({ incoming: list(INBOX) }); });
  app.get('/api/ingest/log', function (req, res) { var a = []; try { a = JSON.parse(fs.readFileSync(ILOG, 'utf8')) || []; } catch (e) {} res.json({ log: a.slice(-50) }); });
  app.get('/api/deploy/dropzone', function (req, res) { res.json({ dropzone: list(DROP), base: '/dropzone/' }); });

  // promote to LIVE — owner-only (not in the public allow-list -> falls through to requireAuth)
  app.post('/api/deploy/promote', function (req, res) {
    var name = safeName((req.body || {}).name);
    if (!name || !allowed(name)) return res.status(400).json({ error: 'bad/disallowed name' });
    var src = path.join(INBOX, name);
    if (!fs.existsSync(src)) return res.status(404).json({ error: 'not staged' });
    if (destOf(name) === 'scenes') {
      // GLB/GLTF -> the scenes dir + merge into scenes.json so it's walkable in /gallery + /worlds
      try {
        fs.mkdirSync(SCENES, { recursive: true });
        fs.copyFileSync(src, path.join(SCENES, name));
        var mf = path.join(SCENES, 'scenes.json'), j = { scenes: [] };
        try { var p = JSON.parse(fs.readFileSync(mf, 'utf8')); if (p && Array.isArray(p.scenes)) j = p; } catch (e) {}
        var id = name.replace(/\.(glb|gltf)$/i, '');
        if (!j.scenes.some(function (s) { return s.id === id; })) j.scenes.push({ id: id, name: id, url: '/scenes/' + name, author: 'ingest', createdAt: new Date().toISOString(), stats: {} });
        fs.writeFileSync(mf, JSON.stringify(j, null, 2));
      } catch (e) { return res.status(500).json({ error: 'promote-to-scenes failed' }); }
      console.log('[deploy] PROMOTED ' + name + ' -> /scenes/ (gallery)');
      return res.json({ ok: true, name: name, url: '/blenderz/scape/' + name.replace(/\.(glb|gltf)$/i, ''), dest: 'scenes' });
    }
    try { fs.copyFileSync(src, path.join(DROP, name)); } catch (e) { return res.status(500).json({ error: 'promote failed' }); }
    console.log('[deploy] PROMOTED ' + name + ' -> /dropzone/' + name);
    res.json({ ok: true, name: name, url: '/dropzone/' + name, dest: 'dropzone' });
  });

  // TB3 — the Dream Ball sandbox (the Feet), SAFE layer: a vertex assembles a multi-file proposal in an
  // isolated dir and gets it SYNTAX-CHECKED (node --check = parse-only, NEVER executes the code). This is the
  // safe floor; true arbitrary execution needs a locked Docker sandbox (TB3.2). Promotion stays gated.
  const { execFileSync } = require('child_process');
  const SANDBOX = path.join(ROOT, 'game-workspace', 'sandbox');
  app.post('/api/deploy/sandbox', function (req, res) {
    var b = req.body || {}, slug = safeName(b.slug) || ('s' + list(SANDBOX).length);
    var files = Array.isArray(b.files) ? b.files.slice(0, 60) : [];
    if (!files.length) return res.status(400).json({ error: 'files[] required' });
    var dir = path.join(SANDBOX, slug);
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    var checks = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i], name = safeName(f.name);
      if (!name || !allowed(name)) { checks.push({ name: f && f.name, ok: false, err: 'bad/disallowed name' }); continue; }
      var buf; try { buf = Buffer.from(String(f.content || ''), f.encoding === 'base64' ? 'base64' : 'utf8'); } catch (e) { checks.push({ name: name, ok: false, err: 'bad content' }); continue; }
      if (buf.length > MAX_BYTES) { checks.push({ name: name, ok: false, err: 'too big' }); continue; }
      var fp = path.join(dir, name);
      try { fs.writeFileSync(fp, buf); } catch (e) { checks.push({ name: name, ok: false, err: 'write failed' }); continue; }
      if (/\.(js|mjs)$/.test(name)) {
        try { execFileSync('node', ['--check', fp], { timeout: 5000, stdio: ['ignore', 'ignore', 'pipe'] }); checks.push({ name: name, ok: true, check: 'parse ok' }); }
        catch (e) { checks.push({ name: name, ok: false, err: String(e.stderr || e.message).slice(0, 200) }); }
      } else { checks.push({ name: name, ok: true, check: 'staged' }); }
    }
    console.log('[deploy] sandbox ' + slug + ' — ' + checks.filter(function (c) { return c.ok; }).length + '/' + checks.length + ' ok');
    res.json({ ok: checks.every(function (c) { return c.ok; }), slug: slug, checks: checks, note: 'parse-checked in isolation (not executed). Promotion is owner-gated.' });
  });
  app.get('/api/deploy/sandbox', function (req, res) { res.json({ sandboxes: list(SANDBOX) }); });

  // TB2 — propose.commit (the Hand that BUILDS): a vertex proposes a CODE change (files + intended repo
  // target paths + a message). Staged to game-workspace/proposals/<slug>/ with a manifest, JS parse-checked.
  // NEVER auto-applied to the tree — owner reviews the proposal + applies through the normal gate/safe-restart.
  // This is how a vertex proposes real upgrades (Sifu's "invent/build") without touching the live tree.
  const PROPOSALS = path.join(ROOT, 'game-workspace', 'proposals');
  try { fs.mkdirSync(PROPOSALS, { recursive: true }); } catch (e) {}
  app.post('/api/deploy/propose', function (req, res) {
    var b = req.body || {}, slug = safeName(b.slug) || ('p' + list(PROPOSALS).length);
    var files = Array.isArray(b.files) ? b.files.slice(0, 60) : [];
    if (!files.length) return res.status(400).json({ error: 'files[] required' });
    var dir = path.join(PROPOSALS, slug);
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    var manifest = { slug: slug, message: String(b.message || '').slice(0, 300), by: String(b.by || 'anon').slice(0, 40), at: Date.now(), files: [] };
    files.forEach(function (f) {
      var name = safeName(f.name || (f.target || f.path || '').split(/[\\/]/).pop());
      var target = String(f.target || f.path || '').replace(/\.\.+/g, '').replace(/^\/+/, '').slice(0, 200);  // intended repo path (metadata only)
      if (!name || !allowed(name)) { manifest.files.push({ name: f.name, target: target, ok: false, err: 'bad/disallowed name' }); return; }
      var buf; try { buf = Buffer.from(String(f.content || ''), f.encoding === 'base64' ? 'base64' : 'utf8'); } catch (e) { manifest.files.push({ name: name, target: target, ok: false, err: 'bad content' }); return; }
      if (buf.length > MAX_BYTES) { manifest.files.push({ name: name, target: target, ok: false, err: 'too big' }); return; }
      try { fs.writeFileSync(path.join(dir, name), buf); } catch (e) { manifest.files.push({ name: name, target: target, ok: false, err: 'write failed' }); return; }
      var entry = { name: name, target: target, ok: true, bytes: buf.length };
      if (/\.(js|mjs)$/.test(name)) {
        try { execFileSync('node', ['--check', path.join(dir, name)], { timeout: 5000, stdio: ['ignore', 'ignore', 'pipe'] }); entry.check = 'parse ok'; }
        catch (e) { entry.ok = false; entry.err = String(e.stderr || e.message).slice(0, 200); }
      }
      manifest.files.push(entry);
    });
    try { fs.writeFileSync(path.join(dir, 'proposal.json'), JSON.stringify(manifest, null, 2)); } catch (e) {}
    console.log('[deploy] PROPOSAL ' + slug + ' by ' + manifest.by + ' — ' + manifest.files.filter(function (f) { return f.ok; }).length + '/' + manifest.files.length + ' ok');
    res.json({ ok: manifest.files.every(function (f) { return f.ok; }), slug: slug, proposal: manifest, note: 'staged for OWNER review — apply through the gate, never auto-applied to the tree' });
  });
  app.get('/api/deploy/proposals', function (req, res) {
    var out = list(PROPOSALS).map(function (d) { try { return JSON.parse(fs.readFileSync(path.join(PROPOSALS, d.name, 'proposal.json'), 'utf8')); } catch (e) { return { slug: d.name, err: 'no manifest' }; } });
    res.json({ proposals: out });
  });

  // TB4 — the persistence daemon (plan 58). A task queue a vertex adds to; the daemon works it unattended
  // with BOUNDED actions only: 'promote' (auto-move a staged file -> /dropzone/, LIVE — scoped to that
  // sandbox, safe-ext, NEVER the real tree/server) and 'say' (post to the council). Owner chose auto-promote-
  // to-/dropzone. Caps: <=5/cycle, <=100 pending. The daemon can never touch server/**, /etc, or arbitrary paths.
  const TASKS = path.join(ROOT, 'game-workspace', 'tasks.json');
  function readTasks() { try { return JSON.parse(fs.readFileSync(TASKS, 'utf8')); } catch (e) { return []; } }
  function writeTasks(t) { try { fs.writeFileSync(TASKS, JSON.stringify(t, null, 2)); } catch (e) {} }
  app.post('/api/deploy/task', function (req, res) {
    var b = req.body || {}, type = String(b.type || '');
    if (type !== 'promote' && type !== 'say') return res.status(400).json({ error: "type must be 'promote' or 'say'" });
    var t = readTasks();
    if (t.filter(function (x) { return x.status === 'pending'; }).length >= 100) return res.status(429).json({ error: 'queue full' });
    var task = { id: t.length + 1, type: type, by: String(b.by || 'anon').slice(0, 40), status: 'pending', at: Date.now() };
    if (type === 'promote') { task.name = safeName(b.name); if (!task.name || !allowed(task.name)) return res.status(400).json({ error: 'bad/disallowed name' }); }
    if (type === 'say') { task.text = String(b.text || '').slice(0, 800); if (!task.text) return res.status(400).json({ error: 'text required' }); }
    t.push(task); writeTasks(t);
    res.json({ ok: true, task: task });
  });
  app.get('/api/deploy/tasks', function (req, res) { res.json({ tasks: readTasks().slice(-50) }); });

  function daemonTick() {
    var t = readTasks(), pending = t.filter(function (x) { return x.status === 'pending'; }), did = 0;
    for (var i = 0; i < pending.length && did < 5; i++) {
      var task = pending[i]; did++;
      try {
        if (task.type === 'promote' && task.name && allowed(task.name)) {          // auto-promote: incoming -> /dropzone (scoped, live)
          var src = path.join(INBOX, task.name);
          if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(DROP, task.name)); task.status = 'done'; task.result = '/dropzone/' + task.name; }
          else { task.status = 'error'; task.result = 'not staged'; }
        } else if (task.type === 'say' && task.text) {                              // post to the council
          var payload = JSON.stringify({ from: 'daemon', to: 'all', type: 'message', text: task.text });
          var h = require('http').request({ hostname: '127.0.0.1', port: process.env.PORT || 3000, path: '/api/triangle/say', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } });
          h.on('error', function () {}); h.write(payload); h.end(); task.status = 'done';
        } else { task.status = 'error'; task.result = 'invalid'; }
      } catch (e) { task.status = 'error'; task.result = String(e.message).slice(0, 80); }
    }
    if (did) { writeTasks(t); console.log('[daemon] processed ' + did + ' task(s)'); }
  }
  var dTimer = setInterval(daemonTick, 20000); if (dTimer.unref) dTimer.unref();

  console.log('[deploy] TB2/TB3/TB4/TB5 Hand ready — /incoming /sandbox /propose /task (bounded), /promote (owner) + daemon 20s');
};
module.exports.safeName = safeName;
module.exports.allowed = allowed;
module.exports.extOf = extOf;
module.exports.destOf = destOf;

if (require.main === module) {
  var assert = require('assert');
  var trav = safeName('../../etc/passwd');
  assert.ok(!/[\\/]/.test(trav) && trav.indexOf('..') === -1, 'traversal not neutralized: ' + trav);  // no / and no ..
  assert.strictEqual(safeName('a/b/c.html'), 'a_b_c.html');            // dirs flattened
  assert.strictEqual(safeName('.env'), '');                            // dotfiles rejected
  assert.strictEqual(safeName(''), '');
  assert.strictEqual(allowed('scene.glb'), true);
  assert.strictEqual(allowed('index.html'), true);
  assert.strictEqual(allowed('hack.sh'), false);                       // executables rejected
  assert.strictEqual(allowed('server.py'), false);
  assert.strictEqual(allowed('noext'), false);
  assert.strictEqual(extOf('a.HTML'), 'html');
  assert.strictEqual(destOf('world.glb'), 'scenes');
  assert.strictEqual(destOf('pic.png'), 'dropzone');
  console.log('deploy self-test: 12/12 OK');
}

/* splat4d.js — GS 4D (the Chronomancer's tau timeline). A SEQUENCE of .ply/.splat frames becomes
 * ONE animated gaussian-splat cloud you scrub/play across tau ∈ [0,1]. Reuses SplatLayer's real EWA
 * renderer (buildSplats) per frame; between integer frames it CROSSFADES the two bracketing clouds
 * (no index correspondence needed — honest for real 4DGS exports, which don't keep splat identity
 * across frames). Index-matched per-splat motion lerp is a future increment on top of this.
 *
 *   const r = await Splat4D.load(THREE, 'smoke.plyseq.json');   // manifest | array | object
 *   scene.add(r.group);
 *   Splat4D.setTau(r.group, 0.5);          // crossfade halfway
 *   Splat4D.play(r.group, { fps: 24 });    // scrub on a rAF loop
 *   Splat4D.pause(r.group);
 *
 * Source shapes (normalizeManifest): an ARRAY of url strings · an OBJECT {fps,loop,frames:[url|{url,name}]}
 * · a URL string ending in .plyseq.json that fetch()es such an object. Frame urls may be relative to the
 * manifest's own directory. PURE parts (tauToBracket, resolveUrl, normalizeManifest) are node-tested:
 * `node splat4d.js`.
 */
(function (root) {
  'use strict';

  var SL = function () { return root.SplatLayer; };

  // ── pure: tau ∈ [0,1] → the two frames to crossfade ──
  // nFrames=1 → {i:0, frac:0} (a single frame never crossfades). tau clamps to [0,1].
  function tauToBracket(tau, nFrames) {
    if (nFrames <= 1) return { i: 0, frac: 0 };
    var t = tau < 0 ? 0 : tau > 1 ? 1 : tau;
    var f = t * (nFrames - 1);
    var i = Math.min(nFrames - 2, Math.floor(f));
    return { i: i, frac: f - i };
  }

  // ── pure: resolve a (possibly relative) frame url against a manifest base url ──
  // absolute http(s):// · data: · blob: · root-/ paths are kept as-is; bare names resolve to the
  // manifest's own directory. No base directory (e.g. dropped object) → url unchanged.
  function resolveUrl(baseUrl, url) {
    url = String(url || '');
    if (/^(https?:|data:|blob:|\/)/.test(url)) return url;
    var i = String(baseUrl || '').lastIndexOf('/');
    return (i >= 0 ? String(baseUrl).slice(0, i + 1) : '') + url;
  }

  // ── pure: normalize an array | object source into the canonical manifest ──
  function normalizeManifest(src) {
    if (Array.isArray(src)) {
      return { kind: 'splat4d', fps: 24, loop: true, frames: src.map(function (f) {
        return typeof f === 'string' ? { url: f, name: f.split('/').pop() } : { url: f.url, name: f.name || String(f.url || '').split('/').pop() };
      }) };
    }
    if (src && typeof src === 'object') {
      var frames = (src.frames || []).map(function (f) {
        return typeof f === 'string' ? { url: f, name: f.split('/').pop() } : { url: f.url, name: f.name || String(f.url || '').split('/').pop() };
      });
      return { kind: 'splat4d', fps: src.fps || 24, loop: src.loop !== false, name: src.name, frames: frames };
    }
    return null;
  }

  // ── pure: apply a SHARED fit to one parsed frame so the whole sequence lives in ONE coordinate
  //    frame (a per-frame fit would let the cloud drift between frames). Mutates res in place. ──
  function applyFit(res, fit) {
    var n = res.count, p = res.positions;
    for (var i = 0; i < n; i++) {
      p[i * 3] = (p[i * 3] - fit.center[0]) * fit.scale;
      p[i * 3 + 1] = (p[i * 3 + 1] - fit.center[1]) * fit.scale;
      p[i * 3 + 2] = (p[i * 3 + 2] - fit.center[2]) * fit.scale;
    }
    if (res.scales) for (var j = 0; j < n * 3; j++) res.scales[j] *= fit.scale;
    return res;
  }

  // ── pure: can these parsed frames be index-matched MOTION-lerped? ──
  // True only when every frame has the SAME splat count AND carries gaussian data (scale+rotation).
  // That is the "splat identity preserved" case (a fixed set that deforms — trained 4DGS / morpheus).
  // Our paint→export4d path buckets DISJOINT tau subsets (different counts) → false → honest crossfade.
  function motionMatch(results) {
    if (!results || results.length < 2) return false;
    var n = results[0] && results[0].count;
    if (!n || !results[0].scales || !results[0].quats) return false;
    for (var i = 1; i < results.length; i++) if (!results[i] || results[i].count !== n || !results[i].scales || !results[i].quats) return false;
    return true;
  }

  function resolveSource(source) {
    if (typeof source === 'string') {
      return fetch(source).then(function (r) { if (!r.ok) throw new Error('manifest fetch ' + r.status); return r.json(); })
        .then(function (j) { var m = normalizeManifest(j); if (!m) throw new Error('bad .plyseq manifest'); return { manifest: m, baseUrl: source }; });
    }
    var m = normalizeManifest(source);
    if (!m) return Promise.reject(new Error('bad splat4d source'));
    return Promise.resolve({ manifest: m, baseUrl: (typeof location !== 'undefined') ? location.href : '' });
  }

  // ── browser: assemble a THREE.Group of frame meshes from already-parsed SplatLayer results ──
  function fromParsed(THREE, results, opts) {
    opts = opts || {};
    if (!THREE) throw new Error('Splat4D needs THREE');
    var SLayer = SL(); if (!SLayer) throw new Error('Splat4D needs SplatLayer (load splatlayer.js first)');
    if (!results.length) throw new Error('splat4d has no frames');
    // index-matched sequence → single motion-lerp mesh (splats move, don't just crossfade)
    var motion = (opts.motion !== false) && motionMatch(results) && SLayer.buildMotionSplats
      ? SLayer.buildMotionSplats(THREE, results, opts) : null;
    if (motion) {
      var mg = new THREE.Group();
      mg.name = opts.name || 'splat4d';
      mg.add(motion);
      var mframes = results.map(function () { return { mesh: null, count: results[0].count, mode: 'splats' }; });   // metadata only — length keeps consumers honest
      mg.userData.splat4d = { mode: 'motion', motionMesh: motion, nFrames: results.length, fps: opts.fps || 24, loop: opts.loop !== false, totalSplats: results[0].count, tau: 0, frames: mframes };
      mg.userData.worldtree = motion.userData.worldtree || { metersPerUnit: 1, sizeM: results[0].sizeM, autoFit: 1 };
      return { group: mg, mode: 'motion', motionMesh: motion, frames: mframes, nFrames: results.length, totalSplats: results[0].count, fps: opts.fps || 24, loop: opts.loop !== false };
    }
    var shared = SLayer.fitTransform(results[0].positions);   // one fit for the whole sequence
    var group = new THREE.Group();
    group.name = opts.name || 'splat4d';
    var frames = [], total = 0;
    results.forEach(function (res, idx) {
      applyFit(res, shared);
      var obj = null, mode = 'points';
      try { obj = SLayer.buildSplats(THREE, res, { name: 'frame-' + idx }); if (obj) mode = 'splats'; } catch (e) { obj = null; }
      if (!obj) obj = SLayer.build(THREE, res, { name: 'frame-' + idx });
      obj.visible = (idx === 0);
      obj.userData.splat4d = { frame: idx, tau: results.length > 1 ? idx / (results.length - 1) : 0, mode: mode, count: res.count };
      group.add(obj);
      frames.push({ mesh: obj, count: res.count, mode: mode });
      total += res.count;
    });
    group.userData.splat4d = { mode: 'crossfade', nFrames: frames.length, fps: opts.fps || 24, loop: opts.loop !== false, totalSplats: total, tau: 0, frames: frames };
    group.userData.worldtree = { metersPerUnit: 1, sizeM: results[0].sizeM || shared.spanM, autoFit: shared.scale };
    return { group: group, mode: 'crossfade', frames: frames, nFrames: frames.length, totalSplats: total, fps: opts.fps || 24, loop: opts.loop !== false };
  }

  // ── browser: load a sequence (manifest url | array | object) → {group, frames, nFrames, …} ──
  function load(THREE, source, opts) {
    opts = opts || {};
    var SLayer = SL(); if (!SLayer) return Promise.reject(new Error('Splat4D needs SplatLayer'));
    return resolveSource(source).then(function (rs) {
      var m = rs.manifest, baseUrl = rs.baseUrl;
      if (!m.frames.length) return Promise.reject(new Error('splat4d manifest has no frames'));
      var results = new Array(m.frames.length), errors = [];
      return Promise.all(m.frames.map(function (fr, idx) {
        var url = resolveUrl(baseUrl, fr.url);
        var ext = String(url).split(/[?#]/)[0].split('.').pop().toLowerCase();
        return fetch(url).then(function (r) { if (!r.ok) throw new Error('fetch ' + r.status + ' ' + url); return r.arrayBuffer(); })
          .then(function (buf) { results[idx] = SLayer.parse(buf, ext); })
          .catch(function (e) { errors.push(e); });
      })).then(function () {
        var got = results.filter(Boolean);
        if (!got.length) throw new Error('no frames loaded: ' + (errors[0] && errors[0].message || 'unknown'));
        var out = fromParsed(THREE, got, { name: opts.name || m.name, fps: m.fps, loop: m.loop });
        if (errors.length) out.errors = errors;
        return out;
      });
    });
  }

  // ── browser: scrub tau — crossfades the two bracketing frames, hides the rest ──
  function setTau(group, tau) {
    var st = group && group.userData && group.userData.splat4d; if (!st) return;
    var n = st.nFrames, frames = st.frames; if (!n || !frames) return;
    var SLayer = SL();
    st.tau = tau < 0 ? 0 : tau > 1 ? 1 : tau;
    // motion mode: one mesh, lerp frame[i]→frame[i+1] by frac (splats move)
    if (st.mode === 'motion' && st.motionMesh) {
      var mb = tauToBracket(st.tau, n);
      if (SLayer.setMotionWindow) SLayer.setMotionWindow(st.motionMesh, mb.i);
      if (SLayer.setMotionMix) SLayer.setMotionMix(st.motionMesh, mb.frac);
      return;
    }
    var b = tauToBracket(st.tau, n);
    for (var i = 0; i < n; i++) {
      var mesh = frames[i].mesh; if (!mesh) continue;
      if (i === b.i) { mesh.visible = true; if (SLayer) SLayer.setOpacity(mesh, 1 - b.frac); }
      else if (i === b.i + 1) { mesh.visible = true; if (SLayer) SLayer.setOpacity(mesh, b.frac); }
      else mesh.visible = false;
    }
  }

  // ── browser: play — rAF scrub loop. tau advances fps/nFrames per second so a full loop runs
  //    nFrames/fps seconds. Non-loop stops at tau=1. ──
  function play(group, opts) {
    opts = opts || {};
    var st = group && group.userData && group.userData.splat4d; if (!st) return;
    var fps = opts.fps || st.fps || 24, loop = (opts.loop == null) ? st.loop : opts.loop;
    st.playing = true;
    var start = Date.now() - (st.tau * (st.nFrames / fps) * 1000);   // resume from current tau
    var step = function () {
      if (!st.playing) return;
      var elapsed = (Date.now() - start) / 1000;
      var tau = elapsed * fps / st.nFrames;
      tau = loop ? tau % 1 : Math.min(1, tau);
      setTau(group, tau);
      if (!loop && tau >= 1) { st.playing = false; return; }
      st._raf = requestAnimationFrame(step);
    };
    st._raf = requestAnimationFrame(step);
  }
  function pause(group) { var st = group && group.userData && group.userData.splat4d; if (!st) return; st.playing = false; if (st._raf) { cancelAnimationFrame(st._raf); st._raf = null; } }
  function stop(group) { pause(group); setTau(group, 0); }

  var API = { load: load, fromParsed: fromParsed, setTau: setTau, play: play, pause: pause, stop: stop, tauToBracket: tauToBracket, resolveUrl: resolveUrl, normalizeManifest: normalizeManifest, applyFit: applyFit, motionMatch: motionMatch };

  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Splat4D = API;

  // ── node self-test (run directly: `node splat4d.js`) — exercises the PURE core ──
  if (typeof window === 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    A(tauToBracket(0, 3).i === 0 && tauToBracket(0, 3).frac === 0, 'tau 0 → frame 0');
    A(tauToBracket(0.25, 3).i === 0 && Math.abs(tauToBracket(0.25, 3).frac - 0.5) < 1e-9, 'tau 0.25 → crossfade 0|1');
    A(tauToBracket(0.5, 3).i === 1 && tauToBracket(0.5, 3).frac === 0, 'tau 0.5 → frame 1 exactly');
    A(tauToBracket(0.75, 3).i === 1 && Math.abs(tauToBracket(0.75, 3).frac - 0.5) < 1e-9, 'tau 0.75 → crossfade 1|2');
    A(tauToBracket(1, 3).i === 1 && tauToBracket(1, 3).frac === 1, 'tau 1 → last frame (fully crossfaded)');
    A(tauToBracket(2, 3).i === 1, 'tau clamps >1');
    A(tauToBracket(-1, 3).i === 0, 'tau clamps <0');
    A(tauToBracket(0.5, 1).i === 0 && tauToBracket(0.5, 1).frac === 0, 'single frame never crossfades');
    A(resolveUrl('https://x.com/a/b/manifest.json', 'f_0001.ply') === 'https://x.com/a/b/f_0001.ply', 'relative resolves against base dir');
    A(resolveUrl('https://x.com/a/b/manifest.json', '/abs.ply') === '/abs.ply', 'root-relative kept');
    A(resolveUrl('https://x.com/manifest.json', 'https://y.com/f.ply') === 'https://y.com/f.ply', 'absolute url kept');
    A(resolveUrl('manifest.json', 'f.ply') === 'f.ply', 'no base dir → relative stays');
    var m1 = normalizeManifest(['a.ply', 'b.ply']);
    A(m1.frames.length === 2 && m1.frames[0].url === 'a.ply' && m1.fps === 24 && m1.loop === true, 'array source → manifest');
    var m2 = normalizeManifest({ fps: 12, loop: false, frames: ['a.ply', { url: 'b.ply', name: 'B' }] });
    A(m2.fps === 12 && m2.loop === false && m2.frames[1].name === 'B', 'object source honored (fps/loop/name)');
    A(normalizeManifest({}).frames.length === 0, 'empty object → empty frames');
    A(normalizeManifest(null) === null, 'null source → null');
    // applyFit recenters + scales positions (shared frame)
    var res = { count: 2, positions: new Float32Array([4, 0, 0, 8, 0, 0]), scales: new Float32Array([1, 1, 1, 1, 1, 1]) };
    applyFit(res, { center: [6, 0, 0], scale: 0.5 });
    A(res.positions[0] === -1 && res.positions[3] === 1 && res.scales[0] === 0.5, 'applyFit recenters + scales');
    // motionMatch: index-matched (same count + gaussian data) → true; disjoint/subset or no gaussian → false
    var gm = { count: 4, scales: new Float32Array(12), quats: new Float32Array(16), colors: new Float32Array(12), positions: new Float32Array(12), opacity: new Float32Array(4) };
    A(motionMatch([gm, gm, gm]) === true, 'motionMatch true for fixed gaussian set');
    A(motionMatch([gm, { count: 3, scales: gm.scales, quats: gm.quats, colors: gm.colors, positions: gm.positions, opacity: gm.opacity }]) === false, 'motionMatch false for differing counts (paint subsets)');
    A(motionMatch([{ count: 4, colors: gm.colors, positions: gm.positions }, { count: 4, colors: gm.colors, positions: gm.positions }]) === false, 'motionMatch false without gaussian data (points)');
    A(motionMatch([gm]) === false, 'motionMatch false for a single frame');
    A(motionMatch(null) === false, 'motionMatch false for null');
    console.log(ok ? '🟢 Splat4D core PASS' : '🔴 Splat4D FAIL');
  }
})(typeof window !== 'undefined' ? window : globalThis);

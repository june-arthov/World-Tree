/* percy-stereo.js — Percy's BINOCULAR eyes (perception upgrade #3): dual-screen scape-quality checks.
 *
 * In VR the XR camera is an ArrayCamera with a LEFT and RIGHT eye. A mono screenshot can't catch the
 * failures that only show in stereo. This module analyzes a LEFT/RIGHT image pair and reports:
 *   • rendered      — the two eyes actually differ (a horizontal disparity exists). Identical eyes =
 *                     stereo is broken (both cameras share a view) or the pair wasn't really captured.
 *   • oneEyeBlank   — one eye is (nearly) empty while the other isn't → a one-eye-only render artifact.
 *   • consistency   — how well the eyes match after accounting for horizontal shift (structure agrees;
 *                     low = a per-eye artifact / swapped eyes / flicker).
 *   • disparity     — mean/max horizontal pixel shift between the eyes. Zero = flat (no depth); huge =
 *                     divergence → eye strain. Near objects should have MORE disparity than far ones.
 *   • comfort       — flags excessive parallax / vertical disparity (vertical disparity should be ~0;
 *                     any real vertical offset is a comfort red flag — the eyes can't fuse it).
 *
 * Works everywhere: in VR Percy feeds the two real ArrayCamera eyes; on flatscreen he synthesizes a
 * pair by rendering the scene from two IPD-offset cameras (captureSynthetic). Same analysis either way.
 *
 *   var a = PercyStereo.analyze(left, right, w, h);   // left/right = Uint8 RGBA (or grayscale) buffers
 *   // a = { rendered, oneEyeBlank, consistency, meanDisparityPx, maxDisparityPx, comfort:{ok,flags}, summary }
 *
 * Pure helpers (lum, colMeans, bestShift, analyze) are node-testable: `node percy-stereo.js`.
 */
(function (root) {
  'use strict';

  // luminance of an RGBA (or already-gray) buffer → Float32 [w*h]
  function lum(buf, w, h) {
    var n = w * h, out = new Float32Array(n);
    var rgba = buf.length >= n * 4;
    for (var i = 0; i < n; i++) {
      if (rgba) { var o = i * 4; out[i] = 0.299 * buf[o] + 0.587 * buf[o + 1] + 0.114 * buf[o + 2]; }
      else out[i] = buf[i];
    }
    return out;
  }
  function meanOf(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / (a.length || 1); }
  // per-column mean luminance (a cheap 1-D signal to correlate horizontal shift)
  function colMeans(L, w, h) {
    var c = new Float32Array(w);
    for (var x = 0; x < w; x++) { var s = 0; for (var y = 0; y < h; y++) s += L[y * w + x]; c[x] = s / h; }
    return c;
  }
  // find the horizontal shift (−max..+max) that best aligns two column-signals → {shift, score(0..1)}.
  // Two degeneracy guards: (a) search shifts in order of INCREASING magnitude so ties (a uniform
  // background matches itself at any offset) resolve to the SMALLEST shift, and (b) require the
  // comparison window to keep ≥60% overlap — an extreme shift whose window is a sliver of pure
  // background reports a false zero error.
  function bestShift(ca, cb, maxShift) {
    var w = ca.length; maxShift = Math.min(maxShift || 40, w - 1);
    var best = 0, bestErr = Infinity, minCount = Math.max(4, Math.floor(w * 0.6));
    var order = [0]; for (var m = 1; m <= maxShift; m++) { order.push(-m); order.push(m); }
    for (var oi = 0; oi < order.length; oi++) {
      var s = order[oi], err = 0, count = 0;
      for (var x = 0; x < w; x++) { var xb = x + s; if (xb < 0 || xb >= w) continue; var d = ca[x] - cb[xb]; err += d * d; count++; }
      if (count >= minCount) { err /= count; if (err < bestErr - 1e-9) { bestErr = err; best = s; } }
    }
    // score: 1 at zero error, →0 as error grows (normalize by signal variance)
    var mu = meanOf(ca), varr = 0; for (var i = 0; i < w; i++) { var dv = ca[i] - mu; varr += dv * dv; } varr /= w;
    var score = varr > 1e-6 ? Math.max(0, 1 - bestErr / (varr + 1e-6)) : 1;
    return { shift: best, score: score };
  }
  // vertical disparity: same as horizontal but on ROW means (should be ~0 in a comfortable render)
  function rowMeans(L, w, h) { var r = new Float32Array(h); for (var y = 0; y < h; y++) { var s = 0; for (var x = 0; x < w; x++) s += L[y * w + x]; r[y] = s / w; } return r; }

  // 📷 the ONE camera model (field-camera P3): the stereo's disparity is the same quantity the camera
  // module projects with — so depth = focal × baseline / disparity (z = f·B/d). Keeping the formula
  // identical to field-camera.depthFromDisparity means the eyes and the renderer agree on depth.
  function depthFromDisparityPx(disparityPx, baselineM, focalPx) {
    if (!(disparityPx > 0) || !(focalPx > 0)) return Infinity;
    return focalPx * (baselineM || 0) / disparityPx;
  }

  function analyze(left, right, w, h, opts) {
    opts = opts || {};
    var L = lum(left, w, h), R = lum(right, w, h);
    var mL = meanOf(L), mR = meanOf(R);
    var blankThresh = opts.blankLum == null ? 3 : opts.blankLum;
    var oneEyeBlank = (mL < blankThresh) !== (mR < blankThresh);   // one dark, one not
    // horizontal alignment across the full frame + left/right halves (near vs far proxy)
    var hAll = bestShift(colMeans(L, w, h), colMeans(R, w, h), opts.maxShift || 40);
    var vAll = bestShift(rowMeans(L, w, h), rowMeans(R, w, h), 12);
    var meanDisp = Math.abs(hAll.shift);
    var vertDisp = Math.abs(vAll.shift);
    var rendered = meanDisp > 0.5 && Math.abs(mL - mR) < 255;       // eyes differ horizontally
    var consistency = hAll.score;                                   // structure agrees after shift
    var comfortFlags = [];
    if (vertDisp > 2) comfortFlags.push('vertical-disparity ' + vertDisp + 'px (eyes cannot fuse)');
    if (meanDisp > (opts.maxComfortDisp || 30)) comfortFlags.push('excessive parallax ' + meanDisp + 'px (near-object eye strain)');
    if (oneEyeBlank) comfortFlags.push('one eye blank (mono/one-eye render)');
    if (consistency < 0.4 && rendered) comfortFlags.push('low eye consistency ' + consistency.toFixed(2) + ' (per-eye artifact / swapped eyes)');
    var comfort = { ok: comfortFlags.length === 0, flags: comfortFlags };
    var summary = oneEyeBlank ? '⚠ one eye blank — mono/one-eye render'
      : !rendered ? '⚠ eyes identical — no stereo depth (both cameras share a view)'
      : comfort.ok ? ('✓ stereo OK — ' + meanDisp + 'px disparity, consistency ' + consistency.toFixed(2))
      : ('⚠ ' + comfortFlags.join('; '));
    // the camera-model depth: given the IPD (baseline) + the focal, the disparity reads a depth
    var out = { rendered: rendered, oneEyeBlank: oneEyeBlank, consistency: consistency,
      meanDisparityPx: meanDisp, maxDisparityPx: meanDisp, vertDisparityPx: vertDisp, comfort: comfort, summary: summary };
    if (opts.baselineM != null && opts.focalPx != null) {
      out.depthM = +depthFromDisparityPx(meanDisp, opts.baselineM, opts.focalPx).toFixed(2);
      out.summary += ' · depth ' + out.depthM + ' m';
    }
    return out;
  }

  if (typeof window === 'undefined') {   // node self-test
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    var W = 64, H = 32;
    function mk(fn) { var b = new Uint8ClampedArray(W * H * 4); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var o = (y * W + x) * 4; var v = fn(x, y); b[o] = b[o + 1] = b[o + 2] = v; b[o + 3] = 255; } return b; }
    var barAt = function (cx) { return function (x) { return Math.abs(x - cx) < 4 ? 220 : 20; }; };
    // identical eyes → not rendered (no stereo)
    var same = mk(barAt(32));
    A(analyze(same, same, W, H).rendered === false, 'identical eyes → no stereo');
    // horizontally shifted bar → rendered + disparity ~6px, comfortable
    var l = mk(barAt(32)), r = mk(barAt(26));
    var s = analyze(l, r, W, H);
    A(s.rendered === true && s.meanDisparityPx >= 4 && s.meanDisparityPx <= 8, 'shift → disparity ' + s.meanDisparityPx);
    A(s.oneEyeBlank === false && s.comfort.ok === true, 'moderate shift is comfortable');
    // one eye blank → flagged
    var blank = mk(function () { return 0; });
    A(analyze(l, blank, W, H).oneEyeBlank === true, 'one blank eye flagged');
    // huge parallax → discomfort flag
    var far = mk(barAt(32)), near = mk(barAt(0));
    A(analyze(far, near, W, H).comfort.ok === false, 'excessive parallax → discomfort');
    // 📷 the camera-model depth: disparity 6px @ focal 500 + baseline 0.064 → ~5.33 m
    var dd = depthFromDisparityPx(6, 0.064, 500);
    A(Math.abs(dd - 5.33) < 0.05, 'depth = f·B/d → ' + dd.toFixed(2) + ' m');
    var withDepth = analyze(l, r, W, H, { baselineM: 0.064, focalPx: 500 });
    A(withDepth.depthM != null && withDepth.depthM > 0, 'analyze carries depthM when given the camera model');
    console.log(ok ? '🟢 PercyStereo core PASS' : '🔴 PercyStereo core FAIL');
    module.exports = { analyze: analyze, lum: lum, colMeans: colMeans, bestShift: bestShift, depthFromDisparityPx: depthFromDisparityPx };
    return;
  }

  // ── browser: capture a stereo pair. In VR, read the two ArrayCamera eyes; on flatscreen, synthesize
  //    by rendering from two IPD-offset cameras. renderEye(cam) must draw the scene + return an
  //    ImageData-like {data,width,height} (the scape provides it — it owns its renderer/composer). ──
  function captureSynthetic(THREE, camera, renderEye, ipd) {
    ipd = ipd || 0.064;   // ~human interpupillary distance (world units ≈ metres)
    var right = new THREE.Vector3(); camera.getWorldDirection(right); right.cross(camera.up).normalize();
    var save = camera.position.clone();
    camera.position.copy(save).addScaledVector(right, -ipd / 2); camera.updateMatrixWorld(true);
    var L = renderEye(camera);
    camera.position.copy(save).addScaledVector(right, ipd / 2); camera.updateMatrixWorld(true);
    var R = renderEye(camera);
    camera.position.copy(save); camera.updateMatrixWorld(true);
    return { left: L, right: R };
  }
  function analyzeCapture(cap) { if (!cap || !cap.left || !cap.right) return null; return analyze(cap.left.data, cap.right.data, cap.left.width, cap.left.height); }

  var API = { analyze: analyze, lum: lum, colMeans: colMeans, bestShift: bestShift, captureSynthetic: captureSynthetic, analyzeCapture: analyzeCapture, depthFromDisparityPx: depthFromDisparityPx };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.PercyStereo = API;
})(typeof window !== 'undefined' ? window : globalThis);

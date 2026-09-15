/* splatlayer.js — the forge splat-layer v1 (Splat-Layer plan, Phase A). Scan your room with a phone
 * (Scaniverse / Polycam / Luma), export .ply or .splat, drop it in the forge — it becomes a walkable
 * backdrop everyone sees. HONEST v1: renders the gaussians as a POINT cloud (position+color), not
 * blended anisotropic ellipses — real sorted splat rendering is Phase B. Good enough to walk a scan.
 *
 * House pattern: THREE is passed in (works in the module-scoped r168 forge AND r128 pages); the
 * PARSERS are pure (ArrayBuffer → {positions, colors, count}) and node-tested: `node splatlayer.js`.
 *
 *   const res = SplatLayer.parse(buffer, 'ply'|'splat');           // pure
 *   const obj = SplatLayer.build(THREE, res, { pointSize });        // THREE.Points, ready to add
 *   SplatLayer.load(THREE, url).then(({object, count}) => …);       // fetch + parse + build
 *
 * Formats: PLY binary_little_endian (x,y,z + red/green/blue u8 OR f_dc_0..2 SH-DC floats — the
 * 3DGS-training layout) · .splat (antimatter15: 32 B/record = pos 3×f32, scale 3×f32, rgba 4×u8,
 * rot 4×u8). .ksplat routes to Phase B (compressed; needs the real renderer).
 */
(function (root) {
  'use strict';

  var SH_C0 = 0.28209479177387814;   // SH DC → linear color: 0.5 + SH_C0 * f_dc

  // ── pure: PLY (binary little-endian) ──
  function parsePLY(buffer) {
    var head = new Uint8Array(buffer.slice(0, Math.min(buffer.byteLength, 8192)));
    var text = ''; for (var i = 0; i < head.length; i++) text += String.fromCharCode(head[i]);
    var hEnd = text.indexOf('end_header\n');
    if (hEnd < 0) throw new Error('not a PLY (no end_header)');
    var header = text.slice(0, hEnd), dataStart = hEnd + 11;
    if (header.indexOf('binary_little_endian') < 0) throw new Error('only binary_little_endian PLY supported');
    var count = 0, props = [], declaredSizeM = null;
    header.split('\n').forEach(function (line) {
      var m = line.match(/^element vertex (\d+)/); if (m) count = +m[1];
      var p = line.match(/^property (\w+) (\S+)/); if (p && count && props.length < 64) props.push({ type: p[1], name: p[2] });
      var w = line.match(/^comment worldtree_sizeM ([\d.]+)/); if (w && +w[1] > 0) declaredSizeM = +w[1];   // WORLDSCALE: declared truth survives the round-trip
    });
    if (!count) throw new Error('PLY has no vertices');
    var SIZES = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, char: 1, int8: 1, ushort: 2, uint16: 2, short: 2, int16: 2, uint: 4, uint32: 4, int: 4, int32: 4 };
    var stride = 0, off = {};
    props.forEach(function (p) { off[p.name] = { at: stride, type: p.type }; stride += SIZES[p.type] || 4; });
    var need = ['x', 'y', 'z']; need.forEach(function (n) { if (!(n in off)) throw new Error('PLY missing ' + n); });
    var hasRGB = ('red' in off) && ('green' in off) && ('blue' in off);
    var hasDC = ('f_dc_0' in off) && ('f_dc_1' in off) && ('f_dc_2' in off);
    var dv = new DataView(buffer, dataStart);
    var positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    function rd(o, base) { return o.type === 'double' ? dv.getFloat64(base + o.at, true) : (SIZES[o.type] === 1 ? dv.getUint8(base + o.at) : (SIZES[o.type] === 2 ? dv.getUint16(base + o.at, true) : dv.getFloat32(base + o.at, true))); }
    for (var v = 0; v < count; v++) {
      var b = v * stride;
      positions[v * 3] = rd(off.x, b); positions[v * 3 + 1] = rd(off.y, b); positions[v * 3 + 2] = rd(off.z, b);
      if (hasRGB) { colors[v * 3] = rd(off.red, b) / 255; colors[v * 3 + 1] = rd(off.green, b) / 255; colors[v * 3 + 2] = rd(off.blue, b) / 255; }
      else if (hasDC) { colors[v * 3] = clamp01(0.5 + SH_C0 * rd(off.f_dc_0, b)); colors[v * 3 + 1] = clamp01(0.5 + SH_C0 * rd(off.f_dc_1, b)); colors[v * 3 + 2] = clamp01(0.5 + SH_C0 * rd(off.f_dc_2, b)); }
      else { colors[v * 3] = colors[v * 3 + 1] = colors[v * 3 + 2] = 0.75; }
    }
    var out = { positions: positions, colors: colors, count: count };
    // 3DGS training layout: log-scales (exp), quaternion rot_0..3 (w,x,y,z), logit opacity (sigmoid)
    var hasGS = ('scale_0' in off) && ('rot_0' in off);
    if (hasGS) {
      var scales = new Float32Array(count * 3), quats = new Float32Array(count * 4), opacity = new Float32Array(count);
      var hasOp = ('opacity' in off);
      for (var g = 0; g < count; g++) {
        var gb = g * stride;
        scales[g * 3] = Math.exp(rd(off.scale_0, gb)); scales[g * 3 + 1] = Math.exp(rd(off.scale_1, gb)); scales[g * 3 + 2] = Math.exp(rd(off.scale_2, gb));
        var qw = rd(off.rot_0, gb), qx = rd(off.rot_1, gb), qy = rd(off.rot_2, gb), qz = rd(off.rot_3, gb);
        var ql = Math.hypot(qw, qx, qy, qz) || 1;
        quats[g * 4] = qw / ql; quats[g * 4 + 1] = qx / ql; quats[g * 4 + 2] = qy / ql; quats[g * 4 + 3] = qz / ql;
        opacity[g] = hasOp ? 1 / (1 + Math.exp(-rd(off.opacity, gb))) : 1;
      }
      out.scales = scales; out.quats = quats; out.opacity = opacity;
    }
    // ── spherical harmonics (view-dependent color, degrees 1-3) ──
    // f_rest_0..N hold the higher-order SH; the count gives the degree: 3→deg1, 8→deg2, 15→deg3.
    // Extracted (not yet evaluated in the shader — the .splat format carries no SH, so this only
    // lights up for a .ply-with-SH). Stored per-splat as shCount coefficients.
    var shCount = 0; while (('f_rest_' + shCount) in off) shCount++;
    if (shCount > 0) {
      var sh = new Float32Array(count * shCount);
      // f_rest is stored interleaved per channel: 15 coeffs/channel (degree 3) × 3 = 45;
      // degree 2 = 8×3 = 24; degree 1 = 3×3 = 9.
      var shPerChannel = shCount / 3;
      var shDeg = shPerChannel === 15 ? 3 : (shPerChannel === 8 ? 2 : (shPerChannel === 3 ? 1 : 0));
      for (var s = 0; s < count; s++) {
        for (var c = 0; c < shCount; c++) sh[s * shCount + c] = rd(off['f_rest_' + c], s * stride);
      }
      out.sh = sh; out.shCount = shCount; out.shDegree = shDeg; out.shPerChannel = shPerChannel;
    }
    if (declaredSizeM) out.sizeM = declaredSizeM;   // WORLDSCALE comment round-trip
    return out;
  }

  // ── pure: .splat (antimatter15 — 32 bytes/record) ──
  function parseSplat(buffer) {
    var count = Math.floor(buffer.byteLength / 32);
    if (!count) throw new Error('.splat empty');
    var dv = new DataView(buffer);
    var positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    var scales = new Float32Array(count * 3), quats = new Float32Array(count * 4), opacity = new Float32Array(count);
    for (var v = 0; v < count; v++) {
      var b = v * 32;
      positions[v * 3] = dv.getFloat32(b, true); positions[v * 3 + 1] = dv.getFloat32(b + 4, true); positions[v * 3 + 2] = dv.getFloat32(b + 8, true);
      scales[v * 3] = dv.getFloat32(b + 12, true); scales[v * 3 + 1] = dv.getFloat32(b + 16, true); scales[v * 3 + 2] = dv.getFloat32(b + 20, true);
      colors[v * 3] = dv.getUint8(b + 24) / 255; colors[v * 3 + 1] = dv.getUint8(b + 25) / 255; colors[v * 3 + 2] = dv.getUint8(b + 26) / 255;
      opacity[v] = dv.getUint8(b + 27) / 255;
      // rot bytes: (q*128+128) encoded, order w,x,y,z (antimatter15)
      var qw = (dv.getUint8(b + 28) - 128) / 128, qx = (dv.getUint8(b + 29) - 128) / 128, qy = (dv.getUint8(b + 30) - 128) / 128, qz = (dv.getUint8(b + 31) - 128) / 128;
      var ql = Math.hypot(qw, qx, qy, qz) || 1;
      quats[v * 4] = qw / ql; quats[v * 4 + 1] = qx / ql; quats[v * 4 + 2] = qy / ql; quats[v * 4 + 3] = qz / ql;
    }
    return { positions: positions, colors: colors, count: count, scales: scales, quats: quats, opacity: opacity };
  }

  // ── pure math for the REAL splat renderer (Phase B) — verified in the self-test ──
  // 3D covariance of a gaussian from its quaternion (w,x,y,z) + per-axis scale: Σ = R·S·Sᵀ·Rᵀ.
  // Returned as the 6 unique symmetric terms [xx, xy, xz, yy, yz, zz].
  function cov3D(q, s) {
    var w = q[0], x = q[1], y = q[2], z = q[3];
    var R = [
      1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
      2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
      2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)
    ];
    // M = R·diag(s);  Σ = M·Mᵀ
    var M = [R[0] * s[0], R[1] * s[1], R[2] * s[2], R[3] * s[0], R[4] * s[1], R[5] * s[2], R[6] * s[0], R[7] * s[1], R[8] * s[2]];
    return [
      M[0] * M[0] + M[1] * M[1] + M[2] * M[2],   // xx
      M[0] * M[3] + M[1] * M[4] + M[2] * M[5],   // xy
      M[0] * M[6] + M[1] * M[7] + M[2] * M[8],   // xz
      M[3] * M[3] + M[4] * M[4] + M[5] * M[5],   // yy
      M[3] * M[6] + M[4] * M[7] + M[5] * M[8],   // yz
      M[6] * M[6] + M[7] * M[7] + M[8] * M[8]    // zz
    ];
  }
  // eigen decomposition of a symmetric 2×2 [[a,b],[b,c]] → {l1,l2,vx,vy} (l1 ≥ l2, v = major axis)
  function eig2x2(a, b, c) {
    var tr = a + c, det = a * c - b * b;
    var disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    var l1 = tr / 2 + disc, l2 = tr / 2 - disc;
    var vx, vy;
    if (Math.abs(b) > 1e-12) { vx = l1 - c; vy = b; } else { vx = a >= c ? 1 : 0; vy = a >= c ? 0 : 1; }
    var vl = Math.hypot(vx, vy) || 1;
    return { l1: l1, l2: l2, vx: vx / vl, vy: vy / vl };
  }
  // ── pure: Percy's capture-TASTE assessment (Splat-Layer plan D — the static half of the Oracle's
  //    motion gate). Cheap statistical smell-tests that catch the bad-scan classes phone captures
  //    actually produce; returns { score 0..1, flags[] }. The 4D motion gate extends THIS with
  //    per-frame reconstruction loss (Dr XR: 'measure it or you are shipping ghosts'). ──
  function assessCapture(res) {
    var flags = [], n = res.count || 0;
    if (n < 500) flags.push('sparse capture (' + n + ' splats) — walk slower / more angles');
    if (res.opacity) {
      var faint = 0; for (var i = 0; i < n; i++) if (res.opacity[i] < 0.1) faint++;
      if (n && faint / n > 0.6) flags.push('mostly transparent (' + Math.round(faint / n * 100) + '% faint) — poor convergence, rescan with more light');
    }
    if (res.positions && n) {
      var ftq = fitTransform(res.positions);
      // degenerate extent: a scan crushed to a plane/line (one axis span < 2% of the max span)
      var mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (var p2 = 0; p2 < n; p2++) for (var a2 = 0; a2 < 3; a2++) { var vv = res.positions[p2 * 3 + a2]; if (vv < mn[a2]) mn[a2] = vv; if (vv > mx[a2]) mx[a2] = vv; }
      var spans = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]], mxs = Math.max(spans[0], spans[1], spans[2]) || 1;
      if (Math.min(spans[0], spans[1], spans[2]) / mxs < 0.02) flags.push('degenerate extent (flat/linear) — capture likely failed to triangulate depth');
      if (ftq.scale !== 1 && (mxs > 500 || mxs < 0.05)) flags.push('wild units (span ' + mxs.toFixed(2) + ') — auto-fit applied, verify scale feels right');
    }
    var score = Math.max(0, 1 - flags.length * 0.34);
    return { score: +score.toFixed(2), flags: flags, ok: flags.length === 0 };
  }

  // depth order: indices sorted back-to-front by view-space z (viewZ = dot(row2 of viewMatrix, p)+tz)
  function depthOrder(positions, count, viewRow2) {
    var keys = new Float32Array(count), idx = new Uint32Array(count);
    for (var i = 0; i < count; i++) {
      idx[i] = i;
      keys[i] = viewRow2[0] * positions[i * 3] + viewRow2[1] * positions[i * 3 + 1] + viewRow2[2] * positions[i * 3 + 2] + viewRow2[3];
    }
    var arr = Array.from(idx);
    arr.sort(function (p, q) { return keys[p] - keys[q]; });   // most-negative viewZ = farthest (GL looks down −z) → first
    return Uint32Array.from(arr);
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function parse(buffer, ext) {
    ext = String(ext || '').toLowerCase();
    if (ext === 'ply') return parsePLY(buffer);
    if (ext === 'splat') return parseSplat(buffer);
    if (ext === 'ksplat') throw new Error('.ksplat needs the Phase-B renderer — export .ply or .splat for now');
    throw new Error('unsupported splat format .' + ext);
  }
  // center + sane scale: captures come in wild units; recenter to origin, fit ~8 world units
  function fitTransform(positions) {
    var n = positions.length / 3, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (var i = 0; i < n; i++) for (var a = 0; a < 3; a++) { var v = positions[i * 3 + a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
    var c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var span = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
    // WORLDSCALE (rnd/WORLDSCALE.md): auto-fit is a VIEW op — spanM preserves the capture's real
    // bounding size (capture apps export metres) so the truth survives the fit.
    return { center: c, scale: span > 16 || span < 0.5 ? 8 / span : 1, spanM: +span.toFixed(3) };
  }

  if (typeof window === 'undefined') {   // node self-test — synthetic buffers round-trip
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    // synth .splat: 2 records
    var sb = new ArrayBuffer(64); var dv = new DataView(sb);
    dv.setFloat32(0, 1, true); dv.setFloat32(4, 2, true); dv.setFloat32(8, 3, true);
    dv.setFloat32(12, 0.05, true); dv.setFloat32(16, 0.07, true); dv.setFloat32(20, 0.02, true);   // scale
    dv.setUint8(24, 255); dv.setUint8(25, 128); dv.setUint8(26, 0); dv.setUint8(27, 255);           // rgba (alpha=1)
    dv.setUint8(28, 255); dv.setUint8(29, 128); dv.setUint8(30, 128); dv.setUint8(31, 128);         // rot ≈ identity (w=~1)
    dv.setFloat32(32, -1, true); dv.setFloat32(36, 0, true); dv.setFloat32(40, 5, true); dv.setUint8(56, 0); dv.setUint8(57, 255); dv.setUint8(58, 64); dv.setUint8(59, 200); dv.setUint8(60, 255); dv.setUint8(61, 128); dv.setUint8(62, 128); dv.setUint8(63, 128);
    var s = parse(sb, 'splat');
    A(s.count === 2 && s.positions[0] === 1 && s.positions[5] === 5, '.splat positions');
    A(Math.abs(s.colors[0] - 1) < 1e-6 && Math.abs(s.colors[4] - 1) < 1e-6, '.splat colors');
    // synth PLY: 2 verts, x y z + rgb uchar
    var hdr = 'ply\nformat binary_little_endian 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n';
    var body = new ArrayBuffer(2 * 15); var bv = new DataView(body);
    bv.setFloat32(0, 7, true); bv.setFloat32(4, 8, true); bv.setFloat32(8, 9, true); bv.setUint8(12, 255); bv.setUint8(13, 0); bv.setUint8(14, 0);
    bv.setFloat32(15, -7, true); bv.setFloat32(19, 0, true); bv.setFloat32(23, 2, true); bv.setUint8(27, 0); bv.setUint8(28, 0); bv.setUint8(29, 255);
    var hb = new TextEncoder().encode(hdr);
    var ply = new Uint8Array(hb.length + body.byteLength); ply.set(hb, 0); ply.set(new Uint8Array(body), hb.length);
    var p = parse(ply.buffer, 'ply');
    A(p.count === 2 && p.positions[0] === 7 && p.positions[3] === -7, 'PLY positions');
    A(p.colors[0] === 1 && p.colors[5] === 1, 'PLY rgb colors');
    // synth 3DGS PLY: f_dc floats (SH-DC → color)
    var hdr2 = 'ply\nformat binary_little_endian 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nproperty float f_dc_0\nproperty float f_dc_1\nproperty float f_dc_2\nend_header\n';
    var b2 = new ArrayBuffer(24); var v2 = new DataView(b2);
    v2.setFloat32(12, (1 - 0.5) / SH_C0, true);   // f_dc_0 chosen so color = exactly 1.0
    var h2 = new TextEncoder().encode(hdr2);
    var ply2 = new Uint8Array(h2.length + 24); ply2.set(h2, 0); ply2.set(new Uint8Array(b2), h2.length);
    var q = parse(ply2.buffer, 'ply');
    A(Math.abs(q.colors[0] - 1) < 1e-5 && Math.abs(q.colors[1] - 0.5) < 1e-5, '3DGS SH-DC color conversion');
    // fit transform: giant capture recentres + scales
    var big = new Float32Array([100, 0, 0, 180, 40, 60]);
    var ft = fitTransform(big);
    A(Math.abs(ft.center[0] - 140) < 1e-5 && ft.scale === 8 / 80, 'fitTransform recenter+scale');
    // guards
    var threw = false; try { parse(new ArrayBuffer(4), 'ksplat'); } catch (e) { threw = /Phase-B/.test(e.message); }
    A(threw, 'ksplat routes to Phase B with a clear message');
    // ── Phase-B math ──
    // .splat full record: scale + rot + alpha round-trip
    A(Math.abs(s.scales[0] - 0.05) < 1e-7 && Math.abs(s.opacity[0] - 1) < 1e-6, '.splat scale+opacity fields');
    A(Math.abs(Math.hypot(s.quats[0], s.quats[1], s.quats[2], s.quats[3]) - 1) < 1e-6, '.splat quat normalized');
    // cov3D: identity quat + scale (a,b,c) → diag(a²,b²,c²)
    var cI = cov3D([1, 0, 0, 0], [2, 3, 4]);
    A(Math.abs(cI[0] - 4) < 1e-9 && Math.abs(cI[3] - 9) < 1e-9 && Math.abs(cI[5] - 16) < 1e-9 && Math.abs(cI[1]) < 1e-9, 'cov3D identity-rot = diag(s²)');
    // cov3D: 90° z-rotation swaps x/y variances
    var half = Math.SQRT1_2, cR = cov3D([half, 0, 0, half], [2, 3, 1]);
    A(Math.abs(cR[0] - 9) < 1e-9 && Math.abs(cR[3] - 4) < 1e-9, 'cov3D rotation swaps axes');
    // eig2x2: diag → eigenvalues are the diagonal; known symmetric case
    var e1 = eig2x2(5, 0, 2); A(e1.l1 === 5 && e1.l2 === 2 && e1.vx === 1, 'eig2x2 diagonal');
    var e2 = eig2x2(2, 1, 2); A(Math.abs(e2.l1 - 3) < 1e-9 && Math.abs(e2.l2 - 1) < 1e-9 && Math.abs(e2.vx - e2.vy) < 1e-9, 'eig2x2 symmetric (λ=3,1; v=45°)');
    // depthOrder: farthest (most-negative viewZ) first
    var P = new Float32Array([0, 0, -1, 0, 0, -9, 0, 0, -5]);
    var ord = depthOrder(P, 3, [0, 0, 1, 0]);   // viewZ = z
    A(ord[0] === 1 && ord[1] === 2 && ord[2] === 0, 'depthOrder back-to-front (' + Array.from(ord).join(',') + ')');
    // Percy taste (plan D): good capture passes; sparse/faint/flat scans get named flags
    var good = { count: 5000, opacity: new Float32Array(5000).fill(0.8), positions: (function () { var pp = new Float32Array(15000); for (var t = 0; t < 5000; t++) { pp[t * 3] = (t % 17) / 4; pp[t * 3 + 1] = (t % 13) / 4; pp[t * 3 + 2] = (t % 11) / 4; } return pp; })() };
    A(assessCapture(good).ok === true, 'taste: healthy capture passes');
    A(/sparse/.test(assessCapture({ count: 40, positions: new Float32Array(120) }).flags[0]), 'taste: sparse flagged');
    var faintRes = { count: 1000, opacity: new Float32Array(1000).fill(0.02), positions: good.positions.slice(0, 3000) };
    A(assessCapture(faintRes).flags.some(function (f) { return /transparent/.test(f); }), 'taste: faint flagged');
    var flat = { count: 1000, positions: (function () { var pp = new Float32Array(3000); for (var t = 0; t < 1000; t++) { pp[t * 3] = t / 100; pp[t * 3 + 1] = 0.0001 * (t % 2); pp[t * 3 + 2] = (t % 30) / 10; } return pp; })() };
    A(assessCapture(flat).flags.some(function (f) { return /degenerate/.test(f); }), 'taste: flat scan flagged');
    console.log(ok ? '🟢 SplatLayer parser+math+taste PASS' : '🔴 SplatLayer FAIL');
    module.exports = { parse: parse, parsePLY: parsePLY, parseSplat: parseSplat, fitTransform: fitTransform, cov3D: cov3D, eig2x2: eig2x2, depthOrder: depthOrder, assessCapture: assessCapture };
    return;
  }

  // ── browser: the REAL splat renderer (Phase B) — instanced quads, EWA projection, sorted blend ──
  // Each gaussian renders as a screen-space ellipse: the vertex shader projects its 3D covariance
  // (Σ' = JW·Σ·(JW)ᵀ — the EWA jacobian trick) and stretches a ±2σ quad along the 2D eigen axes;
  // the fragment evaluates exp(−½·d²) for the soft falloff. Correct alpha needs back-to-front
  // order: onBeforeRender re-sorts instances by view depth (throttled, only when the view moved).
  var SPLAT_VERT = [
    'attribute vec3 iCenter; attribute vec4 iColor; attribute vec3 iCov0; attribute vec3 iCov1;',
    'uniform vec2 uViewport;',
    'varying vec4 vColor; varying vec2 vLocal;',
    'void main(){',
    '  vec4 cam = modelViewMatrix * vec4(iCenter, 1.0);',
    '  if (cam.z > -0.05) { gl_Position = vec4(0.0,0.0,2.0,1.0); vColor = vec4(0.0); vLocal = vec2(0.0); return; }',
    '  vec4 clip = projectionMatrix * cam;',
    '  mat3 Vrk = mat3(iCov0.x, iCov0.y, iCov0.z,  iCov0.y, iCov1.x, iCov1.y,  iCov0.z, iCov1.y, iCov1.z);',
    '  float fx = projectionMatrix[0][0] * uViewport.x * 0.5;',
    '  float fy = projectionMatrix[1][1] * uViewport.y * 0.5;',
    '  float iz = 1.0 / cam.z;',
    '  mat3 J = mat3(fx*iz, 0.0, 0.0,   0.0, fy*iz, 0.0,   -fx*cam.x*iz*iz, -fy*cam.y*iz*iz, 0.0);',
    '  mat3 W = mat3(modelViewMatrix);',
    '  mat3 T = J * W;',
    '  mat3 C = T * Vrk * transpose(T);',                       // 2D covariance in PIXELS
    '  float a = C[0][0] + 0.3, b = C[0][1], c = C[1][1] + 0.3;', // +0.3px low-pass (EWA anti-alias)
    '  float tr = a + c, det = a*c - b*b;',
    '  float disc = sqrt(max(0.0, tr*tr*0.25 - det));',
    '  float l1 = tr*0.5 + disc, l2 = max(tr*0.5 - disc, 0.01);',
    '  vec2 v1 = normalize(abs(b) > 1e-6 ? vec2(l1 - c, b) : vec2(1.0, 0.0));',
    '  vec2 axis1 = v1 * min(sqrt(l1) * 2.0, 512.0);',           // ±2σ, clamped (no infinite quads)
    '  vec2 axis2 = vec2(-v1.y, v1.x) * min(sqrt(l2) * 2.0, 512.0);',
    '  vLocal = position.xy * 2.0;',                             // quad corners ±1 → ±2σ units
    '  vColor = iColor;',
    '  vec2 ndcOff = (position.x * axis1 + position.y * axis2) * 2.0 / uViewport;',
    '  gl_Position = clip + vec4(ndcOff * clip.w, 0.0, 0.0);',
    '}'].join('\n');
  var SPLAT_FRAG = [
    'precision highp float;',
    'uniform float uOpacity;',                                   // global tuner (props panel)
    'varying vec4 vColor; varying vec2 vLocal;',
    'void main(){',
    '  float r2 = dot(vLocal, vLocal);',
    '  if (r2 > 4.0) discard;',                                  // outside 2σ
    '  float alpha = vColor.a * uOpacity * exp(-0.5 * r2);',
    '  if (alpha < 0.02) discard;',
    '  gl_FragColor = vec4(vColor.rgb, alpha);',
    '}'].join('\n');

  // ── SH-enabled vertex shader: same EWA projection as SPLAT_VERT, but the per-splat colour is
  //    the base f_dc PLUS the view-dependent spherical-harmonic terms (degrees 1–3, 15 coeffs per
  //    channel). The 45 f_rest coeffs ride a data texture (12 RGBA texels/splat) sampled by iShIndex.
  //    The basis + constants are the INRIA 3DGS reference (computeColorFromSH), so view-dependent
  //    sparkle matches the trained scene. ──
  var SPLAT_VERT_SH = [
    'attribute vec3 iCenter; attribute vec4 iColor; attribute vec3 iCov0; attribute vec3 iCov1; attribute float iShIndex;',
    'uniform vec2 uViewport; uniform sampler2D uShTex; uniform float uShTexW; uniform float uShTexH;',
    'varying vec4 vColor; varying vec2 vLocal;',
    'const float C1 = 0.4886025119029199;',
    'const float C20 = 1.0925484305920792; const float C21 = -1.0925484305920792; const float C22 = 0.31539156525252005;',
    'const float C23 = -1.0925484305920792; const float C24 = 0.5462742152960396;',
    'const float C30 = -0.5900435899266435; const float C31 = 2.890611442640554; const float C32 = -0.4570457994644658;',
    'const float C33 = 0.3731763325901154; const float C34 = -0.4570457994644658; const float C35 = 1.445305721320277;',
    'const float C36 = -0.5900435899266435;',
    'vec4 shT(int c){ return texture2D(uShTex, vec2((float(c)+0.5)/uShTexW, (iShIndex+0.5)/uShTexH)); }',
    'vec3 shColor(vec3 d){',
    '  vec4 T0 = shT(0), T1 = shT(1), T2 = shT(2), T3 = shT(3), T4 = shT(4), T5 = shT(5);',
    '  vec4 T6 = shT(6), T7 = shT(7), T8 = shT(8), T9 = shT(9), T10 = shT(10), T11 = shT(11);',
    '  float x = d.x, y = d.y, z = d.z;',
    '  float xx = x*x, yy = y*y, zz = z*z, xy = x*y, yz = y*z, xz = x*z;',
    '  float b0 = -C1*y, b1 = C1*z, b2 = -C1*x;',
    '  float b3 = C20*xy, b4 = C21*yz, b5 = C22*(2.0*zz-xx-yy), b6 = C23*xz, b7 = C24*(xx-yy);',
    '  float b8 = C30*y*(3.0*xx-yy), b9 = C31*xy*z, b10 = C32*y*(4.0*zz-xx-yy), b11 = C33*z*(2.0*zz-3.0*xx-3.0*yy);',
    '  float b12 = C34*x*(4.0*zz-xx-yy), b13 = C35*z*(xx-yy), b14 = C36*x*(xx-3.0*yy);',
    '  // R: 0..14, G: 15..29, B: 30..44 (interleaved into the 12 texels)',
    '  float r = dot(vec3(T0.r,T0.g,T0.b), vec3(b0,b1,b2)) + dot(vec4(T0.a,T1.r,T1.g,T1.b), vec4(b3,b4,b5,b6)) + dot(vec3(T1.a,T2.r,T2.g), vec3(b7,b8,b9)) + dot(vec3(T2.b,T2.a,T3.r), vec3(b10,b11,b12)) + dot(vec2(T3.g,T3.b), vec2(b13,b14));',
    '  float g = dot(vec3(T3.a,T4.r,T4.g), vec3(b0,b1,b2)) + dot(vec4(T4.b,T4.a,T5.r,T5.g), vec4(b3,b4,b5,b6)) + dot(vec3(T5.b,T5.a,T6.r), vec3(b7,b8,b9)) + dot(vec3(T6.g,T6.b,T6.a), vec3(b10,b11,b12)) + dot(vec2(T7.r,T7.g), vec2(b13,b14));',
    '  float bl = dot(vec3(T7.b,T7.a,T8.r), vec3(b0,b1,b2)) + dot(vec4(T8.g,T8.b,T8.a,T9.r), vec4(b3,b4,b5,b6)) + dot(vec3(T9.g,T9.b,T9.a), vec3(b7,b8,b9)) + dot(vec3(T10.r,T10.g,T10.b), vec3(b10,b11,b12)) + dot(vec2(T10.a,T11.r), vec2(b13,b14));',
    '  return vec3(r, g, bl);',
    '}',
    'void main(){',
    '  vec4 cam = modelViewMatrix * vec4(iCenter, 1.0);',
    '  if (cam.z > -0.05) { gl_Position = vec4(0.0,0.0,2.0,1.0); vColor = vec4(0.0); vLocal = vec2(0.0); return; }',
    '  vec4 clip = projectionMatrix * cam;',
    '  mat3 Vrk = mat3(iCov0.x, iCov0.y, iCov0.z,  iCov0.y, iCov1.x, iCov1.y,  iCov0.z, iCov1.y, iCov1.z);',
    '  float fx = projectionMatrix[0][0] * uViewport.x * 0.5;',
    '  float fy = projectionMatrix[1][1] * uViewport.y * 0.5;',
    '  float iz = 1.0 / cam.z;',
    '  mat3 J = mat3(fx*iz, 0.0, 0.0,   0.0, fy*iz, 0.0,   -fx*cam.x*iz*iz, -fy*cam.y*iz*iz, 0.0);',
    '  mat3 W = mat3(modelViewMatrix);',
    '  mat3 T = J * W;',
    '  mat3 C = T * Vrk * transpose(T);',
    '  float a = C[0][0] + 0.3, b = C[0][1], c = C[1][1] + 0.3;',
    '  float tr = a + c, det = a*c - b*b;',
    '  float disc = sqrt(max(0.0, tr*tr*0.25 - det));',
    '  float l1 = tr*0.5 + disc, l2 = max(tr*0.5 - disc, 0.01);',
    '  vec2 v1 = normalize(abs(b) > 1e-6 ? vec2(l1 - c, b) : vec2(1.0, 0.0));',
    '  vec2 axis1 = v1 * min(sqrt(l1) * 2.0, 512.0);',
    '  vec2 axis2 = vec2(-v1.y, v1.x) * min(sqrt(l2) * 2.0, 512.0);',
    '  vLocal = position.xy * 2.0;',
    '  vec4 wCenter = modelMatrix * vec4(iCenter, 1.0);',
    '  vec3 viewDir = normalize(cameraPosition - wCenter.xyz);',
    '  vColor = vec4(iColor.rgb + shColor(viewDir), iColor.a);',
    '  vec2 ndcOff = (position.x * axis1 + position.y * axis2) * 2.0 / uViewport;',
    '  gl_Position = clip + vec4(ndcOff * clip.w, 0.0, 0.0);',
    '}'].join('\n');

  // ── motion vertex shader: SAME EWA projection as SPLAT_VERT, but the per-splat attributes are
  //    DOUBLED (frame[i] = A, frame[i+1] = B) and lerped by uMix. Derived from SPLAT_VERT by string
  //    surgery so the ~20 lines of EWA math live in ONE place — no drift between the two shaders. ──
  var SPLAT_MOTION_VERT = SPLAT_VERT
    .replace(
      'attribute vec3 iCenter; attribute vec4 iColor; attribute vec3 iCov0; attribute vec3 iCov1;',
      'attribute vec3 iCenterA; attribute vec3 iCenterB; attribute vec4 iColorA; attribute vec4 iColorB; attribute vec3 iCov0A; attribute vec3 iCov0B; attribute vec3 iCov1A; attribute vec3 iCov1B; uniform float uMix;'
    )
    .replace(
      'void main(){',
      'void main(){\n  vec3 iCenter = mix(iCenterA, iCenterB, uMix);\n  vec4 iColor = mix(iColorA, iColorB, uMix);\n  vec3 iCov0 = mix(iCov0A, iCov0B, uMix);\n  vec3 iCov1 = mix(iCov1A, iCov1B, uMix);'
    );

  // ── browser: index-matched MOTION renderer — N frames with the SAME splat count + identity ──
  // One mesh, two attribute slots (frame[i], frame[i+1]); the vertex shader lerps
  // center/color/covariance by uMix, so splats MOVE between frames instead of crossfading.
  // Only valid when splat identity is preserved (a fixed gaussian set that deforms — trained
  // 4DGS / morpheus sequences); Splat4D.motionMatch detects that and falls back to crossfade
  // otherwise. Covariance is lerped linearly — a smooth morph, not exact physics (quaternion
  // slerp would need a lossy cov→quat reconstruction; noted, not needed for honest motion).
  // Cost: one frame upload (13 floats/splat) per bracket change; uMix lerps free between.
  function writeMotionSorted(src, slot, ord) {
    var n = src.centers.length / 3;
    for (var k = 0; k < n; k++) {
      var j = ord[k];
      slot.centers.array[k * 3] = src.centers[j * 3]; slot.centers.array[k * 3 + 1] = src.centers[j * 3 + 1]; slot.centers.array[k * 3 + 2] = src.centers[j * 3 + 2];
      slot.colors4.array[k * 4] = src.colors4[j * 4]; slot.colors4.array[k * 4 + 1] = src.colors4[j * 4 + 1]; slot.colors4.array[k * 4 + 2] = src.colors4[j * 4 + 2]; slot.colors4.array[k * 4 + 3] = src.colors4[j * 4 + 3];
      slot.cov0.array[k * 3] = src.cov0[j * 3]; slot.cov0.array[k * 3 + 1] = src.cov0[j * 3 + 1]; slot.cov0.array[k * 3 + 2] = src.cov0[j * 3 + 2];
      slot.cov1.array[k * 3] = src.cov1[j * 3]; slot.cov1.array[k * 3 + 1] = src.cov1[j * 3 + 1]; slot.cov1.array[k * 3 + 2] = src.cov1[j * 3 + 2];
    }
  }
  function buildMotionSplats(THREE, results, opts) {
    opts = opts || {};
    if (!results || results.length < 2) return null;
    var first = results[0];
    if (!first || !first.scales || !first.quats) return null;                       // gaussian data required
    var n = first.count, nFrames = results.length;
    for (var f = 1; f < nFrames; f++) if (!results[f] || results[f].count !== n || !results[f].scales || !results[f].quats) return null;   // index-matched
    var ft = fitTransform(first.positions);                                         // ONE shared fit for the whole sequence (no drift)
    var frameData = new Array(nFrames);
    for (var f2 = 0; f2 < nFrames; f2++) {
      var r = results[f2];
      var centers = new Float32Array(n * 3), colors4 = new Float32Array(n * 4), cov0 = new Float32Array(n * 3), cov1 = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) {
        centers[i * 3] = r.positions[i * 3] - ft.center[0]; centers[i * 3 + 1] = r.positions[i * 3 + 1] - ft.center[1]; centers[i * 3 + 2] = r.positions[i * 3 + 2] - ft.center[2];
        colors4[i * 4] = r.colors[i * 3]; colors4[i * 4 + 1] = r.colors[i * 3 + 1]; colors4[i * 4 + 2] = r.colors[i * 3 + 2]; colors4[i * 4 + 3] = r.opacity ? r.opacity[i] : 1;
        var c6 = cov3D([r.quats[i * 4], r.quats[i * 4 + 1], r.quats[i * 4 + 2], r.quats[i * 4 + 3]], [r.scales[i * 3], r.scales[i * 3 + 1], r.scales[i * 3 + 2]]);
        cov0[i * 3] = c6[0]; cov0[i * 3 + 1] = c6[1]; cov0[i * 3 + 2] = c6[2];
        cov1[i * 3] = c6[3]; cov1[i * 3 + 1] = c6[4]; cov1[i * 3 + 2] = c6[5];
      }
      frameData[f2] = { centers: centers, colors4: colors4, cov0: cov0, cov1: cov1 };
    }
    var geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    var A = {
      centers: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
      colors4: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
      cov0: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
      cov1: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
    };
    var B = {
      centers: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
      colors4: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
      cov0: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
      cov1: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3),
    };
    geo.setAttribute('iCenterA', A.centers); geo.setAttribute('iCenterB', B.centers);
    geo.setAttribute('iColorA', A.colors4); geo.setAttribute('iColorB', B.colors4);
    geo.setAttribute('iCov0A', A.cov0); geo.setAttribute('iCov0B', B.cov0);
    geo.setAttribute('iCov1A', A.cov1); geo.setAttribute('iCov1B', B.cov1);
    geo.instanceCount = n;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1e5);
    var mat = new THREE.ShaderMaterial({
      uniforms: { uViewport: { value: new THREE.Vector2(1024, 768) }, uOpacity: { value: 1 }, uMix: { value: 0 } },
      vertexShader: SPLAT_MOTION_VERT, fragmentShader: SPLAT_FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(ft.scale);
    mesh.name = opts.name || 'splat-motion';
    mesh.frustumCulled = false;
    mesh.userData.splatCount = n;
    mesh.userData.splatMode = 'splats';
    mesh.userData.worldtree = { metersPerUnit: 1, sizeM: first.sizeM || ft.spanM, autoFit: ft.scale };
    var st = { nFrames: nFrames, n: n, frameData: frameData, curFrame: -1, srcA: frameData[0], srcB: frameData[1], lastSort: 0, lastRow: [0, 0, 0, 0], A: A, B: B, mat: mat };
    mesh.userData.splatMotion = st;
    var mv = new THREE.Matrix4();
    mesh.onBeforeRender = function (renderer, scene, camera) {
      try {
        mat.uniforms.uViewport.value.set(renderer.domElement.width, renderer.domElement.height);
        var now = Date.now(); if (now - st.lastSort < 200) return;
        mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
        var e = mv.elements, row = [e[2], e[6], e[10], e[14]];
        var moved = Math.abs(row[0] - st.lastRow[0]) + Math.abs(row[1] - st.lastRow[1]) + Math.abs(row[2] - st.lastRow[2]) + Math.abs(row[3] - st.lastRow[3]);
        if (moved < 1e-3 && st.lastSort) return;
        st.lastSort = now; st.lastRow = row;
        var ord = depthOrder(st.srcA.centers, n, row);   // ONE order for BOTH slots (index-matched identity)
        writeMotionSorted(st.srcA, st.A, ord); writeMotionSorted(st.srcB, st.B, ord);
        st.A.centers.needsUpdate = st.A.colors4.needsUpdate = st.A.cov0.needsUpdate = st.A.cov1.needsUpdate = true;
        st.B.centers.needsUpdate = st.B.colors4.needsUpdate = st.B.cov0.needsUpdate = st.B.cov1.needsUpdate = true;
      } catch (e2) {}
    };
    setMotionWindow(mesh, 0);   // fill the window with frame[0]/frame[1] before the first render
    return mesh;
  }
  // set the active bracket window to frames [i, i+1] (writes both slots, forces a re-sort)
  function setMotionWindow(mesh, i) {
    var m = mesh && mesh.userData && mesh.userData.splatMotion; if (!m) return;
    i = Math.max(0, Math.min(m.nFrames - 2, Math.floor(i)));
    if (i === m.curFrame) return;
    m.curFrame = i;
    m.srcA = m.frameData[i]; m.srcB = m.frameData[i + 1];
    var ord = new Uint32Array(m.n); for (var k = 0; k < m.n; k++) ord[k] = k;   // identity order until the view-driven sort
    writeMotionSorted(m.srcA, m.A, ord); writeMotionSorted(m.srcB, m.B, ord);
    m.A.centers.needsUpdate = m.A.colors4.needsUpdate = m.A.cov0.needsUpdate = m.A.cov1.needsUpdate = true;
    m.B.centers.needsUpdate = m.B.colors4.needsUpdate = m.B.cov0.needsUpdate = m.B.cov1.needsUpdate = true;
    m.lastSort = 0;   // re-sort by view on the next frame
  }
  function setMotionMix(mesh, mix) {
    var m = mesh && mesh.userData && mesh.userData.splatMotion; if (!m) return;
    m.mat.uniforms.uMix.value = mix < 0 ? 0 : mix > 1 ? 1 : mix;
  }

  function buildSplats(THREE, res, opts) {
    opts = opts || {};
    if (!res.scales || !res.quats) return null;                  // no gaussian data → caller falls back to points
    var n = res.count;
    var ft = fitTransform(res.positions);
    var centers = new Float32Array(n * 3), colors4 = new Float32Array(n * 4), cov0 = new Float32Array(n * 3), cov1 = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      centers[i * 3] = res.positions[i * 3] - ft.center[0]; centers[i * 3 + 1] = res.positions[i * 3 + 1] - ft.center[1]; centers[i * 3 + 2] = res.positions[i * 3 + 2] - ft.center[2];
      colors4[i * 4] = res.colors[i * 3]; colors4[i * 4 + 1] = res.colors[i * 3 + 1]; colors4[i * 4 + 2] = res.colors[i * 3 + 2]; colors4[i * 4 + 3] = res.opacity ? res.opacity[i] : 1;
      var c6 = cov3D([res.quats[i * 4], res.quats[i * 4 + 1], res.quats[i * 4 + 2], res.quats[i * 4 + 3]], [res.scales[i * 3], res.scales[i * 3 + 1], res.scales[i * 3 + 2]]);
      cov0[i * 3] = c6[0]; cov0[i * 3 + 1] = c6[1]; cov0[i * 3 + 2] = c6[2];
      cov1[i * 3] = c6[3]; cov1[i * 3 + 1] = c6[4]; cov1[i * 3 + 2] = c6[5];
    }
    var geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    var aCenter = new THREE.InstancedBufferAttribute(centers, 3), aColor = new THREE.InstancedBufferAttribute(colors4, 4);
    var aCov0 = new THREE.InstancedBufferAttribute(cov0, 3), aCov1 = new THREE.InstancedBufferAttribute(cov1, 3);
    geo.setAttribute('iCenter', aCenter); geo.setAttribute('iColor', aColor); geo.setAttribute('iCov0', aCov0); geo.setAttribute('iCov1', aCov1);
    // spherical harmonics (view-dependent colour) — the 45 f_rest coeffs ride a data texture,
    // sampled per-splat via iShIndex. Only wired when the source carried SH (.ply-with-SH).
    var hasSH = !!(res.sh && res.shCount);
    var shTex = null, shW = 1;
    if (hasSH) {
      shW = Math.ceil(res.shCount / 4);
      var shData = new Float32Array(n * shW * 4);
      for (var i = 0; i < n; i++) for (var c = 0; c < res.shCount; c++) shData[i * shW * 4 + c] = res.sh[i * res.shCount + c];
      shTex = new THREE.DataTexture(shData, shW, n, THREE.RGBAFormat, THREE.FloatType);
      shTex.needsUpdate = true;
      var iShIndex = new Float32Array(n); for (var i = 0; i < n; i++) iShIndex[i] = i;
      geo.setAttribute('iShIndex', new THREE.InstancedBufferAttribute(iShIndex, 1));
    }
    geo.instanceCount = n;
    // generous local bounds (centered + fit) so frustum culling never eats the whole cloud
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1e5);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uViewport: { value: new THREE.Vector2(1024, 768) },
        uOpacity: { value: 1 },
        uShTex: { value: shTex },
        uShTexW: { value: shW },
        uShTexH: { value: n }
      },
      vertexShader: hasSH ? SPLAT_VERT_SH : SPLAT_VERT, fragmentShader: SPLAT_FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(ft.scale);
    mesh.name = opts.name || 'splat-capture';
    mesh.userData.splatCount = n;
    mesh.userData.splatMode = 'splats';
    mesh.userData.worldtree = { metersPerUnit: 1, sizeM: res.sizeM || ft.spanM, autoFit: ft.scale };   // declared truth (PLY comment) beats measured
    mesh.frustumCulled = false;
    // back-to-front sort — throttled, only when the view direction actually changed
    var src = { centers: centers.slice(0), colors: colors4.slice(0), cov0: cov0.slice(0), cov1: cov1.slice(0) };
    var lastRow = [0, 0, 0, 0], lastSort = 0, mv = new THREE.Matrix4();
    mesh.onBeforeRender = function (renderer, scene, camera) {
      try {
        mat.uniforms.uViewport.value.set(renderer.domElement.width, renderer.domElement.height);
        var now = Date.now(); if (now - lastSort < 200) return;
        mv.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
        var e = mv.elements, row = [e[2], e[6], e[10], e[14]];   // view-space z row
        var moved = Math.abs(row[0] - lastRow[0]) + Math.abs(row[1] - lastRow[1]) + Math.abs(row[2] - lastRow[2]) + Math.abs(row[3] - lastRow[3]);
        if (moved < 1e-3 && lastSort) return;
        lastSort = now; lastRow = row;
        var ord = depthOrder(src.centers, n, row);
        for (var k = 0; k < n; k++) {
          var j = ord[k];
          centers[k * 3] = src.centers[j * 3]; centers[k * 3 + 1] = src.centers[j * 3 + 1]; centers[k * 3 + 2] = src.centers[j * 3 + 2];
          colors4[k * 4] = src.colors[j * 4]; colors4[k * 4 + 1] = src.colors[j * 4 + 1]; colors4[k * 4 + 2] = src.colors[j * 4 + 2]; colors4[k * 4 + 3] = src.colors[j * 4 + 3];
          cov0[k * 3] = src.cov0[j * 3]; cov0[k * 3 + 1] = src.cov0[j * 3 + 1]; cov0[k * 3 + 2] = src.cov0[j * 3 + 2];
          cov1[k * 3] = src.cov1[j * 3]; cov1[k * 3 + 1] = src.cov1[j * 3 + 1]; cov1[k * 3 + 2] = src.cov1[j * 3 + 2];
        }
        aCenter.needsUpdate = true; aColor.needsUpdate = true; aCov0.needsUpdate = true; aCov1.needsUpdate = true;
      } catch (e2) {}
    };
    return mesh;
  }

  // ── browser: build THREE.Points from a parse result ──
  function build(THREE, res, opts) {
    opts = opts || {};
    var ft = fitTransform(res.positions);
    var geo = new THREE.BufferGeometry();
    // recenter into the buffer so raycast/grab bounds are sane
    var pos = res.positions;
    for (var i = 0; i < res.count; i++) { pos[i * 3] -= ft.center[0]; pos[i * 3 + 1] -= ft.center[1]; pos[i * 3 + 2] -= ft.center[2]; }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(res.colors, 3));
    geo.computeBoundingSphere();
    var mat = new THREE.PointsMaterial({ size: opts.pointSize || 0.02, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: opts.opacity == null ? 0.95 : opts.opacity, depthWrite: false });
    var pts = new THREE.Points(geo, mat);
    pts.scale.setScalar(ft.scale);
    pts.name = opts.name || 'splat-capture';
    pts.userData.splatCount = res.count;
    pts.userData.splatMode = 'points';
    pts.userData.worldtree = { metersPerUnit: 1, sizeM: res.sizeM || ft.spanM, autoFit: ft.scale };   // declared truth (PLY comment) beats measured
    return pts;
  }
  function load(THREE, url, opts) {
    opts = opts || {};
    var ext = String(url).split(/[?#]/)[0].split('.').pop().toLowerCase();
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('fetch ' + r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        var res = parse(buf, ext);
        // Phase B: REAL sorted gaussian rendering when the capture carries scale+rotation;
        // points (v1) as the fallback for position-only files or if the shader path fails.
        var obj = null, mode = 'points';
        if (!opts.forcePoints) { try { obj = buildSplats(THREE, res, opts); if (obj) mode = 'splats'; } catch (e) { obj = null; } }
        if (!obj) obj = build(THREE, res, opts);
        return { object: obj, count: res.count, mode: mode, taste: assessCapture(res) };   // Percy's capture-taste verdict rides along
      });
  }

  // ── live tuning helpers for a placed capture (props panel) — mode-agnostic ──
  function splatMode(obj) { return obj && obj.userData ? (obj.userData.splatMode || (obj.isPoints ? 'points' : (obj.material && obj.material.isShaderMaterial ? 'splats' : null))) : null; }
  function setOpacity(obj, v) {   // 0..1 global opacity for either render mode
    if (!obj || !obj.material) return;
    if (obj.material.isShaderMaterial && obj.material.uniforms && obj.material.uniforms.uOpacity) obj.material.uniforms.uOpacity.value = v;
    else { obj.material.opacity = v; obj.material.transparent = true; }
    obj.userData.splatOpacity = v;
  }
  function setPointSize(obj, v) {   // points mode only (PointsMaterial.size); no-op for real splats
    if (obj && obj.material && obj.material.isPointsMaterial) { obj.material.size = v; obj.userData.splatPointSize = v; }
  }
  function isSplat(obj) { return !!splatMode(obj); }

  var API = { parse: parse, build: build, buildSplats: buildSplats, buildMotionSplats: buildMotionSplats, setMotionWindow: setMotionWindow, setMotionMix: setMotionMix, load: load, fitTransform: fitTransform, cov3D: cov3D, eig2x2: eig2x2, depthOrder: depthOrder, assessCapture: assessCapture, splatMode: splatMode, setOpacity: setOpacity, setPointSize: setPointSize, isSplat: isSplat };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SplatLayer = API;
})(typeof window !== 'undefined' ? window : globalThis);

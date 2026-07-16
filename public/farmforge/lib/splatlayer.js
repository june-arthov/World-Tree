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
    var count = 0, props = [];
    header.split('\n').forEach(function (line) {
      var m = line.match(/^element vertex (\d+)/); if (m) count = +m[1];
      var p = line.match(/^property (\w+) (\S+)/); if (p && count && props.length < 64) props.push({ type: p[1], name: p[2] });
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
    return { positions: positions, colors: colors, count: count };
  }

  // ── pure: .splat (antimatter15 — 32 bytes/record) ──
  function parseSplat(buffer) {
    var count = Math.floor(buffer.byteLength / 32);
    if (!count) throw new Error('.splat empty');
    var dv = new DataView(buffer);
    var positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    for (var v = 0; v < count; v++) {
      var b = v * 32;
      positions[v * 3] = dv.getFloat32(b, true); positions[v * 3 + 1] = dv.getFloat32(b + 4, true); positions[v * 3 + 2] = dv.getFloat32(b + 8, true);
      colors[v * 3] = dv.getUint8(b + 24) / 255; colors[v * 3 + 1] = dv.getUint8(b + 25) / 255; colors[v * 3 + 2] = dv.getUint8(b + 26) / 255;
    }
    return { positions: positions, colors: colors, count: count };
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
    return { center: c, scale: span > 16 || span < 0.5 ? 8 / span : 1 };
  }

  if (typeof window === 'undefined') {   // node self-test — synthetic buffers round-trip
    var ok = true, A = function (c, m) { if (!c) { ok = false; console.error('FAIL', m); } };
    // synth .splat: 2 records
    var sb = new ArrayBuffer(64); var dv = new DataView(sb);
    dv.setFloat32(0, 1, true); dv.setFloat32(4, 2, true); dv.setFloat32(8, 3, true); dv.setUint8(24, 255); dv.setUint8(25, 128); dv.setUint8(26, 0);
    dv.setFloat32(32, -1, true); dv.setFloat32(36, 0, true); dv.setFloat32(40, 5, true); dv.setUint8(56, 0); dv.setUint8(57, 255); dv.setUint8(58, 64);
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
    console.log(ok ? '🟢 SplatLayer parser PASS' : '🔴 SplatLayer parser FAIL');
    module.exports = { parse: parse, parsePLY: parsePLY, parseSplat: parseSplat, fitTransform: fitTransform };
    return;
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
    return pts;
  }
  function load(THREE, url, opts) {
    var ext = String(url).split(/[?#]/)[0].split('.').pop().toLowerCase();
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('fetch ' + r.status); return r.arrayBuffer(); })
      .then(function (buf) { var res = parse(buf, ext); return { object: build(THREE, res, opts), count: res.count }; });
  }

  var API = { parse: parse, build: build, load: load, fitTransform: fitTransform };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SplatLayer = API;
})(typeof window !== 'undefined' ? window : globalThis);

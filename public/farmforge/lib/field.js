/* field.js — TetrahexelField core (scroll §4). The data spine of the BDF.
 * Diamond-cubic lattice of 4-channel Tetrahexels + spatial queries + image projection
 * + Gaussian-splat export. Pure, no Three dep. Dual-mode (browser global / require).
 */
(function (root) {
  'use strict';

  var FCC = [[0,0,0],[0.5,0.5,0],[0.5,0,0.5],[0,0.5,0.5]], OFFSET = [0.25,0.25,0.25];

  // 3D Morton (Z-order) interleave of 10-bit coords — spatial hash for queries.
  function part1by2(n) {
    n &= 0x3ff; n = (n | (n << 16)) & 0x030000ff; n = (n | (n << 8)) & 0x0300f00f;
    n = (n | (n << 4)) & 0x030c30c3; n = (n | (n << 2)) & 0x09249249; return n >>> 0;
  }
  function morton3(x, y, z) { return (part1by2(x) | (part1by2(y) << 1) | (part1by2(z) << 2)) >>> 0; }

  function TetrahexelField(gridSize, cellSize) {
    this.grid = gridSize || 7; this.cell = cellSize || 1.2;
    this.half = this.grid * this.cell / 2;
    this.nodes = [];
    this._build();
    var b = this.bounds();
    this.min = b.min; this.max = b.max;
  }

  TetrahexelField.prototype._build = function () {
    var id = 0, g = this.grid, c = this.cell, half = this.half;
    for (var ix = 0; ix < g; ix++) for (var iy = 0; iy < g; iy++) for (var iz = 0; iz < g; iz++)
      for (var b = 0; b < 4; b++) for (var sub = 0; sub < 2; sub++) {
        var ox = FCC[b][0] + (sub ? OFFSET[0] : 0),
            oy = FCC[b][1] + (sub ? OFFSET[1] : 0),
            oz = FCC[b][2] + (sub ? OFFSET[2] : 0);
        this.nodes.push({
          id: id++, sublattice: sub,
          position: [(ix + ox) * c - half, (iy + oy) * c - half, (iz + oz) * c - half],
          morton: morton3(Math.floor(ix * 2 + ox * 2), Math.floor(iy * 2 + oy * 2), Math.floor(iz * 2 + oz * 2)),
          emissive: [0, 0, 0, 0], receptive: 0, conductive: 0, phase: Math.random(),
          scale: [0.06, 0.06, 0.06], rotation: [0, 0, 0, 1], awareness: 0,
          lastActivatedBy: null, dormantSince: null
        });
      }
  };

  TetrahexelField.prototype.bounds = function () {
    var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < this.nodes.length; i++) { var p = this.nodes[i].position;
      for (var k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; } }
    return { min: mn, max: mx };
  };

  function dist2(a, b) { var dx = a[0]-b[0], dy = a[1]-b[1], dz = a[2]-b[2]; return dx*dx + dy*dy + dz*dz; }

  TetrahexelField.prototype.findInRadius = function (center, radius) {
    var r2 = radius * radius, out = [];
    for (var i = 0; i < this.nodes.length; i++) if (dist2(this.nodes[i].position, center) <= r2) out.push(this.nodes[i]);
    return out;
  };
  TetrahexelField.prototype.findNearest = function (point, count) {
    return this.nodes.slice().sort(function (a, b) { return dist2(a.position, point) - dist2(b.position, point); }).slice(0, count || 1);
  };
  TetrahexelField.prototype.findInBox = function (min, max) {
    return this.nodes.filter(function (n) { var p = n.position;
      return p[0]>=min[0]&&p[0]<=max[0]&&p[1]>=min[1]&&p[1]<=max[1]&&p[2]>=min[2]&&p[2]<=max[2]; });
  };

  // Project a 2D image onto the lattice at a Y-plane (scroll §4 formula).
  // image = { width, height, data: RGBA Uint8(Clamped)Array }
  TetrahexelField.prototype.projectImage = function (image, targetY, spreadRadius, depthScale) {
    targetY = targetY || 0; spreadRadius = spreadRadius || 1; depthScale = depthScale || 0;
    var W = image.width, H = image.height, d = image.data;
    var rngX = this.max[0] - this.min[0], rngZ = this.max[2] - this.min[2];
    for (var i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i], p = n.position;
      var ix = Math.floor((p[0] - this.min[0]) / rngX * W), iy = Math.floor((p[2] - this.min[2]) / rngZ * H);
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
      var o = (iy * W + ix) * 4;
      var yDist = Math.abs(p[1] - targetY), prox = Math.max(0, 1 - yDist / spreadRadius);
      if (prox <= 0) continue;
      n.emissive = [d[o]/255, d[o+1]/255, d[o+2]/255, (d[o+3]/255) * prox];
      n.awareness = prox * 0.8;
      n.lastActivatedBy = 'media';
      if (depthScale) { var bright = (d[o]+d[o+1]+d[o+2])/765; n.scale = [n.scale[0], 0.06 + bright * prox * depthScale, n.scale[2]]; }
    }
  };

  TetrahexelField.prototype.clear = function () {
    for (var i = 0; i < this.nodes.length; i++) { var n = this.nodes[i];
      n.emissive = [0,0,0,0]; n.awareness = 0; n.receptive = 0; n.conductive = 0; n.lastActivatedBy = null; }
  };

  // Export active nodes to Gaussian-splat buffers (scroll §6).
  TetrahexelField.prototype.toGaussianSplatFormat = function () {
    var active = this.nodes.filter(function (n) { return n.awareness > 0.001; }), N = active.length;
    var positions = new Float32Array(N*3), colors = new Float32Array(N*3),
        scales = new Float32Array(N*3), rotations = new Float32Array(N*4), alphas = new Float32Array(N);
    for (var i = 0; i < N; i++) { var n = active[i];
      positions.set(n.position, i*3); colors.set([n.emissive[0],n.emissive[1],n.emissive[2]], i*3);
      scales.set(n.scale, i*3); rotations.set(n.rotation, i*4); alphas[i] = n.emissive[3]; }
    return { count: N, positions: positions, colors: colors, scales: scales, rotations: rotations, alphas: alphas };
  };

  var API = { TetrahexelField: TetrahexelField, morton3: morton3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BDFField = API;
})(typeof window !== 'undefined' ? window : globalThis);

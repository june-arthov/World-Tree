'use strict';

// ── WebGPU availability ──
if (!navigator.gpu) {
  document.getElementById('drop-note').textContent = '✗ WebGPU not available in this browser (needs Chrome/Edge 113+).';
  document.getElementById('pick').disabled = true;
}

// ── minimal mat4 (column-major, for projection + view) ──
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}
function lookAt(eye, target, up) {
  const z = norm(sub(eye, target));        // view looks down -z
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, eye), -dot(y, eye), -dot(z, eye), 1,
  ]);
}
function sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function dot(a, b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }

// ── shaders ──
const RENDER_WGSL = /* wgsl */`
struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) color: vec4<f32>,
  @location(1) local: vec2<f32>,
};

@group(0) @binding(0) var<uniform> view: mat4x4<f32>;
@group(0) @binding(1) var<uniform> proj: mat4x4<f32>;
@group(0) @binding(2) var<uniform> viewport: vec2<f32>;
@group(0) @binding(3) var<storage, read> centers: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> colors: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> scales: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read> rots: array<vec4<f32>>;
@group(0) @binding(7) var<storage, read> sorted: array<u32>;

// 3D covariance Σ = R·S·Sᵀ·Rᵀ from quat (w,x,y,z) + scale (sx,sy,sz) → 6 symmetric terms
fn cov3D(q: vec4<f32>, s: vec3<f32>) -> vec3<f32> {
  // return [xx, xy, xz, yy, yz, zz] (packed 2×vec3)
  let w = q.x; let qx = q.y; let qy = q.z; let qz = q.w;
  let r0 = vec3<f32>(1.0 - 2.0*(qy*qy+qz*qz), 2.0*(qx*qy - w*qz), 2.0*(qx*qz + w*qy));
  let r1 = vec3<f32>(2.0*(qx*qy + w*qz), 1.0 - 2.0*(qx*qx+qz*qz), 2.0*(qy*qz - w*qx));
  let r2 = vec3<f32>(2.0*(qx*qz - w*qy), 2.0*(qy*qz + w*qx), 1.0 - 2.0*(qx*qx+qy*qy));
  // M = R·diag(s); Σ = M·Mᵀ
  let m0 = r0 * s.x; let m1 = r1 * s.y; let m2 = r2 * s.z;
  let xx = dot(m0, m0); let yy = dot(m1, m1); let zz = dot(m2, m2);
  let xy = dot(m0, m1); let xz = dot(m0, m2); let yz = dot(m1, m2);
  return vec3<f32>(xx, yy, zz); // pack xx,yy,zz (xy,xz,yz below)
}
fn cov3D_off(q: vec4<f32>, s: vec3<f32>) -> vec3<f32> {
  let w = q.x; let qx = q.y; let qy = q.z; let qz = q.w;
  let r0 = vec3<f32>(1.0 - 2.0*(qy*qy+qz*qz), 2.0*(qx*qy - w*qz), 2.0*(qx*qz + w*qy));
  let r1 = vec3<f32>(2.0*(qx*qy + w*qz), 1.0 - 2.0*(qx*qx+qz*qz), 2.0*(qy*qz - w*qx));
  let r2 = vec3<f32>(2.0*(qx*qz - w*qy), 2.0*(qy*qz + w*qx), 1.0 - 2.0*(qx*qx+qy*qy));
  let m0 = r0 * s.x; let m1 = r1 * s.y; let m2 = r2 * s.z;
  return vec3<f32>(dot(m0, m1), dot(m0, m2), dot(m1, m2)); // xy, xz, yz
}

@vertex
fn vs_main(@builtin(vertex_index) vi: u32) -> VSOut {
  let corner = vec2<f32>(f32((vi & 1u) << 1) - 1.0, f32(vi & 2u) - 1.0); // (-1,-1)(1,-1)(1,1)(-1,1)
  let splat = sorted[vi >> 2u];
  let center = centers[splat].xyz;
  let color = colors[splat];
  let s = scales[splat].xyz;
  let q = rots[splat]; // wxyz

  let cam = view * vec4<f32>(center, 1.0);
  if (cam.z > -0.05) {   // behind camera → off-screen, zero alpha
    var o: VSOut;
    o.pos = vec4<f32>(0.0, 0.0, 2.0, 1.0);
    o.color = vec4<f32>(0.0); o.local = vec2<f32>(0.0);
    return o;
  }
  let clip = proj * cam;

  // 3D covariance → 6 terms
  let c3 = cov3D(q, s);
  let c3o = cov3D_off(q, s);
  let fx = proj[0][0] * viewport.x * 0.5;
  let fy = proj[1][1] * viewport.y * 0.5;
  let iz = 1.0 / cam.z;

  // W = rotation part of view; J = EWA jacobian; C = J·W·Σ·Wᵀ·Jᵀ (2D, pixels)
  let W = mat3x3<f32>(view[0].xyz, view[1].xyz, view[2].xyz);
  let J = mat3x3<f32>(
    vec3<f32>(fx*iz, 0.0, 0.0),
    vec3<f32>(0.0, fy*iz, 0.0),
    vec3<f32>(-fx*cam.x*iz*iz, -fy*cam.y*iz*iz, 0.0)
  );
  let T = J * W;
  let Sig = mat3x3<f32>(
    vec3<f32>(c3.x,  c3o.x, c3o.y),
    vec3<f32>(c3o.x, c3.y,  c3o.z),
    vec3<f32>(c3o.y, c3o.z, c3.z)
  );
  let C = T * Sig * transpose(T);

  var a = C[0][0] + 0.3;
  var b = C[0][1];
  var c = C[1][1] + 0.3;
  let tr = a + c;
  let det = a*c - b*b;
  let disc = sqrt(max(0.0, tr*tr*0.25 - det));
  let l1 = tr*0.5 + disc;
  let l2 = max(tr*0.5 - disc, 0.01);
  var v1 = select(vec2<f32>(1.0, 0.0), normalize(vec2<f32>(l1 - c, b)), abs(b) > 1e-6);
  let axis1 = v1 * min(sqrt(l1) * 2.0, 512.0);
  let axis2 = vec2<f32>(-v1.y, v1.x) * min(sqrt(l2) * 2.0, 512.0);

  let ndcOff = (corner.x * axis1 + corner.y * axis2) * 2.0 / viewport;
  var o: VSOut;
  o.pos = clip + vec4<f32>(ndcOff * clip.w, 0.0, 0.0);
  o.color = color;
  o.local = corner * 2.0;   // ±2σ
  return o;
}

@fragment
fn fs_main(in: VSOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.local, in.local);
  if (r2 > 4.0) { discard; }
  let alpha = in.color.a * exp(-0.5 * r2);
  if (alpha < 0.02) { discard; }
  return vec4<f32>(in.color.rgb * alpha, alpha);  // premultiplied
}
`;

// ── state ──
let device, context, pipeline, bindGroupLayout;
let centersBuf, colorsBuf, scalesBuf, rotsBuf, sortedBuf, viewBuf, projBuf, vpBuf;
let nSplats = 0, sortedIndex = null;
let cam = { yaw: 0, pitch: -0.2, dist: 8, target: [0,0,0] };

async function initGPU() {
  const canvas = document.getElementById('c');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('no adapter');
  device = await adapter.requestDevice();
  context = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'premultiplied' });

  bindGroupLayout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } },
    { binding: 3, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 5, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 6, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 7, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
  ]});
  const layout = device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] });
  pipeline = device.createRenderPipeline({
    layout,
    vertex: { module: device.createShaderModule({ code: RENDER_WGSL }), entryPoint: 'vs_main' },
    fragment: { module: device.createShaderModule({ code: RENDER_WGSL }), entryPoint: 'fs_main', targets: [{ format, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }] },
    primitive: { topology: 'triangle-strip', stripIndexFormat: 'uint32' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' },
  });

  viewBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  projBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  vpBuf = device.createBuffer({ size: 8, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
}

function storageBuffer(arr, readOnly) {
  const b = device.createBuffer({ size: arr.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(b, 0, arr);
  return b;
}

// build GPU buffers from a SplatLayer.parse result (positions/colors/scales/quats/opacity)
function buildBuffers(res) {
  const n = res.count;
  nSplats = n;
  const ft = SplatLayer.fitTransform(res.positions);
  const centers = new Float32Array(n * 4);
  const colors = new Float32Array(n * 4);
  const scales = new Float32Array(n * 4);
  const rots = new Float32Array(n * 4);
  cpuCenters = new Float32Array(n * 3);   // CPU mirror of the scaled centers (for the sort)
  for (let i = 0; i < n; i++) {
    const cx = (res.positions[i*3] - ft.center[0]) * ft.scale;
    const cy = (res.positions[i*3+1] - ft.center[1]) * ft.scale;
    const cz = (res.positions[i*3+2] - ft.center[2]) * ft.scale;
    centers[i*4] = cx; centers[i*4+1] = cy; centers[i*4+2] = cz; centers[i*4+3] = 1;
    cpuCenters[i*3] = cx; cpuCenters[i*3+1] = cy; cpuCenters[i*3+2] = cz;
    colors[i*4]   = res.colors[i*3];
    colors[i*4+1] = res.colors[i*3+1];
    colors[i*4+2] = res.colors[i*3+2];
    colors[i*4+3] = res.opacity ? res.opacity[i] : 1;
    if (res.scales) { scales[i*4] = res.scales[i*3] * ft.scale; scales[i*4+1] = res.scales[i*3+1] * ft.scale; scales[i*4+2] = res.scales[i*3+2] * ft.scale; }
    else { scales[i*4] = scales[i*4+1] = scales[i*4+2] = 0.01; } // fallback: tiny points
    if (res.quats) { rots[i*4] = res.quats[i*4]; rots[i*4+1] = res.quats[i*4+1]; rots[i*4+2] = res.quats[i*4+2]; rots[i*4+3] = res.quats[i*4+3]; }
    else { rots[i*4] = 1; }
    scales[i*4+3] = 1; rots[i*4+3] = rots[i*4+3] || 1;
  }

  centersBuf = storageBuffer(centers);
  colorsBuf = storageBuffer(colors);
  scalesBuf = storageBuffer(scales);
  rotsBuf = storageBuffer(rots);

  sortedIndex = new Uint32Array(n);
  for (let i = 0; i < n; i++) sortedIndex[i] = i;
  sortedBuf = device.createBuffer({ size: sortedIndex.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(sortedBuf, 0, sortedIndex);
  lastRow = null; // force a fresh sort on the next frame

  cam.dist = Math.max(2, ft.spanM * ft.scale * 1.5);
  document.getElementById('hud-count').innerHTML = 'splats: <b>' + n.toLocaleString() + '</b>';
}

// CPU back-to-front sort on camera move (GPU radix sort is the next increment)
let lastRow = null;
function resortIfNeeded(view) {
  const row = [view[2], view[6], view[10], view[14]];
  if (lastRow) {
    const d = Math.abs(row[0]-lastRow[0])+Math.abs(row[1]-lastRow[1])+Math.abs(row[2]-lastRow[2])+Math.abs(row[3]-lastRow[3]);
    if (d < 1e-3) return;
  }
  lastRow = row;
  const ord = SplatLayer.depthOrder(cpuCenters, nSplats, row);
  for (let i = 0; i < nSplats; i++) sortedIndex[i] = ord[i];
  device.queue.writeBuffer(sortedBuf, 0, sortedIndex);
}
let cpuCenters = null; // set in buildBuffers (the scaled centers)

function frame(now) {
  const canvas = document.getElementById('c');
  const w = canvas.width = canvas.clientWidth * devicePixelRatio;
  const h = canvas.height = canvas.clientHeight * devicePixelRatio;
  const aspect = w / h;
  const eye = [
    cam.target[0] + cam.dist * Math.cos(cam.pitch) * Math.sin(cam.yaw),
    cam.target[1] + cam.dist * Math.sin(cam.pitch),
    cam.target[2] + cam.dist * Math.cos(cam.pitch) * Math.cos(cam.yaw),
  ];
  const view = lookAt(eye, cam.target, [0,1,0]);
  const proj = perspective(Math.PI/4, aspect, 0.01, 1000);

  device.queue.writeBuffer(viewBuf, 0, view);
  device.queue.writeBuffer(projBuf, 0, proj);
  device.queue.writeBuffer(vpBuf, 0, new Float32Array([w, h]));

  if (nSplats) resortIfNeeded(view);

  const cmd = device.createCommandEncoder();
  const pass = cmd.beginRenderPass({
    colorAttachments: [{ view: context.getCurrentTexture().createView(), clearValue: { r: 0.04, g: 0.05, b: 0.07, a: 1 }, loadOp: 'clear', storeOp: 'store' }],
  });
  if (nSplats) {
    pass.setPipeline(pipeline);
    const bg = device.createBindGroup({ layout: bindGroupLayout, entries: [
      { binding: 0, resource: { buffer: viewBuf } },
      { binding: 1, resource: { buffer: projBuf } },
      { binding: 2, resource: { buffer: vpBuf } },
      { binding: 3, resource: { buffer: centersBuf } },
      { binding: 4, resource: { buffer: colorsBuf } },
      { binding: 5, resource: { buffer: scalesBuf } },
      { binding: 6, resource: { buffer: rotsBuf } },
      { binding: 7, resource: { buffer: sortedBuf } },
    ]});
    pass.setBindGroup(0, bg);
    pass.draw(nSplats * 4, 1);
  }
  pass.end();
  device.queue.submit([cmd.finish()]);
  requestAnimationFrame(frame);
}

// ── file handling ──
async function handleFile(f) {
  const ext = f.name.split('.').pop().toLowerCase();
  const buf = await f.arrayBuffer();
  let res;
  try {
    res = SplatLayer.parse(buf, ext === 'ply' ? 'ply' : 'splat');
  } catch (e) {
    document.getElementById('drop-note').textContent = '✗ ' + e.message;
    return;
  }
  buildBuffers(res);
  document.getElementById('drop').style.display = 'none';
  document.getElementById('drop-note').textContent = '';
}

document.getElementById('pick').onclick = () => document.getElementById('file').click();
document.getElementById('file').onchange = (e) => { const f = e.target.files[0]; if (f) handleFile(f); };
['dragover','drop'].forEach(ev => document.getElementById('drop').addEventListener(ev, e => e.preventDefault()));
document.getElementById('drop').addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) handleFile(f); });

// ── orbit controls ──
let dragging = false, lx = 0, ly = 0;
addEventListener('mousedown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
addEventListener('mousemove', (e) => {
  if (!dragging) return;
  cam.yaw -= (e.clientX - lx) * 0.005;
  cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.clientY - ly) * 0.005));
  lx = e.clientX; ly = e.clientY;
});
addEventListener('mouseup', () => dragging = false);
addEventListener('wheel', (e) => { cam.dist = Math.max(0.2, cam.dist * (1 + e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });
addEventListener('touchstart', (e) => { dragging = true; lx = e.touches[0].clientX; ly = e.touches[0].clientY; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (!dragging) return;
  cam.yaw -= (e.touches[0].clientX - lx) * 0.005;
  cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + (e.touches[0].clientY - ly) * 0.005));
  lx = e.touches[0].clientX; ly = e.touches[0].clientY;
}, { passive: true });
addEventListener('touchend', () => dragging = false);

// fps counter
let frames = 0, lastFps = performance.now();
setInterval(() => { const now = performance.now(); document.getElementById('hud-fps').innerHTML = 'fps: <b>' + Math.round(frames * 1000 / (now - lastFps)) + '</b>'; frames = 0; lastFps = now; }, 1000);

// ── boot ──
(async () => {
  try {
    await initGPU();
    requestAnimationFrame(frame);
  } catch (e) {
    document.getElementById('drop-note').textContent = '✗ ' + e.message;
  }
})();

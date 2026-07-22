/* tsl-preview.js — Phase 1 of the TSL cathedral (Approach B).
 * Builds a self-contained WebGPU preview panel for a Forge shader node graph.
 * Uses the vendored r168 WebGPU build as a separate renderer universe so it
 * cannot collide with the main WebGL Forge renderer.
 */

const WGPU_URL = '/vendor/three168/three.webgpu.min.js';

let WGPU = null;   // lazy-loaded namespace

async function loadWGPU() {
  if (WGPU) return WGPU;
  WGPU = await import(WGPU_URL);
  return WGPU;
}

function byName(nodes) {
  const m = new Map();
  for (const n of nodes) m.set(n.name, n);
  return m;
}

function connectionsTo(conns, toNode, toSocket) {
  return (conns || []).filter(c =>
    (c.to_node || c.to) === toNode && (c.to_socket || c.to_socket) === toSocket
  );
}

// Resolve a socket value by recursively walking the graph.
function resolve(ctx, nodeName, socketName) {
  const key = nodeName + ':' + socketName;
  if (ctx.cache.has(key)) return ctx.cache.get(key);

  const node = ctx.byName.get(nodeName);
  if (!node) return ctx.WGPU.color(1, 0, 1); // missing node = magenta

  const type = String(node.type || '');

  // Is this socket fed by a connection?
  const incoming = connectionsTo(ctx.conns, nodeName, socketName);
  if (incoming.length) {
    const c = incoming[0];
    const val = resolve(ctx, c.from_node || c.from, c.from_socket || c.from_socket);
    ctx.cache.set(key, val);
    return val;
  }

  // Otherwise emit from the node itself.
  const W = ctx.WGPU;
  let val;

  switch (type) {
    case 'RGB': {
      const col = Array.isArray(node.color) ? node.color : [0.8, 0.8, 0.8];
      val = W.color(col[0] ?? 0, col[1] ?? 0, col[2] ?? 0);
      break;
    }
    case 'VALUE':
      val = W.float(node.value == null ? 0 : node.value);
      break;
    case 'MATH': {
      const a = resolveSocketOrDefault(ctx, node, 'Value', 0);
      const b = resolveSocketOrDefault(ctx, node, 'Value_001', 1);
      const op = String(node.operation || 'ADD').toUpperCase();
      if (op === 'ADD') val = W.add(a, b);
      else if (op === 'SUBTRACT') val = W.sub(a, b);
      else if (op === 'MULTIPLY') val = W.mul(a, b);
      else if (op === 'DIVIDE') val = W.div(a, b);
      else if (op === 'SINE') val = W.sin(a);
      else if (op === 'COSINE') val = W.cos(a);
      else val = W.add(a, b);
      break;
    }
    case 'MIX_RGB':
    case 'MIX': {
      const a = resolveSocketOrDefault(ctx, node, 'Color1', [0, 0, 0]);
      const b = resolveSocketOrDefault(ctx, node, 'Color2', [1, 1, 1]);
      const fac = resolveSocketOrDefault(ctx, node, 'Fac', 0.5);
      val = W.mix(a, b, W.float(fac));
      break;
    }
    case 'TEX_NOISE': {
      const scale = node.inputs && node.inputs.Scale != null ? node.inputs.Scale : 5;
      const uv = W.uv();
      val = W.noise(uv.mul(W.float(scale)));
      break;
    }
    case 'TEX_IMAGE': {
      // placeholder: hot pink with a stripe so we know the node fired
      val = W.color(1, 0.2, 0.6);
      break;
    }
    case 'BSDF_PRINCIPLED': {
      const base = resolveSocketOrDefault(ctx, node, 'Base Color', [0.8, 0.8, 0.8]);
      val = base;
      break;
    }
    case 'OUTPUT_MATERIAL': {
      const surface = resolveSocketOrDefault(ctx, node, 'Surface', [0.8, 0.8, 0.8]);
      val = surface;
      break;
    }
    default:
      val = W.color(0.2, 0.8, 1); // unhandled node = cyan
  }

  ctx.cache.set(key, val);
  return val;
}

function resolveSocketOrDefault(ctx, node, socketName, defaultValue) {
  const incoming = connectionsTo(ctx.conns, node.name, socketName);
  if (incoming.length) {
    const c = incoming[0];
    return resolve(ctx, c.from_node || c.from, c.from_socket || c.from_socket);
  }
  // Try to read a literal input value from the node.
  if (node.inputs && node.inputs[socketName] != null) {
    const v = node.inputs[socketName];
    if (Array.isArray(v)) return ctx.WGPU.color(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
    return ctx.WGPU.float(v);
  }
  if (socketName === 'Base Color' && node.color) {
    const c = node.color;
    return ctx.WGPU.color(c[0] ?? 0, c[1] ?? 0, c[2] ?? 0);
  }
  if (Array.isArray(defaultValue)) return ctx.WGPU.color(defaultValue[0], defaultValue[1], defaultValue[2]);
  return ctx.WGPU.float(defaultValue);
}

function nodesToTSL(W, mat) {
  const nodes = mat.nodes || [];
  const conns = mat.connections || [];
  const ctx = { WGPU: W, byName: byName(nodes), conns, cache: new Map() };

  // Find the material output node; fall back to the last node.
  const output = nodes.find(n => String(n.type || '') === 'OUTPUT_MATERIAL') || nodes[nodes.length - 1];
  if (!output) return null;

  const colorNode = resolve(ctx, output.name, 'Surface');
  return { colorNode };
}

function createPanel(title) {
  let p = document.getElementById('tsl-preview-panel');
  if (!p) {
    p = document.createElement('div');
    p.id = 'tsl-preview-panel';
    p.style.cssText = 'position:fixed;right:18px;top:80px;z-index:50;width:360px;height:320px;background:rgba(9,11,18,.98);border:1px solid #3fb950;border-radius:12px;box-shadow:0 16px 50px rgba(0,0,0,.6);display:flex;flex-direction:column;overflow:hidden;font:12px system-ui;color:#c9d1d9';
    document.body.appendChild(p);
  }
  p.innerHTML = '<div style="padding:8px 12px;border-bottom:1px solid #1f3d2a;display:flex;justify-content:space-between;align-items:center;background:#0d1f14"><span style="font-weight:700;color:#7ee787">⚡ TSL Preview</span><span id="tsl-close" style="cursor:pointer;color:#8b949e">✕</span></div>'
    + '<div id="tsl-wrap" style="flex:1;position:relative"><canvas id="tsl-canvas" style="width:100%;height:100%;display:block"></canvas><div id="tsl-info" style="position:absolute;left:8px;bottom:8px;font-size:10px;color:#6e7681;pointer-events:none"></div></div>';
  p.style.display = 'flex';
  p.querySelector('#tsl-close').onclick = () => { p.style.display = 'none'; };
  return p;
}

export async function openTSLPreview(mat) {
  if (!mat || !mat.nodes || !mat.nodes.length) {
    alert('no node graph to preview');
    return;
  }

  const panel = createPanel();
  const info = panel.querySelector('#tsl-info');
  info.textContent = 'loading WebGPU…';

  try {
    const W = await loadWGPU();
    const canvas = panel.querySelector('#tsl-canvas');

    const renderer = new W.WebGPURenderer({ canvas, antialias: true });
    await renderer.init();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);

    const scene = new W.Scene();
    scene.background = new W.Color(0x0a0a12);

    const camera = new W.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
    camera.position.set(0, 0, 3);

    const light = new W.PointLight(0xffffff, 30);
    light.position.set(3, 4, 5);
    scene.add(light);
    scene.add(new W.AmbientLight(0x404040, 2));

    const compiled = nodesToTSL(W, mat);
    if (!compiled) { info.textContent = 'could not compile graph'; return; }

    const material = new W.MeshPhysicalNodeMaterial({ colorNode: compiled.colorNode });
    const geometry = new W.SphereGeometry(1, 64, 48);
    const mesh = new W.Mesh(geometry, material);
    scene.add(mesh);

    info.textContent = 'backend: ' + (renderer.backend ? renderer.backend.name || renderer.backend.constructor.name : 'unknown');

    let running = true;
    const stop = () => { running = false; };
    panel._tslStop = stop;

    function frame() {
      if (!running) return;
      mesh.rotation.y += 0.005;
      mesh.rotation.x += 0.002;
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    frame();
  } catch (e) {
    console.error(e);
    info.textContent = 'WebGPU error: ' + (e.message || e);
  }
}

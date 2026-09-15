'use strict';
/* gpucheck.js — GPU capability probe. Auto-detects WebGPU (navigator.gpu + a real adapter) and the
 * WebGL tier (renderer string, software/swiftshader flag, WebGL2, max texture), then recommends a
 * backend. Pure detection — mounts no UI. Usable as window.GPUCheck in the r128 scapes AND imported
 * by the forge (three@0.168 ESM).
 *
 *   const info = await GPUCheck.probe();
 *   // { webgpu:{available,vendor,architecture,features[]}, webgl:{version,webgl2,renderer,software,maxTexture},
 *   //   recommend:'webgpu'|'webgl'|'none', at }
 *   GPUCheck.badge(info)  // -> a short human string, e.g. "⚡ WebGPU (apple)" or "WebGL2 · SwiftShader"
 */
(function (root) {
  async function probeWebGPU() {
    if (typeof navigator === 'undefined' || !('gpu' in navigator) || !navigator.gpu) return { available: false, reason: 'no navigator.gpu' };
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return { available: false, reason: 'no adapter' };
      let info = {};
      try { info = adapter.info || (adapter.requestAdapterInfo ? await adapter.requestAdapterInfo() : {}); } catch (e) {}
      return {
        available: true,
        vendor: info.vendor || '', architecture: info.architecture || '', description: info.description || '',
        features: (adapter.features ? Array.from(adapter.features) : []).slice(0, 24),
        maxTextureDimension2D: adapter.limits && adapter.limits.maxTextureDimension2D,
      };
    } catch (e) { return { available: false, reason: String((e && e.message) || e) }; }
  }
  function probeWebGL() {
    if (typeof document === 'undefined') return { available: false, reason: 'no document' };
    try {
      const c = document.createElement('canvas');
      const gl2 = c.getContext('webgl2');
      const gl = gl2 || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return { available: false, reason: 'no webgl context' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : (gl.getParameter(gl.RENDERER) || '');
      const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : (gl.getParameter(gl.VENDOR) || '');
      const software = /swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(String(renderer));
      return { available: true, version: gl.getParameter(gl.VERSION), webgl2: !!gl2, renderer: String(renderer), vendor: String(vendor), software, maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
    } catch (e) { return { available: false, reason: String((e && e.message) || e) }; }
  }
  async function probe() {
    const webgpu = await probeWebGPU();
    const webgl = probeWebGL();
    let recommend = 'webgl';
    if (webgpu.available) recommend = 'webgpu';
    else if (!webgl.available) recommend = 'none';
    return { webgpu, webgl, recommend };
  }
  function badge(info) {
    if (!info) return '—';
    if (info.webgpu && info.webgpu.available) return '⚡ WebGPU' + (info.webgpu.vendor ? ' (' + info.webgpu.vendor + ')' : '');
    if (info.webgl && info.webgl.available) return (info.webgl.webgl2 ? 'WebGL2' : 'WebGL') + (info.webgl.software ? ' · software' : (info.webgl.renderer ? ' · ' + String(info.webgl.renderer).slice(0, 28) : ''));
    return 'no GPU';
  }
  root.GPUCheck = { probe, probeWebGPU, probeWebGL, badge };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.GPUCheck;
})(typeof window !== 'undefined' ? window : globalThis);

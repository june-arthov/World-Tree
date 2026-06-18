// ═══ D5: GAUSSIAN COMPUTE SHADER — WGSL WebGPU splat renderer ═══
// Replaces canvas2D fallback with real GPU compute shader
// Toggleable: WebGPU overlay on top of WebGL scene
// Triforce lattice nodes rendered as colored Gaussian splats

(function() {
  'use strict';

  var GaussianCompute = {
    _device: null, _ctx: null, _canvas: null,
    _pipeline: null, _bindGroup: null, _nodeBuffer: null,
    _active: false, _ready: false, _nodeCount: 100,

    // WGSL compute shader — renders Gaussian splats from node data
    _shaderCode: `
      struct Node { pos: vec3<f32>, color: vec3<f32>, opacity: f32, spread: f32, awareness: f32 };
      struct Uniforms { viewProj: mat4x4<f32>, resolution: vec2<f32>, numNodes: u32 };

      @group(0) @binding(0) var<uniform> u: Uniforms;
      @group(0) @binding(1) var<storage, read> nodes: array<Node>;
      @group(0) @binding(2) var output: texture_storage_2d<rgba16float, write>;

      @compute @workgroup_size(8,8,1)
      fn main(@builtin(global_invocation_id) id: vec3<u32>) {
        let px = vec2<f32>(id.xy);
        if (px.x >= u.resolution.x || px.y >= u.resolution.y) { return; }

        let uv = (px / u.resolution) * 2.0 - 1.0;
        var color = vec4<f32>(0.0, 0.0, 0.0, 0.0);

        for (var i = 0u; i < u.numNodes; i++) {
          let node = nodes[i];
          if (node.opacity < 0.01) { continue; }

          let proj = u.viewProj * vec4<f32>(node.pos, 1.0);
          if (proj.w <= 0.0) { continue; }
          let screenPos = proj.xy / proj.w;
          let dist = length(screenPos - uv);
          let sigma = node.spread * 0.05;
          let weight = exp(-0.5 * (dist * dist) / (sigma * sigma));
          let alpha = weight * node.opacity * node.awareness;
          color += vec4<f32>(node.color * alpha, alpha);
        }
        textureStore(output, vec2<i32>(id.xy), color);
      }
    `,

    init: async function() {
      if (!navigator.gpu) { console.log('[D5] WebGPU not available'); return false; }
      try {
        this._device = (await navigator.gpu.requestAdapter({powerPreference:'high-performance'})).requestDevice();
        this._device = await this._device;
        if (!this._device) return false;

        this._canvas = document.createElement('canvas');
        this._canvas.id = 'gaussian-canvas';
        this._canvas.width = window.innerWidth;
        this._canvas.height = window.innerHeight;
        this._canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;display:none;';
        document.body.insertBefore(this._canvas, document.body.firstChild);

        this._ctx = this._canvas.getContext('webgpu');
        var format = navigator.gpu.getPreferredCanvasFormat();
        this._ctx.configure({ device: this._device, format: format, alphaMode: 'premultiplied' });

        // Create shader module
        var shader = this._device.createShaderModule({ code: this._shaderCode });

        // Create bind group layout
        var bindGroupLayout = this._device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 2, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '2d' } },
          ]
        });

        this._pipeline = this._device.createComputePipeline({ layout: this._device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }), compute: { module: shader, entryPoint: 'main' } });
        this._ready = true;
        console.log('[D5] Gaussian compute shader ready');
        return true;
      } catch(e) { console.log('[D5] Init failed:', e.message); return false; }
    },

    activate: function() {
      if (!this._ready || this._active) return;
      this._active = true;
      if (this._canvas) this._canvas.style.display = 'block';
      this._renderLoop();
      if (window.TaskBar) window.TaskBar.done('Gaussian shader active');
    },

    deactivate: function() {
      this._active = false;
      if (this._canvas) this._canvas.style.display = 'none';
    },

    toggle: function() { if (this._active) this.deactivate(); else this.activate(); },
    isActive: function() { return this._active; },

    _renderLoop: function() {
      if (!this._active || !this._device || !this._pipeline) return;
      this._dispatchCompute();
      requestAnimationFrame(this._renderLoop.bind(this));
    },

    _dispatchCompute: function() {
      if (!this._device || !this._pipeline) return;

      // Build node data from Morton active nodes
      var nodes = [];
      if (window.MortonIndex) {
        var active = window.MortonIndex.getActiveNodes();
        if (active && active.length > 0) {
          active.slice(0, 500).forEach(function(n) {
            var pos = n._worldPos || [0,0,0];
            var awareness = n.userData ? (n.userData.awareness || 0) : 0;
            if (awareness < 0.01) return;
            nodes.push({
              pos: pos.slice ? [pos[0], pos[1], pos[2]] : [0,0,0],
              color: [0, 1, 1], opacity: Math.min(1, awareness * 0.8),
              spread: 0.05 + awareness * 0.1, awareness: awareness
            });
          });
        }
      }

      // Fallback: use bot positions
      if (nodes.length === 0 && typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o.userData && o.userData.awareness && o.userData.awareness > 0.01 && nodes.length < 200) {
            nodes.push({ pos: [o.position.x, o.position.y, o.position.z], color: [0.2, 0.9, 1], opacity: o.userData.awareness, spread: 0.08, awareness: o.userData.awareness });
          }
        });
      }

      if (nodes.length === 0) return;
      this._nodeCount = nodes.length;

      // Flatten node data
      var nodeData = new Float32Array(nodes.length * 9);
      nodes.forEach(function(n, i) { var o=i*9; nodeData[o]=n.pos[0];nodeData[o+1]=n.pos[1];nodeData[o+2]=n.pos[2];nodeData[o+3]=n.color[0];nodeData[o+4]=n.color[1];nodeData[o+5]=n.color[2];nodeData[o+6]=n.opacity;nodeData[o+7]=n.spread;nodeData[o+8]=n.awareness; });

      var nodeBuffer = this._device.createBuffer({ size: nodeData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, mappedAtCreation: true });
      new Float32Array(nodeBuffer.getMappedRange()).set(nodeData); nodeBuffer.unmap();

      // View-projection from builderCamera
      var proj = new Float32Array(16);
      if (typeof builderCamera !== 'undefined' && builderCamera && builderCamera.projectionMatrix && builderCamera.matrixWorldInverse) {
        var vp = builderCamera.projectionMatrix.clone().multiply(builderCamera.matrixWorldInverse);
        proj.set(vp.elements);
      } else {
        proj.set([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
      }

      var uniformData = new Float32Array(20);
      uniformData.set(proj, 0);
      uniformData[16] = this._canvas.width; uniformData[17] = this._canvas.height;
      uniformData[18] = nodes.length;
      var uniformBuffer = this._device.createBuffer({ size: uniformData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, mappedAtCreation: true });
      new Float32Array(uniformBuffer.getMappedRange()).set(uniformData); uniformBuffer.unmap();

      var texture = this._ctx.getCurrentTexture();
      var bindGroup = this._device.createBindGroup({
        layout: this._pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniformBuffer } },
          { binding: 1, resource: { buffer: nodeBuffer } },
          { binding: 2, resource: texture.createView() },
        ]
      });

      var encoder = this._device.createCommandEncoder();
      var pass = encoder.beginComputePass();
      pass.setPipeline(this._pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.dispatchWorkgroups(Math.ceil(this._canvas.width / 8), Math.ceil(this._canvas.height / 8), 1);
      pass.end();
      this._device.queue.submit([encoder.finish()]);
    }
  };

  // Init
  GaussianCompute.init().then(function(ok) {
    if (ok && window.TaskBar) window.TaskBar.done('D5: Gaussian shader ready');
  });

  window.GaussianCompute = GaussianCompute;
  console.log('[D5] Gaussian compute shader module loaded');
})();

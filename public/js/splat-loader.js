// ═══ DF-A2: SPLAT LOADER — .ply/.splat Gaussian splat import ═══
// Pattern adapted from aholo-viewer splat-loader.ts
// Loads 3DGS .ply files into Three.js Points with Gaussian attributes

(function() {
  'use strict';

  var SplatLoader = {
    // Parse standard 3DGS .ply file
    parsePLY: function(buffer, progressCb) {
      var text = new TextDecoder().decode(buffer);
      var lines = text.split('\n');

      // Parse header
      var header = { elements: {} };
      var currentElement = null;
      var vertexCount = 0;
      var vertexProperties = [];
      var headerEnd = 0;

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line === 'end_header') { headerEnd = i + 1; break; }
        if (line.startsWith('element vertex')) { vertexCount = parseInt(line.split(' ')[2]); currentElement = 'vertex'; }
        else if (line.startsWith('property') && currentElement === 'vertex') {
          var parts = line.split(' ');
          vertexProperties.push({ type: parts[1], name: parts[parts.length - 1] });
        }
      }

      if (vertexCount === 0) { console.log('[Splat] No vertices found'); return null; }

      // Parse vertex data
      var data = { count: vertexCount };
      var dataOffset = headerEnd;

      // Allocate Float32Arrays for standard 3DGS properties
      data.positions = new Float32Array(vertexCount * 3);
      data.colors = new Float32Array(vertexCount * 3);
      data.opacities = new Float32Array(vertexCount);
      data.scales = new Float32Array(vertexCount * 3);
      data.rotations = new Float32Array(vertexCount * 4);

      var hasSH = false;
      var fRestCount = 0;
      vertexProperties.forEach(function(p) {
        if (p.name === 'f_rest_0') { hasSH = true; fRestCount++; }
        if (p.name.startsWith('f_rest_')) fRestCount++;
      });
      if (hasSH) data.shCoeffs = new Float32Array(vertexCount * fRestCount);

      for (var v = 0; v < vertexCount; v++) {
        var line = lines[dataOffset + v];
        if (!line) continue;
        var vals = line.trim().split(/\s+/).map(parseFloat);
        var idx = 0;

        // Read properties in header order
        vertexProperties.forEach(function(prop) {
          if (prop.name === 'x') data.positions[v * 3] = vals[idx];
          else if (prop.name === 'y') data.positions[v * 3 + 1] = vals[idx];
          else if (prop.name === 'z') data.positions[v * 3 + 2] = vals[idx];
          else if (prop.name === 'red') data.colors[v * 3] = vals[idx] / 255;
          else if (prop.name === 'green') data.colors[v * 3 + 1] = vals[idx] / 255;
          else if (prop.name === 'blue') data.colors[v * 3 + 2] = vals[idx] / 255;
          else if (prop.name === 'opacity') {
            // Convert sigmoid to linear opacity
            data.opacities[v] = 1 / (1 + Math.exp(-vals[idx]));
          }
          else if (prop.name === 'scale_0') data.scales[v * 3] = Math.exp(vals[idx]);
          else if (prop.name === 'scale_1') data.scales[v * 3 + 1] = Math.exp(vals[idx]);
          else if (prop.name === 'scale_2') data.scales[v * 3 + 2] = Math.exp(vals[idx]);
          else if (prop.name === 'rot_0') data.rotations[v * 4] = vals[idx];
          else if (prop.name === 'rot_1') data.rotations[v * 4 + 1] = vals[idx];
          else if (prop.name === 'rot_2') data.rotations[v * 4 + 2] = vals[idx];
          else if (prop.name === 'rot_3') data.rotations[v * 4 + 3] = vals[idx];

          if (hasSH && prop.name.startsWith('f_rest_')) {
            var shIdx = parseInt(prop.name.split('_')[2]) || 0;
            data.shCoeffs[v * fRestCount + shIdx] = vals[idx];
          }
          idx++;
        });

        // Progress
        if (progressCb && v % 5000 === 0) progressCb(v / vertexCount);
      }

      console.log('[Splat] Loaded:', vertexCount, 'gaussians', hasSH ? '(with SH)' : '(no SH)');
      if (progressCb) progressCb(1.0);

      return data;
    },

    // Parse compressed .splat format (48 bytes/point)
    parseSplat: function(buffer, progressCb) {
      var bytesPerPoint = 48; // position(12) + scale(12) + color(4) + rotation(16) + opacity(4) = 48
      var count = buffer.byteLength / bytesPerPoint;
      if (count % 1 !== 0) {
        // Try 32-byte format (no rotation)
        bytesPerPoint = 32;
        count = buffer.byteLength / bytesPerPoint;
      }
      if (count % 1 !== 0) {
        console.log('[Splat] Unknown .splat format, byteLength:', buffer.byteLength);
        return null;
      }

      var view = new DataView(buffer);
      var data = {
        count: count,
        positions: new Float32Array(count * 3),
        scales: new Float32Array(count * 3),
        colors: new Float32Array(count * 3),
        opacities: new Float32Array(count),
        rotations: new Float32Array(count * 4)
      };

      for (var i = 0; i < count; i++) {
        var off = i * bytesPerPoint;

        // Position (float32 x3)
        data.positions[i*3] = view.getFloat32(off, true);
        data.positions[i*3+1] = view.getFloat32(off+4, true);
        data.positions[i*3+2] = view.getFloat32(off+8, true);

        // Scale (float32 x3)
        data.scales[i*3] = view.getFloat32(off+12, true);
        data.scales[i*3+1] = view.getFloat32(off+16, true);
        data.scales[i*3+2] = view.getFloat32(off+20, true);

        // Color (uint8 x4 RGBA)
        var r = view.getUint8(off+24), g = view.getUint8(off+25), b = view.getUint8(off+26), a = view.getUint8(off+27);
        data.colors[i*3] = r / 255;
        data.colors[i*3+1] = g / 255;
        data.colors[i*3+2] = b / 255;
        data.opacities[i] = a / 255;

        // Rotation (float32 x4) — only in 48-byte format
        if (bytesPerPoint >= 48) {
          data.rotations[i*4] = view.getFloat32(off+28, true);
          data.rotations[i*4+1] = view.getFloat32(off+32, true);
          data.rotations[i*4+2] = view.getFloat32(off+36, true);
          data.rotations[i*4+3] = view.getFloat32(off+40, true);
        }
      }

      console.log('[Splat] Loaded .splat:', count, 'points');
      if (progressCb) progressCb(1.0);
      return data;
    },

    // Create Three.js Points from splat data
    createPoints: function(data, maxPoints) {
      if (typeof THREE === 'undefined') { console.log('[Splat] THREE.js not loaded'); return null; }
      maxPoints = maxPoints || data.count;
      var count = Math.min(data.count, maxPoints);

      var positions = new Float32Array(count * 3);
      var colors = new Float32Array(count * 3);
      var sizes = new Float32Array(count);

      for (var i = 0; i < count; i++) {
        positions[i*3] = data.positions[i*3];
        positions[i*3+1] = data.positions[i*3+1];
        positions[i*3+2] = data.positions[i*3+2];
        colors[i*3] = data.colors[i*3];
        colors[i*3+1] = data.colors[i*3+1];
        colors[i*3+2] = data.colors[i*3+2];
        // Opacity → size (approximate)
        sizes[i] = data.opacities[i] * 0.1;
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

      var mat = new THREE.PointsMaterial({
        size: 0.05,
        vertexColors: true,
        blending: THREE.NormalBlending,
        depthWrite: true,
        transparent: true,
        opacity: 0.9,
        sizeAttenuation: true
      });

      var points = new THREE.Points(geo, mat);
      points.name = 'SplatCloud_' + count + 'pts';

      // Center the splat
      var box = new THREE.Box3().setFromBufferAttribute(geo.attributes.position);
      var center = box.getCenter(new THREE.Vector3());
      points.position.sub(center);

      console.log('[Splat] Created Points:', count, 'gaussians, centered');
      return points;
    },

    // Load from URL
    load: function(url, maxPoints, progressCb, doneCb) {
      var self = this;
      fetch(url).then(function(res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      }).then(function(buf) {
        var ext = url.split('.').pop().toLowerCase();
        var data = null;
        if (ext === 'ply') data = self.parsePLY(buf, progressCb);
        else if (ext === 'splat') data = self.parseSplat(buf, progressCb);
        else { console.log('[Splat] Unknown format:', ext); return; }

        if (data) {
          var points = self.createPoints(data, maxPoints);
          if (points && typeof builderScene !== 'undefined' && builderScene) builderScene.add(points);
          if (window.TaskBar) window.TaskBar.done('Splat: ' + data.count + ' points loaded');
          if (doneCb) doneCb(points, data);
        }
      }).catch(function(e) {
        console.log('[Splat] Load error:', e.message);
        if (window.TaskBar) window.TaskBar.error('Splat load failed');
      });
    }
  };

  // Integrate with upload tool
  window.SplatLoader = SplatLoader;

  setTimeout(function() {
    // Hook into upload: if a .ply/.splat is uploaded, load as splat
    if (window.UploadTool && window.UploadTool._onFileProcessed) {
      var orig = window.UploadTool._onFileProcessed;
      window.UploadTool._onFileProcessed = function(file) {
        var ext = (file.name || '').split('.').pop().toLowerCase();
        if (ext === 'ply' || ext === 'splat') {
          console.log('[Splat] Intercepted upload:', file.name);
          var reader = new FileReader();
          reader.onload = function(e) {
            var data = ext === 'ply' ? SplatLoader.parsePLY(e.target.result) : SplatLoader.parseSplat(e.target.result);
            if (data) SplatLoader.createPoints(data);
          };
          if (ext === 'ply') reader.readAsArrayBuffer(file);
          else {
            reader.readAsArrayBuffer(file);
          }
          return true; // Handled
        }
        if (orig) return orig(file);
      };
      console.log('[Splat] Upload hook active — .ply/.splat files auto-load as splats');
    }
  }, 5000);

  console.log('[Splat] Gaussian Splat Loader loaded — SplatLoader.parsePLY/parseSplat/createPoints/load');
})();

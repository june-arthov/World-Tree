// === Gaussian Splat Loader for World-Tree OS ===
// Parses .ply, .splat, .ksplat → THREE.Points point cloud
// Attaches to window.GaussianSplatLoader
(function() {
  "use strict";

  var _pointCloud = null;
  var _pointSize = 0.008;
  var _opacity = 1.0;

  function parsePLYText(header, binaryData) {
    var lines = header.split('\n');
    var vertexCount = 0;
    var hasColor = false;
    var props = [];

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line.startsWith('element vertex')) {
        vertexCount = parseInt(line.split(' ')[2]);
      }
      if (line.startsWith('property')) {
        var parts = line.split(' ');
        props.push({ name: parts[2], type: parts[1] });
        if (parts[2] === 'red' || parts[2] === 'r') hasColor = true;
      }
      if (line === 'end_header') break;
    }

    var dataView = new DataView(binaryData);
    var positions = new Float32Array(vertexCount * 3);
    var colors = hasColor ? new Float32Array(vertexCount * 3) : null;
    var offset = 0;
    var stride = 0;

    // Calculate stride
    for (var p = 0; p < props.length; p++) {
      var t = props[p].type;
      if (t === 'float' || t === 'float32') stride += 4;
      else if (t === 'uchar' || t === 'uint8') stride += 1;
      else if (t === 'int' || t === 'int32') stride += 4;
      else stride += 4;
    }

    for (var v = 0; v < vertexCount; v++) {
      var poff = 0;
      for (var p = 0; p < props.length; p++) {
        var prop = props[p];
        var t = prop.type;

        if (prop.name === 'x') positions[v * 3] = dataView.getFloat32(offset + poff, true);
        else if (prop.name === 'y') positions[v * 3 + 1] = dataView.getFloat32(offset + poff, true);
        else if (prop.name === 'z') positions[v * 3 + 2] = dataView.getFloat32(offset + poff, true);

        if (hasColor) {
          if (prop.name === 'red' || prop.name === 'r')
            colors[v * 3] = (t === 'uchar' ? dataView.getUint8(offset + poff) : dataView.getFloat32(offset + poff, true) * 255) / 255;
          else if (prop.name === 'green' || prop.name === 'g')
            colors[v * 3 + 1] = (t === 'uchar' ? dataView.getUint8(offset + poff) : dataView.getFloat32(offset + poff, true) * 255) / 255;
          else if (prop.name === 'blue' || prop.name === 'b')
            colors[v * 3 + 2] = (t === 'uchar' ? dataView.getUint8(offset + poff) : dataView.getFloat32(offset + poff, true) * 255) / 255;
        }

        if (t === 'float' || t === 'float32') poff += 4;
        else if (t === 'uchar' || t === 'uint8') poff += 1;
        else if (t === 'int' || t === 'int32') poff += 4;
        else poff += 4;
      }
      offset += stride;
    }

    return { positions: positions, colors: colors, vertexCount: vertexCount };
  }

  function parseSPLAT(buffer) {
    var count = buffer.byteLength / 32;
    var positions = new Float32Array(count * 3);
    var colors = new Float32Array(count * 3);
    var view = new DataView(buffer);

    for (var i = 0; i < count; i++) {
      var off = i * 32;
      positions[i * 3] = view.getFloat32(off, true);
      positions[i * 3 + 1] = view.getFloat32(off + 4, true);
      positions[i * 3 + 2] = view.getFloat32(off + 8, true);
      // RGBA colors at offset 12/16/20/24
      colors[i * 3] = view.getUint8(off + 12) / 255;
      colors[i * 3 + 1] = view.getUint8(off + 16) / 255;
      colors[i * 3 + 2] = view.getUint8(off + 20) / 255;
    }

    return { positions: positions, colors: colors, vertexCount: count };
  }

  function createPointCloud(data) {
    if (_pointCloud) {
      if (_pointCloud.parent) _pointCloud.parent.remove(_pointCloud);
      if (_pointCloud.geometry) _pointCloud.geometry.dispose();
      if (_pointCloud.material) _pointCloud.material.dispose();
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));

    var mat;
    if (data.colors) {
      geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
      mat = new THREE.PointsMaterial({
        size: _pointSize,
        vertexColors: true,
        transparent: true,
        opacity: _opacity,
        sizeAttenuation: true
      });
    } else {
      mat = new THREE.PointsMaterial({
        size: _pointSize,
        color: 0xffffff,
        transparent: true,
        opacity: _opacity
      });
    }

    _pointCloud = new THREE.Points(geo, mat);
    _pointCloud.name = 'gaussian-splat-cloud';

    // Auto-center
    geo.computeBoundingBox();
    if (geo.boundingBox) {
      var center = geo.boundingBox.getCenter(new THREE.Vector3());
      _pointCloud.position.sub(center);
    }

    return _pointCloud;
  }

  window.GaussianSplatLoader = {
    loadFromFile: function(file) {
      var self = this;
      return new Promise(function(resolve, reject) {
        var reader = new FileReader();
        reader.onload = function(e) {
          var buffer = e.target.result;
          var ext = file.name.split('.').pop().toLowerCase();

          try {
            var data;
            if (ext === 'ply') {
              var text = new TextDecoder().decode(buffer);
              var headerEnd = text.indexOf('end_header\n') + 11;
              var header = text.substring(0, headerEnd);
              var binaryPart = buffer.slice(headerEnd);
              data = parsePLYText(header, binaryPart);
            } else if (ext === 'splat' || ext === 'ksplat') {
              data = parseSPLAT(buffer);
            } else {
              reject(new Error('Unsupported format: .' + ext));
              return;
            }

            var pc = createPointCloud(data);
            resolve({ pointCloud: pc, count: data.vertexCount });
          } catch(err) {
            reject(err);
          }
        };
        reader.readAsArrayBuffer(file);
      });
    },

    loadFromURL: function(url) {
      var self = this;
      return fetch(url)
        .then(function(r) { return r.arrayBuffer(); })
        .then(function(buffer) {
          var ext = url.split('.').pop().toLowerCase().split('?')[0];
          var data;
          if (ext === 'ply') {
            var text = new TextDecoder().decode(buffer);
            var headerEnd = text.indexOf('end_header\n') + 11;
            var header = text.substring(0, headerEnd);
            data = parsePLYText(header, buffer.slice(headerEnd));
          } else {
            data = parseSPLAT(buffer);
          }
          var pc = createPointCloud(data);
          return { pointCloud: pc, count: data.vertexCount };
        });
    },

    getPointCloud: function() { return _pointCloud; },

    setPointSize: function(size) {
      _pointSize = size;
      if (_pointCloud && _pointCloud.material) _pointCloud.material.size = size;
    },

    setOpacity: function(opacity) {
      _opacity = Math.max(0, Math.min(1, opacity));
      if (_pointCloud && _pointCloud.material) _pointCloud.material.opacity = _opacity;
    },

    remove: function() {
      if (_pointCloud) {
        if (_pointCloud.parent) _pointCloud.parent.remove(_pointCloud);
        if (_pointCloud.geometry) _pointCloud.geometry.dispose();
        if (_pointCloud.material) _pointCloud.material.dispose();
        _pointCloud = null;
      }
    }
  };

  console.log('[GaussianSplatLoader] Ready. window.GaussianSplatLoader available.');
})();

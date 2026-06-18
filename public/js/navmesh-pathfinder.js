// ═══ X5: NAVMESH BAKER — walkable surface extraction from GLB geometry ═══
// Deployed: Ultrawork Rush, Phase X5

window.NavmeshBaker = {
  _grid: null,
  _resolution: 0.5,
  _bounds: null,
  _walkableTiles: new Set(),

  // ── BAKE FROM SCENE ──
  bake: function(scene, resolution) {
    resolution = resolution || 0.5;
    this._resolution = resolution;
    this._walkableTiles.clear();

    if (!scene) { console.warn('[X5] No scene for navmesh bake'); return null; }

    // Collect all meshes
    var meshes = [];
    scene.traverse(function(o) {
      if (o.isMesh && o.geometry) {
        // Only consider meshes tagged as walkable or with upward-facing geometry
        if ((o.userData && o.userData.walkable) || NavmeshBaker._isFloorCandidate(o)) {
          meshes.push(o);
        }
      }
    });

    if (meshes.length === 0) {
      console.warn('[X5] No walkable meshes found — checking all meshes');
      scene.traverse(function(o) {
        if (o.isMesh && o.geometry) meshes.push(o);
      });
    }

    // Compute world bounds
    var bounds = new THREE.Box3();
    meshes.forEach(function(m) {
      m.updateWorldMatrix(true, false);
      var geo = m.geometry;
      if (geo.boundingBox) {
        var bb = geo.boundingBox.clone().applyMatrix4(m.matrixWorld);
        bounds.expandByPoint(bb.min);
        bounds.expandByPoint(bb.max);
      }
    });

    this._bounds = bounds;
    var sizeX = bounds.max.x - bounds.min.x;
    var sizeZ = bounds.max.z - bounds.min.z;
    var cols = Math.ceil(sizeX / resolution) + 1;
    var rows = Math.ceil(sizeZ / resolution) + 1;

    // Create 2D grid
    this._grid = { cols: cols, rows: rows, tiles: new Uint8Array(cols * rows), originX: bounds.min.x, originZ: bounds.min.z };

    // Raycast down at each grid cell
    var raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(0, -1, 0);
    var origin = new THREE.Vector3();

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var wx = bounds.min.x + c * resolution + resolution / 2;
        var wz = bounds.min.z + r * resolution + resolution / 2;
        origin.set(wx, bounds.max.y + 1, wz);
        raycaster.set(origin, dir);
        var hits = raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          var hit = hits[0];
          var normal = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 1, 0);
          if (hit.object.matrixWorld) normal.applyQuaternion(hit.object.quaternion || new THREE.Quaternion());
          // Only walkable if surface faces mostly upward
          if (normal.y > 0.5) {
            var idx = r * cols + c;
            this._grid.tiles[idx] = 1;
            this._walkableTiles.add(r + ',' + c);
          }
        }
      }
    }

    console.log('[X5] Navmesh baked: ' + cols + 'x' + rows + ' grid, ' + this._walkableTiles.size + ' walkable tiles');
    return this._grid;
  },

  // ── CHECK IF POSITION IS WALKABLE ──
  isWalkable: function(x, z) {
    if (!this._grid) return true; // no navmesh = everything walkable
    var c = Math.floor((x - this._grid.originX) / this._resolution);
    var r = Math.floor((z - this._grid.originZ) / this._resolution);
    if (c < 0 || c >= this._grid.cols || r < 0 || r >= this._grid.rows) return false;
    return this._grid.tiles[r * this._grid.cols + c] === 1;
  },

  // ── GET NEAREST WALKABLE TILE ──
  getNearestWalkable: function(x, z) {
    if (!this._grid || this.isWalkable(x, z)) return { x: x, z: z };
    var bestDist = Infinity, bestPos = { x: x, z: z };
    var c0 = Math.floor((x - this._grid.originX) / this._resolution);
    var r0 = Math.floor((z - this._grid.originZ) / this._resolution);
    for (var dr = -10; dr <= 10; dr++) {
      for (var dc = -10; dc <= 10; dc++) {
        var r = r0 + dr, c = c0 + dc;
        if (c >= 0 && c < this._grid.cols && r >= 0 && r < this._grid.rows) {
          if (this._grid.tiles[r * this._grid.cols + c] === 1) {
            var wx = this._grid.originX + (c + 0.5) * this._resolution;
            var wz = this._grid.originZ + (r + 0.5) * this._resolution;
            var dist = (wx - x) * (wx - x) + (wz - z) * (wz - z);
            if (dist < bestDist) { bestDist = dist; bestPos = { x: wx, z: wz }; }
          }
        }
      }
    }
    return bestPos;
  },

  _isFloorCandidate: function(obj) {
    if (!obj.geometry) return false;
    // Meshes with large horizontal extent and near y=0 are likely floors
    var geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    var bb = geo.boundingBox;
    var sizeX = bb.max.x - bb.min.x;
    var sizeZ = bb.max.z - bb.min.z;
    var sizeY = bb.max.y - bb.min.y;
    return sizeX > 1 && sizeZ > 1 && sizeY < 1;
  }
};

console.log('[X5] NavmeshBaker module loaded');


// ═══ X5b: A* PATHFINDER ═══
window.Pathfinder = {
  _grid: null,
  _resolution: 0.5,

  // ── FIND PATH ──
  findPath: function(startX, startZ, endX, endZ) {
    var grid = window.NavmeshBaker._grid;
    if (!grid) { console.warn('[X5] No navmesh — returning direct path'); return [{x:endX, z:endZ}]; }
    this._grid = grid;
    this._resolution = window.NavmeshBaker._resolution;

    var start = this._worldToGrid(startX, startZ);
    var end = this._worldToGrid(endX, endZ);
    
    if (!this._inBounds(start.c, start.r) || !this._inBounds(end.c, end.r)) {
      return [{x: endX, z: endZ}];
    }

    // A* search
    var openSet = [{c:start.c, r:start.r, g:0, f:this._heuristic(start.c, start.r, end.c, end.r), parent:null}];
    var closedSet = new Set();
    var key = function(c,r) { return c + ',' + r; };

    var maxIter = 2000, iter = 0;
    while (openSet.length > 0 && iter < maxIter) {
      iter++;
      // Find lowest f
      var bestIdx = 0;
      for (var i = 1; i < openSet.length; i++) {
        if (openSet[i].f < openSet[bestIdx].f) bestIdx = i;
      }
      var current = openSet.splice(bestIdx, 1)[0];
      var ck = key(current.c, current.r);

      if (current.c === end.c && current.r === end.r) {
        // Reconstruct path
        var path = [];
        var node = current;
        while (node) {
          path.unshift(this._gridToWorld(node.c, node.r));
          node = node.parent;
        }
        return this._smoothPath(path);
      }

      if (closedSet.has(ck)) continue;
      closedSet.add(ck);

      // Neighbors (4-directional)
      var neighbors = [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,-1],[1,1]];
      for (var n = 0; n < neighbors.length; n++) {
        var nc = current.c + neighbors[n][0];
        var nr = current.r + neighbors[n][1];
        var nk = key(nc, nr);
        if (!this._inBounds(nc, nr) || closedSet.has(nk)) continue;
        if (grid.tiles[nr * grid.cols + nc] !== 1) continue;
        var moveCost = (neighbors[n][0] !== 0 && neighbors[n][1] !== 0) ? 1.414 : 1;
        var g = current.g + moveCost;
        var h = this._heuristic(nc, nr, end.c, end.r);
        openSet.push({c:nc, r:nr, g:g, f:g+h, parent:current});
      }
    }

    // No path found — direct line with nearest walkable end
    var nearEnd = window.NavmeshBaker.getNearestWalkable(endX, endZ);
    return [nearEnd];
  },

  _heuristic: function(c1, r1, c2, r2) {
    return Math.sqrt((c2 - c1) * (c2 - c1) + (r2 - r1) * (r2 - r1));
  },

  _worldToGrid: function(x, z) {
    var c = Math.floor((x - this._grid.originX) / this._resolution);
    var r = Math.floor((z - this._grid.originZ) / this._resolution);
    return {c: c, r: r};
  },

  _gridToWorld: function(c, r) {
    return {
      x: this._grid.originX + (c + 0.5) * this._resolution,
      z: this._grid.originZ + (r + 0.5) * this._resolution
    };
  },

  _inBounds: function(c, r) {
    return c >= 0 && c < this._grid.cols && r >= 0 && r < this._grid.rows;
  },

  _smoothPath: function(path) {
    if (path.length <= 2) return path;
    // Simple line-of-sight smoothing
    var smoothed = [path[0]];
    for (var i = 1; i < path.length - 1; i++) {
      // Keep every other waypoint for smoother turns
      if (i % 2 === 0) smoothed.push(path[i]);
    }
    smoothed.push(path[path.length - 1]);
    return smoothed;
  }
};

console.log('[X5] Pathfinder module loaded');

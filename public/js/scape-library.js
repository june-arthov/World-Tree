// ═══ A5+A6: MYSCAPE LIBRARY + NURSERY REGISTRATION ═══
// A5: LOCKSS export, PDF storage, Z-Library integration
// A6: Auto-register scapes in Dreamball graph

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  A5: MYSCAPE LIBRARY
  // ═══════════════════════════════════════════
  var Library = {
    _items: [],
    _lockssPeers: [],

    init: function() {
      try { this._items = JSON.parse(localStorage.getItem('scape-library') || '[]'); } catch(e) { this._items = []; }
    },

    add: function(item) {
      item.id = 'lib-' + Date.now();
      item.added = new Date().toISOString();
      this._items.push(item);
      if (this._items.length > 200) this._items.shift();
      this.save();
      console.log('[A5] Library: added', item.name || item.title);
    },

    remove: function(id) {
      this._items = this._items.filter(function(i) { return i.id !== id; });
      this.save();
    },

    save: function() {
      try { localStorage.setItem('scape-library', JSON.stringify(this._items)); } catch(e) {}
    },

    exportLOCKSS: function() {
      var manifest = {
        format: 'scapes-library-v1',
        exportedAt: new Date().toISOString(),
        items: this._items,
        lockssPolicy: 'CC-BY-SA-4.0 — Many copies keep knowledge alive',
        origin: 'Bali Wishing Tree Node'
      };
      var blob = new Blob([JSON.stringify(manifest, null, 2)], {type:'application/json'});
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'scapes-library-' + Date.now() + '.lockss.json';
      a.click();
      setTimeout(function(){URL.revokeObjectURL(url);},100);
      if (window.TaskBar) window.TaskBar.done('Library exported: ' + this._items.length + ' items (LOCKSS)');
    },

    uploadPDF: function(cb) {
      var input = document.createElement('input');
      input.type = 'file'; input.accept = '.pdf';
      input.onchange = function() {
        var file = input.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function(e) {
          var item = {
            type: 'pdf', name: file.name, size: file.size,
            data: e.target.result, added: new Date().toISOString()
          };
          Library.add(item);
          if (cb) cb(item);
        };
        reader.readAsDataURL(file);
      };
      input.click();
    },

    getItems: function() { return this._items; }
  };

  // ═══════════════════════════════════════════
  //  A6: NURSERY REGISTRATION
  // ═══════════════════════════════════════════
  var NurseryRegistry = {
    _nodes: {},
    _edges: [],
    _nurseryUrl: location.protocol === 'https:' ? '' : 'http://localhost:3141',

    init: function() {
      // Auto-register sovrians-box as a Dreamball node
      this.register('dreamball/scapes/sovrians-box', {
        name: 'sovrians-box',
        title: 'Sovrian Threshold — First Scape',
        origin: { location: 'Bali, Indonesia', coordinates: {lat:-8.4095,lng:115.1889} },
        tier: 'L2 Growing',
        sploominosity: 0.94,
        agents: ['percy','drxr','alethia','watcher'],
        modules: 38,
        exportFormat: 'scape-v1'
      });

      // Register scape edges
      this.addEdge('dreamball/scapes/sovrians-box', 'dreamball/percy', 'hosts', 0.95);
      this.addEdge('dreamball/scapes/sovrians-box', 'dreamball/drxr', 'hosts', 0.95);
      this.addEdge('dreamball/scapes/sovrians-box', 'dreamball/alethia', 'torch-lit', 0.92);
      this.addEdge('dreamball/scapes/sovrians-box', 'dreamball/world-tree', 'node-of', 1.0);
      this.addEdge('dreamball/scapes/sovrians-box', 'dreamball/wishing-tree', 'rooted-at', 0.99);

      console.log('[A6] Nursery: sovrians-box registered with 5 edges');
    },

    register: function(nodeId, data) {
      this._nodes[nodeId] = Object.assign({ id: nodeId, registered: new Date().toISOString() }, data);
      try { localStorage.setItem('scape-nursery-nodes', JSON.stringify(this._nodes)); } catch(e) {}
    },

    addEdge: function(from, to, type, weight) {
      this._edges.push({ from: from, to: to, type: type || 'connected', weight: weight || 0.5 });
      try { localStorage.setItem('scape-nursery-edges', JSON.stringify(this._edges)); } catch(e) {}
    },

    pushToOracle: function() {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', this._nurseryUrl + '/api/dreamball/register', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.timeout = 3000;
        xhr.send(JSON.stringify({nodes:this._nodes, edges:this._edges, origin:'sovrians-box-auto'}));
        xhr.onload = function() {
          if (xhr.status === 200) console.log('[A6] Nursery Oracle synced');
        };
        xhr.onerror = function() { console.log('[A6] Nursery Oracle offline — nodes saved locally'); };
      } catch(e) {}
    },

    getGraph: function() {
      return { nodes: this._nodes, edges: this._edges };
    }
  };

  // ═══════════════════════════════════════════
  //  LIBRARY PANEL BUTTON
  // ═══════════════════════════════════════════
  function addLibraryButton() {
    if (document.getElementById('library-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'library-btn';
    btn.textContent = '📚 Library';
    btn.style.cssText = 
      'position:fixed;top:90px;right:95px;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleLibraryPanel;
    document.body.appendChild(btn);
  }

  function toggleLibraryPanel() {
    var existing = document.getElementById('library-panel');
    if (existing) { existing.remove(); return; }

    var items = Library.getItems();
    var panel = document.createElement('div');
    panel.id = 'library-panel';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:450px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:12px;' +
      'padding:16px;z-index:99995;font-family:monospace;overflow-y:auto;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    var html = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="color:#7170ff;font-size:14px;font-weight:600;">📚 Scape Library (' + items.length + ')</span>' +
      '<button onclick="document.getElementById(\'library-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>' +
      '<div style="display:flex;gap:6px;margin-bottom:10px;">' +
      '<button onclick="window._libAddPDF()" style="background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:8px;font-family:monospace;">📄 Add PDF</button>' +
      '<button onclick="window.Library.exportLOCKSS()" style="background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:8px;font-family:monospace;">🔒 LOCKSS Export</button>' +
      '</div>';

    if (items.length === 0) {
      html += '<div style="color:#555;text-align:center;padding:20px;">Library empty. Add PDFs or export LOCKSS backups.</div>';
    } else {
      items.slice().reverse().forEach(function(item) {
        var icon = item.type === 'pdf' ? '📄' : '📁';
        html += '<div style="padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.02);display:flex;align-items:center;gap:8px;font-size:9px;">' +
          '<span>' + icon + '</span><span style="color:#ccc;">' + (item.name || item.title || 'Item') + '</span>' +
          '<span style="color:#555;font-size:7px;margin-left:auto;">' + (item.size ? (item.size/1024).toFixed(0)+'KB' : '') + '</span>' +
          '</div>';
      });
    }

    panel.innerHTML = html;
    document.body.appendChild(panel);
    panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
  }

  window._libAddPDF = function() { Library.uploadPDF(); };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  Library.init();
  NurseryRegistry.init();
  // Try to push to Oracle
  setTimeout(function() { NurseryRegistry.pushToOracle(); }, 5000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addLibraryButton, 4500); });
  } else {
    setTimeout(addLibraryButton, 3500);
  }

  window.Library = Library;
  window.NurseryRegistry = NurseryRegistry;
  console.log('[A5+A6] Library + Nursery loaded');
})();

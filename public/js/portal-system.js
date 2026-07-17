// ═══ PORTAL SYSTEM — 3D portal rings + transitions ═══
// Provides PortalSystem.create(), PortalSystem.transition(), PortalSystem.toggle()
// Used by cross-world-bots, bot-autonomy, scape-classification, door-garden

(function() {
  'use strict';
  var _portals = [];
  var _portalGroup = null;

  function createPortal(data) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return null;
    if (!_portalGroup) { _portalGroup = new THREE.Group(); _portalGroup.name = '__portal_system__'; builderScene.add(_portalGroup); }
    
    var ringGeo = new THREE.TorusGeometry(1.0, 0.08, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({ color: data.color || '#7170ff', emissive: data.color || '#7170ff', emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.9 });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(data.x || 0, data.y || 1.5, data.z || 0);
    
    if (data.label) {
      var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=64;
      var ctx = canvas.getContext('2d'); ctx.fillStyle = data.color || '#7170ff'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText(data.label, 128, 36);
      var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false }));
      sprite.scale.set(2, 0.5, 1); sprite.position.y = 1.5; ring.add(sprite);
    }
    
    ring.userData = { isFederationPortal: true, targetScape: data.target, color: data.color, label: data.label };
    _portalGroup.add(ring); _portals.push({ mesh:ring, data:data });
    return ring;
  }

  function transition(targetRoom) {
    if (!targetRoom) return;
    if (targetRoom === 'dingdong' || targetRoom.indexOf('dingdong') >= 0) {
      window.open('https://dreamballz.com/dingdong/ballroom', '_blank');
      return;
    }
    var hash = targetRoom.replace('#','').replace('room/','');
    window.location.hash = 'room/' + hash;
  }

  function removeAll() {
    _portals.forEach(function(p) { if (p.mesh && p.mesh.parent) p.mesh.parent.remove(p.mesh); });
    _portals = [];
    if (_portalGroup && _portalGroup.parent) _portalGroup.parent.remove(_portalGroup);
    _portalGroup = null;
  }

  function spawnDefaults() {
    var slug = window._roomSlug || window.location.hash.replace('#','').replace('room/','');
    var configs = {
      'sovrians-box-room': [{ x:8,y:1.5,z:0,target:'devroom',color:'#3fb950',label:'Dev Room'},{ x:-8,y:1.5,z:0,target:'dingdong',color:'#ff66cc',label:'DingDong'}],
      'devroom': [{ x:0,y:1.5,z:-5,target:'sovrians-box-room',color:'#7170ff',label:'Sovrian Box'},{ x:5,y:1.5,z:0,target:'dingdong',color:'#ff66cc',label:'DingDong'}],
      'my-awsome-room': [{ x:0,y:1.5,z:5,target:'sovrians-box-room',color:'#7170ff',label:'Sovrian Box'},{ x:-5,y:1.5,z:0,target:'dingdong',color:'#ff66cc',label:'DingDong'}],
    };
    var cfg = configs[slug];
    if (cfg) cfg.forEach(function(d) { createPortal(d); });
    if (slug && !cfg) createPortal({ x:0,y:1.5,z:-8,target:'dingdong',color:'#ff66cc',label:'DingDong'});
  }

  window.PortalSystem = { create:createPortal, transition:transition, removeAll:removeAll, toggle:function(){_portals.length?removeAll():spawnDefaults();}, spawn:spawnDefaults, getPortals:function(){return _portals;} };

  var iv = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene) { clearInterval(iv); setTimeout(spawnDefaults, 2000); }
  }, 500);
})();

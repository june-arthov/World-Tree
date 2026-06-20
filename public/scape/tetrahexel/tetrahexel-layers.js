// ═══ DR XR LAYER FIX — z-index architecture for Tetrahexel ═══
(function() {
  // Layer constants
  var L = {
    CANVAS: 0,
    STATUS: 10,
    PANEL_UPLOAD: 20,
    PANEL_CAMERA: 21,
    HUDL_BAR: 30,
    HUDL_DROPDOWN: 40,
    MINI_DISPLAY: 50,
    TAU_CONTROLS: 60,
    LOADING: 80,
    SPEECH: 100,
    MODAL: 200,
    OVERLAY: 999,
  };

  // Apply all layers
  function fixLayers() {
    // Canvas
    var c = document.querySelector('canvas'); if(c)c.style.zIndex=L.CANVAS;
    
    // Upload panel
    var up = document.getElementById('upload-panel'); if(up)up.style.zIndex=L.PANEL_UPLOAD;
    
    // Camera panel
    var cp = document.getElementById('controls-panel'); if(cp)cp.style.zIndex=L.PANEL_CAMERA;
    
    // HUDL bar
    var hb = document.getElementById('tetrahexel-hudl'); if(hb)hb.style.zIndex=L.HUDL_BAR;
    
    // HUDL dropdown
    var hd = document.getElementById('hudl-content'); if(hd)hd.style.zIndex=L.HUDL_DROPDOWN;
    
    // Mini display
    var md = document.getElementById('mini-dreamfield'); if(md)md.style.zIndex=L.MINI_DISPLAY;
    
    // Tau controls
    var tc = document.getElementById('tau-controls'); if(tc)tc.style.zIndex=L.TAU_CONTROLS;
    
    // Loading bar
    var lb = document.getElementById('loading-bar'); if(lb)lb.style.zIndex=L.LOADING;
    
    // Status bar
    var sb = document.getElementById('status-bar'); if(sb)sb.style.zIndex=L.STATUS;
    
    // Properties modal
    var tp = document.getElementById('tetra-props'); if(tp)tp.style.zIndex=L.MODAL;
    
    // Drop zone needs pointer events
    var dz = document.getElementById('drop-zone'); if(dz)dz.style.pointerEvents='auto';

    console.log('[⚙️ Dr XR] Layer fix applied — ' + Object.keys(L).length + ' layers defined');
  }

  // Run on load and periodically
  fixLayers();
  setInterval(fixLayers, 3000);

  // Also ensure panels don't overlap each other
  function fixPanelPositions() {
    var upload = document.getElementById('upload-panel');
    var camera = document.getElementById('controls-panel');
    if (upload && camera) {
      // Ensure they're not overlapping
      var ur = upload.getBoundingClientRect();
      var cr = camera.getBoundingClientRect();
      if (ur.right > cr.left && ur.left < cr.right) {
        // Overlap detected — push camera panel right
        camera.style.right = '16px';
        camera.style.left = 'auto';
      }
    }
  }
  setInterval(fixPanelPositions, 5000);

  window.DRXR_LAYERS = L;
})();

// layer-stack.js — the layer STACK: per-layer hide + opacity slider + blend mode.
//
// The full form of the layer abstraction (rnd/LIVING-EARTH-RESEARCH.md #3): a compositor-style panel
// for the earth's data layers. Each layer (✦ fleet, 🌱 wishes, 🌍 events, 🟢 presence) gets a hide
// toggle, an opacity slider, and a blend mode (normal / screen / multiply / lighten / overlay /
// color-dodge) — the same mental model as a photo editor, applied to a live planet.
(function (root) {
  'use strict';

  var LAYERS = [
    { id: 'fleet',    g: '✦',  l: 'fleet' },
    { id: 'wish',     g: '🌱', l: 'wishes' },
    { id: 'event',    g: '🌍', l: 'events' },
    { id: 'places',   g: '📍', l: 'places' },
    { id: 'presence', g: '🟢', l: 'presence' },
    { id: 'weather',  g: '🌦', l: 'weather' },
    { id: 'camera',   g: '📷', l: 'camera' },
  ];
  var BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];

  function mount(opts) {
    var panel = document.createElement('div');
    panel.id = 'layer-stack';
    panel.style.cssText = 'position:fixed;top:44px;right:10px;z-index:2147483400;background:rgba(5,7,12,.85);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:8px;width:184px;font-family:monospace;';

    var header = document.createElement('div');
    header.style.cssText = 'color:#d4af37;font-size:9px;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;cursor:pointer;';
    header.textContent = '✧ layers';
    panel.appendChild(header);

    var body = document.createElement('div');
    panel.appendChild(body);

    LAYERS.forEach(function (L) {
      var row = document.createElement('div');
      row.style.cssText = 'margin-bottom:8px;';
      var top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;gap:6px;';
      var eye = document.createElement('button');
      eye.textContent = '👁';
      eye.style.cssText = 'background:none;border:none;cursor:pointer;font-size:11px;padding:0;';
      var hl = document.createElement('button');
      hl.textContent = '☆';
      hl.title = 'highlight layer';
      hl.style.cssText = 'background:none;border:none;cursor:pointer;font-size:11px;padding:0;color:#5a6a7a;';
      var name = document.createElement('span');
      name.textContent = L.g + ' ' + L.l;
      name.style.cssText = 'color:#c8ccd0;font-size:10px;flex:1;';
      top.appendChild(eye); top.appendChild(hl); top.appendChild(name);
      row.appendChild(top);

      var slider = document.createElement('input');
      slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.value = '100';
      slider.style.cssText = 'width:100%;margin-top:3px;accent-color:#d4af37;';
      slider.title = 'opacity';
      row.appendChild(slider);

      var sel = document.createElement('select');
      sel.style.cssText = 'width:100%;margin-top:3px;background:#0c0f16;border:1px solid rgba(255,255,255,.08);color:#c8ccd0;font-size:9px;font-family:monospace;border-radius:4px;';
      BLENDS.forEach(function (b) { var o = document.createElement('option'); o.value = b; o.textContent = b; sel.appendChild(o); });
      row.appendChild(sel);

      var visible = true;
      eye.addEventListener('click', function () {
        visible = !visible;
        eye.textContent = visible ? '👁' : '—';
        row.style.opacity = visible ? '1' : '.4';
        if (root.__spatialMarkers && root.__spatialMarkers.setLayerVisible) root.__spatialMarkers.setLayerVisible(L.id, visible);
      });
      hl.addEventListener('click', function () {
        var on = hl.dataset.on !== '1';
        hl.dataset.on = on ? '1' : '0';
        hl.style.color = on ? '#d4af37' : '#5a6a7a';
        hl.textContent = on ? '★' : '☆';
        if (root.__spatialMarkers && root.__spatialMarkers.highlightLayer) root.__spatialMarkers.highlightLayer(L.id, on);
      });
      slider.addEventListener('input', function () {
        if (root.__spatialMarkers && root.__spatialMarkers.setLayerOpacity) root.__spatialMarkers.setLayerOpacity(L.id, Number(slider.value) / 100);
      });
      sel.addEventListener('change', function () {
        if (root.__spatialMarkers && root.__spatialMarkers.setLayerBlend) root.__spatialMarkers.setLayerBlend(L.id, sel.value);
      });

      body.appendChild(row);
    });

    var collapsed = false;
    header.addEventListener('click', function () {
      collapsed = !collapsed;
      body.style.display = collapsed ? 'none' : 'block';
    });

    document.body.appendChild(panel);
    return panel;
  }

  root.LayerStack = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  var _tries = 0;
  (function boot() {
    if (root.__spatialMarkers) { if (!root.__layerStack) root.__layerStack = mount({}); }
    else if (++_tries < 300) setTimeout(boot, 500);
  })();
})(typeof window !== 'undefined' ? window : globalThis);

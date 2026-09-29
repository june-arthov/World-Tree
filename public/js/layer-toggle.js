// layer-toggle.js — the layer chips: fleet / wishes / events / presence, each toggleable.
//
// The #3 adoption from the living-Earth research (rnd/LIVING-EARTH-RESEARCH.md): the field's data is
// now NAMED as layers instead of one flat marker list. This draws four corner chips — ✦ fleet,
// 🌱 wishes, 🌍 events, 🟢 presence — and toggles each layer's visibility through the spatial-marker
// overlay. A planet you can read one layer at a time.
(function (root) {
  'use strict';

  var LAYERS = [
    { id: 'fleet',    g: '✦',  l: 'fleet' },
    { id: 'wish',     g: '🌱', l: 'wishes' },
    { id: 'event',    g: '🌍', l: 'events' },
    { id: 'presence', g: '🟢', l: 'presence' },
  ];

  function mount(opts) {
    var bar = document.createElement('div');
    bar.id = 'layer-toggle';
    bar.style.cssText = 'position:fixed;top:44px;right:10px;z-index:2147483400;display:flex;flex-direction:column;gap:4px;';
    LAYERS.forEach(function (L) {
      var chip = document.createElement('button');
      chip.textContent = L.g + ' ' + L.l;
      chip.dataset.layer = L.id;
      chip.dataset.on = '1';
      chip.style.cssText = 'background:rgba(5,7,12,.7);border:1px solid rgba(212,175,55,.4);color:#d4af37;padding:4px 9px;border-radius:12px;font-size:9px;font-family:monospace;cursor:pointer;';
      chip.addEventListener('click', function () {
        var on = chip.dataset.on !== '1';
        chip.dataset.on = on ? '1' : '0';
        chip.style.opacity = on ? '1' : '.35';
        if (root.__spatialMarkers && root.__spatialMarkers.setLayerVisible) root.__spatialMarkers.setLayerVisible(L.id, on);
      });
      bar.appendChild(chip);
    });
    document.body.appendChild(bar);
    return bar;
  }

  root.LayerToggle = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount };

  var _tries = 0;
  (function boot() {
    if (root.__spatialMarkers) { if (!root.__layerToggle) root.__layerToggle = mount({}); }
    else if (++_tries < 300) setTimeout(boot, 500);
  })();
})(typeof window !== 'undefined' ? window : globalThis);

/* barehands-wire.js — the one-tag scape-side wiring for Barehands Ph5.
 *
 * A scape that mounts Handkit already reads the GestureBus (Ph3) and its HandIndicators
 * read it too (Ph4). This file is the missing last inch: mount the barehands adapter so
 * webcam gestures (same-window CustomEvents, or cross-frame postMessage from the /barehands/
 * iframe) actually flow into that bus.
 *
 *   <script src="/farmforge/lib/gesture-bus.js"></script>
 *   <script src="/farmforge/lib/barehands-adapter.js"></script>
 *   <script src="/farmforge/lib/barehands-wire.js"></script>
 *   <script>BarehandsWire.wire();</script>           // mounts the adapter onto GestureBus
 *
 *   <iframe src="/barehands/?mode=overlay" allow="camera" id="barehands-overlay"></iframe>
 *   (add the iframe yourself — pointer/UX policy is the scape's call; see rnd/BAREHANDS-X10-PLAN.md)
 *
 * BarehandsWire.wire(opts) -> adapter | null. opts.host = a window-like object (defaults to
 * the real window) so the mount is testable headlessly.
 */
(function (root) {
  'use strict';

  function wire(opts) {
    opts = opts || {};
    var bus = opts.bus || root.GestureBus;
    var Adapter = opts.adapter || root.BarehandsAdapter;
    if (!bus || !Adapter || typeof Adapter.mount !== 'function') return null;
    return Adapter.mount(bus);
  }

  var API = { wire: wire };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.BarehandsWire = API;
})(typeof window !== 'undefined' ? window : globalThis);

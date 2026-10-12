/* field-pilot-seat.js — 🪑 X4b: THE SEATED PILOT — camera anchored to the AUTHORED seat
 *
 * Before: boardXela() GUESSED an anchor (first node matching /cockpit|bridge/i, else origin
 * +1.2) — the exact failure class the shell-reader was built to end ("a guessed seat puts
 * the pilot inside the hull").
 *
 * Now: XELA carries the authored rig (SEAT_P [1.4,4.2,-18] · EYES_P · FACE_P — commit
 * 2b34fef9). This module makes XelaBoard PREFER the rig:
 *   1. ship.traverse → find the object whose name matches SEAT_P (the loader turns the
 *      empty into an Object3D with the authored translation),
 *   2. anchor = that node's LOCAL position + EYES offset (seat→eye gap authored too),
 *   3. facing: FACE_P - thrust direction drives the initial look (nose -Z confirmed),
 *   4. fallback chain: SEAT_P → /api/assets/shell rig (live fetch) → the old guess
 *      (never silent: toast announces WHICH authority is carrying the pilot).
 *
 * Wire: window.__pilotSeat = { resolve(ship), greet() } — dreamfield1-xela.js's
 * boardXela() calls __pilotSeat.resolve FIRST if present (additive: the file's own
 * fallback remains for pages without this module).
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var PS = { seatName: /seat_p/i, eyesName: /eyes_p/i, faceName: /face_p/i, lastSource: null };

  function findLocal(ship, rx) {
    var found = null;
    ship.traverse(function (o) { if (!found && rx.test(o.name || '')) found = o; });
    return found;
  }

  /* resolve the seat anchor in the SHIP'S LOCAL frame (what aboardTick wants):
   * the rig empties load as children with their authored translation preserved by the
   * glTF loader (empty nodes = Object3D, translation → position). We take the node's
   * LOCAL-to-ship position (not world): the ship may be anywhere; the seat rides HER. */
  function resolve(ship) {
    if (!ship) return null;
    var seat = findLocal(ship, PS.seatName);
    if (!seat) return null;
    var eyes = findLocal(ship, PS.eyesName);
    var face = findLocal(ship, PS.faceName);
    // local position of the seat relative to the SHIP root:
    var anchor = seat.getWorldPosition(new window.THREE.Vector3());
    ship.worldToLocal(anchor);
    // eye offset (authored gap when both exist — else the spec's 0.75 seated-human basis)
    var eyeGap = null;
    if (eyes) {
      var ep = eyes.getWorldPosition(new window.THREE.Vector3());
      ship.worldToLocal(ep);
      eyeGap = +(ep.y - anchor.y).toFixed(3);
      anchor.copy(ep);   // the camera goes where the EYES are — that's what eyes mean
    } else anchor.y += 0.75;
    // facing vector (authored when FACE_P exists: face - seat points forward)
    var facing = null;
    if (face) {
      var fp = face.getWorldPosition(new window.THREE.Vector3());
      ship.worldToLocal(fp);
      facing = fp.clone().sub(anchor).normalize();
    }
    PS.lastSource = eyes && face ? 'authored-rig(SEAT_P+EYES_P+FACE_P)' : eyes ? 'authored-rig(SEAT_P+EYES_P)' : 'authored-rig(SEAT_P)';
    return { anchor: anchor, eyeGap: eyeGap, facing: facing, source: PS.lastSource };
  }

  function greet() {
    try {
      if (root.toast) root.toast('🪑 pilot seat: ' + (PS.lastSource || 'unresolved') + ' — the rig carries you');
    } catch (e) {}
  }

  root.__pilotSeat = { resolve: resolve, greet: greet, VERSION: 1 };
  if (typeof module !== 'undefined' && module.exports) module.exports = PS;
})(typeof window !== 'undefined' ? window : this);
/* handtest.js — the universal VR-hand R&D measure (plan 15 SL2). Reads an XR session's
 * inputSources and reports CAPABILITIES (controller vs hand-tracking, joint count, buttons/
 * axes, handedness, profiles) so every hand upgrade — GLB hands -> finger-tracking -> IK
 * (agent-drxr-avatar-rig backlog) — has a measured baseline instead of vibes. scapecheck
 * calls this on VR entry for a richer hand-report; pure helpers are node-tested.
 *   HandTest.capabilities(inputSources) -> {controllers, handTracking, left, right, sources}
 *   HandTest.summary(caps) -> one human line
 */
(function (root) {
  'use strict';
  function handJoints(hand){
    if (!hand) return 0;
    if (typeof hand.size === 'number') return hand.size;        // XRHand (Map-like)
    try { var n = 0; hand.forEach(function(){ n++; }); return n; } catch(e){ return 0; }
  }
  function capabilities(sources){
    var out = { controllers: 0, handTracking: false, left: null, right: null, sources: [] };
    (sources || []).forEach(function(s){
      var mode = s.hand ? 'hand' : (s.gamepad ? 'controller' : 'gaze');
      var info = {
        handedness: s.handedness || 'none', mode: mode,
        joints: mode === 'hand' ? handJoints(s.hand) : 0,
        buttons: s.gamepad ? (s.gamepad.buttons ? s.gamepad.buttons.length : 0) : 0,
        axes: s.gamepad ? (s.gamepad.axes ? s.gamepad.axes.length : 0) : 0,
        profiles: s.profiles || []
      };
      out.sources.push(info);
      if (mode === 'controller') out.controllers++;
      if (mode === 'hand') out.handTracking = true;
      if (s.handedness === 'left') out.left = info;
      if (s.handedness === 'right') out.right = info;
    });
    return out;
  }
  function side(info){
    if (!info) return '✗';
    if (info.mode === 'hand') return 'hand(' + info.joints + 'j)';
    if (info.mode === 'controller') return 'ctrl(' + info.buttons + 'b/' + info.axes + 'a)';
    return info.mode;
  }
  function summary(caps){
    if (!caps || !caps.sources.length) return '🖐 no XR input';
    var icon = caps.handTracking ? '🖐' : '🎮';
    return icon + ' L:' + side(caps.left) + ' R:' + side(caps.right) + (caps.handTracking ? ' · finger-tracking' : ' · controllers');
  }

  var API = { capabilities: capabilities, summary: summary, handJoints: handJoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HandTest = API;

  // self-test (node): `node handtest.js`
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var hands = capabilities([{ handedness:'left', hand:{ size:25 } }, { handedness:'right', hand:{ size:25 } }]);
    assert.ok(hands.handTracking && hands.left.joints === 25 && hands.right.joints === 25, 'hand-tracking 25 joints');
    assert.strictEqual(hands.controllers, 0);
    var ctrl = capabilities([{ handedness:'left', gamepad:{ buttons:[1,2,3,4,5], axes:[0,0,0,0] } }, { handedness:'right', gamepad:{ buttons:[1,2,3,4,5], axes:[0,0,0,0] } }]);
    assert.ok(!ctrl.handTracking && ctrl.controllers === 2 && ctrl.left.buttons === 5 && ctrl.left.axes === 4, 'controllers 5b/4a');
    assert.strictEqual(capabilities([]).sources.length, 0);
    assert.match(summary(hands), /finger-tracking/);
    assert.match(summary(ctrl), /controllers/);
    assert.match(summary(capabilities([])), /no XR input/);
    console.log('handtest self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);

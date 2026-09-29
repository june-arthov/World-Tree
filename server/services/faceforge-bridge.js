// ═══════════════════════════════════════════════════════════════════════════
// faceforge-bridge.js — relays ESP32 device state ↔ FaceForge browser composer
//
// The ESP32 connects to the World-Tree WS and joins room "faceforge-device".
// FaceForge (browser) connects to the same WS and joins room "faceforge-ui".
// This bridge service:
//   1. Watches compass telemetry (already feeds spatial-bridge)
//   2. Broadcasts device state to the faceforge-ui room (so FaceForge sees live data)
//   3. Relays layout/KIDU pushes from FaceForge → the ESP32 (via the faceforge-device room)
//   4. Exposes HTTP endpoints for FaceForge's direct-connect fallback
//
// The ESP32 firmware should:
//   - POST /api/compass/telemetry (heading, IMU, audio, emotion, stage, needs)
//   - Join WS room "faceforge-device" and listen for { type: "kidu-push", payload }
//   - Send { type: "device-state", state: {...} } over WS for real-time updates
//
// FaceForge browser should:
//   - Connect to the main WS (wss://dreamballz.com/)
//   - Join room "faceforge-ui"
//   - Receive { type: "device-state", state, device } messages
//   - Send { type: "kidu-push", payload, target } to push layouts to the device
//
// ═══════════════════════════════════════════════════════════════════════════

const http = require('http');

module.exports = function(app, opts) {
  const broadcastToRoom = opts.broadcastToRoom || function() {};
  const spatialBridge = opts.spatialBridge || null;
  const wss = opts.wss || null;

  // ── Track ESP32 device state (latest from compass telemetry + WS) ──
  let deviceState = {
    online: false,
    firmware: null,
    emotion: 'neutral',
    stage: 'SPARK',
    level: 0,
    needs: [0, 0, 0, 0, 0], // H, E, M, W, B
    audio: null,            // { db, zcr, class }
    imu: null,              // { yaw, pitch, roll, valid }
    self: { wifi_up: false },
    peers: [],
    lastUpdate: 0
  };

  // ── Called when compass telemetry arrives (hooked from compass.js) ──
  function updateDeviceState(deviceId, telemetry) {
    deviceState.online = true;
    deviceState.lastUpdate = Date.now();

    if (telemetry.heading != null) {
      deviceState.imu = {
        yaw: telemetry.heading || 0,
        pitch: telemetry.pitch || 0,
        roll: telemetry.roll || 0,
        valid: true
      };
    }
    if (telemetry.emotion) deviceState.emotion = telemetry.emotion;
    if (telemetry.stage) deviceState.stage = telemetry.stage;
    if (telemetry.needs) deviceState.needs = telemetry.needs;
    if (telemetry.audio) deviceState.audio = telemetry.audio;
    if (telemetry.firmware) deviceState.firmware = telemetry.firmware;
    if (telemetry.self) deviceState.self = telemetry.self;
    if (telemetry.peers) deviceState.peers = telemetry.peers;
    deviceState.self.wifi_up = true; // it sent telemetry over WiFi

    // Broadcast to FaceForge UI room
    broadcastToRoom('faceforge-ui', {
      type: 'device-state',
      state: deviceState,
      device: { online: true, id: deviceId }
    });
  }

  // ── HTTP API for FaceForge direct-connect fallback ──

  // GET /api/faceforge/state — current device state (FaceForge polls this)
  app.get('/api/faceforge/state', function(req, res) {
    // Check freshness (5s window)
    const fresh = Date.now() - deviceState.lastUpdate < 5000;
    res.json({
      ...deviceState,
      imu: deviceState.imu || { valid: false },
      online: deviceState.online && fresh
    });
  });

  // GET /api/faceforge/version — bridge version + device firmware
  app.get('/api/faceforge/version', function(req, res) {
    res.json({
      ok: true,
      bridge: '2.0.0',
      device: {
        online: deviceState.online,
        firmware: deviceState.firmware || 'unknown'
      },
      latest: deviceState.firmware || 'unknown'
    });
  });

  // POST /api/faceforge/push — FaceForge sends a layout/KIDU to push to the device
  app.post('/api/faceforge/push', function(req, res) {
    const body = req.body || {};
    // Broadcast to the ESP32's WS room (the device listens on "faceforge-device")
    broadcastToRoom('faceforge-device', {
      type: 'kidu-push',
      payload: body.payload || body.data || null,
      kiduType: body.type || 'rgb565',
      width: body.width || 128,
      height: body.height || 128,
      fps: body.fps || 15,
      target: body.target || 'device',
      ts: Date.now()
    });
    res.json({ ok: true, sent: true });
  });

  // POST /api/faceforge/connect — FaceForge can repoint to a direct device IP
  // (stores the IP so the server can proxy if needed)
  let deviceDirectHost = null;
  app.post('/api/faceforge/connect', function(req, res) {
    const body = req.body || {};
    if (body.host) {
      deviceDirectHost = body.host;
      console.log('[faceforge-bridge] device direct host set:', body.host);
    }
    res.json({ ok: true, host: deviceDirectHost });
  });

  // POST /api/faceforge/device-state — ESP32 can push state directly over HTTP
  // (alternative to WS, for when the device can't maintain a persistent WS)
  app.post('/api/faceforge/device-state', function(req, res) {
    const body = req.body || {};
    const deviceId = req.headers['x-device-id'] || body.device_id || 'unknown';
    updateDeviceState(deviceId, body);
    res.json({ ok: true });
  });

  // GET /api/faceforge/constellation — the spatial tensor (delegates to spatial-bridge)
  app.get('/api/faceforge/constellation', function(req, res) {
    if (spatialBridge) {
      const tensor = spatialBridge.computeTensor();
      const locked = spatialBridge.checkLock();
      res.json({
        tensor,
        locked,
        deviceState: {
          online: deviceState.online,
          imu: deviceState.imu,
          heading: deviceState.imu ? deviceState.imu.yaw : null
        }
      });
    } else {
      res.json({ error: 'spatial-bridge not available' });
    }
  });

  // ── WS hook: relay device-state messages from ESP32 to FaceForge UI room ──
  // This is called from ws/handler.js when a message arrives in the faceforge-device room
  function handleWSMessage(ws, data, slug) {
    if (slug === 'faceforge-device' && data.type === 'device-state') {
      updateDeviceState(ws._id || 'esp32', data.state || {});
    }
    // FaceForge UI sends kidu-push → relay to device room
    if (slug === 'faceforge-ui' && data.type === 'kidu-push') {
      broadcastToRoom('faceforge-device', data, ws);
    }
    // Also relay device-state from device room to UI room
    if (slug === 'faceforge-device' && data.type === 'device-state') {
      broadcastToRoom('faceforge-ui', {
        type: 'device-state',
        state: data.state,
        device: { online: true, id: ws._id }
      }, ws);
    }
  }

  // ── Freshness check: mark device offline if no update in 10s ──
  setInterval(function() {
    if (deviceState.online && Date.now() - deviceState.lastUpdate > 10000) {
      deviceState.online = false;
      deviceState.imu = deviceState.imu ? { ...deviceState.imu, valid: false } : null;
      broadcastToRoom('faceforge-ui', {
        type: 'device-state',
        state: deviceState,
        device: { online: false }
      });
    }
  }, 5000);

  console.log('[faceforge-bridge] device relay ready — rooms: faceforge-device, faceforge-ui');
  return { updateDeviceState, handleWSMessage, getDeviceState: () => deviceState };
};
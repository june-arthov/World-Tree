# 📱🧭 MOBILE GYRO LOOK — phases

Owner ask (master, 2026-07-19): on phone / iPad, auto-detect the device and let you **look about
with the gyroscope** (tilt/turn the phone → the camera looks that way), with an option to disable.
"x10 the mobile look UX in auto-detection." Ties into the forge auto-UX coordinator (forge-autoux.js).

## The one hard constraint
**iOS (Safari/iPadOS 13+) requires a user gesture + `DeviceOrientationEvent.requestPermission()`**
before any `deviceorientation` events fire. So *fully silent* auto-connect is impossible on iOS.
Honest design: **auto-DETECT** mobile → show a one-tap **🧭 Look** toggle (the tap satisfies the
permission gesture) → remember the choice so it's one-tap-once, not every visit. Android/secure
contexts also need a gesture but no prompt. Desktop: hidden entirely.

## Reuse (don't reinvent)
The main app (`public/js/app.js` `_attachMobileGyro`) already has the proven quaternion math:
`euler.set(beta, alpha, -gamma, 'YXZ')` → `camera.quaternion.setFromEuler(euler)` →
`× q0 (-90° X)` → `× q1 (-screenOrientation around Z)`. Extract it into one shared lib so every
surface (forge, scapes, worlds) uses the same battle-tested formula.

## Phases

- **P1 — enable/disable + iOS permission + persist (SHIP FIRST).**
  Lib `farmforge/lib/gyro-look.js`: `mount({getCamera, onEnable, onDisable, persistKey})` →
  `{ available, isOn, enable, disable, toggle, recenter }`. `available` = has DeviceOrientation
  (+ coarse pointer). `enable()` requests iOS permission on the calling gesture, attaches the
  `deviceorientation` handler (proven math), drives the camera; `disable()` detaches. Choice
  persisted in localStorage. Forge wires a 🧭 toggle FAB (auto-UX docks it on mobile); ON disables
  OrbitControls (gyro owns look), OFF restores orbit. Default OFF. **← this doc's implementation.**

- **P2 — recenter / calibrate.** A "↺ recenter" so whichever way you're physically facing becomes
  "forward" (capture an alpha yaw-offset applied to q1). One-tap; also on orientationchange.

- **P3 — blend with touch-drag + smoothing.** Let a touch-drag nudge the yaw on top of gyro
  (for turning past your shoulder without spinning your body), and low-pass the raw signal to kill
  jitter (EMA on the quaternion, slerp). Dead-zone tiny tilts.

- **P4 — locomotion + VR handoff.** Optional "walk where you look" thrust (reuse app.js gaze-thrust
  pattern) in walkable scapes; and auto-disable gyro-look when a WebXR session starts (the headset
  owns head pose) — re-enable on session end. Forge already hooks renderer.xr sessionstart/end.

- **P5 — the x10 options panel.** A small mobile-look settings group (auto-UX): sensitivity slider,
  invert-Y, gyro vs touch-only vs both, recenter button, remembered per-device. Surfaced only when
  `available`. This is the "x10 UX options in auto-detection" ask, once P1–P3 are proven on a phone.

## Guardrails
- Reuse the app.js math; one lib, many surfaces. Arrange-only, try/caught, kill-switch.
- Default OFF (never hijack look without consent); persist the user's choice.
- Never fight WebXR — gyro yields to the headset.
- Scope: `server/**` + `public/**` only. Verify: lib self-test + headless (available/toggle/handler
  attach + a synthetic deviceorientation event moves the camera). Real phone tilt = OWED eyes.

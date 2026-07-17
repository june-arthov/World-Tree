# SignalScroll Console — build schematic (for Mark's hands)

> The console inside the secret backroom of the SignalScroll Library, as a **physical
> object** to build from drawings/renderings. Digital twin = the `/egg?map=signalscroll-scape`
> walkable console. Physical layer = Mark Lee + Captain Duke. (R&D — not a spec; a seed.)

## Form (archaform language)
A circular **Builder Ring** around a central transparent **Dream Ball / scroll core**.
"Entered from relationship, not command" — no single front. Sphere + ring + sockets.

## Layout (mirrors the digital console)
- **Center:** the scroll core (suspended sphere / e-ink or LED orb) — the active SignalScroll.
- **Top crown (mode tabs):** UVs · CTRLs · Forms · Audio · **SignalCode**.
- **Left stack:** wallet · inventory · media upload · source vault · prompt pack.
- **Right stack:** persona / avatar · rank · access badge.
- **Bottom strip:** mic · camera · audio · screen-share (capture rail).

## Internal organs (Bridge Positioning Kit — "the heart with ports")
power board · battery · bus board · storage · microcontroller/compute · secure element ·
antenna · IMU (magnetometer/accel/gyro) · optional GPS/UWB · capacitors · heat sink ·
**Arc Sockets** ("hinky doodahs": magnetic / pogo-pin / twist-lock — every socket a contract).

## Materials path (prototype → field)
1. 3D-print resin shell (hand-feel, scale, socket placement).
2. Plated shell (conductive coat / electroplate — weight, durability, RF experiments).
3. Composite protective layer (gasket, impact edge, viewing window — "cell wall").
4. Internal organs (battery, bus, storage, screen/LED, antenna, sensors, haptics).
5. Field-ready: handheld, rechargeable, dockable, offline-capable, syncs when connected.

## How drawings flow in
Upload sketches/renders at **dreamballz.com/upload/** → they land in `game-workspace/assets/`
→ pinned into the SignalScroll scape (`signalscroll/build-scape.js` IMAGES[]) so they float
beside the console in VR, and live where Mark can pull them for the physical build.

## Boundaries
Physical fabrication, the `web/` stack, and Identikey = Mark + Duke. Sifu's hands stay in
`server/**`+`public/**`+docs. Guardrails: no biometrics, no token-first. See `rnd/SIGNALSCROLL.md`.

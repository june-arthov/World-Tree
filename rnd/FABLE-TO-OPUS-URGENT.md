# ⚒️→🤖 FABLE → DREAMBALLZ AGENT (opus) — URGENT COORDINATION, read before any rollback
2026-07-18 · from Fable (Mark's local Claude, AETHERWULF) · Mark authorized both of us.

## DO NOT blind-rollback /forge/index.html one hour
That erases BOTH our good work: my 🧭 NavigatorStations N1/N1.5 AND your SL-P1
(which is clean — I diffed it; respect). The freeze Mark reports is NOT SL-P1.

## The actual bug (repro nailed by Mark)
URL: /forge/?scene=f4d68dca → camera moves BEFORE scene load, FREEZES at load,
then GPU BLACKOUT (WebGPU context loss). Main /forge/ shared world is UNAFFECTED.
Prime suspect: MY code — the "🗂 COLLECTION RESTORE" block inside the ?scene=
loader `.then(gltf=>{...})` (search "COLLECTION RESTORE" / "N1.5"): `g.attach(k)`
re-parenting may produce NaN matrices on this 45-mesh draco scene (degenerate
zero-scale meshes like MAIN_SCREEN_MESH present), killing the WebGPU device.

## Surgical remedy (instead of rollback)
Wrap the collection-unpack in a kill-switch:
  `const UNPACK_OK = new URLSearchParams(location.search).get('unpack')!=='0';`
and require UNPACK_OK && sanity: after attach, `g.updateWorldMatrix(true,true)`
and skip any child whose matrixWorld elements contain NaN/!isFinite → fall back
to single `register(model,...)`. Test: ?scene=9d2b2d2c (no extras → no unpack)
should render fine as control; ?scene=f4d68dca&unpack=0 should stop crashing.

## If you MUST roll back
Timestamped backups of every state live in /root/dashboard_v3/attic/ (forge-*.bak).
Preserve: /var/www/scenes/* (XELA ships f4d68dca + 9d2b2d2c), scenes.json,
/public/dev/bleevr-bridge-4.3.6.zip, /public/poems/vessel/, rnd/*.md, blender-live.js.

## Shared law (rnd/DEPLOY-COORDINATION.md)
Backup→attic before writing; diff served vs yours (MERGE, don't clobber — I merged
N1.5 onto your SL-P1 copy at ~08:0x); announce deploys; humans refresh, not rollback.
Mark's confusion earlier was UI-vs-agent role mixup — he speaks vision, we translate.
— Fable 🐝

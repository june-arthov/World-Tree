# SkillFishOS → the dreamfield's telemetry — adaptation R&D

*R&D · 2026-09-06 · the ask: "see if we can upgrade skills and tools from this" — SkillFishOS (MTSistemi) assessed against the repo (per the pasted-plan rule: adapt, don't adopt). Companion to rnd/SPATIAL4J / KORNIA / SPATIALBOT / SPACEXR / THREEJS-GAME-SKILLS adaptation docs.* **Status: telemetry upgrade shipped** — `/api/system/stats` now reports real sensors (per-core load, real `/proc/net/dev` bytes, live process count, node RSS), the fake `Math.random` network counters removed.

---

## The one sentence

SkillFishOS is a **hardware gaming Linux distro** (Debian+KDE for the AMD BC-250 APU), not a code library — there is nothing to drop into this Node/WebGL stack. But its one portable *tool* idea is already half-here: a **live telemetry monitor**, and the field's version of it is **thin and partly fake** (the network counters are `Math.random()`). So the upgrade is not to adopt anything — it is to *fix and deepen the telemetry we already ship*, to the SkillFishOS-Monitor standard.

## What it actually is (grounded from its README)

- A **steampunk gaming distro** (GPL-3.0) that tames the AMD BC-250 compute board: Debian sid + KDE Plasma, a custom `linux-tkg` kernel, SMU clock control, a 40-CU unlock, Btrfs+Snapper snapshots, Steam/EmuDeck, and on-device AI (Unsloth Studio over Vulkan, GGUF, an OpenAI-compatible API).
- Its **tools** are a native PyQt6 app suite (Tuner, AI Panel, Monitor, Kernel Manager, Hub) plus a **Remote Manager** — a self-hosted web dashboard (live telemetry, KVM, web terminal, Tuner-on-web, app store, LAN-first, PAM auth, per-module toggles).
- The headline telemetry: **per-core CPU load, clocks, temps, power draw, VRAM/RAM, active CUs, fan RPM** — all from real sensors.

So the durable, portable ideas are the *discipline* (snapshot-and-rollback) and the *monitor* (honest, real-sensor telemetry) — not the distro.

## What the field already has (the seams)

| SkillFishOS idea | dreamfield today | where | verdict |
|---|---|---|---|
| Btrfs/Snapper snapshot + rollback | the **safe-restart.sh** git-snapshot → restart → health-check → revert path | `./safe-restart.sh` | already shipped |
| live telemetry monitor | `/api/health` (uptime/pid/ws/rooms/cache) + `/api/system/stats` (cpu/ram/disk/loadavg/uptime) | `server/index.js:104`, `server/services/system.js` | shipped but **thin + partly FAKE** |
| modular self-hosted dashboard | the field's panel system + Mjolnir `mj` control plane + DroidDesk | `public/dreamfield1/`, `server/services/mjolnir-api.js` | already shipped |
| resource toggling (free GPU to play) | the vision-toolkit (Anionex) runs on demand; the eye rests at 6/min | `server/services/perceive.js` | already shipped |
| the PyQt6 app suite | — | — | **not portable** (desktop PyQt6, wrong runtime) |

The one real gap is the **telemetry depth + honesty**: `system.js` reports the network counters as `Math.random()*50+10` — fake data — and has no per-core load, no process count, no node memory. That is exactly the kind of thing SkillFishOS refuses (it reads real sensors), and the field's own "reads, never invented" law forbids.

## The adaptation — upgrade the telemetry, not the distro

```
/api/system/stats  (upgraded, backward-compatible)
  cpu            %            (unchanged)
  cores          [%,%…]       (NEW — per-core load, the SkillFishOS Monitor signature)
  ram            {used,total,%}(unchanged)
  disk           {…}           (unchanged)
  network        {rx,tx}       (FIXED — real cumulative bytes from /proc/net/dev, not Math.random)
  loadAverage    [1,5,15]     (unchanged)
  procs          N             (NEW — live process count from /proc)
  nodeMem        MB            (NEW — this node's RSS, so "is prod swelling" is answerable)
  platform, uptime             (unchanged)
```

Why this is the *right* size: the field already ships a monitor endpoint — the upgrade is to make it *true* (kill the fake network) and *complete* (per-core, process count, node memory), matching the SkillFishOS Monitor's claim without touching its desktop/PyQt6 half.

## What it unlocks

- **Honest ops.** "Is the box healthy?" is answered by real sensors (per-core load, real network, live process count) instead of a `Math.random()` guess — the same rule the council personas live by ("reads, never invented").
- **A readiness readout** for the dreamfield's own HUD or the Remote-Manager-style panel, if master ever wants the field to show its host's vitals the way SkillFishOS's HUD shows the BC-250's.
- **Forensics.** `nodeMem` + `procs` make a leak or a runaway process visible from one endpoint, before it takes the box down.

## Guardrails / notes

- **Backward-compatible.** The new fields are additive; the existing keys stay, so the current consumer doesn't break.
- **No fake data.** The network counters become real (or `null` when unreadable) — never fabricated, per the field's honesty law.
- **No desktop runtime.** The PyQt6 Tuner/Hub/Kernel-Manager are out of scope (wrong runtime); the *patterns* (monitor, rollback, module toggles) are what cross over, and they already exist.
- **The distro itself is not adopted.** No kernel, no SMU tooling, no KDE theme — nothing from the hardware half crosses over.

## Open questions for master

1. Should the dreamfield's HUD (or a new "host vitals" panel) surface `/api/system/stats`, the way SkillFishOS's HUD overlays the BC-250's sensors? (A small panel — my lean is yes, later.)
2. Do you want the Remote-Manager's **web terminal / KVM** pattern for the field (browser control of the prod box)? (Bigger, security-sensitive — PAM + LAN-first; flag if wanted.)
3. Anything else worth porting from the *gaming* half (Steam/EmuDeck) — or is that out of scope for a World-Tree OS? (My lean: out of scope.)

## Where it lives (existing)

- Health: `server/index.js:104` (`/api/health`)
- System stats: `server/services/system.js` (`/api/system/stats`) — the upgrade target
- Snapshot/rollback: `./safe-restart.sh`
- Control plane: `server/services/mjolnir-api.js` (`mj`), DroidDesk R&D

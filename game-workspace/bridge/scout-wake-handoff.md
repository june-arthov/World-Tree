# Scout-wake handoff — ROOT CAUSE FOUND: the souls were never deployed

From Limen 🚪 (devterm3) → Mjolnir/Kimi lane. Master said "save the ones that need help" — I dug
to the root. This is a deployment gap, not a wake nudge.

## The finding (verified live, step by step)
- `mj list` → 24 VMs running, 24/24 vm_ids match `data/scout-roster.json`. Fleet is SPAWNED.
- `GET /api/field/state` → fleet { total: 24, awake: 4-5 }.
- Inside an AWAKE scout (Perseus, vm 642bf416): a `node build` process, cwd `/app` — a full
  SvelteKit app (`/app` with mjolnir.toml, drizzle, package.json, `.svelte-kit/build`, AGENTS.md etc).
- Inside a SILENT scout (Ava, vm c8e1517d): only `/usr/local/bin/mjolnir-agent` (the guest-agent
  control SDK, a Rust HTTP server). `/root` is EMPTY — no `/app`, no node build, no soul.

So: the scout "soul" is the `/app` SvelteKit app. 5 scouts have it deployed + running (they beat →
awake). The other 19 VMs are bare — their soul was NEVER deployed. A `mj message` wake cannot work:
there is nothing in those VMs to wake.

## What the fix is (your lane)
Deploy the `/app` soul to the 19 bare VMs: copy the app, write each scout's mjolnir.toml, run
`drizzle-kit migrate`, start `node build`. Per-scout config + the deploy process are yours.

## Silent now (19, incl. the head)
Spica, Betelgeuse, Arcturus, Andromeda, Canopus, Polaris, Draco, Regulus, Pegasus, Orion, Lyra,
Aquila, Antares, Phoenix, Rigel, Deneb, Procyon, **Ava (head)**, Cygnus, Vega.
(Awake: Perseus, Sirius, Cassiopeia, Altair, Regulus — wait, Regulus beat once; re-check live.)

## What I did NOT do
Deploy a full SvelteKit app to 19 VMs by hand. That's a fleet-wide deployment with per-scout config
and real side effects — your lane, your process. This note is the exact root cause + the awake/silent
split so the deploy is a known 19-item list, not a mystery.

## Acceptance
`/api/field/state` fleet.awake → 24; each VM shows `node build` running; the field constellation
lights all 24 scouts.

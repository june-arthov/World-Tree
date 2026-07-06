# Sovereign node — shareable, self-hostable, censorship-AWARE (R&D)

> Mark: "share / create our own VPS system that auto-checks IP areas and KNOWS blocks put on by
> governments. We're developing sovereign systems — a big part of R&D." The dojo's own creed: "training
> grounds for the sovereign generation." This designs a World-Tree node that ANYONE can run, that KNOWS
> when it's being blocked in a region, and that STAYS reachable. Built on the dev-team IP awareness
> ([[triangle-channel]] devteam-store) — the roster of who's-here-by-IP is the seed of geo/block awareness.

## Ethos + bounds (read first)
Legitimate, mainstream anti-censorship + self-ownership — the lineage of **OONI** (measure blocking),
**Tor / onion services**, **IPFS**, **self-hosting**, **Signal**. It is DEFENSIVE: (1) MEASURE when access
is degraded, (2) be RESILIENT (mirrors, self-host, P2P), (3) own your own node. It is NOT for attacking
anyone, hiding wrongdoing, or evading lawful controls for harm — just free access to a community's own
space + sovereignty over its infrastructure. Respect local law; publish honestly; no dark-pattern evasion.
On the prod VPS we keep our existing safety spine (no untrusted code, gates hold, web/ untouched).

## The two halves
### A. AWARENESS — "know when a region can't reach us"
Blocking is invisible from the inside (the server just sees fewer connections). Detect it:
- **Geo the roster.** devteam-store already logs each connection's IP. Add coarse geo (offline IP→country
  table / a local GeoLite-style DB — no third-party call) → a live "reach map": which countries are
  currently reaching the node, and which suddenly went dark.
- **Drop-off signal.** A region that had steady traffic and falls to ~0 = a probable block (vs a quiet
  night — compare to its own baseline). Surface as an alert, not a guess.
- **Client reach-beacons.** Every client pings a tiny `/api/reach` on load ({ok, region}); the node
  aggregates "reachable from N regions." A client that CAN'T reach us can't beacon — so we also read the
  ABSENCE (baseline vs now) + optionally beacon a fallback node (see B).
- **OONI cross-check.** OONI (ooni.org) publishes open measurements of what's blocked where. A periodic
  read (their public API) of our domain / category → corroborate a suspected block with real data.

### B. RESILIENCE — "stay reachable when blocked"
- **Multi-endpoint manifest.** Publish a small signed list of ways in: primary domain, mirror domains,
  raw-IP, an onion address, an IPFS gateway. The client tries them in order; if the primary fails it
  transparently fails over. (No domain-fronting — deprecated + fragile.)
- **Self-host kit ("fork your own node").** The repo is already git. A `docker compose` + one-script deploy
  so any cadet runs their OWN World-Tree instance on their OWN VPS → no single chokepoint. Sovereignty by
  multiplication: block one, the tree still grows on a hundred others.
- **Onion service.** A Tor hidden service address for the node — censorship-resistant + no IP to block.
- **P2P fallback.** We already use WebRTC (voice). A data-channel relay + IPFS for static assets lets peers
  serve each other when the server is unreachable — the scape survives partial blocks.
- **Federation.** Nodes register in a light directory (triangle-style wire) + optionally sync wishlist /
  presence across nodes (opt-in). A mesh, not a star.

## Plan 56 — phases (see plans/56)
SN1 reach-awareness (geo the roster + /api/reach beacon + drop-off alert) · SN2 OONI cross-check ·
SN3 multi-endpoint manifest + client failover · SN4 self-host kit (docker + deploy script) · SN5 onion +
IPFS/WebRTC fallback · SN6 federation directory. Build order: AWARENESS first (SN1) — you can't fix a block
you can't see — then RESILIENCE. Each phase sovereign-safe, offline where possible, honest about what it
measures. Ties [[triangle-channel]] [[bleevr-bridge]] [[wasmer-sandbox-devkits]] (sandboxed 3rd-party nodes).

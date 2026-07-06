# Plan 56 — Sovereign node: work-with-VPN + censorship-aware + self-hostable

> **STATUS (2026-07-06):** SN1 ✅ SN2 ✅ SN3 ✅ SN4 ✅ shipped + verified (see memory
> [[sovereign-node-plan56]]). SN0 (the concrete VPN fix) is BLOCKED on Mark: friend's 2 tests + a mirror
> domain (bd `dashboard_v3-a60`). SN5/SN6 need external infra (Tor service / a 2nd running node) to build
> AND verify — SN4's self-host kit makes standing up that 2nd node one command, which unblocks them.

> Triggered by a REAL report: a friend in the Philippines — "the site doesn't work with my VPN (Surfshark)
> on, ANY location, various browsers; works with VPN off." People WILL run VPNs (that's the sovereign
> point). Plus Mark's R&D: know when regions are blocked + let anyone run their own node. See
> rnd/SOVEREIGN-NODE-CENSORSHIP.md. Bounds: defensive anti-censorship + self-ownership, respect law.

## SN0 — the VPN bug (URGENT, concrete)  ← do this first
DIAGNOSED from the box: our server is CLEAN — raw IP serves 200, http2 (no QUIC), IPv4-only, NO Cloudflare,
NO fail2ban, NO geo-deny, ufw inactive, only a Docker FORWARD rule. So the VPN failure is EXTERNAL. Two
suspects, and two tests pin which:

1. **Surfshark DNS filter (CleanWeb / threat-block) blackholing xibudojo.com** — a new domain hosting a
   root-shell devterm + many endpoints reads "uncategorized/suspicious" to filter lists → DNS-blocked at
   the VPN, every location, every browser; VPN-off works.
   → TEST: VPN ON but **CleanWeb OFF** (Surfshark settings). If it works = this. FIX: submit the domain for
   categorization / reputation, use a clean **mirror domain** (see SN3 manifest), keep TLS/reputation clean.
2. **VPS provider / upstream DDoS-scrub dropping VPN datacenter IPs.**
   → TEST: VPN ON, visit the **raw IP** `https://72.62.121.139` (accept the cert-name warning). If the IP
   loads but the domain doesn't → it's DNS (suspect 1). If the IP ALSO fails → upstream is dropping the VPN
   source IP. FIX: front with a CDN (Cloudflare anycast isn't VPN-scrubbed) or a mirror, or ask the provider.

Also worth: try **custom DNS 1.1.1.1** with the VPN — if that fixes it, it's DNS filtering. Acceptance:
the friend loads the site with the VPN ON.

## SN1 — reach-awareness (know when a region/cohort can't reach us)
Geo the devteam-store roster (offline IP→country, no third-party call) → a live "reach map"; a tiny
`/api/reach` beacon on load; a drop-off alert (a region that was steady falls to ~0 = probable block). This
is how we'd have SEEN the VPN cohort vanish instead of hearing it from a friend.

## SN2 — OONI cross-check
Periodic read of OONI's open measurements for our domain/category → corroborate a suspected block with data.

## SN3 — multi-endpoint manifest + client failover
A small signed list of ways in (primary + mirror domains + onion + IPFS gateway); the client tries them in
order → transparent failover when one is blocked/filtered. (No domain-fronting.)

## SN4 — self-host kit ("fork your own node")
docker compose + a one-script deploy so any cadet runs their OWN World-Tree on their OWN VPS. Sovereignty by
multiplication: block one, the tree grows on a hundred others.

## SN5 — onion + P2P fallback
Tor onion address (no IP to block); WebRTC data-relay (we already do voice) + IPFS static so peers serve
each other when the server is unreachable.

## SN6 — federation directory
Nodes register in a light directory (triangle-style) + opt-in sync of wishlist/presence — a mesh, not a star.

## Build order
SN0 NOW (get the friend online — mostly config + the two tests) → SN1 awareness → SN3 manifest/mirror →
SN4 self-host → SN5 onion/P2P → SN2 OONI → SN6 federation. Each sovereign-safe + honest.

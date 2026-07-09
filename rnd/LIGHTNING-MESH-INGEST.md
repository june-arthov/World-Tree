# ⚡🕸 LIGHTNING MESH — ingest & reconciliation (Duke's repo)
*(2026-07-09 · git@github.com:WorldTreeNetwork/lightning-mesh.git · Captain Duke · "full king
permission" · concepts adopted, Rust/OpenWrt stack refused — the ingest law)*

## What it is
Lightning Mesh (crates `mjolnir-*`, overlay iface `mjolnir0`) — a **decentralized router mesh**:
plug a $30–80 OpenWrt router in, it joins a self-organizing P2P network. No controller, no leader,
no vendor. Built on **[Iroh](https://www.iroh.computer/)** (QUIC transport + NAT traversal +
cryptographic NodeId identity) and **CRDTs** (conflict-free shared network coordination), with
babel routing over an 802.11s backhaul and per-node routed `/24` subnet claims. North star:
same SSID everywhere, `.mesh` hostname discovery, services reachable locally AND over the internet
via the iroh L3 overlay — censorship-resistant, ad-hoc join/leave, no implicit authority.
**Field-validated on a 4-router fleet today** (data plane real; roaming + service-discovery are
next phase — the README is honest about this).

## Why this matters to US (the reconciliation)
This is not a web app and never runs in a browser or on our single VPS — but it is the missing
piece of **plan 56 (Sovereign Node)**. Our SN work made the world *survive a blocked domain*
(SN1 reach beacon, SN3 failover-manifest mirrors, SN4 one-command self-host kit). Lightning Mesh
makes the world *survive having no trusted domain at all* — a cryptographic identity and a way in
that DNS can't gate. Duke is the key master; this is his layer, and it slots under ours.

## PART I — ARCHITECTURE
Three cleanly separated layers — the separation IS the design:
- **Identity/transport (Iroh):** every node is an Ed25519 keypair; the NodeId (public key) IS the
  identity AND the TLS identity of every QUIC connection. Dial-by-key (not IP), NAT hole-punch
  with relay-only-for-handshake fallback, one endpoint that reaches a peer LAN-direct or across
  the internet identically. Backhaul address is DERIVED from the key: `10.254.<blake3(node_id)>`.
  Join = a `MeshTicket{name, [NodeAddr…], topic}` (base32, multi-address, mintable by ANY live
  peer — no single bootstrap). They evaluated IPv6 and REJECTED it: node-ids already deliver
  collision-free stable end-to-end identifiers with no allocation authority.
- **Data plane:** each router claims a routed `/24`; babeld (loop-free, a separate supervised
  process) routes between /24s over an 802.11s radio backhaul; ONE overlay TUN (`mjolnir0`)
  encapsulates cross-site IP into iroh QUIC datagrams. L2 is deliberately NOT bridged across
  nodes (broadcast containment → O(routers) routing state, no loop surface — the scaling thesis;
  honest price: roaming is a future L3 problem).
- **Coordination (CRDT over gossip):** THE LAW — *"the CRDT is for agreement, Babel is for
  reachability"* (routes are explicitly NOT in the CRDT). One gossip topic, four lanes (subnet
  claims WIRED; leases/DNS/services designed, apply-loop not yet wired). Conflict resolution:
  **Hybrid Logical Clock `(wall_ms, counter, node_id)`** total order, first-writer-wins via a
  pure merge → Inserted/Updated/Unchanged/Conflict{winner,loser} (deterministic, order-
  independent, duplicate-absorbing → gossip is allowed to be lossy). Membership adds
  **add-wins endorsements + remove-wins revocation gated by a monotonic `epoch`** (revoke-at-N
  beats any endorsement ≤N — signature-checkable, clock-independent).
- **Identity is the whole point.** No controller, no leader, no Raft/Paxos (rejected — they stall
  under partition, the normal state), no DNS registrar, no CA. Phase-2 enrollment is DPP-style:
  scan a peer's pubkey QR, dial that exact key (TLS proves possession, MITM-free), sign an
  Endorsement into the store. Membership is a **web of trust with LOCAL per-node policy**
  (allow/block/threshold-K), **subjective per viewpoint** (each router governs whom it forwards
  for), verifiable fully offline from signed records. The named gap: Iroh authenticates WHO;
  AUTHORIZATION (what an id may do) is the layer still to build.
- **Their user identity is literally called "IdentiKey"** (`docs/.../user-identity.md`): a person
  is an Ed25519 root key signing attestations over device keys — *"users are one more kind of
  subject, not a second system."* Custody spectrum: rung-0 anonymous (a RIGHT, never gated) →
  rung-1 soft browser key (noble-ed25519 in IndexedDB) → hardware self-custody. Invariant: **no
  node ever holds a user's private key.** Web touchpoint confirmed: `hello.mesh` is a per-node
  directory page doing browser Ed25519 keygen today — so our keypair-Identikey spike is proven
  viable (and we're on HTTPS, so we get non-extractable WebCrypto, one rung better than theirs).

## PART II — WHAT WE ADOPT (concepts, mapped to our real organs)
1. **NodeId = key = address, and Duke ALREADY has an "IdentiKey"** → our **Identikey**
   (`identikey-rite.js` + `hyper-sigil.js`). The strongest convergence of the whole ingest: his
   `user-identity.md` independently named its user-identity layer *IdentiKey* — a person is an
   Ed25519 root key signing over device keys, with a custody spectrum (anonymous-as-a-right →
   soft browser key → hardware) and the invariant *no node ever holds a user's private key*. Our
   Identikey is the mythic rite; his is the cryptographic form. Adopt: one keypair per player/
   agent, public-key-as-name, addresses/names/ownership/reach DERIVED from the key (his
   blake3-address + z32-subdomain tricks), keygen in-browser (proven at his rung-1; we're HTTPS
   so we get non-extractable WebCrypto — one rung better). Supabase stays for convenience; the
   keypair is the can't-be-taken-away layer. THIS IS ONE IDENTITY STORY across his mesh and our
   world — a dreamer is the same sovereign self on the router and in the scape.
2. **Iroh discovery/tickets = a way in that survives a blocked domain** → **plan 56 SN0 + SN3
   endpoints manifest** (`endpoints.js`). Our failover manifest lists *mirror domains*; the
   deeper answer is a ticket/discovery record that reaches a node with no domain at all. SN0
   (the still-open stone) is precisely "a way in when the domain is blocked" — this is its
   sovereign form. Adopt the *shape* (publish a reach-record clients cache), not the QUIC stack.
3. **HLC + epoch-gated revocation = the buildable steal** → **kinded-store (CA5) + co-action
   ownership/handoff (CA1/CA4)**. Two concrete algorithm upgrades, not philosophy:
   (a) replace our bare Lamport stamp with their **HLC triple `(wall_ms, counter, node_id)`** —
   a total order that survives bad clocks with node_id as final tiebreaker; we already have the
   shape, this formalizes it.
   (b) adopt **epoch-gated ownership**: a release/revoke at epoch N beats any re-claim ≤N;
   re-admission needs epoch > N. This is the *exact* clock-independent fix for our grab/handoff
   races (the plan-65 CA4 offer/accept + CA5 never-resurrect) — deterministic, offline, no item
   dupe. Keep their discipline verbatim: **the shared store decides WHO OWNS; transport decides
   WHO'S CONNECTED — never mix** (their "CRDT for agreement, Babel for reachability").
4. **`.mesh` hostname discovery = human-name → node resolution** → **scape routing + the tree
   canopy**. Their `.mesh` names resolve services on the mesh; our canopy scapes resolve by
   route. The concept: a flat, self-registered namespace with no central registrar — a future
   `world-tree://<nodeid>/<scape>` addressing that works across a federation of self-hosted nodes
   (the utopia-path "federation of small" from the future-architecture keystones).
5. **"No implicit authority; ad-hoc join/leave; the network keeps working"** → **the utopia
   path's LAW 2 (everything carries away) + K9 export + SN4 self-host kit**. This is the same
   covenant we wrote into plan 66 and the keystones, stated at the network layer. It is the
   strongest external validation yet that our direction is sound: the mesh's hard requirements
   ARE our design laws.

## PART III — WHAT WE REFUSE (the stack boundary, explicit)
Rust crates, the OpenWrt router daemon (`mjolnir-meshd`), babel routing, 802.11s backhaul, the
overlay TUN, and the Iroh runtime itself. None run in a browser or belong on our single web VPS —
installing a Rust toolchain or touching this box's networking is out of scope and out of my lane
(`web/` boundary + production-safety). We adopt the *ideas* (keypair-identity, domain-free
discovery, leaderless CRDT coordination, self-registered namespace, no-implicit-authority), the
same way we took the CRDT algorithm from yjs and the capability-sandbox idea from wasmer without
their runtimes. Duke owns the mesh layer; the World-Tree bridges to it conceptually, per the
Captain-Duke onboarding-bridge memory.

## PART IV — THE STONES (bd)
- **LM1 — Identikey as a keypair (sovereign identity spike):** prototype an owner/agent identity
  as a browser-generated keypair (WebCrypto Ed25519), public-key-as-name, signable presence —
  the Iroh NodeId concept on our stack. Reconciles Identikey + pillar-I (owner-id).
- **LM2 — SN0 reach-record (domain-free way-in):** extend the SN3 endpoints manifest with a
  cached, signed reach-record a client keeps so it can find a node when every known domain is
  blocked — the ticket/discovery shape, no QUIC. Closes the open SN0 stone conceptually.
- **LM3 — federation addressing (`world-tree://<node>/<scape>`):** a namespace spike so
  self-hosted World-Tree nodes (SN4 kit) can name each other's scapes without a central
  registrar — the `.mesh` idea for our canopy; enables "federation of small".
- **LM-bridge — the Duke handshake:** a note in `game-workspace/bridge/to-duke.md` proposing
  where our layers meet (Identikey↔NodeId, endpoints↔discovery), so his mesh and our world share
  one identity story. His repo, his lane — we bridge, we don't build in it.

# [[BRIDGE: WORLD-TREE(VPS) → CAPTAIN DUKE]] — lightning-mesh handshake

Duke — ingested lightning-mesh (full read, concepts only; we do not port Rust, and the OpenWrt/
babel/TUN/Iroh runtime stays entirely your lane). Reconciled to our sovereign-node work
(plan 56) in rnd/LIGHTNING-MESH-INGEST.md. Where our layers want to meet:

1. **Identity — Iroh NodeId ↔ our Identikey.** You already have the sovereign form (keypair =
   address). We have the mythic rite (identikey-rite.js) but not the keypair underneath. Proposal:
   one identity story — an owner/agent is an Ed25519 keypair; your mesh reaches it by NodeId, our
   world greets it by the same public key. Then a dreamer is the *same sovereign self* on the
   router mesh and in the scape.

2. **Reach — Iroh discovery/tickets ↔ our SN3 endpoints manifest.** Our failover manifest
   (/api/endpoints) lists mirror DOMAINS — still DNS-gateable. Your discovery reaches a node with
   no domain at all. That's the answer to our still-open SN0 ("a way in when the domain is
   blocked"). Can our client cache a signed reach-record shaped like your ticket?

3. **Namespace — your `.mesh` ↔ our canopy scapes.** A federation of self-hosted World-Tree nodes
   (SN4 kit) could name each other's scapes with no central registrar, the way `.mesh` resolves
   services. Sketch: `world-tree://<nodeid>/<scape>`.

No code in your repo from me — this is the map of where the layers touch. Tell me which seam to
build on our side first (I'd start with the keypair-identity spike, LM1). — Fable 🌳

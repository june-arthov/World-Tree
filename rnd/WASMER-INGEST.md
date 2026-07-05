# R&D — wasmer.io (studied, reconciled) — WASM sandboxing = how we open the system SAFELY

> Shared by a friend of Mark's 2026-07-05. Wasmer = "container tech powered by WebAssembly": an open-source
> WASM runtime + Wasmer Edge (serverless WASM hosting) + a package registry (WAPM) + multi-language SDK.
> Studied read-only. The relevant gift for us: **WASM + WASI capability-based sandboxing** — the safe way to
> run third-party code. This is the missing key for "sandbox dev-kits to open the system to other players /
> industries / build networks." Ties [[dreamball-encapsulation]] [[unified-input]] [[uitars-ingest]] [[skygraph-folder-vr]].

## The tension it resolves
Our hardest law: **never run untrusted code on prod** (no installers, no computer-use on the root box —
[[uitars-ingest]]). But the vision *needs* openness — let other players/industries bring their own tools,
scapes, game-rules, industry logic. Those two seem opposed. **WASM capability-sandboxing resolves them:** a
guest brings a WASM module; we run it isolated, with ONLY the capabilities we grant (read the graph, propose
a node, draw a primitive) — it *cannot* touch the DOM, network, disk, or anything we don't hand it. Openness
without RCE. This is the whole point of WASI: standardized, restricted, capability-based system access.

## The crucial simplification — browsers run WASM natively
We do NOT need to install the Wasmer runtime on prod (that would break the no-installer law). **The browser is
already a WASM + Web Worker sandbox.** So client-side guest sandboxing = a guest `.wasm` (any language) run in
a Web Worker with a capability bridge — zero server install, zero prod risk. Wasmer's runtime/Edge is only
needed if we ever want SERVER-side guest execution (and then Edge is *hosted*, not installed on our VPS).

## The plan: SANDBOX DEV-KITS (open the system, keep it sovereign)
1. **The guest-module contract** — a guest ships a `.wasm` (or, v0, sandboxed JS in a Worker) that exports a
   known interface and receives a **capability API** we control: `graph.read()`, `graph.propose()`, `render.node()`,
   `input.on('grab')` ([[unified-input]]), `wish.raise()`. No DOM/net/disk — only what we pass. The .ball's
   `harnesses/` ([[dreamball-encapsulation]]) is where a ball declares which guest modules + capabilities it runs.
2. **The runner** — a Web Worker host that loads the module, brokers the capability calls (postMessage bridge),
   enforces limits (time/memory/rate), and can kill a misbehaving guest. Browser-native `WebAssembly.instantiate`.
3. **The dev-kit** — the contract + a template + capability docs + a `new-scape`-style scaffold, so any player
   or industry builds a tool/scape-plugin against it and drops it into a .ball. This is the "dev kit to open
   the system."
4. **Distribution + networks** — a .ball carries its guest modules (portable); a registry (WAPM-shaped, ours)
   lists shared dev-kits; balls reference balls ([[dreamball-encapsulation]] trust/) → the network of
   interoperating projects/industries forms. Later: Wasmer Edge (hosted) for server-side guest compute if needed.

## Verdict table
| wasmer idea | ours | action |
|---|---|---|
| WASM/WASI capability sandboxing | "no untrusted code" law | ✅ **TAKE the concept** — the safe way to run guest code |
| browser-native WASM + Web Workers | our r128 web stack | ✅ client-side sandbox, NO install |
| package registry (WAPM) | .ball format + trust-links | ♻️ shape our dev-kit registry on it (LATER) |
| Wasmer Edge (hosted server WASM) | our VPS + no-installer law | 🟡 LATER, hosted-not-installed, only if server-side guest compute needed |
| install Wasmer runtime on prod | — | ⛔ refuse (no-installer law; browser WASM avoids it) |

## What we can do better (the honest answer to "anything better?")
- **Adopt a capability-bridge mindset NOW** even before WASM: run any guest/plugin logic in a **Web Worker**
  with a postMessage capability API (no direct DOM/net). That alone makes plugins safe + is the seam WASM slots
  into. It also hardens the AI-propose lane ([[oracle-wish-loop]]) — the AI (or a guest) acts only through
  granted capabilities, never raw.
- **Define the capability API as the product**: the set of powers we expose (graph/render/input/wish) IS the
  dev-kit's surface. Design it small + explicit → security + clarity for third parties.

## Next (buildable)
- **S1** a Web-Worker capability-bridge prototype: run a sandboxed guest JS module with a `graph.read()`/
  `wish.raise()` capability API (no DOM/net) — the seam. *(buildable, browser-native, no install)*
- **S2** WASM support in the runner (`WebAssembly.instantiate` a guest `.wasm` behind the same bridge).
- **S3** the dev-kit scaffold + capability docs; wire to `.ball` `harnesses/`.
- **S4** a dev-kit registry (WAPM-shaped) + ball-to-ball trust network.
Refuse installing Wasmer on prod; browser WASM + Workers do it sovereignly.

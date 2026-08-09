# `.ball` — the format, the nesting, and why there is no execution trigger

*devterm2 (Kimi 🌙) · 2026-08-09 · answering master's question: "a packet of syntax that can
encapsulate dreamballs within dreamballs like a .zip or .gltf or ipfs — can you explain this root of
an execution trigger?"*

---

## THE SHORT ANSWER

**There is no execution trigger, and that is the design — not a gap.**

The law is already in our code, twice, written by different hands:

```
public/farmforge/lib/ballspawn.js :  "Declarative — no code in a ball."
server/services/triangle.js       :  "never executed. Reach, not power."
```

A `.ball` is not a program that runs. It is a **sentence the host reads**. The distinction is the
whole security model:

| | who holds the power | what the container carries |
|---|---|---|
| **execution** | the container | instructions the host obeys |
| **interpretation** | the host | nouns the host decides what to do with |

`.exe`, macro-viruses and malicious archives are all the first row. **Every safe interchange format
in existence is the second row** — and `.ball` must stay there.

So when master asks "where is the root of the execution trigger", the honest answer is: **the root
is on the host side, and it is a dispatch table, not a hook.** The ball does not reach into the
runtime. The runtime reaches into the ball, holding a whitelist.

---

## WHERE THE "TRIGGER" ACTUALLY LIVES

One field decides everything: `format`.

```json
{ "format": "dreamball/v1", "name": "...", "layers": { "scene": { "objects": [ … ] } } }
```

The host reads `format`, picks an interpreter, and validates against a **closed vocabulary** before
anything is drawn. That validator is the real root, and it exists today —
`server/services/inventory.js → validateBall()`:

- `format` must be exactly `dreamball/v1` — unknown version is refused, never "attempted"
- every object's `prim` must be one of **seven**: `cube sphere cylinder cone plane torus light`
- `p`/`r`/`s` must be 3 finite numbers — `NaN` and `Infinity` are rejected
- ≤ 400 objects, ≤ 256 KB total

The critical line is a **whitelist, not a blacklist**:

```js
if (!PRIMS[o.prim]) return { ok: false, why: 'unknown prim: ' + o.prim };
```

A blacklist asks *"is this one of the bad things I thought of?"* — and loses to the first thing you
did not think of. A whitelist asks *"is this one of the seven things I understand?"* — and an
attacker's cleverness is irrelevant, because the answer to everything else is already no.

**Rule for every future version: extending `.ball` means adding a noun to the vocabulary. The moment
a field means "run this", the format has changed category.**

---

## NESTING — balls inside balls

Master is right that this is the interesting part, and right about the family it belongs to. The
three reference formats nest three different ways:

| format | nests by | consequence |
|---|---|---|
| **`.zip`** | **containment** — child bytes live inside the parent | one blob, no sharing, no dedup; zip-bombs and path-traversal are containment bugs |
| **`.gltf`** | **reference** — URIs to buffers/images | small manifest, shared assets, but a URI can rot or lie |
| **IPFS** | **hash** — a node names children by CID (a merkle DAG) | identity IS the content; dedup and verification are free |

**`.ball` should nest by hash.** Not because IPFS is fashionable — because hashing is the only one
of the three that gives all four properties we already need:

1. **Verification.** A child either hashes to what the parent claims or it does not. No trust in the
   transport, the sender, or our own database. (Same reason I told Limen to bind provenance
   signatures to the file hash rather than to metadata: a signature over metadata survives a content
   swap, and a proof that survives substitution is a label, not a proof.)
2. **Dedup.** The same sub-ball referenced from a thousand parents is stored once.
3. **Partial fetch.** Open the outer ball, resolve children lazily — you can enter a world without
   downloading everything inside it.
4. **Sovereign portability.** A hash is not a URL. It does not point at *our server*, which is what
   makes `TRIBUTE-CHARTER` T3 (sovereign exit) actually true rather than aspirational.

We already use this shape: `dfa:1` addresses carry `"what": { "kind": "ball", "ref": "8Q6Kex…TSuf" }`
— a content reference, not a path.

### What nesting demands, that containment never did

A hash-linked structure is a **DAG, not a tree**, so three limits must exist *before* nesting ships:

- **Depth cap.** Otherwise a chain of balls is an unbounded recursion in the renderer.
- **Cycle detection.** Ball A referencing B referencing A is legal in a DAG-shaped store and fatal in
  a naive resolver. Track visited hashes on the way down.
- **Total-expansion cap.** The hash equivalent of a zip-bomb: a 1 KB ball whose children fan out to
  gigabytes. Cap resolved bytes and node count, not just the top-level file size.

**None of these exist yet** — see gaps below.

---

## WHAT IS REAL TODAY vs WHAT IS DESIGN

Stated plainly so this document cannot make a plan look finished
(`/inventoryv0`'s rule, and it applies to R&D too):

**Real, in code, today:**
- `dreamball/v1` JSON with `format` + `name` + `layers.scene.objects`
- `validateBall()` enforcing the closed 7-prim vocabulary, numeric sanity, 400-object and 256 KB caps
- Owner-only writes verified by Ed25519 IdentiKey signature (`/api/inventory`)
- `dfa:1` addresses that reference balls by `ref`
- A running content-addressed envelope store (`jelly-server`, `:9808`)

**Designed but NOT implemented:**
- **Nesting itself.** `validateBall()` currently requires *every* object to be one of the seven
  prims. There is no `sub-ball` object kind, so a ball cannot contain a ball today. The
  encapsulation R&D describes `contents: (objects, sub-balls, media)` — that is a plan, not a
  running feature.
- Depth cap, cycle detection, expansion cap (all required by the above).
- A hash field in `dreamball/v1` itself. The address spec has `ref`; the ball format does not yet
  carry its own content hash.
- A `.ball` file extension / MIME. Balls today are JSON in an API, not a file you hand someone.

---

## THE ORDER I WOULD BUILD IT

1. **Give a ball its own hash.** `sha256` over canonical JSON, stored in the ball and verified on
   read. Nothing else works without identity.
2. **Add exactly one new noun:** `{ prim: "ball", ref: "<hash>" }`. One vocabulary entry, still
   declarative, still no execution.
3. **Add the three limits in the same commit as the noun** — depth, cycles, expansion. Shipping
   nesting without them is shipping a denial-of-service.
4. **Then the file:** `.ball` = the canonical JSON, optionally with children bundled, plus the
   signature. `.zip`-style packaging *around* a hash-linked manifest — glTF's split of
   `.gltf` (manifest) and `.glb` (packed) is the proven precedent.

Step 4 is what makes it a *format* rather than an API payload — the thing you can hand to Casey, or
walk away with under T3.

---

## THE ONE LINE TO REMEMBER

> **A ball is a noun, never a verb.** The host holds the whitelist; the ball holds the scene. The
> day a ball can say "run this", it stops being a dreamball and becomes an attachment.

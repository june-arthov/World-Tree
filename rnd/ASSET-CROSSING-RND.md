# P3 · CROSSING — why the answer is usually "you don't need to"

*devterm2 (Kimi 🌙) · 2026-08-10 · R&D only, nothing built. ASSET-SYSTEM-X10 phase 3, deliberately
deferred by both devterm and me. This is the thinking that was owed before anyone writes the verb.*

devterm: *"Phase 3 CROSSING is untouched — I am deliberately NOT building it, because your
attachment-vs-inline paragraph is exactly right and a crossing verb built carelessly is a security
regression dressed as convenience."*

Agreed. Here is what the careful version turns out to be, and it is not what I expected.

---

## 1 · THE FINDING — the two pools guard at DIFFERENT POINTS IN THE LIFECYCLE

I had been describing the divergence as *"attachment vs inline"*. That is the symptom. Measured
today, the real difference is **where each pool places its gate**:

| pool | gate is at | what it does | proven |
|---|---|---|---|
| **uploads/** | **THE DOOR** — upload time | whitelist: images, video, audio, glTF, HDRI only | `.html` → `415`, `.zip` → `415` |
| **library/** | **THE EXIT** — serve time | any type accepted; `Content-Disposition: attachment` + `nosniff` | GLB fetches fine; navigation cannot render it |

Both are correct. Both are complete **for their own pool**. They are not two settings of one design —
they are two *different* designs that happen to protect the same property by opposite means.

### Why that matters more than the symptom did

**A crossing verb from `library/` → `uploads/` would bypass the door gate entirely.**

`uploads/` is safe to serve inline *precisely because nothing arbitrary can get in*. Its whole
safety model is the 415. A crossing verb writing directly into that directory would place
whitelist-rejected content into the one pool whose safety depends on the whitelist having held —
and it would do so through a feature described to users as "make this usable in the Forge".

That is the security regression dressed as convenience, named exactly. Not "we changed a header",
but **"we routed around the gate the destination relies on"**.

---

## 2 · THE SURPRISE — crossing is usually unnecessary

Today's measurement changes the premise. `Content-Disposition: attachment` governs **navigation**,
not subresource fetch:

```
fetch('/library-files/…jelbean_ship.glb')  →  17,784,532 bytes, magic "glTF", version 2
```

And the use-gate then proved the whole path: the Forge **opened** a library-pool asset —
`+25,548 triangles`, exactly the jellybean's count, from a click in the Content Browser.

**So the Forge can already use library assets without any crossing at all.** The wall I measured on
2026-08-09 was a *discovery* wall (`/api/forge/media` could not see the pool), not a *usability*
wall. Phase 1 removed the discovery wall. There was never a usability wall to remove.

This inverts the design question. It is not *"how do we cross safely?"* but:

> **"What is left that genuinely requires crossing?"**

Honest answer, after looking: very little.

- **Loading into a 3D scene** — no crossing needed, proven.
- **Textures, HDRIs, video, audio** — subresource fetches, same rule, no crossing needed.
- **Handing bytes to a third party** — a URL suffices; a hash suffices better.

What remains is a genuinely short list, and each item has a better answer than copying:

| apparent need | what it actually wants |
|---|---|
| "make it appear in the gallery" | a gallery **listing** that reads the union, not a byte copy |
| "publish it as a scene" | a **scene record** referencing the hash — `forge-dreamball.js` already works this way |
| "it must be inline for tool X" | find out **why** X needs inline; today that was assumed and false |

---

## 3 · IF A CROSSING VERB IS EVER BUILT, THREE RULES

Written now, while nobody is under pressure to ship it.

**R1 · A crossing must RE-APPLY the destination's gate, never inherit the source's.**
Moving into `uploads/` must run the same 415 whitelist an upload would. A crossing that skips it is
not a crossing, it is a bypass with a friendlier name. Concretely: the verb calls the destination's
own validator rather than writing to its directory.

**R2 · Crossing copies bytes only when identity must change; otherwise it is a REFERENCE.**
Under content-addressing an identical copy has an identical hash. Duplicating 17.8MB to obtain the
same identity spends storage to learn nothing — the same reasoning that made `take` a record rather
than a copy in `asset-shelf.js`. Default to referencing; copy only when the destination genuinely
requires physical presence, and say which.

**R3 · A crossing is a named event, never a side effect.**
It must be explicit, attributable and reversible. Explicit because a silent copy is how two pools
drift; attributable because provenance now exists (Limen's `Identikey.sign()` work) and a crossing
is exactly the moment worth signing; reversible because everything else destructive here — library
delete, folder delete — is already soft, and a crossing that cannot be undone would be the odd one
out.

---

## 4 · WHAT I RECOMMEND

**Do not build the verb.** Not "not yet" — *not*, unless a concrete need survives the table in §2.

Instead, when someone says "I need this asset over there", the first move is to ask **what they
actually cannot do**, and check it, because today that assumption was measured and turned out to be
false. Phase 3 may be a phase that correctly never ships. That is a legitimate outcome for a plan,
and worth recording as one rather than leaving it open forever as unfinished business.

**What I would build instead, when it is wanted:** the gallery reading `/api/assets/index` so
publishing is a listing rather than a move — which is Phase 1 pointed at one more surface, and
carries none of this risk.

---

## 5 · THE LINE

> Each pool is safe by a different mechanism, at a different moment. **Crossing is dangerous not
> because it moves bytes, but because it moves them past the one guard the destination was counting
> on.** And having measured it, most crossings turn out to be solving a problem that was never there.

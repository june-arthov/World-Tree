# The Sync-Grammar Checklist — run before ANY field rides the wire
*(Verified against the real ser()/applyAdd/applyUpdate. 60 seconds, saves a divergence.)*

## The 60-second audit
1. **Shared or local?** — if only THIS viewer needs it (perception, highlight, greet): no wire. Stop.
2. **Rebuild path?** — seed / URL / PRIM. No branch in `applyAdd` → your object arrives as a **cube**.
3. **Additive?** — new key only; no rename/reshape/remove of anything already in `ser()`.
4. **Absence-safe?** — every reader: `od.field && od.field.k ? {...} : null`. Old payloads must not crash.
5. **One driver?** — random/input-driven motion computes on the owner (`userData.by`) ONLY; peers consume `applyUpdate`.
6. **Right channel?** — discrete config: `MP.update` · continuous motion: `MP.live` (60ms throttle) · drag stream: `mv` fast path.
7. **Both paths restore?** — field set in `applyAdd` AND in the `applyUpdate`/`applyAnim` path, or the first update wipes it.
8. **Bounded?** — strings sliced, numbers rounded (4dp), blob < a few hundred bytes. Bigger → URL.
9. **HAND-gated?** — if it mutates shared state, the verb passes `__hands.is(1)`.
10. **Proven together?** — two clients: A sets, B receives, A deletes, B loses it. Detox after. (proofcraft ch02.)

## Quick reference — the wire shape (ser, ~3659)
```
id · scape · kind:'forgeobj' · prim · name
media{k,url,name} · audio · video · portal · keyRelic · maps
p,r,s [x,y,z]@4dp · color rough metal opac emis emisI flat wire   (first material only)
anim{k,s} · ix{k,fx,r} · clip{fps,frames} · tx{fx} · fx{k,s} · bot{mode,speed} · by
```

## Rebuild paths at a glance
| Your object is… | Path | What travels |
|---|---|---|
| derivable from a seed | seed-regrow | the seed only |
| a model/splat/audio/video | URL-reload | the URL (+cfg) |
| a native shape | PRIM | the prim name |
| none of the above | ⚠ becomes a cube | — |

## The three honest divergence designs
**Broadcast** (owner computes, peers render) · **Deterministic** (everyone computes the same from the payload) · **Local-only** (per-viewer, no wire). Choose on purpose; document which in the field's comment.

## The one-line law
**Add, never alter; one driver, never two; small or behind a URL; proven on two clients or it didn't happen.**

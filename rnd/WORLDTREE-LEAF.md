# THE LEAF — v1
*(Phase 2 TRUNK · 2026-07-20 · XIBU × Fable · one page, frozen early. The WHEN-WHO-WHERE-WHAT of everything. Companion to the Dreamfield Address (WHERE) and the IdentiKey (WHO). Bible: /poems/bible/)*

Everything that happens and matters becomes ONE kind of record — a leaf — on ONE append-only stream: the trunk (`data/tree-leaves.jsonl` on the World-Tree).

```json
{
  "leaf": 1,
  "when": "2026-07-20T16:29:44Z",
  "who": "Dreamer-295",
  "witness": "told",
  "what": { "kind": "bud-planted", "ref": "kb-…", "note": "…" },
  "where": { "scape": "kindness", "p": [0, 0, 5.4] }
}
```

## The five fields
1. **`leaf`** — format version, always `1`. Versioned from birth.
2. **`when`** — the SERVER's clock, always. Clients cannot time-travel.
3. **`who`** — a name; when the leaf is signed, the PROVEN IdentiKey name.
4. **`witness`** — who vouches: a service name (`wishlist`, `forge` — in-process, trusted), `told` (a client said so, rate-limited), or `signed` (Ed25519 over `tree-leaf|ts` verified — the strongest).
5. **`what`** — `{kind, ref?, note?}`: kind is kebab-case (`wish-granted`, `ball-minted`, `bud-tended`); ref points at the thing; note stays under 200 chars.
6. **`where`** *(optional)* — `{scape?, p?:[x,y,z]}`, or a full Dreamfield Address as `dfa`. Placement is a deed (Address law L3).

## The laws
- **L1 · One stream.** No second deed log, ever again. Old logs retire gradually by emitting here too.
- **L2 · Append-only.** No edit, no delete API. The tree does not forget.
- **L3 · The server is the clock.** `when` is stamped on arrival.
- **L4 · Bounded.** Leaves are small (≤4KB); the Asking returns ≤500; heavy things live elsewhere and are `ref`'d.
- **L5 · Witness is honest.** `told` ≠ `signed`. Trust is graded, visible, never faked.

## The Asking (v1)
- `GET /api/tree/leaves?who=&kind=&scape=&since=&limit=` — newest first
- `GET /api/tree/rings` — counts by kind and by day (the tree's pulse)
- `POST /api/tree/leaf` — tell a leaf (add `sig:{pub,ts,sig}` to sign it)

## Tributaries flowing (v1, 2026-07-20)
wishlist (`wish-planted`, `wish-granted`) · forge mint (`ball-minted`, maker's key as who) · kindness garden (`bud-planted`, `bud-tended`, with positions). Every new system that does deeds adds ONE `record()` call — that is the whole integration.

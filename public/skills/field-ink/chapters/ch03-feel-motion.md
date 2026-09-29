# Chapter 3: Feel & Motion
*(Swink school — game feel applied to live panels and HUDs. Commons notes; fold in Game Feel for the full model and tuning cases.)*

## Core Idea
Swink's definition: game feel is **real-time control of virtual objects in a simulated space, with polish emphasizing physicality**. A live panel is a virtual object under real-time control — so the same triad applies: response, physicality, context.

## Frameworks
- **The response loop** — input → simulation → display, continuously. Feel lives in the latency and the curve of response. UI budget: react within ~100ms; if real work takes longer, acknowledge instantly with motion (press-state, spinner-less progress hints) so control never feels lost.
- **Polish effects** — the non-functional touches that signal physicality: easing curves, micro-scale on press, spring on snap, a soft blip on state change. Rules: tiny, consistent (ONE easing family per surface), and attached to *state changes* — not ambient. Everything animated = nothing felt.
- **Simulated space & context** — feel arises from interaction between the controlled thing and its environment: a panel that slides respecting the scene's depth/blur, a drag that collides with edges, inertia that matches the world's gravity of motion. Context effects make the HUD feel *in* the world (our glass panels over the moving nebula) rather than pasted on.
- **Metaphor** — the object's dressing tells hands what to expect: handles look grabbable, dials look turnable; feel breaks when metaphor promises physics the response doesn't deliver.
- **Tuning by feel, verifying by measure** — iterate live with hands on the thing (Kimi: "game-feel I tune by flying the ship"); then verify budgets: input latency, frame cost of animations, motion durations (state changes ~120-250ms; entrances ~200-350ms; never over ~400ms for interface acts).
- **Live-data motion** — for readings that change on their own (aurora counts, satellite drift): change must be *visible but calm* — tween values, fade swaps, pulse ONCE on significant change. Teleporting numbers read as glitches; perpetual pulsing reads as alarm.

## Applied to our surfaces
- Field Lens tick updates: tween count changes over ~200ms; pulse the row accent once when a value crosses a threshold (aurora obs-time going stale → one amber pulse, then quiet).
- Panel open/close: one spring family shared by ALL hudl panels (Kimi owns this — a `hudl-motion` token set: durations, easings, scale factors).
- Drag: panels carry slight inertia + edge resistance = mass. Mass makes glass feel real.
- The cog's hover-rotate is correct polish: tiny, physical, on interaction only.

## Key Takeaways
1. Latency IS the feel; 100ms or acknowledge.
2. One easing family per surface; polish on state changes only.
3. Panels are objects in the world — give them mass, edges, and context.
4. Live values move calmly: tween, single pulse, settle.
5. Tune with hands, verify with numbers.

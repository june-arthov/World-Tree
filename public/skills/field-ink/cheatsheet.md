# The Panel Checklist — run against EVERY panel before it ships
*(Kimi's requested decision-rule form. HUD chips, outliner rows, readouts, dialogs — all of it.)*

## The 60-second audit
1. **Erase pass** — for each border, background, divider, icon, badge: *if I delete this, is anything lost?* No → delete. (Data-ink ratio ↑)
2. **Shout check** — is any distinction louder than it needs to be? Saturated fills where a hue-whisper would do? Reduce to the smallest effective difference.
3. **Three-layer check** — squint. Do you see: quiet ground / readable data / few bright now-things? If everything is equally bright, nothing is important.
4. **Gap check (1+1=3)** — do the spaces BETWEEN elements form stripes/boxes you didn't design? Adjust spacing/rules until negative space is calm.
5. **Row anatomy check** — are repeated items (rows, chips, cards) EXACTLY the same anatomy so differences pop? (Small multiples law: learn once, read forever.)
6. **Two-distance check** — glance from far: does a macro pattern read? Lean in: is every micro detail inspectable? Design both or it fails one audience.
7. **Mute-number check** — every number: compared to what? since when? Add a sparkline, delta, or reference value — or justify its solitude.
8. **Lie check** — do visual sizes match data sizes? No drama-axes, no area-for-linear.
9. **Latency check** — every interaction answers within ~100ms (or acknowledges with motion). Feel = input→response time.
10. **Polish check** — do state changes ease/spring consistently (one easing family per panel)? Tiny, consistent, physical.

## Density rules of thumb
| Situation | Rule |
|---|---|
| Tempted to paginate | shrink + multiply first; hide only what's truly rare |
| Label + icon + color all saying the same thing | keep ONE (redundant data-ink dies) |
| Grid needed? | prefer whitespace alignment; if grid, make it barely-there |
| Live value updating | motion carries meaning — change should be *seen* but not *shout* (fade/tween, never teleport) |
| Color for categories | few hues, muted; reserve saturation for state/alerts |
| Text in panels | one mono/data face + one label face max; weight & size do hierarchy, not more fonts |
| Dark HUD over bright scene (our case) | translucency + blur = the ground layer; data in light ink; accents in the signal color only |

## Tells & smells
- A legend needed to decode a small panel → **encode directly on the data (label the thing, not the key)**
- Border-inside-border-inside-border → **chrome cancer; one edge max**
- Everything animated → **nothing felt; animate state changes only**
- The panel looks great empty and terrible full → **designed for the demo, not the data; design at max density first**
- "We'll add a settings page for density" → **you're exporting your design job to the user**
- A number that never changes shown live → **it's a label, not a reading; demote it**

## The one-line law
**Above all else, show the data — quietly, densely, honestly, and fast.**

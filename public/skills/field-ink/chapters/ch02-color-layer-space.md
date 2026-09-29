# Chapter 2: Color, Layers, Space
*(Tufte school — Envisioning Information territory: smallest effective difference, layering/separation, small multiples, micro/macro, color. Commons notes; fold in the book for the map/typography cases.)*

## Core Idea
Density is achieved not by cramming but by SEPARATING — putting information on visually distinct layers so many things coexist without fighting. The master move is restraint: the smallest visual difference that still works.

## Frameworks
- **Smallest effective difference** — make distinctions as quiet as possible while remaining clear. Quiet distinctions stack; loud ones crowd each other out. A dense display is a budget of loudness: spend it only where decisions happen.
- **Layering & separation** — three working layers: **ground** (context: muted, receding — our translucent navy), **data** (readable ink), **accent** (the few live/alert elements in signal color). Value (light-dark) separates layers; hue distinguishes categories WITHIN a layer. Never use boxes to do what value can.
- **1+1=3** — two marks side by side create a third: the space between. Unmanaged gaps form phantom stripes and boxes (the classic: heavy gridlines turning a table into a cage). Cure: remove rules, let alignment and whitespace structure the eye.
- **Small multiples** — repeat one well-designed miniature per item, identical anatomy, varying only in data. The eye learns the format once, then reads dozens instantly. This is the deep design of outliners, satellite constellation legends, shell ladders.
- **Micro/macro reading** — a great display is a landscape: from afar, a shape (which subsystems are hot?); up close, a text (what exactly is this satellite?). Both are designed, not accidental. Macro comes from consistent position/color mapping; micro from inspectable detail that never breaks the macro pattern.
- **Color discipline (Imhof rules, Tufte-endorsed)**: large areas → muted/grayed; small marks → may be strong; pure bright colors only in small amounts against quiet grounds; never large bright fields adjacent.
- **Escaping flatland** — the screen is 2D but the data isn't; get dimensions back via small multiples (one per slice), layering, motion-over-time, and linked micro views — not fake 3D.

## Applied to our surfaces
- Our HUD glass (translucent dark + blur) is a correct **ground layer** — keep data ink light-on-dark, reserve the cyan glow for accent-layer only (currently some panels spend cyan on borders AND labels AND values — budget it).
- Constellation heraldry (GPS gold, GLONASS coral…) = hue-within-data-layer, correctly muted at small sizes; aurora points = accent layer earned by being live.
- The Lens outliner rows are small multiples — lock the anatomy: `icon name ....... stat [verbs] eye` and never vary it per row.

## Key Takeaways
1. Loudness is a budget; spend it at decision points only.
2. Value layers, hue categorizes, boxes almost never.
3. Watch the gaps — negative space is a mark you're also drawing.
4. Identical row anatomy = free reading forever.
5. Design the squint-view and the lean-in view as two deliberate displays.

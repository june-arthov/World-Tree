# 🥽 QUEST FIELD-TEST GUIDE — The Round Table

Everything below was built + cold-verified from the console; the ONE thing only you can do is
**see/hear/feel it on the headset**. Go in order. For each step: note ✅ works / ⚠️ weird / ❌ broken,
and tell me the step number + what you saw.

---

## 0. Get in (90 seconds)
1. On the Quest, open the **browser** (Meta Quest Browser).
2. Go to **`xibudojo.com/roundtable`**.
3. Type a name → **▶ TAKE A SEAT**.
4. Allow the **mic** when asked (for voice).
5. Tap **🥽 Enter VR** (bottom-right).
   - ✅ expect: you drop into the circular room — HDRI sky, a 3-step podium + table in the centre, 8 seats in a ring, a 📻 radio console on one side, a 🖥 terminal console on the other.

## 1. Hands (the bug you hit — verify it's fixed)
6. **With controllers in hand:** look at your hands.
   - ✅ expect: **blue spectral gloves** riding each controller + a toast "🎮 controllers — blue gloves on". (Before, you saw only two lines and no hands.)
7. **Put the controllers down**, raise your bare hands (hand-tracking).
   - ✅ expect: hands flip to **glowing blue joint-dots** + a toast "🖐 hand-tracking — spectral hands on".
8. Tap the **🩺 chip** (bottom-right) → it should name your live hand mode + joints.
   - ❌ if you still see no hands in EITHER mode → tell me "step 6/7 no hands" + which mode.

## 2. Move around
9. Push the **thumbstick** → you fly (dolphin glide, pitch to climb/dive). Trigger = boost.
   - ✅ expect: smooth flight, floor doesn't clip.

## 3. The wrist-palette (the wheel of doors)
10. Point your free hand at the **✋ on your other wrist** and **pinch** (or tap **🖐 Palette** on the flat HUD).
    - ✅ expect: a **beep** + a carousel blooms: 🧠 Mind-node · 🌐 Sky · 📻 Radio · 🖥 Terminal · 💬 Chat · 🖥️ Screen · 🖼 Media.
11. ◀▶ to spin, pinch one to choose.

## 4. The mind-map (the table's purpose)
12. Tap **🧠 Node** (HUD) or the palette 🧠 → type a title → a card floats over the table.
13. Make a 2nd node, then **point+pinch one card, then another** → a line links them.
14. Grab a card and move it → the line follows.
    - ✅ expect: cards + links; ⚠️ tell me if linking double-fires or a card won't grab.

## 5. The radio 📻 (your audio theme)
15. Point+pinch the **📻 console** (or palette 📻 / HUD 📻).
    - ✅ expect: the **SUBSPACE RADIO** panel + the console's EQ bars.
16. Hit **▶** on the default "North Star Compass".
    - ⚠️ expect: it tries the Suno link and (because Suno is a web page, not a stream) **opens the Suno page / says paste an .mp3**. That's the honest fallback.
17. Hit **+ song URL**, paste a **direct .mp3 link**, ▶.
    - ✅ expect: it plays **in-scene** + the **waveform moves for real**. (Or **⬆ upload** a file from the headset.)
    - ❌ tell me if no sound, or the waveform is dead on a real file.

## 6. The terminal 🖥 (grab + open)
18. **Grab** the 🖥 terminal console (pinch-drag) → it should move on the table.
19. **Point+pinch** it → the **real /devterm** opens on your HUD (dom-overlay).
    - ✅ expect: the live console panel; the 3D screen lamp goes **LIVE**.
    - note: you type into the HUD panel (⌨ vrkeys for an on-screen keyboard in VR). The 3D screen is the anchor, not the live pixels — by design (it's a root shell, kept safe).

## 7. Environment 🌐 (the sky)
20. Palette 🌐 or HUD 🌐 → the **ENVIRONMENT** panel.
21. Try presets (🌅/🌆/🌌), the **rotation** + **exposure** sliders, and **⬆ Upload HDRI** if you have one.
    - ✅ expect: sky changes; rotation spins the dome.

## 8. 🤝 THE BIG ONE — bring a friend (the whole point)
22. Get a 2nd person (phone or headset) to open **`xibudojo.com/roundtable`** + take a seat.
    - (or tap 📨 **Invite** in-scene to copy the link.)
23. ✅ expect: you **see each other** as blue-handed avatars, **hear each other** (spatial — louder up close), and **a node one of you places appears for the other**.
    - ❌ this is the meeting — if you can't see/hear each other, tell me immediately (it's the north-star bug class).

## 9. Travel together
24. Tap 🌀 **Worlds** → "🫂 bring everyone" → pick a world → you both travel.

---

## How to report back
Fastest: just tell me **the step numbers** that were ⚠️/❌ and one line each on what you saw
(e.g. "step 17 no sound", "step 23 couldn't hear Mark"). ✅ steps need no detail.
That turns the "owed" list into either Q.E.D. or the next fix.

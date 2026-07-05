# Plan 49 — The Dojo Gate: the landing page becomes the entrance to Sifu Xibu's Dojo

> Mark's vision for the public front door (xibudojo.com landing). Rebrand the hero from "World-Tree OS /
> VPS control portal" into the **Sifu Xibu Dojo** — a training ground for cadets. Asian bamboo + torn red
> fabric + scrolls + paw prints; orange/yellow highlights on deep black-blue; a Japanese-style display feel;
> unwrapping text animations, hover distortions, background-fabric interaction, sparkles. SAFE + reversible:
> edit ONLY the `#landing-view` hero (scoped `.dojo-*` CSS); the login/dashboard/router are untouched.
> Ties [[agent-sifu-xibu]] [[dreamball-onboarding-plan]] [[oracle-wish-loop]] (ranks/quests).

## The copy (Sifu's welcome)
- Eyebrow: **⛩ SIFU XIBU DOJO**
- Title: **Training grounds for the Sovereign Generation** — *Liberation Battalion · Troops Academy*
- Welcome: **WELCOME, CADET.** Rise through the ranks — belts and medallions of virtue — and wander the
  skill-scroll libraries.
- CTA button: **⛩ ENTER THE DOJO →** (routes to login — the way in). Secondary: **the skill-scrolls** (→ features).

## The aesthetic (scoped .dojo-*)
- **Palette**: deep black-blue base (`#070a12` / `#0c1220`), **orange** (`#ff8a34`) + **yellow** (`#ffcf4d`)
  highlights, torn-**red** fabric (`#8b1e1e`/`#c0392b`).
- **Bamboo**: vertical bamboo-stalk borders (CSS gradients + node segments) framing the hero.
- **Torn red fabric**: a banner strip behind the title (clip-path torn edges, subtle cloth texture via
  layered gradients).
- **Scrolls**: rolled-scroll motifs at the edges (CSS) evoking the skill-scroll libraries.
- **Paw prints**: faint 🐾 dog paw-prints scattered in the margins (low-opacity, drifting).
- **Font**: a strong display stack (serif/impact + heavy letter-spacing) evoking brush/dojo signage; a real
  self-hosted brush font is a later polish (avoid a new external dep).

## The effects (progressive, all CSS/light-JS, no heavy engine)
- **Unwrap/reveal**: the title letters/words unwrap in on load (staggered clip/opacity/translate keyframes).
- **Sparkles**: a handful of twinkling sparkle motes (CSS keyframes or a tiny canvas), here and there.
- **Hover distortion**: hovering the title/CTA warps subtly (CSS transform/skew + text-shadow bloom).
- **Background-fabric interaction**: the backdrop reacts to the mouse (CSS custom-prop `--mx/--my` set on
  pointermove → a radial glow / parallax shift on the fabric layers). Deeper WebGL cloth-sim = future.

## Build phases
- **L-D1** — copy + `ENTER THE DOJO` button + palette + font (the rebrand; safe, high-value).
- **L-D2** — the aesthetic layer (bamboo frame · torn red fabric banner · scrolls · drifting paw prints).
- **L-D3** — effects (unwrap animation · sparkles · hover distortion · mouse-reactive fabric).

## Safety
Scope every rule under `.dojo-*` / `#landing-view .dojo-hero` so nothing leaks into login/dashboard.
Keep the router CTA (`router.navigate('login')`). Bump `css`/inline as needed. It's the PUBLIC front door +
git-reversible — verify: `/` serves 200, console is clean, `ACCESS PORTAL`/login still routes. Confirm the
tone with Juna (owner) since it's outward-facing; reversible in one `git revert` if the rebrand needs tuning.

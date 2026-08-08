# Epinoia → Forge: skydome and onion-layer merge study

Master's ask: study the skydome / sky-sphere system in `git@github.com:aetherpunk108/epinoia.git`, which also
carries an onion-layer system for composing media with layers and outliners, and explore what could merge
into the forge.

## Status: epinoia has NOT been read

Both deploy keys on this box are refused:

```
git ls-remote git@github.com:aetherpunk108/epinoia.git → ERROR: Repository not found
```

`ssh -T git@github.com` authenticates as **june-arthov**, not `aetherpunk108` — and GitHub returns
"Repository not found" (never "permission denied") for a private repo the key cannot see, so this is an
access boundary, not a missing repo. It is the same boundary that has blocked the DREAMBALLS migration.

**To unblock, add one of these as a deploy key on `aetherpunk108/epinoia` (read-only is enough):**

| key | public key | fingerprint |
|---|---|---|
| worldtree | `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIArKz9KowXVVYOOr28+8faHA/03ymE0/TXCn0x8PKyM7` | `SHA256:vwmXncVVZK8ZLvzxgaLvQBof82/5lERScJJeppz4eOk` |
| dreamballs | `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOYeciuadezdD59mHecVADJpU6v5JK2RAnUxhrEY4Ary` | `SHA256:kuCwmENP3OJnN8tJ/A7Lgco5LVWRt/kLR6rI8iDtsPI` |

Making it public briefly, or dropping a zip into `public/dropzone/`, works equally well.

## What the folder listing alone already tells us (2026-08-08)

Master supplied the directory listing of `C:\Users\XIBU\work\aepinoia\`. The listing is not the code, so
everything here is **inference from structure**, flagged as such — but one inference matters a lot and one
item is a real defect.

```
.venv  assets  config  core  data  docs  lab  memory  public  scripts  server  src  ui
.env.example  .gitignore  .python-version  CLAUDE.md  pyproject.toml  README.md  uv.lock  .git  .omc
CUsersXIBU.claudeclaude-notify-signalsnotification
CUsersXIBU.claudeclaude-notify-signalsstop
```

**It is a Python project, managed by `uv`** — `.python-version`, `pyproject.toml`, `uv.lock`, `.venv`. That
is the inference that changes the merge story: this study previously assumed a JS/three.js app like the forge,
and it is not one. The forge is a single 7,873-line static HTML file with CDN globals; aepinoia has a
**`server/` and a `src/` and a `ui/` and a `public/`**, which is a built or served application with a backend.

So "merge aspects into the forge" almost certainly means porting **ideas and client-side code** out of `ui/`
and `public/`, not the server. Two things follow:

- The skydome and layer code is most likely in `ui/` or `public/` or `src/`. Those are the folders worth
  reading first, and `.venv`, `data/` and `assets/` are almost certainly not.
- If any of the layer logic lives on the **Python side**, it is not portable to the forge at all — it would
  have to be reimplemented, and that is a very different piece of work from lifting a module. Worth
  establishing early rather than discovering halfway.

Other structure worth noting: `memory/` and `CLAUDE.md` mean it is also a Claude-Code-driven project, so its
docs may already explain the layer model in prose — `docs/` and `README.md` could be the fastest route in.
`lab/` suggests experiments that may not represent the shipped design. `.omc` is unrecognised.

### A real defect visible in the listing

```
CUsersXIBU.claudeclaude-notify-signalsnotification
CUsersXIBU.claudeclaude-notify-signalsstop
```

These are `C:\Users\XIBU\.claude\claude-notify-signals\notification` and `…\stop` with **every path
separator stripped**, written as literal filenames into the project root. Something — almost certainly a
notification hook — is building a path by concatenation without separators, or is passing a Windows path
through something that strips backslashes. They are litter, they will keep reappearing, and they are safe to
delete once the hook is fixed. Worth mentioning because it is invisible until someone lists the folder, and
master just did.

## Getting it here — the fastest route

The library endpoint accepts a **zip up to 80 MB** and `public/dropzone/` is already in use. From PowerShell,
this takes the folders that matter and leaves out the ones that would blow the limit:

```powershell
cd C:\Users\XIBU\work\aepinoia
Compress-Archive -Path ui,public,src,core,docs,server,README.md,CLAUDE.md,pyproject.toml `
                 -DestinationPath $env:TEMP\aepinoia-code.zip -Force
```

`.venv` (huge), `.git`, `data` and `assets` are deliberately excluded. If that still exceeds 80 MB, `ui`,
`public` and `docs` alone are enough to answer every question in this study.

A read-only deploy key on the repo remains the cleaner option — it stays current, whereas a zip is a snapshot.

**Everything below is therefore about the MERGE TARGET — what already exists here, verified by reading it.**
The epinoia column is a list of questions to ask the code, not findings about it. Nothing here describes
epinoia; when it arrives, this doc gets a second half.

---

## What already exists here — three sky systems, two layer systems

### Sky/skydome — TWO different approaches already shipped

**1. The forge — procedural atmosphere.** `public/forge/index.html`

```js
function setSky(on, elevDeg){ if (!sky){ sky = new Sky(); sky.scale.setScalar(2000); scene.add(sky); ...
```

three.js's `Sky` (Preetham/Hosek daylight shader) at scale 2000, driven by a sun elevation. Separately,
`setEnvironment(env)` handles image-based lighting. Its World panel is already a full surface:

| control | what it does |
|---|---|
| `wd-env` | `none` · `🏠 studio (procedural)` · `🌄 HDRI (tree)` |
| `wd-sky` / `wd-skydrift` | procedural sky on/off, drift |
| `wd-sky-lib` / `wd-sky-grid` | a sky **library** with a grid picker |
| `wd-hdri-up` / `wd-hdri-file` | HDRI upload |
| `wd-envrot` / `wd-envint` / `wd-envblur` | rotation, intensity, blur (each with a live value readout) |

**2. The dreamfield — a textured skydome sphere.** `public/dreamfield/field-hdri.js`, 991 lines

```js
var geo = new T.SphereGeometry(DOME_R, 60, 40);
var mat = new T.MeshBasicMaterial({ side: T.BackSide, depthWrite: false, depthTest: false });
mesh.name = 'hdri-skydome';
```

An explicit inside-out sphere with `EquirectangularReflectionMapping` and a PMREM environment alongside it.
It carries what the forge's does not: **zoom and pan on the dome**, a crisp/blur texel toggle, **working EXR**
via an ES-module loader shimmed against the page's r128 (the forge has an EXR *stub* that refuses the file —
see below), and **video skies** on the dome itself.

**3. `public/farmforge/lib/field-sky-env.js`** — 171 lines, the shared thin layer.

**The gap runs both ways, which is the interesting part** — and one row of it is not a gap but a stub:

| | forge | dreamfield |
|---|---|---|
| procedural atmospheric sky | **yes** (`Sky`, sun elevation) | no |
| textured skydome sphere | via env map only | **yes**, explicit mesh |
| zoom / pan the sky | no | **yes** |
| EXR | **a stub that refuses it** — see below | **yes, working** |
| video sky | no (it has `VideoTexture`, but for a webcam *material*, not the dome) | **yes** |
| sky library + grid picker | **yes** | no |
| env rotation / intensity / blur | **yes** | partial |

#### The forge's EXR is an explicit TODO, and V01 already solved it

Checking the claim "the forge lacks EXR" turned up something better than a gap. The forge's picker *accepts*
the extension —

```html
<input id="wd-hdri-file" type="file" accept=".hdr,.exr,.jpg,.jpeg,.png,.webp,…">
```

— and then the code refuses it, twice, in as many words:

```js
if (/\.exr(\?|$)/i.test(url)) { toast('EXR not yet supported here — re-export as .hdr …') }
const applySky = (url, kind) => { if (kind === 'exr') { toast('EXR not yet supported — re-export as .hdr …') } }
```

So a forge user can pick an `.exr` and is told to go and re-export it. **`field-hdri.js` already loads EXR
successfully**, using an ES-module `EXRLoader` shimmed against the page's r128 globals
(`vendor/three-r128-shim.module.js`) — the exact obstacle that stub is standing in front of, already solved
on this box.

That makes it the highest-value merge candidate found so far, and it needs no epinoia at all: a bounded,
obviously-wanted capability, with a working implementation twenty metres away and a TODO marking the socket
it plugs into. Worth doing as its own patch, before and independently of anything epinoia brings.

### Layers — an onion already exists, and so does an outliner

**`public/dreamfield1/field-onion-layer.js`** — 11 nested shells, physically ordered, each with a colour, a
musical note and frequency, and a Schumann value:

| shell | base r | note / Hz | beyond Earth |
|---|---|---|---|
| D LAYER | 1.8 | C3 · 130.81 | |
| E LAYER | 3.5 | G3 · 196.00 | |
| F1 LAYER | 6.0 | C4 · 261.63 | |
| F2 LAYER | 9.5 | G4 · 392.00 | |
| PLASMASPHERE | 14.5 | C5 · 523.25 | |
| MAGNETOSPHERE | 21.0 | G5 · 783.99 | |
| VAN ALLEN | 30.0 | C6 · 1046.5 | deep |
| MAGNETOPAUSE | 42.0 | G6 · 1568.0 | deep |
| SOLAR WIND | 58.0 | C7 · 2093.0 | deep |
| CISLUNAR | 80.0 | G7 · 3136.0 | deep |
| LUNAR ORBIT | 104.0 | C8 · 4186.0 | deep |

Each shell is drawn twice — a `BackSide` fill and a wireframe — with per-shell **opacity** (`_lop`) and
**visibility** (`_lvis`) maps, a configurable blend mode, and the current shell pulsing. That is already an
onion-layer compositor: nested transparent surfaces, independently dimmed and hidden.

**The forge already has an outliner**: `#outliner` / `#outliner-rows`, with `rebuildOutliner()`,
`outlinerChildren()` and `markOutliner()` — 89 references across the file.

---

## So the real question is narrower than it looks

Both halves of what master describes already exist here in some form. The interesting question is not "does
the forge need an onion layer" but:

1. **Does epinoia's skydome do something neither implementation does?** The two here are a procedural
   atmosphere and a textured sphere. A third approach — layered/composited domes, a dome that blends several
   sources, a dome driven by the outliner — would be genuinely new.
2. **Does epinoia treat sky as a LAYER in the outliner** rather than as a World-panel setting? That is the
   structural difference worth stealing: the forge's sky is configuration, the onion's shells are objects.
   If epinoia composes sky *as media in a layer stack*, that reframes both.
3. **What does its outliner do that the forge's does not?** Blend modes per layer, groups, masks, ordering?

## Questions to put to epinoia when it opens

- How is the dome built — `Sky` shader, textured sphere, cubemap, or something layered?
- Is there more than one dome at once, and if so how are they composited (opacity, blend mode, mask)?
- Are sky layers rows in the outliner, or a separate panel?
- What does a "media layer" hold — image, video, shader, nested scene?
- Is layer state serialised, and in what shape? That decides whether it can round-trip through the forge's
  existing scene save.
- Does it depend on a three.js newer than r128? The forge and the dreamfield are both **r128 with CDN
  globals**, and that has already forced a shim once (`vendor/three-r128-shim.module.js` for EXRLoader).

## If a merge happens, the constraints are not negotiable

- **`FORGE-RULES.md` is committed law.** Edit from the CURRENT live file, `git diff` before writing back,
  merge rather than overwrite, and commit what ships. The forge changes several times a day and has already
  been clobbered once from a stale copy.
- **Agents produce patches; humans promote** (rule 4). A forge merge should arrive as a reviewed patch, not
  an autonomous write.
- **Announce a big forge pass before starting** (rule 5) — it is worked by several builders.
- **r128, CDN globals.** Anything assuming modern three.js module imports needs a shim or a rewrite.
- The lowest-risk first step is the opposite direction: prove the merged idea in
  `public/dreamfield1/` — which V01 owns outright and which already holds both the onion layer and the
  richer skydome — and only then propose a forge patch.

## Recommended first move — one of which needs no access at all

**Do this now, independently of epinoia:** port working EXR sky loading from `field-hdri.js` into the forge,
replacing the "not yet supported" toast. Small, self-contained, plainly wanted by whoever wrote the stub, and
it follows FORGE-RULES as a reviewed patch.

## And once access is granted

Read epinoia's dome and layer model against the table above, then pick the **one** thing it does that neither
system here does, and prototype only that in V01. A merge that carries everything at once into a 7,873-line
file that three people edit daily is how the July clobber happened.

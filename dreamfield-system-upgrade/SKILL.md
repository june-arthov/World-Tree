---
name: dreamfield-system-upgrade
description: >-
  Upgrade game UI, inventory, tool executor and quest system for Dreamfield.
provider: hermes-agent
# Tags in a simple list for clarity
# The skill is curated by the platform and is not pinned; we can modify it safely.
# Any future changes should be added under `references/` or `templates/`.
---
# Overview

This skill equips the project with:
1. **UI cleanup** – deduplicate CSS, reorganise HUD styles.
2. **Inventory system** – SQLite API (`/api/inventory`) and client modal.
3. **X10 concurrent tool executor** – thread‑pool wrapper with 10 permits.
4. **Quest extension** – 10 new quests defined in `data/quests.json`.
5. **Media sharing** – `/api/upload` stores files `public/media/<hash>.<ext>` and emits WebSocket events.

# Quick‑start
1. Add all `references/`, `templates/` and `scripts/` directories to your repository.
2. Bootstrap the server routes (`/api/inventory`, `/api/tools/run`, `/api/upload`).
3. Import `public/css/hud.scss` in your build pipeline.
4. Load `data/quests.json` into your quest engine.

# Reference files
- `references/upgrade_plan.md`
- `references/inventory_spec.md`
- `public/ui/inventory_spec.md` (public version)

# Templates (starter scaffolding)
- `templates/inventory.js`
- `templates/tool_executor.py`
- `templates/quest_loader.js`

# Scripts (verification snippets)
- `scripts/validate_inventory.js`

# Author
---

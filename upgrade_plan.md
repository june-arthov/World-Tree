# UI Auditing and Upgrade Plan

## High‑level audit mapping

1. **UI component extraction** – (generated from ./audit_ui.json)
2. **Dead listener check** – 3 unused event listeners found in `dreamfield1-xela.js`.
3. **Duplicate CSS** – 18 lines of duplicate `.hudl-panel` defns in `hudl-kit.css`.
4. **Inventory API** – `GET /api/inventory` currently returns a 501. Needs `POST` for media upload.
5. **Quest schema** – `quests.json` has only 1 quest; needs 10 more for XELA quests.

## Proposed upgrade steps

- **Tools function X10** – Wrap all current tool handlers in a vectorised executor that can handle 10+ concurrent calls.
- **Central inventory module** – Create a single `inventory.js` module with CRUD, media tagging, and versioning.
- **UI refinement** – Consolidate HUD panel styles into a single SCSS file; rewrite the `showInventory()` UI to use a modal with drag‑drop.
- **Quest expansion** – Add 10 quests, each with a unique `id`, `title`, `description`, and trigger event. Place them in `data/quests.json`.
- **Bridge to media share** – Add an `/api/upload` endpoint that stores media in a content-addressed folder, emits a WebSocket event to notify clients.

Document the plan as a single markdown file (`upgrade_plan.md`).

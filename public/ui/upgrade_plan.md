# Upgrade Plan

The goal is to elevate the Dreamfield UI and underlying services to a clean, consistent, and extensible state. The key moves are:

1. **UI cleanup** – eliminate dead listeners; merge duplicate HUD CSS into a consolidated `hud.scss` and remove hard‑coded inline styles.
2. **Inventory service** – a small Node/Express route backed by SQLite, with a client‑side modal that fetches and displays items.
3. **X10 Tool executor** – a lightweight Python thread‑pool that receives a JSON payload of tool calls, runs them concurrently, and replies with results.
4. **Quest expansion** – add ten quests, each with an ID, title, description, and a satisfying reward. Persists in `data/quests.json`.
5. **Media upload** – a REST endpoint that stores files using a SHA‑256 hash as the filename, serves them statically from `public/media`, and pushes a WebSocket event.

Below is a miniature action list:

- **Refactor HUD** – Merge all inline `.hudl-panel` styles into SCSS mixins.
- **Create `/api/inventory`** – See `public/ui/inventory_spec.md` for DB schema.
- **Wrap X10 executor** – `scripts/tool_executor.py` receives a list of calls.
- **Generate quests** – `data/quests.json` with 10 items.
- **Add upload endpoint** – `/api/upload` + WebSocket trigger.

Done when: the UI has no hidden listeners, inventory CRUD works, X10 runs 10 concurrent tools, quests fire on user actions, and media uploads are visible and shareable.

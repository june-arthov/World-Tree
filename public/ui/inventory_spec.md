# Technodocument

---

## 1. Inventory module
- Path: `public/ui/inventory.js` (or `/server/inventory.js`, if not already server‑side)
- API:
  - `GET /api/inventory` – JSON list of items
  - `POST /api/inventory` – add new item (multipart/form-data), returns 201 with JSON containing `id` and `url`
  - `DELETE /api/inventory/:id`
- Database: SQLite (`inventory.db`) with schema:
  ```sql
  CREATE TABLE items (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT,
    tags TEXT,
    hash TEXT,
    url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  ```
- Media: store under `public/media/<hash>.<ext>`; serve statically.

## 2. X10 tool executor
- Path: `scripts/x10_executor.py`
- Takes a list of tool calls (JSON) and kicks them into a thread pool of size 10.
- Returns a list of results and any errors.
- Integration: Expose via `/api/tools/run` POST.

## 3. Quest expansion
- File: `data/quests.json`
- Add 10 quests with id, title, description, required items, reward.

---

# Next Steps
- Implement inventory module.
- Implement X10 executor.
- Write migration for quests.
- Deploy and test on dev environment.

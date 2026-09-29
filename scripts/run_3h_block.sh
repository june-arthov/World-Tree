# scripts/run_3h_block.sh
#!/usr/bin/env bash

set -euo pipefail

# ---- Environment ----
export NODE_ENV=development
export HERMIT_SERVER_HOST=localhost
export HERMIT_SERVER_PORT=4300

# 0. Print start time
{ echo; echo "=== 3‑hour block started at $(date) ==="; } >> /var/log/dashboard_3h.log

# 1. Restart all services
{ echo "Restarting nginx and comm server"; }
sudo systemctl restart nginx
nohup node server/comm.js > /tmp/comm.log 2>&1 &

sleep 5

# 2. Commit UI patches (assumes already staged)
{ echo "Committing UI patches"; }
git add public/dreamfield1/index.html public/dreamfield1/board-xela.js public/ui/inventory/* scripts/x10_executor.py
 git commit -m "Hotfix: UI improvements, inventory, X10 executor"
 git push origin fable/session-2026-07-20

# 3. Sync wishes
{ echo "Syncing wishes"; }
python3 - <<'PY'
import sqlite3, pathlib, datetime
conn = sqlite3.connect('comm.db')
conn.execute('''CREATE TABLE IF NOT EXISTS wishes(
    id TEXT PRIMARY KEY,
    text TEXT,
    ts TEXT,
    done INTEGER DEFAULT 0
)''')
for f in pathlib.Path('wishes').iterdir():
    txt = f.read_text().strip()
    if txt:
        conn.execute('INSERT OR IGNORE INTO wishes(id, text, ts, done) VALUES (?,?,?,?)',
                     (f.stem, txt, datetime.datetime.utcnow().isoformat(), 0))
conn.commit()
print('Wishes synced')
PY

# 4. Alethia query
{ echo "Querying Alethia"; }
hermes chat -q "Alethia, suggest a direction for XELA orientation" > /tmp/alethia_response.txt
echo "Alethia reply:" && cat /tmp/alethia_response.txt

# 5. X10 executor test
{ echo "Running X10 executor test"; }
node scripts/start_x10_test.js

# 6. PM2 monitoring
{ echo "Starting PM2 monitor"; }
pm2 start server/comm.js --name comm-server
pm2 logs comm-server --lines 20 >> /tmp/pm2.log 2>&1

# 7. Archive
{ echo "Creating archive"; }
tar czf dashboard_v3-$(date +%Y%m%d%H%M%S).tar.gz .

# 8. Final status
{ echo "=== 3‑hour block finished at $(date) ==="; } >> /var/log/dashboard_3h.log

# End
echo "All done" >> /var/log/dashboard_3h.log


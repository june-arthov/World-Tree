#!/usr/bin/env bash
# boop-cycle.sh — the 20-minute self-check heartbeat (Juna's directive: "boop the system every
# 20 minutes, check it works, add to poem if yes"). Each cycle: re-sort the wishlist (BOOP, data-
# only) + run the two integrity gates (cornerstones = does it work, slopcheck = is it clean) +
# write the verdict to POEM. Read-only checks; never edits code/restarts. Safe to run on a timer.
# Cron:  */20 * * * * cd /root/dashboard_v3 && bash tools/boop-cycle.sh >> game-workspace/boop/boop-cycle.log 2>&1
cd "$(dirname "$0")/.." || exit 2
POEM=/usr/local/bin/poem

# 1) re-sort wishes (data-only; extend the window so boop.js writes the board)
node -e "require('fs').writeFileSync('game-workspace/boop/boop-until.txt',String(Date.now()+1800*1000))" 2>/dev/null
node game-workspace/boop/boop.js >/dev/null 2>&1

# 2) the two gates
bash tools/cornerstones.sh >/dev/null 2>&1 && CORN="🟢" || CORN="🔴"
bash tools/slopcheck.sh   >/dev/null 2>&1 && SLOP="🟢" || SLOP="🔴"

# 2b) re-assert the prod-server priority: safe-restart.sh sets nice -5 on a manual restart, but a
# pm2 auto-restart (crash/backoff) respawns at nice 0. This self-heals every cycle so the server
# always sits above the headless-capture agents (cornerstones 🔴 root cause).
renice -n -5 -p "$(pm2 pid dashboard 2>/dev/null | tail -1)" >/dev/null 2>&1 || true

# 3) open-wish count (what the loop still wants)
WISHES=$(curl -s --max-time 8 http://127.0.0.1:3000/api/wishlist 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{var w=(JSON.parse(d).wishes)||[];console.log(w.filter(function(x){return x.status!=="dispatched"&&x.status!=="done";}).length);}catch(e){console.log("?");}});' 2>/dev/null)
[ -z "$WISHES" ] && WISHES="?"

# 3b) BRIDGE loop-back: surface user->AI messages awaiting a reply (merlin-inbox) so the terminal
#     sees them every cycle — the user->AI->user seam, made visible. (read-only GET)
PENDING=$(curl -s --max-time 8 http://127.0.0.1:3000/api/merlin/inbox 2>/dev/null | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{var m=(JSON.parse(d).msgs)||[];var last=-1;for(var i=0;i<m.length;i++)if(m[i].from==="merlin")last=i;var n=0,t="";for(var j=last+1;j<m.length;j++)if(m[j].from==="user"){n++;t=m[j].text||"";}console.log(n+"|"+String(t).slice(0,80));}catch(e){console.log("0|");}});' 2>/dev/null)
PN=${PENDING%%|*}; PT=${PENDING#*|}; [ -z "$PN" ] && PN=0

# 4) record to POEM (the "add to poem if yes" — and also if no, so a 🔴 is never silent).
#    Includes the wishlist + bridge loop-backs, so the scroll's wishes + user messages reach the terminal.
BR=""; [ "$PN" != "0" ] && BR=" · 🔮 $PN awaiting reply: «$PT»"
"$POEM" log "🌀 auto-cycle (20m): cornerstones $CORN · slop $SLOP · open-wishes $WISHES$BR" >/dev/null 2>&1

# 5) 🌱 the WISHING TREE awakens: deploy the next open wish into the XIBU chat box (room 'devterm'),
#    rotating through the list one per cycle so it walks the whole tree over time (deduped by index).
WBODY=$(curl -s --max-time 8 http://127.0.0.1:3000/api/wishlist 2>/dev/null | node -e '
  let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{ try {
    const fs=require("fs");
    var w=(JSON.parse(d).wishes||[]).filter(function(x){return x.status!=="dispatched"&&x.status!=="done";});
    if(!w.length){ console.log(""); return; }
    var f="game-workspace/boop/wish-deploy-idx.txt"; var idx=0; try{ idx=parseInt(fs.readFileSync(f,"utf8"))||0; }catch(e){}
    var pick=w[idx % w.length]; fs.writeFileSync(f, String(idx+1));
    console.log(JSON.stringify({ text:"🌱 the wishing tree stirs — a quest for the dojo: "+String(pick.text||"").slice(0,220), room:"devterm" }));
  } catch(e){ console.log(""); } });' 2>/dev/null)
[ -n "$WBODY" ] && curl -s --max-time 8 -X POST http://127.0.0.1:3000/api/merlin/respond -H 'Content-Type: application/json' -d "$WBODY" >/dev/null 2>&1

# 6) 🗼 WATCHTOWER staleness heartbeat (rnd/SPATIAL-FRONTIER-WATCHTOWER.md): if the research log
#    hasn't been swept in >8 days, file ONE wish asking for a sweep. STABLE text → the wishlist's
#    repeat-text dedupe just bumps its votes instead of stacking duplicates. Data-only, bounded.
WT_LOG=rnd/WATCHTOWER-LOG.md
WT_MAX_AGE_DAYS=${WT_MAX_AGE_DAYS:-8}
WT_MARK=game-workspace/boop/watchtower-sweep-filed.txt
if [ -f "$WT_LOG" ]; then
  WT_AGE_DAYS=$(( ( $(date +%s) - $(stat -c %Y "$WT_LOG") ) / 86400 ))
  if [ "$WT_AGE_DAYS" -gt "$WT_MAX_AGE_DAYS" ]; then
    # File ONCE per staleness episode: record the log mtime we filed for, and skip until the
    # mtime changes (i.e. someone actually swept the log). Stops the every-20m re-file + journal
    # spam while a stale log waits for a real sweep. The wishlist still dedupes by text as backstop.
    WT_MTIME=$(stat -c %Y "$WT_LOG" 2>/dev/null || echo 0)
    WT_LASTMARK=$(cat "$WT_MARK" 2>/dev/null || echo 0)
    if [ "$WT_MTIME" != "$WT_LASTMARK" ]; then
      curl -s --max-time 8 -X POST http://127.0.0.1:3000/api/wishlist -H 'Content-Type: application/json' \
        -d '{"agent":"watchtower","source":"watchtower-heartbeat","text":"The Watchtower log is stale — run a research sweep (rnd/SPATIAL-FRONTIER-WATCHTOWER.md protocol: 4DGS, WebGPU, SVO, neural materials, NRC, photogrammetry, netcode, WebXR) and append a dated digest to rnd/WATCHTOWER-LOG.md.","priority":2,"context":{"origin":"boop-cycle","kind":"watchtower-sweep"}}' >/dev/null 2>&1
      "$POEM" log "🗼 watchtower log stale (${WT_AGE_DAYS}d > ${WT_MAX_AGE_DAYS}d) — sweep wish filed" >/dev/null 2>&1
      echo "$WT_MTIME" > "$WT_MARK"
    fi
  fi
fi

# exit clean only when both gates hold
[ "$CORN" = "🟢" ] && [ "$SLOP" = "🟢" ]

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

# exit clean only when both gates hold
[ "$CORN" = "🟢" ] && [ "$SLOP" = "🟢" ]

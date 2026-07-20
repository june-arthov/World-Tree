/**
 * Harvest Close-Loop Service
 * Watches for published forge scenes and marks corresponding wishes as done.
 * PHASE D: Close the Loop — scene publish → wish done → ring cut
 */
const fs = require("fs");
const path = require("path");
const SCENES_DIR = "/var/www/scenes";
const WISHLIST_URL = "http://127.0.0.1:3000/api/wishlist";
const POLL_INTERVAL = 60000; // every 60 seconds

let knownScenes = new Set();

function scanScenes() {
  if (!fs.existsSync(SCENES_DIR)) return;
  
  const dirs = fs.readdirSync(SCENES_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory());
  
  for (const dir of dirs) {
    const manifestPath = path.join(SCENES_DIR, dir.name, "manifest.json");
    if (!fs.existsSync(manifestPath)) continue;
    if (knownScenes.has(dir.name)) continue;
    
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      const wishId = manifest.wish_id;
      if (!wishId) { knownScenes.add(dir.name); continue; }
      
      // Mark the wish as done via API
      const http = require("http");
      const data = JSON.stringify({
        id: wishId,
        status: "done",
        scene_id: dir.name,
        scene_url: "https://dreamballz.com/forge/?scene=" + dir.name,
      });
      
      const req = http.request(WISHLIST_URL + "/update", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": data.length },
      }, (res) => {
        let body = "";
        res.on("data", d => body += d);
        res.on("end", () => {
          if (res.statusCode === 200) {
            console.log("[Harvest] Ring cut! Wish " + wishId + " → scene " + dir.name);
          }
          knownScenes.add(dir.name);
        });
      });
      req.on("error", () => { knownScenes.add(dir.name); });
      req.write(data);
      req.end();
    } catch (e) {
      knownScenes.add(dir.name);
    }
  }
}

// Initial scan
scanScenes();
setInterval(scanScenes, POLL_INTERVAL);

console.log("[Harvest] Close-loop active — watching " + SCENES_DIR + " for wish→scene links");

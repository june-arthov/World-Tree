# wt-forge MCP server

An MCP (Model Context Protocol) server that lets any AI **get into the World-Tree forge** — read
the live system and drive the unified job queue — over stdio. Implements JSON-RPC 2.0 directly (no
SDK dependency). This is the "agent drives the app via tools" pattern from `rnd/MIXAR-INGEST.md`,
scoped to our safe surface: **reads + registry-gated job enqueue only** — no arbitrary execution,
no secrets, no destructive ops.

## Run
```bash
node /root/dashboard_v3/mcp/wt-forge-mcp.mjs      # talks JSON-RPC on stdin/stdout; logs to stderr
# WT_BASE overrides the API base (default http://127.0.0.1:3000)
```

## Register (Claude Code / Claude Desktop)
Already wired in the repo's `.mcp.json`:
```json
{ "mcpServers": { "wt-forge": { "command": "node",
  "args": ["/root/dashboard_v3/mcp/wt-forge-mcp.mjs"], "env": { "WT_BASE": "http://127.0.0.1:3000" } } } }
```
Claude Code picks up `.mcp.json` on session start (approve it once, or `/mcp` to reconnect). Desktop
council AIs can spawn the same command.

## Tools (9)
| tool | what it does |
|------|--------------|
| `forge_health` | site health + Blender-bridge status in one call |
| `list_scenes` | published forge scenes (id, name, stats, glb_url) |
| `inspect_scene {sceneId}` | deep-inspect a scene's .glb server-side (meshes/tris/materials/draco/exts) via the queue |
| `list_job_types` | the job-queue handler catalog (name, params, availability) |
| `enqueue_job {type, params}` | enqueue a job (registered types only) → jobId |
| `get_job {jobId}` | poll a job's status/progress/result |
| `world_tree` | the World-Tree read-model: anatomy counts + canopy scapes |
| `list_wishes {limit?}` | recent wishes on the wishing tree |
| `bridge_status` | BLEEVR Docker Blender + relay + desktop-connected state |

## Extending
Add a tool to the `TOOLS` array in `wt-forge-mcp.mjs` — `{ name, description, inputSchema, run(args) }`.
New forge *jobs* (convert, ai-gen) come from registering handlers server-side (see
`server/services/forge-jobs.js`); they're then reachable here via `enqueue_job`/`get_job` with zero
changes to this server.

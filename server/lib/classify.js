// classify.js — the ONE taxonomy brain shared by the wishlist service + BOOP curator.
// (Was duplicated in boop.js; now a single source of truth — no sprawl.)
// Pure, no deps. Classifies a wish into Xibu's Dojo mythos realms, flags whether it
// serves the north-star (the meeting), detects placeholder noise, and computes heat.

const REALMS = [
  { key: 'cartograph', glyph: '🗺', name: 'Cartograph',  quest: 'chart a new map/scape/world',
    rx: /\b(map|scape|world|room|door|portal|level|terrain|world-?tree|navigat|atlas|biome)\b/i },
  { key: 'wayfare',    glyph: '🚂', name: 'Wayfare',     quest: 'open a path of travel & exploration',
    rx: /\b(travel|explore|journey|locomot|teleport|move|walk|fly|vehicle|path|tour|adventure)\b/i },
  { key: 'fellowship', glyph: '🤝', name: 'Fellowship',  quest: 'deepen a collaborative co-creative mission',
    rx: /\b(multiplayer|collab|co-?creat|presence|peer|avatar|voice|hand|head|mission|together|social|chat|emote|party)\b/i },
  { key: 'forge',      glyph: '🎨', name: 'Forge',       quest: 'sharpen a tool of making',
    rx: /\b(build|edit|creat|tool|asset|upload|model|glb|sculpt|paint|brush|shader|effect|post-?process|camera)\b/i },
  { key: 'dreamfield', glyph: '🔮', name: 'Dreamfield',  quest: 'advance the 4D spatial dream (DGS / splats / render)',
    rx: /\b(4d|dgs|gaussian|splat|render|nanite|lod|ibl|hdri|volumetric|spatial|dream\.?ball|eevee|webgpu)\b/i },
  { key: 'sifu',       glyph: '🐕', name: 'Sifu',        quest: 'tend the mythos, lore & agents',
    rx: /\b(merlin|percy|sifu|archimedes|drxr|dr xr|alethia|npc|bot|lore|mythos|persona|agent|council|story)\b/i },
  { key: 'foundation', glyph: '🔧', name: 'Foundation',  quest: 'reinforce the base (fix / infra / classify)',
    rx: /\b(fix|bug|infra|server|perf|optim|stable|terminal|console|auth|deploy|encapsul|classif|refactor|cleanup)\b/i },
];

// north-star: multiplayer VR-in-browser + collaboration tools — the MEETING.
const MEETING_RX = /\b(multiplayer|collab|co-?creat|presence|peer|avatar|voice|hand|head|together|social|whiteboard|shared|mission|party|emote|meet)\b/i;

// placeholder / NPC-tap text that isn't a real quest yet (a seed, not a quest).
const NOISE_RX = /^(yes|no|test|ok|hi|something to (fix|test)|a rendering or engine upgrade|knowledge or lore to add|wants an upgrade here|✨? ?idea for the room.*|.*\bidea for the room\b.*)$/i;
const stripTags = s => String(s || '').replace(/\[[^\]]*\]/g, '').replace(/[✨★🐛🜲🌀]/g, '').trim();

function realmsFor(blob) {
  const hits = REALMS.filter(r => r.rx.test(blob)).map(r => r.key);
  return hits.length ? hits : ['sifu']; // unclassifiable → a story seed Sifu tends
}
function isMeeting(blob) { return MEETING_RX.test(blob); }
function isNoise(title, body) { const core = stripTags(body || title); return core.length < 12 || NOISE_RX.test(core); }

// heat: the prioritization signal. user priority (1-5) × meeting boost × recency × votes.
function heat({ priority = 1, meeting = false, votes = 0, ageHours = 0, status = 'pending' }) {
  if (/done|complete/i.test(status)) return 0;
  let h = (Number(priority) || 1) * 10;          // base from user priority
  if (meeting) h *= 1.6;                          // north-star boost
  h += (Number(votes) || 0) * 8;                  // tribe votes
  h *= Math.max(0.4, 1 - ageHours / 720);         // gentle 30-day decay (fresh rises)
  if (/dispatched/i.test(status)) h *= 0.5;       // in-flight, lower
  return Math.round(h);
}

// enrich a raw wish into the stored schema (idempotent — safe to re-run).
function enrich(w, now) {
  const title = (w.title || w.name || '').toString().trim();
  let body = (w.description || w.text || w.detail || '').toString().trim();
  if (!title && body && !w.title) w.title = body.replace(/\s+/g, ' ').split(' ').slice(0, 7).join(' ');
  const blob = [w.title, body, (Array.isArray(w.tags) ? w.tags.join(' ') : w.tags), w.source, w.agent, w.council, w.category].filter(Boolean).join(' ');
  const realms = realmsFor(blob);
  const meeting = isMeeting(blob);
  const seed = isNoise(w.title || '', body);
  const created = w.time || w.created || w.createdAt;
  const ageHours = created ? Math.max(0, ((now || Date.now()) - new Date(created).getTime()) / 3.6e6) : 0;
  const votes = Number(w.votes) || 0;
  const priority = Number(w.priority) || 1;
  const status = w.status || (seed ? 'seed' : 'pending');
  return Object.assign({}, w, {
    realm: realms[0], realms, meeting, seed, votes, priority, status,
    heat: heat({ priority, meeting, votes, ageHours, status }),
  });
}

module.exports = { REALMS, realmsFor, isMeeting, isNoise, stripTags, heat, enrich };

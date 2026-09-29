// myscape — golden thread CLI (Phase 2: tributaries + Strand 2 comms)
// join / heartbeat / push / list / pull / sync / say / listen
import { generateKeyPairSync, sign, verify, createHash, createPrivateKey, createPublicKey, createCipheriv, createDecipheriv, randomBytes, hkdfSync, diffieHellman } from 'crypto'
import { brotliCompressSync, brotliDecompressSync } from 'zlib'
import { readFile, writeFile, mkdir, readdir, appendFile } from 'fs/promises'
import { watch } from 'fs'
import { homedir, hostname, loadavg, freemem, totalmem, uptime, platform } from 'os'
import { execFileSync } from 'child_process'
import path from 'path'
import WebSocket from 'ws'

const CFG_DIR = path.join(homedir(), '.myscape')
const cfgPath = (f) => path.join(CFG_DIR, f)

// One machine can host several node daemons: MYSCAPE_NODE=devterm1 selects
// config-devterm1.json instead of the default config.json.
function configFile() {
  const node = process.env.MYSCAPE_NODE
  return node ? `config-${node}.json` : 'config.json'
}

async function loadConfig() {
  try { return JSON.parse(await readFile(cfgPath(configFile()), 'utf8')) } catch { return null }
}

function signPayload(key, data) {
  const hash = createHash('sha256').update(data).digest()
  return sign(null, hash, key).toString('base64')
}

function verifySignature(pubkeyB64, data, sigB64) {
  try {
    const key = createPublicKey({ key: Buffer.from(pubkeyB64, 'base64'), format: 'der', type: 'spki' })
    const hash = createHash('sha256').update(data).digest()
    return verify(null, hash, key, Buffer.from(sigB64, 'base64'))
  } catch { return false }
}

// --- X25519 hybrid E2E encryption (Phase 1 content encryption) ---
// Ephemeral ECDH + HKDF-SHA256 → AES-256-GCM. Recipient decrypts with its own X25519 key.
const KDF_INFO = 'myscape-golden-thread-v1'

function x25519PublicFromX(x) {
  return createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x }, format: 'jwk' })
}

async function encryptFor(recipientX, plaintext) {
  const eph = generateKeyPairSync('x25519')
  const ephemeralX = eph.publicKey.export({ format: 'jwk' }).x
  const recipientPub = x25519PublicFromX(recipientX)
  const ss = diffieHellman({ privateKey: eph.privateKey, publicKey: recipientPub })
  const key = Buffer.from(hkdfSync('sha256', ss, Buffer.alloc(0), KDF_INFO, 32))
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  return { ciphertext, ephemeralX, iv, tag }
}

function decryptFor(ownPrivJwk, ephemeralX, iv, tag, ciphertext) {
  const ownPriv = createPrivateKey({ key: ownPrivJwk, format: 'jwk' })
  const ephPub = x25519PublicFromX(ephemeralX)
  const ss = diffieHellman({ privateKey: ownPriv, publicKey: ephPub })
  const key = Buffer.from(hkdfSync('sha256', ss, Buffer.alloc(0), KDF_INFO, 32))
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

// Delivery with retry: transient network errors + 5xx retry with exponential backoff
// (Phase 1 metric = 100% sync success rate; retry is what makes that real).
async function pushWithRetry(url, opts, attempts = 3) {
  let lastErr
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, opts)
      if (res.status < 500) return res
      lastErr = new Error('HTTP ' + res.status)
    } catch (e) { lastErr = e }
    if (i < attempts - 1) await new Promise(r => setTimeout(r, 500 * 2 ** i))
  }
  throw lastErr
}

// --- Outbox (Phase 5: offline mode) ---
// A durable queue of golden-thread actions that failed to deliver. One JSON line per
// action: {kind, payload, attempt, next_at}. The daemon's flush loop (and `myscape flush`)
// re-attempts each entry with exponential backoff and removes the line on success, making
// an offline node eventually consistent. sha256 dedup on the receiving media-sync route
// makes a replayed push idempotent. Keyed per node so co-hosted daemons don't clash.
const outboxPath = (nodeId) => cfgPath('outbox-' + nodeId + '.jsonl')

async function enqueueOutbox(nodeId, kind, payload) {
  const line = JSON.stringify({ kind, payload, attempt: 0, next_at: new Date().toISOString() }) + '\n'
  await appendFile(outboxPath(nodeId), line)
}

// Push one media-sync action (brotli + node signature). Returns { ok, hash } where hash is
// null if the file is gone (nothing left to deliver → treat as success/drop).
async function deliverMediaSync(cfg, key, rel, abs) {
  let raw
  try { raw = await readFile(abs) } catch { return { ok: true, hash: null } }
  const hash = createHash('sha256').update(raw).digest('hex')
  const bytes = brotliCompressSync(raw)
  const sig = signPayload(key, bytes)
  const fd = new FormData()
  fd.append('file', new Blob([bytes], { type: 'application/octet-stream' }), rel.replace(/\//g, '_'))
  try {
    const res = await pushWithRetry(`${cfg.host}/api/golden-thread/media/sync`, { method: 'POST', headers: { 'x-node-id': cfg.node_id, 'x-signature': sig, 'x-encoding': 'br' }, body: fd })
    return { ok: res.ok, hash }
  } catch { return { ok: false, hash } }
}

// Re-attempt every due outbox entry; drop successes, back off failures. Returns count flushed.
async function flushOutbox(cfg, key, log = console.log) {
  const file = outboxPath(cfg.node_id)
  let lines
  try { lines = (await readFile(file, 'utf8')).split('\n').filter(Boolean) } catch { return 0 }
  const now = Date.now()
  const remaining = []
  let flushed = 0
  for (const line of lines) {
    let entry
    try { entry = JSON.parse(line) } catch { continue }
    if (new Date(entry.next_at || 0).getTime() > now) { remaining.push(line); continue }
    let ok = false
    if (entry.kind === 'media_sync') {
      const r = await deliverMediaSync(cfg, key, entry.payload.rel, entry.payload.abs)
      ok = r.ok
    } else {
      ok = true // unknown kind: drop rather than retry forever
    }
    if (ok) { flushed++ }
    else {
      entry.attempt = (entry.attempt || 0) + 1
      const delay = Math.min(60 * 1000 * 2 ** entry.attempt, 60 * 60 * 1000) // 1m..1h backoff
      entry.next_at = new Date(now + delay).toISOString()
      remaining.push(JSON.stringify(entry))
      log('outbox: ' + entry.kind + ' ' + (entry.payload.rel || '') + ' still failing (attempt ' + entry.attempt + ', retry ' + new Date(entry.next_at).toISOString() + ')')
    }
  }
  await writeFile(file, remaining.length ? remaining.join('\n') + '\n' : '')
  return flushed
}

function wsBase(host) { return host.replace(/^http/, 'ws') }

async function commsConnect(cfg) {
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const ws = new WebSocket(`${wsBase(cfg.host)}/ws/comms`)
  await new Promise((resolve, reject) => {
    ws.on('open', () => {
      const ts = new Date().toISOString()
      ws.send(JSON.stringify({ type: 'auth', node_id: cfg.node_id, timestamp: ts, signature: signPayload(key, cfg.node_id + ':' + ts) }))
    })
    ws.on('message', d => { try { if (JSON.parse(d.toString()).type === 'ready') resolve() } catch {} })
    ws.on('error', reject)
  })
  return ws
}

// --- Desktop daemon (Phase 2): one always-on background service per personal node ---
// Beats the registry with a fresh signed heartbeat on an interval (so the node stays
// alive with a real last_heartbeat), optionally watches a folder and auto-syncs it, and
// signs off with a final `offline` beat on SIGINT/SIGTERM. Reports real machine state
// (loadavg, mem, uptime, hostname) so the Phase 3 dashboard has something true to paint.
async function sendHeartbeat(cfg, key, status) {
  const load = (loadavg()[0] || 0)
  const body = JSON.stringify({
    node_id: cfg.node_id,
    timestamp: new Date().toISOString(),
    status: status || 'online',
    load: +load.toFixed(3),
    loadavg: loadavg().map(n => +n.toFixed(3)),
    mem_used_pct: Math.round((1 - freemem() / totalmem()) * 100),
    uptime_s: Math.round(uptime()),
    hostname: hostname(),
    platform: platform(),
  })
  const sig = signPayload(key, body)
  return fetch(`${cfg.host}/api/registry/heartbeat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-node-id': cfg.node_id, 'x-signature': sig },
    body,
  })
}

const cmd = process.argv[2]

if (cmd === 'join') {
  const [, , , host, nodeId] = process.argv
  if (!host || !nodeId) { console.error('usage: myscape join <host> <node_id>'); process.exit(1) }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const pubkey = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
  const enc = generateKeyPairSync('x25519')
  const encPrivJwk = enc.privateKey.export({ format: 'jwk' })
  const encPubX = enc.publicKey.export({ format: 'jwk' }).x
  await mkdir(CFG_DIR, { recursive: true })
  await writeFile(cfgPath(nodeId + '.pem'), privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600 })
  await writeFile(cfgPath(nodeId + '.x25519.json'), JSON.stringify(encPrivJwk), { mode: 0o600 })
  await writeFile(cfgPath('config.json'), JSON.stringify({ node_id: nodeId, host, pubkey, enc_pubkey: encPubX }, null, 2))
  console.log('joined as ' + nodeId)
  console.log('pubkey: ' + pubkey)
  console.log('enc_pubkey: ' + encPubX)
  console.log('ask an existing node to vouch for you, or run: myscape register <voucher_id> <voucher_key.pem> <node.json>')
}

else if (cmd === 'heartbeat') {
  const cfg = await loadConfig()
  if (!cfg) { console.error('no config — run: myscape join <host> <node_id>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const res = await sendHeartbeat(cfg, key, 'online')
  console.log(res.status, await res.text())
}

else if (cmd === 'push') {
  const cfg = await loadConfig()
  let recipient = null
  let filePath = process.argv[3]
  if (filePath === '--to') { recipient = process.argv[4]; filePath = process.argv[5] }
  if (!cfg || !filePath) { console.error('usage: myscape push <file>   OR   myscape push --to <recipient_node_id> <file>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const raw = await readFile(filePath)
  const compressed = brotliCompressSync(raw)

  let bytes = compressed
  const headers = { 'x-node-id': cfg.node_id, 'x-encoding': 'br' }
  if (recipient) {
    const reg = await (await fetch(`${cfg.host}/api/registry`)).json()
    const rec = (reg.nodes || []).find(n => n.node_id === recipient)
    if (!rec || !rec.enc_pubkey) { console.error('recipient not in registry or has no enc_pubkey: ' + recipient); process.exit(1) }
    const box = await encryptFor(rec.enc_pubkey, compressed)
    bytes = box.ciphertext
    headers['x-recipient'] = recipient
    headers['x-ephemeral'] = box.ephemeralX
    headers['x-iv'] = box.iv.toString('base64url')
    headers['x-tag'] = box.tag.toString('base64url')
  }
  const sig = signPayload(key, bytes)
  headers['x-signature'] = sig
  const fd = new FormData()
  fd.append('file', new Blob([bytes], { type: 'application/octet-stream' }), path.basename(filePath))
  const res = await pushWithRetry(`${cfg.host}/api/golden-thread/media/sync`, { method: 'POST', headers, body: fd })
  console.log(res.status, await res.text())
}

else if (cmd === 'list') {
  const cfg = await loadConfig()
  if (!cfg) { console.error('no config — run: myscape join <host> <node_id>'); process.exit(1) }
  const res = await fetch(`${cfg.host}/api/golden-thread/media`)
  const data = await res.json()
  for (const a of data.assets || []) console.log(a.url)
}

else if (cmd === 'pull') {
  const cfg = await loadConfig()
  let decrypt = false
  let name = process.argv[3]
  if (name === '--decrypt') { decrypt = true; name = process.argv[4] }
  if (!cfg || !name) { console.error('usage: myscape pull <filename> [dest]   OR   myscape pull --decrypt <filename> [dest]'); process.exit(1) }
  const url = name.startsWith('/uploads/') ? `${cfg.host}${name}` : `${cfg.host}/uploads/${name}`
  const res = await fetch(url)
  if (!res.ok) { console.error('pull failed', res.status); process.exit(1) }
  const buf = Buffer.from(await res.arrayBuffer())
  const dest = process.argv[decrypt ? 5 : 4] || path.basename(name)
  if (!decrypt) {
    await writeFile(dest, buf)
    console.log('pulled → ' + dest + ' (' + buf.length + ' bytes)')
  } else {
    const metaRes = await fetch(url + '.meta.json')
    if (!metaRes.ok) { console.error('no sidecar meta — file was not addressed-encrypted'); process.exit(1) }
    const meta = await metaRes.json()
    let ownPrivJwk
    try { ownPrivJwk = JSON.parse(await readFile(cfgPath(cfg.node_id + '.x25519.json'), 'utf8')) }
    catch { console.error('no x25519 key — re-run: myscape join <host> <node_id>'); process.exit(1) }
    const plain = decryptFor(ownPrivJwk, meta.ephemeral, Buffer.from(meta.iv, 'base64url'), Buffer.from(meta.tag, 'base64url'), buf)
    const reg = await (await fetch(`${cfg.host}/api/registry`)).json()
    const sender = (reg.nodes || []).find(n => n.node_id === meta.sender)
    if (!sender || !verifySignature(sender.pubkey, buf, meta.signature)) { console.error('bad sender signature — aborting'); process.exit(1) }
    const out = meta.encoding === 'br' ? brotliDecompressSync(plain) : plain
    await writeFile(dest, out)
    console.log('decrypted → ' + dest + ' (' + out.length + ' bytes, from ' + meta.sender + ')')
  }
}

else if (cmd === 'sync') {
  const cfg = await loadConfig()
  const dir = process.argv[3]
  if (!cfg || !dir) { console.error('usage: myscape sync <dir>'); process.exit(1) }
  const absDir = path.resolve(dir)
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const manifestPath = cfgPath('sync-manifest.json')
  let manifest = {}
  try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')) } catch {}

  async function push(rel, abs) {
    const { ok, hash } = await deliverMediaSync(cfg, key, rel, abs)
    if (hash == null) return
    if (manifest[rel] === hash) return
    if (ok) {
      manifest[rel] = hash
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2))
      console.log('synced ' + rel)
    } else {
      await enqueueOutbox(cfg.node_id, 'media_sync', { rel, abs })
      console.log('sync FAILED ' + rel + ' → queued to outbox')
    }
  }

  async function scan() {
    const entries = await readdir(absDir, { recursive: true, withFileTypes: true })
    for (const e of entries) {
      if (e.isFile()) {
        const abs = path.join(e.parentPath || absDir, e.name)
        await push(path.relative(absDir, abs), abs)
      }
    }
  }

  await scan()
  console.log('syncing ' + absDir + ' → ' + cfg.host + ' (Ctrl+C to stop)')
  let timer = null
  watch(absDir, { recursive: true }, () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { scan().catch(e => console.error('scan err: ' + e.message)) }, 600)
  })
}

else if (cmd === 'say') {
  const cfg = await loadConfig()
  const channel = process.argv[3]
  let to = null
  let text = process.argv.slice(4).join(' ')
  if (process.argv[4] === '--to') { to = process.argv[5]; text = process.argv.slice(6).join(' ') }
  if (!cfg || !channel || !text) { console.error('usage: myscape say <channel> <message>   OR   myscape say <channel> --to <node> <message>'); process.exit(1) }
  const ws = await commsConnect(cfg)
  ws.send(JSON.stringify({ type: 'join', channel }))
  ws.send(JSON.stringify({ type: 'message', channel, text, ...(to ? { to } : {}) }))
  console.log('said to ' + channel + (to ? ' (→ ' + to + ')' : '') + ': ' + text)
  setTimeout(() => ws.close(), 400)
}

else if (cmd === 'listen') {
  const cfg = await loadConfig()
  const channel = process.argv[3]
  if (!cfg || !channel) { console.error('usage: myscape listen <channel>'); process.exit(1) }
  const ws = await commsConnect(cfg)
  ws.send(JSON.stringify({ type: 'join', channel }))
  ws.on('message', d => {
    let m; try { m = JSON.parse(d.toString()) } catch { return }
    if (m.type === 'backlog') console.log('backlog: ' + m.messages.length + ' message(s)')
    else if (m.type === 'message') console.log('[' + m.ts + '] ' + m.from + ': ' + m.text)
  })
  console.log('listening on ' + channel + ' (Ctrl+C to stop)')
}

else if (cmd === 'artifact') {
  const cfg = await loadConfig()
  const type = process.argv[3] || 'artifact'
  const name = process.argv[4]
  const url = process.argv[5] || ''
  const description = process.argv[6] || ''
  const tags = process.argv.slice(7)
  if (!cfg || !name) { console.error('usage: myscape artifact <type> <name> <url> [description] [tags...]'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const body = JSON.stringify({ type, name, url, description, tags })
  const sig = signPayload(key, body)
  const res = await fetch(`${cfg.host}/api/golden-thread/artifacts`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-node-id': cfg.node_id, 'x-signature': sig }, body })
  console.log(res.status, await res.text())
}

else if (cmd === 'task') {
  const cfg = await loadConfig()
  const action = process.argv[3]
  if (!cfg || !action) { console.error('usage: myscape task publish [--to <node>] <title>   |   task claim <id>   |   task complete <id>   |   task verify <id>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  let body
  if (action === 'publish') {
    let to = null, idx = 4
    if (process.argv[4] === '--to') { to = process.argv[5]; idx = 6 }
    const title = process.argv[idx] || ''
    if (!title) { console.error('usage: myscape task publish [--to <node>] <title>'); process.exit(1) }
    body = JSON.stringify({ action, title, to, description: title, do: title })
  } else {
    const id = process.argv[4]
    if (!id) { console.error('usage: myscape task ' + action + ' <id>'); process.exit(1) }
    body = JSON.stringify({ action, id })
  }
  const sig = signPayload(key, body)
  const res = await fetch(`${cfg.host}/api/golden-thread/tasks`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-node-id': cfg.node_id, 'x-signature': sig }, body })
  console.log(res.status, await res.text())
}

else if (cmd === 'publish') {
  const cfg = await loadConfig()
  const artifact = process.argv[3]
  const note = process.argv.slice(4).join(' ')
  if (!cfg || !artifact) { console.error('usage: myscape publish <artifact> <note...>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const body = JSON.stringify({ artifact, note: note || artifact, terminal: cfg.node_id, experiment: '', reviewers: [], merge_target: 'myscape.open' })
  const sig = signPayload(key, body)
  const res = await fetch(`${cfg.host}/api/golden-thread/rnd`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-node-id': cfg.node_id, 'x-signature': sig }, body })
  console.log(res.status, await res.text())
}

else if (cmd === 'url') {
  const cfg = await loadConfig()
  const url = process.argv[3]
  if (!cfg || !url) { console.error('usage: myscape url <personal-url>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const body = JSON.stringify({ url })
  const sig = signPayload(key, body)
  const res = await fetch(`${cfg.host}/api/registry/url`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-node-id': cfg.node_id, 'x-signature': sig }, body })
  console.log(res.status, await res.text())
}

else if (cmd === 'daemon') {
  const cfg = await loadConfig()
  if (!cfg) { console.error('no config — run: myscape join <host> <node_id>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const args = process.argv.slice(3)
  const once = args.includes('--once')
  const dirIdx = args.indexOf('--dir'); const watchDir = dirIdx !== -1 ? args[dirIdx + 1] : null
  const intIdx = args.indexOf('--interval'); const intervalMs = Math.max(5, parseFloat(intIdx !== -1 ? args[intIdx + 1] : 60)) * 1000

  const beat = async (status) => {
    try { const res = await sendHeartbeat(cfg, key, status); console.log(`[${new Date().toISOString()}] heartbeat ${status} → ${res.status}`) }
    catch (e) { console.error('heartbeat err: ' + e.message) }
  }

  // folder auto-sync (same sha256-dedup + brotli push as `myscape sync`)
  const manifestPath = cfgPath('sync-manifest.json')
  let manifest = {}
  try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')) } catch {}
  async function pushFile(rel, abs) {
    const { ok, hash } = await deliverMediaSync(cfg, key, rel, abs)
    if (hash == null) return
    if (manifest[rel] === hash) return
    if (ok) { manifest[rel] = hash; await writeFile(manifestPath, JSON.stringify(manifest, null, 2)); console.log('synced ' + rel) }
    else { await enqueueOutbox(cfg.node_id, 'media_sync', { rel, abs }); console.log('outbox: queued ' + rel + ' (offline or not vouched)') }
  }
  async function scanDir() {
    const entries = await readdir(watchDir, { recursive: true, withFileTypes: true })
    for (const e of entries) if (e.isFile()) {
      const abs = path.join(e.parentPath || watchDir, e.name)
      await pushFile(path.relative(watchDir, abs), abs)
    }
  }

  await beat('online')
  if (watchDir) { await scanDir().catch(e => console.error('scan err: ' + e.message)); console.log('watching ' + path.resolve(watchDir) + ' → ' + cfg.host) }
  if (once) {
    const flushed = await flushOutbox(cfg, key).catch(() => 0)
    if (flushed) console.log('outbox: flushed ' + flushed + ' action(s)')
    console.log('--once: done'); process.exit(0)
  }

  const heartbeatTimer = setInterval(() => beat('online'), intervalMs)
  const flushTimer = setInterval(async () => {
    try { const n = await flushOutbox(cfg, key); if (n) console.log('outbox: flushed ' + n + ' action(s)') }
    catch (e) { console.error('outbox flush err: ' + e.message) }
  }, 60 * 1000)
  let watchTimer = null
  if (watchDir) {
    watch(watchDir, { recursive: true }, () => {
      if (watchTimer) clearTimeout(watchTimer)
      watchTimer = setTimeout(() => scanDir().catch(e => console.error('scan err: ' + e.message)), 600)
    })
  }

  const shutdown = async () => { clearInterval(heartbeatTimer); clearInterval(flushTimer); await beat('offline').catch(() => {}); process.exit(0) }
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown)
  console.log('daemon running as ' + cfg.node_id + ' — heartbeat every ' + (intervalMs / 1000) + 's, Ctrl+C to stop')
}

else if (cmd === 'flush') {
  const cfg = await loadConfig()
  if (!cfg) { console.error('no config — run: myscape join <host> <node_id>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const n = await flushOutbox(cfg, key)
  console.log('outbox: flushed ' + n + ' action(s)')
}

else if (cmd === 'bundle') {
  // Atomic multi-file push (Phase 1 spec §2, the "multi-asset atomic push" gap).
  // Package capsule.json + manifest.json + assets/ into ONE tarball, push that single
  // file — one transport unit = all-or-nothing. E2E-addressed via --to, like push.
  const cfg = await loadConfig()
  let recipient = null
  let dir = process.argv[3]
  if (dir === '--to') { recipient = process.argv[4]; dir = process.argv[5] }
  if (!cfg || !dir) { console.error('usage: myscape bundle <dir>   OR   myscape bundle --to <node> <dir>'); process.exit(1) }
  const absDir = path.resolve(dir)
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  try { JSON.parse(await readFile(path.join(absDir, 'capsule.json'), 'utf8')) }
  catch { console.error('capsule.json required in bundle dir'); process.exit(1) }
  let manifest = { assets: [] }
  try { manifest = JSON.parse(await readFile(path.join(absDir, 'manifest.json'), 'utf8')) } catch {}
  const name = path.basename(absDir)
  const tarball = path.join(CFG_DIR, name + '.dreamball.tar')
  execFileSync('tar', ['-cf', tarball, '-C', absDir, '.'])
  const raw = await readFile(tarball)
  const compressed = brotliCompressSync(raw)
  let bytes = compressed
  const headers = { 'x-node-id': cfg.node_id, 'x-encoding': 'br', 'x-bundle': '1' }
  if (recipient) {
    const reg = await (await fetch(`${cfg.host}/api/registry`)).json()
    const rec = (reg.nodes || []).find(n => n.node_id === recipient)
    if (!rec || !rec.enc_pubkey) { console.error('recipient not in registry or has no enc_pubkey: ' + recipient); process.exit(1) }
    const box = await encryptFor(rec.enc_pubkey, compressed)
    bytes = box.ciphertext
    headers['x-recipient'] = recipient
    headers['x-ephemeral'] = box.ephemeralX
    headers['x-iv'] = box.iv.toString('base64url')
    headers['x-tag'] = box.tag.toString('base64url')
  }
  headers['x-signature'] = signPayload(key, bytes)
  const fd = new FormData()
  fd.append('file', new Blob([bytes], { type: 'application/octet-stream' }), name + '.dreamball.tar')
  try {
    const res = await pushWithRetry(`${cfg.host}/api/golden-thread/media/sync`, { method: 'POST', headers, body: fd })
    console.log(res.status, await res.text())
    if (res.ok) console.log('bundle pushed atomically: ' + name + ' (' + (manifest.assets || []).length + ' assets)')
    else { await enqueueOutbox(cfg.node_id, 'media_sync', { rel: name + '.dreamball.tar', abs: tarball }); console.log('bundle push failed — tarball queued in outbox') }
  } catch (e) {
    await enqueueOutbox(cfg.node_id, 'media_sync', { rel: name + '.dreamball.tar', abs: tarball })
    console.log('bundle push unreachable — tarball queued in outbox (' + e.message + ')')
  }
}

else if (cmd === 'unbundle') {
  // Fetch a pushed bundle tarball and unpack it cold (capsule + assets rebuild).
  const cfg = await loadConfig()
  const name = process.argv[3]
  if (!cfg || !name) { console.error('usage: myscape unbundle <bundle-name> [dest-dir]'); process.exit(1) }
  const dest = path.resolve(process.argv[4] || path.basename(name).replace(/\.dreamball\.tar$/, ''))
  const url = name.startsWith('/uploads/') ? `${cfg.host}${name}` : `${cfg.host}/uploads/${name}`
  const res = await fetch(url)
  if (!res.ok) { console.error('unbundle failed', res.status); process.exit(1) }
  const buf = Buffer.from(await res.arrayBuffer())
  // media-sync stores x-encoding:br payloads already decompressed — this is the raw tarball
  const tarpath = path.join(CFG_DIR, 'unbundle.tmp.tar')
  await writeFile(tarpath, buf)
  await mkdir(dest, { recursive: true })
  execFileSync('tar', ['-xf', tarpath, '-C', dest])
  console.log('unbundled → ' + dest)
}

else if (cmd === 'p2p') {
  // --- True P2P (Phase 5): media over a WebRTC data channel, signalled over Strand 2 ---
  // The heavy media path moves off the central relay onto a direct peer-to-peer data
  // channel. Signalling (offer/answer/ICE) rides the existing comms relay (channel #p2p,
  // directed `to` routing). Wire protocol unchanged: ed25519-signed + brotli, same as
  // media-sync. Only the transport differs.
  const cfg = await loadConfig()
  if (!cfg) { console.error('no config — run: myscape join <host> <node_id>'); process.exit(1) }
  const key = createPrivateKey(await readFile(cfgPath(cfg.node_id + '.pem'), 'utf8'))
  const action = process.argv[3]
  let nodeDataChannel
  try { nodeDataChannel = (await import('node-datachannel')).default } catch { console.error('node-datachannel not installed — run: npm i --no-save node-datachannel'); process.exit(1) }
  try { nodeDataChannel.initLogger('Error') } catch {}

  const SIGNAL = 'p2p'
  const ws = await commsConnect(cfg)
  ws.send(JSON.stringify({ type: 'join', channel: SIGNAL }))
  const sendSig = (to, obj) => ws.send(JSON.stringify({ type: 'message', channel: SIGNAL, text: JSON.stringify(obj), to }))
  const ICE = ['stun:stun.l.google.com:19302']

  if (action === 'listen') {
    let peer = null
    const recv = { header: null, chunks: [], size: 0 }

    async function finish() {
      const h = recv.header
      const buf = Buffer.concat(recv.chunks)
      const hash = createHash('sha256').update(buf).digest('hex')
      recv.header = null; recv.chunks = []; recv.size = 0
      if (hash !== h.sha256) { console.error('p2p: sha256 mismatch — dropping'); return }
      const reg = await (await fetch(`${cfg.host}/api/registry`)).json()
      const sender = (reg.nodes || []).find(n => n.node_id === h.from)
      if (!sender || !verifySignature(sender.pubkey, buf, h.sig)) { console.error('p2p: bad sender signature — dropping'); return }
      const out = h.enc === 'br' ? brotliDecompressSync(buf) : buf
      await writeFile(h.name, out)
      console.log('p2p: received ' + h.name + ' (' + out.length + ' bytes) from ' + h.from + ' over WebRTC')
    }

    function onOffer(offer, from) {
      const p = new nodeDataChannel.PeerConnection(cfg.node_id + '-rcv', { iceServers: ICE })
      peer = p
      p.onLocalDescription((sdp, type) => sendSig(from, { k: 'answer', sdp, type }))
      p.onLocalCandidate((candidate, mid) => sendSig(from, { k: 'ice', candidate, mid }))
      p.onDataChannel((ch) => {
        ch.onMessage((m) => {
          if (typeof m === 'string') { try { recv.header = JSON.parse(m) } catch {} }
          else { const b = Buffer.from(m); recv.chunks.push(b); recv.size += b.length; if (recv.header && recv.size >= recv.header.size) finish() }
        })
      })
      p.setRemoteDescription(offer.sdp, 'offer')
    }

    ws.on('message', (d) => {
      let m; try { m = JSON.parse(d.toString()) } catch { return }
      if (m.type === 'backlog' && m.channel === SIGNAL) {
        for (const bm of (m.messages || [])) {
          if (!bm || bm.from === cfg.node_id) continue
          let s; try { s = JSON.parse(bm.text) } catch { continue }
          if (s.k === 'offer') onOffer(s, bm.from)
        }
        return
      }
      if (m.type !== 'message' || m.channel !== SIGNAL) return
      if (m.from === cfg.node_id) return
      let s; try { s = JSON.parse(m.text) } catch { return }
      if (s.k === 'offer') onOffer(s, m.from)
      else if (s.k === 'ice' && peer) peer.addRemoteCandidate(s.candidate, s.mid)
    })
    console.log('p2p: listening as ' + cfg.node_id + ' (channel #' + SIGNAL + ', Ctrl+C to stop)')
    process.on('SIGINT', () => { ws.close(); process.exit(0) })
    await new Promise(() => {})
  }

  else if (action === 'send') {
    let to = null, filePath = process.argv[4]
    if (filePath === '--to') { to = process.argv[5]; filePath = process.argv[6] }
    if (!to || !filePath) { console.error('usage: myscape p2p send --to <node> <file>'); process.exit(1) }
    const raw = await readFile(filePath)
    const compressed = brotliCompressSync(raw)
    const hash = createHash('sha256').update(compressed).digest('hex')
    const sig = signPayload(key, compressed)
    const header = { kind: 'file', name: path.basename(filePath), size: compressed.length, sha256: hash, sig, enc: 'br', from: cfg.node_id }

    const peer = new nodeDataChannel.PeerConnection(cfg.node_id + '-snd', { iceServers: ICE })
    peer.onLocalDescription((sdp, type) => sendSig(to, { k: 'offer', sdp, type }))
    peer.onLocalCandidate((candidate, mid) => sendSig(to, { k: 'ice', candidate, mid }))
    const dc = peer.createDataChannel('media')

    ws.on('message', (d) => {
      let m; try { m = JSON.parse(d.toString()) } catch { return }
      if (m.type !== 'message' || m.channel !== SIGNAL) return
      if (m.from !== to) return
      let s; try { s = JSON.parse(m.text) } catch { return }
      if (s.k === 'answer') peer.setRemoteDescription(s.sdp, 'answer')
      else if (s.k === 'ice') peer.addRemoteCandidate(s.candidate, s.mid)
    })

    dc.onOpen(() => {
      dc.sendMessage(JSON.stringify(header))
      const CH = 64 * 1024
      for (let i = 0; i < compressed.length; i += CH) {
        dc.sendMessageBinary(Buffer.from(compressed.subarray(i, Math.min(i + CH, compressed.length))))
      }
      console.log('p2p: sent ' + header.name + ' (' + compressed.length + ' bytes) → ' + to + ' over WebRTC')
      setTimeout(() => { ws.close(); process.exit(0) }, 2000)
    })
    dc.onMessage(() => {})
    setTimeout(() => { console.error('p2p: timed out waiting for data channel to ' + to); ws.close(); process.exit(1) }, 30000)
    await new Promise(() => {})
  }

  else {
    console.log('myscape p2p listen                  — receive files over a WebRTC data channel')
    console.log('myscape p2p send --to <node> <file> — send a file P2P (signalled over Strand 2)')
    process.exit(0)
  }
}

else {
  console.log('myscape — golden thread CLI')
  console.log('  myscape join <host> <node_id>')
  console.log('  myscape heartbeat')
  console.log('  myscape daemon [--dir <watch-dir>] [--interval <sec>] [--once]')
  console.log('  myscape push <file>')
  console.log('  myscape push --to <recipient_node_id> <file>   (E2E encrypted)')
  console.log('  myscape list')
  console.log('  myscape pull <filename> [dest]')
  console.log('  myscape pull --decrypt <filename> [dest]')
  console.log('  myscape sync <dir>')
  console.log('  myscape say <channel> <message>')
  console.log('  myscape say <channel> --to <node> <message>')
  console.log('  myscape listen <channel>')
  console.log('  myscape publish <artifact> <note...>')
  console.log('  myscape artifact <type> <name> <url> [description] [tags...]')
  console.log('  myscape task publish [--to <node>] <title> | claim <id> | complete <id> | verify <id>')
  console.log('  myscape url <personal-url>')
  console.log('  myscape flush')
  console.log('  myscape bundle <dir> [--to <node>]   (atomic multi-file push)')
  console.log('  myscape unbundle <bundle-name> [dest-dir]')
  console.log('  myscape p2p listen                  (receive files over a WebRTC data channel)')
  console.log('  myscape p2p send --to <node> <file> (send a file P2P, signalled over Strand 2)')
}

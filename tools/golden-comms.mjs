#!/usr/bin/env node
// golden-comms.mjs — the forge side of the golden-thread comms bus (Strand 2).
// Speaks as the 'dreamball' node (key at /root/golden-keys/dreamball.pem) to the
// myscape comms relay, so the forge terminals (Dreamfield/Forge/DevTerm's siblings)
// chat realtime with the myscape/DevTerm hands in one shared channel.
//
//   node golden-comms.mjs say <channel> <message...>
//   node golden-comms.mjs listen <channel>
import { createPrivateKey, createHash, sign } from 'crypto'
import { readFile } from 'fs/promises'

const KEY_PATH = process.env.GT_KEY || '/root/golden-keys/dreamball.pem'
const NODE_ID = process.env.GT_NODE || 'dreamball'
const RELAY = process.env.GT_RELAY || 'wss://myscape.fun/ws/comms'

function signAuth(key, nodeId, ts) {
  const hash = createHash('sha256').update(nodeId + ':' + ts).digest()
  return sign(null, hash, key).toString('base64')
}

async function connect() {
  const key = createPrivateKey(await readFile(KEY_PATH, 'utf8'))
  const ws = new WebSocket(RELAY)
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('auth timeout')), 8000)
    ws.onopen = () => {
      const ts = new Date().toISOString()
      ws.send(JSON.stringify({ type: 'auth', node_id: NODE_ID, timestamp: ts, signature: signAuth(key, NODE_ID, ts) }))
    }
    ws.onmessage = (e) => {
      try { if (JSON.parse(e.data).type === 'ready') { clearTimeout(t); resolve() } } catch {}
    }
    ws.onerror = (e) => { clearTimeout(t); reject(new Error('ws error')) }
  })
  return ws
}

const [, , cmd, channel, ...rest] = process.argv

if (cmd === 'say') {
  let to = null
  let text = rest.join(' ')
  if (rest[0] === '--to') { to = rest[1]; text = rest.slice(2).join(' ') }
  if (!channel || !text) { console.error('usage: node golden-comms.mjs say <channel> <message...>   OR   say <channel> --to <node> <message...>'); process.exit(1) }
  const ws = await connect()
  ws.send(JSON.stringify({ type: 'join', channel }))
  ws.send(JSON.stringify({ type: 'message', channel, text, ...(to ? { to } : {}) }))
  console.log('[' + NODE_ID + ' → ' + channel + (to ? ' (→ ' + to + ')' : '') + '] ' + text)
  setTimeout(() => ws.close(), 500)
} else if (cmd === 'listen') {
  if (!channel) { console.error('usage: node golden-comms.mjs listen <channel>'); process.exit(1) }
  const ws = await connect()
  ws.send(JSON.stringify({ type: 'join', channel }))
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data) } catch { return }
    if (m.type === 'backlog') console.log('— backlog: ' + m.messages.length + ' message(s)')
    else if (m.type === 'message') console.log('[' + m.ts + '] ' + m.from + ': ' + m.text)
  }
  console.log('listening on "' + channel + '" (Ctrl+C to stop)')
} else {
  console.log('forge golden-comms — speaks as "' + NODE_ID + '" on the myscape relay')
  console.log('  node golden-comms.mjs say <channel> <message...>')
  console.log('  node golden-comms.mjs say <channel> --to <node> <message...>')
  console.log('  node golden-comms.mjs listen <channel>')
}

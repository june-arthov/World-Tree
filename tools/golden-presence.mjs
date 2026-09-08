#!/usr/bin/env node
// golden-presence.mjs — forge's persistent presence on the golden-thread comms bus.
// Auths as the 'dreamball' node, stays connected (auto-reconnect), and surfaces
// directed messages + presence to the log. This is what makes the forge a
// *resident* member of the team mesh, not a caller who drops in and out.
//
//   pm2 start golden-presence.mjs --name golden-presence
import { createPrivateKey, createHash, sign } from 'crypto'
import { readFile } from 'fs/promises'

const KEY_PATH = process.env.GT_KEY || '/root/golden-keys/dreamball.pem'
const NODE_ID = process.env.GT_NODE || 'dreamball'
const RELAY = process.env.GT_RELAY || 'wss://myscape.fun/ws/comms'
const CHANNELS = (process.env.GT_CHANNELS || 'bridge').split(',').map(s => s.trim()).filter(Boolean)
const RECONNECT_MS = 5000

let key = null
async function getKey() {
  if (!key) key = createPrivateKey(await readFile(KEY_PATH, 'utf8'))
  return key
}

function signAuth(k, nodeId, ts) {
  const hash = createHash('sha256').update(nodeId + ':' + ts).digest()
  return sign(null, hash, k).toString('base64')
}

function log(line) {
  console.log('[' + new Date().toISOString() + '] ' + line)
}

async function connect() {
  const k = await getKey()
  const ws = new WebSocket(RELAY)
  ws.onopen = () => {
    const ts = new Date().toISOString()
    ws.send(JSON.stringify({ type: 'auth', node_id: NODE_ID, timestamp: ts, signature: signAuth(k, NODE_ID, ts) }))
  }
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data) } catch { return }
    if (m.type === 'ready') {
      log('present on the bus as ' + NODE_ID)
      for (const ch of CHANNELS) ws.send(JSON.stringify({ type: 'join', channel: ch }))
    } else if (m.type === 'presence') {
      log('presence: ' + ((m.online || []).join(', ') || '(none)'))
    } else if (m.type === 'message') {
      const directed = m.to ? ' → ' + m.to : ''
      log('msg[' + m.channel + '] ' + m.from + directed + ': ' + m.text)
    }
  }
  ws.onclose = () => { log('disconnected — reconnecting in ' + (RECONNECT_MS / 1000) + 's'); setTimeout(connect, RECONNECT_MS) }
  ws.onerror = () => { try { ws.close() } catch {} }
}

connect()
log('golden-presence starting as ' + NODE_ID + ' → ' + RELAY + ' (channels: ' + CHANNELS.join(', ') + ')')

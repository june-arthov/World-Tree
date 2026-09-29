import { webcrypto } from 'node:crypto';

const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const pubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
const pub = Buffer.from(pubRaw).toString('base64');

function base32(bytes) {
  const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
  let out = '', bits = 0, val = 0;
  for (let i = 0; i < bytes.length; i++) { val = (val << 8) | bytes[i]; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}

const name = 'wt1' + base32(pubRaw);
const ts = Date.now();
const statement = 'gate-enter|' + name + '|' + ts;
const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(statement)));

console.log(JSON.stringify({ pub, name, sig: Buffer.from(sig).toString('base64'), ts }, null, 2));

// The pure parts of the visitor locator, checked without a network or a live request.
// The privacy claim is the one that most needs a test: if prefixOf ever stopped truncating, a visitor's
// exact address would start leaving the box, and nothing else would notice.
const { test } = require('node:test');
const assert = require('node:assert');

function load() {
  const routes = {};
  const app = { get: (p, h) => { routes[p] = h; } };
  const api = require('../server/services/visitor-place.js')(app);
  return { api, routes };
}

test('the /24 prefix is what leaves the box — never the full address', () => {
  const { api } = load();
  assert.strictEqual(api.prefixOf('203.0.113.47'), '203.0.113.0');
  assert.strictEqual(api.prefixOf('8.8.8.8'), '8.8.8.0');
  assert.strictEqual(api.prefixOf('1.2.3.255'), '1.2.3.0');
  // the last octet must be gone in every case
  for (const last of [0, 1, 17, 200, 254, 255]) {
    assert.ok(api.prefixOf('192.0.2.' + last).endsWith('.0'), 'octet ' + last + ' truncated');
  }
  assert.strictEqual(api.prefixOf('not-an-ip'), null);
  assert.strictEqual(api.prefixOf('2001:db8::1'), null, 'IPv6 is not silently mangled into a v4 prefix');
});

test('private, loopback and CGNAT addresses never reach a lookup', () => {
  const { api } = load();
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.5', '172.16.0.1', '172.31.255.254',
                    '169.254.1.1', '100.64.0.1', '0.0.0.0', '::1', '', null]) {
    assert.ok(api.isPrivate(ip), ip + ' is private');
  }
  for (const ip of ['8.8.8.8', '203.0.113.9', '1.1.1.1', '172.32.0.1', '100.128.0.1']) {
    assert.ok(!api.isPrivate(ip), ip + ' is public');
  }
});

test('the client address comes from the first X-Forwarded-For hop', () => {
  const { api } = load();
  assert.strictEqual(api.clientIp({ headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }, socket: {} }), '203.0.113.9');
  assert.strictEqual(api.clientIp({ headers: {}, socket: { remoteAddress: '8.8.4.4' } }), '8.8.4.4');
  assert.strictEqual(api.clientIp({ headers: {}, socket: { remoteAddress: '::ffff:203.0.113.9' } }), '203.0.113.9',
    'IPv4-mapped IPv6 is unwrapped');
  assert.strictEqual(api.clientIp({ headers: {}, socket: {} }), '');
});

test('a longitude gives a sane UTC offset when the provider gives none', () => {
  const { api } = load();
  assert.strictEqual(api.offsetFromLongitude(115.26), 8, 'Bali is UTC+8');
  assert.strictEqual(api.offsetFromLongitude(0), 0, 'Greenwich is UTC+0');
  assert.strictEqual(api.offsetFromLongitude(-74), -5, 'New York is UTC-5');
  assert.strictEqual(api.offsetFromLongitude(139.7), 9, 'Tokyo is UTC+9');
});

test('the route exists and the Bali fallback is a real place', () => {
  const { routes, api } = load();
  assert.ok(typeof routes['/api/dreamfield/where'] === 'function', 'the endpoint is mounted');
  assert.ok(Math.abs(api.BALI.latDeg + 8.525) < 0.01 && Math.abs(api.BALI.lonDeg - 115.256) < 0.01);
  assert.strictEqual(api.BALI.tzOffsetHours, 8);
});

test('a loopback request answers Bali without any network call', async () => {
  const { routes } = load();
  const out = await new Promise((resolve) => {
    routes['/api/dreamfield/where'](
      { headers: {}, socket: { remoteAddress: '127.0.0.1' } },
      { set: () => {}, json: resolve });
  });
  assert.strictEqual(out.source, 'default');
  assert.ok(Math.abs(out.lonDeg - 115.256) < 0.01, 'falls back to Bali');
  assert.ok(/never leaves the server/.test(out.note), 'the privacy note travels with the answer');
});

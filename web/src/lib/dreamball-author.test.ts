/**
 * Round-trips the authoring layer against the real vendored wasm:
 *   mint -> author -> verify, plus tamper + determinism + subset guards.
 * Run from web/: `bun test src/lib/dreamball-author.test.ts`.
 */
import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as author from './dreamball-author';

async function loadWasm(): Promise<author.BallWasm> {
	const path = fileURLToPath(new URL('../../static/dreamball.wasm', import.meta.url));
	const mod = await WebAssembly.compile(readFileSync(path));
	let inst: WebAssembly.Instance;
	inst = await WebAssembly.instantiate(mod, {
		env: {
			getRandomBytes: (p: number, n: number) =>
				crypto.getRandomValues(new Uint8Array((inst.exports.memory as WebAssembly.Memory).buffer, p, n))
		}
	});
	return inst.exports as unknown as author.BallWasm;
}

test('mint produces a 64-byte secret and 32-byte pubkey', async () => {
	const w = await loadWasm();
	const kp = author.mint(w, 'kanban-user');
	expect(kp.secret.length).toBe(64);
	expect(kp.publicKey.length).toBe(32);
	expect(kp.identityBall.length).toBeGreaterThan(0);
	// pubkey is the tail of the secret
	expect([...kp.publicKey]).toEqual([...kp.secret.slice(32, 64)]);
});

test('author -> verify round trip', async () => {
	const w = await loadWasm();
	const kp = author.mint(w, 'kanban-user');
	const action = author.authorAction(w, {
		kind: 'card.move',
		actorSecret: kp.secret,
		hlc: [1, 0],
		parents: [],
		payload: { op: 'card.move', card: 'c-42', col: 'done' }
	});
	expect(action.signature.length).toBe(64);
	expect(action.contentHash.length).toBe(32);
	expect(action.id.length).toBe(32);
	expect([...action.actor]).toEqual([...kp.publicKey]);
	expect(await author.verifyAction(w, action)).toBe(true);
});

test('tampered payload fails (content_hash mismatch)', async () => {
	const w = await loadWasm();
	const kp = author.mint(w, 'u');
	const action = author.authorAction(w, {
		kind: 'card.move',
		actorSecret: kp.secret,
		hlc: [1, 0],
		payload: { op: 'card.move', card: 'c-42', col: 'done' }
	});
	const tampered = { ...action, payload: author.encodeCanonical({ op: 'card.move', card: 'c-42', col: 'todo' }) };
	expect(await author.verifyAction(w, tampered)).toBe(false);
});

test('tampered signature fails', async () => {
	const w = await loadWasm();
	const kp = author.mint(w, 'u');
	const action = author.authorAction(w, {
		kind: 'card.move',
		actorSecret: kp.secret,
		hlc: [1, 0],
		payload: { card: 'c-1' }
	});
	expect(await author.verifyAction(w, { ...action, signature: new Uint8Array(64) })).toBe(false);
});

test('canonical encoding is order-independent (determinism)', async () => {
	const a = author.encodeCanonical({ b: 2, a: 1, z: [3, 2, 1] });
	const b = author.encodeCanonical({ z: [3, 2, 1], a: 1, b: 2 });
	expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
});

test('rejects floats in the payload', () => {
	expect(() => author.encodeCanonical({ x: 1.5 })).toThrow();
});

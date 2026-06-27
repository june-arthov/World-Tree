/**
 * dreamball-author.ts — authoring layer over dreamball.wasm (ball/1, 0.1.0).
 *
 * 0.1.0 exposes signing PRIMITIVES, not an action envelope:
 *   mintDreamBall      -> Ed25519 keypair (+ a signed identity .ball)
 *   hashBlake3         -> 32-byte content address
 *   signActionEnvelope -> raw Ed25519 sign over arbitrary bytes (misnamed: it
 *                         does NOT build an envelope)
 * There is no native ball.action encoder wired into the wasm yet (asks 6-8 of
 * docs/plans/dreamball-asks.md), so we assemble the action envelope here and
 * canonicalise op payloads with @ipld/dag-cbor.
 *
 * Why our own canonical encoder is correct (not a parity hazard): the
 * determinism we need is SELF-consistency across our own replicas (browser +
 * Bun), not byte-parity with DreamBall's Zig dCBOR. A receiver verifies the
 * signature over the bytes it RECEIVED and never re-encodes; the only place we
 * re-encode the same logical value is snapshot equality (specs/crdt-merge.md
 * §7), and every replica runs this same encoder. We still constrain payload
 * value types to the dCBOR-compatible subset (no floats) via
 * assertCanonicalSubset, so the bytes converge for free if/when we adopt a
 * native ball.action encode export.
 *
 * This module is deliberately free of `$app/paths` and any SvelteKit imports so
 * it is unit-testable under `bun test`. dreamball.ts owns wasm instantiation and
 * re-exports these bound to the loaded instance.
 */

import * as dagCbor from '@ipld/dag-cbor';

/** The subset of dreamball.wasm exports the authoring layer needs. */
export interface BallWasm {
	memory: WebAssembly.Memory;
	alloc(size: number): number;
	reset(): void;
	mintDreamBall(typeId: number, namePtr: number, nameLen: number, created: bigint): bigint;
	signActionEnvelope(keyPtr: number, keyLen: number, payloadPtr: number, payloadLen: number): bigint;
	hashBlake3(inPtr: number, inLen: number, outPtr: number): void;
	lastSecretPtr(): number;
	lastSecretLen(): number;
	resultErrPtr(): number;
	resultErrLen(): number;
}

export type CborValue =
	| null
	| boolean
	| number
	| bigint
	| string
	| Uint8Array
	| CborValue[]
	| { [key: string]: CborValue };

const te = new TextEncoder();

function lastErr(w: BallWasm): string {
	return new TextDecoder().decode(new Uint8Array(w.memory.buffer, w.resultErrPtr(), w.resultErrLen()));
}

// Bump-allocate and copy `bytes` in; returns the pointer. Re-read memory.buffer
// fresh on every access — it can detach when the module grows.
function copyIn(w: BallWasm, bytes: Uint8Array): number {
	const ptr = w.alloc(bytes.length);
	if (ptr === 0) throw new Error('dreamball: alloc failed (input too large?)');
	new Uint8Array(w.memory.buffer, ptr, bytes.length).set(bytes);
	return ptr;
}

// Unpack a u64 (ptr<<32|len) result, copying the bytes out before the next
// reset()/op can clobber them. 0n => error, with the wasm diagnostic.
function readPacked(w: BallWasm, packed: bigint): Uint8Array {
	if (packed === 0n) throw new Error(`dreamball: ${lastErr(w) || '(no diagnostic)'}`);
	const ptr = Number(packed >> 32n);
	const len = Number(packed & 0xffffffffn);
	return new Uint8Array(w.memory.buffer, ptr, len).slice();
}

/** Raw 32-byte Blake3-256 digest, via the wasm (same digest in every runtime). */
export function blake3(w: BallWasm, bytes: Uint8Array): Uint8Array {
	w.reset();
	const inPtr = copyIn(w, bytes);
	const outPtr = w.alloc(32);
	if (outPtr === 0) throw new Error('dreamball: alloc(32) failed');
	w.hashBlake3(inPtr, bytes.length, outPtr);
	return new Uint8Array(w.memory.buffer, outPtr, 32).slice();
}

export interface Keypair {
	/** 64-byte Ed25519 secret: [seed(32) || pubkey(32)]. Hold this; the wasm keeps no keystore. */
	secret: Uint8Array;
	/** 32-byte Ed25519 public key (== secret[32..64]); this is the user's address. */
	publicKey: Uint8Array;
	/** The signed identity .ball envelope minted alongside the keypair. */
	identityBall: Uint8Array;
}

/**
 * Mint a fresh Ed25519 identity. The wasm generates the keypair from host
 * randomness; the secret lands in a static side-channel we must read
 * immediately (before any later mint overwrites it).
 *
 * typeId: 0=avatar 1=agent 2=tool 3=relic 4=field 5=guild 6=untyped(v1).
 */
export function mint(w: BallWasm, name: string, opts: { typeId?: number; created?: number } = {}): Keypair {
	const typeId = opts.typeId ?? 0;
	const created = BigInt(opts.created ?? Math.floor(Date.now() / 1000));
	w.reset();
	const nameBytes = te.encode(name);
	const namePtr = copyIn(w, nameBytes);
	const identityBall = readPacked(w, w.mintDreamBall(typeId, namePtr, nameBytes.length, created));
	// lastSecret is a static buffer (not the bump allocator), so reading it after
	// copying the packed result out is safe.
	const secret = new Uint8Array(w.memory.buffer, w.lastSecretPtr(), w.lastSecretLen()).slice();
	if (secret.length !== 64) throw new Error(`dreamball: mint secret len ${secret.length} != 64`);
	return { secret, publicKey: secret.slice(32, 64), identityBall };
}

/** Raw Ed25519 signature (64 bytes) over `bytes`, using a 64-byte secret. */
export function signBytes(w: BallWasm, secret: Uint8Array, bytes: Uint8Array): Uint8Array {
	if (secret.length !== 64) throw new Error('dreamball: secret must be 64 bytes');
	w.reset();
	const keyPtr = copyIn(w, secret);
	const payloadPtr = copyIn(w, bytes);
	const sig = readPacked(w, w.signActionEnvelope(keyPtr, 64, payloadPtr, bytes.length));
	if (sig.length !== 64) throw new Error(`dreamball: sig len ${sig.length} != 64`);
	return sig;
}

/**
 * Reject anything outside the dCBOR-compatible subset. Floats are the trap:
 * dag-cbor would encode them, but they diverge from DreamBall's dCBOR numeric
 * rules — and we never need them in op payloads. Use integers/bigint instead.
 */
export function assertCanonicalSubset(value: CborValue, path = '$'): void {
	if (value === null || typeof value === 'boolean' || typeof value === 'string' || typeof value === 'bigint') return;
	if (typeof value === 'number') {
		if (!Number.isInteger(value))
			throw new Error(`dreamball: non-integer number at ${path} (floats break canonical parity; use integers/bigint)`);
		if (!Number.isSafeInteger(value)) throw new Error(`dreamball: unsafe integer at ${path}; use bigint`);
		return;
	}
	if (value instanceof Uint8Array) return;
	if (Array.isArray(value)) {
		value.forEach((v, i) => assertCanonicalSubset(v, `${path}[${i}]`));
		return;
	}
	if (typeof value === 'object') {
		for (const [k, v] of Object.entries(value)) {
			if (v === undefined) throw new Error(`dreamball: undefined at ${path}.${k}`);
			assertCanonicalSubset(v as CborValue, `${path}.${k}`);
		}
		return;
	}
	throw new Error(`dreamball: unsupported type at ${path}: ${typeof value}`);
}

/** Deterministic canonical CBOR bytes (dag-cbor sorts map keys; we forbid floats). */
export function encodeCanonical(value: CborValue): Uint8Array {
	assertCanonicalSubset(value);
	return dagCbor.encode(value);
}

export interface ActionInput {
	/** Op kind, e.g. 'card.move'. */
	kind: string;
	/** The op payload (constrained to the canonical subset). */
	payload: CborValue;
	/** Hybrid Logical Clock [l, c] — carried in the action until DreamBall adds a native field. */
	hlc: [number, number];
	/** Parent action ids (32-byte hashes) this op causally follows. */
	parents?: Uint8Array[];
	/** The author's 64-byte Ed25519 secret. */
	actorSecret: Uint8Array;
}

export interface SignedAction {
	kind: string;
	/** 32-byte author pubkey. */
	actor: Uint8Array;
	hlc: [number, number];
	/** 32-byte parent action ids. */
	parents: Uint8Array[];
	/** 32-byte Blake3 of the canonical payload bytes. */
	contentHash: Uint8Array;
	/** Canonical dag-cbor payload bytes (exactly what contentHash covers). */
	payload: Uint8Array;
	/** 64-byte Ed25519 signature over the canonical header. */
	signature: Uint8Array;
	/** 32-byte action id = Blake3 of the canonical header (the DAG node id). */
	id: Uint8Array;
}

// The signed bytes are the canonical header, which commits to the payload via
// content_hash. This binds kind/actor/hlc/parents/payload together: a signature
// can't be replayed onto a different envelope or payload.
function headerBytes(a: {
	kind: string;
	actor: Uint8Array;
	hlc: [number, number];
	parents: Uint8Array[];
	contentHash: Uint8Array;
}): Uint8Array {
	return encodeCanonical({
		kind: a.kind,
		actor: a.actor,
		hlc: [a.hlc[0], a.hlc[1]],
		parents: a.parents,
		content_hash: a.contentHash
	});
}

/** Encode + content-address + sign an op into a self-verifying action. */
export function authorAction(w: BallWasm, input: ActionInput): SignedAction {
	if (input.actorSecret.length !== 64) throw new Error('dreamball: actorSecret must be 64 bytes');
	const actor = input.actorSecret.slice(32, 64);
	const parents = input.parents ?? [];
	const payload = encodeCanonical(input.payload);
	const contentHash = blake3(w, payload);
	const header = headerBytes({ kind: input.kind, actor, hlc: input.hlc, parents, contentHash });
	const id = blake3(w, header);
	const signature = signBytes(w, input.actorSecret, header);
	return { kind: input.kind, actor, hlc: input.hlc, parents, contentHash, payload, signature, id };
}

function eq(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
	const b = new ArrayBuffer(u8.byteLength);
	new Uint8Array(b).set(u8);
	return b;
}

/**
 * Verify a received action: content_hash matches the payload, and the signature
 * is valid over the re-derived canonical header. Ed25519 verify uses Web Crypto
 * (available in the browser and Bun); the wasm only verifies whole .ball
 * envelopes, not arbitrary signed bytes.
 */
export async function verifyAction(w: BallWasm, action: SignedAction): Promise<boolean> {
	if (action.actor.length !== 32 || action.signature.length !== 64) return false;
	if (!eq(blake3(w, action.payload), action.contentHash)) return false;
	const header = headerBytes({
		kind: action.kind,
		actor: action.actor,
		hlc: action.hlc,
		parents: action.parents,
		contentHash: action.contentHash
	});
	const key = await crypto.subtle.importKey('raw', toArrayBuffer(action.actor), { name: 'Ed25519' }, false, ['verify']);
	return crypto.subtle.verify({ name: 'Ed25519' }, key, toArrayBuffer(action.signature), toArrayBuffer(header));
}

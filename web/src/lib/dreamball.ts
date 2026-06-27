/**
 * dreamball.ts — browser-side DreamBall loader for SvelteKit.
 *
 * Wraps dreamball.wasm (ball/1, 0.1.0) served from static/dreamball.wasm.
 * The whole host contract is one import: env.getRandomBytes, backed by the
 * browser CSPRNG. Client-only (WebAssembly + crypto) — call from onMount/
 * effects, never during SSR.
 *
 * parseBall() returns the decoded core + signatures. Nested rich slots
 * (look/feel/act/memory/...) arrive as `__cborTag` wrappers until the Zig
 * envelope decoder lands; render those yourself for now.
 *
 * Authoring (mint / authorAction / verifyAction / blake3) lives in
 * ./dreamball-author — it's wasm-instance-parameterised and SvelteKit-free so
 * it can be unit-tested under `bun test`. This module re-exports those bound to
 * the loaded instance.
 */

import { base } from '$app/paths';
import * as author from './dreamball-author';
import type { BallWasm } from './dreamball-author';

interface BallWasmExports extends BallWasm {
	parseBall(ptr: number, len: number): bigint;
	verifyBall(ptr: number, len: number): number;
}

const WASM_URL = `${base}/dreamball.wasm`;
let instancePromise: Promise<BallWasmExports> | null = null;

async function instantiate(): Promise<BallWasmExports> {
	if (!instancePromise) {
		instancePromise = (async () => {
			const resp = await fetch(WASM_URL);
			if (!resp.ok) throw new Error(`dreamball: fetch ${WASM_URL} -> ${resp.status}`);
			const mod = await WebAssembly.compile(await resp.arrayBuffer());
			// env.getRandomBytes must see the instance's memory; bind via a
			// mutable ref since the instance needs env to be constructed first.
			let inst: WebAssembly.Instance;
			const env = {
				getRandomBytes(ptr: number, len: number) {
					const mem = (inst.exports.memory as WebAssembly.Memory).buffer;
					crypto.getRandomValues(new Uint8Array(mem, ptr, len));
				}
			};
			inst = await WebAssembly.instantiate(mod, { env });
			return inst.exports as unknown as BallWasmExports;
		})();
	}
	return instancePromise;
}

// memory.buffer can detach on growth — always read it fresh.
function readText(exp: BallWasmExports, ptr: number, len: number): string {
	return new TextDecoder().decode(new Uint8Array(exp.memory.buffer, ptr, len));
}

export async function parseBallToJson(bytes: Uint8Array): Promise<string> {
	const exp = await instantiate();
	exp.reset();
	const inPtr = exp.alloc(bytes.length);
	if (inPtr === 0) throw new Error('dreamball: alloc failed (input too large?)');
	new Uint8Array(exp.memory.buffer, inPtr, bytes.length).set(bytes);
	const packed = exp.parseBall(inPtr, bytes.length);
	if (packed === 0n) {
		const msg = readText(exp, exp.resultErrPtr(), exp.resultErrLen());
		throw new Error(`dreamball: parse failed: ${msg || '(no diagnostic)'}`);
	}
	const ptr = Number(packed >> 32n);
	const len = Number(packed & 0xffffffffn);
	return readText(exp, ptr, len);
}

export async function parseBall(bytes: Uint8Array): Promise<Record<string, unknown>> {
	return JSON.parse(await parseBallToJson(bytes));
}

export type VerifyResult =
	| { ok: true; hadEd25519: boolean; code: 1 | 2 }
	| { ok: false; code: 0 | -1; reason: string };

/** Verify Ed25519 + ML-DSA-87 signatures in-browser. */
export async function verifyBall(bytes: Uint8Array): Promise<VerifyResult> {
	const exp = await instantiate();
	exp.reset();
	const ptr = exp.alloc(bytes.length);
	if (ptr === 0) return { ok: false, code: -1, reason: 'alloc failed (input too large?)' };
	new Uint8Array(exp.memory.buffer, ptr, bytes.length).set(bytes);
	const code = exp.verifyBall(ptr, bytes.length);
	if (code === 2) return { ok: true, hadEd25519: true, code: 2 };
	if (code === 1) return { ok: true, hadEd25519: false, code: 1 };
	return { ok: false, code: code as 0 | -1, reason: readText(exp, exp.resultErrPtr(), exp.resultErrLen()) };
}

export async function fetchBall(url: string): Promise<Uint8Array> {
	const resp = await fetch(url);
	if (!resp.ok) throw new Error(`dreamball: fetch ${url} -> ${resp.status}`);
	return new Uint8Array(await resp.arrayBuffer());
}

// ---- Authoring (bound to the loaded instance; see ./dreamball-author) ----

export type { Keypair, ActionInput, SignedAction, CborValue, BallWasm } from './dreamball-author';
export { encodeCanonical, assertCanonicalSubset } from './dreamball-author';

/** The loaded wasm instance — for callers that drive the authoring layer directly
 *  (e.g. crdt-actions.buildAction). Browser-only; never call during SSR. */
export async function getWasm(): Promise<BallWasm> {
	return instantiate();
}

/** Mint a fresh Ed25519 identity (keypair + signed identity .ball). */
export async function mint(name: string, opts?: { typeId?: number; created?: number }) {
	return author.mint(await instantiate(), name, opts);
}

/** Raw 32-byte Blake3-256 digest. */
export async function blake3(bytes: Uint8Array): Promise<Uint8Array> {
	return author.blake3(await instantiate(), bytes);
}

/** Encode + content-address + sign an op into a self-verifying action. */
export async function authorAction(input: author.ActionInput): Promise<author.SignedAction> {
	return author.authorAction(await instantiate(), input);
}

/** Verify a received action's content_hash + Ed25519 signature. */
export async function verifyAction(action: author.SignedAction): Promise<boolean> {
	return author.verifyAction(await instantiate(), action);
}

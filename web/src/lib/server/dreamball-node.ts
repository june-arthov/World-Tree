/**
 * dreamball-node.ts — server-side DreamBall wasm loader (Bun/Node).
 *
 * The browser loader (src/lib/dreamball.ts) fetches the wasm over HTTP; on the
 * server we read it from disk and instantiate once. Same single host seam
 * (env.getRandomBytes). Used by the CRDT route to verify signed actions.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BallWasm } from '../dreamball-author';

let promise: Promise<BallWasm> | null = null;

export function getBallWasm(): Promise<BallWasm> {
	if (!promise) {
		promise = (async () => {
			// vite dev / adapter-node run with cwd = the web/ project root.
			const path = resolve(process.cwd(), 'static/dreamball.wasm');
			const mod = await WebAssembly.compile(readFileSync(path));
			let inst: WebAssembly.Instance;
			inst = await WebAssembly.instantiate(mod, {
				env: {
					getRandomBytes: (p: number, n: number) =>
						crypto.getRandomValues(new Uint8Array((inst.exports.memory as WebAssembly.Memory).buffer, p, n))
				}
			});
			return inst.exports as unknown as BallWasm;
		})();
	}
	return promise;
}

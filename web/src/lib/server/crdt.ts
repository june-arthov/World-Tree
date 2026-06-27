/**
 * crdt.ts — the CRDT durable-state API (mounted under /api/crdt).
 *
 *   POST /api/crdt/:scope/actions   append one signed action (verified, idempotent)
 *   GET  /api/crdt/:scope/snapshot  fold the scope's log into a board view
 *
 * Verify-on-write: forged signatures are rejected at the boundary, so the fold
 * trusts the stored log. Snapshots are folded on read (caching deferred).
 */
import { Elysia, t } from 'elysia';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { actions as actionsTable, pubkeys } from './db/schema';
import { getBallWasm } from './dreamball-node';
import { verifyWire, decodeWire, rowToOp, fromHex, type WireAction } from '../crdt-actions';
import { foldScope, kanbanView, KANBAN } from '../crdt';

const Wire = t.Object({
	kind: t.String(),
	actor: t.String(),
	signature: t.String(),
	id: t.String(),
	contentHash: t.String(),
	hlc: t.Tuple([t.Number(), t.Number()]),
	parents: t.Array(t.String()),
	payload: t.String()
});

export const crdt = new Elysia({ prefix: '/crdt' })
	.post(
		'/:scope/actions',
		async ({ params, body, set }) => {
			const wire = body as WireAction;
			const w = await getBallWasm();
			if (!(await verifyWire(w, wire))) {
				set.status = 422;
				return { error: 'signature verification failed' };
			}
			const op = decodeWire(wire);
			if (op.s !== params.scope) {
				set.status = 400;
				return { error: 'payload scope does not match URL scope' };
			}
			await db
				.insert(actionsTable)
				.values({
					id: wire.id,
					scope: op.s,
					entity: op.e,
					field: op.f,
					opType: op.o,
					hlcL: op.t[0],
					hlcC: op.t[1],
					actor: wire.actor,
					parents: wire.parents,
					contentHash: wire.contentHash,
					payload: fromHex(wire.payload),
					signature: wire.signature
				})
				.onConflictDoNothing(); // idempotent re-submission (id PK)
			await db.insert(pubkeys).values({ pubkey: wire.actor }).onConflictDoNothing();
			set.status = 201;
			return { ok: true, id: wire.id };
		},
		{ body: Wire }
	)
	.get('/:scope/snapshot', async ({ params }) => {
		const rows = await db.select().from(actionsTable).where(eq(actionsTable.scope, params.scope));
		const snap = foldScope(rows.map(rowToOp), KANBAN, params.scope);
		return { scope: params.scope, heads: snap.heads, board: kanbanView(snap), entities: snap.entities };
	});

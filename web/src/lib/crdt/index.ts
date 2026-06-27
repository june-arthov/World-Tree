/**
 * crdt — durable-state convergence engine (docs/specs/crdt-merge.md).
 *
 * Pure, signing-free merge core: ops in → materialized snapshot out, identical
 * on every replica with the same op set. The DreamBall signing bridge that turns
 * a CrdtOp into a signed action lives in ./author-op (it pulls in the wasm); the
 * merge engine here stays sync and unit-testable without it.
 */
export * from './core';
export * from './primitives';
export * from './frackey';
export * from './schema';
export * from './fold';
export * from './snapshot';
export * from './kanban';

<script lang="ts">
	import { onMount } from 'svelte';
	import { createBoard, type Board } from '$lib/kanban-client';
	import type { BoardView } from '$lib/crdt';

	const SCOPE = 'kanban-main';

	let board = $state<Board | null>(null);
	let view = $state<BoardView | null>(null);
	let error = $state<string | null>(null);
	let dragId = $state<string | null>(null);
	let newColumn = $state('');
	let drafts = $state<Record<string, string>>({});

	async function reload() {
		try {
			view = await board!.refresh();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	onMount(async () => {
		try {
			board = await createBoard(SCOPE);
			await reload();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	});

	const cols = $derived(view?.columns ?? []);
	const lastColPos = $derived(cols.length ? cols[cols.length - 1].pos : null);

	async function addColumn() {
		const t = newColumn.trim();
		if (!t || !board) return;
		newColumn = '';
		await board.addColumn(t, lastColPos);
		await reload();
	}

	async function addCard(colId: string) {
		const t = (drafts[colId] ?? '').trim();
		if (!t || !board) return;
		drafts[colId] = '';
		const col = cols.find((c) => c.id === colId);
		const last = col && col.cards.length ? col.cards[col.cards.length - 1].pos : null;
		await board.addCard(colId, t, last);
		await reload();
	}

	async function rename(id: string, current: string | null) {
		const next = prompt('Title', current ?? '');
		if (next == null || !board) return;
		await board.rename(id, next);
		await reload();
	}

	async function remove(id: string) {
		if (!board) return;
		await board.remove(id);
		await reload();
	}

	// Drop `dragId` into `colId`, before card `beforeId` (or at end if null).
	async function drop(colId: string, beforeId: string | null) {
		if (!dragId || !board) return;
		const col = cols.find((c) => c.id === colId);
		if (!col) return;
		const list = col.cards.filter((c) => c.id !== dragId);
		let prev: string | null;
		let next: string | null;
		if (beforeId) {
			const i = list.findIndex((c) => c.id === beforeId);
			prev = i > 0 ? list[i - 1].pos : null;
			next = list[i]?.pos ?? null;
		} else {
			prev = list.length ? list[list.length - 1].pos : null;
			next = null;
		}
		const id = dragId;
		dragId = null;
		await board.moveCard(id, colId, board.posBetween(prev, next));
		await reload();
	}

	const short = (h: string) => h.slice(0, 8);
</script>

<svelte:head><title>Kanban — World-Tree</title></svelte:head>

<main>
	<header>
		<h1>Kanban</h1>
		<p class="sub">
			signed, conflict-free durable state · scope <code>{SCOPE}</code>
			{#if board}· you <code>{short(board.me)}</code>{/if}
		</p>
	</header>

	{#if error}
		<div class="err"><strong>error</strong> <pre>{error}</pre></div>
	{:else if !view}
		<p class="muted">loading…</p>
	{:else}
		<div class="cols">
			{#each cols as col (col.id)}
				<section
					class="col"
					role="list"
					ondragover={(e) => e.preventDefault()}
					ondrop={(e) => {
						e.preventDefault();
						drop(col.id, null);
					}}
				>
					<div class="col-h">
						<button class="title" onclick={() => rename(col.id, col.title)}>{col.title ?? '—'}</button>
						<button class="x" title="delete column" onclick={() => remove(col.id)}>×</button>
					</div>

					{#each col.cards as card (card.id)}
						<div
							class="card"
							class:dragging={dragId === card.id}
							draggable="true"
							role="listitem"
							ondragstart={() => (dragId = card.id)}
							ondragend={() => (dragId = null)}
							ondragover={(e) => e.preventDefault()}
							ondrop={(e) => {
								e.preventDefault();
								e.stopPropagation();
								drop(col.id, card.id);
							}}
						>
							<button class="ctitle" onclick={() => rename(card.id, card.title)}>{card.title ?? '—'}</button>
							<button class="x" title="delete" onclick={() => remove(card.id)}>×</button>
						</div>
					{/each}

					<form
						class="add"
						onsubmit={(e) => {
							e.preventDefault();
							addCard(col.id);
						}}
					>
						<input placeholder="+ card" bind:value={drafts[col.id]} />
					</form>
				</section>
			{/each}

			<form
				class="add-col"
				onsubmit={(e) => {
					e.preventDefault();
					addColumn();
				}}
			>
				<input placeholder="+ column" bind:value={newColumn} />
			</form>
		</div>
	{/if}
</main>

<style>
	:global(body) {
		margin: 0;
		background: #0b0e14;
		color: #cdd6f4;
	}
	main {
		padding: 2rem 1.25rem 4rem;
		font: 14px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
	}
	h1 {
		font-size: 1.2rem;
		margin: 0 0 0.2rem;
		color: #f5c2e7;
	}
	.sub {
		color: #6c7086;
		margin: 0 0 1.5rem;
	}
	code {
		color: #f9e2af;
	}
	.muted {
		color: #6c7086;
	}
	.err {
		border: 1px solid #5b2230;
		border-radius: 8px;
		padding: 0.75rem 1rem;
		color: #f38ba8;
	}
	.cols {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
		overflow-x: auto;
	}
	.col {
		background: #11151f;
		border: 1px solid #1e2330;
		border-radius: 10px;
		padding: 0.75rem;
		min-width: 230px;
		max-width: 230px;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.col-h {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.title {
		color: #89b4fa;
		font-weight: 600;
	}
	.card {
		background: #181d2a;
		border: 1px solid #262c3d;
		border-radius: 8px;
		padding: 0.5rem 0.6rem;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		cursor: grab;
	}
	.card.dragging {
		opacity: 0.4;
	}
	.ctitle {
		text-align: left;
		flex: 1;
		color: #cdd6f4;
	}
	button {
		background: none;
		border: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
		padding: 0;
	}
	.x {
		color: #6c7086;
		padding: 0 0.25rem;
	}
	.x:hover {
		color: #f38ba8;
	}
	.add input,
	.add-col input {
		width: 100%;
		box-sizing: border-box;
		background: #0b0e14;
		border: 1px solid #1e2330;
		border-radius: 6px;
		color: #cdd6f4;
		padding: 0.4rem 0.5rem;
		font: inherit;
	}
	.add-col {
		min-width: 230px;
	}
</style>

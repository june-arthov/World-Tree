<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '$lib/api';

	type Row = { id: number; text: string; author: string; createdAt: string };

	let items = $state<Row[]>([]);
	let text = $state('');
	let author = $state('');
	let error = $state('');

	async function load() {
		const { data } = await api.api.wishlist.get();
		if (data) items = data as unknown as Row[]; // wire JSON: createdAt is a string, Eden infers Date
	}

	async function add() {
		error = '';
		if (!text.trim()) return;
		const { error: err, status } = await api.api.wishlist.post({
			text: text.trim(),
			author: author.trim() || undefined
		});
		if (status === 409) {
			error = 'That wish is already on the list.';
			return;
		}
		if (err) {
			error = 'Could not save — check it and try again.';
			return;
		}
		text = '';
		await load();
	}

	onMount(load);
</script>

<main>
	<h1>Wishlist</h1>
	<p class="sub">Postgres-backed · deduped in SQL · validated end-to-end via Eden + TypeBox</p>

	<form onsubmit={(e) => { e.preventDefault(); add(); }}>
		<input placeholder="a wish…" bind:value={text} maxlength="280" />
		<input placeholder="your name" bind:value={author} maxlength="80" />
		<button type="submit">Add</button>
	</form>

	{#if error}<p class="err">{error}</p>{/if}

	<ul>
		{#each items as it (it.id)}
			<li><span>{it.text}</span> <small>— {it.author}</small></li>
		{:else}
			<li class="empty">No wishes yet.</li>
		{/each}
	</ul>
</main>

<style>
	main { max-width: 40rem; margin: 3rem auto; font-family: system-ui, sans-serif; padding: 0 1rem; }
	h1 { margin-bottom: 0.25rem; }
	.sub { color: #666; font-size: 0.85rem; margin-top: 0; }
	form { display: flex; gap: 0.5rem; margin: 1.5rem 0; }
	input { flex: 1; padding: 0.5rem; border: 1px solid #ccc; border-radius: 0.375rem; }
	button { padding: 0.5rem 1rem; border: 0; border-radius: 0.375rem; background: #1a1a1a; color: #fff; cursor: pointer; }
	.err { color: #c00; font-size: 0.9rem; }
	ul { list-style: none; padding: 0; }
	li { padding: 0.5rem 0; border-bottom: 1px solid #eee; }
	small { color: #888; }
	.empty { color: #aaa; border: 0; }
</style>

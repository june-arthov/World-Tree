<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';
	import { parseBall, verifyBall, fetchBall, type VerifyResult } from '$lib/dreamball';

	type Json = Record<string, unknown>;

	const SAMPLES = [
		{ label: 'Avatar', url: `${base}/sample.ball` },
		{ label: 'Scene', url: `${base}/scene.ball` }
	];

	let loading = $state(true);
	let error = $state<string | null>(null);
	let source = $state('');
	let byteLen = $state(0);
	let ball = $state<Json | null>(null);
	let verify = $state<VerifyResult | null>(null);

	const isPrimitive = (v: unknown) =>
		v === null || v === undefined || ['string', 'number', 'boolean'].includes(typeof v);

	const coreEntries = $derived(
		ball ? Object.entries(ball).filter(([k, v]) => k !== 'signatures' && k !== 'look' && isPrimitive(v)) : []
	);
	const signatures = $derived(Array.isArray(ball?.signatures) ? (ball.signatures as Json[]) : []);
	const look = $derived((ball?.look ?? null) as Json | null);
	const lookAssets = $derived(Array.isArray(look?.asset) ? (look.asset as Json[]) : []);
	const nestedEntries = $derived(
		ball
			? Object.entries(ball).filter(([k, v]) => k !== 'signatures' && k !== 'look' && !isPrimitive(v))
			: []
	);
	const rawJson = $derived(ball ? JSON.stringify(ball, null, 2) : '');

	function hasCborTag(v: unknown): boolean {
		if (!v || typeof v !== 'object') return false;
		if ('__cborTag' in (v as Json)) return true;
		return Object.values(v as Json).some((x) => hasCborTag(x));
	}

	function fmt(v: unknown): string {
		if (v === null || v === undefined) return '—';
		if (typeof v === 'string') return v;
		return JSON.stringify(v);
	}

	function urlsOf(a: Json): string[] {
		return Array.isArray(a.url) ? (a.url as string[]) : [];
	}

	async function decode(bytes: Uint8Array, label: string) {
		loading = true;
		error = null;
		source = label;
		byteLen = bytes.length;
		try {
			ball = await parseBall(bytes);
			verify = await verifyBall(bytes);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			ball = null;
			verify = null;
		} finally {
			loading = false;
		}
	}

	async function load(url: string) {
		try {
			await decode(await fetchBall(url), url);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			loading = false;
		}
	}

	async function onFile(ev: Event) {
		const input = ev.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		if (!f) return;
		await decode(new Uint8Array(await f.arrayBuffer()), f.name);
	}

	onMount(() => load(SAMPLES[1].url)); // default to the scene ball
</script>

<svelte:head><title>DreamBall viewer</title></svelte:head>

<main>
	<header>
		<h1>DreamBall viewer</h1>
		<p class="sub">
			<code>dreamball.wasm</code> · ball/1 · decoded in-browser, one host import
			(<code>crypto.getRandomValues</code>)
		</p>
		<div class="loaders">
			{#each SAMPLES as s (s.url)}
				<button class:active={source === s.url} onclick={() => load(s.url)}>{s.label}</button>
			{/each}
			<label class="file">
				or a <code>.ball</code> file
				<input type="file" accept=".ball" onchange={onFile} />
			</label>
		</div>
	</header>

	{#if loading}
		<p class="muted">decoding…</p>
	{:else if error}
		<div class="card err"><strong>error</strong><pre>{error}</pre></div>
	{:else if ball}
		<div class="meta">
			<span class="src">{source}</span>
			<span class="muted">{byteLen.toLocaleString()} bytes</span>
			{#if verify?.ok}
				<span class="pill ok">signatures verify{verify.hadEd25519 ? '' : ' (none present)'}</span>
			{:else if verify}
				<span class="pill bad">verify failed: {verify.reason}</span>
			{/if}
		</div>

		<section class="card">
			<h2>Core <span class="muted">— {coreEntries.length} fields</span></h2>
			<table>
				<tbody>
					{#each coreEntries as [k, v] (k)}
						<tr><th>{k}</th><td title={fmt(v)}>{fmt(v)}</td></tr>
					{/each}
				</tbody>
			</table>
		</section>

		{#if look}
			<section class="card">
				<h2>Look / scene <span class="muted">— {lookAssets.length} asset{lookAssets.length === 1 ? '' : 's'}</span></h2>
				<table>
					<tbody>
						{#if look.background}<tr><th>background</th><td>{fmt(look.background)}</td></tr>{/if}
						{#if look.note}<tr><th>note</th><td>{fmt(look.note)}</td></tr>{/if}
					</tbody>
				</table>
				{#each lookAssets as a, i (i)}
					<div class="asset">
						<div class="asset-h">
							<span class="pill mt">{fmt(a['media-type'])}</span>
							{#if a.note}<span class="muted">{fmt(a.note)}</span>{/if}
						</div>
						<table>
							<tbody>
								{#each urlsOf(a) as u (u)}
									<tr><th>url</th><td><a href={u} target="_blank" rel="noreferrer">{u}</a></td></tr>
								{/each}
								{#if a.hash}<tr><th>hash</th><td>{fmt(a.hash)}</td></tr>{/if}
								{#if a.embedded}<tr><th>embedded</th><td class="muted">{String(a.embedded).length} bytes inline</td></tr>{/if}
							</tbody>
						</table>
					</div>
				{/each}
				<p class="hint">↳ media-typed pointers — your renderer fetches the GLB / scape-JSON and draws it.</p>
			</section>
		{/if}

		<section class="card">
			<h2>Signatures <span class="muted">— {signatures.length}</span></h2>
			{#if signatures.length === 0}
				<p class="muted">none</p>
			{:else}
				{#each signatures as sig, i (i)}
					<div class="sig">
						<div class="sig-h">#{i + 1}</div>
						<table>
							<tbody>
								{#each Object.entries(sig) as [k, v] (k)}
									<tr><th>{k}</th><td title={fmt(v)}>{fmt(v)}</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/each}
			{/if}
		</section>

		{#if nestedEntries.length > 0}
			<section class="card">
				<h2>Other nested slots <span class="muted">— {nestedEntries.length}</span></h2>
				{#each nestedEntries as [k, v] (k)}
					<div class="nested">
						<div class="nested-h">
							<code>{k}</code>
							{#if hasCborTag(v)}
								<span class="pill tag">opaque · __cborTag (renderer's job)</span>
							{/if}
						</div>
						<pre>{JSON.stringify(v, null, 2)}</pre>
					</div>
				{/each}
			</section>
		{/if}

		<section class="card">
			<h2>Raw decoded JSON</h2>
			<pre class="raw">{rawJson}</pre>
		</section>
	{/if}
</main>

<style>
	:global(body) { margin: 0; background: #0b0e14; color: #cdd6f4; }
	main { max-width: 940px; margin: 0 auto; padding: 2rem 1.25rem 4rem; font: 14px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; }
	h1 { font-size: 1.2rem; margin: 0 0 0.2rem; color: #f5c2e7; }
	h2 { font-size: 0.95rem; margin: 0 0 0.6rem; color: #89b4fa; }
	.sub { color: #6c7086; margin: 0 0 1rem; }
	.loaders { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
	button { font: inherit; background: #11151f; color: #cdd6f4; border: 1px solid #1e2330; border-radius: 7px; padding: 0.25rem 0.8rem; cursor: pointer; }
	button.active { border-color: #89b4fa; color: #89b4fa; }
	.file { font-size: 0.85rem; color: #a6adc8; }
	.file input { color: #cdd6f4; }
	.meta { display: flex; gap: 0.75rem; align-items: center; flex-wrap: wrap; margin: 1.25rem 0 1rem; }
	.src { color: #f9e2af; }
	.muted { color: #6c7086; font-weight: 400; }
	.card { background: #11151f; border: 1px solid #1e2330; border-radius: 10px; padding: 1rem 1.25rem; margin: 0 0 1rem; }
	.err { border-color: #5b2230; }
	table { width: 100%; border-collapse: collapse; }
	th { text-align: left; color: #94e2d5; font-weight: 500; vertical-align: top; padding: 0.2rem 0.9rem 0.2rem 0; white-space: nowrap; width: 1%; }
	td { color: #cdd6f4; padding: 0.2rem 0; word-break: break-all; }
	td a { color: #89b4fa; }
	.pill { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; font-size: 0.78rem; }
	.ok { background: #1e3a2a; color: #a6e3a1; }
	.bad { background: #3a1e22; color: #f38ba8; }
	.tag { background: #2a2440; color: #cba6f7; }
	.mt { background: #1e2a3a; color: #89dceb; }
	.asset, .sig, .nested { border-top: 1px solid #1e2330; padding-top: 0.6rem; margin-top: 0.6rem; }
	.asset-h, .sig-h, .nested-h { color: #fab387; margin-bottom: 0.3rem; display: flex; gap: 0.6rem; align-items: center; }
	.hint { color: #6c7086; margin: 0.6rem 0 0; font-size: 0.82rem; }
	pre { background: #0b0e14; border: 1px solid #1e2330; border-radius: 8px; padding: 0.9rem; overflow: auto; margin: 0.3rem 0 0; }
	pre.raw { max-height: 46vh; }
</style>

<script lang="ts">
	import Poster from './Poster.svelte';
	import type { SearchResult } from '#lib/people.ts';

	type Props = {
		value: string;
		id?: string;
		placeholder?: string;
		autofocus?: boolean;
		/** only show films (no series) */
		moviesOnly?: boolean;
		/** titles to hide from results (e.g. already in a list), as "kind:tmdbId" */
		exclude?: string[];
		onpick: (r: SearchResult) => void;
		/** the user typed (the previous pick no longer matches) */
		ontype?: () => void;
		/** Enter pressed while no result list is open */
		onenter?: () => void;
		onerror?: (message: string) => void;
	};
	let {
		value = $bindable(),
		id,
		placeholder = 'Search…',
		autofocus = false,
		moviesOnly = false,
		exclude = [],
		onpick,
		ontype,
		onenter,
		onerror
	}: Props = $props();

	let raw = $state<SearchResult[]>([]);
	const results = $derived(
		raw.filter(
			(r) => (!moviesOnly || r.kind === 'movie') && !exclude.includes(`${r.kind}:${r.tmdbId}`)
		)
	);
	let open = $state(false);
	let hl = $state(0);
	let searching = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let seq = 0;

	// results arrive 7 at a time; the next 7 load once the highlight (or scroll) reaches the
	// second-to-last chunk, so there's always a chunk ready below
	const CHUNK = 7;
	let current = ''; // the query the results belong to
	let more = $state(false);
	let loadingMore = $state(false);
	let list = $state<HTMLDivElement>();

	function onInput() {
		ontype?.();
		clearTimeout(timer);
		const q = value.trim();
		if (q.length < 2) {
			raw = [];
			open = false;
			return;
		}
		timer = setTimeout(() => void runSearch(q), 250);
	}

	type Chunk = { results: SearchResult[]; more: boolean };
	async function fetchChunk(q: string, offset: number): Promise<Chunk> {
		const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&offset=${offset}`);
		const data = (await res.json()) as Chunk | { error?: string };
		if (!('results' in data)) throw new Error(data.error ?? 'Search failed');
		return data;
	}

	async function runSearch(q: string) {
		const mine = ++seq;
		searching = true;
		try {
			const first = await fetchChunk(q, 0);
			if (mine !== seq) return;
			current = q;
			raw = first.results;
			more = first.more;
			hl = 0;
			open = true;
			if (list) list.scrollTop = 0;
		} catch (e) {
			if (mine === seq) onerror?.(e instanceof Error ? e.message : 'Search failed');
		} finally {
			if (mine === seq) searching = false;
		}
		if (mine === seq) void loadMore(); // the second chunk, ready before it's needed
	}

	async function loadMore() {
		if (!more || loadingMore || !current) return;
		const mine = seq;
		loadingMore = true;
		try {
			const next = await fetchChunk(current, raw.length);
			if (mine !== seq) return;
			const have = new Set(raw.map((r) => `${r.kind}:${r.tmdbId}`));
			raw = [...raw, ...next.results.filter((r) => !have.has(`${r.kind}:${r.tmdbId}`))];
			more = next.more && next.results.length > 0;
		} catch {
			if (mine === seq) more = false;
		} finally {
			if (mine === seq) loadingMore = false;
		}
		// filtered lists (films only, exclusions) may still be short: keep a chunk ahead
		if (mine === seq) ensureAhead();
	}

	/** Load the next chunk once the highlight is within the last loaded chunk. */
	function ensureAhead() {
		if (results.length - hl <= CHUNK) void loadMore();
	}

	function onScroll() {
		if (!list) return;
		const row = list.scrollHeight / Math.max(1, results.length + 1);
		if (list.scrollTop + list.clientHeight >= list.scrollHeight - row * CHUNK) void loadMore();
	}

	// keep the highlighted row in view while moving with the arrow keys
	$effect(() => {
		list?.querySelector(`[data-i="${hl}"]`)?.scrollIntoView({ block: 'nearest' });
	});

	function pick(r: SearchResult) {
		open = false;
		onpick(r);
	}

	function onKey(e: KeyboardEvent) {
		if (!open || !results.length) {
			if (e.key === 'Enter') onenter?.();
			return;
		}
		if (e.key === 'ArrowDown') {
			hl = Math.min(hl + 1, results.length - 1);
			ensureAhead();
		} else if (e.key === 'ArrowUp') hl = Math.max(hl - 1, 0);
		else if (e.key === 'Enter') pick(results[hl]);
		else if (e.key === 'Escape') open = false;
		else return;
		e.preventDefault();
		e.stopPropagation();
	}

	const highlight = (title: string) => {
		const q = value.trim();
		const i = title.toLowerCase().indexOf(q.toLowerCase());
		return i < 0 || !q
			? [title, '', '']
			: [title.slice(0, i), title.slice(i, i + q.length), title.slice(i + q.length)];
	};
</script>

<!-- svelte-ignore a11y_autofocus -->
<input
	{id}
	type="text"
	{placeholder}
	autocomplete="off"
	{autofocus}
	bind:value
	oninput={onInput}
	onkeydown={onKey}
	onblur={() => setTimeout(() => (open = false), 120)}
/>
<div class={['ac-list', { open }]} bind:this={list} onscroll={onScroll}>
	{#if !results.length}
		<div class="ac-item"><span class="s">{searching ? 'Searching…' : 'No results'}</span></div>
	{/if}
	{#each results as r, i (r.kind + r.tmdbId)}
		{const [a, b, c] = $derived(highlight(r.title))}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={['ac-item', { hl: i === hl }]}
			data-i={i}
			onmousedown={(e) => (e.preventDefault(), pick(r))}
		>
			<Poster title={r.title} path={r.posterPath} size="w154" />
			<div>
				<div class="t">
					{a}<mark>{b}</mark>{c} <small>({r.yearLabel})</small>
					{#if r.kind === 'tv'}<span class="tag">Series</span>{/if}
				</div>
				<div class="s">
					{#if r.kind === 'tv'}
						{r.credit ?? 'Series'} · {r.seasonEpisodes?.length ?? '?'} season{r.seasonEpisodes
							?.length === 1
							? ''
							: 's'}
					{:else}
						{r.credit ?? 'Film'}{r.runtime ? ` · ${r.runtime} min` : ''}
					{/if}
				</div>
			</div>
		</div>
	{/each}
	{#if results.length}
		<div class="ac-foot">
			{loadingMore ? 'Loading more…' : more ? 'results via TMDB' : 'End of results · via TMDB'}
		</div>
	{/if}
</div>

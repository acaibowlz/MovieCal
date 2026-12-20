<script lang="ts">
	import Poster from './Poster.svelte';
	import type { SearchHit, SearchResult } from '#lib/people.ts';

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

	let raw = $state<SearchHit[]>([]);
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
	let controller: AbortController | undefined;

	// ---- details (director / runtime, network / seasons) load only for rows that come into view
	const keyOf = (r: SearchHit) => `${r.kind}:${r.tmdbId}`;
	let info = $state<Record<string, SearchResult>>({});
	// in-flight requests, only to avoid asking twice; nothing renders from it
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const loading = new Map<string, Promise<SearchResult>>();
	function detailsFor(r: SearchHit): Promise<SearchResult> {
		const k = keyOf(r);
		if (info[k]) return Promise.resolve(info[k]);
		let p = loading.get(k);
		if (!p) {
			p = fetch(`/api/title?kind=${r.kind}&id=${r.tmdbId}`)
				.then(async (res) => {
					const d = (await res.json()) as SearchResult | { error?: string };
					if (!res.ok || !('tmdbId' in d))
						throw new Error(('error' in d && d.error) || 'Could not load the title');
					info[k] = d;
					return d;
				})
				.finally(() => loading.delete(k));
			loading.set(k, p);
		}
		return p;
	}
	// watch rows inside the open dropdown; a row that becomes visible fetches its details
	$effect(() => {
		if (!list || !open || !results.length) return;
		const rows = results;
		const io = new IntersectionObserver(
			(seen) => {
				for (const e of seen) {
					const r = e.isIntersecting ? rows[Number((e.target as HTMLElement).dataset.i)] : null;
					if (r) detailsFor(r).catch(() => {});
				}
			},
			{ root: list }
		);
		list.querySelectorAll('[data-i]').forEach((el) => io.observe(el));
		return () => io.disconnect();
	});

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

	type Chunk = { results: SearchHit[]; more: boolean };
	async function fetchChunk(q: string, offset: number, signal?: AbortSignal): Promise<Chunk> {
		const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&offset=${offset}`, { signal });
		const data = (await res.json()) as Chunk | { error?: string };
		if (!('results' in data)) throw new Error(data.error ?? 'Search failed');
		return data;
	}

	async function runSearch(q: string) {
		const mine = ++seq;
		// a newer search makes the older one pointless: cancel it
		controller?.abort();
		controller = new AbortController();
		searching = true;
		try {
			const first = await fetchChunk(q, 0, controller.signal);
			if (mine !== seq) return;
			current = q;
			raw = first.results;
			more = first.more;
			hl = 0;
			open = true;
			if (list) list.scrollTop = 0;
		} catch (e) {
			if (mine === seq && !(e instanceof DOMException && e.name === 'AbortError'))
				onerror?.(e instanceof Error ? e.message : 'Search failed');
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
			const next = await fetchChunk(current, raw.length, controller?.signal);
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

	// picking needs the details (seasons, runtime…); usually already loaded for a visible row
	let picking = $state(false);
	async function pick(r: SearchHit) {
		open = false;
		picking = true;
		try {
			onpick(await detailsFor(r));
		} catch (e) {
			onerror?.(e instanceof Error ? e.message : 'Could not load the title');
		} finally {
			picking = false;
		}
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
		else if (e.key === 'Enter') void pick(results[hl]);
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
	{#if picking}
		<div class="ac-item"><span class="s">Loading title…</span></div>
	{/if}
	{#each results as r, i (keyOf(r))}
		{const [a, b, c] = $derived(highlight(r.title))}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={['ac-item', { hl: i === hl }]}
			data-i={i}
			onmousedown={(e) => (e.preventDefault(), void pick(r))}
		>
			<Poster title={r.title} path={r.posterPath} size="w154" />
			<div>
				<div class="t">
					{a}<mark>{b}</mark>{c} <small>({r.yearLabel})</small>
					{#if r.kind === 'tv'}<span class="tag">Series</span>{/if}
				</div>
				<div class="s">
					{#if info[keyOf(r)]}
						{const d = $derived(info[keyOf(r)])}
						{#if r.kind === 'tv'}
							{d.credit ?? 'Series'} · {d.seasonEpisodes?.length ?? '?'} season{d.seasonEpisodes
								?.length === 1
								? ''
								: 's'}
						{:else}
							{d.credit ?? 'Film'}{d.runtime ? ` · ${d.runtime} min` : ''}
						{/if}
					{:else}
						<span class="ac-wait">{r.kind === 'tv' ? 'Series' : 'Film'}</span>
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

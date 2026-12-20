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

	async function runSearch(q: string) {
		const mine = ++seq;
		searching = true;
		try {
			const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
			const data = (await res.json()) as SearchResult[] | { error?: string };
			if (mine !== seq) return;
			raw = Array.isArray(data) ? data : [];
			if (!Array.isArray(data)) onerror?.(data.error ?? 'Search failed');
			hl = 0;
			open = true;
		} catch {
			if (mine === seq) onerror?.('Search failed');
		} finally {
			if (mine === seq) searching = false;
		}
	}

	function pick(r: SearchResult) {
		open = false;
		onpick(r);
	}

	function onKey(e: KeyboardEvent) {
		if (!open || !results.length) {
			if (e.key === 'Enter') onenter?.();
			return;
		}
		if (e.key === 'ArrowDown') hl = (hl + 1) % results.length;
		else if (e.key === 'ArrowUp') hl = (hl - 1 + results.length) % results.length;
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
<div class={['ac-list', { open }]}>
	{#if !results.length}
		<div class="ac-item"><span class="s">{searching ? 'Searching…' : 'No results'}</span></div>
	{/if}
	{#each results as r, i (r.kind + r.tmdbId)}
		{const [a, b, c] = $derived(highlight(r.title))}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class={['ac-item', { hl: i === hl }]} onmousedown={(e) => (e.preventDefault(), pick(r))}>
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
	{#if results.length}<div class="ac-foot">results via TMDB</div>{/if}
</div>

<script lang="ts">
	import Header from '#lib/components/Header.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import Stars from '#lib/components/Stars.svelte';
	import { fmtShort, parse, spanLabel } from '#lib/calendar.ts';
	import { whoColor, whoLabel, type WatchedTitle } from '#lib/people.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	/** the query the results answer; empty until the first answer */
	let answered = $state('');
	let results = $state<WatchedTitle[]>([]);
	let error = $state('');
	let searching = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let controller: AbortController | undefined;

	function onInput() {
		clearTimeout(timer);
		controller?.abort(); // an older search no longer matters
		error = '';
		const q = query.trim();
		searching = q.length >= 2;
		if (searching) timer = setTimeout(() => void run(q), 250);
		else {
			answered = '';
			results = [];
		}
	}

	async function run(q: string) {
		const mine = (controller = new AbortController());
		try {
			const res = await fetch(`/api/watched?q=${encodeURIComponent(q)}`, { signal: mine.signal });
			const body = (await res.json()) as { results?: WatchedTitle[]; error?: string };
			if (!body.results) throw new Error(body.error ?? 'Search failed');
			results = body.results;
			answered = q;
		} catch (e) {
			if (mine.signal.aborted) return;
			results = [];
			answered = '';
			error = e instanceof Error ? e.message : 'Search failed';
		}
		if (mine === controller) searching = false;
	}

	const when = (t: WatchedTitle, e: WatchedTitle['entries'][number]) =>
		t.kind === 'tv'
			? `Season ${e.season} · ${spanLabel(e, true)}`
			: `${fmtShort(parse(e.start))}, ${e.start.slice(0, 4)}`;
</script>

<svelte:head><title>Search · MovieCal</title></svelte:head>

<Header me={data.me} view={null} />

<div class="toolbar rank-bar">
	<h1>Search</h1>
	<div class="spacer"></div>
	<span class="rank-status">{searching ? 'Searching…' : ''}</span>
</div>

<main class="ranking">
	{#if error}<div class="form-error">{error}</div>{/if}

	<ol class="rank-list">
		<li class="rank-row add">
			<div class="field rank-search">
				<!-- svelte-ignore a11y_autofocus -->
				<input
					type="text"
					placeholder="Did I watch this before?"
					aria-label="Did I watch this before?"
					autocomplete="off"
					autofocus
					bind:value={query}
					oninput={onInput}
				/>
			</div>
		</li>
		{#each results as t (t.titleId)}
			<li class="rank-row">
				<div class="rank-poster">
					<Poster title={t.title} year={t.yearLabel} path={t.posterPath} size="w342" />
				</div>
				<div class="rank-info">
					<div class="t">{t.title} <small>{t.yearLabel}</small></div>
					{#each t.entries as e (e.id)}
						<div class="added">
							{#if data.people.length > 1}<span class="by" style:--c={whoColor(e.who, data.people)}>
									{whoLabel(e.who, data.people)}
								</span>{/if}
							{when(t, e)}
							{#if Object.values(e.ratings).some(Boolean)}
								<Stars entry={e} people={data.people} />
							{/if}
						</div>
					{/each}
				</div>
			</li>
		{/each}
	</ol>
	{#if answered && !results.length && !searching}
		<p class="rank-empty">No, “{answered}” isn't in your diary.</p>
	{/if}
</main>

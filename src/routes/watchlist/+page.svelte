<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import Header from '#lib/components/Header.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import TitleSearch from '#lib/components/TitleSearch.svelte';
	import { whoColor, whoLabel, type SearchResult, type WatchItem } from '#lib/people.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	let error = $state('');
	let saving = $state(false);
	// a series with several seasons, picked in the search: asks which season before adding
	let pending = $state<SearchResult | null>(null);
	let pendingSeason = $state<number | null>(null);

	const fmtAdded = (at: string) =>
		new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
	// the year leads the info line; the title line keeps the room for the season badge
	// with no episode count or runtime from TMDB, say at least what kind of title it is
	function about(f: WatchItem) {
		const facts = (
			f.kind === 'tv'
				? [
						f.episodes && `${f.episodes} episode${f.episodes > 1 ? 's' : ''}`,
						f.runtime && `~${f.runtime} min each`
					]
				: [f.runtime && `${f.runtime} min`]
		).filter(Boolean);
		if (!facts.length) facts.push(f.kind === 'tv' ? 'Series' : 'Film');
		return [f.yearLabel, ...facts].filter(Boolean).join(' · ');
	}

	async function send(url: string, init: RequestInit) {
		saving = true;
		error = '';
		try {
			const res = await fetch(url, init);
			if (!res.ok) {
				const body = (await res.json().catch(() => null)) as { error?: string } | null;
				throw new Error(body?.error ?? 'Could not save');
			}
			await refreshAll();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not save';
		} finally {
			saving = false;
		}
	}

	function add(r: SearchResult, season: number | null = null) {
		query = '';
		pending = null;
		void send('/api/watchlist', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ kind: r.kind, tmdbId: r.tmdbId, season })
		});
	}
	function pick(r: SearchResult) {
		if (r.kind === 'tv' && (r.seasonEpisodes?.length ?? 0) > 1) {
			query = '';
			pendingSeason = null;
			pending = r;
		} else add(r);
	}
	const remove = (f: WatchItem) => void send(`/api/watchlist/${f.titleId}`, { method: 'DELETE' });
</script>

<svelte:head><title>Watchlist · MovieCal</title></svelte:head>

<Header me={data.me} view={null} />

<div class="toolbar rank-bar">
	<h1>Watchlist</h1>
	<div class="spacer"></div>
	<span class="rank-status">
		{#if saving}Saving…{:else if data.list.length}{data.list.length} to watch{/if}
	</span>
</div>

<main class="ranking">
	{#if error}<div class="form-error">{error}</div>{/if}

	<ol class="rank-list">
		<li class="rank-row add">
			{#if pending}
				<div class="wpick">
					<span class="wpick-t">{pending.title} <small>{pending.yearLabel}</small></span>
					<div class="field">
						<select aria-label="Season of {pending.title}" bind:value={pendingSeason}>
							<option value={null}>Any season</option>
							{#each { length: pending.seasonEpisodes?.length ?? 0 }, i (i)}
								<option value={i + 1}>Season {i + 1}</option>
							{/each}
						</select>
					</div>
					<button class="btn primary" type="button" onclick={() => add(pending!, pendingSeason)}>
						Add
					</button>
					<button class="btn quiet" type="button" onclick={() => (pending = null)}>Cancel</button>
				</div>
			{:else}
				<div class="field ac rank-search">
					<TitleSearch
						placeholder="Add a film or series…"
						exclude={data.list.map((f) => `${f.kind}:${f.tmdbId}`)}
						bind:value={query}
						onpick={pick}
						onerror={(m: string) => (error = m)}
					/>
				</div>
			{/if}
		</li>
		{#each data.list as f (f.titleId)}
			<li class="rank-row">
				<div class="rank-poster">
					<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w342" />
				</div>
				<div class="rank-info">
					<div class="t wt">
						<span>{f.title}</span>
						{#if f.season}<span class="wseason">Season {f.season}</span>{/if}
					</div>
					<div class="s">
						{about(f)}
					</div>
					<div class="added">
						{#if data.people.length > 1}<span
								class="by"
								style:--c={whoColor(f.addedBy, data.people)}
							>
								{whoLabel(f.addedBy, data.people)}
							</span>{/if}
						Added {fmtAdded(f.addedAt)}
					</div>
				</div>
				<div class="rank-ctl">
					<button
						type="button"
						class="rm"
						title="Remove"
						disabled={saving}
						onclick={() => remove(f)}
					>
						×
					</button>
				</div>
			</li>
		{/each}
	</ol>
	{#if !data.list.length}
		<p class="rank-empty">Nothing here yet. Add something you want to watch.</p>
	{/if}
</main>

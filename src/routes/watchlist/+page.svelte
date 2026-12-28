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

	const fmtAdded = (at: string) =>
		new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
	const about = (f: WatchItem) =>
		(f.kind === 'tv'
			? [
					f.credit,
					f.episodes && `${f.episodes} episode${f.episodes > 1 ? 's' : ''}`,
					f.runtime && `~${f.runtime} min each`
				]
			: [f.credit, f.runtime && `${f.runtime} min`]
		)
			.filter(Boolean)
			.join(' · ');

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

	function add(r: SearchResult) {
		query = '';
		void send('/api/watchlist', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ kind: r.kind, tmdbId: r.tmdbId })
		});
	}
	const setSeason = (f: WatchItem, season: number | null) =>
		void send(`/api/watchlist/${f.titleId}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ season })
		});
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
			<div class="field ac rank-search">
				<TitleSearch
					placeholder="Add a film or series…"
					exclude={data.list.map((f) => `${f.kind}:${f.tmdbId}`)}
					bind:value={query}
					onpick={add}
					onerror={(m: string) => (error = m)}
				/>
			</div>
		</li>
		{#each data.list as f (f.titleId)}
			<li class="rank-row">
				<div class="rank-poster">
					<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w342" />
				</div>
				<div class="rank-info">
					<div class="t">{f.title} <small>{f.yearLabel}</small></div>
					<div class="s">
						{about(f)}
						{#if f.kind === 'tv' && f.seasons && f.seasons > 1}
							<!-- the chip shows the choice; the real select sits on it, invisible, so it can keep
							     16px text (no iPhone zoom on tap) while the chip matches the 12px line -->
							<span class={['wseason', { off: saving }]}>
								{f.season ? `Season ${f.season}` : 'Any season'}
								<select
									aria-label="Season of {f.title}"
									disabled={saving}
									value={f.season}
									onchange={(e) => setSeason(f, Number(e.currentTarget.value) || null)}
								>
									<option value={null}>Any season</option>
									{#each { length: f.seasons }, i (i)}
										<option value={i + 1}>Season {i + 1}</option>
									{/each}
								</select>
							</span>
						{/if}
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

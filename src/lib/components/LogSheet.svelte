<script lang="ts">
	import { untrack } from 'svelte';
	import Sheet from './Sheet.svelte';
	import Poster from './Poster.svelte';
	import TitleSearch from './TitleSearch.svelte';
	import { iso, STATUS_LABEL, type CalEntry, type Status, type Who } from '#lib/calendar.ts';
	import { viewersOf, whoColor, whoLabel, type Person, type SearchResult } from '#lib/people.ts';

	/** What the dropdown and the form work with: a TMDB title. */
	type Pick = {
		tmdbId: number | null;
		kind: 'movie' | 'tv';
		title: string;
		yearLabel: string;
		posterPath: string | null;
		runtime: number | null;
		credit: string | null;
		seasons: number;
		episodes?: number | null;
	};

	type Props = {
		people: Person[];
		/** default person / together for a new entry */
		who: Who;
		date: string;
		entry?: CalEntry | null;
		/** open a watching series ready to be stopped: e.g. { status: 'finished', on: today } */
		stopAs?: { status: Status; on: string } | null;
		onclose: () => void;
		onsaved: (r: { who: Who; date: string; title: string }) => void;
	};
	let {
		people,
		who: whoDefault,
		date,
		entry = null,
		stopAs = null,
		onclose,
		onsaved
	}: Props = $props();

	// ---- form state: the sheet is recreated each time it opens, so props are read once here
	const { init, whoDefault0, date0, stopAs0 } = untrack(() => ({
		init: entry,
		whoDefault0: whoDefault,
		date0: date,
		stopAs0: stopAs
	}));
	// a title not on TMDB is typed in by hand ("manual" mode)
	const initManual = !!init && init.tmdbId === null;
	let manual = $state(initManual);
	let mKind = $state<'movie' | 'tv'>(init?.kind ?? 'movie');
	let mTitle = $state(initManual ? init.title : '');
	let mYear = $state(initManual ? init.yearLabel : '');
	let mPoster = $state(initManual ? (init.posterPath ?? '') : '');
	let mSeasons = $state<number>(initManual ? (init.seasons ?? 1) : 1);
	let mRuntime = $state<number | null>(initManual ? init.runtime : null);
	let mCredit = $state(initManual ? (init.credit ?? '') : '');

	let selected = $state<Pick | null>(
		init && !initManual
			? {
					tmdbId: init.tmdbId,
					kind: init.kind,
					title: init.title,
					yearLabel: init.yearLabel,
					posterPath: init.posterPath,
					runtime: init.runtime,
					credit: init.credit,
					seasons: init.seasons ?? 1,
					episodes: init.episodes
				}
			: null
	);
	let query = $state(init ? `${init.title} (${init.yearLabel})` : '');
	let who = $state<Who>(init?.who ?? whoDefault0);
	let day = $state(init && init.kind === 'movie' ? init.start : date0);
	let season = $state(init?.season ?? 1);
	let started = $state(init?.kind === 'tv' ? init.start : date0);
	let finished = $state(stopAs0?.on ?? (init?.kind === 'tv' ? (init.end ?? '') : ''));
	let status = $state<Status>(stopAs0?.status ?? (init?.kind === 'tv' ? init.status : 'watching'));
	const live = $derived(status === 'watching');
	let ratings = $state<Record<string, number | null>>({ ...(init?.ratings ?? {}) });
	let notes = $state<Record<string, string>>(
		Object.fromEntries(Object.entries(init?.notes ?? {}).map(([k, v]) => [k, v ?? '']))
	);
	let error = $state('');
	let saving = $state(false);

	const tv = $derived(manual ? mKind === 'tv' : selected?.kind === 'tv');
	const seasonCount = $derived(manual ? Math.max(1, mSeasons || 1) : (selected?.seasons ?? 1));

	function goManual() {
		manual = true;
		// start from what was typed in the search box, minus a trailing "(year)"
		if (!mTitle) mTitle = query.replace(/\s*\([^)]*\)\s*$/, '').trim();
		error = '';
	}
	const keys = $derived(viewersOf({ who }, people));
	// series: rated when finished or dropped
	const rateable = $derived(!tv || status === 'finished' || status === 'dropped');

	function setStatus(next: Status) {
		status = next;
		if (next === 'watching') finished = '';
		else if (!finished) finished = iso(new Date());
	}

	function pick(r: SearchResult) {
		selected = { ...r, seasons: r.seasonEpisodes?.length || 1 };
		query = `${r.title} (${r.yearLabel})`;
		season = Math.min(season, selected.seasons);
	}

	// ---- rating: click the left half of a star for ½
	function rate(key: string, star: number, e: MouseEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		ratings[key] = star * 2 - (e.clientX - r.left < r.width / 2 ? 1 : 0);
	}

	async function save() {
		if (manual && !mTitle.trim()) {
			error = 'Enter a title';
			return;
		}
		if (!manual && !selected) {
			error = 'Pick a title from the list, or add it manually';
			return;
		}
		const name = manual ? mTitle.trim() : selected!.title;
		if (tv && !live && !finished) {
			error = status === 'finished' ? 'Pick the day you finished' : 'Pick the day you stopped';
			return;
		}
		if (tv && !live && finished < started) {
			error = `${status === 'finished' ? 'Finished' : 'Stopped'} is before Started`;
			return;
		}
		saving = true;
		error = '';
		const body = {
			...(manual
				? {
						kind: mKind,
						titleId: initManual ? init.titleId : null,
						manual: {
							title: mTitle,
							year: mYear,
							posterUrl: mPoster,
							seasons: mKind === 'tv' ? mSeasons : null,
							runtime: mKind === 'movie' ? mRuntime : null,
							credit: mCredit
						}
					}
				: { tmdbId: selected!.tmdbId, kind: selected!.kind }),
			season: tv ? season : null,
			start: tv ? started : day,
			end: tv ? (live ? null : finished) : day,
			status: tv ? status : 'finished',
			who,
			ratings: Object.fromEntries(keys.map((k) => [k, rateable ? (ratings[k] ?? null) : null])),
			notes: Object.fromEntries(keys.map((k) => [k, notes[k] ?? '']))
		};
		try {
			const res = await fetch(entry ? `/api/entries/${entry.id}` : '/api/entries', {
				method: entry ? 'PUT' : 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => null)) as { error?: string } | null;
				error = body?.error ?? 'Could not save';
				return;
			}
			onsaved({ who, date: body.start, title: name + (tv ? ` S${season}` : '') });
		} finally {
			saving = false;
		}
	}
</script>

<Sheet title="{entry ? 'Edit' : 'Log'} {tv ? 'a series' : 'a film'}" {onclose}>
	<div class="sel-poster">
		{#if manual}
			<Poster title={mTitle || 'Untitled'} year={mYear} path={mPoster.trim() || null} />
			<div style="margin-top:8px;font-size:12px;color:var(--muted)">
				Added by hand{mPoster.trim() ? '' : ' · paste a poster link to show it here'}
			</div>
		{:else if selected}
			<Poster title={selected.title} year={selected.yearLabel} path={selected.posterPath} />
			<div style="margin-top:8px;font-size:12px;color:var(--muted)">
				{#if tv}{selected.credit ?? ''}<br />{selected.seasons} season{selected.seasons > 1
						? 's'
						: ''}
				{:else}{selected.credit ?? ''}<br />{selected.runtime ? `${selected.runtime} min` : ''}{/if}
			</div>
		{:else}
			<div class="empty">Search for a title</div>
		{/if}
	</div>
	<div class="flex1">
		{#if manual}
			<!-- the type of a saved hand-entered title stays fixed -->
			{#if !initManual}
				<div class="field">
					<span class="label">Type</span>
					<div class="whoSeg">
						<button
							type="button"
							class={{ on: mKind === 'movie' }}
							onclick={() => (mKind = 'movie')}
						>
							Film
						</button>
						<button type="button" class={{ on: mKind === 'tv' }} onclick={() => (mKind = 'tv')}>
							Series
						</button>
					</div>
				</div>
			{/if}
			<div class="field">
				<label for="mtitle">Title</label>
				<input id="mtitle" type="text" maxlength="200" bind:value={mTitle} />
			</div>
			<div class="row">
				<div class="field">
					<label for="myear">Year</label>
					<input id="myear" type="text" placeholder="2024" maxlength="9" bind:value={mYear} />
				</div>
				{#if mKind === 'tv'}
					<div class="field">
						<label for="mseasons">Seasons</label>
						<input id="mseasons" type="number" min="1" max="100" bind:value={mSeasons} />
					</div>
				{:else}
					<div class="field">
						<label for="mruntime">Runtime (min)</label>
						<input id="mruntime" type="number" min="1" max="1000" bind:value={mRuntime} />
					</div>
				{/if}
				<div class="field">
					<label for="mcredit">{mKind === 'tv' ? 'Network' : 'Director'}</label>
					<input id="mcredit" type="text" maxlength="100" bind:value={mCredit} />
				</div>
			</div>
			<div class="field">
				<label for="mposter">Poster link</label>
				<input
					id="mposter"
					type="text"
					inputmode="url"
					placeholder="https://… (right-click a poster → Copy image address)"
					bind:value={mPoster}
				/>
				{#if !initManual}
					<button type="button" class="linkish" onclick={() => (manual = false)}>
						← Search TMDB instead
					</button>
				{/if}
			</div>
		{:else}
			<div class="field ac">
				<label for="q">Title</label>
				<TitleSearch
					id="q"
					placeholder="Search films and series…"
					autofocus={!entry}
					bind:value={query}
					onpick={pick}
					ontype={() => (selected = null)}
					onenter={() => void save()}
					onerror={(m: string) => (error = m)}
				/>
				{#if !entry}
					<button type="button" class="linkish" onclick={goManual}>
						Can't find it? Add it manually
					</button>
				{/if}
			</div>
		{/if}

		<div class="field">
			<span class="label">Who watched</span>
			<div class="whoSeg">
				{#each [...people.map((p) => p.key), 'together'] as k (k)}
					<button type="button" class={{ on: who === k }} onclick={() => (who = k)}>
						<span class="pdot" style:background={whoColor(k, people)}></span>{whoLabel(k, people)}
					</button>
				{/each}
			</div>
		</div>

		{#if !tv}
			<div class="row">
				<div class="field">
					<label for="day">Watched on</label><input id="day" type="date" bind:value={day} />
				</div>
			</div>
		{:else}
			<div class="row">
				<div class="field" style="flex:0 0 86px">
					<label for="season">Season</label>
					<select id="season" bind:value={season}>
						{#each { length: seasonCount }, i (i)}<option value={i + 1}>
								S{i + 1}
							</option>{/each}
					</select>
				</div>
				<div class="field">
					<label for="started">Started</label><input
						id="started"
						type="date"
						bind:value={started}
					/>
				</div>
				<div class="field">
					<label for="finished">{status === 'finished' ? 'Finished' : 'Stopped'}</label><input
						id="finished"
						type="date"
						bind:value={finished}
						disabled={live}
					/>
				</div>
			</div>
			<div class="field">
				<span class="label">Status</span>
				<div class="whoSeg statusSeg">
					{#each ['watching', 'paused', 'dropped', 'finished'] as const as st (st)}
						<button type="button" class={{ on: status === st }} onclick={() => setStatus(st)}>
							{STATUS_LABEL[st]}
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<div class="field">
			<span class="label">Rating</span>
			{#if !rateable}
				<span style="color:var(--dim);font-size:12px">
					{status === 'paused'
						? "Paused seasons aren't rated"
						: 'Rate it when you finish or drop the season'}
				</span>
			{:else}
				<div class="rates">
					{#each keys as k (k)}
						{const r = $derived(ratings[k] ?? 0)}
						<div class="rate">
							<span class="rname" style:color={whoColor(k, people)}>{whoLabel(k, people)}</span>
							{#each [1, 2, 3, 4, 5] as s (s)}
								<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
								<span
									class={r >= s * 2 ? 'full' : r >= s * 2 - 1 ? 'half' : ''}
									onclick={(e) => rate(k, s, e)}
								>
									★
								</span>
							{/each}
							{#if r}
								<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
								<span class="clear" onclick={() => (ratings[k] = null)}>{r / 2} · clear</span>
							{:else}
								<span class="clear" style="color:var(--dim)">click left/right half</span>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>

		{#each keys as k (k)}
			<div class="field">
				<label for="note-{k}">{keys.length > 1 ? `${whoLabel(k, people)}'s notes` : 'Notes'}</label>
				<textarea id="note-{k}" placeholder="Where, with whom, thoughts…" bind:value={notes[k]}
				></textarea>
			</div>
		{/each}
		{#if error}<div class="form-error">{error}</div>{/if}
	</div>

	{#snippet foot()}
		<button class="btn" type="button" onclick={onclose}>Cancel</button>
		<button class="btn primary" type="button" disabled={saving} onclick={save}>
			{saving ? 'Saving…' : 'Save'}
		</button>
	{/snippet}
</Sheet>

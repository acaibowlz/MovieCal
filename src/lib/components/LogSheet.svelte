<script lang="ts">
	import { untrack } from 'svelte';
	import Sheet from './Sheet.svelte';
	import Poster from './Poster.svelte';
	import type { CalEntry, Who } from '#lib/calendar.ts';
	import { viewersOf, whoColor, whoLabel, type Person } from '#lib/people.ts';

	/** What the dropdown and the form work with: a TMDB title. */
	type Pick = {
		tmdbId: number;
		kind: 'movie' | 'tv';
		title: string;
		yearLabel: string;
		posterPath: string | null;
		runtime: number | null;
		credit: string | null;
		seasons: number;
		episodes?: number | null;
	};
	type SearchResult = Omit<Pick, 'seasons'> & { seasonEpisodes: number[] | null };

	type Props = {
		people: Person[];
		/** default person / together for a new entry */
		who: Who;
		date: string;
		entry?: CalEntry | null;
		/** open an ongoing series ready to be marked finished today */
		finishOn?: string | null;
		onclose: () => void;
		onsaved: (r: { who: Who; date: string; title: string }) => void;
	};
	let {
		people,
		who: whoDefault,
		date,
		entry = null,
		finishOn = null,
		onclose,
		onsaved
	}: Props = $props();

	// ---- form state: the sheet is recreated each time it opens, so props are read once here
	const { init, whoDefault0, date0, finishOn0 } = untrack(() => ({
		init: entry,
		whoDefault0: whoDefault,
		date0: date,
		finishOn0: finishOn
	}));
	let selected = $state<Pick | null>(
		init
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
	let finished = $state(finishOn0 ?? (init?.kind === 'tv' ? (init.end ?? '') : ''));
	let live = $state(finishOn0 ? false : init ? init.kind === 'tv' && !init.end : true);
	let ratings = $state<Record<string, number | null>>({ ...(init?.ratings ?? {}) });
	let notes = $state<Record<string, string>>(
		Object.fromEntries(Object.entries(init?.notes ?? {}).map(([k, v]) => [k, v ?? '']))
	);
	let error = $state('');
	let saving = $state(false);

	const tv = $derived(selected?.kind === 'tv');
	const keys = $derived(viewersOf({ who }, people));
	const rateable = $derived(!(tv && live));

	// ---- search-as-you-type
	let results = $state<SearchResult[]>([]);
	let open = $state(false);
	let hl = $state(0);
	let searching = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	let seq = 0;

	function onInput() {
		selected = null;
		clearTimeout(timer);
		const q = query.trim();
		if (q.length < 2) {
			results = [];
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
			results = Array.isArray(data) ? data : [];
			error = Array.isArray(data) ? '' : (data.error ?? 'Search failed');
			hl = 0;
			open = true;
		} catch {
			if (mine === seq) error = 'Search failed';
		} finally {
			if (mine === seq) searching = false;
		}
	}

	function pick(r: SearchResult) {
		selected = { ...r, seasons: r.seasonEpisodes?.length || 1 };
		query = `${r.title} (${r.yearLabel})`;
		open = false;
		season = Math.min(season, selected.seasons);
	}

	function onKey(e: KeyboardEvent) {
		if (!open || !results.length) {
			if (e.key === 'Enter') void save();
			return;
		}
		if (e.key === 'ArrowDown') hl = (hl + 1) % results.length;
		else if (e.key === 'ArrowUp') hl = (hl - 1 + results.length) % results.length;
		else if (e.key === 'Enter') pick(results[hl]);
		else return;
		e.preventDefault();
	}

	const highlight = (title: string) => {
		const q = query.trim();
		const i = title.toLowerCase().indexOf(q.toLowerCase());
		return i < 0 || !q
			? [title, '', '']
			: [title.slice(0, i), title.slice(i, i + q.length), title.slice(i + q.length)];
	};

	// ---- rating: click the left half of a star for ½
	function rate(key: string, star: number, e: MouseEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		ratings[key] = star * 2 - (e.clientX - r.left < r.width / 2 ? 1 : 0);
	}

	async function save() {
		if (!selected) {
			error = 'Pick a title from the list';
			return;
		}
		if (tv && !live && finished && finished < started) {
			error = 'Finished is before Started';
			return;
		}
		saving = true;
		error = '';
		const body = {
			tmdbId: selected.tmdbId,
			kind: selected.kind,
			season: tv ? season : null,
			start: tv ? started : day,
			end: tv ? (live ? null : finished || started) : day,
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
			onsaved({ who, date: body.start, title: selected.title + (tv ? ` S${season}` : '') });
		} finally {
			saving = false;
		}
	}
</script>

<Sheet title="{entry ? 'Edit' : 'Log'} {tv ? 'a series' : 'a film'}" {onclose}>
	<div class="sel-poster">
		{#if selected}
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
		<div class="field ac">
			<label for="q">Title</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="q"
				type="text"
				placeholder="Search films and series…"
				autocomplete="off"
				autofocus={!entry}
				bind:value={query}
				oninput={onInput}
				onkeydown={onKey}
				onblur={() => setTimeout(() => (open = false), 120)}
			/>
			<div class={['ac-list', { open: open }]}>
				{#if !results.length}
					<div class="ac-item">
						<span class="s">{searching ? 'Searching…' : 'No results'}</span>
					</div>
				{/if}
				{#each results as r, i (r.kind + r.tmdbId)}
					{const [a, b, c] = $derived(highlight(r.title))}
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<div
						class={['ac-item', { hl: i === hl }]}
						onmousedown={(e) => (e.preventDefault(), pick(r))}
					>
						<Poster title={r.title} path={r.posterPath} size="w154" />
						<div>
							<div class="t">
								{a}<mark>{b}</mark>{c} <small>({r.yearLabel})</small>{#if r.kind === 'tv'}<span
										class="tag"
									>
										Series
									</span>{/if}
							</div>
							<div class="s">
								{#if r.kind === 'tv'}{r.credit ?? 'Series'} · {r.seasonEpisodes?.length ?? '?'} season{r
										.seasonEpisodes?.length === 1
										? ''
										: 's'}
								{:else}{r.credit ?? 'Film'}{r.runtime ? ` · ${r.runtime} min` : ''}{/if}
							</div>
						</div>
					</div>
				{/each}
				{#if results.length}<div class="ac-foot">results via TMDB</div>{/if}
			</div>
		</div>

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
						{#each { length: selected?.seasons ?? 1 }, i (i)}<option value={i + 1}>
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
					<label for="finished">Finished</label><input
						id="finished"
						type="date"
						bind:value={finished}
						disabled={live}
					/>
				</div>
			</div>
			<label class="chk">
				<input type="checkbox" bind:checked={live} onchange={() => live && (finished = '')} /> Still watching
			</label>
		{/if}

		<div class="field">
			<span class="label">Rating</span>
			{#if !rateable}
				<span style="color:var(--dim);font-size:12px">Rate it when you finish the season</span>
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

<script lang="ts">
	import { resolve } from '$app/paths';
	import Header from '#lib/components/Header.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import TitleSearch from '#lib/components/TitleSearch.svelte';
	import { parse } from '#lib/calendar.ts';
	import { whoColor, type RankItem, type SearchResult } from '#lib/people.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const MAX = 10;
	const fmtDate = (d: string) =>
		parse(d).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
	const person = $derived(data.people.find((p) => p.key === data.who)!);
	const mine = $derived(data.who === data.me.key);

	// local copy of the list being shown; edits apply here first, then save
	let list = $derived<RankItem[]>([...(data.rankings[data.who] ?? [])]);

	let query = $state('');
	let error = $state('');
	let saving = $state(false);
	let saved = $state(false);
	let savedTimer: ReturnType<typeof setTimeout>;

	async function persist(next: RankItem[]) {
		const before = list;
		list = next;
		saving = true;
		error = '';
		try {
			const res = await fetch('/api/ranking', {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ tmdbIds: next.map((f) => f.tmdbId) })
			});
			if (!res.ok) {
				const body = (await res.json().catch(() => null)) as { error?: string } | null;
				throw new Error(body?.error ?? 'Could not save');
			}
			const body = (await res.json()) as { list?: RankItem[] };
			if (body.list) list = body.list;
			saved = true;
			clearTimeout(savedTimer);
			savedTimer = setTimeout(() => (saved = false), 1500);
		} catch (e) {
			list = before;
			error = e instanceof Error ? e.message : 'Could not save';
		} finally {
			saving = false;
		}
	}

	function add(r: SearchResult) {
		query = '';
		if (list.length >= MAX || list.some((f) => f.tmdbId === r.tmdbId)) return;
		const item: RankItem = {
			tmdbId: r.tmdbId,
			title: r.title,
			yearLabel: r.yearLabel,
			posterPath: r.posterPath,
			credit: r.credit,
			runtime: r.runtime,
			lastSeen: null, // filled in by the server's reply
			timesSeen: 0
		};
		void persist([...list, item]);
	}

	function move(from: number, to: number) {
		if (to < 0 || to >= list.length || from === to) return;
		const next = [...list];
		const [it] = next.splice(from, 1);
		next.splice(to, 0, it);
		void persist(next);
	}

	const remove = (i: number) => void persist(list.filter((_, j) => j !== i));

	// ---- public link to your own list
	let shareToken = $derived(data.shareToken);
	let shareMsg = $state('');
	let shareTimer: ReturnType<typeof setTimeout>;
	const flash = (m: string) => {
		shareMsg = m;
		clearTimeout(shareTimer);
		shareTimer = setTimeout(() => (shareMsg = ''), 2000);
	};
	async function share() {
		try {
			if (!shareToken) {
				const res = await fetch('/api/ranking/share', { method: 'POST' });
				if (!res.ok) throw new Error();
				shareToken = ((await res.json()) as { token: string }).token;
			}
			const url = `${location.origin}/top/${shareToken}`;
			// phones: the system share sheet; elsewhere copy the link
			if (navigator.share && matchMedia('(pointer: coarse)').matches) {
				await navigator.share({ title: `${data.me.name}'s Top 10`, url }).catch(() => {});
			} else {
				await navigator.clipboard.writeText(url);
				flash('Link copied');
			}
		} catch {
			flash('Could not share');
		}
	}
	async function stopSharing() {
		const res = await fetch('/api/ranking/share', { method: 'DELETE' });
		if (res.ok) {
			shareToken = null;
			flash('Link turned off');
		} else flash('Could not turn off');
	}

	// ---- drag to reorder (desktop)
	let dragFrom = $state<number | null>(null);
	let dragOver = $state<number | null>(null);
	function drop(i: number) {
		if (dragFrom !== null) move(dragFrom, i);
		dragFrom = dragOver = null;
	}
</script>

<svelte:head><title>Top 10 · MovieCal</title></svelte:head>

<Header me={data.me} view={null} />

<div class="toolbar rank-bar">
	<h1>Top 10</h1>
	{#if data.people.length > 1}<div class="seg sm">
			{#each data.people as p (p.key)}
				<a class={{ on: data.who === p.key }} href={resolve(`/ranking?who=${p.key}`)}>
					<span class="pdot" style:background={whoColor(p.key, data.people)}></span>{p.name}
				</a>
			{/each}
		</div>{/if}
	<div class="spacer"></div>
	<span class="rank-status">
		{#if shareMsg}{shareMsg}{:else if saving}Saving…{:else if saved}Saved{:else if mine && list.length > 1}Drag
			rows to reorder{/if}
	</span>
	{#if mine}
		{#if shareToken}
			<button
				class="btn quiet"
				type="button"
				title="Turn off the public link"
				onclick={stopSharing}
			>
				Stop sharing
			</button>
		{/if}
		<button
			class="btn"
			type="button"
			title="Anyone with the link can see your top 10"
			onclick={share}
		>
			{shareToken ? 'Copy link' : 'Share'}
		</button>
	{/if}
</div>

<main class="ranking">
	{#if error}<div class="form-error">{error}</div>{/if}

	{#if !mine && !list.length}
		<p class="rank-empty">{person.name} hasn't picked any films yet.</p>
	{/if}

	<ol class="rank-list" style:--c={whoColor(data.who, data.people)}>
		{#each list as f, i (f.tmdbId)}
			<li
				class={['rank-row', { dragging: dragFrom === i, over: dragOver === i && dragFrom !== i }]}
				draggable={mine}
				ondragstart={() => (dragFrom = i)}
				ondragover={(e: DragEvent) => {
					if (dragFrom === null) return;
					e.preventDefault();
					dragOver = i;
				}}
				ondrop={(e: DragEvent) => {
					e.preventDefault();
					drop(i);
				}}
				ondragend={() => (dragFrom = dragOver = null)}
			>
				<span class="rank-n">{i + 1}</span>
				<div class="rank-poster">
					<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w342" />
				</div>
				<div class="rank-info">
					<div class="t">{f.title} <small>{f.yearLabel}</small></div>
					<div class="s">
						{[f.credit, f.runtime && `${f.runtime} min`].filter(Boolean).join(' · ')}
					</div>
					<div class={['seen', { none: !f.lastSeen }]}>
						{#if f.lastSeen}
							Last watched {fmtDate(f.lastSeen)}{#if f.timesSeen > 1}<span class="nw">
									· {f.timesSeen}×
								</span>{/if}
						{:else}
							Not logged yet
						{/if}
					</div>
				</div>
				{#if mine}
					<div class="rank-ctl">
						<button
							type="button"
							title="Move up"
							disabled={i === 0 || saving}
							onclick={() => move(i, i - 1)}
						>
							↑
						</button>
						<button
							type="button"
							title="Move down"
							disabled={i === list.length - 1 || saving}
							onclick={() => move(i, i + 1)}
						>
							↓
						</button>
						<button
							type="button"
							class="rm"
							title="Remove"
							disabled={saving}
							onclick={() => remove(i)}
						>
							×
						</button>
					</div>
				{/if}
			</li>
		{/each}

		{#if mine && list.length < MAX}
			<li class="rank-row add">
				<span class="rank-n">{list.length + 1}</span>
				<div class="field ac rank-search">
					<TitleSearch
						placeholder="Add a film…"
						moviesOnly
						exclude={list.map((f) => `movie:${f.tmdbId}`)}
						bind:value={query}
						onpick={add}
						onerror={(m: string) => (error = m)}
					/>
				</div>
			</li>
			{#each { length: MAX - list.length - 1 }, k (k)}
				<li class="rank-row empty"><span class="rank-n">{list.length + 2 + k}</span></li>
			{/each}
		{/if}
	</ol>
</main>

<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Header from '#lib/components/Header.svelte';
	import MonthView from '#lib/components/MonthView.svelte';
	import WeekView from '#lib/components/WeekView.svelte';
	import YearView from '#lib/components/YearView.svelte';
	import LogSheet from '#lib/components/LogSheet.svelte';
	import DetailSheet from '#lib/components/DetailSheet.svelte';
	import DaySheet from '#lib/components/DaySheet.svelte';
	import {
		iso,
		overlaps,
		parse,
		shiftCursor,
		viewRange,
		viewTitle,
		type CalEntry,
		type Status,
		type View,
		type Who
	} from '#lib/calendar.ts';
	import { whoColor, whoLabel } from '#lib/people.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const cursor = $derived(parse(data.date));
	const today = $derived(parse(data.today));
	const films = $derived(data.entries.filter((e) => e.kind === 'movie'));
	const series = $derived(data.entries.filter((e) => e.kind === 'tv'));

	// ---- navigation: everything lives in the URL; the server remembers view + person in a cookie
	function nav(next: { view?: View; date?: string; who?: Who }) {
		const p = new URLSearchParams({
			view: next.view ?? data.view,
			date: next.date ?? data.date,
			who: next.who ?? data.who
		});
		return goto(resolve(`/?${p.toString()}`), { reset: false, refreshAll: true });
	}
	const shift = (dir: -1 | 1) => nav({ date: iso(shiftCursor(data.view, cursor, dir)) });

	// ---- stats for the visible period (month view: only days of that month)
	const stats = $derived.by(() => {
		let from: Date, to: Date;
		if (data.view === 'month') {
			from = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
			to = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
		} else ({ from, to } = viewRange(data.view, cursor));
		const f = films.filter((e) => parse(e.start) >= from && parse(e.start) <= to);
		const s = series.filter((e) => overlaps(e, from, to, today));
		const minutes =
			f.reduce((a, e) => a + (e.runtime ?? 0), 0) +
			s
				.filter((e) => e.status === 'finished') // paused / dropped: unknown episodes watched
				.reduce((a, e) => a + (e.runtime ?? 0) * (e.episodes ?? 0), 0);
		// a person's view averages only their own ratings
		const rs = [...f, ...s].flatMap((e) =>
			(data.who === 'together' ? Object.values(e.ratings) : [e.ratings[data.who]]).filter(
				(r): r is number => !!r
			)
		);
		return {
			films: f.length,
			series: s.length,
			hours: Math.round(minutes / 60),
			avg: rs.length ? (rs.reduce((a, r) => a + r, 0) / rs.length / 2).toFixed(1) : '–'
		};
	});

	// ---- sheets
	type Sheet =
		| { kind: 'log'; date: string; entry?: CalEntry; stopAs?: { status: Status; on: string } }
		| { kind: 'detail'; entry: CalEntry }
		| { kind: 'day'; date: string }
		| null;
	let sheet = $state<Sheet>(null);
	const close = () => (sheet = null);
	const openEntry = (entry: CalEntry) => (sheet = { kind: 'detail', entry });
	const openLog = (date = data.today, entry?: CalEntry, stopAs?: { status: Status; on: string }) =>
		(sheet = { kind: 'log', date, entry, stopAs });

	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout>;
	function say(msg: string) {
		toast = msg;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 2200);
	}

	async function saved(r: { who: Who; date: string; title: string }, edited: boolean) {
		close();
		// jump to where the entry landed; a person's view already shows their Together entries
		const visibleHere = r.who === data.who || (r.who === 'together' && data.who !== 'together');
		await nav({ who: visibleHere ? data.who : r.who, date: r.date });
		say(`${edited ? 'Updated' : 'Logged'} ${r.title} (${whoLabel(r.who, data.people)})`);
	}

	// ---- series stretches: pause ends this stretch today; resume starts a new one today
	let busy = $state(false);
	async function send(url: string, method: string, body: object, done: string) {
		busy = true;
		try {
			const res = await fetch(url, {
				method,
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			if (!res.ok) {
				const err = (await res.json().catch(() => null)) as { error?: string } | null;
				say(err?.error ?? 'Could not save');
				return;
			}
			close();
			await nav({});
			say(done);
		} finally {
			busy = false;
		}
	}
	const pause = (e: CalEntry) =>
		send(
			`/api/entries/${e.id}`,
			'PUT',
			{
				tmdbId: e.tmdbId,
				kind: e.kind,
				season: e.season,
				start: e.start,
				end: data.today < e.start ? e.start : data.today,
				status: 'paused',
				who: e.who,
				notes: e.notes
			},
			`Paused ${e.title} S${e.season}`
		);
	const resume = (e: CalEntry) =>
		send(
			'/api/entries',
			'POST',
			{
				tmdbId: e.tmdbId,
				kind: e.kind,
				season: e.season,
				start: data.today,
				status: 'watching',
				who: e.who
			},
			`Resumed ${e.title} S${e.season}`
		);

	async function remove(entry: CalEntry) {
		const res = await fetch(`/api/entries/${entry.id}`, { method: 'DELETE' });
		close();
		if (res.ok) {
			await nav({});
			say('Entry deleted');
		} else say('Could not delete');
	}

	function onKey(e: KeyboardEvent) {
		if (sheet || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return;
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const keys: Record<string, () => unknown> = {
			ArrowLeft: () => shift(-1),
			ArrowRight: () => shift(1),
			w: () => nav({ view: 'week' }),
			m: () => nav({ view: 'month' }),
			y: () => nav({ view: 'year' }),
			t: () => nav({ date: data.today }),
			n: () => openLog()
		};
		if (!keys[e.key]) return;
		e.preventDefault();
		void keys[e.key]();
	}

	const dayFilms = (ds: string) => films.filter((f) => f.start === ds);
	const daySeries = (ds: string) => series.filter((s) => overlaps(s, parse(ds), parse(ds), today));
</script>

<svelte:window onkeydown={onKey} />
<svelte:head><title>MovieCal</title></svelte:head>

<Header me={data.me} view={data.view} onview={(v) => nav({ view: v })} onlog={() => openLog()} />

<div class="toolbar">
	<button class="btn icon-btn" type="button" title="Previous (←)" onclick={() => shift(-1)}>
		‹
	</button>
	<button class="btn icon-btn" type="button" title="Next (→)" onclick={() => shift(1)}>›</button>
	<button class="btn" type="button" onclick={() => nav({ date: data.today })}>Today</button>
	<h1>{viewTitle(data.view, cursor)}</h1>
	<div class="seg sm" id="whoFilter">
		{#each [...data.people.map((p) => p.key), 'together'] as k (k)}
			<button type="button" class={{ on: data.who === k }} onclick={() => nav({ who: k })}>
				<span class="pdot" style:background={whoColor(k, data.people)}></span>{whoLabel(
					k,
					data.people
				)}
			</button>
		{/each}
	</div>
	<div class="spacer"></div>
	<div class="stats">
		<div><b>{stats.films}</b>films</div>
		<div><b>{stats.series}</b>series</div>
		<div><b>{stats.hours}h</b>watched</div>
		<div><b>{stats.avg}</b>avg ★</div>
	</div>
</div>

<main>
	{#if data.view === 'month'}
		<MonthView
			{cursor}
			{today}
			{films}
			{series}
			people={data.people}
			onopen={openEntry}
			onday={(date) => (sheet = { kind: 'day', date })}
			onadd={(date) => openLog(date)}
		/>
	{:else if data.view === 'week'}
		<WeekView
			{cursor}
			{today}
			{films}
			{series}
			people={data.people}
			onopen={openEntry}
			onadd={(date) => openLog(date)}
		/>
	{:else}
		<YearView
			year={cursor.getFullYear()}
			{today}
			{films}
			{series}
			onmonth={(m) => nav({ view: 'month', date: iso(new Date(cursor.getFullYear(), m, 1)) })}
		/>
	{/if}
</main>

<button class="fab" type="button" title="Log" onclick={() => openLog()}>+</button>
<div class={['toast', { show: !!toast }]}>{toast}</div>

{#if sheet?.kind === 'log'}
	{const s = $derived(sheet)}
	<LogSheet
		people={data.people}
		who={data.who}
		date={s.date}
		entry={s.entry}
		stopAs={s.stopAs}
		onclose={close}
		onsaved={(r) => saved(r, !!s.entry)}
	/>
{:else if sheet?.kind === 'detail'}
	{const e = $derived(sheet.entry)}
	<DetailSheet
		entry={e}
		people={data.people}
		onclose={close}
		onedit={() => openLog(e.start, e)}
		onfinish={() => openLog(e.start, e, { status: 'finished', on: data.today })}
		onpause={() => void pause(e)}
		onresume={() => void resume(e)}
		ondelete={() => remove(e)}
		{busy}
	/>
{:else if sheet?.kind === 'day'}
	{const ds = $derived(sheet.date)}
	<DaySheet
		date={ds}
		films={dayFilms(ds)}
		series={daySeries(ds)}
		people={data.people}
		onclose={close}
		onopen={openEntry}
		onadd={() => openLog(ds)}
	/>
{/if}

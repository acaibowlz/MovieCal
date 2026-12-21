<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Header from '#lib/components/Header.svelte';
	import Poster from '#lib/components/Poster.svelte';
	import Stars from '#lib/components/Stars.svelte';
	import LogSheet from '#lib/components/LogSheet.svelte';
	import DetailSheet from '#lib/components/DetailSheet.svelte';
	import {
		fmtShort,
		parse,
		spanLabel,
		STATUS_LABEL,
		type CalEntry,
		type Status,
		type Who
	} from '#lib/calendar.ts';
	import { whoColor, whoDot, whoLabel, whoSuffix } from '#lib/people.ts';
	import { deleteEntry, pauseEntry, resumeEntry } from '#lib/entryActions.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// ---- filters live in the URL
	function nav(next: { who?: string; kind?: string; year?: number }) {
		const p = new URLSearchParams({
			who: next.who ?? data.who,
			kind: next.kind ?? data.kind,
			year: String(next.year ?? data.year)
		});
		return goto(resolve(`/history?${p.toString()}`), { reset: false });
	}
	const KINDS = [
		['all', 'All'],
		['movie', 'Films'],
		['tv', 'Series']
	] as const;

	// ---- grouped by month, newest first
	const months = $derived.by(() => {
		const out: { key: string; label: string; items: CalEntry[] }[] = [];
		for (const e of data.entries) {
			const key = e.start.slice(0, 7);
			if (out.at(-1)?.key !== key)
				out.push({
					key,
					label: parse(`${key}-01`).toLocaleDateString('en', { month: 'long' }),
					items: []
				});
			out.at(-1)!.items.push(e);
		}
		return out;
	});
	// series dates without the status word: the chip beside it already says it
	const tvDates = (e: CalEntry) =>
		e.status === 'finished'
			? spanLabel(e)
			: e.end
				? `${fmtShort(parse(e.start))} – ${fmtShort(parse(e.end))}`
				: `since ${fmtShort(parse(e.start))}`;
	const count = (items: CalEntry[]) => {
		const f = items.filter((e) => e.kind === 'movie').length;
		const s = items.length - f;
		return [f && `${f} film${f > 1 ? 's' : ''}`, s && `${s} series`].filter(Boolean).join(' · ');
	};

	// ---- sheets: same detail / edit flow as the calendar
	type Sheet =
		| { kind: 'log'; entry?: CalEntry; stopAs?: { status: Status; on: string } }
		| { kind: 'detail'; entry: CalEntry }
		| null;
	let sheet = $state<Sheet>(null);
	const close = () => (sheet = null);

	let toast = $state('');
	let toastTimer: ReturnType<typeof setTimeout>;
	function say(msg: string) {
		toast = msg;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 2200);
	}

	let busy = $state(false);
	async function act(run: () => Promise<string | null>, done: string) {
		busy = true;
		try {
			const err = await run();
			close();
			if (err) return say(err);
			await refreshAll();
			say(done);
		} finally {
			busy = false;
		}
	}
	async function saved(r: { who: Who; title: string }, edited: boolean) {
		close();
		await refreshAll();
		say(`${edited ? 'Updated' : 'Logged'} ${r.title}${whoSuffix(r.who, data.people)}`);
	}
</script>

<svelte:head><title>History · MovieCal</title></svelte:head>

<Header me={data.me} view={null} onlog={() => (sheet = { kind: 'log' })} />

<div class="toolbar list-bar">
	<button
		class="btn icon-btn"
		type="button"
		title="Previous year"
		onclick={() => nav({ year: data.year - 1 })}
	>
		‹
	</button>
	<button
		class="btn icon-btn"
		type="button"
		title="Next year"
		disabled={data.year >= data.thisYear}
		onclick={() => nav({ year: data.year + 1 })}
	>
		›
	</button>
	<h1>{data.year}</h1>
	<div class="spacer"></div>
	{#if data.people.length > 1}<div class="seg sm">
			{#each [...data.people.map((p) => p.key), 'together'] as k (k)}
				<button type="button" class={{ on: data.who === k }} onclick={() => nav({ who: k })}>
					<span class="pdot" style:background={whoColor(k, data.people)}></span>{whoLabel(
						k,
						data.people
					)}
				</button>
			{/each}
		</div>{/if}
	<div class="seg sm">
		{#each KINDS as [k, label] (k)}
			<button type="button" class={{ on: data.kind === k }} onclick={() => nav({ kind: k })}>
				{label}
			</button>
		{/each}
	</div>
</div>

<main class="diary">
	{#if !months.length}
		<p class="rank-empty">Nothing logged in {data.year}.</p>
	{/if}
	{#each months as m (m.key)}
		<section>
			<h2 class="dmonth">{m.label} <span>{count(m.items)}</span></h2>
			<ol class="dlist">
				{#each m.items as e (e.id)}
					{const d = $derived(parse(e.start))}
					<li>
						<button
							type="button"
							class="drow"
							onclick={() => (sheet = { kind: 'detail', entry: e })}
						>
							<span class="dday">
								<b>{d.getDate()}</b>{d.toLocaleDateString('en', { weekday: 'short' })}
							</span>
							<span class="dposter">
								<Poster
									title={e.title}
									year={e.yearLabel}
									path={e.posterPath}
									size="w154"
									dot={whoDot(e.who, data.people)}
								/>
							</span>
							<span class="dinfo">
								<span class="t">{e.title} <small>{e.yearLabel}</small></span>
								<span class="s">
									{#if e.kind === 'tv'}
										Season {e.season} · {tvDates(e)}
									{:else}
										{[e.credit, e.runtime && `${e.runtime} min`].filter(Boolean).join(' · ')}
									{/if}
								</span>
							</span>
							<span class="dside">
								{#if e.kind === 'tv'}
									<span class="dstatus {e.status}" style:--c={whoColor(e.who, data.people)}>
										{STATUS_LABEL[e.status]}
									</span>
								{/if}
								{#if e.kind === 'movie' || e.status === 'finished' || e.status === 'dropped'}
									<Stars entry={e} people={data.people} />
								{/if}
							</span>
						</button>
					</li>
				{/each}
			</ol>
		</section>
	{/each}
</main>

<button class="fab" type="button" title="Log" onclick={() => (sheet = { kind: 'log' })}>+</button>
<div class={['toast', { show: !!toast }]}>{toast}</div>

{#if sheet?.kind === 'log'}
	{const s = $derived(sheet)}
	<LogSheet
		people={data.people}
		who={data.people.length > 1 ? 'together' : data.me.key}
		date={s.entry?.start ?? data.today}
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
		today={data.today}
		onclose={close}
		onedit={() => (sheet = { kind: 'log', entry: e })}
		onfinish={() =>
			(sheet = { kind: 'log', entry: e, stopAs: { status: 'finished', on: data.today } })}
		onpause={() => void act(() => pauseEntry(e, data.today), `Paused ${e.title} S${e.season}`)}
		onresume={() => void act(() => resumeEntry(e, data.today), `Resumed ${e.title} S${e.season}`)}
		ondelete={() => void act(() => deleteEntry(e), 'Entry deleted')}
		{busy}
	/>
{/if}

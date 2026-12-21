<script lang="ts">
	import Bars from './Bars.svelte';
	import Poster from './Poster.svelte';
	import SeasonBadge from './SeasonBadge.svelte';
	import Stars from './Stars.svelte';
	import {
		addDays,
		DOW,
		iso,
		overlaps,
		packLanes,
		seasonsEndedOn,
		stackOn,
		startOfWeek,
		type CalEntry
	} from '#lib/calendar.ts';
	import { whoColor, type Person } from '#lib/people.ts';

	type Props = {
		cursor: Date;
		today: Date;
		films: CalEntry[];
		series: CalEntry[];
		people: Person[];
		onopen: (e: CalEntry) => void;
		/** desktop: log on this day (click an empty part of the column or its +) */
		onadd: (date: string) => void;
	};
	let { cursor, today, films, series: all, people, onopen, onadd }: Props = $props();

	const MAX = 4;
	const start = $derived(startOfWeek(cursor));
	const series = $derived(all.filter((e) => overlaps(e, start, addDays(start, 6), today)));
	const lane = $derived(packLanes(series, today));
	const extra = $derived(Math.max(0, ...Object.values(lane).filter((v) => v < MAX)));
	const days = $derived(
		Array.from({ length: 7 }, (_, i) => {
			const d = addDays(start, i);
			const ds = iso(d);
			return {
				d,
				ds,
				i,
				// films first, then seasons that ended this day
				items: [...films.filter((f) => f.start === ds), ...seasonsEndedOn(series, ds)],
				stack: stackOn(series, lane, d, MAX, today)
			};
		})
	);
</script>

<!-- desktop: 7 columns; the bar slot is only reserved when the week has series -->
<div
	class="week"
	style:grid-template-rows={series.length
		? 'auto var(--bars-out) var(--r-bar) var(--bars-out) 1fr'
		: 'auto var(--bars-out) 1fr'}
>
	{#each days as day (day.ds)}
		{const canAdd = $derived(day.ds <= iso(today))}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class={['wcol', { today: day.ds === iso(today), past: canAdd }]}
			style:grid-column={day.i + 1}
			onclick={(e) => {
				if (canAdd && !(e.target as HTMLElement).closest('.wcard,button')) onadd(day.ds);
			}}
		>
			<div class="whead">
				<span class="w">{DOW[day.i]}</span>
				{#if canAdd}
					<button
						type="button"
						class="dadd"
						title="Log on {day.d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}"
						onclick={() => onadd(day.ds)}
					>
						+
					</button>
				{/if}
				<span class="d">{day.d.getDate()}</span>
			</div>
			<div class="wfilms" style:--stack={day.stack}>
				{#each day.items as f (f.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div class="wcard" onclick={() => onopen(f)}>
						<Poster
							title={f.title}
							year={f.yearLabel}
							path={f.posterPath}
							dot={whoColor(f.who, people)}
						>
							{#if f.kind === 'tv'}<SeasonBadge entry={f} />{/if}
						</Poster>
						<div class="meta">
							<div class="t">
								{f.title} <small>{f.kind === 'tv' ? `S${f.season}` : f.yearLabel}</small>
							</div>
							<Stars entry={f} {people} />
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/each}
	<Bars {series} rowStart={start} {lane} max={MAX} {today} {people} rich {onopen} />
</div>

<!-- phone: series strip + agenda -->
<div class="agenda">
	<div class="wstrip" style:padding-bottom="{8 + extra * 24}px">
		{#each days as day (day.ds)}
			<div class={['h', { t: day.ds === iso(today) }]} style:grid-column={day.i + 1}>
				{DOW[day.i][0]}<b>{day.d.getDate()}</b>
			</div>
		{/each}
		<Bars {series} rowStart={start} {lane} max={MAX} {today} {people} {onopen} />
	</div>
	{#each days as day (day.ds)}
		<div class={['aday', { t: day.ds === iso(today) }]}>
			<div class="adate"><b>{day.d.getDate()}</b><span>{DOW[day.i]}</span></div>
			<div class="aitems">
				{#each day.items as f (f.id)}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div class="aitem" onclick={() => onopen(f)}>
						<Poster
							title={f.title}
							year={f.yearLabel}
							path={f.posterPath}
							size="w154"
							dot={whoColor(f.who, people)}
						>
							{#if f.kind === 'tv'}<SeasonBadge entry={f} />{/if}
						</Poster>
						<div style="min-width:0">
							<div class="t">
								{f.title} <small>{f.kind === 'tv' ? `S${f.season}` : f.yearLabel}</small>
							</div>
							<Stars entry={f} {people} />
						</div>
					</div>
				{/each}
			</div>
		</div>
	{/each}
</div>

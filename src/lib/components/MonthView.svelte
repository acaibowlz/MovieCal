<script lang="ts">
	import Bars from './Bars.svelte';
	import Poster from './Poster.svelte';
	import SeasonBadge from './SeasonBadge.svelte';
	import {
		addDays,
		DOW,
		hiddenOn,
		iso,
		packLanes,
		overlaps,
		seasonsEndedOn,
		stackOn,
		viewRange,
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
		onday: (date: string) => void;
		/** desktop: log on this day (click an empty part of the cell or its +) */
		onadd: (date: string) => void;
	};
	let { cursor, today, films, series, people, onopen, onday, onadd }: Props = $props();

	const MAX = 3;
	const weeks = $derived.by(() => {
		const { from, to } = viewRange('month', cursor);
		const rows = [];
		for (let ws = from; ws <= to; ws = addDays(ws, 7)) {
			const we = addDays(ws, 6);
			// lanes are packed per week; the bar slot is always reserved so posters line up across weeks
			const weekSeries = series.filter((e) => overlaps(e, ws, we, today));
			const lane = packLanes(weekSeries, today);
			const days = Array.from({ length: 7 }, (_, i) => {
				const d = addDays(ws, i);
				const ds = iso(d);
				return {
					d,
					ds,
					// films first, then seasons that ended this day
					items: [...films.filter((f) => f.start === ds), ...seasonsEndedOn(weekSeries, ds)],
					stack: stackOn(weekSeries, lane, d, MAX, today),
					hidden: hiddenOn(weekSeries, lane, d, MAX, today)
				};
			});
			rows.push({ ws, lane, weekSeries, days, hasPosters: days.some((x) => x.items.length) });
		}
		return rows;
	});
	// bar slot only in weeks that have a series bar
	const rowsTemplate = (hasSeries: boolean) =>
		hasSeries
			? 'var(--r-num) var(--bars-out) var(--r-bar) var(--bars-out) 1fr'
			: 'var(--r-num) var(--bars-out) 1fr';
	const isPhone = () => matchMedia('(max-width:720px)').matches;
</script>

<div class="dow">
	{#each DOW as d (d)}<div>{d}</div>{/each}
</div>
<div class="month">
	{#each weeks as w (w.ws.getTime())}
		<div
			class={['wk', { empty: !w.hasPosters }]}
			style:grid-template-rows={rowsTemplate(w.weekSeries.length > 0)}
		>
			{#each w.days as day, i (day.ds)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					class={[
						'day',
						{
							out: day.d.getMonth() !== cursor.getMonth(),
							today: day.ds === iso(today),
							past: day.ds <= iso(today)
						}
					]}
					style:grid-column={i + 1}
					onclick={(e) => {
						if ((e.target as HTMLElement).closest('.poster,button')) return;
						if (isPhone()) onday(day.ds);
						else if (day.ds <= iso(today)) onadd(day.ds);
					}}
				>
					<div class="num">
						<span>{day.d.getDate()}</span>
						{#if day.hidden}<button
								type="button"
								class="sx"
								title="more series"
								onclick={() => onday(day.ds)}
							>
								+{day.hidden}
							</button>{/if}
						{#if day.ds <= iso(today)}
							<button
								type="button"
								class="dadd"
								title="Log on {day.d.toLocaleDateString('en', { month: 'short', day: 'numeric' })}"
								onclick={() => onadd(day.ds)}
							>
								+
							</button>
						{/if}
					</div>
					<div class="posters" style:--stack={day.stack}>
						{#if day.items[0]}
							{const f = $derived(day.items[0])}
							<Poster
								title={f.title}
								year={f.yearLabel}
								path={f.posterPath}
								dot={whoColor(f.who, people)}
								onclick={() => onopen(f)}
							>
								{#if f.kind === 'tv'}<SeasonBadge entry={f} />{/if}
							</Poster>
						{/if}
						{#if day.items.length > 1}
							<button
								type="button"
								class="more"
								title="{day.items.length} titles this day"
								onclick={() => onday(day.ds)}
							>
								+{day.items.length - 1}
							</button>
						{/if}
					</div>
				</div>
			{/each}
			<Bars
				series={w.weekSeries}
				rowStart={w.ws}
				lane={w.lane}
				max={MAX}
				{today}
				{people}
				{onopen}
			/>
		</div>
	{/each}
</div>

<script lang="ts">
	import Bars from './Bars.svelte';
	import Poster from './Poster.svelte';
	import {
		addDays,
		DOW,
		hiddenOn,
		iso,
		packLanes,
		overlaps,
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
		onadd: (date: string) => void;
		onopen: (e: CalEntry) => void;
		onday: (date: string) => void;
	};
	let { cursor, today, films, series, people, onadd, onopen, onday }: Props = $props();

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
					films: films.filter((f) => f.start === ds),
					stack: stackOn(weekSeries, lane, d, MAX, today),
					hidden: hiddenOn(weekSeries, lane, d, MAX, today)
				};
			});
			rows.push({ ws, lane, weekSeries, days, hasFilms: days.some((x) => x.films.length) });
		}
		return rows;
	});
	// bar slot only when the month has series; then every week keeps it so posters line up
	const rowsTemplate = $derived(
		weeks.some((w) => w.weekSeries.length)
			? 'var(--r-num) 0px var(--r-bar) 0px 1fr'
			: 'var(--r-num) 0px 1fr'
	);
	const isPhone = () => matchMedia('(max-width:720px)').matches;
</script>

<div class="dow">
	{#each DOW as d (d)}<div>{d}</div>{/each}
</div>
<div class="month">
	{#each weeks as w (w.ws.getTime())}
		<div class={['wk', { empty: !w.hasFilms }]} style:grid-template-rows={rowsTemplate}>
			{#each w.days as day, i (day.ds)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div
					class={[
						'day',
						{ out: day.d.getMonth() !== cursor.getMonth(), today: day.ds === iso(today) }
					]}
					style:grid-column={i + 1}
					onclick={(e) => {
						if (isPhone() && !(e.target as HTMLElement).closest('.poster,.more')) onday(day.ds);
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
						<button type="button" class="add" title="Log on this day" onclick={() => onadd(day.ds)}>
							+
						</button>
					</div>
					<div class="posters" style:--stack={day.stack}>
						{#if day.films[0]}
							{const f = $derived(day.films[0])}
							<Poster
								title={f.title}
								year={f.yearLabel}
								path={f.posterPath}
								dot={whoColor(f.who, people)}
								onclick={() => onopen(f)}
							/>
						{/if}
						{#if day.films.length > 1}
							<button
								type="button"
								class="more"
								title="{day.films.length} films this day"
								onclick={() => onday(day.ds)}
							>
								+{day.films.length - 1}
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

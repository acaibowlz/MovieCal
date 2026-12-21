<script lang="ts">
	import Poster from './Poster.svelte';
	import SeasonBadge from './SeasonBadge.svelte';
	import { iso, MONTHS, overlaps, seasonsEndedOn, type CalEntry } from '#lib/calendar.ts';

	type Props = {
		year: number;
		today: Date;
		films: CalEntry[];
		series: CalEntry[];
		onmonth: (month: number) => void;
	};
	let { year, today, films, series, onmonth }: Props = $props();

	const MAX_POSTERS = 12;
	const months = $derived(
		MONTHS.map((name, m) => {
			const first = new Date(year, m, 1);
			const last = new Date(year, m + 1, 0);
			const prefix = iso(first).slice(0, 7);
			const mf = films.filter((f) => f.start.startsWith(prefix));
			const cells = Array.from({ length: last.getDate() }, (_, i) => {
				const ds = `${prefix}-${String(i + 1).padStart(2, '0')}`;
				// films seen and seasons ended that day, in date order
				return { ds, items: [...mf.filter((f) => f.start === ds), ...seasonsEndedOn(series, ds)] };
			});
			const all = cells.flatMap((c) => c.items);
			return {
				name,
				m,
				pad: (first.getDay() + 6) % 7,
				cells,
				films: mf.length,
				series: series.filter((s) => overlaps(s, first, last, today)).length,
				posters: all.slice(0, MAX_POSTERS),
				more: Math.max(0, all.length - MAX_POSTERS)
			};
		})
	);
</script>

<div class="year">
	{#each months as mo (mo.m)}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class={['ym', { cur: year === today.getFullYear() && mo.m === today.getMonth() }]}
			onclick={() => onmonth(mo.m)}
		>
			<h3>
				{mo.name}<span>
					{mo.films} film{mo.films === 1 ? '' : 's'}{mo.series ? ` · ${mo.series} series` : ''}
				</span>
			</h3>
			<div class="ybody">
				<div class="ygrid">
					{#each { length: mo.pad }, i (i)}<div class="yd blank"></div>{/each}
					{#each mo.cells as c (c.ds)}
						<div
							class={['yd', { l1: c.items.length > 0, t: c.ds === iso(today) }]}
							title="{c.ds}: {c.items.map((x) => x.title).join(', ') || 'nothing'}"
						></div>
					{/each}
				</div>
				<div class="ystrip">
					{#each mo.posters as f (f.id)}
						<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w154">
							{#if f.kind === 'tv'}<SeasonBadge entry={f} />{/if}
						</Poster>
					{/each}
					{#if mo.more}<div class="ymore">
							+{mo.more}
						</div>{/if}
				</div>
			</div>
		</div>
	{/each}
</div>

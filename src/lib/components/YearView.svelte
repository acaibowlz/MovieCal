<script lang="ts">
	import Poster from './Poster.svelte';
	import { iso, MONTHS, overlaps, type CalEntry } from '#lib/calendar.ts';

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
				return { ds, n: mf.filter((f) => f.start === ds).length };
			});
			return {
				name,
				m,
				pad: (first.getDay() + 6) % 7,
				cells,
				films: mf.length,
				series: series.filter((s) => overlaps(s, first, last, today)).length,
				posters: mf.slice(0, MAX_POSTERS)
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
							class={['yd', { l1: c.n > 0, t: c.ds === iso(today) }]}
							title="{c.ds}: {c.n} film{c.n === 1 ? '' : 's'}"
						></div>
					{/each}
				</div>
				<div class="ystrip">
					{#each mo.posters as f (f.id)}
						<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w154" />
					{/each}
					{#if mo.films > mo.posters.length}<div class="ymore">
							+{mo.films - mo.posters.length}
						</div>{/if}
				</div>
			</div>
		</div>
	{/each}
</div>

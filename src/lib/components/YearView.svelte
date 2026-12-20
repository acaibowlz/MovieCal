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

	const best = (e: CalEntry) => Math.max(0, ...Object.values(e.ratings).map((r) => r ?? 0));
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
				top: [...mf].sort((a, b) => best(b) - best(a)).slice(0, 8)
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
			<div class="ygrid">
				{#each { length: mo.pad }, i (i)}<div class="yd blank"></div>{/each}
				{#each mo.cells as c (c.ds)}
					<div
						class={[`yd ${c.n ? 'l' + Math.min(c.n, 3) : ''}`, { t: c.ds === iso(today) }]}
						title="{c.ds}: {c.n} film{c.n === 1 ? '' : 's'}"
					></div>
				{/each}
			</div>
			<div class="ystrip">
				{#each mo.top as f (f.id)}<Poster title={f.title} path={f.posterPath} size="w154" />{/each}
			</div>
		</div>
	{/each}
</div>
<div class="legend">
	Less <div class="yd"></div>
	<div class="yd l1"></div>
	<div class="yd l2"></div>
	<div class="yd l3"></div>
	More
</div>

<script lang="ts">
	import { barSegments, spanLabel, stars, type CalEntry } from '#lib/calendar.ts';
	import { posterUrl, whoColor, viewersOf, type Person } from '#lib/people.ts';

	type Props = {
		series: CalEntry[];
		rowStart: Date;
		lane: Record<number, number>;
		max: number;
		today: Date;
		people: Person[];
		/** week view: show ratings / "watching" on the right */
		rich?: boolean;
		onopen: (e: CalEntry) => void;
	};
	let { series, rowStart, lane, max, today, people, rich = false, onopen }: Props = $props();
	const segments = $derived(barSegments(series, rowStart, lane, max, today));
	const initial = (key: string) => people.find((p) => p.key === key)?.name[0] ?? '';
</script>

{#each segments as s (s.entry.id)}
	{const e = $derived(s.entry)}
	{const rated = $derived(viewersOf(e, people).filter((k) => e.ratings[k]))}
	<button
		type="button"
		class={['bar', { cl: s.contLeft, cr: s.contRight, live: s.live }]}
		title="{e.title} · S{e.season} · {spanLabel(e)}"
		style="--c:{whoColor(e.who, people)};--lane:{s.lane};grid-column:{s.col}/span {s.span}"
		onclick={() => onopen(e)}
	>
		{#if e.posterPath}<img
				class="bthumb"
				src={posterUrl(e.posterPath, 'w92')}
				alt=""
				loading="lazy"
			/>{/if}<span class="bt">{e.title}</span><span class="bs">S{e.season}</span>
		{#if rich && s.span > 1}
			<span class="be">
				{#if !e.end}watching
				{:else if rated.length === 1}<span class="stars">{stars(e.ratings[rated[0]])}</span>
				{:else}
					{#each rated as k (k)}
						<span class="br">
							<b style:color={whoColor(k, people)}>{initial(k)}</b><span class="stars">
								{stars(e.ratings[k])}
							</span>
						</span>
					{/each}
				{/if}
			</span>
		{/if}
	</button>
{/each}

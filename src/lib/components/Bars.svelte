<script lang="ts">
	import { barSegments, spanLabel, stars, type CalEntry } from '#lib/calendar.ts';
	import { whoColor, viewersOf, type Person } from '#lib/people.ts';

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
		class={[
			'bar',
			{
				cl: s.contLeft,
				cr: s.contRight,
				watching: e.status === 'watching',
				finished: e.status === 'finished',
				paused: e.status === 'paused',
				dropped: e.status === 'dropped'
			}
		]}
		title="{e.title} · S{e.season} · {spanLabel(e)}"
		style="--c:{whoColor(e.who, people)};--lane:{s.lane};grid-column:{s.col}/span {s.span}"
		onclick={() => onopen(e)}
	>
		<span class="bt">{e.title}</span><span class="bs">S{e.season}</span>
		{#if rich && s.span > 1}
			<span class="be">
				{#if !rated.length || e.status === 'watching' || e.status === 'paused'}
					<!-- nothing to rate yet; the status chip says the rest -->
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
		{#if !s.contRight}
			<!-- status at the end of the stretch: a word where it fits, an icon on one-day bars -->
			{#if s.span > 1}
				<span class="btag">{e.status}</span>
			{:else}
				<span class="bicon" aria-label={e.status}>
					<svg viewBox="0 0 8 8" aria-hidden="true">
						{#if e.status === 'watching'}
							<path class="fill" d="M2 1.2v5.6L6.8 4z" />
						{:else if e.status === 'paused'}
							<rect class="fill" x="1" y="1" width="2" height="6" rx=".6" />
							<rect class="fill" x="5" y="1" width="2" height="6" rx=".6" />
						{:else if e.status === 'finished'}
							<path d="M1.3 4.2l1.9 1.9 3.6-4" />
						{:else}
							<path d="M1.5 1.5l5 5M6.5 1.5l-5 5" />
						{/if}
					</svg>
				</span>
			{/if}
		{/if}
	</button>
{/each}

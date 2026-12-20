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
				live: s.live,
				paused: e.status === 'paused',
				dropped: e.status === 'dropped'
			}
		]}
		title="{e.title} · S{e.season}{e.part > 1 ? ' (resumed)' : ''} · {spanLabel(e)}"
		style="--c:{whoColor(e.who, people)};--lane:{s.lane};grid-column:{s.col}/span {s.span}"
		onclick={() => onopen(e)}
	>
		<span class="bt">{e.title}</span><span class="bs">S{e.season}{e.part > 1 ? ' ↻' : ''}</span>
		{#if rich && s.span > 1}
			<span class="be">
				{#if e.status === 'watching'}watching
				{:else if e.status === 'paused' || (e.status === 'dropped' && !rated.length)}
					<!-- the status chip says it -->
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
		{#if !s.contRight && (e.status === 'paused' || e.status === 'dropped')}
			<!-- a word where it fits; an icon on one-day bars -->
			{#if s.span > 1}
				<span class="btag">{e.status}</span>
			{:else}
				<span class="bicon" aria-label={e.status}>
					{#if e.status === 'paused'}
						<svg viewBox="0 0 8 8" aria-hidden="true">
							<rect x="1" y="1" width="2" height="6" rx=".6" />
							<rect x="5" y="1" width="2" height="6" rx=".6" />
						</svg>
					{:else}
						<svg viewBox="0 0 8 8" aria-hidden="true">
							<path d="M1.5 1.5l5 5M6.5 1.5l-5 5" />
						</svg>
					{/if}
				</span>
			{/if}
		{/if}
	</button>
{/each}

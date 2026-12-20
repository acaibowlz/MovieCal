<script lang="ts">
	import Sheet from './Sheet.svelte';
	import Poster from './Poster.svelte';
	import Stars from './Stars.svelte';
	import { parse, spanLabel, type CalEntry } from '#lib/calendar.ts';
	import { whoColor, type Person } from '#lib/people.ts';

	type Props = {
		date: string;
		films: CalEntry[];
		series: CalEntry[];
		people: Person[];
		onclose: () => void;
		onopen: (e: CalEntry) => void;
		onadd: () => void;
	};
	let { date, films, series, people, onclose, onopen, onadd }: Props = $props();
</script>

<Sheet
	title={parse(date).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
	{onclose}
>
	<div class="daylist">
		{#each series as s (s.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="it" onclick={() => onopen(s)}>
				<Poster title={s.title} path={s.posterPath} size="w154" dot={whoColor(s.who, people)} />
				<div>
					<div style="font-weight:700;color:var(--strong)">
						{s.title} <span style="color:var(--muted);font-weight:400">S{s.season}</span><span
							class="tag"
						>
							Series
						</span>
					</div>
					<div style="font-size:12px;color:var(--muted)">{spanLabel(s)}</div>
				</div>
			</div>
		{/each}
		{#each films as f (f.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="it" onclick={() => onopen(f)}>
				<Poster title={f.title} path={f.posterPath} size="w154" dot={whoColor(f.who, people)} />
				<div>
					<div style="font-weight:700;color:var(--strong)">
						{f.title} <span style="color:var(--muted);font-weight:400">({f.yearLabel})</span>
					</div>
					<Stars entry={f} {people} />
				</div>
			</div>
		{/each}
		{#if !films.length && !series.length}<div style="color:var(--dim)">
				Nothing logged this day.
			</div>{/if}
	</div>
	{#snippet foot()}
		<button class="btn" type="button" onclick={onadd}>+ Log on this day</button>
		<button class="btn" type="button" onclick={onclose}>Close</button>
	{/snippet}
</Sheet>

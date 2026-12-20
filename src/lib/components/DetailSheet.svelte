<script lang="ts">
	import Sheet from './Sheet.svelte';
	import Poster from './Poster.svelte';
	import { parse, spanLabel, stars, type CalEntry } from '#lib/calendar.ts';
	import { viewersOf, whoColor, whoLabel, type Person } from '#lib/people.ts';

	type Props = {
		entry: CalEntry;
		people: Person[];
		onclose: () => void;
		onedit: () => void;
		onfinish: () => void;
		ondelete: () => void;
	};
	let { entry: e, people, onclose, onedit, onfinish, ondelete }: Props = $props();
	const keys = $derived(viewersOf(e, people));
	const tv = $derived(e.kind === 'tv');
	let confirming = $state(false);
</script>

<Sheet title={tv ? 'Series entry' : 'Diary entry'} class="detail" {onclose}>
	<div style="width:150px;flex:none;--pfs:16px">
		<Poster title={e.title} year={e.yearLabel} path={e.posterPath} size="w500" />
	</div>
	<div class="info flex1">
		<h2>{e.title} <small>{e.yearLabel}</small></h2>
		<div class="by">
			{#if tv}{[
					e.credit,
					e.episodes && `${e.episodes} episodes`,
					e.runtime && `~${e.runtime} min each`
				]
					.filter(Boolean)
					.join(' · ')}
			{:else}{[e.credit && `Directed by ${e.credit}`, e.runtime && `${e.runtime} min`]
					.filter(Boolean)
					.join(' · ')}{/if}
		</div>
		<dl class="kv">
			{#if tv}<dt>Season</dt>
				<dd>Season {e.season}</dd>{/if}
			<dt>Watched</dt>
			<dd>
				{tv
					? spanLabel(e)
					: parse(e.start).toLocaleDateString('en', {
							weekday: 'long',
							year: 'numeric',
							month: 'long',
							day: 'numeric'
						})}
			</dd>
			<dt>Who</dt>
			<dd>
				<span class="pdot" style:background={whoColor(e.who, people)}></span>{e.who === 'together'
					? people.map((p) => p.name).join(' & ')
					: whoLabel(e.who, people)}
			</dd>
			{#if !tv || e.end}
				{#each keys as k (k)}<dt>{whoLabel(k, people)}</dt>
					<dd class="stars" style="font-size:16px">{stars(e.ratings[k]) || '—'}</dd>{/each}
			{/if}
			<dt>Times logged</dt>
			<dd>{e.timesLogged}</dd>
		</dl>
		{#each keys.filter((k) => e.notes[k]) as k (k)}
			<div class="note">
				{#if keys.length > 1}<b style:color={whoColor(k, people)}>{whoLabel(k, people)}:</b>
				{/if}“{e.notes[k]}”
			</div>
		{/each}
	</div>
	{#snippet foot()}
		{#if confirming}
			<span style="color:var(--muted);font-size:13px">Delete this entry?</span>
			<button class="btn danger" type="button" onclick={ondelete}>Delete</button>
			<button class="btn" type="button" onclick={() => (confirming = false)}>Keep</button>
		{:else}
			<button class="btn danger" type="button" onclick={() => (confirming = true)}>Delete</button>
		{/if}
		<div class="spacer"></div>
		{#if tv && !e.end}<button class="btn" type="button" onclick={onfinish}>
				Mark finished today
			</button>{/if}
		<button class="btn" type="button" onclick={onedit}>Edit</button>
		<button class="btn" type="button" onclick={onclose}>Close</button>
	{/snippet}
</Sheet>

<script lang="ts">
	import Sheet from './Sheet.svelte';
	import Poster from './Poster.svelte';
	import { parse, spanLabel, stars, STATUS_LABEL, type CalEntry } from '#lib/calendar.ts';
	import { viewersOf, whoColor, whoLabel, type Person } from '#lib/people.ts';

	type Props = {
		entry: CalEntry;
		people: Person[];
		onclose: () => void;
		onedit: () => void;
		onfinish: () => void;
		onpause: () => void;
		onresume: () => void;
		ondelete: () => void;
		/** an action is saving */
		busy?: boolean;
	};
	let {
		entry: e,
		people,
		onclose,
		onedit,
		onfinish,
		onpause,
		onresume,
		ondelete,
		busy = false
	}: Props = $props();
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
				<dd>Season {e.season}</dd>
				<dt>Status</dt>
				<dd>{STATUS_LABEL[e.status]}</dd>{/if}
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
			{#if !tv || e.status === 'finished' || e.status === 'dropped'}
				{#each keys as k (k)}<dt>{whoLabel(k, people)}</dt>
					<dd class="stars" style="font-size:16px">{stars(e.ratings[k]) || '—'}</dd>{/each}
			{/if}
			<dt>{tv ? 'Season watched' : 'Times logged'}</dt>
			<dd>{e.timesLogged}{tv ? '×' : ''}</dd>
		</dl>
		{#if tv && e.stretches.length > 1}
			<div class="stretches">
				<div class="label">This season</div>
				<ol>
					{#each e.stretches as st (st.id)}
						<li class={{ cur: st.id === e.id }}>{spanLabel(st)}</li>
					{/each}
				</ol>
			</div>
		{/if}
		{#each keys.filter((k) => e.notes[k]) as k (k)}
			<div class="note">
				{#if keys.length > 1}<b style:color={whoColor(k, people)}>{whoLabel(k, people)}:</b>
				{/if}“{e.notes[k]}”
			</div>
		{/each}
	</div>
	{#snippet foot()}
		{#if confirming}
			<!-- confirming takes over the footer: only the answer buttons -->
			<span style="color:var(--muted);font-size:13px">Delete this entry?</span>
			<div class="spacer"></div>
			<button class="btn danger" type="button" onclick={ondelete}>Delete</button>
			<button class="btn" type="button" onclick={() => (confirming = false)}>Keep</button>
		{:else}
			<button class="btn danger" type="button" onclick={() => (confirming = true)}>Delete</button>
			<div class="spacer"></div>
			{#if tv && e.status === 'watching'}
				<button class="btn" type="button" disabled={busy} onclick={onpause}>Pause today</button>
				<button class="btn" type="button" disabled={busy} onclick={onfinish}>Finish today</button>
			{:else if tv && e.status === 'paused'}
				<button class="btn" type="button" disabled={busy} onclick={onresume}>Resume today</button>
			{/if}
			<button class="btn" type="button" onclick={onedit}>Edit</button>
			<button class="btn" type="button" onclick={onclose}>Close</button>
		{/if}
	{/snippet}
</Sheet>

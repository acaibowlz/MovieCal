<script lang="ts">
	import Poster from '#lib/components/Poster.svelte';
	import { parse } from '#lib/calendar.ts';
	import { whoColor } from '#lib/people.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const fmtDate = (d: string) =>
		parse(d).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
	const heading = $derived(`${data.name}'s Top 10`);
</script>

<svelte:head>
	<title>{heading} · MovieCal</title>
	<meta name="robots" content="noindex" />
	<meta property="og:title" content={heading} />
	<meta
		property="og:description"
		content={data.list.length
			? data.list.map((f, i) => `${i + 1}. ${f.title}`).join(' · ')
			: 'No films picked yet'}
	/>
</svelte:head>

<header class="public-head">
	<span class="logo">
		<span class="dots">
			<i style="background:var(--dot1)"></i><i style="background:var(--dot2)"></i><i
				style="background:var(--dot3)"
			></i>
		</span>MovieCal
	</span>
</header>

<div class="toolbar rank-bar">
	<h1><span class="pdot" style:background={whoColor(data.key, data.people)}></span>{heading}</h1>
</div>

<main class="ranking">
	{#if !data.list.length}
		<p class="rank-empty">{data.name} hasn't picked any films yet.</p>
	{/if}
	<ol class="rank-list" style:--c={whoColor(data.key, data.people)}>
		{#each data.list as f, i (f.tmdbId)}
			<li class="rank-row">
				<span class="rank-n">{i + 1}</span>
				<div class="rank-poster">
					<Poster title={f.title} year={f.yearLabel} path={f.posterPath} size="w342" />
				</div>
				<div class="rank-info">
					<div class="t">{f.title} <small>{f.yearLabel}</small></div>
					<div class="s">
						{[f.credit, f.runtime && `${f.runtime} min`].filter(Boolean).join(' · ')}
					</div>
					{#if f.lastSeen}
						<div class="seen">
							Last watched {fmtDate(f.lastSeen)}{#if f.timesSeen > 1}<span class="nw">
									· {f.timesSeen}×
								</span>{/if}
						</div>
					{/if}
				</div>
			</li>
		{/each}
	</ol>
</main>

<script lang="ts">
	import { resolve } from '$app/paths';
	import Brand from './Brand.svelte';
	import type { View } from '#lib/calendar.ts';

	type Props = {
		me: { name: string };
		/** current calendar view; null on other pages (the switch then links back to the calendar) */
		view: View | null;
		onview?: (v: View) => void;
		onlog?: () => void;
	};
	let { me, view, onview, onlog }: Props = $props();
	const VIEWS = ['week', 'month', 'year'] as const;
	const label = (v: View) => v[0].toUpperCase() + v.slice(1);

	// the avatar menu closes on a click outside it, on Escape, or after picking an item
	let menu = $state<HTMLDetailsElement>();
	function outside(e: MouseEvent) {
		if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
	}
	function escape(e: KeyboardEvent) {
		if (e.key === 'Escape' && menu?.open) {
			menu.open = false;
			menu.querySelector('summary')?.focus();
		}
	}
</script>

<svelte:window onclick={outside} onkeydown={escape} />

<header>
	<a class="logo" href={resolve('/')}>
		<Brand />
	</a>
	<div class="spacer"></div>
	<div class="seg">
		{#each VIEWS as v (v)}
			{#if onview}
				<button type="button" class={{ on: view === v }} onclick={() => onview(v)}>
					{label(v)}
				</button>
			{:else}
				<a class={{ on: view === v }} href={resolve(`/?view=${v}`)}>{label(v)}</a>
			{/if}
		{/each}
	</div>
	{#if onlog}
		<button class="btn primary" id="logBtn" type="button" onclick={onlog}>+ Log</button>
	{/if}
	<details class="menu" bind:this={menu}>
		<summary class="me" title="Signed in as {me.name}">{me.name[0]}</summary>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="menu-pop"
			onclick={(e) => {
				if ((e.target as HTMLElement).closest('.menu-item') && menu) menu.open = false;
			}}
		>
			<div class="menu-who">Signed in as <b>{me.name}</b></div>
			<a class="menu-item" href={resolve('/')}>Calendar</a>
			<a class="menu-item" href={resolve('/history')}>History</a>
			<a class="menu-item" href={resolve('/search')}>Search</a>
			<a class="menu-item" href={resolve('/watchlist')}>Watchlist</a>
			<a class="menu-item" href={resolve('/ranking')}>Ranking</a>
			<form method="POST" action="/logout">
				<button class="menu-item" type="submit">Sign out</button>
			</form>
		</div>
	</details>
</header>

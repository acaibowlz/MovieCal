<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { exportView } from '#lib/exportImage.ts';

	// Phones open this in a new tab: it makes the image itself, since the tab left behind may be paused.
	let src = $state('');
	let failed = $state(false);
	onMount(async () => {
		try {
			src = URL.createObjectURL(
				await exportView(resolve(`/?${page.url.searchParams.toString()}&export=1`))
			);
		} catch {
			failed = true;
		}
	});
</script>

<svelte:head><title>MovieCal export</title></svelte:head>

{#if src}
	<img class="export-img" {src} alt="Exported calendar" />
{:else}
	<p class="export-wait">{failed ? 'Could not export the image' : 'Exporting…'}</p>
{/if}
